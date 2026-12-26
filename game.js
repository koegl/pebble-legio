"use strict";
// Pebble Legion — an original lane-runner army game.
// World: x across the road (-ROAD_W..ROAD_W), z forward. Drawn with a simple
// perspective projection on a 2D canvas; units are pre-rendered sprites.

const ROAD_W = 2.4;
const SPEED = 7; // world units per second
const ROW_GAP = 13;
const FIRST_ROW = 14;
const MAX_VISIBLE = 110; // crowd sprites drawn per side; the label shows the real count
const CAM_BACK = 6;
const CAM_H = 7.5;
const VIEW_DIST = 70;
const SAVE_KEY = "pebble-legion-v1";

// ---------- save data ----------
const save = Object.assign(
  { level: 1, coins: 0, upStart: 0, upMult: 0 },
  JSON.parse(localStorage.getItem(SAVE_KEY) || "{}"),
);
const persist = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save));
const startArmy = () => 5 + 3 * save.upStart;
const coinMult = () => 1 + 0.25 * save.upMult;
const startCost = () => Math.round(30 * Math.pow(1.55, save.upStart));
const multCost = () => Math.round(60 * Math.pow(1.8, save.upMult));

// ---------- level generation ----------
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function applyOp(n, op) {
  switch (op.k) {
    case "+": return n + op.v;
    case "-": return Math.max(0, n - op.v);
    case "x": return n * op.v;
    case "/": return Math.floor(n / op.v);
  }
  return n;
}
const opLabel = (op) => ({ "+": "+", "-": "−", x: "×", "/": "÷" })[op.k] + op.v;
const opGood = (op) => op.k === "+" || op.k === "x";

// Endless levels: more gate rows, harsher gates and a relatively bigger enemy army as you go.
function makeLevel(level) {
  const r = rng(level * 7919 + 17);
  const ri = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  const rows = Math.min(4 + Math.floor(level / 2), 16);
  const scale = 1 + level * 0.35;
  const good = () => {
    const t = r();
    if (t < 0.55) return { k: "+", v: ri(3, 8) + Math.round(ri(0, 6) * scale) };
    if (t < 0.9) return { k: "x", v: 2 };
    return { k: "x", v: level > 6 ? 3 : 2 };
  };
  const bad = () => {
    const t = r();
    if (t < 0.6) return { k: "-", v: ri(3, 8) + Math.round(ri(0, 8) * scale) };
    if (t < 0.9) return { k: "/", v: 2 };
    return { k: "/", v: level > 8 ? 3 : 2 };
  };
  const pBothBad = Math.min(0.3, 0.02 * level);
  const pBothGood = Math.max(0.1, 0.4 - 0.03 * level);
  const gates = [];
  for (let i = 0; i < rows; i++) {
    const t = r();
    let pair;
    if (i === 0) pair = [good(), good()];
    else if (t < pBothBad) pair = [bad(), bad()];
    else if (t < pBothBad + pBothGood) pair = [good(), good()];
    else pair = [good(), bad()];
    if (r() < 0.5) pair.reverse();
    gates.push({ z: FIRST_ROW + i * ROW_GAP, ops: pair, used: -1, flash: 0 });
  }
  // All ops are monotone in army size, so the greedy best choice per row is optimal.
  let best = 5;
  for (const g of gates) best = Math.max(applyOp(best, g.ops[0]), applyOp(best, g.ops[1]));
  const hardness = Math.min(0.93, 0.45 + 0.035 * level);
  const enemies = Math.max(3, Math.round(best * hardness));
  const length = FIRST_ROW + rows * ROW_GAP + 4;
  return { level, gates, enemies, length, best };
}

