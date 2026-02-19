/**
 * Bomb entity for Bomberman.
 * Timer counts down; when 0 it explodes.
 * The explosion is resolved by the host and the cells are reported back.
 */
class BombermanBomb {
  static FUSE_MS = 2500;
  static FLASH_MS = 600; // time explosion cells stay visible

  constructor(x, y, ownerId, radius) {
    this.x        = x;
    this.y        = y;
    this.ownerId  = ownerId;
    this.radius   = radius;
    this.timer    = BombermanBomb.FUSE_MS; // ms remaining
    this.exploded = false;
    this.id       = `${x},${y},${Date.now()}`;
  }

  tick(dt) {
    if (this.exploded) return false;
    this.timer -= dt * 1000;
    return this.timer <= 0;
  }

  serialize() {
    return {
      id:       this.id,
      x:        this.x,
      y:        this.y,
      ownerId:  this.ownerId,
      radius:   this.radius,
      timer:    this.timer,
      exploded: this.exploded,
    };
  }

  static fromSerial(data) {
    const b = new BombermanBomb(data.x, data.y, data.ownerId, data.radius);
    b.id       = data.id;
    b.timer    = data.timer;
    b.exploded = data.exploded;
    return b;
  }
}

window.BombermanBomb = BombermanBomb;
