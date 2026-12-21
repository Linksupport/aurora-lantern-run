// world.js — terrain/course data + 3D->2D projection helpers.
// Deterministic, seeded. Exports: WORLD, height, groundType, fjordX,
// fjordWidth, hash2, mulberry32, RINGS, RUNWAY, VILLAGE, START,
// toCamera, project.

export const WORLD = {
  xMin: -1400, xMax: 1400, zMin: -200, zMax: 6200,
  water: 0, snowLine: 150, ringCount: 10,
  near: 4, fov: Math.PI / 3,
};

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(ix, iz) {
  let n = ix * 374761393 + iz * 668265263;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// Smooth value noise in [0,1], deterministic.
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

function fbm(x, z) {
  let v = 0, amp = 0.5, f = 1;
  for (let i = 0; i < 4; i++) {
    v += vnoise(x * f, z * f) * amp;
    amp *= 0.5; f *= 2.1;
  }
  return v;
}

// Fjord centerline: winding northward (z increases = forward).
export function fjordX(z) {
  return Math.sin(z * 0.0011) * 520 + Math.sin(z * 0.00042 + 1.7) * 340;
}

export function fjordWidth(z) {
  return 165 + Math.sin(z * 0.0007 + 0.5) * 40;
}

function landHeight(x, z) {
  const ridge = fbm(x * 0.0012 + 13.7, z * 0.0012 + 7.3);
  let h = 6 + ridge * 70;
  // Snowy mountain ridges flaring at the sides.
  h += Math.abs(Math.sin(x * 0.0023 + z * 0.0008)) * 45;
  h += Math.sin(x * 0.0016 + z * 0.0011) * 22;
  // Raise toward fjord banks for a valley look.
  const d = Math.abs(x - fjordX(z));
  const w = fjordWidth(z);
  if (d > w * 0.5) h += Math.min(35, (d - w * 0.5) * 0.35);
  return h;
}

export function height(x, z) {
  if (isWater(x, z)) return WORLD.water;
  let h = Math.max(0, landHeight(x, z));
  const rxf = fjordX(5400);
  if (z > 5200 && z < 6100 && Math.abs(x - rxf) < 170) {
    const dr = Math.abs(x - rxf);
    const d = Math.max(dr, Math.abs(z - 5400));
    const f = d <= 90 ? 1 : C(1 - (d - 90) / 80, 0, 1);
    h = h + (2 - h) * f;
  }
  const vx = fjordX(5100) - 130;
  const dx = x - vx, dz = z - 4980, dv = Math.sqrt(dx * dx + dz * dz);
  if (dv < 220) {
    const f = dv <= 90 ? 1 : C(1 - (dv - 90) / 130, 0, 1);
    h = h + (6 - h) * f;
  }
  return h;
}

function C(v, a, b) { return v < a ? a : v > b ? b : v; }

export function isWater(x, z) {
  return Math.abs(x - fjordX(z)) < fjordWidth(z) * 0.5;
}

// Type for palette/rendering: 'water','snow','pine','rock','ground'.
export function groundType(x, z) {
  if (isWater(x, z)) return 'water';
  const h = height(x, z);
  if (h > 78) return 'snow';
  if (h > 48) return 'rock';
  if (h > 24) return 'pine';
  return 'ground';
}

// Course: 10 rings along the fjord, descending to the runway.
export const RINGS = [];
{
  for (let i = 0; i < WORLD.ringCount; i++) {
    const z = 400 + i * 500;
    const x = fjordX(z);
    const y = 330 - i * 29;
    RINGS.push({ x, y, z, r: 30 + (i % 3) * 7, hit: false });
  }
}

export const RUNWAY = (() => {
  const z = 5400;
  return { x: fjordX(z), z, length: 520, width: 64, heading: 0, type: 'runway' };
})();

export const VILLAGE = { x: fjordX(5100) - 130, z: 4980 };

export const START = { x: fjordX(0), y: 300, z: 0, yaw: 0 };

// Camera-space transform (yaw/pitch/roll in radians; y up, +z forward).
export function toCamera(p, cam) {
  const dx = p.x - cam.x, dy = p.y - cam.y, dz = p.z - cam.z;
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
  let x = dx * cy - dz * sy, z = dx * sy + dz * cy;
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  let y = dy * cp - z * sp; z = dy * sp + z * cp;
  const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
  const x2 = x * cr - y * sr, y2 = x * sr + y * cr;
  return [x2, y2, z];
}

// Project a world point to screen. Returns {x,y,z,scale} or null if behind.
export function project(p, cam, w, h) {
  const [cx, cy, cz] = toCamera(p, cam);
  if (cz < WORLD.near) return null;
  const focal = (h / 2) / Math.tan(cam.fov * 0.5 || WORLD.fov * 0.5);
  const s = focal / cz;
  return { x: w / 2 + cx * s, y: h / 2 - cy * s, z: cz, scale: s };
}
