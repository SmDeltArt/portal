// TetrAIs 3D Single/Multi Instance Game Coordinator
import { LocalResult, newResultId } from './LocalResult.js';
import { CampaignSaveManager } from './CampaignSaveManager.js';
import { TetraisEngine } from './TetraisEngine.js';
import { RenderManager } from '../render/RenderManager.js';
import { CompetitionCameraManager } from '../render/CompetitionCameraManager.js';
import { SoundManager } from '../audio/SoundManager.js';
import { UIManager } from '../ui/UIManager.js';
import { CompetitorHUDManager } from '../ui/CompetitorHUDManager.js';
import { InputManager } from '../input/InputManager.js';
import { CAMPAIGN_STAGES, LEGACY_CAMPAIGN_STAGES, CAMPAIGN_DIFFICULTY_MAP } from './constants.js';

export class GameManager {
  constructor(options = {}) {
    this.competition=options.competition||null;
    this.container = options.container || document.querySelector('.game-column');
    this.isOpponent = options.isOpponent || false;
    this.enableInput = options.enableInput !== false && !this.isOpponent;
    this.enableUI = options.enableUI !== false && !this.isOpponent;
    this.enableSound = options.enableSound !== false && !this.isOpponent;

    this.campaignMode = options.campaignMode || false;
    this.campaignStages = options.campaignStages || CAMPAIGN_STAGES;
    this.campaignStage = options.campaignStage || 1;
    this.campaignDifficulty = options.campaignDifficulty || 'easy';
    this.gridDepth = options.gridDepth || (this.campaignMode ? this.campaignStages[this.campaignStage - 1].depth : 10);
    this.seed = options.seed;
    this.statePublisher = options.statePublisher || null;
    this.statePublishInterval = options.statePublishInterval || 200;
    this.lastStatePublishTime = 0;
    this.aiPilotEnabled = options.aiPilot === true;
    this.aiAssisted = this.aiPilotEnabled;
    this.resultMode = options.resultMode || (this.campaignMode ? 'campaign' : 'solo');
    this.onHumanAction = options.onHumanAction || (() => {});
    this.wasPausedBeforeSettings = false;

    this.engine = this.competition?.engine || new TetraisEngine({
      depth: this.gridDepth,
      difficulty: this.campaignDifficulty,
      campaignMode: this.campaignMode,
      campaignStage: this.campaignStage,
      seed: this.seed,
      legacyBonusRules: this.campaignStages === LEGACY_CAMPAIGN_STAGES,
      deterministic: this.aiPilotEnabled,
      fixedStepMs: 50,
    });

    this.renderer = new RenderManager({
      container: this.container,
      depth: this.gridDepth,
      isMiniView: this.isOpponent,
      enableStarfield: options.disableStarfield !== true,
      performancePreset: localStorage.getItem('tetrais_performance_preset') || 'auto',
    });
    if(!this.isOpponent)this.cameraController=new CompetitionCameraManager([this.renderer],{bindInputs:[false],sync:false});

    if (this.enableSound) {
      this.sound = new SoundManager();
    }

    if (this.enableUI) {
      this.ui = new UIManager({ container: this.container, campaignStages: this.campaignStages });
      this.competitorHUD=new CompetitorHUDManager({container:document.getElementById('game-hud'),engine:this.engine,
        identity:localStorage.getItem('playerName')||'Player',subtitle:this.campaignMode?'Campaign':'Solo',showScore:false,showNext:false});
    }

    if (this.enableInput) {
      this.input = new InputManager({
        active: true,
        onAction: (action, data) => this.handleAction(action, data),
        getIsPaused: () => this.engine.isPaused || this.engine.isGameOver || !!this.competition?.isPaused?.(),
        getCameraTheta: () => this.renderer.spherical.theta,
      });

      this.input.setupCanvasPointerControls(
        this.renderer.canvas,
        () => this.renderer.camera,
        () => this.renderer.activePieceGroup,
        () => this.engine.currentPiece,
        () => this.renderer.ghostPieceGroup,
        {blockSize:this.renderer.blockSize}
      );
    }

    this.animationFrameId = null;
    this.lastTickTime = 0;
    this.gameplayTimeMs = 0;
    this.lastGameplayFrameTime = 0;
    this.lastFrameRenderTime = 0;
    this.engineUnsubscribers = [];
    this.uiDisposables = [];
    const resetGameplayFrame = () => { this.lastGameplayFrameTime = performance.now(); };
    document.addEventListener('visibilitychange', resetGameplayFrame);
    this.uiDisposables.push(() => document.removeEventListener('visibilitychange', resetGameplayFrame));

    this.setupEngineSubscriptions();
    this.setupUIBindings();
    this.syncControlSettingsUI();
    this.updateMobileControlTable();
  }

