/**
 * TicTacToe — DOM-based 1v1 game.
 *
 * Host = X (goes first).
 * Guest = O.
 * On each player's turn they click a cell.
 * The move is sent to the opponent; both apply it locally.
 * Win detection runs on both clients independently.
 */
class TicTacToe extends BaseGame {
  constructor(canvas, role, mode) {
    super(canvas, role, mode);
    this.mySymbol    = this.isHost ? 'X' : 'O';
    this.otherSymbol = this.isHost ? 'O' : 'X';
    this.board       = Array(9).fill(null);
    this.currentTurn = 'X'; // X always starts
    this.gameOver    = false;
  }

  onStart() {
    // Hide canvas, show DOM board
    document.getElementById('game-wrapper').style.display = 'none';
    const wrapper = document.getElementById('ttt-wrapper');
    wrapper.style.display = 'flex';

    // Build 3x3 grid
    const boardEl = document.getElementById('ttt-board');
    boardEl.innerHTML = '';
    for (let i = 0; i < 9; i++) {
      const cell = document.createElement('div');
      cell.className = 'ttt-cell ttt-cell--empty';
      cell.dataset.index = i;
      cell.addEventListener('click', () => this._onCellClick(i));
      boardEl.appendChild(cell);
    }

    this._updateStatus();
    // Send ready handshake
    this.send({ type: 'ready' });
  }

  onMessage(msg) {
    switch (msg.type) {
      case 'ready':
        HUD.setStatus("Let's go!");
        break;
      case 'move':
        this._applyMove(msg.data.index, this.otherSymbol);
        break;
    }
  }

  destroy() {
    document.getElementById('ttt-wrapper').style.display = 'none';
    document.getElementById('game-wrapper').style.display = '';
    super.destroy();
  }

  // ── Private ─────────────────────────────────────────

  _onCellClick(index) {
    if (this.gameOver) return;
    if (this.currentTurn !== this.mySymbol) return; // not my turn
    if (this.board[index] !== null) return;          // cell taken

    this._applyMove(index, this.mySymbol);
    this.send({ type: 'move', data: { index } });
  }

  _applyMove(index, symbol) {
    if (this.board[index] !== null) return;
    this.board[index] = symbol;
    this._renderCell(index, symbol);
    this.currentTurn = this.currentTurn === 'X' ? 'O' : 'X';

    const winner = this._checkWinner();
    if (winner) {
      this._endGame(winner);
    } else if (this.board.every(c => c !== null)) {
      this._endGame('draw');
    } else {
      this._updateStatus();
    }
  }

  _renderCell(index, symbol) {
    const cell = document.querySelector(`.ttt-cell[data-index="${index}"]`);
    if (!cell) return;
    cell.classList.remove('ttt-cell--empty');
    if (symbol === 'X') {
      cell.classList.add('ttt-cell--x');
      cell.innerHTML = this._svgX();
    } else {
      cell.classList.add('ttt-cell--o');
      cell.innerHTML = this._svgO();
    }
  }

  _svgX() {
    return `<svg width="56" height="56" viewBox="0 0 56 56" fill="none">
      <line x1="12" y1="12" x2="44" y2="44" stroke="#2d6ef7" stroke-width="6" stroke-linecap="round"/>
      <line x1="44" y1="12" x2="12" y2="44" stroke="#2d6ef7" stroke-width="6" stroke-linecap="round"/>
    </svg>`;
  }

  _svgO() {
    return `<svg width="56" height="56" viewBox="0 0 56 56" fill="none">
      <circle cx="28" cy="28" r="18" stroke="#f75d2d" stroke-width="6"/>
    </svg>`;
  }

  _checkWinner() {
    const LINES = [
      [0,1,2],[3,4,5],[6,7,8], // rows
      [0,3,6],[1,4,7],[2,5,8], // cols
      [0,4,8],[2,4,6],         // diagonals
    ];
    for (const [a,b,c] of LINES) {
      if (this.board[a] && this.board[a] === this.board[b] && this.board[a] === this.board[c]) {
        this._highlightWinLine([a,b,c]);
        return this.board[a]; // 'X' or 'O'
      }
    }
    return null;
  }

  _highlightWinLine(indices) {
    indices.forEach(i => {
      document.querySelector(`.ttt-cell[data-index="${i}"]`)?.classList.add('ttt-cell--win');
    });
  }

  _endGame(result) {
    this.gameOver = true;
    let winner;
    if (result === 'draw') {
      winner = 'draw';
    } else {
      // result is 'X' or 'O'
      const hostWon = result === 'X';
      winner = hostWon ? 'host' : 'guest';
    }

    setTimeout(() => {
      Modal.showGameOver({
        winner,
        scores: [0, 0],
        onRematch: () => this._rematch(),
        onHome: () => { window.location.href = 'index.html'; },
      });
    }, 600);
  }

  _rematch() {
    this.board       = Array(9).fill(null);
    this.currentTurn = 'X';
    this.gameOver    = false;
    this.onStart();
    this.send({ type: 'ready' });
  }

  _updateStatus() {
    const myTurn = this.currentTurn === this.mySymbol;
    HUD.setStatus(myTurn ? 'Your turn' : "Opponent's turn");
  }
}

window.TicTacToe = TicTacToe;
