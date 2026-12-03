import { app } from './lingxi-sdk.js';

const SIZE = 4;
const TARGET = 1024;
const GAP = 2.6;                       // 百分比
const CELL = (100 - GAP * (SIZE + 1)) / SIZE;

const el = {
  board: document.getElementById('board'),
  cells: document.getElementById('cells'),
  tiles: document.getElementById('tiles'),
  score: document.getElementById('score'),
  best: document.getElementById('best'),
  status: document.getElementById('status'),
  overlay: document.getElementById('overlay'),
  overlayTitle: document.getElementById('overlay-title'),
  overlayNote: document.getElementById('overlay-note'),
  overlayMain: document.getElementById('overlay-main'),
  overlayAlt: document.getElementById('overlay-alt'),
  newGame: document.getElementById('new-game'),
};

let tiles = [];        // {id, r, c, v, justMerged}
let nextId = 1;
let score = 0;
let best = 0;
let won = false;       // 是否已达成 1024
let keepPlaying = false;
let over = false;
let nodes = new Map(); // id -> element
let saveTimer = null;

const pct = (n) => `${n}%`;
const leftOf = (c) => GAP + c * (CELL + GAP);

function classFor(v) {
  const digits = String(v).length;
  const tone = v <= 2048 ? `v${v}` : 'vbig';
  const size = digits >= 5 ? 'd5' : digits === 4 ? 'd4' : digits === 3 ? 'd3' : '';
  return ['tile', tone, size].filter(Boolean).join(' ');
}

/* ── 建格子底图 ─────────────────────── */
function buildCells() {
  el.cells.replaceChildren();
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.style.left = pct(leftOf(c));
      cell.style.top = pct(leftOf(r));
      cell.style.width = pct(CELL);
      cell.style.height = pct(CELL);
      el.cells.appendChild(cell);
    }
  }
}

/* ── 渲染 ───────────────────────────── */
function render(options = {}) {
  const alive = new Set(tiles.map((t) => t.id));

  tiles.forEach((t) => {
    let node = nodes.get(t.id);
    const isNew = !node || options.created === t.id;
    const isNewNode = !node;
    if (isNewNode) {
      node = document.createElement('div');
      node.dataset.id = String(t.id);
      nodes.set(t.id, node);
    }
    node.className = classFor(t.v);
    node.textContent = String(t.v);
    node.style.left = pct(leftOf(t.c));
    node.style.top = pct(leftOf(t.r));
    node.style.width = pct(CELL);
    node.style.height = pct(CELL);

    if (isNewNode) el.tiles.appendChild(node);

    if (isNew) {
      node.classList.add('fresh');
      setTimeout(() => node.classList.remove('fresh'), 200);
    }
    if (t.justMerged) {
      node.classList.add('pop');
      t.justMerged = false;
      setTimeout(() => node.classList.remove('pop'), 200);
    }
  });

  nodes.forEach((node, id) => {
    if (!alive.has(id)) {
      node.remove();
      nodes.delete(id);
    }
  });

  el.score.textContent = String(score);
  el.best.textContent = String(best);
}

/* ── 生成新块 ───────────────────────── */
function emptyCells() {
  const used = new Set(tiles.map((t) => `${t.r},${t.c}`));
  const free = [];
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      if (!used.has(`${r},${c}`)) free.push({ r, c });
    }
  }
  return free;
}

function spawn() {
  const free = emptyCells();
  if (!free.length) return null;
  const spot = free[Math.floor(Math.random() * free.length)];
  const tile = { id: nextId += 1, r: spot.r, c: spot.c, v: Math.random() < 0.9 ? 2 : 4, justMerged: false };
  tiles.push(tile);
  return tile;
}

/* ── 移动 ───────────────────────────── */
const DIRS = ['left', 'right', 'up', 'down'];

function lineOrder(dir) {
  const lines = [];
  for (let i = 0; i < SIZE; i += 1) {
    const line = [];
    for (let j = 0; j < SIZE; j += 1) {
      if (dir === 'left') line.push({ r: i, c: j });
      else if (dir === 'right') line.push({ r: i, c: SIZE - 1 - j });
      else if (dir === 'up') line.push({ r: j, c: i });
      else line.push({ r: SIZE - 1 - j, c: i });
    }
    lines.push(line);
  }
  return lines;
}

function canMove() {
  if (tiles.length < SIZE * SIZE) return true;
  const grid = new Map(tiles.map((t) => [`${t.r},${t.c}`, t.v]));
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const v = grid.get(`${r},${c}`);
      if (v === undefined) return true;
      if (c + 1 < SIZE && grid.get(`${r},${c + 1}`) === v) return true;
      if (r + 1 < SIZE && grid.get(`${r + 1},${c}`) === v) return true;
    }
  }
  return false;
}

function blocked() {
  return over || (won && !keepPlaying);
}

