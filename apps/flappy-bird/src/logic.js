// 扑腾小鸟：物理、管道与碰撞，纯逻辑不依赖 DOM。

export const CONFIG = {
  W: 360,
  H: 600,
  groundH: 46,
  birdX: 96,
  birdR: 13,
  hitR: 12,      // 碰撞判定略小于视觉半径，手感更宽容
  gravity: 1380,
  flapV: -418,
  maxFall: 720,
  pipeW: 58,
  gapStart: 182,
  gapMin: 150,
  speed: 144,
  speedMax: 200,
  spacing: 240,
  maxJump: 118,   // 相邻两根管道缺口中心的最大落差
  margin: 66
};

let seed = 20261123;
function rnd() {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
}

export function createGame(best) {
  return {
    state: 'ready',
    t: 0,
    birdY: CONFIG.H * 0.45,
    vy: 0,
    rot: 0,
    pipes: [],
    score: 0,
    best: best || 0,
    newBest: false,
    shake: 0,
    wing: 0
  };
}

function spawn(g, x) {
  const gap = Math.max(CONFIG.gapMin, CONFIG.gapStart - g.score * 1.6);
  const minC = CONFIG.margin + gap / 2;
  const maxC = CONFIG.H - CONFIG.groundH - CONFIG.margin - gap / 2;
  let gapY = minC + rnd() * Math.max(1, maxC - minC);
  const prev = g.pipes[g.pipes.length - 1];
  if (prev) {
    gapY = Math.max(prev.gapY - CONFIG.maxJump, Math.min(prev.gapY + CONFIG.maxJump, gapY));
  }
  gapY = Math.max(minC, Math.min(maxC, gapY));
  g.pipes.push({ x, gapY, gap, scored: false });
}

export function startRun(g) {
  g.state = 'run';
  g.t = 0;
  g.birdY = CONFIG.H * 0.45;
  g.vy = 0;
  g.rot = 0;
  g.pipes = [];
  g.score = 0;
  g.newBest = false;
  g.shake = 0;
  spawn(g, CONFIG.W + 60);
}

export function flap(g) {
  if (g.state === 'ready') {
    startRun(g);
  }
  if (g.state === 'run') {
    g.vy = CONFIG.flapV;
    g.wing = 1;
  }
}

function circleHitsRect(cx, cy, r, rx, ry, rw, rh) {
  const nx = Math.max(rx, Math.min(cx, rx + rw));
  const ny = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

// 返回 'score' | 'over' | null
export function update(g, dt) {
  if (dt > 0.05) dt = 0.05;
  g.t += dt;
  g.wing = Math.max(0, g.wing - dt * 4);
  if (g.shake > 0) g.shake = Math.max(0, g.shake - dt * 3);

  if (g.state === 'ready') {
    g.birdY = CONFIG.H * 0.45 + Math.sin(g.t * 2.6) * 9;
    return null;
  }
  if (g.state !== 'run') return null;

  g.vy = Math.min(CONFIG.maxFall, g.vy + CONFIG.gravity * dt);
  g.birdY += g.vy * dt;

  const targetRot = Math.max(-0.45, Math.min(1.15, g.vy / 620));
  g.rot += (targetRot - g.rot) * Math.min(1, dt * 9);

  const speed = Math.min(CONFIG.speedMax, CONFIG.speed + g.score * 2.4);

  let scored = null;
  for (let i = g.pipes.length - 1; i >= 0; i--) {
    const p = g.pipes[i];
    p.x -= speed * dt;
    if (p.x + CONFIG.pipeW < -20) {
      g.pipes.splice(i, 1);
      continue;
    }
    if (!p.scored && p.x + CONFIG.pipeW < CONFIG.birdX) {
      p.scored = true;
      g.score++;
      scored = 'score';
    }
  }

  const last = g.pipes[g.pipes.length - 1];
  if (!last || last.x < CONFIG.W - CONFIG.spacing) {
    spawn(g, CONFIG.W + 30);
  }

  const groundTop = CONFIG.H - CONFIG.groundH;
  if (g.birdY + CONFIG.birdR > groundTop) {
    g.birdY = groundTop - CONFIG.birdR;
    return end(g);
  }
  if (g.birdY - CONFIG.birdR < 0) {
    g.birdY = CONFIG.birdR;
    g.vy = 0;
  }

  for (let i = 0; i < g.pipes.length; i++) {
    const p = g.pipes[i];
    const topH = p.gapY - p.gap / 2;
    const botY = p.gapY + p.gap / 2;
    if (circleHitsRect(CONFIG.birdX, g.birdY, CONFIG.hitR, p.x, -40, CONFIG.pipeW, topH + 40)) {
      return end(g);
    }
    if (circleHitsRect(CONFIG.birdX, g.birdY, CONFIG.hitR, p.x, botY, CONFIG.pipeW, groundTop - botY)) {
      return end(g);
    }
  }

  return scored;
}

function end(g) {
  g.state = 'over';
  g.shake = 1;
  if (g.score > g.best) {
    g.best = g.score;
    g.newBest = true;
  }
  return 'over';
}
