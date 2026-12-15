import { createAIEnvironment, applyAgentPlan } from '../ai/environment.js';

export const ARENA_UNAVAILABLE = 'Use VISUAL 1×1 BATTLE to configure an experimental OpenAI vs Kimi match with an authorized operator session, verified models and request limits. The local A0 benchmark remains available for testing.';
export const WEBSIM_PAIR_UNSUPPORTED = 'WebSim × WebSim is not supported: WebSim-managed chat is not two independent playable AI agents. Choose a different provider for one player.';
// No hosted gameplay adapters/coordinator ship in this revision. In particular,
// window.websim.chat existing is NOT an authenticated, playable Arena adapter.
// Do not silently substitute LocalHeuristicAgentAdapter for a selected provider.
export const hostedArenaConnections = Object.freeze({ resolveAdapter: () => null, runner: null });

export async function verifyArenaPlayers(players, { resolveAdapter, runner } = hostedArenaConnections, signal) {
  // Never probe or start two WebSim-managed identities as if they were two independent agents.
  if (players?.length === 2 && players.every(player => player.provider === 'websim')) {
    return { players: players.map(config => ({ ...config, verified: false, status: 'Unsupported — WebSim × WebSim' })),
      ready: false, runner: null, reason: WEBSIM_PAIR_UNSUPPORTED };
  }
  const results = await Promise.all(players.map(async config => {
    const unavailable = { ...config, verified: false, status: 'Not connected — no playable adapter' };
    let adapter;
    try { adapter = resolveAdapter(config.provider, config.model, config.id); } catch { return unavailable; }
    if (!adapter || typeof adapter.plan !== 'function' || typeof adapter.verifyLocal !== 'function') return unavailable;
    // Only trusted adapters with a request-free verification path may be inspected
    // on opening this dialog. No credentials, fetch, proxy or LLM calls here.
    if (adapter.verificationMode !== 'local-no-requests') return { ...unavailable, status: 'Not verified — explicit authorization required' };
    const env = createAIEnvironment({depth:7}, 'ARENA-READINESS');
    try {
      const proof = await adapter.verifyLocal({ config: { ...config }, turn: env.getTurnContext(), signal, allowRequests: false });
      if (signal?.aborted) throw Error('Cancelled');
      if (proof?.connected !== true || proof?.authorized !== true || !Array.isArray(proof.actions) || !proof.actions.length || proof.actions.length > 20) throw Error('No verified game-action response');
      const piece = env.engine.currentPiece.pieceId;
      const applied = applyAgentPlan(env.engine, proof.actions);
      if (applied.rejected || !applied.steps.length || applied.steps.some(step => !step.actionSucceeded) || env.engine.currentPiece?.pieceId === piece) throw Error('Invalid or incomplete game actions');
      return { ...config, verified: true, status: 'Verified — playable actions validated', adapter };
    } catch { return { ...unavailable, status: 'Not verified — connection or action validation failed' }; }
    finally { env.destroy(); }
  }));
  return { players: results, ready: !signal?.aborted && results.length === 2 && results.every(player => player.verified) &&
    runner?.validatesEveryAction === true && typeof runner.start === 'function', runner };
}
