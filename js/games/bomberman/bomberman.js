/**
 * Bomberman — canvas game supporting PvP and Co-op.
 *
 * Grid: 15×13 cells, 40px each → 600×520 canvas.
 *
 * PvP:  eliminate opponent with bombs. Friendly fire ON.
 * Co-op: eliminate AI enemies together. Friendly fire OFF.
 *
 * Authority: host runs all physics/AI/explosions and sends delta state.
 * Guest sends input events only.
 *
 * Controls:
 *   Host (P1, blue):  WASD to move, Space to place bomb
 *   Guest (P2, red):  ↑↓←→ to move, Enter to place bomb
 */
class Bomberman extends BaseGame {
  static CELL_PX  = 40;
  static W_CELLS  = GameMap.W;
  static H_CELLS  = GameMap.H;

  constructor(canvas, role, mode) {
    super(canvas, role, mode);
    this.W = Bomberman.W_CELLS * Bomberman.CELL_PX;
    this.H = Bomberman.H_CELLS * Bomberman.CELL_PX;

    // Shared state (host authoritative)
    this.map        = new GameMap();
    this.players    = [];
    this.bombs      = [];
    this.explosions = []; // { x, y, ttl } visual only
    this.enemies    = []; // co-op only
    this.score      = [0, 0]; // kills (pvp) or enemy kills shared (coop)

    // Host: pending inputs from guest
    this._guestInputQueue = [];

    // Guest: last received state
    this._lastState = null;

    // co-op enemy spawning
    this._enemyTimer    = 0;
    this._enemySpawnMs  = 8000;
    this._enemyIdCtr    = 0;
    this._maxEnemies    = 5;

    this._gameOver = false;
  }

  onStart() {
    this.canvas.width  = this.W;
    this.canvas.height = this.H;

    // Generate map from room code (deterministic)
    this.map.generate(Room.code);

    if (this.isHost) {
      this._initPlayers();
      if (this.mode === 'coop') this._spawnEnemy();
      this.send({ type: 'ready' });
    } else {
      HUD.setStatus('Waiting for host…');
    }
  }

  onMessage(msg) {
    switch (msg.type) {
      case 'ready':
        if (!this.isHost) {
          HUD.setStatus('');
        }
        break;
      case 'input':
        if (this.isHost) this._guestInputQueue.push(msg.data);
        break;
      case 'state':
        if (!this.isHost) this._applyGuestState(msg.data);
        break;
      case 'game-over':
        this._handleGameOver(msg.data.winner, msg.data.scores);
        break;
    }
  }

  onKeyDown(e) {
    const key = e.key.toLowerCase();

    if (this.isHost) {
      const dirs = { w:'up', s:'down', a:'left', d:'right' };
      if (dirs[key]) this._tryMovePlayer(0, dirs[key]);
      if (key === ' ') this._tryPlaceBomb(0);
    } else {
      const dirs = { arrowup:'up', arrowdown:'down', arrowleft:'left', arrowright:'right' };
      if (dirs[key]) this.send({ type:'input', data:{ action:'move', dir:dirs[key] } });
      if (key === 'enter') this.send({ type:'input', data:{ action:'bomb' } });
    }

    // Prevent page scroll on arrows/space
    const prevent = ['arrowup','arrowdown','arrowleft','arrowright',' ','enter'];
    if (prevent.includes(key)) e.preventDefault();
  }

  onTick(dt) {
    if (this.isHost) {
      this._hostTick(dt);
    } else {
      // Guest: render last received state
      if (this._lastState) this._render(this._lastState);
      else this._renderEmpty();
    }
  }

  // ── Host tick ─────────────────────────────────────

