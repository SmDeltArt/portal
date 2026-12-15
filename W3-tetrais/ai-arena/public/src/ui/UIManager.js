import {EDITION} from '../config/edition.js';
import { renderBonusChallenge,renderBonusReward } from './bonus-badge.js';
// TetrAIs 3D DOM UI & Modal Manager
import { ONLINE_SAVE_REASON, RESULT_STORAGE_KEY, projectLocalResult } from '../game/LocalResult.js';
import { CAMPAIGN_STAGES, campaignStageTarget } from '../game/constants.js';

export class UIManager {
  constructor(options = {}) {
    this.campaignStages = options.campaignStages || CAMPAIGN_STAGES;
    this.THREE = window.THREE;
    this.container = options.container || document.body;
    this.previewRenderer = null;
    this.previewScene = null;
    this.previewCamera = null;

    this.initElements();
    this.initNextPiecePreview();
  }

  initElements() {
    this.scoreboard = document.getElementById('scoreboard');
    this.pieceCounterFill = document.getElementById('pieceCounterFill');
    this.pieceCounterText = document.getElementById('pieceCounterText');
    this.gridProgressFill = document.getElementById('gridProgressFill');
    this.gridProgressText = document.getElementById('gridProgressText');
    this.gameSpeedFill = document.getElementById('gameSpeedFill');
    this.gameSpeedText = document.getElementById('gameSpeedText');
    this.highScoreFill = document.getElementById('highScoreFill');
    this.highScoreText = document.getElementById('highScoreText');
    this.gameOverElem = document.getElementById('game-over');
    this.gamePausedElem = document.getElementById('game-paused');
    this.welcomeScreen = document.getElementById('welcome-screen');
    this.campaignIndicator = document.getElementById('campaign-stage-indicator');
    this.highScoreList = document.getElementById('highScoreList');
    this.logHighScoreList = document.getElementById('logHighScoreList');
    this.nextPieceContainer = document.getElementById('next-piece-container');
    this.pauseButtons = document.querySelectorAll('.pauseButton');
    try {
      const raw = localStorage.getItem(RESULT_STORAGE_KEY) || '[]';
      if (raw.length <= 512000) {
        const entries = JSON.parse(raw);
        const result = Array.isArray(entries) ? projectLocalResult(entries.at(-1)) : null;
        if (result) this.showLocalResult({result,saved:true});
      }
    } catch { /* Local storage can be disabled; gameplay remains available. */ }
  }

  initNextPiecePreview() {
    if (!this.nextPieceContainer || !this.THREE) return;
    const THREE = this.THREE;

    this.previewScene = new THREE.Scene();
    this.previewCamera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
    this.previewCamera.position.set(3, 3, 5);
    this.previewCamera.lookAt(0, 0, 0);

    this.previewRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    this.previewRenderer.setSize(100, 100);

    this.nextPieceContainer.innerHTML = '';
    this.nextPieceContainer.appendChild(this.previewRenderer.domElement);

    this.previewScene.add(new THREE.AmbientLight(0x404040));
    const dLight = new THREE.DirectionalLight(0xffffff, 0.5);
    dLight.position.set(0, 10, 10);
    this.previewScene.add(dLight);

    this.previewPieceGroup = new THREE.Group();
    this.previewScene.add(this.previewPieceGroup);
  }

  updateNextPiece(shapeData) {
    if (!this.previewScene || !this.previewRenderer || !this.previewPieceGroup) return;
    const THREE = this.THREE;

    while (this.previewPieceGroup.children.length > 0) {
      const child = this.previewPieceGroup.children[0];
      this.previewPieceGroup.remove(child);
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
    }

    if (!shapeData) return;

    shapeData.blocks.forEach((pos) => {
      const geom = new THREE.BoxGeometry(0.5, 0.5, 0.5);
      const mat = new THREE.MeshLambertMaterial({ color: shapeData.color });
      const cube = new THREE.Mesh(geom, mat);
      const edGeom = new THREE.EdgesGeometry(geom);
      const edMat = new THREE.LineBasicMaterial({ color: 0x000000 });
      const edges = new THREE.LineSegments(edGeom, edMat);
      const block = new THREE.Group();
      block.add(cube);
      block.add(edges);
      block.position.set(pos.x * 0.6, pos.y * 0.6, pos.z * 0.6);
      this.previewPieceGroup.add(block);
    });

    this.previewRenderer.render(this.previewScene, this.previewCamera);
  }

  updateScore(score) {
    if (this.scoreboard) {
      this.scoreboard.innerText = ` ${score}`;
    }
  }

