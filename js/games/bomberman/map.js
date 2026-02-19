/**
 * GameMap — 15×13 grid for Bomberman.
 * Cell types:
 *   0 = EMPTY
 *   1 = SOLID_WALL   (indestructible)
 *   2 = SOFT_WALL    (destructible)
 *   3 = EXPLOSION    (transient, rendered only)
 */
const CELL = {
  EMPTY:      0,
  SOLID_WALL: 1,
  SOFT_WALL:  2,
  EXPLOSION:  3,
};

class GameMap {
  static W = 15;
  static H = 13;

  constructor() {
    this.grid = [];
    this._clearGrid();
  }

  /**
   * Generate map from seed string (room code).
   * Both host and guest produce identical results.
   */
  generate(seed) {
    const rng = new Utils.SeededRandom(seed);
    this._clearGrid();

    const W = GameMap.W, H = GameMap.H;

    // Outer border: solid
    for (let x = 0; x < W; x++) {
      this.grid[0][x] = CELL.SOLID_WALL;
      this.grid[H-1][x] = CELL.SOLID_WALL;
    }
    for (let y = 0; y < H; y++) {
      this.grid[y][0] = CELL.SOLID_WALL;
      this.grid[y][W-1] = CELL.SOLID_WALL;
    }

    // Internal solid pillars (every even row/col)
    for (let y = 2; y < H - 1; y += 2) {
      for (let x = 2; x < W - 1; x += 2) {
        this.grid[y][x] = CELL.SOLID_WALL;
      }
    }

    // Soft walls (random, 60% fill in eligible cells)
    // Keep player start corners clear: (1,1), (2,1), (1,2) and (W-2,H-2), (W-3,H-2), (W-2,H-3)
    const safeZones = new Set([
      '1,1','2,1','1,2',
      `${W-2},${H-2}`,`${W-3},${H-2}`,`${W-2},${H-3}`,
    ]);

    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        if (this.grid[y][x] !== CELL.EMPTY) continue;
        if (safeZones.has(`${x},${y}`)) continue;
        if (rng.next() < 0.55) {
          this.grid[y][x] = CELL.SOFT_WALL;
        }
      }
    }
  }

  isWalkable(x, y) {
    if (x < 0 || x >= GameMap.W || y < 0 || y >= GameMap.H) return false;
    return this.grid[y][x] === CELL.EMPTY;
  }

  isSolid(x, y) {
    if (x < 0 || x >= GameMap.W || y < 0 || y >= GameMap.H) return true;
    return this.grid[y][x] === CELL.SOLID_WALL;
  }

  destroyAt(x, y) {
    if (this.grid[y] && this.grid[y][x] === CELL.SOFT_WALL) {
      this.grid[y][x] = CELL.EMPTY;
      return true;
    }
    return false;
  }

  /** Collect cells an explosion reaches from (ox, oy) with given radius. */
  getExplosionCells(ox, oy, radius) {
    const cells = [{ x: ox, y: oy }];
    const dirs = [{dx:1,dy:0},{dx:-1,dy:0},{dx:0,dy:1},{dx:0,dy:-1}];
    dirs.forEach(({ dx, dy }) => {
      for (let i = 1; i <= radius; i++) {
        const x = ox + dx * i, y = oy + dy * i;
        if (x < 0 || x >= GameMap.W || y < 0 || y >= GameMap.H) break;
        const cell = this.grid[y][x];
        if (cell === CELL.SOLID_WALL) break;
        cells.push({ x, y });
        if (cell === CELL.SOFT_WALL) break; // stops after destroying
      }
    });
    return cells;
  }

  _clearGrid() {
    for (let y = 0; y < GameMap.H; y++) {
      this.grid[y] = new Array(GameMap.W).fill(CELL.EMPTY);
    }
  }
}

window.GameMap = GameMap;
window.CELL = CELL;
