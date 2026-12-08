// Khaan Strikers — 2 v 2 top-down arcade soccer, written for this entry.
// Canvas primitives only: no images, no network, no outside assets.
// Blue (you + an AI mate) attacks the right goal; red (two AI) attacks
// the left. Ninety seconds on the clock, then the whistle: the match ends
// and the result stands — unless a side reaches three goals first, which
// ends the match on the spot. Sprinting costs stamina; F passes to your
// mate; P pauses the match.

export const W = 960;
export const H = 600;
export const MATCH_SECONDS = 90;
export const WIN_GOALS = 3; // first side to three goals takes the match

// Pitch furniture, measured from the canvas edges.
const GOAL_HALF = 72; // goal-mouth half-height, centred on midfield height
const TOUCH_INSET = 26; // goal-line inset from the left/right edge
const BALL_R = 9;
const MAN_R = 14;
const FRICTION = 0.98; // ball slowdown per frame
const SHOT_POWER = 12;
const PASS_POWER = 9.5;
const SPRINT_MULT = 1.45;
const STAMINA_DRAIN = 30; // per second while sprinting
const STAMINA_REGEN = 20; // per second while not sprinting: a spent
// sprint costs about two seconds of recovery, so sprinting stays a choice
const SPRINT_FLOOR = 15; // stamina below this cannot sprint

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

// A short blip through WebAudio. Guarded twice: silent on the server
// (no window) and silent when the browser has no audio context.
function beep(freq, ms) {
  if (typeof window === 'undefined') return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    beep.ctx = beep.ctx || new Ctx();
    const ctx = beep.ctx;
    if (ctx.state === 'suspended') void ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.07, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + ms / 1000);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + ms / 1000);
  } catch { /* sound is garnish; a silent game is still a game */ }
}

function makePlayer(team, x, y, opts = {}) {
  return {
    team, x, y, vx: 0, vy: 0,
    speed: opts.speed ?? 3.0,
    ai: opts.ai ?? false,
    you: opts.you ?? false,
    home: { x, y },
    kickCd: 0, // ms until this player may shoot or pass again
    stamina: 100,
    sprinting: false,
  };
}

// Fresh match state. Nothing here is shared between matches.
export function createMatch() {
  return {
    phase: 'title', // title | play | goal | over
    blue: 0,
    red: 0,
    clock: MATCH_SECONDS,
    banner: '',
    bannerUntil: 0,
    time: 0, // ms since the page loaded; drives banner expiry
    paused: false, // screenshot presets freeze the world
    userPaused: false, // P key: a real pause, with its own overlay
    ball: { x: W / 2, y: H / 2, vx: 0, vy: 0, trail: [] },
    you: makePlayer('blue', W / 2 - 130, H / 2, { speed: 3.4, you: true }),
    mate: makePlayer('blue', W / 2 - 260, H / 2 - 130, { speed: 3.0, ai: true }),
    foe1: makePlayer('red', W / 2 + 130, H / 2, { speed: 2.8, ai: true }),
    foe2: makePlayer('red', W / 2 + 260, H / 2 + 130, { speed: 2.7, ai: true }),
    keys: new Set(),
    mouse: { x: W / 2, y: H / 2 },
    result: '',
    confetti: [], // goal celebration particles
  };
}

export function allPlayers(m) { return [m.you, m.mate, m.foe1, m.foe2]; }

function kickoffSpots(m, blueKicks) {
  m.ball = { x: W / 2, y: H / 2, vx: 0, vy: 0, trail: [] };
  m.you.x = W / 2 - 130; m.you.y = H / 2; m.you.vx = m.you.vy = 0;
  m.mate.x = W / 2 - 260; m.mate.y = H / 2 - 130; m.mate.vx = m.mate.vy = 0;
  m.foe1.x = W / 2 + 130; m.foe1.y = H / 2; m.foe1.vx = m.foe1.vy = 0;
  m.foe2.x = W / 2 + 260; m.foe2.y = H / 2 + 130; m.foe2.vx = m.foe2.vy = 0;
  if (!blueKicks) {
    // Red restarts: their striker stands on the ball at the centre spot.
    m.foe1.x = W / 2 - 30; m.foe1.y = H / 2;
  }
}

