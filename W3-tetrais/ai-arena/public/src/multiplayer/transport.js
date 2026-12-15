export class MultiplayerTransport {
  constructor(onMessage = () => {}, onStatus = () => {}) {
    this.onMessage = onMessage;
    this.onStatus = onStatus;
  }

  connect() { throw new Error('connect() must be implemented by a multiplayer transport.'); }
  createRoom() { throw new Error('createRoom() must be implemented by a multiplayer transport.'); }
  joinRoom() { throw new Error('joinRoom() must be implemented by a multiplayer transport.'); }
  setReady() { throw new Error('setReady() must be implemented by a multiplayer transport.'); }
  publishState() { throw new Error('publishState() must be implemented by a multiplayer transport.'); }
  sendChat() { throw new Error('sendChat() must be implemented by a multiplayer transport.'); }
  leave() { throw new Error('leave() must be implemented by a multiplayer transport.'); }
  disconnect() { throw new Error('disconnect() must be implemented by a multiplayer transport.'); }

  dispose() {
    this.disconnect();
    this.onMessage = () => {};
    this.onStatus = () => {};
  }
}
