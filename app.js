/* ── SYSTO 3D Solar System Presentation · app.js ──────────────────────────
   Handles chapter navigation, left rail dots, keyboard stepping, "Stop the motion"
   toggle, device/reduced-motion gating, and lazy import of scene.js. */

const CHAPTERS = [
  { id: 'ch-1',  name: 'Hero',                                 hi: '#34D399', mid: '#065F46' },
  { id: 'ch-2',  name: 'Why This, Why Now',                    hi: '#FBBF24', mid: '#92400E' },
  { id: 'ch-3',  name: 'What It Is',                           hi: '#2DD4BF', mid: '#115E59' },
  { id: 'ch-4',  name: '01 — My Week & Team Schedule',         hi: '#6EE7B7', mid: '#047857' },
  { id: 'ch-5',  name: '02 — Shift Swap Market',               hi: '#60A5FA', mid: '#1E3A8A' },
  { id: 'ch-6',  name: '03 — Live Board Observatory',          hi: '#34D399', mid: '#064E3B' },
  { id: 'ch-7',  name: '04 — Role-Gated Incidents & Impact',   hi: '#F59E0B', mid: '#78350F' },
  { id: 'ch-8',  name: '05 — Task Handover & Leave Calendar',  hi: '#C084FC', mid: '#581C87' },
  { id: 'ch-9',  name: '06 — Break Timer & Desk Wellness',     hi: '#5EEAD4', mid: '#0F766E' },
  { id: 'ch-10', name: 'Proof & Comparison',                   hi: '#CBD5E1', mid: '#1E293B' },
  { id: 'ch-11', name: 'The Ask',                              hi: '#FDE047', mid: '#854D0E' }
];

const sections = Array.from(document.querySelectorAll('.chapter'));
const railList = document.getElementById('rail-list');
const topbarNum = document.getElementById('topbar-num');
const topbarName = document.getElementById('topbar-name');
const mobileFill = document.getElementById('mobile-progress-fill');
const motionToggle = document.getElementById('motion-toggle');
const motionLabel = document.getElementById('motion-toggle-label');
const staticPlanet = document.getElementById('static-planet');
const roadmapBtn = document.getElementById('roadmap-btn');
const roadmapPanel = document.getElementById('roadmap-panel');

let activeIndex = 0;
let motionStopped = false;
let sceneApi = null;

/* ── Build 11 clickable left-rail dots ─────────────────────────────────── */
const railButtons = CHAPTERS.map((ch, idx) => {
  const li = document.createElement('li');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'rail-btn' + (idx === 0 ? ' is-active' : '');
  btn.setAttribute('aria-label', `Chapter ${idx + 1}: ${ch.name}`);
  btn.innerHTML = `<span class="rail-dot" aria-hidden="true"></span><span class="rail-label">${String(idx + 1).padStart(2, '0')} &middot; ${ch.name}</span>`;
  btn.addEventListener('click', () => jumpToChapter(idx));
  li.appendChild(btn);
  railList.appendChild(li);
  return btn;
});

function pad2(n) {
  return String(n).padStart(2, '0');
}

function getScrollProgress() {
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  return Math.max(0, Math.min(1, window.scrollY / maxScroll));
}

function setActiveChapter(idx) {
  const clamped = Math.max(0, Math.min(CHAPTERS.length - 1, idx));
  if (clamped === activeIndex && topbarNum.textContent === `${pad2(clamped + 1)} / 11`) return;
  activeIndex = clamped;

  const ch = CHAPTERS[activeIndex];
  topbarNum.textContent = `${pad2(activeIndex + 1)} / 11`;
  topbarName.textContent = ch.name;

  sections.forEach((sec, i) => sec.classList.toggle('is-active', i === activeIndex));
  railButtons.forEach((btn, i) => {
    btn.classList.toggle('is-active', i === activeIndex);
    if (i === activeIndex) btn.setAttribute('aria-current', 'step');
    else btn.removeAttribute('aria-current');
  });

  if (staticPlanet) {
    staticPlanet.style.setProperty('--p-hi', ch.hi);
    staticPlanet.style.setProperty('--p-mid', ch.mid);
  }
}

function jumpToChapter(idx) {
  const clamped = Math.max(0, Math.min(CHAPTERS.length - 1, idx));
  const target = sections[clamped];
  if (!target) return;
  const behavior = motionStopped || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
  target.scrollIntoView({ behavior, block: 'start' });
}

const splitChapters = Array.from(document.querySelectorAll('.chapter-split'));