export function startMatch(m) {
  m.phase = 'play';
  m.blue = 0; m.red = 0;
  m.clock = MATCH_SECONDS;
  m.result = '';
  m.banner = '';
  m.confetti = [];
  m.paused = false; // a rematch always starts running, never paused
  m.userPaused = false;
  kickoffSpots(m, true);
}

function showBanner(m, text, ms = 1400) {
  m.banner = text;
  m.bannerUntil = m.time + ms;
}

function burstConfetti(m, x, y, color) {
  for (let i = 0; i < 42; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 1 + Math.random() * 4;
    m.confetti.push({
      x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.5,
      life: 500 + Math.random() * 600,
      color: color ?? (Math.random() < 0.5 ? '#ffd83d' : '#ffffff'),
    });
  }
}

// Pause and resume, only while a match is running. Frozen screenshot
// presets are not a pause: they never set userPaused, so the overlay
// below never appears on a capture.
export function togglePause(m) {
  if (m.phase !== 'play') return;
  m.paused = !m.paused;
  m.userPaused = m.paused;
}

function scoreGoal(m, team) {
  if (team === 'blue') m.blue += 1; else m.red += 1;
  const won = (team === 'blue' ? m.blue : m.red) >= WIN_GOALS;
  m.phase = 'goal';
  showBanner(m, won
    ? (team === 'blue' ? 'GOAL! Blue reaches three — match over!' : 'GOAL! Red reaches three — match over!')
    : (team === 'blue' ? 'GOAL! Blue scores!' : 'GOAL! Red scores!'));
  burstConfetti(m, team === 'blue' ? W - TOUCH_INSET : TOUCH_INSET, H / 2,
    team === 'blue' ? '#7db8ff' : '#ff9a9a');
  beep(team === 'blue' ? 660 : 330, 320);
  setTimeout(() => {
    if (m.phase !== 'goal') return;
    if (won) { fullTime(m); return; } // first to three: no kickoff
    kickoffSpots(m, team === 'red');
    m.phase = 'play';
  }, 1400);
}

function fullTime(m) {
  m.phase = 'over';
  m.result = m.blue > m.red ? `Full time — Blue wins ${m.blue}–${m.red}!`
    : m.red > m.blue ? `Full time — Red wins ${m.red}–${m.blue}.`
    : `Full time — ${m.blue}–${m.red} draw.`;
  showBanner(m, 'FULL TIME', 4000);
  beep(440, 200);
  setTimeout(() => beep(440, 200), 250);
  setTimeout(() => beep(523, 500), 500);
}

// Kick the ball from `man` toward (tx, ty). Only works near the ball.
export function shoot(m, man, tx, ty) {
  if (man.kickCd > 0) return false;
  if (dist(man.x, man.y, m.ball.x, m.ball.y) > MAN_R + BALL_R + 34) return false;
  const dx = tx - m.ball.x;
  const dy = ty - m.ball.y;
  const len = Math.hypot(dx, dy) || 1;
  m.ball.vx = (dx / len) * SHOT_POWER;
  m.ball.vy = (dy / len) * SHOT_POWER;
  man.kickCd = 350;
  beep(220, 70);
  return true;
}

// Pass to your mate: the ball travels toward where the mate is heading.
export function passBall(m, man) {
  if (man.kickCd > 0) return false;
  if (dist(man.x, man.y, m.ball.x, m.ball.y) > MAN_R + BALL_R + 34) return false;
  const mate = man.team === 'blue' ? m.mate : m.foe1;
  const tx = mate.x + mate.vx * 12;
  const ty = mate.y + mate.vy * 12;
  const dx = tx - m.ball.x;
  const dy = ty - m.ball.y;
  const len = Math.hypot(dx, dy) || 1;
  m.ball.vx = (dx / len) * PASS_POWER;
  m.ball.vy = (dy / len) * PASS_POWER;
  man.kickCd = 500;
  beep(520, 60);
  return true;
}

