'use strict';

/* ---------- Page elements and experience state ---------- */
const $ = (selector) => document.querySelector(selector);
const screenStart = $('#screenStart');
const screenMain = $('#screenMain');
const screenNo = $('#screenNo');
const startButton = $('#startBtn');
const yesButton = $('#yesBtn');
const noButton = $('#noBtn');
const retryButton = $('#tryAgainBtn');
const transitionPortal = $("#transitionPortal");
const stage = $('#stageWrap');
const arena = $('#btnArena');
const reaction = $('#subReaction');
const letter = $('#loveNoteCard');
const letterBody = $('#noteBody');
const canvas = $('#fxCanvas');
const context = canvas.getContext('2d');

const TARGET_YES_TAPS = 30;
const COLORS = ['#e32636', '#c8102e', '#fff4f0', '#8b1e3f', '#f3d7dc'];
const TEASES = {
  1: 'rlly?',
  4: 'dayuum',
  8: 'u sure?',
  13: 'like sure sure?',
  19: 'like 100% sure?',
  25: 'hmmmmm',
  29: 'Alr Alr'
};
const FINAL_NOTE =
   'ITS HELLA FUN TO ANNOY YO ASS AUTUMN LOL HAHAHAHA AM STILL CRACKLING WHILE MAKIN THIS SH  but fr tho even tho i annoy u ALOT i love u more than u probably realise ma love ik yo mental health has been kinda fked lately nd i genuinely wish i could do more than just be here through a screen i wanna be there to hold u close make u laugh nd remind u that u dont gotta face everythin alone maybe by the time ur reading this uve already won yo sports performance nd if u did IM SO PROUD OF U BABYY but if not thats alright too cuz the experience matters more than the result ik this lil thing isnt perfect but I LWK COOKED WITH THAT STARTING TRANSITION ima keep making better sh for u cuz seeing u smile genuinely means so much to me nd shaivi please never feel cringe about talking to me abt yo feelings u dont gotta pretend everythin is alr around me i wanna understand u even when i dont get everything right away i love u so so much ma love MUWH MUWH'

const view = { width: innerWidth, height: innerHeight, pixelRatio: 1 };
const particles = [];
const stars = [];
const fallingButtons = [];
let introTimers = [];
let yesTaps = 0;
let swapped = false;
let busy = false;
let ending = false;
let retryTimer = 0;
let endingTimer = 0;

