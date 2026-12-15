import { findEnginePlacement } from './engine-placement-evaluator.js';
import { findBestPlacement } from '../ai/environment.js';

export class LocalHeuristicAgentAdapter {
  constructor(side, { strategy = 'balanced',evaluation = 'legacy' } = {}) {
    if (!['A', 'B'].includes(side)) throw new TypeError('Unknown local agent side');
    this.id = 'local-heuristic-' + side.toLowerCase();
    if (!['balanced','stack-safe'].includes(strategy)) throw new Error('Unknown local strategy');
    if(!['legacy','engine'].includes(evaluation))throw Error('Unknown local evaluation');
    this.strategy = strategy;this.evaluation=evaluation;
    this.lastCpuMs = 0;
  }
  plan({ engine, challenge, signal }) {
    if (signal.aborted) return [];
    const started = performance.now();
    try {
      const placement = this.evaluation==='engine'?findEnginePlacement(engine,challenge,challenge.maxSearchStates,this.strategy,signal):findBestPlacement(engine, challenge.maxSearchStates, this.strategy);
      return placement ? [...placement.actions, { type: 'hardDrop' }] : [];
    } finally { this.lastCpuMs = performance.now() - started; }
  }
}
