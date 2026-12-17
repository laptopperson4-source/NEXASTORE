import React, { useState, useEffect, useMemo, useRef } from 'react';
import DeveloperConsole from './DeveloperConsole.jsx';
import { Search, Download, Home, Compass, Grid, TrendingUp, Bell, Package, Heart, ChevronRight, Zap, Wrench, Code, X, Gamepad2, Play, DollarSign, Star, CheckSquare, Eye, EyeOff, LogOut, Upload, Image as ImageIcon, Share2, User, ArrowLeft, AlertCircle, CheckCircle2, Lock, Pencil, MessageCircle, Settings, Mail } from 'lucide-react';

const SUPABASE_URL = "https://mapswtriwoxlscjdakpk.supabase.co";
const REST = `${SUPABASE_URL}/rest/v1`;
const STORAGEAPI = `${SUPABASE_URL}/storage/v1`;
const AUTHAPI = `${SUPABASE_URL}/auth/v1`;
const ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1hcHN3dHJpd294bHNjamRha3BrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU2MDM4MDEsImV4cCI6MjEwMTE3OTgwMX0.jkQtVSMwjzkB9NI1txeuk-RTCrxAJX_RXEyNqcdoewY";

const THEME_KEY = 'nexastore_theme_v1';
const ONBOARD_KEY = 'nexastore_onboarded_v1';

function loadTheme(userId) {
  if (!userId) return 'system';
  try {
    const v = localStorage.getItem(THEME_KEY + ':' + userId);
    if (v === 'dark' || v === 'light' || v === 'system') return v;
  } catch {}
  return 'system';
}

function saveTheme(mode, userId) {
  if (!userId) return;
  try { localStorage.setItem(THEME_KEY + ':' + userId, ['dark', 'light', 'system'].includes(mode) ? mode : 'system'); } catch {}
}

function clearLegacyTheme() {
  try { localStorage.removeItem(THEME_KEY); } catch {}
}

function hasCompletedOnboarding(userId) {
  try {
    const raw = localStorage.getItem(ONBOARD_KEY);
    const obj = raw ? JSON.parse(raw) : {};
    if (userId && obj[userId]) return true;
    if (obj.__guest) return true;
    return false;
  } catch {
    return false;
  }
}

function markOnboardingDone(userId) {
  try {
    const raw = localStorage.getItem(ONBOARD_KEY);
    const obj = raw ? JSON.parse(raw) : {};
    if (userId) obj[userId] = true;
    else obj.__guest = true;
    localStorage.setItem(ONBOARD_KEY, JSON.stringify(obj));
  } catch {}
}

