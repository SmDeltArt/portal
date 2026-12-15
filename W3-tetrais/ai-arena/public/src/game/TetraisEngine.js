// TetrAIs 3D Pure Game Engine (State & Rules)
import {
  GRID_CONFIG,
  TETROMINO_SHAPES,
  CAMPAIGN_STAGES,
  CAMPAIGN_DIFFICULTY_MAP,
  calculateScore,
  BONUS_CHALLENGE_OPTIONS,
  BONUS_REWARD_OPTIONS,
  BONUS_TIME_OPTIONS,
  bonusHorizontalLines, bonusChallengeOptions,
} from './constants.js';

function normalizeSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return seed >>> 0 || 1;
  const text = String(seed ?? 'tetrais');
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  }
  return hash >>> 0 || 1;
}

export class TetraisEngine {
  constructor(options = {}) {
    this.width = options.width || GRID_CONFIG.DEFAULT_WIDTH;
    this.height = options.height || GRID_CONFIG.DEFAULT_HEIGHT;
    this.depth = options.depth || GRID_CONFIG.DEFAULT_DEPTH;
    this.difficulty = options.difficulty || 'easy';
    this.difficultyMultiplier =
      options.difficultyMultiplier ||
      CAMPAIGN_DIFFICULTY_MAP[this.difficulty]?.multiplier ||
      1;
    this.campaignMode = options.campaignMode || false;
    this.campaignStage = options.campaignStage || 1;
    this.seed = normalizeSeed(options.seed ?? Date.now());
    this.initialSeed = this.seed;
    this.deterministic = options.deterministic === true;
    this.fixedStepMs = Math.max(1, Number(options.fixedStepMs) || 50);
    this._replayActions = [];
    this._isReplaying = false;
    this.legacyBonusRules = options.legacyBonusRules === true;

    this.listeners = new Map();

    this.resetState();
  }

  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);
    return () => this.listeners.get(event)?.delete(callback);
  }

  emit(event, data) {
    const handlers = this.listeners.get(event);
    if (handlers) {
      for (const handler of handlers) {
        try {
          handler(data);
        } catch (err) {
          console.error(`[TetraisEngine] Error in handler for '${event}':`, err);
        }
      }
    }
  }

  resetState() {
    if (this.bonusChallengeTimer) clearTimeout(this.bonusChallengeTimer);
    if (this.bonusChallengeInterval) clearInterval(this.bonusChallengeInterval);
    this.seedState = this.initialSeed;
    this._gravityElapsedMs = 0;
    this._bonusElapsedMs = 0;
    this._replayActions = [];
    this.grid = {}; // key: "x,y,z" -> { blockColor, pieceId, pieceBlockId }
    this.score = 0;
    this.linesCleared = 0;
    this.fixPieceCount = 0;
    this.fixPieceMax = GRID_CONFIG.DEFAULT_FIX_PIECE_MAX;
    this.gameSpeedBase = GRID_CONFIG.BASE_GAME_SPEED / this.difficultyMultiplier;
    this.gameSpeed = this.gameSpeedBase;
    this.isGameOver = false;
    this.isPaused = false;
    this.pieceIdCounter = 0;

    // Deep clone shapes for this instance
    this.shapes = TETROMINO_SHAPES.map((shape) => ({
      ...shape,
      blocks: shape.blocks.map((b) => ({ ...b })),
      active: shape.active ?? true,
      unlockedNotified: false,
    }));

    this.campaignShapesUnlocked = 0;
    this.currentPiece = null;
    this.nextPieceShape = null;
    this.projectedPiece = [];

    this.bonusChallengeActive = false;
    this.currentBonusChallenge = null;
    this.bonusChallengeTimer = null;
    this.bonusChallengeInterval = null;
    this.lastBonusTriggered = 0;
    this.bonusRewardPending = false;
  }

  start() {
    this.resetState();
    this.createPiece();
    this.emit('stateChange', this.getSnapshot());
    this.emit('speedChange', this.gameSpeed);
  }

  reset(seed = this.initialSeed) {
    this.initialSeed = normalizeSeed(seed);
    this.seed = this.initialSeed;
    this.start();
    return this.getObservation();
  }

  random() {
    let value = this.seedState >>> 0;
    value ^= value << 13;
    value ^= value >>> 17;
    value ^= value << 5;
    this.seedState = value >>> 0;
    return this.seedState / 4294967296;
  }

  getObservation() {
    return JSON.parse(JSON.stringify({
      ...this.getSnapshot(),
      grid: this.grid,
      currentBonusChallenge: this.currentBonusChallenge,
      shapes: this.shapes.map(({ name, active, unlockScore }) => ({ name, active, unlockScore })),
      seed: this.initialSeed,
    }));
  }

  getLegalActions() {
    if (this.isPaused || this.isGameOver || !this.currentPiece) return [];
    const actions = [];
    for (const [dx, dy, dz] of [
      [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0],
      [1, 0, 1], [1, 0, -1], [-1, 0, 1], [-1, 0, -1],
    ]) {
      if (this.canMove(dx, dy, dz)) {
        const type = dx !== 0 && dz !== 0 ? 'moveDiagonal' : 'move';
        actions.push({ type, dx, dy, dz });
      }
    }
    for (const axis of ['x', '-x', 'y', '-y', 'z', '-z']) {
      const rotated = this.getRotatedBlocks(axis);
      if (this.canMove(0, 0, 0, rotated) || this.findWallKick(rotated)) {
        actions.push({ type: 'rotate', axis });
      }
    }
    actions.push({ type: 'hardDrop' }, { type: 'wait' });
    return actions;
  }

  step(action = { type: 'wait' }) {
    const normalized = typeof action === 'string' ? { type: action } : { ...action };
    const type = normalized.type;
    if (!type) throw new TypeError('step(action) requires an action type');

    let result = true;
    switch (type) {
      case 'wait':
        break;
      case 'move': {
        const dx = normalized.dx ?? 0;
        const dy = normalized.dy ?? 0;
        const dz = normalized.dz ?? 0;
        if (![dx, dy, dz].every(Number.isInteger) || Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 1) {
          throw new RangeError('Move actions must be a single integer grid step');
        }
        result = this.movePiece(dx, dy, dz);
        break;
      }
      case 'moveDiagonal': {
        const dx = normalized.dx;
        const dz = normalized.dz;
        if (![dx, dz].every((value) => Number.isInteger(value) && Math.abs(value) === 1)) {
          throw new RangeError('Diagonal moves require dx and dz to be -1 or 1');
        }
        result = this.movePieceDiagonal(dx, dz);
        break;
      }
      case 'rotate':
        if (!['x', '-x', 'y', '-y', 'z', '-z'].includes(normalized.axis)) {
          throw new RangeError('Rotation axis must be x, y, z, or its inverse');
        }
        result = this.rotatePiece(normalized.axis);
        break;
      case 'hardDrop':
        result = !this.isPaused && !this.isGameOver && !!this.currentPiece;
        this.hardDrop();
        break;
      default:
        throw new RangeError(`Unknown game action: ${type}`);
    }

    if (!this._isReplaying) this._replayActions.push(normalized);
    if (!this.isPaused && !this.isGameOver) {
      this._gravityElapsedMs += this.fixedStepMs;
      while (this._gravityElapsedMs >= this.gameSpeed && !this.isGameOver) {
        this._gravityElapsedMs -= this.gameSpeed;
        this.tick();
      }
      if (this.deterministic && !this.sharedBonusControl && this.currentBonusChallenge) {
        this._bonusElapsedMs += this.fixedStepMs;
        while (this._bonusElapsedMs >= 1000 && this.currentBonusChallenge) {
          this._bonusElapsedMs -= 1000;
          this.currentBonusChallenge.remaining--;
          this.emit('bonusChallengeTick', this.currentBonusChallenge.remaining);
          if (this.currentBonusChallenge.remaining <= 0) this.clearBonusChallenge();
        }
      }
    }
    return { result, observation: this.getObservation() };
  }

  getReplay() {
    return {
      version: 1,
      seed: this.initialSeed,
      config: {
        width: this.width, height: this.height, depth: this.depth,
        difficulty: this.difficulty, difficultyMultiplier: this.difficultyMultiplier,
        campaignMode: this.campaignMode, campaignStage: this.campaignStage,
        fixedStepMs: this.fixedStepMs, deterministic: true,
      },
      actions: JSON.parse(JSON.stringify(this._replayActions)),
    };
  }

  serialize() {
    const fields = [
      'width', 'height', 'depth', 'difficulty', 'difficultyMultiplier', 'campaignMode',
      'campaignStage', 'seed', 'initialSeed', 'seedState', 'deterministic', 'fixedStepMs',
      'grid', 'score', 'linesCleared', 'fixPieceCount', 'fixPieceMax', 'gameSpeedBase',
      'gameSpeed', 'isGameOver', 'isPaused', 'pieceIdCounter', 'shapes',
      'campaignShapesUnlocked', 'currentPiece', 'nextPieceShape', 'projectedPiece',
      'bonusChallengeActive', 'currentBonusChallenge', 'lastBonusTriggered',
      'bonusRewardPending', '_gravityElapsedMs', '_bonusElapsedMs', '_replayActions',
    ];
    const state = {};
    for (const field of fields) state[field] = this[field];
    return JSON.stringify({ version: 1, state });
  }

  deserialize(serialized) {
    const payload = typeof serialized === 'string' ? JSON.parse(serialized) : serialized;
    if (payload?.version !== 1 || !payload.state) throw new TypeError('Unsupported game save');
    this.clearBonusChallenge();
    Object.assign(this, JSON.parse(JSON.stringify(payload.state)));
    this.bonusChallengeTimer = null;
    this.bonusChallengeInterval = null;
    if (!this.deterministic && !this.isPaused && this.bonusChallengeActive) {
      this.startBonusCountdown();
    }
    return this.getObservation();
  }

  setGridDepth(newDepth) {
    newDepth = Math.min(
      GRID_CONFIG.MAX_DEPTH,
      Math.max(GRID_CONFIG.MIN_DEPTH, Math.round(Number(newDepth) || GRID_CONFIG.MIN_DEPTH))
    );
    this.depth = newDepth;
    this.emit('depthChange', newDepth);
  }

  getDepthMin() {
    return -Math.floor(this.depth / 2);
  }

  getDepthMax() {
    return this.getDepthMin() + this.depth;
  }

  setDifficulty(difficultyOrMultiplier) {
    if (typeof difficultyOrMultiplier === 'string') {
      this.difficulty = difficultyOrMultiplier;
      this.difficultyMultiplier =
        CAMPAIGN_DIFFICULTY_MAP[difficultyOrMultiplier]?.multiplier || 1;
    } else if (typeof difficultyOrMultiplier === 'number') {
      this.difficultyMultiplier = difficultyOrMultiplier;
      if (difficultyOrMultiplier >= 2) this.difficulty = 'hard';
      else if (difficultyOrMultiplier >= 1.5) this.difficulty = 'medium';
      else this.difficulty = 'easy';
    }
    this.gameSpeedBase = GRID_CONFIG.BASE_GAME_SPEED / this.difficultyMultiplier;
    this.gameSpeed = this.gameSpeedBase;
    this.emit('speedChange', this.gameSpeed);
  }

  getActiveShapes() {
    return this.shapes.filter((shape) => shape.active !== false);
  }

  generateUniquePieceId() {
    return ++this.pieceIdCounter;
  }

  isTopLayerFull() {
    const topLayerY = this.height / 2 - 1;
    for (let x = -this.width / 2; x < this.width / 2; x++) {
      for (let z = this.getDepthMin(); z < this.getDepthMax(); z++) {
        if (this.grid[`${x},${topLayerY},${z}`]) {
          return true;
        }
      }
    }
    return false;
  }

  createPiece() {
    if (this.isTopLayerFull()) {
      this.gameOver();
      return;
    }

    let active = this.getActiveShapes();
    if (active.length === 0) active = this.shapes;

    const shapeData =
      this.nextPieceShape || active[Math.floor(this.random() * active.length)];
    this.nextPieceShape = active[Math.floor(this.random() * active.length)];

    const currentPieceId = this.generateUniquePieceId();
    const spawnY = this.height / 2 - 1;

    this.currentPiece = {
      shapeName: shapeData.name,
      color: shapeData.color,
      pieceId: currentPieceId,
      blocks: shapeData.blocks.map((pos, index) => ({
        x: pos.x,
        y: spawnY + pos.y,
        z: pos.z,
        pieceBlockId: currentPieceId * 10 + (index + 1),
      })),
    };

    // Initial step down if possible
    if (this.canMove(0, -1, 0)) {
      this.currentPiece.blocks.forEach((b) => (b.y -= 1));
      this.gameSpeed = Math.max(GRID_CONFIG.MIN_GAME_SPEED, this.gameSpeed - 2);
      this.emit('speedChange', this.gameSpeed);
    }

    this.updateProjectedPiece();
    this.emit('pieceSpawn', {
      currentPiece: this.currentPiece,
      nextPiece: this.nextPieceShape,
      projectedPiece: this.projectedPiece,
    });
  }

  canMove(dx, dy, dz, blocks = this.currentPiece?.blocks) {
    if (!blocks || blocks.length === 0) return false;
    for (const block of blocks) {
      const x = Math.round(block.x) + dx;
      const y = Math.round(block.y) + dy;
      const z = Math.round(block.z) + dz;

      if (
        x < -this.width / 2 ||
        x >= this.width / 2 ||
        y < -this.height / 2 ||
        y >= this.height / 2 ||
        z < this.getDepthMin() ||
        z >= this.getDepthMax()
      ) {
        return false;
      }

      if (this.grid[`${x},${y},${z}`]) {
        return false;
      }
    }
    return true;
  }

  updateProjectedPiece() {
    if (!this.currentPiece) {
      this.projectedPiece = [];
      return;
    }

    const landing = this.currentPiece.blocks.map((b) => ({ ...b }));
    let canMoveDown = true;

    while (canMoveDown) {
      for (const pos of landing) {
        const x = Math.round(pos.x);
        const y = Math.round(pos.y) - 1;
        const z = Math.round(pos.z);

        if (y < -this.height / 2 || this.grid[`${x},${y},${z}`]) {
          canMoveDown = false;
          break;
        }
      }
      if (canMoveDown) {
        landing.forEach((pos) => (pos.y -= 1));
      }
    }

    this.projectedPiece = landing;
  }

  getCameraRelativeMove(dx, dz, cameraTheta = 0) {
    let theta = cameraTheta;
    while (theta < 0) theta += Math.PI * 2;
    while (theta >= Math.PI * 2) theta -= Math.PI * 2;
    const quadrant = Math.floor((theta + Math.PI / 4) / (Math.PI / 2)) % 4;

    switch (quadrant) {
      case 0:
        return { x: dx, z: dz };
      case 1:
        return { x: dz, z: -dx };
      case 2:
        return { x: -dx, z: -dz };
      case 3:
        return { x: -dz, z: dx };
      default:
        return { x: dx, z: dz };
    }
  }

  movePiece(dx, dy, dz, cameraTheta = 0) {
    if (this.isPaused || this.isGameOver || !this.currentPiece) return false;

    const move = this.getCameraRelativeMove(dx, dz, cameraTheta);
    const finalDx = move.x;
    const finalDy = dy;
    const finalDz = move.z;

    if (this.canMove(finalDx, finalDy, finalDz)) {
      this.currentPiece.blocks.forEach((b) => {
        b.x += finalDx;
        b.y += finalDy;
        b.z += finalDz;
      });
      this.updateProjectedPiece();
      this.emit('pieceMove', {
        currentPiece: this.currentPiece,
        projectedPiece: this.projectedPiece,
      });
      return true;
    }
    return false;
  }

  movePieceDiagonal(dx, dz, cameraTheta = 0) {
    if (this.isPaused || this.isGameOver || !this.currentPiece) return false;

    const move = this.getCameraRelativeMove(dx, dz, cameraTheta);
    const finalDx = move.x;
    const finalDz = move.z;

    if (this.canMove(finalDx, 0, finalDz)) {
      this.currentPiece.blocks.forEach((b) => {
        b.x += finalDx;
        b.z += finalDz;
      });
      this.updateProjectedPiece();
      this.emit('pieceMove', {
        currentPiece: this.currentPiece,
        projectedPiece: this.projectedPiece,
      });
      return true;
    }
    return false;
  }

  getRotatedBlocks(axis) {
    if (!this.currentPiece || typeof axis !== 'string') return null;
    const invert = axis.startsWith('-');
    const cleanAxis = invert ? axis.substring(1) : axis;
    if (!['x', 'y', 'z'].includes(cleanAxis)) return null;
    const angle = invert ? -Math.PI / 2 : Math.PI / 2;
    const pivot = this.currentPiece.blocks[0];

    return this.currentPiece.blocks.map((block) => {
      const relX = block.x - pivot.x;
      const relY = block.y - pivot.y;
      const relZ = block.z - pivot.z;
      const cos = Math.round(Math.cos(angle));
      const sin = Math.round(Math.sin(angle));
      let newRelX = relX;
      let newRelY = relY;
      let newRelZ = relZ;

      if (cleanAxis === 'x') {
        newRelY = relY * cos - relZ * sin;
        newRelZ = relY * sin + relZ * cos;
      } else if (cleanAxis === 'y') {
        newRelX = relX * cos + relZ * sin;
        newRelZ = -relX * sin + relZ * cos;
      } else {
        newRelX = relX * cos - relY * sin;
        newRelY = relX * sin + relY * cos;
      }

      return {
        x: Math.round(pivot.x + newRelX),
        y: Math.round(pivot.y + newRelY),
        z: Math.round(pivot.z + newRelZ),
        pieceBlockId: block.pieceBlockId,
      };
    });
  }

  rotatePiece(axis) {
    if (this.isPaused || this.isGameOver || !this.currentPiece) return false;
    const rotatedBlocks = this.getRotatedBlocks(axis);
    if (!rotatedBlocks) return false;

    if (this.canMove(0, 0, 0, rotatedBlocks)) {
      this.currentPiece.blocks = rotatedBlocks;
      this.updateProjectedPiece();
      this.emit('pieceRotate', {
        axis,
        currentPiece: this.currentPiece,
        projectedPiece: this.projectedPiece,
      });
      return true;
    }

    // Wall kick system
    const kick = this.findWallKick(rotatedBlocks);
    if (kick) {
      this.currentPiece.blocks = rotatedBlocks.map((b) => ({
        ...b,
        x: b.x + kick.x,
        y: b.y + kick.y,
        z: b.z + kick.z,
      }));
      this.updateProjectedPiece();
      this.emit('pieceRotate', {
        axis,
        currentPiece: this.currentPiece,
        projectedPiece: this.projectedPiece,
      });
      return true;
    }

    return false;
  }

  findWallKick(blocks) {
    const adjustments = [];
    for (let delta = 1; delta <= 2; delta++) {
      const deltas = [-delta, 0, delta];
      for (const dx of deltas) {
        for (const dy of deltas) {
          for (const dz of deltas) {
            if (dx === 0 && dy === 0 && dz === 0) continue;
            adjustments.push({
              x: dx,
              y: dy,
              z: dz,
              distance: Math.abs(dx) + Math.abs(dy) + Math.abs(dz),
            });
          }
        }
      }
    }
    adjustments.sort((a, b) => a.distance - b.distance);

    for (const adj of adjustments) {
      if (this.canMove(adj.x, adj.y, adj.z, blocks)) {
        return adj;
      }
    }
    return null;
  }

  hardDrop() {
    if (this.isPaused || this.isGameOver || !this.currentPiece) return;

    while (this.canMove(0, -1, 0)) {
      this.currentPiece.blocks.forEach((b) => (b.y -= 1));
    }
    this.fixPiece();
  }

  tick() {
    if (this.isPaused || this.isGameOver || !this.currentPiece) return;

    if (this.canMove(0, -1, 0)) {
      this.movePiece(0, -1, 0);
    } else {
      this.fixPiece();
    }
  }

  fixPiece() {
    if (!this.currentPiece) return;

    // Lock active piece blocks into grid
    for (const block of this.currentPiece.blocks) {
      const key = `${Math.round(block.x)},${Math.round(block.y)},${Math.round(block.z)}`;
      this.grid[key] = {
        blockColor: this.currentPiece.color,
        pieceId: this.currentPiece.pieceId,
        pieceBlockId: block.pieceBlockId,
      };
    }

    const cleared = this.checkLayers();
    this.fixPieceCount += 1;

    const totalLinesOrLayers =
      cleared.layersClearedY +
      cleared.linesClearedX +
      cleared.linesClearedZ +
      cleared.perpendicularCleared;

    if (totalLinesOrLayers > 0) {
      this.fixPieceCount -= GRID_CONFIG.BONUS_PER_CLEARED_LINE * totalLinesOrLayers;
    }
    this.fixPieceCount = Math.max(0, Math.min(this.fixPieceCount, this.fixPieceMax));

    if (this.fixPieceCount >= this.fixPieceMax || this.isTopLayerFull()) {
      this.emit('pieceLock', {
        cleared,
        grid: this.grid,
        fixPieceCount: this.fixPieceCount,
      });
      this.gameOver();
      return;
    }

    this.applyScoring(cleared);
    this.checkScoreUnlocks();

    this.emit('pieceLock', {
      cleared,
      grid: this.grid,
      fixPieceCount: this.fixPieceCount,
    });

    this.currentPiece = null;
    this.projectedPiece = [];

    if (!this.isGameOver) {
      this.createPiece();
    }
  }

  // Layer / line completion checks
  isLineCompleteX(y, z) {
    for (let x = -this.width / 2; x < this.width / 2; x++) {
      if (!this.grid[`${x},${y},${z}`]) return false;
    }
    return true;
  }

  isLineCompleteZ(y, x) {
    for (let z = this.getDepthMin(); z < this.getDepthMax(); z++) {
      if (!this.grid[`${x},${y},${z}`]) return false;
    }
    return true;
  }

  isLayerCompleteY(y) {
    for (let x = -this.width / 2; x < this.width / 2; x++) {
      for (let z = this.getDepthMin(); z < this.getDepthMax(); z++) {
        if (!this.grid[`${x},${y},${z}`]) return false;
      }
    }
    return true;
  }

  removeLineX(y, z) {
    for (let x = -this.width / 2; x < this.width / 2; x++) {
      if (this.clearingCells && this.grid[`${x},${y},${z}`]) this.clearingCells.push([x, y, z]);
      delete this.grid[`${x},${y},${z}`];
    }
  }

  removeLineZ(y, x) {
    for (let z = this.getDepthMin(); z < this.getDepthMax(); z++) {
      if (this.clearingCells && this.grid[`${x},${y},${z}`]) this.clearingCells.push([x, y, z]);
      delete this.grid[`${x},${y},${z}`];
    }
  }

  removeLayerY(y) {
    for (let x = -this.width / 2; x < this.width / 2; x++) {
      for (let z = this.getDepthMin(); z < this.getDepthMax(); z++) {
        if (this.clearingCells && this.grid[`${x},${y},${z}`]) this.clearingCells.push([x, y, z]);
        delete this.grid[`${x},${y},${z}`];
      }
    }
  }

  checkLinesX() {
    let linesRemoved = 0;
    for (let y = -this.height / 2; y < this.height / 2; y++) {
      for (let z = this.getDepthMin(); z < this.getDepthMax(); z++) {
        if (this.isLineCompleteX(y, z)) {
          this.removeLineX(y, z);
          linesRemoved++;
        }
      }
    }
    return linesRemoved;
  }

  checkLinesZ() {
    if (this.depth <= 6) return 0;
    let linesRemoved = 0;
    for (let y = -this.height / 2; y < this.height / 2; y++) {
      for (let x = -this.width / 2; x < this.width / 2; x++) {
        if (this.isLineCompleteZ(y, x)) {
          this.removeLineZ(y, x);
          linesRemoved++;
        }
      }
    }
    return linesRemoved;
  }

  checkLayersY() {
    let layersRemoved = 0;
    for (let y = -this.height / 2; y < this.height / 2; y++) {
      while (this.isLayerCompleteY(y)) {
        this.removeLayerY(y);
        layersRemoved++;
      }
    }
    return layersRemoved;
  }

  removePerpendicularXZ() {
    let xLinesCleared = 0;
    let zLinesCleared = 0;
    for (let y = -this.height / 2; y < this.height / 2; y++) {
      const completeXLines = [];
      for (let z = this.getDepthMin(); z < this.getDepthMax(); z++) {
        if (this.isLineCompleteX(y, z)) completeXLines.push(z);
      }

      const completeZLines = [];
      if (this.depth > 6) {
        for (let x = -this.width / 2; x < this.width / 2; x++) {
          if (this.isLineCompleteZ(y, x)) completeZLines.push(x);
        }
      }

      if (completeXLines.length > 0 && completeZLines.length > 0) {
        const blocksToRemove = new Set();
        completeXLines.forEach((z) => {
          for (let x = -this.width / 2; x < this.width / 2; x++) {
            blocksToRemove.add(`${x},${y},${z}`);
          }
          xLinesCleared++;
        });
        completeZLines.forEach((x) => {
          for (let z = this.getDepthMin(); z < this.getDepthMax(); z++) {
            blocksToRemove.add(`${x},${y},${z}`);
          }
          zLinesCleared++;
        });
        blocksToRemove.forEach((key) => {
          if (this.clearingCells && this.grid[key]) this.clearingCells.push(key.split(',').map(Number));
          delete this.grid[key];
        });
      }
    }
    return { xLinesCleared, zLinesCleared };
  }

  checkLayers() {
    // Transient geometry for presentation. Serialized boards and scoring stay unchanged.
    const cells = this.clearingCells = [];
    const perpendicularLines = this.depth > 6
      ? this.removePerpendicularXZ()
      : { xLinesCleared: 0, zLinesCleared: 0 };
    const perpendicularCleared =
      perpendicularLines.xLinesCleared + perpendicularLines.zLinesCleared > 0 ? 1 : 0;
    const layersClearedY = this.checkLayersY();
    const linesClearedX = perpendicularLines.xLinesCleared + this.checkLinesX();
    const linesClearedZ = perpendicularLines.zLinesCleared + this.checkLinesZ();

    const totalCleared = layersClearedY + linesClearedX + linesClearedZ;
    this.clearingCells = null;
    if (cells.length) this.emit('clearGeometry', cells);

    if (totalCleared > 0) {
      for (let pass = 0; pass < 5; pass++) {
        const floatingBefore = this.findFloatingBlocks().length;
        if (floatingBefore === 0) break;
        this.dropAllFloatingGroups();
        const floatingAfter = this.findFloatingBlocks().length;
        if (floatingAfter === 0 || floatingAfter >= floatingBefore) break;
      }
    }

    return {
      perpendicularCleared,
      layersClearedY,
      linesClearedX,
      linesClearedZ,
      totalCleared,
    };
  }

  // Floating blocks physics
  findAllSupportedBlocks() {
    const supported = new Set();
    const groundY = -this.height / 2;
    for (const key in this.grid) {
      const [, y] = key.split(',').map(Number);
      if (y === groundY) supported.add(key);
    }
    let changed = true;
    while (changed) {
      changed = false;
      for (const key in this.grid) {
        if (supported.has(key)) continue;
        const [x, y, z] = key.split(',').map(Number);
        const belowY = y - 1;
        const belowKey = `${x},${belowY},${z}`;
        if (belowY < groundY) {
          supported.add(key);
          changed = true;
        } else if (this.grid[belowKey] && supported.has(belowKey)) {
          supported.add(key);
          changed = true;
        }
      }
    }
    return supported;
  }

  findFloatingBlocks() {
    const supported = this.findAllSupportedBlocks();
    const floating = [];
    for (const key in this.grid) {
      if (!supported.has(key)) floating.push(key);
    }
    return floating;
  }

  findConnectedFloatingBlocks(startKey, visited, floatingSet) {
    if (visited.has(startKey) || !this.grid[startKey] || !floatingSet.has(startKey)) {
      return [];
    }
    visited.add(startKey);
    const [x, y, z] = startKey.split(',').map(Number);
    const connected = [startKey];
    const neighbors = [
      `${x + 1},${y},${z}`,
      `${x - 1},${y},${z}`,
      `${x},${y + 1},${z}`,
      `${x},${y - 1},${z}`,
      `${x},${y},${z + 1}`,
      `${x},${y},${z - 1}`,
    ];
    for (const neighborKey of neighbors) {
      if (
        this.grid[neighborKey] &&
        !visited.has(neighborKey) &&
        floatingSet.has(neighborKey)
      ) {
        connected.push(
          ...this.findConnectedFloatingBlocks(neighborKey, visited, floatingSet)
        );
      }
    }
    return connected;
  }

  canGroupFall(keys) {
    const keySet = new Set(keys);
    for (const key of keys) {
      const [x, y, z] = key.split(',').map(Number);
      const belowY = y - 1;
      if (belowY < -this.height / 2) return false;
      const belowKey = `${x},${belowY},${z}`;
      if (this.grid[belowKey] && !keySet.has(belowKey)) return false;
    }
    return true;
  }

  dropGroupByOne(keys) {
    keys.sort((a, b) => parseInt(a.split(',')[1]) - parseInt(b.split(',')[1]));
    const newKeys = [];
    for (const key of keys) {
      const [x, y, z] = key.split(',').map(Number);
      const block = this.grid[key];
      if (block) {
        const newKey = `${x},${y - 1},${z}`;
        this.grid[newKey] = block;
        delete this.grid[key];
        newKeys.push(newKey);
      }
    }
    return newKeys;
  }

  dropAllFloatingGroups() {
    let totalIterations = 0;
    const maxTotalIterations = this.height * 10;

    while (totalIterations < maxTotalIterations) {
      totalIterations++;
      const floatingBlocks = this.findFloatingBlocks();
      if (floatingBlocks.length === 0) break;
      const floatingSet = new Set(floatingBlocks);

      const visited = new Set();
      const floatingGroups = [];
      for (const key of floatingBlocks) {
        if (visited.has(key)) continue;
        const group = this.findConnectedFloatingBlocks(key, visited, floatingSet);
        if (group.length > 0) floatingGroups.push(group);
      }
      if (floatingGroups.length === 0) break;

      floatingGroups.sort((a, b) => {
        const minYa = Math.min(...a.map((k) => parseInt(k.split(',')[1])));
        const minYb = Math.min(...b.map((k) => parseInt(k.split(',')[1])));
        return minYa - minYb;
      });

      let anyDroppedThisPass = false;
      for (let i = 0; i < floatingGroups.length; i++) {
        let group = floatingGroups[i];
        while (this.canGroupFall(group)) {
          group = this.dropGroupByOne(group);
          anyDroppedThisPass = true;
        }
        floatingGroups[i] = group;
      }
      if (!anyDroppedThisPass) break;
    }
  }

  // Scoring and Bonus Challenges
  applyScoring(cleared) {
    let bonusRewardApplied = false;
    let earnedBonusMultiplier = 1;

    if (this.bonusChallengeActive && this.currentBonusChallenge) {
      let condMet = false;
      const horizontal = this.legacyBonusRules ? cleared.linesClearedX : bonusHorizontalLines(cleared, this.depth);
      switch (this.currentBonusChallenge.description) {
        case 'Clear 1 horizontal line':
          condMet = horizontal >= 1 && cleared.linesClearedZ === 0;
          break;
        case 'Clear 1 vertical line':
          condMet = cleared.linesClearedZ >= 1 && cleared.linesClearedX === 0;
          break;
        case 'Clear 2 horizontal lines':
          condMet = horizontal >= 2;
          break;
        case 'Clear 3 horizontal lines':
          condMet = horizontal >= 3;
          break;
        case 'Clear 2 vertical lines':
          condMet = cleared.linesClearedZ >= 2;
          break;
        case 'Clear 2 parallel lines':
          condMet = cleared.linesClearedX >= 2 || cleared.linesClearedZ >= 2;
          break;
        case 'Clear 2 perpendicular lines':
          condMet = cleared.linesClearedX >= 1 && cleared.linesClearedZ >= 1;
          break;
        default:
          break;
      }
      if (condMet) {
        bonusRewardApplied = true;
        earnedBonusMultiplier = this.currentBonusChallenge.reward || 1;
        this.clearBonusChallenge();
      }
    } else if (
      !this.sharedBonusControl && this.linesCleared % 3 === 0 &&
      this.linesCleared !== 0 &&
      this.linesCleared !== this.lastBonusTriggered
    ) {
      this.triggerRandomBonusChallenge();
      this.lastBonusTriggered = this.linesCleared;
    }

    const effectiveMultiplier = bonusRewardApplied ? earnedBonusMultiplier : 1;

    let totalCleared =
      cleared.layersClearedY +
      cleared.linesClearedX +
      cleared.linesClearedZ +
      cleared.perpendicularCleared * 2;
    totalCleared = Math.min(totalCleared, 12);

    const points = calculateScore({
      depth: this.depth,
      difficultyMultiplier: this.difficultyMultiplier,
      totalCleared,
      bonusMultiplier: effectiveMultiplier,
    });

    this.gameSpeed = Math.max(
      GRID_CONFIG.MIN_GAME_SPEED,
      this.gameSpeed - 10 * totalCleared
    );
    this.emit('speedChange', this.gameSpeed);

    if (totalCleared > 0) {
      this.linesCleared += totalCleared;
      this.score += points;
      this.emit('lineClear', {
        cleared,
        totalCleared,
        points,
        score: this.score,
        bonusRewardApplied,
        bonusMultiplier: effectiveMultiplier,
      });
      this.emit('score', { score: this.score, pointsAdded: points });
    }
  }

  triggerRandomBonusChallenge() {
    if (this.sharedBonusControl) return;
    this.clearBonusChallenge();

    let availableChallenges = BONUS_CHALLENGE_OPTIONS.filter((challenge) => {
      if (this.depth <= 6) {
        if (
          challenge.includes('perpendicular') ||
          challenge.includes('vertical')
        ) {
          return false;
        }
      }
      return true;
    });

    availableChallenges = this.legacyBonusRules ? availableChallenges.filter(value => value !== 'Clear 3 horizontal lines') : bonusChallengeOptions(this.depth);

    if (availableChallenges.length === 0) {
      availableChallenges = [
        'Clear 1 horizontal line',
        'Clear 2 horizontal lines',
      ];
    }

    const challenge =
      availableChallenges[Math.floor(this.random() * availableChallenges.length)];
    const reward =
      BONUS_REWARD_OPTIONS[Math.floor(this.random() * BONUS_REWARD_OPTIONS.length)];
    const duration =
      BONUS_TIME_OPTIONS[Math.floor(this.random() * BONUS_TIME_OPTIONS.length)];

    this.bonusChallengeActive = true;
    if (this.deterministic) this._bonusElapsedMs = 0;
    this.currentBonusChallenge = {
      description: challenge,
      reward,
      duration,
      remaining: duration,
    };

    this.startBonusCountdown();
    this.emit('bonusChallengeStart', this.currentBonusChallenge);
  }

  startBonusCountdown() {
    if (this.bonusChallengeInterval) clearInterval(this.bonusChallengeInterval);
    if (this.sharedBonusControl || this.deterministic || !this.bonusChallengeActive || !this.currentBonusChallenge) return;

    this.bonusChallengeInterval = setInterval(() => {
      if (!this.isPaused && this.currentBonusChallenge) {
        this.currentBonusChallenge.remaining--;
        this.emit('bonusChallengeTick', this.currentBonusChallenge.remaining);
        if (this.currentBonusChallenge.remaining <= 0) {
          this.clearBonusChallenge();
        }
      }
    }, 1000);
  }

  clearBonusChallenge() {
    if (this.bonusChallengeTimer) {
      clearTimeout(this.bonusChallengeTimer);
      this.bonusChallengeTimer = null;
    }
    if (this.bonusChallengeInterval) {
      clearInterval(this.bonusChallengeInterval);
      this.bonusChallengeInterval = null;
    }
    const prev = this.currentBonusChallenge;
    this._bonusElapsedMs = 0;
    this.bonusChallengeActive = false;
    this.currentBonusChallenge = null;
    if (prev) {
      this.emit('bonusChallengeEnd', prev);
    }
  }

  checkScoreUnlocks() {
    const unlocked = [];
    this.shapes.forEach((shape) => {
      if (!shape.active && !shape.unlockedNotified && shape.unlockScore) {
        if (this.score >= shape.unlockScore) {
          shape.active = true;
          shape.unlockedNotified = true;
          if (shape.speedBonus) {
            this.gameSpeed += shape.speedBonus;
            this.emit('speedChange', this.gameSpeed);
          }
          unlocked.push(shape);
        }
      }
    });

    if (unlocked.length > 0) {
      if (this.campaignMode) {
        this.campaignShapesUnlocked += unlocked.length;
      }
      this.emit('shapesUnlocked', {
        unlockedShapes: unlocked,
        campaignShapesUnlocked: this.campaignShapesUnlocked,
      });
    }
  }

  clearGrid() {
    this.grid = {};
    this.currentPiece = null;
    this.projectedPiece = [];
    this.createPiece();
    this.emit('gridCleared');
  }

  getHighestFilledY() {
    let highest = -this.height / 2 - 3;
    for (const key in this.grid) {
      const coords = key.split(',').map(Number);
      if (coords[1] > highest) highest = coords[1];
    }
    return highest;
  }

  pause() {
    this.isPaused = true;
    if (this.bonusChallengeInterval) {
      clearInterval(this.bonusChallengeInterval);
      this.bonusChallengeInterval = null;
    }
    this.emit('pause');
  }

  resume() {
    this.isPaused = false;
    if (this.bonusChallengeActive && this.currentBonusChallenge) {
      this.startBonusCountdown();
    }
    this.emit('resume');
  }

  gameOver() {
    this.isGameOver = true;
    this.grid = {};
    this.currentPiece = null;
    this.projectedPiece = [];
    this.clearBonusChallenge();
    this.emit('gameOver', { score: this.score, linesCleared: this.linesCleared });
  }

  destroy() {
    this.clearBonusChallenge();
    this.listeners.clear();
    this.grid = {};
    this.currentPiece = null;
    this.projectedPiece = [];
  }

  getSnapshot() {
    return {
      score: this.score,
      linesCleared: this.linesCleared,
      fixPieceCount: this.fixPieceCount,
      fixPieceMax: this.fixPieceMax,
      gameSpeed: this.gameSpeed,
      isGameOver: this.isGameOver,
      isPaused: this.isPaused,
      depth: this.depth,
      difficulty: this.difficulty,
      width: this.width,
      height: this.height,
      currentPiece: this.currentPiece,
      projectedPiece: this.projectedPiece,
      nextPiece: this.nextPieceShape,
      campaignMode: this.campaignMode,
      campaignStage: this.campaignStage,
      campaignShapesUnlocked: this.campaignShapesUnlocked,
      difficultyMultiplier: this.difficultyMultiplier,
    };
  }
}
