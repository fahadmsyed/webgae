/**
 * NetworkManager - PeerJS wrapper.
 *
 * Room code → PeerJS ID mapping:
 *   host peer ID = "webgae-" + roomCode
 *   guest peer ID = random (assigned by PeerJS)
 *
 * Emits on Bus:
 *   'net:peer-joined'   - a peer connected (both host and guest fire this)
 *   'net:message'       - received a data message (parsed JSON)
 *   'net:disconnected'  - connection closed
 *   'net:error'         - PeerJS error { type, message }
 */
class NetworkManager {
  constructor() {
    this.peer = null;
    this.conn = null;
    this.isHost = false;
  }

  /**
   * Host: create a Peer with a fixed ID derived from room code.
   */
  createRoom(roomCode) {
    this.isHost = true;
    this._destroyPeer();

    const peerId = 'webgae-' + roomCode;
    this.peer = new Peer(peerId);
    this._bindPeerEvents();
  }

  /**
   * Guest: create an anonymous Peer, then connect to host's peer ID.
   */
  joinRoom(roomCode) {
    this.isHost = false;
    this._destroyPeer();

    this.peer = new Peer();
    this.peer.on('open', () => {
      const conn = this.peer.connect('webgae-' + roomCode, { reliable: true });
      this._setupConnection(conn);
    });
    this._bindPeerEvents();
  }

  /**
   * Send a JSON message to the connected peer.
   */
  send(message) {
    if (!this.conn || !this.conn.open) {
      console.warn('[Network] Cannot send — no open connection');
      return;
    }
    this.conn.send(JSON.stringify(message));
  }

  destroy() {
    this._destroyPeer();
  }

  // ── Private ────────────────────────────────────────────

  _bindPeerEvents() {
    this.peer.on('error', (err) => {
      if (err.type === 'unavailable-id') {
        // Room code collision — generate a new one and retry
        const newCode = Utils.generateRoomCode();
        Room.code = newCode;
        Bus.emit('net:code-collision', { newCode });
        this.createRoom(newCode);
        return;
      }
      console.error('[Network] PeerJS error:', err);
      Bus.emit('net:error', { type: err.type, message: err.message });
    });

    // Host waits for incoming connections
    if (this.isHost) {
      this.peer.on('connection', (conn) => {
        this._setupConnection(conn);
      });
    }
  }

  _setupConnection(conn) {
    this.conn = conn;

    conn.on('open', () => {
      Bus.emit('net:peer-joined', { isHost: this.isHost });
    });

    conn.on('data', (rawData) => {
      let msg;
      try {
        msg = JSON.parse(rawData);
      } catch {
        console.warn('[Network] Non-JSON message received:', rawData);
        return;
      }
      Bus.emit('net:message', msg);
    });

    conn.on('close', () => {
      Bus.emit('net:disconnected', {});
    });

    conn.on('error', (err) => {
      console.error('[Network] Connection error:', err);
      Bus.emit('net:error', { type: 'connection', message: err.message });
    });
  }

  _destroyPeer() {
    if (this.conn) {
      try { this.conn.close(); } catch {}
      this.conn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch {}
      this.peer = null;
    }
  }
}

window.Network = new NetworkManager();
