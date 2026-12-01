// render.js — every pixel of EMBERFALL is drawn here: the island, the player,
// wolves, campfire light, weather, and the HUD / title / pause / game-over
// screens. All art is procedural canvas shapes; no images are loaded.
import {
  TILE, WORLD_W, WORLD_H, VIEW_W, VIEW_H, PLAYER_MAX_HP, PLAYER_MAX_HUNGER,
  PLAYER_MAX_WARMTH, PLAYER_MAX_STAMINA, ITEM_NAMES, ITEM_COLORS,
  HOTBAR_SLOTS, HOTBAR_ITEMS, FIRE_LIGHT_RADIUS, TORCH_LIGHT_RADIUS,
  PLAYER_LIGHT_RADIUS, CAMPFIRE_RECIPE, TORCH_RECIPE, AXE_RECIPE,
  PICK_RECIPE, SHELTER_RECIPE, MEAL_RECIPE, ROAST_RECIPE,
} from './config.js';
import { clamp, lerp } from './random.js';

export function dayPhase(time) {
  if (time < 0.5) return 'day';
  if (time < 0.62) return 'dusk';
  if (time < 0.95) return 'night';
  return 'dawn';
}

export function daylight(time) {
  const p = dayPhase(time);
  if (p === 'day') return 1;
  if (p === 'dusk') return lerp(1, 0.12, (time - 0.5) / 0.12);
  if (p === 'night') return 0.12;
  return lerp(0.12, 1, (time - 0.95) / 0.05);
}

export function drawGame(ctx, game, input) {
  ctx.save();
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (game.mode === 'title') { drawTitle(ctx, game); ctx.restore(); return; }
  const cam = game.camera;
  const shakeX = game.shake > 0 ? (Math.random() - 0.5) * game.shake * 10 : 0;
  const shakeY = game.shake > 0 ? (Math.random() - 0.5) * game.shake * 10 : 0;
  ctx.translate(-cam.x + shakeX, -cam.y + shakeY);
  drawGround(ctx, game);
  drawStoneCircle(ctx, game);
  drawStructures(ctx, game);
  drawNodes(ctx, game);
  drawWolves(ctx, game);
  drawPlayer(ctx, game);
  drawParticles(ctx, game);
  drawFloats(ctx, game);
  ctx.restore();
  drawWeather(ctx, game);
  drawLighting(ctx, game);
  drawHUD(ctx, game);
  drawHotbar(ctx, game);
  drawMessages(ctx, game);
  if (game.craftOpen) drawCraftPanel(ctx, game);
  if (game.mode === 'pause') drawPause(ctx, game);
  if (game.mode === 'over') drawGameOver(ctx, game);
  drawCursorHint(ctx, game, input);
}

function tileColor(kind, time) {
  const d = daylight(time);
  const base = {
    grass: '#5d8a3c', meadow: '#6a9a45', flowers: '#648f42',
    forest: '#4a7433', sand: '#c9b078', water: '#3d7ea6',
  }[kind] || '#5d8a3c';
  return shade(base, 0.45 + 0.55 * d);
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(Math.round(((n >> 16) & 255) * f), 0, 255);
  const g = clamp(Math.round(((n >> 8) & 255) * f), 0, 255);
  const b = clamp(Math.round((n & 255) * f), 0, 255);
  return `rgb(${r},${g},${b})`;
}

