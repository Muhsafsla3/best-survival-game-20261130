// main.js — EMBERFALL game loop and rules: movement, gathering, crafting,
// day/night pressure, wolves, and the title / pause / game-over flow.
// Screenshot presets (?shot=title|play|night) stage the game for captures.
import {
  WORLD_SEED, VIEW_W, VIEW_H, TILE, WORLD_W, WORLD_H, DAY_LENGTH,
  PLAYER_SPEED, PLAYER_SPRINT, DODGE_COST, DODGE_TIME, DODGE_SPEED,
  ATTACK_RANGE, ATTACK_ARC, ATTACK_COOLDOWN, WOLF_SPEED, WOLF_LUNGE_SPEED,
  WOLF_DAMAGE, PLAYER_MAX_HP, PLAYER_MAX_HUNGER, PLAYER_MAX_WARMTH,
  PLAYER_MAX_STAMINA, HUNGER_DRAIN, HUNGER_DRAIN_NIGHT, WARMTH_DRAIN_NIGHT,
  WARMTH_DRAIN_RAIN, STAMINA_REGEN, SPRINT_DRAIN, FIRE_WARMTH_RADIUS,
  TOOL_POWER, HOTBAR_ITEMS, ITEM_NAMES,
} from './config.js';
import { makeRng, clamp, dist } from './random.js';
import { buildWorld, tileAt, isWalkable, nearestNode, nearestWolf, spawnWolf, addStructure } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { drawGame, recipeList, dayPhase } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const audio = createAudio();
const rng = makeRng(WORLD_SEED + 7);

const game = {
  mode: 'title',
  elapsed: 0,
  time: 0.12,
  day: 1,
  score: 0,
  gathered: 0,
  crafted: 0,
  wolvesBeaten: 0,
  raining: false,
  rainTimer: 26,
  fog: 0,
  rain: [],
  shake: 0,
  craftOpen: false,
  nearFire: false,
  world: buildWorld(WORLD_SEED),
  camera: { x: 0, y: 0 },
  particles: [],
  floats: [],
  messages: [],
  player: null,
};

function newPlayer() {
  return {
    x: game.world.spawnX, y: game.world.spawnY,
    face: 1, hp: PLAYER_MAX_HP, hunger: PLAYER_MAX_HUNGER,
    warmth: PLAYER_MAX_WARMTH, stamina: PLAYER_MAX_STAMINA,
    inv: { wood: 0, stone: 0, berry: 0, flint: 0, meat: 0, meal: 0, roast: 0, torch: 0 },
    selected: 0, torch: false, hasAxe: false, hasPick: false,
    dodgeT: 0, dodgeX: 0, dodgeY: 0, swingT: 0, swingAngle: 0,
    attackT: 0, hurtT: 0, moving: false, stepT: 0,
  };
}

game.player = newPlayer();

function addFloat(text, x, y) {
  game.floats.push({ text, x, y, life: 1.4, maxLife: 1.4 });
}

function addMessage(text) {
  game.messages.push({ text, life: 4 });
  if (game.messages.length > 4) game.messages.shift();
}

function burst(x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = (speed || 90) * (0.4 + Math.random() * 0.8);
    game.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30,
      life: 0.5 + Math.random() * 0.4, maxLife: 0.9,
      size: 3 + Math.random() * 4, color,
    });
  }
}

function giveItem(kind, n) {
  game.player.inv[kind] = (game.player.inv[kind] || 0) + n;
  game.gathered += n;
  game.score += n;
}

function toolPowerFor(node) {
  if (node.kind === 'tree') return game.player.hasAxe ? TOOL_POWER.axe : TOOL_POWER.hands;
  if (node.kind === 'rock') return game.player.hasPick ? TOOL_POWER.pick : TOOL_POWER.hands;
  return TOOL_POWER.hands;
}