function moveToward(man, tx, ty, dt) {
  const dx = tx - man.x;
  const dy = ty - man.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) { man.vx *= 0.8; man.vy *= 0.8; return; }
  const s = man.speed * dt * (man.sprinting ? SPRINT_MULT : 1);
  man.vx = (dx / d) * s;
  man.vy = (dy / d) * s;
}

// One AI brain. The chaser hunts the ball; the mate supports upfield when
// the human is closer; the spare red holds the line to its own goal.
function aiThink(m, man, dt) {
  const b = m.ball;
  const attackX = man.team === 'blue' ? W - TOUCH_INSET : TOUCH_INSET;
  const defendX = man.team === 'blue' ? TOUCH_INSET : W - TOUCH_INSET;
  const dBall = dist(man.x, man.y, b.x, b.y);
  let chase = false;
  if (man === m.mate) {
    chase = dBall < dist(m.you.x, m.you.y, b.x, b.y);
  } else {
    const partner = man === m.foe1 ? m.foe2 : m.foe1;
    chase = dBall <= dist(partner.x, partner.y, b.x, b.y);
  }
  if (chase) {
    if (dBall < MAN_R + BALL_R + 30 && Math.abs(b.x - attackX) < 430) {
      shoot(m, man, attackX, H / 2 + (Math.random() * 60 - 30));
    } else {
      moveToward(man, b.x, b.y, dt);
    }
  } else if (man === m.mate) {
    moveToward(man, clamp(b.x + 150, 150, W - 150),
      b.y < H / 2 ? H / 2 + 150 : H / 2 - 150, dt);
  } else {
    moveToward(man, (b.x + defendX) / 2, H / 2 + (man === m.foe2 ? 90 : -90), dt);
  }
}

function stepPlayer(man, dt) {
  man.x = clamp(man.x + man.vx * dt, MAN_R + 4, W - MAN_R - 4);
  man.y = clamp(man.y + man.vy * dt, MAN_R + 4, H - MAN_R - 4);
  if (man.kickCd > 0) man.kickCd -= dt * 16.7;
  // Stamina: sprinting drains it, resting refills it.
  if (man.sprinting && man.stamina > 0) {
    man.stamina = Math.max(0, man.stamina - (STAMINA_DRAIN * dt) / 60);
  } else {
    man.stamina = Math.min(100, man.stamina + (STAMINA_REGEN * dt) / 60);
  }
}

function stepBall(m, dt) {
  const b = m.ball;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.vx *= Math.pow(FRICTION, dt);
  b.vy *= Math.pow(FRICTION, dt);
  if (Math.abs(b.vx) < 0.05) b.vx = 0;
  if (Math.abs(b.vy) < 0.05) b.vy = 0;
  // Trail for the render: the last few spots, newest first.
  b.trail.unshift({ x: b.x, y: b.y });
  if (b.trail.length > 7) b.trail.pop();
  // Top and bottom walls always bounce.
  if (b.y < BALL_R + 2) { b.y = BALL_R + 2; b.vy = Math.abs(b.vy); }
  if (b.y > H - BALL_R - 2) { b.y = H - BALL_R - 2; b.vy = -Math.abs(b.vy); }
  // Goal lines: inside the mouth it is a goal, outside it the wall bounces.
  if (b.x < TOUCH_INSET + BALL_R) {
    if (Math.abs(b.y - H / 2) < GOAL_HALF) { scoreGoal(m, 'red'); return; }
    b.x = TOUCH_INSET + BALL_R; b.vx = Math.abs(b.vx);
  }
  if (b.x > W - TOUCH_INSET - BALL_R) {
    if (Math.abs(b.y - H / 2) < GOAL_HALF) { scoreGoal(m, 'blue'); return; }
    b.x = W - TOUCH_INSET - BALL_R; b.vx = -Math.abs(b.vx);
  }
  // Players push the ball (dribbling) instead of passing through it.
  for (const man of allPlayers(m)) {
    const d = dist(man.x, man.y, b.x, b.y);
    const min = MAN_R + BALL_R;
    if (d > 0 && d < min) {
      const nx = (b.x - man.x) / d;
      const ny = (b.y - man.y) / d;
      b.x = man.x + nx * min;
      b.y = man.y + ny * min;
      b.vx += man.vx * 0.9;
      b.vy += man.vy * 0.9;
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > 7) { b.vx = (b.vx / sp) * 7; b.vy = (b.vy / sp) * 7; }
    }
  }
}

