import { applyAgentAction, findBestPlacement, getBonusContext } from './environment.js';
import { parseAICommand } from './chat.js';

const REACTION_DELAY_MS = { easy: 650, medium: 420, hard: 240 };
const POLL_DELAY_MS = 40;

export class AIPilot {
  constructor(getGame, onStatus = () => {}, options = {}) {
    this.getGame = getGame;
    this.onStatus = onStatus;
    this.singlePiece = options.singlePiece === true;
    this.releaseFraction = 1 / 3;
    this.adaptiveStart = options.adaptiveStart !== false;
    this.onFractionChange = options.onFractionChange || (() => {});
    this.onPieceComplete = options.onPieceComplete || (() => {});
    this.running = false;
    this.runToken = 0;
    this.lastHumanActionAt = null;
    this.humanReactionSamples = [];
    this.speedMultiplier = 1;
    this.wrongActionsRemaining = 0;
  }

  setReleaseFraction(value) {
    const fraction = Number(value);
    if (![1/4, 1/3, 1/2, 2/3, 3/4].includes(fraction)) return false;
    this.releaseFraction = fraction;
    this.onFractionChange(fraction);
    return true;
  }

  getStartMetrics(engine) {
    const top = engine.height / 2 - 1;
    const floor = -engine.height / 2;
    // Only locked grid cells count, never the active piece or its landing ghost.
    const stackTop = Math.max(floor, ...Object.keys(engine.grid).map(key => Number(key.split(',')[1])));
    const availableHeight = Math.max(0, top - stackTop);
    const blocks = engine.currentPiece?.blocks || [];
    const span = blocks.length ? Math.max(...blocks.map(b => b.y)) - Math.min(...blocks.map(b => b.y)) : 0;
    const preparationSteps = Math.ceil((this.getReactionDelay(engine.difficulty) + 250) / Math.max(100, engine.gameSpeed)) + 1;
    const fractionThreshold = Math.ceil(top - availableHeight * this.releaseFraction) || 0;
    const threshold = this.adaptiveStart
      ? Math.min(top, Math.max(fractionThreshold, stackTop + span + preparationSteps))
      : Math.floor(top - (engine.height - 1) * this.releaseFraction);
    return { stackTop, top, availableHeight, threshold, fractionThreshold,
      effectiveFraction: availableHeight ? Math.max(0, (top - threshold) / availableHeight) : 0 };
  }

  getReleaseY(engine) { return this.getStartMetrics(engine).threshold; }

  isWaitingForDescent(engine) {
    if (!engine.currentPiece || !engine.canMove(0, -1, 0)) return false;
    return Math.max(...engine.currentPiece.blocks.map(block => block.y)) > this.getReleaseY(engine);
  }

  setSpeedMultiplier(multiplier) {
    this.speedMultiplier = Math.max(0.25, Math.min(4, Number(multiplier) || 1));
    return this.speedMultiplier;
  }

  queueWrongActions(count) {
    this.wrongActionsRemaining = Math.min(20, this.wrongActionsRemaining + Math.max(0, Math.floor(Number(count) || 0)));
    return this.wrongActionsRemaining;
  }

  getChatContext() {
    const game = this.getGame();
    const engine = game?.engine;
    if (!engine) return { available: false, running: this.running };
    const plan = findBestPlacement(engine);
    const piece = engine.currentPiece;
    return {
      available: true, controller: 'local heuristic', running: this.running,
      paused: engine.isPaused, gameOver: engine.isGameOver,
      score: engine.score, depth: engine.depth, difficulty: engine.difficulty,
      pieceId: piece?.pieceId ?? null, speedMultiplier: this.speedMultiplier,
      wrongActionsRemaining: this.wrongActionsRemaining,
      waitingForDescent: this.isWaitingForDescent(engine),
      releaseY: this.getReleaseY(engine), releaseFraction: this.releaseFraction,
      actionStart: this.getStartMetrics(engine),
      strategy: 'Compare reachable placements, favor clear units and bonus completion, then line progress and stack safety. Consider both Z directions and Z rotations.',
      nextAction: plan && !this.wrongActionsRemaining ? (plan.actions[0] || { type: 'hardDrop' }) : null,
      expectedXLines: plan?.completedXLines ?? 0, expectedZLines: plan?.completedZLines ?? 0,
      perpendicularClear: plan?.perpendicularClear ?? false,
      bonus: getBonusContext(engine),
      expectedBonusCompletion: plan?.bonusCompleted ?? false,
      estimatedBonusPoints: plan?.estimatedBonusPoints ?? 0,
    };
  }