function tryAttack() {
  const p = game.player;
  if (p.attackT > 0 || game.mode !== 'play') return;
  p.attackT = ATTACK_COOLDOWN;
  p.swingT = 0.22;
  const wx = p.x + (input.mouseX + game.camera.x - p.x);
  const wy = p.y + (input.mouseY + game.camera.y - p.y);
  p.swingAngle = Math.atan2(wy - p.y, wx - p.x);
  // Wolves first — fighting answers the night threat.
  const wolf = nearestWolf(game.world, p.x, p.y, ATTACK_RANGE + 26);
  if (wolf) {
    const a = Math.atan2(wolf.y - p.y, wolf.x - p.x);
    let d = Math.abs(a - p.swingAngle);
    if (d > Math.PI) d = Math.PI * 2 - d;
    if (d < ATTACK_ARC) {
      wolf.hp -= 1;
      wolf.flash = 0.18;
      burst(wolf.x, wolf.y, '#ff5a5a', 10, 110);
      audio.wolfHit();
      game.shake = 0.35;
      if (wolf.hp <= 0) {
        game.world.wolves = game.world.wolves.filter((w) => w !== wolf);
        game.wolvesBeaten += 1;
        game.score += 25;
        giveItem('meat', 2);
        addFloat('+2 Raw Meat', wolf.x, wolf.y - 30);
        addMessage('Wolf down! +2 Raw Meat — cook it at a campfire.');
        burst(wolf.x, wolf.y, '#c9a06a', 16, 130);
      }
      return;
    }
  }
  // Then the nearest gatherable node in range and arc.
  const node = nearestNode(game.world, p.x, p.y, ATTACK_RANGE + 30);
  if (node) {
    const a = Math.atan2(node.y - p.y, node.x - p.x);
    let d = Math.abs(a - p.swingAngle);
    if (d > Math.PI) d = Math.PI * 2 - d;
    if (d < ATTACK_ARC + 0.4) {
      const power = toolPowerFor(node);
      node.hp -= power;
      node.shake = 1;
      game.shake = Math.max(game.shake, 0.18);
      if (node.kind === 'rock') { audio.mine(); burst(node.x, node.y, '#9aa3ad', 8, 90); }
      else if (node.kind === 'tree') { audio.chop(); burst(node.x, node.y, '#b07a3e', 8, 90); }
      else { audio.pickup(); burst(node.x, node.y, '#7ddc5a', 8, 70); }
      if (node.hp <= 0) {
        const kind = node.yield;
        const amount = kind === 'berry' ? 3 : kind === 'flint' ? 2 : 2;
        giveItem(kind, amount);
        addFloat(`+${amount} ${ITEM_NAMES[kind]}`, node.x, node.y - 40);
        audio.pickup();
        game.world.nodes = game.world.nodes.filter((nd) => nd !== node);
        if (kind === 'wood') addMessage('Wood gathered — press C to see what you can build.');
      }
      return;
    }
  }
  // Whiff: a soft swing sound only.
  audio.dodge();
}

function tryInteract() {
  const p = game.player;
  // Eat the selected food first.
  const key = HOTBAR_ITEMS[p.selected];
  if ((key === 'meal' || key === 'roast' || key === 'berry') && (p.inv[key] || 0) > 0) {
    p.inv[key] -= 1;
    const gain = key === 'meal' ? 45 : key === 'roast' ? 55 : 18;
    p.hunger = clamp(p.hunger + gain, 0, PLAYER_MAX_HUNGER);
    audio.eat();
    addFloat(`+${gain} Hunger`, p.x, p.y - 34);
    return;
  }
  if (key === 'torch' && (p.inv.torch || 0) > 0 && !p.torch) {
    p.inv.torch -= 1;
    p.torch = true;
    addMessage('Torch lit — the dark is a little less dark.');
    return;
  }
  // Otherwise gather the closest node in reach.
  const node = nearestNode(game.world, p.x, p.y, 86);
  if (node) {
    tryAttack();
  }
}

