// world.js — builds the seeded island: ground tiles, a pond, a ruined stone
// circle, and gatherable nodes (trees, rocks, berry bushes, flint). Also holds
// the structures the player builds (campfires, shelters) and wolf spawning.
import { TILE, WORLD_W, WORLD_H, NODE_HP, NODE_YIELD, WOLF_HP } from './config.js';
import { makeRng, clamp } from './random.js';

export function tileAt(world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= WORLD_W || ty >= WORLD_H) return 'water';
  return world.tiles[ty * WORLD_W + tx];
}

export function isWalkable(world, tx, ty) {
  const t = tileAt(world, tx, ty);
  return t !== 'water' && t !== 'deepwater';
}

export function buildWorld(seed) {
  const rng = makeRng(seed);
  const tiles = new Array(WORLD_W * WORLD_H).fill('grass');
  // Rolling meadow variation.
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const r = rng.next();
      if (r < 0.08) tiles[y * WORLD_W + x] = 'meadow';
      else if (r < 0.13) tiles[y * WORLD_W + x] = 'flowers';
    }
  }
  // Pine forest patches.
  for (let p = 0; p < 7; p++) {
    const cx = rng.int(4, WORLD_W - 5);
    const cy = rng.int(4, WORLD_H - 5);
    for (let i = 0; i < 26; i++) {
      const x = clamp(cx + rng.int(-4, 4), 1, WORLD_W - 2);
      const y = clamp(cy + rng.int(-3, 3), 1, WORLD_H - 2);
      tiles[y * WORLD_W + x] = 'forest';
    }
  }
  // The pond, south-west.
  const px = 9;
  const py = 24;
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const d = Math.sqrt((x - px) * (x - px) * 1.4 + (y - py) * (y - py));
      if (d < 3.4) tiles[y * WORLD_W + x] = 'water';
      else if (d < 4.6) tiles[y * WORLD_W + x] = 'sand';
    }
  }
  // Ruined stone circle near the middle-east.
  const circle = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    circle.push({
      x: (33 + Math.cos(a) * 2.2) * TILE,
      y: (12 + Math.sin(a) * 1.8) * TILE,
      tilt: rng.range(-0.2, 0.2),
      h: rng.range(34, 52),
    });
  }
  // Gatherable nodes, kept off the pond and off the spawn clearing.
  const nodes = [];
  const spawnX = 12 * TILE;
  const spawnY = 10 * TILE;
  function farFromSpawn(x, y) {
    return Math.hypot(x - spawnX, y - spawnY) > 130;
  }
  function scatter(kind, count) {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < 900) {
      guard++;
      const x = rng.int(2, WORLD_W - 3) * TILE + TILE / 2;
      const y = rng.int(2, WORLD_H - 3) * TILE + TILE / 2;
      const tx = Math.floor(x / TILE);
      const ty = Math.floor(y / TILE);
      const t = tileAt({ tiles }, tx, ty);
      if (t === 'water' || t === 'deepwater') continue;
      if (!farFromSpawn(x, y)) continue;
      if (nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 52)) continue;
      if (kind === 'tree' && t !== 'forest' && t !== 'grass' && rng.chance(0.5)) continue;
      nodes.push({
        id: nodes.length, kind, x, y,
        hp: NODE_HP[kind], maxHp: NODE_HP[kind],
        yield: NODE_YIELD[kind], shake: 0, sway: rng.range(0, Math.PI * 2),
      });
      placed++;
    }
  }
  scatter('tree', 46);
  scatter('rock', 22);
  scatter('bush', 20);
  scatter('flint', 12);

  return {
    seed, tiles, nodes, circle,
    structures: [], // {kind:'campfire'|'shelter', x, y, lit, flicker}
    wolves: [], // {x, y, hp, state, angle, lungeT, growlT, flash}
    spawnX, spawnY,
  };
}

export function nearestNode(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const n of world.nodes) {
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < bestD) { best = n; bestD = d; }
  }
  return best;
}

export function nearestWolf(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const w of world.wolves) {
    const d = Math.hypot(w.x - x, w.y - y);
    if (d < bestD) { best = w; bestD = d; }
  }
  return best;
}

export function spawnWolf(world, rng, px, py) {
  const a = rng.range(0, Math.PI * 2);
  const r = rng.range(420, 560);
  const x = clamp(px + Math.cos(a) * r, TILE, (WORLD_W - 1) * TILE);
  const y = clamp(py + Math.sin(a) * r, TILE, (WORLD_H - 1) * TILE);
  world.wolves.push({
    x, y, hp: WOLF_HP, state: 'stalk', angle: 0,
    lungeT: 0, growlT: rng.range(0, 2), flash: 0, bob: rng.range(0, 6),
  });
}

export function addStructure(world, kind, x, y) {
  const s = { kind, x, y, lit: kind === 'campfire', flicker: Math.random() * 6 };
  world.structures.push(s);
  return s;
}
