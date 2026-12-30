import { T, N, LANG, applyLang, setLang } from './i18n.js';
import { Net } from './net.js';

/* ================= helpers ================= */
const $ = id => document.getElementById(id);
const cv = $('c');
const ctx = cv.getContext('2d');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

/* ================= save ================= */
const SAVE_KEY = 'zigzag_save_v1'; // kept so existing players keep their progress
const save = Object.assign(
  { best: 0, gems: 0, games: 0, skin: 0, owned: [0], sound: true, name: '', daily: {} },
  JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')
);
const persist = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save));

/* ================= skins ================= */
const SKINS = [
  { n: 'Classic', c: '#ff4f7e', cost: 0 },
  { n: 'Sun', c: '#ffc23a', cost: 25 },
  { n: 'Mint', c: '#2fdca0', cost: 50 },
  { n: 'Ocean', c: '#3b86ff', cost: 90 },
  { n: 'Grape', c: '#9a5cff', cost: 140 },
  { n: 'Coal', c: '#3b3a4a', cost: 200 },
  { n: 'Snow', c: '#ffffff', cost: 260 },
  { n: 'Rainbow', c: 'rainbow', cost: 400 },
];
const skinColor = (i, t) => {
  const s = SKINS[i] || SKINS[0];
  return s.c === 'rainbow' ? `hsl(${(t * 140) % 360},85%,60%)` : s.c;
};

/* ================= sound ================= */
let AC = null;
function ac() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(f, d, type = 'sine', vol = 0.12, slide = 0, delay = 0) {
  if (!save.sound) return;
  const a = ac(); if (!a) return;
  const t0 = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, t0 + d);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  o.connect(g).connect(a.destination);
  o.start(t0); o.stop(t0 + d + 0.02);
}
const vibrate = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch {} };

/* ================= world (deterministic from seed) ================= */
class World {
  constructor(seed) {
    this.rng = mulberry32(seed);
    this.tiles = [];
    this.map = new Map();
    for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) this.add(x, z, false, true);
    this.cx = 1; this.cz = 1;
    this.dir = this.rng() < 0.5 ? 0 : 1;
    this.seg = 0; this.n = 0;
  }
  key(x, z) { return x * 131071 + z; }
  add(x, z, gem, plat) {
    const t = { x, z, y: 0, vy: 0, fall: false, delay: 0, gem, taken: false, plat, bob: Math.random() * 6 };
    this.tiles.push(t); this.map.set(this.key(x, z), t);
  }
  get(x, z) { return this.map.get(this.key(x, z)); }
  step() {
    const r = this.rng;
    if (this.seg <= 0) {
      const a = r(), b = r();
      let nd = a < 0.8 ? this.dir ^ 1 : this.dir;
      const off = this.cx - this.cz;
      if (off > 3) nd = 1; else if (off < -3) nd = 0;
      this.dir = nd;
      const maxLen = this.n < 30 ? 5 : this.n < 250 ? 4 : 3;
      this.seg = 1 + Math.floor(b * maxLen);
    }
    if (this.dir === 0) this.cx++; else this.cz++;
    this.seg--; this.n++;
    const gem = r() < 0.12 && this.n > 5;
    this.add(this.cx, this.cz, gem, false);
  }
  extend(sum) { while (this.cx + this.cz < sum) this.step(); }
  prune() {
    if (!this.tiles.some(t => t.y < -30)) return;
    this.tiles = this.tiles.filter(t => {
      if (t.y < -30) { this.map.delete(this.key(t.x, t.z)); return false; }
      return true;
    });
  }
}

/* ================= game state ================= */
const G = {
  state: 'menu', mode: 'solo', seed: 0, world: null, ball: null,
  score: 0, gemsRun: 0, perfect: 0, combo: 0, dist: 0, speed: 0, t: 0,
  hue: 182, hueTarget: 182, cam: { u: 0, v: 0 }, shake: 0,
  particles: [], trail: [], deadT: 0, ghosts: {}, race: null, lastSend: 0,
  popups: [],
};