  setupEngineSubscriptions() {
    this.engineUnsubscribers.push(
      this.engine.on('pause', () => this.sound?.setGameActive(false)),
      this.engine.on('resume', () => {
        this.queueCampaignAdvancement();
        if (!this.engine.isGameOver) this.sound?.setGameActive(true);
      })
    );
    this.engineUnsubscribers.push(
      this.engine.on('pieceSpawn', ({ currentPiece, nextPiece, projectedPiece }) => {
        if (this.input) {
          this.input.cancelPieceDrag();
        }
        this.renderer.renderActivePiece(currentPiece);
        this.renderer.renderGhostPiece(
          projectedPiece,
          currentPiece?.color || 0x00ffff
        );
        if (this.ui) {
          this.ui.updateNextPiece(nextPiece);
        }
      })
    );

    this.engineUnsubscribers.push(
      this.engine.on('pieceMove', ({ currentPiece, projectedPiece }) => {
        this.renderer.renderActivePiece(currentPiece);
        this.renderer.renderGhostPiece(
          projectedPiece,
          currentPiece?.color || 0x00ffff
        );
        if (this.sound) {
          this.sound.playMoveSound(false);
        }
      })
    );

    this.engineUnsubscribers.push(
      this.engine.on('pieceRotate', ({ axis, currentPiece, projectedPiece }) => {
        this.renderer.renderActivePiece(currentPiece);
        this.renderer.renderGhostPiece(
          projectedPiece,
          currentPiece?.color || 0x00ffff
        );
        if (this.sound) {
          this.sound.playRotateSound(axis);
        }
      })
    );

    this.engineUnsubscribers.push(
      this.engine.on('pieceLock', ({ cleared, grid, fixPieceCount }) => {
        if (this.input) {
          this.input.cancelPieceDrag();
        }
        this.renderer.rebuildMergedGridMesh(grid);
        this.renderer.renderActivePiece(null);
        this.renderer.renderGhostPiece(null);
        this.renderer.updateCameraPosition(this.engine.getHighestFilledY());
        this.renderer.updateBaseGridColor(this.engine.linesCleared);

        if (this.ui) {
          this.ui.updatePieceCounter(fixPieceCount, this.engine.fixPieceMax);
          this.ui.updateGridProgress(
            this.engine.getSnapshot(),
            this.engine.getHighestFilledY()
          );
        }
      })
    );

    this.engineUnsubscribers.push(
      this.engine.on('lineClear', ({ cleared, totalCleared, points, score, bonusRewardApplied, bonusMultiplier }) => {
        if (totalCleared > 0) this.renderer.deltaMarker?.advance();
        if (this.sound) {
          const actualLines = cleared.layersClearedY + cleared.linesClearedX + cleared.linesClearedZ;
          this.sound.playLineClearSound(actualLines);
          if (bonusRewardApplied) {
            this.sound.playBonusReward(bonusMultiplier);
          }
        }
        if (this.ui) {
          this.ui.updateScore(score);
          this.ui.showScoreNotification(`+${points} points!`);
          this.ui.updateHighScoreBar(score, this.engine.depth, this.campaignMode);
          if (bonusRewardApplied) {
            this.ui.showBonusReward(bonusMultiplier);
          }
        }
      })
    );

    this.engineUnsubscribers.push(
      this.engine.on('score', ({ score }) => {
        this.queueCampaignAdvancement();
        if (this.ui) {
          this.ui.updateScore(score);
          this.ui.updateHighScoreBar(score, this.engine.depth, this.campaignMode);
          this.updateCampaignProgress();
        }
      })
    );

    this.engineUnsubscribers.push(
      this.engine.on('bonusChallengeStart', (challenge) => {
        if (this.ui) {
          this.ui.showBonusChallenge(challenge);
        }
      })
    );

    this.engineUnsubscribers.push(
      this.engine.on('bonusChallengeTick', (remaining) => {
        if (this.ui) {
          this.ui.updateBonusCountdown(remaining);
        }
      })
    );

    this.engineUnsubscribers.push(
      this.engine.on('bonusChallengeEnd', () => {
        if (this.ui) {
          this.ui.hideBonusChallenge();
        }
      })
    );

    this.engineUnsubscribers.push(
      this.engine.on('speedChange', (speed) => {
        if (this.ui) {
          this.ui.updateSpeed(speed);
        }
        if (this.sound) {
          this.sound.updateTempoForSpeed(speed);
        }
      })
    );

    this.engineUnsubscribers.push(
      this.engine.on('shapesUnlocked', ({ unlockedShapes }) => {
        unlockedShapes.forEach((shape) => {
          if (this.sound) {
            if (shape.name === 'E-Shape') this.sound.playFX('e-shape-unlocked');
            else this.sound.playVoiceMessage(`${shape.name} unlocked!`);
          }
        });
        if (this.campaignMode) {
          this.updateCampaignProgress();
          this.queueCampaignAdvancement();
        }
      })
    );

    this.engineUnsubscribers.push(
      this.engine.on('gameOver', ({ score }) => {
        if (this.audioGameOverHandled) return;
        this.audioGameOverHandled = true;
        const audioRun = this.audioRun;
        this.renderer.rebuildMergedGridMesh(this.engine.grid);
        this.renderer.renderActivePiece(null);
        this.renderer.renderGhostPiece(null);
        if (this.statePublisher) {
          this.statePublisher({ ...this.engine.getObservation(), durationMs: Math.floor(this.gameplayTimeMs || 0), aiAssisted: this.aiAssisted === true });
        }
        if (this.input) {
          this.input.cancelAllGestures();
        }
        if (this.sound) {
          this.sound.setGameActive(false);
          this.sound.playFX('game-over');
        }
        if (this.ui) {
          if(!this.competition)this.ui.setGameOverState(true);
          if (!['human-1x1','human-1xai'].includes(this.resultMode)) {
            let name = 'Player';
            try { name = localStorage.getItem('playerName') || name; } catch {}
            const result = new LocalResult({matchId:this.runId, mode:this.campaignMode ? 'campaign' : 'solo', depth:this.engine.depth, difficulty:this.engine.difficulty, players:[{id:'local-player',name}]});
            result.finish('local-player',{score,durationMs:Math.floor(this.gameplayTimeMs || 0),aiAssisted:this.aiAssisted === true});
            this.ui.showLocalResult?.(result.save());
            this.ui.recordHighScore(
              score,
              this.engine.depth,
              this.engine.difficultyMultiplier,
              this.campaignMode,
              this.campaignStage,
              this.gameplayTimeMs,
              () => {
                if (this.sound && !this.destroyed && audioRun === this.audioRun && !this.audioHighScoreHandled) {
                  this.audioHighScoreHandled = true;
                  this.sound.playHighScoreMessage();
                }
              },
              {aiAssisted:this.aiAssisted === true, matchId:this.runId}
            );
          }
        }
      })
    );
  }

  syncDifficultySettingsUI() {
    if (!this.enableUI) return;
    const locked = this.campaignMode || ['human-1x1', 'human-1xai'].includes(this.resultMode);
    for (const radio of document.querySelectorAll('input[name="difficulty"]')) {
      radio.checked = Number(radio.value) === this.engine.difficultyMultiplier;
      radio.disabled = locked;
    }
    const info = document.getElementById('difficultyInfo');
    if (info) info.textContent = locked
      ? 'Difficulty is controlled by Campaign progression or the match setup.'
      : 'Changes drop speed and scoring immediately. Pulse tempo follows drop speed, not Music.';
  }

