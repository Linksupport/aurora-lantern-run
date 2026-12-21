// game.js — entry module: state, flight model, input, shot modes, loop.
import audio from './audio.js';
import { WORLD, RINGS, RUNWAY, START, height, isWater, fjordX } from './world.js';
import { draw } from './render.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const angNorm = (a) => { a = a % (Math.PI * 2); return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };

const cv = $('c'), ctx = cv.getContext('2d');
let W = 1280, H = 800;
function resize() { W = cv.width = window.innerWidth; H = cv.height = window.innerHeight; }
window.addEventListener('resize', resize); resize();

const q = new URLSearchParams(location.search).get('shot');
const SHOT = q && ['title', 'play', 'land', 'win'].includes(q) ? q : null;

const S = {
  mode: SHOT === 'title' ? 'title' : (SHOT === 'win' ? 'win' : 'play'),
  frozen: !!SHOT, t: 0, time: 0, score: 0, ringsHit: 0, ringIdx: 0, best: 0,
  stall: false, crashReason: '', landed: false,
  plane: { x: START.x, y: START.y, z: START.z, yaw: 0, pitch: 0, roll: 0, speed: 30, throttle: 0.5 },
  cam: { x: START.x, y: START.y + 5, z: START.z, yaw: 0, pitch: 0, roll: 0, fov: WORLD.fov },
  inp: { pitch: 0, bank: 0, throttle: 0.5 },
  heading: 0, alt: 300, spd: 30, vSpeed: 0, dir: 0, dist: 0,
};

try { S.best = parseFloat(localStorage.getItem('arl_best')) || 0; } catch (e) {}

// ---------- shot placement (deterministic) ----------
function placeShot() {
  const p = S.plane, c = S.cam;
  if (SHOT === 'play') {
    p.x = fjordX(1600) - 15; p.z = 1520; p.y = 145;
    p.yaw = 0.08; p.pitch = -0.04; p.roll = -0.38; p.speed = 48; p.throttle = 0.7;
    S.ringIdx = 3; for (let i = 0; i < 3; i++) RINGS[i].hit = true; S.ringsHit = 3;
  } else if (SHOT === 'land') {
    p.x = RUNWAY.x + 4; p.z = 4820; p.y = 58;
    p.yaw = 0; p.pitch = -0.08; p.roll = 0.05; p.speed = 29; p.throttle = 0.28;
    S.ringIdx = 9; for (let i = 0; i < 9; i++) RINGS[i].hit = true; S.ringsHit = 9;
  } else if (SHOT === 'win') {
    p.x = RUNWAY.x; p.z = 5400; p.y = 3; p.speed = 0; S.landed = true;
    S.ringsHit = 10; for (const r of RINGS) r.hit = true; S.time = 214.6; S.score = 1180;
  }
  c.yaw = p.yaw; c.pitch = p.pitch; c.roll = 0;
}
if (SHOT) placeShot();

// ---------- chase camera ----------
function updateCam() {
  const p = S.plane, c = S.cam;
  const back = 15, up = 6;
  c.x = p.x - Math.sin(p.yaw) * back;
  c.z = p.z - Math.cos(p.yaw) * back;
  c.y = p.y + up;
  c.yaw = p.yaw; c.pitch = p.pitch; c.roll = 0;
}