let W = 0, H = 0, DPR = 1, cw = 30, ch = 17, ev = 35;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  cw = Math.min(W, H * 0.62) * 0.1;
  ch = cw * 0.57735;
  ev = cw * 1.1547;
}
addEventListener('resize', resize);
resize();

function newGame(seed, mode) {
  G.seed = seed >>> 0; G.mode = mode;
  G.world = new World(G.seed);
  G.world.extend(40);
  G.ball = { x: 0, z: 0, y: 0, vy: 0, dir: 1, alive: true };
  G.score = 0; G.gemsRun = 0; G.perfect = 0; G.combo = 0; G.dist = 0; G.speed = 3.1;
  G.particles = []; G.trail = []; G.deadT = 0; G.ghosts = {}; G.popups = [];
  G.hueTarget = G.hue;
  G.cam.u = 0; G.cam.v = 0;
  updateHud(true);
}

/* ================= UI ================= */
const screens = ['menu', 'over', 'pause', 'skins', 'mp', 'help'];
function show(id) { screens.forEach(s => $(s).classList.toggle('hidden', s !== id)); }
function hud(on) { $('hud').classList.toggle('hidden', !on); }
let toastT = 0;
function toast(msg, ms = 2200) {
  const el = $('toast'); el.textContent = msg; el.classList.remove('hidden');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.add('hidden'), ms);
}
let lastScoreShown = -1;
function updateHud(force) {
  if (force || G.score !== lastScoreShown) {
    const el = $('score'); el.textContent = G.score;
    if (!force) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
    lastScoreShown = G.score;
  }
  $('gemCount').textContent = save.gems + G.gemsRun;
}
function refreshMenu() {
  $('bestTxt').textContent = save.best;
  $('menuGems').textContent = save.gems;
  $('gamesTxt').textContent = save.games;
  $('soundBtn').textContent = save.sound ? '🔊' : '🔇';
}
function goMenu() {
  G.state = 'menu';
  newGame((Math.random() * 2 ** 32) >>> 0, 'solo');
  hud(false); show('menu'); refreshMenu();
  $('board').classList.add('hidden');
}

function startPlay() {
  ac();
  G.state = 'play';
  show(null); hud(true);
  $('pauseBtn').classList.toggle('hidden', G.mode === 'mp');
}

function dailySeed() {
  const d = new Date();
  const k = `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`;
  return { k, seed: hashStr('daily-' + k) };
}

/* ================= gameplay ================= */
function turn() {
  const b = G.ball;
  if (!b.alive) return;
  const along = b.dir === 0 ? b.x : b.z;
  const fr = Math.abs(along - Math.round(along));
  b.dir ^= 1;
  G.score++;
  if (fr < 0.14) {
    if (b.dir === 1) b.x = Math.round(b.x); else b.z = Math.round(b.z); // snap to centre
    G.combo++; G.perfect++;
    if (G.combo >= 3) G.score++;
    showCombo();
    burst(b.x, 0.1, b.z, '#ffffff', 6, 2.2);
  } else {
    G.combo = 0; $('combo').classList.add('hidden');
  }
  tone(480 + Math.min(G.combo, 12) * 45, 0.07, 'triangle', 0.1);
  updateHud();
}
function showCombo() {
  const el = $('combo');
  el.textContent = G.combo >= 2 ? `${T('PERFECT')} ×${N(G.combo)}` : 'PERFECT';
  el.classList.remove('hidden'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
}
function burst(x, y, z, color, n = 12, sp = 3) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    G.particles.push({ x, y, z, vx: Math.cos(a) * rand(0.5, 1) * sp, vz: Math.sin(a) * rand(0.5, 1) * sp, vy: rand(2, 5), life: rand(0.4, 0.8), max: 0.8, c: color, s: rand(0.05, 0.11) });
  }
}
function die() {
  const b = G.ball;
  b.alive = false; b.vy = 0; G.deadT = 0;
  G.shake = 0.35;
  tone(220, 0.45, 'sawtooth', 0.08, 0.35);
  vibrate([30, 40, 60]);
  $('combo').classList.add('hidden');
  if (G.mode === 'mp' && G.race) {
    const me = G.race.p[net.selfId]; if (me) { me.alive = false; me.score = G.score; }
    net.sendDead({ score: G.score });
    net.sendState(packState());
  }
}
function packState() {
  const b = G.ball;
  return [Math.round(b.x * 100) / 100, Math.round(b.z * 100) / 100, b.dir, G.score, b.alive ? 1 : 0, Math.round(G.speed * 100) / 100, save.skin];
}

