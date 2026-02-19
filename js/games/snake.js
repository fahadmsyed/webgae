/**
 * SnakeBattle — canvas 1v1 PvP.
 *
 * Grid: 30×20 cells, 20px each → 600×400 canvas.
 * Tick every 150ms (host runs the loop).
 *
 * Host (snake 0, blue): WASD.
 * Guest (snake 1, red): ↑↓←→ arrow keys.
 *
 * Win: opponent's snake dies first.
 */
class SnakeBattle extends BaseGame {
  static GRID_W  = 30;
  static GRID_H  = 20;
  static CELL    = 20;
  static TICK_MS = 150;

  constructor(canvas, role, mode) {
    super(canvas, role, mode);
    this.W = SnakeBattle.GRID_W * SnakeBattle.CELL;
    this.H = SnakeBattle.GRID_H * SnakeBattle.CELL;

    // Host-authoritative state
    this.snakes     = [];
    this.food       = [];
    this.pendingDir = [null, null]; // queued direction changes per snake

    // Guest: receives state, stores for rendering
    this._lastState = null;
    this._guestDir  = null;

    this._tickInterval = null;
  }

  onStart() {
    this.canvas.width  = this.W;
    this.canvas.height = this.H;

    if (this.isHost) {
      this._initState();
      this.send({ type: 'ready' });
    } else {
      HUD.setStatus('Waiting for host…');
    }
  }

  onMessage(msg) {
    switch (msg.type) {
      case 'ready':
        if (!this.isHost) {
          HUD.setStatus('Get ready!');
          setTimeout(() => HUD.setStatus(''), 1000);
        }
        break;
      case 'direction':
        // Host receives guest direction
        if (this.isHost) this.pendingDir[1] = msg.data.dir;
        break;
      case 'state':
        // Guest renders received state
        if (!this.isHost) this._lastState = msg.data;
        break;
      case 'game-over':
        this._onGameOver(msg.data.winner, msg.data.scores);
        break;
    }
  }

  onKeyDown(e) {
    if (!this.isHost) {
      // Guest: arrow keys → send direction
      const map = {
        arrowup: 'up', arrowdown: 'down',
        arrowleft: 'left', arrowright: 'right',
      };
      const dir = map[e.key.toLowerCase()];
      if (dir) {
        this._guestDir = dir;
        this.send({ type: 'direction', data: { dir } });
      }
    } else {
      // Host: WASD
      const map = { w: 'up', s: 'down', a: 'left', d: 'right' };
      const dir = map[e.key.toLowerCase()];
      if (dir) this.pendingDir[0] = dir;
    }
  }

  onTick(dt) {
    if (!this.isHost) {
      // Guest just renders
      if (this._lastState) this._renderState(this._lastState);
      return;
    }
    // Host tick is driven by setInterval, not rAF, but we still need rAF for rendering
    if (this.snakes.length) this._renderState(this._buildStateObj());
  }

  destroy() {
    if (this._tickInterval) clearInterval(this._tickInterval);
    super.destroy();
  }

  // ── Host: game state ─────────────────────────────

  _initState() {
    const G = SnakeBattle;
    this.snakes = [
      { cells: [{x:2,y:1},{x:1,y:1},{x:0,y:1}], dir: 'right', nextDir: 'right', alive: true, score: 0 },
      { cells: [{x:G.GRID_W-3,y:G.GRID_H-2},{x:G.GRID_W-2,y:G.GRID_H-2},{x:G.GRID_W-1,y:G.GRID_H-2}], dir: 'left', nextDir: 'left', alive: true, score: 0 },
    ];
    this.pendingDir = [null, null];
    this.food = [];
    this._spawnFood();

    // Countdown then start
    let count = 3;
    const countdown = () => {
      if (count > 0) {
        HUD.setStatus(`Starting in ${count}…`);
        count--;
        setTimeout(countdown, 900);
      } else {
        HUD.setStatus('');
        this._tickInterval = setInterval(() => this._tick(), SnakeBattle.TICK_MS);
      }
    };
    countdown();
  }

