// CyberAura Academy — Browser-Native Firebase Auth, Firestore Pro & Admin Runtime
// Pure ES Module JavaScript using Official Firebase 11.4.0 CDN ESM.
// Executes natively on GitHub Pages (cyberaura.academy) AND inside Vite preview/build.

import { initInteractiveFX } from './cyberaura-fx.js';
import { syncAdSenseVisibility } from './cyberaura-ads.js';
import { initCyberAura3D } from './cyberaura-3d.js';

const FIREBASE_CDN_BASE = 'https://www.gstatic.com/firebasejs/11.4.0';
const FOUNDER_ADMIN_EMAIL = 'ttouheedahmed@gmail.com';
// Custom auth subdomain preparation: flip USE_CUSTOM_AUTH_DOMAIN_ON_PROD to true once
// auth.cyberaura.academy is connected in Firebase Hosting and added to Google OAuth Redirect URIs.
const CUSTOM_AUTH_DOMAIN = 'auth.cyberaura.academy';
const USE_CUSTOM_AUTH_DOMAIN_ON_PROD = false;
const PRODUCTION_HOSTS = new Set(['cyberaura.academy', 'www.cyberaura.academy']);

const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};

const state = {
  authReady: false,
  firebaseReady: false,
  firebaseError: null,
  user: null,
  profile: null,
  isAdmin: false,
  isPro: false,
  signInBusy: false,
};

let fb = null; // { auth, db, googleProvider, appleProvider, authMod, fsMod }
let fbInitPromise = null;
let progressSyncTimer = null;
let lastSyncedHash = '';

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHttpsUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || trimmed.length > 500) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? parsed.href.slice(0, 500) : '';
  } catch (_) {
    return '';
  }
}

function logFirestoreError(error, operationType, path) {
  const currentUser = fb?.auth?.currentUser || null;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return errInfo;
}

function formatUserFirestoreError(error, fallbackMsg) {
  const code = String(error?.code || '').toLowerCase();
  const msg = String(error instanceof Error ? error.message : error || '').toLowerCase();
  if (code.includes('permission-denied') || msg.includes('missing or insufficient permissions')) {
    return 'Permission denied for this action. Please make sure you are signed in with a verified account.';
  }
  if (
    code.includes('unavailable') ||
    msg.includes('client is offline') ||
    msg.includes('could not reach cloud firestore')
  ) {
    return 'Unable to reach CyberAura cloud right now. Please check your internet connection and try again.';
  }
  return fallbackMsg;
}

function handleFirestoreError(error, operationType, path) {
  const errInfo = logFirestoreError(error, operationType, path);
  throw new Error(JSON.stringify(errInfo));
}

async function fetchFirebaseConfig() {
  const candidates = ['./firebase-applet-config.json', '/firebase-applet-config.json'];
  let lastError = null;
  for (const url of candidates) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) {
        const cfg = await res.json();
        if (cfg && cfg.apiKey && cfg.projectId) {
          return cfg;
        }
      }
    } catch (err) {
      lastError = err;
    }
  }
  throw new Error(
    `Unable to load firebase-applet-config.json (${lastError instanceof Error ? lastError.message : 'not found'}).`
  );
}

