import React, { useState, useEffect, useMemo, useRef } from 'react';
import StudioTutorialPlayer from './StudioTutorialPlayer.jsx';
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
/* ============================================
   USDT PAYMENTS + CRYPTO WALLET (client-side)
   Prices are in USDT. Purchases are tracked in
   localStorage (and best-effort to a purchases
   table if it exists on Supabase).
   ============================================ */

const WALLET_KEY = 'nexastore_crypto_wallet';
/** Managed NexaStore buyer wallet (EVM). Private key never sent to server — encrypted in localStorage. */
const MANAGED_WALLET_KEY = 'nexastore_managed_wallet_v1';

async function loadEthersLib() {
  if (typeof window !== 'undefined' && window.ethers?.Wallet) return window.ethers;
  await new Promise((resolve, reject) => {
    if (typeof window === 'undefined') return reject(new Error('No window'));
    if (window.ethers?.Wallet) return resolve();
    const existing = document.querySelector('script[data-nexastore-ethers]');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('ethers load failed')));
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/ethers/6.13.4/ethers.umd.min.js';
    s.async = true;
    s.dataset.nexastoreEthers = '1';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load wallet library'));
    document.head.appendChild(s);
  });
  if (!window.ethers?.Wallet) throw new Error('Wallet library unavailable');
  return window.ethers;
}

function bufToB64(buf) {
  const bytes = buf instanceof ArrayBuffer ? new Uint8Array(buf) : buf;
  let s = '';
  bytes.forEach((b) => { s += String.fromCharCode(b); });
  return btoa(s);
}
function b64ToBuf(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

async function deriveAesKey(password, salt) {
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptPrivateKey(privateKey, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(password, salt);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(privateKey));
  return {
    v: 1,
    salt: bufToB64(salt),
    iv: bufToB64(iv),
    data: bufToB64(ct),
  };
}

async function decryptPrivateKey(blob, password) {
  if (!blob?.salt || !blob?.iv || !blob?.data) throw new Error('No encrypted key');
  const key = await deriveAesKey(password, new Uint8Array(b64ToBuf(blob.salt)));
  const pt = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: new Uint8Array(b64ToBuf(blob.iv)) },
    key,
    b64ToBuf(blob.data)
  );
  return new TextDecoder().decode(pt);
}