function stepConfetti(m, dtMs) {
  for (const p of m.confetti) {
    p.x += p.vx * dtMs / 16.7;
    p.y += p.vy * dtMs / 16.7;
    p.vy += 0.12;
    p.life -= dtMs;
  }
  m.confetti = m.confetti.filter((p) => p.life > 0 && p.y < H + 20);
}

export function step(m, dtMs) {
  const dt = Math.min(dtMs / 16.7, 3); // frames, capped after a tab switch
  m.time += dtMs;
  stepConfetti(m, dtMs);
  if (m.phase !== 'play' || m.paused) return;
  m.clock -= dtMs / 1000;
  if (m.clock <= 0) { m.clock = 0; fullTime(m); return; }
  // Human movement: WASD / arrows, Shift to sprint while stamina lasts.
  const k = m.keys;
  const mx = (k.has('arrowright') || k.has('d') ? 1 : 0) - (k.has('arrowleft') || k.has('a') ? 1 : 0);
  const my = (k.has('arrowdown') || k.has('s') ? 1 : 0) - (k.has('arrowup') || k.has('w') ? 1 : 0);
  m.you.sprinting = (k.has('shift')) && m.you.stamina > SPRINT_FLOOR && (mx !== 0 || my !== 0);
  if (mx || my) {
    const len = Math.hypot(mx, my);
    const sp = m.you.speed * dt * (m.you.sprinting ? SPRINT_MULT : 1);
    m.you.vx = (mx / len) * sp;
    m.you.vy = (my / len) * sp;
  } else {
    m.you.vx *= 0.7; m.you.vy *= 0.7;
  }
  aiThink(m, m.mate, dt);
  aiThink(m, m.foe1, dt);
  aiThink(m, m.foe2, dt);
  for (const man of allPlayers(m)) stepPlayer(man, dt);
  stepBall(m, dt);
}

// ---- rendering: canvas primitives only ----

function drawField(ctx) {
  ctx.fillStyle = '#2f8f4a';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#2b8343';
  for (let i = 0; i < 8; i++) {
    if (i % 2 === 0) ctx.fillRect((i * W) / 8, 0, W / 8, H);
  }
  ctx.strokeStyle = 'rgba(255,255,255,.85)';
  ctx.lineWidth = 3;
  ctx.strokeRect(TOUCH_INSET, 30, W - 2 * TOUCH_INSET, H - 60);
  ctx.beginPath();
  ctx.moveTo(W / 2, 30); ctx.lineTo(W / 2, H - 30);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 70, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(W / 2, H / 2, 5, 0, Math.PI * 2); ctx.fill();
  // Penalty areas and corner arcs.
  ctx.strokeRect(TOUCH_INSET, H / 2 - 110, 110, 220);
  ctx.strokeRect(W - TOUCH_INSET - 110, H / 2 - 110, 110, 220);
  for (const [cx, cy] of [[TOUCH_INSET, 30], [W - TOUCH_INSET, 30], [TOUCH_INSET, H - 30], [W - TOUCH_INSET, H - 30]]) {
    ctx.beginPath(); ctx.arc(cx, cy, 14, 0, Math.PI * 2); ctx.stroke();
  }
  // Goals: white frames with a net, just outside the touchlines.
  for (const side of [0, 1]) {
    const left = side === 0;
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    ctx.fillRect(left ? 0 : W - 18, H / 2 - GOAL_HALF, 18, GOAL_HALF * 2);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 4;
    ctx.strokeRect(left ? 2 : W - 20, H / 2 - GOAL_HALF, 18, GOAL_HALF * 2);
    ctx.strokeStyle = 'rgba(255,255,255,.4)';
    ctx.lineWidth = 1;
    for (let y = H / 2 - GOAL_HALF + 14; y < H / 2 + GOAL_HALF; y += 14) {
      ctx.beginPath(); ctx.moveTo(left ? 2 : W - 20, y); ctx.lineTo(left ? 20 : W - 2, y); ctx.stroke();
    }
  }
}