/* ---------- GitHub-hosted song and short interface chimes ---------- */
const backgroundSong = $('#backgroundSong');
class SoundManager {
  constructor() { this.context = null; this.targetVolume = .76; this.fadeFrame = 0; this.fadeToken = 0; }
  tone(note, duration, volume = .04, waveform = 'sine') {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext || !note) return;
    if (!this.context) this.context = new AudioContext();
    if (this.context.state === 'suspended') this.context.resume().catch(() => {});
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = waveform;
    oscillator.frequency.setValueAtTime(440 * 2 ** ((note - 69) / 12), now);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + .02);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + .04);
  }
  fadeTo(volume, duration, onComplete) {
    if (this.fadeFrame) cancelAnimationFrame(this.fadeFrame);
    const token = ++this.fadeToken;
    const startVolume = backgroundSong.volume;
    const startedAt = performance.now();
    const tick = now => {
      if (token !== this.fadeToken) return;
      const progress = Math.min(1, (now - startedAt) / duration);
      const eased = progress * progress * (3 - 2 * progress);
      backgroundSong.volume = startVolume + (volume - startVolume) * eased;
      if (progress < 1) this.fadeFrame = requestAnimationFrame(tick);
      else { this.fadeFrame = 0; if (onComplete) onComplete(); }
    };
    this.fadeFrame = requestAnimationFrame(tick);
  }
  start() {
    if (this.fadeFrame) cancelAnimationFrame(this.fadeFrame);
    this.fadeFrame = 0;
    this.fadeToken++;
    backgroundSong.pause();
    backgroundSong.currentTime = 0;
    backgroundSong.volume = 0;
    const playback = backgroundSong.play();
    if (playback && typeof playback.then === 'function') {
      playback.then(() => this.fadeTo(this.targetVolume, 850)).catch(() => {
        backgroundSong.volume = this.targetVolume;
        reaction.textContent = 'The song could not load—check your connection and try again.';
      });
    } else {
      this.fadeTo(this.targetVolume, 850);
    }
  }
  stop() {
    if (backgroundSong.paused) {
      backgroundSong.currentTime = 0;
      backgroundSong.volume = this.targetVolume;
      return;
    }
    this.fadeTo(0, 900, () => {
      backgroundSong.pause();
      backgroundSong.currentTime = 0;
      backgroundSong.volume = this.targetVolume;
    });
  }  sparkle(step = 0) { this.tone(79 + (step % 10), .2, .04, 'sine'); }
}
const music = new SoundManager();
/* ---------- High-DPI pixel canvas and reusable particles ---------- */
function resizeCanvas() {
  view.width = innerWidth;
  view.height = innerHeight;
  view.pixelRatio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(view.width * view.pixelRatio);
  canvas.height = Math.round(view.height * view.pixelRatio);
  context.setTransform(view.pixelRatio, 0, 0, view.pixelRatio, 0, 0);
  makeStars();
}
function makeStars() {
  stars.length = 0;
  const count = Math.max(28, Math.floor(view.width * view.height / 19000));
  for (let i = 0; i < count; i++) {
    stars.push({
      x: Math.random() * view.width,
      y: Math.random() * view.height,
      size: Math.random() > .8 ? 4 : 2,
      color: i % 3 === 0 ? COLORS[2] : COLORS[0],
      phase: Math.random() * Math.PI * 2,
      glow: Math.random() > .62
    });
  }
}
function addPixelBurst(x, y, count = 18, power = 1) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (.8 + Math.random() * 3.5) * power;
    particles.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - .4,
      size: 2 + Math.floor(Math.random() * 3), color: COLORS[Math.floor(Math.random() * COLORS.length)],
      alpha: 1, fade: .006 + Math.random() * .004, gravity: .006
    });
  }
}
function drawStars(now) {
  if (!screenMain.classList.contains('active')) return;
  for (const star of stars) {
    const pulse = .48 + Math.sin(now * .0015 + star.phase) * .3;
    context.globalAlpha = pulse;
    context.fillStyle = star.color;
    context.shadowColor = star.color;
    context.shadowBlur = star.glow ? 12 : 4;
    context.fillRect(star.x, star.y, star.size, star.size);
    if (star.glow) {
      context.globalAlpha = pulse * .5;
      context.fillRect(star.x - star.size, star.y + star.size / 2, star.size * 3, 1);
      context.fillRect(star.x + star.size / 2, star.y - star.size, 1, star.size * 3);
    }
  }
  context.shadowBlur = 0;
}
function drawParticles() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx; p.y += p.vy; p.vy += p.gravity; p.alpha -= p.fade;
    if (p.alpha <= 0) { particles.splice(i, 1); continue; }
    context.globalAlpha = p.alpha;
    context.fillStyle = p.color;
    context.shadowColor = p.color;
    context.shadowBlur = 5;
    context.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
  }
  context.shadowBlur = 0;
}
function drawFallingButtons() {
  for (let i = fallingButtons.length - 1; i >= 0; i--) {
    const button = fallingButtons[i];
    button.x += button.vx;
    button.y += button.vy;
    button.vy += button.gravity;
    button.angle += button.spin;
    for (let trail = 4; trail >= 0; trail--) {
      const factor = trail * .32;
      context.save();
      context.globalAlpha = trail === 0 ? 1 : .1 / trail;
      context.translate(button.x + button.width / 2 - button.vx * factor,
        button.y + button.height / 2 - button.vy * factor);
      context.rotate(button.angle - button.spin * factor);
      context.fillStyle = button.fill;
      context.fillRect(-button.width / 2, -button.height / 2, button.width, button.height);
      context.strokeStyle = '#fff4f0'; context.lineWidth = 2;
      context.strokeRect(-button.width / 2, -button.height / 2, button.width, button.height);
      context.fillStyle = button.ink;
      context.font = '11px "Press Start 2P", monospace';
      context.textAlign = 'center'; context.textBaseline = 'middle';
      context.fillText(button.label, 0, 1);
      context.restore();
    }
    if (button.y > view.height + 120) fallingButtons.splice(i, 1);
  }
}
function renderFrame(now) {
  context.clearRect(0, 0, view.width, view.height);
  drawStars(now);
  drawParticles();
  drawFallingButtons();
  context.globalAlpha = 1;
  context.shadowBlur = 0;
  requestAnimationFrame(renderFrame);
}

