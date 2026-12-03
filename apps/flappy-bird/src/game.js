import { app } from './lingxi-sdk.js';
import { CONFIG, createGame, startRun, flap, update } from './logic.js';

const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const board = document.getElementById('board');
const stage = document.getElementById('stage');
const overlay = document.getElementById('overlay');
const ovTitle = document.getElementById('ovTitle');
const ovText = document.getElementById('ovText');
const ovBtn = document.getElementById('ovBtn');
const bestEl = document.getElementById('best');

const W = CONFIG.W;
const H = CONFIG.H;
const GROUND_TOP = H - CONFIG.groundH;

let dpr = 1;
let scale = 1;
let theme = readTheme();
let g = createGame(0);
let lastTs = 0;
let scroll = 0;
let data = {};
let revision = null;

function readTheme() {
  const cs = getComputedStyle(document.documentElement);
  const v = (n) => (cs.getPropertyValue(n) || '').trim();
  return {
    background: v('--wsw-background') || '#FAF9F6',
    surface: v('--wsw-surface') || '#EEEDE9',
    text: v('--wsw-text') || '#000000',
    muted: v('--wsw-muted') || 'rgba(60,60,67,.6)',
    border: v('--wsw-border') || 'rgba(60,60,67,.12)',
    accent: v('--wsw-accent') || '#E0A687'
  };
}

function shade(color, k) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(String(color).trim());
  if (!m) return color;
  const r = parseInt(m[1], 16);
  const gg = parseInt(m[2], 16);
  const b = parseInt(m[3], 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k))));
  return 'rgb(' + f(r) + ',' + f(gg) + ',' + f(b) + ')';
}

function roundRect(x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

function drawSky() {
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_TOP);
  sky.addColorStop(0, theme.background);
  sky.addColorStop(1, theme.surface);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, GROUND_TOP);

  // 远处低矮楼群剪影，给画面一点纵深
  ctx.fillStyle = theme.text;
  ctx.globalAlpha = 0.07;
  const base = GROUND_TOP - 4;
  const off = (scroll * 0.12) % 200;
  for (let i = -1; i < 5; i++) {
    const x = i * 90 - off;
    const h = 46 + ((i * 37 + 60) % 42);
    ctx.fillRect(x + 10, base - h, 34, h);
    ctx.fillRect(x + 50, base - h * 0.66, 26, h * 0.66);
  }
  ctx.globalAlpha = 1;
}