function drawPlayer(ctx, man) {
  ctx.beginPath();
  ctx.arc(man.x, man.y, MAN_R, 0, Math.PI * 2);
  ctx.fillStyle = man.team === 'blue' ? '#1f6feb' : '#e03131';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,.9)';
  ctx.stroke();
  if (man.you) {
    ctx.beginPath(); ctx.arc(man.x, man.y, MAN_R - 5, 0, Math.PI * 2);
    ctx.fillStyle = '#fff'; ctx.fill();
    // Stamina bar over your head: green while fresh, red when spent.
    const bw = 30;
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.fillRect(man.x - bw / 2, man.y - MAN_R - 12, bw, 5);
    ctx.fillStyle = man.stamina > 25 ? '#7dff8a' : '#ff5b5b';
    ctx.fillRect(man.x - bw / 2 + 1, man.y - MAN_R - 11,
      (bw - 2) * Math.max(0, man.stamina) / 100, 3);
  }
  // Shirt number and role tag under each player.
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tag = man.you ? 'YOU' : man.team === 'blue' ? 'MATE' : 'RED';
  ctx.fillText(tag, man.x, man.y + MAN_R + 11);
}

function drawBall(ctx, b) {
  // Motion trail so the ball reads at speed.
  for (let i = b.trail.length - 1; i >= 1; i--) {
    const p = b.trail[i];
    ctx.beginPath();
    ctx.arc(p.x, p.y, BALL_R * (1 - i / b.trail.length) * 0.7, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${0.25 * (1 - i / b.trail.length)})`;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#222';
  ctx.stroke();
  ctx.fillStyle = '#222';
  ctx.beginPath(); ctx.arc(b.x, b.y, 3, 0, Math.PI * 2); ctx.fill();
}

function drawConfetti(ctx, m) {
  for (const p of m.confetti) {
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - 3, p.y - 2, 6, 4);
  }
}

export function render(m, ctx) {
  drawField(ctx);
  for (const man of allPlayers(m)) drawPlayer(ctx, man);
  drawBall(ctx, m.ball);
  drawConfetti(ctx, m);
  // Pause overlay: only for a real P-key pause, never for a frozen
  // screenshot preset (those set paused without userPaused).
  if (m.userPaused && m.phase === 'play') {
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', W / 2, H / 2 - 14);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('Press P to resume', W / 2, H / 2 + 28);
  }
  // Aim hint: a faint dashed line from the ball toward the mouse while
  // the player is close enough to shoot.
  if (m.phase === 'play' && dist(m.you.x, m.you.y, m.ball.x, m.ball.y) < MAN_R + BALL_R + 34) {
    ctx.strokeStyle = 'rgba(255,255,255,.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(m.ball.x, m.ball.y);
    ctx.lineTo(m.mouse.x, m.mouse.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

export function clockText(m) {
  const s = Math.max(0, Math.ceil(m.clock));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