/* ---------- Heart portal intro ---------- */
function clearIntroTimers() {
  for (const timer of introTimers) window.clearTimeout(timer);
  introTimers = [];
}
function laterInIntro(delay, callback) {
  introTimers.push(window.setTimeout(callback, delay));
}
function beginIntro() {
  clearIntroTimers();
  busy = true;
  startButton.classList.add('launching');
  transitionPortal.classList.remove('playing');
  void transitionPortal.offsetWidth;
  transitionPortal.classList.add('playing');
  music.start();

  // The portal covers the screen before the background crossfades in.
  laterInIntro(460, () => {
    screenStart.classList.remove('active');
    screenMain.classList.add('active', 'building');
    positionButtons(true);
  });
  // Reveal the live controls as the oversized heart portal opens.
  laterInIntro(1450, () => {
    screenMain.classList.remove('building');
    stage.classList.remove('arrive');
    void stage.offsetWidth;
    stage.classList.add('arrive');
  });
  laterInIntro(2150, () => {
    transitionPortal.classList.remove('playing');
    startButton.classList.remove('launching');
    busy = false;
    introTimers = [];
  });
}
/* ---------- Centered, animated Yes / No buttons ---------- */
function leaveAfterimage(button) {
  const rect = button.getBoundingClientRect();
  const ghost = button.cloneNode(true);
  ghost.removeAttribute('id');
  ghost.classList.add('button-afterimage');
  Object.assign(ghost.style, {
    left: `${rect.left}px`, top: `${rect.top}px`,
    width: `${rect.width}px`, height: `${rect.height}px`, transition: 'none'
  });
  document.body.appendChild(ghost);
  ghost.addEventListener('animationend', () => ghost.remove(), { once: true });
}
function positionButtons(snap = false) {
  const width = arena.clientWidth;
  const buttonWidth = yesButton.offsetWidth || 126;
  const buttonHeight = yesButton.offsetHeight || 48;
  const gap = 24;
  const left = Math.max(4, (width - buttonWidth * 2 - gap) / 2);
  const right = left + buttonWidth + gap;
  const middle = (arena.clientHeight - buttonHeight) / 2;
  const wave = yesTaps ? Math.sin(yesTaps * .9) * 12 : 0;

  if (snap) {
    yesButton.style.transition = 'none'; noButton.style.transition = 'none';
  } else {
    leaveAfterimage(yesButton); leaveAfterimage(noButton);
  }
  const yesLeft = swapped ? right : left;
  const noLeft = swapped ? left : right;
  yesButton.style.left = `${yesLeft}px`;
  yesButton.style.top = `${middle + (swapped ? -wave : wave)}px`;
  noButton.style.left = `${noLeft}px`;
  noButton.style.top = `${middle + (swapped ? wave : -wave)}px`;
  if (snap) {
    void yesButton.offsetWidth;
    yesButton.style.transition = ''; noButton.style.transition = '';
  }
}
function setVisibleScene(scene) {
  [screenStart, screenMain, screenNo].forEach(screen => screen.classList.toggle('active', screen === scene));
}