function tryCraft(index) {
  const recipes = recipeList();
  const r = recipes[index];
  if (!r) return;
  const p = game.player;
  const afford = Object.entries(r.cost).every(([k, v]) => (p.inv[k] || 0) >= v);
  if (r.needsFire && !game.nearFire) {
    addMessage('Roast Meat needs a campfire nearby.');
    return;
  }
  if (!afford) {
    addMessage(`Not enough for ${r.name} yet — keep gathering.`);
    return;
  }
  for (const [k, v] of Object.entries(r.cost)) p.inv[k] -= v;
  game.crafted += 1;
  game.score += 15;
  audio.craft();
  if (r.name === 'Campfire') {
    addStructure(game.world, 'campfire', p.x + 56, p.y + 30);
    audio.fire();
    addMessage('Campfire built! Warmth and light — and it cooks food.');
  } else if (r.name === 'Wooden Shelter') {
    addStructure(game.world, 'shelter', p.x - 70, p.y + 40);
    addMessage('Shelter built — rest near it to slowly heal.');
  } else if (r.name === 'Torch') {
    giveItem('torch', 1);
    addMessage('Torch crafted — select it in the hotbar and press E to light it.');
  } else if (r.name === 'Stone Axe') {
    p.hasAxe = true;
    addMessage('Stone Axe crafted — trees fall twice as fast.');
  } else if (r.name === 'Stone Pick') {
    p.hasPick = true;
    addMessage('Stone Pick crafted — rocks break twice as fast.');
  } else if (r.name === 'Berry Meal') {
    giveItem('meal', 1);
    addMessage('Berry Meal cooked — eat it with E for +45 hunger.');
  } else if (r.name === 'Roast Meat') {
    giveItem('roast', 1);
    addMessage('Roast Meat ready — +55 hunger.');
  }
  burst(p.x, p.y - 10, '#ffd23e', 14, 100);
}

function hurtPlayer(dmg, fromX, fromY) {
  const p = game.player;
  if (p.dodgeT > 0 || p.hurtT > 0) return;
  p.hp -= dmg;
  p.hurtT = 0.7;
  game.shake = 0.6;
  audio.hurt();
  burst(p.x, p.y, '#ff5a5a', 12, 120);
  addFloat(`-${dmg} HP`, p.x, p.y - 34);
  if (p.hp <= 0) {
    p.hp = 0;
    game.mode = 'over';
    audio.over();
  }
}

function updateWolves(dt) {
  const p = game.player;
  const phase = dayPhase(game.time);
  // Wolves arrive at dusk and through the night.
  if ((phase === 'dusk' || phase === 'night') && game.world.wolves.length < 2 + Math.floor(game.day / 2)) {
    if (Math.random() < dt * 0.25) spawnWolf(game.world, rng, p.x, p.y);
  }
  for (const w of game.world.wolves) {
    w.flash = Math.max(0, w.flash - dt);
    w.growlT -= dt;
    if (w.growlT <= 0) {
      w.growlT = 4 + Math.random() * 4;
      if (dist(w.x, w.y, p.x, p.y) < 420) audio.growl();
    }
    const d = dist(w.x, w.y, p.x, p.y);
    w.angle = Math.atan2(p.y - w.y, p.x - w.x);
    if (w.state === 'stalk') {
      const speed = d > 260 ? WOLF_SPEED * 1.15 : WOLF_SPEED * 0.7;
      w.x += Math.cos(w.angle) * speed * dt;
      w.y += Math.sin(w.angle) * speed * dt;
      if (d < 150) { w.state = 'windup'; w.lungeT = 0.5; }
    } else if (w.state === 'windup') {
      w.lungeT -= dt;
      if (w.lungeT <= 0) { w.state = 'lunge'; w.lungeT = 0.45; }
    } else if (w.state === 'lunge') {
      w.x += Math.cos(w.angle) * WOLF_LUNGE_SPEED * dt;
      w.y += Math.sin(w.angle) * WOLF_LUNGE_SPEED * dt;
      w.lungeT -= dt;
      if (d < 34) {
        hurtPlayer(WOLF_DAMAGE, w.x, w.y);
        w.state = 'stalk';
      } else if (w.lungeT <= 0) w.state = 'stalk';
    }
    // Wolves keep a little distance from a lit campfire.
    for (const s of game.world.structures) {
      if (s.kind === 'campfire' && s.lit) {
        const fd = dist(w.x, w.y, s.x, s.y);
        if (fd < 90) {
          const a = Math.atan2(w.y - s.y, w.x - s.x);
          w.x += Math.cos(a) * 60 * dt;
          w.y += Math.sin(a) * 60 * dt;
        }
      }
    }
  }
}