  syncControlSettingsUI() {
    this.syncDifficultySettingsUI();
    if (!this.input) return;

    const touchThresholdInput = document.getElementById('touchThreshold');
    const touchThresholdVal = document.getElementById('touchThresholdValue');
    if (touchThresholdInput) touchThresholdInput.value = this.input.touchThreshold;
    if (touchThresholdVal) touchThresholdVal.textContent = this.input.touchThreshold;

    const dragSpeedInput = document.getElementById('dragSpeed');
    const dragSpeedVal = document.getElementById('dragSpeedValue');
    if (dragSpeedInput) dragSpeedInput.value = this.input.pieceMoveSensitivity;
    if (dragSpeedVal) dragSpeedVal.textContent = this.input.pieceMoveSensitivity;

    const autoDropCheckbox = document.getElementById('autoDropOnRelease');
    if (autoDropCheckbox) autoDropCheckbox.checked = this.input.autoDropOnRelease;

    const autoZoomToggle = document.getElementById('autoZoomToggle');
    if (autoZoomToggle) autoZoomToggle.checked = this.renderer.autoZoomEnabled;

    const moveControlsToggle = document.getElementById('moveControlsToggle');
    if (moveControlsToggle) moveControlsToggle.checked = this.input.touchControls;

    const reverseMobileControlsToggle = document.getElementById('reverseMobileControlsToggle');
    if (reverseMobileControlsToggle) {
      reverseMobileControlsToggle.checked = this.input.reverseMobileControls;
    }
    this.applyMobileControlLayout();
    const cameraSensitivity = document.getElementById('cameraSensitivity');
    const cameraValue = document.getElementById('cameraSensitivityValue');
    if (cameraSensitivity) cameraSensitivity.value = this.renderer.cameraSensitivity;
    if (cameraValue) cameraValue.textContent = this.renderer.cameraSensitivity.toFixed(2) + '×';

    const moveWDragToggle = document.getElementById('moveWDragToggle');
    if (moveWDragToggle) moveWDragToggle.checked = this.input.centerDrag;

    const rotateDragToggle = document.getElementById('rotateDragToggle');
    if (rotateDragToggle) rotateDragToggle.checked = this.input.rotateDrag;

    const mouseMode = document.getElementById('mouseRotationMode');
    if (mouseMode) mouseMode.value = this.input.mouseRotationMode;
    const gestureInterval = document.getElementById('mouseGestureInterval');
    if (gestureInterval) gestureInterval.value = this.input.mouseGestureInterval;
    const gestureValue = document.getElementById('mouseGestureIntervalValue');
    if (gestureValue) gestureValue.textContent = this.input.mouseGestureInterval;

    const rotationSpeedInput = document.getElementById('rotationSpeedControl');
    const rotationSpeedVal = document.getElementById('rotationSpeedValue');
    if (rotationSpeedInput) rotationSpeedInput.value = this.input.rotationSpeed;
    if (rotationSpeedVal) rotationSpeedVal.textContent = this.input.rotationSpeed;

    const moveSpeedInput = document.getElementById('moveSpeedControl');
    const moveSpeedVal = document.getElementById('moveSpeedValue');
    if (moveSpeedInput) moveSpeedInput.value = this.input.moveSpeed;
    if (moveSpeedVal) moveSpeedVal.textContent = this.input.moveSpeed;

    const moveAccelerationToggle = document.getElementById('moveAccelerationToggle');
    if (moveAccelerationToggle) moveAccelerationToggle.checked = this.input.moveAcceleration;
  }

  resetControlPreferences() {
    if (!this.input) return;
    this.input.resetControlPreferences();
    this.renderer.cameraSensitivity = 1;
    localStorage.setItem('tetrais_camera_sensitivity', '1');
    this.renderer.autoZoomEnabled = this.input.autoZoom;
    this.syncControlSettingsUI();
    this.updateMobileControlTable();
  }

  applyMobileControlLayout() {
    document.body.classList.toggle('left-handed-mobile', Boolean(this.input?.reverseMobileControls));
  }

  updateMobileControlTable() {
    this.applyMobileControlLayout();
    if (!this.input) return;
    const section = document.querySelector('.control-section');
    if (section) section.hidden = window.innerWidth < 1040 && !this.input.touchControls;
  }

