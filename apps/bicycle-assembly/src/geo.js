// 轻量 3D 几何构造：圆柱、环面、盒体，所有面自动朝外定向
const TAU = Math.PI * 2;
const EPS = 1e-6;

export function vsub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
export function vlen(a) { return Math.hypot(a[0], a[1], a[2]); }
export function vnorm(a) {
  const l = vlen(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
export function vcross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export class Builder {
  constructor() {
    this.pos = [];   // 平铺顶点坐标
    this.idx = [];   // 三角形索引
    this.col = [];   // 每三角形颜色索引
    this.colors = [];
  }

  color(c) {
    for (let i = 0; i < this.colors.length; i++) {
      const o = this.colors[i];
      if (Math.abs(o[0] - c[0]) < 1e-4 && Math.abs(o[1] - c[1]) < 1e-4 && Math.abs(o[2] - c[2]) < 1e-4) return i;
    }
    this.colors.push(c);
    return this.colors.length - 1;
  }

  vert(x, y, z) {
    this.pos.push(x, y, z);
    return this.pos.length / 3 - 1;
  }

  // ref 为参考点：三角形法线若背向参考点则翻转，保证朝外
  tri(a, b, c, ci, ref) {
    const p = this.pos;
    const ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2];
    const bx = p[b * 3], by = p[b * 3 + 1], bz = p[b * 3 + 2];
    const cx = p[c * 3], cy = p[c * 3 + 1], cz = p[c * 3 + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const mx = (ax + bx + cx) / 3, my = (ay + by + cy) / 3, mz = (az + bz + cz) / 3;
    const dx = mx - ref[0], dy = my - ref[1], dz = mz - ref[2];
    if (nx * dx + ny * dy + nz * dz < 0) {
      const t = b; b = c; c = t;
    }
    this.idx.push(a, b, c);
    this.col.push(ci);
  }

  quad(a, b, c, d, ci, ref) {
    this.tri(a, b, c, ci, ref);
    this.tri(a, c, d, ci, ref);
  }

  get faceCount() { return this.idx.length / 3; }
}

// 沿 p0→p1 的圆柱
export function cyl(B, p0, p1, r, seg, ci, caps, capCi) {
  const c = B.color(ci);
  const axis = vnorm(vsub(p1, p0));
  const ref = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = vnorm(vcross(axis, ref));
  const w = vcross(axis, u);
  const r0 = [], r1 = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * TAU, c = Math.cos(a), s = Math.sin(a);
    const ox = u[0] * c * r + w[0] * s * r;
    const oy = u[1] * c * r + w[1] * s * r;
    const oz = u[2] * c * r + w[2] * s * r;
    r0.push(B.vert(p0[0] + ox, p0[1] + oy, p0[2] + oz));
    r1.push(B.vert(p1[0] + ox, p1[1] + oy, p1[2] + oz));
  }
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg;
    B.quad(r0[i], r1[i], r1[j], r0[j], c, p0);
  }
  if (caps) {
    const cc = capCi === undefined ? c : B.color(capCi);
    const c0 = B.vert(p0[0], p0[1], p0[2]);
    const c1 = B.vert(p1[0], p1[1], p1[2]);
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      B.tri(c0, r0[i], r0[j], cc, p1);
      B.tri(c1, r1[i], r1[j], cc, p0);
    }
  }
}

