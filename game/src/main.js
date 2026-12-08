// Boot: title screen first, or a frozen screenshot preset when ?shot=
// names one (kickoff, play, goal, win). Presets pin the clock and the
// players so a capture shows the match at its best, every time.

import { createMatch, startMatch, step, render, clockText, shoot, passBall, togglePause, W, H } from './game.js';

const canvas = document.getElementById('pitch');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const ovTitle = document.getElementById('ovtitle');
const ovText = document.getElementById('ovtext');
const ovHelp = document.getElementById('ovhelp');
const startBtn = document.getElementById('start');
const scoreEl = document.getElementById('score');
const clockEl = document.getElementById('clock');
const staminaFill = document.getElementById('stamina-fill');
const bannerEl = document.getElementById('banner');
const restartBtn = document.getElementById('restart');

const m = createMatch();
const shot = new URLSearchParams(location.search).get('shot');

function showOverlay(title, text, help, button) {
  ovTitle.textContent = title;
  ovText.textContent = text;
  ovHelp.innerHTML = help;
  startBtn.textContent = button;
  overlay.classList.remove('hidden');
}

function hideOverlay() { overlay.classList.add('hidden'); }

function syncHud() {
  scoreEl.textContent = `BLUE ${m.blue} – ${m.red} RED`;
  clockEl.textContent = clockText(m);
  staminaFill.style.width = `${Math.round(m.you.stamina)}%`;
  staminaFill.classList.toggle('low', m.you.stamina < 25);
  bannerEl.style.display = m.banner && m.time < m.bannerUntil ? 'block' : 'none';
  bannerEl.textContent = m.banner;
  if (m.phase === 'over') {
    showOverlay('Full time', m.result, 'Press R or the button below for a rematch.', 'Play again');
  }
}

function kickOff() {
  hideOverlay();
  startMatch(m);
  syncHud();
}

startBtn.addEventListener('click', kickOff);
restartBtn.addEventListener('click', () => {
  if (m.phase === 'title') return;
  kickOff();
});

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (k === 'r') { kickOff(); return; }
  if (k === ' ' || k === 'enter') {
    if (m.phase === 'title' || m.phase === 'over') { kickOff(); return; }
    if (m.phase === 'play') shoot(m, m.you, m.mouse.x, m.mouse.y);
    return;
  }
  if (k === 'f' && m.phase === 'play') { passBall(m, m.you); return; }
  if (k === 'p' && m.phase === 'play') { togglePause(m); return; }
  m.keys.add(k);
});
window.addEventListener('keyup', (e) => m.keys.delete(e.key.toLowerCase()));

function pointerPos(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) / r.width) * W,
    y: ((e.clientY - r.top) / r.height) * H,
  };
}
canvas.addEventListener('mousemove', (e) => { m.mouse = pointerPos(e); });
canvas.addEventListener('mousedown', (e) => {
  m.mouse = pointerPos(e);
  if (m.phase === 'play') shoot(m, m.you, m.mouse.x, m.mouse.y);
});

// ---- screenshot presets: frozen, deterministic, no clock drift ----
function applyShot() {
  if (shot === 'play') {
    startMatch(m);
    m.blue = 2; m.red = 1; m.clock = 38;
    // Ball on the striker's foot, aim line level toward the right goal.
    m.ball.x = 655; m.ball.y = 300; m.ball.vx = 2; m.ball.vy = 0;
    m.you.x = 595; m.you.y = 300;
    m.mate.x = 470; m.mate.y = 150;
    m.foe1.x = 715; m.foe1.y = 325;
    m.foe2.x = 830; m.foe2.y = 170;
    m.mouse = { x: 935, y: 300 };
    m.paused = true;
  } else if (shot === 'goal') {
    startMatch(m);
    m.blue = 2; m.red = 0; m.clock = 61;
    m.ball.x = 938; m.ball.y = 300; m.ball.vx = 0; m.ball.vy = 0;
    m.you.x = 795; m.you.y = 285;
    m.banner = 'GOAL! Blue scores!';
    m.bannerUntil = Infinity;
    m.paused = true;
  } else if (shot === 'win') {
    startMatch(m);
    m.phase = 'over';
    m.blue = 3; m.red = 1; m.clock = 0;
    m.result = 'Full time — Blue wins 3–1!';
    m.banner = 'FULL TIME';
    m.bannerUntil = Infinity;
    m.paused = true;
  }
  // 'kickoff' (or none) leaves the title screen as-is.
}

if (shot) {
  applyShot();
  if (shot === 'play' || shot === 'goal' || shot === 'win') hideOverlay();
  syncHud();
  // syncHud reopens the full-time overlay for 'win'; hide it again so the
  // capture shows the pitch and the FULL TIME banner, not the menu.
  if (shot === 'win') hideOverlay();
  render(m, ctx);
} else {
  showOverlay(
    'Khaan Strikers',
    '2 v 2 arcade soccer. You are the blue striker with the white band.',
    'Move: WASD / arrow keys &nbsp;·&nbsp; Shoot: Space or click toward the goal &nbsp;·&nbsp; Pass: F &nbsp;·&nbsp; Sprint: Shift &nbsp;·&nbsp; Pause: P<br>First to three goals — or the final whistle — wins. 90-second match.',
    'Kick off',
  );
  render(m, ctx);
  let last = performance.now();
  const loop = (now) => {
    step(m, now - last);
    last = now;
    render(m, ctx);
    syncHud();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
