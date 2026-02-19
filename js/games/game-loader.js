/**
 * GameLoader — reads URL params and instantiates the correct game.
 * Must be loaded last.
 */
(function () {
  const params = new URLSearchParams(location.search);
  const game = params.get('game');
  const mode = params.get('mode') || 'pvp';
  const role = params.get('role') || 'host';
  const code = params.get('code');

  if (!game || !code) {
    console.error('[GameLoader] Missing URL params. Redirecting to lobby.');
    window.location.href = 'lobby.html';
    return;
  }

  // Restore room state
  Room.code = code;
  Room.game = game;
  Room.mode = mode;
  Room.role = role;

  // Map game names → constructors
  const GAMES = {
    pong:       typeof Pong        !== 'undefined' ? Pong        : null,
    snake:      typeof SnakeBattle !== 'undefined' ? SnakeBattle : null,
    tictactoe:  typeof TicTacToe   !== 'undefined' ? TicTacToe   : null,
    bomberman:  typeof Bomberman   !== 'undefined' ? Bomberman   : null,
  };

  const GameClass = GAMES[game];
  if (!GameClass) {
    console.error('[GameLoader] Unknown game:', game);
    window.location.href = 'lobby.html';
    return;
  }

  // Game names for display
  const GAME_NAMES = {
    pong:       'Pong',
    snake:      'Snake Battle',
    tictactoe:  'Tic-Tac-Toe',
    bomberman:  'Bomberman',
  };
  document.title = `${GAME_NAMES[game]} — webgae`;

  // HUD labels
  const isHost = role === 'host';
  const teammate = mode === 'coop';
  HUD.init({
    p1Label:  isHost ? 'You' : (teammate ? 'Teammate' : 'Opponent'),
    p2Label:  isHost ? (teammate ? 'Teammate' : 'Opponent') : 'You',
    gameName: `${GAME_NAMES[game]} · ${mode.toUpperCase()}`,
  });

  // Show waiting modal while peer connects
  Modal.showWaiting('Waiting for opponent to connect…');

  // Reconnect PeerJS (destroyed when navigating away from lobby)
  if (isHost) {
    Network.createRoom(code);
  } else {
    Network.joinRoom(code);
  }

  let gameInstance = null;

  Bus.on('net:peer-joined', () => {
    Modal.hide();
    HUD.setStatus(mode === 'coop' ? 'Co-op' : '1 v 1');

    const canvas = document.getElementById('game-canvas');
    gameInstance = new GameClass(canvas, role, mode);
    gameInstance.start();
  });

  Bus.on('net:error', ({ type, message }) => {
    Modal.show({
      title: 'Connection Error',
      body: message || `Error: ${type}`,
      buttons: [{
        label: 'Back to Lobby',
        cls: 'btn--secondary',
        onClick: () => { window.location.href = 'lobby.html'; },
      }],
    });
  });
})();
