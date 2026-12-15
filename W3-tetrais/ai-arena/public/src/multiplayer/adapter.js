import { MultiplayerTransport } from './transport.js';

export class WebSimRoomTransport extends MultiplayerTransport {
  constructor(onMessage = () => {}, onStatus = () => {}) {
    super(onMessage, onStatus);
    this.socket = null;
    this.lastRoomRequest = null;
  }

  async connect() {
    if (this.socket) return this.socket;
    if (!globalThis.WebsimSocket) throw new Error('Websim multiplayer is unavailable on this page.');
    this.onStatus('connecting');
    const socket = await WebsimSocket.joinRoom();
    this.socket = socket;
    socket.onmessage = (event) => {
      if (this.socket !== socket) return;
      try {
        this.onMessage(JSON.parse(event.data));
      } catch {
        this.onStatus('A room message could not be read.');
      }
    };
    socket.onreconnect = () => {
      if (this.socket !== socket) return;
      this.lastRoomRequest = null;
      this.onStatus('resume-unavailable');
      this.closeSocketSilently(socket);
    };
    socket.onclose = (event) => {
      if (this.socket !== socket) return;
      this.socket = null;
      this.lastRoomRequest = null;
      this.onStatus(event.reason ? 'resume-unavailable: ' + event.reason : 'resume-unavailable');
    };
    return socket;
  }

  async createRoom(settings = {}) {
    this.prepareRoomRequest();
    await this.connect();
    this.lastRoomRequest = { type: 'create', settings };
    this.socket.send(this.lastRoomRequest);
  }

  async joinRoom(code) {
    this.prepareRoomRequest();
    await this.connect();
    this.lastRoomRequest = { type: 'join', code };
    this.socket.send(this.lastRoomRequest);
  }

  setReady(ready) {
    this.socket?.send({ type: 'ready', ready });
  }

  publishState(observation) {
    this.socket?.send({ type: 'state', observation });
  }

  sendChat(text) {
    this.socket?.send({ type: 'chat', text });
  }

  prepareRoomRequest() {
    if (!this.socket) return;
    this.socket.send({ type: 'leave' });
    this.closeSocketSilently(this.socket);
  }

  leave() {
    this.socket?.send({ type: 'leave' });
    this.lastRoomRequest = null;
    this.closeSocketSilently(this.socket);
  }

  closeSocketSilently(socket) {
    if (!socket) return;
    if (this.socket === socket) this.socket = null;
    socket.onmessage = null;
    socket.onreconnect = null;
    socket.onclose = null;
    socket.close?.(1000, 'Client disconnected');
  }

  disconnect() {
    this.closeSocketSilently(this.socket);
    this.lastRoomRequest = null;
    this.onStatus('disconnected');
  }
}

export class MultiplayerAdapter extends WebSimRoomTransport {}