// ---------- sprites ----------
function makeSprite(body, dark, band, size, flag) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  const cx = size / 2, r = size * 0.3, cy = size - r - size * 0.1;
  g.fillStyle = "rgba(20,50,30,0.35)";
  g.beginPath(); g.ellipse(cx, size - size * 0.1, r * 1.05, r * 0.32, 0, 0, Math.PI * 2); g.fill();
  if (flag) {
    g.fillStyle = "#6b4a2b"; g.fillRect(cx + r * 0.75, size * 0.02, size * 0.035, cy - size * 0.02);
    g.fillStyle = band; g.beginPath();
    g.moveTo(cx + r * 0.78, size * 0.03); g.lineTo(cx + r * 1.6, size * 0.1); g.lineTo(cx + r * 0.78, size * 0.18);
    g.fill();
  }
  g.fillStyle = dark; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  g.fillStyle = body; g.beginPath(); g.ellipse(cx, cy - r * 0.1, r * 0.93, r * 0.88, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = "rgba(255,255,255,0.35)"; g.beginPath(); g.ellipse(cx - r * 0.35, cy - r * 0.5, r * 0.25, r * 0.15, -0.5, 0, Math.PI * 2); g.fill();
  g.fillStyle = band; g.fillRect(cx - r * 0.9, cy - r * 0.62, r * 1.8, r * 0.2);
  for (const s of [-1, 1]) {
    g.fillStyle = "#fff"; g.beginPath(); g.ellipse(cx + s * r * 0.32, cy - r * 0.08, r * 0.17, r * 0.22, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#20283a"; g.beginPath(); g.arc(cx + s * r * 0.32 + r * 0.02, cy - r * 0.02, r * 0.09, 0, Math.PI * 2); g.fill();
  }
  return c;
}
const SPR_ALLY = makeSprite("#ffd54a", "#d39a1c", "#e2463b", 64, false);
const SPR_LEADER = makeSprite("#ffd54a", "#d39a1c", "#e2463b", 96, true);
const SPR_ENEMY = makeSprite("#a98bf0", "#6c4fc2", "#2b2f45", 64, false);

// ---------- canvas & camera ----------
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
let W = 0, H = 0, DPR = 1, F = 300, HORIZON = 200;

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  F = Math.min((0.9 * W * CAM_BACK) / (2 * ROAD_W), (0.66 * H * CAM_BACK) / CAM_H);
  HORIZON = Math.max(H * 0.1, H * 0.8 - (CAM_H * F) / CAM_BACK);
}
window.addEventListener("resize", resize);
resize();

let camZ = -CAM_BACK, camX = 0;
// Returns [sx, sy, scale] or null when behind the camera.
function project(x, y, z) {
  const d = z - camZ;
  if (d < 0.4) return null;
  const s = F / d;
  return [W / 2 + (x - camX) * s, HORIZON + (CAM_H - y) * s, s];
}

// ---------- game state ----------
let state = "menu"; // menu | run | battle | result
let lvl = null;
let army = 0;
let player = { x: 0, z: 0 };
let allies = []; // visible followers {x, z}
let foes = []; // visible enemies {x, z, hz, tz}
let foeCount = 0;
let battle = null;
let popups = []; // {text, x, z, t, good}
let puffs = []; // {x, z, t, enemy}
let lastResult = null;

function spiral(i, spacing) {
  const a = i * 2.39996, r = spacing * Math.sqrt(i + 0.5);
  return [Math.cos(a) * r, Math.sin(a) * r * 0.7];
}

function syncAllies() {
  const want = Math.min(Math.max(army - 1, 0), MAX_VISIBLE);
  while (allies.length < want) allies.push({ x: player.x, z: player.z - 0.5 });
  if (allies.length > want) {
    for (let i = want; i < allies.length; i++) puffs.push({ x: allies[i].x, z: allies[i].z, t: 0, enemy: false });
    allies.length = want;
  }
}

function startLevel() {
  lvl = makeLevel(save.level);
  army = startArmy();
  player = { x: 0, z: 0 };
  allies = [];
  popups = [];
  puffs = [];
  battle = null;
  camZ = -CAM_BACK;
  camX = 0;
  syncAllies();
  for (const a of allies) a.z = -1; // start bunched behind the leader
  foeCount = lvl.enemies;
  foes = [];
  const fz = lvl.length + 8;
  for (let i = 0; i < Math.min(foeCount, MAX_VISIBLE); i++) {
    const [ox, oz] = spiral(i + 1, 0.22);
    const x = Math.max(-ROAD_W + 0.3, Math.min(ROAD_W - 0.3, ox));
    foes.push({ x, z: fz + oz + 0.6, hz: oz + 0.6, tz: fz + oz + 0.6 });
  }
  state = "run";
  showScreen(null);
}

function endLevel(win) {
  state = "result";
  let coins;
  if (win) {
    coins = Math.round((20 + 12 * save.level + army) * coinMult());
    save.level += 1;
  } else {
    coins = Math.round((5 + 3 * save.level) * coinMult());
  }
  save.coins += coins;
  persist();
  lastResult = { win, coins, left: army };
  refreshUi();
  setTimeout(showResult, 700);
}