async function initFirebase() {
  if (fb) return fb;
  if (fbInitPromise) return fbInitPromise;

  fbInitPromise = (async () => {
    const [cfg, appMod, authMod, fsMod] = await Promise.all([
      fetchFirebaseConfig(),
      import(/* @vite-ignore */ `${FIREBASE_CDN_BASE}/firebase-app.js`),
      import(/* @vite-ignore */ `${FIREBASE_CDN_BASE}/firebase-auth.js`),
      import(/* @vite-ignore */ `${FIREBASE_CDN_BASE}/firebase-firestore.js`),
    ]);

    const host = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
    const resolvedConfig =
      USE_CUSTOM_AUTH_DOMAIN_ON_PROD && PRODUCTION_HOSTS.has(host)
        ? { ...cfg, authDomain: CUSTOM_AUTH_DOMAIN }
        : cfg;
    const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(resolvedConfig);
    // Pass firestoreDatabaseId when using a named database; use standard (default) DB otherwise
    // Use experimentalAutoDetectLongPolling to prevent 10s WebChannel stalls in iframes/proxies
    const rawDbId = typeof cfg.firestoreDatabaseId === 'string' ? cfg.firestoreDatabaseId.trim() : '';
    const dbId = rawDbId && rawDbId !== '(default)' ? rawDbId : undefined;
    const firestoreOpts = {
      experimentalAutoDetectLongPolling: true,
      useFetchStreams: false,
    };
    let db;
    try {
      db = dbId
        ? fsMod.initializeFirestore(app, firestoreOpts, dbId)
        : fsMod.initializeFirestore(app, firestoreOpts);
    } catch (_) {
      db = dbId ? fsMod.getFirestore(app, dbId) : fsMod.getFirestore(app);
    }
    const auth = authMod.getAuth(app);

    const googleProvider = new authMod.GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });

    const appleProvider = new authMod.OAuthProvider('apple.com');
    appleProvider.addScope('email');
    appleProvider.addScope('name');

    fb = { auth, db, googleProvider, appleProvider, authMod, fsMod, projectId: cfg.projectId || '' };
    state.firebaseReady = true;
    state.firebaseError = null;

    // Non-blocking startup connection test with one retry while long-polling negotiates
    const testConnection = async (attempt = 0) => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      try {
        await fsMod.getDocFromServer(fsMod.doc(db, 'test', 'connection'));
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        if (msg.includes('the client is offline')) {
          if (attempt < 1) {
            setTimeout(() => testConnection(attempt + 1), 2500);
          } else {
            console.error('Please check your Firebase configuration.');
          }
        }
      }
    };
    testConnection();

    // Attach live auth state listener
    authMod.onAuthStateChanged(auth, async (user) => {
      state.user = user;
      if (user) {
        try {
          state.profile = await loadOrCreateUserProfile(user);
        } catch (err) {
          console.error('Failed loading CyberAura profile:', err);
          state.profile = null;
        }
      } else {
        state.profile = null;
      }
      state.authReady = true;
      notifyApp();
    });

    return fb;
  })().catch((err) => {
    state.firebaseError = err instanceof Error ? err.message : String(err);
    fbInitPromise = null;
    console.error('CyberAura Firebase initialization error:', err);
    throw err;
  });

  return fbInitPromise;
}

function computeIsAdmin(user) {
  if (!user || !user.email) return false;
  return (
    user.email.toLowerCase() === FOUNDER_ADMIN_EMAIL &&
    user.emailVerified === true
  );
}

function computeIsPro(profile, isAdmin) {
  if (isAdmin) return true;
  return Boolean(profile && profile.plan === 'pro');
}

function notifyApp() {
  state.isAdmin = computeIsAdmin(state.user);
  state.isPro = computeIsPro(state.profile, state.isAdmin);

  syncAdSenseVisibility(state.isPro);
  renderHeaderAuthUI();

  if (typeof window.onCyberAuraAuthUpdate === 'function') {
    window.onCyberAuraAuthUpdate({
      authReady: state.authReady,
      signedIn: Boolean(state.user),
      isPro: state.isPro,
      isAdmin: state.isAdmin,
      email: state.user?.email || '',
      displayName:
        state.profile?.displayName ||
        state.user?.displayName ||
        state.user?.email?.split('@')[0] ||
        'Learner',
      photoURL: state.profile?.photoURL || state.user?.photoURL || '',
      planCycle: state.isAdmin
        ? 'founder'
        : state.profile?.planCycle || 'none',
      completedLessons: state.profile?.completedLessons || [],
      bossBadges: state.profile?.bossBadges || [],
    });
  }
}

