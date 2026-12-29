import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
let theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
let paused = document.documentElement.dataset.motionPreference === 'paused';
let lenis: Lenis | undefined;
let observer: IntersectionObserver | undefined;
let asciiCleanup: (() => void) | undefined;
let scrollFrame = 0;

function store(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* The current tab still works. */ }
}

function updateControls() {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#111111' : '#faf7f8');
  document.querySelectorAll<HTMLButtonElement>('[data-theme-toggle]').forEach((button) => {
    const label = theme === 'dark' ? button.dataset.labelLight! : button.dataset.labelDark!;
    button.hidden = false;
    button.setAttribute('aria-label', label);
    button.title = label;
  });
  document.querySelectorAll<HTMLButtonElement>('[data-motion-toggle]').forEach((button) => {
    button.hidden = false;
    button.disabled = reducedMotion.matches;
    button.setAttribute('aria-pressed', String(paused || reducedMotion.matches));
    button.title = reducedMotion.matches ? button.dataset.labelReduced! : paused ? button.dataset.labelResume! : button.dataset.labelPause!;
  });
}

function configureScrolling() {
  lenis?.destroy();
  lenis = undefined;
  if (paused || reducedMotion.matches || !finePointer.matches || document.hidden) return;
  lenis = new Lenis({
    autoRaf: true, lerp: 0.1, smoothWheel: true, syncTouch: false, anchors: true,
    prevent: (element) => element.matches('pre, [data-native-scroll]'),
  });
}

function revealContent() {
  observer?.disconnect();
  const elements = document.querySelectorAll<HTMLElement>('[data-reveal]');
  if (paused || reducedMotion.matches || !('IntersectionObserver' in window)) {
    elements.forEach((element) => element.classList.add('is-visible'));
    return;
  }
  observer = new IntersectionObserver((entries) => {
    entries.forEach(({ isIntersecting, target }) => {
      if (!isIntersecting) return;
      target.classList.add('is-visible');
      observer?.unobserve(target);
    });
  }, { threshold: 0.06, rootMargin: '0px 0px -20px 0px' });
  elements.forEach((element) => {
    if (element.getBoundingClientRect().top < innerHeight * 0.96) element.classList.add('is-visible');
    else observer!.observe(element);
  });
}