/* ---------- User actions ---------- */
startButton.addEventListener('click', beginIntro);
yesButton.addEventListener('click', () => {
  if (busy || ending) return;
  yesTaps++;
  music.sparkle(yesTaps);
  const rect = yesButton.getBoundingClientRect();
  addPixelBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, 14 + yesTaps % 8, 1 + yesTaps / 60);

  if (TEASES[yesTaps]) {
    reaction.textContent = TEASES[yesTaps];
    reaction.style.transform = 'scale(1.08)';
    window.setTimeout(() => { reaction.style.transform = ''; }, 180);
  }
  if (yesTaps >= TARGET_YES_TAPS) { finishQuest(); return; }

  swapped = !swapped;
  const tilt = swapped ? -4 : 4;
  const scale = 1 + (yesTaps % 3) * .03;
  yesButton.style.transform = `scale(${scale}) rotate(${tilt}deg)`;
  noButton.style.transform = `scale(.96) rotate(${-tilt}deg)`;
  positionButtons();
  window.setTimeout(() => {
    if (!ending) {
      yesButton.style.transform = 'scale(1) rotate(0deg)';
      noButton.style.transform = 'scale(1) rotate(0deg)';
    }
  }, 360);
});

noButton.addEventListener('click', () => {
  if (busy || ending) return;
  busy = true;
  music.stop(); music.sparkle(yesTaps + 7);
  const rect = noButton.getBoundingClientRect();
  addPixelBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, 150, .8);
  setVisibleScene(screenNo);
  retryButton.classList.add('hidden');
  window.clearTimeout(retryTimer);
  retryTimer = window.setTimeout(() => {
    retryButton.classList.remove('hidden');
    busy = false;
  }, 2500);
});

retryButton.addEventListener('click', () => {
  if (busy) return;
  window.clearTimeout(retryTimer);
  window.clearTimeout(endingTimer);
  retryTimer = endingTimer = 0;
  yesTaps = 0; swapped = false; ending = false; busy = false; transitionPortal.classList.remove('playing');
  particles.length = 0; fallingButtons.length = 0;
  reaction.textContent = '';
  stage.classList.remove('leave', 'arrive');
  stage.style.display = '';
  yesButton.style.visibility = noButton.style.visibility = 'visible';
  yesButton.style.transform = noButton.style.transform = '';
  positionButtons(true);
  letter.classList.add('hidden');
  letterBody.replaceChildren();
  setVisibleScene(screenStart);
});

/* ---------- 30 taps: button fall and note reveal ---------- */
function finishQuest() {
  ending = true;
  addPixelBurst(view.width / 2, view.height / 2, 42, 1.3);
  const yesRect = yesButton.getBoundingClientRect();
  const noRect = noButton.getBoundingClientRect();
  fallingButtons.push(
    { x: yesRect.left, y: yesRect.top, width: yesRect.width, height: yesRect.height,
      vx: -2.2, vy: -5.2, gravity: .42, angle: 0, spin: -.06, fill: '#c8102e', ink: '#fff', label: 'YES' },
    { x: noRect.left, y: noRect.top, width: noRect.width, height: noRect.height,
      vx: 2.3, vy: -4, gravity: .45, angle: 0, spin: .07, fill: '#fff4f0', ink: '#4a101e', label: 'NO' }
  );
  yesButton.style.visibility = noButton.style.visibility = 'hidden';
  stage.classList.add('leave');
  endingTimer = window.setTimeout(() => {
    stage.style.display = 'none';
    letter.classList.remove('hidden');
    revealLetter();
  }, 1150);
}
function revealLetter() {
  letterBody.replaceChildren();
  const words = FINAL_NOTE.split(' ');
  words.forEach((word, index) => {
    const span = document.createElement('span');
    span.className = 'reveal-word';
    span.textContent = word;
    span.style.animationDelay = `${index * .085}s`;
    letterBody.append(span);
    if (index < words.length - 1) letterBody.append(document.createTextNode(' '));
  });
}

/* ---------- Boot ---------- */
window.addEventListener('resize', () => {
  resizeCanvas();
  if (screenMain.classList.contains('active') && !ending && !busy) positionButtons(true);
});
resizeCanvas();
requestAnimationFrame(renderFrame);













