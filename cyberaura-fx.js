// CyberAura Academy — Browser-Native Staggered Reveal Choreography & Subtle Motion FX
// Pure ES Module JavaScript (runs natively on GitHub Pages and Vite with zero build step).
// Strictly GPU-composited (transform / opacity / subtle blur) and honors prefers-reduced-motion.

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
    revealAllImmediately();
    return;
  }

  document.documentElement.classList.add('fx-motion-ready');
  initPointerSpotlightAndTilt();
  initScrollMomentumEffects();
  initStaggeredRevealChoreography();
}

function revealAllImmediately() {
  document
    .querySelectorAll('.fx-reveal, [data-reveal], [data-reveal-group] > *')
    .forEach((el) => {
      el.classList.add('fx-visible', 'fx-settled');
    });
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

      const isHeroParallaxCard = card.id === 'heroReplayParallaxCard';

      const applyTilt = () => {
        cardRaf = 0;
        card.style.setProperty('--mx', `${nextMx.toFixed(1)}%`);
        card.style.setProperty('--my', `${nextMy.toFixed(1)}%`);
        if (!isHeroParallaxCard) {
          card.style.transform = `perspective(950px) rotateX(${nextRx.toFixed(2)}deg) rotateY(${nextRy.toFixed(2)}deg) translateZ(0)`;
        }
      };

      card.addEventListener(
        'pointermove',
        (ev) => {
          if (ev.pointerType === 'touch') return;
          if (!card.classList.contains('fx-settled') && card.hasAttribute('data-reveal')) return;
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
          if (!isHeroParallaxCard && (card.classList.contains('fx-settled') || !card.hasAttribute('data-reveal'))) {
            card.style.transform = '';
          }
        },
        { passive: true }
      );
    });
  };

  attachTiltHandlers();
  if (typeof MutationObserver !== 'undefined') {
    let tiltMutationTimer = 0;
    const observer = new MutationObserver(() => {
      if (tiltMutationTimer) return;
      tiltMutationTimer = window.setTimeout(() => {
        tiltMutationTimer = 0;
        attachTiltHandlers();
      }, 60);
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
  let cachedDocMax = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

  const refreshDocMax = () => {
    cachedDocMax = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  };

  window.addEventListener('resize', refreshDocMax, { passive: true });
  window.addEventListener('cyberaura:viewchange', refreshDocMax);

  const updateScrollVisuals = () => {
    scrollRaf = 0;
    const scrollY = window.scrollY;
    const pct = Math.max(0, Math.min(100, (scrollY / cachedDocMax) * 100));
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

    if (heroCard && heroCard.classList.contains('fx-settled') && scrollY < 900) {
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

  // Subtle two-finger directional feedback on the thin top progress bar & hero card only (zero body DOM writes)
  window.addEventListener(
    'wheel',
    (e) => {
      const dy = e.deltaY;
      if (Math.abs(dy) < 2) return;

      lastDirection = dy < 0 ? 'up' : 'down';
      momentumSkew = Math.max(-1.2, Math.min(1.2, dy * -0.01));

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
        if (heroCard && heroCard.classList.contains('fx-settled') && window.scrollY < 900) {
          const offset = Math.min(22, window.scrollY * 0.038);
          heroCard.style.transform = `perspective(1000px) translate3d(0, ${offset.toFixed(1)}px, 0) rotateX(0deg)`;
        }
      }, 200);
    },
    { passive: true }
  );

  updateScrollVisuals();
}

// =========================================================================
// STAGGERED TEXT & CARD SCROLL REVEAL CHOREOGRAPHY
// Physics-eased cubic-bezier(0.16, 1, 0.3, 1), capped stagger delays,
// SPA view-switch safe, dynamically-rendered Arena card aware.
// =========================================================================
function initStaggeredRevealChoreography() {
  const MAX_STAGGER_MS = 360;
  const TEXT_STEP_MS = 65;
  const CARD_STEP_MS = 60;

  let observer = null;
  let mutationTimer = 0;

  const isElementRendered = (el) => {
    if (!el || !el.isConnected) return false;
    return el.offsetParent !== null || el.getClientRects().length > 0;
  };

  const markVisible = (el, delayMs = 0) => {
    if (!el || el.classList.contains('fx-visible')) return;
    const clampedDelay = Math.max(0, Math.min(MAX_STAGGER_MS, Math.round(delayMs)));
    el.style.setProperty('--fx-delay', `${clampedDelay}ms`);
    el.classList.add('fx-visible');

    // Clean handoff: once reveal finishes, clear transition-delay so hover micro-tilt feels instant
    const settleAfter = clampedDelay + 580;
    window.setTimeout(() => {
      el.style.setProperty('--fx-delay', '0ms');
      el.classList.add('fx-settled');
    }, settleAfter);
  };

  const revealGroup = (groupEl) => {
    if (!groupEl) return;
    const mode = groupEl.getAttribute('data-reveal-group') || 'cards';
    const stepMs = Number(groupEl.getAttribute('data-reveal-step')) || (mode === 'text' ? TEXT_STEP_MS : CARD_STEP_MS);
    const baseDelay = Number(groupEl.getAttribute('data-reveal-base')) || 0;

    const items = Array.from(groupEl.children).filter(
      (child) => child.nodeType === 1 && !child.classList.contains('hidden') && child.style.display !== 'none'
    );

    let visibleIdx = 0;
    items.forEach((item) => {
      if (item.classList.contains('fx-visible')) return;
      const customDelay = item.hasAttribute('data-reveal-delay')
        ? Number(item.getAttribute('data-reveal-delay'))
        : baseDelay + visibleIdx * stepMs;
      markVisible(item, customDelay);
      visibleIdx += 1;
    });
  };

  const enrollTargets = () => {
    // 1. Expand declarative [data-reveal-group="text" | "cards"] containers onto their direct children
    document.querySelectorAll('[data-reveal-group]').forEach((group) => {
      const mode = group.getAttribute('data-reveal-group') || 'cards';
      const defaultKind = mode === 'text' ? 'text' : 'card';
      Array.from(group.children).forEach((child) => {
        if (child.nodeType !== 1) return;
        if (!child.hasAttribute('data-reveal')) {
          child.setAttribute('data-reveal', defaultKind);
        }
      });

      if (group.dataset.fxGroupObserved !== '1') {
        group.dataset.fxGroupObserved = '1';
        if (observer) observer.observe(group);
      }
    });

    // 2. Enroll standalone [data-reveal] and legacy .fx-reveal elements not inside a group
    document.querySelectorAll('[data-reveal]:not(.fx-visible), .fx-reveal:not(.fx-visible)').forEach((el) => {
      if (el.parentElement && el.parentElement.hasAttribute('data-reveal-group')) return;
      if (el.dataset.fxItemObserved !== '1') {
        el.dataset.fxItemObserved = '1';
        if (observer) observer.observe(el);
      }
    });
  };

  // Batched READ-then-WRITE viewport sweep (called on initial load & SPA view switches ONLY — zero scroll thrashing)
  const sweepViewportAndImmediate = () => {
    const vh = window.innerHeight || 900;
    const immediateGroups = [];
    const immediateItems = [];
    const groupsToReveal = [];
    const groupsPastViewport = [];
    const itemsToReveal = [];

    // Phase 1: Pure DOM reads (no layout invalidation between reads)
    document.querySelectorAll('[data-reveal-immediate]').forEach((el) => {
      if (!isElementRendered(el)) return;
      if (el.hasAttribute('data-reveal-group')) {
        immediateGroups.push(el);
      } else if (!el.classList.contains('fx-visible')) {
        immediateItems.push([el, Number(el.getAttribute('data-reveal-delay')) || 0]);
      }
    });

    document.querySelectorAll('[data-reveal-group]').forEach((group) => {
      if (!isElementRendered(group)) return;
      const rect = group.getBoundingClientRect();
      if (rect.top < vh + 140 && rect.bottom > -40) {
        groupsToReveal.push(group);
      } else if (rect.bottom <= -40) {
        groupsPastViewport.push(group);
      }
    });

    document.querySelectorAll('[data-reveal]:not(.fx-visible), .fx-reveal:not(.fx-visible)').forEach((el) => {
      if (!isElementRendered(el)) return;
      if (el.parentElement && el.parentElement.hasAttribute('data-reveal-group')) return;
      const rect = el.getBoundingClientRect();
      if (rect.top < vh + 140) {
        const delay = rect.bottom <= 0 ? 0 : Number(el.getAttribute('data-reveal-delay')) || 0;
        itemsToReveal.push([el, delay]);
      }
    });

    // Phase 2: Pure DOM writes
    immediateGroups.forEach((g) => revealGroup(g));
    immediateItems.forEach(([el, delay]) => markVisible(el, delay));
    groupsToReveal.forEach((g) => revealGroup(g));
    groupsPastViewport.forEach((g) => {
      Array.from(g.children).forEach((child) => markVisible(child, 0));
    });
    itemsToReveal.forEach(([el, delay]) => markVisible(el, delay));
  };

  if (typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const target = entry.target;
          if (target.hasAttribute('data-reveal-group')) {
            revealGroup(target);
          } else {
            const delay = Number(target.getAttribute('data-reveal-delay')) || 0;
            markVisible(target, delay);
            observer.unobserve(target);
          }
        });
      },
      // Eager rootMargin pre-reveals sections slightly before entering viewport (zero blank scroll gaps!)
      { threshold: 0, rootMargin: '140px 0px 140px 0px' }
    );
  } else {
    revealAllImmediately();
    return;
  }

  enrollTargets();

  // Trigger initial above-the-fold Hero cascade cleanly on next paint
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      sweepViewportAndImmediate();
    });
  });

  // Refresh enrollment & viewport sweep on SPA view switches (Home <-> Arena <-> Study Vault) and module filters
  const refreshReveals = () => {
    enrollTargets();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        sweepViewportAndImmediate();
      });
    });
  };

  window.addEventListener('cyberaura:viewchange', refreshReveals);

  // Watch dynamic DOM updates (Arena chapter switching / lab cards injected via innerHTML)
  if (typeof MutationObserver !== 'undefined') {
    const domObserver = new MutationObserver(() => {
      if (mutationTimer) return;
      mutationTimer = window.setTimeout(() => {
        mutationTimer = 0;
        refreshReveals();
      }, 120);
    });
    domObserver.observe(document.body, { childList: true, subtree: true });
  }
}