function mountAsciiPattern() {
  asciiCleanup?.();
  asciiCleanup = undefined;
  const canvas = document.querySelector<HTMLCanvasElement>('[data-ascii-pattern]');
  const container = canvas?.parentElement;
  if (!canvas || !container) return;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let width = 0;
  let height = 0;
  let rafId = 0;
  let frameCount = 0;
  let visible = true;
  const start = performance.now();

  const wave = (e: number, n: number, t: number) =>
    Math.sin(1.2 * e + 0.4 * t) * Math.cos(1.1 * n - 0.3 * t)
    + 0.5 * Math.sin(0.7 * e - 0.9 * n + 0.25 * t)
    + 0.3 * Math.sin(0.5 * (e + n) + 0.35 * t)
    + Math.sin(2.5 * e + 0.1 * t) * Math.cos(2.8 * n - 0.12 * t) * 0.15;

  const field = (e: number, n: number, t: number) => {
    let a = wave(e, n, t) + 0.4 * wave(2.2 * e, 2.2 * n, 0.7 * t) + 0.15 * wave(4.5 * e, 4.5 * n, 0.4 * t);
    const r = Math.max(0, Math.min(1, (a + 1.8) / 3.6));
    const s = (r % 0.085) / 0.085;
    const isContour = s < 0.13 || s > 0.87;
    let c = isContour ? Math.round(205 * r + 50) : Math.round(135 * r);
    if (isContour) {
      const dx = wave(e + 0.01, n, t) - wave(e - 0.01, n, t);
      const dy = wave(e, n + 0.01, t) - wave(e, n - 0.01, t);
      const grad = 12 * Math.sqrt(dx * dx + dy * dy);
      if (grad > 0.5) c = Math.min(255, c + Math.round(40 * grad));
    }
    return c;
  };

  const getPalette = () => theme === 'light'
    ? [
        { min: 18, char: '·', color: '#dfd7da' },
        { min: 55, char: '/', color: '#c4b8bc' },
        { min: 105, char: '[', color: '#6b8e96' },
        { min: 155, char: ']', color: '#285c70' },
        { min: 215, char: '#', color: '#232323' },
      ]
    : [
        { min: 18, char: '·', color: '#232323' },
        { min: 55, char: '/', color: '#353535' },
        { min: 105, char: '[', color: '#285c70' },
        { min: 155, char: ']', color: '#769da0' },
        { min: 215, char: '#', color: '#c4c2aa' },
      ];

  const draw = (t: number) => {
    if (!width || !height) return;
    const cellW = 12;
    const cellH = 14;
    const scale = 0.125;
    const cols = Math.ceil(width / cellW) + 1;
    const rows = Math.ceil(height / cellH) + 1;
    const levels = getPalette();

    ctx.clearRect(0, 0, width, height);
    ctx.font = '400 12px "Hack", "IBM Plex Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const buckets: number[][] = levels.map(() => []);
    for (let row = 0; row < rows; row++) {
      const ny = (row + 0.5) * scale;
      for (let col = 0; col < cols; col++) {
        const val = field((col + 0.5) * scale, ny, t);
        for (let i = levels.length - 1; i >= 0; i--) {
          if (val >= levels[i]!.min) {
            buckets[i]!.push(col * cellW + cellW / 2, row * cellH + cellH / 2);
            break;
          }
        }
      }
    }

    for (let i = 0; i < levels.length; i++) {
      const pts = buckets[i]!;
      if (!pts.length) continue;
      ctx.fillStyle = levels[i]!.color;
      const ch = levels[i]!.char;
      for (let j = 0; j < pts.length; j += 2) ctx.fillText(ch, pts[j]!, pts[j + 1]!);
    }
  };

  const resize = () => {
    width = container.clientWidth;
    height = container.clientHeight;
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(2.4);
  };

  const tick = (now: number) => {
    rafId = 0;
    if (paused || reducedMotion.matches || document.hidden || !visible) return;
    frameCount++;
    if (frameCount % 2 === 0) draw(2.4 + ((now - start) / 1000) * 0.65);
    rafId = requestAnimationFrame(tick);
  };

  const startLoop = () => {
    if (rafId) return;
    if (paused || reducedMotion.matches || document.hidden || !visible) {
      draw(2.4);
      return;
    }
    rafId = requestAnimationFrame(tick);
  };

  resize();
  startLoop();

  const ro = 'ResizeObserver' in window ? new ResizeObserver(() => { resize(); startLoop(); }) : undefined;
  ro?.observe(container);
  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
        visible = entries[0]?.isIntersecting ?? true;
        if (visible) startLoop();
        else if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      })
    : undefined;
  io?.observe(container);

  asciiCleanup = () => {
    if (rafId) cancelAnimationFrame(rafId);
    ro?.disconnect();
    io?.disconnect();
  };
}

function updateScrollPosition() {
  scrollFrame = 0;
  const root = document.documentElement;
  const maximum = root.scrollHeight - innerHeight;
  root.style.setProperty('--scroll-progress', String(maximum > 0 ? Math.min(1, Math.max(0, scrollY / maximum)) : 0));
  root.toggleAttribute('data-scrolled', scrollY > 24);
  const top = document.querySelector<HTMLButtonElement>('[data-scroll-top]');
  if (top) top.hidden = scrollY < 480;
}

function mountPage() {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.motionPreference = paused ? 'paused' : 'full';
  root.dataset.motion = reducedMotion.matches ? 'reduced' : paused ? 'paused' : 'full';
  revealContent();
  root.dataset.enhanced = 'true';
  updateControls();
  configureScrolling();
  updateScrollPosition();
  mountAsciiPattern();
}

