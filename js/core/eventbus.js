/**
 * EventBus - tiny pub/sub for decoupled module communication.
 * Usage:
 *   Bus.on('net:message', handler)
 *   Bus.emit('net:message', data)
 *   Bus.off('net:message', handler)
 */
class EventBus {
  constructor() {
    this._listeners = {};
  }

  on(event, callback) {
    if (!this._listeners[event]) this._listeners[event] = [];
    this._listeners[event].push(callback);
    return () => this.off(event, callback);
  }

  off(event, callback) {
    if (!this._listeners[event]) return;
    this._listeners[event] = this._listeners[event].filter(cb => cb !== callback);
  }

  emit(event, data) {
    if (!this._listeners[event]) return;
    this._listeners[event].forEach(cb => {
      try { cb(data); } catch (e) { console.error(`[Bus] Error in "${event}" handler:`, e); }
    });
  }

  offAll(event) {
    delete this._listeners[event];
  }
}

window.Bus = new EventBus();