async function sbSelect(table, qs, token) {
  const url = `${REST}/${table}?${qs}`;
  const opts = {
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${token || ANON_KEY}`,
      Accept: 'application/json',
    },
  };
  const r = await fetch(url, opts);
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

async function sbDownload(bucket, path, token, onProgress) {
  const url = `${STORAGEAPI}/object/${bucket}/${path}`;
  const opts = { headers: { "apikey": ANON_KEY } };
  if (token) opts.headers["authorization"] = `Bearer ${token}`;

  let r;
  try {
    r = await fetch(url, opts);
  } catch {
    throw new Error("Couldn't reach the server — check your connection and try again.");
  }
  if (!r.ok) {
    throw new Error(r.status === 404 ? "This app's file isn't available yet." : `Download failed (server said ${r.status}).`);
  }

  const total = parseInt(r.headers.get('Content-Length') || '0', 10);
  if (!r.body || !total) {
    const blob = await r.blob();
    onProgress?.(1);
    return blob;
  }

  const reader = r.body.getReader();
  const chunks = [];
  let received = 0;
  while (true) {
    let step;
    try {
      step = await reader.read();
    } catch {
      throw new Error("Connection dropped partway through — please try again.");
    }
    if (step.done) break;
    chunks.push(step.value);
    received += step.value.length;
    onProgress?.(received / total);
  }
  return new Blob(chunks);
}

function sanitizeFilename(name) {
  return (name || 'app').trim().replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '') || 'app';
}

function buildDownloadFilename(app) {
  const rawExt = (app.file_name || '').split('.').pop();
  const looksLikeExt = rawExt && rawExt.length <= 5 && /^[a-z0-9]+$/i.test(rawExt);
  const ext = looksLikeExt ? rawExt.toLowerCase() : ((app.file_type || '').includes('android') ? 'apk' : 'zip');
  return `${sanitizeFilename(app.name)}.${ext}`;
}

async function sbGetProfile(token) {
  const r = await fetch(`${AUTHAPI}/user`, {
    headers: { "apikey": ANON_KEY, "authorization": `Bearer ${token}` }
  });
  if (!r.ok) return null;
  return r.json();
}

async function sbInsert(table, data, token) {
  const opts = {
    method: "POST",
    body: JSON.stringify(data),
    headers: { "apikey": ANON_KEY, "Content-Type": "application/json", "Prefer": "return=representation" }
  };
  if (token) opts.headers["authorization"] = `Bearer ${token}`;
  const r = await fetch(`${REST}/${table}`, opts);
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

async function sbDelete(table, match, token) {
  const qs = Object.entries(match).map(([k, v]) => `${k}=eq.${v}`).join("&");
  const opts = { method: "DELETE", headers: { "apikey": ANON_KEY } };
  if (token) opts.headers["authorization"] = `Bearer ${token}`;
  const r = await fetch(`${REST}/${table}?${qs}`, opts);
  if (!r.ok) throw new Error(await r.text());
  return true;
}

async function sbUpdate(table, data, match, token) {
  const qs = Object.entries(match).map(([k, v]) => `${k}=eq.${v}`).join("&");
  const opts = {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { "apikey": ANON_KEY, "Content-Type": "application/json" }
  };
  if (token) opts.headers["authorization"] = `Bearer ${token}`;
  const r = await fetch(`${REST}/${table}?${qs}`, opts);
  if (!r.ok) throw new Error(await r.text());
  const text = await r.text();
  return text ? JSON.parse(text) : true;
}
async function sbUpload(bucket, path, file, token) {
  const url = `${STORAGEAPI}/object/${bucket}/${path}`;
  const headers = {
    apikey: ANON_KEY,
    Authorization: `Bearer ${token || ANON_KEY}`,
    'Content-Type': file.type || 'application/octet-stream',
    'x-upsert': 'true',
  };
  // Prefer POST with upsert; if object exists and policy blocks, try PUT
  let r = await fetch(url, { method: 'POST', body: file, headers });
  if (!r.ok && (r.status === 400 || r.status === 409)) {
    r = await fetch(url, { method: 'PUT', body: file, headers });
  }
  if (!r.ok) {
    const raw = await r.text();
    let nice = raw;
    try {
      const j = JSON.parse(raw);
      nice = j.message || j.error || raw;
    } catch {}
    if (/row-level security|AccessDenied|Unauthorized|403/i.test(String(nice) + String(r.status))) {
      throw new Error(
        'Upload blocked by storage permissions. Ask the store owner to run DEVELOPER_UPDATE_RLS.sql in Supabase (storage policies for screenshots/logos).'
      );
    }
    throw new Error(typeof nice === 'string' ? nice.slice(0, 220) : 'Upload failed');
  }
  try { return await r.json(); } catch { return {}; }
}

async function sbSignUp(email, password, displayName) {
  const r = await fetch(`${AUTHAPI}/signup`, {
    method: "POST",
    body: JSON.stringify({
      email,
      password,
      data: { display_name: displayName, full_name: displayName },
    }),
    headers: { "apikey": ANON_KEY, "Content-Type": "application/json" }
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.error_description || err.msg || err.error || 'Sign up failed');
  }
  return r.json();
}

async function sbSignIn(email, password) {
  const r = await fetch(`${AUTHAPI}/token?grant_type=password`, {
    method: "POST",
    body: JSON.stringify({ email, password }),
    headers: { "apikey": ANON_KEY, "Content-Type": "application/json" }
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.error_description || err.msg || err.error || 'Sign in failed');
  }
  return r.json();
}


async function sbVerifySignupCode(email, token) {
  const r = await fetch(`${AUTHAPI}/verify`, {
    method: 'POST',
    body: JSON.stringify({ email, token: String(token).replace(/\D/g, ''), type: 'signup' }),
    headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.error_description || err.msg || err.message || err.error || 'That code could not be verified');
  }
  return r.json();
}

async function sbResendSignup(email) {
  const r = await fetch(`${AUTHAPI}/resend`, {
    method: 'POST',
    body: JSON.stringify({ type: 'signup', email }),
    headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.error_description || err.msg || err.error || 'Could not resend confirmation email');
  }
  return true;
}

async function sbUpdatePassword(password, token) {
  if (!token) throw new Error('Your password reset session has expired. Request a new reset link.');
  const r = await fetch(`${AUTHAPI}/user`, {
    method: 'PUT',
    body: JSON.stringify({ password }),
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.error_description || err.msg || err.error || 'Could not update password');
  }
  return r.json().catch(() => ({}));
}

async function sbResetPassword(email) {
  const redirectTo = typeof window !== 'undefined' ? `${window.location.origin}/` : 'https://app.nexapulse.pro/';
  const r = await fetch(`${AUTHAPI}/recover`, {
    method: 'POST',
    body: JSON.stringify({ email, gotrue_meta_security: {}, redirect_to: redirectTo }),
    headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
  });
  // Supabase often returns 200 even if email unknown (anti-enumeration)
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.error_description || err.msg || err.error || 'Could not send reset email');
  }
  return true;
}

async function sbRefresh(refreshToken) {
  const r = await fetch(`${AUTHAPI}/token?grant_type=refresh_token`, {
    method: "POST",
    body: JSON.stringify({ refresh_token: refreshToken }),
    headers: { "apikey": ANON_KEY, "Content-Type": "application/json" }
  });
  if (!r.ok) return null;
  return r.json();
}

const AUTH_STORAGE_KEY = 'nexastore_auth';
function saveAuthSession(data) {
  // data: { access_token, refresh_token, expires_at?, expires_in? }
  if (!data?.access_token) return;
  const expiresAt = data.expires_at
    || (data.expires_in ? Math.floor(Date.now() / 1000) + Number(data.expires_in) : null);
  const payload = {
    access_token: data.access_token,
    refresh_token: data.refresh_token || null,
    expires_at: expiresAt,
  };
  try {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(payload));
    localStorage.setItem('token', data.access_token); // backward compat
  } catch {}
}
function loadAuthSession() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  const token = localStorage.getItem('token');
  return token ? { access_token: token, refresh_token: null, expires_at: null } : null;
}
function clearAuthSession() {
  try {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    localStorage.removeItem('token');
  } catch {}
}
async function restoreSession() {
  const saved = loadAuthSession();
  if (!saved?.access_token) return null;
  const now = Math.floor(Date.now() / 1000);
  const expired = saved.expires_at && Number(saved.expires_at) < (now + 60);

  // Prefer refresh when token is expired/near-expiry
  if (expired && saved.refresh_token) {
    const refreshed = await sbRefresh(saved.refresh_token);
    if (refreshed?.access_token) {
      saveAuthSession(refreshed);
      const user = await sbGetProfile(refreshed.access_token);
      if (user) return { token: refreshed.access_token, user, session: refreshed };
    }
    clearAuthSession();
    return null;
  }

  let user = await sbGetProfile(saved.access_token);
  if (user) return { token: saved.access_token, user, session: saved };

  if (saved.refresh_token) {
    const refreshed = await sbRefresh(saved.refresh_token);
    if (refreshed?.access_token) {
      saveAuthSession(refreshed);
      user = await sbGetProfile(refreshed.access_token);
      if (user) return { token: refreshed.access_token, user, session: refreshed };
    }
  }
  clearAuthSession();
  return null;
}


async function refreshStoredSessionIfNeeded() {
  const refresh = async () => {
    const saved = loadAuthSession();
    if (!saved?.access_token) return null;
    if (!saved.refresh_token) return saved.access_token;
    const now = Math.floor(Date.now() / 1000);
    if (!saved.expires_at || Number(saved.expires_at) > now + 180) return saved.access_token;
    const refreshed = await sbRefresh(saved.refresh_token);
    if (refreshed?.access_token) {
      saveAuthSession(refreshed);
      return refreshed.access_token;
    }
    if (saved.expires_at && Number(saved.expires_at) <= now) clearAuthSession();
    return null;
  };

  // Coordinate refresh-token rotation between tabs to avoid concurrent refreshes.
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request('nexastore-auth-refresh', refresh);
  }
  return refresh();
}


/* ============================================
   SHARED: Logo, icon maps, themes
   ============================================ */
const DOWNLOADS_KEY = 'nexastore_downloads_v1';

function getDownloadHistory() {
  try {
    const raw = localStorage.getItem(DOWNLOADS_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function markDownloaded(app) {
  if (!app?.id) return;
  const list = getDownloadHistory().filter((d) => d.appId !== app.id);
  list.unshift({
    appId: app.id,
    name: app.name || 'App',
    logo_url: app.logo_url || null,
    category: app.category || null,
    tagline: app.tagline || null,
    price: app.price,
    downloadedAt: new Date().toISOString(),
  });
  try {
    localStorage.setItem(DOWNLOADS_KEY, JSON.stringify(list.slice(0, 100)));
  } catch {}
}

function resolveDownloadApps(allApps) {
  const hist = getDownloadHistory();
  const byId = Object.fromEntries((allApps || []).map((a) => [a.id, a]));
  return hist.map((h) => {
    const live = byId[h.appId];
    return live
      ? { ...live, downloadedAt: h.downloadedAt }
      : {
          id: h.appId,
          name: h.name,
          logo_url: h.logo_url,
          category: h.category,
          tagline: h.tagline,
          price: h.price,
          downloadedAt: h.downloadedAt,
          status: 'approved',
        };
  }).filter((app) => !(Number(app.price) > 0));
}

/** Mobile-friendly download status via Notification API (best-effort). */
async function ensureNotifPermission() {
  try {
    if (typeof Notification === 'undefined') return false;
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;
    const r = await Notification.requestPermission();
    return r === 'granted';
  } catch {
    return false;
  }
}

function showDownloadNotification(title, body, tag) {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return null;
    return new Notification(title, {
      body,
      tag: tag || 'nexastore-download',
      renotify: true,
      silent: false,
    });
  } catch {
    return null;
  }
}

async function uploadProfileAvatar(file, userId, token) {
  if (!file || !userId || !token) throw new Error('Missing file or session');
  if (!file.type?.startsWith('image/')) throw new Error('Please choose an image file');
  if (file.size > 2 * 1024 * 1024) throw new Error('Image must be under 2 MB');
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const path = `${userId}/avatar.${ext}`;

  const saveLocalOnly = async (reason) => {
    // Device-only fallback when storage bucket is missing
    if (file.size > 400 * 1024) {
      throw new Error(
        'Cloud photo storage is not set up yet (bucket missing). Use an image under 400 KB, or create the nexastore-avatars bucket in Supabase Storage.'
      );
    }
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Could not read image'));
      reader.readAsDataURL(file);
    });
    try {
      localStorage.setItem(`nexastore_avatar_${userId}`, dataUrl);
    } catch {
      throw new Error('Could not save photo on this device (storage full). Try a smaller image.');
    }
    try {
      await sbUpdate('profiles', { avatar_url: null }, { id: userId }, token);
    } catch {}
    return dataUrl;
  };

  try {
    try {
      await fetch(`${STORAGEAPI}/object/nexastore-avatars/${path}`, {
        method: 'DELETE',
        headers: { apikey: ANON_KEY, authorization: `Bearer ${token}` },
      });
    } catch {}
    await sbUpload('nexastore-avatars', path, file, token);
    const publicUrl = `${STORAGEAPI}/object/public/nexastore-avatars/${path}?t=${Date.now()}`;
    try {
      await sbUpdate('profiles', { avatar_url: publicUrl }, { id: userId }, token);
    } catch {}
    try {
      localStorage.setItem(`nexastore_avatar_${userId}`, publicUrl);
    } catch {}
    return publicUrl;
  } catch (e) {
    const msg = String(e?.message || e || '');
    if (/NoSuchBucket|Bucket not found|404/i.test(msg)) {
      return saveLocalOnly('bucket');
    }
    throw new Error(msg.includes('{') ? 'Could not upload photo. Check storage bucket setup.' : msg);
  }
}

function getLocalAvatar(userId) {
  try {
    return localStorage.getItem(`nexastore_avatar_${userId}`) || null;
  } catch {
    return null;
  }
}

/** Resolve avatar URL from profile + local fallback */
function resolveAvatarUrl(profile) {
  if (!profile) return null;
  return profile.avatar_url || (profile.id ? getLocalAvatar(profile.id) : null) || null;
}

/** Letter fallback when no photo */
function avatarInitial(profile) {
  const s = (profile?.display_name || profile?.developer_name || profile?.email || '?').trim();
  return (s.charAt(0) || '?').toUpperCase();
}

/**
 * Shared user avatar — photo everywhere when available, letter only as fallback.
 * size: number (px) or Tailwind-like preset via className
 */
function UserAvatar({ profile, size = 32, className = '', rounded = 'rounded-full', textClass = '' }) {
  const url = resolveAvatarUrl(profile);
  const style = typeof size === 'number' ? { width: size, height: size } : undefined;
  const base = `overflow-hidden flex items-center justify-center shrink-0 bg-[#7A263A] text-white font-bold ${rounded} ${className}`;
  if (url) {
    return (
      <div className={base} style={style}>
        <img src={url} alt="" className="w-full h-full object-cover" />
      </div>
    );
  }
  const font = typeof size === 'number' ? Math.max(11, Math.round(size * 0.38)) : 14;
  return (
    <div className={`${base} ${textClass}`} style={style}>
      <span style={{ fontSize: font }}>{avatarInitial(profile)}</span>
    </div>
  );
}




function NexaLogo({ size = 36, className = '' }) {
  return (
    <img
      src="/branding/nexastore-mark.svg"
      alt="NexaStore"
      width={size}
      height={size}
      className={`flex-shrink-0 ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

function formatPrice(price) {
  const p = parseFloat(price) || 0;
  if (p <= 0) return 'Free';
  return 'Free';
}

function mergeProfile(profile, authUser = null) {
  if (!profile?.id) return profile;
  const metadata = authUser?.user_metadata || {};
  return {
    ...profile,
    email: profile.email || authUser?.email || null,
    display_name: profile.display_name || metadata.display_name || metadata.full_name || null,
    avatar_url: profile.avatar_url || metadata.avatar_url || getLocalAvatar(profile.id) || null,
  };
}
async function enrichAppsWithDevelopers(apps) {
  if (!apps?.length) return apps || [];
  const ids = [...new Set(apps.map((app) => app.dev_id).filter(Boolean))];
  if (!ids.length) return apps;
  try {
    const profiles = await sbSelect('public_profiles', `id=in.(${ids.join(',')})&select=id,display_name`);
    const names = Object.fromEntries((profiles || []).map((profile) => [profile.id, profile.display_name || null]));
    return apps.map((app) => ({ ...app, developer_name: app.developer_name || names[app.dev_id] || null }));
  } catch { return apps; }
}
/**
 * Storefront catalogue helpers.
 *  
 *  
 */
const categoryIconMap = {
  Tools: Wrench, Games: Gamepad2, Entertainment: Play, Finance: DollarSign,
  Productivity: Zap, Developer: Code, Business: Package, Education: CheckSquare,
};

const cardThemes = [
  { grad: 'bg-[#7A263A]', icon: 'text-[#7A263A]', btn: 'bg-[#7A263A] hover:bg-[#641D2F]' },
  { grad: 'bg-[#7A263A]', icon: 'text-[#7A263A]', btn: 'bg-[#7A263A] hover:bg-[#641D2F]' },
  { grad: 'bg-[#7A263A]', icon: 'text-orange-600', btn: 'bg-orange-600 hover:bg-orange-700' },
  { grad: 'bg-[#7A263A]', icon: 'text-[#7A263A]', btn: 'bg-[#7A263A] hover:bg-[#641D2F]' },
  { grad: 'bg-[#7A263A]', icon: 'text-[#7A263A]', btn: 'bg-[#7A263A] hover:bg-[#641D2F]' },
];

const smallIconThemes = [
  'bg-[#7A263A]',
  'bg-[#7A263A]',
  'bg-[#7A263A]',
  'bg-[#7A263A]',
  'bg-[#7A263A]',
];

const pastelCategories = [
  { name: 'Tools', icon: Wrench, bg: 'bg-[#F4E9EB]', color: 'text-[#7A263A]' },
  { name: 'Games', icon: Gamepad2, bg: 'bg-blue-100', color: 'text-blue-600' },
  { name: 'Entertainment', icon: Play, bg: 'bg-rose-100', color: 'text-rose-500' },
  { name: 'Finance', icon: DollarSign, bg: 'bg-orange-100', color: 'text-orange-500' },
  { name: 'Productivity', icon: Zap, bg: 'bg-[#F4E9EB]', color: 'text-[#7A263A]' },
  { name: 'Developer', icon: Code, bg: 'bg-[#F4E9EB]', color: 'text-[#7A263A]' },
];



function AuthModal({ onClose, onAuth, session, initialMode = 'signin', dark = false }) {
  const [mode, setMode] = useState(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [verificationCode, setVerificationCode] = useState(['', '', '', '', '', '']);
  const [verificationState, setVerificationState] = useState('idle');
  const codeRefs = useRef([]);

  useEffect(() => setMode(initialMode || 'signin'), [initialMode]);

  const isSignup = mode === 'signup';
  const isForgot = mode === 'forgot';
  const isRecovery = mode === 'recovery';
  const isVerification = mode === 'verify';
  const heading = dark ? 'text-white' : 'text-[#2B1720]';
  const muted = dark ? 'text-slate-400' : 'text-[#817177]';
  const field = `w-full rounded-xl border px-4 py-3.5 text-[15px] text-[color:inherit] outline-none transition-colors focus:border-[#7A263A] focus:ring-2 focus:ring-[#7A263A]/15 ${dark ? 'border-white/15 bg-white/[0.06] text-white placeholder:text-slate-500' : 'border-[#E7DEDA] bg-white text-[#2B1720] placeholder:text-[#A99BA0]'}`;
  const label = `mb-1.5 block text-[12px] font-semibold ${dark ? 'text-slate-300' : 'text-[#55454A]'}`;

  const friendlyError = (err) => {
    const raw = String(err?.message || err || '').trim();
    if (/invalid login credentials|invalid email or password/i.test(raw)) return 'That email and password combination does not match. Check both and try again.';
    if (/user already registered|already been registered/i.test(raw)) return 'An account may already exist for this email. Try signing in or reset the password.';
    if (/password.*(weak|at least|characters|length)|weakpassword/i.test(raw)) return 'Choose a stronger password. Use at least 8 characters and a mix of letters and numbers.';
    if (/rate limit|too many requests|email rate limit/i.test(raw)) return 'Too many attempts in a short time. Wait a little before trying again.';
    if (/email not confirmed|not confirmed/i.test(raw)) return 'This email has not been confirmed yet. Enter the verification code sent to your inbox.';
    if (/expired|invalid.*token|token.*invalid|invalid.*otp|otp.*invalid/i.test(raw)) return 'That code is incorrect or has expired. Check the email and try again, or request a new code.';
    return raw || 'Something went wrong. Please try again.';
  };

  const resetMessages = () => { setError(''); setInfo(''); };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setVerificationCode(['', '', '', '', '', '']);
    setVerificationState('idle');
    resetMessages();
  };

  const finishAuthentication = (authSession) => {
    const accessToken = authSession?.access_token;
    if (!accessToken) throw new Error('Verification succeeded but Supabase did not return a session. Try signing in.');
    onAuth?.(authSession);
    onClose?.();
  };

  const submitVerification = async (codeValue) => {
    const code = String(codeValue || verificationCode.join('')).replace(/\D/g, '').slice(0, 6);
    if (code.length !== 6 || loading || verificationState === 'success') return;
    setLoading(true);
    setVerificationState('checking');
    resetMessages();
    try {
      const result = await sbVerifySignupCode(pendingEmail, code);
      setVerificationState('success');
      setInfo('Email verified. Your account is ready.');
      window.setTimeout(() => {
        try { finishAuthentication(result?.session || result); }
        catch (err) { setVerificationState('error'); setError(friendlyError(err)); setLoading(false); }
      }, 850);
    } catch (err) {
      setVerificationState('error');
      setError(friendlyError(err));
      setVerificationCode(['', '', '', '', '', '']);
      window.setTimeout(() => codeRefs.current[0]?.focus(), 80);
      setLoading(false);
    }
  };

  const updateCodeDigit = (index, rawValue) => {
    const digits = String(rawValue || '').replace(/\D/g, '');
    if (!digits) {
      const next = [...verificationCode];
      next[index] = '';
      setVerificationCode(next);
      setVerificationState('idle');
      return;
    }
    const next = [...verificationCode];
    const pasted = digits.slice(0, 6 - index).split('');
    pasted.forEach((digit, offset) => { next[index + offset] = digit; });
    setVerificationCode(next);
    setVerificationState('idle');
    resetMessages();
    const nextIndex = Math.min(index + pasted.length, 5);
    if (next.join('').length === 6) {
      codeRefs.current[5]?.blur();
      submitVerification(next.join(''));
    } else {
      codeRefs.current[nextIndex]?.focus();
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    resetMessages();
    const cleanEmail = email.trim().toLowerCase();

    if (isSignup) {
      if (displayName.trim().length < 2) { setError('Enter the name you want shown on your NexaStore profile.'); return; }
      if (password.length < 8) { setError('Use at least 8 characters for your password.'); return; }
      if (password !== confirmPassword) { setError('The two passwords do not match.'); return; }
    }
    if (isRecovery) {
      if (password.length < 8) { setError('Use at least 8 characters for your new password.'); return; }
      if (password !== confirmPassword) { setError('The two passwords do not match.'); return; }
    }

    setLoading(true);
    try {
      if (isForgot) {
        if (!cleanEmail) throw new Error('Enter your email address first.');
        await sbResetPassword(cleanEmail);
        setInfo('If an account exists for this address, a password reset email is on its way. Check your inbox and spam folder.');
        return;
      }

      if (isRecovery) {
        await sbUpdatePassword(password, session);
        const saved = loadAuthSession();
        onAuth?.(saved?.access_token ? saved : { access_token: session });
        onClose?.();
        return;
      }

      if (isSignup) {
        const result = await sbSignUp(cleanEmail, password, displayName.trim());
        // Always show the OTP screen after a successful signup. Some GoTrue
        // configurations may return a session alongside the user response;
        // that must not prevent the code-entry UI from appearing.
        setPendingEmail(cleanEmail);
        setEmail(cleanEmail);
        setVerificationCode(['', '', '', '', '', '']);
        setVerificationState('idle');
        setPassword('');
        setConfirmPassword('');
        setMode('verify');
        return;
      }

      const result = await sbSignIn(cleanEmail, password);
      const authSession = result?.session || result;
      const accessToken = authSession?.access_token || result?.access_token;
      if (!accessToken) throw new Error('Sign in did not return a session. Please try again.');
      onAuth?.(authSession?.access_token ? authSession : {
        access_token: accessToken,
        refresh_token: result?.refresh_token,
        expires_in: result?.expires_in,
      });
      onClose?.();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    const target = (pendingEmail || email).trim().toLowerCase();
    if (!target) { setError('Enter the email address you used to create the account.'); return; }
    setResending(true);
    resetMessages();
    try {
      await sbResendSignup(target);
      setVerificationCode(['', '', '', '', '', '']);
      setVerificationState('idle');
      setInfo('A new verification code has been requested. Check your inbox and spam folder.');
      codeRefs.current[0]?.focus();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[250] flex items-center justify-center bg-[#211218]/65 p-3 backdrop-blur-sm sm:p-6"
      onClick={() => !loading && onClose?.()}>
      <style>{`
        @keyframes nx-code-pop { 0% { transform: translateY(7px) scale(.92); opacity: .25; } 70% { transform: translateY(-2px) scale(1.03); } 100% { transform: translateY(0) scale(1); opacity: 1; } }
        @keyframes nx-verify-pulse { 0%,100% { box-shadow: 0 0 0 0 rgba(122,38,58,0); } 50% { box-shadow: 0 0 0 5px rgba(122,38,58,.13); } }
        @keyframes nx-verify-shake { 0%,100% { transform: translateX(0); } 20%,60% { transform: translateX(-4px); } 40%,80% { transform: translateX(4px); } }
        @keyframes nx-verify-check { 0% { transform: scale(.5) rotate(-18deg); opacity: 0; } 65% { transform: scale(1.12) rotate(5deg); opacity: 1; } 100% { transform: scale(1) rotate(0); opacity: 1; } }
        .nx-code-digit { animation: nx-code-pop .18s ease-out both; }
        .nx-code-checking { animation: nx-verify-pulse 1s ease-in-out infinite; }
        .nx-code-error { animation: nx-verify-shake .34s ease-in-out; }
        .nx-code-success { animation: nx-verify-check .42s cubic-bezier(.2,.8,.2,1) both; }
        @media (prefers-reduced-motion: reduce) { .nx-code-digit,.nx-code-checking,.nx-code-error,.nx-code-success { animation: none !important; } }
      `}</style>
      <div role="dialog" aria-modal="true" aria-labelledby="nexastore-auth-title"
        className={`grid h-[min(760px,94dvh)] max-h-[94dvh] min-h-0 w-full max-w-[880px] grid-rows-[minmax(0,1fr)] grid-cols-1 overflow-hidden rounded-[26px] shadow-[0_28px_90px_rgba(20,8,13,.35)] sm:rounded-[30px] lg:grid-cols-[.88fr_1.12fr] ${dark ? 'border border-white/10 bg-[#151116]' : 'bg-white'}`}
        onClick={(event) => event.stopPropagation()}>

        <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#2B1720] p-9 text-white lg:flex xl:p-11">
          <div aria-hidden="true" className="absolute -right-24 -top-20 h-72 w-72 rounded-full border border-white/10" />
          <div aria-hidden="true" className="absolute -bottom-28 -left-20 h-72 w-72 rounded-full border border-white/10" />
          <div className="relative z-10 flex items-center gap-3">
            <NexaLogo size={42} className="rounded-xl" />
            <div><p className="text-[16px] font-bold tracking-tight">NexaStore</p><p className="text-[10px] font-medium text-[#D6BFC5]">The software shelf</p></div>
          </div>
          <div className="relative z-10 my-12">
            <p className="mb-4 text-[11px] font-semibold text-[#D6A6B1]">YOUR NEXASTORE ACCOUNT</p>
            <h2 className="max-w-[330px] text-[34px] font-bold leading-[1.13] tracking-[-.025em]">Your apps, saved in one place.</h2>
            <p className="mt-4 max-w-[320px] text-[14px] leading-7 text-[#E4CDD1]">Sign in to keep your wishlist and profile with your account. Your download history stays available on this device.</p>
          </div>
          <div className="relative z-10 space-y-3 border-t border-white/15 pt-5 text-[12px] text-[#E4CDD1]">
            <p>Save apps for later with your wishlist.</p><p>Keep your download history available.</p><p>Manage your profile and preferences.</p>
          </div>
        </aside>

        <section className="relative flex min-h-0 flex-col overflow-hidden p-5 sm:p-8 lg:p-10">
          <div className="mb-7 flex items-center justify-between">
            <div className="flex items-center gap-2.5 lg:hidden"><NexaLogo size={34} /><span className={heading + ' text-[15px] font-bold'}>NexaStore</span></div>
            <span className="hidden lg:block" />
            <button type="button" onClick={onClose} aria-label="Close sign in" className={`ml-auto rounded-xl p-2 transition-colors ${dark ? 'text-slate-400 hover:bg-white/10' : 'text-[#8C7D82] hover:bg-[#F6F3F1]'}`}><X size={19} /></button>
          </div>

          {isVerification ? (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="mx-auto flex min-h-[420px] max-w-[420px] flex-col justify-center py-4">
                <div className={`mb-6 flex h-14 w-14 items-center justify-center rounded-2xl transition-all duration-300 ${verificationState === 'success' ? 'bg-emerald-50 text-emerald-600 nx-code-success' : verificationState === 'checking' ? 'bg-[#F4E9EB] text-[#7A263A] nx-code-checking' : 'bg-[#F4E9EB] text-[#7A263A]'}`}>
                  {verificationState === 'success' ? <CheckCircle2 size={28} /> : verificationState === 'checking' ? <span className="h-6 w-6 animate-spin rounded-full border-[3px] border-[#7A263A]/20 border-t-[#7A263A]" /> : <Mail size={27} />}
                </div>
                <p className="mb-2 text-[11px] font-semibold tracking-wide text-[#7A263A]">EMAIL VERIFICATION</p>
                <h1 id="nexastore-auth-title" className={heading + ' text-[27px] font-bold leading-tight tracking-[-.025em]'}>
                  {verificationState === 'success' ? 'Email verified.' : 'Enter your verification code.'}
                </h1>
                <p className={muted + ' mt-3 text-[14px] leading-6'}>
                  We sent a 6-digit code to <strong className={heading}>{pendingEmail}</strong>. Enter it below to activate your NexaStore account.
                </p>
                <div className="mt-8">
                  <label className={label}>6-digit verification code</label>
                  <div className={`flex items-center justify-between gap-2 sm:gap-3 ${verificationState === 'error' ? 'nx-code-error' : ''} ${verificationState === 'checking' ? 'opacity-70' : ''}`}>
                    {verificationCode.map((digit, index) => (
                      <input key={index} ref={(node) => { codeRefs.current[index] = node; }}
                        aria-label={`Verification digit ${index + 1}`} autoComplete={index === 0 ? 'one-time-code' : 'off'}
                        type="text" inputMode="numeric" pattern="[0-9]*" maxLength={index === 0 ? 6 : 1}
                        value={digit} disabled={loading || verificationState === 'success'}
                        onChange={(event) => updateCodeDigit(index, event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Backspace' && !verificationCode[index] && index > 0) codeRefs.current[index - 1]?.focus();
                          if (event.key === 'ArrowLeft' && index > 0) codeRefs.current[index - 1]?.focus();
                          if (event.key === 'ArrowRight' && index < 5) codeRefs.current[index + 1]?.focus();
                        }}
                        onPaste={(event) => {
                          event.preventDefault();
                          const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
                          if (pasted) {
                            const next = [...verificationCode];
                            pasted.split('').forEach((digit, i) => { next[i] = digit; });
                            setVerificationCode(next);
                            if (pasted.length === 6) submitVerification(next.join(''));
                            else codeRefs.current[pasted.length]?.focus();
                          }
                        }}
                        className={`h-[58px] min-w-0 flex-1 rounded-xl border text-center text-[24px] font-bold tabular-nums outline-none transition-all duration-200 focus:border-[#7A263A] focus:ring-2 focus:ring-[#7A263A]/20 disabled:opacity-70 ${dark ? 'border-white/15 bg-white/[0.06] text-white' : 'border-[#E7DEDA] bg-white text-[#2B1720]'} ${digit ? 'border-[#C99DA7] nx-code-digit' : ''} ${verificationState === 'success' ? 'border-emerald-400 bg-emerald-50 text-emerald-700' : ''}`}
                      />
                    ))}
                  </div>
                  <p className={muted + ' mt-3 text-[11px]'}>{verificationState === 'checking' ? 'Checking your code…' : verificationState === 'success' ? 'Your email address has been confirmed.' : 'The code is verified automatically once all six digits are entered.'}</p>
                </div>
                {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-[12px] leading-5 text-red-700">{error}</p>}
                {info && <p role="status" className="mt-4 rounded-xl bg-[#F4E9EB] px-3.5 py-3 text-[12px] leading-5 text-[#7A263A]">{info}</p>}
                <div className={dark ? 'mt-7 rounded-2xl border border-white/10 bg-white/[0.04] p-4' : 'mt-7 rounded-2xl border border-[#EAE1DE] bg-[#FBF8F7] p-4'}>
                  <p className={heading + ' text-[12px] font-semibold'}>Didn't receive the code?</p>
                  <p className={muted + ' mt-1 text-[12px] leading-5'}>Check your spam folder, or request another code.</p>
                  <button type="button" onClick={handleResend} disabled={resending || loading} className="mt-3 w-full rounded-xl border border-[#D9B9C0] px-4 py-2.5 text-[12px] font-bold text-[#7A263A] disabled:opacity-50">
                    {resending ? 'Sending…' : 'Resend verification code'}
                  </button>
                </div>
                <button type="button" onClick={() => switchMode('signin')} className="mt-6 text-left text-[13px] font-semibold text-[#7A263A]">Back to sign in</button>
              </div>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <div className="min-h-0 flex-1 overflow-y-auto">
                <div className="mx-auto max-w-[420px] pb-2">
                  <div className="mb-7">
                    <p className="text-[11px] font-semibold text-[#7A263A]">{isRecovery ? 'ACCOUNT RECOVERY' : isForgot ? 'PASSWORD HELP' : isSignup ? 'JOIN NEXASTORE' : 'WELCOME BACK'}</p>
                    <h1 id="nexastore-auth-title" className={heading + ' mt-2 text-[28px] font-bold leading-[1.12] tracking-[-.025em] sm:text-[31px]'}>
                      {isRecovery ? 'Choose a new password.' : isForgot ? 'Reset your password.' : isSignup ? 'Create your account.' : 'Sign in to NexaStore.'}
                    </h1>
                    <p className={muted + ' mt-2 text-[13px] leading-6'}>
                      {isRecovery ? 'Set a new password for your NexaStore account.' : isForgot ? 'Enter the email address linked to your account. We’ll send a reset link if it exists.' : isSignup ? 'Create an account. We’ll email you a 6-digit code to verify your address before you can sign in.' : 'Your wishlist and download history are waiting for you.'}
                    </p>
                  </div>

                  {(mode === 'signin' || mode === 'signup') && (
                    <div className={`mb-6 grid grid-cols-2 rounded-xl p-1 ${dark ? 'bg-white/[0.06]' : 'bg-[#F6F3F1]'}`}>
                      <button type="button" onClick={() => switchMode('signin')} className={`rounded-lg px-3 py-2.5 text-[13px] font-semibold transition-colors ${mode === 'signin' ? 'bg-white text-[#7A263A] shadow-sm' : muted}`}>Sign in</button>
                      <button type="button" onClick={() => switchMode('signup')} className={`rounded-lg px-3 py-2.5 text-[13px] font-semibold transition-colors ${mode === 'signup' ? 'bg-white text-[#7A263A] shadow-sm' : muted}`}>Create account</button>
                    </div>
                  )}

                  <form id="nexa-auth-form" onSubmit={handleSubmit} className="space-y-4" autoComplete="on">
                    {isSignup && (
                      <div><label htmlFor="nexa-auth-display-name" className={label}>Display name</label><input id="nexa-auth-display-name" name="name" type="text" autoComplete="name" required minLength={2} maxLength={48} value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="How should we address you?" className={field} /></div>
                    )}
                    {!isRecovery && (
                      <div><label htmlFor="nexa-auth-email" className={label}>Email address</label><input id="nexa-auth-email" name="email" type="email" inputMode="email" required autoComplete={isSignup ? 'email' : 'username'} autoCapitalize="none" autoCorrect="off" spellCheck={false} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className={field} /></div>
                    )}
                    {!isForgot && (
                      <div>
                        <div className="mb-1.5 flex items-center justify-between gap-3"><label htmlFor="nexa-auth-password" className={label + ' mb-0'}>{isRecovery ? 'New password' : 'Password'}</label>{mode === 'signin' && <button type="button" onClick={() => switchMode('forgot')} className="text-[11px] font-semibold text-[#7A263A] hover:text-[#641D2F]">Forgot password?</button>}</div>
                        <div className="relative"><input id="nexa-auth-password" name={isRecovery ? 'new-password' : 'password'} type={showPassword ? 'text' : 'password'} autoComplete={isSignup || isRecovery ? 'new-password' : 'current-password'} required minLength={isSignup || isRecovery ? 8 : undefined} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={isSignup || isRecovery ? 'At least 8 characters' : 'Enter your password'} className={field + ' pr-12'} /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'} className={`absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-2 ${muted}`}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>
                        {(isSignup || isRecovery) && <p className={muted + ' mt-1.5 text-[11px]'}>Use at least 8 characters. A longer passphrase is even better.</p>}
                      </div>
                    )}
                    {(isSignup || isRecovery) && (
                      <div><label htmlFor="nexa-auth-confirm-password" className={label}>Confirm password</label><input id="nexa-auth-confirm-password" name="confirm-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" required minLength={8} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Enter the password again" className={field} /></div>
                    )}
                    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-[12px] leading-5 text-red-700">{error}</p>}
                    {info && <p role="status" className="rounded-xl border border-[#E5CDD2] bg-[#F8EFF1] px-3.5 py-3 text-[12px] leading-5 text-[#7A263A]">{info}</p>}
                  </form>
                  {isForgot || isRecovery ? <button type="button" onClick={() => switchMode('signin')} className="mt-6 w-full text-center text-[12px] font-semibold text-[#7A263A]">Back to sign in</button> : (
                    <p className={muted + ' mt-6 text-center text-[11px] leading-5'}>{isSignup ? <>By creating an account, you agree to our <a href="/terms/" target="_blank" rel="noreferrer" className="font-semibold text-[#7A263A] underline underline-offset-2">Terms</a> and <a href="/privacy/" target="_blank" rel="noreferrer" className="font-semibold text-[#7A263A] underline underline-offset-2">Privacy Policy</a>.</> : 'Your account stays signed in on this device until you sign out.'}</p>
                  )}
                </div>
              </div>
              <div className={`shrink-0 border-t pt-4 ${dark ? 'border-white/10 bg-[#151116]' : 'border-[#EEE5E2] bg-white'}`}>
                <button type="submit" form="nexa-auth-form" disabled={loading} className="flex w-full items-center justify-center rounded-xl bg-[#7A263A] px-5 py-3.5 text-[13px] font-bold text-white transition-colors hover:bg-[#641D2F] disabled:cursor-wait disabled:opacity-55">
                  {loading ? 'Please wait…' : isRecovery ? 'Save new password' : isForgot ? 'Send reset link' : isSignup ? 'Create account' : 'Sign in'}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
const ERROR_REPORT_MAILTO = 'help@nexapulse.pro';

function buildErrorReportPayload({ message, stack, where, extra }) {
  const visitor = (() => {
    try { return localStorage.getItem('nexastore_visitor_id') || ''; } catch { return ''; }
  })();
  return {
    at: new Date().toISOString(),
    url: typeof window !== 'undefined' ? window.location.href : '',
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
    visitorId: visitor,
    where: where || 'unknown',
    message: String(message || 'Unknown error').slice(0, 800),
    stack: String(stack || '').slice(0, 2500),
    extra: extra ? String(extra).slice(0, 1000) : '',
  };
}

/** Open mail client with a prefilled error log for the NexaStore team. */
function reportErrorToSupport(payload) {
  const p = payload || buildErrorReportPayload({});
  const subject = encodeURIComponent(`NexaStore error report · ${p.where || 'app'}`);
  const body = encodeURIComponent(
    [
      'A NexaStore user reported an error.',
      '',
      `When: ${p.at}`,
      `Page: ${p.url}`,
      `Where: ${p.where}`,
      `Visitor ID: ${p.visitorId || '(none)'}`,
      '',
      `Message: ${p.message}`,
      '',
      'Stack / details:',
      p.stack || '(none)',
      p.extra ? `\nExtra:\n${p.extra}` : '',
      '',
      `User-Agent: ${p.userAgent}`,
    ].join('\n')
  );
  const href = `mailto:${ERROR_REPORT_MAILTO}?subject=${subject}&body=${body}`;
  try {
    const a = document.createElement('a');
    a.href = href;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } catch {
    try { window.location.href = href; } catch {}
  }
  return href;
}

/** Soft in-app error card (not a red console dump). Reportable = user can't fix it. */
function AppErrorCard({ title, message, reportable = true, onRetry, onDismiss, where, stack, dark }) {
  const [sent, setSent] = useState(false);
  const bg = dark ? 'bg-[#12172f] border-white/10' : 'bg-white border-gray-200';
  const text = dark ? 'text-white' : 'text-gray-900';
  const sub = dark ? 'text-slate-400' : 'text-gray-500';
  return (
    <div className={`rounded-2xl border shadow-lg p-4 ${bg}`} style={{ fontFamily: "'Poppins', sans-serif" }}>
      <div className="flex items-start gap-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${dark ? 'bg-amber-500/15' : 'bg-amber-50'}`}>
          <AlertCircle size={20} className="text-amber-500" />
        </div>
        <div className="flex-1 min-w-0">
          <p className={`font-bold text-[14px] ${text}`}>{title || 'Something went wrong'}</p>
          <p className={`text-[13px] mt-1 leading-relaxed ${sub}`}>
            {message || 'Please try again in a moment.'}
          </p>
          {reportable && (
            <p className={`text-[12px] mt-2 ${sub}`}>
              {sent
                ? 'Thanks — if your email app opened, send the message so we can investigate. Try again later.'
                : "If this keeps happening, send us an error log. We'll look into it — then try again later."}
            </p>
          )}
          <div className="flex flex-wrap gap-2 mt-3">
            {onRetry && (
              <button type="button" onClick={onRetry}
                className="px-3.5 py-2 rounded-xl text-[12.5px] font-bold text-white bg-[#7A263A] hover:bg-[#7A263A]">
                Try again
              </button>
            )}
            {reportable && !sent && (
              <button
                type="button"
                onClick={() => {
                  reportErrorToSupport(buildErrorReportPayload({ message, stack, where }));
                  setSent(true);
                }}
                className={`px-3.5 py-2 rounded-xl text-[12.5px] font-bold ${dark ? 'bg-white/10 text-white hover:bg-white/15' : 'bg-gray-100 text-gray-800 hover:bg-gray-200'}`}
              >
                Send error log
              </button>
            )}
            {onDismiss && (
              <button type="button" onClick={onDismiss}
                className={`px-3.5 py-2 rounded-xl text-[12.5px] font-semibold ${sub}`}>
                Dismiss
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    try {
      console.warn('[NexaStore]', error?.message || error, info?.componentStack);
    } catch {}
  }
  render() {
    if (this.state.error) {
      const err = this.state.error;
      return (
        <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center p-4">
          <div className="w-full max-w-md">
            <AppErrorCard
              title="NexaStore hit a problem"
              message={err?.message || 'An unexpected error stopped this screen from loading.'}
              reportable
              where="ErrorBoundary"
              stack={err?.stack}
              onRetry={() => {
                this.setState({ error: null });
                try { window.location.reload(); } catch {}
              }}
            />
            <p className="text-center text-[12px] text-gray-400 mt-4">NexaStore · app.nexapulse.pro</p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}


function ProfileView({ session, profile, onSignOut, onOpenAuth, onProfileUpdated, onOpenDeveloper, dark, onToggleTheme }) {
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarErr, setAvatarErr] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [nameBusy, setNameBusy] = useState(false);
  const [nameErr, setNameErr] = useState('');

  const onPickAvatar = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !session || !profile?.id) return;
    setAvatarBusy(true);
    setAvatarErr('');
    try {
      const url = await uploadProfileAvatar(file, profile.id, session);
      const next = { ...profile, avatar_url: url };
      onProfileUpdated?.(next);
    } catch (err) {
      const raw = err?.message || 'Could not upload avatar';
      let nice = raw;
      try {
        if (raw.trim().startsWith('{')) {
          const j = JSON.parse(raw);
          if (j?.code === 'NoSuchBucket' || /Bucket not found/i.test(j?.message || '')) {
            nice = 'Photo storage bucket missing. Saved on this device only if the image is small — or create nexastore-avatars in Supabase Storage.';
          } else {
            nice = j.message || j.error || raw;
          }
        }
      } catch {}
      setAvatarErr(nice);
    } finally {
      setAvatarBusy(false);
    }
  };
  const [showSupport, setShowSupport] = useState(false);
  const bg = dark ? 'bg-transparent' : 'bg-transparent';
  const text = dark ? 'text-white' : 'text-gray-900';
  const subtext = dark ? 'text-slate-400' : 'text-gray-500';
  const card = dark ? 'bg-white/5 border-white/10' : 'bg-white border-gray-100 shadow-sm';

  if (!session || !profile) {
    return (
      <div className={`${bg} max-w-2xl mx-auto px-1 py-6`}>
        <div className={`rounded-2xl border p-6 text-center ${card}`}>
          <div className="w-14 h-14 rounded-2xl bg-[#7A263A] flex items-center justify-center mx-auto mb-4">
            <User size={26} className="text-white" />
          </div>
          <p className={`font-bold text-[16px] ${text} mb-1`}>Your profile</p>
          <p className={`text-[13px] ${subtext} mb-5`}>Sign in to manage your account and downloads.</p>
          <button onClick={onOpenAuth} className="bg-[#7A263A] text-white px-5 py-2.5 rounded-xl font-semibold text-[13.5px]">
            Sign in
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`${bg} max-w-2xl mx-auto space-y-5 pb-8`}>
      {/* Account header */}
      <div className={`rounded-2xl border p-5 flex items-center gap-4 ${card}`}>
        <div className="relative flex-shrink-0">
          <UserAvatar profile={profile} size={56} rounded="rounded-2xl" className="text-xl" />
          <label className={`absolute -bottom-1 -right-1 w-7 h-7 rounded-full flex items-center justify-center cursor-pointer shadow-md ${dark ? 'bg-white text-gray-800' : 'bg-[#7A263A] text-white'}`} title="Upload avatar">
            {avatarBusy ? <span className="h-3 w-3 rounded-sm bg-current/35 animate-pulse" /> : <Pencil size={12} />}
            <input type="file" accept="image/*" className="hidden" disabled={avatarBusy} onChange={onPickAvatar} />
          </label>
        </div>
        <div className="min-w-0 flex-1">
          {editingName ? (
            <div className="space-y-2">
              <input
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                maxLength={48}
                placeholder="Display name"
                className={`w-full px-3 py-2 rounded-xl text-[14px] font-semibold ${dark ? 'bg-black/30 text-white border border-white/10' : 'bg-white border border-gray-200'}`}
              />
              <div className="flex gap-2">
                <button type="button" disabled={nameBusy} onClick={async () => {
                  const name = nameDraft.trim();
                  if (!name) { setNameErr('Enter a name'); return; }
                  setNameBusy(true); setNameErr('');
                  try {
                    if (session) {
                      await sbUpdate('profiles', { display_name: name }, { id: profile.id }, session).catch(() => {});
                    }
                    onProfileUpdated?.({ ...profile, display_name: name });
                    setEditingName(false);
                  } catch (e) {
                    setNameErr(e.message || 'Could not save name');
                  } finally {
                    setNameBusy(false);
                  }
                }} className="px-3 py-1.5 rounded-lg text-[12px] font-bold text-white bg-[#7A263A] disabled:opacity-50">
                  {nameBusy ? 'Saving…' : 'Save'}
                </button>
                <button type="button" onClick={() => { setEditingName(false); setNameErr(''); }} className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold ${dark ? 'bg-white/10' : 'bg-gray-100'}`}>Cancel</button>
              </div>
              {nameErr && <p className="text-[11px] text-red-500">{nameErr}</p>}
            </div>
          ) : (
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className={`font-extrabold text-[16px] ${text} truncate`}>{profile.display_name || profile.email?.split('@')[0] || 'User'}</p>
                <p className={`text-[13px] ${subtext} truncate`}>{profile.email}</p>
              </div>
              <button type="button" title="Edit display name" onClick={() => {
                setNameDraft(profile.display_name || '');
                setEditingName(true);
                setNameErr('');
              }} className={`p-1.5 rounded-lg shrink-0 ${dark ? 'hover:bg-white/10' : 'hover:bg-gray-100'}`}>
                <Pencil size={14} className={subtext} />
              </button>
            </div>
          )}
          {avatarErr && <p className="text-[11px] text-red-500 mt-0.5">{avatarErr}</p>}
          <p className={`text-[11px] mt-0.5 ${subtext}`}>{avatarBusy ? 'Uploading photo…' : 'Tap the pencil on the photo to change it · name pencil edits display name'}</p>
        </div>
      </div>

      {/* Actions */}
      <div className="space-y-2">
        {session && <button type="button" onClick={onOpenDeveloper}
          className={`w-full flex items-center justify-between px-4 py-3.5 rounded-2xl border ${card} hover:opacity-90`}>
          <span className={`flex items-center gap-3 font-semibold text-[14px] ${text}`}><Code size={18} className="text-[#7A263A]" /> Developer Console</span>
          <ChevronRight size={17} className={subtext} />
        </button>}
        <button type="button" onClick={() => setShowSupport(true)}
          className={`w-full flex items-center justify-between px-4 py-3.5 rounded-2xl border ${card} hover:opacity-90`}>
          <span className={`flex items-center gap-3 font-semibold text-[14px] ${text}`}>
            <MessageCircle size={18} className="text-cyan-500" /> Support & feedback
          </span>
          <ChevronRight size={17} className={subtext} />
        </button>
<div className={`rounded-2xl border p-4 ${card}`}>
          <p className={`text-[12px] font-bold uppercase tracking-wider mb-2 ${subtext}`}>Trust &amp; policies</p>
          <div className="flex flex-wrap gap-2">
            {[
              ['About', '/about/'],
              ['Terms', '/terms/'],
              ['Privacy', '/privacy/'],
              ['Contact', '/contact/'],
                          ].map(([label, href]) => (
              <a key={href} href={href} target="_blank" rel="noopener noreferrer"
                className={`text-[12px] font-semibold px-2.5 py-1.5 rounded-lg ${dark ? 'bg-white/10 text-slate-200' : 'bg-white border border-gray-200 text-gray-700'}`}>
                {label}
              </a>
            ))}
          </div>
        </div>

        {onToggleTheme && (
          <div className={`w-full flex items-center justify-between px-4 py-3.5 rounded-2xl border ${card}`}>
            <span className={`flex items-center gap-3 font-semibold text-[14px] ${text}`}>
              <Eye size={18} className="text-[#7A263A]" /> Appearance
            </span>
            <div className="flex rounded-full overflow-hidden border border-gray-200/20 text-[11px] font-bold">
              <button type="button" onClick={() => onToggleTheme('light')} className={`px-3 py-1 ${!dark ? 'bg-[#7A263A] text-white' : 'text-slate-400'}`}>Light</button>
              <button type="button" onClick={() => onToggleTheme('dark')} className={`px-3 py-1 ${dark ? 'bg-[#7A263A] text-white' : 'text-slate-400'}`}>Dark</button>
            </div>
          </div>
        )}
        <button onClick={onSignOut}
          className={`w-full flex items-center justify-between px-4 py-3.5 rounded-2xl border ${dark ? 'border-red-500/30 bg-red-500/10' : 'border-red-100 bg-red-50'} hover:opacity-90`}>
          <span className="flex items-center gap-3 font-semibold text-[14px] text-red-500">
            <LogOut size={18} /> Sign out
          </span>
          <ChevronRight size={17} className="text-red-400" />
        </button>
      </div>
      {showSupport && (
        <div className={`rounded-2xl border p-4 ${card}`}>
          <p className={`font-bold text-[14px] ${text}`}>Contact NexaStore support</p>
          <p className={`text-[12.5px] mt-1 mb-3 ${subtext}`}>Email the support team about an account, app listing or download issue.</p>
          <a href="mailto:help@nexapulse.pro?subject=NexaStore%20support" className="inline-flex px-4 py-2 rounded-xl bg-[#7A263A] text-white text-[13px] font-semibold">Email support</a>
          <button type="button" onClick={() => setShowSupport(false)} className={`ml-2 px-4 py-2 rounded-xl text-[13px] font-semibold ${dark ? 'bg-white/10 text-white' : 'bg-gray-100 text-gray-700'}`}>Close</button>
        </div>
      )}
    </div>
  );
}

function ToastStack({ toasts, onDismiss }) {
  if (!toasts.length) return null;
  return (
    <div className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-[200] flex flex-col gap-2 items-stretch px-4 w-full max-w-sm pointer-events-none">
      {toasts.map((t) => {
        const isErr = t.type === 'error' || t.type === 'fatal';
        const isOk = t.type === 'success';
        const shell = isErr
          ? 'bg-white border border-amber-200 text-gray-900 shadow-xl'
          : isOk
            ? 'bg-[#7A263A] text-white shadow-lg'
            : 'bg-gray-900 text-white shadow-lg';
        return (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-2xl px-4 py-3 flex items-start gap-2.5 text-[13.5px] font-medium ${shell}`}
            style={{ fontFamily: "'Poppins', sans-serif" }}
          >
            {isErr && <AlertCircle size={18} className="flex-shrink-0 mt-0.5 text-amber-500" />}
            {isOk && <CheckCircle2 size={18} className="flex-shrink-0 mt-0.5" />}
            <div className="flex-1 min-w-0">
              <span className="leading-snug block">{t.message}</span>
              {(t.reportable || t.type === 'fatal') && (
                <button
                  type="button"
                  className="mt-2 text-[12px] font-bold text-[#7A263A] hover:text-[#641D2F]"
                  onClick={() => {
                    reportErrorToSupport(
                      buildErrorReportPayload({
                        message: t.message,
                        stack: t.stack,
                        where: t.where || 'toast',
                      })
                    );
                    onDismiss(t.id);
                  }}
                >
                  Send error log to support
                </button>
              )}
            </div>
            <button type="button" onClick={() => onDismiss(t.id)} className={`flex-shrink-0 opacity-70 hover:opacity-100 ${isErr ? 'text-gray-500' : ''}`}>
              <X size={16} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

function StarPicker({ value, onChange, size = 22 }) {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map(n => (
        <button key={n} type="button" onClick={() => onChange(n)}>
          <Star size={size} className={n <= value ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'} />
        </button>
      ))}
    </div>
  );
}


function AppDetailModal({ app, session, profile, onClose, onInstall, onOpenAuth, dark, installState, showToast, owned }) {
  const [screenshots, setScreenshots] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [devName, setDevName] = useState('');
  const [loadingDetail, setLoadingDetail] = useState(true);
  const [myRating, setMyRating] = useState(0);
  const [myReviewText, setMyReviewText] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [inWishlist, setInWishlist] = useState(false);
  const [wishlistId, setWishlistId] = useState(null);
  const [shareLabel, setShareLabel] = useState('Share');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoadingDetail(true);
      try {
        const ss = await sbSelect('app_screenshots', `app_id=eq.${app.id}&order=screenshot_index`).catch(() => []);
        if (!cancelled) setScreenshots(ss || []);
      } catch {}
      try {
        const rv = await sbSelect('app_reviews', `app_id=eq.${app.id}&order=created_at.desc`).catch(() => []);
        if (!cancelled) setReviews(rv || []);
      } catch {}
      if (app.dev_id) {
        try {
          const profs = await sbSelect('public_profiles', `id=eq.${app.dev_id}&select=display_name`).catch(() => []);
          if (!cancelled && profs?.[0]) {
            const nm = profs[0].display_name || '';
            if (nm) setDevName(nm);
            else {
            }
          }
        } catch {}
      }
      if (session && profile) {
        try {
          const w = await sbSelect('wishlists', `app_id=eq.${app.id}&user_id=eq.${profile.id}`, session).catch(() => []);
          if (!cancelled && w?.[0]) { setInWishlist(true); setWishlistId(w[0].id); }
        } catch {}
      }
      if (!cancelled) setLoadingDetail(false);
    }
    load();
    return () => { cancelled = true; };
  }, [app.id, session, profile]);

  const avgRating = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : null;
  const distribution = [5, 4, 3, 2, 1].map(star => reviews.filter(r => r.rating === star).length);
  const maxDist = Math.max(1, ...distribution);
  const myExistingReview = profile ? reviews.find(r => r.user_id === profile.id) : null;

  // Prefill form when user already has a review (edit mode)
  useEffect(() => {
    if (myExistingReview) {
      setMyRating(myExistingReview.rating || 0);
      setMyReviewText(myExistingReview.review_text || '');
    }
  }, [myExistingReview?.id, myExistingReview?.rating, myExistingReview?.review_text]);

  const handleSubmitReview = async () => {
    if (!session || !profile) { onOpenAuth?.(); return; }
    if (!myRating) { setReviewError('Pick a star rating first.'); return; }
    setSubmittingReview(true);
    setReviewError('');
    try {
      if (myExistingReview?.id) {
        await sbUpdate(
          'app_reviews',
          { rating: myRating, review_text: myReviewText.trim() || null },
          { id: myExistingReview.id },
          session
        );
        showToast?.('Review updated', 'success');
      } else {
        await sbInsert(
          'app_reviews',
          { app_id: app.id, user_id: profile.id, rating: myRating, review_text: myReviewText.trim() || null },
          session
        );
        showToast?.('Review posted', 'success');
      }
      const rv = await sbSelect('app_reviews', `app_id=eq.${app.id}&order=created_at.desc`);
      setReviews(rv || []);
    } catch (e) {
      const msg = (e.message || '').toLowerCase();
      setReviewError(msg.includes('duplicate') ? "You've already reviewed this app — edit your existing review." : e.message);
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleWishlist = async () => {
    if (!session) { onOpenAuth(); return; }
    try {
      if (inWishlist && wishlistId) {
        await sbDelete('wishlists', { id: wishlistId }, session);
        setInWishlist(false);
        setWishlistId(null);
      } else {
        const inserted = await sbInsert('wishlists', { app_id: app.id, user_id: profile.id }, session);
        setInWishlist(true);
        setWishlistId(inserted[0].id);
      }
    } catch (e) {
      showToast?.("Couldn't update your wishlist — please try again.", 'error');
    }
  };

  const handleShare = async () => {
    const shareData = { title: app.name, text: app.tagline, url: window.location.href };
    if (navigator.share) {
      try { await navigator.share(shareData); } catch {}
    } else {
      try {
        await navigator.clipboard.writeText(window.location.href);
        setShareLabel('Copied!');
        setTimeout(() => setShareLabel('Share'), 1500);
      } catch {}
    }
  };

  const Icon = categoryIconMap[app.category] || Package;
  const theme = cardThemes[0];
  const sizeMB = app.total_size_bytes ? (app.total_size_bytes / 1024 / 1024).toFixed(1) : null;
  const isInstalling = installState?.appId === app.id;
  const installPct = isInstalling ? Math.round((installState.progress || 0) * 100) : 0;

  const bg = dark ? 'bg-[#0a0e27]' : 'bg-white';
  const text = dark ? 'text-white' : 'text-gray-900';
  const subtext = dark ? 'text-slate-400' : 'text-gray-500';
  const card = dark ? 'bg-white/5' : 'bg-gray-50';
  const border = dark ? 'border-white/10' : 'border-gray-100';
  const chipBg = dark ? 'bg-white/10 text-white' : 'bg-gray-100 text-gray-700';
  const divider = dark ? 'bg-white/10' : 'bg-gray-200';

  return (
    <div className={`fixed inset-0 z-50 overflow-auto ${bg}`} style={{ fontFamily: "'Poppins', sans-serif" }}>
      <div className={`sticky top-0 ${bg} border-b ${border} px-4 py-3 flex items-center gap-3 z-10`}>
        <button onClick={onClose} className={`p-2 -ml-2 rounded-lg ${dark ? 'hover:bg-white/10' : 'hover:bg-gray-100'} ${text}`}>
          <ArrowLeft size={20} />
        </button>
        <span className={`font-bold text-[15px] ${text} truncate`}>{app.name}</span>
      </div>

      <div className="max-w-3xl mx-auto px-4 md:px-8 py-6">
        <div className="flex items-start gap-4 mb-5">
          <div className="w-24 h-24 rounded-3xl overflow-hidden flex-shrink-0 shadow-sm">
            {app.logo_url ? (
              <img src={app.logo_url} alt={app.name} className="w-full h-full object-cover" />
            ) : (
              <div className={`w-full h-full bg-[#7A263A] flex items-center justify-center`}>
                <Icon size={36} className="text-white" strokeWidth={2} />
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0 pt-1">
            <h1 className={`text-2xl font-extrabold ${text} leading-tight mb-1`}>{app.name}</h1>
            {devName && <p className="text-[#7A263A] font-semibold text-[13.5px] mb-1">{devName}</p>}
            {app.tagline && <p className={`text-[13px] ${subtext}`}>{app.tagline}</p>}
          </div>
        </div>

        <div className="flex items-center gap-6 mb-5 flex-wrap">
          <div>
            <p className={`font-bold text-[15px] ${text} flex items-center gap-1`}>
              {avgRating ? avgRating.toFixed(1) : 'New'} {avgRating && <Star size={13} className="fill-yellow-400 text-yellow-400" />}
            </p>
            <p className={`text-[11.5px] ${subtext}`}>{reviews.length ? `${reviews.length} review${reviews.length !== 1 ? 's' : ''}` : 'No reviews yet'}</p>
          </div>
          <div className={`w-px h-8 ${divider}`} />
          <div>
            <p className={`font-bold text-[15px] ${text}`}>{app.category}</p>
            <p className={`text-[11.5px] ${subtext}`}>Category</p>
          </div>
          {sizeMB && (
            <>
              <div className={`w-px h-8 ${divider}`} />
              <div>
                <p className={`font-bold text-[15px] ${text}`}>{sizeMB} MB</p>
                <p className={`text-[11.5px] ${subtext}`}>Size</p>
              </div>
            </>
          )}
          <>
            <div className={`w-px h-8 ${divider}`} />
            <div>
              <p className={`font-bold text-[15px] ${(parseFloat(app.price) || 0) > 0 ? 'text-[#7A263A]' : text}`}>
                {formatPrice(app.price)}
              </p>
              <p className={`text-[11.5px] ${subtext}`}>Price</p>
            </div>
          </>
        </div>

        <div className="flex items-center gap-3 mb-2">
          <button onClick={() => !isInstalling && onInstall(app)} disabled={isInstalling}
            className={`relative flex-1 overflow-hidden text-white py-3 rounded-xl font-bold text-[14px] flex items-center justify-center gap-2 hover:opacity-90 transition-opacity ${
              (parseFloat(app.price) || 0) > 0 && !owned
                ? 'bg-[#7A263A]'
                : 'bg-[#7A263A]'
            }`}>
            {isInstalling && <div className="absolute inset-y-0 left-0 bg-white/20 transition-all duration-150" style={{ width: `${installPct}%` }} />}
            <span className="relative flex items-center gap-2">
              {isInstalling
                ? <span>{installPct}%</span>
                : (parseFloat(app.price) || 0) > 0 && !owned
                  ? <><Lock size={16} /> Buy · {formatPrice(app.price)}</>
                  : <><Download size={17} strokeWidth={2.3} /> Install</>}
            </span>
          </button>
          <button onClick={handleShare} className={`px-4 py-3 rounded-xl font-semibold text-[13px] flex items-center gap-1.5 ${chipBg} hover:opacity-80 transition-opacity`}>
            <Share2 size={16} strokeWidth={2.2} /> {shareLabel}
          </button>
          <button onClick={handleWishlist} className={`px-4 py-3 rounded-xl font-semibold text-[13px] flex items-center gap-1.5 transition-colors ${inWishlist ? 'bg-pink-500 text-white' : chipBg}`}>
            <Heart size={16} strokeWidth={2.2} className={inWishlist ? 'fill-white' : ''} /> {inWishlist ? 'Saved' : 'Save'}
          </button>
        </div>

        {(app.version || app.release_notes) && (
          <p className={`text-[12px] ${subtext} mt-3 mb-6`}>
            {app.version && `Version ${app.version}`}{app.version && app.release_notes ? ' — ' : ''}{app.release_notes}
          </p>
        )}

        {screenshots.length > 0 && (
          <div className="mb-8 -mx-4 md:mx-0">
            <div className="flex gap-3 overflow-x-auto px-4 md:px-0 pb-2">
              {screenshots.map((ss, i) => (
                <img key={i} src={ss.screenshot_url} alt="" className="max-h-60 max-w-none w-auto h-auto rounded-2xl flex-shrink-0" />
              ))}
            </div>
          </div>
        )}

        {app.description && (
          <div className="mb-8">
            <h2 className={`font-bold text-[15px] ${text} mb-2`}>About this app</h2>
            <p className={`text-[13.5px] leading-relaxed whitespace-pre-line ${dark ? 'text-slate-300' : 'text-gray-600'}`}>{app.description}</p>
          </div>
        )}

        <div className="mb-8">
          <h2 className={`font-bold text-[15px] ${text} mb-4`}>Ratings and reviews</h2>

          <div className="flex items-start gap-8 mb-6 flex-wrap">
            <div className="text-center">
              <p className={`text-5xl font-bold ${text}`}>{avgRating ? avgRating.toFixed(1) : '—'}</p>
              <div className="flex gap-0.5 justify-center my-1.5">
                {[1, 2, 3, 4, 5].map(n => (
                  <Star key={n} size={14} className={avgRating && n <= Math.round(avgRating) ? 'fill-yellow-400 text-yellow-400' : (dark ? 'text-white/20' : 'text-gray-200')} />
                ))}
              </div>
              <p className={`text-[12px] ${subtext}`}>{reviews.length} review{reviews.length !== 1 ? 's' : ''}</p>
            </div>
            <div className="flex-1 min-w-[180px] space-y-1.5 pt-1.5">
              {[5, 4, 3, 2, 1].map((star, idx) => (
                <div key={star} className="flex items-center gap-2">
                  <span className={`text-[11px] w-2.5 ${subtext}`}>{star}</span>
                  <div className={`flex-1 h-1.5 rounded-full ${dark ? 'bg-white/10' : 'bg-gray-100'} overflow-hidden`}>
                    <div className="h-full bg-[#F4E9EB]0 rounded-full transition-all" style={{ width: `${(distribution[idx] / maxDist) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {session && profile && (
            <div className={`rounded-2xl p-4 mb-5 ${card}`}>
              <p className={`font-semibold text-[13.5px] ${text} mb-2.5`}>{myExistingReview ? 'Edit your review' : 'Rate this app'}</p>
              <div className="mb-3"><StarPicker value={myRating} onChange={setMyRating} /></div>
              <textarea value={myReviewText} onChange={(e) => setMyReviewText(e.target.value)} placeholder="Share your thoughts (optional)"
                className={`w-full px-3 py-2 rounded-xl text-[13px] h-16 resize-none mb-2.5 focus:outline-none ${dark ? 'bg-white/10 text-white placeholder-slate-500' : 'bg-white border border-gray-200 text-gray-800'}`} />
              {reviewError && <p className="text-red-500 text-[12px] mb-2">{reviewError}</p>}
              <button onClick={handleSubmitReview} disabled={submittingReview} className="bg-[#7A263A] text-white px-4 py-2 rounded-xl font-semibold text-[13px] disabled:opacity-50">
                {submittingReview ? (myExistingReview ? 'Saving…' : 'Posting…') : (myExistingReview ? 'Save changes' : 'Post review')}
              </button>
            </div>
          )}
          {!session && (
            <button onClick={onOpenAuth} className="text-[13px] font-semibold text-[#7A263A] mb-5">Sign in to leave a review</button>
          )}
          {myExistingReview && (
            <p className={`text-[12.5px] ${subtext} mb-5`}>You've already reviewed this app.</p>
          )}

          <div className="space-y-4">
            {loadingDetail && (
              <div role="status" aria-label="Loading reviews" className="space-y-4">
                {[0, 1, 2].map((item) => (
                  <div key={item} className={`pb-4 border-b ${border}`}>
                    <div className="flex items-center gap-2.5 mb-2">
                      <SkeletonBlock dark={dark} className="w-8 h-8 rounded-full" />
                      <SkeletonBlock dark={dark} className="h-2.5 w-24" />
                    </div>
                    <SkeletonBlock dark={dark} className="h-3 w-3/4 ml-10" />
                  </div>
                ))}
                <span className="sr-only">Loading reviews…</span>
              </div>
            )}
            {!loadingDetail && reviews.length === 0 && <p className={`text-[13px] ${subtext}`}>No reviews yet — be the first!</p>}
            {reviews.map((r) => (
              <div key={r.id} className={`pb-4 border-b ${border}`}>
                <div className="flex items-center gap-2.5 mb-1.5">
                  <div className="w-8 h-8 rounded-full bg-[#7A263A] flex items-center justify-center flex-shrink-0">
                    <User size={14} className="text-white" strokeWidth={2.3} />
                  </div>
                  <div className="flex-1">
                    <div className="flex gap-0.5">
                      {[1, 2, 3, 4, 5].map(n => (
                        <Star key={n} size={11} className={n <= r.rating ? 'fill-yellow-400 text-yellow-400' : (dark ? 'text-white/15' : 'text-gray-200')} />
                      ))}
                    </div>
                  </div>
                  <span className={`text-[11px] ${subtext}`}>{new Date(r.created_at).toLocaleDateString()}</span>
                </div>
                {r.review_text && <p className={`text-[13px] ${dark ? 'text-slate-300' : 'text-gray-600'} ml-10`}>{r.review_text}</p>}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}


function SkeletonBlock({ dark = false, className = '' }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-md ${dark ? 'bg-white/10' : 'bg-[#EAE3E0]'} ${className}`}
    />
  );
}

function AppGridSkeleton({ dark = false, count = 12, mobile = false }) {
  return (
    <div
      role="status"
      aria-label="Loading apps"
      className={mobile
        ? "grid grid-cols-3 gap-x-3 gap-y-5"
        : "grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-3 gap-y-5"}
    >
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="nexa-app-card flex flex-col items-stretch" aria-hidden="true">
          <SkeletonBlock dark={dark} className="w-full aspect-square max-w-[120px] mx-auto rounded-[22%]" />
          <div className="mt-2.5 px-0.5 space-y-2">
            <SkeletonBlock dark={dark} className="h-3 w-4/5" />
            <SkeletonBlock dark={dark} className="h-2.5 w-3/5" />
          </div>
          <SkeletonBlock dark={dark} className="h-8 w-full mt-3 rounded-xl" />
        </div>
      ))}
      <span className="sr-only">Loading apps…</span>
    </div>
  );
}


function StoreScreenLoading({ view, dark = false }) {
  const config = {
    discover: { title: 'Loading Discover', detail: 'Preparing app recommendations and listings.', icon: Search },
    charts: { title: 'Loading charts', detail: 'Gathering the latest catalogue rankings.', icon: TrendingUp },
    categories: { title: 'Loading categories', detail: 'Organising the app categories.', icon: Grid },
    updates: { title: 'Checking updates', detail: 'Loading version information for available apps.', icon: Bell },
    profile: { title: 'Loading profile', detail: 'Retrieving your account information.', icon: User },
    settings: { title: 'Loading settings', detail: 'Preparing your preferences.', icon: Settings },
    library: { title: 'Loading library', detail: 'Preparing your personal app library.', icon: Package },
    installed: { title: 'Loading installed apps', detail: 'Checking your app collection.', icon: CheckCircle2 },
    downloads: { title: 'Loading downloads', detail: 'Retrieving your download history.', icon: Download },
    wishlist: { title: 'Loading wishlist', detail: 'Retrieving your saved apps.', icon: Heart },
  };
  const item = config[view] || { title: 'Loading screen', detail: 'Preparing this section.', icon: Compass };
  const Icon = item.icon;
  return (
    <div role="status" aria-live="polite" className={'flex min-h-[48vh] w-full flex-col items-center justify-center px-6 text-center ' + (dark ? 'text-slate-100' : 'text-[#2B1720]')}>
      <div className={'mb-4 grid h-14 w-14 place-items-center rounded-2xl ' + (dark ? 'bg-white/10 text-[#e6aebb]' : 'bg-[#F4E9EB] text-[#7A263A]')}>
        <Icon size={23}/>
      </div>
      <span className="mb-3 inline-flex items-center gap-2 text-sm font-semibold">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current/20 border-t-[#7A263A]"/>
        {item.title}
      </span>
      <p className={'max-w-xs text-xs leading-5 ' + (dark ? 'text-slate-400' : 'text-[#817177]')}>{item.detail}</p>
    </div>
  );
}

function WishlistLoadingRows({ dark = false }) {
  return (
    <div role="status" aria-label="Loading wishlist" className="space-y-3">
      {[0,1,2,3].map(i => <div key={i} className={'flex items-center gap-3 rounded-2xl border p-3 ' + (dark ? 'border-white/10 bg-white/[0.04]' : 'border-[#eee5e2] bg-white')}>
        <SkeletonBlock dark={dark} className="h-12 w-12 shrink-0 rounded-xl"/>
        <div className="min-w-0 flex-1 space-y-2"><SkeletonBlock dark={dark} className="h-3 w-2/3"/><SkeletonBlock dark={dark} className="h-2.5 w-1/3"/></div>
        <SkeletonBlock dark={dark} className="h-8 w-16 rounded-lg"/>
      </div>)}
      <span className="sr-only">Loading saved applications…</span>
    </div>
  );
}

function AppCard({ app, index, onOpen, onInstall, installState, owned, dark }) {
  const fallbackTheme = cardThemes[index % cardThemes.length];
  const Icon = categoryIconMap[app.category] || Package;
  const installing = installState?.appId === app.id;
  const pct = installing ? Math.round((installState.progress || 0) * 100) : 0;
  const price = parseFloat(app.price) || 0;
  const isPaid = price > 0;
  const unlocked = !isPaid || owned;
  const rating = app.rating || app.avg_rating || null;
  const developerName = app.developer_name || app.company_name || app.dev_name || null;

  const titleCls = dark ? 'text-white' : 'text-gray-900';
  const subCls = dark ? 'text-slate-400' : 'text-gray-500';
  const ratingCls = dark ? 'text-slate-300' : 'text-gray-700';

  const btnLabel = installing
    ? <span>{pct}%</span>
    : unlocked
      ? 'Install'
      : <><Lock size={11} /> {price.toFixed(2)}</>;

  return (
    <div className="nexa-app-card flex flex-col items-stretch group">
      <button type="button" onClick={() => onOpen(app)} className="text-left flex flex-col items-stretch">
        {/* Square logo — Play Store style */}
        <div className={`w-full aspect-square max-w-[120px] mx-auto rounded-[22%] overflow-hidden shadow-sm bg-[#7A263A] flex items-center justify-center`}>
          {app.logo_url ? (
            <img src={app.logo_url} alt={app.name} className="w-full h-full object-cover" />
          ) : (
            <Icon size={36} className="text-white" strokeWidth={2} />
          )}
        </div>
        <div className="mt-2.5 px-0.5 min-w-0">
          <h3 className={`font-medium text-[13px] sm:text-[13.5px] leading-snug line-clamp-2 ${titleCls}`}>{app.name}</h3>
          {developerName && (
            <p className={`text-[11.5px] mt-0.5 truncate ${subCls}`}>{developerName}</p>
          )}
          <div className={`flex items-center gap-1 mt-1 text-[11.5px] ${ratingCls}`}>
            {rating ? (
              <>
                <span className="font-medium tabular-nums">{Number(rating).toFixed(1)}</span>
                <Star size={11} className="fill-gray-500 text-gray-500" style={dark ? { fill: '#94a3b8', color: '#94a3b8' } : undefined} />
              </>
            ) : (
              <span className={subCls}>New</span>
            )}
            {isPaid && (
              <span className={`ml-1 font-semibold ${dark ? 'text-[#D99AA8]' : 'text-[#7A263A]'}`}>Free</span>
            )}
          </div>
        </div>
      </button>
      <button
        type="button"
        onClick={() => !installing && onInstall(app)}
        disabled={installing}
        className={`relative mt-2.5 w-full overflow-hidden py-1.5 rounded-full text-[12px] font-semibold transition-colors ${
          dark
            ? 'bg-white/10 text-white hover:bg-white/15'
            : 'bg-gray-100 text-gray-800 hover:bg-gray-200'
        }`}
      >
        {installing && <div className="absolute inset-y-0 left-0 bg-[#F4E9EB]0/30 transition-all duration-150" style={{ width: `${pct}%` }} />}
        <span className="relative flex items-center justify-center gap-1">{btnLabel}</span>
      </button>
    </div>
  );
}

function SmallAppBadge({ app, size, themeClass }) {
  const Icon = categoryIconMap[app.category] || Package;
  if (app.logo_url) {
    return (
      <div className={`${size} rounded-xl overflow-hidden flex-shrink-0 bg-white`}>
        <img src={app.logo_url} alt={app.name} className="w-full h-full object-cover" />
      </div>
    );
  }
  return (
    <div className={`${size} rounded-xl ${themeClass} flex items-center justify-center flex-shrink-0`}>
      <Icon size={16} className="text-white" strokeWidth={2.2} />
    </div>
  );
}

function StarRating({ value }) {
  if (!value) return null;
  return (
    <span className="inline-flex items-center gap-1">
      <Star size={13} className="fill-yellow-400 text-yellow-400" />
      <span className="font-semibold">{value}</span>
    </span>
  );
}

function EmptyLibraryState({ view, session, onOpenAuth, dark }) {
  const map = { installed:{icon:CheckSquare,title:'Nothing installed yet',body:'Apps you install from NexaStore will appear here.'}, downloads:{icon:Download,title:'No downloads yet',body:'Your download history will show up here.'}, wishlist:{icon:Heart,title:'Your wishlist is empty',body:'Save apps you want to try later.'}, library:{icon:Package,title:'Nothing here yet',body:''} };
  const copy=map[view]||map.library, Icon=copy.icon;
  return <div className="flex flex-col items-center justify-center py-16 px-4 text-center"><div className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-4 ${dark?'bg-white/10':'bg-gray-100'}`}><Icon size={28} className={dark?'text-slate-400':'text-gray-400'} strokeWidth={2}/></div><p className={`font-bold mb-1 ${dark?'text-white':'text-gray-900'}`}>{copy.title}</p><p className={`text-[13px] max-w-xs ${dark?'text-slate-400':'text-gray-400'}`}>{copy.body}</p>{!session&&<button onClick={onOpenAuth} className="mt-5 bg-[#7A263A] text-white px-5 py-2.5 rounded-xl font-semibold text-[13.5px]">Sign in</button>}</div>;
}
/* ============================================
   DESKTOP — light theme (md and up)
   ============================================ */
function DesktopSidebar({ view, setView }) {
  const navItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'discover', label: 'Discover', icon: Compass },
    { id: 'categories', label: 'Categories', icon: Grid },
    { id: 'charts', label: 'Top Charts', icon: TrendingUp },
    { id: 'updates', label: 'Updates', icon: Bell },
  ];
  const libraryItems = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'installed', label: 'Installed', icon: CheckSquare },
    { id: 'downloads', label: 'Downloads', icon: Download },
    { id: 'wishlist', label: 'Wishlist', icon: Heart },
  ];

  return (
    <aside className="nexa-store-sidebar w-[272px] bg-white border-r border-gray-100 h-screen sticky top-0 flex flex-col">
      <div className="px-6 pt-6 pb-5 flex items-center gap-2.5">
        <NexaLogo size={38} />
        <span className="text-[19px] font-extrabold text-gray-900 tracking-tight">NexaStore</span>
      </div>

      <nav className="flex-1 px-4 space-y-1 overflow-auto">
        {navItems.map(({ id, label, icon: Icon, badge }) => (
          <button key={id} onClick={() => setView(id)}
            className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl transition-all ${view === id ? 'bg-[#7A263A] text-white font-semibold shadow-[0_4px_14px_rgba(99,102,241,0.35)]' : 'text-gray-600 hover:bg-gray-50 font-medium'}`}>
            <span className="flex items-center gap-3 text-[15px]">
              <Icon size={19} strokeWidth={2.2} />
              {label}
            </span>
            {badge && <span className="bg-pink-500 text-white text-[11px] font-bold w-5 h-5 rounded-full flex items-center justify-center">{badge}</span>}
          </button>
        ))}
        <div className="pt-5 mt-5 border-t border-gray-100">
          <p className="text-[11px] font-bold text-gray-400 px-4 mb-2 tracking-wider">LIBRARY</p>
          {libraryItems.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => setView(id)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl transition-all text-[15px] ${view === id ? 'bg-[#7A263A] text-white font-semibold shadow-[0_4px_14px_rgba(99,102,241,0.35)]' : 'text-gray-600 hover:bg-gray-50 font-medium'}`}>
              <Icon size={19} strokeWidth={2.2} />
              {label}
            </button>
          ))}
        </div>
      </nav>

    </aside>
  );
}

function DesktopRightSidebar({ topApps, latestApps, onOpenApp, }) {
  const [activeTab, setActiveTab] = useState('Apps');
  return (
    <aside className="nexa-store-right-rail hidden lg:flex flex-col w-[320px] bg-white border-l border-gray-100 p-6 gap-7 h-screen overflow-auto sticky top-0">
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-[17px] font-extrabold text-gray-900">Top Charts</h3>
          <button className="text-blue-600 text-[13px] font-semibold hover:text-blue-700">View all</button>
        </div>
        <div className="flex gap-5 mb-4 border-b border-gray-100">
          {['Apps', 'Games', 'Tools'].map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={`pb-2.5 text-[13.5px] font-semibold border-b-2 transition-colors ${activeTab === tab ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-400'}`}>
              {tab}
            </button>
          ))}
        </div>
        <div className="space-y-3.5">
          {topApps.slice(0, 5).map((app, i) => {
            return (
              <div key={app.id} onClick={() => onOpenApp(app)} className="w-full flex items-center gap-3 text-left cursor-pointer">
                <span className="text-[13px] font-bold text-gray-300 w-4">{i + 1}</span>
                <SmallAppBadge app={app} size="w-10 h-10" themeClass={smallIconThemes[i % smallIconThemes.length]} />
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-[13.5px] text-gray-900 truncate leading-tight">{app.name}</p>
                  <p className="text-[12px] text-gray-400 truncate">{app.category}</p>
                </div>
                <StarRating value={app.rating} />
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-3.5">
          <h3 className="text-[17px] font-extrabold text-gray-900">Latest Updates</h3>
          <button className="text-blue-600 text-[13px] font-semibold hover:text-blue-700">View all</button>
        </div>
        <div className="space-y-3.5">
          {latestApps.slice(0, 4).map((app, i) => {
            return (
              <div key={app.id} onClick={() => onOpenApp(app)} className="w-full flex items-center gap-3 text-left cursor-pointer">
                <SmallAppBadge app={app} size="w-9 h-9" themeClass={smallIconThemes[(i + 2) % smallIconThemes.length]} />
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-[13.5px] text-gray-900 truncate leading-tight">{app.name}</p>
                  <p className="text-[12px] text-gray-400">Version {app.version || '1.0.0'}</p>
                </div>
                <button onClick={(e) => e.stopPropagation()} className="text-blue-600 font-bold text-[13px] hover:text-blue-700">Update</button>
              </div>
            );
          })}
        </div>
      </div>

    </aside>
  );
}


function StoreProfileDropdown({ view, setView, session, profile, onOpenAuth, onSignOut, dark = false }) {
  const [open, setOpen] = useState(false);
  const avatar = profile?.avatar_url || (profile?.id ? getLocalAvatar(profile.id) : null);
  const options = [
    { id: 'wishlist', label: 'Wishlist', icon: Heart },
    { id: 'updates', label: 'Updates', icon: Bell },
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'installed', label: 'Installed', icon: CheckSquare },
    { id: 'settings', label: 'Settings', icon: Settings },
    ...(session ? [{ id: 'developer', label: 'Developer Console', icon: Code }] : []),
  ];
  return (
    <div className="relative shrink-0">
      <button type="button" onClick={() => setOpen(v => !v)} aria-label="Open profile menu" aria-expanded={open}
        className={dark ? "w-10 h-10 rounded-full overflow-hidden border-2 flex items-center justify-center border-white/15 bg-white/10 text-white" : "w-10 h-10 rounded-full overflow-hidden border-2 flex items-center justify-center border-[#E5CDD2] bg-[#F4E9EB] text-[#7A263A]"}>
        {avatar ? <img src={avatar} alt="" className="w-full h-full object-cover" /> : <User size={19} />}
      </button>
      {open && (
        <div className={dark ? "absolute right-0 top-full mt-2 w-56 rounded-2xl border shadow-xl p-2 z-[90] bg-[#151d33] border-white/10" : "absolute right-0 top-full mt-2 w-56 rounded-2xl border shadow-xl p-2 z-[90] bg-white border-gray-100"}>
          <div className="px-3 py-2 border-b border-gray-100 mb-1">
            <p className="text-[13px] font-bold truncate text-gray-900">{profile?.display_name || profile?.email?.split('@')[0] || 'Guest'}</p>
            <p className="text-[11px] text-gray-500 truncate">{profile?.email || 'Not signed in'}</p>
          </div>
          {options.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" onClick={() => { setView(id); setOpen(false); }}
              className={view === id ? "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-[13px] font-medium bg-[#F4E9EB] text-[#7A263A]" : "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-[13px] font-medium text-gray-700 hover:bg-gray-50"}>
              <Icon size={16} /> {label}
            </button>
          ))}
          <div className="border-t border-gray-100 mt-1 pt-1">
            {session && profile ? (
              <button type="button" onClick={() => { setOpen(false); onSignOut(); }} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-[13px] font-semibold text-red-600 hover:bg-red-50">
                <LogOut size={16} /> Sign out
              </button>
            ) : (
              <button type="button" onClick={() => { setOpen(false); onOpenAuth(); }} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-[13px] font-semibold text-[#7A263A] hover:bg-[#F4E9EB]">
                <User size={16} /> Sign in
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}


function StorefrontHome({
  filteredApps, categories, search, loading, onOpenApp, onInstall,
  installState, isOwned, onBrowseApps, onBrowseGames, onSelectCategory, dark = false,
}) {
  const gameApps = filteredApps.filter((app) => /game/i.test(app.category || ''));
  const featuredApp = filteredApps[0] || null;
  const [featuredScreenshot, setFeaturedScreenshot] = useState(null);
  const activeCategories = (categories || []).filter((category) => Number(category.count) > 0).slice(0, 6);

  useEffect(() => {
    let cancelled = false;
    setFeaturedScreenshot(null);
    if (!featuredApp?.id) return () => { cancelled = true; };
    (async () => {
      try {
        const screenshots = await sbSelect('app_screenshots', `app_id=eq.${featuredApp.id}&select=screenshot_url&order=screenshot_index.asc&limit=1`);
        const imageUrl = screenshots?.find((item) => item.screenshot_url)?.screenshot_url || null;
        if (!cancelled) setFeaturedScreenshot(imageUrl);
      } catch {
        if (!cancelled) setFeaturedScreenshot(null);
      }
    })();
    return () => { cancelled = true; };
  }, [featuredApp?.id]);
  const muted = dark ? 'text-slate-300' : 'text-[#6D5960]';
  const heading = dark ? 'text-white' : 'text-[#2B1720]';

  if (search?.trim()) {
    return (
      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className={dark ? 'text-2xl font-bold text-white' : 'text-2xl font-bold text-[#2B1720]'}>Results for “{search.trim()}”</h1>
            <p className={muted + ' text-sm mt-1'}>{loading ? 'Looking through the catalogue…' : filteredApps.length + ' matching listings'}</p>
          </div>
          <button type="button" onClick={onBrowseApps} className="text-[#7A263A] text-sm font-semibold">Browse all apps <ChevronRight size={15} className="inline" /></button>
        </div>
        {loading ? (
          <AppGridSkeleton dark={dark} count={6} />
        ) : filteredApps.length ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-x-3 gap-y-5">
            {filteredApps.map((app, index) => (
              <AppCard key={app.id} app={app} index={index} onOpen={onOpenApp} onInstall={onInstall} installState={installState} owned={isOwned?.(app)} dark={dark} />
            ))}
          </div>
        ) : (
          <div className={dark ? 'rounded-3xl border border-white/10 bg-white/[0.04] p-8 md:p-12 text-center' : 'rounded-3xl border border-[#E8DAD8] bg-white p-8 md:p-12 text-center'}>
            <div className="mx-auto w-14 h-14 rounded-2xl bg-[#F4E9EB] text-[#7A263A] flex items-center justify-center mb-4"><Search size={24} /></div>
            <h2 className={heading + ' text-xl font-bold'}>Nothing by that name. Yet.</h2>
            <p className={muted + ' text-sm mt-2'}>Try a shorter search, or clear it and browse the whole shelf.</p>
            <button type="button" onClick={onBrowseApps} className="mt-5 px-5 py-2.5 rounded-xl bg-[#7A263A] text-white text-sm font-semibold">Browse all apps</button>
          </div>
        )}
      </section>
    );
  }

  return (
    <div className="nexa-discovery-home space-y-10 md:space-y-14">
      <section className="grid overflow-hidden rounded-[28px] md:rounded-[32px] bg-[#2B1720] lg:grid-cols-[1.04fr_.96fr]">
        <div className="relative z-10 flex flex-col justify-center px-6 py-9 sm:px-9 md:px-11 md:py-12">
          <h1 className="nexa-home-hero-title max-w-[600px] text-[34px] sm:text-[42px] lg:text-[48px] leading-[1.15] font-bold tracking-[-.025em] text-[#FFF8F5]">
            Free apps, useful tools and games to download.
          </h1>
          <p className="max-w-[510px] mt-4 text-[14px] sm:text-[15px] leading-7 text-[#E4CDD1]">
            Each listing shows what an app does, its screenshots, version notes and available downloads.
          </p>
          <div className="flex flex-wrap gap-3 mt-7">
            <button type="button" onClick={onBrowseApps} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F4E9EB] px-5 py-3 text-[13px] font-bold text-[#641D2F] hover:bg-white">
              Browse all apps
            </button>
            <button type="button" onClick={onBrowseGames} className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 px-5 py-3 text-[13px] font-semibold text-white hover:bg-white/10">
              Find a game
            </button>
          </div>
          <p className="mt-7 max-w-[430px] border-l-2 border-[#B97989] pl-3 text-[12px] leading-5 text-[#D8BAC1]">
            Free to browse. Every listing has room for the details before you download.
          </p>
        </div>

        <div className="relative min-h-[280px] sm:min-h-[320px] bg-[#F4E9EB] px-5 py-7 sm:px-8 sm:py-9 flex items-center justify-center overflow-hidden">
          <div aria-hidden="true" className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-[#D6A6B1]" />
          <div aria-hidden="true" className="absolute -left-12 -bottom-24 h-56 w-56 rounded-full bg-[#E9C7B5]" />
          <div className="relative z-10 w-full max-w-[440px]">
            <div className="mb-3 px-1 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#8C626C]">A look at what’s listed</span>
              <span className="text-[11px] font-medium text-[#8C626C]">NexaStore</span>
            </div>
            {loading ? (
              <div className="rounded-[24px] bg-white p-5 shadow-[0_18px_50px_rgba(43,23,32,.12)] space-y-4">
                <SkeletonBlock className="w-16 h-16 rounded-2xl" />
                <SkeletonBlock className="h-3 w-24" />
                <SkeletonBlock className="h-6 w-3/4" />
                <SkeletonBlock className="h-3 w-full" />
              </div>
            ) : featuredApp ? (
              <button type="button" onClick={() => onOpenApp(featuredApp)} className="block w-full text-left rounded-[24px] bg-white p-5 sm:p-6 shadow-[0_18px_50px_rgba(43,23,32,.12)] hover:-translate-y-1 transition-transform">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] font-semibold text-[#7A263A]">{featuredApp.category || 'App listing'}</span>
                  <span className="text-[10px] font-medium text-[#8C626C]">Free listing</span>
                </div>
                <div className="mt-4 h-[132px] sm:h-[154px] overflow-hidden rounded-2xl border border-[#F0E8E6] bg-[#F7F0EF] flex items-center justify-center">
                  {featuredScreenshot ? (
                    <img src={featuredScreenshot} alt={`${featuredApp.name} app preview`} className="h-full w-full object-cover" />
                  ) : featuredApp.logo_url ? (
                    <img src={featuredApp.logo_url} alt={`${featuredApp.name} app icon`} className="h-full w-full object-contain p-6" />
                  ) : (
                    <span className="text-5xl font-semibold text-[#7A263A]" style={{ fontFamily: 'Georgia, serif' }}>{(featuredApp.name || 'A').slice(0, 1).toUpperCase()}</span>
                  )}
                </div>
                <h2 className="mt-4 text-[22px] sm:text-[25px] leading-[1.16] font-bold tracking-[-.01em] text-[#2B1720] line-clamp-2">{featuredApp.name}</h2>
                <p className="mt-2 text-[12px] leading-5 text-[#79666C] line-clamp-2">{featuredApp.tagline || 'Open the listing for details, screenshots and available downloads.'}</p>
                <div className="mt-5 flex items-center justify-between border-t border-[#F0E8E6] pt-3 text-[11px] font-semibold text-[#7A263A]">
                  <span>Take a closer look</span><ChevronRight size={16} />
                </div>
              </button>
            ) : (
              <div className="rounded-[24px] bg-white p-6 shadow-[0_18px_50px_rgba(43,23,32,.12)]">
                <div className="w-16 h-16 rounded-2xl bg-[#F4E9EB] flex items-center justify-center text-[34px] font-semibold text-[#7A263A]" style={{ fontFamily: 'Georgia, serif' }}>N</div>
                <h2 className="mt-5 text-xl font-bold text-[#2B1720]">Room for the next good thing.</h2>
                <p className="mt-2 text-sm leading-6 text-[#79666C]">New listings will show up here when they are published.</p>
              </div>
            )}
            {filteredApps.length > 1 && !loading && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                {filteredApps.slice(1, 3).map((app, index) => (
                  <button key={app.id} type="button" onClick={() => onOpenApp(app)} className="flex min-w-0 items-center gap-2 rounded-2xl border border-[#E5CDD2] bg-white/85 p-2.5 text-left hover:bg-white">
                    <SmallAppBadge app={app} size="w-9 h-9" themeClass={smallIconThemes[index % smallIconThemes.length]} />
                    <span className="min-w-0">
                      <span className="block truncate text-[11px] font-bold text-[#2B1720]">{app.name}</span>
                      <span className="block truncate text-[10px] text-[#8C7278]">{app.category || 'App'}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className={dark ? 'rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-4 sm:px-5' : 'rounded-2xl border border-[#E8DAD8] bg-white px-3 py-4 sm:px-5'}>
          <p className="text-[22px] sm:text-[26px] font-bold tracking-tight text-[#7A263A]">{loading ? '—' : filteredApps.length}</p>
          <p className={muted + ' text-[10px] sm:text-xs mt-1'}>Listings to explore</p>
        </div>
        <div className={dark ? 'rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-4 sm:px-5' : 'rounded-2xl border border-[#E8DAD8] bg-white px-3 py-4 sm:px-5'}>
          <p className="text-[22px] sm:text-[26px] font-bold tracking-tight text-[#7A263A]">{loading ? '—' : activeCategories.length}</p>
          <p className={muted + ' text-[10px] sm:text-xs mt-1'}>Ways to browse</p>
        </div>
        <div className={dark ? 'rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-4 sm:px-5' : 'rounded-2xl border border-[#E8DAD8] bg-white px-3 py-4 sm:px-5'}>
          <p className="text-[18px] sm:text-[21px] font-bold tracking-tight text-[#7A263A]">FREE</p>
          <p className={muted + ' text-[10px] sm:text-xs mt-1'}>To browse the shelf</p>
        </div>
      </div>

      {activeCategories.length > 0 && (
        <section>
          <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
            <div>
              <h2 className={heading + ' text-[22px] sm:text-[25px] font-bold tracking-tight'}>Browse by what you need.</h2>
              <p className={muted + ' text-[13px] mt-1'}>Choose a category to narrow the current app catalogue.</p>
            </div>
            <button type="button" onClick={() => onSelectCategory(null)} className="text-[#7A263A] text-[12px] font-bold">All categories <ChevronRight size={14} className="inline" /></button>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {activeCategories.map(({ name, count }) => (
              <button key={name} type="button" onClick={() => onSelectCategory(name)}
                className="inline-flex items-center gap-2 rounded-full border border-[#E5CDD2] bg-[#F4E9EB] px-4 py-2.5 text-[13px] font-semibold text-[#641D2F] transition-colors hover:bg-[#EBD9DE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A263A] focus-visible:ring-offset-2">
                <span>{name}</span>
                <span className="text-[11px] font-medium text-[#8E6872]">{count}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
          <div>
            <h2 className={heading + ' text-[22px] sm:text-[25px] font-bold tracking-tight'}>Fresh from the shelf.</h2>
            <p className={muted + ' text-[13px] mt-1'}>Recently added free apps and utilities from the NexaStore catalogue.</p>
          </div>
          <button type="button" onClick={onBrowseApps} className="text-[#7A263A] text-[12px] font-bold">See the whole shelf <ChevronRight size={14} className="inline" /></button>
        </div>
        {loading ? (
          <AppGridSkeleton dark={dark} count={6} />
        ) : filteredApps.length ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-x-3 gap-y-5">
            {filteredApps.slice(0, 6).map((app, index) => (
              <AppCard key={app.id} app={app} index={index} onOpen={onOpenApp} onInstall={onInstall} installState={installState} owned={isOwned?.(app)} dark={dark} />
            ))}
          </div>
        ) : (
          <div className={dark ? 'rounded-3xl border border-white/10 bg-white/[0.04] p-7' : 'rounded-3xl border border-[#E8DAD8] bg-white p-7'}>
            <h3 className={heading + ' text-lg font-bold'}>The shelf is waiting for its first listing.</h3>
            <p className={muted + ' mt-2 text-sm'}>When an app is published, its details and available downloads will appear here.</p>
          </div>
        )}
      </section>

      {gameApps.length > 0 ? (
        <section className="rounded-[26px] border border-[#D8E1E5] bg-[#EAF0F2] p-5 sm:p-7">
          <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
            <div>
              <h2 className="text-[22px] sm:text-[25px] font-bold tracking-tight text-[#233640]">Save a little room for play.</h2>
              <p className="mt-1 text-[13px] text-[#647780]">Browse available games separately from apps and utilities.</p>
            </div>
            <button type="button" onClick={onBrowseGames} className="rounded-xl bg-[#314B58] px-4 py-2.5 text-[12px] font-bold text-white hover:bg-[#233640]">See all games <ChevronRight size={14} className="inline" /></button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-4">
            {gameApps.slice(0, 3).map((app, index) => (
              <AppCard key={app.id} app={app} index={index} onOpen={onOpenApp} onInstall={onInstall} installState={installState} owned={isOwned?.(app)} dark={false} />
            ))}
          </div>
        </section>
      ) : (
        <section className={dark ? 'rounded-[26px] border border-white/10 bg-white/[0.04] p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4' : 'rounded-[26px] border border-[#E8DAD8] bg-[#F4E9EB] p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4'}>
          <div className="max-w-xl">
            <h2 className={heading + ' text-xl sm:text-2xl font-bold tracking-tight'}>There is more to a screen than work.</h2>
            <p className={muted + ' mt-2 text-sm leading-6'}>Game listings appear here when a title is available to browse and download.</p>
          </div>
          <button type="button" onClick={onBrowseGames} className="rounded-xl bg-[#7A263A] px-5 py-3 text-[13px] font-bold text-white">Visit Games <ChevronRight size={15} className="inline" /></button>
        </section>
      )}

      <section className={dark ? 'rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-4 sm:px-7' : 'rounded-2xl border border-[#E8DAD8] bg-white px-5 py-4 sm:px-7'}>
        <p className={muted + ' text-[13px] leading-6'}>
          Open a NexaStore listing to read its description, check screenshots and version details, then download the available files.
        </p>
      </section>
    </div>
  );
}

function DesktopApp({
  view, setView, session, profile, filteredApps, search, setSearch, loading, handleInstall, categories, onOpenAuth, onSignOut, onOpenApp, installState, isOwned, onProfileUpdated, dark = false, themeMode = 'system', setTheme }) {
  const hx = dark ? 'text-slate-100' : 'text-gray-900';
  const sx = dark ? 'text-slate-400' : 'text-gray-500';
  const pageBg = dark
    ? { background: '#0c1222' }
    : { background: '#f8f9fa' };
  const shell = dark ? 'bg-[#0e1526]/95 border-white/10' : 'bg-white border-gray-200';
  const cardx = dark ? 'bg-white/[0.06] border border-white/10' : 'bg-white border border-gray-100';
  const [downloadApps, setDownloadApps] = useState(() => resolveDownloadApps(filteredApps));
  useEffect(() => {
    setDownloadApps(resolveDownloadApps(filteredApps));
  }, [filteredApps, view, installState?.status]);

  /* theme from props */ ;
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [wishlistApps, setWishlistApps] = useState([]);
  const [wishlistLoading, setWishlistLoading] = useState(false);
  const libraryViews = ['installed', 'downloads', 'wishlist'];
  const viewTitles = { discover: 'Discover', charts: 'Top Charts', categories: 'Categories', updates: 'Updates', profile: 'Profile' };

  useEffect(() => {
    if (view !== 'wishlist') return;
    if (!session || !profile) {
      setWishlistApps([]);
      setWishlistLoading(false);
      return;
    }
    let cancelled = false;
    setWishlistLoading(true);
    (async () => {
      try {
        let rows = await sbSelect('wishlists', `user_id=eq.${profile.id}&select=id,app_id,apps(*)`, session).catch(() => null);
        if (!Array.isArray(rows)) {
          rows = await sbSelect('wishlists', `user_id=eq.${profile.id}&select=id,app_id`, session).catch(() => []);
        }
        const apps = [];
        for (const r of rows || []) {
          if (r.apps && (r.apps.id || r.apps.name) && !(Number(r.apps.price) > 0)) {
            apps.push(r.apps);
            continue;
          }
          const id = r.app_id;
          if (!id) continue;
          const found = (filteredApps || []).find((a) => a.id === id);
          if (found) apps.push(found);
          else {
            try {
              const one = await sbSelect('apps', `id=eq.${id}&select=*&limit=1`, session);
              if (one?.[0] && !(Number(one[0].price) > 0)) apps.push(one[0]);
            } catch {}
          }
        }
        if (!cancelled) setWishlistApps(apps);
      } catch {
        if (!cancelled) setWishlistApps([]);
      } finally {
        if (!cancelled) setWishlistLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [view, session, profile?.id, filteredApps]);

  return (
    <div className={`nexa-storefront nexastore-desktop hidden md:flex min-h-screen w-full ${dark ? "text-slate-100" : "text-gray-900"}`} style={pageBg}>
      <main className="flex-1 flex flex-col min-w-0">
        <header className={`nexa-store-header sticky top-0 z-20 border-b ${dark ? "bg-[#0e1526]/95 border-white/10" : "bg-white border-gray-100"}`}>
          <div className="px-8 py-4 flex items-center gap-6">
            <div className="flex items-center gap-2 shrink-0">
              {view !== 'home' && (
                <button type="button" onClick={() => { setSearch(''); setView('home'); }} aria-label="Return to home" title="Return to home"
                  className={dark ? "inline-flex items-center gap-1.5 px-3 py-2.5 rounded-full text-[13px] font-semibold text-white bg-white/10 hover:bg-white/15" : "inline-flex items-center gap-1.5 px-3 py-2.5 rounded-full text-[13px] font-semibold text-[#7A263A] bg-[#F4E9EB] hover:bg-[#EBD9DD]"}>
                  <Home size={15} /> Home
                </button>
              )}
              <button type="button" onClick={() => setView('home')} className={view === 'games' ? "px-5 py-2.5 rounded-full text-sm font-semibold text-gray-600 hover:bg-gray-100" : "px-5 py-2.5 rounded-full text-sm font-semibold bg-[#7A263A] text-white"}>Apps</button>
              <button type="button" onClick={() => setView('games')} className={view === 'games' ? "px-5 py-2.5 rounded-full text-sm font-semibold bg-[#7A263A] text-white" : "px-5 py-2.5 rounded-full text-sm font-semibold text-gray-600 hover:bg-gray-100"}>Games</button>
            </div>
            <div className="flex-1 max-w-2xl">
              <div className="relative">
                <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search for apps, games, tools and more..."
                  className="w-full bg-gray-100 pl-5 pr-11 py-3 rounded-full text-[14px] placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#7A263A] text-gray-800" />
                <Search size={18} strokeWidth={2.3} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400" />
              </div>
            </div>
            <StoreProfileDropdown view={view} setView={setView} session={session} profile={profile} onOpenAuth={onOpenAuth} onSignOut={onSignOut} dark={dark} />
          </div>
        </header>

        <div className="flex-1 overflow-auto flex">
          <div className="nexa-store-content relative flex-1 px-8 py-6">
            {view === 'home' && (
              <StorefrontHome
                filteredApps={filteredApps}
                categories={categories}
                search={search}
                loading={loading}
                onOpenApp={onOpenApp}
                onInstall={handleInstall}
                installState={installState}
                isOwned={isOwned}
                onBrowseApps={() => setView('discover')}
                onBrowseGames={() => setView('games')}
                onSelectCategory={(name) => { setSelectedCategory(name); setView('categories'); }}
                dark={dark}
              />
            )}

            {(view === 'discover' || view === 'games' || view === 'charts') && (
              <div>
                <h1 className="text-[26px] font-bold mb-6">{view === 'games' ? 'Games' : 'Apps'}</h1>
                {loading && view === 'games' ? <AppGridSkeleton dark={dark} count={12}/> : <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-3 gap-y-5">
                  {filteredApps.filter(app => view === 'games' ? /game/i.test(app.category || '') : !/game/i.test(app.category || '')).map((app, i) => (
                    <AppCard key={app.id} app={app} index={i} onOpen={onOpenApp} onInstall={handleInstall} installState={installState} owned={isOwned?.(app)} dark={dark} />
                  ))}
                </div>}
              </div>
            )}

            {view === 'categories' && (
              <div>
                <h2 className={`text-[19px] font-extrabold ${hx} mb-5`}>Categories</h2>
                <div className="grid grid-cols-3 md:grid-cols-6 gap-4 mb-9">
                  {categories.map(({ name, icon: Icon, count, bg, color }) => (
                    <button key={name} onClick={() => setSelectedCategory(selectedCategory === name ? null : name)}
                      className={`flex flex-col items-center gap-2.5 py-4 rounded-2xl transition-colors ${selectedCategory === name ? 'bg-[#F4E9EB] ring-2 ring-[#7A263A]' : 'hover:bg-gray-50'}`}>
                      <div className={`w-14 h-14 rounded-2xl ${bg} flex items-center justify-center`}>
                        <Icon size={24} className={color} strokeWidth={2.1} />
                      </div>
                      <div className="text-center">
                        <p className={`font-bold text-[13.5px] ${hx}`}>{name}</p>
                        <p className="text-[11.5px] text-gray-400">{count} apps</p>
                      </div>
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-3 gap-y-5">
                  {(selectedCategory ? filteredApps.filter(a => a.category === selectedCategory) : filteredApps).map((app, i) => (
                    <AppCard key={app.id} app={app} index={i} onOpen={onOpenApp} onInstall={handleInstall} installState={installState} owned={isOwned?.(app)} dark={dark} />
                  ))}
                </div>
              </div>
            )}

            {view === 'updates' && (
              <div>
                <h2 className={`text-[19px] font-extrabold ${hx} mb-5`}>Updates</h2>
                <div className="space-y-2">
                  {filteredApps.map((app, i) => {
                    return (
                      <div key={app.id} className="flex items-center gap-3 p-3 rounded-xl hover:bg-gray-50">
                        <SmallAppBadge app={app} size="w-11 h-11" themeClass={smallIconThemes[i % smallIconThemes.length]} />
                        <div className="flex-1 min-w-0">
                          <p className={`font-bold text-[14px] truncate ${hx}`}>{app.name}</p>
                          <p className="text-[12.5px] text-gray-400">Version {app.version || '1.0.0'}</p>
                        </div>
                        <button className="text-blue-600 font-bold text-[13.5px] hover:text-blue-700">Update</button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

      
      {view === 'developer' && (
        <DeveloperConsole session={session} profile={profile} onOpenAuth={onOpenAuth} dark={dark} />
      )}

      {view === 'settings' && (
        <div className="max-w-2xl mx-auto w-full px-4 md:px-0 py-6">
          <h1 className="text-2xl font-bold mb-2">Settings</h1>
          <p className="text-sm text-gray-500 mb-6">Manage your NexaStore display preferences.</p>
          <div className="rounded-2xl border p-4 bg-white border-gray-100">
            <div className="mb-3"><p className="text-sm font-semibold">Appearance</p><p className="text-xs text-gray-500 mt-1">Choose how NexaStore looks on this account.</p></div>
            <div className="flex flex-wrap gap-2">
              {['system', 'light', 'dark'].map((mode) => <button key={mode} type="button" onClick={() => setTheme?.(mode)} aria-pressed={themeMode === mode} className={`px-4 py-2 rounded-xl text-sm font-semibold capitalize ${themeMode === mode ? 'bg-[#7A263A] text-white' : 'bg-[#F4E9EB] text-[#7A263A]'}`}>{mode}</button>)}
            </div>
            <p className="text-xs text-gray-500 mt-3">System follows your device appearance. Your account preference does not carry over when you sign out.</p>
          </div>
        </div>
      )}

      {view === 'profile' && (
              <div>
                <h2 className={`text-[19px] font-extrabold ${hx} mb-5`}>Profile</h2>
                <ProfileView
                  onProfileUpdated={onProfileUpdated}
                                                      session={session}
                  profile={profile}
                  onSignOut={onSignOut}
                  onOpenAuth={onOpenAuth}
                  dark={dark}
                  onToggleTheme={setTheme}
                  onOpenDeveloper={() => setView('developer')}
                />
              </div>
            )}

            {libraryViews.includes(view) && (
              <div>
                <h2 className={`text-[19px] font-extrabold ${hx} mb-5 capitalize`}>{view}</h2>
                {view === 'wishlist' && wishlistLoading && <WishlistLoadingRows dark={dark} />}
                {view === 'wishlist' && !wishlistLoading && wishlistApps.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-3 gap-y-5">
                    {wishlistApps.map((app, i) => (
                      <AppCard key={app.id} app={app} index={i} onOpen={onOpenApp} onInstall={handleInstall} installState={installState} owned={isOwned?.(app)} dark={dark} />
                    ))}
                  </div>
                )}
                {view === 'downloads' && (
                  (downloadApps || []).length === 0 ? (
                    <EmptyLibraryState view="downloads" session={session} onOpenAuth={onOpenAuth} dark={dark} />
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-3 gap-y-5">
                      {(downloadApps || []).map((app, i) => (
                        <AppCard key={app.id} app={app} index={i} onOpen={onOpenApp} onInstall={handleInstall} installState={installState} owned={isOwned?.(app)} dark={dark} />
                      ))}
                    </div>
                  )
                )}
                {view === 'installed' && (
                  (filteredApps || []).filter((a) => isOwned?.(a)).length === 0 ? (
                    <EmptyLibraryState view={view} session={session} onOpenAuth={onOpenAuth} dark={dark} />
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-3 gap-y-5">
                      {(filteredApps || []).filter((a) => isOwned?.(a)).map((app, i) => (
                        <AppCard key={app.id} app={app} index={i} onOpen={onOpenApp} onInstall={handleInstall} installState={installState} owned={true} dark={dark} />
                      ))}
                    </div>
                  )
                )}
                {view === 'wishlist' && !wishlistLoading && wishlistApps.length === 0 && (
                  <EmptyLibraryState view="wishlist" session={session} onOpenAuth={onOpenAuth} dark={dark} />
                )}
              </div>
            )}

            {loading && !['home', 'games', 'developer'].includes(view) && <div className="absolute inset-0 z-10 bg-[#f8f9fa] dark:bg-[#0c1222]"><StoreScreenLoading view={view} dark={dark}/></div>}
            {!loading && filteredApps.length === 0 && !libraryViews.includes(view) && view !== 'profile' && <p className="text-center py-16 text-gray-400 text-sm">No apps found</p>}
          </div>

        </div>
      </main>
    </div>
  );
}

/* ============================================
   MOBILE — dark theme (below md)
   ============================================ */
function MobileCategoryChip({ name, icon: Icon, count, bg, color, dark = false }) {
  return (
    <button className="flex flex-col items-center gap-2 py-2">
      <div className={`w-14 h-14 rounded-2xl ${bg} flex items-center justify-center`}>
        <Icon size={22} className={color} strokeWidth={2.2} />
      </div>
      <div className="text-center">
        <p className={`font-bold text-[12.5px] leading-tight ${dark ? "text-white" : "text-gray-800"}`}>{name}</p>
        <p className="text-[11px] text-slate-400">{count} apps</p>
      </div>
    </button>
  );
}

function MobileBottomNav({ view, setView, dark = false }) {
  const tabs = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'charts', label: 'Charts', icon: TrendingUp },
    { id: 'library', label: 'Library', icon: Gamepad2 },
    { id: 'profile', label: 'Profile', icon: User },
  ];
  const libraryDetailViews = ['installed', 'downloads', 'wishlist'];
  const activeTab = view === 'developer' ? 'profile' : libraryDetailViews.includes(view) ? 'library' : view;
  return (
    <nav className={`nexa-mobile-nav fixed bottom-0 inset-x-0 z-30 md:hidden backdrop-blur-md border-t ${dark ? "bg-[#0e1526]/95 border-white/10" : "bg-white/95 border-gray-200"}`}>
      <div className="flex items-stretch max-w-lg mx-auto">
        {tabs.map(({ id, label, icon: Icon }) => {
          const on = activeTab === id;
          return (
            <button key={id} type="button" onClick={() => setView(id)}
              className="flex-1 py-2.5 flex flex-col items-center gap-0.5 relative">
              {on && <span className="absolute top-0 left-1/2 -translate-x-1/2 w-10 h-0.5 rounded-full bg-[#7A263A]" />}
              <Icon size={22} strokeWidth={on ? 2.4 : 2} className={on ? 'text-[#7A263A]' : (dark ? 'text-slate-500' : 'text-gray-500')} />
              <span className={`text-[10px] font-semibold ${on ? 'text-[#7A263A]' : 'text-gray-500'}`}>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function MobileApp({
  view, setView, session, profile, filteredApps, search, setSearch, loading, handleInstall, categories, onOpenAuth, onSignOut, onOpenApp, installState, isOwned, onProfileUpdated, dark = false, themeMode = 'system', setTheme }) {
  const hx = dark ? 'text-slate-100' : 'text-gray-900';
  const sx = dark ? 'text-slate-400' : 'text-gray-500';
  const cardx = dark ? 'bg-white/[0.07] border border-white/10' : 'bg-white';
  const chipx = dark ? 'bg-white/10 text-slate-200' : 'bg-white';
  const [chartTab, setChartTab] = useState('Apps');
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [wishlistApps, setWishlistApps] = useState([]);
  const [wishlistLoading, setWishlistLoading] = useState(false);
  const [downloadApps, setDownloadApps] = useState(() => resolveDownloadApps(filteredApps));
  const libraryDetailViews = ['installed', 'downloads', 'wishlist'];
  const libraryMenu = [
    { id: 'installed', label: 'Installed', icon: CheckSquare },
    { id: 'downloads', label: 'Downloads', icon: Download },
    { id: 'wishlist', label: 'Wishlist', icon: Heart },
  ];

  const avatarSrc = profile?.avatar_url || (profile?.id ? getLocalAvatar(profile.id) : null);
  const displayName = profile ? (profile.display_name || profile.email?.split('@')[0] || 'User') : '';

  useEffect(() => {
    setDownloadApps(resolveDownloadApps(filteredApps));
  }, [filteredApps, view, installState?.status, installState?.appId]);

  useEffect(() => {
    if (view !== 'wishlist') return;
    if (!session || !profile) {
      setWishlistApps([]);
      setWishlistLoading(false);
      return;
    }
    let cancelled = false;
    setWishlistLoading(true);
    (async () => {
      try {
        let rows = await sbSelect('wishlists', `user_id=eq.${profile.id}&select=id,app_id,apps(*)`, session).catch(() => null);
        if (!Array.isArray(rows)) {
          rows = await sbSelect('wishlists', `user_id=eq.${profile.id}&select=id,app_id`, session).catch(() => []);
        }
        const apps = [];
        for (const r of rows || []) {
          if (r.apps && (r.apps.id || r.apps.name)) {
            apps.push(r.apps);
            continue;
          }
          const id = r.app_id;
          if (!id) continue;
          const found = (filteredApps || []).find((a) => a.id === id);
          if (found) apps.push(found);
          else {
            try {
              const one = await sbSelect('apps', `id=eq.${id}&select=*&limit=1`, session);
              if (one?.[0]) apps.push(one[0]);
            } catch {}
          }
        }
        if (!cancelled) setWishlistApps(apps);
      } catch {
        if (!cancelled) setWishlistApps([]);
      } finally {
        if (!cancelled) setWishlistLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [view, session, profile?.id, filteredApps]);

  return (
    <div className={`nexa-storefront nexastore-mobile md:hidden min-h-screen w-full pb-24 ${dark ? "text-slate-100" : "text-gray-900"}`} style={dark ? { background: '#0c1222' } : { background: '#f6f5f2' }}>
      <>
        <div className={`nexa-mobile-header sticky top-0 z-20 px-3 pt-3 pb-2 backdrop-blur-md ${dark ? "bg-[#0c1222]/90" : "bg-[#f8f9fa]/95"}`}>
          <div className={`flex items-center gap-2 rounded-full shadow-sm border px-3 py-2 ${dark ? "bg-white/5 border-white/10" : "bg-white border-gray-200"}`}>
            <NexaLogo size={26} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search apps"
              className="flex-1 min-w-0 bg-transparent text-[14px] text-gray-800 placeholder:text-gray-400 outline-none"
            />
            <StoreProfileDropdown view={view} setView={setView} session={session} profile={profile} onOpenAuth={onOpenAuth} onSignOut={onSignOut} dark={dark} />
          </div>
        </div>
        {loading && !['home', 'games', 'developer'].includes(view) && <div className="fixed inset-x-0 top-[112px] bottom-0 z-10" style={{ background: dark ? '#0c1222' : '#f6f5f2' }}><StoreScreenLoading view={view} dark={dark}/></div>}
        <div className="flex gap-2 px-1 pt-3">
          {view !== 'home' && (
            <button type="button" onClick={() => { setSearch(''); setView('home'); }} aria-label="Return to home" title="Return to home"
              className={dark ? "inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-[12px] font-semibold text-white bg-white/10" : "inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-[12px] font-semibold text-[#7A263A] bg-[#F4E9EB]"}>
              <Home size={15} /> Home
            </button>
          )}
          <button type="button" onClick={() => setView('home')} className={view === 'games' ? "flex-1 py-2.5 rounded-xl text-sm font-semibold bg-white text-gray-600 border border-gray-200" : "flex-1 py-2.5 rounded-xl text-sm font-semibold bg-[#7A263A] text-white"}>Apps</button>
          <button type="button" onClick={() => setView('games')} className={view === 'games' ? "flex-1 py-2.5 rounded-xl text-sm font-semibold bg-[#7A263A] text-white" : "flex-1 py-2.5 rounded-xl text-sm font-semibold bg-white text-gray-600 border border-gray-200"}>Games</button>
        </div>
      </>

{view === 'home' && (
        <div className="px-4 pt-3">
          <StorefrontHome
            filteredApps={filteredApps}
            categories={categories}
            search={search}
            loading={loading}
            onOpenApp={onOpenApp}
            onInstall={handleInstall}
            installState={installState}
            isOwned={isOwned}
            onBrowseApps={() => setView('discover')}
            onBrowseGames={() => setView('games')}
            onSelectCategory={(name) => { setSelectedCategory(name); setView('categories'); }}
            dark={dark}
          />
        </div>
      )}

      {view === 'categories' && (
        <div className="px-4 mb-8">
          <h2 className={`text-[16px] font-extrabold ${hx} mb-4`}>Categories</h2>
          <div className="grid grid-cols-3 gap-1 mb-6">
            {categories.map((cat) => (
              <button key={cat.name} onClick={() => setSelectedCategory(selectedCategory === cat.name ? null : cat.name)}
                className={`rounded-2xl ${selectedCategory === cat.name ? 'bg-gray-100 ring-1 ring-[#7A263A]' : ''}`}>
                <MobileCategoryChip {...cat} dark={dark} />
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-x-3 gap-y-5">
            {(selectedCategory ? filteredApps.filter(a => a.category === selectedCategory) : filteredApps).map((app, i) => (
              <AppCard key={app.id} app={app} index={i} onOpen={onOpenApp} onInstall={handleInstall} installState={installState} owned={isOwned?.(app)} dark={dark} />
            ))}
          </div>
        </div>
      )}

      {(view === 'charts' || view === 'discover' || view === 'games') && (
        <div className="px-4 mb-8">
          <h1 className="text-[22px] font-bold mb-4">{view === 'games' ? 'Games' : 'Apps'}</h1>
          {loading && view === 'games' ? <AppGridSkeleton dark={dark} count={9} mobile /> : <div className="grid grid-cols-3 gap-x-3 gap-y-5">
            {filteredApps.filter(app => view === 'games' ? /game/i.test(app.category || '') : !/game/i.test(app.category || '')).map((app, i) => (
              <AppCard key={app.id} app={app} index={i} onOpen={onOpenApp} onInstall={handleInstall} installState={installState} owned={isOwned?.(app)} dark={dark} />
            ))}
          </div>}
        </div>
      )}

      {view === 'updates' && (
        <div className="px-4 mb-8">
          <h2 className={`text-[16px] font-extrabold ${hx} mb-4`}>Updates</h2>
          <div className="space-y-3">
            {filteredApps.map((app, i) => {
              return (
                <div key={app.id} onClick={() => onOpenApp(app)} className="w-full flex items-center gap-3 text-left cursor-pointer">
                  <SmallAppBadge app={app} size="w-10 h-10" themeClass={smallIconThemes[i % smallIconThemes.length]} />
                  <div className="flex-1 min-w-0">
                    <p className={`font-bold text-[13.5px] ${hx} truncate leading-tight`}>{app.name}</p>
                    <p className={`text-[11.5px] ${sx}`}>Version {app.version || '1.0.0'}</p>
                  </div>
                  <button onClick={(e) => e.stopPropagation()} className="text-[#7A263A] font-bold text-[12.5px]">Update</button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {view === 'library' && (
        <div className="px-4 mb-8">
          <h2 className={`text-[16px] font-extrabold ${hx} mb-4`}>Library</h2>
          <div className="space-y-2">
            {libraryMenu.map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => setView(id)} className={`w-full flex items-center justify-between px-4 py-3.5 rounded-2xl transition-colors ${cardx} ${dark ? "hover:bg-white/10" : "hover:bg-gray-100"}`}>
                <span className={`flex items-center gap-3 font-semibold text-[14px] ${hx}`}>
                  <Icon size={19} strokeWidth={2.1} className="text-[#7A263A]" />
                  {label}
                </span>
                <ChevronRight size={17} className={sx} />
              </button>
            ))}

          </div>
        </div>
      )}

      

      {view === 'developer' && (
        <DeveloperConsole session={session} profile={profile} onOpenAuth={onOpenAuth} dark={dark} />
      )}

      {view === 'settings' && (
        <div className="px-4 py-6">
          <h1 className="text-2xl font-bold mb-2">Settings</h1>
          <p className="text-sm text-gray-500 mb-6">Manage your NexaStore display preferences.</p>
          <div className={dark ? "rounded-2xl border p-4 bg-white/[0.06] border-white/10" : "rounded-2xl border p-4 bg-white border-gray-100"}>
            <div className="mb-3"><p className="text-sm font-semibold">Appearance</p><p className="text-xs text-gray-500 mt-1">Choose how NexaStore looks on this account.</p></div>
            <div className="flex flex-wrap gap-2">
              {['system', 'light', 'dark'].map((mode) => <button key={mode} type="button" onClick={() => setTheme?.(mode)} aria-pressed={themeMode === mode} className={`px-4 py-2 rounded-xl text-sm font-semibold capitalize ${themeMode === mode ? 'bg-[#7A263A] text-white' : 'bg-[#F4E9EB] text-[#7A263A]'}`}>{mode}</button>)}
            </div>
            <p className={`text-xs mt-3 ${dark ? 'text-slate-400' : 'text-gray-500'}`}>System follows your device appearance. Your account preference does not carry over when you sign out.</p>
          </div>
        </div>
      )}

      {view === 'profile' && (
        <div className="mb-8">
          <div className={`relative px-4 pt-3 pb-6 border-b ${dark ? "bg-white/[0.04] border-white/10" : "bg-white border-gray-100"}`}>
            <div className="flex items-center h-10"><span className="text-[15px] font-bold">Profile</span></div>
            <div className="flex flex-col items-center mt-2">
              {session && profile ? (
                <div className="shadow-lg ring-4 ring-white rounded-full">
                  <UserAvatar profile={profile} size={112} className="bg-[#7A263A] text-3xl" />
                </div>
              ) : (
                <div className="w-28 h-28 rounded-full overflow-hidden shadow-lg ring-4 ring-white bg-[#7A263A] flex items-center justify-center text-white">
                  <User size={40} strokeWidth={1.8} />
                </div>
              )}
              <p className={`mt-3 text-[20px] font-extrabold text-center px-4 ${hx}`}>
                {session && profile ? displayName : 'Guest'}
              </p>
              {session && profile?.email && (
                <p className="text-[13px] text-gray-500 text-center truncate max-w-[90%]">{profile.email}</p>
              )}
              {!session && (
                <button type="button" onClick={onOpenAuth}
                  className="mt-3 px-5 py-2 rounded-full bg-[#7A263A] text-white text-[13px] font-bold">
                  Sign in
                </button>
              )}
            </div>
          </div>
          <div className="px-4 pt-4">
            <ProfileView
              onProfileUpdated={onProfileUpdated}
                                          session={session}
              profile={profile}
              onSignOut={onSignOut}
              onOpenAuth={onOpenAuth}
              dark={dark}
              onToggleTheme={setTheme}
              onOpenDeveloper={() => setView('developer')}
            />
          </div>
        </div>
      )}

{libraryDetailViews.includes(view) && view !== 'profile' && (
        <div className="px-4 mb-8">
          <button onClick={() => setView('library')} className="text-[#7A263A] text-[12.5px] font-semibold mb-3 flex items-center gap-1">
            <ChevronRight size={14} strokeWidth={2.5} className="rotate-180" /> Library
          </button>
          {view === 'wishlist' && wishlistLoading && <WishlistLoadingRows dark={dark} />}
          {view === 'wishlist' && !wishlistLoading && wishlistApps.length > 0 && (
            <div className="grid grid-cols-3 gap-x-3 gap-y-5">
              {wishlistApps.map((app, i) => (
                <AppCard key={app.id} app={app} index={i} onOpen={onOpenApp} onInstall={handleInstall} installState={installState} owned={isOwned?.(app)} dark={dark} />
              ))}
            </div>
          )}
          {view === 'downloads' && (
            <div className="space-y-2">
              {(downloadApps || []).length === 0 ? (
                <EmptyLibraryState view="downloads" session={session} onOpenAuth={onOpenAuth} dark={dark} />
              ) : (
                (downloadApps || []).map((app, i) => (
                  <div key={app.id} className={`flex items-center gap-3 p-3 rounded-2xl border ${dark ? "bg-white/[0.06] border-white/10" : "bg-white border-gray-100"}`}>
                    <button type="button" className="flex items-center gap-3 flex-1 min-w-0 text-left" onClick={() => onOpenApp(app)}>
                      {app.logo_url ? (
                        <img src={app.logo_url} alt="" className="w-12 h-12 rounded-xl object-cover flex-shrink-0" />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-[#7A263A] flex-shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className={`font-bold text-[14px] truncate ${hx}`}>{app.name}</p>
                        <p className={`text-[11.5px] ${sx}`}>
                          {app.downloadedAt ? `Downloaded ${new Date(app.downloadedAt).toLocaleDateString()}` : 'Downloaded'}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleInstall(app)}
                      className="px-3 py-2 rounded-xl text-[12px] font-bold text-white bg-[#7A263A] flex-shrink-0"
                    >
                      {installState?.appId === app.id ? `${Math.round((installState.progress || 0) * 100)}%` : 'Get again'}
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
          {view === 'installed' && (
            <div className="grid grid-cols-3 gap-x-3 gap-y-5">
              {(filteredApps || []).filter((a) => isOwned?.(a)).length === 0 ? (
                <div className="col-span-3">
                  <EmptyLibraryState view={view} session={session} onOpenAuth={onOpenAuth} dark={dark} />
                </div>
              ) : (
                (filteredApps || []).filter((a) => isOwned?.(a)).map((app, i) => (
                  <AppCard key={app.id} app={app} index={i} onOpen={onOpenApp} onInstall={handleInstall} installState={installState} owned={true} dark={dark} />
                ))
              )}
            </div>
          )}
          {view === 'wishlist' && !wishlistLoading && wishlistApps.length === 0 && (
            <EmptyLibraryState view="wishlist" session={session} onOpenAuth={onOpenAuth} dark={dark} />
          )}
        </div>
      )}

      
      {!loading && filteredApps.length === 0 && !libraryDetailViews.includes(view) && view !== 'library' && view !== 'profile' && view !== 'developer' && <p className="text-center py-10 text-gray-500 text-sm">No apps found</p>}

      <div className="h-8" />
    </div>
  );
}



/* ============================================
   MAIN
   ============================================ */

function NexaStore() {
  const SCREEN_STATE_KEY = 'nexastore-screen-state';
  const readScreenState = () => {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(SCREEN_STATE_KEY) || '{}');
      return saved && typeof saved === 'object' ? saved : {};
    } catch { return {}; }
  };
  const [view, setView] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.has('developer_invite')) return 'developer';
      const savedView = readScreenState().view;
      const validViews = ['home', 'discover', 'charts', 'categories', 'updates', 'profile', 'developer', 'games', 'library', 'installed', 'downloads', 'wishlist'];
      return validViews.includes(savedView) ? savedView : 'home';
    } catch { return 'home'; }
  });
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [allApps, setAllApps] = useState([]);
  const [search, setSearch] = useState(() => {
    try { return String(readScreenState().search || ''); } catch { return ''; }
  });
  const [loading, setLoading] = useState(true);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState('signin');
  const [selectedApp, setSelectedApp] = useState(null);
  const [selectedAppId, setSelectedAppId] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('app') || readScreenState().appId || null;
    } catch { return null; }
  });

  // Restore the previously open app after the catalogue has loaded.
  useEffect(() => {
    if (!selectedAppId || !allApps?.length) return;
    const found = allApps.find(a => String(a.id) === String(selectedAppId));
    if (found) setSelectedApp(found);
  }, [allApps, selectedAppId]);

  // Preserve the current in-app screen across a browser refresh in this tab.
  useEffect(() => {
    try {
      window.sessionStorage.setItem(SCREEN_STATE_KEY, JSON.stringify({
        view,
        search,
        appId: selectedAppId || null,
      }));
    } catch {}
  }, [view, search, selectedAppId]);

  useEffect(() => {
  }, []);

  useEffect(() => {
    if (selectedApp?.name) {
      document.title = `${selectedApp.name} · NexaStore`;
      const meta = document.querySelector('meta[name="description"]');
      if (meta && selectedApp.tagline) meta.setAttribute('content', selectedApp.tagline);
    } else {
      document.title = 'NexaStore';
    }
  }, [selectedApp]);

  const [toasts, setToasts] = useState([]);
  const [themeMode, setThemeMode] = useState('system');
  const [systemDark, setSystemDark] = useState(() => {
    try { return window.matchMedia('(prefers-color-scheme: dark)').matches; } catch { return false; }
  });
  const theme = themeMode === 'system' ? (systemDark ? 'dark' : 'light') : themeMode;
  const dark = theme === 'dark';
  const setTheme = (mode) => {
    const next = ['dark', 'light', 'system'].includes(mode) ? mode : 'system';
    setThemeMode(next);
    if (profile?.id) saveTheme(next, profile.id);
  };
  const [showOnboarding, setShowOnboarding] = useState(false);
  const recoveryReturnRef = useRef(false);
  const [fatalError, setFatalError] = useState(null);
  const [installState, setInstallState] = useState(null);
  const showToast = (message, type = 'info', duration = 4200) => {
    // showToast(msg, 'error') or showToast(msg, { type, reportable, stack, where, duration })
    let opts = { type: 'info', duration: 4200, reportable: false };
    if (type && typeof type === 'object') {
      opts = { ...opts, ...type };
    } else {
      opts.type = type || 'info';
      opts.duration = duration;
      if (type === 'fatal') opts.reportable = true;
    }
    const id = Date.now() + Math.random();
    const entry = {
      id,
      message: String(message || ''),
      type: opts.type,
      reportable: !!opts.reportable || opts.type === 'fatal',
      stack: opts.stack || '',
      where: opts.where || '',
    };
    setToasts((t) => [...t, entry]);
    const ms = opts.reportable || opts.type === 'fatal' ? Math.max(opts.duration || 4200, 9000) : (opts.duration || 4200);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), ms);
  };
  const dismissToast = (id) => setToasts((t) => t.filter((x) => x.id !== id));

  const filteredApps = useMemo(() => {
    const q = (search || '').trim().toLowerCase();
    let list = allApps || [];
    if (q) {
      list = list.filter((a) =>
        [a.name, a.tagline, a.description, a.developer_name, a.company_name, a.category]
          .filter(Boolean)
          .some((s) => String(s).toLowerCase().includes(q))
      );
    }
    return list;
  }, [allApps, search]);

  const categories = useMemo(() => {
    const counts = {};
    for (const a of allApps || []) {
      const name = a.category || 'Tools';
      counts[name] = (counts[name] || 0) + 1;
    }
    // Prefer known pastel styles; fall back for unknown categories
    const known = pastelCategories.map((c) => ({
      ...c,
      count: counts[c.name] || 0,
    }));
    const knownNames = new Set(pastelCategories.map((c) => c.name));
    const extras = Object.keys(counts)
      .filter((n) => !knownNames.has(n))
      .sort()
      .map((name) => ({
        name,
        icon: categoryIconMap[name] || Package,
        bg: 'bg-gray-100',
        color: 'text-gray-600',
        count: counts[name],
      }));
    // Show categories that exist in catalog first, then empty known ones at the end
    const withApps = [...known, ...extras].filter((c) => c.count > 0);
    return withApps.length ? withApps : known;
  }, [allApps]);

  // Consume the implicit-flow session returned after email confirmation or password recovery.
  useEffect(() => {
    try {
      const fragment = window.location.hash?.replace(/^#/, '');
      if (!fragment) return;
      const params = new URLSearchParams(fragment);
      const authError = params.get('error_description') || params.get('error');
      if (authError) {
        window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
        showToast(authError, 'error');
        return;
      }
      const accessToken = params.get('access_token');
      if (!accessToken) return;
      saveAuthSession({
        access_token: accessToken,
        refresh_token: params.get('refresh_token') || null,
        expires_in: Number(params.get('expires_in')) || 3600,
        token_type: params.get('token_type') || 'bearer',
      });
      setSession(accessToken);
      if (params.get('type') === 'recovery') {
        recoveryReturnRef.current = true;
        setAuthInitialMode('recovery');
        setShowAuthModal(true);
      }
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    } catch (error) {
      console.warn('[NexaStore] Could not process Auth return link:', error?.message || error);
    }
  }, []);

  // Restore session + load approved apps.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const restored = await restoreSession();
        if (cancelled) return;
        const token = restored?.token || restored?.session?.access_token || null;
        if (token) {
          setSession(token);
          try {
            const user = restored?.user || await sbGetProfile(token);
            if (user) {
              const profiles = await sbSelect('profiles', `id=eq.${user.id}`, token).catch(() => []);
              const prof = mergeProfile(
                profiles?.[0] || {
                  id: user.id,
                  email: user.email,
                  display_name: user.user_metadata?.display_name || user.user_metadata?.full_name || null,
                  is_owner: false,
                },
                user
              );
              if (!cancelled) {
                setProfile(prof);
                setThemeMode(loadTheme(user.id));
                if (user?.id && !hasCompletedOnboarding(user.id) && !recoveryReturnRef.current) setShowOnboarding(true);
              }
            }
          } catch {}
        }
      } catch {}
      try {
        const apps = await sbSelect('apps', 'status=eq.approved&or=(price.is.null,price.lte.0)&select=*&order=created_at.desc&limit=50');
        if (!cancelled) setAllApps(await enrichAppsWithDevelopers((apps || []).filter(app => !(Number(app.price) > 0))));
      } catch (e) {
        console.error('Failed to load apps', e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    try {
      const media = window.matchMedia('(prefers-color-scheme: dark)');
      const update = () => setSystemDark(media.matches);
      update();
      media.addEventListener?.('change', update);
      return () => media.removeEventListener?.('change', update);
    } catch {}
  }, []);

  useEffect(() => {
    try {
      document.documentElement.dataset.theme = theme;
      document.body.style.background = theme === 'dark' ? '#0a101c' : '#f8f9fa';
      document.body.style.color = theme === 'dark' ? '#e2e8f0' : '#111';
    } catch {}
  }, [theme]);

  // Surface unexpected errors in-app (not as a red console wall for users)
  useEffect(() => {
    const onErr = (event) => {
      const msg = event?.error?.message || event?.message || 'Unexpected error';
      const stack = event?.error?.stack || '';
      // Ignore noisy extension noise
      if (/MaxListenersExceeded|ObjectMultiplex|ResizeObserver|Script error/i.test(msg)) return;
      setFatalError({ message: msg, stack, where: 'window.onerror' });
    };
    const onRej = (event) => {
      const reason = event?.reason;
      const msg = reason?.message || String(reason || 'Unhandled promise error');
      const stack = reason?.stack || '';
      if (/MaxListenersExceeded|ObjectMultiplex|ResizeObserver/i.test(msg)) return;
      setFatalError({ message: msg, stack, where: 'unhandledrejection' });
    };
    window.addEventListener('error', onErr);
    window.addEventListener('unhandledrejection', onRej);
    return () => {
      window.removeEventListener('error', onErr);
      window.removeEventListener('unhandledrejection', onRej);
    };
  }, []);

  // NexaStore is temporarily free-only. Paid catalogue entries are excluded at load time.
  const isOwned = (app) => !!app?.id && getDownloadHistory().some((download) => download.appId === app.id);

  const doDownload = async (app) => {
    setInstallState({ appId: app.id, appName: app.name, progress: 0, status: 'starting' });
    // Ask once for notification permission (mobile progress surface)
    const canNotify = await ensureNotifPermission();
    if (canNotify) {
      showDownloadNotification(
        `Downloading ${app.name}`,
        'Keep this tab open until the download finishes.',
        `dl-${app.id}`
      );
    }
    // Progress stays on the phone notification / tab title — not an in-app banner
    try {
      const bits = await sbSelect('app_bits', `app_id=eq.${app.id}&select=*&order=bit_index`, session);
      if (!bits.length) {
        showToast("This app doesn't have an installable file yet.", 'error');
        setInstallState(null);
        return;
      }

      const totalSize = bits.reduce((s, b) => s + (b.size_bytes || 0), 0) || app.total_size_bytes || 0;
      let doneSoFar = 0;
      const parts = [];
      let lastNotifPct = -1;

      for (const bit of bits) {
        const bitSize = bit.size_bytes || (totalSize / bits.length) || 0;
        const blob = await sbDownload(bit.bucket_id, bit.storage_path, session, (frac) => {
          const overall = totalSize > 0 ? (doneSoFar + frac * bitSize) / totalSize : frac;
          const progress = Math.min(overall, 0.99);
          setInstallState({ appId: app.id, appName: app.name, progress, status: 'downloading' });
          // Update browser notification every ~10%
          const pct = Math.round(progress * 100);
          if (canNotify && pct >= lastNotifPct + 10) {
            lastNotifPct = pct;
            showDownloadNotification(
              `Downloading ${app.name}`,
              `${pct}% complete — leave this tab open`,
              `dl-${app.id}`
            );
          }
          try {
            document.title = `${pct}% · ${app.name}`;
          } catch {}
        });
        doneSoFar += bitSize || blob.size;
        parts.push(blob);
      }

      const full = new Blob(parts, { type: app.file_type || 'application/octet-stream' });
      const url = URL.createObjectURL(full);
      const a = document.createElement('a');
      a.href = url;
      a.download = buildDownloadFilename(app);
      document.body.appendChild(a);
      a.click();
      a.remove();
      // Keep blob URL briefly so background save can finish on mobile
      setTimeout(() => URL.revokeObjectURL(url), 60000);

      markDownloaded(app);
      setInstallState({ appId: app.id, appName: app.name, progress: 1, status: 'done' });
      if (canNotify) {
        showDownloadNotification(`${app.name} ready`, 'Download finished. Open your Downloads folder / notification.', `dl-${app.id}-done`);
      }
      showToast(`${app.name} downloaded`, 'success');
      try { document.title = 'NexaStore'; } catch {}
      setTimeout(() => setInstallState(null), 1800);
    } catch (e) {
      setInstallState(null);
      try { document.title = 'NexaStore'; } catch {}
      if (canNotify) {
        showDownloadNotification(`Download failed`, e.message || 'Try again', `dl-${app.id}-fail`);
      }
      showToast(e.message || 'Download failed — please try again.', 'error');
    }
  };

  const handleInstall = async (app) => {
    await doDownload(app);
  };


  // Keep long-lived sessions fresh while the app is open and synchronise sign-in/out across tabs.
  useEffect(() => {
    let active = true;
    let syncing = false;
    const syncStoredSession = async () => {
      if (syncing) return;
      syncing = true;
      try {
        const saved = loadAuthSession();
        if (!saved?.access_token) {
          if (session) {
            setSession(null);
            setProfile(null);
          }
          return;
        }
        const token = await refreshStoredSessionIfNeeded();
        if (!active) return;
        if (!token) {
          if (!loadAuthSession()?.access_token) {
            setSession(null);
            setProfile(null);
          }
          return;
        }
        if (token === session) return;
        const user = await sbGetProfile(token);
        if (!active || !user) return;
        const profiles = await sbSelect('profiles', `id=eq.${user.id}`, token).catch(() => []);
        const nextProfile = mergeProfile(
          profiles?.[0] || {
            id: user.id,
            email: user.email,
            display_name: user.user_metadata?.display_name || user.user_metadata?.full_name || null,
            is_owner: false,
          },
          user
        );
        if (active) {
          setProfile(nextProfile);
          setSession(token);
        }
      } catch (error) {
        console.warn('[NexaStore] Session synchronisation failed:', error?.message || error);
      } finally {
        syncing = false;
      }
    };
    const onStorage = (event) => {
      if (event.key === AUTH_STORAGE_KEY || event.key === 'token') syncStoredSession();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', syncStoredSession);
    const interval = window.setInterval(syncStoredSession, 30000);
    return () => {
      active = false;
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', syncStoredSession);
      window.clearInterval(interval);
    };
  }, [session]);

  const handleAuth = (sessionOrToken) => {
    const authSession = typeof sessionOrToken === 'string'
      ? { access_token: sessionOrToken }
      : sessionOrToken;
    const token = authSession?.access_token;
    if (!token) {
      showToast('Sign in failed — no session. Try again.', 'error');
      return;
    }
    saveAuthSession(authSession);
    setSession(token);
    setShowAuthModal(false);
    sbGetProfile(token).then(async (user) => {
      if (!user) throw new Error('The session was received, but the account could not be verified.');
      const profiles = await sbSelect('profiles', `id=eq.${user.id}`, token).catch(() => []);
      const prof = mergeProfile(
        profiles?.[0] || {
          id: user.id,
          email: user.email,
          display_name: user.user_metadata?.display_name || user.user_metadata?.full_name || null,
          is_owner: false,
        },
        user
      );
      setProfile(prof);
      setThemeMode(loadTheme(user.id));
      showToast(`Signed in as ${prof.email || user.email}`, 'success');
      if (!hasCompletedOnboarding(user.id)) setShowOnboarding(true);
    }).catch((e) => showToast(e.message || 'Could not load profile', 'error'));
  };

  const handleSignOut = () => {
    clearAuthSession();
    clearLegacyTheme();
    setThemeMode('system');
    setSession(null);
    setProfile(null);
  };

  const refreshApps = async () => {
    try {
      const apps = await sbSelect('apps', 'status=eq.approved&or=(price.is.null,price.lte.0)&select=*&order=created_at.desc&limit=50');
      setAllApps(await enrichAppsWithDevelopers((apps || []).filter(app => !(Number(app.price) > 0))));
    } catch (e) {
      console.error('Failed to refresh apps:', e);
    }
  };

  const shared = {
    view, setView, session, profile, filteredApps, search, setSearch, loading, handleInstall, dark, theme, themeMode, setTheme,
    categories, onOpenAuth: () => { setAuthInitialMode('signin'); setShowAuthModal(true); }, onSignOut: handleSignOut,
    onOpenApp: (app) => { setSelectedApp(app); setSelectedAppId(app?.id || null); }, installState, showToast, isOwned, onProfileUpdated: setProfile,
  };

  const pathName = typeof window !== 'undefined' ? window.location.pathname : '/';
  const isKnownPath =
    pathName === '/' ||
    pathName === '' ||
    /^\/(about|terms|privacy|contact|studio|app)(\/|$)/i.test(pathName) ||
    pathName.startsWith('/error') ||
    pathName.startsWith('/index') ||
    pathName.endsWith('.html') ||
    pathName.endsWith('.txt') ||
    pathName.endsWith('.xml') ||
    pathName.endsWith('.json') ||
    pathName.endsWith('.png') ||
    pathName.endsWith('.svg') ||
    pathName.endsWith('.ico');
  // Soft in-app 404 — outline UFO (matches static error pages)
  if (typeof window !== 'undefined' && !isKnownPath && !pathName.match(/^\/?$/)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-5 py-12" style={{ background: '#faf8f5', color: '#1e2433', fontFamily: "'Poppins', system-ui, sans-serif" }}>
        <div className="w-full max-w-[420px] text-center">
          <div className="mx-auto mb-2.5 w-8 h-8 rounded-full border-2 border-[#1e2433]" />
          <p className="text-[13px] font-semibold text-gray-500 mb-3">NexaStore</p>
          <p className="text-[3rem] font-extrabold tracking-tight leading-none text-[#1e2433]">404</p>
          <h1 className="text-[1.25rem] font-bold mt-3 mb-2 text-[#1e2433]">This page doesn’t exist</h1>
          <p className="text-[0.9rem] text-gray-500 leading-relaxed max-w-[34ch] mx-auto">
            The link may be broken, or this page drifted off the map. Head home and keep browsing apps.
          </p>
          <div className="my-8 mx-auto w-full max-w-[300px]" aria-hidden="true">
            <svg viewBox="0 0 300 220" fill="none" xmlns="http://www.w3.org/2000/svg" stroke="#1e2433" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="w-full h-auto">
              <ellipse cx="80" cy="170" rx="70" ry="20" /><ellipse cx="200" cy="167" rx="80" ry="22" />
              <ellipse cx="145" cy="169" rx="50" ry="14" /><ellipse cx="145" cy="174" rx="35" ry="8" />
              <ellipse cx="145" cy="119" rx="60" ry="19" transform="rotate(-16 145 119)" />
              <ellipse cx="142" cy="98" rx="24" ry="16" transform="rotate(-16 142 98)" />
              <ellipse cx="120" cy="116" rx="5" ry="4" /><ellipse cx="140" cy="114" rx="5" ry="4" /><ellipse cx="160" cy="116" rx="5" ry="4" />
              <path d="M155 85 L170 58 L182 64" /><circle cx="182.5" cy="59.5" r="4.5" />
              <path d="M105 125 L90 158" /><path d="M170 128 L188 155" />
              <ellipse cx="90" cy="159.5" rx="8" ry="3.5" /><ellipse cx="188" cy="155.5" rx="8" ry="3.5" />
              <ellipse cx="76" cy="80" rx="11" ry="8" /><ellipse cx="85" cy="64" rx="7" ry="6" /><ellipse cx="58" cy="68" rx="6" ry="6" />
              <path d="M40 165 V125" /><path d="M40 145 L28 135" /><path d="M40 140 L52 130" />
              <circle cx="31.5" cy="29.5" r="1.5" /><circle cx="231.5" cy="37.5" r="1.5" />
              <circle cx="256" cy="23" r="1.25" /><circle cx="201" cy="19" r="1.25" />
            </svg>
          </div>
          <a href="/" className="inline-flex items-center justify-center min-w-[180px] px-[22px] py-3 rounded-full border-2 border-[#1e2433] bg-[#f3f1ed] text-[#1e2433] text-[14px] font-semibold no-underline hover:bg-[#e8e4dc]">
            Back to NexaStore
          </a>
          <a href="mailto:help@nexapulse.pro" className="block mt-4 text-xs font-medium text-gray-500 no-underline hover:text-[#1e2433]">
            Contact support
          </a>
        </div>
      </div>
    );
  }

  return (
    <div style={{ fontFamily: "'Poppins', sans-serif", ...(dark ? { background: '#0a101c', minHeight: '100vh' } : {}) }}>
      <MobileApp {...shared} />
      <DesktopApp {...shared} />
      {showAuthModal && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          onAuth={handleAuth}
          session={session}
          initialMode={authInitialMode}
          dark={dark}
        />
      )}
      {selectedApp && (
        <>
          <div className="md:hidden">
            <AppDetailModal app={selectedApp} session={session} profile={profile} onClose={() => { setSelectedApp(null); setSelectedAppId(null); try { const url = new URL(window.location.href); url.searchParams.delete('app'); window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash); } catch {} }} onInstall={handleInstall} onOpenAuth={() => setShowAuthModal(true)} dark={dark} installState={installState} showToast={showToast} owned={isOwned(selectedApp)} />
          </div>
          <div className="hidden md:block">
            <AppDetailModal app={selectedApp} session={session} profile={profile} onClose={() => { setSelectedApp(null); setSelectedAppId(null); try { const url = new URL(window.location.href); url.searchParams.delete('app'); window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash); } catch {} }} onInstall={handleInstall} onOpenAuth={() => setShowAuthModal(true)} dark={dark} installState={installState} showToast={showToast} owned={isOwned(selectedApp)} />
          </div>
        </>
      )}
      {fatalError && (
        <div className="fixed inset-0 z-[300] bg-black/40 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-md">
            <AppErrorCard
              title="Something went wrong"
              message={fatalError.message}
              stack={fatalError.stack}
              where={fatalError.where}
              reportable
              onRetry={() => { setFatalError(null); try { window.location.reload(); } catch {} }}
              onDismiss={() => setFatalError(null)}
            />
          </div>
        </div>
      )}
      {showOnboarding && (
        <OnboardingModal
          dark={dark}
          themeMode={themeMode}
          userName={profile ? (profile.display_name || profile.email?.split('@')[0]) : ''}
          onThemeChange={(mode) => setTheme(mode)}
          onDone={(mode) => {
            if (mode) setTheme(mode);
            markOnboardingDone(profile?.id || session?.user?.id);
            setShowOnboarding(false);
          }}
        />
      )}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}


function OnboardingModal({ dark, themeMode = 'system', onThemeChange, onDone, userName }) {
  const [step, setStep] = useState(0);
  const [pick, setPick] = useState(themeMode);
  const steps = [
    {
      title: 'Welcome to NexaStore',
      body: userName
        ? `Hi ${userName} — here’s a quick tour so you know where everything lives.`
        : 'Here’s a quick tour so you know where everything lives.',
    },
    {
      title: 'Home & Discover',
      body: 'Browse featured apps, charts, and categories. Tap any app for details, screenshots, and downloads.',
    },
    {
      title: 'Library',
      body: 'Your downloads and wishlist are available under Library. Re-download apps anytime.',
    },
    {
      title: 'Profile',
      body: 'Manage your account, profile photo, display name, appearance and support.',
    },
    {
      title: 'Choose your look',
      body: 'Choose System to follow your device appearance, or select Light or Dark. You can change this later in Settings.',
      theme: true,
    },
  ];
  const s = steps[step];
  const isLast = step === steps.length - 1;

  return (
    <div className="fixed inset-0 z-[320] bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-4" style={{ fontFamily: "'Poppins', sans-serif" }}>
      <div className={`w-full max-w-md rounded-3xl shadow-2xl overflow-hidden ${dark ? 'bg-[#121a2e] border border-white/10' : 'bg-white border border-gray-200'}`}>
        <div className="px-5 pt-5 pb-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#7A263A]">Getting started · {step + 1}/{steps.length}</p>
          <h2 className={`text-[18px] font-extrabold mt-1 ${dark ? 'text-white' : 'text-gray-900'}`}>{s.title}</h2>
          <p className={`text-[13.5px] mt-2 leading-relaxed ${dark ? 'text-slate-400' : 'text-gray-500'}`}>{s.body}</p>
        </div>

        {s.theme && (
          <div className="px-5 py-3">
            <div className="rounded-2xl overflow-hidden border border-black/10 shadow-inner flex h-28">
              <button type="button" onClick={() => { setPick('system'); onThemeChange?.('system'); }}
                className={`flex-1 relative flex flex-col items-center justify-center transition-all ${pick === 'system' ? 'ring-2 ring-inset ring-[#7A263A]' : ''}`}
                style={{ background: '#eeeae7' }}>
                <div className="w-14 h-9 rounded-md bg-white border border-gray-300 shadow-sm mb-1.5 flex overflow-hidden"><span className="w-1/2 bg-white" /><span className="w-1/2 bg-[#252329]" /></div>
                <span className="text-[11px] font-bold text-gray-800">System</span>
              </button>
              <button type="button" onClick={() => { setPick('light'); onThemeChange?.('light'); }}
                className={`flex-1 relative flex flex-col items-center justify-center transition-all ${pick === 'light' ? 'ring-2 ring-inset ring-[#7A263A]' : ''}`}
                style={{ background: '#f8f9fa' }}>
                <div className="w-14 h-9 rounded-md bg-white border border-gray-200 shadow-sm mb-1.5" />
                <span className="text-[11px] font-bold text-gray-800">Light</span>
              </button>
              <button type="button" onClick={() => { setPick('dark'); onThemeChange?.('dark'); }}
                className={`flex-1 relative flex flex-col items-center justify-center transition-all ${pick === 'dark' ? 'ring-2 ring-inset ring-[#7A263A]' : ''}`}
                style={{ background: '#151d33' }}>
                <div className="w-14 h-9 rounded-md mb-1.5 border border-white/15" style={{ background: '#262044' }} />
                <span className="text-[11px] font-bold text-slate-200">Dark</span>
              </button>
            </div>
            <p className={`text-[12px] mt-2 text-center ${dark ? 'text-slate-500' : 'text-gray-400'}`}>
              System follows your device appearance automatically.
            </p>
          </div>
        )}

        {!s.theme && (
          <div className="px-5 py-3">
            <div className={`rounded-2xl p-4 text-[12.5px] leading-relaxed ${dark ? 'bg-white/5 text-slate-300' : 'bg-gray-50 text-gray-600'}`}>
              {step === 1 && 'Tip: use search on Home to jump straight to an app.'}
              {step === 2 && 'Tip: available apps can be downloaded directly from their detail page.'}
              {step === 3 && 'Tip: sign in to keep your download history and wishlist with your account.'}
              {step === 0 && 'NexaStore is a catalogue for discovering and downloading apps.'}
            </div>
          </div>
        )}

        <div className="px-5 pb-5 pt-2 flex gap-2">
          {step > 0 && (
            <button type="button" onClick={() => setStep((x) => x - 1)}
              className={`px-4 py-2.5 rounded-xl text-[13px] font-semibold ${dark ? 'bg-white/10 text-white' : 'bg-gray-100 text-gray-700'}`}>
              Back
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (!isLast) setStep((x) => x + 1);
              else {
                onThemeChange?.(pick);
                onDone?.(pick);
              }
            }}
            className="flex-1 py-2.5 rounded-xl text-[13px] font-bold text-white bg-[#7A263A]"
          >
            {isLast ? 'Start exploring' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}


export default function NexaStoreRoot() {
  return (
    <AppErrorBoundary>
      <NexaStore />
    </AppErrorBoundary>
  );
}