function renderHeaderAuthUI() {
  const signInBtn = document.getElementById('headerSignInBtn');
  const accountChip = document.getElementById('headerAccountChip');
  const accountAvatar = document.getElementById('headerAccountAvatar');
  const accountInitials = document.getElementById('headerAccountInitials');
  const accountName = document.getElementById('headerAccountName');
  const accountPlanBadge = document.getElementById('headerAccountPlanBadge');
  const adminNavBtn = document.getElementById('headerAdminBtn');
  const mobileAdminBtn = document.getElementById('mobileAdminBtn');
  const mobileAuthSlot = document.getElementById('mobileAuthSlot');
  const upgradeCtaBtn = document.getElementById('headerPrimaryCta');
  const upgradeCtaText = document.getElementById('headerPrimaryCtaText');
  const redeemSignedOutGate = document.getElementById('proRedeemSignedOutNotice');
  const redeemFormEl = document.getElementById('proRedeemFormWrap');

  const signedIn = Boolean(state.user);
  const displayName =
    state.profile?.displayName ||
    state.user?.displayName ||
    state.user?.email?.split('@')[0] ||
    'Learner';
  const initials =
    displayName
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => (s[0] ? s[0].toUpperCase() : ''))
      .join('') || 'CA';

  if (signInBtn) {
    signInBtn.classList.toggle('hidden', signedIn);
  }
  if (accountChip) {
    accountChip.classList.toggle('hidden', !signedIn);
    accountChip.classList.toggle('inline-flex', signedIn);
  }
  if (signedIn && accountName) {
    accountName.textContent = displayName;
  }
  if (signedIn && accountPlanBadge) {
    if (state.isAdmin) {
      accountPlanBadge.textContent = 'ADMIN · PRO';
      accountPlanBadge.className = 'text-[10px] font-mono font-bold text-gold uppercase tracking-wider';
    } else if (state.isPro) {
      accountPlanBadge.textContent = 'PRO MEMBER';
      accountPlanBadge.className = 'text-[10px] font-mono font-bold text-gold uppercase tracking-wider';
    } else {
      accountPlanBadge.textContent = 'STARTER';
      accountPlanBadge.className = 'text-[10px] font-mono font-semibold text-aura-cyan uppercase tracking-wider';
    }
  }
  if (signedIn && accountAvatar && accountInitials) {
    const photo = sanitizeHttpsUrl(state.profile?.photoURL || state.user?.photoURL || '');
    if (photo) {
      accountAvatar.src = photo;
      accountAvatar.classList.remove('hidden');
      accountInitials.classList.add('hidden');
    } else {
      accountAvatar.removeAttribute('src');
      accountAvatar.classList.add('hidden');
      accountInitials.textContent = initials;
      accountInitials.classList.remove('hidden');
    }
  }

  if (adminNavBtn) {
    adminNavBtn.classList.add('hidden');
    adminNavBtn.classList.toggle('sm:inline-flex', state.isAdmin);
  }
  if (mobileAdminBtn) {
    mobileAdminBtn.classList.toggle('hidden', !state.isAdmin);
  }

  if (upgradeCtaBtn && upgradeCtaText) {
    upgradeCtaText.textContent = state.isPro ? 'Arena Pro' : 'Go Pro';
  }

  if (redeemSignedOutGate && redeemFormEl) {
    redeemSignedOutGate.classList.toggle('hidden', signedIn);
    redeemFormEl.classList.toggle('hidden', !signedIn);
  }

  if (mobileAuthSlot) {
    if (signedIn) {
      mobileAuthSlot.innerHTML = `
        <div class="p-3 rounded-xl bg-obsidian-surface border border-obsidian-border flex items-center justify-between gap-3">
          <div class="min-w-0">
            <div class="text-xs font-bold text-cream truncate">${escapeHtml(displayName)}</div>
            <div class="text-[11px] font-mono ${state.isPro ? 'text-gold font-bold' : 'text-aura-cyan'}">
              ${state.isAdmin ? 'Founder Admin · Pro' : state.isPro ? 'CyberAura Pro Active' : 'Starter Account (14 Free Labs)'}
            </div>
          </div>
          <button type="button" onclick="window.CyberAuraPro && window.CyberAuraPro.logOut()" class="px-3 py-1.5 rounded-lg bg-obsidian-card border border-obsidian-border text-xs font-mono text-cream-muted hover:text-rose-400 cursor-pointer shrink-0">
            Sign Out
          </button>
        </div>
      `;
    } else {
      mobileAuthSlot.innerHTML = `
        <button type="button" onclick="openModal('authModal'); toggleMobileMenu();" class="w-full py-3 px-4 rounded-xl bg-obsidian-surface hover:bg-obsidian-card border border-aura-cyan/50 text-aura-cyan font-bold text-xs uppercase tracking-wider text-center cursor-pointer">
          Sign In with Google or Apple →
        </button>
      `;
    }
  }

  const accEmailEl = document.getElementById('accountModalEmail');
  const accPlanEl = document.getElementById('accountModalPlan');
  const accProviderEl = document.getElementById('accountModalProvider');
  if (accEmailEl) accEmailEl.textContent = state.user?.email || 'Not signed in';
  if (accPlanEl) {
    accPlanEl.textContent = state.isAdmin
      ? 'Founder Admin (Full Pro Access)'
      : state.isPro
        ? `CyberAura Pro (${(state.profile?.planCycle || 'active').toUpperCase()})`
        : 'Starter Account (14 Free Labs)';
  }
  if (accProviderEl) {
    accProviderEl.textContent =
      state.profile?.provider === 'apple'
        ? 'Apple ID (One-Click Sign-In)'
        : 'Google Account (One-Click Sign-In)';
  }

  const accProBanner = document.getElementById('accountModalProBanner');
  const accUpgradeBtn = document.getElementById('accountModalUpgradeBtn');
  const accArenaBtn = document.getElementById('accountModalArenaBtn');
  const hasFullPro = Boolean(state.isPro || state.isAdmin);
  if (accProBanner) accProBanner.classList.toggle('hidden', !hasFullPro);
  if (accUpgradeBtn) accUpgradeBtn.classList.toggle('hidden', hasFullPro);
  if (accArenaBtn) accArenaBtn.classList.toggle('hidden', !hasFullPro);
}

