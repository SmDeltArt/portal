import { TetraisEngine } from './TetraisEngine.js';
import { CAMPAIGN_STAGES, LEGACY_CAMPAIGN_STAGES, CAMPAIGN_PROGRESSION,
  CAMPAIGN_DIFFICULTY_MAP, TETROMINO_SHAPES, BONUS_CHALLENGE_OPTIONS,
  BONUS_REWARD_OPTIONS, BONUS_TIME_OPTIONS } from './constants.js';

export const CAMPAIGN_SAVE_KEY = 'tetrais_campaign_save';
const MAX_SAVE_BYTES = 2 * 1024 * 1024;

// Local saves are untrusted input, not evidence for ranked scores.
export class CampaignSaveManager {
  constructor(storage = globalThis.localStorage) { this.storage = storage; }

  validate(save) {
    const fail = () => { throw new TypeError('Campaign save is invalid or from an unsupported version. Existing data was not changed.'); };
    const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
    if (save?.version !== 1 || ![CAMPAIGN_PROGRESSION, 'depth-1-10-v1'].includes(save.progression) ||
        !integer(save.savedAt, 0, Number.MAX_SAFE_INTEGER) || save.engine?.version !== 1) fail();
    const s = save.engine.state;
    if (!s || !integer(s.campaignStage, 1, CAMPAIGN_STAGES.length) || s.campaignMode !== true ||
        s.depth !== CAMPAIGN_STAGES[s.campaignStage - 1].depth || s.width !== 10 || s.height !== 22 ||
        !Object.hasOwn(CAMPAIGN_DIFFICULTY_MAP, s.difficulty) ||
        s.difficultyMultiplier !== CAMPAIGN_DIFFICULTY_MAP[s.difficulty].multiplier) fail();
    // Whitelist the engine's serialized fields before its Object.assign-based restore.
    const template = JSON.parse(new TetraisEngine({ deterministic:true }).serialize()).state;
    if (Object.keys(s).length !== Object.keys(template).length || Object.keys(s).some(key => !Object.hasOwn(template,key))) fail();
    for (const key of ['score','linesCleared','pieceIdCounter','lastBonusTriggered']) {
      if (!integer(s[key],0,Number.MAX_SAFE_INTEGER / 10)) fail();
    }
    if (!integer(s.fixPieceCount,0,25) || s.fixPieceMax !== 25 ||
        !integer(s.campaignShapesUnlocked,0,4) || !integer(s.initialSeed,1,0xffffffff) ||
        s.seed !== s.initialSeed || !integer(s.seedState,1,0xffffffff) ||
        !integer(s.fixedStepMs,1,1000) || s.gameSpeedBase !== 600 / s.difficultyMultiplier ||
        !Number.isFinite(s.gameSpeed) || s.gameSpeed < 100 || s.gameSpeed > 10000) fail();
    for (const key of ['isPaused','isGameOver','deterministic','bonusChallengeActive','bonusRewardPending']) if (typeof s[key] !== 'boolean') fail();
    for (const key of ['_gravityElapsedMs','_bonusElapsedMs']) if (!Number.isFinite(s[key]) || s[key] < 0 || s[key] > 10000) fail();
    const shapeOK = (shape) => {
      const base = TETROMINO_SHAPES.find(item => item.name === shape?.name);
      return base && typeof shape.active === 'boolean' && typeof shape.unlockedNotified === 'boolean' &&
        Object.keys(shape).length === Object.keys(base).length + 1 &&
        Object.entries(base).every(([key,value]) => key === 'active' || JSON.stringify(shape[key]) === JSON.stringify(value));
    };
    if (!Array.isArray(s.shapes) || s.shapes.length !== TETROMINO_SHAPES.length ||
        s.shapes.some((shape,index) => !shapeOK(shape) || shape.name !== TETROMINO_SHAPES[index].name ||
          (shape.active !== (TETROMINO_SHAPES[index].active || s.score >= shape.unlockScore)) ||
          shape.unlockedNotified !== (!TETROMINO_SHAPES[index].active && shape.active))) fail();
    if ((save.progression === 'depth-1-10-v1' && s.campaignShapesUnlocked >= (s.campaignStage <= 2 ? 1 : s.campaignStage <= 4 ? 2 : 3)) ||
        s.campaignShapesUnlocked !== s.shapes.filter(shape => shape.unlockedNotified).length ||
        !shapeOK(s.nextPieceShape)) fail();
    const coordinateOK = (block) => block && integer(block.x,-5,4) && integer(block.y,-11,11) &&
      integer(block.z,-Math.floor(s.depth / 2),-Math.floor(s.depth / 2) + s.depth - 1) &&
      integer(block.pieceBlockId,1,Number.MAX_SAFE_INTEGER);
    if (!s.grid || Array.isArray(s.grid) || typeof s.grid !== 'object' || Object.keys(s.grid).length > 2200) fail();
    for (const [key,cell] of Object.entries(s.grid)) {
      const coords = key.split(',').map(Number);
      if (coords.length !== 3 || coords[1] > 10 || coords.join(',') !== key || !coordinateOK({x:coords[0],y:coords[1],z:coords[2],pieceBlockId:cell?.pieceBlockId}) ||
          !integer(cell.blockColor,0,0xffffff) || !integer(cell.pieceId,1,s.pieceIdCounter) ||
          Object.keys(cell).some(name => !['blockColor','pieceId','pieceBlockId'].includes(name))) fail();
    }
    if (s.currentPiece !== null) {
      const p = s.currentPiece;
      const shape = TETROMINO_SHAPES.find(item=>item.name===p.shapeName);
      if (!shape || p.color !== shape.color || !integer(p.pieceId,1,s.pieceIdCounter) ||
          !Array.isArray(p.blocks) || p.blocks.length !== shape.blocks.length || !p.blocks.every(coordinateOK) ||
          new Set(p.blocks.map(block=>[block.x,block.y,block.z].join(','))).size !== p.blocks.length ||
          Object.keys(p).some(key=>!['shapeName','color','pieceId','blocks'].includes(key))) fail();
    } else if (!s.isGameOver) fail();
    if (!Array.isArray(s.projectedPiece) || s.projectedPiece.length > 6 || !s.projectedPiece.every(coordinateOK)) fail();
    const bonus = s.currentBonusChallenge;
    if (s.bonusChallengeActive !== (bonus !== null)) fail();
    if (bonus && (!BONUS_CHALLENGE_OPTIONS.includes(bonus.description) || !BONUS_REWARD_OPTIONS.includes(bonus.reward) ||
        !BONUS_TIME_OPTIONS.includes(bonus.duration) || !integer(bonus.remaining,0,bonus.duration) ||
        Object.keys(bonus).some(key=>!['description','reward','duration','remaining'].includes(key)))) fail();
    if (!Array.isArray(s._replayActions) || s._replayActions.length > 50000 || s._replayActions.some(action =>
      !action || !['wait','move','moveDiagonal','rotate','hardDrop'].includes(action.type) ||
      Object.keys(action).some(key=>!['type','dx','dy','dz','axis'].includes(key)))) fail();
    if (save.gameplayTimeMs !== undefined && (!Number.isFinite(save.gameplayTimeMs) || save.gameplayTimeMs < 0 || save.gameplayTimeMs > Number.MAX_SAFE_INTEGER)) fail();
    if (save.aiAssisted !== undefined && typeof save.aiAssisted !== 'boolean') fail();
    // Copy known fields only; nested grid/shape values have been checked above.
    return { version:1, progression:CAMPAIGN_PROGRESSION, savedAt:save.savedAt, aiAssisted:save.aiAssisted !== false,
      ...(save.gameplayTimeMs === undefined ? {} : {gameplayTimeMs:save.gameplayTimeMs}),
      engine:{version:1,state:Object.fromEntries(Object.keys(template).map(key=>[key,s[key]]))} };
  }

