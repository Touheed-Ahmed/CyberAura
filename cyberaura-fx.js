// CyberAura Academy — Browser-Native Subtle Mouse Glow & Scroll Motion FX
// Pure ES Module JavaScript (runs natively on GitHub Pages and Vite with zero build step).
// Strictly GPU-composited (transform / opacity / CSS custom properties) and honors prefers-reduced-motion.

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let fxInitialized = false;

export function initInteractiveFX() {
  if (fxInitialized) return;
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  fxInitialized = true;

  if (prefersReducedMotion()) {
    document.querySelectorAll('.fx-reveal').forEach((el) => {
      el.classList.add('fx-visible');
    });
    return;
  }

  initPointerSpotlightAndTilt();
  initScrollMomentumEffects();
  initScrollRevealChoreography();
}

function initPointerSpotlightAndTilt() {
  const isTouchOnly =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(hover: none) and (pointer: coarse)').matches;

  if (isTouchOnly) return;

  const auraOrb = document.getElementById('cursorAuraOrb');

  if (auraOrb) {
    let targetX = window.innerWidth * 0.5;
    let targetY = window.innerHeight * 0.35;
    let orbX = targetX;
    let orbY = targetY;
    let rafId = 0;
    let visible = false;

    const animateSpotlight = () => {
      orbX += (targetX - orbX) * 0.15;
      orbY += (targetY - orbY) * 0.15;
      auraOrb.style.transform = `translate3d(${(orbX - 95).toFixed(1)}px, ${(orbY - 95).toFixed(1)}px, 0)`;

      if (Math.abs(targetX - orbX) > 0.4 || Math.abs(targetY - orbY) > 0.4) {
        rafId = requestAnimationFrame(animateSpotlight);
      } else {
        rafId = 0;
      }
    };

    const showSpotlight = () => {
      if (visible) return;
      visible = true;
      auraOrb.style.opacity = '1';
    };

    const hideSpotlight = () => {
      visible = false;
      auraOrb.style.opacity = '0';
    };

    window.addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerType === 'touch') return;
        targetX = e.clientX;
        targetY = e.clientY;
        if (!visible) {
          orbX = targetX;
          orbY = targetY;
          showSpotlight();
        }
        if (!rafId) {
          rafId = requestAnimationFrame(animateSpotlight);
        }
      },
      { passive: true }
    );

    document.addEventListener('mouseleave', hideSpotlight, { passive: true });
    window.addEventListener('blur', hideSpotlight, { passive: true });
  }

  // Delegated subtle card hover sheen + restrained 3D micro-tilt (<= 1.6deg) for .fx-card elements
  const attachTiltHandlers = () => {
    const cards = document.querySelectorAll('.fx-card');
    cards.forEach((card) => {
      if (card.dataset.fxBound === '1') return;
      card.dataset.fxBound = '1';

      let cardRaf = 0;
      let nextRx = 0;
      let nextRy = 0;
      let nextMx = 50;
      let nextMy = 50;

      const applyTilt = () => {
        cardRaf = 0;
        card.style.setProperty('--mx', `${nextMx.toFixed(1)}%`);
        card.style.setProperty('--my', `${nextMy.toFixed(1)}%`);
        card.style.transform = `perspective(950px) rotateX(${nextRx.toFixed(2)}deg) rotateY(${nextRy.toFixed(2)}deg) translateZ(0)`;
      };

      card.addEventListener(
        'pointermove',
        (ev) => {
          if (ev.pointerType === 'touch') return;
          const rect = card.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return;
          const x = (ev.clientX - rect.left) / rect.width;
          const y = (ev.clientY - rect.top) / rect.height;
          nextMx = Math.max(0, Math.min(100, x * 100));
          nextMy = Math.max(0, Math.min(100, y * 100));
          nextRx = (0.5 - y) * 3.0; // subtle <= 1.5deg
          nextRy = (x - 0.5) * 3.2; // subtle <= 1.6deg
          if (!cardRaf) cardRaf = requestAnimationFrame(applyTilt);
        },
        { passive: true }
      );

      card.addEventListener(
        'pointerleave',
        () => {
          if (cardRaf) {
            cancelAnimationFrame(cardRaf);
            cardRaf = 0;
          }
          card.style.transform = 'perspective(950px) rotateX(0deg) rotateY(0deg) translateZ(0)';
        },
        { passive: true }
      );
    });
  };

  attachTiltHandlers();
  if (typeof MutationObserver !== 'undefined') {
    const observer = new MutationObserver(() => {
      attachTiltHandlers();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }
}

function initScrollMomentumEffects() {
  const progressBar = document.getElementById('scrollMomentumBar');
  const heroCard = document.getElementById('heroReplayParallaxCard');
  const headerEl = document.querySelector('header');

  let lastScrollY = window.scrollY;
  let scrollRaf = 0;
  let wheelDecayTimer = null;
  let lastDirection = 'down';
  let momentumSkew = 0;

  const updateScrollVisuals = () => {
    scrollRaf = 0;
    const scrollY = window.scrollY;
    const docHeight = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight
    );
    const pct = Math.max(0, Math.min(100, (scrollY / docHeight) * 100));
    const delta = scrollY - lastScrollY;
    if (Math.abs(delta) > 1) {
      lastDirection = delta > 0 ? 'down' : 'up';
    }
    lastScrollY = scrollY;

    if (progressBar) {
      progressBar.style.transform = `scaleX(${(pct / 100).toFixed(4)})`;
      progressBar.classList.toggle('scroll-dir-up', lastDirection === 'up');
    }

    if (headerEl) {
      headerEl.classList.toggle('header-scrolled', scrollY > 36);
      headerEl.classList.toggle('header-scroll-up', lastDirection === 'up' && scrollY > 120);
    }

    if (heroCard && scrollY < 900) {
      const offset = Math.min(22, scrollY * 0.038);
      const tilt = Math.max(-1.2, Math.min(1.2, momentumSkew));
      heroCard.style.transform = `perspective(1000px) translate3d(0, ${offset.toFixed(1)}px, 0) rotateX(${tilt.toFixed(2)}deg)`;
    }
  };

  window.addEventListener(
    'scroll',
    () => {
      if (!scrollRaf) {
        scrollRaf = requestAnimationFrame(updateScrollVisuals);
      }
    },
    { passive: true }
  );

  // Subtle two-finger directional feedback on the thin top progress bar & hero card only
  window.addEventListener(
    'wheel',
    (e) => {
      const dy = e.deltaY;
      if (Math.abs(dy) < 2) return;

      lastDirection = dy < 0 ? 'up' : 'down';
      momentumSkew = Math.max(-1.2, Math.min(1.2, dy * -0.01));
      document.body.dataset.scrollDir = lastDirection;

      if (progressBar) {
        progressBar.classList.toggle('scroll-dir-up', lastDirection === 'up');
      }

      if (!scrollRaf) {
        scrollRaf = requestAnimationFrame(updateScrollVisuals);
      }

      if (wheelDecayTimer !== null) {
        window.clearTimeout(wheelDecayTimer);
      }
      wheelDecayTimer = window.setTimeout(() => {
        momentumSkew = 0;
        if (heroCard && window.scrollY < 900) {
          const offset = Math.min(22, window.scrollY * 0.038);
          heroCard.style.transform = `perspective(1000px) translate3d(0, ${offset.toFixed(1)}px, 0) rotateX(0deg)`;
        }
      }, 200);
    },
    { passive: true }
  );

  updateScrollVisuals();
}

function initScrollRevealChoreography() {
  const sections = document.querySelectorAll('.fx-reveal');
  if (!sections.length) return;

  if (typeof IntersectionObserver === 'undefined') {
    sections.forEach((sec) => sec.classList.add('fx-visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('fx-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.08, rootMargin: '0px 0px -40px 0px' }
  );

  sections.forEach((sec) => observer.observe(sec));
}