function drawGround(ctx, game) {
  const cam = game.camera;
  const x0 = Math.max(0, Math.floor(cam.x / TILE) - 1);
  const y0 = Math.max(0, Math.floor(cam.y / TILE) - 1);
  const x1 = Math.min(WORLD_W - 1, Math.ceil((cam.x + VIEW_W) / TILE) + 1);
  const y1 = Math.min(WORLD_H - 1, Math.ceil((cam.y + VIEW_H) / TILE) + 1);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const kind = game.world.tiles[ty * WORLD_W + tx];
      const px = tx * TILE;
      const py = ty * TILE;
      ctx.fillStyle = tileColor(kind, game.time);
      ctx.fillRect(px, py, TILE, TILE);
      if (kind === 'water') {
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        const wob = Math.sin(game.elapsed * 1.4 + tx * 1.7 + ty) * 3;
        ctx.moveTo(px + 8, py + 20 + wob);
        ctx.lineTo(px + 40, py + 20 - wob);
        ctx.moveTo(px + 10, py + 34 - wob);
        ctx.lineTo(px + 36, py + 34 + wob);
        ctx.stroke();
      } else if (kind === 'flowers') {
        ctx.fillStyle = '#e8a2c0';
        ctx.fillRect(px + 10, py + 12, 4, 4);
        ctx.fillStyle = '#f2d54b';
        ctx.fillRect(px + 30, py + 28, 4, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px + 22, py + 8, 3, 3);
      } else if (kind === 'forest' || kind === 'grass') {
        ctx.fillStyle = 'rgba(0,0,0,0.10)';
        ctx.fillRect(px + 8, py + 30, 5, 3);
        ctx.fillRect(px + 30, py + 10, 5, 3);
      }
    }
  }
}

function drawStoneCircle(ctx, game) {
  for (const s of game.world.circle) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.tilt);
    ctx.fillStyle = '#8d9299';
    ctx.fillRect(-9, -s.h, 18, s.h);
    ctx.fillStyle = '#a9adb3';
    ctx.fillRect(-9, -s.h, 18, 8);
    ctx.fillStyle = 'rgba(120,200,255,0.25)';
    ctx.fillRect(-6, -s.h + 12, 4, 10);
    ctx.restore();
  }
}