  _tick() {
    // Apply queued directions (can't reverse 180°)
    for (let i = 0; i < 2; i++) {
      const snake = this.snakes[i];
      if (!snake.alive) continue;
      const pending = this.pendingDir[i];
      if (pending && !this._isOpposite(snake.dir, pending)) {
        snake.nextDir = pending;
      }
      this.pendingDir[i] = null;
    }

    // Move each alive snake
    for (let i = 0; i < 2; i++) {
      const snake = this.snakes[i];
      if (!snake.alive) continue;
      snake.dir = snake.nextDir;
      const head = snake.cells[0];
      const newHead = this._step(head, snake.dir);
      snake.cells.unshift(newHead);
    }

    // Check food consumption before collision (so both snakes can eat same frame)
    for (let i = 0; i < 2; i++) {
      const snake = this.snakes[i];
      if (!snake.alive) continue;
      const head = snake.cells[0];
      const fi = this.food.findIndex(f => f.x === head.x && f.y === head.y);
      if (fi !== -1) {
        this.food.splice(fi, 1);
        snake.score++;
        // Don't remove tail — snake grows
        this._spawnFood();
      } else {
        snake.cells.pop(); // move (no growth)
      }
    }

    // Collision detection
    for (let i = 0; i < 2; i++) {
      const snake = this.snakes[i];
      if (!snake.alive) continue;
      const head = snake.cells[0];

      // Wall collision
      if (head.x < 0 || head.x >= SnakeBattle.GRID_W ||
          head.y < 0 || head.y >= SnakeBattle.GRID_H) {
        snake.alive = false;
        continue;
      }

      // Self collision
      if (snake.cells.slice(1).some(c => c.x === head.x && c.y === head.y)) {
        snake.alive = false;
        continue;
      }

      // Other snake collision (check against all cells of the other snake)
      const other = this.snakes[1 - i];
      if (other.cells.some(c => c.x === head.x && c.y === head.y)) {
        snake.alive = false;
        continue;
      }
    }

    // Send state to guest
    const stateObj = this._buildStateObj();
    this.send({ type: 'state', data: stateObj });

    // Update HUD scores
    HUD.setScore(1, this.snakes[0].score);
    HUD.setScore(2, this.snakes[1].score);

    // Check game over
    const bothDead = !this.snakes[0].alive && !this.snakes[1].alive;
    const oneDead  = !this.snakes[0].alive || !this.snakes[1].alive;

    if (bothDead) {
      clearInterval(this._tickInterval);
      const scores = [this.snakes[0].score, this.snakes[1].score];
      this.send({ type: 'game-over', data: { winner: 'draw', scores } });
      this._onGameOver('draw', scores);
    } else if (oneDead) {
      clearInterval(this._tickInterval);
      const winner = this.snakes[0].alive ? 'host' : 'guest';
      const scores = [this.snakes[0].score, this.snakes[1].score];
      this.send({ type: 'game-over', data: { winner, scores } });
      this._onGameOver(winner, scores);
    }
  }

  _buildStateObj() {
    return {
      snakes: this.snakes.map(s => ({
        cells: s.cells,
        alive: s.alive,
        score: s.score,
      })),
      food: this.food,
    };
  }

  _step(pos, dir) {
    const d = { up:{x:0,y:-1}, down:{x:0,y:1}, left:{x:-1,y:0}, right:{x:1,y:0} };
    return { x: pos.x + d[dir].x, y: pos.y + d[dir].y };
  }

  _isOpposite(a, b) {
    return (a==='up'&&b==='down')||(a==='down'&&b==='up')||
           (a==='left'&&b==='right')||(a==='right'&&b==='left');
  }

  _spawnFood() {
    // Avoid occupied cells
    const occupied = new Set();
    this.snakes.forEach(s => s.cells.forEach(c => occupied.add(`${c.x},${c.y}`)));
    this.food.forEach(f => occupied.add(`${f.x},${f.y}`));

    let x, y, tries = 0;
    do {
      x = Utils.randomInt(0, SnakeBattle.GRID_W - 1);
      y = Utils.randomInt(0, SnakeBattle.GRID_H - 1);
      tries++;
    } while (occupied.has(`${x},${y}`) && tries < 200);

    this.food.push({ x, y });
  }

  // ── Rendering ──────────────────────────────────────

  _renderState(state) {
    const { ctx } = this;
    const C = SnakeBattle.CELL;

    // Background
    ctx.fillStyle = '#f8f7f4';
    ctx.fillRect(0, 0, this.W, this.H);

    // Grid dots
    ctx.fillStyle = '#e0dbd2';
    for (let x = 0; x < SnakeBattle.GRID_W; x++) {
      for (let y = 0; y < SnakeBattle.GRID_H; y++) {
        ctx.beginPath();
        ctx.arc(x * C + C / 2, y * C + C / 2, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Food (apple)
    state.food.forEach(f => {
      const cx = f.x * C + C / 2;
      const cy = f.y * C + C / 2;
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(cx, cy, C / 2 - 3, 0, Math.PI * 2);
      ctx.fill();
      // stem
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - C / 2 + 3);
      ctx.lineTo(cx + 4, cy - C / 2 - 2);
      ctx.stroke();
    });

    // Snakes
    const COLORS = ['#2d6ef7', '#f75d2d'];
    state.snakes.forEach((snake, idx) => {
      const color = COLORS[idx];
      snake.cells.forEach((cell, ci) => {
        const alpha = snake.alive ? (1 - (ci / snake.cells.length) * 0.5) : 0.25;
        ctx.globalAlpha = alpha;
        this.roundRect(
          cell.x * C + 2, cell.y * C + 2,
          C - 4, C - 4, 4, color
        );
        // Eyes on head
        if (ci === 0 && snake.alive) {
          ctx.globalAlpha = 1;
          ctx.fillStyle = 'white';
          ctx.beginPath();
          ctx.arc(cell.x * C + C / 2 - 3, cell.y * C + C / 2 - 2, 2.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(cell.x * C + C / 2 + 3, cell.y * C + C / 2 - 2, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      ctx.globalAlpha = 1;
    });
  }

  _onGameOver(winner, scores) {
    Modal.showGameOver({
      winner,
      scores,
      onHome: () => { window.location.href = 'index.html'; },
    });
  }
}

window.SnakeBattle = SnakeBattle;