function update(dt) {
  game.elapsed += dt;
  game.shake = Math.max(0, game.shake - dt * 2.2);
  for (const pt of game.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 60 * dt;
    pt.life -= dt;
  }
  game.particles = game.particles.filter((pt) => pt.life > 0);
  for (const f of game.floats) { f.y -= 26 * dt; f.life -= dt; }
  game.floats = game.floats.filter((f) => f.life > 0);
  for (const m of game.messages) m.life -= dt;
  game.messages = game.messages.filter((m) => m.life > 0);
  for (const n of game.world.nodes) n.shake = Math.max(0, n.shake - dt * 4);

  if (game.mode !== 'play') return;

  // Day / night clock.
  const prevTime = game.time;
  game.time += dt / DAY_LENGTH;
  if (game.time >= 1) {
    game.time -= 1;
    game.day += 1;
    game.score += 50;
    addMessage(`Day ${game.day} — you survived the night! +50`);
    audio.day();
  }
  if (prevTime < 0.5 && game.time >= 0.5) addMessage('Dusk falls — wolves will come. Get to your fire!');
  if (prevTime < 0.62 && game.time >= 0.62) addMessage('Night. Stay in the light.');

  // Weather: rain comes and goes; fog at dawn.
  game.rainTimer -= dt;
  if (game.rainTimer <= 0) {
    game.raining = !game.raining;
    game.rainTimer = game.raining ? 14 + Math.random() * 10 : 20 + Math.random() * 18;
    if (game.raining) addMessage('Rain — warmth drains faster. Find fire.');
  }
  game.fog = dayPhase(game.time) === 'dawn' ? 1 : Math.max(0, game.fog - dt * 0.2);
  if (game.raining) {
    for (const r of game.rain) { r.y += 620 * dt; r.x -= 60 * dt; if (r.y > VIEW_H) { r.y = -20; r.x = Math.random() * (VIEW_W + 100); } }
  }

  const p = game.player;
  const phase = dayPhase(game.time);
  // Survival pressure.
  p.hunger -= (phase === 'night' ? HUNGER_DRAIN_NIGHT : HUNGER_DRAIN) * dt;
  if (p.hunger <= 0) { p.hunger = 0; p.hp -= 2.2 * dt; }
  let warmDrain = 0;
  if (phase === 'night' || phase === 'dusk') warmDrain += WARMTH_DRAIN_NIGHT;
  if (game.raining) warmDrain += WARMTH_DRAIN_RAIN;
  // Near a fire: warm up, and a shelter heals slowly.
  game.nearFire = false;
  for (const s of game.world.structures) {
    if (s.kind === 'campfire' && s.lit && dist(p.x, p.y, s.x, s.y) < FIRE_WARMTH_RADIUS) {
      game.nearFire = true;
      p.warmth = clamp(p.warmth + 9 * dt, 0, PLAYER_MAX_WARMTH);
      if (Math.random() < dt * 2) {
        game.particles.push({
          x: s.x + (Math.random() - 0.5) * 16, y: s.y - 10,
          vx: (Math.random() - 0.5) * 12, vy: -46 - Math.random() * 30,
          life: 0.8, maxLife: 0.8, size: 3, color: '#ff9a1f',
        });
      }
    }
    if (s.kind === 'shelter' && dist(p.x, p.y, s.x, s.y) < 130) {
      p.hp = clamp(p.hp + 1.6 * dt, 0, PLAYER_MAX_HP);
    }
  }
  if (!game.nearFire) p.warmth -= warmDrain * dt;
  if (p.warmth <= 0) { p.warmth = 0; p.hp -= 1.6 * dt; }
  if (p.hp <= 0) { p.hp = 0; game.mode = 'over'; audio.over(); return; }
  p.hurtT = Math.max(0, p.hurtT - dt);
  p.attackT = Math.max(0, p.attackT - dt);
  p.swingT = Math.max(0, p.swingT - dt);

  // Movement + dodge roll.
  const axis = input.axis();
  p.moving = axis.x !== 0 || axis.y !== 0;
  const sprinting = (input.isDown('Shift') || input.isDown('shift')) && p.stamina > 1 && p.moving;
  if (sprinting) p.stamina = Math.max(0, p.stamina - SPRINT_DRAIN * dt);
  else p.stamina = Math.min(PLAYER_MAX_STAMINA, p.stamina + STAMINA_REGEN * dt);
  if (input.wasPressed(' ') && p.stamina >= DODGE_COST && p.dodgeT <= 0) {
    p.stamina -= DODGE_COST;
    p.dodgeT = DODGE_TIME;
    const dx = axis.x !== 0 || axis.y !== 0 ? axis : { x: p.face, y: 0 };
    const len = Math.hypot(dx.x, dx.y) || 1;
    p.dodgeX = dx.x / len;
    p.dodgeY = dx.y / len;
    audio.dodge();
    burst(p.x, p.y + 10, '#cbb98a', 6, 60);
  }
  let speed = sprinting ? PLAYER_SPRINT : PLAYER_SPEED;
  if (p.dodgeT > 0) {
    p.dodgeT -= dt;
    p.x += p.dodgeX * DODGE_SPEED * dt;
    p.y += p.dodgeY * DODGE_SPEED * dt;
  } else if (p.moving) {
    p.x += axis.x * speed * dt;
    p.y += axis.y * speed * dt;
    if (axis.x !== 0) p.face = axis.x > 0 ? 1 : -1;
    p.stepT -= dt;
    if (p.stepT <= 0) {
      p.stepT = 0.34;
      game.particles.push({
        x: p.x, y: p.y + 12, vx: (Math.random() - 0.5) * 20, vy: -8,
        life: 0.35, maxLife: 0.35, size: 3, color: '#cbb98a',
      });
    }
  }
  p.x = clamp(p.x, TILE, (WORLD_W - 1) * TILE);
  p.y = clamp(p.y, TILE, (WORLD_H - 1) * TILE);
  const ptx = Math.floor(p.x / TILE);
  const pty = Math.floor(p.y / TILE);
  if (!isWalkable(game.world, ptx, pty)) {
    // Step back out of water.
    p.x -= axis.x * speed * dt;
    p.y -= axis.y * speed * dt;
  }

  // Combat / gather input.
  if (input.clicked) tryAttack();
  if (input.wasPressed('e')) tryInteract();
  if (input.wasPressed('c')) { game.craftOpen = !game.craftOpen; audio.unlock(); }
  if (game.craftOpen) {
    for (let i = 0; i < 7; i++) {
      if (input.wasPressed(String(i + 1))) tryCraft(i);
    }
  } else {
    for (let i = 0; i < 8; i++) {
      if (input.wasPressed(String(i + 1))) game.player.selected = i;
    }
  }

  updateWolves(dt);

  // Smooth camera follow.
  const tx = clamp(p.x - VIEW_W / 2, 0, WORLD_W * TILE - VIEW_W);
  const ty = clamp(p.y - VIEW_H / 2, 0, WORLD_H * TILE - VIEW_H);
  game.camera.x += (tx - game.camera.x) * Math.min(1, dt * 6);
  game.camera.y += (ty - game.camera.y) * Math.min(1, dt * 6);
}

