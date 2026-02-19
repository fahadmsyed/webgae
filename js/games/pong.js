/**
 * Pong — canvas 1v1 PvP.
 *
 * Host (left paddle):  W/S keys. Runs physics, sends full state.
 * Guest (right paddle): ↑/↓ keys. Sends paddle Y, renders host state.
 *
 * Win: first to WIN_SCORE points.
 */
class Pong extends BaseGame {
  static W = 800;
  static H = 500;
  static PADDLE_W = 10;
  static PADDLE_H = 80;
  static PADDLE_SPEED = 320; // px/sec
  static BALL_RADIUS = 9;
  static BALL_SPEED_INIT = 300;
  static WIN_SCORE = 5;

  constructor(canvas, role, mode) {
    super(canvas, role, mode);
    this.W = Pong.W;
    this.H = Pong.H;

    // State (canonical on host)
    this.ball   = { x: this.W / 2, y: this.H / 2, vx: Pong.BALL_SPEED_INIT, vy: 120 };
    this.p1y    = this.H / 2 - Pong.PADDLE_H / 2; // host
    this.p2y    = this.H / 2 - Pong.PADDLE_H / 2; // guest
    this.score  = [0, 0];
    this.active = false;

    // Guest-side: last received state for rendering
    this._lastState = null;
  }

  onStart() {
    this.canvas.width  = this.W;
    this.canvas.height = this.H;
    this.active = false;
    this._render();

    if (this.isHost) {
      this._resetBall();
      HUD.setStatus('Round 1 — press any key to start');
      // Start on first keypress
      const startHandler = () => {
        this.active = true;
        HUD.setStatus('');
        window.removeEventListener('keydown', startHandler);
      };
      window.addEventListener('keydown', startHandler);
    }

    this.send({ type: 'ready' });
  }

  onMessage(msg) {
    switch (msg.type) {
      case 'ready':
        if (!this.isHost) HUD.setStatus('Waiting for host to start…');
        break;
      case 'paddle-update':
        // Host receives guest paddle position
        if (this.isHost) this.p2y = msg.data.y;
        break;
      case 'state':
        // Guest receives full state from host
        if (!this.isHost) this._lastState = msg.data;
        break;
      case 'score':
        HUD.setScore(1, msg.data.scores[0]);
        HUD.setScore(2, msg.data.scores[1]);
        break;
      case 'game-over':
        if (!this.isHost) this._showGameOver(msg.data.winner, msg.data.scores || [0,0]);
        break;
    }
  }

  onTick(dt) {
    if (this.isHost) {
      this._hostTick(dt);
    } else {
      this._guestTick(dt);
    }
  }

  // ── Host logic ─────────────────────────────────────

  _hostTick(dt) {
    if (this.active) {
      this._movePaddle(dt);
      this._moveBall(dt);
      this._checkCollisions();
      const scored = this._checkGoal();
      if (scored) return; // reset in progress, don't render
    } else {
      this._movePaddle(dt); // still allow paddle movement while waiting
    }

    // Send state to guest
    this.send({
      type: 'state',
      data: {
        ball:  this.ball,
        p1y:   this.p1y,
        p2y:   this.p2y,
        score: this.score,
      },
    });

    this._render();
  }

  _movePaddle(dt) {
    const speed = Pong.PADDLE_SPEED * dt;
    if (this.isKeyDown('w')) this.p1y -= speed;
    if (this.isKeyDown('s')) this.p1y += speed;
    this.p1y = Utils.clamp(this.p1y, 0, this.H - Pong.PADDLE_H);
  }

  _moveBall(dt) {
    this.ball.x += this.ball.vx * dt;
    this.ball.y += this.ball.vy * dt;
  }

