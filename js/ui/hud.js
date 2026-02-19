/**
 * HUD - in-game score/status bar.
 */
const HUD = {
  init(config = {}) {
    const { p1Label = 'Player 1', p2Label = 'Player 2', gameName = '' } = config;
    document.getElementById('hud-label-p1').textContent = p1Label;
    document.getElementById('hud-label-p2').textContent = p2Label;
    document.getElementById('hud-game-name').textContent = gameName.toUpperCase();
    this.setScore(1, 0);
    this.setScore(2, 0);
    this.setStatus('');
  },

  setScore(player, score) {
    document.getElementById(`hud-score-p${player}`).textContent = score;
  },

  setStatus(text) {
    document.getElementById('hud-status').textContent = text;
  },
};

window.HUD = HUD;