  handleChatCommand(text, { canControl = true } = {}) {
    const command = parseAICommand(text);
    if (!command) return null;
    if (!canControl) return 'Local Pilot commands are unavailable in a match. Use the separate opponent chat.';
    if (command.type === 'invalid') return command.message;
    const game = this.getGame();
    if (!game || game.engine.isGameOver) return 'Start a playable solo game before using Pilot commands.';
    if (command.type === 'fraction') {
      if (!this.adaptiveStart) return 'Action-start preferences belong to the solo Pilot, not the AI opponent.';
      this.setReleaseFraction(command.fraction);
      return 'Pilot action start: '+command.label+' of available height; low headroom starts earlier, not a forced drop.';
    }
    if (command.type === 'strategy') {
      const context = this.getChatContext();
      const next = context.nextAction ? JSON.stringify(context.nextAction) : 'no fixed next action (a deliberate mistake may be selected)';
      const label = new Map([[1/4,'1/4'],[1/3,'1/3'],[1/2,'1/2'],[2/3,'2/3'],[3/4,'3/4']]).get(this.releaseFraction);
      return 'Pilot starts at '+label+' of available height (effective '+context.actionStart.effectiveFraction.toFixed(2)+', Y '+context.releaseY+'); it favors clears, bonuses and stack safety. Proposed next action: '+next+'; expected clears '+context.expectedXLines+' X / '+context.expectedZLines+' Z'+(context.bonus.active ? '; bonus '+context.bonus.challenge.reward+'x, '+context.bonus.challenge.remaining+'s remaining, '+(context.expectedBonusCompletion?'completion predicted':'no completion predicted') : '; no active bonus')+(context.paused?' (paused)':!context.running?' (Pilot stopped)':'')+'.';
    }
    if (command.type === 'speed') {
      return 'Pilot pacing set to ' + this.setSpeedMultiplier(this.speedMultiplier * command.factor).toFixed(2) + 'x (range 0.25x to 4x).';
    }
    if (command.type === 'mistakes') return this.queueWrongActions(command.count) + ' deliberate mistake(s) queued for Pilot.';
    if (!this.running) return 'Start AI Pilot with its button before pausing or resuming it.';
    const paused = command.type === 'pause';
    if (game.engine.isPaused !== paused) game.togglePause();
    if (game.engine.isPaused !== paused) return 'The game cannot change pause state right now.';
    this.onStatus(paused ? 'Pilot paused with the game' : 'Pilot resumed');
    return paused ? 'Game and AI Pilot paused. Use resume to continue.' : 'Game and AI Pilot resumed.';
  }

  start({ preserveHumanPace = false } = {}) {
    const game = this.getGame();
    if (!game) throw new Error('Start a game before enabling AI Pilot.');
    if(game.competition)throw new Error('Human race input stays with the player.');
    if (game.engine.isGameOver) throw new Error('Restart the game before enabling AI Pilot.');
    if (game.engine.isPaused) throw new Error('Resume the game before enabling AI Pilot.');
    if (this.running) return;
    if (!preserveHumanPace) {
      this.lastHumanActionAt = null;
      this.humanReactionSamples = [];
    }
    this.removeRestartListener?.();
    this.removeRestartListener = game.engine.on('stateChange', () => this.stop('Pilot stopped: game restarted'));
    this.running = true;
    const token = ++this.runToken;
    game.setAIPilot(true);
    this.onStatus('Waiting for the piece to descend');
    this.run(token);
  }

  stop(status = 'Stopped') {
    this.running = false;
    this.removeRestartListener?.();
    this.removeRestartListener = null;
    this.runToken++;
    this.getGame()?.setAIPilot(false);
    this.onStatus(status);
  }

  recordHumanAction(timestamp = performance.now()) {
    if (this.lastHumanActionAt !== null) {
      const interval = timestamp - this.lastHumanActionAt;
      if (interval >= 40 && interval <= 2500) {
        this.humanReactionSamples.push(Math.min(1200, Math.max(120, interval)));
        if (this.humanReactionSamples.length > 5) this.humanReactionSamples.shift();
        this.onStatus('Matching human pace: ' + this.getReactionDelay() + 'ms');
      }
    }
    this.lastHumanActionAt = timestamp;
  }

  getReactionDelay(difficulty = 'easy') {
    if (this.humanReactionSamples.length) {
      const total = this.humanReactionSamples.reduce((sum, sample) => sum + sample, 0);
      return Math.max(40, Math.round(total / this.humanReactionSamples.length / this.speedMultiplier));
    }
    return Math.max(40, Math.round((REACTION_DELAY_MS[difficulty] || REACTION_DELAY_MS.easy) / this.speedMultiplier));
  }