  setupUIBindings() {
    if (!this.enableUI) return;

    const bindClick = (id, fn) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('click', fn);
        this.uiDisposables.push(() => el.removeEventListener('click', fn));
      }
    };

    this.syncDifficultySettingsUI();
    for (const radio of document.querySelectorAll('input[name="difficulty"]')) {
      const onDifficulty = () => {
        if (!radio.checked || this.campaignMode || ['human-1x1', 'human-1xai'].includes(this.resultMode)) {
          this.syncDifficultySettingsUI();
          return;
        }
        const difficulty = { '1': 'easy', '1.5': 'medium', '2': 'hard' }[radio.value];
        if (!difficulty) return;
        this.campaignDifficulty = difficulty;
        this.engine.setDifficulty(difficulty);
        this.syncDifficultySettingsUI();
      };
      radio.addEventListener('change', onDifficulty);
      this.uiDisposables.push(() => radio.removeEventListener('change', onDifficulty));
    }

    const fxButton = document.getElementById('fxSoundButton');
    if (fxButton && this.sound) {
      const syncFXButton = () => {
        fxButton.innerHTML = this.sound.fxMuted
          ? '<i class="fa-solid fa-volume-mute" aria-hidden="true"></i>'
          : '<i class="fa-solid fa-volume-up" aria-hidden="true"></i>';
        fxButton.setAttribute('aria-pressed', String(!this.sound.fxMuted));
        fxButton.setAttribute('aria-label', this.sound.fxMuted ? 'Unmute pulse' : 'Mute pulse');
      };
      syncFXButton();
      bindClick('fxSoundButton', () => {
        this.sound.fxMuted = !this.sound.fxMuted;
        this.sound.savePreferences();
        syncFXButton();
      });
    }

    const presetSelect = document.getElementById('performancePreset');
    const syncPerformance = () => {
      if (presetSelect) presetSelect.value = this.renderer.performancePreset;
      const info = document.getElementById('performanceInfo');
      if (info) info.textContent = `${this.renderer.performancePreset === 'auto' ? 'Auto (High): ' : ''}${this.renderer.targetFPS} FPS target`;
    };
    syncPerformance();
    bindClick('applyPerformanceBtn', () => {
      if (!presetSelect) return;
      this.renderer.applyPerformancePreset(presetSelect.value);
      localStorage.setItem('tetrais_performance_preset', this.renderer.performancePreset);
      syncPerformance();
    });

    const fxVolume = document.getElementById('fxVolumeControl');
    if (fxVolume && this.sound) {
      fxVolume.value = this.sound.fxVolume;
      const onFXVolume = () => { this.sound.fxVolume = Number(fxVolume.value); this.sound.savePreferences(); };
      fxVolume.addEventListener('input', onFXVolume);
      this.uiDisposables.push(() => fxVolume.removeEventListener('input', onFXVolume));
    }
    if (this.sound) {
      const bindFX = (id, event, sync, handler) => {
        const node = document.getElementById(id);
        if (!node) return;
        sync(node);
        const listener = () => handler(node);
        node.addEventListener(event, listener);
        this.uiDisposables.push(() => node.removeEventListener(event, listener));
      };
      bindFX('fxPulseEnabled', 'change', node => { node.checked = this.sound.pulseEnabled; }, node => {
        this.sound.setPulsePreferences({ enabled: node.checked });
      });
      bindFX('gameFXVolume', 'input', node => { node.value = this.sound.gameFXVolume; }, node => {
        this.sound.gameFXVolume = Number(node.value);
        this.sound.savePreferences();
      });
      bindFX('gameFXEnabled', 'change', node => { node.checked = this.sound.gameFXEnabled; }, node => {
        this.sound.setGameFXEnabled(node.checked);
      });
      bindFX('fxPulseStyle', 'change', node => { node.value = this.sound.pulseStyle; }, node => {
        this.sound.setPulsePreferences({ style: node.value });
      });
    }
    const sensitivity = document.getElementById('cameraSensitivity');
    const setCameraSensitivity = (value) => {
      this.renderer.cameraSensitivity = Math.max(.5, Math.min(2, Number(value) || 1));
      localStorage.setItem('tetrais_camera_sensitivity', String(this.renderer.cameraSensitivity));
      this.syncControlSettingsUI();
    };
    if (sensitivity) {
      const onInput = () => setCameraSensitivity(sensitivity.value);
      sensitivity.addEventListener('input', onInput);
      this.uiDisposables.push(() => sensitivity.removeEventListener('input', onInput));
    }
    bindClick('restartButton', () => this.restart());
    bindClick('settingsRestartButton', () => this.restart());
    bindClick('tutorialRestartButton', () => {
      this.closeSettingsModal();
      this.restart();
    });

    if (this.ui?.pauseButtons) {
      this.ui.pauseButtons.forEach((btn) => {
        const handler = () => this.togglePause();
        btn.addEventListener('click', handler);
        this.uiDisposables.push(() => btn.removeEventListener('click', handler));
      });
    }

    bindClick('DropPieceButton', () => {
      if (!this.aiPilotEnabled && !this.engine.isPaused && !this.engine.isGameOver) {
        this.handleAction('hardDrop');
      }
    });

    bindClick('resetControlsButton', () => this.resetControlPreferences());

    const gridDepthSlider = document.getElementById('gridDepthControl');
    if (gridDepthSlider) {
      const onDepth = (e) => {
        const val = parseInt(e.target.value, 10);
        this.setGridDepth(val);
      };
      gridDepthSlider.addEventListener('input', onDepth);
      this.uiDisposables.push(() => gridDepthSlider.removeEventListener('input', onDepth));
    }

    for (const [id, event, setter] of [
      ['mouseRotationMode', 'change', 'setMouseRotationMode'],
      ['mouseGestureInterval', 'input', 'setMouseGestureInterval'],
    ]) {
      const control = document.getElementById(id);
      if (!control || !this.input) continue;
      const change = () => { this.input[setter](control.value); this.syncControlSettingsUI(); };
      control.addEventListener(event, change);
      this.uiDisposables.push(() => control.removeEventListener(event, change));
    }

    // 1. Touch Threshold
    const touchThresholdInput = document.getElementById('touchThreshold');
    if (touchThresholdInput && this.input) {
      const onThreshold = (e) => {
        this.input.setTouchThreshold(e.target.value);
        const display = document.getElementById('touchThresholdValue');
        if (display) display.textContent = this.input.touchThreshold;
      };
      touchThresholdInput.addEventListener('input', onThreshold);
      this.uiDisposables.push(() => touchThresholdInput.removeEventListener('input', onThreshold));
    }

    // 2. Move Sensitivity
    const dragSpeedInput = document.getElementById('dragSpeed');
    if (dragSpeedInput && this.input) {
      const onSensitivity = (e) => {
        this.input.setMoveSensitivity(e.target.value);
        const display = document.getElementById('dragSpeedValue');
        if (display) display.textContent = this.input.pieceMoveSensitivity;
      };
      dragSpeedInput.addEventListener('input', onSensitivity);
      this.uiDisposables.push(() => dragSpeedInput.removeEventListener('input', onSensitivity));
    }

    // 3. Drop piece on release
    const autoDropCheckbox = document.getElementById('autoDropOnRelease');
    if (autoDropCheckbox && this.input) {
      const onAutoDrop = (e) => {
        this.input.setAutoDropOnRelease(e.target.checked);
      };
      autoDropCheckbox.addEventListener('change', onAutoDrop);
      this.uiDisposables.push(() => autoDropCheckbox.removeEventListener('change', onAutoDrop));
    }

    // 4. Enable Auto Zoom
    const autoZoomToggle = document.getElementById('autoZoomToggle');
    if (autoZoomToggle && this.input) {
      const onAutoZoom = (e) => {
        this.renderer.autoZoomEnabled = e.target.checked;
        this.input.setAutoZoom(e.target.checked);
        if (this.cameraController) {
          this.cameraController.command({op:'options',settings:{autoZoom:e.target.checked}});
        } else if (e.target.checked) {
          this.renderer.recoverCameraFraming();
        }
      };
      autoZoomToggle.addEventListener('change', onAutoZoom);
      this.uiDisposables.push(() => autoZoomToggle.removeEventListener('change', onAutoZoom));
    }

    const reverseMobileControlsToggle = document.getElementById('reverseMobileControlsToggle');
    if (reverseMobileControlsToggle && this.input) {
      const onReverseMobileControls = (e) => {
        this.input.setReverseMobileControls(e.target.checked);
        ['#rotate-buttons-float', '.control-section'].forEach((selector) => {
          const panel = document.querySelector(selector);
          if (!panel) return;
          ['left', 'right', 'top', 'bottom', 'transform'].forEach((property) => {
            panel.style[property] = '';
          });
        });
        this.applyMobileControlLayout();
      };
      reverseMobileControlsToggle.addEventListener('change', onReverseMobileControls);
      this.uiDisposables.push(() => reverseMobileControlsToggle.removeEventListener('change', onReverseMobileControls));
    }

    // 5. Controls on Touch screens
    const moveControlsToggle = document.getElementById('moveControlsToggle');
    if (moveControlsToggle && this.input) {
      const onTouchControls = (e) => {
        this.input.setTouchControls(e.target.checked);
        this.updateMobileControlTable();
      };
      moveControlsToggle.addEventListener('change', onTouchControls);
      this.uiDisposables.push(() => moveControlsToggle.removeEventListener('change', onTouchControls));
    }

    // 6. Center button in drag
    const moveWDragToggle = document.getElementById('moveWDragToggle');
    if (moveWDragToggle && this.input) {
      const onCenterDrag = (e) => {
        this.input.setCenterDrag(e.target.checked);
      };
      moveWDragToggle.addEventListener('change', onCenterDrag);
      this.uiDisposables.push(() => moveWDragToggle.removeEventListener('change', onCenterDrag));
    }

    // 7. Rotation drag (X,Y,Z)
    const rotateDragToggle = document.getElementById('rotateDragToggle');
    if (rotateDragToggle && this.input) {
      const onRotateDrag = (e) => {
        this.input.setRotateDrag(e.target.checked);
      };
      rotateDragToggle.addEventListener('change', onRotateDrag);
      this.uiDisposables.push(() => rotateDragToggle.removeEventListener('change', onRotateDrag));
    }

    // 8. Rotation Speed
    const rotationSpeedInput = document.getElementById('rotationSpeedControl');
    if (rotationSpeedInput && this.input) {
      const onRotSpeed = (e) => {
        this.input.setRotationSpeed(e.target.value);
        const display = document.getElementById('rotationSpeedValue');
        if (display) display.textContent = this.input.rotationSpeed;
      };
      rotationSpeedInput.addEventListener('input', onRotSpeed);
      this.uiDisposables.push(() => rotationSpeedInput.removeEventListener('input', onRotSpeed));
    }

    // 9. Move Speed
    const moveSpeedInput = document.getElementById('moveSpeedControl');
    if (moveSpeedInput && this.input) {
      const onMoveSpeed = (e) => {
        this.input.setMoveSpeed(e.target.value);
        const display = document.getElementById('moveSpeedValue');
        if (display) display.textContent = this.input.moveSpeed;
      };
      moveSpeedInput.addEventListener('input', onMoveSpeed);
      this.uiDisposables.push(() => moveSpeedInput.removeEventListener('input', onMoveSpeed));
    }

    // 10. Move acceleration
    const moveAccelerationToggle = document.getElementById('moveAccelerationToggle');
    if (moveAccelerationToggle && this.input) {
      const onMoveAccel = (e) => {
        this.input.setMoveAcceleration(e.target.checked);
      };
      moveAccelerationToggle.addEventListener('change', onMoveAccel);
      this.uiDisposables.push(() => moveAccelerationToggle.removeEventListener('change', onMoveAccel));
    }

    const onResize = () => {
      this.updateMobileControlTable();
    };
    window.addEventListener('resize', onResize);
    this.uiDisposables.push(() => window.removeEventListener('resize', onResize));

    this.setupDirectionButtons();
    this.setupRotateButtons();
    this.setupCameraButtons();
  }

  setupDirectionButtons() {
    const moves = {
      moveUpButton: { dx: 0, dy: 0, dz: -1 },
      moveDownButton: { dx: 0, dy: 0, dz: 1 },
      moveLeftButton: { dx: -1, dy: 0, dz: 0 },
      moveRightButton: { dx: 1, dy: 0, dz: 0 },
      moveWButton: { dx: 0, dy: -1, dz: 0 },
      moveUpLeftButton: { dx: -1, dz: -1 },
      moveUpRightButton: { dx: 1, dz: -1 },
      moveDownLeftButton: { dx: -1, dz: 1 },
      moveDownRightButton: { dx: 1, dz: 1 },
    };

    for (const [id, delta] of Object.entries(moves)) {
      const btn = document.getElementById(id);
      if (btn && this.input) {
        const isDiagonal = delta.dy === undefined && delta.dx !== undefined && delta.dz !== undefined;
        this.input.bindRepeatButton(
          btn,
          isDiagonal ? 'moveDiagonal' : 'move',
          delta,
          {
            initialDelay: 100,
            getDelay: () => this.input.moveSpeed,
            useAcceleration: () => this.input.moveAcceleration,
          }
        );
      }
    }

    // Drag-across buttons support on control table
    const controlTable = document.getElementById('controlTable');
    if (controlTable && this.input) {
      let isTableDragging = false;
      let activeBtnId = null;

      const getButtonFromPoint = (x, y) => {
        const elements = document.elementsFromPoint(x, y);
        for (const el of elements) {
          if (el.id && moves[el.id]) return el.id;
          const parentBtn = el.closest ? el.closest('.control-table-btn') : null;
          if (parentBtn && moves[parentBtn.id]) return parentBtn.id;
        }
        return null;
      };

      const executeButtonAction = (btnId) => {
        if (!moves[btnId] || this.engine.isPaused || this.engine.isGameOver) return;
        if (btnId === 'moveWButton' && !this.input.centerDrag) return;

        const delta = moves[btnId];
        const isDiagonal = delta.dy === undefined && delta.dx !== undefined && delta.dz !== undefined;
        if (isDiagonal) {
          this.handleAction('moveDiagonal', delta);
        } else {
          this.handleAction('move', delta);
        }
      };

      const onPointerDown = (e) => {
        if (e.button !== 0 || this.engine.isPaused || this.engine.isGameOver) return;
        const btnId = getButtonFromPoint(e.clientX, e.clientY);
        if (btnId) {
          isTableDragging = true;
          activeBtnId = btnId;
        }
      };

      const onPointerMove = (e) => {
        if (!isTableDragging || this.engine.isPaused || this.engine.isGameOver) return;
        const btnId = getButtonFromPoint(e.clientX, e.clientY);
        if (btnId && btnId !== activeBtnId) {
          activeBtnId = btnId;
          executeButtonAction(btnId);
        }
      };

      const onPointerEnter = (e) => {
        if (!isTableDragging || this.engine.isPaused || this.engine.isGameOver) return;
        const btnId = e.currentTarget.id;
        if (btnId !== activeBtnId) {
          activeBtnId = btnId;
          executeButtonAction(btnId);
        }
      };

      const onPointerEnd = () => {
        isTableDragging = false;
        activeBtnId = null;
      };

      Object.keys(moves).forEach((id) => {
        document.getElementById(id)?.addEventListener('pointerenter', onPointerEnter);
      });
      controlTable.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerEnd);
      window.addEventListener('pointercancel', onPointerEnd);

      this.uiDisposables.push(() => {
        Object.keys(moves).forEach((id) => {
          document.getElementById(id)?.removeEventListener('pointerenter', onPointerEnter);
        });
        controlTable.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerEnd);
        window.removeEventListener('pointercancel', onPointerEnd);
      });
    }
  }

  setupRotateButtons() {
    const rotations = {
      rotateXButton: 'x',
      rotateYButton: 'y',
      rotateZButton: 'z',
    };

    for (const [id, axis] of Object.entries(rotations)) {
      const btn = document.getElementById(id);
      if (btn && this.input) {
        this.input.bindRepeatButton(btn, 'rotate', axis, {
          initialDelay: 150,
          getDelay: () => this.input.rotationSpeed,
          useAcceleration: false,
        });
      }
    }

    // Drag-across rotation buttons when rotateDrag is enabled
    const rotateButtonsFloat = document.getElementById('rotate-buttons-float');
    if (rotateButtonsFloat && this.input) {
      let isRotateDragging = false;
      let activeRotateBtnId = null;

      const getRotateButtonFromPoint = (x, y) => {
        const elements = document.elementsFromPoint(x, y);
        for (const el of elements) {
          if (el.id && rotations[el.id]) return el.id;
          const parentBtn = el.closest ? el.closest('.game-rotate-btn') : null;
          if (parentBtn && rotations[parentBtn.id]) return parentBtn.id;
        }
        return null;
      };

      const onPointerDown = (e) => {
        if (e.button !== 0 || !this.input.rotateDrag || this.engine.isPaused || this.engine.isGameOver) return;
        const btnId = getRotateButtonFromPoint(e.clientX, e.clientY);
        if (btnId) {
          isRotateDragging = true;
          activeRotateBtnId = btnId;
        }
      };

      const onPointerMove = (e) => {
        if (!isRotateDragging || !this.input.rotateDrag || this.engine.isPaused || this.engine.isGameOver) return;
        const btnId = getRotateButtonFromPoint(e.clientX, e.clientY);
        if (btnId && btnId !== activeRotateBtnId) {
          activeRotateBtnId = btnId;
          const axis = rotations[btnId];
          if (axis) {
            this.handleAction('rotate', axis);
          }
        }
      };

      const onPointerEnter = (e) => {
        if (!isRotateDragging || !this.input.rotateDrag || this.engine.isPaused || this.engine.isGameOver) return;
        const btnId = e.currentTarget.id;
        if (btnId === activeRotateBtnId || !rotations[btnId]) return;
        activeRotateBtnId = btnId;
        this.handleAction('rotate', rotations[btnId]);
      };

      const onPointerEnd = () => {
        isRotateDragging = false;
        activeRotateBtnId = null;
      };

      Object.keys(rotations).forEach((id) => {
        document.getElementById(id)?.addEventListener('pointerenter', onPointerEnter);
      });
      rotateButtonsFloat.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerEnd);
      window.addEventListener('pointercancel', onPointerEnd);

      this.uiDisposables.push(() => {
        Object.keys(rotations).forEach((id) => {
          document.getElementById(id)?.removeEventListener('pointerenter', onPointerEnter);
        });
        rotateButtonsFloat.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerEnd);
        window.removeEventListener('pointercancel', onPointerEnd);
      });
    }
  }

  setupCameraButtons() {
    const rotateControl = document.getElementById('rotate-control');
    const zoomControl = document.getElementById('zoom-control');

    if (rotateControl) {
      let isRotating = false;
      let startX = 0;
      let startY = 0;

      const onStart = (e) => {
        e.preventDefault();
        isRotating = true;
        const pt = e.touches ? e.touches[0] : e;
        startX = pt.clientX;
        startY = pt.clientY;
        rotateControl.classList.add('active');
      };

      const onMove = (e) => {
        if (!isRotating) return;
        const pt = e.touches ? e.touches[0] : e;
        const dx = pt.clientX - startX;
        const dy = pt.clientY - startY;
        startX = pt.clientX;
        startY = pt.clientY;

        this.renderer.orbitCamera(dx, dy);
      };

      const onEnd = () => {
        if (isRotating) {
          isRotating = false;
          rotateControl.classList.remove('active');
        }
      };

      rotateControl.addEventListener('pointerdown', onStart);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onEnd);
      window.addEventListener('pointercancel', onEnd);

      this.uiDisposables.push(() => {
        rotateControl.removeEventListener('pointerdown', onStart);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onEnd);
        window.removeEventListener('pointercancel', onEnd);
      });
    }

    if (zoomControl) {
      let isZooming = false;
      let startY = 0;

      const onStart = (e) => {
        e.preventDefault();
        isZooming = true;
        const pt = e.touches ? e.touches[0] : e;
        startY = pt.clientY;
        zoomControl.classList.add('active');
      };

      const onMove = (e) => {
        if (!isZooming) return;
        const pt = e.touches ? e.touches[0] : e;
        const dy = pt.clientY - startY;
        startY = pt.clientY;

        this.renderer.zoomCamera(dy);
      };

      const onEnd = () => {
        if (isZooming) {
          isZooming = false;
          zoomControl.classList.remove('active');
        }
      };

      zoomControl.addEventListener('pointerdown', onStart);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onEnd);
      window.addEventListener('pointercancel', onEnd);

      this.uiDisposables.push(() => {
        zoomControl.removeEventListener('pointerdown', onStart);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onEnd);
        window.removeEventListener('pointercancel', onEnd);
      });
    }
  }

  setAIPilot(enabled) {
    this.aiPilotEnabled = enabled;
    if (enabled) this.aiAssisted = true;
    if (this.ui) this.ui.scoreAssisted = this.aiAssisted === true;
    this.input?.setActive(true);
    this.input?.setPieceControlsEnabled(!enabled);
    if (!this.isOpponent && typeof document !== 'undefined') {
      document.body.classList.toggle('ai-pilot-active', enabled);
    }
    this.lastTickTime = performance.now();
  }

  handleAction(action, data) {
    if(this.competition&&['move','moveDiagonal','rotate','hardDrop'].includes(action)){
      let command={type:action};
      if(action==='rotate')command.axis=data;
      if(action==='move'||action==='moveDiagonal'){const move=this.engine.getCameraRelativeMove(data.dx,data.dz,this.renderer.spherical.theta);command={type:action,dx:move.x,dz:move.z};if(action==='move')command.dy=data.dy||0;}
      return this.competition.submit?.(command)??false;
    }
    if (this.aiPilotEnabled && !['cameraOrbit', 'cameraZoom', 'togglePause', 'toggleSettings'].includes(action)) return false;
    let result;
    switch (action) {
      case 'move':
        result = this.engine.movePiece(
          data.dx,
          data.dy,
          data.dz,
          this.renderer.spherical.theta
        );
        break;
      case 'moveDiagonal':
        result = this.engine.movePieceDiagonal(
          data.dx,
          data.dz,
          this.renderer.spherical.theta
        );
        break;
      case 'rotate':
        result = this.engine.rotatePiece(data);
        break;
      case 'hardDrop':
        result = !!this.engine.currentPiece && !this.engine.isPaused && !this.engine.isGameOver;
        if (result) this.engine.hardDrop();
        break;
      case 'cameraOrbit':
        this.renderer.orbitCamera(data.dx, data.dy);
        break;
      case 'cameraZoom':
        this.renderer.zoomCamera(data.deltaY);
        break;
      case 'togglePause':
        this.togglePause();
        break;
      case 'restart':
        this.restart();
        break;
      case 'toggleMusic':
        this.toggleBackgroundMusic();
        break;
      case 'toggleSettings':
        this.toggleSettingsModal();
        break;
      default:
        break;
    }
    if (result && ['move', 'moveDiagonal', 'rotate', 'hardDrop'].includes(action)) {
      this.onHumanAction(action, data);
    }
    return result;
  }

  togglePause() {
    if(this.competition){this.competition.pause?.(!this.competition.isPaused?.());return;}
    if (this.engine.isGameOver) return;

    if (this.engine.isPaused) {
      this.engine.resume();
      if (this.ui) this.ui.setPauseState(false);
    } else {
      if (this.input) this.input.cancelAllGestures();
      this.engine.pause();
      if (this.ui) this.ui.setPauseState(true);
    }
  }

  openSettingsModal() {
    const ts = document.getElementById('tutorial-screen');
    if (!ts) return;
    if (document.documentElement?.dataset.tetraisLayout === 'desktop') {
      delete document.documentElement.dataset.panelClosed;
      document.querySelector('[data-panel-view][aria-pressed="true"]')?.focus();
      this.renderer?.handleResize();
      return;
    }
    if (ts.style.display === 'flex') return;
    this.wasPausedBeforeSettings = this.competition?!!this.competition.isPaused?.():this.engine.isPaused;
    if (!this.wasPausedBeforeSettings) {
      this.togglePause();
    }
    if (this.input) {
      this.input.cancelAllGestures();
    }
    ts.style.display = 'flex';
    this.syncControlSettingsUI();
    document.querySelector('[data-panel-view][aria-pressed="true"]')?.focus();
  }

  closeSettingsModal() {
    const ts = document.getElementById('tutorial-screen');
    if (!ts || ts.style.display !== 'flex') return;
    ts.style.display = 'none';
    document.getElementById('settingsButton')?.focus();
    const arena=document.getElementById('arenaStage');
    if (!this.wasPausedBeforeSettings && (this.competition?this.competition.isPaused?.():this.engine.isPaused) && (!arena || arena.hidden)) {
      this.togglePause();
    }
  }

  toggleSettingsModal() {
    const ts = document.getElementById('tutorial-screen');
    if (!ts) return;
    if (ts.style.display === 'flex') {
      this.closeSettingsModal();
    } else {
      this.openSettingsModal();
    }
  }

  toggleBackgroundMusic() {
    document.getElementById('tutorialMusicButton')?.click();
  }

  setGridDepth(depth) {
    if (this.input) {
      this.input.cancelAllGestures();
    }
    this.gridDepth = depth;
    this.engine.setGridDepth(depth);
    this.renderer.setGridDepth(depth);
    const depthSlider = document.getElementById('gridDepthControl');
    const display = document.getElementById('gridDepthValue');
    if (depthSlider) depthSlider.value = depth;
    if (display) display.textContent = depth;
    if (!this.campaignMode) localStorage.setItem('tetrais_grid_depth', String(depth));
    if (this.ui) this.ui.updateHighScoreDisplay(depth, this.campaignMode, this.campaignStage);
    this.restart();
  }

  start() {
    this.runId = newResultId();
    this.aiAssisted = this.aiPilotEnabled === true || (this.campaignMode && this.aiAssisted === true);
    if (this.ui) this.ui.scoreAssisted = this.aiAssisted === true;
    this.gameplayTimeMs = 0;
    this.lastGameplayFrameTime = performance.now();
    this.audioRun = (this.audioRun || 0) + 1;
    this.audioGameOverHandled = false;
    this.audioHighScoreHandled = false;
    this.sound?.setGameActive(false);
    if (this.input) {
      this.input.cancelAllGestures();
    }

    // 1. Prepare and clean renderer view first
    this.renderer.cleanup();
    this.renderer.rebuildMergedGridMesh(this.engine.grid);
    this.renderer.updateCameraPosition();
    this.renderer.updateBaseGridColor(0);

    // 2. Start engine, which creates active piece and emits pieceSpawn
    if(!this.competition)this.engine.start();
    else {this.renderObservation(this.engine.getObservation());this.ui?.updateNextPiece(this.engine.nextPieceShape);}
    this.cameraController?.publish();

    // 3. Sync UI state
    if (this.ui) {
      this.ui.updateScore(0);
      this.ui.updatePieceCounter(0, this.engine.fixPieceMax);
      this.ui.updateGridProgress(this.engine.getSnapshot(),this.engine.getHighestFilledY());
      this.ui.updateSpeed(this.engine.gameSpeed);
      this.ui.updateHighScoreBar(0, this.engine.depth, this.campaignMode);
      this.ui.updateHighScoreDisplay(this.engine.depth, this.campaignMode, this.campaignStage);
      this.ui.setGameOverState(false);
      this.ui.setPauseState(false);
      this.updateCampaignProgress();
    }

    this.lastTickTime = performance.now();
    this.lastFrameRenderTime = performance.now();

    if (this.sound) {
      this.sound.updateTempoForSpeed(this.engine.gameSpeed);
      this.sound.setGameActive(true);
    }

    this.loop = this.loop.bind(this);
    cancelAnimationFrame(this.animationFrameId);
    this.animationFrameId = requestAnimationFrame(this.loop);
  }

  restoreCampaign(save) {
    const validated = new CampaignSaveManager(null).validate(save);
    this.runId = newResultId();
    this.aiAssisted = validated.aiAssisted !== false;
    this.gameplayTimeMs = validated.gameplayTimeMs ?? 0;
    this.lastGameplayFrameTime = performance.now();
    this.audioRun = (this.audioRun || 0) + 1;
    this.audioGameOverHandled = false;
    this.audioHighScoreHandled = false;
    const payload = JSON.parse(JSON.stringify(validated.engine));
    payload.state.isPaused = true;
    this.input?.cancelAllGestures();
    cancelAnimationFrame(this.animationFrameId);
    this.campaignMode = true;
    this.campaignStages = CAMPAIGN_STAGES;
    this.campaignStage = payload.state.campaignStage;
    this.campaignDifficulty = payload.state.difficulty;
    this.gridDepth = payload.state.depth;
    this.engine.deserialize(payload);
    if (this.sound) {
      this.sound.setGameActive(false);
      this.sound.updateTempoForSpeed(this.engine.gameSpeed);
    }
    this.engine.updateProjectedPiece();
    this.renderer.setGridDepth(this.gridDepth);
    this.renderObservation(this.engine.getObservation());
    if (this.ui) {
      this.ui.updateNextPiece(this.engine.nextPieceShape);
      this.ui.updateScore(this.engine.score);
      this.ui.updatePieceCounter(this.engine.fixPieceCount, this.engine.fixPieceMax);
      this.ui.updateSpeed(this.engine.gameSpeed);
      this.ui.updateGridProgress(this.engine.getSnapshot(), this.engine.getHighestFilledY());
      this.ui.updateHighScoreBar(this.engine.score, this.engine.depth, this.campaignMode);
      this.ui.updateHighScoreDisplay(this.engine.depth, true, this.campaignStage);
      this.ui.setGameOverState(this.engine.isGameOver);
      this.ui.setPauseState(!this.engine.isGameOver);
      this.ui.hideBonusChallenge();
      if (this.engine.currentBonusChallenge) this.ui.showBonusChallenge(this.engine.currentBonusChallenge);
      this.updateCampaignProgress();
    }
    this.syncControlSettingsUI();
    this.lastTickTime = performance.now();
    this.lastFrameRenderTime = performance.now();
    this.loop = this.loop.bind(this);
    this.animationFrameId = requestAnimationFrame(this.loop);
  }

  restart() {
    if(this.competition){this.competition.restart?.();return;}
    if (this.input) {
      this.input.cancelAllGestures();
    }
    cancelAnimationFrame(this.animationFrameId);
    this.start();
  }

  renderObservation(observation) {
    if (!observation || !this.renderer) return;
    if (Number.isInteger(observation.depth) && observation.depth !== this.renderer.depth) {
      this.renderer.setGridDepth(observation.depth);
    }
    const grid = observation.grid || {};
    const highestY = Object.keys(grid).reduce((highest, key) => {
      const y = Number(key.split(',')[1]);
      return Number.isFinite(y) ? Math.max(highest, y) : highest;
    }, -this.engine.height / 2 - 3);
    this.renderer.rebuildMergedGridMesh(grid);
    this.renderer.renderActivePiece(observation.currentPiece || null);
    this.renderer.renderGhostPiece(
      observation.projectedPiece || [],
      observation.currentPiece?.color || 0x00ffff
    );
    this.renderer.updateCameraPosition(highestY);
    this.renderer.updateBaseGridColor(observation.linesCleared || 0);
    this.renderer.render(performance.now());
  }

  loop(timestamp) {
    if (this.engine.isGameOver) return;
    this.animationFrameId = requestAnimationFrame(this.loop);

    const elapsed = Math.max(0, timestamp - (this.lastGameplayFrameTime ?? timestamp));
    this.lastGameplayFrameTime = timestamp;
    if (!this.engine.isPaused) {
      if (!document.hidden) this.gameplayTimeMs = (this.gameplayTimeMs || 0) + elapsed;
      if (!this.competition && timestamp - this.lastTickTime > this.engine.gameSpeed) {
        this.lastTickTime = timestamp;
        this.engine.tick();
      }

      if (timestamp - this.lastFrameRenderTime >= this.renderer.frameInterval) {
        this.lastFrameRenderTime = timestamp;
        this.renderer.render(timestamp);
      }
      if (
        this.statePublisher &&
        timestamp - this.lastStatePublishTime >= this.statePublishInterval
      ) {
        this.lastStatePublishTime = timestamp;
        this.statePublisher({ ...this.engine.getObservation(), durationMs: Math.floor(this.gameplayTimeMs || 0), aiAssisted: this.aiAssisted === true });
      }
    } else if (
      this.cameraController?.settings.autoRotate && !this.renderer.reducedMotion && !document.hidden &&
      (!document.getElementById('arenaStage') || document.getElementById('arenaStage').hidden) &&
      timestamp - this.lastFrameRenderTime >= this.renderer.frameInterval
    ) {
      // Presentation can orbit a paused board without ticking its simulation.
      this.lastFrameRenderTime = timestamp;
      this.renderer.render(timestamp);
    }
  }

  updateCampaignProgress() {
    this.syncDifficultySettingsUI();
    if (!this.ui) return;
    const stage = this.campaignStages[this.campaignStage - 1] || this.campaignStages[0];
    const diff = CAMPAIGN_DIFFICULTY_MAP[this.campaignDifficulty] || CAMPAIGN_DIFFICULTY_MAP.easy;
    this.ui.updateCampaignIndicator(
      this.campaignMode,
      this.campaignStage,
      this.campaignStages.length,
      this.engine.depth,
      this.engine.campaignShapesUnlocked,
      stage.unlockRequired,
      diff.label,
      this.engine.score,
      stage.targetScore
    );
  }

  queueCampaignAdvancement() {
    if (!this.campaignMode || this.campaignAdvanceQueued) return;
    this.campaignAdvanceQueued = true;
    // Finish the current lock/bonus before restarting into the next stage.
    queueMicrotask(() => {
      this.campaignAdvanceQueued = false;
      if (!this.destroyed) this.checkCampaignAdvancement();
    });
  }

  checkCampaignAdvancement() {
    if (!this.campaignMode) return;
    const stage = this.campaignStages[this.campaignStage - 1];
    if (stage.targetScore !== undefined ? this.engine.score >= stage.targetScore : this.engine.campaignShapesUnlocked >= stage.unlockRequired) {
      if (this.campaignStage === this.campaignStages.length) {
        const currentDiff = CAMPAIGN_DIFFICULTY_MAP[this.campaignDifficulty];
        this.campaignDifficulty = currentDiff.next;
        this.campaignStage = 1;
        this.engine.campaignShapesUnlocked = 0;
        this.engine.campaignStage = 1;
        this.engine.setDifficulty(this.campaignDifficulty);
        this.setGridDepth(this.campaignStages[0].depth);
      } else {
        this.campaignStage++;
        this.engine.campaignStage = this.campaignStage;
        this.engine.campaignShapesUnlocked = 0;
        const nextStage = this.campaignStages[this.campaignStage - 1];
        this.setGridDepth(nextStage.depth);
      }
      this.updateCampaignProgress();
    }
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.animationFrameId);
    for (const unsub of this.engineUnsubscribers) {
      try {
        unsub();
      } catch (err) {}
    }
    this.engineUnsubscribers = [];

    for (const dispose of this.uiDisposables) {
      try {
        dispose();
      } catch (err) {}
    }
    this.uiDisposables = [];

    this.competitorHUD?.destroy();
    this.cameraController?.destroy();
    if (this.engine && !this.competition) this.engine.destroy();
    if (this.input) this.input.destroy();
    if (this.renderer) this.renderer.destroy();
    if (this.ui) this.ui.destroy();
    if (this.sound) this.sound.destroy();
  }
}