function restart() {
  game.world = buildWorld(WORLD_SEED);
  game.player = newPlayer();
  game.time = 0.12;
  game.day = 1;
  game.score = 0;
  game.gathered = 0;
  game.crafted = 0;
  game.wolvesBeaten = 0;
  game.raining = false;
  game.particles = [];
  game.floats = [];
  game.messages = [];
  game.craftOpen = false;
  game.mode = 'play';
  addMessage('Day 1 — gather wood and stone before dusk.');
}

function stageShot(shot) {
  // Deterministic staged scenes for the game's own screenshots.
  game.mode = 'play';
  if (shot === 'play') {
    game.time = 0.18;
    game.player.inv = { wood: 7, stone: 5, berry: 6, flint: 2, meat: 0, meal: 1, roast: 0, torch: 1 };
    game.player.selected = 0;
    game.gathered = 18;
    game.score = 42;
    game.crafted = 1;
    addStructure(game.world, 'campfire', game.player.x + 150, game.player.y + 60);
    const node = nearestNode(game.world, game.player.x, game.player.y, 400);
    if (node) { game.player.x = node.x - 60; game.player.y = node.y + 20; }
    game.player.swingT = 0.2;
    game.player.swingAngle = 0.4;
    addFloat('+2 Wood', game.player.x + 90, game.player.y - 50);
    addMessage('Wood gathered — press C to see what you can build.');
  } else if (shot === 'night') {
    game.time = 0.78;
    game.day = 2;
    game.player.inv = { wood: 4, stone: 2, berry: 3, flint: 1, meat: 2, meal: 1, roast: 0, torch: 0 };
    game.player.torch = true;
    game.player.warmth = 62;
    game.player.hunger = 54;
    game.gathered = 31;
    game.crafted = 3;
    game.score = 128;
    game.wolvesBeaten = 1;
    addStructure(game.world, 'campfire', game.player.x + 120, game.player.y + 40);
    game.nearFire = true;
    spawnWolf(game.world, rng, game.player.x, game.player.y);
    game.world.wolves[0].x = game.player.x + 260;
    game.world.wolves[0].y = game.player.y - 60;
    game.world.wolves[0].state = 'stalk';
    spawnWolf(game.world, rng, game.player.x, game.player.y);
    game.world.wolves[1].x = game.player.x + 320;
    game.world.wolves[1].y = game.player.y + 110;
    game.world.wolves[1].state = 'windup';
    addMessage('Night. Stay in the light.');
  }
  const p = game.player;
  game.camera.x = clamp(p.x - VIEW_W / 2, 0, WORLD_W * TILE - VIEW_W);
  game.camera.y = clamp(p.y - VIEW_H / 2, 0, WORLD_H * TILE - VIEW_H);
}

