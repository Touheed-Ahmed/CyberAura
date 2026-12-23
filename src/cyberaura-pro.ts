import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, appleProvider } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreErrors';
import { syncAdSenseVisibility } from './adsense';
import { initInteractiveFX } from './interactive-fx';

const FOUNDER_ADMIN_EMAIL = 'ttouheedahmed@gmail.com';

export interface UserProfileDoc {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  provider: 'google' | 'apple';
  plan: 'free' | 'pro';
  planCycle: 'none' | 'monthly' | 'annual' | 'lifetime';
  redeemedCode: string;
  completedLessons: string[];
  bossBadges: string[];
  redRating: number;
  blueRating: number;
}

export interface RedeemCodeDoc {
  code: string;
  planCycle: 'monthly' | 'annual' | 'lifetime';
  status: 'active' | 'redeemed' | 'revoked';
  note: string;
  createdByUid: string;
  redeemedByUid: string;
  redeemedByEmail: string;
}

interface AuthBridgeState {
  authReady: boolean;
  user: User | null;
  profile: UserProfileDoc | null;
  isAdmin: boolean;
  isPro: boolean;
}

const state: AuthBridgeState = {
  authReady: false,
  user: null,
  profile: null,
  isAdmin: false,
  isPro: false,
};

let progressSyncTimer: number | null = null;
let lastSyncedHash = '';

declare global {
  interface Window {
    CyberAuraPro?: {
      isAuthReady: () => boolean;
      isSignedIn: () => boolean;
      isPro: () => boolean;
      isAdmin: () => boolean;
      getProfile: () => UserProfileDoc | null;
      getUser: () => User | null;
      signInGoogle: () => Promise<void>;
      signInApple: () => Promise<void>;
      logOut: () => Promise<void>;
      redeemProCode: (rawCode: string) => Promise<{ ok: boolean; message: string }>;
      syncLocalProgressToCloud: (payload: {
        completedLessons: string[];
        bossBadges: string[];
        redRating: number;
        blueRating: number;
      }) => void;
      openAdminPanel: () => Promise<void>;
      adminRefreshAll: () => Promise<void>;
      adminToggleUserPlan: (
        targetUid: string,
        nextPlan: 'free' | 'pro',
        nextCycle?: 'none' | 'monthly' | 'annual' | 'lifetime'
      ) => Promise<void>;
      adminGenerateCode: (
        planCycle: 'monthly' | 'annual' | 'lifetime',
        note: string
      ) => Promise<string | null>;
      adminSetCodeStatus: (
        codeId: string,
        nextStatus: 'active' | 'revoked'
      ) => Promise<void>;
    };
    onCyberAuraAuthUpdate?: (payload: {
      authReady: boolean;
      signedIn: boolean;
      isPro: boolean;
      isAdmin: boolean;
      email: string;
      displayName: string;
      photoURL: string;
      planCycle: string;
      completedLessons: string[];
      bossBadges: string[];
    }) => void;
    closeModal?: (id: string) => void;
    openModal?: (id: string) => void;
  }
}

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function computeIsAdmin(user: User | null): boolean {
  if (!user || !user.email) return false;
  return (
    user.email.toLowerCase() === FOUNDER_ADMIN_EMAIL &&
    user.emailVerified === true
  );
}

function computeIsPro(profile: UserProfileDoc | null, isAdmin: boolean): boolean {
  if (isAdmin) return true;
  return Boolean(profile && profile.plan === 'pro');
}

