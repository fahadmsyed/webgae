/**
 * Modal - game-over, disconnect, and generic dialogs.
 */
const Modal = {
  _overlay: null,
  _titleEl: null,
  _bodyEl: null,
  _actionsEl: null,
  _iconEl: null,

  _init() {
    if (this._overlay) return;
    this._overlay   = document.getElementById('modal-overlay');
    this._titleEl   = document.getElementById('modal-title');
    this._bodyEl    = document.getElementById('modal-body');
    this._actionsEl = document.getElementById('modal-actions');
    this._iconEl    = document.getElementById('modal-icon');
  },

  /**
   * Show a modal.
   * @param {object} opts
   * @param {string} opts.title
   * @param {string} [opts.body]
   * @param {string} [opts.iconSvg]
   * @param {Array<{label:string, cls:string, onClick:Function}>} [opts.buttons]
   */
  show({ title, body = '', iconSvg = '', buttons = [] }) {
    this._init();
    this._titleEl.textContent = title;
    this._bodyEl.textContent  = body;
    this._iconEl.innerHTML    = iconSvg;
    this._actionsEl.innerHTML = '';

    buttons.forEach(({ label, cls = 'btn--secondary', onClick }) => {
      const btn = document.createElement('button');
      btn.className = `btn ${cls}`;
      btn.textContent = label;
      btn.addEventListener('click', onClick);
      this._actionsEl.appendChild(btn);
    });

    this._overlay.classList.add('visible');
  },

  hide() {
    this._init();
    this._overlay.classList.remove('visible');
  },

  showGameOver({ winner, scores = [0, 0], onRematch, onHome }) {
    const isTie = winner === 'draw';
    const winnerName = winner === 'host' ? 'Player 1' : (winner === 'guest' ? 'Player 2' : 'Nobody');

    const trophySvg = `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="32" cy="32" r="30" fill="#fffbeb"/>
      <path d="M20 16h24v16a12 12 0 01-24 0V16z" fill="#f59e0b"/>
      <path d="M20 22H12a8 8 0 008 8M44 22h8a8 8 0 01-8 8" stroke="#d97706" stroke-width="2" stroke-linecap="round" fill="none"/>
      <rect x="26" y="44" width="12" height="4" rx="2" fill="#d97706"/>
      <rect x="22" y="48" width="20" height="4" rx="2" fill="#d97706"/>
    </svg>`;

    const tieSvg = `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="32" cy="32" r="30" fill="#f8f7f4"/>
      <path d="M20 32h24M32 20v24" stroke="#6b6560" stroke-width="3" stroke-linecap="round"/>
    </svg>`;

    this.show({
      title: isTie ? "It's a draw!" : `${winnerName} wins!`,
      body: isTie ? `${scores[0]} — ${scores[1]}` : `Score: ${scores[0]} — ${scores[1]}`,
      iconSvg: isTie ? tieSvg : trophySvg,
      buttons: [
        ...(onRematch ? [{
          label: 'Rematch',
          cls: 'btn--primary',
          onClick: () => { this.hide(); onRematch(); },
        }] : []),
        {
          label: 'Home',
          cls: 'btn--secondary',
          onClick: onHome || (() => { window.location.href = 'index.html'; }),
        },
      ],
    });
  },

  showDisconnect(onHome) {
    const svg = `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="32" cy="32" r="30" fill="#fee2e2"/>
      <path d="M20 20l24 24M44 20L20 44" stroke="#ef4444" stroke-width="3" stroke-linecap="round"/>
    </svg>`;
    this.show({
      title: 'Disconnected',
      body: 'Your opponent left the game.',
      iconSvg: svg,
      buttons: [{
        label: 'Back to Home',
        cls: 'btn--secondary',
        onClick: onHome || (() => { window.location.href = 'index.html'; }),
      }],
    });
  },

  showWaiting(message = 'Waiting for opponent…') {
    const svg = `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="32" cy="32" r="30" fill="#eff6ff"/>
      <circle cx="32" cy="32" r="14" stroke="#2d6ef7" stroke-width="3" fill="none" stroke-dasharray="22 66" stroke-linecap="round">
        <animateTransform attributeName="transform" type="rotate" from="0 32 32" to="360 32 32" dur="1s" repeatCount="indefinite"/>
      </circle>
    </svg>`;
    this.show({
      title: 'Please wait',
      body: message,
      iconSvg: svg,
      buttons: [{
        label: 'Cancel',
        cls: 'btn--ghost',
        onClick: () => { window.location.href = 'lobby.html'; },
      }],
    });
  },
};

window.Modal = Modal;
