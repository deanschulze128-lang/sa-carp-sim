const canvas = document.getElementById('rod-canvas');
const ctx = canvas.getContext('2d');

// UI Elements
const tensionFill = document.getElementById('tension-fill');
const distReadout = document.getElementById('dist-readout');
const dragSlider = document.getElementById('drag-slider');
const dragValue = document.getElementById('drag-value');
const dragFill = document.getElementById('drag-fill');
const dragNotches = document.getElementById('drag-notches');
const rodPad = document.getElementById('rod-pad');
const rodPadSub = document.getElementById('rod-pad-sub');
const actionPrompt = document.getElementById('action-prompt');
const reelRing = document.getElementById('reel-ring');
const reelWheel = document.getElementById('reel-wheel');
const catchModal = document.getElementById('catch-modal');
const infoModal = document.getElementById('info-modal');

// Populate drag notches
for (let i = 0; i < 16; i++) {
  dragNotches.appendChild(document.createElement('span'));
}

// Persistent Save
const defaultSave = { rands: 0, catches: 0, pb: 0, pbSpecies: '-' };
let save = JSON.parse(localStorage.getItem('sa_carp_save') || 'null') || { ...defaultSave };

function persistSave() {
  localStorage.setItem('sa_carp_save', JSON.stringify(save));
}

// Game State
const state = {
  phase: 'IDLE', // IDLE | WAITING | BITE | FIGHTING | LANDED
  distance: 0,
  tension: 0, // 0 to 100
  dragKg: 6.5,
  reelAngle: 0,
  reeling: false,
  fishRunning: false,
  fishStuck: false,
  fishWeight: 0,
  fishSpecies: 'Common Carp',
  biteTimer: 0,
  stateTimer: 0,
  rodPumpOffset: 0,
  lastClickTime: 0
};

const speciesList = [
  { name: 'Common Carp', min: 2.2, max: 14.5, weight: 45 },
  { name: 'Mirror Carp', min: 3.0, max: 16.0, weight: 25 },
  { name: 'Grass Carp', min: 3.5, max: 13.0, weight: 15 },
  { name: 'Barbel (Catfish)', min: 4.0, max: 19.0, weight: 10 },
  { name: 'Smallmouth Yellowfish', min: 1.5, max: 6.2, weight: 5 }
];

// Web Audio API (no MP3 files needed)
let audioCtx = null;
function initAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