  _checkCollisions() {
    const { ball } = this;
    const r = Pong.BALL_RADIUS;

    // Top / bottom walls
    if (ball.y - r < 0) { ball.y = r; ball.vy = Math.abs(ball.vy); }
    if (ball.y + r > this.H) { ball.y = this.H - r; ball.vy = -Math.abs(ball.vy); }

    // Left paddle
    const p1x = 20;
    if (
      ball.x - r < p1x + Pong.PADDLE_W &&
      ball.x - r > p1x &&
      ball.y > this.p1y &&
      ball.y < this.p1y + Pong.PADDLE_H
    ) {
      ball.vx = Math.abs(ball.vx) * 1.05;
      const offset = (ball.y - (this.p1y + Pong.PADDLE_H / 2)) / (Pong.PADDLE_H / 2);
      ball.vy = offset * 350;
      ball.x = p1x + Pong.PADDLE_W + r;
    }

    // Right paddle
    const p2x = this.W - 20 - Pong.PADDLE_W;
    if (
      ball.x + r > p2x &&
      ball.x + r < p2x + Pong.PADDLE_W &&
      ball.y > this.p2y &&
      ball.y < this.p2y + Pong.PADDLE_H
    ) {
      ball.vx = -Math.abs(ball.vx) * 1.05;
      const offset = (ball.y - (this.p2y + Pong.PADDLE_H / 2)) / (Pong.PADDLE_H / 2);
      ball.vy = offset * 350;
      ball.x = p2x - r;
    }

    // Speed cap
    const maxSpeed = 700;
    const speed = Math.sqrt(ball.vx ** 2 + ball.vy ** 2);
    if (speed > maxSpeed) {
      ball.vx = (ball.vx / speed) * maxSpeed;
      ball.vy = (ball.vy / speed) * maxSpeed;
    }
  }

  _checkGoal() {
    const { ball } = this;
    if (ball.x < 0) {
      this.score[1]++;
      this._afterGoal(2);
      return true;
    }
    if (ball.x > this.W) {
      this.score[0]++;
      this._afterGoal(1);
      return true;
    }
    return false;
  }

  _afterGoal(scoringPlayer) {
    HUD.setScore(1, this.score[0]);
    HUD.setScore(2, this.score[1]);
    this.send({ type: 'score', data: { scores: this.score } });

    if (this.score[0] >= Pong.WIN_SCORE || this.score[1] >= Pong.WIN_SCORE) {
      const winner = this.score[0] >= Pong.WIN_SCORE ? 'host' : 'guest';
      this.active = false;
      this.send({ type: 'game-over', data: { winner, scores: this.score } });
      this._showGameOver(winner, this.score);
      return;
    }

    this.active = false;
    this._resetBall(scoringPlayer === 1 ? 1 : -1);
    HUD.setStatus(`Player ${scoringPlayer} scores! Press key to continue`);

    const resume = () => {
      this.active = true;
      HUD.setStatus('');
      window.removeEventListener('keydown', resume);
    };
    window.addEventListener('keydown', resume);
  }

  _resetBall(dirX = 1) {
    this.ball = {
      x: this.W / 2,
      y: this.H / 2,
      vx: Pong.BALL_SPEED_INIT * dirX,
      vy: (Math.random() > 0.5 ? 1 : -1) * 120,
    };
  }

  // ── Guest logic ────────────────────────────────────

  _guestTick(dt) {
    // Move guest paddle (p2) using arrow keys, send to host
    const speed = Pong.PADDLE_SPEED * dt;
    if (this.isKeyDown('arrowup'))   this.p2y -= speed;
    if (this.isKeyDown('arrowdown')) this.p2y += speed;
    this.p2y = Utils.clamp(this.p2y, 0, this.H - Pong.PADDLE_H);

    this.send({ type: 'paddle-update', data: { y: this.p2y } });

    // Render from last received state
    if (this._lastState) {
      const s = this._lastState;
      this.ball = s.ball;
      this.p1y  = s.p1y;
      this.p2y  = s.p2y;
      if (s.score) {
        HUD.setScore(1, s.score[0]);
        HUD.setScore(2, s.score[1]);
      }
    }
    this._render();
  }

  // ── Rendering ──────────────────────────────────────

  _render() {
    const { ctx } = this;
    const W = this.W, H = this.H;

    // Background
    ctx.fillStyle = '#f8f7f4';
    ctx.fillRect(0, 0, W, H);

    // Center dashed line
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = '#e0dbd2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2, 0);
    ctx.lineTo(W / 2, H);
    ctx.stroke();
    ctx.setLineDash([]);

    // Left paddle (host / P1)
    this.roundRect(20, this.p1y, Pong.PADDLE_W, Pong.PADDLE_H, 5, '#2d6ef7');

    // Right paddle (guest / P2)
    this.roundRect(W - 20 - Pong.PADDLE_W, this.p2y, Pong.PADDLE_W, Pong.PADDLE_H, 5, '#f75d2d');

    // Ball
    ctx.beginPath();
    ctx.arc(this.ball.x, this.ball.y, Pong.BALL_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = '#1a1a1a';
    ctx.fill();
  }

  _showGameOver(winner, scores) {
    Modal.showGameOver({
      winner,
      scores: scores || this.score,
      onHome: () => { window.location.href = 'index.html'; },
    });
  }
}

window.Pong = Pong;