function drawGround() {
  ctx.fillStyle = theme.surface;
  ctx.fillRect(0, GROUND_TOP, W, CONFIG.groundH);

  ctx.fillStyle = theme.text;
  ctx.globalAlpha = 0.18;
  ctx.fillRect(0, GROUND_TOP, W, 3);
  ctx.globalAlpha = 1;

  // 斜纹
  ctx.strokeStyle = theme.text;
  ctx.globalAlpha = 0.08;
  ctx.lineWidth = 6;
  const off = scroll % 34;
  for (let x = -40; x < W + 40; x += 34) {
    ctx.beginPath();
    ctx.moveTo(x - off, GROUND_TOP + 3);
    ctx.lineTo(x - off - 22, H);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawPipe(p) {
  const topH = p.gapY - p.gap / 2;
  const botY = p.gapY + p.gap / 2;
  const x = p.x;
  const w = CONFIG.pipeW;

  // 上管
  ctx.fillStyle = theme.text;
  ctx.globalAlpha = 0.68;
  roundRect(x, -40, w, topH + 40, 5);
  ctx.fill();
  ctx.globalAlpha = 0.88;
  roundRect(x - 6, topH - 26, w + 12, 26, 6);
  ctx.fill();
  ctx.globalAlpha = 1;

  // 高光
  ctx.fillStyle = theme.background;
  ctx.globalAlpha = 0.16;
  ctx.fillRect(x + 9, -40, 8, topH + 14);
  ctx.fillRect(x + 3, topH - 24, 8, 20);
  ctx.globalAlpha = 1;

  // 右侧暗边
  ctx.fillStyle = theme.text;
  ctx.globalAlpha = 0.32;
  ctx.fillRect(x + w - 9, -40, 9, topH + 14);
  ctx.fillRect(x + w + 1, topH - 24, 5, 20);
  ctx.globalAlpha = 1;

  // 下管
  ctx.fillStyle = theme.text;
  ctx.globalAlpha = 0.68;
  roundRect(x, botY, w, GROUND_TOP - botY + 4, 5);
  ctx.fill();
  ctx.globalAlpha = 0.88;
  roundRect(x - 6, botY, w + 12, 26, 6);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = theme.background;
  ctx.globalAlpha = 0.16;
  ctx.fillRect(x + 9, botY + 12, 8, GROUND_TOP - botY);
  ctx.fillRect(x + 3, botY + 4, 8, 18);
  ctx.globalAlpha = 1;

  ctx.fillStyle = theme.text;
  ctx.globalAlpha = 0.32;
  ctx.fillRect(x + w - 9, botY + 26, 9, GROUND_TOP - botY);
  ctx.fillRect(x + w + 1, botY + 4, 5, 18);
  ctx.globalAlpha = 0.22;
  ctx.fillRect(x - 6, GROUND_TOP - 5, w + 12, 5);
  ctx.globalAlpha = 1;
}

function drawBird() {
  const x = CONFIG.birdX;
  const y = g.birdY;
  const wing = g.state === 'run' ? Math.sin(g.t * 16) : Math.sin(g.t * 4) * 0.6;
  const deep = shade(theme.accent, -0.42);
  const wingMid = shade(theme.accent, -0.22);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(g.rot * 0.62);

  // 尾羽：三根向上后方发散的短羽，与翅膀拉开距离
  ctx.save();
  ctx.translate(-8, -6);
  ctx.rotate(-0.62);
  ctx.fillStyle = deep;
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.rotate(-0.2 + i * 0.2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-13, -2.6);
    ctx.lineTo(-12.5, 2.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // 爪子
  ctx.strokeStyle = '#C9793F';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(3, 9);
  ctx.lineTo(2, 15);
  ctx.lineTo(6, 16);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(9, 9);
  ctx.lineTo(9, 15);
  ctx.lineTo(13, 16);
  ctx.stroke();

  // 身体
  ctx.beginPath();
  ctx.moveTo(-9, -8);
  ctx.bezierCurveTo(-3, -16, 12, -15, 16, -4);
  ctx.bezierCurveTo(18, 3, 12, 11, 4, 11);
  ctx.bezierCurveTo(-4, 11, -9, 4, -9, -8);
  ctx.closePath();
  ctx.fillStyle = theme.accent;
  ctx.fill();

  // 胸前浅色，分出头部与身体
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-9, -8);
  ctx.bezierCurveTo(-3, -16, 12, -15, 16, -4);
  ctx.bezierCurveTo(18, 3, 12, 11, 4, 11);
  ctx.bezierCurveTo(-4, 11, -9, 4, -9, -8);
  ctx.closePath();
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(8, 4, 12, 10, 0, 0, Math.PI * 2);
  ctx.fillStyle = shade(theme.accent, 0.3);
  ctx.globalAlpha = 0.55;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.restore();

  // 翅膀：贴在身体中部，带羽尖
  ctx.save();
  ctx.translate(-3, -1);
  ctx.rotate(-0.18 + wing * 0.8);
  ctx.beginPath();
  ctx.moveTo(5, -4);
  ctx.quadraticCurveTo(-3, -8.5, -9, -3);
  ctx.quadraticCurveTo(-11, 2, -5, 5.5);
  ctx.quadraticCurveTo(1, 7.5, 5, 3);
  ctx.closePath();
  ctx.fillStyle = wingMid;
  ctx.fill();
  ctx.strokeStyle = shade(theme.accent, -0.48);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(2, -0.2);
  ctx.lineTo(-7.5, 0.3);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(2, 3);
  ctx.lineTo(-5.5, 3.6);
  ctx.stroke();
  ctx.restore();

  // 眼睛
  ctx.beginPath();
  ctx.arc(7.5, -5.5, 5.4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.97)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(9.2, -5.5, 2.6, 0, Math.PI * 2);
  ctx.fillStyle = '#2b1d16';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(10.1, -6.6, 0.95, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fill();

  // 喙：上下两片
  ctx.beginPath();
  ctx.moveTo(13, -3);
  ctx.quadraticCurveTo(19.5, -2.6, 23, 0.2);
  ctx.quadraticCurveTo(19.5, 1.2, 13, 1.4);
  ctx.closePath();
  ctx.fillStyle = '#D98245';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(13, 1.8);
  ctx.quadraticCurveTo(18.5, 2.6, 20.5, 4.4);
  ctx.quadraticCurveTo(18, 6, 13, 5);
  ctx.closePath();
  ctx.fillStyle = '#B96B34';
  ctx.fill();

  ctx.restore();
}

function drawScore() {
  if (g.state === 'ready') return;
  ctx.font = '700 48px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 7;
  ctx.strokeStyle = theme.background;
  ctx.globalAlpha = 0.9;
  ctx.strokeText(String(g.score), W / 2, 92);
  ctx.globalAlpha = 1;
  ctx.fillStyle = theme.text;
  ctx.fillText(String(g.score), W / 2, 92);
}

function draw() {
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
  ctx.clearRect(0, 0, W, H);

  drawSky();

  ctx.save();
  if (g.shake > 0.01) {
    const m = g.shake * 6;
    ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
  }
  for (let i = 0; i < g.pipes.length; i++) drawPipe(g.pipes[i]);
  drawGround();
  drawBird();
  ctx.restore();

  drawScore();
}

/* ---------- 流程 ---------- */

function basicOverlay() {
  ovTitle.textContent = '扑腾小鸟';
  ovText.textContent = '点屏幕让小鸟往上飞，穿过管道的空隙。撞到管道或落地就结束。';
  ovBtn.textContent = '开始';
  ovBtn.onclick = beginRun;
  overlay.hidden = false;
}

function beginRun() {
  overlay.hidden = true;
  startRun(g);
  scroll = 0;
}

function gameOver() {
  ovTitle.textContent = g.newBest ? '新纪录！' : '撞上了';
  ovText.textContent = '这局 ' + g.score + ' 分 · 最佳 ' + g.best + ' 分';
  ovBtn.textContent = '再来一局';
  ovBtn.onclick = beginRun;
  overlay.hidden = false;
  saveBest();
}

/* ---------- 数据 ---------- */

async function loadData() {
  try {
    const r = await app.data.get();
    if (r && r.ok) {
      revision = r.revision;
      data = r.value || {};
      if (typeof data.best === 'number') g.best = data.best;
    }
  } catch (e) {
    revision = null;
  }
  bestEl.textContent = String(g.best);
}

async function saveBest() {
  const best = g.best;
  if (!best || best <= (data.best || 0) || revision === null) {
    bestEl.textContent = String(g.best);
    return;
  }
  data.best = best;
  try {
    const r = await app.data.set(revision, data);
    if (r && r.ok) revision = r.revision;
  } catch (e) { /* 没存上不影响游戏 */ }
  bestEl.textContent = String(g.best);
}

/* ---------- 输入 ---------- */

function tap() {
  if (!overlay.hidden) return;
  if (g.state === 'over') return;
  flap(g);
}

board.addEventListener('pointerdown', (e) => {
  if (e.target && e.target.closest && e.target.closest('button')) return;
  tap();
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' || e.key === ' ' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (!overlay.hidden) {
      if (g.state === 'ready' || g.state === 'over') beginRun();
      return;
    }
    tap();
  }
});

/* ---------- 尺寸 ---------- */

function resize() {
  const box = stage.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0) return;
  dpr = window.devicePixelRatio || 1;
  const ratio = W / H;
  let w = box.width;
  let h = box.height;
  if (w / h > ratio) w = h * ratio;
  else h = w / ratio;
  w = Math.floor(w);
  h = Math.floor(h);
  board.style.width = w + 'px';
  board.style.height = h + 'px';
  cv.style.width = w + 'px';
  cv.style.height = h + 'px';
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  scale = w / W;
  draw();
}

/* ---------- 主循环 ---------- */

function loop(ts) {
  requestAnimationFrame(loop);
  let dt = lastTs ? (ts - lastTs) / 1000 : 0;
  lastTs = ts;
  if (dt > 0.1) dt = 0.1;

  if (g.state === 'run' && dt > 0) {
    const speed = Math.min(CONFIG.speedMax, CONFIG.speed + g.score * 2.4);
    scroll += speed * dt;
    const ev = update(g, dt);
    if (ev === 'over') {
      if (navigator.vibrate) navigator.vibrate([50, 50, 90]);
      gameOver();
    }
  } else {
    update(g, dt);
  }
  draw();
}

window.addEventListener('resize', resize);
if (window.ResizeObserver) {
  new ResizeObserver(() => resize()).observe(stage);
}
if (app && app.theme && typeof app.theme.watch === 'function') {
  try {
    app.theme.watch(() => {
      theme = readTheme();
    });
  } catch (e) { /* 主题订阅失败时沿用初始配色 */ }
}

loadData();
resize();
basicOverlay();
requestAnimationFrame(loop);
