// 自行车模型：拆成 6 个大零件，每个零件独立可安装
import { Builder, cyl, torusZ, box, poly8, starDiskZ, arcTube } from './geo.js';

// 关键点（单位约为厘米，x 向前为车头，y 向上，z 为侧向）
export const P = {
  rear: [-52, 34, 0],
  front: [54, 34, 0],
  bb: [-8, 26, 0],
  seatTop: [-31, 71, 0],
  headTop: [45, 71, 0],
  headBot: [49, 57, 0]
};

const C = {
  frame: [0.80, 0.33, 0.20],
  frameDeep: [0.63, 0.24, 0.15],
  tire: [0.14, 0.14, 0.16],
  rim: [0.84, 0.82, 0.78],
  spoke: [0.72, 0.70, 0.66],
  hub: [0.58, 0.56, 0.53],
  saddle: [0.24, 0.20, 0.18],
  saddleTop: [0.33, 0.28, 0.25],
  grip: [0.17, 0.16, 0.15],
  metal: [0.66, 0.65, 0.62],
  chain: [0.40, 0.39, 0.37],
  pedal: [0.24, 0.22, 0.21]
};

// 1. 车架
function buildFrame() {
  const B = new Builder();
  cyl(B, P.bb, P.headBot, 2.9, 10, C.frame, true);
  cyl(B, P.seatTop, P.headTop, 2.5, 10, C.frame, true);
  cyl(B, P.bb, P.seatTop, 2.4, 10, C.frameDeep, true);
  cyl(B, P.headBot, P.headTop, 2.3, 10, C.frameDeep, true);
  const stay = [-29, 69, 0];
  for (const s of [-1, 1]) {
    cyl(B, stay, [P.rear[0], P.rear[1], 3.6 * s], 1.4, 6, C.frameDeep, true);
    cyl(B, [P.bb[0], P.bb[1], 2.0 * s], [P.rear[0], P.rear[1], 3.6 * s], 1.4, 6, C.frameDeep, true);
  }
  cyl(B, [-8, 26, -5], [-8, 26, 5], 3.1, 10, C.frameDeep, true);
  cyl(B, [-31, 69.5, -3], [-31, 69.5, 3], 2.9, 8, C.frameDeep, true);
  return B;
}

// 2. 车座
function buildSaddle() {
  const B = new Builder();
  cyl(B, P.seatTop, [-33.5, 76, 0], 2.0, 8, C.metal, true);
  poly8(B, [
    [-44.5, 76.2, -5.6], [-44.5, 76.2, 5.6], [-44.5, 79.8, 5.0], [-44.5, 79.8, -5.0],
    [-22.5, 77.4, -2.1], [-22.5, 77.4, 2.1], [-22.5, 80.3, 1.9], [-22.5, 80.3, -1.9]
  ], C.saddle);
  // 坐垫顶面稍浅，做出层次
  poly8(B, [
    [-43.6, 79.8, -4.7], [-43.6, 79.8, 4.7], [-43.6, 80.9, 4.3], [-43.6, 80.9, -4.3],
    [-23.4, 80.3, -1.7], [-23.4, 80.3, 1.7], [-23.4, 81.0, 1.5], [-23.4, 81.0, -1.5]
  ], C.saddleTop);
  return B;
}

// 3. 前叉与车把
function buildCockpit() {
  const B = new Builder();
  for (const s of [-1, 1]) {
    cyl(B, [P.headBot[0], P.headBot[1], 3.6 * s], [P.front[0], P.front[1], 3.6 * s], 1.5, 8, C.frame, true);
  }
  cyl(B, [49, 57, -4.4], [49, 57, 4.4], 2.2, 10, C.frameDeep, true);
  cyl(B, [45, 71, 0], [44, 79.5, 0], 2.2, 8, C.frameDeep, true);
  cyl(B, [44, 79.5, -15], [44, 79.5, 15], 1.9, 8, C.frameDeep, true);
  for (const s of [-1, 1]) {
    cyl(B, [44, 79.5, 8 * s], [44, 79.5, 15 * s], 2.2, 8, C.grip, true);
  }
  // 车铃
  cyl(B, [41.5, 80.4, -7.5], [41.5, 82.6, -7.5], 2.5, 10, C.metal, true);
  return B;
}

// 4/5. 车轮
function buildWheel(cx) {
  const B = new Builder();
  const c = [cx, 34, 0];
  torusZ(B, c, 30.8, 3.2, 42, 4, C.tire);
  torusZ(B, c, 27.0, 1.5, 36, 3, C.rim);
  cyl(B, [cx, 34, -4.5], [cx, 34, 4.5], 2.2, 10, C.hub, true);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    cyl(B, [cx + 2.6 * Math.cos(a), 34 + 2.6 * Math.sin(a), 0],
      [cx + 26.4 * Math.cos(a + 0.22), 34 + 26.4 * Math.sin(a + 0.22), 0], 0.55, 4, C.spoke);
  }
  return B;
}

// 6. 传动：牙盘、曲柄、脚踏、飞轮、链条
function buildDrive() {
  const B = new Builder();
  // 牙盘：带齿的盘，位于右侧
  starDiskZ(B, [-8, 26], 10, 9.1, 12, 4.0, 5.2, C.metal);
  const len = 16;
  const ang = -0.4;
  for (const s of [-1, 1]) {
    const z = 5.8 * s;
    const a = s > 0 ? ang : ang + Math.PI;
    const ex = -8 + len * Math.cos(a);
    const ey = 26 + len * Math.sin(a);
    cyl(B, [-8, 26, z], [ex, ey, z], 1.5, 6, C.metal, true);
    const zA = z + 0.9 * s;
    const zB = z + 5.6 * s;
    box(B, ex - 5, ex + 5, ey - 1.7, ey + 1.7, Math.min(zA, zB), Math.max(zA, zB), C.pedal);
  }
  // 飞轮
  starDiskZ(B, [-52, 34], 6, 5.3, 8, 3.0, 4.2, C.metal);
  // 链条：包住牙盘前侧与飞轮后侧，两段直链连起来
  arcTube(B, [-8, 26], 11.15, 5.6, 5.6, Math.PI / 2, -Math.PI / 2, 8, 1.15, C.chain);
  arcTube(B, [-52, 34], 7.15, 5.0, 5.0, Math.PI / 2, Math.PI * 1.5, 6, 1.15, C.chain);
  cyl(B, [-8, 37.15, 5.6], [-52, 41.15, 5.0], 1.15, 4, C.chain);
  cyl(B, [-8, 14.85, 5.6], [-52, 26.85, 5.0], 1.15, 4, C.chain);
  return B;
}

export const PARTS = [
  { id: 'frame', name: '车架', tint: '#C85535', hit: [0, 47, 0], build: buildFrame, hint: '主体三角' },
  { id: 'saddle', name: '车座', tint: '#4A3E36', hit: [-35, 78, 0], build: buildSaddle, hint: '坐垫与座杆' },
  { id: 'cockpit', name: '前叉车把', tint: '#B24A2E', hit: [46, 68, 0], build: buildCockpit, hint: '转向部分' },
  { id: 'front', name: '前轮', tint: '#8C8880', hit: [54, 34, 0], build: () => buildWheel(54), hint: '轮胎与辐条' },
  { id: 'rear', name: '后轮', tint: '#8C8880', hit: [-52, 34, 0], build: () => buildWheel(-52), hint: '轮胎与辐条' },
  { id: 'drive', name: '传动', tint: '#9A968D', hit: [-10, 28, 4], build: buildDrive, hint: '牙盘链条' }
];