// ---------- flight model ----------
function step(dt) {
  if (S.frozen || S.mode !== 'play' || S.landed) return;
  const p = S.plane, i = S.inp;
  const target = 16 + i.throttle * 56;
  p.speed += (target - p.speed) * Math.min(1, dt * 1.6);
  const pT = i.pitch * 0.5, rT = i.bank * 1.05;
  p.pitch += (pT - p.pitch) * Math.min(1, dt * 3);
  p.roll += (rT - p.roll) * Math.min(1, dt * 4);
  S.stall = p.speed < 21 && p.pitch > 0.16;
  if (S.stall) p.pitch -= dt * 1.1;
  p.yaw += p.roll * (p.speed / 72) * 0.95 * dt;
  const hspd = p.speed * Math.cos(p.pitch), vspd = p.speed * Math.sin(p.pitch);
  p.x += Math.sin(p.yaw) * hspd * dt;
  p.z += Math.cos(p.yaw) * hspd * dt;
  p.y += vspd * dt;
  if (p.y < 2) p.y = 2;

  // ring pass
  const ring = RINGS[S.ringIdx];
  if (ring) {
    const dx = ring.x - p.x, dy = ring.y - p.y, dz = ring.z - p.z;
    if (Math.abs(dz) < 12 && dx * dx + dy * dy < ring.r * ring.r * 1.3) {
      ring.hit = true; S.ringsHit++; S.ringIdx++;
      S.score += 100 + Math.max(0, Math.round(60 - S.time * 0.1));
      audio.chime();
    }
  }

  // collision
  const g = height(p.x, p.z);
  if (p.y <= g + 0.2) {
    const onRw = Math.abs(p.x - RUNWAY.x) < RUNWAY.width / 2 + 6 &&
      p.z > RUNWAY.z - 20 && p.z < RUNWAY.z + RUNWAY.length + 20;
    if (onRw && p.speed < 34 && Math.abs(p.pitch) < 0.18 && Math.abs(p.roll) < 0.4) {
      land();
    } else {
      crash(isWater(p.x, p.z) ? 'Splashed down in the fjord' :
        (p.speed > 40 ? 'Hit the ground too fast' : 'Stalled into the terrain'));
    }
  }
  if (S.mode === 'play') S.time += dt;
}

function land() {
  S.landed = true; S.mode = 'win'; S.plane.speed = 0;
  S.score += 250 + Math.max(0, Math.round(300 - S.time * 0.6));
  audio.thump(); audio.fanfare();
  if (S.time < S.best || !S.best) { S.best = S.time; try { localStorage.setItem('arl_best', String(S.time)); } catch (e) {} }
  showWin();
}

function crash(reason) {
  S.mode = 'crash'; S.crashReason = reason; audio.crash();
  $('panelReason').textContent = reason;
  $('panelTitle').textContent = 'CRASHED';
  $('panelBtn').textContent = 'Retry';
  $('panel').classList.remove('hidden');
}

function showWin() {
  const t = S.time.toFixed(1);
  let grade = 'C'; if (S.ringsHit === 10 && S.time < 240) grade = 'B';
  if (S.ringsHit === 10 && S.time < 195) grade = 'A';
  if (S.ringsHit === 10 && S.time < 160) grade = 'S';
  $('panelTitle').textContent = 'LANDED!';
  $('panelBody').innerHTML = `Time <b>${t}s</b> &middot; Rings <b>${S.ringsHit}/10</b> &middot; Score <b>${S.score}</b> &middot; Grade <b class="grade">${grade}</b>`;
  $('panelBtn').textContent = 'Fly Again';
  $('panel').classList.remove('hidden');
}

// ---------- HUD ----------
function updateHUD() {
  const p = S.plane;
  S.heading = ((p.yaw * 180 / Math.PI) % 360 + 360) % 360;
  const card = 'N NE E SE S SW W NW'.split(' ')[Math.round(S.heading / 45) % 8];
  $('alt').textContent = Math.round(p.y).toString().padStart(4, '0');
  $('spd').textContent = Math.round(p.speed);
  $('vs').textContent = (Math.sin(p.pitch) * p.speed).toFixed(1);
  $('hdg').textContent = Math.round(S.heading).toString().padStart(3, '0') + ' ' + card;
  $('thrFill').style.height = Math.round(p.throttle * 100) + '%';
  $('rings').textContent = S.ringsHit + '/10';
  $('score').textContent = S.score;
  $('time').textContent = S.time.toFixed(1);
  const ring = RINGS[S.ringIdx];
  if (ring) {
    const dx = ring.x - p.x, dz = ring.z - p.z, dy = ring.y - p.y;
    S.dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    S.dir = angNorm(Math.atan2(dx, dz) - p.yaw);
    $('dir').style.transform = 'rotate(' + (-S.dir * 180 / Math.PI) + 'deg)';
    $('dist').textContent = Math.round(S.dist) + 'm';
    $('dirWrap').classList.remove('hidden');
  } else {
    $('dirWrap').classList.add('hidden');
    $('dist').textContent = 'RUNWAY AHEAD';
  }
}