function drawStructures(ctx, game) {
  for (const s of game.world.structures) {
    if (s.kind === 'campfire') {
      ctx.fillStyle = '#6b6f75';
      ctx.beginPath();
      ctx.arc(s.x, s.y + 8, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3d3a35';
      ctx.beginPath();
      ctx.arc(s.x, s.y + 8, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7a5230';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s.x - 14, s.y + 14); ctx.lineTo(s.x + 14, s.y + 2);
      ctx.moveTo(s.x + 14, s.y + 14); ctx.lineTo(s.x - 14, s.y + 2);
      ctx.stroke();
      const fl = 1 + Math.sin(game.elapsed * 11 + s.flicker) * 0.18;
      ctx.fillStyle = '#ff7a1a';
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - 26 * fl);
      ctx.quadraticCurveTo(s.x + 13, s.y - 4, s.x, s.y + 6);
      ctx.quadraticCurveTo(s.x - 13, s.y - 4, s.x, s.y - 26 * fl);
      ctx.fill();
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - 15 * fl);
      ctx.quadraticCurveTo(s.x + 7, s.y - 2, s.x, s.y + 5);
      ctx.quadraticCurveTo(s.x - 7, s.y - 2, s.x, s.y - 15 * fl);
      ctx.fill();
    } else {
      // Wooden shelter: A-frame hut.
      ctx.fillStyle = '#8a6a42';
      ctx.beginPath();
      ctx.moveTo(s.x - 42, s.y + 22);
      ctx.lineTo(s.x, s.y - 34);
      ctx.lineTo(s.x + 42, s.y + 22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#5d4429';
      ctx.beginPath();
      ctx.moveTo(s.x - 16, s.y + 22);
      ctx.lineTo(s.x, s.y - 6);
      ctx.lineTo(s.x + 16, s.y + 22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffb347';
      ctx.fillRect(s.x - 3, s.y + 2, 6, 8);
    }
  }
}

function drawNodes(ctx, game) {
  for (const n of game.world.nodes) {
    const sh = n.shake > 0 ? Math.sin(game.elapsed * 40) * n.shake * 3 : 0;
    ctx.save();
    ctx.translate(n.x + sh, n.y);
    if (n.kind === 'tree') {
      const sway = Math.sin(game.elapsed * 0.8 + n.sway) * 2;
      ctx.fillStyle = '#6e4a26';
      ctx.fillRect(-5, -6, 10, 22);
      ctx.fillStyle = '#2f6b2a';
      ctx.beginPath();
      ctx.moveTo(sway - 24, -6); ctx.lineTo(sway, -52); ctx.lineTo(sway + 24, -6);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3a7d33';
      ctx.beginPath();
      ctx.moveTo(sway - 18, -26); ctx.lineTo(sway, -64); ctx.lineTo(sway + 18, -26);
      ctx.closePath(); ctx.fill();
    } else if (n.kind === 'rock') {
      ctx.fillStyle = '#7d838c';
      ctx.beginPath();
      ctx.moveTo(-20, 10); ctx.lineTo(-14, -16); ctx.lineTo(6, -22); ctx.lineTo(20, -4); ctx.lineTo(14, 12);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#9aa3ad';
      ctx.beginPath();
      ctx.moveTo(-14, -16); ctx.lineTo(6, -22); ctx.lineTo(12, -8); ctx.lineTo(-6, -6);
      ctx.closePath(); ctx.fill();
    } else if (n.kind === 'bush') {
      ctx.fillStyle = '#2f6b2a';
      ctx.beginPath(); ctx.arc(-10, 2, 13, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(10, 4, 12, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -8, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e5484d';
      for (let i = 0; i < 5; i++) {
        const a = i * 1.26;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 9, -2 + Math.sin(a) * 7, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = '#d8d3c3';
      ctx.beginPath();
      ctx.moveTo(-10, 6); ctx.lineTo(-4, -8); ctx.lineTo(8, -4); ctx.lineTo(10, 8);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b8b2a0';
      ctx.fillRect(-2, -4, 3, 3);
    }
    // Node HP pips when damaged.
    if (n.hp < n.maxHp) {
      const w = 30;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(-w / 2, -72, w, 5);
      ctx.fillStyle = '#ffd23e';
      ctx.fillRect(-w / 2, -72, (w * n.hp) / n.maxHp, 5);
    }
    ctx.restore();
  }
}

function drawWolves(ctx, game) {
  for (const w of game.world.wolves) {
    const bob = Math.sin(game.elapsed * 6 + w.bob) * 2;
    ctx.save();
    ctx.translate(w.x, w.y + bob);
    const flip = w.angle > Math.PI / 2 || w.angle < -Math.PI / 2;
    ctx.scale(flip ? -1 : 1, 1);
    ctx.fillStyle = w.flash > 0 ? '#ffffff' : '#5a6068';
    ctx.beginPath();
    ctx.ellipse(0, 0, 24, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-22, -2, 12, 8, -0.4, 0, Math.PI * 2);
    ctx.fill();
    // Head + ears.
    ctx.beginPath();
    ctx.arc(22, -6, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(16, -14); ctx.lineTo(19, -24); ctx.lineTo(24, -14);
    ctx.moveTo(26, -15); ctx.lineTo(30, -24); ctx.lineTo(33, -14);
    ctx.closePath(); ctx.fill();
    // Snout.
    ctx.fillStyle = '#3c4046';
    ctx.beginPath();
    ctx.ellipse(32, -3, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Glowing red eyes — the night threat.
    ctx.fillStyle = '#ff2e2e';
    ctx.beginPath(); ctx.arc(24, -9, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(30, -9, 2.2, 0, Math.PI * 2); ctx.fill();
    if (w.state === 'lunge') {
      ctx.strokeStyle = 'rgba(255,46,46,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(24, -9); ctx.lineTo(40, -9);
      ctx.stroke();
    }
    ctx.restore();
    if (w.hp < 3) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(w.x - 16, w.y - 34, 32, 4);
      ctx.fillStyle = '#ff5a5a';
      ctx.fillRect(w.x - 16, w.y - 34, (32 * w.hp) / 3, 4);
    }
  }
}

function drawPlayer(ctx, game) {
  const p = game.player;
  const bob = p.moving ? Math.sin(game.elapsed * 12) * 2 : Math.sin(game.elapsed * 2) * 1;
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  if (p.dodgeT > 0) ctx.globalAlpha = 0.75;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 14 - bob, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak body.
  ctx.fillStyle = p.hurtT > 0 && Math.floor(game.elapsed * 16) % 2 === 0 ? '#ffffff' : '#7a4a2b';
  ctx.beginPath();
  ctx.moveTo(-11, 14); ctx.lineTo(-9, -6); ctx.lineTo(9, -6); ctx.lineTo(11, 14);
  ctx.closePath(); ctx.fill();
  // Hooded head.
  ctx.fillStyle = '#e8b98a';
  ctx.beginPath(); ctx.arc(0, -12, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5d3a1e';
  ctx.beginPath(); ctx.arc(0, -13, 10, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#5d3a1e';
  ctx.beginPath(); ctx.moveTo(-10, -14); ctx.lineTo(-13, -2); ctx.lineTo(-6, -10); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(10, -14); ctx.lineTo(13, -2); ctx.lineTo(6, -10); ctx.closePath(); ctx.fill();
  // Torch in hand when lit.
  if (p.torch) {
    ctx.strokeStyle = '#6e4a26';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(12, 2); ctx.lineTo(20, -10); ctx.stroke();
    const fl = 1 + Math.sin(game.elapsed * 13) * 0.25;
    ctx.fillStyle = '#ff9a1f';
    ctx.beginPath();
    ctx.arc(21, -14, 6 * fl, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.arc(21, -14, 3 * fl, 0, Math.PI * 2);
    ctx.fill();
  }
  // Swing arc while attacking.
  if (p.swingT > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 44, p.swingAngle - 0.9, p.swingAngle + 0.9);
    ctx.stroke();
  }
  ctx.restore();
}

function drawParticles(ctx, game) {
  for (const pt of game.particles) {
    ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
}

function drawFloats(ctx, game) {
  ctx.font = 'bold 15px monospace';
  ctx.textAlign = 'center';
  for (const f of game.floats) {
    ctx.globalAlpha = clamp(f.life / f.maxLife, 0, 1);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.lineWidth = 3;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function drawWeather(ctx, game) {
  if (game.raining) {
    ctx.strokeStyle = 'rgba(180,200,230,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const r of game.rain) {
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x - 4, r.y + 14);
    }
    ctx.stroke();
  }
  if (dayPhase(game.time) === 'dawn' || game.fog > 0) {
    ctx.fillStyle = `rgba(200,210,220,${0.10 * game.fog})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

function drawLighting(ctx, game) {
  const d = daylight(game.time);
  const dark = (1 - d) * 0.62 + (game.raining ? 0.12 : 0);
  if (dark <= 0.02) return;
  const cam = game.camera;
  const off = document.createElement('canvas');
  off.width = VIEW_W;
  off.height = VIEW_H;
  const octx = off.getContext('2d');
  octx.fillStyle = `rgba(8,12,34,${dark})`;
  octx.fillRect(0, 0, VIEW_W, VIEW_H);
  octx.globalCompositeOperation = 'destination-out';
  function hole(sx, sy, r) {
    const g = octx.createRadialGradient(sx, sy, 10, sx, sy, r);
    g.addColorStop(0, 'rgba(0,0,0,0.95)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    octx.fillStyle = g;
    octx.beginPath();
    octx.arc(sx, sy, r, 0, Math.PI * 2);
    octx.fill();
  }
  const p = game.player;
  hole(p.x - cam.x, p.y - cam.y, p.torch ? TORCH_LIGHT_RADIUS : PLAYER_LIGHT_RADIUS);
  for (const s of game.world.structures) {
    if (s.kind === 'campfire' && s.lit) {
      hole(s.x - cam.x, s.y - cam.y, FIRE_LIGHT_RADIUS * (1 + Math.sin(game.elapsed * 9 + s.flicker) * 0.06));
    }
  }
  ctx.drawImage(off, 0, 0);
}

function bar(ctx, x, y, w, h, frac, color, label, text) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = '#222';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 4, y + h - 4);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w - 4, y + h - 4);
}

function drawHUD(ctx, game) {
  const p = game.player;
  ctx.textAlign = 'left';
  // Top-left stat bars.
  bar(ctx, 16, 16, 220, 16, p.hp / PLAYER_MAX_HP, '#e5484d', 'HP', `${Math.ceil(p.hp)}`);
  bar(ctx, 16, 38, 220, 16, p.hunger / PLAYER_MAX_HUNGER, '#f2a541', 'HUNGER', `${Math.ceil(p.hunger)}`);
  bar(ctx, 16, 60, 220, 16, p.warmth / PLAYER_MAX_WARMTH, '#4db2ff', 'WARMTH', `${Math.ceil(p.warmth)}`);
  bar(ctx, 16, 82, 220, 12, p.stamina / PLAYER_MAX_STAMINA, '#7ddc5a', 'STAMINA', `${Math.ceil(p.stamina)}`);
  // Top-center day dial.
  const cx = VIEW_W / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(cx - 150, 12, 300, 34);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'center';
  const phase = dayPhase(game.time);
  const phaseName = phase === 'day' ? 'DAY' : phase === 'dusk' ? 'DUSK' : phase === 'night' ? 'NIGHT' : 'DAWN';
  ctx.fillText(`DAY ${game.day}  •  ${phaseName}`, cx, 28);
  ctx.font = '12px monospace';
  ctx.fillStyle = phase === 'night' ? '#ffb347' : '#ffe9a8';
  const sunX = cx - 120 + game.time * 240;
  ctx.fillText(phase === 'night' ? '☾' : '☀', sunX, 42);
  ctx.fillStyle = '#fff';
  ctx.fillText(game.raining ? 'RAIN — stay warm!' : 'EMBERFALL', cx, 42);
  // Top-right score.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(VIEW_W - 236, 12, 220, 58);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 15px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`SCORE ${game.score}`, VIEW_W - 28, 32);
  ctx.fillStyle = '#fff';
  ctx.font = '12px monospace';
  ctx.fillText(`Wolves beaten ${game.wolvesBeaten}   Crafted ${game.crafted}`, VIEW_W - 28, 50);
  ctx.fillText(`Gathered ${game.gathered}   Seed ${game.world.seed}`, VIEW_W - 28, 64);
  // Wolf warning.
  const near = game.world.wolves.length > 0;
  if (near && phase === 'night') {
    ctx.fillStyle = '#ff2e2e';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ WOLVES HUNT TONIGHT — STAY BY THE FIRE ⚠', cx, 92);
  }
}

function drawHotbar(ctx, game) {
  const p = game.player;
  const slotW = 64;
  const slotH = 52;
  const totalW = HOTBAR_SLOTS * slotW;
  const x0 = (VIEW_W - totalW) / 2;
  const y0 = VIEW_H - slotH - 12;
  ctx.textAlign = 'center';
  for (let i = 0; i < HOTBAR_SLOTS; i++) {
    const key = HOTBAR_ITEMS[i];
    const x = x0 + i * slotW;
    const selected = p.selected === i;
    ctx.fillStyle = selected ? 'rgba(255,210,62,0.9)' : 'rgba(0,0,0,0.6)';
    ctx.fillRect(x + 1, y0 + 1, slotW - 2, slotH - 2);
    ctx.fillStyle = 'rgba(30,26,20,0.9)';
    ctx.fillRect(x + 3, y0 + 3, slotW - 6, slotH - 6);
    ctx.fillStyle = ITEM_COLORS[key] || '#fff';
    ctx.beginPath();
    ctx.arc(x + slotW / 2, y0 + 20, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(ITEM_NAMES[key], x + slotW / 2, y0 + 38);
    ctx.font = '10px monospace';
    ctx.fillStyle = '#ffd23e';
    ctx.fillText(`x${p.inv[key] || 0}`, x + slotW / 2, y0 + 48);
    ctx.fillStyle = '#aaa';
    ctx.font = '10px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}`, x + 6, y0 + 12);
    ctx.textAlign = 'center';
  }
  ctx.fillStyle = '#fff';
  ctx.font = '12px monospace';
  ctx.fillText('1-8 select  •  E gather/use  •  C craft  •  Space dodge  •  P pause', VIEW_W / 2, VIEW_H - 72);
}

function drawMessages(ctx, game) {
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  let y = 120;
  for (const m of game.messages.slice(-3)) {
    ctx.globalAlpha = clamp(m.life, 0, 1);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 4;
    ctx.strokeText(m.text, VIEW_W / 2, y);
    ctx.fillText(m.text, VIEW_W / 2, y);
    y += 22;
  }
  ctx.globalAlpha = 1;
}

function drawCursorHint(ctx, game, input) {
  if (game.mode !== 'play' || game.craftOpen) return;
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(input.mouseX, input.mouseY, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(input.mouseX - 14, input.mouseY);
  ctx.lineTo(input.mouseX - 6, input.mouseY);
  ctx.moveTo(input.mouseX + 6, input.mouseY);
  ctx.lineTo(input.mouseX + 14, input.mouseY);
  ctx.moveTo(input.mouseX, input.mouseY - 14);
  ctx.lineTo(input.mouseX, input.mouseY - 6);
  ctx.moveTo(input.mouseX, input.mouseY + 6);
  ctx.lineTo(input.mouseX, input.mouseY + 14);
  ctx.stroke();
}

const RECIPES = [
  { name: 'Campfire', key: '1', cost: CAMPFIRE_RECIPE, desc: 'Light + warmth, cooks food', needsFire: false },
  { name: 'Torch', key: '2', cost: TORCH_RECIPE, desc: 'Portable light in the dark', needsFire: false },
  { name: 'Stone Axe', key: '3', cost: AXE_RECIPE, desc: 'Chop trees twice as fast', needsFire: false },
  { name: 'Stone Pick', key: '4', cost: PICK_RECIPE, desc: 'Mine rocks twice as fast', needsFire: false },
  { name: 'Wooden Shelter', key: '5', cost: SHELTER_RECIPE, desc: 'Slow health regen nearby', needsFire: false },
  { name: 'Berry Meal', key: '6', cost: MEAL_RECIPE, desc: '+45 hunger (eat with E)', needsFire: false },
  { name: 'Roast Meat', key: '7', cost: ROAST_RECIPE, desc: '+55 hunger, needs campfire', needsFire: true },
];

export function recipeList() {
  return RECIPES;
}

function costText(cost) {
  return Object.entries(cost).map(([k, v]) => `${v} ${ITEM_NAMES[k]}`).join(' + ');
}

function canAfford(inv, cost) {
  return Object.entries(cost).every(([k, v]) => (inv[k] || 0) >= v);
}

function drawCraftPanel(ctx, game) {
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 560;
  const h = 430;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  ctx.fillStyle = '#241c12';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#ffb347';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 22px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('CRAFTING — gather, then build', x + w / 2, y + 36);
  ctx.font = '13px monospace';
  ctx.fillStyle = '#ccc';
  ctx.fillText('Press 1-7 to craft  •  C or Esc to close', x + w / 2, y + 58);
  ctx.textAlign = 'left';
  let ry = y + 88;
  RECIPES.forEach((r, i) => {
    const afford = canAfford(game.player.inv, r.cost);
    const nearFire = game.nearFire;
    const blocked = r.needsFire && !nearFire;
    ctx.fillStyle = afford && !blocked ? 'rgba(255,210,62,0.15)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(x + 20, ry - 20, w - 40, 40);
    ctx.fillStyle = afford && !blocked ? '#fff' : '#999';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(`${r.key}. ${r.name}`, x + 32, ry);
    ctx.font = '12px monospace';
    ctx.fillStyle = '#bbb';
    ctx.fillText(`${r.desc}  —  ${costText(r.cost)}${r.needsFire ? ' (at campfire)' : ''}`, x + 32, ry + 15);
    ctx.textAlign = 'right';
    ctx.fillStyle = blocked ? '#ff6a6a' : afford ? '#7ddc5a' : '#ff9a5a';
    ctx.fillText(blocked ? 'NEED FIRE' : afford ? 'READY' : 'NEED MORE', x + w - 32, ry);
    ctx.textAlign = 'left';
    ry += 46;
  });
  ctx.fillStyle = '#ccc';
  ctx.font = '12px monospace';
  ctx.fillText(`You carry: ${Object.entries(game.player.inv).filter(([, v]) => v > 0).map(([k, v]) => `${v} ${ITEM_NAMES[k]}`).join(', ') || 'nothing yet — chop a tree!'}`, x + 32, y + h - 20);
}

function drawTitle(ctx, game) {
  // Painted dusk backdrop: gradient sky, pine silhouettes, pond glint, embers.
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#2b3a6b');
  g.addColorStop(0.55, '#c96a3e');
  g.addColorStop(1, '#3a2a1c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(1020, 130, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(1020, 130, 34, 0, Math.PI * 2);
  ctx.fill();
  // Pine ridge.
  ctx.fillStyle = '#1e2b1a';
  for (let i = 0; i < 26; i++) {
    const x = i * 52 + 10;
    const h = 120 + ((i * 37) % 90);
    ctx.beginPath();
    ctx.moveTo(x - 26, 560); ctx.lineTo(x, 560 - h); ctx.lineTo(x + 26, 560);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#2f6b2a';
  ctx.fillRect(0, 560, VIEW_W, 160);
  // Campfire glow on the ridge.
  const fg = ctx.createRadialGradient(640, 620, 10, 640, 620, 150);
  fg.addColorStop(0, 'rgba(255,150,40,0.9)');
  fg.addColorStop(1, 'rgba(255,150,40,0)');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.arc(640, 620, 150, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath();
  ctx.moveTo(640, 580);
  ctx.quadraticCurveTo(660, 606, 640, 622);
  ctx.quadraticCurveTo(620, 606, 640, 580);
  ctx.fill();
  // Embers drifting up.
  for (let i = 0; i < 24; i++) {
    const t = (game.elapsed * 0.3 + i * 0.13) % 1;
    ctx.fillStyle = `rgba(255,${140 + i * 3},40,${1 - t})`;
    ctx.fillRect(600 + ((i * 53) % 90) - 10, 600 - t * 220, 3, 3);
  }
  // Title block.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 84px monospace';
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.lineWidth = 8;
  ctx.strokeText('EMBERFALL', VIEW_W / 2, 190);
  ctx.fillText('EMBERFALL', VIEW_W / 2, 190);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 26px monospace';
  ctx.fillText('Survive the Long Night', VIEW_W / 2, 232);
  ctx.font = '15px monospace';
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText('Gather by day. Craft by firelight. The wolves come at dusk.', VIEW_W / 2, 268);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px monospace';
  const blink = 0.6 + 0.4 * Math.sin(game.elapsed * 3);
  ctx.globalAlpha = blink;
  ctx.fillText('— CLICK TO START —', VIEW_W / 2, 330);
  ctx.globalAlpha = 1;
  ctx.font = '14px monospace';
  ctx.fillStyle = '#ddd';
  ctx.fillText('WASD / Arrows move  •  Click or E gather & fight  •  1-8 inventory  •  C craft  •  Space dodge  •  P pause', VIEW_W / 2, 380);
  ctx.fillText('Chop wood, mine stone, pick berries — build a campfire before night falls.', VIEW_W / 2, 406);
  ctx.fillText(`Seed ${game.world.seed}  •  Day lasts ${90} seconds  •  A complete survival game, offline, no downloads`, VIEW_W / 2, 432);
  ctx.fillStyle = '#ffb347';
  ctx.font = '13px monospace';
  ctx.fillText('HOW TO SURVIVE: fire keeps you warm, food keeps you alive, wolves fear the light.', VIEW_W / 2, 470);
}

function drawPause(ctx, game) {
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 48px monospace';
  ctx.fillText('PAUSED', VIEW_W / 2, 300);
  ctx.fillStyle = '#fff';
  ctx.font = '16px monospace';
  ctx.fillText('Press P or Esc to keep surviving  •  R to restart the run', VIEW_W / 2, 340);
  ctx.fillText(`Day ${game.day}  •  Score ${game.score}  •  ${game.gathered} gathered  •  ${game.wolvesBeaten} wolves beaten`, VIEW_W / 2, 372);
}

function drawGameOver(ctx, game) {
  ctx.fillStyle = 'rgba(10,6,10,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff5a5a';
  ctx.font = 'bold 56px monospace';
  ctx.fillText('THE NIGHT TOOK YOU', VIEW_W / 2, 260);
  ctx.fillStyle = '#fff';
  ctx.font = '20px monospace';
  ctx.fillText(`Ash survived ${game.day - 1} day${game.day - 1 === 1 ? '' : 's'}  •  Score ${game.score}`, VIEW_W / 2, 310);
  ctx.font = '16px monospace';
  ctx.fillText(`Gathered ${game.gathered}  •  Crafted ${game.crafted}  •  Wolves beaten ${game.wolvesBeaten}`, VIEW_W / 2, 344);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 20px monospace';
  const blink = 0.6 + 0.4 * Math.sin(game.elapsed * 3);
  ctx.globalAlpha = blink;
  ctx.fillText('Press R to try again', VIEW_W / 2, 400);
  ctx.globalAlpha = 1;
}
