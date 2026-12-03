import { app } from './lingxi-sdk.js';
import { PARTS } from './bike.js';
import { Scene } from './render.js';

const TAU = Math.PI * 2;
const canvas = document.getElementById('scene');
const ctx = canvas.getContext('2d');
const stageEl = document.getElementById('stage');
const trayEl = document.getElementById('tray');
const hintEl = document.getElementById('hint');
const progressEl = document.getElementById('progress');
const bannerEl = document.getElementById('doneBanner');
const resetBtn = document.getElementById('resetBtn');
const doneCountEl = document.getElementById('doneCount');

let W = 360, H = 420, dpr = 1;
const scene = new Scene(PARTS, 640);
const view = { yaw: -0.62, pitch: 0.16 };

let dirty = true;
let autoSpin = false;
let spinStart = 0;
let rotating = null;
let drag = null;
let doneCount = 0;
let revision = null;

const accent = (() => {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue('--wsw-accent').trim();
    return v || '#C85535';
  } catch (e) { return '#C85535'; }
})();

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/* ---------- 尺寸 ---------- */

function resize() {
  const r = stageEl.getBoundingClientRect();
  W = Math.max(200, Math.round(r.width));
  H = Math.max(220, Math.round(r.height));
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  scene.focal = Math.min(W * 1.82, H * 1.62);
  dirty = true;
}

/* ---------- 画面 ---------- */

