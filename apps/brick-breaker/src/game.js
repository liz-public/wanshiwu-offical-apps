import { app } from './lingxi-sdk.js';

const $ = (id) => document.getElementById(id);

const W = 360;
const H = 480;
const ROWS = 4;
const COLS = 6;
const BRICK_W = 46;
const BRICK_H = 16;
const BRICK_GAP = 6;
const BRICK_TOP = 64;
const MARGIN_X = (W - (COLS * BRICK_W + (COLS - 1) * BRICK_GAP)) / 2;
const BASE_SPEED = 265;
const MAX_SPEED = 540;

const COLORS = ['#E0A687', '#D98A6B', '#C97B63', '#B06A5B', '#9C6B6B', '#8E7788'];

const canvas = $('board');
const ctx = canvas.getContext('2d');
const ui = {
  score: $('score'),
  best: $('best'),
  lives: $('lives'),
  level: $('level'),
  overlay: $('overlay'),
  ovTitle: $('ov-title'),
  ovNote: $('ov-note'),
  ovMain: $('ov-main'),
  ovAlt: $('ov-alt'),
  pause: $('pause'),
  tagline: $('tagline'),
};

const state = {
  paddle: { x: W / 2, w: 66, h: 11, y: H - 34 },
  ball: { x: W / 2, y: H - 48, vx: 0, vy: 0, r: 6 },
  bricks: [],
  score: 0,
  best: 0,
  lives: 3,
  level: 1,
  running: false,
  paused: false,
  over: false,
  attached: true,
  dragging: false,
};

/* ── 主题色 ─────────────────────────── */
let theme = { text: '#3c3c43', line: 'rgba(60,60,67,0.18)' };

function readTheme() {
  try {
    const cs = getComputedStyle(document.documentElement);
    const text = (cs.getPropertyValue('--wsw-text') || '').trim();
    const border = (cs.getPropertyValue('--wsw-border') || '').trim();
    if (text) theme.text = text;
    if (border) theme.line = border;
    const accent = (cs.getPropertyValue('--wsw-accent') || '').trim();
    if (accent) COLORS[0] = accent;
  } catch (err) {
    /* 用默认色 */
  }
}

/* ── 砖块 ───────────────────────────── */
function buildBricks() {
  state.bricks = [];
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      state.bricks.push({
        x: MARGIN_X + c * (BRICK_W + BRICK_GAP),
        y: BRICK_TOP + r * (BRICK_H + BRICK_GAP),
        w: BRICK_W,
        h: BRICK_H,
        row: r,
        alive: true,
      });
    }
  }
}

function resetBall() {
  state.attached = true;
  state.ball.x = state.paddle.x;
  state.ball.y = state.paddle.y - state.ball.r - 6;
  state.ball.vx = 0;
  state.ball.vy = 0;
}

function launch() {
  if (!state.attached || !state.running || state.paused || state.over) return;
  const dir = Math.random() < 0.5 ? -1 : 1;
  const angle = (28 + Math.random() * 24) * (Math.PI / 180);
  const speed = BASE_SPEED + (state.level - 1) * 22;
  state.ball.vx = dir * Math.cos(angle) * speed;
  state.ball.vy = -Math.sin(angle) * speed;
  state.attached = false;
}

/* ── 计分显示 ───────────────────────── */
function renderHud() {
  ui.score.textContent = String(state.score);
  ui.best.textContent = String(state.best);
  ui.level.textContent = `第 ${state.level} 关`;
  ui.lives.textContent = '❤'.repeat(Math.max(0, state.lives)) || '—';
}

function showOverlay(kind) {
  ui.overlay.hidden = false;
  if (kind === 'start') {
    ui.ovTitle.textContent = '打砖块';
    ui.ovNote.textContent = '按住挡板左右拖动，点一下发球；球掉下去会掉一颗心。';
    ui.ovMain.textContent = '开始';
  } else if (kind === 'pause') {
    ui.ovTitle.textContent = '暂停中';
    ui.ovNote.textContent = '点继续接着打';
    ui.ovMain.textContent = '继续';
  } else if (kind === 'clear') {
    ui.ovTitle.textContent = `第 ${state.level} 关清空`;
    ui.ovNote.textContent = '球会更快，砖块重新摆好';
    ui.ovMain.textContent = '下一关';
  } else {
    ui.ovTitle.textContent = '这局结束';
    ui.ovNote.textContent = `得分 ${state.score}，最高 ${state.best}`;
    ui.ovMain.textContent = '再来一局';
  }
}