async function loadOrCreateUserProfile(user) {
  const { db, fsMod } = await initFirebase();
  const userRef = fsMod.doc(db, 'users', user.uid);
  const path = `users/${user.uid}`;

  try {
    const snap = await fsMod.getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data() || {};
      return {
        uid: user.uid,
        email: data.email || user.email || '',
        displayName: data.displayName || user.displayName || 'Learner',
        photoURL: sanitizeHttpsUrl(data.photoURL || user.photoURL || ''),
        provider: data.provider === 'apple' ? 'apple' : 'google',
        plan: data.plan === 'pro' ? 'pro' : 'free',
        planCycle:
          data.planCycle === 'monthly' ||
          data.planCycle === 'annual' ||
          data.planCycle === 'lifetime'
            ? data.planCycle
            : 'none',
        redeemedCode: data.redeemedCode || '',
        completedLessons: Array.isArray(data.completedLessons)
          ? data.completedLessons.slice(0, 50)
          : [],
        bossBadges: Array.isArray(data.bossBadges)
          ? data.bossBadges.slice(0, 15)
          : [],
        redRating: typeof data.redRating === 'number' ? data.redRating : 0,
        blueRating: typeof data.blueRating === 'number' ? data.blueRating : 0,
      };
    }

    const providerId = user.providerData?.[0]?.providerId || 'google.com';
    const provider = providerId.includes('apple') ? 'apple' : 'google';
    const newProfile = {
      uid: user.uid,
      email: (user.email || '').slice(0, 254),
      displayName: (user.displayName || user.email?.split('@')[0] || 'Learner').slice(0, 100),
      photoURL: sanitizeHttpsUrl(user.photoURL || ''),
      provider,
      plan: 'free',
      planCycle: 'none',
      redeemedCode: '',
      completedLessons: [],
      bossBadges: [],
      redRating: 0,
      blueRating: 0,
    };

    await fsMod.setDoc(userRef, {
      ...newProfile,
      createdAt: fsMod.serverTimestamp(),
      updatedAt: fsMod.serverTimestamp(),
    });
    return newProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function setAuthModalStatus(msg, tone, linkInfo) {
  const el = document.getElementById('authModalStatus');
  if (!el) return;
  el.textContent = '';
  const textNode = document.createElement('span');
  textNode.textContent = msg;
  el.appendChild(textNode);

  if (linkInfo && linkInfo.href && linkInfo.label) {
    const br = document.createElement('br');
    const a = document.createElement('a');
    a.href = linkInfo.href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = linkInfo.label;
    a.className = 'inline-block mt-2 font-mono font-bold underline text-gold hover:text-gold-light';
    el.appendChild(br);
    el.appendChild(a);
  }

  el.classList.remove(
    'hidden',
    'bg-rose-950/80',
    'border-rose-500/50',
    'text-rose-200',
    'bg-emerald-950/80',
    'border-emerald-500/50',
    'text-emerald-200',
    'bg-obsidian-surface',
    'border-gold/40',
    'text-gold'
  );
  if (tone === 'error') {
    el.classList.add('bg-rose-950/80', 'border-rose-500/50', 'text-rose-200');
  } else if (tone === 'success') {
    el.classList.add('bg-emerald-950/80', 'border-emerald-500/50', 'text-emerald-200');
  } else {
    el.classList.add('bg-obsidian-surface', 'border-gold/40', 'text-gold');
  }
}

function setAuthButtonsDisabled(disabled) {
  const gBtn = document.getElementById('googleSignInBtn');
  const aBtn = document.getElementById('appleSignInBtn');
  [gBtn, aBtn].forEach((btn) => {
    if (!btn) return;
    btn.disabled = disabled;
    btn.classList.toggle('opacity-70', disabled);
  });
}

async function signInGoogle() {
  if (state.signInBusy) return;
  state.signInBusy = true;
  setAuthButtonsDisabled(true);

  try {
    setAuthModalStatus(
      state.firebaseReady ? 'Opening Google Sign-In...' : 'Connecting to Google Sign-In...',
      'info'
    );
    const { auth, googleProvider, authMod } = await initFirebase();
    await authMod.signInWithPopup(auth, googleProvider);
    setAuthModalStatus('Signed in with Google! Syncing your CyberAura profile...', 'success');
    setTimeout(() => {
      if (typeof window.closeModal === 'function') window.closeModal('authModal', true);
    }, 550);
  } catch (err) {
    const code = (err && err.code) || '';
    const host = window.location.hostname || 'this domain';
    if (code === 'auth/unauthorized-domain') {
      console.warn(
        `[CyberAura Auth] Domain "${host}" is not in Firebase Authorized Domains yet. Add it in Firebase Console → Authentication → Settings → Authorized domains.`
      );
      setAuthModalStatus(
        'Sign-in is temporarily unavailable on this address. Please open cyberaura.academy directly or contact academy support if this continues.',
        'error'
      );
    } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      setAuthModalStatus('Sign-in was cancelled. Click Continue with Google whenever you are ready.', 'info');
    } else if (code === 'auth/popup-blocked') {
      setAuthModalStatus(
        'Your browser blocked the sign-in window. Please allow popups for CyberAura Academy and try again.',
        'error'
      );
    } else if (code === 'auth/operation-not-allowed') {
      console.warn('[CyberAura Auth] Google provider is disabled in Firebase Authentication.');
      setAuthModalStatus(
        'Google Sign-In is temporarily unavailable. Please try again shortly or contact academy support.',
        'error'
      );
    } else {
      console.error('[CyberAura Auth] Google Sign-In failed:', err);
      setAuthModalStatus(
        'We could not complete Google Sign-In right now. Please try again in a moment.',
        'error'
      );
    }
  } finally {
    state.signInBusy = false;
    setAuthButtonsDisabled(false);
  }
}