document.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;

  const locale = event.target.closest<HTMLElement>('[data-locale-switch]')?.dataset.localeSwitch;
  if (locale === 'tr' || locale === 'en') store('portfolio:locale', locale);

  if (event.target.closest('[data-theme-toggle]')) {
    theme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    store('portfolio:theme', theme);
    updateControls();
    mountAsciiPattern();
  }

  if (event.target.closest('[data-motion-toggle]') && !reducedMotion.matches) {
    paused = !paused;
    store('portfolio:motion', paused ? 'paused' : 'full');
    document.documentElement.dataset.intro = 'complete';
    mountPage();
  }

  if (event.target.closest('[data-scroll-top]')) {
    if (lenis) lenis.scrollTo(0);
    else window.scrollTo({ top: 0, behavior: paused || reducedMotion.matches ? 'instant' : 'smooth' });
    document.getElementById('main')?.focus({ preventScroll: true });
  }

  // Interactive Selected Work accordion
  const trigger = event.target.closest<HTMLButtonElement>('[data-showcase-trigger]');
  if (trigger) {
    const showcase = trigger.closest('[data-showcase]');
    const idx = trigger.dataset.showcaseTrigger;
    showcase?.querySelectorAll<HTMLElement>('[data-showcase-item]').forEach((item) => {
      const active = item.dataset.showcaseItem === idx;
      item.dataset.active = String(active);
      item.querySelector<HTMLButtonElement>('[data-showcase-trigger]')?.setAttribute('aria-expanded', String(active));
    });
    showcase?.querySelectorAll<HTMLElement>('[data-inst-panel]').forEach((panel) => {
      panel.dataset.active = String(panel.dataset.instPanel === idx);
    });
  }

  // Interactive Summary / Arch wipe toggle
  const modeBtn = event.target.closest<HTMLButtonElement>('[data-mode-btn]');
  if (modeBtn) {
    const showcase = modeBtn.closest('[data-showcase]');
    const mode = modeBtn.dataset.modeBtn === 'arch' ? 'arch' : 'summary';
    const stage = showcase?.querySelector<HTMLElement>('[data-inst-stage]');
    if (stage) {
      stage.dataset.mode = mode;
      stage.querySelectorAll<HTMLElement>('.inst-layer--summary').forEach((el) => el.setAttribute('aria-hidden', String(mode === 'arch')));
      stage.querySelectorAll<HTMLElement>('.inst-layer--arch').forEach((el) => el.setAttribute('aria-hidden', String(mode !== 'arch')));
    }
    showcase?.querySelectorAll<HTMLButtonElement>('[data-mode-btn]').forEach((btn) => {
      btn.setAttribute('aria-checked', String(btn.dataset.modeBtn === mode));
    });
  }
});

document.addEventListener('astro:before-preparation', () => document.documentElement.setAttribute('data-navigating', ''));
document.addEventListener('astro:before-swap', (event) => {
  lenis?.destroy();
  lenis = undefined;
  observer?.disconnect();
  asciiCleanup?.();
  asciiCleanup = undefined;
  event.newDocument.documentElement.dataset.theme = theme;
  event.newDocument.documentElement.dataset.motionPreference = paused ? 'paused' : 'full';
  event.newDocument.documentElement.dataset.motion = reducedMotion.matches ? 'reduced' : paused ? 'paused' : 'full';
  event.newDocument.documentElement.dataset.intro = 'complete';
  event.newDocument.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#111111' : '#faf7f8');
});
document.addEventListener('astro:page-load', () => {
  document.documentElement.removeAttribute('data-navigating');
  mountPage();
});
document.addEventListener('animationend', (event) => {
  if (event.animationName === 'intro-dismiss') document.documentElement.dataset.intro = 'complete';
});
document.addEventListener('visibilitychange', () => {
  document.documentElement.toggleAttribute('data-page-hidden', document.hidden);
  configureScrolling();
  mountAsciiPattern();
});
window.addEventListener('scroll', () => {
  if (!scrollFrame) scrollFrame = requestAnimationFrame(updateScrollPosition);
}, { passive: true });
window.addEventListener('pageshow', () => {
  document.documentElement.removeAttribute('data-navigating');
  mountPage();
});
reducedMotion.addEventListener('change', () => {
  document.documentElement.dataset.intro = 'complete';
  mountPage();
});
finePointer.addEventListener('change', configureScrolling);
mountPage();
