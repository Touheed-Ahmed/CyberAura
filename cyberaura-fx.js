// CyberAura Academy — Browser-Native Interactive Mouse Glow & Two-Finger Scroll FX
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

  const auraOrb = document.getElementById('cursorAuraOrb');
  const auraCore = document.getElementById('cursorAuraCore');

  if (!isTouchOnly && (auraOrb || auraCore)) {
    let targetX = window.innerWidth * 0.5;
    let targetY = window.innerHeight * 0.35;
    let orbX = targetX;
    let orbY = targetY;
    let coreX = targetX;
    let coreY = targetY;
    let orbScale = 1;
    let targetScale = 1;
    let rafId = 0;
    let visible = false;

    const animateSpotlight = () => {
      orbX += (targetX - orbX) * 0.12;
      orbY += (targetY - orbY) * 0.12;
      coreX += (targetX - coreX) * 0.32;
      coreY += (targetY - coreY) * 0.32;
      orbScale += (targetScale - orbScale) * 0.18;

      if (auraOrb) {
        auraOrb.style.transform = `translate3d(${(orbX - 220).toFixed(1)}px, ${(orbY - 220).toFixed(1)}px, 0) scale(${orbScale.toFixed(3)})`;
      }
      if (auraCore) {
        auraCore.style.transform = `translate3d(${(coreX - 70).toFixed(1)}px, ${(coreY - 70).toFixed(1)}px, 0) scale(${orbScale.toFixed(3)})`;
      }

      const settled =
        Math.abs(targetX - orbX) < 0.35 &&
        Math.abs(targetY - orbY) < 0.35 &&
        Math.abs(targetX - coreX) < 0.35 &&
        Math.abs(targetY - coreY) < 0.35 &&
        Math.abs(targetScale - orbScale) < 0.005;

      if (!settled) {
        rafId = requestAnimationFrame(animateSpotlight);
      } else {
        rafId = 0;
      }
    };

    const kickLoop = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(animateSpotlight);
      }
    };

    const showSpotlight = () => {
      if (visible) return;
      visible = true;
      if (auraOrb) auraOrb.style.opacity = '1';
      if (auraCore) auraCore.style.opacity = '1';
    };

    const hideSpotlight = () => {
      visible = false;
      if (auraOrb) auraOrb.style.opacity = '0';
      if (auraCore) auraCore.style.opacity = '0';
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
          coreX = targetX;
          coreY = targetY;
          showSpotlight();
        }
        kickLoop();
      },
      { passive: true }
    );

    window.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType === 'touch') return;
        targetScale = 1.16;
        kickLoop();
      },
      { passive: true }
    );

    window.addEventListener(
      'pointerup',
      () => {
        targetScale = 1;
        kickLoop();
      },
      { passive: true }
    );

    document.addEventListener('mouseleave', hideSpotlight, { passive: true });
    window.addEventListener('blur', hideSpotlight, { passive: true });
  }

  // Delegated card spotlight sheen + smooth 3D micro-tilt for all .fx-card elements
  if (!isTouchOnly) {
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
          card.style.transform = `perspective(950px) rotateX(${nextRx.toFixed(2)}deg) rotateY(${nextRy.toFixed(2)}deg) translate3d(0, -2px, 0)`;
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
            nextRx = (0.5 - y) * 4.8; // smooth +/-2.4deg
            nextRy = (x - 0.5) * 5.4; // smooth +/-2.7deg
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
            card.style.transform = 'perspective(950px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)';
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
}

function initScrollMomentumEffects() {
  const progressBar = document.getElementById('scrollMomentumBar');
  const waveGlow = document.getElementById('scrollWaveGlow');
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
      headerEl.classList.toggle('header-scroll-up', lastDirection === 'up' && scrollY > 100);
    }

    if (heroCard && scrollY < 960) {
      const offset = Math.min(32, scrollY * 0.05);
      const tilt = Math.max(-2.2, Math.min(2.2, momentumSkew));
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

  // Two-finger trackpad / wheel directional momentum wave (purely visual, never blocks scroll)
  window.addEventListener(
    'wheel',
    (e) => {
      const dy = e.deltaY;
      if (Math.abs(dy) < 2) return;

      lastDirection = dy < 0 ? 'up' : 'down';
      const intensity = Math.min(1, Math.max(0.28, Math.abs(dy) / 85));
      momentumSkew = Math.max(-2.2, Math.min(2.2, dy * -0.018));

      document.body.dataset.scrollDir = lastDirection;

      if (progressBar) {
        progressBar.classList.toggle('scroll-dir-up', lastDirection === 'up');
        progressBar.classList.add('scroll-wave-active');
      }

      if (waveGlow) {
        waveGlow.dataset.wave = lastDirection;
        waveGlow.style.opacity = intensity.toFixed(2);
      }

      if (!scrollRaf) {
        scrollRaf = requestAnimationFrame(updateScrollVisuals);
      }

      if (wheelDecayTimer !== null) {
        window.clearTimeout(wheelDecayTimer);
      }
      wheelDecayTimer = window.setTimeout(() => {
        momentumSkew = 0;
        if (progressBar) {
          progressBar.classList.remove('scroll-wave-active');
        }
        if (waveGlow) {
          waveGlow.style.opacity = '0';
        }
        if (heroCard && window.scrollY < 960) {
          const offset = Math.min(32, window.scrollY * 0.05);
          heroCard.style.transform = `perspective(1000px) translate3d(0, ${offset.toFixed(1)}px, 0) rotateX(0deg)`;
        }
      }, 320);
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