async function signInApple() {
  if (state.signInBusy) return;
  state.signInBusy = true;
  setAuthButtonsDisabled(true);

  try {
    setAuthModalStatus(
      state.firebaseReady ? 'Opening Apple Sign-In...' : 'Connecting to Apple Sign-In...',
      'info'
    );
    const { auth, appleProvider, authMod } = await initFirebase();
    await authMod.signInWithPopup(auth, appleProvider);
    setAuthModalStatus('Signed in with Apple! Syncing your CyberAura profile...', 'success');
    setTimeout(() => {
      if (typeof window.closeModal === 'function') window.closeModal('authModal', true);
    }, 550);
  } catch (err) {
    const code = (err && err.code) || '';
    const host = window.location.hostname || 'this domain';
    if (code === 'auth/unauthorized-domain') {
      console.warn(
        `[CyberAura Auth] Domain "${host}" is not in Firebase Authorized Domains yet. Add it in Firebase Console → Authentication → Settings → Authorized domains.`
      );
      setAuthModalStatus(
        'Sign-in is temporarily unavailable on this address. Please open cyberaura.academy directly or contact academy support.',
        'error'
      );
    } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      setAuthModalStatus('Apple Sign-In was cancelled. Choose Google or Apple whenever you are ready.', 'info');
    } else if (code === 'auth/popup-blocked') {
      setAuthModalStatus(
        'Your browser blocked the sign-in window. Please allow popups for CyberAura Academy and try again.',
        'error'
      );
    } else {
      console.warn('[CyberAura Auth] Apple Sign-In unavailable:', code || err);
      setAuthModalStatus(
        'Apple Sign-In is temporarily unavailable right now. You can sign in immediately using Continue with Google above.',
        'info'
      );
    }
  } finally {
    state.signInBusy = false;
    setAuthButtonsDisabled(false);
  }
}

async function logOut() {
  try {
    if (fb) {
      await fb.authMod.signOut(fb.auth);
    }
  } catch (err) {
    console.warn('Sign out notice:', err);
  }
  state.user = null;
  state.profile = null;
  state.isAdmin = false;
  state.isPro = false;
  lastSyncedHash = '';
  notifyApp();
  if (typeof window.closeModal === 'function') {
    window.closeModal('accountModal');
    window.closeModal('adminModal');
  }
}

