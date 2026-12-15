import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Search, Download, Home, Compass, Grid, TrendingUp, Bell, Package, Heart, ChevronRight, Zap, Wrench, Code, X, Gamepad2, Play, DollarSign, Star, CheckSquare, Eye, EyeOff, LogOut, Upload, Image as ImageIcon, FileArchive, Share2, User, ArrowLeft, Trash2, ShieldCheck, AlertCircle, CheckCircle2, Loader2, Wallet, ExternalLink, Lock, BarChart3, Pencil, BookOpen, ChevronLeft, MessageCircle, LifeBuoy, MoreVertical } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';

const SUPABASE_URL = "https://mapswtriwoxlscjdakpk.supabase.co";
const REST = `${SUPABASE_URL}/rest/v1`;
const STORAGEAPI = `${SUPABASE_URL}/storage/v1`;
const AUTHAPI = `${SUPABASE_URL}/auth/v1`;
const ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1hcHN3dHJpd294bHNjamRha3BrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU2MDM4MDEsImV4cCI6MjEwMTE3OTgwMX0.jkQtVSMwjzkB9NI1txeuk-RTCrxAJX_RXEyNqcdoewY";

const THEME_KEY = 'nexastore_theme_v1';
const ONBOARD_KEY = 'nexastore_onboarded_v1';

function loadTheme() {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === 'dark' || v === 'light') return v;
  } catch {}
  return 'light';
}