function notifyApp(): void {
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

function renderHeaderAuthUI(): void {
  const signInBtn = document.getElementById('headerSignInBtn');
  const accountChip = document.getElementById('headerAccountChip');
  const accountAvatar = document.getElementById('headerAccountAvatar') as HTMLImageElement | null;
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
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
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
      accountPlanBadge.textContent = 'FREE TIER';
      accountPlanBadge.className = 'text-[10px] font-mono font-semibold text-aura-cyan uppercase tracking-wider';
    }
  }
  if (signedIn && accountAvatar && accountInitials) {
    const photo = state.profile?.photoURL || state.user?.photoURL || '';
    if (photo) {
      accountAvatar.src = photo;
      accountAvatar.classList.remove('hidden');
      accountInitials.classList.add('hidden');
    } else {
      accountAvatar.classList.add('hidden');
      accountInitials.textContent = initials;
      accountInitials.classList.remove('hidden');
    }
  }

  if (adminNavBtn) {
    adminNavBtn.classList.toggle('hidden', !state.isAdmin);
    adminNavBtn.classList.toggle('inline-flex', state.isAdmin);
  }
  if (mobileAdminBtn) {
    mobileAdminBtn.classList.toggle('hidden', !state.isAdmin);
  }

  if (upgradeCtaBtn && upgradeCtaText) {
    if (state.isPro) {
      upgradeCtaText.textContent = 'Practice Arena (Pro)';
    } else {
      upgradeCtaText.textContent = 'Go Pro · Arena';
    }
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
              ${state.isAdmin ? 'Founder Admin · Pro' : state.isPro ? 'CyberAura Pro Active' : 'Free Tier (Easy & Medium)'}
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

  // Update Account Modal info if present
  const accEmailEl = document.getElementById('accountModalEmail');
  const accPlanEl = document.getElementById('accountModalPlan');
  const accProviderEl = document.getElementById('accountModalProvider');
  if (accEmailEl) accEmailEl.textContent = state.user?.email || 'Not signed in';
  if (accPlanEl) {
    accPlanEl.textContent = state.isAdmin
      ? 'Founder Admin (Full Pro Access)'
      : state.isPro
        ? `CyberAura Pro (${(state.profile?.planCycle || 'active').toUpperCase()})`
        : 'Free Tier (Easy & Medium Labs)';
  }
  if (accProviderEl) {
    accProviderEl.textContent =
      state.profile?.provider === 'apple'
        ? 'Apple ID (Passwordless)'
        : 'Google Account (Passwordless)';
  }
}

