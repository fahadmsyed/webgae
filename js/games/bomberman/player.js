/**
 * Player entity for Bomberman.
 */
class BombermanPlayer {
  constructor(id, x, y, color) {
    this.id         = id;    // 0 = host, 1 = guest
    this.x          = x;
    this.y          = y;
    this.color      = color;
    this.alive      = true;
    this.maxBombs   = 1;     // upgrades available in future
    this.bombRadius = 2;
    this.activeBombs = 0;    // bombs this player currently has placed
  }

  canPlaceBomb() {
    return this.alive && this.activeBombs < this.maxBombs;
  }

  kill() {
    this.alive = false;
  }

  serialize() {
    return {
      id:          this.id,
      x:           this.x,
      y:           this.y,
      alive:       this.alive,
      activeBombs: this.activeBombs,
      bombRadius:  this.bombRadius,
    };
  }

  static fromSerial(data) {
    const p = new BombermanPlayer(data.id, data.x, data.y, data.id === 0 ? '#2d6ef7' : '#f75d2d');
    p.alive       = data.alive;
    p.activeBombs = data.activeBombs;
    p.bombRadius  = data.bombRadius;
    return p;
  }
}

window.BombermanPlayer = BombermanPlayer;
