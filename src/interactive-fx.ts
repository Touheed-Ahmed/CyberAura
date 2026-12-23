// CyberAura Interactive Pointer & Two-Finger Scroll FX
// Strictly GPU-composited (transform / opacity / CSS custom properties) and honors prefers-reduced-motion.

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function initInteractiveFX(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (prefersReducedMotion()) return;

  initPointerSpotlightAndTilt();
  initScrollMomentumEffects();
  initScrollRevealChoreography();
}

function initPointerSpotlightAndTilt(): void {
  const isTouchOnly = window.matchMedia && window.matchMedia('(hover: none)').matches;
  if (isTouchOnly) return;

  const auraOrb = document.getElementById('cursorAuraOrb');
  let targetX = -400;
  let targetY = -400;
  let currentX = -400;
  let currentY = -400;
  let orbRaf = 0;

  const animateOrb = () => {
    currentX += (targetX - currentX) * 0.14;
    currentY += (targetY - currentY) * 0.14;
    if (auraOrb) {
      auraOrb.style.transform = `translate3d(${currentX - 180}px, ${currentY - 180}px, 0)`;
    }
    if (Math.abs(targetX - currentX) > 0.5 || Math.abs(targetY - currentY) > 0.5) {
      orbRaf = requestAnimationFrame(animateOrb);
    } else {
      orbRaf = 0;
    }
  };

  window.addEventListener(
    'pointermove',
    (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      targetX = e.clientX;
      targetY = e.clientY;
      if (auraOrb && auraOrb.style.opacity !== '1') {
        auraOrb.style.opacity = '1';
      }
      if (!orbRaf) {
        orbRaf = requestAnimationFrame(animateOrb);
      }
    },
    { passive: true }
  );

  window.addEventListener(
    'pointerleave',
    () => {
      if (auraOrb) auraOrb.style.opacity = '0';
    },
    { passive: true }
  );

  // Delegated card spotlight + subtle 3D micro-tilt (<= 2.6deg) for .fx-card elements
  const attachTiltHandlers = () => {
    const cards = document.querySelectorAll<HTMLElement>('.fx-card');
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
        card.style.transform = `perspective(900px) rotateX(${nextRx.toFixed(2)}deg) rotateY(${nextRy.toFixed(2)}deg) translateZ(0)`;
      };

      card.addEventListener(
        'pointermove',
        (ev: PointerEvent) => {
          if (ev.pointerType === 'touch') return;
          const rect = card.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return;
          const x = (ev.clientX - rect.left) / rect.width;
          const y = (ev.clientY - rect.top) / rect.height;
          nextMx = Math.max(0, Math.min(100, x * 100));
          nextMy = Math.max(0, Math.min(100, y * 100));
          nextRx = (0.5 - y) * 3.4; // subtle <= 1.7deg
          nextRy = (x - 0.5) * 3.8; // subtle <= 1.9deg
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
          card.style.transform = 'perspective(900px) rotateX(0deg) rotateY(0deg) translateZ(0)';
        },
        { passive: true }
      );
    });
  };

  attachTiltHandlers();
  // Re-attach cleanly whenever dynamic Arena cards re-render
  const observer = new MutationObserver(() => {
    attachTiltHandlers();
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

function initScrollMomentumEffects(): void {
  const progressBar = document.getElementById('scrollMomentumBar');
  const heroCard = document.getElementById('heroReplayParallaxCard');
  const headerEl = document.querySelector('header');

  let lastScrollY = window.scrollY;
  let scrollRaf = 0;
  let wheelDecayTimer: number | null = null;
  let lastDirection: 'down' | 'up' = 'down';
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
      if (lastDirection === 'up') {
        progressBar.classList.add('scroll-dir-up');
      } else {
        progressBar.classList.remove('scroll-dir-up');
      }
    }

    if (headerEl) {
      if (scrollY > 36) {
        headerEl.classList.add('header-scrolled');
      } else {
        headerEl.classList.remove('header-scrolled');
      }
      if (lastDirection === 'up' && scrollY > 120) {
        headerEl.classList.add('header-scroll-up');
      } else {
        headerEl.classList.remove('header-scroll-up');
      }
    }

    // Subtle opposing parallax on the Hero Replay Preview card (only when near top)
    if (heroCard && scrollY < 900) {
      const offset = Math.min(28, scrollY * 0.045);
      const tilt = Math.max(-1.6, Math.min(1.6, momentumSkew));
      heroCard.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0) rotateX(${tilt.toFixed(2)}deg)`;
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

  // Two-finger trackpad / wheel directional momentum feedback (purely visual, never blocks scroll)
  window.addEventListener(
    'wheel',
    (e: WheelEvent) => {
      const dy = e.deltaY;
      if (Math.abs(dy) < 2) return;

      lastDirection = dy < 0 ? 'up' : 'down';
      momentumSkew = Math.max(-1.6, Math.min(1.6, dy * -0.012));

      document.body.dataset.scrollDir = lastDirection;

      if (progressBar) {
        if (lastDirection === 'up') {
          progressBar.classList.add('scroll-dir-up');
        } else {
          progressBar.classList.remove('scroll-dir-up');
        }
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
          const offset = Math.min(28, window.scrollY * 0.045);
          heroCard.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0) rotateX(0deg)`;
        }
      }, 180);
    },
    { passive: true }
  );

  updateScrollVisuals();
}

function initScrollRevealChoreography(): void {
  const sections = document.querySelectorAll<HTMLElement>('.fx-reveal');
  if (!sections.length || typeof IntersectionObserver === 'undefined') return;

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
