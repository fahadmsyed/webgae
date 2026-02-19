/**
 * LobbyUI — controls the multi-step lobby flow.
 * Sections: mode → game → create/join → waiting
 */
(function () {
  // ── State ──────────────────────────────────────────────
  let selectedMode = null; // 'pvp' | 'coop'
  let selectedGame = null; // 'pong' | 'snake' | 'tictactoe' | 'bomberman'

  // ── Section helpers ────────────────────────────────────
  function showSection(id) {
    document.querySelectorAll('.lobby-section').forEach(s => s.classList.remove('active'));
    document.getElementById(id).classList.add('active');
  }

  // ── Section 1: Mode Select ────────────────────────────
  document.getElementById('btn-pvp').addEventListener('click', () => {
    selectedMode = 'pvp';
    // All games available in pvp
    document.querySelectorAll('.game-card').forEach(c => c.classList.remove('card--disabled'));
    document.getElementById('game-select-hint').textContent = 'All games available in PvP mode';
    document.getElementById('bomber-badge').textContent = 'PvP + Co-op';
    showSection('section-game');
  });

  document.getElementById('btn-coop').addEventListener('click', () => {
    selectedMode = 'coop';
    // Only bomberman supports co-op
    ['pong', 'snake', 'tictactoe'].forEach(g => {
      document.getElementById('game-' + g).classList.add('card--disabled');
    });
    document.getElementById('game-bomberman').classList.remove('card--disabled');
    document.getElementById('game-select-hint').textContent = 'Co-op is available for Bomberman only';
    showSection('section-game');
  });

  document.getElementById('btn-back-to-mode').addEventListener('click', () => {
    showSection('section-mode');
  });

  // ── Section 2: Game Select ────────────────────────────
  document.querySelectorAll('.game-card').forEach(card => {
    card.addEventListener('click', () => {
      if (card.classList.contains('card--disabled')) return;
      selectedGame = card.dataset.game;

      const gameLabels = {
        pong: 'Pong',
        snake: 'Snake Battle',
        tictactoe: 'Tic-Tac-Toe',
        bomberman: 'Bomberman',
      };
      const modeLabel = selectedMode === 'pvp' ? 'PvP' : 'Co-op';
      document.getElementById('join-title').textContent = 'Create or join a room';
      document.getElementById('join-game-label').textContent =
        `${gameLabels[selectedGame]} · ${modeLabel}`;

      showSection('section-join');
    });
  });

  document.getElementById('btn-back-to-game').addEventListener('click', () => {
    showSection('section-game');
  });

  // ── Section 3: Create Room ────────────────────────────
  document.getElementById('btn-create').addEventListener('click', () => {
    const code = Utils.generateRoomCode();
    Room.code = code;
    Room.game = selectedGame;
    Room.mode = selectedMode;
    Room.role = 'host';
    Room.save();

    document.getElementById('display-code').textContent = code;
    document.getElementById('waiting-host').style.display = '';
    document.getElementById('waiting-guest').style.display = 'none';
    showSection('section-waiting');

    Network.createRoom(code);
  });

  // ── Section 3: Join Room ──────────────────────────────
  document.getElementById('btn-join').addEventListener('click', () => {
    attemptJoin();
  });

  document.getElementById('room-code-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') attemptJoin();
    // Auto-uppercase
    setTimeout(() => {
      e.target.value = e.target.value.toUpperCase();
    }, 0);
  });

  function attemptJoin() {
    const raw = document.getElementById('room-code-input').value.trim().toUpperCase();
    const errEl = document.getElementById('join-error');

    if (raw.length !== 6) {
      errEl.textContent = 'Room code must be 6 characters.';
      errEl.style.display = '';
      return;
    }
    errEl.style.display = 'none';

    Room.code = raw;
    Room.game = selectedGame;
    Room.mode = selectedMode;
    Room.role = 'guest';
    Room.save();

    document.getElementById('waiting-host').style.display = 'none';
    document.getElementById('waiting-guest').style.display = '';
    document.getElementById('connecting-label').textContent = `Joining room ${raw}…`;
    showSection('section-waiting');

    Network.joinRoom(raw);
  }

  // ── Section 4: Waiting ────────────────────────────────
  document.getElementById('btn-copy-code').addEventListener('click', () => {
    const code = document.getElementById('display-code').textContent;
    navigator.clipboard.writeText(code).then(() => {
      const btn = document.getElementById('btn-copy-code');
      const orig = btn.innerHTML;
      btn.innerHTML = `<svg width="20" height="20" viewBox="0 0 20 20" fill="none">
        <path d="M4 10l5 5 8-8" stroke="#22c55e" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
      setTimeout(() => { btn.innerHTML = orig; }, 1500);
    });
  });

  document.getElementById('btn-cancel').addEventListener('click', () => {
    Network.destroy();
    Room.clear();
    showSection('section-join');
  });

  // ── Network events ────────────────────────────────────
  Bus.on('net:peer-joined', () => {
    // Both host and guest navigate to game when connection opens
    window.location.href = Room.buildGameUrl();
  });

  Bus.on('net:code-collision', ({ newCode }) => {
    document.getElementById('display-code').textContent = newCode;
  });

  Bus.on('net:error', ({ type, message }) => {
    const errMsg = type === 'network'
      ? 'Network error — check your connection.'
      : `Connection failed: ${message || type}`;

    if (document.getElementById('section-waiting').classList.contains('active')) {
      // Show error in waiting section
      const label = document.getElementById('connecting-label');
      if (label) label.textContent = errMsg;
      const hostWait = document.getElementById('waiting-host');
      if (hostWait && hostWait.style.display !== 'none') {
        // Show below room code
        let errEl = document.getElementById('host-net-error');
        if (!errEl) {
          errEl = document.createElement('p');
          errEl.id = 'host-net-error';
          errEl.style.cssText = 'color:var(--color-danger);font-size:var(--text-sm);margin-top:8px';
          hostWait.appendChild(errEl);
        }
        errEl.textContent = errMsg;
      }
    } else {
      // Still on join section
      const errEl = document.getElementById('join-error');
      if (errEl) {
        errEl.textContent = errMsg;
        errEl.style.display = '';
      }
      showSection('section-join');
    }
  });
})();