  updatePieceCounter(count, max) {
    if (this.pieceCounterFill) {
      const percentage = (count / max) * 100;
      this.pieceCounterFill.style.width = `${percentage}%`;
    }
    if (this.pieceCounterText) {
      this.pieceCounterText.innerText = `Pieces: ${count}/${max}`;
    }
  }

  updateSpeed(speed) {
    if (this.gameSpeedFill) {
      const percentage = Math.max(0, Math.min(100, ((600 - speed) / 500) * 100));
      this.gameSpeedFill.style.width = `${percentage}%`;
    }
    if (this.gameSpeedText) {
      this.gameSpeedText.innerText = `Speed: ${Math.round(speed)}`;
    }
  }

  updateGridProgress(snapshot, highestFilledY = -14) {
    if (!this.gridProgressFill) return;

    if (snapshot.campaignMode) {
      const stages = this.campaignStages || CAMPAIGN_STAGES;
      const scoreNeeded = campaignStageTarget(stages[(snapshot.campaignStage || 1) - 1] || stages[0]);
      const percentage = Math.max(
        0,
        Math.min(100, (snapshot.score / scoreNeeded) * 100)
      );
      this.gridProgressFill.style.width = `${percentage}%`;
      if (this.gridProgressText) {
        this.gridProgressText.innerText = `Lvl: ${snapshot.score} / ${scoreNeeded}`;
      }
      return;
    }

    const minY = -snapshot.height / 2;
    const maxY = snapshot.height / 2;
    const highest = Math.max(minY, Math.min(maxY, highestFilledY));
    const percentage = ((highest - minY) / (maxY - minY)) * 100;
    this.gridProgressFill.style.width = `${percentage}%`;
    if (this.gridProgressText) {
      this.gridProgressText.innerText = `Grid: ${Math.round(percentage)}%`;
    }
  }

  updateHighScoreBar(score, gridDepth, campaignMode = false) {
    if (!this.highScoreFill) return;
    const highScore = this.getCurrentHighScore(gridDepth, campaignMode, this.scoreAssisted === true);
    const percentage = highScore > 0 ? (score / highScore) * 100 : 0;
    this.highScoreFill.style.width = `${Math.min(100, percentage)}%`;
    if (this.highScoreText) {
      this.highScoreText.innerText = `High: ${score} / ${highScore}`;
    }
  }

  getLocalHighScores(gridDepth, campaignMode = false, aiAssisted = false) {
    try {
      const key = campaignMode ? `highscores_campaign_depth_${gridDepth}` : aiAssisted ? `highscores_ai_depth_${gridDepth}` : `highscores_depth_${gridDepth}`;
      const entries = JSON.parse(localStorage.getItem(key) || '[]');
      const legacy = campaignMode ? JSON.parse(localStorage.getItem(`highscores_depth_${gridDepth}`) || '[]') : [];
      return [...(Array.isArray(entries) ? entries : []), ...(Array.isArray(legacy) ? legacy.filter(entry=>entry?.campaign === true) : [])]
        .filter(entry=>entry && Boolean(entry.campaign) === campaignMode && (campaignMode || Boolean(entry.aiAssisted) === aiAssisted));
    } catch {
      return [];
    }
  }

  getCurrentHighScore(gridDepth, campaignMode = false, aiAssisted = false) {
    const entries = this.getLocalHighScores(gridDepth, campaignMode, aiAssisted).sort((a, b) => b.score - a.score);
    return entries.length ? Number(entries[0].score) || 0 : 0;
  }

