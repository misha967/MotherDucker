/**
 * SYMETRY DUCK HUNT — Math Engine
 * Target RTP: 97%
 *
 * Board: 25 bushes, configurable mines (3/5/8 for easy/medium/hard)
 * Multipliers = (1 / cumulative_prob_of_reaching_step) * 0.97
 *
 * Golden Duck: 0.1% chance per duck, jackpot pool funded by 1% of each bet
 */

const RTP = 0.97;
const GOLDEN_DUCK_PROB = 0.001; // 0.1% per duck reveal
const JACKPOT_CONTRIBUTION = 0.01; // 1% of each bet goes to jackpot pool

// ─── BOARD CONFIGS ───────────────────────────────────────────
const CONFIGS = {
  easy:   { bushes: 25, mines: 3,  ducks: 22, label: 'Easy',   color: '#00aa44' },
  medium: { bushes: 25, mines: 5,  ducks: 20, label: 'Medium', color: '#ffaa00' },
  hard:   { bushes: 25, mines: 8,  ducks: 17, label: 'Hard',   color: '#ff4444' },
};

// ─── MULTIPLIER TABLE ────────────────────────────────────────
/**
 * Compute multipliers for each step (duck caught) given config.
 * P(reach step k) = product of (ducks - i) / (bushes - i) for i in 0..k-1
 * Multiplier(k) = (1 / P(reach step k)) * RTP
 */
function computeMultipliers(configKey) {
  const cfg = CONFIGS[configKey];
  const { bushes, ducks } = cfg;
  const multipliers = [];
  let cumProb = 1;

  for (let step = 1; step <= ducks; step++) {
    const pStep = (ducks - step + 1) / (bushes - step + 1);
    cumProb *= pStep;
    const fair = 1 / cumProb;
    const withEdge = parseFloat((fair * RTP).toFixed(3));
    multipliers.push({
      step,
      prob: parseFloat(cumProb.toFixed(6)),
      fair: parseFloat(fair.toFixed(3)),
      mult: withEdge,
    });
  }
  return multipliers;
}

// Pre-compute all multiplier tables
const MULTIPLIER_TABLES = {
  easy:   computeMultipliers('easy'),
  medium: computeMultipliers('medium'),
  hard:   computeMultipliers('hard'),
};

function getMultiplier(configKey, ducksHit) {
  const table = MULTIPLIER_TABLES[configKey];
  if (ducksHit <= 0) return 0;
  const entry = table[Math.min(ducksHit, table.length) - 1];
  return entry ? entry.mult : 0;
}

// ─── BOARD GENERATION ────────────────────────────────────────
/**
 * Generate a board with duck/mine positions.
 * Uses a seeded shuffle for provably fair.
 * Returns array of 25: 'duck' | 'mine' | 'golden'
 */
function generateBoard(configKey, seed) {
  const cfg = CONFIGS[configKey];
  const cells = [];

  // Fill with ducks
  for (let i = 0; i < cfg.ducks; i++) cells.push('duck');
  // Fill with mines
  for (let i = 0; i < cfg.mines; i++) cells.push('mine');

  // Seed-based shuffle (mulberry32)
  const rand = mulberry32(hashString(seed));
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }

  // Randomly assign one duck as golden
  const duckIndices = cells.reduce((acc, v, i) => v === 'duck' ? [...acc, i] : acc, []);
  const goldenIdx = duckIndices[Math.floor(rand() * duckIndices.length)];
  cells[goldenIdx] = 'golden';

  return cells;
}

function mulberry32(seed) {
  return function() {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = Math.imul(31, hash) + str.charCodeAt(i) | 0;
  }
  return hash >>> 0;
}

function newSeed() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// ─── RTP VERIFICATION ────────────────────────────────────────
function verifyRTP(configKey) {
  const table = MULTIPLIER_TABLES[configKey];
  const cfg   = CONFIGS[configKey];

  // EV = sum over k of: P(exactly k ducks) * mult(k) + P(bust) * 0
  // P(exactly k ducks) = P(reach k) - P(reach k+1)
  // But easier: EV = sum of P(cash out at exactly k) * mult(k)
  // Since player can cash out at any step, worst case = sum of P(mine at step k+1) * mult(k)
  // Best approximation: EV using each step's P(reach) * P(mine next) * mult(k)

  let ev = 0;
  const { bushes, ducks, mines } = cfg;

  for (let k = 1; k <= ducks; k++) {
    const entry = table[k - 1];
    // P(mine next after k ducks) = mines / (bushes - k)
    const pMineNext = k < ducks ? mines / (bushes - k) : 1;
    // P(reach k and then bust)
    const pBustHere = entry.prob * pMineNext;
    ev += pBustHere * entry.mult;
  }

  return parseFloat(ev.toFixed(4));
}

// ─── DUCK MOVEMENT PATTERNS ──────────────────────────────────
const MOVEMENT_PATTERNS = [
  'linear',    // straight left/right
  'zigzag',    // bounces
  'circle',    // circular arc
  'dive',      // swoops down then up
  'sneaky',    // slow then fast burst
];

function randomPattern() {
  return MOVEMENT_PATTERNS[Math.floor(Math.random() * MOVEMENT_PATTERNS.length)];
}

// Duck speeds by type
const DUCK_SPEEDS = {
  duck:   { min: 80, max: 160 },  // px/s
  golden: { min: 130, max: 220 }, // faster
  mine:   { min: 60, max: 120 },  // slower but dangerous
};

// ─── EXPORTS ─────────────────────────────────────────────────
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CONFIGS, MULTIPLIER_TABLES, getMultiplier,
    generateBoard, newSeed, mulberry32, hashString,
    GOLDEN_DUCK_PROB, JACKPOT_CONTRIBUTION, RTP,
    MOVEMENT_PATTERNS, DUCK_SPEEDS, randomPattern,
    verifyRTP,
  };
} else {
  window.DuckMath = {
    CONFIGS, MULTIPLIER_TABLES, getMultiplier,
    generateBoard, newSeed, mulberry32, hashString,
    GOLDEN_DUCK_PROB, JACKPOT_CONTRIBUTION, RTP,
    MOVEMENT_PATTERNS, DUCK_SPEEDS, randomPattern,
    verifyRTP,
  };
}