// ---------- input ----------
let dragX = null;
function onDown(x) { dragX = x; }
function onMove(x) {
  if (dragX === null) return;
  if (state === "run") {
    player.x += ((x - dragX) / W) * ROAD_W * 2.6;
    player.x = Math.max(-ROAD_W + 0.35, Math.min(ROAD_W - 0.35, player.x));
  }
  dragX = x;
}
function onUp() { dragX = null; }
canvas.addEventListener("touchstart", (e) => { e.preventDefault(); onDown(e.touches[0].clientX); }, { passive: false });
canvas.addEventListener("touchmove", (e) => { e.preventDefault(); onMove(e.touches[0].clientX); }, { passive: false });
canvas.addEventListener("touchend", (e) => { e.preventDefault(); if (!e.touches.length) onUp(); }, { passive: false });
canvas.addEventListener("mousedown", (e) => onDown(e.clientX));
window.addEventListener("mousemove", (e) => onMove(e.clientX));
window.addEventListener("mouseup", onUp);
document.addEventListener("gesturestart", (e) => e.preventDefault());
document.addEventListener("dblclick", (e) => e.preventDefault());

// ---------- update ----------
function update(dt) {
  for (const p of popups) p.t += dt;
  popups = popups.filter((p) => p.t < 1.2);
  for (const p of puffs) p.t += dt;
  puffs = puffs.filter((p) => p.t < 0.45);
  if (state === "menu") { camZ += dt * 2; return; } // gentle drift behind the title
  for (const g of lvl.gates) g.flash = Math.max(0, g.flash - dt);

  if (state === "run") {
    const prevZ = player.z;
    player.z = Math.min(player.z + SPEED * dt, lvl.length);
    for (const g of lvl.gates) {
      if (g.used < 0 && prevZ < g.z && player.z >= g.z) {
        const side = player.x < 0 ? 0 : 1;
        const op = g.ops[side];
        g.used = side;
        g.flash = 0.5;
        army = applyOp(army, op);
        popups.push({ text: opLabel(op), x: side ? ROAD_W / 2 : -ROAD_W / 2, z: g.z, t: 0, good: opGood(op) });
        syncAllies();
        if (army <= 0) { endLevel(false); return; }
      }
    }
    if (player.z >= lvl.length) {
      state = "battle";
      battle = { t: 0, rate: Math.max(8, Math.min(army, foeCount) / 1.6), acc: 0 };
    }
  } else if (state === "battle") {
    battle.t += dt;
    // Both crowds close in, then trade one-for-one.
    const meet = lvl.length + 3.2;
    player.z = Math.min(player.z + SPEED * 0.45 * dt, meet - 0.4);
    const fz = Math.max(meet + 0.6, lvl.length + 8 - battle.t * SPEED * 0.6);
    for (const f of foes) f.tz = fz + f.hz;
    if (battle.t > 0.5) {
      battle.acc += battle.rate * dt;
      while (battle.acc >= 1 && army > 0 && foeCount > 0) {
        battle.acc -= 1;
        army -= 1;
        foeCount -= 1;
      }
      syncAllies();
      const wantFoes = Math.min(foeCount, MAX_VISIBLE);
      while (foes.length > wantFoes) {
        const f = foes.pop();
        puffs.push({ x: f.x, z: f.z, t: 0, enemy: true });
      }
      if (foeCount <= 0 && army > 0) endLevel(true);
      else if (army <= 0) endLevel(false);
    }
  }

  // followers ease toward their spiral slots behind the leader
  const k = 1 - Math.exp(-dt * 9);
  for (let i = 0; i < allies.length; i++) {
    const [ox, oz] = spiral(i + 1, 0.2);
    const tx = Math.max(-ROAD_W + 0.25, Math.min(ROAD_W - 0.25, player.x + ox));
    const tz = player.z + oz + (state === "run" ? 0.4 : -0.3); // run: offsets the easing lag
    allies[i].x += (tx - allies[i].x) * k;
    allies[i].z += (tz - allies[i].z) * k;
  }
  for (const f of foes) f.z += (f.tz - f.z) * k;

  camZ += (player.z - CAM_BACK - camZ) * (1 - Math.exp(-dt * 12));
  camX += (player.x * 0.35 - camX) * (1 - Math.exp(-dt * 6));
}