  _hostTick(dt) {
    if (this._gameOver) return;

    // Process guest inputs
    while (this._guestInputQueue.length) {
      const input = this._guestInputQueue.shift();
      if (input.action === 'move') this._tryMovePlayer(1, input.dir);
      if (input.action === 'bomb') this._tryPlaceBomb(1);
    }

    // Tick bombs
    const newExplosions = [];
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const bomb = this.bombs[i];
      if (bomb.tick(dt)) {
        // Explode
        const cells = this.map.getExplosionCells(bomb.x, bomb.y, bomb.radius);
        // Destroy soft walls
        cells.forEach(c => this.map.destroyAt(c.x, c.y));
        // Track visual explosion
        cells.forEach(c => newExplosions.push({ x: c.x, y: c.y, ttl: BombermanBomb.FLASH_MS }));
        // Damage players
        cells.forEach(ec => {
          this.players.forEach(p => {
            if (!p.alive) return;
            if (this.mode === 'coop' && p.id === bomb.ownerId) return; // no self-damage in co-op
            if (p.x === ec.x && p.y === ec.y) p.kill();
          });
          // Damage enemies
          this.enemies.forEach(en => {
            if (en.alive && en.x === ec.x && en.y === ec.y) {
              en.kill();
              this.score[bomb.ownerId]++;
            }
          });
          // Chain bomb explosions
          this.bombs.forEach(b2 => {
            if (!b2.exploded && b2.x === ec.x && b2.y === ec.y) {
              b2.timer = 0;
            }
          });
        });
        // Return bomb slot to player
        const owner = this.players.find(p => p.id === bomb.ownerId);
        if (owner) owner.activeBombs = Math.max(0, owner.activeBombs - 1);
        bomb.exploded = true;
        this.bombs.splice(i, 1);
      }
    }