function hideOverlay() {
  ui.overlay.hidden = true;
}

/* ── 开始 / 暂停 ────────────────────── */
function startGame() {
  state.score = 0;
  state.lives = 3;
  state.level = 1;
  state.over = false;
  state.paused = false;
  state.running = true;
  state.paddle.x = W / 2;
  buildBricks();
  resetBall();
  hideOverlay();
  renderHud();
  ui.tagline.textContent = '拖动挡板接球';
  ui.pause.textContent = '暂停';
}

function nextLevel() {
  state.level += 1;
  buildBricks();
  resetBall();
  hideOverlay();
  renderHud();
  state.running = true;
}

function togglePause() {
  if (!state.running || state.over) return;
  state.paused = !state.paused;
  if (state.paused) {
    showOverlay('pause');
    ui.pause.textContent = '继续';
  } else {
    hideOverlay();
    ui.pause.textContent = '暂停';
  }
}

function gameOver() {
  state.running = false;
  state.over = true;
  if (state.score > state.best) {
    state.best = state.score;
    saveBest();
  }
  renderHud();
  showOverlay('over');
  ui.tagline.textContent = '再来一局？';
}

/* ── 物理 ───────────────────────────── */
function step(dt) {
  if (!state.running || state.paused || state.over) return;

  const { paddle, ball } = state;

  if (state.attached) {
    ball.x = paddle.x;
    ball.y = paddle.y - ball.r - 6;
    return;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // 左右墙
  if (ball.x - ball.r < 0) {
    ball.x = ball.r;
    ball.vx = Math.abs(ball.vx);
  } else if (ball.x + ball.r > W) {
    ball.x = W - ball.r;
    ball.vx = -Math.abs(ball.vx);
  }
  // 天花板
  if (ball.y - ball.r < 0) {
    ball.y = ball.r;
    ball.vy = Math.abs(ball.vy);
  }

  // 挡板
  const px0 = paddle.x - paddle.w / 2;
  const px1 = paddle.x + paddle.w / 2;
  if (ball.vy > 0
    && ball.y + ball.r >= paddle.y
    && ball.y - ball.r <= paddle.y + paddle.h
    && ball.x >= px0 - ball.r * 0.6
    && ball.x <= px1 + ball.r * 0.6) {
    ball.y = paddle.y - ball.r;
    const offset = (ball.x - paddle.x) / (paddle.w / 2); // -1..1
    const speed = Math.min(MAX_SPEED, Math.hypot(ball.vx, ball.vy) * 1.01);
    const angle = offset * (Math.PI / 3); // 最大 60°
    ball.vx = Math.sin(angle) * speed;
    ball.vy = -Math.cos(angle) * speed;
  }

  // 砖块
  for (const b of state.bricks) {
    if (!b.alive) continue;
    if (ball.x + ball.r <= b.x || ball.x - ball.r >= b.x + b.w) continue;
    if (ball.y + ball.r <= b.y || ball.y - ball.r >= b.y + b.h) continue;

    const overlapX = Math.min(ball.x + ball.r - b.x, b.x + b.w - (ball.x - ball.r));
    const overlapY = Math.min(ball.y + ball.r - b.y, b.y + b.h - (ball.y - ball.r));

    if (overlapX < overlapY) {
      ball.vx = -ball.vx;
      ball.x += ball.vx > 0 ? overlapX : -overlapX;
    } else {
      ball.vy = -ball.vy;
      ball.y += ball.vy > 0 ? overlapY : -overlapY;
    }

    b.alive = false;
    state.score += 10 * (ROWS - b.row);
    renderHud();
    break;
  }

  // 掉出底部
  if (ball.y - ball.r > H) {
    state.lives -= 1;
    renderHud();
    if (state.lives <= 0) {
      gameOver();
      return;
    }
    resetBall();
    return;
  }

  // 清关
  if (state.bricks.every((b) => !b.alive)) {
    state.running = false;
    showOverlay('clear');
    renderHud();
  }
}

/* ── 绘制 ───────────────────────────── */
function roundRect(x, y, w, h, r) {
  if (ctx.roundRect) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function draw() {
  ctx.clearRect(0, 0, W, H);

  // 砖块
  state.bricks.forEach((b) => {
    if (!b.alive) return;
    ctx.fillStyle = COLORS[b.row % COLORS.length];
    roundRect(b.x, b.y, b.w, b.h, 5);
    ctx.fill();
  });

  // 挡板
  const p = state.paddle;
  ctx.fillStyle = theme.text;
  ctx.globalAlpha = 0.85;
  roundRect(p.x - p.w / 2, p.y, p.w, p.h, p.h / 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // 球
  const ball = state.ball;
  ctx.fillStyle = COLORS[0];
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
  ctx.fill();

  // 发球提示
  if (state.attached && state.running && !state.paused) {
    ctx.fillStyle = theme.text;
    ctx.globalAlpha = 0.45;
    ctx.font = '13px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('点一下发球', W / 2, p.y - 44);
    ctx.globalAlpha = 1;
  }
}

/* ── 主循环 ─────────────────────────── */
let last = 0;

function loop(now) {
  const dt = Math.min(0.033, (now - last) / 1000 || 0.016);
  last = now;
  step(dt);
  draw();
  requestAnimationFrame(loop);
}

/* ── 输入 ───────────────────────────── */
function virtualX(clientX) {
  const rect = canvas.getBoundingClientRect();
  const ratio = rect.width ? (clientX - rect.left) / rect.width : 0.5;
  return Math.min(W, Math.max(0, ratio * W));
}

function nudgePaddle(dx) {
  const half = state.paddle.w / 2;
  state.paddle.x = Math.min(W - half, Math.max(half, state.paddle.x + dx));
}

function movePaddle(clientX) {
  const x = virtualX(clientX);
  const half = state.paddle.w / 2;
  state.paddle.x = Math.min(W - half, Math.max(half, x));
}

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  state.dragging = true;
  movePaddle(e.clientX);
  if (state.attached) launch();
});

canvas.addEventListener('pointermove', (e) => {
  if (!state.dragging) return;
  e.preventDefault();
  movePaddle(e.clientX);
});

canvas.addEventListener('pointerup', () => { state.dragging = false; });
canvas.addEventListener('pointercancel', () => { state.dragging = false; });

window.addEventListener('keydown', (e) => {
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    if (!state.running && !state.over) startGame();
    else if (state.paused) togglePause();
    else launch();
    return;
  }
  const stepPx = 26;
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
    e.preventDefault();
    nudgePaddle(-stepPx);
  }
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
    e.preventDefault();
    nudgePaddle(stepPx);
  }
});

ui.ovMain.addEventListener('click', () => {
  if (state.paused && state.running) {
    togglePause();
    return;
  }
  const cleared = !state.running && !state.over && state.bricks.every((b) => !b.alive);
  if (cleared) {
    nextLevel();
    return;
  }
  startGame();
});

ui.pause.addEventListener('click', togglePause);

document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.running && !state.paused) togglePause();
});

/* ── 存档 ───────────────────────────── */
async function saveBest() {
  try {
    const current = await app.data.get();
    if (!current || !current.ok) return;
    const value = current.value && typeof current.value === 'object' ? current.value : {};
    await app.data.set(current.revision, { ...value, best: state.best });
  } catch (err) {
    /* 忽略 */
  }
}

/* ── 启动 ───────────────────────────── */
function fitCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

async function boot() {
  fitCanvas();
  readTheme();
  try {
    const current = await app.data.get();
    if (current && current.ok && current.value && Number.isFinite(current.value.best)) {
      state.best = current.value.best;
    }
  } catch (err) {
    /* 默认 0 */
  }
  buildBricks();
  resetBall();
  renderHud();
  showOverlay('start');
  requestAnimationFrame(loop);
}

boot();

export { state, step, startGame, launch, nextLevel };