function handleKeys() {
  if (game.mode === 'title') {
    if (input.clicked || input.wasPressed('Enter') || input.wasPressed(' ')) {
      audio.unlock();
      restart();
    }
    return;
  }
  if (game.mode === 'over') {
    if (input.wasPressed('r') || input.wasPressed('R')) restart();
    return;
  }
  if (input.wasPressed('p') || input.wasPressed('P') || input.wasPressed('Escape')) {
    if (game.craftOpen) game.craftOpen = false;
    else game.mode = game.mode === 'pause' ? 'play' : 'pause';
  }
  if (game.mode === 'pause' && input.wasPressed('r')) restart();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  handleKeys();
  update(dt);
  drawGame(ctx, game, input);
  input.endFrame();
  requestAnimationFrame(frame);
}

// Rain drops pool.
for (let i = 0; i < 90; i++) {
  game.rain.push({ x: Math.random() * (VIEW_W + 100), y: Math.random() * VIEW_H });
}

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot === 'title' || shot === 'play' || shot === 'night') {
  if (shot === 'title') {
    game.mode = 'title';
  } else {
    stageShot(shot);
    // Let one frame of updates settle particles/camera, then freeze the
    // staged scene: screenshots capture a steady, readable frame.
    update(0.016);
    game.mode = 'play';
  }
}
requestAnimationFrame(frame);
