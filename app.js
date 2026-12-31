/* ── SYSTO 3D Solar System Voyage · app.js ────────────────────────────────
   Planet-docked slide orchestration, natural scroll runway (zero scroll-jacking),
   left rail dots, Prev/Next/Explore controls, keyboard stepping, "Stop the motion"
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
const prevBtn = document.getElementById('prev-btn');
const nextBtn = document.getElementById('next-btn');
const exploreBtn = document.getElementById('explore-btn');
const brandLink = document.querySelector('.brand');

let activeIndex = 0;
let motionStopped = false;
let exploring = false;
let sceneApi = null;

function pad2(n) {
  return String(n).padStart(2, '0');
}

/* ── Build 11 clickable left-rail dots ─────────────────────────────────── */
const railButtons = CHAPTERS.map((ch, idx) => {
  const li = document.createElement('li');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'rail-btn' + (idx === 0 ? ' is-active' : '');
  btn.setAttribute('aria-label', `Planet ${idx + 1}: ${ch.name}`);
  btn.innerHTML = `<span class="rail-dot"></span><span class="rail-label">${pad2(idx + 1)} &middot; ${ch.name}</span>`;
  btn.addEventListener('click', () => jumpToChapter(idx));
  li.appendChild(btn);
  railList.appendChild(li);
  return btn;
});

function getMaxScroll() {
  return Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
}

function getScrollProgress() {
  return Math.max(0, Math.min(1, window.scrollY / getMaxScroll()));
}

function setActiveChapter(idx, isDocked) {
  const clamped = Math.max(0, Math.min(CHAPTERS.length - 1, idx));
  activeIndex = clamped;

  const ch = CHAPTERS[activeIndex];
  topbarNum.textContent = `${pad2(activeIndex + 1)} / 11`;
  topbarName.textContent = ch.name;

  sections.forEach((sec, i) => {
    const dockedHere = i === activeIndex && isDocked;
    sec.classList.toggle('is-active', i === activeIndex);
    sec.classList.toggle('is-docked', dockedHere);
    sec.setAttribute('aria-hidden', dockedHere ? 'false' : 'true');
  });

  railButtons.forEach((btn, i) => {
    btn.classList.toggle('is-active', i === activeIndex);
    if (i === activeIndex) btn.setAttribute('aria-current', 'step');
    else btn.removeAttribute('aria-current');
  });

  if (prevBtn) prevBtn.disabled = activeIndex <= 0;
  if (nextBtn) nextBtn.disabled = activeIndex >= CHAPTERS.length - 1;

  if (staticPlanet) {
    staticPlanet.style.setProperty('--p-hi', ch.hi);
    staticPlanet.style.setProperty('--p-mid', ch.mid);
  }
}

let glideRaf = 0;
function cancelGlide() {
  if (glideRaf) {
    cancelAnimationFrame(glideRaf);
    glideRaf = 0;
  }
}

/* Cancel scripted glide immediately if user manually scrolls or touches */
window.addEventListener('wheel', cancelGlide, { passive: true });
window.addEventListener('touchstart', cancelGlide, { passive: true });

function jumpToChapter(idx) {
  const clamped = Math.max(0, Math.min(CHAPTERS.length - 1, idx));
  const targetY = (clamped / (CHAPTERS.length - 1)) * getMaxScroll();
  cancelGlide();

  if (motionStopped || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    window.scrollTo({ top: targetY, behavior: 'instant' });
    return;
  }

  const startY = window.scrollY;
  const dist = targetY - startY;
  if (Math.abs(dist) < 2) return;

  /* Silky ease-in-out cubic glide (~1.25s per planet hop) */
  const hops = Math.max(1, Math.abs(clamped - activeIndex));
  const duration = Math.min(2200, 950 + hops * 320);
  const startTs = performance.now();

  function step(now) {
    const t = Math.min(1, (now - startTs) / duration);
    const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    window.scrollTo({ top: startY + dist * eased, behavior: 'instant' });
    if (t < 1) {
      glideRaf = requestAnimationFrame(step);
    } else {
      glideRaf = 0;
    }
  }
  glideRaf = requestAnimationFrame(step);
}

