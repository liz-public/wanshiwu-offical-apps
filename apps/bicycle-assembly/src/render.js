// 自研 3D 渲染：透视投影 + 背面剔除 + 画家算法 + 面片明暗
export class Scene {
  constructor(partDefs, focal) {
    const pos = [], idx = [], col = [], colors = [];
    const parts = [];
    let vOff = 0, fOff = 0;
    for (const def of partDefs) {
      const B = def.build();
      const map = B.colors.map((c) => {
        for (let k = 0; k < colors.length; k++) {
          const o = colors[k];
          if (Math.abs(o[0] - c[0]) < 1e-4 && Math.abs(o[1] - c[1]) < 1e-4 && Math.abs(o[2] - c[2]) < 1e-4) return k;
        }
        colors.push(c);
        return colors.length - 1;
      });
      for (let i = 0; i < B.pos.length; i++) pos.push(B.pos[i]);
      for (let i = 0; i < B.idx.length; i++) idx.push(B.idx[i] + vOff);
      for (let i = 0; i < B.col.length; i++) col.push(map[B.col[i]]);
      parts.push({
        def,
        vStart: vOff,
        vCount: B.pos.length / 3,
        fStart: fOff,
        fCount: B.col.length,
        offset: [0, 0, 0],
        appear: 0,
        installed: false
      });
      vOff += B.pos.length / 3;
      fOff += B.col.length;
    }

    this.parts = parts;
    this.pos = new Float32Array(pos);
    this.idx = new Int32Array(idx);
    this.col = new Int16Array(col);
    this.nVerts = this.pos.length / 3;
    this.nFaces = this.col.length;

    this.colorRGB = new Float32Array(colors.length * 3);
    colors.forEach((c, i) => { this.colorRGB[i * 3] = c[0]; this.colorRGB[i * 3 + 1] = c[1]; this.colorRGB[i * 3 + 2] = c[2]; });

    this.world = new Float32Array(this.nVerts * 3);
    this.sx = new Float32Array(this.nVerts);
    this.sy = new Float32Array(this.nVerts);
    this.dep = new Float32Array(this.nVerts);
    this.ok = new Uint8Array(this.nVerts);
    this.faceDep = new Float32Array(this.nFaces);
    this.faceShade = new Uint8Array(this.nFaces);
    this.faceVis = new Uint8Array(this.nFaces);
    this.facePart = new Int16Array(this.nFaces);
    this.vertPart = new Uint8Array(this.nVerts);
    this.parts.forEach((p, pi) => {
      for (let k = p.fStart; k < p.fStart + p.fCount; k++) this.facePart[k] = pi;
      for (let v = p.vStart; v < p.vStart + p.vCount; v++) this.vertPart[v] = pi;
    });
    this.order = [];
    this.cache = new Map();
    this.focal = focal || 620;
    this.camZ = 340;
    this.center = [0, 39, 0];
    this.light = (() => {
      const v = [0.52, 0.74, 0.42];
      const l = Math.hypot(v[0], v[1], v[2]);
      return [v[0] / l, v[1] / l, v[2] / l];
    })();
  }

  // 返回某零件在屏幕上的中心点（用于拖拽命中判定）
  partScreenCenter(i, yaw, pitch, width, height) {
    const p = this.parts[i];
    const hit = p.def.hit;
    const pt = this.projectPoint(hit, yaw, pitch, width, height);
    return pt;
  }