  updateHighScoreDisplay(gridDepth, campaignMode = false, stage = 0) {
    const requestId = (this.highScoreRequestId || 0) + 1;
    this.highScoreRequestId = requestId;
    const localScores = this.getLocalHighScores(gridDepth, campaignMode, this.scoreAssisted === true).filter((entry) =>
      Boolean(entry.campaign) === Boolean(campaignMode) &&
      (!campaignMode || Number(entry.stage || 1) === Number(stage || 1))
    );
    const category = document.getElementById('scoreCategory');
    if (category) category.textContent = campaignMode ? 'Campaign / local unverified' : this.scoreAssisted ? 'AI-assisted Solo / local only' : 'Solo / local unverified';
    document.querySelectorAll('#currentGridDepthDisplay').forEach((node) => { node.textContent = String(gridDepth); });
    const render = (entries, websimProfiles = false) => {
      if (!this.highScoreList) return;
      this.highScoreList.replaceChildren();
      if (!entries.length) {
        const empty = document.createElement('li');
        empty.className = 'high-score-empty';
        empty.textContent = 'No high scores yet.';
        this.highScoreList.append(empty);
      }
      entries.forEach((entry, index) => {
        const li = document.createElement('li');
        li.className = 'high-score-entry';
        const username = entry.username;
        if (username && websimProfiles) {
          const profileUrl = `https://websim.com/@${encodeURIComponent(username)}`;
          const avatar = document.createElement('img');
          avatar.src = `https://images.websim.com/avatar/${encodeURIComponent(username)}`;
          avatar.alt = '';
          avatar.loading = 'lazy';
          const avatarLink = document.createElement('a');
          avatarLink.href = profileUrl;
          avatarLink.target = '_blank';
          avatarLink.rel = 'noopener';
          avatarLink.setAttribute('aria-label', `@${username} profile`);
          avatarLink.append(avatar);
          const link = document.createElement('a');
          link.href = profileUrl;
          link.target = '_blank';
          link.rel = 'noopener';
          link.textContent = `@${username}`;
          li.append(avatarLink, link);
        } else {
          const name = document.createElement('span');
          name.className = 'high-score-name';
          name.textContent = (entry.username || entry.name || 'Player') + (entry.aiAssisted ? ' (AI-assisted)' : entry.aiAssisted === false ? '' : ' (legacy, assistance unknown)');
          li.append(name);
        }
        const metrics = document.createElement('span');
        metrics.className = 'high-score-result';
        const time = document.createElement('small');
        const seconds = Number.isFinite(entry.gameplayTimeMs) && entry.gameplayTimeMs >= 0
          ? Math.floor(entry.gameplayTimeMs / 1000) : null;
        time.textContent = seconds === null ? '\u2014' :
          [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
            .slice(seconds >= 3600 ? 0 : 1).map(value => String(value).padStart(2, '0')).join(':');
        time.title = seconds === null ? 'Gameplay time not recorded' : 'Active gameplay time';
        const result = document.createElement('strong');
        result.textContent = `${Number(entry.score) || 0} PTS`;
        metrics.append(time, result);
        li.append(metrics);
        this.highScoreList.append(li);
      });
      if (this.logHighScoreList) {
        this.logHighScoreList.replaceChildren(...Array.from(this.highScoreList.children, (item) => item.cloneNode(true)));
      }
    };

    render(localScores);
    if(EDITION.id==='public')return;
    const query = new URLSearchParams({
      depth: String(gridDepth),
      campaign: campaignMode ? '1' : '0',
      stage: campaignMode ? String(stage || 1) : '0',
    });
    fetch(`/api/scores?${query}`)
      .then((response) => response.ok ? response.json() : Promise.reject(new Error('Leaderboard unavailable')))
      .then((result) => {
        if (requestId !== this.highScoreRequestId || !Array.isArray(result.scores)) return;
        // No operational authoritative leaderboard exists; never promote remote client claims.
        render(localScores);
      })
      .catch(() => {});
  }

  recordHighScore(score, gridDepth, difficultyMultiplier, campaignMode, stage, gameplayTimeMs, onRecorded, context = {}) {
    if (!Number.isFinite(score) || score <= 0) return;
    const aiAssisted = context.aiAssisted === true;
    this.scoreAssisted = aiAssisted;
    const hsKey = campaignMode ? `highscores_campaign_depth_${gridDepth}` : aiAssisted ? `highscores_ai_depth_${gridDepth}` : `highscores_depth_${gridDepth}`;
    const hsList = this.getLocalHighScores(gridDepth, campaignMode, aiAssisted);
    let recorded = false;
    hsList.sort((a, b) => b.score - a.score);
    const isLocalRecord = hsList.length < 10 || score > hsList[hsList.length - 1].score;

    if (!isLocalRecord) return;

    let defaultName = 'Player';
    try { defaultName = localStorage.getItem('playerName') || defaultName; } catch {}
    this.showModal({
      title: campaignMode ? 'Local Campaign Score' : aiAssisted ? 'Local AI-Assisted Score' : 'New Local High Score!',
      message: 'Enter your name:',
      input: true,
      defaultValue: defaultName,
      callback: (name) => {
        if (recorded) return;
        recorded = true;
        name = name.trim() || 'Anonymous';
        try { localStorage.setItem('playerName', name); } catch {}
        hsList.push({
          name,
          score,
          depth: gridDepth,
          difficulty: difficultyMultiplier,
          campaign: campaignMode,
          aiAssisted,
          verificationStatus:'unverified-casual',
          ...(context.matchId ? {matchId:context.matchId} : {}),
          stage: campaignMode ? stage : null,
          timestamp: Date.now(),
          ...(Number.isFinite(gameplayTimeMs) && gameplayTimeMs >= 0 ? { gameplayTimeMs } : {}),
        });
        hsList.sort((a, b) => b.score - a.score).splice(10);
        // Legacy Campaign entries remain readable in their original key, but are
        // not copied into the new category again on every save.
        try {
          localStorage.setItem(hsKey, JSON.stringify(campaignMode ? hsList.filter(entry=>entry.verificationStatus === 'unverified-casual') : hsList));
        } catch { return; } // The versioned result remains available for explicit export.
        this.updateHighScoreDisplay(gridDepth, campaignMode, stage);
        if (onRecorded) onRecorded(name);
      },
      restoreGameOver: true,
    });
  }

  showLocalResult({result, saved}) {
    const section = document.getElementById('localResultInfo');
    if (!section) return;
    section.hidden = false;
    const summary = document.getElementById('localResultSummary');
    summary.textContent = result.mode + ' / ' + result.status + ' / UNVERIFIED CASUAL' + (result.aiAssisted ? ' / AI-assisted' : '') + ': ' +
      result.players.map(p=>p.name+': '+(p.score === null ? 'awaiting final' : p.score+' PTS / '+(p.durationMs / 1000).toFixed(1)+' s')).join(' | ') +
      (result.outcome === 'tie' ? ' / Tie' : '') + (saved ? ' / Saved locally.' : ' / Local save failed; export to retain this result.');
    const reason = document.getElementById('onlineSaveReason');
    reason.textContent = result.status === 'waiting' ? 'Waiting for both players to finish. ' + ONLINE_SAVE_REASON : ONLINE_SAVE_REASON;
    const button = document.getElementById('saveResultOnline');
    button.disabled = true;
    button.title = ONLINE_SAVE_REASON;
    const exportButton = document.getElementById('exportLocalResult');
    exportButton.onclick = () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'tetrais-local-result.json';
      link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    };
  }