function playBeep(freq = 1650, duration = 0.08, vol = 0.12) {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'square';
  osc.frequency.value = freq;
  gain.gain.value = vol;
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

function playDragClick() {
  const now = performance.now();
  if (now - state.lastClickTime < 65) return;
  state.lastClickTime = now;
  playBeep(2400, 0.015, 0.04);
}

// Canvas Sizing
function resize() {
  canvas.width = window.innerWidth * window.devicePixelRatio;
  canvas.height = window.innerHeight * window.devicePixelRatio;
  ctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// Controls
dragSlider.addEventListener('input', () => {
  state.dragKg = parseFloat(dragSlider.value);
  dragValue.textContent = state.dragKg.toFixed(1);
  dragFill.style.width = `${(state.dragKg / 10) * 100}%`;
});

function pickFish() {
  let r = Math.random() * 100;
  let chosen = speciesList[0];
  for (const s of speciesList) {
    if (r < s.weight) { chosen = s; break; }
    r -= s.weight;
  }
  state.fishSpecies = chosen.name;
  state.fishWeight = +(chosen.min + Math.random() * (chosen.max - chosen.min)).toFixed(2);
}

function startCast() {
  initAudio();
  state.distance = Math.floor(32 + Math.random() * 28);
  state.tension = 18;
  state.phase = 'WAITING';
  state.biteTimer = 2.0 + Math.random() * 2.5;
  actionPrompt.textContent = 'WAITING FOR BITE...';
  playBeep(520, 0.1, 0.08);
}

function triggerBite() {
  pickFish();
  state.phase = 'BITE';
  actionPrompt.textContent = 'STRIKE! SPIN REEL!';
  playBeep(1850, 0.18, 0.16);
  setTimeout(() => playBeep(1850, 0.18, 0.16), 220);
}

function handleReelDown(e) {
  e.preventDefault();
  initAudio();
  if (state.phase === 'IDLE') {
    startCast();
    return;
  }
  if (state.phase === 'BITE') {
    state.phase = 'FIGHTING';
    state.tension = 48;
    state.fishRunning = false;
    state.fishStuck = false;
    state.stateTimer = 2.2;
  }
  state.reeling = true;
}

function handleReelUp() {
  state.reeling = false;
}

reelRing.addEventListener('pointerdown', handleReelDown);
window.addEventListener('pointerup', handleReelUp);
window.addEventListener('pointercancel', handleReelUp);

// Rod Pump Pad (pull down to lift)
let pumpStartY = null;
rodPad.addEventListener('pointerdown', (e) => {
  initAudio();
  pumpStartY = e.clientY;
  rodPad.classList.add('active');
});

rodPad.addEventListener('pointermove', (e) => {
  if (pumpStartY === null || state.phase !== 'FIGHTING') return;
  if (e.clientY - pumpStartY > 28) {
    pumpStartY = null;
    performPump();
  }
});

rodPad.addEventListener('pointerup', () => {
  if (pumpStartY !== null && state.phase === 'FIGHTING') {
    performPump(); // Also allow quick tap to pump
  }
  pumpStartY = null;
  rodPad.classList.remove('active');
});

function performPump() {
  state.rodPumpOffset = -28;
  playBeep(380, 0.06, 0.06);
  if (state.fishStuck) {
    state.fishStuck = false;
    state.distance = Math.max(1, state.distance - 2.5);
    state.tension = Math.max(30, state.tension - 12);
    rodPadSub.textContent = 'pumped free!';
    setTimeout(() => rodPadSub.textContent = 'pull down to lift', 700);
  } else {
    state.distance = Math.max(1, state.distance - 1.2);
  }
}

// Modals & Reset
document.getElementById('btn-close').addEventListener('click', () => {
  state.phase = 'IDLE';
  state.distance = 0;
  state.tension = 0;
  state.reeling = false;
  actionPrompt.textContent = 'TAP REEL TO CAST';
});

document.getElementById('btn-cast-again').addEventListener('click', () => {
  catchModal.classList.add('hidden');
  startCast();
});

document.getElementById('btn-info').addEventListener('click', () => {
  document.getElementById('stats-summary').innerHTML =
    `Catches: <b>${save.catches}</b><br>Total Rands: <b>R${save.rands}</b><br>Personal Best: <b>${save.pb} kg</b> (${save.pbSpecies})`;
  infoModal.classList.remove('hidden');
});

document.getElementById('btn-close-info').addEventListener('click', () => {
  infoModal.classList.add('hidden');
});

// Rod & Line Drawing (Dynamic Bezier Curve)
function drawRodAndLine() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  ctx.clearRect(0, 0, w, h);

  const baseX = w * 0.74;
  const baseY = h + 10;
  const bend = (state.tension / 100) * 140 + state.rodPumpOffset;
  const tipX = baseX + 20 + bend * 0.35;
  const tipY = h * 0.21 + bend * 0.65;
  const ctrlX = baseX + 4;
  const ctrlY = h * 0.26;

  // Golden Fishing Line
  if (state.distance > 0) {
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    const waterX = w * 0.94;
    const waterY = h * 0.42;
    ctx.lineTo(waterX, waterY);
    ctx.strokeStyle = 'rgba(235, 198, 108, 0.85)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Matte-Black Rod Blank
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
  ctx.strokeStyle = '#0d0e0f';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Rod Guides
  for (const t of [0.25, 0.48, 0.68, 0.85]) {
    const gx = (1 - t) * (1 - t) * baseX + 2 * (1 - t) * t * ctrlX + t * t * tipX;
    const gy = (1 - t) * (1 - t) * baseY + 2 * (1 - t) * t * ctrlY + t * t * tipY;
    ctx.beginPath();
    ctx.arc(gx - 5, gy, 5, 0, Math.PI * 2);
    ctx.strokeStyle = '#1b1d1e';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
}

// Main Game Loop
let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  // Smooth rod pump recovery
  state.rodPumpOffset += (0 - state.rodPumpOffset) * Math.min(1, dt * 8);

  if (state.phase === 'WAITING') {
    state.biteTimer -= dt;
    if (state.biteTimer <= 0) triggerBite();
  } else if (state.phase === 'FIGHTING') {
    state.stateTimer -= dt;
    if (state.stateTimer <= 0) {
      const r = Math.random();
      state.fishRunning = r < 0.35;
      state.fishStuck = !state.fishRunning && r < 0.68;
      state.stateTimer = 1.6 + Math.random() * 1.8;
    }

    const dragFactor = state.dragKg / 6.5;

    if (state.fishRunning) {
      actionPrompt.textContent = 'FISH RUNNING! EASE DRAG';
      state.tension += (24 * dragFactor) * dt;
      state.distance += (3.8 / dragFactor) * dt;
      playDragClick();
    } else if (state.fishStuck) {
      actionPrompt.textContent = 'STUCK: pump it';
      state.tension += (state.reeling ? 18 : 2) * dt;
    } else {
      actionPrompt.textContent = state.reeling ? 'REELING IN!' : 'SPIN REEL!';
      if (state.reeling) {
        const speed = 3.2 + dragFactor * 2.2;
        state.distance = Math.max(0, state.distance - speed * dt);
        state.tension += (10 * dragFactor) * dt;
        state.reelAngle += 420 * dt;
        playDragClick();
      } else {
        state.tension -= 18 * dt;
      }
    }

    state.tension = Math.max(0, Math.min(100, state.tension));

    // Snap check
    if (state.tension >= 99) {
      state.phase = 'IDLE';
      state.distance = 0;
      state.tension = 0;
      actionPrompt.textContent = 'LINE SNAPPED! TAP REEL';
      playBeep(200, 0.35, 0.14);
    } else if (state.distance <= 0.5) {
      // Landed!
      state.phase = 'LANDED';
      state.reeling = false;
      const reward = Math.round(state.fishWeight * 28);
      save.rands += reward;
      save.catches += 1;
      const isPB = state.fishWeight > save.pb;
      if (isPB) {
        save.pb = state.fishWeight;
        save.pbSpecies = state.fishSpecies;
      }
      persistSave();

      document.getElementById('catch-species').textContent = state.fishSpecies;
      document.getElementById('catch-weight').textContent = `${state.fishWeight} kg`;
      document.getElementById('catch-pb').style.display = isPB ? 'block' : 'none';
      document.getElementById('total-rands').textContent = save.rands;
      catchModal.classList.remove('hidden');
      playBeep(880, 0.12, 0.12);
      setTimeout(() => playBeep(1320, 0.2, 0.14), 140);
    }
  }

  // Update UI
  tensionFill.style.width = `${state.tension}%`;
  distReadout.textContent = `${Math.round(state.distance)} m`;
  reelWheel.style.transform = `rotate(${state.reelAngle}deg)`;

  drawRodAndLine();
  requestAnimationFrame(loop);
}

actionPrompt.textContent = 'TAP REEL TO CAST';
requestAnimationFrame(loop);

const venues = {
  vaal: { name: 'Vaal Dam', skyTop: '#4c5154', horizon: '#c9b79c', water: '#c8cec5', biteMult: 1.0 },
  bloemhof: { name: 'Bloemhof', skyTop: '#5b5248', horizon: '#d8b48a', water: '#c7beae', biteMult: 1.15 },
  loskop: { name: 'Loskop', skyTop: '#3e4d4a', horizon: '#a8b5a6', water: '#b4c2ba', biteMult: 0.95 }
};

const ripples = [];
function spawnRipple(x, y, strength = 1) {
  ripples.push({ x, y, r: 4, maxR: 55 * strength, alpha: 0.65 * strength });
}

function drawRipples(dt, w, h) {
  const waterY = h * 0.42;
  for (let i = ripples.length - 1; i >= 0; i--) {
    const rp = ripples[i];
    rp.r += dt * 42;
    rp.alpha -= dt * 0.45;
    if (rp.alpha <= 0 || rp.r > rp.maxR) {
      ripples.splice(i, 1);
      continue;
    }
    ctx.beginPath();
    ctx.ellipse(rp.x, waterY + (rp.y - waterY) * 0.35, rp.r * 1.8, rp.r * 0.32, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 255, 255, ${rp.alpha.toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}