// ---------- draw ----------
const SKY_TOP = "#7cc8ec", SKY_LOW = "#cdeefa", GRASS = "#3f9b6e", GRASS2 = "#368c62";
const ROAD_A = "#ecc188", ROAD_B = "#e3b47a", EDGE = "#b97c45";
const FONT = "-apple-system, system-ui, sans-serif";

function quad(x0, z0, x1, z1, color) {
  const a = project(x0, 0, z0), b = project(x1, 0, z0), c = project(x1, 0, z1), d = project(x0, 0, z1);
  if (!a || !b || !c || !d) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]);
  ctx.closePath();
  ctx.fill();
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
  ctx.fill();
}

function drawWorld() {
  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON);
  sky.addColorStop(0, SKY_TOP); sky.addColorStop(1, SKY_LOW);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, HORIZON + 1);
  ctx.fillStyle = "#5fb48a"; // distant hills
  ctx.beginPath(); ctx.moveTo(0, HORIZON);
  for (let i = 0; i <= 8; i++) ctx.lineTo((i / 8) * W, HORIZON - 14 - 10 * Math.sin(i * 1.7 + 1));
  ctx.lineTo(W, HORIZON); ctx.fill();
  ctx.fillStyle = GRASS; ctx.fillRect(0, HORIZON, W, H - HORIZON);

  const z0 = Math.floor(camZ + 0.5), z1 = Math.floor(camZ + VIEW_DIST);
  for (let z = z1; z >= z0; z--) {
    const odd = ((z % 2) + 2) % 2 === 1;
    if (odd) quad(-40, z, 40, z + 1, GRASS2);
    quad(-ROAD_W, z, ROAD_W, z + 1, odd ? ROAD_A : ROAD_B);
    quad(-ROAD_W - 0.25, z, -ROAD_W, z + 1, EDGE);
    quad(ROAD_W, z, ROAD_W + 0.25, z + 1, EDGE);
  }
  if (lvl) {
    quad(-ROAD_W, lvl.length, ROAD_W, lvl.length + 0.5, "#fff6e0"); // finish line
    quad(-ROAD_W, lvl.length + 5, ROAD_W, lvl.length + 14, "#d9a56b"); // enemy camp floor
  }
}

