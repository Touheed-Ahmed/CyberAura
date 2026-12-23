// Google AdSense Manager for CyberAura Academy
// Policy-compliant responsive placements shown ONLY to Guest / Free users.
// Automatically hidden for CyberAura Pro members and Founder Admin.
// Defers adsbygoogle.push() until the ad container is actually visible with a non-zero layout width
// to prevent "TagError: adsbygoogle.push() error: No slot size for availableWidth=0" across SPA views.

const ADSENSE_CLIENT_ID = (import.meta.env.VITE_ADSENSE_CLIENT_ID || 'ca-pub-4506503552536122').trim();
const ADSENSE_SLOT_HOME = (import.meta.env.VITE_ADSENSE_SLOT_HOME || '').trim();
const ADSENSE_SLOT_ARENA = (import.meta.env.VITE_ADSENSE_SLOT_ARENA || '').trim();

let adsenseScriptInjected = false;
let currentIsProUser = false;
let resizeObserver: ResizeObserver | null = null;
let visibilityHooksInstalled = false;

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

function ensureAdSenseScript(): void {
  if (!ADSENSE_CLIENT_ID || adsenseScriptInjected || typeof document === 'undefined') return;
  if (document.querySelector('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]')) {
    adsenseScriptInjected = true;
    return;
  }
  adsenseScriptInjected = true;
  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(ADSENSE_CLIENT_ID)}`;
  document.head.appendChild(script);
}

function getSlotIdFor(container: HTMLElement): string {
  const kind = container.dataset.cyberauraAdSlot;
  return kind === 'home' ? ADSENSE_SLOT_HOME : ADSENSE_SLOT_ARENA;
}

function getAvailableWidth(el: HTMLElement): number {
  if (el.offsetParent === null) return 0;
  const rect = el.getBoundingClientRect();
  return Math.floor(rect.width);
}

function tryHydrateSlot(container: HTMLElement): void {
  if (currentIsProUser) return;
  const slotId = getSlotIdFor(container);
  if (!ADSENSE_CLIENT_ID || !slotId) {
    // Dev / pre-approval state: keep the subtle placeholder card visible for Free users
    return;
  }
  if (container.dataset.adsHydrated === '1' || container.dataset.adsHydrating === '1') return;

  const body = container.querySelector<HTMLElement>('[data-ad-body]');
  if (!body) return;

  // Never call adsbygoogle.push() while the container (or parent SPA view) is hidden / width=0
  if (getAvailableWidth(container) < 120 || getAvailableWidth(body) < 120) {
    return;
  }

  container.dataset.adsHydrating = '1';
  ensureAdSenseScript();

  // Switch body out of flex so the responsive <ins> block always measures full width
  body.className = 'block w-full min-h-[90px] rounded-xl overflow-hidden';
  body.innerHTML = '';

  const ins = document.createElement('ins');
  ins.className = 'adsbygoogle';
  ins.style.display = 'block';
  ins.style.width = '100%';
  ins.style.minHeight = '90px';
  ins.setAttribute('data-ad-client', ADSENSE_CLIENT_ID);
  ins.setAttribute('data-ad-slot', slotId);
  ins.setAttribute('data-ad-format', 'auto');
  ins.setAttribute('data-full-width-responsive', 'true');
  body.appendChild(ins);

  // Wait one animation frame after DOM insertion so layout width is committed before push()
  requestAnimationFrame(() => {
    if (currentIsProUser) {
      delete container.dataset.adsHydrating;
      return;
    }
    const insWidth = getAvailableWidth(ins);
    if (insWidth < 120) {
      // View was hidden before frame fired; remove unpushed <ins> so it can hydrate cleanly later
      body.innerHTML = '';
      delete container.dataset.adsHydrating;
      return;
    }

    container.dataset.adsHydrated = '1';
    delete container.dataset.adsHydrating;

    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (err) {
      console.warn('AdSense slot push skipped:', err);
    }
  });
}

function ensureVisibilityHooks(): void {
  if (visibilityHooksInstalled || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  visibilityHooksInstalled = true;

  const hydrateAllVisible = () => {
    if (currentIsProUser) return;
    const slots = document.querySelectorAll<HTMLElement>('[data-cyberaura-ad-slot]');
    slots.forEach((slot) => tryHydrateSlot(slot));
  };

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver((entries) => {
      if (currentIsProUser) return;
      for (const entry of entries) {
        if (entry.contentRect.width >= 120) {
          tryHydrateSlot(entry.target as HTMLElement);
        }
      }
    });
  }

  // Also observe SPA view switches (#homeView / #arenaView class toggles)
  const viewIds = ['homeView', 'arenaView', 'arenaHubSubView'];
  const mo = new MutationObserver(() => {
    if (!currentIsProUser) {
      requestAnimationFrame(hydrateAllVisible);
    }
  });
  viewIds.forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      mo.observe(el, { attributes: true, attributeFilter: ['class'] });
    }
  });

  window.addEventListener('resize', hydrateAllVisible, { passive: true });
}

export function syncAdSenseVisibility(isProUser: boolean): void {
  if (typeof document === 'undefined') return;
  currentIsProUser = Boolean(isProUser);
  ensureVisibilityHooks();

  const slots = document.querySelectorAll<HTMLElement>('[data-cyberaura-ad-slot]');

  slots.forEach((slot) => {
    if (currentIsProUser) {
      slot.classList.add('hidden');
      slot.setAttribute('aria-hidden', 'true');
      if (resizeObserver) resizeObserver.unobserve(slot);
    } else {
      slot.classList.remove('hidden');
      slot.removeAttribute('aria-hidden');
      if (ADSENSE_CLIENT_ID) {
        ensureAdSenseScript();
        if (resizeObserver && slot.dataset.adsHydrated !== '1') {
          resizeObserver.observe(slot);
        }
        tryHydrateSlot(slot);
      }
    }
  });
}