    // Tick explosion visuals
    newExplosions.forEach(e => this.explosions.push(e));
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      this.explosions[i].ttl -= dt * 1000;
      if (this.explosions[i].ttl <= 0) this.explosions.splice(i, 1);
    }

    // Tick enemies (co-op)
    if (this.mode === 'coop') {
      this.enemies.forEach(en => {
        en.tick(dt, this.map, this.players, this.bombs);
        en.checkContact(this.players, false);
      });
      // Spawn new enemies
      this._enemyTimer += dt * 1000;
      if (this._enemyTimer >= this._enemySpawnMs &&
          this.enemies.filter(e => e.alive).length < this._maxEnemies) {
        this._spawnEnemy();
        this._enemyTimer = 0;
      }
    }

    // Build and send state
    const state = this._buildState();
    this.send({ type: 'state', data: state });

    // Update HUD
    HUD.setScore(1, this.score[0]);
    HUD.setScore(2, this.mode === 'coop' ? this.score[0] : this.score[1]);

    // Render
    this._render(state);

    // Check win condition
    this._checkWin();
  }

  _tryMovePlayer(pid, dir) {
    const player = this.players[pid];
    if (!player || !player.alive) return;
    const dx = { left:-1, right:1, up:0, down:0 }[dir];
    const dy = { left:0, right:0, up:-1, down:1 }[dir];
    const nx = player.x + dx, ny = player.y + dy;
    if (this.map.isWalkable(nx, ny) &&
        !this.bombs.some(b => b.x === nx && b.y === ny)) {
      player.x = nx;
      player.y = ny;
    }
  }

  _tryPlaceBomb(pid) {
    const player = this.players[pid];
    if (!player || !player.canPlaceBomb()) return;
    // No stacking bombs on same cell
    if (this.bombs.some(b => b.x === player.x && b.y === player.y)) return;
    const bomb = new BombermanBomb(player.x, player.y, pid, player.bombRadius);
    this.bombs.push(bomb);
    player.activeBombs++;
  }

  _checkWin() {
    if (this._gameOver) return;

    if (this.mode === 'pvp') {
      const p0 = this.players[0], p1 = this.players[1];
      if (!p0.alive && !p1.alive) {
        this._endGame('draw', this.score);
      } else if (!p1.alive) {
        this._endGame('host', this.score);
      } else if (!p0.alive) {
        this._endGame('guest', this.score);
      }
    } else {
      // co-op: win if all enemies are dead (after at least a few spawned)
      if (this._enemyIdCtr >= 3 && this.enemies.every(e => !e.alive)) {
        this._endGame('coop-win', this.score);
      }
      // lose if all players dead
      if (this.players.every(p => !p.alive)) {
        this._endGame('coop-lose', this.score);
      }
    }
  }

  _endGame(result, scores) {
    this._gameOver = true;
    this.send({ type: 'game-over', data: { winner: result, scores } });
    this._handleGameOver(result, scores);
  }

  // ── Init helpers ──────────────────────────────────

  _initPlayers() {
    const W = Bomberman.W_CELLS, H = Bomberman.H_CELLS;
    this.players = [
      new BombermanPlayer(0, 1, 1, '#2d6ef7'),
      new BombermanPlayer(1, W - 2, H - 2, '#f75d2d'),
    ];
  }

  _spawnEnemy() {
    const W = Bomberman.W_CELLS, H = Bomberman.H_CELLS;
    // Spawn near center-ish, find a walkable cell
    const candidates = [];
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        if (this.map.isWalkable(x, y)) {
          // Must be far from both players
          const far = this.players.every(p =>
            Math.abs(p.x - x) + Math.abs(p.y - y) > 4
          );
          if (far) candidates.push({ x, y });
        }
      }
    }
    if (!candidates.length) return;
    const pos = candidates[Utils.randomInt(0, candidates.length - 1)];
    this.enemies.push(new BombermanEnemy(this._enemyIdCtr++, pos.x, pos.y));
  }

  // ── State serialization ───────────────────────────

  _buildState() {
    return {
      players:    this.players.map(p => p.serialize()),
      bombs:      this.bombs.map(b => b.serialize()),
      explosions: this.explosions.map(e => ({ x: e.x, y: e.y })),
      enemies:    this.enemies.map(e => e.serialize()),
      // Send map as flat array for efficiency (only changed cells via delta is complex;
      // for simplicity send full grid — 195 cells × 1 byte = ~195 bytes, negligible)
      grid:       this.map.grid,
      score:      this.score,
    };
  }

  _applyGuestState(state) {
    this._lastState = state;
    HUD.setScore(1, state.score[0]);
    HUD.setScore(2, this.mode === 'coop' ? state.score[0] : state.score[1]);
  }

  // ── Rendering ──────────────────────────────────────

  _render(state) {
    if (!state || !state.grid) { this._renderEmpty(); return; }
    const { ctx } = this;
    const C = Bomberman.CELL_PX;
    const W = Bomberman.W_CELLS, H = Bomberman.H_CELLS;
    const grid = state.grid;

    ctx.clearRect(0, 0, this.W, this.H);

    // Draw grid cells
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const cell = grid[y][x];
        const px = x * C, py = y * C;

        if (cell === CELL.SOLID_WALL) {
          // Solid wall — dark block with subtle inner highlight
          ctx.fillStyle = '#c9c4bc';
          ctx.fillRect(px, py, C, C);
          ctx.fillStyle = '#d4cfc8';
          ctx.fillRect(px + 1, py + 1, C - 2, C / 3);
        } else if (cell === CELL.SOFT_WALL) {
          // Soft wall — lighter, rounded
          ctx.fillStyle = '#f8f7f4';
          ctx.fillRect(px, py, C, C);
          this.roundRect(px + 3, py + 3, C - 6, C - 6, 4, '#e0dbd2');
          // Crack lines
          ctx.strokeStyle = '#c9c4bc';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px + 10, py + 8);
          ctx.lineTo(px + 14, py + 20);
          ctx.lineTo(px + 18, py + 15);
          ctx.stroke();
        } else {
          // Empty floor
          ctx.fillStyle = '#f8f7f4';
          ctx.fillRect(px, py, C, C);
          // Subtle grid line
          ctx.strokeStyle = '#eeebe5';
          ctx.lineWidth = 0.5;
          ctx.strokeRect(px, py, C, C);
        }
      }
    }

    // Explosions
    state.explosions.forEach(e => {
      const px = e.x * C, py = e.y * C;
      ctx.fillStyle = '#f59e0b';
      ctx.globalAlpha = 0.85;
      this.roundRect(px + 2, py + 2, C - 4, C - 4, 4, '#f59e0b');
      ctx.globalAlpha = 1;
    });

    // Bombs
    state.bombs.forEach(b => {
      const cx = b.x * C + C / 2;
      const cy = b.y * C + C / 2;
      const pulse = 0.8 + 0.2 * Math.sin((BombermanBomb.FUSE_MS - b.timer) / 150);
      const r = (C / 2 - 4) * pulse;

      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#1a1a1a';
      ctx.fill();

      // Fuse
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx + 2, cy - r);
      ctx.quadraticCurveTo(cx + 10, cy - r - 8, cx + 8, cy - r - 14);
      ctx.stroke();

      // Fuse spark
      const timerFrac = b.timer / BombermanBomb.FUSE_MS;
      if (timerFrac < 0.5) {
        ctx.beginPath();
        ctx.arc(cx + 8, cy - r - 14, 3, 0, Math.PI * 2);
        ctx.fillStyle = timerFrac < 0.2 ? '#ef4444' : '#f59e0b';
        ctx.fill();
      }
    });

    // Players
    state.players.forEach(p => {
      if (!p.alive) {
        // Draw ghost / X
        ctx.globalAlpha = 0.3;
        const px = p.x * C + C / 2;
        const py = p.y * C + C / 2;
        const color = p.id === 0 ? '#2d6ef7' : '#f75d2d';
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(px - 8, py - 8); ctx.lineTo(px + 8, py + 8);
        ctx.moveTo(px + 8, py - 8); ctx.lineTo(px - 8, py + 8);
        ctx.stroke();
        ctx.globalAlpha = 1;
        return;
      }
      const color = p.id === 0 ? '#2d6ef7' : '#f75d2d';
      this._drawPlayer(p.x, p.y, color);
    });

    // Enemies (co-op)
    state.enemies.forEach(e => {
      if (!e.alive) return;
      this._drawEnemy(e.x, e.y);
    });
  }

  _drawPlayer(gx, gy, color) {
    const C = Bomberman.CELL_PX;
    const px = gx * C + 3, py = gy * C + 3;
    const size = C - 6;

    // Body
    this.roundRect(px, py, size, size, 8, color);

    // Eyes
    const cx = gx * C + C / 2;
    const cy = gy * C + C / 2;
    this.ctx.fillStyle = 'white';
    this.ctx.beginPath();
    this.ctx.arc(cx - 6, cy - 4, 4, 0, Math.PI * 2);
    this.ctx.arc(cx + 6, cy - 4, 4, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.fillStyle = '#1a1a1a';
    this.ctx.beginPath();
    this.ctx.arc(cx - 5, cy - 4, 2, 0, Math.PI * 2);
    this.ctx.arc(cx + 5, cy - 4, 2, 0, Math.PI * 2);
    this.ctx.fill();
  }

  _drawEnemy(gx, gy) {
    const C = Bomberman.CELL_PX;
    const cx = gx * C + C / 2;
    const cy = gy * C + C / 2;

    // Enemy SVG-style diamond shape
    this.ctx.fillStyle = '#ef4444';
    this.ctx.beginPath();
    this.ctx.moveTo(cx, cy - 14);
    this.ctx.lineTo(cx + 14, cy);
    this.ctx.lineTo(cx, cy + 14);
    this.ctx.lineTo(cx - 14, cy);
    this.ctx.closePath();
    this.ctx.fill();

    // Eyes
    this.ctx.fillStyle = 'white';
    this.ctx.beginPath();
    this.ctx.arc(cx - 4, cy - 2, 3, 0, Math.PI * 2);
    this.ctx.arc(cx + 4, cy - 2, 3, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.fillStyle = '#1a1a1a';
    this.ctx.beginPath();
    this.ctx.arc(cx - 3, cy - 2, 1.5, 0, Math.PI * 2);
    this.ctx.arc(cx + 5, cy - 2, 1.5, 0, Math.PI * 2);
    this.ctx.fill();
  }

  _renderEmpty() {
    const { ctx } = this;
    ctx.fillStyle = '#f8f7f4';
    ctx.fillRect(0, 0, this.W, this.H);
    ctx.fillStyle = '#a09890';
    ctx.font = '16px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Loading map…', this.W / 2, this.H / 2);
  }

  _handleGameOver(result, scores) {
    this._gameOver = true;

    let winner;
    if (result === 'coop-win')  winner = 'host';   // triggers trophy
    else if (result === 'coop-lose') winner = 'draw'; // triggers neutral icon
    else winner = result;

    setTimeout(() => {
      Modal.showGameOver({
        winner,
        scores,
        onHome: () => { window.location.href = 'index.html'; },
      });
    }, 700);
  }
}

window.Bomberman = Bomberman;