/* ── Scroll listener (native scroll, zero scroll-jacking) ──────────────── */
let scrollRaf = 0;
function syncScroll() {
  scrollRaf = 0;
  const progress = getScrollProgress();
  if (mobileFill) mobileFill.style.width = `${(progress * 100).toFixed(2)}%`;

  const chapterFloat = progress * (CHAPTERS.length - 1);
  const nearest = Math.round(chapterFloat);
  setActiveChapter(nearest);

  /* Update 3D perspective parallax variable (-1..+1) on floating device stages */
  if (!motionStopped) {
    const vh = window.innerHeight || 900;
    const halfVh = vh * 0.5;
    for (let i = 0; i < splitChapters.length; i++) {
      const sec = splitChapters[i];
      const rect = sec.getBoundingClientRect();
      if (rect.bottom < -120 || rect.top > vh + 120) continue;
      const centerOffset = (rect.top + rect.height * 0.5 - halfVh) / vh;
      const clamped = Math.max(-1, Math.min(1, centerOffset));
      sec.style.setProperty('--ch-p', clamped.toFixed(3));
    }
  }

  if (sceneApi) sceneApi.setScroll(progress, nearest);
}

window.addEventListener('scroll', () => {
  if (!scrollRaf) scrollRaf = requestAnimationFrame(syncScroll);
}, { passive: true });

window.addEventListener('resize', () => {
  if (!scrollRaf) scrollRaf = requestAnimationFrame(syncScroll);
}, { passive: true });

/* ── Keyboard stepping: ArrowUp / ArrowDown / Space ────────────────────── */
window.addEventListener('keydown', (e) => {
  const tag = (e.target && e.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  if (e.key === 'ArrowDown' || (e.key === ' ' && !e.shiftKey)) {
    e.preventDefault();
    jumpToChapter(activeIndex + 1);
  } else if (e.key === 'ArrowUp' || (e.key === ' ' && e.shiftKey)) {
    e.preventDefault();
    jumpToChapter(activeIndex - 1);
  } else if (e.key === 'Home') {
    e.preventDefault();
    jumpToChapter(0);
  } else if (e.key === 'End') {
    e.preventDefault();
    jumpToChapter(CHAPTERS.length - 1);
  }
});

/* ── Bottom-Left "Stop the motion" Toggle ──────────────────────────────── */
function applyMotionState(stopped) {
  motionStopped = !!stopped;
  document.body.classList.toggle('motion-stopped', motionStopped);
  motionToggle.setAttribute('aria-pressed', motionStopped ? 'true' : 'false');
  motionLabel.textContent = motionStopped ? 'Resume motion' : 'Stop the motion';
  if (sceneApi) sceneApi.setFrozen(motionStopped, activeIndex);
}

motionToggle.addEventListener('click', () => {
  applyMotionState(!motionStopped);
});

/* ── Chapter 11 Inline Roadmap Reveal (no modal/popup) ─────────────────── */
if (roadmapBtn && roadmapPanel) {
  roadmapBtn.addEventListener('click', () => {
    const open = roadmapPanel.hidden;
    roadmapPanel.hidden = !open;
    roadmapBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    roadmapBtn.textContent = open ? 'Hide SYSTO 2.0 Roadmap' : 'Launch SYSTO 2.0 Roadmap';
    if (open) {
      const behavior = motionStopped || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior });
    }
  });
}

/* ── Device & Accessibility Gating for Lazy 3D Import ──────────────────── */
function shouldSkip3D() {
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const saveData = !!(conn && conn.saveData);
  const slowNet = !!(conn && (conn.effectiveType === '2g' || conn.effectiveType === 'slow-2g'));
  const lowMem = typeof navigator.deviceMemory === 'number' && navigator.deviceMemory < 2;
  return reduced || saveData || slowNet || lowMem;
}

async function boot3D() {
  setActiveChapter(0);
  syncScroll();

  if (shouldSkip3D()) {
    document.body.classList.add('is-fallback');
    applyMotionState(true);
    return;
  }

  try {
    const canvas = document.getElementById('solar-canvas');
    const mod = await import('./scene.js');
    sceneApi = await mod.initSolarScene(canvas, {
      chapterCount: CHAPTERS.length,
      initialProgress: getScrollProgress()
    });
    if (!sceneApi) {
      document.body.classList.add('is-fallback');
    } else if (motionStopped) {
      sceneApi.setFrozen(true);
    }
  } catch (err) {
    console.warn('[SYSTO 3D] Falling back to static view:', err && err.message ? err.message : err);
    document.body.classList.add('is-fallback');
  }
}

boot3D();