  async run(token) {
    let singleTurnPiece = null;
    let actingPiece = null;
    const initialEngine = this.getGame()?.engine;
    try {
      while (this.running && token === this.runToken) {
        const game = this.getGame();
        if (!game || game.engine.isGameOver) {
          this.stop('Game over');
          return;
        }

        const engine = game.engine;
        if (engine !== initialEngine) { this.stop('Pilot stopped: game changed'); return; }
        if (engine.isPaused) {
          actingPiece = null;
          await new Promise((resolve) => setTimeout(resolve, POLL_DELAY_MS));
          continue;
        }
        const pieceId = engine.currentPiece?.pieceId;
        if (!pieceId) {
          await new Promise(resolve => setTimeout(resolve, POLL_DELAY_MS));
          continue;
        }
        const activePiece = engine.currentPiece;
        if (this.singlePiece) {
          if (singleTurnPiece === null) {
            singleTurnPiece = engine.currentPiece;
          } else if (singleTurnPiece !== engine.currentPiece) {
            if (engine.isGameOver) this.stop('Game over');
            else {
              this.stop('Player 1 turn');
              this.onPieceComplete();
            }
            return;
          }
        }

        while (
          this.running &&
          token === this.runToken &&
          !engine.isPaused &&
          engine.currentPiece === activePiece &&
          actingPiece !== activePiece &&
          this.isWaitingForDescent(engine)
        ) {
          await new Promise((resolve) => setTimeout(resolve, POLL_DELAY_MS));
        }
        if (!this.running || token !== this.runToken) return;
        if (engine.isPaused || engine.currentPiece !== activePiece) continue;
        actingPiece = activePiece;
        const metrics = this.getStartMetrics(engine);
        const bottom = Math.min(...activePiece.blocks.map(block => block.y));
        const reactionDelay = this.adaptiveStart
          ? Math.min(this.getReactionDelay(engine.difficulty), Math.max(0, (bottom - metrics.stackTop - 2) * engine.gameSpeed - 250))
          : this.getReactionDelay(engine.difficulty);
        // Poll cancellably rather than sleeping through pause/restart or a lock.
        for (let remaining = reactionDelay; remaining > 0 && this.running && token === this.runToken && !engine.isPaused && engine.currentPiece === activePiece; remaining -= POLL_DELAY_MS) {
          await new Promise(resolve => setTimeout(resolve, Math.min(remaining, POLL_DELAY_MS)));
        }
        if (!this.running || token !== this.runToken) return;
        if (engine.isPaused || engine.currentPiece !== activePiece) continue;

        const placement = findBestPlacement(engine);
        if (!placement) {
          this.stop('No legal placement');
          return;
        }
        this.onStatus(
          placement.bonusCompleted
            ? 'Targeting bonus: ' + engine.currentBonusChallenge.description
            : placement.perpendicularClear
            ? 'Completing perpendicular X/Z lines'
            : placement.completedXLines + placement.completedZLines > 0
              ? 'Completing ' + placement.completedXLines + ' X / ' + placement.completedZLines + ' Z lines'
              : placement.lineProgress > 0
                ? 'Filling line gaps'
                : 'Positioning piece'
        );

        let nextAction = placement.actions[0] || { type: 'hardDrop' };
        if (this.wrongActionsRemaining > 0) {
          const optimalKey = JSON.stringify(nextAction);
          const alternatives = engine.getLegalActions().filter((action) => JSON.stringify(action) !== optimalKey);
          if (alternatives.length > 0) {
            nextAction = alternatives[Math.floor(Math.random() * alternatives.length)];
            this.wrongActionsRemaining--;
            this.onStatus('Deliberate mistake (' + this.wrongActionsRemaining + ' left)');
          }
        }
        if (!applyAgentAction(engine, nextAction) && nextAction.type !== 'hardDrop') {
          continue;
        }
        if (nextAction.type === 'hardDrop') {
          this.onStatus('Score ' + engine.score + ' | ' + engine.linesCleared + ' clears');
          if (this.singlePiece) {
            if (engine.isGameOver) {
              this.stop('Game over');
            } else {
              this.stop('Player 1 turn');
              this.onPieceComplete();
            }
            return;
          }
        }
      }
    } catch (error) {
      if (token === this.runToken) this.stop('AI stopped: ' + error.message);
    }
  }
}