function saveTheme(mode) {
  try { localStorage.setItem(THEME_KEY, mode === 'dark' ? 'dark' : 'light'); } catch {}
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

/** Soft dark surfaces — gradient navy, not pure black */
function themeTokens(dark) {
  if (dark) {
    return {
      dark: true,
      pageBg: 'bg-gradient-to-b from-[#0c1222] via-[#101828] to-[#0a101c]',
      pageBgStyle: { backgroundImage: 'radial-gradient(ellipse 80% 50% at 50% -20%, rgba(99,102,241,0.12), transparent 55%), linear-gradient(180deg, #0c1222 0%, #101828 45%, #0a101c 100%)' },
      shell: 'bg-[#101828]/90',
      text: 'text-slate-100',
      subtext: 'text-slate-400',
      card: 'bg-white/[0.06] border-white/10',
      border: 'border-white/10',
      chip: 'bg-white/10 text-slate-200',
      input: 'bg-white/5 border-white/10 text-slate-100 placeholder-slate-500',
      nav: 'bg-[#0e1526]/95 border-white/10',
      accent: 'text-emerald-400',
      btn: 'bg-emerald-600 hover:bg-emerald-500 text-white',
    };
  }
  return {
    dark: false,
    pageBg: 'bg-[#f8f9fa]',
    pageBgStyle: {},
    shell: 'bg-white',
    text: 'text-gray-900',
    subtext: 'text-gray-500',
    card: 'bg-white border-gray-100',
    border: 'border-gray-100',
    chip: 'bg-gray-100 text-gray-700',
    input: 'bg-white border-gray-200 text-gray-900 placeholder-gray-400',
    nav: 'bg-white/95 border-gray-200',
    accent: 'text-emerald-700',
    btn: 'bg-emerald-600 hover:bg-emerald-700 text-white',
  };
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

/** Turn Supabase / network errors into short user-facing text */
function humanizeAppError(err) {
  const raw = err?.message || String(err || '');
  if (/row-level security|AccessDenied|Unauthorized|403/i.test(raw)) {
    return {
      message: 'Save was blocked by database permissions (RLS). If you own this app, the store owner may need to run the developer update SQL in Supabase. You can send an error log so we can fix it.',
      reportable: true,
      stack: raw,
      where: 'developer_save',
    };
  }
  if (/Failed to fetch|NetworkError|network/i.test(raw)) {
    return { message: 'Network problem — check your connection and try again.', reportable: false, stack: raw, where: 'network' };
  }
  // Strip raw JSON blobs
  let msg = raw;
  if (msg.trim().startsWith('{')) {
    try {
      const j = JSON.parse(msg);
      msg = j.message || j.error_description || j.error || 'Something went wrong while saving.';
    } catch {
      msg = 'Something went wrong while saving.';
    }
  }
  return { message: String(msg).slice(0, 240), reportable: true, stack: raw, where: 'app' };
}

async function sbSignUp(email, password) {
  const r = await fetch(`${AUTHAPI}/signup`, {
    method: "POST",
    body: JSON.stringify({ email, password }),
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

async function sbUpdatePassword(accessToken, newPassword) {
  const r = await fetch(`${AUTHAPI}/user`, {
    method: 'PUT',
    body: JSON.stringify({ password: newPassword }),
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.error_description || err.msg || err.error || 'Could not update password');
  }
  return r.json();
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


/* ============================================
   SHARED: Logo, banners, icon maps, themes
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
  });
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

function getVisitorId() {
  try {
    let id = localStorage.getItem('nexastore_vid');
    if (!id || id === 'anon') {
      if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        id = 'v_' + crypto.randomUUID().replace(/-/g, '');
      } else {
        id = 'v_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      }
      localStorage.setItem('nexastore_vid', id);
    }
    return id;
  } catch {
    return 'anon';
  }
}

/** Attach this browser's permanent visitor id to the logged-in profile (best-effort). */
async function linkVisitorIdToProfile(profile, token) {
  if (!profile?.id || !token) return profile;
  const vid = getVisitorId();
  if (!vid || vid === 'anon') return { ...profile, browser_id: profile.browser_id || vid };
  try {
    await sbUpdate('profiles', { browser_id: vid }, { id: profile.id }, token);
    return { ...profile, browser_id: vid };
  } catch {
    return { ...profile, browser_id: profile.browser_id || vid };
  }
}

const LOCAL_VISITS_KEY = 'nexastore_visit_log_v1';

function readLocalVisits() {
  try {
    const raw = localStorage.getItem(LOCAL_VISITS_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function appendLocalVisit(entry) {
  try {
    const list = readLocalVisits();
    list.push(entry);
    // keep last 2000
    localStorage.setItem(LOCAL_VISITS_KEY, JSON.stringify(list.slice(-2000)));
  } catch {}
}

/** One recorded visit per browser session per calendar day. Always logs locally; tries Supabase too. */
async function trackStoreVisit(path = '/') {
  try {
    const day = new Date().toISOString().slice(0, 10);
    const flag = `nexastore_visit_${day}`;
    if (sessionStorage.getItem(flag)) return;
    sessionStorage.setItem(flag, '1');
    const entry = {
      path: String(path || '/').slice(0, 200),
      visitor_id: getVisitorId(),
      user_agent: typeof navigator !== 'undefined' ? String(navigator.userAgent || '').slice(0, 180) : null,
      created_at: new Date().toISOString(),
    };
    appendLocalVisit(entry);
    const res = await fetch(`${REST}/store_visits`, {
      method: 'POST',
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        path: entry.path,
        visitor_id: entry.visitor_id,
        user_agent: entry.user_agent,
      }),
    }).catch(() => null);
    if (res && !res.ok) {
      // table missing / RLS — local log still has the visit
      console.warn('[visits] remote insert failed', res.status);
    }
  } catch {}
}

function aggregateVisits(list) {
  const unique = new Set(list.map(r => r.visitor_id).filter(Boolean));
  const byDay = {};
  for (const r of list) {
    const day = (r.created_at || '').slice(0, 10) || 'unknown';
    if (!byDay[day]) byDay[day] = { day, visits: 0, visitors: new Set() };
    byDay[day].visits += 1;
    if (r.visitor_id) byDay[day].visitors.add(r.visitor_id);
  }
  const chart = Object.values(byDay)
    .map(d => ({ day: d.day, visits: d.visits, visitors: d.visitors.size }))
    .sort((a, b) => a.day.localeCompare(b.day));
  return {
    totalVisits: list.length,
    uniqueVisitors: unique.size,
    chart,
  };
}

async function fetchVisitStats(session, rangeKey = '7d') {
  const now = Date.now();
  const ranges = {
    '24h': now - 24 * 60 * 60 * 1000,
    '7d': now - 7 * 24 * 60 * 60 * 1000,
    '30d': now - 30 * 24 * 60 * 60 * 1000,
    all: 0,
  };
  const sinceMs = ranges[rangeKey] ?? ranges['7d'];
  const sinceIso = sinceMs ? new Date(sinceMs).toISOString() : null;

  let remote = [];
  let remoteOk = false;
  let remoteError = '';
  try {
    let qs = 'select=id,visitor_id,path,created_at&order=created_at.desc&limit=5000';
    if (sinceIso) qs += `&created_at=gte.${encodeURIComponent(sinceIso)}`;
    const rows = await sbSelect('store_visits', qs, session);
    remote = rows || [];
    remoteOk = true;
  } catch (e) {
    remoteError = e.message || String(e);
  }

  let local = readLocalVisits();
  if (sinceIso) {
    const t0 = new Date(sinceIso).getTime();
    local = local.filter(r => new Date(r.created_at || 0).getTime() >= t0);
  }

  // Prefer remote when available; otherwise local (this admin browser)
  const list = remoteOk && remote.length >= 0 && !remoteError ? remote : local;
  // If remote empty but local has data, merge unique by visitor_id+day
  if (remoteOk && remote.length === 0 && local.length > 0) {
    const agg = aggregateVisits(local);
    return { ...agg, ok: true, source: 'local' };
  }
  if (!remoteOk) {
    const agg = aggregateVisits(local);
    return {
      ...agg,
      ok: false,
      error: remoteError,
      source: 'local',
    };
  }
  const agg = aggregateVisits(list);
  return { ...agg, ok: true, source: 'remote' };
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
  const base = `overflow-hidden flex items-center justify-center shrink-0 bg-gradient-to-br from-violet-500 to-indigo-600 text-white font-bold ${rounded} ${className}`;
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
      src="/nexastore-icon.png"
      alt="NexaStore"
      width={size}
      height={size}
      className={`rounded-xl object-cover flex-shrink-0 ${className}`}
      style={{ width: size, height: size }}
      onError={(e) => {
        e.currentTarget.onerror = null;
        e.currentTarget.src = '/nexastorelogo.png';
      }}
    />
  );
}

function formatPrice(price) {
  const p = parseFloat(price) || 0;
  if (p <= 0) return 'Free';
  return 'Free';
}

function mergeDevProfile(profile) {
  if (!profile?.id) return profile;
  return { ...profile, display_name: profile.display_name || profile.developer_name || null, avatar_url: profile.avatar_url || getLocalAvatar(profile.id) || null };
}
async function enrichAppsWithDevelopers(apps) {
  if (!apps?.length) return apps || [];
  const ids = [...new Set(apps.map((app) => app.dev_id).filter(Boolean))];
  if (!ids.length) return apps;
  try {
    const profiles = await sbSelect('profiles', `id=in.(${ids.join(',')})&select=id,email,display_name`);
    const names = Object.fromEntries((profiles || []).map((profile) => [profile.id, profile.display_name || profile.email?.split('@')[0] || null]));
    return apps.map((app) => ({ ...app, developer_name: app.developer_name || names[app.dev_id] || null }));
  } catch { return apps; }
}
/**
 * Hero "windmill" carousel — the ONLY place ads appear in NexaStore.
 * Organic store banners + optional sponsored slides (image + link).
 * Third-party networks can later plug in via type: 'adsense' once you have a publisher id.
 */
const ADSENSE_CLIENT = 'ca-pub-5401026147718678';
/** Optional: after you create a Display ad unit in AdSense, paste the slot id here (digits only). */
const ADSENSE_SLOT = '7922429417';

function WindmillAdSense({ active, rounded }) {
  const insRef = useRef(null);
  const pushed = useRef(false);
  useEffect(() => {
    if (!active || pushed.current) return;
    // Wait a tick so the ins is in the DOM and visible
    const t = setTimeout(() => {
      try {
        if (!insRef.current) return;
        // Avoid double-fill
        if (insRef.current.getAttribute('data-adsbygoogle-status')) {
          pushed.current = true;
          return;
        }
        (window.adsbygoogle = window.adsbygoogle || []).push({});
        pushed.current = true;
      } catch (e) {
        console.warn('[AdSense]', e?.message || e);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [active]);

  return (
    <div
      className={`absolute inset-0 flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 transition-opacity duration-700 ${active ? 'opacity-100 z-[1]' : 'opacity-0 z-0 pointer-events-none'}`}
      aria-hidden={!active}
    >
      <div className="absolute top-3 left-3 z-[2]">
        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-black/55 text-white border border-white/20">
          Ad
        </span>
      </div>
      <div className="w-full h-full flex items-center justify-center px-2 py-6">
        <ins
          ref={insRef}
          className="adsbygoogle"
          style={{ display: 'block', width: '100%', minHeight: 90, maxHeight: '100%' }}
          data-ad-client={ADSENSE_CLIENT}
          data-ad-slot={ADSENSE_SLOT}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </div>
    </div>
  );
}

const HERO_SLIDES = [
  {
    id: 'discover',
    type: 'organic',
    src: '/banner-discover.png',
    alt: 'Discover apps on NexaStore',
  },
  {
    id: 'developer',
    type: 'organic',
    src: '/banner-developer.png',
    alt: 'Publish on NexaStore',
  },
  // AdSense — ONLY in the windmill. Create a Display unit in AdSense and set ADSENSE_SLOT if you have one.
  {
    id: 'adsense-windmill',
    type: 'adsense',
    alt: 'Advertisement',
    label: 'Ad',
  },
  {
    id: 'gaming',
    type: 'organic',
    src: '/banner-gaming.png',
    alt: 'Games on NexaStore',
  },
  {
    id: 'usdt',
    type: 'organic',
    src: '/banner-usdt.png',
    alt: 'Download app',
  },
];

// Legacy alias if anything still references BANNERS
const BANNERS = HERO_SLIDES.map((s) => s.src);

function BannerCarousel({ rounded = 'rounded-[28px]', maxHeight = '360px', dotBottom = 'bottom-5' }) {
  const slides = HERO_SLIDES;
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    if (slides.length < 2) return undefined;
    const t = setInterval(() => setIdx((p) => (p + 1) % slides.length), 6000);
    return () => clearInterval(t);
  }, [slides.length]);

  const go = (href) => {
    if (!href) return;
    if (href.startsWith('http')) {
      window.open(href, '_blank', 'noopener,noreferrer');
    } else {
      window.location.href = href;
    }
  };

  return (
    <div
      className={`w-full ${rounded} overflow-hidden relative bg-slate-900`}
      style={{ aspectRatio: '1774/887', maxHeight }}
      role="region"
      aria-label="NexaStore banners"
    >
      {slides.map((slide, i) => {
        const active = i === idx;
        if (slide.type === 'adsense') {
          return <WindmillAdSense key={slide.id || i} active={active} rounded={rounded} />;
        }
        const isAd = slide.type === 'ad' || slide.type === 'sponsored';
        const body = (
          <>
            <img
              src={slide.src}
              alt={slide.alt || (isAd ? 'Sponsored' : 'NexaStore banner')}
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ${active ? 'opacity-100' : 'opacity-0'}`}
              draggable={false}
            />
            {isAd && active && (
              <div className="absolute top-3 left-3 z-[2] flex items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-black/55 text-white backdrop-blur-sm border border-white/20">
                  {slide.label || 'Ad'}
                </span>
                {slide.advertiser && (
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-black/40 text-white/90 backdrop-blur-sm">
                    {slide.advertiser}
                  </span>
                )}
              </div>
            )}
          </>
        );
        if (isAd && slide.href) {
          return (
            <button
              key={slide.id || i}
              type="button"
              onClick={() => active && go(slide.href)}
              className={`absolute inset-0 w-full h-full text-left ${active ? 'z-[1] cursor-pointer' : 'z-0 pointer-events-none'}`}
              aria-hidden={!active}
              aria-label={slide.alt || 'Sponsored banner'}
            >
              {body}
            </button>
          );
        }
        return (
          <div
            key={slide.id || i}
            className={`absolute inset-0 ${active ? 'z-[1]' : 'z-0 pointer-events-none'}`}
            aria-hidden={!active}
          >
            {body}
          </div>
        );
      })}
      <div className={`absolute ${dotBottom} left-1/2 -translate-x-1/2 flex gap-1.5 z-[3]`}>
        {slides.map((slide, i) => (
          <button
            key={slide.id || i}
            type="button"
            onClick={() => setIdx(i)}
            aria-label={`Banner ${i + 1}${slide.type === 'ad' ? ' (sponsored)' : ''}`}
            className={`h-1.5 rounded-full transition-all ${i === idx ? 'bg-white w-6' : 'bg-white/45 w-1.5'}`}
          />
        ))}
      </div>
    </div>
  );
}

/* ============================================
   LOGO-DERIVED GRADIENT — ported and validated from a Python prototype.
   Reads a logo image's real colors, picks out a genuine cool+hot pair if
   both are present, or generates a well-matched partner color (via a
   color-theory lookup, not a blind hue rotation) when the logo is a single
   color family. Falls back to null (caller uses the preset palette) for
   grayscale/monochrome logos or on any load/CORS failure.
   ============================================ */
const _logoGradientCache = new Map();

function _rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h, s, l = (max + min) / 2;
  if (max === min) { h = s = 0; }
  else {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4; break;
    }
    h *= 60;
  }
  return [h, s, l];
}

function _hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  const hue2rgb = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  let r, g, b;
  if (s === 0) { r = g = b = l; }
  else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  const toHex = (x) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

const _isWarmHue = (hue) => hue < 65 || hue >= 340;

function _warmPartnerFor(coolHue) {
  if (coolHue < 150) return 14;
  if (coolHue < 210) return 28;
  if (coolHue < 270) return 42;
  return 50;
}

function _coolPartnerFor(warmHue) {
  if (warmHue >= 340 || warmHue < 20) return 200;
  if (warmHue < 45) return 215;
  return 258;
}

function extractLogoGradient(imageUrl) {
  if (!imageUrl) return Promise.resolve(null);
  if (_logoGradientCache.has(imageUrl)) return Promise.resolve(_logoGradientCache.get(imageUrl));

  const promise = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 64;
        const canvas = document.createElement('canvas');
        canvas.width = size; canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;

        let warmSin = 0, warmCos = 0, warmTotal = 0;
        let coolSin = 0, coolCos = 0, coolTotal = 0;

        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a < 200) continue;
          const [h, s, l] = _rgbToHsl(data[i], data[i + 1], data[i + 2]);
          if (l < 0.13 || l > 0.93 || s < 0.18) continue;
          const rad = (h * Math.PI) / 180;
          if (_isWarmHue(h)) {
            warmSin += s * Math.sin(rad); warmCos += s * Math.cos(rad); warmTotal += s;
          } else {
            coolSin += s * Math.sin(rad); coolCos += s * Math.cos(rad); coolTotal += s;
          }
        }

        const combined = warmTotal + coolTotal;
        const warmHue = warmTotal > 0 ? ((Math.atan2(warmSin, warmCos) * 180) / Math.PI + 360) % 360 : null;
        const coolHue = coolTotal > 0 ? ((Math.atan2(coolSin, coolCos) * 180) / Math.PI + 360) % 360 : null;

        const MIN_SHARE = 0.12;
        const hasWarm = warmHue !== null && combined > 0 && warmTotal / combined > MIN_SHARE;
        const hasCool = coolHue !== null && combined > 0 && coolTotal / combined > MIN_SHARE;

        let finalWarm, finalCool;
        if (hasWarm && hasCool) { finalWarm = warmHue; finalCool = coolHue; }
        else if (hasCool) { finalCool = coolHue; finalWarm = _warmPartnerFor(coolHue); }
        else if (hasWarm) { finalWarm = warmHue; finalCool = _coolPartnerFor(warmHue); }
        else { resolve(null); return; }

        const hot = _hslToHex(finalWarm, 0.80, 0.52);
        const cool = _hslToHex(finalCool, 0.75, 0.46);
        resolve({ cool, hot, css: `linear-gradient(135deg, ${cool} 0%, ${hot} 100%)` });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = imageUrl;
  });

  _logoGradientCache.set(imageUrl, promise);
  promise.then((r) => _logoGradientCache.set(imageUrl, r));
  return promise;
}

function useLogoGradient(logoUrl) {
  const cached = logoUrl && _logoGradientCache.get(logoUrl);
  const [gradient, setGradient] = useState(cached && !(cached instanceof Promise) ? cached : null);
  useEffect(() => {
    let cancelled = false;
    if (!logoUrl) { setGradient(null); return; }
    extractLogoGradient(logoUrl).then((r) => { if (!cancelled) setGradient(r); });
    return () => { cancelled = true; };
  }, [logoUrl]);
  return gradient;
}

const categoryIconMap = {
  Tools: Wrench, Games: Gamepad2, Entertainment: Play, Finance: DollarSign,
  Productivity: Zap, Developer: Code, Business: Package, Education: CheckSquare,
};

const cardThemes = [
  { grad: 'from-violet-400 to-purple-600', icon: 'text-violet-600', btn: 'bg-violet-700 hover:bg-violet-800' },
  { grad: 'from-blue-400 to-indigo-600', icon: 'text-indigo-600', btn: 'bg-indigo-700 hover:bg-indigo-800' },
  { grad: 'from-orange-400 to-red-500', icon: 'text-orange-600', btn: 'bg-orange-600 hover:bg-orange-700' },
  { grad: 'from-emerald-400 to-teal-600', icon: 'text-emerald-600', btn: 'bg-emerald-700 hover:bg-emerald-800' },
  { grad: 'from-pink-400 to-fuchsia-600', icon: 'text-fuchsia-600', btn: 'bg-fuchsia-700 hover:bg-fuchsia-800' },
];

const smallIconThemes = [
  'bg-gradient-to-br from-violet-400 to-purple-600',
  'bg-gradient-to-br from-orange-400 to-amber-500',
  'bg-gradient-to-br from-emerald-400 to-teal-600',
  'bg-gradient-to-br from-pink-400 to-fuchsia-600',
  'bg-gradient-to-br from-blue-400 to-indigo-600',
];

const pastelCategories = [
  { name: 'Tools', icon: Wrench, bg: 'bg-violet-100', color: 'text-violet-600' },
  { name: 'Games', icon: Gamepad2, bg: 'bg-blue-100', color: 'text-blue-600' },
  { name: 'Entertainment', icon: Play, bg: 'bg-rose-100', color: 'text-rose-500' },
  { name: 'Finance', icon: DollarSign, bg: 'bg-orange-100', color: 'text-orange-500' },
  { name: 'Productivity', icon: Zap, bg: 'bg-emerald-100', color: 'text-emerald-600' },
  { name: 'Developer', icon: Code, bg: 'bg-indigo-100', color: 'text-indigo-600' },
];


function AuthModal({ onClose, onAuth, dark = false }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [mode, setMode] = useState('auth'); // auth | forgot
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const handleForgot = async (e) => {
    e.preventDefault();
    if (!email.trim()) { setError('Enter your email first.'); return; }
    setLoading(true);
    setError('');
    setInfo('');
    try {
      await sbResetPassword(email.trim());
      setInfo('If an account exists for that email, a reset link was sent. Check inbox and spam, then sign in with your new password.');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setInfo('');
    try {
      const result = isSignUp ? await sbSignUp(email, password) : await sbSignIn(email, password);
      const session = result.session || result;
      const token = session?.access_token || result.access_token;
      if (!token) {
        if (isSignUp) {
          setInfo('Account created! If email confirmation is required, check your inbox — otherwise just sign in now.');
          setIsSignUp(false);
        } else {
          throw new Error('Sign in did not return a session. Please try again.');
        }
        return;
      }
      const sess = session.access_token ? session : { access_token: token, refresh_token: result.refresh_token, expires_in: result.expires_in };
      onAuth(sess);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/60 z-[250] flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ fontFamily: "'Inter', sans-serif" }}
      onClick={onClose}
    >
      <div
        className={`rounded-t-3xl sm:rounded-3xl p-6 w-full max-w-sm max-h-[92vh] overflow-y-auto shadow-2xl ${dark ? 'bg-[#121a2e] border border-white/10' : 'bg-white'}`}
        style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <h2 className={`text-xl font-extrabold ${dark ? 'text-white' : 'text-gray-900'}`}>{mode === 'forgot' ? 'Reset password' : (isSignUp ? 'Create account' : 'Sign in')}</h2>
          <button type="button" onClick={onClose} className={`p-2 rounded-lg ${dark ? 'hover:bg-white/10 text-slate-400' : 'hover:bg-gray-100 text-gray-500'}`}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={mode === 'forgot' ? handleForgot : handleSubmit} className="space-y-4" autoComplete="on">
          <div>
            <label className={`block text-[13px] font-semibold mb-1.5 ${dark ? "text-slate-300" : "text-gray-700"}`} htmlFor="nexastore-auth-email">Email</label>
            <input
              id="nexastore-auth-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete={isSignUp ? 'email' : 'username'}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className={`w-full px-4 py-3 border rounded-xl text-[16px] sm:text-[14px] focus:outline-none focus:ring-2 focus:ring-violet-500 ${dark ? "border-white/15 bg-white/5 text-slate-100 placeholder-slate-500" : "border-gray-200 text-gray-900 bg-white"}`}
            />
          </div>

          {mode !== 'forgot' && (
          <div>
            <label className={`block text-[13px] font-semibold mb-1.5 ${dark ? "text-slate-300" : "text-gray-700"}`} htmlFor="nexastore-auth-password">Password</label>
            <div className="relative">
              <input
                id="nexastore-auth-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className={`w-full px-4 py-3 pr-12 border rounded-xl text-[16px] sm:text-[14px] focus:outline-none focus:ring-2 focus:ring-violet-500 ${dark ? "border-white/15 bg-white/5 text-slate-100 placeholder-slate-500" : "border-gray-200 text-gray-900 bg-white"}`}
              />
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 p-1">
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
          )}

          {error && <p className="text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2 text-[13px] font-medium leading-snug">{error}</p>}
          {info && <p className="text-emerald-600 text-[13px] font-medium">{info}</p>}

          <button type="submit" disabled={loading} className="w-full bg-gradient-to-r from-blue-600 to-violet-600 text-white py-2.5 rounded-xl font-bold hover:opacity-90 transition-opacity disabled:opacity-50 text-[14px]">
            {loading ? 'Please wait…' : (mode === 'forgot' ? 'Send reset link' : (isSignUp ? 'Sign Up' : 'Sign In'))}
          </button>
        </form>

        {mode === 'auth' && (
          <>
          </>
        )}

        {mode === 'auth' && !isSignUp && (
          <button type="button" onClick={() => { setMode('forgot'); setError(''); setInfo(''); }} className="w-full mt-3 text-gray-500 hover:text-violet-600 text-[12.5px] font-semibold">
            Forgot password?
          </button>
        )}
        {mode === 'forgot' && (
          <button type="button" onClick={() => { setMode('auth'); setError(''); setInfo(''); }} className="w-full mt-3 text-gray-500 hover:text-violet-600 text-[12.5px] font-semibold">
            Back to sign in
          </button>
        )}
        {mode === 'auth' && (
          <button onClick={() => { setIsSignUp(!isSignUp); setError(''); setInfo(''); }} className="w-full mt-4 text-violet-600 hover:text-violet-700 text-[13px] font-semibold">
            {isSignUp ? 'Already have an account? Sign In' : "Don't have an account? Sign Up"}
          </button>
        )}
      </div>
    </div>
  );
}

const SUPPORT_MAILTO = 'help@nexapulse.pro'; // support inbox — shown only via mailto / contact page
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
    <div className={`rounded-2xl border shadow-lg p-4 ${bg}`} style={{ fontFamily: "'Inter', sans-serif" }}>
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
                className="px-3.5 py-2 rounded-xl text-[12.5px] font-bold text-white bg-violet-600 hover:bg-violet-700">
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


function openRealSupportEmail({ subject, body } = {}) {
  const s = encodeURIComponent(subject || 'NexaStore support');
  const b = encodeURIComponent(body || '');
  const href = `mailto:${SUPPORT_MAILTO}?subject=${s}&body=${b}`;
  // Prefer a real <a> click — more reliable than only setting location in some browsers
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

function ProfileView({ session, profile, onSignOut, onOpenAuth, onProfileUpdated, dark, onToggleTheme }) {
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarErr, setAvatarErr] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [nameBusy, setNameBusy] = useState(false);
  const [nameErr, setNameErr] = useState('');
  const avatarUrl = profile?.avatar_url || (profile?.id ? getLocalAvatar(profile.id) : null);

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
  const chip = dark ? 'bg-white/10 text-white' : 'bg-gray-100 text-gray-700';

  if (!session || !profile) {
    return (
      <div className={`${bg} max-w-2xl mx-auto px-1 py-6`}>
        <div className={`rounded-2xl border p-6 text-center ${card}`}>
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center mx-auto mb-4">
            <User size={26} className="text-white" />
          </div>
          <p className={`font-bold text-[16px] ${text} mb-1`}>Your profile</p>
          <p className={`text-[13px] ${subtext} mb-5`}>Sign in to manage your account and downloads.</p>
          <button onClick={onOpenAuth} className="bg-gradient-to-r from-blue-600 to-violet-600 text-white px-5 py-2.5 rounded-xl font-semibold text-[13.5px]">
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
          <label className={`absolute -bottom-1 -right-1 w-7 h-7 rounded-full flex items-center justify-center cursor-pointer shadow-md ${dark ? 'bg-white text-gray-800' : 'bg-violet-600 text-white'}`} title="Upload avatar">
            {avatarBusy ? <Loader2 size={12} className="animate-spin" /> : <Pencil size={12} />}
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
                    onProfileUpdated?.(mergeDevProfile({ ...profile, display_name: name, developer_name: name }));
                    setEditingName(false);
                  } catch (e) {
                    setNameErr(e.message || 'Could not save name');
                  } finally {
                    setNameBusy(false);
                  }
                }} className="px-3 py-1.5 rounded-lg text-[12px] font-bold text-white bg-violet-600 disabled:opacity-50">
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
          {isDeveloperAccount(profile) && (
            <p className={`text-[11.5px] mt-0.5 font-semibold ${dark ? 'text-violet-300' : 'text-violet-600'}`}>Developer · {publicDevName(profile)}</p>
          )}
        </div>
        {profile.is_owner && (
          <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-md bg-violet-500/15 text-violet-500">Owner</span>
        )}
      </div>

      {/* Actions */}
      <div className="space-y-2">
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
              <Eye size={18} className="text-violet-500" /> Appearance
            </span>
            <div className="flex rounded-full overflow-hidden border border-gray-200/20 text-[11px] font-bold">
              <button type="button" onClick={() => onToggleTheme('light')} className={`px-3 py-1 ${!dark ? 'bg-violet-600 text-white' : 'text-slate-400'}`}>Light</button>
              <button type="button" onClick={() => onToggleTheme('dark')} className={`px-3 py-1 ${dark ? 'bg-violet-600 text-white' : 'text-slate-400'}`}>Dark</button>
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
          <a href="mailto:help@nexapulse.pro?subject=NexaStore%20support" className="inline-flex px-4 py-2 rounded-xl bg-violet-600 text-white text-[13px] font-semibold">Email support</a>
          <button type="button" onClick={() => setShowSupport(false)} className={`ml-2 px-4 py-2 rounded-xl text-[13px] font-semibold ${dark ? 'bg-white/10 text-white' : 'bg-gray-100 text-gray-700'}`}>Close</button>
        </div>
      )}
    </div>
  );
}

function DownloadProgressBanner({ installState }) {
  if (!installState || installState.progress >= 1) return null;
  const pct = Math.round((installState.progress || 0) * 100);
  const name = installState.appName || 'App';
  return (
    <div className="fixed top-0 inset-x-0 z-[280] pointer-events-none">
      <div className="mx-auto max-w-lg pointer-events-auto m-2 rounded-2xl bg-white shadow-xl border border-gray-200 overflow-hidden" style={{ fontFamily: "'Inter', sans-serif" }}>
        <div className="px-4 py-3 flex items-center gap-3">
          <Loader2 size={18} className="animate-spin text-violet-600 flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-bold text-gray-900 truncate">Downloading {name}</p>
            <p className="text-[11px] text-gray-500">Keep this tab open — works in the background until you close the browser</p>
          </div>
          <span className="text-[13px] font-extrabold text-violet-600 tabular-nums">{pct}%</span>
        </div>
        <div className="h-1.5 bg-gray-100">
          <div className="h-full bg-gradient-to-r from-violet-500 to-emerald-500 transition-all duration-300" style={{ width: `${pct}%` }} />
        </div>
      </div>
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
            ? 'bg-emerald-600 text-white shadow-lg'
            : 'bg-gray-900 text-white shadow-lg';
        return (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-2xl px-4 py-3 flex items-start gap-2.5 text-[13.5px] font-medium ${shell}`}
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            {isErr && <AlertCircle size={18} className="flex-shrink-0 mt-0.5 text-amber-500" />}
            {isOk && <CheckCircle2 size={18} className="flex-shrink-0 mt-0.5" />}
            <div className="flex-1 min-w-0">
              <span className="leading-snug block">{t.message}</span>
              {(t.reportable || t.type === 'fatal') && (
                <button
                  type="button"
                  className="mt-2 text-[12px] font-bold text-violet-600 hover:text-violet-700"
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

function ConfirmModal({ title, message, confirmLabel = 'Confirm', danger, onConfirm, onCancel, dark }) {
  const bg = dark ? 'bg-[#12172f]' : 'bg-white';
  const text = dark ? 'text-white' : 'text-gray-900';
  const subtext = dark ? 'text-slate-400' : 'text-gray-500';
  return (
    <div className="fixed inset-0 bg-black/50 z-[150] flex items-center justify-center p-4" style={{ fontFamily: "'Inter', sans-serif" }}>
      <div className={`${bg} rounded-2xl p-5 w-full max-w-sm`}>
        <p className={`font-bold text-[15px] ${text} mb-1.5`}>{title}</p>
        <p className={`text-[13px] ${subtext} mb-5`}>{message}</p>
        <div className="flex gap-2.5">
          <button onClick={onCancel} className={`flex-1 py-2.5 rounded-xl font-semibold text-[13.5px] ${dark ? 'bg-white/10 text-white hover:bg-white/15' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'} transition-colors`}>
            Cancel
          </button>
          <button onClick={onConfirm} className={`flex-1 py-2.5 rounded-xl font-semibold text-[13.5px] text-white transition-colors ${danger ? 'bg-red-600 hover:bg-red-700' : 'bg-violet-600 hover:bg-violet-700'}`}>
            {confirmLabel}
          </button>
        </div>
      </div>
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
          const profs = await sbSelect('profiles', `id=eq.${app.dev_id}&select=email,display_name`).catch(() => []);
          if (!cancelled && profs?.[0]) {
            const nm = profs[0].display_name || (profs[0].email ? profs[0].email.split('@')[0] : '');
            if (nm) setDevName(nm);
            else {
              const local = getLocalDevProfile(app.dev_id);
              if (local?.developer_name) setDevName(local.developer_name);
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
    <div className={`fixed inset-0 z-50 overflow-auto ${bg}`} style={{ fontFamily: "'Inter', sans-serif" }}>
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
              <div className={`w-full h-full bg-gradient-to-br ${theme.grad} flex items-center justify-center`}>
                <Icon size={36} className="text-white" strokeWidth={2} />
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0 pt-1">
            <h1 className={`text-2xl font-extrabold ${text} leading-tight mb-1`}>{app.name}</h1>
            {devName && <p className="text-violet-500 font-semibold text-[13.5px] mb-1">{devName}</p>}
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
              <p className={`font-bold text-[15px] ${(parseFloat(app.price) || 0) > 0 ? 'text-emerald-500' : text}`}>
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
                ? 'bg-gradient-to-r from-emerald-500 to-teal-600'
                : 'bg-gradient-to-r from-blue-600 to-violet-600'
            }`}>
            {isInstalling && <div className="absolute inset-y-0 left-0 bg-white/20 transition-all duration-150" style={{ width: `${installPct}%` }} />}
            <span className="relative flex items-center gap-2">
              {isInstalling
                ? <><Loader2 size={16} className="animate-spin" /> {installPct}%</>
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
                    <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${(distribution[idx] / maxDist) * 100}%` }} />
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
              <button onClick={handleSubmitReview} disabled={submittingReview} className="bg-gradient-to-r from-blue-600 to-violet-600 text-white px-4 py-2 rounded-xl font-semibold text-[13px] disabled:opacity-50">
                {submittingReview ? (myExistingReview ? 'Saving…' : 'Posting…') : (myExistingReview ? 'Save changes' : 'Post review')}
              </button>
            </div>
          )}
          {!session && (
            <button onClick={onOpenAuth} className="text-[13px] font-semibold text-violet-500 mb-5">Sign in to leave a review</button>
          )}
          {myExistingReview && (
            <p className={`text-[12.5px] ${subtext} mb-5`}>You've already reviewed this app.</p>
          )}

          <div className="space-y-4">
            {!loadingDetail && reviews.length === 0 && <p className={`text-[13px] ${subtext}`}>No reviews yet — be the first!</p>}
            {reviews.map((r) => (
              <div key={r.id} className={`pb-4 border-b ${border}`}>
                <div className="flex items-center gap-2.5 mb-1.5">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-400 to-indigo-500 flex items-center justify-center flex-shrink-0">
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
    ? <><Loader2 size={12} className="animate-spin" /> {pct}%</>
    : unlocked
      ? 'Install'
      : <><Lock size={11} /> {price.toFixed(2)}</>;

  return (
    <div className="nexa-app-card flex flex-col items-stretch group">
      <button type="button" onClick={() => onOpen(app)} className="text-left flex flex-col items-stretch">
        {/* Square logo — Play Store style */}
        <div className={`w-full aspect-square max-w-[120px] mx-auto rounded-[22%] overflow-hidden shadow-sm bg-gradient-to-br ${fallbackTheme.grad} flex items-center justify-center`}>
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
              <span className={`ml-1 font-semibold ${dark ? 'text-emerald-400' : 'text-emerald-600'}`}>Free</span>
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
        {installing && <div className="absolute inset-y-0 left-0 bg-violet-500/30 transition-all duration-150" style={{ width: `${pct}%` }} />}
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
  const map = { myapps:{icon:Package,title:'Nothing here yet',body:'Your app library will appear here.'}, installed:{icon:CheckSquare,title:'Nothing installed yet',body:'Apps you install from NexaStore will appear here.'}, downloads:{icon:Download,title:'No downloads yet',body:'Your download history will show up here.'}, wishlist:{icon:Heart,title:'Your wishlist is empty',body:'Save apps you want to try later.'}, library:{icon:Package,title:'Nothing here yet',body:''} };
  const copy=map[view]||map.library, Icon=copy.icon;
  return <div className="flex flex-col items-center justify-center py-16 px-4 text-center"><div className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-4 ${dark?'bg-white/10':'bg-gray-100'}`}><Icon size={28} className={dark?'text-slate-400':'text-gray-400'} strokeWidth={2}/></div><p className={`font-bold mb-1 ${dark?'text-white':'text-gray-900'}`}>{copy.title}</p><p className={`text-[13px] max-w-xs ${dark?'text-slate-400':'text-gray-400'}`}>{copy.body}</p>{!session&&<button onClick={onOpenAuth} className="mt-5 bg-gradient-to-r from-blue-600 to-violet-600 text-white px-5 py-2.5 rounded-xl font-semibold text-[13.5px]">Sign in</button>}</div>;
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
    { id: 'myapps', label: 'My Apps', icon: Gamepad2 },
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
            className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl transition-all ${view === id ? 'bg-gradient-to-r from-blue-500 to-violet-600 text-white font-semibold shadow-[0_4px_14px_rgba(99,102,241,0.35)]' : 'text-gray-600 hover:bg-gray-50 font-medium'}`}>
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
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl transition-all text-[15px] ${view === id ? 'bg-gradient-to-r from-blue-500 to-violet-600 text-white font-semibold shadow-[0_4px_14px_rgba(99,102,241,0.35)]' : 'text-gray-600 hover:bg-gray-50 font-medium'}`}>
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

function DesktopApp({
  view, setView, session, profile, filteredApps, search, setSearch, loading, handleInstall, categories, onOpenAuth, onSignOut, onOpenApp, installState, isOwned, onProfileUpdated, dark = false, setTheme }) {
  const hx = dark ? 'text-slate-100' : 'text-gray-900';
  const sx = dark ? 'text-slate-400' : 'text-gray-500';
  const pageBg = dark
    ? { backgroundImage: 'radial-gradient(ellipse 80% 40% at 50% -15%, rgba(99,102,241,0.12), transparent 50%), linear-gradient(180deg, #0c1222 0%, #101828 50%, #0a101c 100%)' }
    : { background: '#f8f9fa' };
  const shell = dark ? 'bg-[#0e1526]/95 border-white/10' : 'bg-white border-gray-200';
  const cardx = dark ? 'bg-white/[0.06] border border-white/10' : 'bg-white border border-gray-100';
  const [downloadApps, setDownloadApps] = useState(() => resolveDownloadApps(filteredApps));
  useEffect(() => {
    setDownloadApps(resolveDownloadApps(filteredApps));
  }, [filteredApps, view, installState?.status]);

  /* theme from props */ ;
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [wishlistApps, setWishlistApps] = useState([]);
  const [wishlistLoading, setWishlistLoading] = useState(false);
  const libraryViews = ['myapps', 'installed', 'downloads', 'wishlist'];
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
    <div className={`nexa-storefront nexastore-desktop hidden md:flex min-h-screen w-full ${dark ? "text-slate-100" : "text-gray-900"}`} style={pageBg}>
      <DesktopSidebar view={view} setView={setView} />
      <main className="flex-1 flex flex-col min-w-0">
        <header className={`nexa-store-header sticky top-0 z-20 border-b ${dark ? "bg-[#0e1526]/95 border-white/10" : "bg-white border-gray-100"}`}>
          <div className="px-8 py-4 flex items-center gap-6">
            <div className="flex-1 max-w-2xl">
              <div className="relative">
                <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search for apps, games, tools and more..."
                  className="w-full bg-gray-100 pl-5 pr-11 py-3 rounded-full text-[14px] placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-400 text-gray-800" />
                <Search size={18} strokeWidth={2.3} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400" />
              </div>
            </div>
            <div className="flex items-center gap-4">
              <button className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors">
                <Download size={20} strokeWidth={2.1} />
              </button>
              <button className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors">
                <Bell size={20} strokeWidth={2.1} />
              </button>
              {session && profile ? (
                <div className="relative">
                  <button onClick={() => setShowProfileMenu(v => !v)} className="rounded-full focus:outline-none">
                    <UserAvatar profile={profile} size={36} />
                  </button>
                  {showProfileMenu && (
                    <div className={`absolute right-0 mt-2 w-56 rounded-2xl shadow-lg p-3 z-30 border ${dark ? "bg-[#151d33] border-white/10" : "bg-white border-gray-100"}`}>
                      <p className="text-[13px] text-gray-500 px-2 pb-2 truncate">{profile.email}</p>
                      <button onClick={() => { setView('profile'); setShowProfileMenu(false); }} className="w-full text-left px-2 py-2 rounded-lg hover:bg-gray-50 text-[13.5px] font-semibold text-gray-800 flex items-center gap-2">
                        <User size={15} /> Profile
                      </button>
                      <button onClick={() => { onSignOut(); setShowProfileMenu(false); }} className="w-full text-left px-2 py-2 rounded-lg hover:bg-gray-50 text-[13.5px] font-semibold text-red-600 flex items-center gap-2">
                        <LogOut size={15} /> Sign out
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <button onClick={onOpenAuth} className="bg-gradient-to-r from-blue-600 to-violet-600 text-white px-5 py-2.5 rounded-xl font-semibold hover:opacity-90 transition-opacity text-[13.5px]">
                  Sign in
                </button>
              )}
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-auto flex">
          <div className="nexa-store-content flex-1 px-8 py-6">
            {view === 'home' && (
              <>
                <div className="mb-9">
                  <BannerCarousel />
                </div>

                <div className="mb-10">
                  <div className="flex items-center justify-between mb-5">
                    <h2 className={`text-[19px] font-extrabold ${hx}`}>Recommended for You</h2>
                    <button onClick={() => setView('discover')} className="text-blue-600 font-semibold hover:text-blue-700 text-[13.5px]">View all</button>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-3 gap-y-5">
                    {filteredApps.slice(0, 5).map((app, i) => (
                      <AppCard key={app.id} app={app} index={i} onOpen={onOpenApp} onInstall={handleInstall} installState={installState} owned={isOwned?.(app)} dark={dark} />
                    ))}
                  </div>
                </div>

                <div className="mb-10">
                  <h2 className={`text-[19px] font-extrabold ${hx} mb-5`}>Top Categories</h2>
                  <div className="grid grid-cols-3 md:grid-cols-6 gap-4">
                    {categories.map(({ name, icon: Icon, count, bg, color }) => (
                      <button key={name} onClick={() => { setSelectedCategory(name); setView('categories'); }} className="flex flex-col items-center gap-2.5 py-4 rounded-2xl hover:bg-gray-50 transition-colors">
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
                </div>

                <div>
                  <div className="flex items-center justify-between mb-5">
                    <h2 className={`text-[19px] font-extrabold ${hx}`}>New &amp; Updated</h2>
                    <button onClick={() => setView('updates')} className="text-blue-600 font-semibold hover:text-blue-700 text-[13.5px]">View all</button>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-3 gap-y-5">
                    {filteredApps.slice(5, 10).map((app, i) => (
                      <AppCard key={app.id} app={app} index={i + 2} onOpen={onOpenApp} onInstall={handleInstall} installState={installState} owned={isOwned?.(app)} dark={dark} />
                    ))}
                  </div>
                </div>
              </>
            )}

            {(view === 'discover' || view === 'charts') && (
              <div>
                <h2 className={`text-[19px] font-extrabold ${hx} mb-5`}>{viewTitles[view]}</h2>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-3 gap-y-5">
                  {filteredApps.map((app, i) => (
                    <AppCard key={app.id} app={app} index={i} onOpen={onOpenApp} onInstall={handleInstall} installState={installState} owned={isOwned?.(app)} dark={dark} />
                  ))}
                </div>
              </div>
            )}

            {view === 'categories' && (
              <div>
                <h2 className={`text-[19px] font-extrabold ${hx} mb-5`}>Categories</h2>
                <div className="grid grid-cols-3 md:grid-cols-6 gap-4 mb-9">
                  {categories.map(({ name, icon: Icon, count, bg, color }) => (
                    <button key={name} onClick={() => setSelectedCategory(selectedCategory === name ? null : name)}
                      className={`flex flex-col items-center gap-2.5 py-4 rounded-2xl transition-colors ${selectedCategory === name ? 'bg-violet-50 ring-2 ring-violet-400' : 'hover:bg-gray-50'}`}>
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
                />
              </div>
            )}

            {libraryViews.includes(view) && (
              <div>
                <h2 className={`text-[19px] font-extrabold ${hx} mb-5 capitalize`}>{view === 'myapps' ? 'My Apps' : view}</h2>
                {view === 'wishlist' && wishlistLoading && (
                  <p className="text-center py-16 text-gray-400 text-sm">Loading your wishlist…</p>
                )}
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
                {(view === 'myapps' || view === 'installed') && (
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

            {loading && view !== 'categories' && view !== 'profile' && <p className="text-center py-16 text-gray-400 text-sm">Loading apps…</p>}
            {!loading && filteredApps.length === 0 && !libraryViews.includes(view) && view !== 'profile' && <p className="text-center py-16 text-gray-400 text-sm">No apps found</p>}
          </div>

          <DesktopRightSidebar topApps={filteredApps} latestApps={filteredApps} onOpenApp={onOpenApp}  />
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
  const libraryDetailViews = ['myapps', 'installed', 'downloads', 'wishlist'];
  const activeTab = libraryDetailViews.includes(view) ? 'library' : view;
  return (
    <nav className={`nexa-mobile-nav fixed bottom-0 inset-x-0 z-30 md:hidden backdrop-blur-md border-t ${dark ? "bg-[#0e1526]/95 border-white/10" : "bg-white/95 border-gray-200"}`}>
      <div className="flex items-stretch max-w-lg mx-auto">
        {tabs.map(({ id, label, icon: Icon }) => {
          const on = activeTab === id;
          return (
            <button key={id} type="button" onClick={() => setView(id)}
              className="flex-1 py-2.5 flex flex-col items-center gap-0.5 relative">
              {on && <span className="absolute top-0 left-1/2 -translate-x-1/2 w-10 h-0.5 rounded-full bg-emerald-600" />}
              <Icon size={22} strokeWidth={on ? 2.4 : 2} className={on ? 'text-emerald-500' : (dark ? 'text-slate-500' : 'text-gray-500')} />
              <span className={`text-[10px] font-semibold ${on ? 'text-emerald-700' : 'text-gray-500'}`}>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function MobileApp({
  view, setView, session, profile, filteredApps, search, setSearch, loading, handleInstall, categories, onOpenAuth, onSignOut, onOpenApp, installState, isOwned, onProfileUpdated, dark = false, setTheme }) {
  const hx = dark ? 'text-slate-100' : 'text-gray-900';
  const sx = dark ? 'text-slate-400' : 'text-gray-500';
  const cardx = dark ? 'bg-white/[0.07] border border-white/10' : 'bg-white';
  const chipx = dark ? 'bg-white/10 text-slate-200' : 'bg-white';
  const [chartTab, setChartTab] = useState('Apps');
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [wishlistApps, setWishlistApps] = useState([]);
  const [wishlistLoading, setWishlistLoading] = useState(false);
  const [downloadApps, setDownloadApps] = useState(() => resolveDownloadApps(filteredApps));
  const libraryDetailViews = ['myapps', 'installed', 'downloads', 'wishlist'];
  const libraryMenu = [
    { id: 'myapps', label: 'My Apps', icon: Gamepad2 },
    { id: 'installed', label: 'Installed', icon: CheckSquare },
    { id: 'downloads', label: 'Downloads', icon: Download },
    { id: 'wishlist', label: 'Wishlist', icon: Heart },
  ];

  const avatarSrc = profile?.avatar_url || (profile?.id ? getLocalAvatar(profile.id) : null);
  const displayName = profile
    ? (publicDevName(profile) || profile.display_name || profile.email?.split('@')[0] || 'User')
    : '';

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
    <div className={`nexa-storefront nexastore-mobile md:hidden min-h-screen w-full pb-24 ${dark ? "text-slate-100" : "text-gray-900"}`} style={dark ? { backgroundImage: "radial-gradient(ellipse 90% 40% at 50% -10%, rgba(99,102,241,0.14), transparent 50%), linear-gradient(180deg, #0c1222 0%, #101828 40%, #0a101c 100%)" } : { background: "#f8f9fa" }}>
      {view !== 'profile' && (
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
            <button type="button" onClick={() => setView('updates')} className={`p-1 shrink-0 ${sx}`} aria-label="Updates">
              <Bell size={20} />
            </button>
            {session && profile ? (
              <button type="button" onClick={() => setView('profile')} className="rounded-full shrink-0 focus:outline-none">
                <UserAvatar profile={profile} size={32} className="bg-gradient-to-br from-emerald-500 to-teal-600" />
              </button>
            ) : (
              <button type="button" onClick={onOpenAuth} className="text-[12px] font-bold text-emerald-700 px-2.5 py-1 rounded-full bg-emerald-50 shrink-0">
                Sign in
              </button>
            )}
          </div>
        </div>
      )}

{view === 'home' && (
        <>
          <div className="px-4 mb-7">
            <BannerCarousel rounded="rounded-2xl" maxHeight="220px" dotBottom="bottom-3" />
          </div>

          <div className="px-4 mb-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className={`text-[16px] font-extrabold ${hx}`}>Recommended for You</h2>
              <button onClick={() => setView('charts')} className="text-emerald-700 text-[12.5px] font-semibold">See all</button>
            </div>
            <div className="grid grid-cols-3 gap-x-3 gap-y-5">
              {filteredApps.slice(0, 4).map((app, i) => (
                <AppCard key={app.id} app={app} index={i} onOpen={onOpenApp} onInstall={handleInstall} installState={installState} owned={isOwned?.(app)} dark={dark} />
              ))}
            </div>
          </div>

          <div className="px-4 mb-7">
            <div className="flex items-center justify-between mb-3">
              <h2 className={`text-[16px] font-extrabold ${hx}`}>Top Categories</h2>
              <button onClick={() => setView('categories')} className="text-emerald-700 text-[12.5px] font-semibold">See all</button>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {categories.map((cat) => (
                <button key={cat.name} onClick={() => { setSelectedCategory(cat.name); setView('categories'); }}>
                  <MobileCategoryChip {...cat} dark={dark} />
                </button>
              ))}
            </div>
          </div>


          <div className="px-4 mb-8">
            <div className="flex items-center justify-between mb-3">
              <h2 className={`text-[16px] font-extrabold ${hx}`}>Top Charts</h2>
              <button onClick={() => setView('charts')} className="text-emerald-700 text-[12.5px] font-semibold">See all</button>
            </div>
            <div className={`rounded-full p-1 flex mb-4 w-fit ${chipx}`}>
              {['Apps', 'Games', 'Tools'].map(tab => (
                <button key={tab} onClick={() => setChartTab(tab)}
                  className={`px-4 py-1.5 rounded-full text-[12.5px] font-semibold transition-colors ${chartTab === tab ? 'bg-gradient-to-r from-violet-500 to-indigo-600 text-white' : sx}`}>
                  {tab}
                </button>
              ))}
            </div>
            <div className="space-y-3">
              {filteredApps.slice(0, 5).map((app, i) => {
                return (
                  <div key={app.id} onClick={() => onOpenApp(app)} className="w-full flex items-center gap-3 text-left cursor-pointer">
                    <span className={`text-[13px] font-bold ${sx} w-4`}>{i + 1}</span>
                    <SmallAppBadge app={app} size="w-10 h-10" themeClass={smallIconThemes[i % smallIconThemes.length]} />
                    <div className="flex-1 min-w-0">
                      <p className={`font-bold text-[13.5px] ${hx} truncate leading-tight`}>{app.name}</p>
                      <p className={`text-[11.5px] ${sx} truncate`}>{app.category}</p>
                    </div>
                    {app.rating ? (
                      <span className="text-yellow-400 text-[12.5px] font-semibold flex items-center gap-1">
                        <Star size={12} className="fill-yellow-400" /> {app.rating}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {view === 'categories' && (
        <div className="px-4 mb-8">
          <h2 className={`text-[16px] font-extrabold ${hx} mb-4`}>Categories</h2>
          <div className="grid grid-cols-3 gap-1 mb-6">
            {categories.map((cat) => (
              <button key={cat.name} onClick={() => setSelectedCategory(selectedCategory === cat.name ? null : cat.name)}
                className={`rounded-2xl ${selectedCategory === cat.name ? 'bg-gray-100 ring-1 ring-violet-400' : ''}`}>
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

      {view === 'charts' && (
        <div className="px-4 mb-8">
          <h2 className={`text-[16px] font-extrabold ${hx} mb-4`}>Top Charts</h2>
          <div className="space-y-3">
            {filteredApps.map((app, i) => {
              return (
                <div key={app.id} onClick={() => onOpenApp(app)} className="w-full flex items-center gap-3 text-left cursor-pointer">
                  <span className={`text-[13px] font-bold ${sx} w-4`}>{i + 1}</span>
                  <SmallAppBadge app={app} size="w-10 h-10" themeClass={smallIconThemes[i % smallIconThemes.length]} />
                  <div className="flex-1 min-w-0">
                    <p className={`font-bold text-[13.5px] ${hx} truncate leading-tight`}>{app.name}</p>
                    <p className={`text-[11.5px] ${sx} truncate`}>{app.category}</p>
                  </div>
                  {app.rating ? (
                    <span className="text-yellow-400 text-[12.5px] font-semibold flex items-center gap-1">
                      <Star size={12} className="fill-yellow-400" /> {app.rating}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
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
                  <button onClick={(e) => e.stopPropagation()} className="text-emerald-700 font-bold text-[12.5px]">Update</button>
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
                  <Icon size={19} strokeWidth={2.1} className="text-emerald-700" />
                  {label}
                </span>
                <ChevronRight size={17} className={sx} />
              </button>
            ))}

          </div>
        </div>
      )}

      
      {view === 'profile' && (
        <div className="mb-8">
          <div className={`relative px-4 pt-3 pb-6 border-b ${dark ? "bg-white/[0.04] border-white/10" : "bg-white border-gray-100"}`}>
            <div className="flex items-center justify-between h-10">
              <span className={`text-[15px] font-bold ${hx}`}>Profile</span>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowProfileMenu((v) => !v)}
                  className="w-10 h-10 rounded-full flex items-center justify-center text-gray-700 hover:bg-gray-100"
                  aria-label="Profile menu"
                >
                  <MoreVertical size={22} />
                </button>
                {showProfileMenu && (
                  <div className={`absolute right-0 mt-1 w-56 rounded-2xl shadow-xl p-2 border z-40 ${dark ? "bg-[#151d33] border-white/10" : "bg-white border-gray-100"}`}>
                    {session && profile ? (
                      <>
                        <p className="text-[11px] text-gray-500 px-2 py-1.5 truncate">{profile.email}</p>
                        <button type="button" onClick={() => { onSignOut(); setShowProfileMenu(false); }}
                          className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-red-50 text-[13px] font-semibold text-red-600 flex items-center gap-2">
                          <LogOut size={15} /> Sign out
                        </button>
                      </>
                    ) : (
                      <button type="button" onClick={() => { onOpenAuth(); setShowProfileMenu(false); }}
                        className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-gray-50 text-[13px] font-semibold text-emerald-700">
                        Sign in
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
            <div className="flex flex-col items-center mt-2">
              {session && profile ? (
                <div className="shadow-lg ring-4 ring-white rounded-full">
                  <UserAvatar profile={profile} size={112} className="bg-gradient-to-br from-emerald-500 to-teal-600 text-3xl" />
                </div>
              ) : (
                <div className="w-28 h-28 rounded-full overflow-hidden shadow-lg ring-4 ring-white bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white">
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
                  className="mt-3 px-5 py-2 rounded-full bg-emerald-600 text-white text-[13px] font-bold">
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
            />
          </div>
        </div>
      )}

{libraryDetailViews.includes(view) && view !== 'profile' && (
        <div className="px-4 mb-8">
          <button onClick={() => setView('library')} className="text-emerald-700 text-[12.5px] font-semibold mb-3 flex items-center gap-1">
            <ChevronRight size={14} strokeWidth={2.5} className="rotate-180" /> Library
          </button>
          {view === 'wishlist' && wishlistLoading && (
            <p className="text-center py-10 text-gray-500 text-sm">Loading your wishlist…</p>
          )}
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
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 flex-shrink-0" />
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
                      className="px-3 py-2 rounded-xl text-[12px] font-bold text-white bg-emerald-600 flex-shrink-0"
                    >
                      {installState?.appId === app.id ? `${Math.round((installState.progress || 0) * 100)}%` : 'Get again'}
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
          {(view === 'myapps' || view === 'installed') && (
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

      {loading && view === 'home' && <p className="text-center py-10 text-gray-500 text-sm">Loading apps…</p>}
      {!loading && filteredApps.length === 0 && !libraryDetailViews.includes(view) && view !== 'library' && view !== 'profile' && <p className="text-center py-10 text-gray-500 text-sm">No apps found</p>}

      <div className="h-20" />
      <MobileBottomNav view={view} setView={setView} dark={dark} />
    </div>
  );
}



/* ============================================
   MAIN
   ============================================ */

/** Full affiliate portal at /affiliates — signup + promoter dashboard (admin stays in main store). */
function NexaStore() {
  const [view, setView] = useState('home');
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [allApps, setAllApps] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [selectedApp, setSelectedApp] = useState(null);

  // SEO deep link: /?app=<id> opens that app; static /app/<slug>/ pages link here
  useEffect(() => {
    try {
      const id = new URLSearchParams(window.location.search).get('app');
      if (!id || !allApps?.length) return;
      const found = allApps.find(a => String(a.id) === String(id));
      if (found) setSelectedApp(found);
    } catch {}
  }, [allApps]);

  useEffect(() => {
    trackStoreVisit(typeof window !== 'undefined' ? window.location.pathname + window.location.search : '/');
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
  const [theme, setTheme] = useState(() => loadTheme());
  const dark = theme === 'dark';
  const [showOnboarding, setShowOnboarding] = useState(false);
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

  // Restore session + load approved apps
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const sess = await restoreSession();
        if (cancelled) return;
        if (sess?.access_token) {
          setSession(sess.access_token);
          try {
            const user = await sbGetProfile(sess.access_token);
            if (user) {
              const profiles = await sbSelect('profiles', `id=eq.${user.id}`, sess.access_token).catch(() => []);
              let prof = mergeDevProfile(profiles?.[0] || { id: user.id, email: user.email, is_owner: false });
              if (typeof linkVisitorIdToProfile === 'function') {
                prof = await linkVisitorIdToProfile(prof, sess.access_token);
              }
              if (!cancelled) {
                setProfile(prof);
                if (user?.id && !hasCompletedOnboarding(user.id)) {
                  setShowOnboarding(true);
                }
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
    saveTheme(theme);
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
  const isOwned = () => true;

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

  const handleAuth = (sessionOrToken) => {
    const session = typeof sessionOrToken === 'string'
      ? { access_token: sessionOrToken }
      : sessionOrToken;
    const token = session.access_token;
    if (!token) {
      showToast('Sign in failed — no session. Try again.', 'error');
      return;
    }
    saveAuthSession(session);
    setSession(token);
    setShowAuthModal(false);
    sbGetProfile(token).then(async (user) => {
      if (user) {
        try {
          const profiles = await sbSelect('profiles', `id=eq.${user.id}`, token);
          let prof = mergeDevProfile(profiles?.[0] || { id: user.id, email: user.email, is_owner: false });
          prof = await linkVisitorIdToProfile(prof, token);
          setProfile(prof);
          showToast(`Signed in as ${prof.email || user.email}`, 'success');
        } catch (e) {
          let prof = mergeDevProfile({ id: user.id, email: user.email, is_owner: false });
          prof = await linkVisitorIdToProfile(prof, token);
          setProfile(prof);
          showToast(`Signed in as ${user.email || 'user'}`, 'success');
          if (!hasCompletedOnboarding(user.id)) setShowOnboarding(true);
        }
      }
    }).catch((e) => showToast(e.message || 'Could not load profile', 'error'));
  };

  const handleSignOut = () => {
    clearAuthSession();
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
    view, setView, session, profile, filteredApps, search, setSearch, loading, handleInstall, dark, theme, setTheme,
    categories, onOpenAuth: () => setShowAuthModal(true), onSignOut: handleSignOut,
    onOpenApp: (app) => setSelectedApp(app), installState, showToast, isOwned, onProfileUpdated: setProfile,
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
      <div className="min-h-screen flex flex-col items-center justify-center px-5 py-12" style={{ background: '#faf8f5', color: '#1e2433', fontFamily: "'Inter', system-ui, sans-serif" }}>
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
    <div style={{ fontFamily: "'Inter', sans-serif", ...(dark ? { background: '#0a101c', minHeight: '100vh' } : {}) }}>
      <MobileApp {...shared} />
      <DesktopApp {...shared} />
      {showAuthModal && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          onAuth={handleAuth}
          dark={dark}
        />
      )}
      {selectedApp && (
        <>
          <div className="md:hidden">
            <AppDetailModal app={selectedApp} session={session} profile={profile} onClose={() => setSelectedApp(null)} onInstall={handleInstall} onOpenAuth={() => setShowAuthModal(true)} dark={dark} installState={installState} showToast={showToast} owned={isOwned(selectedApp)} />
          </div>
          <div className="hidden md:block">
            <AppDetailModal app={selectedApp} session={session} profile={profile} onClose={() => setSelectedApp(null)} onInstall={handleInstall} onOpenAuth={() => setShowAuthModal(true)} dark={dark} installState={installState} showToast={showToast} owned={isOwned(selectedApp)} />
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


function OnboardingModal({ dark, onThemeChange, onDone, userName }) {
  const [step, setStep] = useState(0);
  const [pick, setPick] = useState(dark ? 'dark' : 'light');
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
      body: 'Pick light or dark. You can change this later from Profile.',
      theme: true,
    },
  ];
  const s = steps[step];
  const isLast = step === steps.length - 1;

  return (
    <div className="fixed inset-0 z-[320] bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-4" style={{ fontFamily: "'Inter', sans-serif" }}>
      <div className={`w-full max-w-md rounded-3xl shadow-2xl overflow-hidden ${dark ? 'bg-[#121a2e] border border-white/10' : 'bg-white border border-gray-200'}`}>
        <div className="px-5 pt-5 pb-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-violet-500">Getting started · {step + 1}/{steps.length}</p>
          <h2 className={`text-[18px] font-extrabold mt-1 ${dark ? 'text-white' : 'text-gray-900'}`}>{s.title}</h2>
          <p className={`text-[13.5px] mt-2 leading-relaxed ${dark ? 'text-slate-400' : 'text-gray-500'}`}>{s.body}</p>
        </div>

        {s.theme && (
          <div className="px-5 py-3">
            <div className="rounded-2xl overflow-hidden border border-black/10 shadow-inner flex h-28">
              <button type="button" onClick={() => { setPick('light'); onThemeChange?.('light'); }}
                className={`flex-1 relative flex flex-col items-center justify-center transition-all ${pick === 'light' ? 'ring-2 ring-inset ring-violet-500' : ''}`}
                style={{ background: '#f8f9fa' }}>
                <div className="w-14 h-9 rounded-md bg-white border border-gray-200 shadow-sm mb-1.5" />
                <span className="text-[11px] font-bold text-gray-800">Light</span>
              </button>
              <button type="button" onClick={() => { setPick('dark'); onThemeChange?.('dark'); }}
                className={`flex-1 relative flex flex-col items-center justify-center transition-all ${pick === 'dark' ? 'ring-2 ring-inset ring-violet-400' : ''}`}
                style={{ backgroundImage: 'linear-gradient(180deg, #0c1222 0%, #151d33 100%)' }}>
                <div className="w-14 h-9 rounded-md mb-1.5 border border-white/15"
                  style={{ backgroundImage: 'linear-gradient(135deg, rgba(99,102,241,0.25), rgba(16,24,40,0.9))' }} />
                <span className="text-[11px] font-bold text-slate-200">Dark</span>
              </button>
            </div>
            <p className={`text-[12px] mt-2 text-center ${dark ? 'text-slate-500' : 'text-gray-400'}`}>
              Dark uses soft navy gradients — not flat black.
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
            className="flex-1 py-2.5 rounded-xl text-[13px] font-bold text-white bg-gradient-to-r from-violet-600 to-emerald-600"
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