function drawShadow() {
  const a = scene.projectPoint([-52, 1, 0], view.yaw, view.pitch, W, H);
  const b = scene.projectPoint([54, 1, 0], view.yaw, view.pitch, W, H);
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const span = Math.hypot(a.x - b.x, a.y - b.y) * 1.15 + 34;
  const rad = span / 2;
  ctx.save();
  ctx.translate(mx, my);
  ctx.scale(1, 0.18);
  const g = ctx.createRadialGradient(0, 0, rad * 0.2, 0, 0, rad);
  g.addColorStop(0, 'rgba(30,20,10,0.20)');
  g.addColorStop(0.6, 'rgba(30,20,10,0.10)');
  g.addColorStop(1, 'rgba(30,20,10,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rad, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function targetState() {
  if (!drag) return null;
  const i = drag.part;
  const pt = scene.partScreenCenter(i, view.yaw, view.pitch, W, H);
  const dist = Math.hypot(drag.cx - pt.x, drag.cy - pt.y);
  return { x: pt.x, y: pt.y, dist, near: dist < threshold() };
}

function threshold() {
  return Math.max(56, Math.min(W, H) * 0.30);
}

function drawTargetRing(t, now) {
  if (!t) return;
  const pulse = 0.5 + 0.5 * Math.sin(now / 260);
  const r = 26 + pulse * 7;
  ctx.save();
  ctx.strokeStyle = t.near ? '#2F8F63' : accent;
  ctx.globalAlpha = t.near ? 0.95 : 0.65;
  ctx.lineWidth = t.near ? 3 : 2;
  ctx.beginPath();
  ctx.arc(t.x, t.y, r, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(t.x - 9, t.y); ctx.lineTo(t.x + 9, t.y);
  ctx.moveTo(t.x, t.y - 9); ctx.lineTo(t.x, t.y + 9);
  ctx.stroke();
  if (t.near) {
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 5, 0, TAU);
    ctx.fillStyle = '#2F8F63';
    ctx.fill();
  }
  ctx.restore();
}

function render(now) {
  ctx.clearRect(0, 0, W, H);
  drawShadow();
  const t = targetState();
  scene.render(ctx, {
    width: W,
    height: H,
    yaw: view.yaw,
    pitch: view.pitch,
    ghostColor: accent,
    activePart: drag ? drag.part : -1
  });
  drawTargetRing(t, now);
}

/* ---------- 交互：旋转 ---------- */

canvas.addEventListener('pointerdown', (e) => {
  autoSpin = false;
  rotating = { x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch };
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
  canvas.classList.add('grabbing');
});

canvas.addEventListener('pointermove', (e) => {
  if (!rotating) return;
  const dx = e.clientX - rotating.x;
  const dy = e.clientY - rotating.y;
  view.yaw = rotating.yaw + dx * 0.0092;
  view.pitch = clamp(rotating.pitch + dy * 0.0062, -0.36, 0.82);
  dirty = true;
});

function endRotate() {
  rotating = null;
  canvas.classList.remove('grabbing');
}
canvas.addEventListener('pointerup', endRotate);
canvas.addEventListener('pointercancel', endRotate);
canvas.addEventListener('pointerleave', (e) => { if (rotating && e.buttons === 0) endRotate(); });

/* ---------- 交互：拖零件 ---------- */

function onDragMove(e) {
  if (!drag) return;
  moveGhost(e.clientX, e.clientY);
}

function moveGhost(x, y) {
  const el = drag.el;
  el.style.transform = 'translate(' + (x - 44) + 'px,' + (y - 34) + 'px)';
  const r = canvas.getBoundingClientRect();
  drag.cx = x - r.left;
  drag.cy = y - r.top;
  dirty = true;
}

function onDragUp(e) {
  if (!drag) return;
  const i = drag.part;
  window.removeEventListener('pointermove', onDragMove);
  window.removeEventListener('pointerup', onDragUp);
  window.removeEventListener('pointercancel', onDragUp);
  const t = targetState();
  const el = drag.el;
  drag = null;
  if (el && el.parentNode) el.parentNode.removeChild(el);
  if (t && t.near) {
    install(i);
  } else {
    hintEl.textContent = '没对准，把它拖到虚影位置再松手';
    dirty = true;
  }
}

function startDrag(e, i) {
  const part = scene.parts[i];
  if (part.installed || drag) return;
  e.preventDefault();
  const card = trayEl.children[i];
  const floatEl = card.cloneNode(true);
  floatEl.className = 'part floating';
  document.body.appendChild(floatEl);
  drag = { part: i, el: floatEl, cx: 0, cy: 0 };
  moveGhost(e.clientX, e.clientY);
  window.addEventListener('pointermove', onDragMove);
  window.addEventListener('pointerup', onDragUp);
  window.addEventListener('pointercancel', onDragUp);
  hintEl.textContent = '拖到虚影处松手';
  dirty = true;
}

/* ---------- 安装 ---------- */

function install(i) {
  const part = scene.parts[i];
  if (part.installed) return;
  part.installed = true;
  part.anim = { t0: performance.now(), dur: 340 };
  const card = trayEl.children[i];
  card.classList.add('done');
  card.setAttribute('aria-disabled', 'true');
  const check = card.querySelector('.check');
  if (check) check.textContent = '✓';
  updateProgress();
  dirty = true;
}

function updateProgress() {
  const n = scene.parts.filter((p) => p.installed).length;
  progressEl.textContent = n + ' / ' + PARTS.length;
  if (n === PARTS.length) {
    bannerEl.hidden = false;
    autoSpin = true;
    spinStart = performance.now();
    hintEl.textContent = '拼好了，拖动空白处可以转动看一圈';
    doneCount += 1;
    renderDoneCount();
    saveProgress();
  } else {
    hintEl.textContent = '还剩 ' + (PARTS.length - n) + ' 个零件';
  }
}

function renderDoneCount() {
  if (doneCountEl) doneCountEl.textContent = '已拼好 ' + doneCount + ' 辆';
}

function resetAll() {
  for (const p of scene.parts) {
    p.installed = false;
    p.appear = 0;
    p.offset = [0, 0, 0];
    p.anim = null;
  }
  const cards = trayEl.children;
  for (let i = 0; i < cards.length; i++) {
    cards[i].classList.remove('done');
    cards[i].removeAttribute('aria-disabled');
    const check = cards[i].querySelector('.check');
    if (check) check.textContent = '';
  }
  bannerEl.hidden = true;
  autoSpin = false;
  view.yaw = -0.62;
  view.pitch = 0.16;
  updateProgress();
  hintEl.textContent = '拖动下方零件，放到车上的虚影位置';
  dirty = true;
}

resetBtn.addEventListener('click', resetAll);

/* ---------- 托盘 ---------- */

function buildTray() {
  PARTS.forEach((def, i) => {
    const b = document.createElement('button');
    b.className = 'part';
    b.type = 'button';
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = def.tint;
    const name = document.createElement('span');
    name.className = 'pname';
    name.textContent = def.name;
    const hint = document.createElement('span');
    hint.className = 'phint';
    hint.textContent = def.hint;
    const check = document.createElement('span');
    check.className = 'check';
    b.appendChild(dot);
    b.appendChild(name);
    b.appendChild(hint);
    b.appendChild(check);
    b.addEventListener('pointerdown', (e) => startDrag(e, i));
    trayEl.appendChild(b);
  });
}

/* ---------- 存储 ---------- */

async function loadProgress() {
  try {
    const r = await app.data.get();
    if (r && r.ok) {
      revision = r.revision;
      const v = r.value || {};
      if (typeof v.done === 'number' && v.done >= 0) doneCount = v.done;
      renderDoneCount();
    }
  } catch (e) { /* 读不到就当零次 */ }
}

async function saveProgress() {
  try {
    if (revision === null) {
      const g = await app.data.get();
      if (g && g.ok) revision = g.revision;
    }
    if (revision === null) return;
    const r = await app.data.set(revision, { done: doneCount, last: Date.now() });
    if (r && r.ok) { revision = r.revision; return; }
    if (r && r.error === 'app_data_conflict') {
      const g = await app.data.get();
      if (g && g.ok) {
        revision = g.revision;
        const r2 = await app.data.set(revision, { done: doneCount, last: Date.now() });
        if (r2 && r2.ok) revision = r2.revision;
      }
    }
  } catch (e) { /* 保存失败不影响拼装 */ }
}

/* ---------- 主循环 ---------- */

function loop(now) {
  requestAnimationFrame(loop);
  let animating = false;
  for (const p of scene.parts) {
    if (!p.anim) continue;
    const k = Math.min(1, (now - p.anim.t0) / p.anim.dur);
    const e = 1 - Math.pow(1 - k, 3);
    p.appear = e;
    p.offset = [0, (1 - e) * 18, (1 - e) * -6];
    if (k >= 1) {
      p.appear = 1;
      p.offset = [0, 0, 0];
      p.anim = null;
    }
    animating = true;
  }
  if (autoSpin) {
    if (now - spinStart > 9000) {
      autoSpin = false;
    } else {
      view.yaw += 0.0042;
      dirty = true;
    }
  }
  if (drag) dirty = true;
  if (animating || dirty) {
    render(now);
    dirty = false;
  }
}

/* ---------- 启动 ---------- */

bannerEl.hidden = true;
buildTray();
resize();
if (window.ResizeObserver) {
  const ro = new ResizeObserver(() => resize());
  ro.observe(stageEl);
} else {
  window.addEventListener('resize', resize);
}
loadProgress();
updateProgress();
showInitialHint();

function showInitialHint() {
  hintEl.textContent = '拖动下方零件，放到车上的虚影位置';
}

requestAnimationFrame(loop);

// 供调试/自测使用
window.__bike = { scene, view, install, resetAll, threshold };