// 绕 z 轴的环面（车轮用），center 为圆心
export function torusZ(B, center, R, r, segU, segV, ci) {
  const c = B.color(ci);
  const grid = [];
  for (let i = 0; i < segU; i++) {
    const u = (i / segU) * TAU, cu = Math.cos(u), su = Math.sin(u);
    const ring = [];
    for (let j = 0; j < segV; j++) {
      const v = (j / segV) * TAU, cv = Math.cos(v), sv = Math.sin(v);
      const rr = R + r * cv;
      ring.push(B.vert(center[0] + rr * cu, center[1] + rr * su, center[2] + r * sv));
    }
    grid.push(ring);
  }
  for (let i = 0; i < segU; i++) {
    const i2 = (i + 1) % segU;
    for (let j = 0; j < segV; j++) {
      const j2 = (j + 1) % segV;
      const u = ((i + 0.5) / segU) * TAU;
      const refc = [center[0] + R * Math.cos(u), center[1] + R * Math.sin(u), center[2]];
      B.quad(grid[i][j], grid[i][j2], grid[i2][j2], grid[i2][j], c, refc);
    }
  }
}

// 轴对齐盒体
export function box(B, x0, x1, y0, y1, z0, z1, ci, topCi) {
  const c = B.color(ci);
  const ct = topCi ? B.color(topCi) : c;
  const ref = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
  const P = [
    B.vert(x0, y0, z0), B.vert(x0, y0, z1), B.vert(x0, y1, z1), B.vert(x0, y1, z0),
    B.vert(x1, y0, z0), B.vert(x1, y0, z1), B.vert(x1, y1, z1), B.vert(x1, y1, z0)
  ];
  B.quad(P[0], P[1], P[2], P[3], c, ref);
  B.quad(P[4], P[5], P[6], P[7], c, ref);
  B.quad(P[0], P[1], P[5], P[4], c, ref);
  B.quad(P[3], P[2], P[6], P[7], ct, ref);
  B.quad(P[0], P[3], P[7], P[4], c, ref);
  B.quad(P[1], P[2], P[6], P[5], c, ref);
}

// 任意 8 角点盒体（做鞍座等锥形体）
// 角点顺序与 box 内部一致
export function poly8(B, pts, ci) {
  const c = B.color(ci);
  const ref = [0, 0, 0];
  for (const p of pts) { ref[0] += p[0] / 8; ref[1] += p[1] / 8; ref[2] += p[2] / 8; }
  const P = pts.map((p) => B.vert(p[0], p[1], p[2]));
  B.quad(P[0], P[1], P[2], P[3], c, ref);
  B.quad(P[4], P[5], P[6], P[7], c, ref);
  B.quad(P[0], P[1], P[5], P[4], c, ref);
  B.quad(P[3], P[2], P[6], P[7], c, ref);
  B.quad(P[0], P[3], P[7], P[4], c, ref);
  B.quad(P[1], P[2], P[6], P[5], c, ref);
}

export { TAU, EPS };

// 带齿的圆盘（沿 z 轴），用于牙盘/飞轮
export function starDiskZ(B, center, rOut, rIn, teeth, z0, z1, ci) {
  const c = B.color(ci);
  const n = teeth * 2;
  const front = [], back = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const r = i % 2 === 0 ? rOut : rIn;
    const x = center[0] + r * Math.cos(a);
    const y = center[1] + r * Math.sin(a);
    front.push(B.vert(x, y, z1));
    back.push(B.vert(x, y, z0));
  }
  const fc = B.vert(center[0], center[1], z1);
  const bc = B.vert(center[0], center[1], z0);
  const midRef = [center[0], center[1], (z0 + z1) / 2];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    B.tri(fc, front[i], front[j], c, [center[0], center[1], z0]);
    B.tri(bc, back[i], back[j], c, [center[0], center[1], z1]);
    B.quad(back[i], back[j], front[j], front[i], c, midRef);
  }
}

// 沿圆弧的管段，用于链条包住齿轮
export function arcTube(B, center, radius, z0, z1, a0, a1, seg, r, ci) {
  let prev = null;
  for (let i = 0; i <= seg; i++) {
    const k = i / seg;
    const a = a0 + (a1 - a0) * k;
    const p = [center[0] + radius * Math.cos(a), center[1] + radius * Math.sin(a), z0 + (z1 - z0) * k];
    if (prev) cyl(B, prev, p, r, 4, ci);
    prev = p;
  }
}