// Collect every depth-sorted thing, then paint far to near.
function drawScene() {
  const items = [];
  const z0 = Math.floor(camZ + 1), z1 = Math.floor(camZ + VIEW_DIST);
  for (let z = z0; z <= z1; z++) {
    if ((((z * 37) % 5) + 5) % 5 !== 0) continue;
    const side = (((z * 13) % 2) + 2) % 2 === 0 ? -1 : 1;
    const off = 1.4 + ((((z * 29) % 7) + 7) % 7) * 0.5;
    items.push({ z, kind: "tree", x: side * (ROAD_W + off) });
  }
  if (lvl) {
    for (const g of lvl.gates) if (g.z > camZ + 0.5 && g.z < camZ + VIEW_DIST) items.push({ z: g.z, kind: "gate", g });
    for (const a of allies) items.push({ z: a.z, kind: "unit", x: a.x, spr: SPR_ALLY, size: 0.62 });
    if (army > 0) items.push({ z: player.z, kind: "unit", x: player.x, spr: SPR_LEADER, size: 0.95 });
    for (const f of foes) items.push({ z: f.z, kind: "unit", x: f.x, spr: SPR_ENEMY, size: 0.62 });
    items.push({ z: lvl.length + 10.5, kind: "camp" });
  }
  items.sort((a, b) => b.z - a.z);
  const now = performance.now();
  for (const it of items) {
    if (it.kind === "unit") drawUnit(it, now);
    else if (it.kind === "gate") drawGate(it.g);
    else if (it.kind === "tree") drawTree(it.x, it.z);
    else drawCamp(it.z);
  }
  for (const p of puffs) {
    const s = project(p.x, 0.3, p.z);
    if (!s) continue;
    ctx.globalAlpha = 1 - p.t / 0.45;
    ctx.fillStyle = p.enemy ? "#e2d6ff" : "#fff2b0";
    ctx.beginPath(); ctx.arc(s[0], s[1], s[2] * (0.15 + p.t * 0.8), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawUnit(it, now) {
  const s = project(it.x, 0, it.z);
  if (!s) return;
  const size = it.size * s[2];
  const moving = state === "run" || state === "battle";
  const bob = moving ? Math.abs(Math.sin(now / 90 + it.x * 7 + it.z * 3)) * size * 0.06 : 0;
  ctx.drawImage(it.spr, s[0] - size / 2, s[1] - size * 0.92 - bob, size, size);
}

function drawTree(x, z) {
  const s = project(x, 0, z);
  if (!s) return;
  const r = 0.75 * s[2];
  ctx.fillStyle = "#7a5233";
  ctx.fillRect(s[0] - r * 0.12, s[1] - r * 1.1, r * 0.24, r * 1.1);
  ctx.fillStyle = "#2a7a52";
  ctx.beginPath(); ctx.arc(s[0], s[1] - r * 1.5, r * 0.75, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#3d9c69";
  ctx.beginPath(); ctx.arc(s[0] - r * 0.2, s[1] - r * 1.7, r * 0.45, 0, Math.PI * 2); ctx.fill();
}

function drawCamp(z) {
  const l = project(-ROAD_W * 0.8, 0, z), rr = project(ROAD_W * 0.8, 0, z);
  if (!l || !rr) return;
  const s = l[2], w = rr[0] - l[0], h = 1.8 * s, mx = l[0] + w / 2;
  ctx.fillStyle = "#5a3f8f";
  ctx.beginPath(); ctx.moveTo(l[0], l[1]); ctx.lineTo(mx, l[1] - h); ctx.lineTo(rr[0], rr[1]); ctx.fill();
  ctx.fillStyle = "#2b2f45";
  ctx.beginPath(); ctx.moveTo(l[0] + w * 0.4, l[1]); ctx.lineTo(mx, l[1] - h * 0.5); ctx.lineTo(l[0] + w * 0.6, l[1]); ctx.fill();
  ctx.fillStyle = "#6b4a2b"; ctx.fillRect(mx - s * 0.03, l[1] - h - s * 0.9, s * 0.06, s * 0.9);
  ctx.fillStyle = foeCount > 0 ? "#a98bf0" : "#ffd54a";
  ctx.beginPath(); ctx.moveTo(mx, l[1] - h - s * 0.9); ctx.lineTo(mx + s * 0.6, l[1] - h - s * 0.7); ctx.lineTo(mx, l[1] - h - s * 0.5); ctx.fill();
}

function drawGate(g) {
  for (let side = 0; side < 2; side++) {
    const op = g.ops[side];
    const x0 = side === 0 ? -ROAD_W + 0.08 : 0.08, x1 = side === 0 ? -0.08 : ROAD_W - 0.08;
    const bl = project(x0, 0.35, g.z), tr = project(x1, 1.45, g.z);
    if (!bl || !tr) continue;
    const used = g.used >= 0, chosen = g.used === side;
    const w = tr[0] - bl[0], h = bl[1] - tr[1];
    ctx.globalAlpha = used && !chosen ? 0.25 : chosen ? Math.max(0.15, g.flash * 2) : 0.82;
    ctx.fillStyle = opGood(op) ? "#3d8fe0" : "#e0574a";
    roundRect(bl[0], tr[1], w, h, Math.min(w, h) * 0.18);
    ctx.globalAlpha = used && !chosen ? 0.3 : chosen ? Math.max(0.15, g.flash * 2) : 1;
    ctx.fillStyle = "#fff";
    ctx.font = `900 ${Math.round(h * 0.55)}px ${FONT}`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(opLabel(op), bl[0] + w / 2, tr[1] + h / 2 + h * 0.03);
    ctx.globalAlpha = 1;
  }
  for (const x of [-ROAD_W, 0, ROAD_W]) {
    const b = project(x, 0, g.z), t = project(x, 1.6, g.z);
    if (!b || !t) continue;
    const pw = Math.max(2, 0.14 * b[2]);
    ctx.fillStyle = "#8a5a32";
    ctx.fillRect(b[0] - pw / 2, t[1], pw, b[1] - t[1]);
    ctx.fillStyle = "#ffd54a";
    ctx.beginPath(); ctx.arc(b[0], t[1], pw * 0.8, 0, Math.PI * 2); ctx.fill();
  }
}

function countBadge(x, z, n, enemy) {
  const s = project(x, 1.5, z);
  if (!s || n <= 0) return;
  const fs = Math.max(14, Math.min(30, s[2] * 0.42));
  ctx.font = `900 ${fs}px ${FONT}`;
  const text = String(n);
  const w = ctx.measureText(text).width + fs * 0.9;
  ctx.fillStyle = enemy ? "#4b3787" : "#b4572c";
  roundRect(s[0] - w / 2, s[1] - fs * 0.7, w, fs * 1.4, fs * 0.7);
  ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, s[0], s[1] + fs * 0.04);
}

function drawOverlay() {
  if (!lvl || state === "menu") return;
  if (army > 0) countBadge(player.x, player.z + 0.4, army, false);
  if (foes.length) countBadge(0, foes[0].z, foeCount, true);
  for (const p of popups) {
    const s = project(p.x, 1.9 + p.t * 1.2, p.z);
    if (!s) continue;
    ctx.globalAlpha = Math.max(0, 1 - p.t / 1.2);
    ctx.font = `900 ${Math.round(Math.min(44, s[2] * 0.7))}px ${FONT}`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineWidth = 5; ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.strokeText(p.text, s[0], s[1]);
    ctx.fillStyle = p.good ? "#bfe6ff" : "#ffc2bb";
    ctx.fillText(p.text, s[0], s[1]);
    ctx.globalAlpha = 1;
  }
  if (state === "run" || state === "battle") {
    const bw = Math.min(200, W * 0.45), bx = (W - bw) / 2, by = hudTop + 13;
    ctx.fillStyle = "rgba(20,40,32,0.45)"; roundRect(bx, by, bw, 9, 4.5);
    ctx.fillStyle = "#ffd54a"; roundRect(bx, by, Math.max(9, bw * Math.min(1, player.z / lvl.length)), 9, 4.5);
  }
}

// ---------- screens ----------
const $ = (id) => document.getElementById(id);
const hud = $("hud");
let hudTop = 10;
function showScreen(id) {
  for (const s of ["menu", "result"]) $(s).classList.toggle("hidden", s !== id);
  hud.classList.toggle("hidden", id === "menu");
  hudTop = hud.getBoundingClientRect().top || 10;
  refreshUi();
}
function refreshUi() {
  $("hud-level").textContent = `Level ${lvl && state !== "result" ? lvl.level : save.level}`;
  $("hud-coins").textContent = save.coins;
  $("menu-level").textContent = `Level ${save.level}`;
  $("menu-coins").textContent = save.coins;
  $("up-start-desc").textContent = `Start with ${startArmy() + 3} (now ${startArmy()})`;
  $("up-start-cost").textContent = startCost();
  $("up-mult-desc").textContent = `Coins ×${(coinMult() + 0.25).toFixed(2)} (now ×${coinMult().toFixed(2)})`;
  $("up-mult-cost").textContent = multCost();
  $("up-start").disabled = save.coins < startCost();
  $("up-mult").disabled = save.coins < multCost();
}
function showResult() {
  const r = lastResult;
  $("result-title").textContent = r.win ? "Victory!" : "Defeated";
  $("result-text").textContent = r.win
    ? `${r.left} pebble${r.left === 1 ? "" : "s"} survived the clash.`
    : `Your legion fell. Try another path on level ${save.level}.`;
  $("result-coins").textContent = `+${r.coins} coins`;
  $("btn-next").textContent = r.win ? `Play level ${save.level}` : "Retry";
  showScreen("result");
}
$("btn-play").addEventListener("click", startLevel);
$("btn-next").addEventListener("click", startLevel);
$("up-start").addEventListener("click", () => {
  if (save.coins < startCost()) return;
  save.coins -= startCost(); save.upStart += 1; persist(); refreshUi();
});
$("up-mult").addEventListener("click", () => {
  if (save.coins < multCost()) return;
  save.coins -= multCost(); save.upMult += 1; persist(); refreshUi();
});

// ---------- loop ----------
let last = performance.now();
let fps = 60;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  fps += (1 / Math.max(dt, 0.001) - fps) * 0.05;
  update(dt);
  drawWorld();
  drawScene();
  drawOverlay();
  requestAnimationFrame(frame);
}
showScreen("menu");
requestAnimationFrame(frame);

// Read-only hooks for automated tests.
window.__pebble = {
  get state() { return state; },
  get army() { return army; },
  get foes() { return foeCount; },
  get player() { return { ...player }; },
  get level() { return lvl; },
  get fps() { return fps; },
  save,
  makeLevel,
};
