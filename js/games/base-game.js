/**
 * BaseGame — abstract base class for all mini games.
 *
 * Subclasses must implement:
 *   onStart()          — initialize game state, called after network is ready
 *   onMessage(msg)     — handle incoming network messages
 *   onTick(dt)         — (optional) called each animation frame with delta-time in seconds
 *   destroy()          — (optional) clean up game-specific resources (call super.destroy())
 */
class BaseGame {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {'host'|'guest'} role
   * @param {'pvp'|'coop'} mode
   */
  constructor(canvas, role, mode) {
    this.canvas  = canvas;
    this.ctx     = canvas ? canvas.getContext('2d') : null;
    this.role    = role;
    this.mode    = mode;
    this.isHost  = role === 'host';

    this._rafId       = null;
    this._lastTime    = null;
    this._msgHandler  = null;
    this._discHandler = null;
    this._keys        = {};          // currently held keys
    this._keyHandlers = {};          // key → action map (optional)
    this._keyDownFn   = null;
    this._keyUpFn     = null;
    this._destroyed   = false;
  }

  /** Called by game-loader once the network is confirmed ready. */
  start() {
    this._bindNetworkListeners();
    this._bindKeyListeners();
    this.onStart();
    if (this.canvas) {
      this._loop(performance.now());
    }
  }

  /** Override in subclass to initialise game state. */
  onStart() {}

  /** Override in subclass to handle messages from the remote peer. */
  onMessage(msg) {}

  /** Override in subclass for per-frame logic (called on every rAF). */
  onTick(dt) {}

  /** Send a JSON message to the remote peer. */
  send(message) {
    Network.send(message);
  }

  /** Clean up. Subclasses should call super.destroy(). */
  destroy() {
    this._destroyed = true;
    if (this._rafId) cancelAnimationFrame(this._rafId);
    if (this._msgHandler)  Bus.off('net:message',     this._msgHandler);
    if (this._discHandler) Bus.off('net:disconnected', this._discHandler);
    if (this._keyDownFn)   window.removeEventListener('keydown', this._keyDownFn);
    if (this._keyUpFn)     window.removeEventListener('keyup',   this._keyUpFn);
  }

  // ── Rendering helpers ────────────────────────────────

  clearCanvas(color = '#f8f7f4') {
    const { ctx, canvas } = this;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  /**
   * Draw rounded rectangle.
   */
  roundRect(x, y, w, h, r, fill, stroke) {
    const { ctx } = this;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    if (fill)   { ctx.fillStyle = fill;     ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
  }

  // ── Input helpers ────────────────────────────────────

  isKeyDown(key) {
    return !!this._keys[key.toLowerCase()];
  }

  // ── Private ──────────────────────────────────────────

  _bindNetworkListeners() {
    this._msgHandler = (msg) => {
      if (!this._destroyed) this.onMessage(msg);
    };
    this._discHandler = () => {
      if (!this._destroyed) Modal.showDisconnect();
    };
    Bus.on('net:message',     this._msgHandler);
    Bus.on('net:disconnected', this._discHandler);
  }

  _bindKeyListeners() {
    this._keyDownFn = (e) => {
      this._keys[e.key.toLowerCase()] = true;
      this.onKeyDown && this.onKeyDown(e);
    };
    this._keyUpFn = (e) => {
      this._keys[e.key.toLowerCase()] = false;
      this.onKeyUp && this.onKeyUp(e);
    };
    window.addEventListener('keydown', this._keyDownFn);
    window.addEventListener('keyup',   this._keyUpFn);
  }

  _loop(timestamp) {
    if (this._destroyed) return;
    const dt = this._lastTime === null ? 0 : Math.min((timestamp - this._lastTime) / 1000, 0.1);
    this._lastTime = timestamp;
    this.onTick(dt);
    this._rafId = requestAnimationFrame(ts => this._loop(ts));
  }
}

window.BaseGame = BaseGame;