  projectPoint(pt, yaw, pitch, width, height) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const x0 = pt[0] - this.center[0], y0 = pt[1] - this.center[1], z0 = pt[2] - this.center[2];
    const y1 = cp * y0 - sp * z0, z1 = sp * y0 + cp * z0;
    const x2 = cy * x0 + sy * z1, z2 = -sy * x0 + cy * z1;
    const d = this.camZ - z2;
    if (d < 1) return { x: width / 2, y: height / 2, ok: false };
    const s = this.focal / d;
    return { x: width / 2 + x2 * s, y: height * 0.5 - y1 * s, ok: true, d };
  }

  shadeStyle(ci, shadeLevel) {
    const key = ci * 16 + shadeLevel;
    let v = this.cache.get(key);
    if (v) return v;
    const r = this.colorRGB[ci * 3], g = this.colorRGB[ci * 3 + 1], b = this.colorRGB[ci * 3 + 2];
    const f = 0.55 + (shadeLevel / 15) * 0.62;
    const to = (v2) => Math.max(0, Math.min(255, Math.round(v2 * 255 * f)));
    v = 'rgb(' + to(r) + ',' + to(g) + ',' + to(b) + ')';
    this.cache.set(key, v);
    return v;
  }

  render(ctx, opts) {
    const { width, height, yaw, pitch } = opts;
    const nV = this.nVerts;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cx = width / 2, cyy = height * 0.5;
    const camZ = this.camZ, focal = this.focal;
    const pos = this.pos, world = this.world, sx = this.sx, syy = this.sy, dep = this.dep, ok = this.ok;
    const center = this.center;

    // 顶点变换
    const vpart = this.vertPart, parts = this.parts;
    for (let i = 0; i < nV; i++) {
      const off = parts[vpart[i]].offset;
      const ox = pos[i * 3] + off[0];
      const oy = pos[i * 3 + 1] + off[1];
      const oz = pos[i * 3 + 2] + off[2];
      const x0 = ox - center[0], y0 = oy - center[1], z0 = oz - center[2];
      const y1 = cp * y0 - sp * z0;
      const z1 = sp * y0 + cp * z0;
      const x2 = cy * x0 + sy * z1;
      const z2 = -sy * x0 + cy * z1;
      const d = camZ - z2;
      dep[i] = d;
      if (d < 30) { ok[i] = 0; continue; }
      ok[i] = 1;
      const s = focal / d;
      world[i * 3] = x2;
      world[i * 3 + 1] = y1;
      world[i * 3 + 2] = z2;
      sx[i] = cx + x2 * s;
      syy[i] = cyy - y1 * s;
    }

    const idx = this.idx, col = this.col, faceDep = this.faceDep, faceShade = this.faceShade, faceVis = this.faceVis;
    const L = this.light;
    const nF = this.nFaces;
    for (let f = 0; f < nF; f++) {
      const i0 = idx[f * 3], i1 = idx[f * 3 + 1], i2 = idx[f * 3 + 2];
      if (!ok[i0] || !ok[i1] || !ok[i2]) { faceVis[f] = 0; continue; }
      const ax = world[i0 * 3], ay = world[i0 * 3 + 1], az = world[i0 * 3 + 2];
      const ux = world[i1 * 3] - ax, uy = world[i1 * 3 + 1] - ay, uz = world[i1 * 3 + 2] - az;
      const vx = world[i2 * 3] - ax, vy = world[i2 * 3 + 1] - ay, vz = world[i2 * 3 + 2] - az;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      const mx = (ax + world[i1 * 3] + world[i2 * 3]) / 3;
      const my = (ay + world[i1 * 3 + 1] + world[i2 * 3 + 1]) / 3;
      const mz = (az + world[i1 * 3 + 2] + world[i2 * 3 + 2]) / 3;
      // 视线：面中心指向相机 (0,0,camZ)
      const wx = -mx, wy = -my, wz = camZ - mz;
      if (nx * wx + ny * wy + nz * wz <= 0) { faceVis[f] = 0; continue; }
      faceVis[f] = 1;
      faceDep[f] = camZ - mz;
      let nd = nx * L[0] + ny * L[1] + nz * L[2];
      if (nd < 0) nd = 0;
      const wl = Math.hypot(wx, wy, wz) || 1;
      const facing = (nx * wx + ny * wy + nz * wz) / wl;
      const rim = 0.66 + 0.34 * facing;
      const sh = Math.round((0.30 + 0.84 * nd) * rim * 15);
      faceShade[f] = sh > 15 ? 15 : (sh < 0 ? 0 : sh);
    }

    // 分零件绘制：已装实体（按深度排序），未装轮廓
    const order = this.order;
    order.length = 0;
    const drawSolid = [];
    for (let f = 0; f < nF; f++) {
      if (!faceVis[f]) continue;
      const p = this.parts[this.facePart[f]];
      if (p.appear > 0.02) drawSolid.push(f);
    }
    drawSolid.sort((a, b) => faceDep[b] - faceDep[a]);

    ctx.lineJoin = 'round';
    for (let k = 0; k < drawSolid.length; k++) {
      const f = drawSolid[k];
      const part = this.parts[this.facePart[f]];
      const a = part.appear;
      const i0 = idx[f * 3], i1 = idx[f * 3 + 1], i2 = idx[f * 3 + 2];
      if (ctx.globalAlpha !== a) ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.moveTo(sx[i0], syy[i0]);
      ctx.lineTo(sx[i1], syy[i1]);
      ctx.lineTo(sx[i2], syy[i2]);
      ctx.closePath();
      const style = this.shadeStyle(col[f], faceShade[f]);
      ctx.fillStyle = style;
      ctx.fill();
      ctx.strokeStyle = style;
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 未安装零件：幽灵轮廓
    const ghostColor = opts.ghostColor || '#C85535';
    const activePart = opts.activePart === undefined ? -1 : opts.activePart;
    for (let pi = 0; pi < this.parts.length; pi++) {
      const p = this.parts[pi];
      if (p.appear > 0.02) continue;
      const isActive = pi === activePart;
      ctx.strokeStyle = ghostColor;
      ctx.globalAlpha = isActive ? 0.78 : 0.22;
      ctx.lineWidth = isActive ? 2 : 1.15;
      ctx.beginPath();
      for (let f = p.fStart; f < p.fStart + p.fCount; f++) {
        if (!faceVis[f]) continue;
        const i0 = idx[f * 3], i1 = idx[f * 3 + 1], i2 = idx[f * 3 + 2];
        ctx.moveTo(sx[i0], syy[i0]);
        ctx.lineTo(sx[i1], syy[i1]);
        ctx.lineTo(sx[i2], syy[i2]);
        ctx.closePath();
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

}