async function redeemProCode(rawCode) {
  const user = state.user;
  if (!user || !state.profile) {
    return {
      ok: false,
      message: 'Please sign in with Google or Apple first so CyberAura Pro links to your account.',
    };
  }

  const normalized = String(rawCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 64);

  if (normalized.length < 6 || !/^[A-Z0-9-]+$/.test(normalized)) {
    return {
      ok: false,
      message: 'Invalid code format. Pro codes look like CYBERAURA-PRO-XXXX-XXXX.',
    };
  }

  if (state.profile.plan === 'pro') {
    return {
      ok: true,
      message: 'Your account already has active CyberAura Pro access!',
    };
  }

  const { db, fsMod } = await initFirebase();
  const codePath = `redeem_codes/${normalized}`;
  const codeRef = fsMod.doc(db, 'redeem_codes', normalized);
  const userRef = fsMod.doc(db, 'users', user.uid);

  let codeSnap;
  try {
    codeSnap = await fsMod.getDoc(codeRef);
  } catch (error) {
    logFirestoreError(error, OperationType.GET, codePath);
    return {
      ok: false,
      message: formatUserFirestoreError(error, 'Unable to verify that Pro code right now. Please try again.'),
    };
  }

  if (!codeSnap.exists()) {
    return {
      ok: false,
      message: `Code "${normalized}" was not found. Double-check the code or contact CyberAura support.`,
    };
  }

  const codeData = codeSnap.data();
  if (codeData.status !== 'active') {
    return {
      ok: false,
      message:
        codeData.status === 'redeemed'
          ? 'This Pro activation code has already been redeemed.'
          : 'This Pro activation code has been revoked.',
    };
  }

  try {
    const batch = fsMod.writeBatch(db);
    batch.update(userRef, {
      plan: 'pro',
      planCycle: codeData.planCycle,
      redeemedCode: normalized,
      updatedAt: fsMod.serverTimestamp(),
    });
    batch.update(codeRef, {
      status: 'redeemed',
      redeemedByUid: user.uid,
      redeemedByEmail: (user.email || '').slice(0, 254),
      updatedAt: fsMod.serverTimestamp(),
    });
    await batch.commit();

    state.profile = {
      ...state.profile,
      plan: 'pro',
      planCycle: codeData.planCycle,
      redeemedCode: normalized,
    };
    notifyApp();
    return {
      ok: true,
      message: `CyberAura Pro (${String(codeData.planCycle || 'pro').toUpperCase()}) unlocked! All 21 Hard & Boss Capstone labs are now open with an ad-free workspace.`,
    };
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, `${codePath} + users/${user.uid}`);
    return {
      ok: false,
      message: formatUserFirestoreError(
        error,
        'Could not activate that Pro code. It may have just been claimed or revoked.'
      ),
    };
  }
}

function syncLocalProgressToCloud(payload) {
  if (!state.authReady || !state.user || !state.profile || !fb) return;

  const cleanLessons = Array.from(new Set(payload.completedLessons || []))
    .map((s) => String(s).slice(0, 32))
    .slice(0, 50);
  const cleanBadges = Array.from(new Set(payload.bossBadges || []))
    .map((s) => String(s).slice(0, 32))
    .slice(0, 15);
  const cleanRed = Math.max(0, Math.min(100, Math.round(Number(payload.redRating) || 0)));
  const cleanBlue = Math.max(0, Math.min(100, Math.round(Number(payload.blueRating) || 0)));

  const hash = JSON.stringify({ cleanLessons, cleanBadges, cleanRed, cleanBlue });
  if (hash === lastSyncedHash) return;

  if (progressSyncTimer !== null) {
    window.clearTimeout(progressSyncTimer);
  }

  progressSyncTimer = window.setTimeout(async () => {
    progressSyncTimer = null;
    if (!state.user || !state.profile || !fb) return;
    const { db, fsMod } = fb;
    const userRef = fsMod.doc(db, 'users', state.user.uid);
    const path = `users/${state.user.uid}`;
    try {
      await fsMod.updateDoc(userRef, {
        displayName: String(state.profile.displayName || 'Learner').slice(0, 100),
        photoURL: sanitizeHttpsUrl(state.profile.photoURL),
        completedLessons: cleanLessons,
        bossBadges: cleanBadges,
        redRating: cleanRed,
        blueRating: cleanBlue,
        updatedAt: fsMod.serverTimestamp(),
      });
      lastSyncedHash = hash;
      state.profile = {
        ...state.profile,
        completedLessons: cleanLessons,
        bossBadges: cleanBadges,
        redRating: cleanRed,
        blueRating: cleanBlue,
      };
    } catch (error) {
      // Log diagnostic info without causing an unhandled promise rejection in background sync
      logFirestoreError(error, OperationType.UPDATE, path);
    }
  }, 1500);
}

// =========================================================================
// Founder Admin Panel Actions (Strictly Enforced by Firestore Rules)
// =========================================================================
function setAdminStatus(msg) {
  const el = document.getElementById('adminStatusNotice');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
}