async function loadOrCreateUserProfile(user: User): Promise<UserProfileDoc | null> {
  const userRef = doc(db, 'users', user.uid);
  const path = `users/${user.uid}`;

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data() as Partial<UserProfileDoc>;
      return {
        uid: user.uid,
        email: data.email || user.email || '',
        displayName: data.displayName || user.displayName || 'Learner',
        photoURL: data.photoURL || user.photoURL || '',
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
    const provider: 'google' | 'apple' = providerId.includes('apple') ? 'apple' : 'google';
    const newProfile: UserProfileDoc = {
      uid: user.uid,
      email: (user.email || '').slice(0, 254),
      displayName: (user.displayName || user.email?.split('@')[0] || 'Learner').slice(0, 100),
      photoURL: (user.photoURL || '').slice(0, 500),
      provider,
      plan: 'free',
      planCycle: 'none',
      redeemedCode: '',
      completedLessons: [],
      bossBadges: [],
      redRating: 0,
      blueRating: 0,
    };

    await setDoc(userRef, {
      ...newProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return newProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function setAuthModalStatus(msg: string, tone: 'info' | 'error' | 'success'): void {
  const el = document.getElementById('authModalStatus');
  if (!el) return;
  el.textContent = msg;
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

async function signInGoogle(): Promise<void> {
  try {
    setAuthModalStatus('Opening Google Sign-In...', 'info');
    await signInWithPopup(auth, googleProvider);
    setAuthModalStatus('Signed in with Google! Syncing your CyberAura profile...', 'success');
    setTimeout(() => {
      if (typeof window.closeModal === 'function') window.closeModal('authModal');
    }, 550);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-closed-by-user') {
      setAuthModalStatus('Sign-in popup closed. Click Continue with Google to try again.', 'info');
    } else if (code === 'auth/popup-blocked') {
      setAuthModalStatus('Popup was blocked by your browser. Please allow popups for CyberAura Academy.', 'error');
    } else {
      setAuthModalStatus(`Google Sign-In error: ${err instanceof Error ? err.message : String(err)}`, 'error');
    }
  }
}

async function signInApple(): Promise<void> {
  try {
    setAuthModalStatus('Opening Apple Sign-In...', 'info');
    await signInWithPopup(auth, appleProvider);
    setAuthModalStatus('Signed in with Apple! Syncing your CyberAura profile...', 'success');
    setTimeout(() => {
      if (typeof window.closeModal === 'function') window.closeModal('authModal');
    }, 550);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed' || code === 'auth/invalid-credential') {
      setAuthModalStatus(
        'Apple Sign-In is wired and ready—enable the Apple provider in your Firebase Console (Authentication → Sign-in method → Apple) with your Apple Developer Service ID, or sign in instantly with Google above.',
        'info'
      );
    } else if (code === 'auth/popup-closed-by-user') {
      setAuthModalStatus('Apple Sign-In popup closed before completion.', 'info');
    } else {
      setAuthModalStatus(
        'Apple Sign-In requires the Apple provider to be enabled in Firebase Console. Use Continue with Google for instant sign-in right now.',
        'info'
      );
    }
  }
}

async function logOut(): Promise<void> {
  await signOut(auth);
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

async function redeemProCode(rawCode: string): Promise<{ ok: boolean; message: string }> {
  const user = state.user;
  if (!user || !state.profile) {
    return {
      ok: false,
      message: 'Please sign in with Google or Apple first so CyberAura Pro links to your account.',
    };
  }

  const normalized = rawCode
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

  const codePath = `redeem_codes/${normalized}`;
  const codeRef = doc(db, 'redeem_codes', normalized);
  const userRef = doc(db, 'users', user.uid);

  let codeSnap;
  try {
    codeSnap = await getDoc(codeRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, codePath);
  }

  if (!codeSnap.exists()) {
    return {
      ok: false,
      message: `Code "${normalized}" was not found. Double-check the code or contact CyberAura support.`,
    };
  }

  const codeData = codeSnap.data() as RedeemCodeDoc;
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
    const batch = writeBatch(db);
    batch.update(userRef, {
      plan: 'pro',
      planCycle: codeData.planCycle,
      redeemedCode: normalized,
      updatedAt: serverTimestamp(),
    });
    batch.update(codeRef, {
      status: 'redeemed',
      redeemedByUid: user.uid,
      redeemedByEmail: (user.email || '').slice(0, 254),
      updatedAt: serverTimestamp(),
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
      message: `CyberAura Pro (${codeData.planCycle.toUpperCase()}) unlocked! All 21 Hard & Extreme Boss labs are now open and ads are removed.`,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${codePath} + users/${user.uid}`);
  }
}

function syncLocalProgressToCloud(payload: {
  completedLessons: string[];
  bossBadges: string[];
  redRating: number;
  blueRating: number;
}): void {
  if (!state.authReady || !state.user || !state.profile) return;

  const cleanLessons = Array.from(new Set(payload.completedLessons))
    .map((s) => String(s).slice(0, 32))
    .slice(0, 50);
  const cleanBadges = Array.from(new Set(payload.bossBadges))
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
    if (!state.user || !state.profile) return;
    const userRef = doc(db, 'users', state.user.uid);
    const path = `users/${state.user.uid}`;
    try {
      await updateDoc(userRef, {
        displayName: state.profile.displayName.slice(0, 100),
        photoURL: state.profile.photoURL.slice(0, 500),
        completedLessons: cleanLessons,
        bossBadges: cleanBadges,
        redRating: cleanRed,
        blueRating: cleanBlue,
        updatedAt: serverTimestamp(),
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
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }, 1500);
}

// =========================================================================
// Founder Admin Panel Actions (Strictly Enforced by Firestore Rules)
// =========================================================================
function setAdminStatus(msg: string): void {
  const el = document.getElementById('adminStatusNotice');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
}

async function adminRefreshAll(): Promise<void> {
  if (!state.isAdmin) return;
  const usersListEl = document.getElementById('adminUsersList');
  const codesListEl = document.getElementById('adminCodesList');
  const searchInput = document.getElementById('adminUserSearch') as HTMLInputElement | null;
  const filterText = (searchInput?.value || '').trim().toLowerCase();

  try {
    const usersSnap = await getDocs(query(collection(db, 'users'), limit(50)));
    const users: UserProfileDoc[] = usersSnap.docs.map((d) => d.data() as UserProfileDoc);
    const filteredUsers = filterText
      ? users.filter(
          (u) =>
            u.email.toLowerCase().includes(filterText) ||
            u.displayName.toLowerCase().includes(filterText)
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
    handleFirestoreError(error, OperationType.LIST, 'users');
  }

  try {
    const codesSnap = await getDocs(query(collection(db, 'redeem_codes'), limit(50)));
    const codes: RedeemCodeDoc[] = codesSnap.docs.map((d) => d.data() as RedeemCodeDoc);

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
    handleFirestoreError(error, OperationType.LIST, 'redeem_codes');
  }
}

async function adminToggleUserPlan(
  targetUid: string,
  nextPlan: 'free' | 'pro',
  nextCycle: 'none' | 'monthly' | 'annual' | 'lifetime' = 'annual'
): Promise<void> {
  if (!state.isAdmin) return;
  const userRef = doc(db, 'users', targetUid);
  const path = `users/${targetUid}`;
  try {
    await updateDoc(userRef, {
      plan: nextPlan,
      planCycle: nextPlan === 'pro' ? nextCycle : 'none',
      redeemedCode: nextPlan === 'pro' ? 'ADMIN-GRANT' : '',
      updatedAt: serverTimestamp(),
    });
    if (state.user?.uid === targetUid && state.profile) {
      state.profile = {
        ...state.profile,
        plan: nextPlan,
        planCycle: nextPlan === 'pro' ? nextCycle : 'none',
      };
      notifyApp();
    }
    setAdminStatus(`Updated learner plan to ${nextPlan.toUpperCase()} (${nextCycle}).`);
    await adminRefreshAll();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function generateRandomCodeString(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const seg = () =>
    Array.from({ length: 4 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
  return `CYBERAURA-PRO-${seg()}-${seg()}`;
}

async function adminGenerateCode(
  planCycle: 'monthly' | 'annual' | 'lifetime',
  note: string
): Promise<string | null> {
  if (!state.isAdmin || !state.user) return null;
  const code = generateRandomCodeString();
  const path = `redeem_codes/${code}`;
  try {
    await setDoc(doc(db, 'redeem_codes', code), {
      code,
      planCycle,
      status: 'active',
      note: (note || '').trim().slice(0, 200),
      createdByUid: state.user.uid,
      redeemedByUid: '',
      redeemedByEmail: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setAdminStatus(`Generated single-use ${planCycle.toUpperCase()} code: ${code}`);
    await adminRefreshAll();
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

async function adminSetCodeStatus(
  codeId: string,
  nextStatus: 'active' | 'revoked'
): Promise<void> {
  if (!state.isAdmin) return;
  const path = `redeem_codes/${codeId}`;
  try {
    await updateDoc(doc(db, 'redeem_codes', codeId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    setAdminStatus(`Updated code ${codeId} to ${nextStatus.toUpperCase()}.`);
    await adminRefreshAll();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function openAdminPanel(): Promise<void> {
  if (!state.isAdmin) return;
  if (typeof window.openModal === 'function') window.openModal('adminModal');
  await adminRefreshAll();
}

// Initialize bridge & Auth listener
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

onAuthStateChanged(auth, async (user) => {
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

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    syncAdSenseVisibility(state.isPro);
    initInteractiveFX();
    renderHeaderAuthUI();
  });
} else {
  syncAdSenseVisibility(state.isPro);
  initInteractiveFX();
  renderHeaderAuthUI();
}