  read() {
    const raw = this.storage.getItem(CAMPAIGN_SAVE_KEY);
    if (raw !== null) {
      if (raw.length > MAX_SAVE_BYTES) throw new TypeError('Campaign save is too large. Existing data was not changed.');
      const parsed = JSON.parse(raw);
      return { save:this.validate(parsed), migrated:parsed.progression !== CAMPAIGN_PROGRESSION };
    }
    const stage = this.storage.getItem('tetrais_campaign_stage');
    const difficulty = this.storage.getItem('tetrais_campaign_difficulty');
    if (stage === null && difficulty === null) return null;
    const oldStage = Number(stage ?? 1);
    const oldDifficulty = difficulty ?? 'easy';
    if (!Number.isInteger(oldStage) || oldStage < 1 || oldStage > 6 || !Object.hasOwn(CAMPAIGN_DIFFICULTY_MAP,oldDifficulty)) {
      throw new TypeError('Legacy Campaign preferences cannot be migrated safely. Existing data was not changed.');
    }
    const depth = LEGACY_CAMPAIGN_STAGES[oldStage - 1].depth;
    const engine = new TetraisEngine({depth,campaignMode:true,campaignStage:depth,difficulty:oldDifficulty});
    engine.start();
    const save = this.validate({version:1,progression:CAMPAIGN_PROGRESSION,savedAt:Date.now(),engine:JSON.parse(engine.serialize())});
    engine.destroy();
    return {save,migrated:true};
  }

  save(game) {
    if (!game?.campaignMode || game.campaignStages !== CAMPAIGN_STAGES) throw new TypeError('Only solo Campaign progress can be saved here.');
    this.read(); // Validate or identify migration before any existing data is overwritten.
    const save = this.validate({version:1,progression:CAMPAIGN_PROGRESSION,savedAt:Date.now(),aiAssisted:game.aiAssisted === true,gameplayTimeMs:game.gameplayTimeMs ?? 0,engine:JSON.parse(game.engine.serialize())});
    const raw = JSON.stringify(save);
    if (raw.length > MAX_SAVE_BYTES) throw new TypeError('Campaign save is too large. Previous save retained.');
    this.storage.setItem(CAMPAIGN_SAVE_KEY,raw);
    return save;
  }

  reset() {
    // Explicit user confirmation is handled by the owner before calling reset.
    this.storage.removeItem(CAMPAIGN_SAVE_KEY);
    this.storage.removeItem('tetrais_campaign_stage');
    this.storage.removeItem('tetrais_campaign_difficulty');
  }
}
