/**
 * Shared utilities and seeded PRNG.
 */
const Utils = {
  /**
   * Generate a 6-character room code (unambiguous chars only).
   */
  generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  },

  clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  },

  lerp(a, b, t) {
    return a + (b - a) * t;
  },

  randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  },

  /** Axis-aligned bounding box overlap */
  rectOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  },

  deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  },

  /** Performance timestamp */
  now() {
    return performance.now();
  },

  /**
   * Seeded pseudo-random number generator (LCG).
   * Both clients run this with the room code to get identical maps.
   */
  SeededRandom: class {
    constructor(seed) {
      this.state = this._hash(seed);
    }

    _hash(str) {
      let h = 5381;
      for (let i = 0; i < str.length; i++) {
        h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
      }
      return h >>> 0;
    }

    /** Returns float in [0, 1) */
    next() {
      this.state = (Math.imul(1664525, this.state) + 1013904223) >>> 0;
      return this.state / 0x100000000;
    }

    /** Returns integer in [min, max] */
    nextInt(min, max) {
      return min + Math.floor(this.next() * (max - min + 1));
    }
  },
};

window.Utils = Utils;