async function adminRefreshAll() {
  if (!state.isAdmin) return;
  const { db, fsMod } = await initFirebase();
  const usersListEl = document.getElementById('adminUsersList');
  const codesListEl = document.getElementById('adminCodesList');
  const searchInput = document.getElementById('adminUserSearch');
  const filterText = (searchInput && searchInput.value ? searchInput.value : '').trim().toLowerCase();

  try {
    const usersSnap = await fsMod.getDocs(fsMod.query(fsMod.collection(db, 'users'), fsMod.limit(50)));
    const users = usersSnap.docs.map((d) => d.data());
    const filteredUsers = filterText
      ? users.filter(
          (u) =>
            String(u.email || '').toLowerCase().includes(filterText) ||
            String(u.displayName || '').toLowerCase().includes(filterText)
        )
      : users;

    if (usersListEl) {
      if (!filteredUsers.length) {
        usersListEl.innerHTML =
          '<div class="p-4 text-xs font-mono text-cream-muted text-center">No matching signed-in learners yet.</div>';
      } else {
        usersListEl.innerHTML = filteredUsers
          .map((u) => {
            const isPro = u.plan === 'pro';
            const nextPlan = isPro ? 'free' : 'pro';
            const nextCycle = isPro ? 'none' : 'annual';
            return `
              <div class="p-3.5 rounded-xl bg-obsidian-surface border border-obsidian-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="min-w-0">
                  <div class="flex items-center gap-2 text-xs">
                    <span class="font-bold text-cream truncate">${escapeHtml(u.displayName || 'Learner')}</span>
                    <span class="font-mono ${isPro ? 'text-gold font-bold' : 'text-aura-cyan'}">· ${isPro ? `PRO (${escapeHtml(u.planCycle || 'pro').toUpperCase()})` : 'FREE'}</span>
                  </div>
                  <div class="text-[11px] font-mono text-cream-muted truncate mt-0.5">${escapeHtml(u.email)} · ${u.completedLessons?.length || 0} labs done</div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onclick="window.CyberAuraPro && window.CyberAuraPro.adminToggleUserPlan('${escapeHtml(u.uid)}', '${nextPlan}', '${nextCycle}')"
                    class="px-3 py-1.5 rounded-lg text-[11px] font-mono font-bold cursor-pointer transition-colors ${
                      isPro
                        ? 'bg-obsidian-card border border-obsidian-border text-cream-muted hover:text-rose-400'
                        : 'bg-burgundy hover:bg-burgundy-hover border border-gold text-cream'
                    }"
                  >
                    ${isPro ? 'Set Free' : 'Grant Pro →'}
                  </button>
                </div>
              </div>
            `;
          })
          .join('');
      }
    }
  } catch (error) {
    logFirestoreError(error, OperationType.LIST, 'users');
    setAdminStatus(formatUserFirestoreError(error, 'Could not load learner accounts right now.'));
  }

  try {
    const codesSnap = await fsMod.getDocs(fsMod.query(fsMod.collection(db, 'redeem_codes'), fsMod.limit(50)));
    const codes = codesSnap.docs.map((d) => d.data());

    if (codesListEl) {
      if (!codes.length) {
        codesListEl.innerHTML =
          '<div class="p-4 text-xs font-mono text-cream-muted text-center">No Pro activation codes generated yet.</div>';
      } else {
        codesListEl.innerHTML = codes
          .map((c) => {
            const statusColor =
              c.status === 'active'
                ? 'text-emerald-400'
                : c.status === 'redeemed'
                  ? 'text-gold'
                  : 'text-rose-400';
            return `
              <div class="p-3.5 rounded-xl bg-obsidian-surface border border-obsidian-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2 text-xs font-mono">
                    <span class="font-bold text-cream select-all">${escapeHtml(c.code)}</span>
                    <span class="${statusColor} uppercase font-bold">· ${escapeHtml(c.status)}</span>
                    <span class="text-cream-muted uppercase">· ${escapeHtml(c.planCycle)}</span>
                  </div>
                  <div class="text-[11px] text-cream-muted truncate mt-0.5">
                    ${c.redeemedByEmail ? `Claimed by ${escapeHtml(c.redeemedByEmail)}` : c.note ? escapeHtml(c.note) : 'Ready for learner redemption'}
                  </div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onclick="navigator.clipboard && navigator.clipboard.writeText('${escapeHtml(c.code)}'); this.textContent='Copied ✓'; setTimeout(()=>this.textContent='Copy',1200);"
                    class="px-2.5 py-1.5 rounded-lg bg-obsidian-card border border-obsidian-border hover:border-gold/50 text-[11px] font-mono text-gold cursor-pointer"
                  >
                    Copy
                  </button>
                  ${
                    c.status === 'active'
                      ? `<button type="button" onclick="window.CyberAuraPro && window.CyberAuraPro.adminSetCodeStatus('${escapeHtml(c.code)}', 'revoked')" class="px-2.5 py-1.5 rounded-lg bg-obsidian-card border border-obsidian-border hover:border-rose-500/50 text-[11px] font-mono text-rose-400 cursor-pointer">Revoke</button>`
                      : c.status === 'revoked'
                        ? `<button type="button" onclick="window.CyberAuraPro && window.CyberAuraPro.adminSetCodeStatus('${escapeHtml(c.code)}', 'active')" class="px-2.5 py-1.5 rounded-lg bg-obsidian-card border border-obsidian-border hover:border-emerald-500/50 text-[11px] font-mono text-emerald-400 cursor-pointer">Reactivate</button>`
                        : ''
                  }
                </div>
              </div>
            `;
          })
          .join('');
      }
    }
  } catch (error) {
    logFirestoreError(error, OperationType.LIST, 'redeem_codes');
    setAdminStatus(formatUserFirestoreError(error, 'Could not load Pro activation codes right now.'));
  }
}