function readManagedWalletRecord() {
  try {
    const raw = localStorage.getItem(MANAGED_WALLET_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeManagedWalletRecord(rec) {
  try {
    localStorage.setItem(MANAGED_WALLET_KEY, JSON.stringify(rec));
  } catch {}
}

/**
 * Create a new EVM wallet for the buyer (MetaMask-compatible address format).
 * This is NOT creating an account inside the MetaMask app — it generates a keypair
 * the user can later import into MetaMask. Private key stays on-device, encrypted.
 */
async function createNexaStoreWallet({ userId, email, password, accessToken }) {
  const ethers = await loadEthersLib();
  const w = ethers.Wallet.createRandom();
  const address = w.address;
  const privateKey = w.privateKey;
  const mnemonic = w.mnemonic?.phrase || null;
  const encrypted = password
    ? await encryptPrivateKey(privateKey, password)
    : null;

  const record = {
    userId: userId || null,
    email: email || null,
    address,
    provider: 'nexastore',
    name: 'NexaStore Wallet',
    createdAt: Date.now(),
    encrypted,
    // mnemonic only kept until user dismisses backup UI (also in session flag)
    _mnemonicOnce: mnemonic,
  };
  writeManagedWalletRecord({
    userId: record.userId,
    email: record.email,
    address: record.address,
    provider: record.provider,
    name: record.name,
    createdAt: record.createdAt,
    encrypted: record.encrypted,
  });

  // Link as default checkout wallet on this device
  setStoredWallet({
    provider: 'nexastore',
    name: 'NexaStore Wallet',
    address,
    connectedAt: Date.now(),
    managed: true,
  });

  // Public address only on profile (never private key)
  if (accessToken && userId) {
    try {
      await sbUpdate(
        'profiles',
        { nexastore_wallet: address, buyer_wallet: address },
        { id: userId },
        accessToken
      );
    } catch {
      try {
        await sbUpdate('profiles', { nexastore_wallet: address }, { id: userId }, accessToken);
      } catch {
        /* columns may not exist yet — SQL migration provided */
      }
    }
  }

  return { address, mnemonic, privateKey };
}

/** Ensure current user has a managed wallet; create if missing. */
async function ensureNexaStoreWallet({ userId, email, password, accessToken }) {
  const existing = readManagedWalletRecord();
  if (existing?.address && (!userId || !existing.userId || existing.userId === userId)) {
    setStoredWallet({
      provider: existing.provider || 'nexastore',
      name: existing.name || 'NexaStore Wallet',
      address: existing.address,
      connectedAt: existing.createdAt || Date.now(),
      managed: true,
    });
    if (accessToken && userId) {
      try {
        await sbUpdate('profiles', { nexastore_wallet: existing.address }, { id: userId }, accessToken);
      } catch { /* ignore */ }
    }
    return { address: existing.address, created: false, mnemonic: null };
  }
  const created = await createNexaStoreWallet({ userId, email, password, accessToken });
  return { address: created.address, created: true, mnemonic: created.mnemonic, privateKey: created.privateKey };
}

// legacy key still used by getStoredWallet
const WALLET_KEY_LEGACY = 'nexastore_crypto_wallet';

const PURCHASES_KEY = 'nexastore_purchases';

const RECOMMENDED_WALLETS = [
  { id: 'metamask', name: 'MetaMask', desc: 'Browser + mobile. Best for Polygon USDT on NexaStore', url: 'https://metamask.io/', networks: 'Polygon, Ethereum, L2s', tutorialId: 'metamask-eth-ext', recommended: true },
  { id: 'trust', name: 'Trust Wallet', desc: 'Mobile-first multi-chain wallet', url: 'https://trustwallet.com/', networks: 'Multi-chain', tutorialId: 'trust-btc-mob', recommended: false },
  { id: 'coinbase', name: 'Coinbase Wallet', desc: 'Simple onboarding, multi-chain USDT', url: 'https://www.coinbase.com/wallet', networks: 'Multi-chain', tutorialId: 'coinbase-eth-mob', recommended: false },
  { id: 'binance', name: 'Binance Web3 Wallet', desc: 'Web3 wallet linked to Binance', url: 'https://www.binance.com/en/web3wallet', networks: 'BSC, Multi', tutorialId: null, recommended: false },
  { id: 'phantom', name: 'Phantom', desc: 'Great UX; mainly Solana (use MetaMask for Polygon)', url: 'https://phantom.app/', networks: 'Solana + more', tutorialId: 'phantom-sol-ext', recommended: false },
  { id: 'tonkeeper', name: 'Tonkeeper', desc: 'USDT on TON — not used for NexaStore payments', url: 'https://tonkeeper.com/', networks: 'TON', tutorialId: null, recommended: false },
];

/** Wallet-specific warnings for Polygon USDT checkout */
function walletCheckoutWarnings(wallet) {
  const id = (wallet?.provider || wallet?.id || '').toLowerCase();
  const name = (wallet?.name || '').toLowerCase();
  if (id.includes('metamask') || name.includes('metamask')) {
    return [
      'In MetaMask, open the network menu and select Polygon Mainnet (chain 137).',
      'Buy or bridge USDT on Polygon — USDT on Ethereum/BSC will not work for this payment.',
      'Polygon requires a little POL in the sending wallet for network gas (not a store commission).',
      'When you pay, confirm the popup in this browser — do not switch networks mid-payment.',
    ];
  }
  if (id.includes('trust') || name.includes('trust')) {
    return [
      'In Trust Wallet, set the network to Polygon before buying or sending USDT.',
      'Only send Polygon USDT. TRC-20 / ERC-20 USDT sent to our address will be lost.',
      'After buying USDT, return here and use Pay in browser wallet (or copy the deposit address).',
    ];
  }
  if (id.includes('coinbase') || name.includes('coinbase')) {
    return [
      'Switch Coinbase Wallet network to Polygon Mainnet.',
      'Buy USDT on Polygon (not Base/Ethereum) for this store.',
      'Return here and confirm the in-browser payment request.',
    ];
  }
  if (id.includes('phantom') || name.includes('phantom')) {
    return [
      'Phantom is mainly Solana. For NexaStore you need a Polygon-capable wallet (MetaMask recommended).',
      'If Phantom shows Polygon, still double-check you are sending Polygon USDT only.',
    ];
  }
  return [
    'Set your wallet network to Polygon Mainnet before buying or sending.',
    'Only Polygon USDT is accepted. Other networks = lost funds.',
    'Buy the listed USDT amount on Polygon. Network gas (a small amount of POL) is required by the blockchain for any send — this is not a NexaStore fee.',
    'Come back to NexaStore and tap Continue to Payment / Pay in browser wallet.',
  ];
}


let _tutorialsCache = null;
async function loadTutorials() {
  if (_tutorialsCache) return _tutorialsCache;
  try {
    const r = await fetch('/tutorials.json');
    if (!r.ok) throw new Error('failed');
    _tutorialsCache = await r.json();
  } catch {
    _tutorialsCache = [];
  }
  return _tutorialsCache;
}
function findTutorial(tutorials, tutorialId, walletName) {
  if (!tutorials?.length) return null;
  if (tutorialId) {
    const hit = tutorials.find(t => t.id === tutorialId);
    if (hit) return hit;
  }
  if (walletName) {
    const q = walletName.toLowerCase();
    return tutorials.find(t => (t.walletName || '').toLowerCase().includes(q) || q.includes((t.walletName || '').toLowerCase())) || null;
  }
  return null;
}


function getStoredWallet() {
  try { return JSON.parse(localStorage.getItem(WALLET_KEY_LEGACY) || 'null'); } catch { return null; }
}
function setStoredWallet(w) {
  if (w) localStorage.setItem(WALLET_KEY_LEGACY, JSON.stringify(w));
  else localStorage.removeItem(WALLET_KEY_LEGACY);
}
function getPurchases() {
  try { return JSON.parse(localStorage.getItem(PURCHASES_KEY) || '{}'); } catch { return {}; }
}
function markPurchased(appId, userId) {
  const key = userId || 'guest';
  const all = getPurchases();
  if (!all[key]) all[key] = [];
  if (!all[key].includes(appId)) all[key].push(appId);
  localStorage.setItem(PURCHASES_KEY, JSON.stringify(all));
}
function hasPurchased(appId, userId) {
  const key = userId || 'guest';
  const all = getPurchases();
  return (all[key] || []).includes(appId);
}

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

async function resolvePayoutWallet(app) {
  try {
    if (app?.dev_id) {
      const rows = await sbSelect('profiles', `id=eq.${app.dev_id}&select=payout_wallet,email`);
      const w = rows?.[0]?.payout_wallet;
      if (w && String(w).length >= 10) return { address: String(w), source: 'developer' };
    }
  } catch {}
  try {
    const local = localStorage.getItem(`nexastore_payout_${app?.dev_id || ''}`);
    if (local && local.length >= 10) return { address: local, source: 'developer' };
  } catch {}
  return { address: PLATFORM_TREASURY_WALLET, source: 'platform_fallback' };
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




const PLATFORM_TREASURY_WALLET = "0xF8720081dc56427AB7851fda9F05754304f0bfb2";

// --- Affiliate / promo codes (pay per confirmed purchase) ---
const AFF_LOCAL_KEY = 'nexastore_affiliates_v1';
const AFF_ATTRIB_KEY = 'nexastore_affiliate_attributions_v1';
const AFF_RATE = 0.10; // 10% of app price credited to affiliate (program budget)

function loadLocalAffiliates() {
  try {
    const raw = localStorage.getItem(AFF_LOCAL_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function saveLocalAffiliates(list) {
  try {
    localStorage.setItem(AFF_LOCAL_KEY, JSON.stringify(list));
  } catch {}
}

function loadAttributions() {
  try {
    const raw = localStorage.getItem(AFF_ATTRIB_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function saveAttributions(list) {
  try {
    localStorage.setItem(AFF_ATTRIB_KEY, JSON.stringify(list.slice(-500)));
  } catch {}
}

function recordAffiliateSale({ code, appId, appName, amountUsdt, buyerId }) {
  const c = String(code || '').trim().toUpperCase();
  if (!c) return null;
  const row = findAffiliateCodeRow(c, appId);
  if (!row) return null;
  const affUserId = row.affiliateUserId || row.userId;
  if (buyerId && affUserId && buyerId === affUserId) return null;
  const amount = Math.max(0, parseFloat(amountUsdt) || 0);
  const credit = Math.round(amount * AFF_RATE * 100) / 100;
  const entry = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    code: c,
    affiliateUserId: affUserId || null,
    appId,
    appName,
    amountUsdt: amount,
    creditUsdt: credit,
    buyerId: buyerId || null,
    createdAt: new Date().toISOString(),
    status: 'pending_payout',
  };
  const list = loadAttributions();
  list.push(entry);
  saveAttributions(list);
  return entry;
}



function generatePromoCode(seed = '') {
  const base = (seed || 'PULSE').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) || 'PULSE';
  const tail = Math.random().toString(36).slice(2, 7).toUpperCase();
  return (base + tail).slice(0, 10);
}

const AFF_CODE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const AFF_CODES_KEY = 'nexastore_affiliate_codes_v1';

function loadAffiliateCodes() {
  try {
    const raw = localStorage.getItem(AFF_CODES_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function saveAffiliateCodes(list) {
  try {
    localStorage.setItem(AFF_CODES_KEY, JSON.stringify(list.slice(-200)));
  } catch {}
}

function isCodeExpired(entry) {
  if (!entry?.code) return true;
  if (!entry.expiresAt && !entry.codeExpiresAt) return true;
  const exp = entry.expiresAt || entry.codeExpiresAt;
  return Date.now() > new Date(exp).getTime();
}

function getLiveCodeForApp(affiliateUserId, appId) {
  return loadAffiliateCodes().find(
    (c) =>
      c.affiliateUserId === affiliateUserId &&
      c.appId === appId &&
      !isCodeExpired(c)
  ) || null;
}

function getPromoFromUrl() {
  try {
    return new URLSearchParams(window.location.search).get('promo') || localStorage.getItem('nexastore_pending_promo') || '';
  } catch {
    return '';
  }
}

function rememberPromo(code) {
  const c = String(code || '').trim().toUpperCase();
  if (!c) return;
  try {
    localStorage.setItem('nexastore_pending_promo', c);
  } catch {}
}

/** Live code row only if affiliate is active and code not expired; optional appId match */
function findAffiliateCodeRow(code, appId = null) {
  const c = String(code || '').trim().toUpperCase();
  if (!c) return null;
  const row = loadAffiliateCodes().find((x) => x.code === c);
  if (!row || isCodeExpired(row)) return null;
  if (appId && row.appId && row.appId !== appId) return null;
  const aff = loadLocalAffiliates().find((a) => a.userId === row.affiliateUserId);
  if (!aff || aff.status !== 'active') return null;
  return { ...row, status: aff.status, userId: aff.userId };
}

function findAffiliateByCode(code) {
  const row = findAffiliateCodeRow(code);
  if (!row) return null;
  return { userId: row.affiliateUserId || row.userId, code: row.code, status: 'active', appId: row.appId };
}

function setAffiliateStatusLocal(userId, status) {
  const list = loadLocalAffiliates().map((a) => (a.userId === userId ? { ...a, status } : a));
  saveLocalAffiliates(list);
  return list;
}

function affiliateEarningsByDay(filter) {
  let sales = loadAttributions();
  if (filter?.code) sales = sales.filter((r) => r.code === filter.code);
  if (filter?.userId) sales = sales.filter((r) => r.affiliateUserId === filter.userId);
  if (filter?.appId) sales = sales.filter((r) => r.appId === filter.appId);
  const byDay = {};
  for (const r of sales) {
    const day = (r.createdAt || '').slice(0, 10) || 'unknown';
    if (!byDay[day]) byDay[day] = { day, credit: 0, sales: 0 };
    byDay[day].credit += parseFloat(r.creditUsdt) || 0;
    byDay[day].sales += 1;
  }
  return Object.values(byDay).sort((a, b) => a.day.localeCompare(b.day));
}

async function ensureAffiliateForUser(profile, session) {
  if (!profile?.id) return null;
  const local = loadLocalAffiliates();
  let mine = local.find((a) => a.userId === profile.id);
  if (mine) {
    try {
      if (session) {
        const rows = await sbSelect('affiliates', `user_id=eq.${profile.id}&select=*&limit=1`, session);
        if (rows?.[0]) {
          mine = {
            userId: rows[0].user_id,
            email: rows[0].email || profile.email,
            wallet: rows[0].payout_wallet || mine.wallet || '',
            status: rows[0].status || mine.status || 'pending',
            createdAt: rows[0].created_at || mine.createdAt,
          };
          saveLocalAffiliates(local.map((a) => (a.userId === profile.id ? mine : a)));
        }
      }
    } catch {}
    return mine;
  }
  try {
    if (session) {
      const rows = await sbSelect('affiliates', `user_id=eq.${profile.id}&select=*&limit=1`, session);
      if (rows?.[0]) {
        mine = {
          userId: rows[0].user_id,
          email: rows[0].email || profile.email,
          wallet: rows[0].payout_wallet || '',
          status: rows[0].status || 'pending',
          createdAt: rows[0].created_at,
        };
        local.push(mine);
        saveLocalAffiliates(local);
        return mine;
      }
    }
  } catch {}
  // Do not auto-apply — user must click Apply
  return null;
}

/** Affiliate signup — auto-approved (immediate active status). */
async function applyAffiliateForUser(profile, session) {
  if (!profile?.id) throw new Error('Sign in first');
  const existing = await ensureAffiliateForUser(profile, session);
  if (existing) {
    // Upgrade legacy pending rows to active (auto-approve)
    if (existing.status === 'pending') {
      existing.status = 'active';
      const list = loadLocalAffiliates().map((a) =>
        a.userId === profile.id ? { ...a, status: 'active' } : a
      );
      saveLocalAffiliates(list);
      try {
        if (session) {
          await sbUpdate(
            'affiliates',
            { status: 'active' },
            { user_id: profile.id },
            session
          );
        }
      } catch {}
    }
    return { ...existing, status: existing.status === 'pending' ? 'active' : existing.status };
  }
  const mine = {
    userId: profile.id,
    email: profile.email || '',
    wallet: profile.payout_wallet || '',
    status: 'active',
    createdAt: new Date().toISOString(),
  };
  const local = loadLocalAffiliates();
  local.push(mine);
  saveLocalAffiliates(local);
  try {
    if (session) {
      await sbInsert(
        'affiliates',
        {
          user_id: profile.id,
          email: profile.email || null,
          code: null,
          payout_wallet: mine.wallet || null,
          status: 'active',
        },
        session
      );
    }
  } catch (e) {
    // still keep local application
  }
  return mine;
}

async function generateAffiliateCodeForUser(profile, session, app) {
  const aff = await ensureAffiliateForUser(profile, session);
  if (!aff) throw new Error('Affiliate account missing');
  if (aff.status !== 'active') throw new Error('Admin must approve you before you can generate codes.');
  if (!app?.id) throw new Error('Pick a paid app first.');
  const price = parseFloat(app.price) || 0;
  if (price <= 0) throw new Error('Codes are only for paid apps.');

  const existing = getLiveCodeForApp(profile.id, app.id);
  if (existing) {
    throw new Error(`You already have a live code for ${app.name}. Wait until it expires (${new Date(existing.expiresAt).toLocaleDateString()}).`);
  }

  const code = generatePromoCode((profile.email || 'NEXA').split('@')[0]);
  const expiresAt = new Date(Date.now() + AFF_CODE_TTL_MS).toISOString();
  const row = {
    code,
    appId: app.id,
    appName: app.name,
    affiliateUserId: profile.id,
    expiresAt,
    createdAt: new Date().toISOString(),
  };
  const list = loadAffiliateCodes().filter(
    (c) => !(c.affiliateUserId === profile.id && c.appId === app.id && isCodeExpired(c))
  );
  list.push(row);
  saveAffiliateCodes(list);

  try {
    if (session) {
      await sbInsert(
        'affiliate_codes',
        {
          code,
          app_id: app.id,
          user_id: profile.id,
          expires_at: expiresAt,
        },
        session
      ).catch(() => {});
    }
  } catch {}
  return row;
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
  return `${p.toFixed(2)} USDT`;
}

const DEV_PROFILES_KEY = 'nexastore_dev_profiles';
function getLocalDevProfile(userId) {
  try {
    const all = JSON.parse(localStorage.getItem(DEV_PROFILES_KEY) || '{}');
    return all[userId] || null;
  } catch { return null; }
}
function setLocalDevProfile(userId, data) {
  try {
    const all = JSON.parse(localStorage.getItem(DEV_PROFILES_KEY) || '{}');
    all[userId] = { ...(all[userId] || {}), ...data };
    localStorage.setItem(DEV_PROFILES_KEY, JSON.stringify(all));
  } catch {}
}
function mergeDevProfile(profile) {
  if (!profile?.id) return profile;
  const local = getLocalDevProfile(profile.id);
  const localAvatar = getLocalAvatar(profile.id);
  return {
    ...profile,
    developer_name: profile.developer_name || profile.display_name || local?.developer_name || null,
    company_name: profile.company_name || local?.company_name || null,
    display_name: profile.display_name || profile.developer_name || local?.developer_name || null,
    is_developer: profile.is_developer || local?.is_developer || false,
    avatar_url: profile.avatar_url || localAvatar || null,
  };
}
function isDeveloperAccount(profile) {
  if (!profile) return false;
  return !!(profile.is_developer || profile.developer_name || profile.company_name);
}
function publicDevName(profile) {
  if (!profile) return '';
  return (profile.developer_name || profile.company_name || '').trim();
}

async function enrichAppsWithDevelopers(apps) {
  if (!apps || !apps.length) return apps || [];
  const ids = [...new Set(apps.map(a => a.dev_id).filter(Boolean))];
  if (!ids.length) return apps;
  let byId = {};
  try {
    const profs = await sbSelect('profiles', `id=in.(${ids.join(',')})&select=id,email,display_name`);
    for (const pr of (profs || [])) {
      byId[pr.id] = pr.display_name || (pr.email ? pr.email.split('@')[0] : null);
    }
  } catch {
    for (const id of ids) {
      const local = getLocalDevProfile(id);
      if (local?.developer_name) byId[id] = local.developer_name;
    }
  }
  for (const id of ids) {
    if (!byId[id]) {
      const local = getLocalDevProfile(id);
      if (local?.developer_name) byId[id] = local.developer_name;
    }
  }
  return apps.map(a => ({
    ...a,
    developer_name: a.developer_name || byId[a.dev_id] || null,
  }));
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
    alt: 'Pay with USDT on Polygon',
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


function WalletBackupModal({ walletInfo, onClose, dark = false }) {
  const [copied, setCopied] = useState('');
  if (!walletInfo?.address) return null;
  const copy = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(''), 2000);
    } catch {}
  };
  return (
    <div className="fixed inset-0 bg-black/70 z-[260] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className={`w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl ${dark ? 'bg-[#121a2b] text-slate-100' : 'bg-white text-gray-900'}`}>
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-600">NexaStore Wallet</p>
            <h2 className="text-lg font-extrabold mt-1">Save your recovery phrase</h2>
          </div>
          <button type="button" onClick={onClose} className={`p-2 rounded-lg ${dark ? 'hover:bg-white/10' : 'hover:bg-gray-100'}`}><X size={18} /></button>
        </div>
        <p className={`text-[13px] leading-relaxed mb-4 ${dark ? 'text-slate-400' : 'text-gray-500'}`}>
          We created an EVM wallet for you (same address style as MetaMask) and linked it for checkout.
          This is <strong>not</strong> a MetaMask account inside the MetaMask app — write down the phrase so you can import it into MetaMask later. We never store your private key on our servers.
        </p>
        <div className={`rounded-2xl p-3 mb-3 border ${dark ? 'border-white/10 bg-black/30' : 'border-gray-200 bg-gray-50'}`}>
          <p className={`text-[11px] font-semibold mb-1 ${dark ? 'text-slate-400' : 'text-gray-500'}`}>Address</p>
          <p className="text-[12px] font-mono break-all">{walletInfo.address}</p>
          <button type="button" onClick={() => copy(walletInfo.address, 'addr')} className="mt-2 text-[12px] font-semibold text-violet-600">{copied === 'addr' ? 'Copied' : 'Copy address'}</button>
        </div>
        {walletInfo.mnemonic && (
          <div className={`rounded-2xl p-3 mb-3 border ${dark ? 'border-amber-500/30 bg-amber-500/10' : 'border-amber-200 bg-amber-50'}`}>
            <p className={`text-[11px] font-semibold mb-1 ${dark ? 'text-amber-200' : 'text-amber-800'}`}>Secret recovery phrase (shown once)</p>
            <p className="text-[13px] font-mono leading-relaxed">{walletInfo.mnemonic}</p>
            <button type="button" onClick={() => copy(walletInfo.mnemonic, 'mn')} className="mt-2 text-[12px] font-semibold text-violet-600">{copied === 'mn' ? 'Copied' : 'Copy phrase'}</button>
          </div>
        )}
        <p className={`text-[11px] mb-4 ${dark ? 'text-slate-500' : 'text-gray-400'}`}>
          Your wallet starts empty. You still need USDT (+ a little POL for gas on Polygon) before paying for apps. Card on-ramp can be added later.
        </p>
        <button type="button" onClick={onClose} className="w-full py-3 rounded-xl font-bold text-white bg-emerald-600 hover:bg-emerald-500">
          I’ve saved it — continue
        </button>
      </div>
    </div>
  );
}

function AuthModal({ onClose, onAuth, dark = false, onWalletCreated }) {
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
      // Auto-create / link NexaStore EVM wallet (MetaMask-compatible address)
      try {
        const user = await sbGetProfile(token).catch(() => null);
        const uid = user?.id || result?.user?.id || null;
        const ensured = await ensureNexaStoreWallet({
          userId: uid,
          email: email.trim(),
          password: isSignUp ? password : password,
          accessToken: token,
        });
        if (ensured?.created && (ensured.mnemonic || ensured.privateKey)) {
          onWalletCreated?.({
            address: ensured.address,
            mnemonic: ensured.mnemonic,
            privateKey: ensured.privateKey,
          });
        }
      } catch (walletErr) {
        console.warn('NexaStore wallet setup:', walletErr);
        // Do not block login if wallet lib fails
      }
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

function FileDropField({ label, hint, icon: Icon, accept, multiple, onChange, files, dark }) {
  const count = multiple ? (files ? files.length : 0) : (files ? 1 : 0);
  return (
    <label className={`block border-2 border-dashed rounded-2xl p-4 cursor-pointer transition-colors ${dark ? 'border-white/15 hover:border-violet-400/50 hover:bg-white/5' : 'border-gray-200 hover:border-violet-300 hover:bg-violet-50/40'}`}>
      <div className="flex items-center gap-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${dark ? 'bg-violet-500/20' : 'bg-violet-100'}`}>
          <Icon size={18} className={dark ? 'text-violet-400' : 'text-violet-600'} strokeWidth={2.1} />
        </div>
        <div className="flex-1 min-w-0">
          <p className={`text-[13.5px] font-bold ${dark ? 'text-white' : 'text-gray-900'}`}>{label}</p>
          <p className={`text-[12px] ${dark ? 'text-slate-400' : 'text-gray-400'}`}>{count > 0 ? `${count} file${count > 1 ? 's' : ''} selected` : hint}</p>
        </div>
        <Upload size={16} className={dark ? 'text-slate-500' : 'text-gray-400'} />
      </div>
      <input type="file" accept={accept} multiple={multiple} onChange={onChange} className="hidden" />
    </label>
  );
}


function TutorialViewer({ tutorial, onClose, onBack, dark }) {
  // AI Studio–style animated wallet UI (cursor, highlights, voiceover)
  return (
    <StudioTutorialPlayer
      tutorial={tutorial}
      onClose={onClose}
      onBack={onBack}
      dark={dark !== false}
    />
  );
}

function TutorialHub({ onClose, onOpenTutorial, dark, initialTutorials }) {
  const [tutorials, setTutorials] = useState(initialTutorials || []);
  const [loading, setLoading] = useState(!initialTutorials);
  const bg = dark ? 'bg-[#0a0e27]' : 'bg-white';
  const text = dark ? 'text-white' : 'text-gray-900';
  const subtext = dark ? 'text-slate-400' : 'text-gray-500';
  const card = dark ? 'bg-white/5 border-white/10' : 'bg-white border-gray-100';

  useEffect(() => {
    if (initialTutorials?.length) return;
    let cancelled = false;
    setLoading(true);
    loadTutorials().then(list => {
      if (!cancelled) { setTutorials(list); setLoading(false); }
    });
    return () => { cancelled = true; };
  }, [initialTutorials]);

  const groups = useMemo(() => {
    const g = {};
    for (const t of tutorials) {
      const key = t.device || 'other';
      if (!g[key]) g[key] = [];
      g[key].push(t);
    }
    return g;
  }, [tutorials]);

  const deviceLabel = { extension: 'Browser extensions', mobile: 'Mobile wallets', hardware: 'Hardware wallets', software: 'Desktop / software', other: 'Other' };

  return (
    <div className={`fixed inset-0 z-[165] overflow-auto ${bg}`} style={{ fontFamily: "'Inter', sans-serif" }}>
      <div className={`sticky top-0 z-10 border-b px-4 py-3 flex items-center gap-3 ${dark ? 'bg-[#0a0e27] border-white/10' : 'bg-white border-gray-100'}`}>
        <button type="button" onClick={onClose} className={`p-2 -ml-2 rounded-lg ${dark ? 'hover:bg-white/10' : 'hover:bg-gray-100'}`}>
          <ArrowLeft size={20} className={text} />
        </button>
        <div>
          <p className={`font-bold text-[15px] ${text}`}>USDT & wallet tutorials</p>
          <p className={`text-[11.5px] ${subtext}`}>Step-by-step guides for NexaStore checkout</p>
        </div>
      </div>
      <div className="max-w-lg mx-auto px-4 py-5 space-y-6">
        {loading && <p className={`text-[13px] text-center py-10 ${subtext}`}>Loading tutorials…</p>}
        {!loading && tutorials.length === 0 && (
          <p className={`text-[13px] text-center py-10 ${subtext}`}>No tutorials available.</p>
        )}
        {Object.keys(groups).map(key => (
          <div key={key}>
            <p className={`text-[12px] font-bold uppercase tracking-wider mb-2.5 ${subtext}`}>{deviceLabel[key] || key}</p>
            <div className="space-y-2">
              {groups[key].map(tut => (
                <button key={tut.id} type="button" onClick={() => onOpenTutorial(tut)}
                  className={`w-full text-left rounded-xl border px-3.5 py-3 flex items-start gap-3 hover:opacity-90 ${card}`}>
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${dark ? 'bg-violet-500/20 text-violet-300' : 'bg-violet-50 text-violet-600'}`}>
                    <BookOpen size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={`font-bold text-[13.5px] ${text}`}>{tut.walletName}</p>
                    <p className={`text-[12px] mt-0.5 line-clamp-2 ${subtext}`}>{tut.title}</p>
                    <p className={`text-[11px] mt-1 font-medium ${dark ? 'text-violet-300' : 'text-violet-600'}`}>
                      {(tut.steps || []).length} steps · Video · {tut.networkName || 'USDT'}
                    </p>
                  </div>
                  <ChevronRight size={16} className={`mt-1 flex-shrink-0 ${subtext}`} />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function WalletSetupModal({ onClose, onConnected, dark, onOpenTutorial }) {
  const [address, setAddress] = useState('');
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');
  const bg = dark ? 'bg-[#12172f]' : 'bg-white';
  const text = dark ? 'text-white' : 'text-gray-900';
  const subtext = dark ? 'text-slate-400' : 'text-gray-500';
  const card = dark ? 'bg-white/5 border-white/10' : 'bg-gray-50 border-gray-100';
  const inputCls = dark
    ? 'w-full px-3.5 py-2.5 rounded-xl bg-white/10 text-white placeholder-slate-500 border border-white/10 focus:outline-none focus:ring-2 focus:ring-violet-500/50 text-[13.5px]'
    : 'w-full px-3.5 py-2.5 rounded-xl bg-white text-gray-900 placeholder-gray-400 border border-gray-200 focus:outline-none focus:ring-2 focus:ring-violet-500/40 text-[13.5px]';

  const connect = () => {
    setError('');
    const addr = address.trim();
    if (!selected) { setError('Pick a recommended wallet first.'); return; }
    if (!addr || addr.length < 10) { setError('Enter a valid wallet address from your wallet app.'); return; }
    const wallet = { provider: selected.id, name: selected.name, address: addr, connectedAt: Date.now() };
    setStoredWallet(wallet);
    onConnected?.(wallet);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-[160] flex items-end sm:items-center justify-center p-0 sm:p-4" style={{ fontFamily: "'Inter', sans-serif" }}>
      <div className={`${bg} rounded-t-3xl sm:rounded-2xl w-full max-w-lg max-h-[92vh] overflow-auto shadow-2xl`}>
        <div className="sticky top-0 flex items-center justify-between px-5 py-4 border-b border-black/5 dark:border-white/10" style={{ background: dark ? '#12172f' : '#fff' }}>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center">
              <Wallet size={18} className="text-white" />
            </div>
            <div>
              <p className={`font-bold text-[15px] ${text}`}>Create a crypto account</p>
              <p className={`text-[11.5px] ${subtext}`}>Required to buy apps on NexaStore (USDT only)</p>
            </div>
          </div>
          <button onClick={onClose} className={`p-2 rounded-lg ${dark ? 'hover:bg-white/10' : 'hover:bg-gray-100'}`}><X size={18} className={text} /></button>
        </div>

        <div className="px-5 py-4 space-y-4">
          <div className={`rounded-2xl border px-4 py-3 ${dark ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300' : 'bg-emerald-50 border-emerald-100 text-emerald-800'}`}>
            <p className="text-[13px] font-semibold flex items-center gap-1.5"><DollarSign size={15} /> NexaStore accepts <span className="font-extrabold">USDT only</span> for now</p>
            <p className={`text-[12px] mt-1 ${dark ? 'text-emerald-300/80' : 'text-emerald-700/80'}`}>Pick a wallet below, open it, then paste your address (or demo-connect for testing).</p>
          </div>

          <div>
            <p className={`text-[12.5px] font-bold uppercase tracking-wide mb-2.5 ${subtext}`}>Wallets · MetaMask recommended for Polygon</p>
            <div className="space-y-2">
              {RECOMMENDED_WALLETS.map(w => (
                <button key={w.id} type="button" onClick={() => setSelected(w)}
                  className={`w-full text-left rounded-xl border px-3.5 py-3 transition-all ${selected?.id === w.id
                    ? (dark ? 'border-violet-400 bg-violet-500/20 ring-1 ring-violet-400/40' : 'border-violet-500 bg-violet-50 ring-1 ring-violet-200')
                    : `${card} hover:border-violet-300`}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className={`font-bold text-[13.5px] ${text}`}>{w.name}</p>
                        {w.recommended && (
                          <span className={`text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-md ${dark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-50 text-emerald-700'}`}>Recommended</span>
                        )}
                      </div>
                      <p className={`text-[12px] mt-0.5 ${subtext}`}>{w.desc}</p>
                      <p className={`text-[11px] mt-1 font-medium ${dark ? 'text-violet-300' : 'text-violet-600'}`}>{w.networks}</p>
                    </div>
                    <div className="flex flex-col gap-1.5 flex-shrink-0">
                      <a href={w.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
                        className={`inline-flex items-center gap-1 text-[11.5px] font-semibold px-2 py-1 rounded-lg ${dark ? 'bg-white/10 text-white hover:bg-white/15' : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'}`}>
                        Open <ExternalLink size={12} />
                      </a>
                      {w.tutorialId && onOpenTutorial && (
                        <button type="button" onClick={(e) => { e.stopPropagation(); onOpenTutorial(w.tutorialId, w.name); }}
                          className={`inline-flex items-center gap-1 text-[11.5px] font-semibold px-2 py-1 rounded-lg ${dark ? 'bg-violet-500/20 text-violet-300' : 'bg-violet-50 text-violet-700'}`}>
                          <BookOpen size={12} /> Tutorial
                        </button>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className={`text-[12.5px] font-semibold ${subtext}`}>Your wallet address</label>
            <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="0x… or T… or Solana address"
              className={`${inputCls} mt-1.5`} />
          </div>

          {error && <p className="text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2 text-[13px] font-medium leading-snug">{error}</p>}

          <div className="pt-1 pb-2">
            <button type="button" onClick={connect}
              className="w-full py-3 rounded-xl font-bold text-[13.5px] text-white bg-gradient-to-r from-emerald-500 to-teal-600 hover:opacity-90">
              Connect wallet
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}


/** NexaPay multi-network USDT (EIP-1193 browser wallets) */
const NEXAPAY_DEPOSIT = '0xF8720081dc56427AB7851fda9F05754304f0bfb2';
const NEXAPAY_NETWORKS = [
  {
    id: 'polygon',
    name: 'Polygon',
    chainId: 137,
    chainIdHex: '0x89',
    usdt: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
    decimals: 6,
    nativeSymbol: 'POL',
    rpcUrls: ['https://polygon-rpc.com'],
    explorer: 'https://polygonscan.com',
  },
  {
    id: 'ethereum',
    name: 'Ethereum',
    chainId: 1,
    chainIdHex: '0x1',
    usdt: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
    decimals: 6,
    nativeSymbol: 'ETH',
    rpcUrls: ['https://eth.llamarpc.com'],
    explorer: 'https://etherscan.io',
  },
  {
    id: 'arbitrum',
    name: 'Arbitrum',
    chainId: 42161,
    chainIdHex: '0xa4b1',
    usdt: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9',
    decimals: 6,
    nativeSymbol: 'ETH',
    rpcUrls: ['https://arb1.arbitrum.io/rpc'],
    explorer: 'https://arbiscan.io',
  },
  {
    id: 'base',
    name: 'Base',
    chainId: 8453,
    chainIdHex: '0x2105',
    usdt: '0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2',
    decimals: 6,
    nativeSymbol: 'ETH',
    rpcUrls: ['https://mainnet.base.org'],
    explorer: 'https://basescan.org',
  },
  {
    id: 'bsc',
    name: 'BNB Chain',
    chainId: 56,
    chainIdHex: '0x38',
    usdt: '0x55d398326f99059fF775485246999027B3197955',
    decimals: 18,
    nativeSymbol: 'BNB',
    rpcUrls: ['https://bsc-dataseed.binance.org'],
    explorer: 'https://bscscan.com',
  },
];
const DEFAULT_NEXAPAY_NETWORK = NEXAPAY_NETWORKS[0];

function getNexaPayNetwork(id) {
  return NEXAPAY_NETWORKS.find((n) => n.id === id) || DEFAULT_NEXAPAY_NETWORK;
}

function networkFromChainId(chainId) {
  if (chainId == null || chainId === '') return null;
  const n = Number(chainId);
  if (!Number.isFinite(n)) {
    // hex
    try {
      const h = String(chainId).toLowerCase();
      return NEXAPAY_NETWORKS.find((x) => x.chainIdHex.toLowerCase() === h) || null;
    } catch {
      return null;
    }
  }
  return NEXAPAY_NETWORKS.find((x) => x.chainId === n) || null;
}

/** Read current chain from injected wallet (no switch). */
async function detectWalletNetwork() {
  const eth = getInjectedProvider();
  if (!eth) return { ok: false, reason: 'no_provider', network: null, chainId: null };
  try {
    const raw = await eth.request({ method: 'eth_chainId' });
    const chainId = typeof raw === 'string' && raw.startsWith('0x')
      ? parseInt(raw, 16)
      : Number(raw);
    const network = networkFromChainId(chainId) || networkFromChainId(raw);
    return { ok: true, chainId, chainIdHex: raw, network, supported: !!network };
  } catch (e) {
    return { ok: false, reason: e?.message || 'detect_failed', network: null, chainId: null };
  }
}

function usdtToBaseUnits(amount, decimals = 6) {
  const a = parseFloat(amount);
  if (!Number.isFinite(a) || a <= 0) return '0';
  // Avoid float issues: work in string for 6 decimals; for 18 use scaled string
  if (decimals === 6) {
    const n = Math.round(a * 1e6);
    return String(Math.max(0, n));
  }
  // 18 decimals: amount * 10^18
  const [whole, frac = ''] = String(a).split('.');
  const fracPad = (frac + '0'.repeat(decimals)).slice(0, decimals);
  const raw = BigInt(whole || '0') * (10n ** BigInt(decimals)) + BigInt(fracPad || '0');
  return raw.toString();
}

function isMobileBrowser() {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
}

/** Pick any installed browser wallet extension (MetaMask, Rabby, Coinbase, Brave, Trust, etc.) */
function getInjectedProvider() {
  if (typeof window === 'undefined') return null;
  const eth = window.ethereum;
  if (!eth) return null;
  // Multiple wallets: prefer MetaMask, then Rabby, Coinbase, then first
  if (Array.isArray(eth.providers) && eth.providers.length) {
    const prefer = (p) =>
      p.isMetaMask && !p.isBraveWallet ? 1 :
      p.isRabby ? 2 :
      p.isCoinbaseWallet ? 3 :
      p.isTrust || p.isTrustWallet ? 4 :
      p.isBraveWallet ? 5 : 9;
    return [...eth.providers].sort((a, b) => prefer(a) - prefer(b))[0];
  }
  return eth;
}

function walletBuyOpenUrl(wallet) {
  const name = (wallet?.name || wallet?.provider || '').toLowerCase();
  if (name.includes('metamask') || wallet?.provider === 'metamask') {
    return 'https://portfolio.metamask.io/buy';
  }
  const hit = RECOMMENDED_WALLETS.find(w => w.id === wallet?.provider || w.name === wallet?.name);
  return hit?.url || 'https://portfolio.metamask.io/buy';
}

function encodeUsdtTransfer(toAddress, amountUsdt, decimals = 6) {
  const to = (toAddress || NEXAPAY_DEPOSIT).trim().toLowerCase().replace(/^0x/, '');
  if (to.length !== 40) throw new Error('Invalid deposit address');
  const units = BigInt(usdtToBaseUnits(amountUsdt, decimals));
  const paddedTo = to.padStart(64, '0');
  const paddedAmt = units.toString(16).padStart(64, '0');
  // transfer(address,uint256)
  return '0xa9059cbb' + paddedTo + paddedAmt;
}

async function ensurePaymentNetwork(eth, network) {
  const net = network || DEFAULT_NEXAPAY_NETWORK;
  try {
    await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: net.chainIdHex }] });
  } catch (switchErr) {
    if (switchErr?.code === 4902) {
      await eth.request({
        method: 'wallet_addEthereumChain',
        params: [{
          chainId: net.chainIdHex,
          chainName: net.name,
          nativeCurrency: { name: net.nativeSymbol, symbol: net.nativeSymbol, decimals: 18 },
          rpcUrls: net.rpcUrls || [],
          blockExplorerUrls: net.explorer ? [net.explorer] : [],
        }],
      });
    } else if (switchErr?.code === 4001) {
      throw Object.assign(new Error(`Switch to ${net.name} cancelled`), { code: 4001 });
    } else {
      throw switchErr;
    }
  }
}
/** @deprecated use ensurePaymentNetwork */
async function ensurePolygon(eth) {
  return ensurePaymentNetwork(eth, getNexaPayNetwork('polygon'));
}

/** Read USDT balance for address on the selected network via eth_call */
async function getUsdtBalance(eth, owner, network) {
  const net = network || DEFAULT_NEXAPAY_NETWORK;
  const data = '0x70a08231' + owner.replace(/^0x/, '').toLowerCase().padStart(64, '0');
  const raw = await eth.request({
    method: 'eth_call',
    params: [{ to: net.usdt, data }, 'latest'],
  });
  return BigInt(raw || '0x0');
}

async function getNativeBalance(eth, owner) {
  const raw = await eth.request({ method: 'eth_getBalance', params: [owner, 'latest'] });
  return BigInt(raw || '0x0');
}

/**
 * Pay USDT via any injected browser extension (MetaMask, Rabby, Coinbase, …).
 * Pre-checks balances so MetaMask does not show scary "likely to fail".
 */
async function sendUsdtViaBrowserWallet(toAddress, amountUsdt, network) {
  const net = network || DEFAULT_NEXAPAY_NETWORK;
  const eth = getInjectedProvider();
  if (!eth) return { ok: false, reason: 'no_provider', message: 'Install a browser wallet extension (MetaMask, Rabby, Coinbase, etc.) and refresh.' };

  const to = (toAddress || NEXAPAY_DEPOSIT).trim();
  const need = BigInt(usdtToBaseUnits(amountUsdt, net.decimals));
  const scale = 10 ** net.decimals;

  try {
    const accounts = await eth.request({ method: 'eth_requestAccounts' });
    const from = accounts?.[0];
    if (!from) return { ok: false, reason: 'no_account', message: 'Unlock your wallet and connect this site.' };

    await ensurePaymentNetwork(eth, net);

    try {
      const usdtBal = await getUsdtBalance(eth, from, net);
      if (usdtBal < need) {
        const have = Number(usdtBal) / scale;
        return {
          ok: false,
          reason: 'insufficient_usdt',
          message: `You have ${have.toFixed(2)} USDT on ${net.name} but need ${amountUsdt}. Buy USDT on ${net.name} first, then try again.`,
        };
      }
      const native = await getNativeBalance(eth, from);
      if (native < 1000000000000000n) {
        return {
          ok: false,
          reason: 'insufficient_gas',
          message: `${net.name} needs a little ${net.nativeSymbol} for network gas to send USDT (paid to the network, not to NexaStore). Add a small amount of ${net.nativeSymbol}, then try again.`,
        };
      }
    } catch {
      /* RPC issues — still allow attempt */
    }

    const data = encodeUsdtTransfer(to, amountUsdt, net.decimals);
    const txParams = {
      from,
      to: net.usdt,
      data,
      value: '0x0',
    };

    try {
      const gas = await eth.request({ method: 'eth_estimateGas', params: [txParams] });
      if (gas) {
        const g = (BigInt(gas) * 120n) / 100n;
        txParams.gas = '0x' + g.toString(16);
      }
    } catch (estErr) {
      const msg = (estErr?.message || '').toLowerCase();
      if (msg.includes('insufficient') || msg.includes('transfer amount exceeds')) {
        return {
          ok: false,
          reason: 'insufficient_usdt',
          message: `Not enough USDT on ${net.name} for ${amountUsdt} USDT. Buy more, then try again.`,
        };
      }
    }

    const txHash = await eth.request({
      method: 'eth_sendTransaction',
      params: [txParams],
    });
    return { ok: true, txHash, from, network: net.id };
  } catch (e) {
    if (e?.code === 4001) return { ok: false, reason: 'rejected', message: 'Transaction cancelled in wallet.' };
    const raw = e?.message || String(e);
    if (/user rejected|denied|cancel/i.test(raw)) return { ok: false, reason: 'rejected', message: 'Transaction cancelled in wallet.' };
    return { ok: false, reason: 'error', message: raw.slice(0, 160) };
  }
}

async function sendUsdtViaInjectedMetaMask(toAddress, amountUsdt, network) {
  return sendUsdtViaBrowserWallet(toAddress, amountUsdt, network);
}

function metamaskUsdtSendLink(toAddress, amountUsdt, network) {
  const net = network || DEFAULT_NEXAPAY_NETWORK;
  const to = (toAddress || NEXAPAY_DEPOSIT).trim();
  const units = usdtToBaseUnits(amountUsdt, net.decimals);
  return `https://metamask.app.link/send/${net.usdt}@${net.chainId}/transfer?address=${encodeURIComponent(to)}&uint256=${units}`;
}



/** Support replies — written as a human support agent (no AI disclosure). */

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

function aiSupportReply(userText, ctx = {}) {
  const q = (userText || '').toLowerCase().trim();
  const wallet = ctx.walletName || 'your wallet';
  const orderHint = ctx.orderId ? ` Your order reference is ${ctx.orderId}.` : '';

  if (/polygon|network|wrong chain|bsc|ethereum|trc|chain id|mainnet|switch network/.test(q)) {
    return `NexaStore accepts USDT on Polygon, Ethereum, Arbitrum, Base, or BNB Chain — pick the same network in checkout and in ${wallet}. Solana / TON / TRC-20 are not supported and funds sent there cannot unlock the app.${orderHint}`;
  }
  if (/gas|pol|matic|fee|likely to fail|failed|insufficient funds|not enough/.test(q)) {
    return `That warning usually means the wallet is missing gas or USDT. You need: (1) enough Polygon USDT for the exact app price, and (2) a small amount of POL for network fees. Top up USDT on Polygon, keep a little POL, stay on this tab, then try Pay again.`;
  }
  if (/buy usdt|how to buy|get usdt|purchase usdt|ramp|onramp|fund/.test(q)) {
    return `To buy USDT for NexaStore: 1) Open ${wallet}. 2) Switch to Polygon. 3) Use Buy / Receive or your exchange to get USDT on Polygon only. 4) Come back to NexaStore. 5) Continue to payment and confirm in the wallet. The in-app tutorial walks through the same steps.`;
  }
  if (/metamask|extension|popup|not open|download page|browser wallet|chrome/.test(q)) {
    return `On desktop, payment uses your installed browser extension (MetaMask is recommended). Unlock the extension, keep this NexaStore tab focused, then use Pay in browser wallet so the confirmation popup appears here — not a download page.`;
  }
  if (/order|create order|payment|pending|waiting|confirm|unlock|paid but|still locked/.test(q)) {
    return `After you confirm the USDT transfer in your wallet, we watch Polygon and unlock the app when the transfer matches the listed amount. Leave the payment screen open for a short while. If it stays pending, double-check the network is Polygon and the amount matches exactly.${orderHint}`;
  }
  if (/refund|wrong|sent|lost|scam|stolen|recover/.test(q)) {
    return `If funds were sent on the wrong network or to the wrong address, recovery is often not possible on-chain. Use Contact support team below and include your order reference, the amount, and the transaction hash from ${wallet} so we can check what happened.${orderHint}`;
  }
  if (/tutorial|guide|how to pay|first time|beginner|walkthrough|help me pay/.test(q)) {
    return `Suggested order: open ${wallet} → set network to Polygon → buy or receive USDT on Polygon → return to NexaStore → Continue to payment → confirm in the wallet. Use Open wallet tutorial for a step-by-step walkthrough.`;
  }
  if (/price|how much|cost|usdt amount|editable|change amount/.test(q)) {
    return `The USDT amount is fixed to the price the developer set for that app. It cannot be changed at checkout. You pay once for lifetime access to that listing (unless the developer states otherwise on the app page).`;
  }
  if (/developer|publish|upload app|become a dev|payout|earn|wallet address/.test(q)) {
    return `Developers create a developer account from Profile → Become a developer, set a payout wallet for USDT, then publish apps from the developer console. Sales of paid apps go to the developer payout address when the buyer pays on Polygon.`;
  }
  if (/download|install|apk|file|corrupt|missing file/.test(q)) {
    return `After purchase (or for free apps), use Install / Download on the app page. If a file fails, check your connection and try again. Still broken? Contact support team with the app name and what you see on screen.`;
  }
  if (/account|login|sign in|password|email|sign up|register/.test(q)) {
    return `Use Sign in / Create account from Profile. You need an account to save purchases and publish as a developer. If you cannot sign in, try resetting via your email provider flow or Contact support team with the email you used (do not send passwords).`;
  }
  if (/trust (nexapulse|nexastore|you|this)|scam|legit|safe|reliable|real company|can i trust/.test(q)) {
    return `NexaStore is a real app marketplace. Payments use USDT on Polygon to the developer payout address (or platform fallback). NexaPulse Studios is a publisher on the store. Always confirm you are on app.nexapulse.pro, send only the listed USDT amount on Polygon, and use Contact support team if something looks wrong.`;
  }
  if (/wallet|connect|coinbase|phantom|which wallet|recommended|trust wallet|metamask only/.test(q)) {
    return `NexaStore payments on Polygon work best with MetaMask (browser extension or mobile). Other wallets are listed for creating accounts, but MetaMask is the recommended path for Pay in browser. Always switch to Polygon before sending USDT.`;
  }
  if (/nexapay|nexastore|nexapulse|what is this|about|who are you|human|agent|bot|ai/.test(q)) {
    return `You're chatting with NexaStore support for payments, wallets, downloads, and developer questions. NexaPulse Studios publishes apps here. For anything urgent or account-specific, use Contact support team at the bottom — a person on our team will follow up by email.`;
  }
  if (/feedback|suggestion|feature|bug|report|complaint/.test(q)) {
    return `Thanks for taking the time. Describe what happened (and screenshots help). For product feedback or bugs, use Contact support team so it reaches the right inbox with your details.${orderHint}`;
  }
  if (/hi|hello|hey|good morning|good evening/.test(q)) {
    return `Hello — how can we help today? Common topics: Polygon network, buying USDT, MetaMask popup, pending payment, downloads, or becoming a developer.`;
  }
  if (/thank|thanks|ok|okay|got it/.test(q)) {
    return `Glad that helped. If anything else comes up with payment or your app, send another message or use Contact support team.`;
  }
  return `Thanks for the message. I can help with Polygon setup, buying USDT, MetaMask and browser wallets, pending payments, downloads, pricing, and developer payouts. Ask a specific question, or use Contact support team below for a personal follow-up by email.${orderHint}`;
}

function SupportAssistant({ dark, onClose, wallet, orderId, onOpenTutorial }) {
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Hi — welcome to NexaStore support. Tell us what went wrong (network, gas, wallet popup, pending order, download…) or ask how to buy USDT on Polygon. For personal help, use Contact support team below.',
    },
  ]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [contactStatus, setContactStatus] = useState('');
  const listRef = useRef(null);
  const timersRef = useRef([]);
  const bg = dark ? 'bg-[#0f172a]' : 'bg-white';
  const text = dark ? 'text-white' : 'text-gray-900';
  const subtext = dark ? 'text-slate-400' : 'text-gray-500';
  const card = dark ? 'bg-white/5 border-white/10' : 'bg-gray-50 border-gray-200';

  useEffect(() => {
    listRef.current?.scrollTo?.({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, typing]);

  useEffect(() => () => {
    timersRef.current.forEach(clearTimeout);
  }, []);

  const send = (preset) => {
    const content = (preset || input || '').trim();
    if (!content || busy) return;
    setInput('');
    setBusy(true);
    setMessages((m) => [...m, { role: 'user', text: content }]);

    // Human-like delay: 30–55s total; typing indicator appears mid-wait
    const totalMs = 30000 + Math.floor(Math.random() * 25000); // 30–55s
    const typingAt = Math.floor(totalMs * (0.55 + Math.random() * 0.2)); // ~55–75% of wait

    const t1 = setTimeout(() => setTyping(true), typingAt);
    const t2 = setTimeout(() => {
      setTyping(false);
      const reply = aiSupportReply(content, { walletName: wallet?.name, orderId });
      setMessages((m) => [...m, { role: 'assistant', text: reply }]);
      setBusy(false);
    }, totalMs);
    timersRef.current.push(t1, t2);
  };

  const contactSupport = () => {
    const lines = [
      'NexaStore support request',
      orderId ? `Order: ${orderId}` : '',
      wallet?.name ? `Wallet: ${wallet.name}` : '',
      '',
      'Please describe your issue below:',
      '',
    ].filter(Boolean);
    setContactStatus('Opening your email app…');
    openRealSupportEmail({
      subject: orderId ? `NexaStore support · ${orderId}` : 'NexaStore support',
      body: lines.join('\n'),
    });
    // mailto cannot be detected if no client exists — guide the user
    setTimeout(() => {
      setContactStatus('If no email app opened, install Gmail/Outlook or set a default mail app, then tap Contact support team again.');
    }, 1200);
  };

  const quick = [
    'How do I switch to Polygon?',
    'Transaction likely to fail',
    'How to buy USDT',
    'Payment still pending',
    'How do I become a developer?',
    'Download not working',
  ];

  return (
    <div className="fixed inset-0 z-[180] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className={`w-full max-w-lg max-h-[88vh] flex flex-col rounded-t-2xl sm:rounded-2xl border shadow-2xl ${bg} ${dark ? 'border-white/10' : 'border-gray-200'}`} onClick={(e) => e.stopPropagation()}>
        <div className={`flex items-center justify-between px-4 py-3 border-b ${dark ? 'border-white/10' : 'border-gray-100'}`}>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500 to-violet-600 flex items-center justify-center">
              <LifeBuoy size={18} className="text-white" />
            </div>
            <div>
              <p className={`font-bold text-[14px] ${text}`}>Support & feedback</p>
              <p className={`text-[11px] ${subtext}`}>NexaStore support · payments & apps</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className={`p-2 rounded-lg ${dark ? 'hover:bg-white/10' : 'hover:bg-gray-100'}`}><X size={18} className={text} /></button>
        </div>

        <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-3 min-h-[220px]">
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-[13px] leading-relaxed ${
                m.role === 'user'
                  ? 'bg-violet-600 text-white rounded-br-md'
                  : (dark ? 'bg-white/10 text-slate-100 rounded-bl-md' : 'bg-gray-100 text-gray-800 rounded-bl-md')
              }`}>{m.text}</div>
            </div>
          ))}
          {typing && (
            <div className="flex justify-start">
              <div className={`rounded-2xl rounded-bl-md px-4 py-3 ${dark ? 'bg-white/10' : 'bg-gray-100'}`}>
                <div className="flex items-center gap-1.5" aria-label="Support is typing">
                  <span className={`w-1.5 h-1.5 rounded-full animate-bounce ${dark ? 'bg-slate-300' : 'bg-gray-500'}`} style={{ animationDelay: '0ms' }} />
                  <span className={`w-1.5 h-1.5 rounded-full animate-bounce ${dark ? 'bg-slate-300' : 'bg-gray-500'}`} style={{ animationDelay: '150ms' }} />
                  <span className={`w-1.5 h-1.5 rounded-full animate-bounce ${dark ? 'bg-slate-300' : 'bg-gray-500'}`} style={{ animationDelay: '300ms' }} />
                </div>
              </div>
            </div>
          )}
          {orderId && (
            <p className={`text-[10px] text-center font-mono ${subtext}`}>Order context: {orderId}</p>
          )}
        </div>

        <div className="px-3 pb-2 flex flex-wrap gap-1.5">
          {quick.map((q) => (
            <button key={q} type="button" disabled={busy} onClick={() => send(q)}
              className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border disabled:opacity-50 ${dark ? 'border-white/15 text-slate-300 hover:bg-white/5' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
              {q}
            </button>
          ))}
        </div>

        <div className={`px-3 pb-2 pt-1 flex gap-2 border-t ${dark ? 'border-white/10' : 'border-gray-100'}`}>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !busy) send(); }}
            disabled={busy}
            placeholder={busy ? 'Please wait for a reply…' : 'Describe the issue…'}
            className={`flex-1 px-3 py-2.5 rounded-xl text-[13px] outline-none border disabled:opacity-60 ${dark ? 'bg-slate-800 border-slate-600 text-white placeholder:text-slate-500' : 'bg-white border-gray-200 text-gray-900'}`}
          />
          <button type="button" disabled={busy} onClick={() => send()} className={`min-w-[4.5rem] px-4 rounded-xl text-[13px] font-bold disabled:opacity-90 ${busy ? 'bg-emerald-600 text-white' : 'bg-violet-600 text-white'}`}>{busy ? 'Sent' : 'Send'}</button>
        </div>

        <div className="px-3 pb-3 flex flex-col gap-2">
          <button type="button" onClick={contactSupport}
            className={`w-full text-[12.5px] font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 ${dark ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'}`}>
            <MessageCircle size={14} /> Contact support team
          </button>
          {contactStatus ? (
            <p className={`text-[11px] text-center font-medium ${dark ? 'text-amber-300' : 'text-amber-700'}`}>{contactStatus}</p>
          ) : (
            <p className={`text-[10px] text-center ${subtext}`}>Opens your email app with a private support address — address is not shown here.</p>
          )}
          {onOpenTutorial && (
            <button type="button" onClick={onOpenTutorial}
              className={`text-[12px] font-semibold py-2 rounded-xl flex items-center justify-center gap-1.5 ${dark ? 'bg-white/10 text-violet-300' : 'bg-violet-50 text-violet-700'}`}>
              <BookOpen size={13} /> Open wallet tutorial
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function PaymentModal({ app, session, profile, wallet, onClose, onPaid, onNeedWallet, onOpenTutorials, onOpenTutorial, dark }) {
  const price = Math.max(0, parseFloat(app?.price) || 0);
  const lockedPrice = price.toFixed(2);
  const [stage, setStage] = useState('form'); // form | pay | done
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [order, setOrder] = useState(null);
  const [copied, setCopied] = useState(false);
  const [showSupport, setShowSupport] = useState(false);
  const [promoCode, setPromoCode] = useState(() => (getPromoFromUrl() || '').toUpperCase());
  const [payNetworkId, setPayNetworkId] = useState('polygon');
  const payNetwork = getNexaPayNetwork(payNetworkId);
  const [walletDetect, setWalletDetect] = useState({ status: 'idle' }); // idle|loading|done|error
  const [networkConfirmed, setNetworkConfirmed] = useState(false);
  const [detectedLabel, setDetectedLabel] = useState('');
  const [firstTime] = useState(() => {
    try { return !localStorage.getItem('nexastore_paid_once'); } catch { return true; }
  });
  const pollRef = useRef(null);
  const warnings = walletCheckoutWarnings(wallet);

  const WORKER_URL = 'https://nexapay-gateway.blacknick517.workers.dev';
  const PAY_ADDRESS = '0xF8720081dc56427AB7851fda9F05754304f0bfb2';

  const bg = dark ? 'bg-[#0f172a]' : 'bg-white';
  const text = dark ? 'text-white' : 'text-gray-900';
  const subtext = dark ? 'text-slate-400' : 'text-gray-500';
  const card = dark ? 'bg-white/5 border-white/10' : 'bg-gray-50 border-gray-200';

  useEffect(() => {
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, []);

  // Auto-detect wallet network on open + when user switches chain in extension
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setWalletDetect({ status: 'loading' });
      const res = await detectWalletNetwork();
      if (cancelled) return;
      if (!res.ok) {
        setWalletDetect({ status: 'error', reason: res.reason });
        setDetectedLabel(res.reason === 'no_provider' ? 'No browser wallet detected' : 'Could not read wallet network');
        return;
      }
      if (res.network) {
        setPayNetworkId(res.network.id);
        setDetectedLabel(`${res.network.name} (chain ${res.chainId})`);
        setNetworkConfirmed(false); // still require explicit confirm
        setWalletDetect({ status: 'done', supported: true, chainId: res.chainId, networkId: res.network.id });
      } else {
        setDetectedLabel(`Unsupported chain ${res.chainId} — pick a network below`);
        setNetworkConfirmed(false);
        setWalletDetect({ status: 'done', supported: false, chainId: res.chainId });
      }
    };
    run();
    const eth = getInjectedProvider();
    const onChain = () => { if (!cancelled) run(); };
    try {
      eth?.on?.('chainChanged', onChain);
    } catch {}
    return () => {
      cancelled = true;
      try { eth?.removeListener?.('chainChanged', onChain); } catch {}
    };
  }, []);

  const startPolling = (orderId, amount) => {
    if (!orderId) return;
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      try {
        // Prefer on-chain check, fall back to order status
        const checkUrl = WORKER_URL + '/api/check-payment?id=' + encodeURIComponent(orderId)
          + '&amount=' + encodeURIComponent(amount || lockedPrice)
          + '&network=' + encodeURIComponent(payNetworkId);
        let sd = await fetch(checkUrl).then(r => r.json()).catch(() => ({}));
        if (!sd.paid && !sd.status) {
          const st = await fetch(WORKER_URL + '/api/order-status?id=' + encodeURIComponent(orderId))
            .then(r => r.json()).catch(() => ({}));
          sd = st.order || st;
        }
        const status = (sd.status || sd.order?.status || '').toString().toLowerCase();
        if (sd.paid || status === 'paid' || status === 'completed' || status === 'success') {
          clearInterval(pollRef.current);
          setStage('done');
          try { localStorage.setItem('nexastore_paid_once', '1'); } catch {}
                    if (promoCode) {
            rememberPromo(promoCode);
            recordAffiliateSale({
              code: promoCode,
              appId: app.id,
              appName: app.name,
              amountUsdt: amount || lockedPrice,
              buyerId: profile?.id,
            });
          }
          if (session && profile) {
            markPurchased(app.id, profile.id);
            sbInsert('purchases', {     app_id: app.id,
              user_id: profile.id,
              amount_usdt: Number(amount || lockedPrice),
              order_id: orderId,
            }, session).catch(() => {});
          }
          setTimeout(() => onPaid && onPaid(app), 700);
        }
      } catch {}
    }, 8000);
  };

  /** Create order then open MetaMask send deep-link with receiver + amount filled */
  const startPayment = async () => {
    setError('');
    if (!networkConfirmed) {
      setError(`Confirm the network is correct (${payNetwork.name}) before continuing. If it is wrong, choose the correct network chip first.`);
      return;
    }
    setBusy(true);
    try {
      // Hard block if wallet network does not match confirmed selection
      const det = await detectWalletNetwork();
      if (det.ok && det.network && det.network.id !== payNetworkId) {
        setBusy(false);
        setNetworkConfirmed(false);
        setError(
          `Payment blocked: wallet is on ${det.network.name}, you confirmed ${payNetwork.name}. Choose your correct network below, confirm again, then pay.`
        );
        setDetectedLabel(`${det.network.name} (chain ${det.chainId})`);
        setWalletDetect({ status: 'done', supported: true, chainId: det.chainId, networkId: det.network.id });
        return;
      }
      if (det.ok && !det.network && det.chainId != null) {
        setBusy(false);
        setNetworkConfirmed(false);
        setError(
          `Payment blocked: wallet chain ${det.chainId} is not supported. Switch wallet to a supported network, pick that chip, confirm, then pay.`
        );
        setDetectedLabel(`Unsupported chain ${det.chainId}`);
        setWalletDetect({ status: 'done', supported: false, chainId: det.chainId });
        return;
      }
      if (!det.ok && det.reason === 'no_provider') {
        setBusy(false);
        setNetworkConfirmed(false);
        setError('Payment blocked: no browser wallet detected. Install MetaMask (or similar), switch to the confirmed network, then try again.');
        return;
      }
      const receiptEmail = (profile && profile.email) || `buyer-${Date.now()}@nexastore.app`;
      const payTo = (PAY_ADDRESS || NEXAPAY_DEPOSIT || '').trim();
      const r = await fetch(WORKER_URL + '/api/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: receiptEmail,
          amount: Number(lockedPrice),
          pay_to: payTo,
          app_id: app?.id || null,
          network: payNetworkId,
          chain_id: payNetwork.chainId,
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || data.error) {
        throw new Error(data.error || data.message || 'Could not create order');
      }
      // Worker returns { success, order: { id, ... } }
      const created = data.order || data;
      const orderId = created.id || data.orderId || data.id;
      if (!orderId) throw new Error('Order created but no id returned');
      const address = (created.pay_to || created.address || payTo || PAY_ADDRESS || NEXAPAY_DEPOSIT).trim();
      setOrder({ orderId, amount: lockedPrice, address });
      setStage('pay');
      startPolling(orderId, lockedPrice);
      // Browser extension only (MetaMask / Rabby / Coinbase / …) — no external download page
      const paid = await sendUsdtViaBrowserWallet(address, lockedPrice, payNetwork);
      if (paid.ok) {
        // keep polling for worker confirmation
      } else if (paid.reason !== 'rejected') {
        setError(paid.message || paid.reason || 'Could not start payment in wallet');
      }
    } catch (err) {
      setError(err.message || 'Payment setup failed');
    } finally {
      setBusy(false);
    }
  };

  const copyAddr = async () => {
    if (!order?.address) return;
    try {
      await navigator.clipboard.writeText(order.address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const linked = wallet && RECOMMENDED_WALLETS.find(w => w.id === wallet.provider || w.name === wallet.name);

  return (
    <div className="fixed inset-0 z-[160] flex items-center justify-center p-3 bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className={`w-full max-w-[480px] max-h-[92vh] overflow-auto rounded-2xl border shadow-2xl ${bg} ${dark ? 'border-white/10' : 'border-gray-200'}`}
        onClick={(e) => e.stopPropagation()}
        style={{ fontFamily: 'Inter, system-ui, sans-serif' }}
      >
        <div className={`sticky top-0 z-10 flex items-center justify-between px-4 py-3 border-b ${dark ? 'border-white/10 bg-[#0f172a]' : 'border-gray-100 bg-white'}`}>
          <div>
            <p className={`font-bold text-[15px] ${text}`}>Pay for {app?.name || 'App'}</p>
            <p className={`text-[11.5px] ${subtext}`}>NexaPay · USDT on Polygon</p>
          </div>
          <button type="button" onClick={onClose} className={`p-2 rounded-lg ${dark ? 'hover:bg-white/10' : 'hover:bg-gray-100'}`}>
            <X size={18} className={text} />
          </button>
        </div>

        <div className={`mx-4 mt-3 mb-2 rounded-xl border px-3 py-2.5 flex items-center gap-3 ${card}`}>
          <img
            src={app?.icon_url || app?.logo || '/vite.svg'}
            alt=""
            className="w-11 h-11 rounded-xl object-cover bg-slate-800"
            onError={(e) => { e.currentTarget.style.display = 'none'; }}
          />
          <div className="min-w-0 flex-1">
            <p className={`font-bold text-[13.5px] truncate ${text}`}>{app?.name}</p>
            <p className={`text-[11.5px] ${subtext}`}>{app?.category || 'App'}</p>
          </div>
          <div className="text-right">
            <p className="font-extrabold text-[15px] text-emerald-400">{lockedPrice}</p>
            <p className={`text-[10px] ${subtext}`}>USDT</p>
          </div>
        </div>

        {wallet ? (
          <div className={`mx-4 mb-2 rounded-xl px-3 py-2.5 flex items-center gap-2.5 border ${dark ? 'bg-emerald-500/10 border-emerald-500/25' : 'bg-emerald-50 border-emerald-100'}`}>
            <Wallet size={16} className="text-emerald-500 flex-shrink-0" />
            <div className="min-w-0 flex-1">
              <p className={`text-[12px] font-semibold ${dark ? 'text-emerald-300' : 'text-emerald-800'}`}>{wallet.name} · NexaStore wallet</p>
              <p className={`text-[11px] truncate ${subtext}`}>{wallet.address}</p>
            </div>
          </div>
        ) : (
          <button type="button" onClick={onNeedWallet}
            className={`mx-4 mb-2 w-[calc(100%-2rem)] rounded-xl border-2 border-dashed px-3 py-2.5 text-[12.5px] font-semibold flex items-center justify-center gap-2 ${dark ? 'border-violet-400/40 text-violet-300' : 'border-violet-300 text-violet-600'}`}>
            <Wallet size={15} /> Connect NexaStore wallet
          </button>
        )}

        <div className="px-4 pb-2">
          <div className={`rounded-2xl border overflow-hidden ${dark ? 'border-white/10 bg-[#0b1220]' : 'border-gray-200 bg-white'}`}>
            <div className={`px-4 py-3 border-b flex items-center justify-between ${dark ? 'border-white/5' : 'border-gray-100'}`}>
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center text-white text-xs font-bold">N</div>
                <span className={`text-sm font-semibold ${text}`}>NexaPay</span>
              </div>
              <span className="text-[10px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">USDT · Polygon</span>
            </div>

            {stage === 'form' && (
              <div className="px-4 py-4 space-y-3">
                <div className="flex justify-between items-baseline">
                  <div>
                    <p className={`text-xs ${subtext}`}>You pay</p>
                    <p className={`text-2xl font-bold tabular-nums ${text}`}>
                      {lockedPrice} <span className="text-sm font-semibold text-violet-400">USDT</span>
                    </p>
                  </div>
                  <p className={`text-[11px] text-right ${subtext}`}>
                    Network<br /><span className="text-purple-400 font-medium">Polygon</span>
                  </p>
                </div>

                {(parseFloat(app?.price) || 0) > 0 && (
                <div>
                  <label className={`block text-[11px] font-semibold mb-1 ${subtext}`}>Promo code (optional)</label>
                  <input
                    type="text"
                    value={promoCode}
                    onChange={(e) => {
                      const v = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
                      setPromoCode(v);
                      rememberPromo(v);
                    }}
                    placeholder="Code for this paid app"
                    className={`w-full px-3 py-2 rounded-xl text-[13px] font-mono tracking-wide focus:outline-none focus:ring-2 focus:ring-violet-500 ${dark ? 'bg-white/10 text-white placeholder-slate-500 border border-white/10' : 'bg-white border border-gray-200 text-gray-900'}`}
                  />
                  <p className={`text-[10.5px] mt-1 ${subtext}`}>Must match a live code for this app. Does not change the price.</p>
                </div>
                )}

                {firstTime && (
                  <div className={`rounded-xl border p-3 ${dark ? 'bg-violet-500/10 border-violet-500/25' : 'bg-violet-50 border-violet-100'}`}>
                    <p className={`text-[12.5px] font-bold ${dark ? 'text-violet-200' : 'text-violet-800'}`}>First time buying?</p>
                    <p className={`text-[11.5px] mt-1 leading-relaxed ${dark ? 'text-violet-200/80' : 'text-violet-700'}`}>
                      Follow this order: open your wallet → set network to <b>{payNetwork.name}</b> → buy at least <b>{lockedPrice} USDT</b> (+ a little {payNetwork.nativeSymbol} for gas) → come back and pay.
                    </p>
                    {onOpenTutorial && wallet && (
                      <button type="button" onClick={() => {
                        const w = RECOMMENDED_WALLETS.find(x => x.id === wallet.provider || x.name === wallet.name);
                        onOpenTutorial(w?.tutorialId || null, wallet.name);
                      }}
                        className={`mt-2 w-full py-2 rounded-lg text-[12px] font-bold flex items-center justify-center gap-1.5 ${dark ? 'bg-violet-500/25 text-violet-200' : 'bg-white text-violet-700 border border-violet-200'}`}>
                        <BookOpen size={13} /> Watch {wallet.name} tutorial
                      </button>
                    )}
                  </div>
                )}

                <div className={`rounded-xl border p-3 space-y-2 ${dark ? 'bg-white/5 border-white/10' : 'bg-gray-50 border-gray-200'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <p className={`text-[12px] font-bold ${text}`}>Payment network</p>
                    <button
                      type="button"
                      onClick={async () => {
                        setWalletDetect({ status: 'loading' });
                        setNetworkConfirmed(false);
                        const res = await detectWalletNetwork();
                        if (!res.ok) {
                          setWalletDetect({ status: 'error', reason: res.reason });
                          setDetectedLabel(res.reason === 'no_provider' ? 'No browser wallet detected' : 'Could not read wallet network');
                          return;
                        }
                        if (res.network) {
                          setPayNetworkId(res.network.id);
                          setDetectedLabel(`${res.network.name} (chain ${res.chainId})`);
                          setWalletDetect({ status: 'done', supported: true, chainId: res.chainId, networkId: res.network.id });
                        } else {
                          setDetectedLabel(`Unsupported chain ${res.chainId} — pick a supported network`);
                          setWalletDetect({ status: 'done', supported: false, chainId: res.chainId });
                        }
                      }}
                      className={`text-[11px] font-semibold px-2 py-1 rounded-lg ${dark ? 'bg-white/10 text-violet-200' : 'bg-violet-50 text-violet-700'}`}
                    >
                      {walletDetect.status === 'loading' ? 'Detecting…' : 'Detect wallet'}
                    </button>
                  </div>
                  <p className={`text-[11px] ${subtext}`}>
                    Auto-detect reads your browser wallet’s current chain. Gas uses {payNetwork.nativeSymbol} on {payNetwork.name}.
                  </p>
                  {detectedLabel && (
                    <p className={`text-[11.5px] font-semibold ${
                      walletDetect.supported === false ? 'text-amber-500' : (dark ? 'text-emerald-300' : 'text-emerald-700')
                    }`}>
                      {walletDetect.status === 'loading' ? 'Reading wallet…' : `Wallet: ${detectedLabel}`}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {NEXAPAY_NETWORKS.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => { setPayNetworkId(n.id); setNetworkConfirmed(false); setError(''); }}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                          payNetworkId === n.id
                            ? 'bg-violet-600 text-white border-violet-500'
                            : (dark ? 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50')
                        }`}
                      >
                        {n.name}
                      </button>
                    ))}
                  </div>
                  <label className={`flex items-start gap-2.5 mt-1 cursor-pointer rounded-xl border p-2.5 ${
                    networkConfirmed
                      ? (dark ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-emerald-300 bg-emerald-50')
                      : (dark ? 'border-white/15 bg-black/20' : 'border-gray-200 bg-white')
                  }`}>
                    <input
                      type="checkbox"
                      checked={networkConfirmed}
                      onChange={async (e) => {
                        const want = e.target.checked;
                        if (!want) {
                          setNetworkConfirmed(false);
                          setError('');
                          return;
                        }
                        setError('');
                        const det = await detectWalletNetwork();
                        if (det.ok && det.network && det.network.id !== payNetworkId) {
                          setNetworkConfirmed(false);
                          setError(
                            `Wallet is on ${det.network.name}, but you selected ${payNetwork.name}. Choose the correct network chip below (or switch your wallet), then confirm again.`
                          );
                          setDetectedLabel(`${det.network.name} (chain ${det.chainId})`);
                          setWalletDetect({ status: 'done', supported: true, chainId: det.chainId, networkId: det.network.id });
                          return;
                        }
                        if (det.ok && !det.network && det.chainId != null) {
                          setNetworkConfirmed(false);
                          setError(
                            `Wallet chain ${det.chainId} is not supported. Switch your wallet to Polygon, Ethereum, Arbitrum, Base, or BNB Chain, pick that chip, then confirm.`
                          );
                          setDetectedLabel(`Unsupported chain ${det.chainId}`);
                          setWalletDetect({ status: 'done', supported: false, chainId: det.chainId });
                          return;
                        }
                        setNetworkConfirmed(true);
                        setError('');
                      }}
                      className="mt-0.5 rounded border-gray-300 text-violet-600 focus:ring-violet-500"
                    />
                    <span className={`text-[12px] leading-snug ${text}`}>
                      <b>I confirm</b> this network is correct: <b>{payNetwork.name}</b>.
                      I will send <b>{lockedPrice} USDT</b> on that network only. If it is wrong, uncheck and choose the correct network.
                    </span>
                  </label>
                  {error && stage === 'form' && (
                    <p className="text-[12px] text-amber-800 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2 font-medium leading-snug">{error}</p>
                  )}
                </div>

                <div className={`rounded-xl border p-3 space-y-2 ${dark ? 'bg-white/5 border-white/10' : 'bg-gray-50 border-gray-200'}`}>
                  <p className={`text-[12px] font-bold ${text}`}>1. Open wallet · {payNetwork.name} · buy USDT</p>
                  <ol className={`text-[11.5px] space-y-1 list-decimal list-inside leading-relaxed ${subtext}`}>
                    <li>Open <b className={text}>{wallet?.name || 'your wallet'}</b></li>
                    <li>Set network to <b className={text}>{payNetwork.name}</b></li>
                    <li>Buy at least <b className={text}>{lockedPrice} USDT</b> on {payNetwork.name}</li>
                    <li>Come back here when balances are ready</li>
                  </ol>
                  {warnings?.length > 0 && (
                    <div className={`mt-2 rounded-lg px-2.5 py-2 text-[11px] space-y-1 ${dark ? 'bg-amber-500/10 text-amber-100 border border-amber-500/20' : 'bg-amber-50 text-amber-900 border border-amber-100'}`}>
                      <p className="font-bold">{wallet?.name || 'Wallet'} warnings</p>
                      {warnings.map((w, i) => <p key={i}>• {w}</p>)}
                    </div>
                  )}
                  <a
                    href={walletBuyOpenUrl(wallet)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 rounded-xl text-[12.5px] font-bold text-white bg-gradient-to-r from-emerald-500 to-teal-600 flex items-center justify-center gap-2"
                  >
                    Open {wallet?.name || 'wallet'} to buy USDT <ExternalLink size={13} />
                  </a>
                </div>

                <div className={`rounded-xl border p-3 space-y-2 ${dark ? 'bg-white/5 border-white/10' : 'bg-gray-50 border-gray-200'}`}>
                  <p className={`text-[12px] font-bold ${text}`}>2. Pay in this browser</p>
                  <p className={`text-[11.5px] leading-relaxed ${subtext}`}>
                    Creates your order and opens your <b className={text}>browser wallet extension</b> with {lockedPrice} USDT on {payNetwork.name} to NexaPay — no extra download pages.
                  </p>
                  {error && <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2 text-center leading-snug">{error}</p>}
                  <button
                    type="button"
                    onClick={startPayment}
                    disabled={busy || !networkConfirmed}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-violet-600 to-violet-500 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {busy ? <Loader2 size={16} className="animate-spin" /> : null}
                    {busy ? 'Opening wallet…' : (!networkConfirmed ? 'Confirm network first' : `Pay on ${payNetwork.name}`)}
                  </button>
                </div>

                <button type="button" onClick={() => setShowSupport(true)}
                  className={`w-full text-[12px] font-semibold py-2 rounded-xl flex items-center justify-center gap-1.5 ${dark ? 'text-cyan-300 hover:bg-white/5' : 'text-cyan-700 hover:bg-cyan-50'}`}>
                  <MessageCircle size={14} /> Support / feedback
                </button>

                <p className={`text-[10px] text-center ${subtext}`}>Crypto only · No KYC · Non-custodial · USDT on {payNetwork.name}</p>
              </div>
            )}

            {stage === 'pay' && order && (
              <div className="px-4 py-4 space-y-3">
                <p className={`text-xs text-center ${subtext}`}>Send exactly</p>
                <p className="text-center text-2xl font-black text-emerald-400">{order.amount} USDT</p>
                <p className="text-center text-[11px] text-violet-300 font-semibold">on {payNetwork.name} only</p>

                <div className={`rounded-xl border p-3 ${dark ? 'bg-slate-900 border-white/10' : 'bg-gray-50 border-gray-200'}`}>
                  <p className={`text-[10px] mb-1 ${subtext}`}>Deposit address (Polygon)</p>
                  <p className="font-mono text-[11px] text-emerald-400 break-all select-all leading-relaxed">{order.address}</p>
                  <button
                    type="button"
                    onClick={copyAddr}
                    className="mt-2 w-full py-2 rounded-lg text-[12px] font-semibold bg-slate-700 text-white hover:bg-slate-600"
                  >
                    {copied ? 'Copied!' : 'Copy address'}
                  </button>
                </div>

                {error && (
                  <p className="text-xs text-amber-300 text-center leading-relaxed px-1">{error}</p>
                )}

                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setError('');
                    setBusy(true);
                    try {
                      const addr = order.address || PAY_ADDRESS || NEXAPAY_DEPOSIT;
                      const amt = order.amount || lockedPrice;
                      const res = await sendUsdtViaBrowserWallet(addr, amt, payNetwork);
                      if (res.ok) {
                        setError('');
                        return;
                      }
                      if (res.reason === 'rejected') {
                        setError('You cancelled in the wallet. Tap Pay again when ready.');
                        return;
                      }
                      setError(res.message || 'Could not complete payment in wallet');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-violet-600 to-orange-500 text-sm font-bold text-white flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50"
                >
                  {busy ? <Loader2 size={16} className="animate-spin" /> : <Wallet size={16} />}
                  {busy ? 'Waiting for wallet…' : `Pay ${order.amount || lockedPrice} USDT in browser wallet`}
                </button>
                <p className={`text-[11px] text-center leading-relaxed ${subtext}`}>
                  Uses your installed extension (MetaMask, Rabby, Coinbase, Brave…). Confirms <b>{order.amount || lockedPrice} USDT</b> on <b>Polygon</b> to NexaPay — no extra tabs.
                </p>

                <div className={`rounded-lg px-2.5 py-2 text-[11px] text-center font-medium ${dark ? 'bg-amber-500/10 text-amber-200 border border-amber-500/20' : 'bg-amber-50 text-amber-800 border border-amber-100'}`}>
                  Need USDT + a little POL for gas on <b>Polygon</b>. Other networks = lost funds.
                </div>

                <p className={`text-[11px] text-center flex items-center justify-center gap-2 ${subtext}`}>
                  <Loader2 size={14} className="animate-spin" /> Waiting for payment…
                </p>
                {order.orderId && (
                  <p className={`text-[10px] text-center font-mono ${subtext}`}>Order {order.orderId}</p>
                )}

                <button
                  type="button"
                  onClick={() => setShowSupport(true)}
                  className={`w-full text-[12px] font-semibold py-2 rounded-xl flex items-center justify-center gap-1.5 ${dark ? 'text-cyan-300 hover:bg-white/5' : 'text-cyan-700'}`}
                >
                  <MessageCircle size={14} /> Support / feedback
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className={`w-full py-2.5 rounded-xl text-[13px] font-semibold border ${dark ? 'border-white/15 text-slate-300 hover:bg-white/5' : 'border-gray-200 text-gray-700 hover:bg-gray-50'}`}
                >
                  Cancel payment
                </button>
              </div>
            )}

            {stage === 'done' && (
              <div className="px-4 py-8 text-center space-y-2">
                <CheckCircle2 size={40} className="mx-auto text-emerald-400" />
                <p className={`font-bold text-[15px] ${text}`}>Payment confirmed</p>
                <p className={`text-[12.5px] ${subtext}`}>Unlocking your app…</p>
              </div>
            )}
          </div>
        </div>

        <div className="px-4 pb-3 space-y-2 mt-2">
          {(wallet?.provider || wallet?.name) && onOpenTutorial && (
            <button
              type="button"
              onClick={() => {
                const w = RECOMMENDED_WALLETS.find(x => x.id === wallet.provider || x.name === wallet.name);
                onOpenTutorial(w?.tutorialId || null, wallet.name);
              }}
              className={`w-full text-[12px] font-semibold py-2 rounded-xl flex items-center justify-center gap-1.5 ${dark ? 'bg-white/10 text-violet-300' : 'bg-violet-50 text-violet-700'}`}
            >
              <BookOpen size={13} /> How to pay with {wallet.name}
            </button>
          )}
          {onOpenTutorials && (
            <button
              type="button"
              onClick={onOpenTutorials}
              className={`w-full text-[12px] font-semibold py-2 rounded-xl ${dark ? 'text-slate-400 hover:text-white' : 'text-gray-500'}`}
            >
              Browse all wallet tutorials
            </button>
          )}
          <p className={`text-[11px] text-center ${subtext}`}>Powered by NexaPay · Send USDT on Polygon to complete payment</p>
        </div>
      </div>
      {showSupport && (
        <SupportAssistant
          dark={dark}
          wallet={wallet}
          orderId={order?.orderId}
          onClose={() => setShowSupport(false)}
          onOpenTutorial={wallet && onOpenTutorial ? () => {
            setShowSupport(false);
            const w = RECOMMENDED_WALLETS.find(x => x.id === wallet.provider || x.name === wallet.name);
            onOpenTutorial(w?.tutorialId || null, wallet.name);
          } : onOpenTutorials}
        />
      )}
    </div>
  );
}



function AffiliateDashboard({ session, profile, onClose, dark, showToast, paidApps = [], portal = false }) {
  const text = dark ? 'text-white' : 'text-gray-900';
  const subtext = dark ? 'text-slate-400' : 'text-gray-500';
  const card = dark ? 'bg-white/5 border-white/10' : 'bg-white border-gray-100';
  const border = dark ? 'border-white/10' : 'border-gray-100';
  const bg = dark ? 'bg-[#0a0e27]' : 'bg-white';
  const [aff, setAff] = useState(null);
  const [loading, setLoading] = useState(true);
  const [applyBusy, setApplyBusy] = useState(false);
  const [wallet, setWallet] = useState('');
  const [busy, setBusy] = useState(false);
  const [genBusy, setGenBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState('overview');
  const [selectedAppId, setSelectedAppId] = useState('');
  const [myCodes, setMyCodes] = useState([]);

  const refreshCodes = () => {
    if (!profile?.id) return setMyCodes([]);
    setMyCodes(loadAffiliateCodes().filter((c) => c.affiliateUserId === profile.id));
  };

  const reload = async () => {
    setLoading(true);
    try {
      const a = await ensureAffiliateForUser(profile, session);
      setAff(a);
      setWallet(a?.wallet || '');
      refreshCodes();
      if (paidApps.length && !selectedAppId) setSelectedAppId(paidApps[0].id);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    reload();
  }, [profile?.id, session, paidApps.length]);

  const status = aff?.status || null;
  const selectedApp = paidApps.find((a) => a.id === selectedAppId) || null;
  const liveForApp = selectedApp && profile?.id ? getLiveCodeForApp(profile.id, selectedApp.id) : null;
  const allSales = useMemo(() => {
    if (!profile?.id) return [];
    return loadAttributions().filter((r) => r.affiliateUserId === profile.id);
  }, [profile?.id, myCodes.length, aff?.status]);
  const totalCredit = allSales.reduce((s, r) => s + (parseFloat(r.creditUsdt) || 0), 0);
  const chart = useMemo(() => {
    const byDay = {};
    for (const r of allSales) {
      const day = (r.createdAt || '').slice(0, 10) || 'unknown';
      if (!byDay[day]) byDay[day] = { day, credit: 0, sales: 0 };
      byDay[day].credit += parseFloat(r.creditUsdt) || 0;
      byDay[day].sales += 1;
    }
    return Object.values(byDay).sort((a, b) => a.day.localeCompare(b.day));
  }, [allSales]);
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://app.nexapulse.pro';

  const onApply = async () => {
    setApplyBusy(true);
    try {
      const a = await applyAffiliateForUser(profile, session);
      setAff(a);
      showToast?.("You're in — affiliate account is active. Generate a code and share your link.", "success");
    } catch (e) {
      showToast?.(e.message || 'Could not apply', 'error');
    } finally {
      setApplyBusy(false);
    }
  };

  const onGenerate = async () => {
    setGenBusy(true);
    try {
      if (!selectedApp) throw new Error('Select a paid app first.');
      const next = await generateAffiliateCodeForUser(profile, session, selectedApp);
      refreshCodes();
      showToast?.(`Code ${next.code} for ${selectedApp.name} is live — share your link`, 'success');
    } catch (e) {
      showToast?.(e.message || 'Could not generate code', 'error');
    } finally {
      setGenBusy(false);
    }
  };

  const saveWallet = async () => {
    if (!aff) return;
    setBusy(true);
    try {
      const list = loadLocalAffiliates().map((a) =>
        a.userId === profile.id ? { ...a, wallet: wallet.trim() } : a
      );
      saveLocalAffiliates(list);
      setAff((x) => ({ ...x, wallet: wallet.trim() }));
      if (session) {
        await sbUpdate('affiliates', { payout_wallet: wallet.trim() }, { user_id: profile.id }, session).catch(() => {});
      }
      showToast?.('Payout wallet saved', 'success');
    } catch (e) {
      showToast?.(e.message || 'Save failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const copy = async (val) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(val);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  const shellClass = portal
    ? `min-h-screen overflow-auto ${dark ? 'bg-[#050505]' : bg}`
    : `fixed inset-0 z-[120] overflow-auto ${bg}`;

  return (
    <div className={shellClass} style={{ fontFamily: "'Inter', sans-serif" }}>
      <div className={`sticky top-0 z-10 border-b px-4 py-3 flex items-center gap-3 ${portal ? 'bg-[#050505]/95 border-white/10' : `${bg} ${border}`}`}>
        {portal ? (
          <a href="/" className="text-[12px] font-semibold text-zinc-400 hover:text-white px-2 py-1.5 rounded-lg border border-white/10 mr-1">Store</a>
        ) : (
          <button type="button" onClick={onClose} className={`p-2 -ml-2 rounded-lg hover:bg-gray-100 ${text}`}>
            <ArrowLeft size={20} />
          </button>
        )}
        <div className="min-w-0 flex-1 flex items-center gap-2">
          {portal && (
            <img src="/branding/nexapulse-seal.png" alt="" className="w-8 h-8 rounded-full object-cover shrink-0" />
          )}
          <div className="min-w-0">
            <p className={`font-bold text-[15px] ${portal ? 'text-white' : text}`}>Partners</p>
            <p className={`text-[11.5px] ${portal ? 'text-zinc-400' : subtext}`}>Apply · wait for approval · then codes &amp; earnings</p>
          </div>
        </div>
      </div>

      <div className="p-4 max-w-2xl mx-auto space-y-4 pb-16">
        {loading ? (
          <p className={`text-[13px] ${subtext}`}>Loading…</p>
        ) : !aff ? (
          <div className="space-y-4">
            <div className={`rounded-2xl border p-5 space-y-3 ${card} ${border}`}>
              <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-600">NexaStore affiliates</p>
              <p className={`font-extrabold text-[20px] leading-tight ${text}`}>Earn when people buy apps you promote</p>
              <p className={`text-[13px] ${subtext}`}>
                Share checkout links for paid apps. When a buyer pays with your code, you earn a credit on that sale.
                No pay-per-view, no fake traffic.
              </p>
            </div>
            <div className={`rounded-2xl border p-5 space-y-3 ${card} ${border}`}>
              <p className={`font-bold text-[14px] ${text}`}>Benefits</p>
              <ul className={`space-y-2.5 text-[13px] ${subtext}`}>
                <li className="flex gap-2"><span className="text-emerald-500 font-bold">✓</span> <span><b className={text}>~10% credit</b> on confirmed paid purchases attributed to your code</span></li>
                <li className="flex gap-2"><span className="text-emerald-500 font-bold">✓</span> <span><b className={text}>Per-app checkout codes</b> for paid listings only (not free apps)</span></li>
                <li className="flex gap-2"><span className="text-emerald-500 font-bold">✓</span> <span><b className={text}>Copyable links</b> you can post on X, groups, or your site</span></li>
                <li className="flex gap-2"><span className="text-emerald-500 font-bold">✓</span> <span><b className={text}>Earnings chart</b> after you are approved</span></li>
                <li className="flex gap-2"><span className="text-emerald-500 font-bold">✓</span> <span><b className={text}>Polygon USDT</b> payout wallet you control</span></li>
              </ul>
            </div>
            <div className={`rounded-2xl border p-5 space-y-3 ${card} ${border}`}>
              <p className={`font-bold text-[14px] ${text}`}>How it works</p>
              <ol className={`list-decimal pl-5 space-y-1.5 text-[13px] ${subtext}`}>
                <li>Join with this account — approved instantly</li>
                <li>Generate a promo code for a paid app</li>
                <li>Share your link; earn 10% on confirmed sales</li>
              </ol>
              <p className={`text-[12px] ${subtext}`}>No waiting for review. You can generate codes as soon as you join.</p>
              <button type="button" disabled={applyBusy} onClick={onApply}
                className="w-full py-3.5 rounded-xl font-bold text-[14px] text-white bg-gradient-to-r from-emerald-500 to-teal-600 disabled:opacity-50">
                {applyBusy ? 'Joining…' : 'Join the affiliate program'}
              </button>
              <p className={`text-[11px] text-center ${subtext}`}>By joining you agree to promote honestly — no bots or misleading claims.</p>
            </div>
          </div>
        ) : status === 'pending' ? (
          <div className={`rounded-2xl border p-5 space-y-3 ${card} ${border}`}>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700">Almost ready</span>
            <p className={`font-extrabold text-[16px] ${text}`}>Activate your affiliate account</p>
            <p className={`text-[13px] ${subtext}`}>
              New signups are approved automatically. Tap below to activate and unlock codes.
            </p>
            <p className={`text-[12px] ${subtext}`}>Email: {aff.email || profile.email}</p>
            <button type="button" disabled={applyBusy} onClick={onApply}
              className="w-full py-3 rounded-xl font-bold text-[14px] text-white bg-gradient-to-r from-emerald-500 to-teal-600 disabled:opacity-50">
              {applyBusy ? 'Activating…' : 'Activate now'}
            </button>
          </div>
        ) : status === 'rejected' || status === 'blocked' ? (
          <div className={`rounded-2xl border p-5 space-y-2 ${card} ${border}`}>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-red-500/15 text-red-600">{status}</span>
            <p className={`font-extrabold text-[16px] ${text}`}>Not approved</p>
            <p className={`text-[13px] ${subtext}`}>
              {status === 'blocked' ? 'This affiliate account is blocked.' : 'Your application was rejected.'}
              {' '}Contact support if you need more information.
            </p>
          </div>
        ) : (
          <>
            <div className={`flex gap-1 border-b overflow-x-auto -mx-4 px-4 ${border}`}>
              {[
                { id: 'overview', label: 'Overview', icon: BarChart3 },
                { id: 'links', label: 'Code & links', icon: Share2 },
                { id: 'earnings', label: 'Earnings', icon: DollarSign },
                { id: 'wallet', label: 'Wallet', icon: Wallet },
              ].map(({ id, label, icon: Icon }) => (
                <button key={id} type="button" onClick={() => setTab(id)}
                  className={`flex items-center gap-1.5 px-3 py-3 text-[13px] font-semibold border-b-2 whitespace-nowrap ${tab === id ? 'border-violet-500 text-violet-500' : `border-transparent ${subtext}`}`}>
                  <Icon size={14} /> {label}
                </button>
              ))}
            </div>

            {tab === 'overview' && (
              <>
                <div className={`rounded-2xl border p-4 ${card} ${border}`}>
                  <p className={`text-[11px] font-bold uppercase ${subtext}`}>Status</p>
                  <p className="text-[13px] font-bold text-emerald-600 mt-1">Active</p>
                  <p className={`text-[12.5px] mt-2 ${subtext}`}>
                    {myCodes.some((c) => !isCodeExpired(c))
                      ? `${myCodes.filter((c) => !isCodeExpired(c)).length} live code(s). Manage under Code & links.`
                      : 'No live codes yet. Open Code & links, pick a paid app, Generate.'}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className={`rounded-2xl border p-4 ${card} ${border}`}>
                    <p className={`text-[11px] ${subtext}`}>Attributed sales</p>
                    <p className={`text-2xl font-extrabold ${text}`}>{allSales.length}</p>
                  </div>
                  <div className={`rounded-2xl border p-4 ${card} ${border}`}>
                    <p className={`text-[11px] ${subtext}`}>Total credit</p>
                    <p className="text-2xl font-extrabold text-emerald-500">{totalCredit.toFixed(2)} USDT</p>
                  </div>
                </div>
                <div className={`rounded-2xl border p-4 ${card} ${border}`}>
                  <p className={`font-bold text-[13px] mb-2 ${text}`}>Earnings chart</p>
                  {chart.length === 0 ? (
                    <p className={`text-[12px] py-8 text-center ${subtext}`}>No earnings yet</p>
                  ) : (
                    <div className="h-48 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chart}>
                          <CartesianGrid strokeDasharray="3 3" stroke={dark ? 'rgba(255,255,255,0.08)' : '#e5e7eb'} />
                          <XAxis dataKey="day" tick={{ fontSize: 10, fill: dark ? '#94a3b8' : '#6b7280' }} />
                          <YAxis tick={{ fontSize: 10, fill: dark ? '#94a3b8' : '#6b7280' }} />
                          <Tooltip contentStyle={{ borderRadius: 12, border: 'none', background: dark ? '#12172f' : '#fff' }} formatter={(v) => [`${Number(v).toFixed(2)} USDT`, 'Credit']} />
                          <Bar dataKey="credit" fill="#10b981" radius={[8, 8, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </>
            )}

            {tab === 'links' && (
              <>
                <div className={`rounded-2xl border p-4 space-y-3 ${card} ${border}`}>
                  <p className={`font-bold text-[14px] ${text}`}>Checkout codes (paid apps only)</p>
                  {paidApps.length === 0 ? (
                    <p className={`text-[13px] ${subtext}`}>No paid apps in the catalog.</p>
                  ) : (
                    <>
                      <select value={selectedAppId} onChange={(e) => setSelectedAppId(e.target.value)}
                        className={`w-full px-3 py-2.5 rounded-xl text-[13px] ${dark ? 'bg-black/30 text-white border border-white/10' : 'bg-gray-50 border border-gray-200'}`}>
                        {paidApps.map((a) => (
                          <option key={a.id} value={a.id}>{a.name} · {formatPrice(a.price)}</option>
                        ))}
                      </select>
                      {liveForApp ? (
                        <>
                          <p className={`text-[28px] font-black tracking-widest ${text}`}>{liveForApp.code}</p>
                          <p className={`text-[12px] ${subtext}`}>For {liveForApp.appName} · expires {new Date(liveForApp.expiresAt).toLocaleString()}</p>
                          <button type="button" onClick={() => copy(liveForApp.code)} className="text-[12px] font-bold text-violet-600">
                            {copied === liveForApp.code ? 'Copied' : 'Copy code'}
                          </button>
                        </>
                      ) : (
                        <button type="button" disabled={genBusy || !selectedApp} onClick={onGenerate}
                          className="w-full py-3 rounded-xl font-bold text-[14px] text-white bg-gradient-to-r from-blue-600 to-violet-600 disabled:opacity-50">
                          {genBusy ? 'Generating…' : `Generate code for ${selectedApp?.name || 'app'}`}
                        </button>
                      )}
                    </>
                  )}
                </div>
                <div className={`rounded-2xl border p-4 space-y-3 ${card} ${border}`}>
                  <p className={`font-bold text-[14px] ${text}`}>Your codes</p>
                  {myCodes.length === 0 ? (
                    <p className={`text-[12px] ${subtext}`}>None yet.</p>
                  ) : myCodes.slice().reverse().map((c) => {
                    const live = !isCodeExpired(c);
                    const appLink = `${origin}/?app=${encodeURIComponent(c.appId)}&promo=${encodeURIComponent(c.code)}`;
                    return (
                      <div key={c.code + c.appId} className={`rounded-xl p-3 ${dark ? 'bg-black/30' : 'bg-gray-50'}`}>
                        <p className={`font-bold text-[13px] ${text}`}>{c.code} <span className={`text-[11px] ${live ? 'text-emerald-500' : 'text-red-500'}`}>{live ? 'live' : 'expired'}</span></p>
                        <p className={`text-[11px] ${subtext}`}>{c.appName}</p>
                        {live && (
                          <button type="button" onClick={() => copy(appLink)} className="text-[11px] font-bold text-violet-600 mt-1">
                            {copied === appLink ? 'Copied' : 'Copy checkout link'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {tab === 'earnings' && (
              <div className={`rounded-2xl border p-4 ${card} ${border}`}>
                <p className={`font-bold text-[14px] mb-1 ${text}`}>Earnings over time</p>
                <p className={`text-[12px] mb-3 ${subtext}`}>{allSales.length} sales · {totalCredit.toFixed(2)} USDT credit</p>
                {chart.length === 0 ? (
                  <p className={`text-[12px] py-10 text-center ${subtext}`}>No attributed sales yet</p>
                ) : (
                  <div className="h-56 w-full mb-4">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chart}>
                        <CartesianGrid strokeDasharray="3 3" stroke={dark ? 'rgba(255,255,255,0.08)' : '#e5e7eb'} />
                        <XAxis dataKey="day" tick={{ fontSize: 10, fill: dark ? '#94a3b8' : '#6b7280' }} />
                        <YAxis tick={{ fontSize: 10, fill: dark ? '#94a3b8' : '#6b7280' }} />
                        <Tooltip contentStyle={{ borderRadius: 12, border: 'none', background: dark ? '#12172f' : '#fff' }} formatter={(v) => [`${Number(v).toFixed(2)} USDT`, 'Credit']} />
                        <Bar dataKey="credit" fill="#10b981" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            )}

            {tab === 'wallet' && (
              <div className={`rounded-2xl border p-4 space-y-3 ${card} ${border}`}>
                <p className={`font-bold text-[14px] ${text}`}>Payout wallet</p>
                <input value={wallet} onChange={(e) => setWallet(e.target.value)} placeholder="0x…"
                  className={`w-full px-3 py-2.5 rounded-xl text-[13px] ${dark ? 'bg-black/30 text-white border border-white/10' : 'bg-gray-50 border border-gray-200'}`} />
                <button type="button" disabled={busy} onClick={saveWallet}
                  className="w-full py-3 rounded-xl font-bold text-[14px] text-white bg-emerald-600 disabled:opacity-50">
                  {busy ? 'Saving…' : 'Save wallet'}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function ProfileView({ session, profile, wallet, onConnectWallet, onDisconnectWallet, onOpenAdmin, onOpenDeveloper, onOpenTutorials, onOpenTutorial, onSignOut, onOpenAuth, onProfileUpdated, dark, onToggleTheme }) {
  const purchases = profile ? (getPurchases()[profile.id] || []) : [];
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
          <p className={`text-[13px] ${subtext} mb-5`}>Sign in to manage your account, crypto wallet, and purchases.</p>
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
                    setLocalDevProfile(profile.id, { ...(getLocalDevProfile(profile.id) || {}), developer_name: name });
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
                <p className={`font-extrabold text-[16px] ${text} truncate`}>{publicDevName(profile) || profile.display_name || profile.email?.split('@')[0] || 'User'}</p>
                <p className={`text-[13px] ${subtext} truncate`}>{profile.email}</p>
              </div>
              <button type="button" title="Edit display name" onClick={() => {
                setNameDraft(publicDevName(profile) || profile.display_name || '');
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

      {/* Crypto account CTA — primary message */}
      <div className={`rounded-2xl border overflow-hidden ${dark ? 'border-emerald-500/30 bg-gradient-to-br from-emerald-500/15 to-teal-600/10' : 'border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50'}`}>
        <div className="p-5">
          <div className="flex items-start gap-3 mb-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center flex-shrink-0">
              <Wallet size={20} className="text-white" />
            </div>
            <div>
              <p className={`font-extrabold text-[15px] leading-snug ${dark ? 'text-emerald-200' : 'text-emerald-900'}`}>
                Create a crypto account now if you ever plan to buy anything from NexaStore
              </p>
              <p className={`text-[12.5px] mt-1.5 ${dark ? 'text-emerald-300/80' : 'text-emerald-800/80'}`}>
                NexaStore accepts <span className="font-bold">USDT only</span>. Connect a wallet once — then you can unlock paid apps anytime.
              </p>
            </div>
          </div>

          {wallet ? (
            <div className={`rounded-xl px-3.5 py-3 flex items-center gap-3 mb-3 ${dark ? 'bg-black/20' : 'bg-white/80 border border-emerald-100'}`}>
              <CheckCircle2 size={18} className="text-emerald-500 flex-shrink-0" />
              <div className="min-w-0 flex-1">
                <p className={`text-[13px] font-bold ${text}`}>{wallet.name} connected</p>
                <p className={`text-[11.5px] truncate ${subtext}`}>{wallet.address}</p>
              </div>
              <button onClick={onDisconnectWallet} className={`text-[12px] font-semibold px-2.5 py-1.5 rounded-lg ${dark ? 'bg-white/10 text-white hover:bg-white/15' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}>
                Disconnect
              </button>
            </div>
          ) : (
            <button onClick={onConnectWallet}
              className="w-full py-3 rounded-xl font-bold text-[14px] text-white bg-gradient-to-r from-emerald-500 to-teal-600 hover:opacity-90 flex items-center justify-center gap-2">
              <Wallet size={16} /> Create crypto account
            </button>
          )}
        </div>
      </div>

      {/* Recommended wallets catalog */}
      <div>
        <p className={`text-[12px] font-bold uppercase tracking-wider mb-2.5 ${subtext}`}>Recommended wallets</p>
        <p className={`text-[13px] mb-3 ${subtext}`}>Open one of these to create or manage your USDT wallet, then connect it above.</p>
        <div className="space-y-2">
          {RECOMMENDED_WALLETS.map(w => (
            <div key={w.id} className={`rounded-xl border px-3.5 py-3 flex items-start gap-3 ${card}`}>
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${dark ? 'bg-violet-500/20 text-violet-300' : 'bg-violet-50 text-violet-600'}`}>
                <Wallet size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className={`font-bold text-[13.5px] ${text}`}>{w.name}</p>
                  {w.recommended && (
                    <span className={`text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-md ${dark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-50 text-emerald-700'}`}>Recommended</span>
                  )}
                </div>
                <p className={`text-[12px] mt-0.5 ${subtext}`}>{w.desc}</p>
                <p className={`text-[11px] mt-1 font-medium ${dark ? 'text-violet-300' : 'text-violet-600'}`}>{w.networks}</p>
              </div>
              <div className="flex flex-col gap-1.5 flex-shrink-0">
                <a href={w.url} target="_blank" rel="noopener noreferrer"
                  className={`inline-flex items-center gap-1 text-[12px] font-semibold px-2.5 py-1.5 rounded-lg ${chip} hover:opacity-80`}>
                  Open <ExternalLink size={12} />
                </a>
                {w.tutorialId && onOpenTutorial && (
                  <button type="button" onClick={() => onOpenTutorial(w.tutorialId, w.name)}
                    className={`inline-flex items-center gap-1 text-[11.5px] font-semibold px-2.5 py-1.5 rounded-lg ${dark ? 'bg-violet-500/20 text-violet-300' : 'bg-violet-50 text-violet-700'}`}>
                    <BookOpen size={12} /> Tutorial
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Purchases summary */}
      <div className={`rounded-2xl border p-5 ${card}`}>
        <p className={`font-bold text-[14px] ${text} mb-1`}>Your purchases</p>
        <p className={`text-[12.5px] ${subtext} mb-3`}>
          {purchases.length === 0
            ? 'No paid apps yet. When you buy with USDT, they’ll show up here.'
            : `${purchases.length} app${purchases.length === 1 ? '' : 's'} unlocked with USDT.`}
        </p>
        {purchases.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {purchases.map(id => (
              <span key={id} className={`text-[11px] font-mono px-2 py-1 rounded-md ${chip}`}>{String(id).slice(0, 8)}…</span>
            ))}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="space-y-2">
        {onOpenTutorials && (
          <button onClick={onOpenTutorials}
            className={`w-full flex items-center justify-between px-4 py-3.5 rounded-2xl border ${card} hover:opacity-90`}>
            <span className={`flex items-center gap-3 font-semibold text-[14px] ${text}`}>
              <BookOpen size={18} className="text-violet-500" /> Wallet & USDT tutorials
            </span>
            <ChevronRight size={17} className={subtext} />
          </button>
        )}
        <button type="button" onClick={() => setShowSupport(true)}
          className={`w-full flex items-center justify-between px-4 py-3.5 rounded-2xl border ${card} hover:opacity-90`}>
          <span className={`flex items-center gap-3 font-semibold text-[14px] ${text}`}>
            <MessageCircle size={18} className="text-cyan-500" /> Support & feedback
          </span>
          <ChevronRight size={17} className={subtext} />
        </button>
        <button onClick={onOpenDeveloper}
          className={`w-full flex items-center justify-between px-4 py-3.5 rounded-2xl border ${card} hover:opacity-90`}>
          <span className={`flex items-center gap-3 font-semibold text-[14px] ${text}`}>
            <Code size={18} className="text-violet-500" /> {isDeveloperAccount(profile) ? 'Developer Console' : 'Become a Developer'}
          </span>
          <ChevronRight size={17} className={subtext} />
        </button>
        {profile.is_owner && (
          <button onClick={onOpenAdmin}
            className={`w-full flex items-center justify-between px-4 py-3.5 rounded-2xl border ${card} hover:opacity-90`}>
            <span className={`flex items-center gap-3 font-semibold text-[14px] ${text}`}>
              <ShieldCheck size={18} className="text-violet-500" /> Admin Dashboard
            </span>
            <ChevronRight size={17} className={subtext} />
          </button>
        )}
<div className={`rounded-2xl border p-4 ${card}`}>
          <p className={`text-[12px] font-bold uppercase tracking-wider mb-2 ${subtext}`}>Trust &amp; policies</p>
          <div className="flex flex-wrap gap-2">
            {[
              ['About', '/about/'],
              ['Payments', '/payments/'],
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
        <SupportAssistant
          dark={dark}
          wallet={wallet}
          onClose={() => setShowSupport(false)}
          onOpenTutorial={onOpenTutorial && wallet ? () => {
            setShowSupport(false);
            const w = RECOMMENDED_WALLETS.find(x => x.id === wallet.provider || x.name === wallet.name);
            onOpenTutorial(w?.tutorialId || null, wallet.name);
          } : onOpenTutorials}
        />
      )}
    </div>
  );
}

function DevConsole({ session, profile, onClose, onPublished, dark, showToast, onProfileUpdated }) {
  const [tab, setTab] = useState('overview');
  const [myApps, setMyApps] = useState([]);
  const [payoutWallet, setPayoutWallet] = useState(profile?.payout_wallet || '');
  const [walletMsg, setWalletMsg] = useState('');
  const [walletSaving, setWalletSaving] = useState(false);
  const [earnings, setEarnings] = useState([]);
  const [totalEarned, setTotalEarned] = useState(0);
  const [sales, setSales] = useState([]);

  const [appsLoading, setAppsLoading] = useState(true);
  const [formData, setFormData] = useState({ name: '', tagline: '', description: '', category: 'Tools', price: '0', version: '1.0.0', releaseNotes: '' });
  const [appFile, setAppFile] = useState(null);
  const [logoFile, setLogoFile] = useState(null);
  const [screenshots, setScreenshots] = useState([]);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [editingApp, setEditingApp] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', tagline: '', description: '', category: 'Tools', price: '0', version: '1.0.0', releaseNotes: '' });
  const [editSaving, setEditSaving] = useState(false);
  const [editLogoFile, setEditLogoFile] = useState(null);
  const [editScreenshots, setEditScreenshots] = useState([]);
  const [editSsSlots, setEditSsSlots] = useState([]);
  const [editAppFile, setEditAppFile] = useState(null);
  const [setupName, setSetupName] = useState('');
  const [setupCompany, setSetupCompany] = useState('');
  const [setupBusy, setSetupBusy] = useState(false);
  const [setupError, setSetupError] = useState('');
  const hasDevAccount = isDeveloperAccount(profile);

  const set = (field) => (e) => setFormData({ ...formData, [field]: e.target.value });
  const setEdit = (field) => (e) => setEditForm({ ...editForm, [field]: e.target.value });

  const loadMyApps = async () => {
    setAppsLoading(true);
    try {
      const rows = await sbSelect('apps', `dev_id=eq.${profile.id}&select=*&order=created_at.desc`, session);
      setMyApps(rows || []);
      try {
        const profs = await sbSelect('profiles', `id=eq.${profile.id}&select=payout_wallet`, session);
        if (profs?.[0]?.payout_wallet) setPayoutWallet(profs[0].payout_wallet);
        else {
          const local = localStorage.getItem(`nexastore_payout_${profile.id}`);
          if (local) setPayoutWallet(local);
        }
      } catch {
        const local = localStorage.getItem(`nexastore_payout_${profile.id}`);
        if (local) setPayoutWallet(local);
      }
      const ids = (rows || []).map(a => a.id);
      if (ids.length) {
        const inList = ids.map(id => `"${id}"`).join(',');
        const purchases = await sbSelect(
          'purchases',
          `app_id=in.(${inList})&status=eq.completed&select=app_id,amount_usdt,created_at&order=created_at.asc`,
          session
        ).catch(() => []);
        setSales(purchases || []);
        const byDay = {};
        let total = 0;
        for (const r of purchases || []) {
          const amt = parseFloat(r.amount_usdt) || 0;
          total += amt;
          const day = (r.created_at || '').slice(0, 10) || 'unknown';
          if (!byDay[day]) byDay[day] = { day, amount: 0, count: 0 };
          byDay[day].amount += amt;
          byDay[day].count += 1;
        }
        setEarnings(Object.values(byDay).sort((a, b) => a.day.localeCompare(b.day)));
        setTotalEarned(total);
      } else {
        setSales([]);
        setEarnings([]);
        setTotalEarned(0);
      }
    } catch {
      setMyApps([]);
      setSales([]);
      setEarnings([]);
      setTotalEarned(0);
    } finally {
      setAppsLoading(false);
    }
  };

  const savePayoutWallet = async () => {
    setWalletMsg('');
    const addr = (payoutWallet || '').trim();
    if (addr.length < 10) {
      setWalletMsg('Enter a valid wallet address.');
      return;
    }
    setWalletSaving(true);
    try {
      localStorage.setItem(`nexastore_payout_${profile.id}`, addr);
      await sbUpdate('profiles', { payout_wallet: addr }, { id: profile.id }, session).catch(() => {});
      setWalletMsg('Saved. Buyers send USDT straight to this address.');
      showToast?.('Payout wallet saved', 'success');
    } catch (e) {
      setWalletMsg(e.message || 'Saved locally.');
    } finally {
      setWalletSaving(false);
    }
  };

  useEffect(() => {
    if (hasDevAccount) loadMyApps();
    else setAppsLoading(false);
  }, [session, profile?.id, hasDevAccount]);

  const createDevAccount = async (e) => {
    e.preventDefault();
    setSetupError('');
    const name = setupName.trim();
    const company = setupCompany.trim();
    if (!name) {
      setSetupError('Enter the name that will be shown on your apps (company or personal brand).');
      return;
    }
    setSetupBusy(true);
    try {
      const payload = {
        developer_name: name,
        company_name: company || name,
        is_developer: true,
      };
      setLocalDevProfile(profile.id, payload);
      try {
        // DB schema uses display_name (not developer_name/company_name columns)
        await sbUpdate('profiles', { display_name: name }, { id: profile.id }, session);
      } catch {
        // Column may not exist yet on Supabase — local profile still works
      }
      const next = mergeDevProfile({ ...profile, ...payload });
      onProfileUpdated?.(next);
      showToast?.('Developer account created', 'success');
    } catch (err) {
      setSetupError(err.message || 'Could not create developer account.');
    } finally {
      setSetupBusy(false);
    }
  };


  const statusCounts = useMemo(() => {
    const c = { approved: 0, pending: 0, rejected: 0, other: 0 };
    for (const a of myApps) {
      const s = (a.status || 'other').toLowerCase();
      if (s in c) c[s]++; else c.other++;
    }
    return c;
  }, [myApps]);

  const chartData = useMemo(() => [
    { name: 'Live', value: statusCounts.approved, color: '#10b981' },
    { name: 'Pending', value: statusCounts.pending, color: '#f59e0b' },
    { name: 'Rejected', value: statusCounts.rejected, color: '#ef4444' },
    { name: 'Other', value: statusCounts.other, color: '#8b5cf6' },
  ], [statusCounts]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!formData.name.trim() || !formData.tagline.trim() || !formData.description.trim()) {
      setError('Please fill in name, tagline, and description.');
      return;
    }
    if (!appFile) { setError('An app file is required.'); return; }
    if (!logoFile) { setError('A logo image is required.'); return; }
    if (screenshots.length < 3) { setError('At least 3 screenshots are required.'); return; }

    setLoading(true);
    let appId = null;
    try {
      setStep('Creating listing…');
      const inserted = await sbInsert('apps', {
        name: formData.name.trim(),
        tagline: formData.tagline.trim(),
        description: formData.description.trim(),
        category: formData.category,
        price: parseFloat(formData.price) || 0,
        version: formData.version.trim() || '1.0.0',
        release_notes: formData.releaseNotes.trim(),
        file_name: appFile.name,
        file_type: appFile.type || 'application/octet-stream',
        total_size_bytes: appFile.size,
        status: 'pending',
        dev_id: profile.id,
        // developer display name lives on profiles.display_name — not apps.developer_name
      }, session);
      appId = inserted[0].id;

      setStep('Uploading logo…');
      await sbUpload('nexastore-logos', `${appId}/logo.png`, logoFile, session);
      const logoUrl = `${STORAGEAPI}/object/public/nexastore-logos/${appId}/logo.png`;
      await sbUpdate('apps', { logo_url: logoUrl }, { id: appId }, session).catch(() => {});

      setStep('Uploading screenshots…');
      for (let i = 0; i < screenshots.length; i++) {
        await sbUpload('nexastore-screenshots', `${appId}/${i}.png`, screenshots[i], session);
        const ssUrl = `${STORAGEAPI}/object/public/nexastore-screenshots/${appId}/${i}.png`;
        await sbInsert('app_screenshots', { app_id: appId, screenshot_index: i, screenshot_url: ssUrl }, session);
      }

      setStep('Uploading app file…');
      const CHUNK_SIZE = 45 * 1024 * 1024;
      const chunks = [];
      for (let offset = 0; offset < appFile.size; offset += CHUNK_SIZE) {
        chunks.push(appFile.slice(offset, offset + CHUNK_SIZE));
      }
      for (let i = 0; i < chunks.length; i++) {
        await sbUpload('nexastore-bits', `${appId}/${i}.bit`, chunks[i], session);
        await sbInsert('app_bits', { app_id: appId, bit_index: i, bucket_id: 'nexastore-bits', storage_path: `${appId}/${i}.bit`, size_bytes: chunks[i].size }, session);
      }

      setSuccess('Submitted! Your app is pending review before it goes live.');
      setStep('');
      setFormData({ name: '', tagline: '', description: '', category: 'Tools', price: '0', version: '1.0.0', releaseNotes: '' });
      setAppFile(null); setLogoFile(null); setScreenshots([]);
      onPublished?.();
      await loadMyApps();
      setTab('apps');
      showToast?.('App submitted for review', 'success');
    } catch (err) {
      if (appId) {
        await sbDelete('app_bits', { app_id: appId }, session).catch(() => {});
        await sbDelete('app_screenshots', { app_id: appId }, session).catch(() => {});
        await sbDelete('apps', { id: appId }, session).catch(() => {});
      }
      setError(humanizeAppError(err).message + (appId ? ' — the incomplete listing was removed; try again after permissions are fixed.' : ''));
      setStep('');
    } finally {
      setLoading(false);
    }
  };

  const startEdit = async (app) => {
    setEditingApp(app);
    setEditForm({
      name: app.name || '',
      tagline: app.tagline || '',
      description: app.description || '',
      category: app.category || 'Tools',
      price: String(app.price ?? 0),
      version: app.version || '1.0.0',
      releaseNotes: app.release_notes || '',
    });
    setEditLogoFile(null);
    setEditScreenshots([]);
    setEditAppFile(null);
    setEditSsSlots([
      { index: 0, url: null, file: null },
      { index: 1, url: null, file: null },
      { index: 2, url: null, file: null },
    ]);
    try {
      const rows = await sbSelect(
        'app_screenshots',
        `app_id=eq.${app.id}&select=screenshot_index,screenshot_url&order=screenshot_index.asc`,
        session
      );
      const slots = (rows || []).map((r) => ({
        index: r.screenshot_index,
        url: r.screenshot_url,
        file: null,
      }));
      while (slots.length < 3) slots.push({ index: slots.length, url: null, file: null });
      setEditSsSlots(slots);
    } catch {
      /* keep default empty slots */
    }
  };

  const saveEdit = async () => {
    if (!editingApp) return;
    setEditSaving(true);
    try {
      const appId = editingApp.id;
      // Match id + dev_id so RLS "own apps only" policies succeed
      const appMatch = profile?.is_owner ? { id: appId } : { id: appId, dev_id: profile.id };
      await sbUpdate('apps', {
        name: editForm.name.trim(),
        tagline: editForm.tagline.trim(),
        description: editForm.description.trim(),
        category: editForm.category,
        price: parseFloat(editForm.price) || 0,
        version: editForm.version.trim() || '1.0.0',
        release_notes: editForm.releaseNotes.trim(),
      }, appMatch, session);

      if (editLogoFile) {
        await sbUpload('nexastore-logos', `${appId}/logo.png`, editLogoFile, session);
        const logoUrl = `${STORAGEAPI}/object/public/nexastore-logos/${appId}/logo.png?t=${Date.now()}`;
        await sbUpdate('apps', { logo_url: logoUrl }, appMatch, session).catch(() => {});
      }

      // Replace only slots the user picked a new file for (keep others)
      for (const slot of editSsSlots) {
        if (!slot.file) continue;
        const i = slot.index;
        await sbUpload('nexastore-screenshots', `${appId}/${i}.png`, slot.file, session);
        const ssUrl = `${STORAGEAPI}/object/public/nexastore-screenshots/${appId}/${i}.png?t=${Date.now()}`;
        // Delete existing row for this index then insert (upsert-like)
        try {
          await fetch(`${REST}/app_screenshots?app_id=eq.${appId}&screenshot_index=eq.${i}`, {
            method: 'DELETE',
            headers: { apikey: ANON_KEY, Authorization: `Bearer ${session}` },
          });
        } catch {}
        await sbInsert('app_screenshots', { app_id: appId, screenshot_index: i, screenshot_url: ssUrl }, session).catch(() => {});
      }

      // Legacy bulk multi-select still supported if used
      if (editScreenshots.length > 0) {
        await sbDelete('app_screenshots', { app_id: appId }, session).catch(() => {});
        for (let i = 0; i < editScreenshots.length; i++) {
          await sbUpload('nexastore-screenshots', `${appId}/${i}.png`, editScreenshots[i], session);
          const ssUrl = `${STORAGEAPI}/object/public/nexastore-screenshots/${appId}/${i}.png?t=${Date.now()}`;
          await sbInsert('app_screenshots', { app_id: appId, screenshot_index: i, screenshot_url: ssUrl }, session).catch(() => {});
        }
      }

      if (editAppFile) {
        await sbDelete('app_bits', { app_id: appId }, session).catch(() => {});
        const CHUNK_SIZE = 45 * 1024 * 1024;
        const chunks = [];
        for (let offset = 0; offset < editAppFile.size; offset += CHUNK_SIZE) {
          chunks.push(editAppFile.slice(offset, offset + CHUNK_SIZE));
        }
        for (let i = 0; i < chunks.length; i++) {
          await sbUpload('nexastore-bits', `${appId}/${i}.bit`, chunks[i], session);
          await sbInsert('app_bits', { app_id: appId, bit_index: i, bucket_id: 'nexastore-bits', storage_path: `${appId}/${i}.bit`, size_bytes: chunks[i].size }, session);
        }
        await sbUpdate('apps', {
          file_name: editAppFile.name,
          total_size_bytes: editAppFile.size,
          bit_count: chunks.length,
        }, appMatch, session).catch(() => {});
      }

      showToast?.('App updated', 'success');
      setEditingApp(null);
      setEditLogoFile(null);
      setEditScreenshots([]);
      setEditSsSlots([]);
      setEditAppFile(null);
      await loadMyApps();
      onPublished?.();
    } catch (e) {
      const h = humanizeAppError(e);
      setError(h.message);
      showToast?.(h.message, { type: 'error', reportable: h.reportable, stack: h.stack, where: h.where || 'saveEdit' });
    } finally {
      setEditSaving(false);
    }
  };

  const bg = dark ? 'bg-[#0a0e27]' : 'bg-white';
  const text = dark ? 'text-white' : 'text-gray-900';
  const subtext = dark ? 'text-slate-400' : 'text-gray-400';
  const border = dark ? 'border-white/10' : 'border-gray-100';
  const card = dark ? 'bg-white/5 border-white/10' : 'bg-gray-50 border-gray-100';
  const inputCls = `w-full px-4 py-2.5 rounded-xl text-[14px] focus:outline-none focus:ring-2 focus:ring-violet-500 ${dark ? 'bg-white/5 border border-white/10 text-white placeholder-slate-500' : 'bg-white border border-gray-200 text-gray-900 placeholder-gray-400'}`;
  const tabs = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'earnings', label: 'Earnings', icon: DollarSign },
    { id: 'wallet', label: 'Payout', icon: Wallet },
    { id: 'publish', label: 'Publish', icon: Upload },
    { id: 'apps', label: 'My apps', icon: Package },
  ];

  const statusBadge = (status) => {
    const s = (status || '').toLowerCase();
    const cls = s === 'approved' ? 'bg-emerald-500/15 text-emerald-500' : s === 'pending' ? 'bg-amber-500/15 text-amber-500' : s === 'rejected' ? 'bg-red-500/15 text-red-500' : 'bg-gray-500/15 text-gray-400';
    return <span className={`text-[11px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md ${cls}`}>{status || 'unknown'}</span>;
  };

  if (!hasDevAccount) {
    return (
      <div className={`nexa-app-detail fixed inset-0 z-50 overflow-auto ${bg}`} style={{ fontFamily: "'Inter', sans-serif" }}>
        <div className={`sticky top-0 ${bg} border-b ${border} px-4 py-3 flex items-center gap-3 z-10`}>
          <button onClick={onClose} className={`p-2 -ml-2 rounded-lg ${dark ? 'hover:bg-white/10' : 'hover:bg-gray-100'} ${text}`}>
            <ArrowLeft size={20} />
          </button>
          <div>
            <p className={`font-bold text-[15px] ${text} leading-tight`}>Create developer account</p>
            <p className={`text-[11.5px] ${subtext}`}>Required before you can publish on NexaStore</p>
          </div>
        </div>
        <div className="max-w-md mx-auto px-4 py-8">
          <div className={`rounded-2xl border p-5 ${card}`}>
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center mb-4">
              <Code size={22} className="text-white" />
            </div>
            <p className={`font-extrabold text-[16px] ${text} mb-1`}>Become a NexaStore developer</p>
            <p className={`text-[13px] ${subtext} mb-5 leading-relaxed`}>
              Choose the name shoppers will see on your apps — your company name or a public brand name.
            </p>
            <form onSubmit={createDevAccount} className="space-y-3.5">
              <div>
                <label className={`text-[12px] font-semibold ${subtext}`}>Display name (shown publicly) *</label>
                <input
                  value={setupName}
                  onChange={(e) => setSetupName(e.target.value)}
                  placeholder="e.g. NexaPulse Studio"
                  className={`${inputCls} mt-1.5`}
                  maxLength={80}
                />
              </div>
              <div>
                <label className={`text-[12px] font-semibold ${subtext}`}>Company / organization (optional)</label>
                <input
                  value={setupCompany}
                  onChange={(e) => setSetupCompany(e.target.value)}
                  placeholder="Legal or trading name"
                  className={`${inputCls} mt-1.5`}
                  maxLength={120}
                />
              </div>
              <p className={`text-[12px] ${subtext}`}>
                This name appears under your apps in the store. You can publish, track status, and edit listings after setup.
              </p>
              {setupError && <p className="text-amber-800 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2 text-[13px] font-medium">{setupError}</p>}
              <button type="submit" disabled={setupBusy}
                className="w-full py-3 rounded-xl font-bold text-[14px] text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:opacity-90 disabled:opacity-50">
                {setupBusy ? 'Creating…' : 'Create developer account'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // Full-screen edit workspace (separate from console dashboard)
  if (editingApp) {
    return (
      <div className={`fixed inset-0 z-50 overflow-auto ${dark ? 'bg-[#070a16]' : 'bg-[#f3f4f6]'}`} style={{ fontFamily: "'Inter', sans-serif" }}>
        <div className={`sticky top-0 z-20 border-b px-4 py-3 flex items-center gap-3 ${dark ? 'bg-[#0c1020] border-white/10' : 'bg-white border-gray-200'}`}>
          <button type="button" onClick={() => { setEditingApp(null); setEditLogoFile(null); setEditScreenshots([]); setEditSsSlots([]); setEditAppFile(null); setError(''); }}
            className={`p-2 -ml-2 rounded-lg ${dark ? 'hover:bg-white/10 text-white' : 'hover:bg-gray-100 text-gray-800'}`}>
            <ArrowLeft size={20} />
          </button>
          <div className="flex-1 min-w-0">
            <p className={`font-bold text-[15px] ${text} truncate`}>Edit · {editingApp.name}</p>
            <p className={`text-[11.5px] ${subtext}`}>Listing, media & package</p>
          </div>
          {statusBadge(editingApp.status)}
        </div>
        <div className="max-w-2xl mx-auto px-4 py-6 space-y-4 pb-28">
          {error && (
            <div className={`rounded-xl border px-3 py-2.5 text-[12.5px] leading-snug ${dark ? 'bg-amber-500/10 border-amber-500/25 text-amber-100' : 'bg-amber-50 border-amber-100 text-amber-900'}`}>
              <p className="font-semibold">{error}</p>
            </div>
          )}
          <div className={`rounded-2xl border p-4 space-y-3 ${card}`}>
            <p className={`text-[12px] font-bold uppercase tracking-wide ${subtext}`}>Store listing</p>
            <input className={inputCls} value={editForm.name} onChange={setEdit('name')} placeholder="App name" />
            <input className={inputCls} value={editForm.tagline} onChange={setEdit('tagline')} placeholder="Tagline" />
            <textarea className={`${inputCls} min-h-[100px]`} value={editForm.description} onChange={setEdit('description')} placeholder="Description" />
            <div className="grid grid-cols-2 gap-2">
              <select className={inputCls} value={editForm.category} onChange={setEdit('category')}>
                {Object.keys(categoryIconMap).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <input className={inputCls} value={editForm.price} onChange={setEdit('price')} placeholder="Price USDT (0 = free)" inputMode="decimal" />
              <input className={inputCls} value={editForm.version} onChange={setEdit('version')} placeholder="Version" />
              <input className={inputCls} value={editForm.releaseNotes} onChange={setEdit('releaseNotes')} placeholder="Release notes" />
            </div>
          </div>
          <div className={`rounded-2xl border p-4 space-y-3 ${card}`}>
            <p className={`text-[12px] font-bold uppercase tracking-wide ${subtext}`}>Icon</p>
            <FileDropField label="App icon" hint="Square PNG or JPG" icon={ImageIcon} accept="image/*" onChange={(e) => setEditLogoFile(e.target.files?.[0] || null)} files={editLogoFile} dark={dark} />
            {editingApp.logo_url && !editLogoFile && (
              <img src={editingApp.logo_url} alt="" className="w-16 h-16 rounded-2xl object-cover" />
            )}
          </div>
          <div className={`rounded-2xl border p-4 space-y-3 ${card}`}>
            <p className={`text-[12px] font-bold uppercase tracking-wide ${subtext}`}>Screenshots — replace one at a time</p>
            <p className={`text-[12px] ${subtext}`}>Pick a new image for a slot to replace only that screenshot.</p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {editSsSlots.map((slot, si) => (
                <label key={si} className={`relative flex-shrink-0 w-28 h-48 rounded-xl overflow-hidden border-2 cursor-pointer ${slot.file ? 'border-violet-500' : dark ? 'border-white/15' : 'border-gray-200'}`}>
                  {(slot.file ? URL.createObjectURL(slot.file) : slot.url) ? (
                    <img src={slot.file ? URL.createObjectURL(slot.file) : slot.url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <div className={`w-full h-full flex items-center justify-center ${dark ? 'bg-white/5' : 'bg-gray-100'}`}><ImageIcon size={20} className={subtext} /></div>
                  )}
                  <span className="absolute bottom-1 inset-x-1 text-center text-[10px] font-bold bg-black/60 text-white rounded-md py-0.5">
                    {slot.file ? 'New' : 'Replace'}
                  </span>
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    setEditSsSlots((prev) => prev.map((s, j) => (j === si ? { ...s, file: f } : s)));
                  }} />
                </label>
              ))}
            </div>
            <button type="button" onClick={() => setEditSsSlots((prev) => [...prev, { index: prev.length, url: null, file: null }])}
              className={`text-[12px] font-semibold ${dark ? 'text-violet-300' : 'text-violet-600'}`}>+ Add screenshot slot</button>
          </div>
          <div className={`rounded-2xl border p-4 ${card}`}>
            <FileDropField label="App file" hint="New APK / ZIP / EXE (optional)" icon={FileArchive} accept=".apk,.zip,.exe,.aab,.dmg" onChange={(e) => setEditAppFile(e.target.files?.[0] || null)} files={editAppFile} dark={dark} />
          </div>
        </div>
        <div className={`fixed bottom-0 inset-x-0 border-t p-4 ${dark ? 'bg-[#0c1020] border-white/10' : 'bg-white border-gray-200'}`}>
          <div className="max-w-2xl mx-auto flex gap-2">
            <button type="button" onClick={() => { setEditingApp(null); setEditLogoFile(null); setEditScreenshots([]); setEditSsSlots([]); setEditAppFile(null); }}
              className={`flex-1 py-3 rounded-xl font-semibold text-[13px] ${dark ? 'bg-white/10 text-white' : 'bg-gray-100 text-gray-700'}`}>Cancel</button>
            <button type="button" onClick={saveEdit} disabled={editSaving}
              className="flex-1 py-3 rounded-xl font-bold text-[13px] text-white bg-violet-600 hover:bg-violet-700 disabled:opacity-50">
              {editSaving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`fixed inset-0 z-50 flex flex-col ${dark ? 'bg-[#070a16]' : 'bg-[#eef0f4]'}`} style={{ fontFamily: "'Inter', sans-serif" }}>
      {/* Console chrome */}
      <header className={`flex-shrink-0 border-b px-3 sm:px-4 py-2.5 flex items-center gap-3 ${dark ? 'bg-[#0c1020] border-white/10' : 'bg-[#1e1e2e] border-black/20'}`}>
        <button type="button" onClick={onClose} className="p-2 -ml-1 rounded-lg text-white/80 hover:bg-white/10">
          <ArrowLeft size={18} />
        </button>
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-md bg-gradient-to-br from-violet-500 to-emerald-500 flex items-center justify-center flex-shrink-0">
            <Code size={14} className="text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-[13px] font-bold text-white truncate">Developer Console</p>
            <p className="text-[10px] text-white/50 truncate font-mono">{publicDevName(profile) || profile?.email || 'dev'}@nexastore</p>
          </div>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span className="hidden sm:inline text-[10px] font-mono text-emerald-400/90">● online</span>
          <button type="button" onClick={() => setTab('publish')}
            className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white bg-violet-600 hover:bg-violet-500">
            + Publish
          </button>
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        {/* Side rail */}
        <nav className={`hidden sm:flex w-48 flex-col flex-shrink-0 border-r py-3 ${dark ? 'bg-[#0a0e1a] border-white/10' : 'bg-[#16161f] border-black/20'}`}>
          {tabs.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" onClick={() => setTab(id)}
              className={`mx-2 mb-0.5 flex items-center gap-2 px-3 py-2 rounded-lg text-[12.5px] font-semibold text-left transition-colors ${
                tab === id ? 'bg-violet-600 text-white' : 'text-white/65 hover:bg-white/10 hover:text-white'
              }`}>
              <Icon size={15} /> {label}
            </button>
          ))}
        </nav>

        {/* Center dashboard */}
        <main className="flex-1 overflow-auto">
          {/* Mobile tab strip */}
          <div className={`sm:hidden flex gap-1 overflow-x-auto px-3 py-2 border-b ${dark ? 'border-white/10 bg-[#0c1020]' : 'border-gray-200 bg-white'}`}>
            {tabs.map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" onClick={() => setTab(id)}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap ${
                  tab === id ? 'bg-violet-600 text-white' : dark ? 'bg-white/10 text-white/70' : 'bg-gray-100 text-gray-600'
                }`}>
                <Icon size={12} /> {label}
              </button>
            ))}
          </div>

          <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-4">
            {tab === 'overview' && (
              <>
                <div>
                  <h1 className={`text-[20px] font-extrabold ${text}`}>Dashboard</h1>
                  <p className={`text-[13px] ${subtext}`}>All apps, sales, and listing health in one place</p>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    { label: 'Apps', value: myApps.length, color: 'text-violet-500' },
                    { label: 'Approved', value: statusCounts.approved, color: 'text-emerald-500' },
                    { label: 'Pending', value: statusCounts.pending, color: 'text-amber-500' },
                    { label: 'Earned', value: `${totalEarned.toFixed(2)} USDT`, color: 'text-emerald-500' },
                  ].map((s) => (
                    <div key={s.label} className={`rounded-2xl border p-4 ${dark ? 'bg-[#0c1020] border-white/10' : 'bg-white border-gray-200 shadow-sm'}`}>
                      <p className={`text-[11px] font-bold uppercase tracking-wide ${subtext}`}>{s.label}</p>
                      <p className={`text-[22px] font-extrabold mt-1 ${s.color}`}>{s.value}</p>
                    </div>
                  ))}
                </div>
                <div className={`rounded-2xl border p-4 ${dark ? 'bg-[#0c1020] border-white/10' : 'bg-white border-gray-200 shadow-sm'}`}>
                  <p className={`font-bold text-[14px] mb-3 ${text}`}>Status mix</p>
                  {myApps.length === 0 ? (
                    <p className={`text-[13px] py-8 text-center ${subtext}`}>No apps yet — publish your first listing</p>
                  ) : (
                    <div className="h-48 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke={dark ? 'rgba(255,255,255,0.08)' : '#e5e7eb'} />
                          <XAxis dataKey="name" tick={{ fontSize: 11, fill: dark ? '#94a3b8' : '#6b7280' }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: dark ? '#94a3b8' : '#6b7280' }} />
                          <Tooltip />
                          <Bar dataKey="value" radius={[8, 8, 4, 4]}>
                            {chartData.map((entry, idx) => (
                              <Cell key={idx} fill={entry.color} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
                <div className={`rounded-2xl border overflow-hidden ${dark ? 'bg-[#0c1020] border-white/10' : 'bg-white border-gray-200 shadow-sm'}`}>
                  <div className="px-4 py-3 flex items-center justify-between border-b border-inherit">
                    <p className={`font-bold text-[14px] ${text}`}>Your apps</p>
                    <button type="button" onClick={() => setTab('apps')} className="text-[12px] font-bold text-violet-500">View all</button>
                  </div>
                  {appsLoading ? (
                    <p className={`text-[13px] p-6 text-center ${subtext}`}>Loading…</p>
                  ) : myApps.length === 0 ? (
                    <div className="p-6 text-center">
                      <p className={`text-[13px] ${subtext} mb-3`}>Nothing published yet</p>
                      <button type="button" onClick={() => setTab('publish')} className="px-4 py-2 rounded-xl text-[12px] font-bold text-white bg-violet-600">Publish an app</button>
                    </div>
                  ) : (
                    <div className="divide-y divide-gray-100">
                      {myApps.slice(0, 6).map((app) => (
                        <div key={app.id} className="px-4 py-3 flex items-center gap-3">
                          {app.logo_url ? (
                            <img src={app.logo_url} alt="" className="w-11 h-11 rounded-xl object-cover flex-shrink-0" />
                          ) : (
                            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 flex-shrink-0" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className={`font-bold text-[13.5px] truncate ${text}`}>{app.name}</p>
                              {statusBadge(app.status)}
                            </div>
                            <p className={`text-[11.5px] ${subtext}`}>{formatPrice(app.price)} · v{app.version || '1.0.0'} · {app.category}</p>
                          </div>
                          <button type="button" onClick={() => startEdit(app)}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold ${dark ? 'bg-white/10 text-white' : 'bg-gray-100 text-gray-800'}`}>
                            Edit
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {tab === 'earnings' && (
              <div className="space-y-4">
                <div>
                  <h1 className={`text-[20px] font-extrabold ${text}`}>Earnings</h1>
                  <p className={`text-[13px] ${subtext}`}>Confirmed sales credited to your apps</p>
                </div>
                <div className={`rounded-2xl border p-5 ${dark ? 'bg-[#0c1020] border-white/10' : 'bg-white border-gray-200 shadow-sm'}`}>
                  <p className={`text-[12px] font-semibold uppercase tracking-wide ${subtext}`}>Total earned</p>
                  <p className={`text-[28px] font-extrabold mt-1 ${text}`}>{totalEarned.toFixed(2)} <span className="text-[16px] text-emerald-500">USDT</span></p>
                  <p className={`text-[12.5px] mt-1 ${subtext}`}>{sales.length} completed sale{sales.length === 1 ? '' : 's'}</p>
                </div>
                <div className={`rounded-2xl border p-4 ${dark ? 'bg-[#0c1020] border-white/10' : 'bg-white border-gray-200 shadow-sm'}`}>
                  <p className={`font-bold text-[14px] ${text} mb-3`}>Over time</p>
                  {sales.length === 0 ? (
                    <p className={`text-[13px] ${subtext} py-8 text-center`}>No sales yet</p>
                  ) : (
                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={earnings}>
                          <CartesianGrid strokeDasharray="3 3" stroke={dark ? 'rgba(255,255,255,0.08)' : '#e5e7eb'} />
                          <XAxis dataKey="day" tick={{ fontSize: 10, fill: dark ? '#94a3b8' : '#6b7280' }} />
                          <YAxis tick={{ fontSize: 10, fill: dark ? '#94a3b8' : '#6b7280' }} />
                          <Tooltip />
                          <Bar dataKey="amount" fill="#10b981" radius={[8, 8, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'wallet' && (
              <div className="space-y-4 max-w-lg">
                <div>
                  <h1 className={`text-[20px] font-extrabold ${text}`}>Payout wallet</h1>
                  <p className={`text-[13px] ${subtext}`}>USDT on Polygon is sent to this address when buyers pay</p>
                </div>
                <div className={`rounded-2xl border p-4 space-y-3 ${dark ? 'bg-[#0c1020] border-white/10' : 'bg-white border-gray-200 shadow-sm'}`}>
                  <label className={`text-[12px] font-semibold ${subtext}`}>Polygon USDT address</label>
                  <input className={inputCls} value={payoutWallet} onChange={(e) => setPayoutWallet(e.target.value)} placeholder="0x…" />
                  {walletMsg && <p className={`text-[12px] ${subtext}`}>{walletMsg}</p>}
                  <button type="button" disabled={walletSaving} onClick={savePayoutWallet}
                    className="w-full py-3 rounded-xl font-bold text-[13px] text-white bg-emerald-600 disabled:opacity-50">
                    {walletSaving ? 'Saving…' : 'Save wallet'}
                  </button>
                </div>
              </div>
            )}

            {tab === 'publish' && (
              <div className="space-y-4 max-w-xl">
                <div>
                  <h1 className={`text-[20px] font-extrabold ${text}`}>Publish app</h1>
                  <p className={`text-[13px] ${subtext}`}>Submit a new listing for review</p>
                </div>
                {error && (
                  <div className={`rounded-xl border px-3 py-2.5 text-[12.5px] ${dark ? 'bg-amber-500/10 border-amber-500/25 text-amber-100' : 'bg-amber-50 border-amber-100 text-amber-900'}`}>
                    <p className="font-semibold">{error}</p>
                  </div>
                )}
                {success && <p className="text-emerald-600 text-[13px] font-semibold">{success}</p>}
                {step && !error && <p className="text-violet-500 text-[13px] font-medium">{step}</p>}
                <div className={`rounded-2xl border p-4 space-y-3 ${dark ? 'bg-[#0c1020] border-white/10' : 'bg-white border-gray-200 shadow-sm'}`}>
                  <input className={inputCls} value={formData.name} onChange={set('name')} placeholder="App name *" />
                  <input className={inputCls} value={formData.tagline} onChange={set('tagline')} placeholder="Tagline *" />
                  <textarea className={`${inputCls} min-h-[88px]`} value={formData.description} onChange={set('description')} placeholder="Description *" />
                  <div className="grid grid-cols-2 gap-2">
                    <select className={inputCls} value={formData.category} onChange={set('category')}>
                      {Object.keys(categoryIconMap).map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <input className={inputCls} value={formData.price} onChange={set('price')} placeholder="Price USDT" inputMode="decimal" />
                    <input className={inputCls} value={formData.version} onChange={set('version')} placeholder="Version" />
                    <input className={inputCls} value={formData.releaseNotes} onChange={set('releaseNotes')} placeholder="Release notes" />
                  </div>
                  <FileDropField label="Logo *" hint="Square PNG or JPG" icon={ImageIcon} accept="image/*" onChange={(e) => setLogoFile(e.target.files?.[0] || null)} files={logoFile} dark={dark} />
                  <FileDropField label="Screenshots * (3+)" hint="PNG or JPG" icon={ImageIcon} accept="image/*" multiple onChange={(e) => setScreenshots(Array.from(e.target.files || []))} files={screenshots} dark={dark} />
                  <FileDropField label="App file *" hint="APK / ZIP / EXE" icon={FileArchive} accept=".apk,.zip,.exe,.aab,.dmg" onChange={(e) => setAppFile(e.target.files?.[0] || null)} files={appFile} dark={dark} />
                  <button type="button" disabled={loading} onClick={(e) => handleSubmit(e || { preventDefault() {} })}
                    className="w-full py-3 rounded-xl font-bold text-[14px] text-white bg-gradient-to-r from-blue-600 to-violet-600 disabled:opacity-50">
                    {loading ? 'Publishing…' : 'Submit for review'}
                  </button>
                </div>
              </div>
            )}

            {tab === 'apps' && (
              <div className="space-y-4">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <h1 className={`text-[20px] font-extrabold ${text}`}>My apps</h1>
                    <p className={`text-[13px] ${subtext}`}>Open any listing for the full edit screen</p>
                  </div>
                  <button type="button" onClick={() => setTab('publish')} className="px-3 py-2 rounded-xl text-[12px] font-bold text-white bg-violet-600">+ New</button>
                </div>
                {appsLoading ? (
                  <p className={`text-[13px] py-10 text-center ${subtext}`}>Loading…</p>
                ) : myApps.length === 0 ? (
                  <div className={`rounded-2xl border p-8 text-center ${dark ? 'bg-[#0c1020] border-white/10' : 'bg-white border-gray-200'}`}>
                    <p className={`text-[13px] ${subtext} mb-3`}>No apps yet</p>
                    <button type="button" onClick={() => setTab('publish')} className="px-4 py-2 rounded-xl text-[12px] font-bold text-white bg-violet-600">Publish</button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {myApps.map((app) => (
                      <div key={app.id} className={`rounded-2xl border p-4 flex items-start gap-3 ${dark ? 'bg-[#0c1020] border-white/10' : 'bg-white border-gray-200 shadow-sm'}`}>
                        {app.logo_url ? (
                          <img src={app.logo_url} alt="" className="w-14 h-14 rounded-2xl object-cover flex-shrink-0" />
                        ) : (
                          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 flex-shrink-0" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className={`font-bold text-[15px] ${text}`}>{app.name}</p>
                            {statusBadge(app.status)}
                          </div>
                          <p className={`text-[12.5px] mt-0.5 ${subtext} line-clamp-2`}>{app.tagline || app.description}</p>
                          <p className={`text-[12px] mt-1 font-semibold ${(parseFloat(app.price) || 0) > 0 ? 'text-emerald-500' : subtext}`}>
                            {formatPrice(app.price)} · v{app.version || '1.0.0'} · {app.category || '—'}
                          </p>
                        </div>
                        <button type="button" onClick={() => startEdit(app)}
                          className="px-3 py-2 rounded-xl text-[12px] font-bold text-white bg-violet-600 flex-shrink-0">
                          Edit
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </main>
      </div>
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


function AffiliateAdminDashboard({ session, profile, onClose, dark, showToast }) {
  const text = dark ? 'text-white' : 'text-gray-900';
  const subtext = dark ? 'text-slate-400' : 'text-gray-500';
  const card = dark ? 'bg-white/5 border-white/10' : 'bg-white border-gray-100';
  const border = dark ? 'border-white/10' : 'border-gray-100';
  const bg = dark ? 'bg-[#0a0e27]' : 'bg-[#f8fafc]';
  const [list, setList] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [tab, setTab] = useState('applications'); // applications | earnings | codes
  const [filter, setFilter] = useState('all'); // all | pending | active | rejected | blocked

  const load = async () => {
    let remote = [];
    try {
      remote = await sbSelect('affiliates', 'select=*&order=created_at.desc', session);
    } catch {
      remote = [];
    }
    const local = loadLocalAffiliates();
    const byKey = {};
    for (const a of local) byKey[a.userId || a.code || a.email] = { ...a };
    for (const r of remote || []) {
      const key = r.user_id || r.email || r.code;
      byKey[key] = {
        userId: r.user_id,
        email: r.email,
        code: r.code,
        wallet: r.payout_wallet || '',
        status: r.status || 'pending',
        createdAt: r.created_at,
      };
    }
    const merged = Object.values(byKey);
    setList(merged);
    saveLocalAffiliates(merged.map((a) => ({
      userId: a.userId,
      email: a.email,
      code: a.code,
      wallet: a.wallet,
      status: a.status,
      createdAt: a.createdAt,
    })));
  };

  useEffect(() => { load(); }, [session]);

  const setStatus = async (aff, status) => {
    const idKey = aff.userId || aff.email || aff.code;
    setBusyId(idKey);
    try {
      if (status === 'rejected') {
        // Remove the application entirely from admin list + storage
        if (aff.userId && session) {
          await sbDelete('affiliates', { user_id: aff.userId }, session).catch(() => {});
        }
        const next = loadLocalAffiliates().filter(
          (a) => !((aff.userId && a.userId === aff.userId) || (aff.email && a.email === aff.email))
        );
        saveLocalAffiliates(next);
        // Drop their codes locally so they cannot keep promoting
        if (aff.userId) {
          saveAffiliateCodes(loadAffiliateCodes().filter((c) => c.affiliateUserId !== aff.userId));
        }
        await load();
        showToast?.(`${aff.email || 'Application'} removed`, 'info');
        return;
      }
      if (aff.userId && session) {
        await sbUpdate('affiliates', { status }, { user_id: aff.userId }, session).catch(() => {});
      }
      const next = loadLocalAffiliates().map((a) =>
        (aff.userId && a.userId === aff.userId) || (aff.email && a.email === aff.email) ? { ...a, status } : a
      );
      saveLocalAffiliates(next);
      await load();
      const label = status === 'active' ? 'accepted' : status;
      showToast?.(`${aff.email || aff.userId || 'Affiliate'} ${label}`, status === 'active' ? 'success' : 'info');
    } catch (e) {
      showToast?.(e.message || 'Update failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const filtered = list.filter((a) => (filter === 'all' ? true : a.status === filter));
  const allSales = loadAttributions();
  const allCodes = loadAffiliateCodes();
  const totalCredit = allSales.reduce((s, r) => s + (parseFloat(r.creditUsdt) || 0), 0);
  const chart = (() => {
    const byDay = {};
    for (const r of allSales) {
      const day = (r.createdAt || '').slice(0, 10) || 'unknown';
      if (!byDay[day]) byDay[day] = { day, credit: 0, sales: 0 };
      byDay[day].credit += parseFloat(r.creditUsdt) || 0;
      byDay[day].sales += 1;
    }
    return Object.values(byDay).sort((a, b) => a.day.localeCompare(b.day));
  })();

  return (
    <div className={`fixed inset-0 z-[130] overflow-auto ${bg}`} style={{ fontFamily: "'Inter', sans-serif" }}>
      <div className={`sticky top-0 z-10 border-b px-4 py-3 flex items-center gap-3 ${dark ? 'bg-[#0a0e27]' : 'bg-white'} ${border}`}>
        <button type="button" onClick={onClose} className={`p-2 -ml-2 rounded-lg ${dark ? 'hover:bg-white/10' : 'hover:bg-gray-100'} ${text}`}>
          <ArrowLeft size={20} />
        </button>
        <div className="min-w-0 flex-1">
          <p className={`font-bold text-[15px] ${text}`}>Affiliate Admin</p>
          <p className={`text-[11.5px] ${subtext}`}>Owner only · approve people, track earnings &amp; codes</p>
        </div>
      </div>

      <div className={`flex gap-1 px-4 border-b overflow-x-auto ${border} ${dark ? 'bg-[#0a0e27]' : 'bg-white'}`}>
        {[
          ['applications', 'Applications'],
          ['earnings', 'Earnings'],
          ['codes', 'Live codes'],
        ].map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)}
            className={`px-3 py-3 text-[13px] font-semibold border-b-2 whitespace-nowrap ${tab === id ? 'border-emerald-500 text-emerald-600' : `border-transparent ${subtext}`}`}>
            {label}
          </button>
        ))}
      </div>

      <div className="p-4 max-w-3xl mx-auto space-y-4 pb-16">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            ['Pending', list.filter((a) => a.status === 'pending').length, 'text-amber-500'],
            ['Active', list.filter((a) => a.status === 'active').length, 'text-emerald-500'],
            ['Rejected/Blocked', list.filter((a) => a.status === 'rejected' || a.status === 'blocked').length, 'text-red-500'],
            ['Credit owed', `${totalCredit.toFixed(2)}`, 'text-violet-500'],
          ].map(([label, val, color]) => (
            <div key={label} className={`rounded-2xl border p-3 ${card}`}>
              <p className={`text-[10px] font-bold uppercase ${subtext}`}>{label}</p>
              <p className={`text-xl font-extrabold ${color}`}>{val}</p>
            </div>
          ))}
        </div>

        {tab === 'applications' && (
          <>
            <div className="flex flex-wrap gap-1.5">
              {['all', 'pending', 'active', 'rejected', 'blocked'].map((f) => (
                <button key={f} type="button" onClick={() => setFilter(f)}
                  className={`px-2.5 py-1 rounded-lg text-[11.5px] font-bold capitalize ${filter === f ? 'bg-emerald-600 text-white' : dark ? 'bg-white/10 text-slate-300' : 'bg-white border border-gray-200 text-gray-600'}`}>
                  {f}
                </button>
              ))}
            </div>
            <p className={`text-[12px] ${subtext}`}>Accept the person to unlock their dashboard. <b>Reject &amp; remove</b> deletes their application from this list.</p>
            {filtered.length === 0 ? (
              <p className={`text-[13px] py-8 text-center ${subtext}`}>No applications in this filter.</p>
            ) : filtered.map((a) => {
              const sales = allSales.filter((r) => r.affiliateUserId === a.userId || r.code === a.code);
              const earned = sales.reduce((s, r) => s + (parseFloat(r.creditUsdt) || 0), 0);
              const codes = allCodes.filter((c) => c.affiliateUserId === a.userId);
              const busy = busyId === (a.userId || a.email || a.code);
              return (
                <div key={a.userId || a.email || a.code} className={`rounded-2xl border p-4 ${card}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className={`font-bold text-[14px] ${text}`}>{a.email || 'No email'}</p>
                      <p className={`text-[11px] ${subtext}`}>Status: <span className="font-semibold">{a.status}</span> · joined {(a.createdAt || '').slice(0, 10) || '—'}</p>
                      <p className={`text-[12px] mt-1 ${text}`}>{sales.length} sales · <span className="text-emerald-500 font-bold">{earned.toFixed(2)} USDT</span> credit · {codes.length} code(s)</p>
                      {a.wallet && <p className={`text-[10px] font-mono truncate mt-1 ${subtext}`}>{a.wallet}</p>}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button type="button" disabled={busy || a.status === 'active'} onClick={() => setStatus(a, 'active')}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-600 text-white disabled:opacity-40">Accept</button>
                      <button type="button" disabled={busy} onClick={() => setStatus(a, 'rejected')}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-amber-500 text-white disabled:opacity-40">Reject & remove</button>
                      <button type="button" disabled={busy} onClick={() => setStatus(a, 'blocked')}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-red-600 text-white disabled:opacity-40">Block</button>
                    </div>
                  </div>
                </div>
              );
            })}
          </>
        )}

        {tab === 'earnings' && (
          <div className={`rounded-2xl border p-4 ${card}`}>
            <p className={`font-bold text-[14px] mb-2 ${text}`}>All affiliate credits over time</p>
            {chart.length === 0 ? (
              <p className={`text-[12px] py-10 text-center ${subtext}`}>No attributed sales yet</p>
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chart}>
                    <CartesianGrid strokeDasharray="3 3" stroke={dark ? 'rgba(255,255,255,0.08)' : '#e5e7eb'} />
                    <XAxis dataKey="day" tick={{ fontSize: 10, fill: dark ? '#94a3b8' : '#6b7280' }} />
                    <YAxis tick={{ fontSize: 10, fill: dark ? '#94a3b8' : '#6b7280' }} />
                    <Tooltip contentStyle={{ borderRadius: 12, border: 'none', background: dark ? '#12172f' : '#fff' }} formatter={(v) => [`${Number(v).toFixed(2)} USDT`, 'Credit']} />
                    <Bar dataKey="credit" fill="#10b981" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
            <ul className="mt-3 space-y-2 max-h-56 overflow-y-auto">
              {allSales.slice().reverse().slice(0, 40).map((r) => (
                <li key={r.id} className={`text-[12px] flex justify-between gap-2 ${subtext}`}>
                  <span className="truncate">{(r.createdAt || '').slice(0, 10)} · {r.code} · {r.appName || 'App'}</span>
                  <span className="text-emerald-500 font-semibold shrink-0">+{r.creditUsdt}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {tab === 'codes' && (
          <div className={`rounded-2xl border p-4 ${card}`}>
            <p className={`font-bold text-[14px] mb-2 ${text}`}>Promoter-generated checkout codes</p>
            <p className={`text-[12px] mb-3 ${subtext}`}>Read-only view. Accept/reject is on the application, not the code.</p>
            {allCodes.length === 0 ? (
              <p className={`text-[12px] py-8 text-center ${subtext}`}>No codes generated yet</p>
            ) : allCodes.slice().reverse().map((c) => (
              <div key={c.code + c.appId} className={`rounded-xl p-3 mb-2 ${dark ? 'bg-black/30' : 'bg-gray-50'}`}>
                <p className={`font-bold text-[13px] ${text}`}>{c.code} <span className={`text-[11px] ${isCodeExpired(c) ? 'text-red-500' : 'text-emerald-500'}`}>{isCodeExpired(c) ? 'expired' : 'live'}</span></p>
                <p className={`text-[11px] ${subtext}`}>{c.appName} · promoter {c.affiliateUserId?.slice?.(0, 8) || '—'}… · exp {(c.expiresAt || '').slice(0, 10)}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function AdminDashboard({ session, profile, onClose, dark, showToast }) {
  const [allApps, setAllApps] = useState([]);
  const [totalReviews, setTotalReviews] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [visitRange, setVisitRange] = useState('7d'); // 24h | 7d | 30d | all
  const [visitStats, setVisitStats] = useState({ totalVisits: 0, uniqueVisitors: 0, chart: [], ok: true });
  const [affiliatesList, setAffiliatesList] = useState([]);
  const [affBusyId, setAffBusyId] = useState(null);

  const loadAffiliates = async () => {
    let remote = [];
    try {
      remote = await sbSelect('affiliates', 'select=*&order=created_at.desc', session);
    } catch {
      remote = [];
    }
    const local = loadLocalAffiliates();
    // Merge by userId / code (remote wins on status when present)
    const byKey = {};
    for (const a of local) {
      byKey[a.userId || a.code] = { ...a };
    }
    for (const r of remote || []) {
      const key = r.user_id || r.code;
      byKey[key] = {
        userId: r.user_id,
        email: r.email,
        code: r.code,
        wallet: r.payout_wallet || '',
        status: r.status || 'pending',
        createdAt: r.created_at,
      };
    }
    const merged = Object.values(byKey);
    setAffiliatesList(merged);
    saveLocalAffiliates(merged.map((a) => ({
      userId: a.userId,
      email: a.email,
      code: a.code,
      wallet: a.wallet,
      status: a.status,
      createdAt: a.createdAt,
    })));
  };

  const setAffStatus = async (aff, status) => {
    const idKey = aff.userId || aff.code;
    setAffBusyId(idKey);
    try {
      if (aff.userId && session) {
        await sbUpdate('affiliates', { status }, { user_id: aff.userId }, session).catch(() => {});
      }
      setAffiliateStatusLocal(aff.userId, status);
      // also update by code if no userId match
      const list = loadLocalAffiliates().map((a) =>
        (aff.userId && a.userId === aff.userId) || a.code === aff.code ? { ...a, status } : a
      );
      saveLocalAffiliates(list);
      await loadAffiliates();
      showToast?.(`Affiliate ${aff.code} → ${status}`, status === 'active' ? 'success' : 'info');
    } catch (e) {
      showToast?.(e.message || 'Update failed', 'error');
    } finally {
      setAffBusyId(null);
    }
  };

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const apps = await sbSelect('apps', 'select=*&order=created_at.desc', session);
      setAllApps(apps || []);
    } catch (e) {
      setError('Could not load apps — ' + e.message);
    }
    try {
      const reviews = await sbSelect('app_reviews', 'select=id', session).catch(() => []);
      setTotalReviews((reviews || []).length);
    } catch {}
    try {
      const stats = await fetchVisitStats(session, visitRange);
      setVisitStats(stats);
    } catch {}
    try {
      await loadAffiliates();
    } catch {}
    setLoading(false);
  };

  useEffect(() => { loadData(); }, []);
  useEffect(() => {
    let cancelled = false;
    fetchVisitStats(session, visitRange).then(stats => {
      if (!cancelled) setVisitStats(stats);
    });
    return () => { cancelled = true; };
  }, [visitRange, session]);

  const handleApprove = async (app) => {
    setBusyId(app.id);
    setError('');
    try {
      await sbUpdate('apps', { status: 'approved' }, { id: app.id }, session);
      await loadData();
      showToast?.(`${app.name} approved`, 'success');
    } catch (e) {
      setError('Approve failed — ' + e.message);
      showToast?.('Approve failed — ' + e.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    const app = pendingDelete;
    setPendingDelete(null);
    if (!app) return;
    setBusyId(app.id);
    setError('');
    try {
      await sbDelete('app_reviews', { app_id: app.id }, session).catch(() => {});
      await sbDelete('wishlists', { app_id: app.id }, session).catch(() => {});
      await sbDelete('app_screenshots', { app_id: app.id }, session).catch(() => {});
      await sbDelete('app_bits', { app_id: app.id }, session).catch(() => {});
      await sbDelete('apps', { id: app.id }, session);
      await loadData();
      showToast?.(`${app.name} deleted`, 'success');
    } catch (e) {
      setError('Delete failed — ' + e.message);
      showToast?.('Delete failed — ' + e.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const pending = allApps.filter(a => a.status === 'pending');
  const approved = allApps.filter(a => a.status === 'approved');

  const bg = dark ? 'bg-[#0a0e27]' : 'bg-white';
  const text = dark ? 'text-white' : 'text-gray-900';
  const subtext = dark ? 'text-slate-400' : 'text-gray-500';
  const border = dark ? 'border-white/10' : 'border-gray-100';
  const card = dark ? 'bg-white/5' : 'bg-gray-50';
  const hoverBtn = dark ? 'hover:bg-white/10' : 'hover:bg-gray-100';

  return (
    <div className={`fixed inset-0 z-50 overflow-auto ${bg}`} style={{ fontFamily: "'Inter', sans-serif" }}>
      <div className={`sticky top-0 ${bg} border-b ${border} px-4 py-3 flex items-center gap-3 z-10`}>
        <button onClick={onClose} className={`p-2 -ml-2 rounded-lg ${hoverBtn} ${text}`}>
          <ArrowLeft size={20} />
        </button>
        <p className={`font-bold text-[15px] ${text}`}>Admin Dashboard</p>
      </div>

      <div className="nexa-app-detail-content max-w-3xl mx-auto px-4 md:px-8 py-6">
        {error && (
          <div className="mb-4 rounded-xl border border-amber-100 bg-amber-50 px-3 py-2.5 text-[12.5px] text-amber-900 leading-snug">
            <p className="font-semibold">{error}</p>
            <button type="button" className="mt-2 text-[12px] font-bold text-violet-700"
              onClick={() => reportErrorToSupport(buildErrorReportPayload({ message: error, where: 'dev_console' }))}>
              Send error log
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
          <div className={`rounded-2xl p-4 ${card}`}>
            <p className={`text-2xl font-extrabold ${text}`}>{allApps.length}</p>
            <p className={`text-[12px] ${subtext}`}>Total Apps</p>
          </div>
          <div className={`rounded-2xl p-4 ${card}`}>
            <p className="text-2xl font-extrabold text-amber-500">{pending.length}</p>
            <p className={`text-[12px] ${subtext}`}>Pending Review</p>
          </div>
          <div className={`rounded-2xl p-4 ${card}`}>
            <p className="text-2xl font-extrabold text-emerald-500">{approved.length}</p>
            <p className={`text-[12px] ${subtext}`}>Approved</p>
          </div>
          <div className={`rounded-2xl p-4 ${card}`}>
            <p className={`text-2xl font-extrabold ${text}`}>{totalReviews}</p>
            <p className={`text-[12px] ${subtext}`}>Total Reviews</p>
          </div>
        </div>

        
        {/* Store visitors */}
        <div className={`rounded-2xl border p-4 mb-8 ${border} ${card}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <p className={`font-bold text-[14px] ${text}`}>Store visitors</p>
              <p className={`text-[11.5px] ${subtext}`}>Page opens on NexaStore (1 count per browser per day)</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: '24h', label: '24h' },
                { id: '7d', label: '7 days' },
                { id: '30d', label: '30 days' },
                { id: 'all', label: 'All time' },
              ].map(r => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setVisitRange(r.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11.5px] font-bold ${
                    visitRange === r.id
                      ? 'bg-violet-600 text-white'
                      : dark
                        ? 'bg-white/10 text-slate-300'
                        : 'bg-white text-gray-600 border border-gray-200'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 mb-3">
            <div className={`rounded-xl p-3 ${dark ? 'bg-black/20' : 'bg-white'}`}>
              <p className={`text-[11px] font-semibold uppercase ${subtext}`}>Visits</p>
              <p className={`text-2xl font-extrabold text-violet-500`}>{visitStats.totalVisits}</p>
            </div>
            <div className={`rounded-xl p-3 ${dark ? 'bg-black/20' : 'bg-white'}`}>
              <p className={`text-[11px] font-semibold uppercase ${subtext}`}>Unique visitors</p>
              <p className={`text-2xl font-extrabold text-emerald-500`}>{visitStats.uniqueVisitors}</p>
            </div>
          </div>
          {visitStats.chart?.length > 0 ? (
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={visitStats.chart}>
                  <CartesianGrid strokeDasharray="3 3" stroke={dark ? 'rgba(255,255,255,0.08)' : '#e5e7eb'} />
                  <XAxis dataKey="day" tick={{ fontSize: 10, fill: dark ? '#94a3b8' : '#6b7280' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: dark ? '#94a3b8' : '#6b7280' }} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: 'none', background: dark ? '#12172f' : '#fff' }} />
                  <Bar dataKey="visits" name="Visits" fill="#7c3aed" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="visitors" name="Unique" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className={`text-[12.5px] ${subtext}`}>
              {visitStats.ok === false
                ? `Cloud table missing or blocked (${(visitStats.error || '').slice(0, 80)}). Showing visits recorded in this browser only until SQL is applied on the correct Supabase project.`
                : visitStats.source === 'local'
                  ? 'Showing local visits (this browser). Cloud table is empty or not receiving inserts yet.'
                  : 'No visits in this range yet.'}
            </p>
          )}
          {visitStats.ok === false && (
            <pre className={`mt-3 text-[10px] p-3 rounded-xl overflow-auto ${dark ? 'bg-black/40 text-slate-400' : 'bg-gray-100 text-gray-600'}`}>{`-- Run in the SAME Supabase project as NexaStore (mapswtriwoxlscjdakpk)
create table if not exists public.store_visits (
  id bigserial primary key,
  path text,
  visitor_id text,
  user_agent text,
  created_at timestamptz default now()
);
create index if not exists store_visits_created_at on public.store_visits (created_at desc);
alter table public.store_visits enable row level security;
drop policy if exists "anyone can insert visits" on public.store_visits;
drop policy if exists "authenticated can read visits" on public.store_visits;
create policy "anyone can insert visits" on public.store_visits for insert to anon, authenticated with check (true);
create policy "authenticated can read visits" on public.store_visits for select to authenticated using (true);
grant usage on schema public to anon, authenticated;
grant insert on public.store_visits to anon, authenticated;
grant select on public.store_visits to authenticated;
grant usage, select on sequence public.store_visits_id_seq to anon, authenticated;
-- Then: Project Settings → API → Reload schema (or wait 1–2 min)`}</pre>
          )}
        </div>

        {loading && <p className={`text-[13px] ${subtext}`}>Loading…</p>}

        {!loading && (
          <div className="mb-9">
            <h2 className={`font-bold text-[15px] ${text} mb-3`}>Pending Review ({pending.length})</h2>
            {pending.length === 0 && <p className={`text-[13px] ${subtext}`}>Nothing waiting on review.</p>}
            <div className="space-y-2">
              {pending.map(app => (
                <div key={app.id} className={`flex items-center gap-3 p-3 rounded-xl ${card}`}>
                  <SmallAppBadge app={app} size="w-11 h-11" themeClass={smallIconThemes[0]} />
                  <div className="flex-1 min-w-0">
                    <p className={`font-bold text-[13.5px] ${text} truncate`}>{app.name}</p>
                    <p className={`text-[12px] ${subtext} truncate`}>{app.category} · v{app.version || '1.0.0'}</p>
                  </div>
                  <button disabled={busyId === app.id} onClick={() => handleApprove(app)} className="bg-emerald-600 text-white px-3 py-1.5 rounded-lg font-semibold text-[12.5px] disabled:opacity-50 hover:bg-emerald-700 transition-colors">
                    {busyId === app.id ? '…' : 'Approve'}
                  </button>
                  <button disabled={busyId === app.id} onClick={() => setPendingDelete(app)} className="bg-red-600 text-white px-3 py-1.5 rounded-lg font-semibold text-[12.5px] disabled:opacity-50 hover:bg-red-700 transition-colors">
                    Reject
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {!loading && (
          <div>
            <h2 className={`font-bold text-[15px] ${text} mb-3`}>All Apps ({allApps.length})</h2>
            {allApps.length === 0 && <p className={`text-[13px] ${subtext}`}>No apps yet.</p>}
            <div className="space-y-2">
              {allApps.map((app, i) => (
                <div key={app.id} className={`flex items-center gap-3 p-3 rounded-xl ${card}`}>
                  <SmallAppBadge app={app} size="w-10 h-10" themeClass={smallIconThemes[(i + 1) % smallIconThemes.length]} />
                  <div className="flex-1 min-w-0">
                    <p className={`font-bold text-[13.5px] ${text} truncate`}>{app.name}</p>
                    <p className={`text-[12px] ${subtext} truncate`}>{app.category}</p>
                  </div>
                  <span className={`text-[11px] font-bold px-2 py-1 rounded-md flex-shrink-0 ${app.status === 'approved' ? 'bg-emerald-500/15 text-emerald-500' : 'bg-amber-500/15 text-amber-500'}`}>
                    {app.status}
                  </span>
                  <button disabled={busyId === app.id} onClick={() => setPendingDelete(app)} className={`p-2 rounded-lg ${hoverBtn} text-red-500 flex-shrink-0`}>
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {pendingDelete && (
        <ConfirmModal
          title={`Delete "${pendingDelete.name}"?`}
          message="This permanently removes the app, its screenshots, reviews, and file. This can't be undone."
          confirmLabel="Delete"
          danger
          dark={dark}
          onConfirm={confirmDelete}
          onCancel={() => setPendingDelete(null)}
        />
      )}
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
              <span className={`ml-1 font-semibold ${dark ? 'text-emerald-400' : 'text-emerald-600'}`}>{price.toFixed(2)} USDT</span>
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

function EmptyLibraryState({ view, session, onOpenAuth, onOpenDeveloper, dark }) {
  const map = {
    myapps: { icon: Gamepad2, title: 'No apps published yet', body: 'Apps you publish will show up here once approved.', cta: 'Publish an app' },
    installed: { icon: CheckSquare, title: 'Nothing installed yet', body: 'Apps you install from NexaStore will appear here.' },
    downloads: { icon: Download, title: 'No downloads yet', body: 'Your download history will show up here.' },
    wishlist: { icon: Heart, title: 'Your wishlist is empty', body: 'Save apps you want to try later.' },
    library: { icon: Package, title: 'Nothing here yet', body: '' },
  };
  const copy = map[view] || map.library;
  const Icon = copy.icon;
  return (
    <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
      <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-4 ${dark ? 'bg-white/10' : 'bg-gray-100'}`}>
        <Icon size={28} className={dark ? 'text-slate-400' : 'text-gray-400'} strokeWidth={2} />
      </div>
      <p className={`font-bold mb-1 ${dark ? 'text-white' : 'text-gray-900'}`}>{copy.title}</p>
      <p className={`text-[13px] max-w-xs ${dark ? 'text-slate-400' : 'text-gray-400'}`}>{copy.body}</p>
      {!session ? (
        <button onClick={onOpenAuth} className="mt-5 bg-gradient-to-r from-blue-600 to-violet-600 text-white px-5 py-2.5 rounded-xl font-semibold text-[13.5px]">
          Sign in
        </button>
      ) : copy.cta ? (
        <button onClick={onOpenDeveloper} className="mt-5 bg-gradient-to-r from-blue-600 to-violet-600 text-white px-5 py-2.5 rounded-xl font-semibold text-[13.5px]">
          {copy.cta}
        </button>
      ) : null}
    </div>
  );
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

function DesktopRightSidebar({ topApps, latestApps, onOpenApp, onOpenConsole }) {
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
  view, setView, session, profile, filteredApps, search, setSearch, loading, handleInstall, categories, onOpenAuth, onSignOut, onOpenDeveloper, onOpenApp, onOpenAdmin, installState, isOwned, wallet, onConnectWallet, onDisconnectWallet, onOpenTutorials, onOpenTutorial, onProfileUpdated, dark = false, setTheme }) {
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
                      {profile.is_owner && (
                        <button onClick={() => { onOpenAdmin(); setShowProfileMenu(false); }} className="w-full text-left px-2 py-2 rounded-lg hover:bg-gray-50 text-[13.5px] font-semibold text-violet-600 flex items-center gap-2">
                          <ShieldCheck size={15} /> Admin Dashboard
                        </button>
                      )}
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
                  wallet={wallet}
                  onConnectWallet={onConnectWallet}
                  onDisconnectWallet={onDisconnectWallet}
                  onOpenAdmin={onOpenAdmin}
                  onOpenDeveloper={onOpenDeveloper}
                  onOpenTutorials={onOpenTutorials}
                  onOpenTutorial={onOpenTutorial}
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
                    <EmptyLibraryState view="downloads" session={session} onOpenAuth={onOpenAuth} onOpenDeveloper={onOpenDeveloper} dark={dark} />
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
                    <EmptyLibraryState view={view} session={session} onOpenAuth={onOpenAuth} onOpenDeveloper={onOpenDeveloper} dark={dark} />
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-3 gap-y-5">
                      {(filteredApps || []).filter((a) => isOwned?.(a)).map((app, i) => (
                        <AppCard key={app.id} app={app} index={i} onOpen={onOpenApp} onInstall={handleInstall} installState={installState} owned={true} dark={dark} />
                      ))}
                    </div>
                  )
                )}
                {view === 'wishlist' && !wishlistLoading && wishlistApps.length === 0 && (
                  <EmptyLibraryState view="wishlist" session={session} onOpenAuth={onOpenAuth} onOpenDeveloper={onOpenDeveloper} dark={dark} />
                )}
              </div>
            )}

            {loading && view !== 'categories' && view !== 'profile' && <p className="text-center py-16 text-gray-400 text-sm">Loading apps…</p>}
            {!loading && filteredApps.length === 0 && !libraryViews.includes(view) && view !== 'profile' && <p className="text-center py-16 text-gray-400 text-sm">No apps found</p>}
          </div>

          <DesktopRightSidebar topApps={filteredApps} latestApps={filteredApps} onOpenApp={onOpenApp} onOpenConsole={onOpenDeveloper} />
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
  view, setView, session, profile, filteredApps, search, setSearch, loading, handleInstall, categories, onOpenAuth, onSignOut, onOpenDeveloper, onOpenApp, onOpenAdmin, installState, isOwned, wallet, onConnectWallet, onDisconnectWallet, onOpenTutorials, onOpenTutorial, onProfileUpdated, dark = false, setTheme }) {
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
                        {profile.is_owner && (
                          <button type="button" onClick={() => { onOpenAdmin(); setShowProfileMenu(false); }}
                            className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-gray-50 text-[13px] font-semibold text-gray-800 flex items-center gap-2">
                            <ShieldCheck size={15} className="text-violet-600" /> Admin Dashboard
                          </button>
                        )}
                        <button type="button" onClick={() => { onOpenDeveloper(); setShowProfileMenu(false); }}
                          className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-gray-50 text-[13px] font-semibold text-gray-800 flex items-center gap-2">
                          <Code size={15} className="text-violet-600" /> Developer
                        </button>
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
              wallet={wallet}
              onConnectWallet={onConnectWallet}
              onDisconnectWallet={onDisconnectWallet}
              onOpenAdmin={onOpenAdmin}
              onOpenDeveloper={onOpenDeveloper}
              onOpenTutorials={onOpenTutorials}
              onOpenTutorial={onOpenTutorial}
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
                <EmptyLibraryState view="downloads" session={session} onOpenAuth={onOpenAuth} onOpenDeveloper={onOpenDeveloper} dark={dark} />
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
                  <EmptyLibraryState view={view} session={session} onOpenAuth={onOpenAuth} onOpenDeveloper={onOpenDeveloper} dark={dark} />
                </div>
              ) : (
                (filteredApps || []).filter((a) => isOwned?.(a)).map((app, i) => (
                  <AppCard key={app.id} app={app} index={i} onOpen={onOpenApp} onInstall={handleInstall} installState={installState} owned={true} dark={dark} />
                ))
              )}
            </div>
          )}
          {view === 'wishlist' && !wishlistLoading && wishlistApps.length === 0 && (
            <EmptyLibraryState view="wishlist" session={session} onOpenAuth={onOpenAuth} onOpenDeveloper={onOpenDeveloper} dark={dark} />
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
function AffiliatePortal({ session, profile, paidApps, showToast, onAuth, onSignOut, onSessionFromAuth }) {
  const [showAuth, setShowAuth] = useState(false);

  const goStore = () => {
    window.location.href = '/';
  };

  return (
    <div className="min-h-screen bg-[#050505] text-zinc-100" style={{ fontFamily: "'Inter', sans-serif" }}>
      <div className="absolute inset-0 pointer-events-none" style={{
        background: 'radial-gradient(ellipse 80% 50% at 50% -10%, rgba(120,120,140,0.16), transparent 55%)',
      }} />
      <header className="relative z-10 flex items-center justify-between px-4 py-4 max-w-3xl mx-auto">
        <a href="/affiliates/" className="flex items-center gap-2">
          <img src="/branding/nexapulse-seal.png" alt="NexaPulse" className="w-10 h-10 rounded-full object-cover" />
          <div>
            <p className="text-[11px] font-bold tracking-[0.2em] uppercase text-zinc-400">NexaStore</p>
            <p className="text-[13px] font-bold text-zinc-100">Affiliate Program</p>
          </div>
        </a>
        <div className="flex items-center gap-2">
          <a href="/" className="text-[12px] font-semibold text-zinc-400 hover:text-white px-3 py-1.5 rounded-full border border-white/10">Store</a>
          {session ? (
            <button type="button" onClick={onSignOut} className="text-[12px] font-semibold text-zinc-300 px-3 py-1.5 rounded-full border border-white/10 hover:bg-white/5">Sign out</button>
          ) : (
            <button type="button" onClick={() => setShowAuth(true)} className="text-[12px] font-bold text-black px-3 py-1.5 rounded-full bg-gradient-to-b from-zinc-100 to-zinc-400">Sign in</button>
          )}
        </div>
      </header>

      <div className="relative z-10 max-w-3xl mx-auto px-4 pb-8">
        <div className="text-center pt-4 pb-6">
          <img src="/branding/nexapulse-seal.png" alt="" className="w-20 h-20 mx-auto rounded-full object-cover shadow-[0_0_40px_rgba(180,180,200,0.15)]" />
          <p className="mt-4 text-[11px] font-bold tracking-[0.28em] uppercase text-zinc-500">NexaStore · Affiliate Program</p>
          <h1 className="mt-2 text-[1.75rem] sm:text-[2.1rem] font-extrabold tracking-tight bg-gradient-to-b from-white via-zinc-300 to-zinc-500 bg-clip-text text-transparent">
            Get 10% when someone buys through your link.
          </h1>
          <p className="mt-4 text-[14px] text-zinc-400 max-w-md mx-auto leading-relaxed">
            Sign up on this page, generate a promo code for a paid app, and share your link. Payouts in USDT.
          </p>
          <p className="mt-3 text-[12px] text-zinc-500">
            Affiliates are already earning with NexaStore · <code className="text-zinc-300">app.nexapulse.pro/affiliates/</code>
          </p>
        </div>

        {!session || !profile ? (
          <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-6 text-center space-y-3">
            <p className="text-[15px] font-bold text-zinc-100">Sign in to join and open your dashboard</p>
            <p className="text-[13px] text-zinc-400">Signup, codes, and earnings stay on this page — you never leave /affiliates.</p>
            <button type="button" onClick={() => setShowAuth(true)}
              className="w-full max-w-sm mx-auto py-3 rounded-full font-bold text-[14px] text-black bg-gradient-to-b from-zinc-100 to-zinc-400">
              Sign in / Sign up
            </button>
          </div>
        ) : profile.is_owner ? (
          <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-6 text-center space-y-3">
            <p className="text-[15px] font-bold text-zinc-100">You are the store owner</p>
            <p className="text-[13px] text-zinc-400">Affiliate <strong className="text-zinc-200">Admin</strong> stays inside NexaStore. Promoter tools on this page are for affiliates only.</p>
            <a href="/" className="inline-flex py-3 px-6 rounded-full font-bold text-[14px] text-black bg-gradient-to-b from-zinc-100 to-zinc-400">
              Open NexaStore Admin
            </a>
          </div>
        ) : (
          <div className="rounded-2xl border border-white/10 overflow-hidden bg-[#0a0a0c]">
            <AffiliateDashboard
              session={session}
              profile={profile}
              onClose={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              dark={true}
              showToast={showToast}
              paidApps={paidApps}
              portal={true}
            />
          </div>
        )}
      </div>

      {showAuth && (
        <AuthModal
          onClose={() => setShowAuth(false)}
          onAuth={(sess) => {
            setShowAuth(false);
            onSessionFromAuth?.(sess);
          }}
          onWalletCreated={(info) => onWalletCreated?.(info)}
          dark={dark}
        />
      )}
    </div>
  );
}

function NexaStore() {
  const [view, setView] = useState('home');
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [allApps, setAllApps] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showAffiliateDash, setShowAffiliateDash] = useState(false);
  const [showAffiliateAdmin, setShowAffiliateAdmin] = useState(false);
  // Legacy ?open=affiliate → stay on /affiliates (never dump into main store profile)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('open') === 'affiliate') {
        if (!/^\/affiliates\/?$/i.test(window.location.pathname)) {
          window.location.replace('/affiliates/');
          return;
        }
        window.history.replaceState({}, '', '/affiliates/');
      }
    } catch {}
  }, []);

  const [showDevConsole, setShowDevConsole] = useState(false);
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
    const incomingPromo = getPromoFromUrl();
    if (incomingPromo) rememberPromo(incomingPromo);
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

  const [showAdmin, setShowAdmin] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [theme, setTheme] = useState(() => loadTheme());
  const dark = theme === 'dark';
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [fatalError, setFatalError] = useState(null);
  const [installState, setInstallState] = useState(null);
  const [wallet, setWallet] = useState(() => getStoredWallet());
  const [walletBackup, setWalletBackup] = useState(null);
  const [showWalletModal, setShowWalletModal] = useState(false);
  const [payApp, setPayApp] = useState(null);
  const [ownedTick, setOwnedTick] = useState(0); // force re-render after purchase
  const [showTutorialHub, setShowTutorialHub] = useState(false);
  const [activeTutorial, setActiveTutorial] = useState(null);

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
        const apps = await sbSelect('apps', 'status=eq.approved&select=*&order=created_at.desc&limit=50');
        if (!cancelled) setAllApps(await enrichAppsWithDevelopers(apps || []));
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

  const openTutorialHub = () => setShowTutorialHub(true);
  const openTutorialById = async (tutorialId, walletName) => {
    const list = await loadTutorials();
    const tut = findTutorial(list, tutorialId, walletName);
    if (tut) {
      setActiveTutorial(tut);
      setShowTutorialHub(false);
    } else {
      setShowTutorialHub(true);
      showToast('Tutorial not found for that wallet — browse the full list.', 'info');
    }
  };

  

  const isOwned = (app) => {
    const price = parseFloat(app?.price) || 0;
    if (price <= 0) return true;
    return hasPurchased(app.id, profile?.id);
  };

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
    const price = parseFloat(app.price) || 0;
    if (price > 0 && !isOwned(app)) {
      if (!session) {
        setShowAuthModal(true);
        showToast('Sign in to purchase apps.', 'info');
        return;
      }
      // Open NexaPay checkout (USDT on Polygon). Wallet setup is optional and available in Profile.
      setPayApp(app);
      return;
    }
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
          // Link managed wallet for returning users (create if missing)
          try {
            const ensured = await ensureNexaStoreWallet({
              userId: user.id,
              email: user.email,
              password: null,
              accessToken: token,
            });
            setWallet(getStoredWallet());
            if (ensured?.created && ensured.mnemonic) {
              setWalletBackup({ address: ensured.address, mnemonic: ensured.mnemonic, privateKey: ensured.privateKey });
            }
          } catch (we) { console.warn('wallet ensure', we); }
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

  const openDeveloper = () => {
    if (!session) { setShowAuthModal(true); return; }
    setShowDevConsole(true);
  };

  const refreshApps = async () => {
    try {
      const apps = await sbSelect('apps', 'status=eq.approved&select=*&order=created_at.desc&limit=50');
      setAllApps(await enrichAppsWithDevelopers(apps || []));
    } catch (e) {
      console.error('Failed to refresh apps:', e);
    }
  };

  const shared = {
    view, setView, session, profile, filteredApps, search, setSearch, loading, handleInstall, dark, theme, setTheme,
    categories, onOpenAuth: () => setShowAuthModal(true), onSignOut: handleSignOut, onOpenDeveloper: openDeveloper,
    onOpenApp: (app) => setSelectedApp(app), onOpenAdmin: () => setShowAdmin(true),
    installState, showToast, isOwned,
    wallet,
    onConnectWallet: () => setShowWalletModal(true),
    onDisconnectWallet: () => {
      setStoredWallet(null);
      setWallet(null);
      showToast('Wallet disconnected', 'info');
    },
    onOpenTutorials: openTutorialHub,
    onProfileUpdated: setProfile,
            onOpenTutorial: openTutorialById,
  };
  void ownedTick;

  const pathName = typeof window !== 'undefined' ? window.location.pathname : '/';
  const isKnownPath =
    pathName === '/' ||
    pathName === '' ||
    /^\/affiliates\/?$/i.test(pathName) ||
    /^\/(about|payments|terms|privacy|contact|studio|app|tutorials)(\/|$)/i.test(pathName) ||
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

  // Affiliates removed — old /affiliates links go home
  if (typeof window !== 'undefined' && (/^\/affiliates\/?$/i.test(window.location.pathname) || window.location.search.includes('portal=affiliate'))) {
    try { window.history.replaceState({}, '', '/'); } catch {}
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
          onWalletCreated={(info) => {
            setWalletBackup(info);
            setWallet(getStoredWallet());
          }}
        />
      )}
      {walletBackup && (
        <WalletBackupModal
          walletInfo={walletBackup}
          dark={dark}
          onClose={() => setWalletBackup(null)}
        />
      )}
      {showDevConsole && session && profile && (
        <>
          <div className="md:hidden">
            <DevConsole session={session} profile={profile} onClose={() => setShowDevConsole(false)} onPublished={refreshApps} dark={dark} showToast={showToast} onProfileUpdated={setProfile} />
          </div>
          <div className="hidden md:block">
            <DevConsole session={session} profile={profile} onClose={() => setShowDevConsole(false)} onPublished={refreshApps} dark={dark} showToast={showToast} onProfileUpdated={setProfile} />
          </div>
        </>
      )}
      {showAdmin && session && profile && profile.is_owner && (
        <>
          <div className="md:hidden">
            <AdminDashboard session={session} profile={profile} onClose={() => { setShowAdmin(false); refreshApps(); }} dark={dark} showToast={showToast} />
          </div>
          <div className="hidden md:block">
            <AdminDashboard session={session} profile={profile} onClose={() => { setShowAdmin(false); refreshApps(); }} dark={dark} showToast={showToast} />
          </div>
        </>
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
      {showWalletModal && (
        <WalletSetupModal
          dark={dark}
          onClose={() => setShowWalletModal(false)}
          onConnected={(w) => {
            setWallet(w);
            showToast(`Connected ${w.name}`, 'success');
          }}
          onOpenTutorial={openTutorialById}
        />
      )}
      {payApp && !showWalletModal && !showTutorialHub && !activeTutorial && (
        <PaymentModal
          app={payApp}
          session={session}
          profile={profile}
          wallet={wallet}
          dark={dark}
          onClose={() => setPayApp(null)}
          onNeedWallet={() => setShowWalletModal(true)}
          onOpenTutorials={openTutorialHub}
          onOpenTutorial={openTutorialById}
          onPaid={(app) => {
            setOwnedTick(t => t + 1);
            showToast(`Purchased ${app.name} — starting download…`, 'success');
            setPayApp(null);
            setTimeout(() => doDownload(app), 400);
          }}
        />
      )}
      {showTutorialHub && !activeTutorial && (
        <TutorialHub
          dark={dark}
          onClose={() => setShowTutorialHub(false)}
          onOpenTutorial={(tut) => { setActiveTutorial(tut); setShowTutorialHub(false); }}
        />
      )}
      {activeTutorial && (
        <TutorialViewer
          dark={dark}
          tutorial={activeTutorial}
          onBack={() => { setActiveTutorial(null); setShowTutorialHub(true); }}
          onClose={() => { setActiveTutorial(null); setShowTutorialHub(false); }}
        />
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
      body: 'Browse featured apps, charts, and categories. Tap any app for details, screenshots, and install or buy with USDT.',
    },
    {
      title: 'Library',
      body: 'Downloads, wishlist, and apps you own show up under Library. Re-download anytime from there.',
    },
    {
      title: 'Profile',
      body: 'Manage your account, wallet for payments, tutorials, support, and the Developer Console if you publish apps.',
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
              {step === 2 && 'Tip: free apps install immediately; paid apps unlock after USDT payment.'}
              {step === 3 && 'Tip: connect a wallet before checkout so payment can open in your browser extension.'}
              {step === 0 && 'NexaStore is the marketplace. NexaPay handles USDT checkout on supported networks.'}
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