  showModal(opts) {
    if (this.gameOverElem) {
      this.gameOverElem.style.display = 'none';
    }
    const box = document.getElementById('message-box');
    if (!box) return;

    box.replaceChildren();
    if (opts.title) {
      const title = document.createElement('h2');
      title.textContent = opts.title;
      box.append(title);
    }
    if (opts.input) {
      const label = document.createElement('label');
      label.htmlFor = 'modal-input';
      label.textContent = opts.inputLabel || ' ';
      const input = document.createElement('input');
      input.id = 'modal-input';
      input.type = 'text';
      input.maxLength = 64;
      input.value = String(opts.defaultValue || '');
      box.append(label,input);
    }
    if (opts.message) {
      const message = document.createElement('p');
      message.textContent = opts.message;
      box.append(message);
    }
    const ok = document.createElement('button');
    ok.id = 'modal-ok-btn';
    ok.className = 'modal-btn';
    ok.type = 'button';
    ok.textContent = 'OK';
    box.append(ok);
    box.style.display = 'block';

    if (opts.input) {
      setTimeout(() => {
        const input = document.getElementById('modal-input');
        if (input) {
          input.focus();
          input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
              document.getElementById('modal-ok-btn')?.click();
            }
          });
        }
      }, 100);
    }

    document.getElementById('modal-ok-btn')?.addEventListener('click', () => {
      const value = opts.input
        ? (document.getElementById('modal-input')).value.trim()
        : '';
      box.style.display = 'none';
      if (opts.restoreGameOver && this.gameOverElem) {
        this.gameOverElem.style.display = 'flex';
      }
      if (opts.callback) opts.callback(value);
    });
  }

  showScoreNotification(message) {
    const modal = document.getElementById('score-point-message');
    if (!modal) return;
    clearTimeout(this.scoreNotificationTimer);
    const text = document.createElement('p');
    text.textContent = message;
    modal.replaceChildren(text);
    modal.classList.add('modal-zoom-in');
    modal.style.display = 'block';
    this.scoreNotificationTimer = setTimeout(() => {
      modal.style.display = 'none';
      modal.classList.remove('modal-zoom-in');
    }, 2000);
  }

  showBonusChallenge(challenge) {
    let elem = this.bonusChallengeElement;
    if (!elem) {
      elem = document.createElement('div');
      elem.id = 'bonus-challenge-msg';
      elem.className = 'bonus-challenge';
      (document.getElementById('game-hud') || this.container || document.body).appendChild(elem);
      elem.setAttribute('role', 'status');
    }
    this.bonusChallengeElement=elem;
    clearTimeout(this.bonusRewardTimer);if(this.bonusRewardElement)this.bonusRewardElement.style.display='none';
    this.bonusCountdownElement=renderBonusChallenge(elem,challenge,{countdownId:'bonus-challenge-countdown'}).clock;
    elem.style.display = 'inline-flex';
  }

  updateBonusCountdown(remaining) {
    const countdown = this.bonusCountdownElement;
    if (countdown) {
      countdown.textContent = remaining;
    }
  }

  hideBonusChallenge() {
    const elem = this.bonusChallengeElement;
    if (elem) elem.style.display = 'none';
  }

  showBonusReward(reward) {
    let elem = this.bonusRewardElement;
    if (!elem) {
      elem = document.createElement('div');
      elem.id = 'bonus-reward-msg';
      elem.className = 'bonus-reward';
      (document.getElementById('game-hud') || this.container || document.body).appendChild(elem);
      elem.setAttribute('role', 'status');
    }
    this.bonusRewardElement=elem;this.hideBonusChallenge();
    renderBonusReward(elem,reward);
    elem.style.display = 'inline-flex';
    clearTimeout(this.bonusRewardTimer);
    this.bonusRewardTimer = setTimeout(() => {
      elem.style.display = 'none';
    }, 5000);
  }

  setPauseState(isPaused) {
    if (this.gamePausedElem) {
      this.gamePausedElem.style.display = isPaused ? 'block' : 'none';
    }
    this.pauseButtons.forEach((btn) => {
      btn.innerHTML = isPaused ? '&#5125;' : '&#10073;&#10073;';
    });
  }

  setGameOverState(isGameOver) {
    if (this.gameOverElem) {
      this.gameOverElem.style.display = isGameOver ? 'flex' : 'none';
    }
  }

  updateCampaignIndicator(campaignMode, stageNum, totalStages, depth, unlocks, required, diffLabel, score = 0, targetScore) {
    const badge = this.campaignIndicator;
    if (!badge) return;
    badge.hidden = !campaignMode;
    badge.style.display = campaignMode ? 'block' : 'none';
    if (!campaignMode) return;
    const goal = campaignStageTarget({ targetScore, unlockRequired: required });
    const percent = Math.max(0, Math.min(100, score / goal * 100));
    if (!badge.querySelector('.campaign-progress-track')) {
      const text = document.createElement('div');
      text.className = 'campaign-progress-label';
      text.append(document.createElement('span'), document.createElement('span'));
      const track = document.createElement('div');
      track.className = 'campaign-progress-track';
      track.setAttribute('role','progressbar');
      track.setAttribute('aria-label','Campaign stage progress');
      track.setAttribute('aria-valuemin','0');
      track.setAttribute('aria-valuemax','100');
      const fill = document.createElement('div');
      fill.className = 'campaign-progress-fill';
      track.append(fill);
      badge.replaceChildren(text, track);
    }
    const label = badge.querySelector('.campaign-progress-label');
    label.children[0].textContent = 'Stage ' + stageNum + '/' + totalStages + ' · Depth ' + depth + ' · ' + diffLabel + (targetScore === undefined ? ' · Shapes ' + unlocks + '/' + required : '');
    label.children[1].textContent = score + '/' + goal + (stageNum === totalStages ? ' → next difficulty' : ' → next stage');
    const track = badge.querySelector('.campaign-progress-track');
    track.setAttribute('aria-valuenow',String(Math.round(percent)));
    track.setAttribute('aria-valuetext',score + ' of ' + goal + ' points');
    badge.querySelector('.campaign-progress-fill').style.width = percent + '%';
  }

  destroy() {
    clearTimeout(this.scoreNotificationTimer);clearTimeout(this.bonusRewardTimer);
    this.bonusChallengeElement?.remove();this.bonusRewardElement?.remove();
    this.bonusChallengeElement=null;this.bonusCountdownElement=null;this.bonusRewardElement=null;
    if (this.previewRenderer) {
      this.previewRenderer.dispose();
      if (
        this.previewRenderer.domElement &&
        this.previewRenderer.domElement.parentNode
      ) {
        this.previewRenderer.domElement.parentNode.removeChild(
          this.previewRenderer.domElement
        );
      }
      this.previewRenderer = null;
    }
    if (this.previewScene) {
      while (this.previewScene.children.length > 0) {
        const child = this.previewScene.children[0];
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => m.dispose && m.dispose());
          } else {
            child.material.dispose();
          }
        }
        this.previewScene.remove(child);
      }
      this.previewScene = null;
    }
  }
}