/* ── Scroll listener (native scroll runway, planet-docked slides) ──────── */
let scrollRaf = 0;
function syncScroll() {
  scrollRaf = 0;
  const progress = getScrollProgress();
  if (mobileFill) mobileFill.style.width = `${(progress * 100).toFixed(2)}%`;

  const chapterFloat = progress * (CHAPTERS.length - 1);
  const nearest = Math.round(chapterFloat);
  const distFromPlanet = Math.abs(chapterFloat - nearest);

  /* Dock slide cleanly when arrived at a planet; clear screen into open space while cruising between planets */
  const docked = motionStopped ? true : distFromPlanet <= 0.24;
  setActiveChapter(nearest, docked);
  if (!docked && topbarName) {
    topbarName.textContent = `Approaching ${CHAPTERS[nearest].name}`;
  }

  /* Subtle 3D tilt parallax on floating device frames based on arrival offset */
  const activeSec = sections[nearest];
  if (activeSec && activeSec.classList.contains('chapter-split')) {
    const localP = Math.max(-1, Math.min(1, (chapterFloat - nearest) / 0.30));
    activeSec.style.setProperty('--ch-p', (motionStopped ? 0 : localP).toFixed(3));
  }

  if (sceneApi) sceneApi.setScroll(progress, nearest);
}

window.addEventListener('scroll', () => {
  if (!scrollRaf) scrollRaf = requestAnimationFrame(syncScroll);
}, { passive: true });

window.addEventListener('resize', () => {
  if (!scrollRaf) scrollRaf = requestAnimationFrame(syncScroll);
}, { passive: true });

/* ── Voyage Controls: Prev / Next / Explore / Brand Home ───────────────── */
if (prevBtn) prevBtn.addEventListener('click', () => jumpToChapter(activeIndex - 1));
if (nextBtn) nextBtn.addEventListener('click', () => jumpToChapter(activeIndex + 1));
if (brandLink) {
  brandLink.addEventListener('click', (e) => {
    e.preventDefault();
    jumpToChapter(0);
  });
}
if (exploreBtn) {
  exploreBtn.addEventListener('click', () => {
    exploring = !exploring;
    document.body.classList.toggle('is-exploring', exploring);
    exploreBtn.setAttribute('aria-pressed', exploring ? 'true' : 'false');
    exploreBtn.textContent = exploring ? 'Show card' : 'Explore';
  });
}

/* ── Keyboard stepping: ArrowUp / ArrowDown / Space / Escape ───────────── */
window.addEventListener('keydown', (e) => {
  const tag = (e.target && e.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || (e.key === ' ' && !e.shiftKey)) {
    e.preventDefault();
    jumpToChapter(activeIndex + 1);
  } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || (e.key === ' ' && e.shiftKey)) {
    e.preventDefault();
    jumpToChapter(activeIndex - 1);
  } else if (e.key === 'Home') {
    e.preventDefault();
    jumpToChapter(0);
  } else if (e.key === 'End') {
    e.preventDefault();
    jumpToChapter(CHAPTERS.length - 1);
  } else if (e.key === 'Escape' && exploring && exploreBtn) {
    exploreBtn.click();
  }
});

/* ── Bottom-Left "Stop the motion" Toggle ──────────────────────────────── */
function applyMotionState(stopped) {
  motionStopped = !!stopped;
  document.body.classList.toggle('motion-stopped', motionStopped);
  motionToggle.setAttribute('aria-pressed', motionStopped ? 'true' : 'false');
  if (motionLabel) motionLabel.textContent = motionStopped ? 'Resume motion' : 'Stop the motion';
  if (sceneApi) sceneApi.setFrozen(motionStopped, activeIndex);
  syncScroll();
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
  setActiveChapter(0, true);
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
      sceneApi.setFrozen(true, activeIndex);
    }
  } catch (err) {
    console.warn('[SYSTO 3D] Falling back to static view:', err && err.message ? err.message : err);
    document.body.classList.add('is-fallback');
  }
}

boot3D();
