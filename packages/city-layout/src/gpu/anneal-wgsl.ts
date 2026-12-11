/**
 * The annealing kernel: one GPU thread runs one independent chain. It mirrors the CPU
 * engine's incremental state (occupancy, happiness, Σ value, Σ linear, unplaced) and move
 * mix, minus greedy and ruin-and-recreate, which scan whole windows. Tables are laid out by
 * `pack.ts`; the per-chain buffers and modes by `gpu-engine.ts`.
 */
export const ANNEAL_WGSL = `
struct Params {
  W: u32, H: u32, count: u32, chains: u32,
  iters: u32, tiered: u32, rotate: u32, areaInside: u32,
  staticCount: u32, cultureCount: u32, producerCount: u32, movableCount: u32,
  mode: u32, words: u32, _pad0: u32, _pad1: u32,
  penalty: f32, lambda: f32, temperature: f32, _pad2: f32,
}

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> RU: array<u32>;
@group(0) @binding(2) var<storage, read> RF: array<f32>;
@group(0) @binding(3) var<storage, read_write> OCC: array<u32>;
// chains × count current positions, then chains × count best positions.
@group(0) @binding(4) var<storage, read_write> POS: array<u32>;
@group(0) @binding(5) var<storage, read_write> HAP: array<f32>;
// Per chain: sumTrue, sumLin, current, bestScore, then CAL calibration samples.
@group(0) @binding(6) var<storage, read_write> CF: array<f32>;
// Per chain: rng state, unplaced, calibration sample count, resample source (chain + 1, or 0).
@group(0) @binding(7) var<storage, read_write> CU: array<u32>;

const ITEM_U = 5u;
const ITEM_F = 5u;
const STATIC_F = 6u;
const CF_STRIDE = 20u;
const CU_STRIDE = 4u;
const CAL = 16u;
const NONE = 0xffffffffu;
const PLACED_BIT = 33554432u; // 1 << 25

const MODE_ANNEAL = 0u;
const MODE_CALIBRATE = 1u;
const MODE_REBUILD = 2u;
const MODE_RESAMPLE = 3u;

const PLACE_UNPLACED = 0.05;
// Swap, relocate and shift keep the CPU engine's proportions (0.33 : 0.28 : 0.14).
const P_SWAP = 0.44;
const P_RELOCATE = 0.813;
const RELOCATE_TRIES = 25u;
const RELOCATE_LOCAL = 0.6;
const RELOCATE_SPAN = 13u;
const RELOCATE_RADIUS = 6;
const BEST_LIN_WEIGHT = 1e-6;
const CALIBRATION_TEMPERATURE = 1e-9;

var<private> rng: u32;
var<private> sumTrue: f32;
var<private> sumLin: f32;
var<private> unplaced: u32;
var<private> occBase: u32;
var<private> posBase: u32;
var<private> bestBase: u32;
var<private> hapBase: u32;

fn terrainOff() -> u32 { return P.count * ITEM_U; }
fn culturesOff() -> u32 { return terrainOff() + P.W * P.H; }
fn producersOff() -> u32 { return culturesOff() + P.cultureCount; }
fn movableOff() -> u32 { return producersOff() + P.producerCount; }
fn signatureOff() -> u32 { return movableOff() + P.movableCount; }
fn staticsOff() -> u32 { return P.count * ITEM_F; }

// mulberry32, keeping 24 bits so the result is always below 1.
fn rand() -> f32 {
  rng = rng + 0x6d2b79f5u;
  var t = (rng ^ (rng >> 15u)) * (1u | rng);
  t = t ^ (t + (t ^ (t >> 7u)) * (61u | t));
  return f32((t ^ (t >> 14u)) >> 8u) * (1.0 / 16777216.0);
}

fn randInt(span: u32) -> u32 {
  return min(u32(rand() * f32(span)), span - 1u);
}

fn itemW(i: u32) -> i32 { return i32(RU[i * ITEM_U]); }
fn itemH(i: u32) -> i32 { return i32(RU[i * ITEM_U + 1u]); }
fn need(i: u32) -> u32 { return RU[i * ITEM_U + 2u]; }
fn reachOf(i: u32) -> i32 { return i32(RU[i * ITEM_U + 3u]); }
fn isProducer(i: u32) -> bool { return (RU[i * ITEM_U + 4u] & 1u) != 0u; }
fn isCulture(i: u32) -> bool { return (RU[i * ITEM_U + 4u] & 2u) != 0u; }
fn weight(i: u32) -> f32 { return RF[i * ITEM_F]; }
fn maxHappiness(i: u32) -> f32 { return RF[i * ITEM_F + 1u]; }
fn tier1(i: u32) -> f32 { return RF[i * ITEM_F + 2u]; }
fn tier2(i: u32) -> f32 { return RF[i * ITEM_F + 3u]; }
fn points(i: u32) -> f32 { return RF[i * ITEM_F + 4u]; }

fn widthOf(i: u32, r: u32) -> i32 {
  if (r == 1u) { return itemH(i); }
  return itemW(i);
}

fn heightOf(i: u32, r: u32) -> i32 {
  if (r == 1u) { return itemW(i); }
  return itemH(i);
}

fn canRotate(i: u32) -> bool {
  return P.rotate == 1u && itemW(i) != itemH(i);
}

fn posOf(i: u32) -> u32 { return POS[posBase + i]; }
fn placedWord(word: u32) -> bool { return (word & PLACED_BIT) != 0u; }
fn wordX(word: u32) -> i32 { return i32(word & 0xfffu); }
fn wordY(word: u32) -> i32 { return i32((word >> 12u) & 0xfffu); }
fn wordRot(word: u32) -> u32 { return (word >> 24u) & 1u; }
fn isPlaced(i: u32) -> bool { return placedWord(posOf(i)); }
fn px(i: u32) -> i32 { return wordX(posOf(i)); }
fn py(i: u32) -> i32 { return wordY(posOf(i)); }
fn rot(i: u32) -> u32 { return wordRot(posOf(i)); }

fn packPos(x: i32, y: i32, r: u32, placed: u32) -> u32 {
  return (u32(x) & 0xfffu) | ((u32(y) & 0xfffu) << 12u) | (r << 24u) | (placed << 25u);
}

fn occupied(cell: u32) -> bool {
  return (OCC[occBase + (cell >> 5u)] & (1u << (cell & 31u))) != 0u;
}

fn setCell(cell: u32, on: bool) {
  let index = occBase + (cell >> 5u);
  let bit = 1u << (cell & 31u);
  if (on) {
    OCC[index] = OCC[index] | bit;
  } else {
    OCC[index] = OCC[index] & ~bit;
  }
}

fn overlaps(ax: i32, ay: i32, aw: i32, ah: i32, bx: i32, by: i32, bw: i32, bh: i32) -> bool {
  return ax < bx + bw && bx < ax + aw && ay < by + bh && by < ay + ah;
}

fn canPlace(i: u32, x: i32, y: i32, r: u32) -> bool {
  let w = widthOf(i, r);
  let h = heightOf(i, r);
  if (x < 0 || y < 0 || x + w > i32(P.W) || y + h > i32(P.H)) {
    return false;
  }
  let wanted = need(i);
  let terrain = terrainOff();
  for (var yy = y; yy < y + h; yy += 1) {
    for (var xx = x; xx < x + w; xx += 1) {
      let cell = u32(yy) * P.W + u32(xx);
      if (occupied(cell) || RU[terrain + cell] != wanted) {
        return false;
      }
    }
  }
  return true;
}

fn effective(i: u32, h: f32) -> f32 {
  let m = maxHappiness(i);
  if (m == 0.0) { return 0.0; }
  if (P.tiered == 0u) { return min(h, m); }
  if (h >= m) { return m; }
  if (h >= tier2(i)) { return tier2(i); }
  if (h >= tier1(i)) { return tier1(i); }
  return 0.0;
}

fn value(i: u32, h: f32) -> f32 { return weight(i) * effective(i, h); }
fn linearValue(i: u32, h: f32) -> f32 { return weight(i) * min(h, maxHappiness(i)); }

fn staticHappiness(x: i32, y: i32, w: i32, h: i32) -> f32 {
  var sum = 0.0;
  let base = staticsOff();
  for (var s = 0u; s < P.staticCount; s += 1u) {
    let o = base + s * STATIC_F;
    let sx = i32(RF[o]);
    let sy = i32(RF[o + 1u]);
    let sw = i32(RF[o + 2u]);
    let sh = i32(RF[o + 3u]);
    let isArea = RF[o + 5u] != 0.0;
    if (isArea && P.areaInside == 1u) {
      if (x >= sx && y >= sy && x + w <= sx + sw && y + h <= sy + sh) {
        sum += RF[o + 4u];
      }
    } else if (overlaps(x, y, w, h, sx, sy, sw, sh)) {
      sum += RF[o + 4u];
    }
  }
  return sum;
}

fn happinessAt(i: u32, x: i32, y: i32, w: i32, h: i32) -> f32 {
  var sum = staticHappiness(x, y, w, h);
  let base = culturesOff();
  for (var k = 0u; k < P.cultureCount; k += 1u) {
    let c = RU[base + k];
    if (c != i && isPlaced(c)) {
      let reach = reachOf(c);
      let r = rot(c);
      if (overlaps(x, y, w, h, px(c) - reach, py(c) - reach,
                   widthOf(c, r) + 2 * reach, heightOf(c, r) + 2 * reach)) {
        sum += points(c);
      }
    }
  }
  return sum;
}

fn setFootprint(i: u32, on: bool) {
  let r = rot(i);
  let x = px(i);
  let y = py(i);
  let w = widthOf(i, r);
  let h = heightOf(i, r);
  for (var yy = y; yy < y + h; yy += 1) {
    for (var xx = x; xx < x + w; xx += 1) {
      setCell(u32(yy) * P.W + u32(xx), on);
    }
  }
}

// Adds delta points to every placed producer in the culture reach of item i.
fn spreadCulture(i: u32, delta: f32) {
  let reach = reachOf(i);
  let r = rot(i);
  let ex = px(i) - reach;
  let ey = py(i) - reach;
  let ew = widthOf(i, r) + 2 * reach;
  let eh = heightOf(i, r) + 2 * reach;
  let base = producersOff();
  for (var k = 0u; k < P.producerCount; k += 1u) {
    let q = RU[base + k];
    if (q != i && isPlaced(q)) {
      let qr = rot(q);
      if (overlaps(px(q), py(q), widthOf(q, qr), heightOf(q, qr), ex, ey, ew, eh)) {
        let old = HAP[hapBase + q];
        let next = old + delta;
        sumTrue += value(q, next) - value(q, old);
        sumLin += linearValue(q, next) - linearValue(q, old);
        HAP[hapBase + q] = next;
      }
    }
  }
}

fn place(i: u32, x: i32, y: i32, r: u32) {
  POS[posBase + i] = packPos(x, y, r, 1u);
  unplaced -= 1u;
  setFootprint(i, true);
  if (isProducer(i)) {
    let h = happinessAt(i, x, y, widthOf(i, r), heightOf(i, r));
    HAP[hapBase + i] = h;
    sumTrue += value(i, h);
    sumLin += linearValue(i, h);
  }
  if (isCulture(i)) {
    spreadCulture(i, points(i));
  }
}

fn remove(i: u32) {
  if (!isPlaced(i)) { return; }
  setFootprint(i, false);
  POS[posBase + i] = posOf(i) & ~PLACED_BIT;
  unplaced += 1u;
  if (isProducer(i)) {
    let h = HAP[hapBase + i];
    sumTrue -= value(i, h);
    sumLin -= linearValue(i, h);
    HAP[hapBase + i] = 0.0;
  }
  if (isCulture(i)) {
    spreadCulture(i, -points(i));
  }
}

fn placeWord(i: u32, word: u32) {
  if (placedWord(word)) {
    place(i, wordX(word), wordY(word), wordRot(word));
  }
}

fn shaped() -> f32 {
  return sumTrue + P.lambda * sumLin - P.penalty * f32(unplaced);
}

fn bestCandidate() -> f32 {
  return sumTrue - P.penalty * f32(unplaced) + BEST_LIN_WEIGHT * sumLin;
}

// Rebuilds the whole chain state from its best positions (start and the 75 % reload).
fn rebuild() {
  for (var w = 0u; w < P.words; w += 1u) {
    OCC[occBase + w] = 0u;
  }
  sumTrue = 0.0;
  sumLin = 0.0;
  unplaced = P.count;
  for (var i = 0u; i < P.count; i += 1u) {
    POS[posBase + i] = POS[bestBase + i] & ~PLACED_BIT;
    HAP[hapBase + i] = 0.0;
  }
  for (var i = 0u; i < P.count; i += 1u) {
    placeWord(i, POS[bestBase + i]);
  }
}

fn pickMovable() -> u32 {
  return RU[movableOff() + randInt(P.movableCount)];
}

fn randomRotation(i: u32) -> u32 {
  if (!canRotate(i)) { return 0u; }
  if (rand() < 0.5) { return 0u; }
  return 1u;
}

// Puts item a at one of the 4 corner alignments of the rectangle.
fn tryAt(a: u32, ax: i32, ay: i32, aw: i32, ah: i32, r: u32) -> bool {
  let w = widthOf(a, r);
  let h = heightOf(a, r);
  let offset = randInt(4u);
  for (var k = 0u; k < 4u; k += 1u) {
    let corner = (k + offset) % 4u;
    var x = ax;
    var y = ay;
    if (corner == 1u || corner == 3u) { x = ax + aw - w; }
    if (corner >= 2u) { y = ay + ah - h; }
    if (canPlace(a, x, y, r)) {
      place(a, x, y, r);
      return true;
    }
  }
  return false;
}

fn tryRandomSpot(i: u32, local: bool, oldX: i32, oldY: i32) -> bool {
  for (var attempt = 0u; attempt < RELOCATE_TRIES; attempt += 1u) {
    let r = randomRotation(i);
    var x: i32;
    var y: i32;
    if (local) {
      x = oldX + i32(randInt(RELOCATE_SPAN)) - RELOCATE_RADIUS;
      y = oldY + i32(randInt(RELOCATE_SPAN)) - RELOCATE_RADIUS;
    } else {
      x = i32(randInt(P.W));
      y = i32(randInt(P.H));
    }
    if (canPlace(i, x, y, r)) {
      place(i, x, y, r);
      return true;
    }
  }
  return false;
}

fn unplacedMovable() -> u32 {
  var waiting = 0u;
  let base = movableOff();
  for (var k = 0u; k < P.movableCount; k += 1u) {
    if (!isPlaced(RU[base + k])) { waiting += 1u; }
  }
  if (waiting == 0u) { return NONE; }
  var pick = randInt(waiting);
  for (var k = 0u; k < P.movableCount; k += 1u) {
    let i = RU[base + k];
    if (!isPlaced(i)) {
      if (pick == 0u) { return i; }
      pick -= 1u;
    }
  }
  return NONE;
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let chain = gid.x;
  if (chain >= P.chains) { return; }
  occBase = chain * P.words;
  posBase = chain * P.count;
  bestBase = (P.chains + chain) * P.count;
  hapBase = chain * P.count;
  let cf = chain * CF_STRIDE;
  let cu = chain * CU_STRIDE;
  rng = CU[cu];
  unplaced = CU[cu + 1u];

  if (P.mode == MODE_RESAMPLE) {
    // Population step: a chain marked with a source takes over that chain's best layout.
    // Sources are never marked themselves, so their best slots stay put while others read.
    let source = CU[cu + 3u];
    if (source == 0u) { return; }
    CU[cu + 3u] = 0u;
    let from = (P.chains + source - 1u) * P.count;
    for (var i = 0u; i < P.count; i += 1u) {
      POS[bestBase + i] = POS[from + i];
    }
  }

  if (P.mode == MODE_REBUILD || P.mode == MODE_RESAMPLE) {
    rebuild();
    CF[cf] = sumTrue;
    CF[cf + 1u] = sumLin;
    CF[cf + 2u] = shaped();
    CF[cf + 3u] = bestCandidate();
    CU[cu + 1u] = unplaced;
    return;
  }

  // Exact sums from the per-item happiness, so f32 drift never accumulates across slices.
  sumTrue = 0.0;
  sumLin = 0.0;
  let producers = producersOff();
  for (var k = 0u; k < P.producerCount; k += 1u) {
    let q = RU[producers + k];
    if (isPlaced(q)) {
      let h = HAP[hapBase + q];
      sumTrue += value(q, h);
      sumLin += linearValue(q, h);
    }
  }
  var current = shaped();
  var bestScore = CF[cf + 3u];
  var samples = CU[cu + 2u];
  let signatures = signatureOff();

  for (var iteration = 0u; iteration < P.iters; iteration += 1u) {
    var a = NONE;
    var aOld = 0u;
    var b = NONE;
    var bOld = 0u;
    let roll = rand();

    if (unplaced > 0u && roll < PLACE_UNPLACED) {
      let i = unplacedMovable();
      if (i != NONE) {
        let old = posOf(i);
        if (tryRandomSpot(i, false, 0, 0)) {
          a = i;
          aOld = old;
        }
      }
    } else if (roll < P_SWAP) {
      let i = pickMovable();
      let j = pickMovable();
      if (i != j && isPlaced(i) && isPlaced(j) && RU[signatures + i] != RU[signatures + j]) {
        let oi = posOf(i);
        let oj = posOf(j);
        let ri = wordRot(oi);
        let rj = wordRot(oj);
        let ix = wordX(oi);
        let iy = wordY(oi);
        let iw = widthOf(i, ri);
        let ih = heightOf(i, ri);
        let jx = wordX(oj);
        let jy = wordY(oj);
        let jw = widthOf(j, rj);
        let jh = heightOf(j, rj);
        remove(i);
        remove(j);
        var moved = tryAt(i, jx, jy, jw, jh, ri) ||
          (P.rotate == 1u && tryAt(i, jx, jy, jw, jh, 1u - ri));
        if (moved) {
          moved = tryAt(j, ix, iy, iw, ih, rj) ||
            (P.rotate == 1u && tryAt(j, ix, iy, iw, ih, 1u - rj));
        }
        if (moved) {
          a = i;
          aOld = oi;
          b = j;
          bOld = oj;
        } else {
          remove(i);
          remove(j);
          placeWord(i, oi);
          placeWord(j, oj);
        }
      }
    } else if (roll < P_RELOCATE) {
      let i = pickMovable();
      let old = posOf(i);
      let wasPlaced = placedWord(old);
      remove(i);
      let local = rand() < RELOCATE_LOCAL && wasPlaced;
      if (tryRandomSpot(i, local, wordX(old), wordY(old))) {
        a = i;
        aOld = old;
      } else {
        placeWord(i, old);
      }
    } else {
      let i = pickMovable();
      if (isPlaced(i)) {
        let old = posOf(i);
        remove(i);
        let direction = randInt(4u);
        let stride = 1 + i32(randInt(2u));
        var x = wordX(old);
        var y = wordY(old);
        if (direction == 0u) { x += stride; }
        if (direction == 1u) { x -= stride; }
        if (direction == 2u) { y += stride; }
        if (direction == 3u) { y -= stride; }
        if (canPlace(i, x, y, wordRot(old))) {
          place(i, x, y, wordRot(old));
          a = i;
          aOld = old;
        } else {
          placeWord(i, old);
        }
      }
    }

    if (a == NONE) { continue; }

    let next = shaped();
    let delta = next - current;
    var temperature = P.temperature;
    if (P.mode == MODE_CALIBRATE) {
      temperature = CALIBRATION_TEMPERATURE;
      if (delta != 0.0 && abs(delta) < P.penalty * 0.5 && samples < CAL) {
        CF[cf + 4u + samples] = abs(delta);
        samples += 1u;
      }
    }
    if (delta >= 0.0 || rand() < exp(delta / temperature)) {
      current = next;
      let candidate = bestCandidate();
      if (candidate > bestScore) {
        bestScore = candidate;
        for (var i = 0u; i < P.count; i += 1u) {
          POS[bestBase + i] = POS[posBase + i];
        }
      }
    } else {
      remove(a);
      if (b != NONE) { remove(b); }
      placeWord(a, aOld);
      if (b != NONE) { placeWord(b, bOld); }
    }
  }

  CU[cu] = rng;
  CU[cu + 1u] = unplaced;
  CU[cu + 2u] = samples;
  CF[cf] = sumTrue;
  CF[cf + 1u] = sumLin;
  CF[cf + 2u] = current;
  CF[cf + 3u] = bestScore;
}
`;