// ---------- input ----------
function bindInput() {
  const keys = {};
  addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
    if (e.code === 'KeyM') { audio.init(); S.muted = audio.toggleMute(); }
    if (e.code === 'KeyR') restart();
  });
  addEventListener('keyup', (e) => keys[e.code] = false);
  S.keys = keys;

  let dragging = false, lx = 0, ly = 0;
  cv.addEventListener('mousedown', (e) => { dragging = true; lx = e.clientX; ly = e.clientY; });
  addEventListener('mouseup', () => dragging = false);
  addEventListener('mousemove', (e) => {
    if (!dragging) return;
    S.inp.bank = clamp((e.clientX - lx) / 120, -1, 1);
    S.inp.pitch = clamp((ly - e.clientY) / 120, -1, 1);
  });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); S.inp.throttle = clamp(S.inp.throttle - e.deltaY * 0.001, 0, 1); }, { passive: false });

  $('panelBtn').addEventListener('click', () => { audio.init(); restart(); });
  $('muteBtn').addEventListener('click', () => { audio.init(); S.muted = audio.toggleMute(); });
}

function readKeys() {
  const k = S.keys, i = S.inp;
  i.pitch = (k.ArrowUp ? -1 : 0) + (k.ArrowDown ? 1 : 0);
  i.bank = (k.ArrowLeft ? -1 : 0) + (k.ArrowRight ? 1 : 0) + (k.KeyA ? -1 : 0) + (k.KeyD ? 1 : 0);
  i.bank = clamp(i.bank, -1, 1);
  let th = (k.KeyW || k.ShiftLeft || k.ShiftRight) ? 1 : (k.KeyS || k.ControlLeft || k.ControlRight) ? -1 : 0;
  if (th) i.throttle = clamp(i.throttle + th * 0.6 * (1 / 60), 0, 1);
  S.plane.throttle = i.throttle;
}

// ---------- flow ----------
function start() {
  $('panel').classList.add('hidden');
  S.mode = 'play'; S.plane.speed = 30;
  audio.init(); audio.resume();
}
function restart() {
  S.mode = 'play'; S.time = 0; S.score = 0; S.ringsHit = 0; S.ringIdx = 0; S.landed = false;
  S.plane.x = START.x; S.plane.y = START.y; S.plane.z = START.z;
  S.plane.yaw = 0; S.plane.pitch = 0; S.plane.roll = 0; S.plane.speed = 30; S.inp.throttle = 0.5;
  for (const r of RINGS) r.hit = false;
  $('panel').classList.add('hidden');
  if (SHOT) { placeShot(); S.mode = SHOT === 'win' ? 'win' : 'play'; }
  audio.init(); audio.resume();
}
function togglePause() {
  if (S.mode !== 'play') return;
  S.paused = !S.paused;
  $('pauseTag').classList.toggle('hidden', !S.paused);
}

// ---------- title ----------
function showTitle() {
  $('panelTitle').textContent = 'AURORA LANTERN RUN';
  $('panelBody').innerHTML = 'Fly the fjord &middot; thread 10 lantern rings &middot; land on the runway.<br>' +
    '<b>W/S</b> throttle &middot; <b>&uarr;&darr;</b> pitch &middot; <b>&larr;&rarr;</b> bank &middot; <b>drag</b> steer &middot; <b>wheel</b> throttle<br>' +
    '<b>P</b> pause &middot; <b>M</b> mute &middot; <b>R</b> restart<br>Best time: ' + (S.best ? S.best.toFixed(1) + 's' : '&mdash;');
  $('panelBtn').textContent = 'Start';
  $('panel').classList.remove('hidden');
}

// ---------- loop ----------
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!S.frozen) readKeys();
  if (!S.paused) { step(dt); updateCam(); }
  draw(ctx, S, W, H);
  if (!S.frozen && !S.paused) {
    updateHUD();
    audio.setThrottle(S.plane.throttle);
    audio.setWind(S.plane.speed);
  }
  requestAnimationFrame(loop);
}

bindInput();
if (SHOT === 'win') showWin();
else if (SHOT === 'play' || SHOT === 'land') $('panel').classList.add('hidden');
else showTitle();
updateHUD();
requestAnimationFrame(loop);
