// CyberAura Academy — Browser-Native Google AdSense Auto Ads & Pro Ad-Free Controller
// Pure ES Module JavaScript (runs natively on GitHub Pages and Vite).
// - Keeps static <head> Auto Ads script active for Free / Guest learners.
// - Never renders unfinished placeholder boxes while awaiting AdSense approval.
// - Automatically suppresses Auto Ads & manual placements for CyberAura Pro members & Founder Admin.
// - If manual Ad Unit Slot IDs are later configured on window.CYBERAURA_ADSENSE_SLOTS,
//   hydrates them strictly when visible with width >= 120px (zero availableWidth=0 TagErrors).

const ADSENSE_CLIENT_ID = 'ca-pub-4506503552536122';

let currentIsProUser = false;
let resizeObserver = null;
let proAdObserver = null;
let hooksInstalled = false;

function getConfiguredSlotId(kind) {
  const cfg =
    typeof window !== 'undefined' && window.CYBERAURA_ADSENSE_SLOTS
      ? window.CYBERAURA_ADSENSE_SLOTS
      : null;
  if (!cfg) return '';
  const raw = kind === 'home' ? cfg.home : cfg.arena;
  return typeof raw === 'string' ? raw.trim() : '';
}

function getAvailableWidth(el) {
  if (!el || el.offsetParent === null) return 0;
  const rect = el.getBoundingClientRect();
  return Math.floor(rect.width);
}

function suppressAutoAdsForPro() {
  if (!currentIsProUser || typeof document === 'undefined') return;
  const autoNodes = document.querySelectorAll(
    '.google-auto-placed, ins.adsbygoogle, [data-cyberaura-ad-slot]'
  );
  autoNodes.forEach((node) => {
    node.style.setProperty('display', 'none', 'important');
    node.setAttribute('aria-hidden', 'true');
  });
}

function restoreAutoAdsForFree() {
  if (currentIsProUser || typeof document === 'undefined') return;
  const autoNodes = document.querySelectorAll('.google-auto-placed, ins.adsbygoogle');
  autoNodes.forEach((node) => {
    if (node.getAttribute('aria-hidden') === 'true') {
      node.style.removeProperty('display');
      node.removeAttribute('aria-hidden');
    }
  });
}

function tryHydrateManualSlot(container) {
  if (currentIsProUser || !container) return;
  const kind = container.dataset.cyberauraAdSlot || '';
  const slotId = getConfiguredSlotId(kind);

  // In Auto Ads / pre-approval mode (no manual slot ID configured), keep manual wrapper hidden
  // so visitors and Google AdSense reviewers never see empty or unfinished placeholder boxes.
  if (!slotId) {
    container.classList.add('hidden');
    container.setAttribute('aria-hidden', 'true');
    return;
  }

  container.classList.remove('hidden');
  container.removeAttribute('aria-hidden');

  if (container.dataset.adsHydrated === '1' || container.dataset.adsHydrating === '1') return;

  const body = container.querySelector('[data-ad-body]');
  if (!body) return;

  // Never call adsbygoogle.push() while hidden or width < 120px
  if (getAvailableWidth(container) < 120 || getAvailableWidth(body) < 120) {
    return;
  }

  container.dataset.adsHydrating = '1';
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

  requestAnimationFrame(() => {
    if (currentIsProUser) {
      delete container.dataset.adsHydrating;
      return;
    }
    if (getAvailableWidth(ins) < 120) {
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

function ensureHooks() {
  if (hooksInstalled || typeof window === 'undefined' || typeof document === 'undefined') return;
  hooksInstalled = true;

  const hydrateAllVisible = () => {
    if (currentIsProUser) return;
    document.querySelectorAll('[data-cyberaura-ad-slot]').forEach((slot) => {
      tryHydrateManualSlot(slot);
    });
  };

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver((entries) => {
      if (currentIsProUser) return;
      for (const entry of entries) {
        if (entry.contentRect.width >= 120) {
          tryHydrateManualSlot(entry.target);
        }
      }
    });
  }

  if (typeof MutationObserver !== 'undefined') {
    const viewIds = ['homeView', 'arenaView', 'arenaHubSubView'];
    const viewObserver = new MutationObserver(() => {
      if (!currentIsProUser) {
        requestAnimationFrame(hydrateAllVisible);
      }
    });
    viewIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        viewObserver.observe(el, { attributes: true, attributeFilter: ['class'] });
      }
    });

    // Observe body for Auto Ads insertions so Pro members stay 100% ad-free
    proAdObserver = new MutationObserver(() => {
      if (currentIsProUser) {
        suppressAutoAdsForPro();
      }
    });
    proAdObserver.observe(document.body, { childList: true, subtree: true });
  }

  window.addEventListener('resize', hydrateAllVisible, { passive: true });
}

export function syncAdSenseVisibility(isProUser) {
  if (typeof document === 'undefined') return;
  currentIsProUser = Boolean(isProUser);
  ensureHooks();

  document.body.classList.toggle('cyberaura-pro-adfree', currentIsProUser);

  const slots = document.querySelectorAll('[data-cyberaura-ad-slot]');

  if (currentIsProUser) {
    suppressAutoAdsForPro();
    slots.forEach((slot) => {
      slot.classList.add('hidden');
      slot.setAttribute('aria-hidden', 'true');
      if (resizeObserver) resizeObserver.unobserve(slot);
    });
  } else {
    restoreAutoAdsForFree();
    slots.forEach((slot) => {
      const kind = slot.dataset.cyberauraAdSlot || '';
      const slotId = getConfiguredSlotId(kind);
      if (!slotId) {
        slot.classList.add('hidden');
        slot.setAttribute('aria-hidden', 'true');
        if (resizeObserver) resizeObserver.unobserve(slot);
      } else {
        slot.classList.remove('hidden');
        slot.removeAttribute('aria-hidden');
        if (resizeObserver && slot.dataset.adsHydrated !== '1') {
          resizeObserver.observe(slot);
        }
        tryHydrateManualSlot(slot);
      }
    });
  }
}
