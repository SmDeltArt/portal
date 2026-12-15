import { validateAgentAction } from '../ai/environment.js';

// Human input uses the same legal-action checks and environment steps as a model.
export class HumanArenaAdapter {
  play({ environment, signal, onAction, onRejected=()=>{}, canAct=()=>true,maxActions=20 }) {
    if(!Number.isInteger(maxActions)||maxActions<1||maxActions>20)throw Error('Invalid human action cap');
    signal.throwIfAborted();
    this.actionsUsed=0;this.maxActions=maxActions;
    const pieceId = environment.engine.currentPiece?.pieceId;
    return new Promise((resolve, reject) => {
      let settled=false;
      const finish = error => {
        if(settled)return;settled=true;
        signal.removeEventListener('abort', abort); this.submit = null;
        error ? reject(error) : resolve();
      };
      const abort = () => finish(signal.reason);
      signal.addEventListener('abort', abort, {once:true});
      this.submit = action => {
        if (settled || signal.aborted || !canAct() || this.actionsUsed>=maxActions || (this.actionsUsed===maxActions-1&&action?.type!=='hardDrop')) return false;
        try {
          const accepted = validateAgentAction(action, environment.engine.getLegalActions());
          const step = environment.step(accepted);
          if (!step.actionSucceeded){onRejected();return false;}
          this.actionsUsed++;onAction(accepted);
          if (accepted.type === 'hardDrop' || environment.engine.isGameOver || environment.engine.currentPiece?.pieceId !== pieceId) finish();
          return true;
        } catch { onRejected();return false; }
      };
    });
  }
}