function focusPoint() {
  const b = G.ball;
  if (b.alive || G.mode !== 'mp') return b;
  let best = null;
  for (const g of Object.values(G.ghosts)) if (g.alive && (!best || g.x + g.z > best.x + best.z)) best = g;
  return best || b;
}

function update(dt) {
  G.t += dt;
  // hue drift like the original: background colour changes as you progress
  G.hueTarget = 182 + Math.floor(G.score / 15) * 47;
  G.hue += (G.hueTarget - G.hue) * Math.min(1, dt * 1.5);
  G.shake = Math.max(0, G.shake - dt);

  const b = G.ball, w = G.world;
  if (G.state === 'play') {
    if (b.alive) {
      G.speed = Math.min(3.1 + G.dist * 0.0075, 6.4);
      const d = G.speed * dt;
      if (b.dir === 0) b.x += d; else b.z += d;
      G.dist += d;
      const t = w.get(Math.round(b.x), Math.round(b.z));
      if (!t || (t.fall && t.y < -0.25)) die();
      else if (t.gem && !t.taken) {
        const dx = b.x - t.x, dz = b.z - t.z;
        if (dx * dx + dz * dz < 0.22) {
          t.taken = true; G.gemsRun++; G.score += 2;
          burst(t.x, 0.5, t.z, '#ff7fcf', 14, 3);
          G.popups.push({ x: t.x, z: t.z, txt: '+2', life: 0.8 });
          tone(1046, 0.1, 'sine', 0.1); tone(1568, 0.16, 'sine', 0.08, 0, 0.06);
          updateHud();
        }
      }
      G.trail.push({ x: b.x, z: b.z, life: 0.35 });
    } else {
      const d = G.speed * 0.5 * dt;
      if (b.dir === 0) b.x += d; else b.z += d;
      b.vy -= 26 * dt; b.y += b.vy * dt;
      G.deadT += dt;
      if (G.deadT > 0.9 && G.state === 'play') {
        if (G.mode === 'mp' && G.race && !G.race.over) {
          const alive = Object.values(G.race.p).some(p => p.alive);
          if (alive) { G.state = 'spectate'; toast(T('You fell! Spectating the leader…')); }
          else checkRaceEnd();
        } else gameOver();
      }
    }
    if (G.mode === 'mp' && G.t - G.lastSend > 0.08) { G.lastSend = G.t; net.sendState(packState()); }
  }
  if (G.state === 'spectate' && !b.alive) { b.vy -= 26 * dt; b.y = Math.max(-60, b.y + b.vy * dt); }

  // ghosts (other players)
  for (const g of Object.values(G.ghosts)) {
    const age = Math.min((performance.now() - g.recv) / 1000, 0.25);
    let px = g.rx, pz = g.rz;
    if (g.alive) { if (g.dir === 0) px += g.speed * age; else pz += g.speed * age; }
    const k = Math.min(1, dt * 14);
    g.x += (px - g.x) * k; g.z += (pz - g.z) * k;
    if (!g.alive) { g.vy -= 26 * dt; g.y = Math.max(-60, g.y + g.vy * dt); }
  }

  // tiles fall behind the ball
  const f = focusPoint();
  const fs = f.x + f.z;
  // in multiplayer, tiles only drop behind the LAST player still alive
  let fallSum = fs;
  if (G.mode === 'mp') {
    let m = Infinity;
    if (b.alive) m = b.x + b.z;
    for (const g of Object.values(G.ghosts)) if (g.alive) m = Math.min(m, g.x + g.z);
    fallSum = m === Infinity ? fs : m;
  }
  const active = G.state === 'play' || G.state === 'spectate' || G.state === 'over';
  for (const t of w.tiles) {
    if (!t.fall && active && t.x + t.z < fallSum - 2.6) { t.fall = true; t.vy = 0; t.delay = Math.random() * 0.12; }
    if (t.fall) {
      if (t.delay > 0) t.delay -= dt;
      else { t.vy -= 22 * dt; t.y += t.vy * dt; }
    }
  }
  w.extend(fs + 42);
  w.prune();

  // particles, trail, popups
  for (const p of G.particles) { p.life -= dt; p.vy -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
  G.particles = G.particles.filter(p => p.life > 0);
  for (const t of G.trail) t.life -= dt;
  G.trail = G.trail.filter(t => t.life > 0);
  for (const p of G.popups) p.life -= dt;
  G.popups = G.popups.filter(p => p.life > 0);

  // camera
  const tu = f.x - f.z, tv = f.x + f.z;
  const k = 1 - Math.exp(-dt * 6);
  G.cam.u += (tu - G.cam.u) * k;
  G.cam.v += (tv - G.cam.v) * k;
}

function gameOver() {
  if (G.state === 'over') return;
  G.state = 'over';
  save.games++;
  save.gems += G.gemsRun;
  let isBest = false;
  let label = T('CLASSIC');
  if (G.mode === 'daily') {
    const { k } = dailySeed();
    label = T('DAILY') + ' · ' + k;
    if (G.score > (save.daily[k] || 0)) { save.daily[k] = G.score; isBest = true; }
    $('overBest').textContent = save.daily[k] || 0;
  } else {
    if (G.mode === 'mp') label = T('MULTIPLAYER') + ' · ' + T('ROOM') + ' ' + (net.code || '');
    if (G.score > save.best) { save.best = G.score; isBest = true; }
    $('overBest').textContent = save.best;
  }
  persist();
  $('overMode').textContent = label;
  $('overScore').textContent = G.score;
  $('overGems').textContent = G.gemsRun;
  $('overPerfect').textContent = G.perfect;
  $('newBest').classList.toggle('hidden', !isBest || G.score === 0);
  const res = $('results');
  if (G.mode === 'mp' && G.race) {
    const rows = Object.entries(G.race.p).sort((a, b) => b[1].score - a[1].score);
    res.innerHTML = rows.map(([id, p], i) =>
      `<div><span>${['🥇', '🥈', '🥉'][i] || (i + 1) + '.'} ${esc(p.name)}${id === net.selfId ? ' ' + T('(you)') : ''}</span><span>${N(p.score)}</span></div>`).join('');
    res.classList.remove('hidden');
    $('retryBtn').textContent = T('👥 LOBBY');
  } else {
    res.classList.add('hidden');
    $('retryBtn').textContent = T('↻ RETRY');
  }
  hud(false); show('over');
  $('board').classList.add('hidden');
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ================= rendering ================= */
function proj(x, y, z) {
  return [W / 2 + ((x - z) - G.cam.u) * cw, H * 0.62 - ((x + z) - G.cam.v) * ch - y * ev];
}
function poly(pts, fill) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = fill; ctx.lineWidth = 0.6; ctx.stroke();
}
let COL = {};
function colors() {
  const h = G.hue % 360;
  COL = {
    bgTop: `hsl(${h},55%,76%)`, bgBot: `hsl(${(h + 14) % 360},52%,68%)`,
    top: `hsl(${h},38%,95%)`, left: `hsl(${h},28%,80%)`, right: `hsl(${h},32%,66%)`,
  };
}
const DEPTH = 4.2;
function drawTile(t) {
  const { x, z, y } = t;
  const T = proj(x + 0.5, y, z + 0.5), R = proj(x + 0.5, y, z - 0.5),
        B = proj(x - 0.5, y, z - 0.5), L = proj(x - 0.5, y, z + 0.5);
  const d = DEPTH * ev;
  if (T[1] > H + 10 || B[1] + d < -10) return;
  const a = t.fall ? clamp(1 + t.y / 14, 0, 1) : 1;
  if (a <= 0) return;
  ctx.globalAlpha = a;
  poly([L, B, [B[0], B[1] + d], [L[0], L[1] + d]], COL.left);
  poly([B, R, [R[0], R[1] + d], [B[0], B[1] + d]], COL.right);
  poly([T, R, B, L], COL.top);
  ctx.globalAlpha = 1;
}
function drawGem(t) {
  if (!t.gem || t.taken) return;
  const [sx, sy0] = proj(t.x, t.y, t.z);
  const s = cw * 0.2;
  const sy = sy0 - ev * 0.5 - Math.sin(G.t * 3.5 + t.bob) * ev * 0.07;
  // shadow
  ctx.globalAlpha = t.fall ? clamp(1 + t.y / 14, 0, 1) : 1;
  ctx.fillStyle = 'rgba(0,0,0,.08)';
  ctx.beginPath(); ctx.ellipse(sx, sy0, s * 0.9, s * 0.45, 0, 0, Math.PI * 2); ctx.fill();
  const top = [sx, sy - s * 1.25], l = [sx - s, sy - s * 0.15], r = [sx + s, sy - s * 0.15], bot = [sx, sy + s * 1.1], mid = [sx, sy - s * 0.15];
  poly([top, l, mid], '#ff9edb');
  poly([top, mid, r], '#f06ac2');
  poly([l, bot, mid], '#e052b2');
  poly([mid, bot, r], '#c23b98');
  ctx.globalAlpha = 1;
}
function drawBall(x, y, z, color, alpha = 1, label = null) {
  const [sx, sy0] = proj(x, y, z);
  const r = cw * 0.32;
  const sy = sy0 - r * 0.95;
  if (sy < -50 || sy > H + 50) return;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
  // flat shading crescent (keeps the minimal Ketchapp look)
  ctx.save(); ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,.14)';
  ctx.beginPath(); ctx.arc(sx + r * 0.38, sy + r * 0.38, r, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  ctx.beginPath(); ctx.ellipse(sx - r * 0.35, sy - r * 0.4, r * 0.26, r * 0.17, -0.6, 0, Math.PI * 2); ctx.fill();
  if (label) {
    ctx.font = `900 ${Math.max(11, cw * 0.32)}px Vazirmatn,system-ui,sans-serif`;
    ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,.95)';
    ctx.fillText(label, sx, sy - r - 6);
  }
  ctx.globalAlpha = 1;
}
function drawTrail(color) {
  for (const t of G.trail) {
    const [sx, sy0] = proj(t.x, G.ball.y, t.z);
    const a = t.life / 0.35;
    ctx.globalAlpha = a * 0.25;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(sx, sy0 - cw * 0.3, cw * 0.3 * a, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function render() {
  colors();
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, COL.bgTop); g.addColorStop(1, COL.bgBot);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  document.querySelector('meta[name=theme-color]').content = COL.bgTop;

  ctx.save();
  if (G.shake > 0) ctx.translate(rand(-1, 1) * G.shake * 18, rand(-1, 1) * G.shake * 18);

  const items = [];
  const v0 = G.cam.v;
  for (const t of G.world.tiles) {
    const k = t.x + t.z;
    if (k > v0 + (H * 0.62) / ch + 3 || k < v0 - (H * 0.38) / ch - 12) continue;
    items.push({ k, f: () => drawTile(t) });
    if (t.gem && !t.taken) items.push({ k: k - 0.004, f: () => drawGem(t) });
  }
  for (const [id, gh] of Object.entries(G.ghosts)) {
    const p = G.race?.p[id];
    items.push({ k: Math.round(gh.x) + Math.round(gh.z) - 0.006, f: () => drawBall(gh.x, gh.y, gh.z, skinColor(gh.skin, G.t), 0.55, p ? p.name : '') });
  }
  const b = G.ball;
  const myColor = skinColor(save.skin, G.t);
  items.push({ k: Math.round(b.x) + Math.round(b.z) - 0.008, f: () => { drawTrail(myColor); drawBall(b.x, b.y, b.z, myColor, 1, G.mode === 'mp' ? (save.name || T('You')) : null); } });
  items.sort((a, c) => c.k - a.k);
  for (const it of items) it.f();

  for (const p of G.particles) {
    const [sx, sy] = proj(p.x, p.y, p.z);
    ctx.globalAlpha = clamp(p.life / 0.5, 0, 1);
    ctx.fillStyle = p.c;
    const s = p.s * cw * 2;
    ctx.fillRect(sx - s / 2, sy - s / 2, s, s);
  }
  for (const p of G.popups) {
    const [sx, sy] = proj(p.x, 1 + (0.8 - p.life) * 1.5, p.z);
    ctx.globalAlpha = clamp(p.life / 0.4, 0, 1);
    ctx.font = `900 ${cw * 0.5}px Vazirmatn,system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
    ctx.fillText(p.txt, sx, sy);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/* ================= loop ================= */
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (G.state !== 'pause') update(dt);
  render();
  if (G.mode === 'mp' && G.race && (G.state === 'play' || G.state === 'spectate')) renderBoard();
  requestAnimationFrame(frame);
}

/* ================= input ================= */
function onTap() {
  if (G.state === 'menu') { startPlay(); return; }
  if (G.state === 'play') turn();
}
cv.addEventListener('pointerdown', e => { e.preventDefault(); onTap(); });
addEventListener('keydown', e => {
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'Enter' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
    e.preventDefault();
    if (e.repeat) return;
    if (G.state === 'over' && e.code !== 'Space') return;
    if (G.state === 'over') { $('retryBtn').click(); return; }
    onTap();
  } else if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
});
document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play' && G.mode !== 'mp') togglePause(true); });
function togglePause(force) {
  if (G.mode === 'mp') return;
  if (G.state === 'play' || force === true) { if (G.state !== 'play') return; G.state = 'pause'; show('pause'); }
  else if (G.state === 'pause') { G.state = 'play'; show(null); last = performance.now(); }
}
$('pauseBtn').onclick = e => { e.stopPropagation(); togglePause(); };
$('resumeBtn').onclick = () => togglePause();
$('quitBtn').onclick = () => goMenu();

$('retryBtn').onclick = () => {
  if (G.mode === 'mp') { goMenu(); openMp(); return; }
  if (G.mode === 'daily') { newGame(dailySeed().seed, 'daily'); startPlay(); return; }
  newGame((Math.random() * 2 ** 32) >>> 0, 'solo'); startPlay();
};
$('homeBtn').onclick = () => goMenu();
$('shareBtn').onclick = async () => {
  const url = location.origin + location.pathname;
  const text = T('share').replace('{s}', N(G.score)).replace('{d}', G.mode === 'daily' ? T('shareDaily') : '');
  try {
    if (navigator.share) await navigator.share({ title: 'ZagZig', text, url });
    else { await navigator.clipboard.writeText(text + ' ' + url); toast(T('Copied!')); }
  } catch {}
};
$('dailyBtn').onclick = () => { newGame(dailySeed().seed, 'daily'); startPlay(); toast(T('Daily challenge: same path for everyone today')); };
$('soundBtn').onclick = () => { save.sound = !save.sound; persist(); refreshMenu(); };
$('helpBtn').onclick = () => show('help');
$('skinsBtn').onclick = () => { renderSkins(); show('skins'); };
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { show('menu'); refreshMenu(); });

function renderSkins() {
  $('skinGems').textContent = save.gems;
  $('skinGrid').innerHTML = SKINS.map((s, i) => {
    const owned = save.owned.includes(i);
    const bg = s.c === 'rainbow' ? 'conic-gradient(#ff4f7e,#ffc23a,#2fdca0,#3b86ff,#9a5cff,#ff4f7e)' : s.c;
    return `<button class="skin ${owned ? '' : 'locked'} ${save.skin === i ? 'sel' : ''}" data-i="${i}">
      <span class="ball" style="background:${bg}"></span>${T(s.n)}<span>${owned ? (save.skin === i ? '✓' : '') : '<span class="gem-ico"></span> ' + s.cost}</span></button>`;
  }).join('');
  $('skinGrid').querySelectorAll('.skin').forEach(el => el.onclick = () => {
    const i = +el.dataset.i, s = SKINS[i];
    if (!save.owned.includes(i)) {
      if (save.gems < s.cost) { toast(`${N(s.cost - save.gems)} ${T('more gems needed')}`); return; }
      save.gems -= s.cost; save.owned.push(i); tone(880, 0.15); tone(1320, 0.2, 'sine', 0.1, 0, 0.08);
    }
    save.skin = i; persist(); renderSkins();
    if (net.connected) net.updateMe(meInfo());
  });
}

/* ================= multiplayer ================= */
const net = new Net({
  onStatus: s => { $('mpStatus').textContent = /^\d+ players in room$/.test(s) ? N(parseInt(s)) + ' ' + T('players in room') : T(s); },
  onPeers: () => renderPlayers(),
  onState: (id, d) => {
    if (!Array.isArray(d)) return;
    let g = G.ghosts[id];
    if (!G.race || !G.race.p[id] || G.mode !== 'mp') return;
    if (!g) g = G.ghosts[id] = { x: +d[0], z: +d[1], y: 0, vy: 0 };
    g.rx = +d[0]; g.rz = +d[1]; g.dir = d[2] ? 1 : 0; g.speed = clamp(+d[5] || 3, 0, 10); g.skin = d[6] | 0;
    g.recv = performance.now();
    if (g.alive !== false && !d[4]) g.vy = 0;
    g.alive = !!d[4];
    G.race.p[id].score = d[3] | 0;
    if (!d[4]) G.race.p[id].alive = false;
  },
  onGo: d => startRace(d),
  onDead: (id, d) => {
    if (!G.race || !G.race.p[id]) return;
    G.race.p[id].alive = false; G.race.p[id].score = d.score | 0;
    if (G.ghosts[id]) G.ghosts[id].alive = false;
    checkRaceEnd();
  },
  onLeave: id => {
    if (G.race && G.race.p[id]) { G.race.p[id].alive = false; G.race.p[id].left = true; }
    delete G.ghosts[id];
    checkRaceEnd();
  },
});

function meInfo() {
  return { name: save.name || T('Player'), color: skinColor(save.skin, 0), skin: save.skin };
}
function genCode() {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let s = ''; for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)];
  return s;
}
function openMp() {
  if (!save.name) { save.name = T('Player') + Math.floor(Math.random() * 900 + 100); persist(); }
  $('nameInput').value = save.name;
  $('mpEntry').classList.toggle('hidden', net.connected);
  $('mpLobby').classList.toggle('hidden', !net.connected);
  if (net.connected) { renderPlayers(); net.status(); }
  show('mp');
}
$('mpBtn').onclick = openMp;
$('nameInput').addEventListener('change', e => {
  save.name = e.target.value.trim().slice(0, 12) || T('Player'); persist();
  if (net.connected) net.updateMe(meInfo());
  renderPlayers();
});
async function joinCode(code) {
  code = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (code.length < 3) { toast(T('Enter a room code')); return; }
  save.name = $('nameInput').value.trim().slice(0, 12) || save.name || T('Player'); persist();
  $('mpEntry').classList.add('hidden'); $('mpLobby').classList.remove('hidden');
  $('roomCode').textContent = code;
  const link = location.origin + location.pathname + '?room=' + code;
  $('roomLink').value = link;
  history.replaceState(null, '', '?room=' + code);
  renderPlayers();
  try { await net.join(code, meInfo()); renderPlayers(); }
  catch (e) { console.error(e); toast(T('Could not start multiplayer')); }
}
$('createBtn').onclick = () => joinCode(genCode());
$('joinBtn').onclick = () => joinCode($('codeInput').value);
$('codeInput').addEventListener('keydown', e => { if (e.key === 'Enter') joinCode(e.target.value); });
$('copyBtn').onclick = async () => {
  try { await navigator.clipboard.writeText($('roomLink').value); toast(T('Link copied — send it to friends')); }
  catch { $('roomLink').select(); document.execCommand('copy'); toast(T('Link copied')); }
};
$('leaveBtn').onclick = async () => {
  await net.leave(); G.race = null;
  history.replaceState(null, '', location.pathname);
  $('mpEntry').classList.remove('hidden'); $('mpLobby').classList.add('hidden');
};
$('startRaceBtn').onclick = () => {
  if (!net.connected) return;
  const ids = [net.selfId, ...Object.keys(net.peers)];
  const d = { seed: (Math.random() * 2 ** 32) >>> 0, delay: 3000, ids, names: { [net.selfId]: save.name } };
  for (const [id, p] of Object.entries(net.peers)) d.names[id] = p.name;
  net.sendGo(d);
  startRace(d);
};
function renderPlayers() {
  const list = [[net.selfId, { ...meInfo(), you: true }], ...Object.entries(net.peers)];
  $('playerList').innerHTML = list.map(([, p]) =>
    `<li><span class="dot" style="background:${p.color}"></span>${esc(p.name)}${p.you ? ' ' + T('(you)') : ''}</li>`).join('');
}

let cdTimer = 0;
function startRace(d) {
  if (!d || typeof d.seed !== 'number' || !Array.isArray(d.ids)) return;
  const p = {};
  for (const id of d.ids.slice(0, 16)) {
    const name = id === net.selfId ? save.name : (net.peers[id]?.name || d.names?.[id] || T('Player'));
    p[id] = { name: String(name).slice(0, 12), score: 0, alive: true };
  }
  if (!p[net.selfId]) return; // started without us (joined late)
  G.race = { p, over: false };
  newGame(d.seed, 'mp');
  G.state = 'countdown';
  show(null); hud(true);
  $('pauseBtn').classList.add('hidden');
  $('board').classList.remove('hidden');
  renderBoard();
  const el = $('countdown'); el.classList.remove('hidden');
  const t0 = performance.now(), total = clamp(d.delay | 0, 500, 5000);
  clearInterval(cdTimer);
  let lastN = -1;
  cdTimer = setInterval(() => {
    const left = total - (performance.now() - t0);
    const n = Math.ceil(left / 1000);
    if (left <= 0) {
      clearInterval(cdTimer); el.textContent = T('GO!'); tone(988, 0.25, 'square', 0.06);
      setTimeout(() => el.classList.add('hidden'), 500);
      startPlay(); $('pauseBtn').classList.add('hidden');
      return;
    }
    if (n !== lastN) { lastN = n; el.textContent = N(n); tone(660, 0.12, 'square', 0.05); }
  }, 50);
}
function checkRaceEnd() {
  if (!G.race || G.race.over) return;
  const me = G.race.p[net.selfId];
  if (me && me.alive) return;
  if (Object.values(G.race.p).some(p => p.alive)) return;
  G.race.over = true;
  setTimeout(gameOver, 700);
}
let boardT = 0;
function renderBoard() {
  if (performance.now() - boardT < 200) return;
  boardT = performance.now();
  if (G.race.p[net.selfId]) G.race.p[net.selfId].score = G.score;
  const rows = Object.entries(G.race.p).sort((a, b) => b[1].score - a[1].score);
  $('board').innerHTML = rows.map(([id, p]) => {
    const c = id === net.selfId ? skinColor(save.skin, 0) : skinColor(G.ghosts[id]?.skin ?? (net.peers[id]?.skin | 0), 0);
    return `<div class="${p.alive ? '' : 'dead'}"><span><span class="dot" style="background:${c}"></span>${esc(p.name)}</span><span>${p.score}</span></div>`;
  }).join('');
}

/* ================= boot ================= */
goMenu();
requestAnimationFrame(frame);
const roomParam = new URLSearchParams(location.search).get('room');
if (roomParam) { openMp(); joinCode(roomParam); }

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}


/* ================= language ================= */
applyLang();
$('langBtn').onclick = e => { e.stopPropagation(); setLang(LANG() === 'fa' ? 'en' : 'fa'); if (!$('skins').classList.contains('hidden')) renderSkins(); };
