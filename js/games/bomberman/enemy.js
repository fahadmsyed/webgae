/**
 * Enemy AI for Bomberman co-op mode.
 * Simple BFS pathfinding toward the nearest player.
 * Moves every MOVE_INTERVAL_MS milliseconds.
 */
class BombermanEnemy {
  static MOVE_INTERVAL_MS = 600;

  constructor(id, x, y) {
    this.id        = id;
    this.x         = x;
    this.y         = y;
    this.alive     = true;
    this._moveTimer = 0;
  }

  tick(dt, map, players, bombs) {
    if (!this.alive) return;
    this._moveTimer += dt * 1000;
    if (this._moveTimer < BombermanEnemy.MOVE_INTERVAL_MS) return;
    this._moveTimer = 0;

    const target = this._nearestPlayer(players);
    if (!target) return;

    const next = this._bfsStep(map, target);
    if (next) {
      this.x = next.x;
      this.y = next.y;
    }
  }

  /** Check if enemy overlaps any player (kills the player on contact). */
  checkContact(players, isFriendlyFire) {
    players.forEach(p => {
      if (p.alive && p.x === this.x && p.y === this.y) {
        p.kill();
      }
    });
  }

  kill() { this.alive = false; }

  serialize() {
    return { id: this.id, x: this.x, y: this.y, alive: this.alive };
  }

  static fromSerial(data) {
    const e = new BombermanEnemy(data.id, data.x, data.y);
    e.alive = data.alive;
    return e;
  }

  // ── Pathfinding ──────────────────────────────────

  _nearestPlayer(players) {
    const alive = players.filter(p => p.alive);
    if (!alive.length) return null;
    return alive.reduce((best, p) => {
      const d = Math.abs(p.x - this.x) + Math.abs(p.y - this.y);
      const bd = Math.abs(best.x - this.x) + Math.abs(best.y - this.y);
      return d < bd ? p : best;
    });
  }

  _bfsStep(map, target) {
    const start = { x: this.x, y: this.y };
    const goal  = { x: target.x, y: target.y };

    if (start.x === goal.x && start.y === goal.y) return null;

    const queue   = [start];
    const visited = new Set([`${start.x},${start.y}`]);
    const parent  = new Map();
    const dirs    = [{dx:1,dy:0},{dx:-1,dy:0},{dx:0,dy:1},{dx:0,dy:-1}];

    while (queue.length) {
      const cur = queue.shift();
      if (cur.x === goal.x && cur.y === goal.y) {
        // Trace back to first step
        let node = `${cur.x},${cur.y}`;
        const startKey = `${start.x},${start.y}`;
        while (parent.get(node) !== startKey) {
          node = parent.get(node);
          if (!node) return null;
        }
        const [nx, ny] = node.split(',').map(Number);
        return { x: nx, y: ny };
      }
      for (const { dx, dy } of dirs) {
        const nx = cur.x + dx, ny = cur.y + dy;
        const key = `${nx},${ny}`;
        if (!visited.has(key) && map.isWalkable(nx, ny)) {
          visited.add(key);
          parent.set(key, `${cur.x},${cur.y}`);
          queue.push({ x: nx, y: ny });
        }
      }
    }
    return null; // no path
  }
}

window.BombermanEnemy = BombermanEnemy;