function move(dir) {
  if (!DIRS.includes(dir) || blocked()) return false;

  const grid = Array.from({ length: SIZE }, () => new Array(SIZE).fill(null));
  tiles.forEach((t) => { grid[t.r][t.c] = t; });

  let moved = false;
  let gained = 0;
  const dead = new Set();

  lineOrder(dir).forEach((line) => {
    const picked = [];
    line.forEach((pos) => {
      const t = grid[pos.r][pos.c];
      if (t) picked.push(t);
    });

    const result = [];
    picked.forEach((t) => {
      const last = result[result.length - 1];
      if (last && !last.merged && last.tile.v === t.v) {
        last.tile.v *= 2;
        last.tile.justMerged = true;
        last.merged = true;
        gained += last.tile.v;
        dead.add(t.id);
        moved = true;
      } else {
        result.push({ tile: t, merged: false });
      }
    });

    result.forEach((entry, i) => {
      const pos = line[i];
      if (entry.tile.r !== pos.r || entry.tile.c !== pos.c) moved = true;
      entry.tile.r = pos.r;
      entry.tile.c = pos.c;
    });
  });

  if (!moved) return false;

  tiles = tiles.filter((t) => !dead.has(t.id));
  score += gained;
  if (score > best) best = score;

  const fresh = spawn();
  render({ created: fresh ? fresh.id : null });

  if (!won && tiles.some((t) => t.v >= TARGET)) {
    won = true;
    showOverlay('win');
  } else if (!canMove()) {
    over = true;
    showOverlay('over');
  }

  scheduleSave();
  return true;
}

/* ── 浮层 ───────────────────────────── */
function showOverlay(kind) {
  el.overlay.hidden = false;
  if (kind === 'win') {
    el.overlayTitle.textContent = '达成 1024';
    el.overlayNote.textContent = `这一步用了 ${score} 分，还能再往下合吗？`;
    el.overlayMain.textContent = '再来一局';
    el.overlayAlt.hidden = false;
    el.overlayAlt.textContent = '继续玩';
  } else {
    el.overlayTitle.textContent = '这局到头了';
    el.overlayNote.textContent = `本局 ${score} 分，最高 ${best} 分。`;
    el.overlayMain.textContent = '再来一局';
    el.overlayAlt.hidden = true;
  }
}

function hideOverlay() {
  el.overlay.hidden = true;
}

/* ── 新局 ───────────────────────────── */
function newGame() {
  nodes.forEach((node) => node.remove());
  nodes = new Map();
  el.tiles.replaceChildren();
  tiles = [];
  score = 0;
  won = false;
  keepPlaying = false;
  over = false;
  hideOverlay();
  spawn();
  spawn();
  render();
  el.status.textContent = '目标：合出 1024';
  scheduleSave();
}

/* ── 存档 ───────────────────────────── */
function applyState(value) {
  const g = value && typeof value.game === 'object' && value.game ? value.game : null;
  best = typeof value?.best === 'number' && Number.isFinite(value.best) ? value.best : 0;
  if (!g || !Array.isArray(g.board) || !g.board.length) return false;

  const restored = [];
  const seen = new Set();
  g.board.forEach((t) => {
    if (!t || typeof t.v !== 'number') return;
    if (!Number.isInteger(t.r) || !Number.isInteger(t.c)) return;
    if (t.r < 0 || t.r >= SIZE || t.c < 0 || t.c >= SIZE) return;
    const key = `${t.r},${t.c}`;
    if (seen.has(key)) return;
    seen.add(key);
    restored.push({ id: nextId += 1, r: t.r, c: t.c, v: t.v, justMerged: false });
  });
  if (!restored.length) return false;

  tiles = restored;
  score = typeof g.score === 'number' && Number.isFinite(g.score) ? g.score : 0;
  won = Boolean(g.won);
  keepPlaying = Boolean(g.keepPlaying);
  over = !canMove();
  if (over) showOverlay('over');
  return true;
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 260);
}

async function save() {
  try {
    const state = await app.data.get();
    if (!state || !state.ok) return;
    const value = state.value && typeof state.value === 'object' ? state.value : {};
    const next = {
      ...value,
      best,
      game: {
        board: tiles.map((t) => ({ r: t.r, c: t.c, v: t.v })),
        score,
        won,
        keepPlaying,
      },
    };
    const res = await app.data.set(state.revision, next);
    if (!res || !res.ok) el.status.textContent = '成绩暂未保存';
  } catch (err) {
    el.status.textContent = '成绩暂未保存';
  }
}

/* ── 交互 ───────────────────────────── */
window.addEventListener('keydown', (e) => {
  const map = {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
    a: 'left', d: 'right', w: 'up', s: 'down',
    A: 'left', D: 'right', W: 'up', S: 'down',
  };
  const dir = map[e.key];
  if (!dir) return;
  e.preventDefault();
  move(dir);
});

let start = null;

el.board.addEventListener('pointerdown', (e) => {
  start = { x: e.clientX, y: e.clientY };
});

el.board.addEventListener('pointerup', (e) => {
  if (!start) return;
  const dx = e.clientX - start.x;
  const dy = e.clientY - start.y;
  start = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
  else move(dy > 0 ? 'down' : 'up');
});

el.board.addEventListener('pointercancel', () => { start = null; });

el.newGame.addEventListener('click', () => {
  newGame();
});

el.overlayMain.addEventListener('click', () => {
  newGame();
});

el.overlayAlt.addEventListener('click', () => {
  keepPlaying = true;
  hideOverlay();
  if (!canMove()) {
    over = true;
    showOverlay('over');
  }
  scheduleSave();
});

/* ── 启动 ───────────────────────────── */
async function boot() {
  buildCells();
  hideOverlay();
  let restored = false;
  try {
    const state = await app.data.get();
    if (state && state.ok) restored = applyState(state.value || {});
  } catch (err) {
    el.status.textContent = '读取存档失败，已开新局';
  }
  if (!restored) {
    newGame();
  } else {
    render();
    el.status.textContent = won && !keepPlaying ? '已达成 1024，可继续合下去' : '继续上次的进度';
  }
}

boot();
