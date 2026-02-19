/**
 * RoomManager - room code, session state, URL building.
 */
class RoomManager {
  constructor() {
    this.code = null;
    this.game = null;   // 'pong' | 'snake' | 'tictactoe' | 'bomberman'
    this.mode = null;   // 'pvp' | 'coop'
    this.role = null;   // 'host' | 'guest'
  }

  generateCode() {
    return Utils.generateRoomCode();
  }

  save() {
    sessionStorage.setItem('webgae_room', JSON.stringify({
      code: this.code,
      game: this.game,
      mode: this.mode,
      role: this.role,
    }));
  }

  load() {
    const raw = sessionStorage.getItem('webgae_room');
    if (!raw) return false;
    try {
      const data = JSON.parse(raw);
      this.code = data.code;
      this.game = data.game;
      this.mode = data.mode;
      this.role = data.role;
      return true;
    } catch {
      return false;
    }
  }

  clear() {
    sessionStorage.removeItem('webgae_room');
  }

  buildGameUrl() {
    const base = location.pathname.replace(/[^/]*$/, '');
    return `${base}game.html?game=${this.game}&mode=${this.mode}&role=${this.role}&code=${this.code}`;
  }

  /** Read a URL search param */
  static getParam(key) {
    return new URLSearchParams(location.search).get(key);
  }
}

window.Room = new RoomManager();