async function adminToggleUserPlan(targetUid, nextPlan, nextCycle = 'annual') {
  if (!state.isAdmin) return false;
  const { db, fsMod } = await initFirebase();
  const userRef = fsMod.doc(db, 'users', targetUid);
  const path = `users/${targetUid}`;
  const appliedCycle = nextPlan === 'pro' ? nextCycle : 'none';
  const appliedCode = nextPlan === 'pro' ? 'ADMIN-GRANT' : '';
  try {
    await fsMod.updateDoc(userRef, {
      plan: nextPlan,
      planCycle: appliedCycle,
      redeemedCode: appliedCode,
      updatedAt: fsMod.serverTimestamp(),
    });
    if (state.user?.uid === targetUid && state.profile) {
      state.profile = {
        ...state.profile,
        plan: nextPlan,
        planCycle: appliedCycle,
        redeemedCode: appliedCode,
      };
      notifyApp();
    }
    setAdminStatus(`Updated learner plan to ${String(nextPlan).toUpperCase()} (${appliedCycle}).`);
    await adminRefreshAll();
    return true;
  } catch (error) {
    logFirestoreError(error, OperationType.UPDATE, path);
    setAdminStatus(formatUserFirestoreError(error, 'Failed to update learner plan. Please try again.'));
    return false;
  }
}

function generateRandomCodeString() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const seg = () =>
    Array.from({ length: 4 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
  return `CYBERAURA-PRO-${seg()}-${seg()}`;
}

async function adminGenerateCode(planCycle, note) {
  if (!state.isAdmin || !state.user) return null;
  const { db, fsMod } = await initFirebase();
  const code = generateRandomCodeString();
  const path = `redeem_codes/${code}`;
  try {
    await fsMod.setDoc(fsMod.doc(db, 'redeem_codes', code), {
      code,
      planCycle,
      status: 'active',
      note: (note || '').trim().slice(0, 200),
      createdByUid: state.user.uid,
      redeemedByUid: '',
      redeemedByEmail: '',
      createdAt: fsMod.serverTimestamp(),
      updatedAt: fsMod.serverTimestamp(),
    });
    setAdminStatus(`Generated single-use ${String(planCycle).toUpperCase()} code: ${code}`);
    await adminRefreshAll();
    return code;
  } catch (error) {
    logFirestoreError(error, OperationType.CREATE, path);
    setAdminStatus(formatUserFirestoreError(error, 'Failed to generate Pro code. Please try again.'));
    return null;
  }
}

async function adminSetCodeStatus(codeId, nextStatus) {
  if (!state.isAdmin) return false;
  const { db, fsMod } = await initFirebase();
  const path = `redeem_codes/${codeId}`;
  try {
    await fsMod.updateDoc(fsMod.doc(db, 'redeem_codes', codeId), {
      status: nextStatus,
      updatedAt: fsMod.serverTimestamp(),
    });
    setAdminStatus(`Updated code ${codeId} to ${String(nextStatus).toUpperCase()}.`);
    await adminRefreshAll();
    return true;
  } catch (error) {
    logFirestoreError(error, OperationType.UPDATE, path);
    setAdminStatus(formatUserFirestoreError(error, 'Failed to update code status. Please try again.'));
    return false;
  }
}

async function openAdminPanel() {
  if (!state.isAdmin) return;
  if (typeof window.openModal === 'function') window.openModal('adminModal');
  await adminRefreshAll();
}

// Expose bridge synchronously BEFORE async Firebase CDN imports finish so UI clicks never fail silently
window.CyberAuraPro = {
  isAuthReady: () => state.authReady,
  isSignedIn: () => Boolean(state.user),
  isPro: () => state.isPro,
  isAdmin: () => state.isAdmin,
  getProfile: () => state.profile,
  getUser: () => state.user,
  signInGoogle,
  signInApple,
  logOut,
  redeemProCode,
  syncLocalProgressToCloud,
  openAdminPanel,
  adminRefreshAll,
  adminToggleUserPlan,
  adminGenerateCode,
  adminSetCodeStatus,
};

function bootUI() {
  initInteractiveFX();
  initCyberAura3D().catch((err) => {
    console.warn('CyberAura 3D scene fallback active:', err);
  });
  syncAdSenseVisibility(state.isPro);
  renderHeaderAuthUI();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootUI, { once: true });
} else {
  bootUI();
}

// Start Firebase CDN ESM initialization in background immediately
initFirebase().catch((err) => {
  console.warn('Firebase background init deferred until sign-in:', err);
});
