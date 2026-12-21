/* Kiwi Go Tracker - PWA locale, senza backend. Dati personali salvati sul dispositivo. */
import { BASES, TASTES as TASTE_HEX } from './palette.js';

const STORAGE_KEY = 'kiwi-go-tracker-db-v1';
const THEME_KEY = 'kiwi-theme';
const DAY_MS = 24 * 60 * 60 * 1000;
const POD_CAPACITY = 1000;
const PUFF_LIQUID_ML_ESTIMATE = 0.001; // Ipotesi indicativa modificabile nel codice, non misura clinica.

const BASE_COLORS = Object.fromEntries(Object.entries(BASES).map(([name, def]) => [name, def.hex]));
const TASTES = TASTE_HEX;
const BRAND_MARK = `<svg viewBox="92 58 332 372" aria-hidden="true"><path fill="currentColor" d="M252 65c-24 0-43 13-54 35L107 278c-15 31-2 68 29 83l76 37c25 12 54 4 75-14l105-91c30-26 38-69 19-105L307 97c-12-21-31-32-55-32Zm0 58c5 0 9 3 12 8l92 176c5 9 3 21-5 28l-99 86c-4 4-10 5-15 2l-76-37c-6-3-8-10-5-16l83-178c3-6 7-9 13-9Z"/><path fill="var(--accent)" d="M333 190 400 320c10 20 4 45-14 60l-37 31c-17 14-41 15-59 2l-38-27 49-41 37 22 17-14-54-105 32-58Z"/></svg>`;
const $ = (selector, root = document) => root.querySelector(selector);
function uiIcon(name, size = 18) { return `<svg class="ui-icon" width="${size}" height="${size}" aria-hidden="true" focusable="false"><use href="icons/sprite.svg#${name}"></use></svg>`; }
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/* ------------------------------------------------------------------ tema */
function getThemePref() { try { return localStorage.getItem(THEME_KEY) || 'light'; } catch (error) { return 'light'; } }
function resolveTheme(pref) {
  return pref === 'dark' || (pref === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
}
function currentTheme() { return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'; }
function refreshThemeControls() {
  const dark = currentTheme() === 'dark';
  $$('[data-action="toggle-theme"]').forEach((button) => {
    button.innerHTML = uiIcon(dark ? 'sun' : 'moon', 20);
    button.setAttribute('aria-label', dark ? 'Passa al tema chiaro' : 'Passa al tema scuro');
  });
  const pref = getThemePref();
  $$('[data-action="theme-pref"]').forEach((button) => {
    const active = button.dataset.value === pref;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}
function applyTheme(pref, { animate = true } = {}) {
  try { localStorage.setItem(THEME_KEY, pref); } catch (error) { /* tema non persistente */ }
  const theme = resolveTheme(pref);
  const root = document.documentElement;
  if (animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    root.classList.add('theme-anim');
    setTimeout(() => root.classList.remove('theme-anim'), 380);
  }
  root.dataset.theme = theme;
  $('#metaTheme')?.setAttribute('content', theme === 'dark' ? '#070d0a' : '#ffffff');
  sceneController?.setTheme(theme);
  refreshThemeControls();
  snapRetries = 0;
  if (typeof hydrateDeviceImages === 'function' && view === 'app') hydrateDeviceImages();
}
function themeButton() { return `<button class="icon-button" type="button" data-action="toggle-theme" aria-label="Cambia tema"></button>`; }


/* ------------------------------------------------------------------ render 3D come immagine */
const SNAP_KEY = 'kiwi-snap-v3';
let snapCache = {};
try { snapCache = JSON.parse(localStorage.getItem(SNAP_KEY) || '{}'); } catch (error) { snapCache = {}; }
function snapKey(device, base, taste) { return [currentTheme(), device, base, taste].join('|'); }
function deviceImage(profile, height = 128) {
  const width = Math.round(height / 2);
  const key = snapKey(profile.deviceType, profile.baseColor, profile.taste);
  const url = snapCache[key];
  return `<span class="device-img" data-snap-device="${escapeHTML(profile.deviceType)}" data-snap-base="${escapeHTML(profile.baseColor)}" data-snap-taste="${escapeHTML(profile.taste)}" data-rendered="${url ? escapeHTML(key) : ''}" style="width:${width}px;height:${height}px">${url ? `<img src="${url}" alt="" width="${width}" height="${height}">` : deviceSvg(profile.baseColor, profile.taste, height)}</span>`;
}
let hydrating = false;
async function hydrateDeviceImages() {
  if (hydrating) return;
  hydrating = true;
  try {
    for (const node of $$('[data-snap-device]')) {
      const key = snapKey(node.dataset.snapDevice, node.dataset.snapBase, node.dataset.snapTaste);
      if (node.dataset.rendered === key) continue;
      let url = snapCache[key];
      if (!url) {
        const module = await import('./three-scene.js');
        url = await module.mountDeviceScene(document.createElement('canvas'), { deviceType: node.dataset.snapDevice, baseColor: node.dataset.snapBase, taste: node.dataset.snapTaste }, { theme: currentTheme(), snapshot: true, size: [160, 300] });
        if (!url) return; // WebGL assente: resta il disegno di ripiego
        snapCache[key] = url;
        const keys = Object.keys(snapCache);
        if (keys.length > 14) delete snapCache[keys[0]];
        try { localStorage.setItem(SNAP_KEY, JSON.stringify(snapCache)); } catch (error) { /* spazio esaurito: cache solo in memoria */ }
      }
      if (!node.isConnected) continue;
      const h = node.clientHeight || 128;
      node.innerHTML = `<img src="${url}" alt="" width="${Math.round(h / 2)}" height="${h}">`;
      node.dataset.rendered = key;
    }
  } catch (error) {
    console.info('Render del dispositivo non disponibile, resta il disegno di ripiego.', error);
  } finally {
    hydrating = false;
    // se nel frattempo è cambiato qualcosa (tema, schermata) riparti
    if ($$('[data-snap-device]').some((n) => n.dataset.rendered !== snapKey(n.dataset.snapDevice, n.dataset.snapBase, n.dataset.snapTaste)) && !document.hidden && snapRetries++ < 3) hydrateDeviceImages();
  }
}
let snapRetries = 0;

/* ------------------------------------------------------------------ installazione PWA */
let deferredInstallPrompt = null;
const UA = navigator.userAgent || '';
const isIOS = /iPad|iPhone|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/i.test(UA);
const isInAppBrowser = /FBAN|FBAV|Instagram|Line\/|TikTok|Snapchat|Twitter|; wv\)/i.test(UA);
const isIOSSafari = isIOS && /Safari/.test(UA) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA/.test(UA);
function isStandalone() { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; }
function isMobileDevice() { return isIOS || isAndroid || (window.matchMedia('(pointer: coarse)').matches && window.innerWidth < 820); }
function installAvailable() { return !isStandalone() && (Boolean(deferredInstallPrompt) || isMobileDevice()); }
function updateInstallUI() {
  const visible = installAvailable();
  const topButton = $('#installButton');
  if (topButton) topButton.hidden = !visible;
  $$('[data-install-slot]').forEach((node) => { node.hidden = !visible; });
}
function installGuide() {
  if (isInAppBrowser) {
    return { title: 'Apri prima nel browser', steps: [
      ['more', 'Tocca il menu ⋯ o l’icona di condivisione in alto o in basso.'],
      ['external', `Scegli “Apri nel browser” (${isIOS ? 'Safari' : 'Chrome'}).`],
      ['download', 'Da lì usa di nuovo “Installa”.']
    ], note: 'I browser integrati in altre app (Instagram, Facebook, TikTok…) non permettono di aggiungere un sito alla Home.' };
  }
  if (isIOS) {
    return { title: 'Aggiungi alla schermata Home', steps: [
      ['share', isIOSSafari ? 'Tocca il pulsante Condividi nella barra in basso.' : 'Tocca Condividi (o il menu ⋯) accanto alla barra degli indirizzi.'],
      ['plus', 'Scorri e scegli “Aggiungi alla schermata Home”.'],
      ['check', 'Conferma con “Aggiungi”: troverai l’icona Kiwi Tracker tra le tue app.']
    ], note: isIOSSafari ? 'Su iPhone e iPad Apple non mostra un pulsante di installazione automatico: questa è la procedura ufficiale.' : 'Se non vedi la voce, apri questa pagina in Safari: è il browser più affidabile per aggiungerla alla Home su iOS.' };
  }
  if (isAndroid) {
    const insecure = !window.isSecureContext;
    return { title: 'Installa l’app', steps: [
      ['more', 'Apri il menu ⋮ di Chrome in alto a destra.'],
      ['download', 'Tocca “Installa app” oppure “Aggiungi a schermata Home”.'],
      ['check', 'Conferma: l’app si aprirà a schermo intero, senza barra del browser.']
    ], note: insecure ? 'Attenzione: questo indirizzo non è HTTPS, quindi Chrome offre solo una scorciatoia e non l’installazione vera (niente uso offline). Pubblica l’app su un indirizzo HTTPS per averla completa.' : 'Se la voce non compare, ricarica la pagina una volta e riprova: Chrome la propone dopo aver caricato l’app.' };
  }
  return { title: 'Installa sul computer', steps: [
    ['download', 'Cerca l’icona di installazione nella barra degli indirizzi (Chrome, Edge).'],
    ['check', 'Conferma “Installa”: l’app si apre in una finestra dedicata.']
  ], note: 'Safari e Firefox da desktop non supportano l’installazione di app web.' };
}
function openInstallSheet() {
  const guide = installGuide();
  const sheet = $('#sheet');
  $('#sheetPanel').innerHTML = `
    <div class="sheet-grip" aria-hidden="true"></div>
    <h2 id="sheetTitle">${escapeHTML(guide.title)}</h2>
    <ol class="sheet-steps">${guide.steps.map(([icon, text], index) => `<li><span class="step-badge">${index + 1}</span><span class="step-text">${escapeHTML(text)}</span>${uiIcon(icon, 20)}</li>`).join('')}</ol>
    <p class="field-help">${escapeHTML(guide.note)}</p>
    <button class="btn primary full" type="button" data-action="close-sheet" style="margin-top:18px">Ho capito</button>`;
  sheet.hidden = false;
  requestAnimationFrame(() => sheet.classList.add('open'));
  $('#sheetPanel [data-action="close-sheet"]').focus();
}
function closeInstallSheet() {
  const sheet = $('#sheet');
  sheet.classList.remove('open');
  setTimeout(() => { sheet.hidden = true; }, 320);
}
async function startInstall() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice.catch(() => null);
    deferredInstallPrompt = null;
    if (choice?.outcome === 'accepted') showToast('Installazione avviata.');
    updateInstallUI();
    return;
  }
  openInstallSheet();
}

/* ------------------------------------------------------------------ transizione tra sezioni */
const TAB_ORDER = ['home', 'calendar', 'pods'];
let tabBusy = false;
function setNavActive() {
  const nav = $('#bottomNav');
  if (nav) nav.dataset.active = String(Math.max(0, TAB_ORDER.indexOf(activeTab)));
  $$('.nav-item').forEach((button) => {
    const on = button.dataset.tab === activeTab;
    button.classList.toggle('active', on);
    if (on) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  });
}
async function switchTab(next) {
  if (next === activeTab || tabBusy) return;
  const dir = TAB_ORDER.indexOf(next) > TAB_ORDER.indexOf(activeTab) ? 1 : -1;
  const apply = () => { activeTab = next; render(); window.scrollTo(0, 0); };
  const el = $('#appView');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  activeTab_pending(next);
  if (reduced || !el.animate) { apply(); return; }
  tabBusy = true;
  try {
    await el.animate([{ opacity: 1, transform: 'none', filter: 'blur(0)' }, { opacity: 0, transform: `translateX(${-dir * 26}px)`, filter: 'blur(3px)' }], { duration: 150, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }).finished;
    apply();
    el.getAnimations().forEach((animation) => animation.cancel());
    el.animate([{ opacity: 0, transform: `translateX(${dir * 32}px)`, filter: 'blur(4px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }], { duration: 360, easing: 'cubic-bezier(.22,1,.36,1)' });
  } catch (error) {
    apply();
  } finally {
    tabBusy = false;
  }
}
function activeTab_pending(next) {
  // sposta subito l'indicatore del menu: lo scorrimento parte insieme al tocco
  const nav = $('#bottomNav');
  if (nav) nav.dataset.active = String(Math.max(0, TAB_ORDER.indexOf(next)));
  $$('.nav-item').forEach((button) => button.classList.toggle('active', button.dataset.tab === next));
}

/* ------------------------------------------------------------------ grafica */
let svgUid = 0;
function mixColor(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `#${pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}
function deviceSvg(baseName, tasteName, height = 150) {
  const id = `dv${++svgUid}`;
  const base = BASE_COLORS[baseName] || BASE_COLORS.Silver;
  const taste = TASTES[tasteName] || TASTES.Altro;
  const hi = mixColor(base, '#ffffff', 0.55);
  const lo = mixColor(base, '#000000', 0.38);
  return `<svg class="device-svg" viewBox="0 0 64 168" width="${Math.round(height * 64 / 168)}" height="${height}" aria-hidden="true">
    <defs>
      <linearGradient id="${id}b" x1="0" x2="1"><stop offset="0" stop-color="${lo}"/><stop offset=".2" stop-color="${hi}"/><stop offset=".55" stop-color="${base}"/><stop offset=".84" stop-color="${hi}"/><stop offset="1" stop-color="${lo}"/></linearGradient>
      <linearGradient id="${id}l" x1="0" x2="1"><stop offset="0" stop-color="${mixColor(taste, '#000000', 0.2)}"/><stop offset=".3" stop-color="${mixColor(taste, '#ffffff', 0.3)}"/><stop offset="1" stop-color="${taste}"/></linearGradient>
    </defs>
    <rect x="12" y="58" width="40" height="106" rx="10" fill="url(#${id}b)"/>
    <rect x="12" y="58" width="40" height="3.5" rx="1.7" fill="#fff" opacity=".6"/>
    <rect x="14.5" y="16" width="35" height="46" rx="9" fill="${taste}" opacity=".18"/>
    <rect x="14.5" y="16" width="35" height="46" rx="9" fill="none" stroke="${mixColor(taste, '#ffffff', 0.4)}" stroke-width="1.2" opacity=".8"/>
    <rect x="18" y="27" width="28" height="31" rx="6" fill="url(#${id}l)"/>
    <rect x="22" y="3" width="20" height="16" rx="6" fill="${mixColor(taste, '#ffffff', 0.55)}"/>
    <path d="M27.5 106v26M27.5 120l11-13M31.5 117l8.5 15" stroke="#fff" stroke-opacity=".6" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  </svg>`;
}
function ringSvg(percent, count) {
  const N = 84, cx = 160, cy = 160;
  const on = count > 0 ? Math.max(1, Math.round(Math.min(100, percent) / 100 * N)) : 0;
  let ticks = '';
  for (let i = 0; i < N; i++) {
    const angle = (-90 + (i * 360) / N) * Math.PI / 180;
    const noise = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
    const outer = 152, inner = outer - (15 + 10 * noise);
    ticks += `<line class="tick${i < on ? ' on' : ''}" x1="${(cx + inner * Math.cos(angle)).toFixed(1)}" y1="${(cy + inner * Math.sin(angle)).toFixed(1)}" x2="${(cx + outer * Math.cos(angle)).toFixed(1)}" y2="${(cy + outer * Math.sin(angle)).toFixed(1)}"/>`;
  }
  let seeds = '';
  for (let i = 0; i < 24; i++) {
    const deg = (i * 360) / 24 + 7.5;
    const angle = deg * Math.PI / 180;
    seeds += `<ellipse class="seed" cx="${(cx + 108 * Math.cos(angle)).toFixed(1)}" cy="${(cy + 108 * Math.sin(angle)).toFixed(1)}" rx="2.3" ry="4.6" transform="rotate(${(deg - 90).toFixed(1)} ${(cx + 108 * Math.cos(angle)).toFixed(1)} ${(cy + 108 * Math.sin(angle)).toFixed(1)})"/>`;
  }
  return `<svg viewBox="0 0 320 320" aria-hidden="true">${ticks}<g class="seeds">${seeds}</g></svg>`;
}

let db = readDatabase();
let currentUser = null;
let view = 'auth'; // auth | config | app
let authMode = 'login';
let activeTab = 'home';
let logPulse = false; // vero solo subito dopo la registrazione di un tiro: fa partire l'orbita dei semi
let configReturnTab = 'home';
let draftConfig = null;
let selectedDay = dayKey(new Date());
let visibleMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let sceneController = null;
let sceneToken = 0;
let toastTimeout = null;

function readDatabase() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (parsed && Array.isArray(parsed.users)) return parsed;
  } catch (error) {
    console.warn('Archivio locale non leggibile:', error);
  }
  return { version: 1, users: [], currentUserId: null };
}
function saveDatabase() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch (error) {
    showToast('Spazio locale non disponibile: esporta i tuoi dati.');
    console.error(error);
  }
}
function uid() {
  return globalThis.crypto?.randomUUID?.() || `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
function dayKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function parseDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function formatDate(date, options = { day: 'numeric', month: 'long', year: 'numeric' }) {
  return new Intl.DateTimeFormat('it-IT', options).format(date);
}
function escapeHTML(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}
function money(value) {
  return new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(value || 0);
}
function formatTime(dateLike) {
  return new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit' }).format(new Date(dateLike));
}
function getUser() {
  return db.users.find((user) => user.id === db.currentUserId) || null;
}
function getProfile() {
  return currentUser?.profile || {};
}
function getData() {
  return currentUser?.data || { logs: [], podHistory: [], activePod: null };
}
function defaultProfile() {
  return {
    deviceType: 'Kiwi Go', baseColor: 'Silver', taste: 'Mango Ice', customTaste: '',
    nicotine: 20, goal: 100, podPrice: 4.50, onboardingDone: false
  };
}
function defaultData(profile) {
  return {
    logs: [], podHistory: [],
    activePod: { id: uid(), taste: profile.taste || 'Mango Ice', puffs: 0, capacity: POD_CAPACITY, installedAt: new Date().toISOString() }
  };
}
function syncCurrentUser() {
  currentUser = getUser();
  if (!currentUser) {
    view = 'auth';
    return;
  }
  currentUser.profile ||= defaultProfile();
  currentUser.data ||= defaultData(currentUser.profile);
  currentUser.data.logs ||= [];
  currentUser.data.podHistory ||= [];
  if (!currentUser.data.activePod) currentUser.data.activePod = defaultData(currentUser.profile).activePod;
  view = currentUser.profile.onboardingDone ? 'app' : 'config';
  saveDatabase();
}

/* Password derivation with PBKDF2: no password in chiaro viene scritto nel localStorage.
   Resta comunque un accesso locale dimostrativo, non un sistema di account cloud. */
function bytesToBase64(bytes) {
  let binary = '';
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}
function base64ToBytes(value) {
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
}
async function derivePassword(password, saltBase64) {
  if (!globalThis.crypto?.subtle) throw new Error('Per creare un profilo serve aprire l’app tramite HTTPS o localhost.');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: base64ToBytes(saltBase64), iterations: 120000, hash: 'SHA-256' }, key, 256);
  return bytesToBase64(new Uint8Array(bits));
}
async function registerAccount({ username, email, password }) {
  const duplicate = db.users.some((u) => u.email.toLowerCase() === email.toLowerCase() || u.username.toLowerCase() === username.toLowerCase());
  if (duplicate) throw new Error('Esiste già un profilo con questa email o username.');
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const saltBase64 = bytesToBase64(salt);
  const passwordHash = await derivePassword(password, saltBase64);
  const profile = defaultProfile();
  const user = { id: uid(), username, email, salt: saltBase64, passwordHash, createdAt: new Date().toISOString(), profile, data: defaultData(profile) };
  db.users.push(user);
  db.currentUserId = user.id;
  saveDatabase();
  syncCurrentUser();
}
async function loginAccount({ identifier, password }) {
  const user = db.users.find((u) => u.email.toLowerCase() === identifier.toLowerCase() || u.username.toLowerCase() === identifier.toLowerCase());
  if (!user) throw new Error('Profilo non trovato. Controlla email o username.');
  const hash = await derivePassword(password, user.salt);
  if (hash !== user.passwordHash) throw new Error('Password non corretta.');
  db.currentUserId = user.id;
  saveDatabase();
  syncCurrentUser();
}

function setHeaderVisibility(visible) {
  $('#topbar').hidden = !visible;
  $('#bottomNav').hidden = !visible || view !== 'app';
  $('#headerSettings').hidden = !visible;
}
function render() {
  if (view === 'auth') {
    disposeScene();
    setHeaderVisibility(false);
    $('#appView').innerHTML = renderAuth();
  } else if (view === 'config') {
    $('#bottomNav').hidden = true;
    $('#topbar').hidden = true;
    $('#appView').innerHTML = renderConfigurator();
    mountScene();
  } else {
    disposeScene();
    setHeaderVisibility(true);
    $('#bottomNav').hidden = false;
    $('#appView').innerHTML = activeTab === 'home' ? renderHome() : activeTab === 'calendar' ? renderCalendar() : renderPods();
    setNavActive();
  }
  refreshThemeControls();
  updateInstallUI();
  hydrateDeviceImages();
}

function renderAuth() {
  const registering = authMode === 'register';
  return `
    <div class="auth-screen">
      <div class="auth-top"><span class="brand-mark" aria-hidden="true">${BRAND_MARK}</span>${themeButton()}</div>
      <div class="auth-hero">
        <h1>Più consapevolezza.<br><span>Meno automatismi.</span></h1>
        <p>Un diario personale per osservare le tue abitudini, capire i momenti più frequenti e tenere traccia dei tuoi obiettivi.</p>
      </div>
      <div class="segmented segment-switch" role="tablist" aria-label="Accesso o registrazione">
        <button type="button" data-action="auth-mode" data-mode="login" class="${registering ? '' : 'active'}">Accedi</button>
        <button type="button" data-action="auth-mode" data-mode="register" class="${registering ? 'active' : ''}">Registrati</button>
      </div>
      <form id="authForm" class="form-stack" novalidate>
        ${registering ? `<div class="field"><label for="authUsername">Username</label><input id="authUsername" name="username" autocomplete="username" placeholder="Come vuoi essere chiamato" required maxlength="28"></div>` : ''}
        <div class="field"><label for="authIdentifier">${registering ? 'Email' : 'Email o username'}</label><input id="authIdentifier" name="identifier" type="${registering ? 'email' : 'text'}" autocomplete="${registering ? 'email' : 'username'}" placeholder="${registering ? 'nome@email.com' : 'La tua email o username'}" required></div>
        <div class="field"><label for="authPassword">Password</label><input id="authPassword" name="password" type="password" autocomplete="${registering ? 'new-password' : 'current-password'}" placeholder="${registering ? 'Almeno 8 caratteri' : 'La tua password'}" minlength="8" required></div>
        <div id="authError" class="form-error" aria-live="polite"></div>
        <button class="btn primary full" id="authSubmit" type="submit">${registering ? 'Crea il mio profilo' : 'Accedi'} ${uiIcon('arrow-right', 18)}</button>
      </form>
      <div data-install-slot hidden style="margin-top:18px"><button class="text-button" type="button" data-action="install">${uiIcon('download', 16)} Aggiungi alla schermata Home</button></div>
      <p class="auth-note">I dati restano su questo dispositivo. Non inserire informazioni personali che non desideri conservare in locale. Questo strumento non è un dispositivo medico né un servizio sanitario.</p>
    </div>`;
}

function getTasteName(config = getProfile()) {
  return config.taste === 'Altro' && config.customTaste?.trim() ? config.customTaste.trim() : config.taste;
}
function renderConfigurator() {
  const config = draftConfig || { ...defaultProfile(), ...getProfile() };
  const firstTime = !getProfile().onboardingDone;
  const seg = (action, items, current) => `<div class="segmented" role="group">${items.map(([value, label]) => `<button type="button" data-action="${action}" data-value="${value}" class="${String(current) === String(value) ? 'active' : ''}" aria-pressed="${String(current) === String(value)}">${label}</button>`).join('')}</div>`;
  return `
    <div class="config-header">
      <button class="back-button" type="button" data-action="config-back" ${firstTime ? 'hidden' : ''}>${uiIcon('arrow-left', 18)} Indietro</button>
      ${firstTime ? '<span class="brand-mark" aria-hidden="true" style="width:32px;height:32px">' + BRAND_MARK + '</span>' : ''}
      ${themeButton()}
    </div>
    <div class="page-heading" style="margin-bottom:0"><div><h1>${firstTime ? 'Configuriamo il tuo device.' : 'Il tuo setup'}</h1><p class="subtitle">Ruota il modello e scegli i dettagli del dispositivo.</p></div></div>
    <div class="stage" id="deviceStage">
      <canvas id="deviceCanvas" aria-label="Modello 3D interattivo del dispositivo"></canvas>
      <div class="model-fallback" id="modelFallback" hidden>${deviceSvg(config.baseColor, config.taste, 300)}</div>
      <div class="stage-caption"><strong id="stageTitle">${escapeHTML(config.deviceType)}</strong><span id="stageSub">${escapeHTML(config.baseColor)} · ${escapeHTML(config.taste === 'Altro' && config.customTaste ? config.customTaste : config.taste)}</span></div>
      <div class="stage-hint">Trascina per ruotare, tocca per accendere</div>
      <div class="view-switch" id="viewSwitch" role="group" aria-label="Inquadratura">
        <button type="button" class="active" data-action="scene-view" data-value="full">Intero</button>
        <button type="button" data-action="scene-view" data-value="pod">Pod</button>
        <button type="button" data-action="scene-view" data-value="profile">Profilo</button>
      </div>
    </div>

    <div class="config-section">
      <h2>Modello</h2>
      ${seg('device-type', [['Kiwi Go', 'Kiwi Go'], ['Kiwi Go+', 'Kiwi Go+']], config.deviceType)}
    </div>
    <div class="config-section">
      <div class="card-note"><h2>Colore del corpo</h2><span class="muted small" id="baseColorLabel">${escapeHTML(config.baseColor)}</span></div>
      <div class="color-options" role="group" aria-label="Colore base">
        ${Object.entries(BASE_COLORS).map(([name, color]) => `<button type="button" class="swatch" title="${name}" aria-label="${name}" aria-pressed="${config.baseColor === name}" data-action="base-color" data-value="${name}" style="background:${color}"></button>`).join('')}
      </div>
    </div>
    <div class="config-section">
      <h2>Gusto della pod</h2>
      <div class="taste-options" role="group" aria-label="Seleziona gusto">
        ${Object.keys(TASTES).map((taste) => `<button type="button" class="taste-chip" aria-pressed="${config.taste === taste}" data-action="taste" data-value="${taste}"><i style="--dot:${TASTES[taste]}"></i>${taste}</button>`).join('')}
      </div>
      <div class="field" id="customTasteWrap" style="margin-top:14px;${config.taste === 'Altro' ? '' : 'display:none'}"><label for="customTaste">Nome del gusto</label><input id="customTaste" maxlength="35" placeholder="Inserisci il gusto" value="${escapeHTML(config.customTaste || '')}"></div>
    </div>
    <div class="config-section">
      <h2>I tuoi obiettivi</h2>
      <div class="form-grid">
        <div class="field"><span class="field-label">Nicotina</span>${seg('nicotine', [[0, '0 mg/ml'], [10, '10 mg/ml'], [20, '20 mg/ml']], Number(config.nicotine))}</div>
        <div class="field"><span class="field-label">Obiettivo al giorno</span>${seg('goal', [[50, '50'], [100, '100'], [150, '150'], [200, '200']], Number(config.goal))}<p class="field-help">È un riferimento personale: puoi modificarlo in qualsiasi momento e ridurlo gradualmente.</p></div>
        <div class="field"><label for="podPrice">Costo medio pod / dispositivo (€)</label><input id="podPrice" type="number" min="0" max="100" step="0.10" inputmode="decimal" value="${Number(config.podPrice || 4.5).toFixed(2)}"></div>
      </div>
    </div>
    <p class="field-help" style="margin-top:22px">Il modello 3D è una rappresentazione illustrativa, non una replica tecnica del dispositivo.</p>
    <div class="config-footer"><button class="btn primary full" type="button" data-action="save-config">${firstTime ? 'Salva e continua' : 'Salva configurazione'} ${uiIcon('arrow-right', 18)}</button></div>
    ${firstTime ? '<p class="disclaimer" style="margin-top:0">Puoi iniziare con un obiettivo realistico e rivederlo nel tempo. Il tracker non indica una quantità sicura di utilizzo.</p>' : ''}`;
}

function mountScene() {
  disposeScene();
  const myToken = ++sceneToken;
  const canvas = $('#deviceCanvas');
  const fallback = $('#modelFallback');
  if (!canvas || !fallback) return;
  const config = draftConfig || getProfile();
  // Three.js è caricato in modo lazy: se WebGL non c'è, resta visibile il modello grafico di ripiego.
  import('./three-scene.js').then(async (module) => {
    if (myToken !== sceneToken || view !== 'config' || !$('#deviceCanvas')) return;
    const controller = await module.mountDeviceScene(canvas, config, { theme: currentTheme() });
    if (myToken !== sceneToken) { controller?.dispose(); return; }
    sceneController = controller;
    if (!controller) showFallback();
  }).catch((error) => {
    console.info('Anteprima 3D non disponibile, uso il modello di ripiego.', error);
    if (myToken === sceneToken) showFallback();
  });
}
function showFallback() {
  const fallback = $('#modelFallback');
  const switcher = $('#viewSwitch');
  if (fallback) fallback.hidden = false;
  if (switcher) switcher.hidden = true;
  const hint = $('.stage-hint');
  if (hint) hint.hidden = true;
}
function disposeScene() {
  sceneToken += 1;
  if (sceneController) {
    try { sceneController.dispose(); } catch (error) { console.warn(error); }
    sceneController = null;
  }
}
function updateSceneFromDraft() {
  const config = draftConfig;
  if (!config) return;
  const fallback = $('#modelFallback');
  if (fallback && !fallback.hidden) fallback.innerHTML = deviceSvg(config.baseColor, config.taste, 300);
  const title = $('#stageTitle');
  const sub = $('#stageSub');
  if (title) title.textContent = config.deviceType;
  if (sub) sub.textContent = `${config.baseColor} · ${config.taste === 'Altro' && config.customTaste?.trim() ? config.customTaste.trim() : config.taste}`;
  if (sceneController) sceneController.update(config);
}
function readConfigForm() {
  if (!draftConfig) draftConfig = { ...defaultProfile(), ...getProfile() };
  const priceInput = $('#podPrice');
  const tasteInput = $('#customTaste');
  if (priceInput) draftConfig.podPrice = Math.max(0, Number(priceInput.value) || 0);
  if (tasteInput) draftConfig.customTaste = tasteInput.value;
  draftConfig.customTaste ||= '';
  return draftConfig;
}
function saveConfiguration() {
  readConfigForm();
  const profile = currentUser.profile;
  const taste = draftConfig.taste === 'Altro' && !draftConfig.customTaste.trim() ? 'Altro' : draftConfig.taste;
  Object.assign(profile, {
    deviceType: draftConfig.deviceType, baseColor: draftConfig.baseColor, taste,
    customTaste: draftConfig.customTaste.trim(), nicotine: draftConfig.nicotine,
    goal: draftConfig.goal, podPrice: draftConfig.podPrice, onboardingDone: true
  });
  if (!currentUser.data.activePod) currentUser.data.activePod = defaultData(profile).activePod;
  currentUser.data.activePod.taste = getTasteName(profile);
  currentUser.data.activePod.color = TASTES[profile.taste] || TASTES.Altro;
  saveDatabase();
  view = 'app';
  activeTab = configReturnTab || 'home';
  render();
  showToast('Configurazione salvata.');
}

function getLogsForDay(key) {
  return getData().logs.filter((log) => dayKey(new Date(log.at)) === key).sort((a, b) => new Date(a.at) - new Date(b.at));
}
function countForDay(key) { return getLogsForDay(key).length; }
function getCluster(logs) {
  if (logs.length < 5) return null;
  const sorted = [...logs].sort((a, b) => new Date(a.at) - new Date(b.at));
  let best = null;
  for (let start = 0; start < sorted.length - 4; start++) {
    let end = start;
    while (end < sorted.length && new Date(sorted[end].at) - new Date(sorted[start].at) <= 10 * 60 * 1000) end++;
    const count = end - start;
    if (count >= 5) {
      const candidate = { start: sorted[start].at, end: sorted[end - 1].at, count };
      if (!best || new Date(candidate.end) > new Date(best.end)) best = candidate;
    }
  }
  return best;
}
function getActiveCooldown() {
  const cluster = getCluster(getLogsForDay(dayKey(new Date())));
  if (!cluster) return null;
  const until = new Date(cluster.end).getTime() + 5 * 60 * 1000;
  if (until <= Date.now()) return null;
  return { ...cluster, until };
}
function getDayStatus(key) {
  const logs = getLogsForDay(key);
  const count = logs.length;
  if (count === 0) return 'neutral';
  if (count > Number(getProfile().goal || 100)) return 'red';
  if (count >= Number(getProfile().goal || 100) * .85 || getCluster(logs)) return 'yellow';
  return 'green';
}
function currentStreak() {
  let streak = 0;
  const goal = Number(getProfile().goal || 100);
  const today = new Date();
  for (let offset = 0; offset < 370; offset++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    if (countForDay(dayKey(d)) > goal) break;
    streak++;
  }
  return streak;
}
function addQuickLog() {
  const now = new Date();
  const log = { id: uid(), at: now.toISOString() };
  getData().logs.push(log);
  if (getData().activePod) getData().activePod.puffs = Number(getData().activePod.puffs || 0) + 1;
  saveDatabase();
  if (navigator.vibrate) navigator.vibrate(22);
  logPulse = true;
  render();
  logPulse = false;
  const count = countForDay(dayKey(now));
  const cluster = getCluster(getLogsForDay(dayKey(now)));
  const undo = { label: 'Annulla', run: () => undoLog(log.id) };
  if (cluster) showToast('Pausa consigliata: 5+ tiri in 10 minuti.', undo);
  else if (count > Number(getProfile().goal)) showToast('Hai superato il tuo obiettivo di oggi.', undo);
  else showToast('Tiro registrato.', undo);
}
function undoLog(id) {
  const data = getData();
  const before = data.logs.length;
  data.logs = data.logs.filter((log) => log.id !== id);
  if (data.logs.length < before && data.activePod) data.activePod.puffs = Math.max(0, Number(data.activePod.puffs || 0) - 1);
  saveDatabase();
  render();
  showToast('Registrazione annullata.');
}
function replacePod() {
  const data = getData();
  const old = data.activePod;
  if (old) data.podHistory.unshift({ ...old, finishedAt: new Date().toISOString(), puffs: Number(old.puffs || 0), rating: 0 });
  data.activePod = { id: uid(), taste: getTasteName(), puffs: 0, capacity: POD_CAPACITY, installedAt: new Date().toISOString() };
  saveDatabase();
  render();
  showToast('Nuova pod registrata.');
}

function renderHome() {
  const profile = getProfile();
  const data = getData();
  const today = dayKey(new Date());
  const count = countForDay(today);
  const goal = Number(profile.goal || 100);
  const percent = Math.min(100, Math.round((count / Math.max(1, goal)) * 100));
  const status = getDayStatus(today);
  const tone = status === 'red' ? 'danger' : status === 'yellow' ? 'warn' : 'ok';
  const statusText = status === 'red' ? 'Limite superato' : status === 'yellow' ? 'Vicino al limite' : 'In linea con l’obiettivo';
  const activePod = data.activePod || { puffs: 0, capacity: POD_CAPACITY, taste: getTasteName() };
  const podPercent = Math.min(100, Math.round((Number(activePod.puffs || 0) / (activePod.capacity || POD_CAPACITY)) * 100));
  const nicotineEstimate = count * Number(profile.nicotine || 0) * PUFF_LIQUID_ML_ESTIMATE;
  const cooldown = getActiveCooldown();
  const left = goal - count;
  return `
    <div class="page-heading"><div><h1>Ciao, ${escapeHTML(currentUser.username)}</h1><p class="subtitle">${escapeHTML(formatDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' }))}</p></div><span class="pill ${tone}">${statusText}</span></div>
    <section class="hero" aria-label="Tiri registrati oggi">
      <div class="ring ${status === 'red' ? 'danger' : status === 'yellow' ? 'warn' : ''}${logPulse ? ' pulse' : ''}">
        ${ringSvg(percent, count)}
        <div class="ring-center"><div class="big-count">${count}</div><div class="count-of">di ${goal} tiri</div></div>
      </div>
      <p class="hero-caption">${left >= 0 ? `<strong>${left}</strong> al limite impostato · ${percent}%` : `<strong>${-left}</strong> oltre il limite impostato`}</p>
    </section>
    <div class="metrics">
      <div class="metric"><strong>${currentStreak()}</strong><span>giorni sotto il limite</span></div>
      <div class="metric"><strong>${nicotineEstimate.toFixed(2)}<small> mg*</small></strong><span>stima teorica</span></div>
      <div class="metric"><strong>${Math.max(0, left)}</strong><span>per restare nell’obiettivo</span></div>
    </div>
    ${cooldown ? `<div class="cooldown">${uiIcon('clock', 20)}<div><strong>Pausa consigliata · <span id="cooldownTimer">05:00</span></strong><p>${cooldown.count} tiri in 10 minuti. Prenditi qualche minuto prima di una nuova sessione.</p></div></div>` : ''}
    <section class="device-row" aria-label="Dispositivo attivo">
      ${deviceImage(profile, 128)}
      <div class="device-info">
        <h3>${escapeHTML(profile.deviceType || 'Kiwi Go')}</h3>
        <p>${escapeHTML(getTasteName(profile))} · ${Number(profile.nicotine)} mg/ml</p>
        <div class="progress-track" role="progressbar" aria-valuenow="${podPercent}" aria-valuemin="0" aria-valuemax="100" aria-label="Durata stimata della pod"><div class="progress-fill ${podPercent >= 90 ? 'warn' : ''}" style="width:${podPercent}%"></div></div>
        <div class="progress-meta"><span>Pod ${podPercent}%</span><strong>${Math.max(0, (activePod.capacity || POD_CAPACITY) - Number(activePod.puffs || 0))} tiri rimasti</strong></div>
        <div class="device-actions"><button class="text-button" type="button" data-action="configure">Configura</button><button type="button" class="text-button" data-action="replace-pod">${uiIcon('recycle', 16)} Cambia pod</button></div>
      </div>
    </section>
    <p class="disclaimer">* Stima puramente teorica basata su 0,001 ml di liquido per tiro × concentrazione indicata. Non misura la nicotina assorbita e può differire molto dall’esposizione reale. Non esiste un numero di tiri privo di rischio.</p>
    <div class="quick-log-area"><button class="quick-log" type="button" data-action="quick-log" aria-label="Registra un tiro">${uiIcon('plus', 24)} Registra un tiro</button></div>`;
}

function renderCalendar() {
  const year = visibleMonth.getFullYear();
  const month = visibleMonth.getMonth();
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leading = (firstDay.getDay() + 6) % 7;
  const cells = [];
  for (let i = 0; i < leading; i++) cells.push('<div class="day-cell empty" aria-hidden="true"></div>');
  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(year, month, day);
    const key = dayKey(date);
    const status = getDayStatus(key);
    const selected = key === selectedDay;
    const today = key === dayKey(new Date());
    cells.push(`<button type="button" class="day-cell ${status} ${selected ? 'selected' : ''} ${today ? 'today' : ''}" data-action="select-day" data-day="${key}" aria-label="${formatDate(date)}: ${countForDay(key)} tiri" ${selected ? 'aria-current="date"' : ''}>${day}</button>`);
  }
  const monthName = formatDate(visibleMonth, { month: 'long', year: 'numeric' });
  return `
    <div class="page-heading"><div><h1>Analisi</h1><p class="subtitle">Osserva i tuoi ritmi senza giudicarti.</p></div><span class="pill">${getData().logs.length} log</span></div>
    <div class="month-nav"><button type="button" data-action="month-prev" aria-label="Mese precedente">${uiIcon('chevron-left', 18)}</button><strong>${escapeHTML(monthName)}</strong><button type="button" data-action="month-next" aria-label="Mese successivo">${uiIcon('chevron-right', 18)}</button></div>
    <div class="calendar-grid">${['L','M','M','G','V','S','D'].map((day) => `<div class="weekday">${day}</div>`).join('')}${cells.join('')}</div>
    <div class="legend"><span><i></i>In linea</span><span><i class="y"></i>Vicino o cluster</span><span><i class="r"></i>Oltre il limite</span><span><i class="n"></i>Nessun dato</span></div>
    ${renderDayDetail(selectedDay)}`;
}
function renderDayDetail(key) {
  const logs = getLogsForDay(key);
  const count = logs.length;
  const goal = Number(getProfile().goal || 100);
  const cluster = getCluster(logs);
  const status = getDayStatus(key);
  const hours = Array.from({ length: 24 }, () => 0);
  logs.forEach((log) => { hours[new Date(log.at).getHours()]++; });
  const maxHour = Math.max(1, ...hours);
  const bars = hours.map((amount, hour) => {
    const ratio = amount / maxHour;
    const cls = amount === 0 ? '' : ratio >= 0.76 ? 'has peak' : 'has';
    return `<div class="hour-bar ${cls}" style="height:${amount === 0 ? 4 : Math.max(8, Math.round(ratio * 100))}%" title="${String(hour).padStart(2, '0')}:00 · ${amount} tiri"></div>`;
  }).join('');
  const advice = buildAdvice(key, logs, cluster);
  const percentage = goal ? Math.round((count / goal) * 100) : 0;
  const tone = status === 'red' ? 'danger' : status === 'yellow' ? 'warn' : status === 'green' ? 'ok' : '';
  const label = status === 'red' ? 'Oltre il limite' : status === 'yellow' ? 'Attenzione' : status === 'green' ? 'In linea' : 'Nessun dato';
  return `
    <section class="day-detail">
      <div class="day-detail-head"><h2>${escapeHTML(formatDate(parseDay(key), { weekday: 'long', day: 'numeric', month: 'long' }))}</h2><span class="pill ${tone}">${label}</span></div>
      <div class="day-stats">
        <div class="day-stat"><strong>${count}</strong><span>tiri registrati</span></div>
        <div class="day-stat"><strong>${percentage}%</strong><span>dell’obiettivo</span></div>
        <div class="day-stat"><strong>${cluster ? cluster.count : 0}</strong><span>nel cluster rilevato</span></div>
      </div>
      <div class="section-title"><h3>Distribuzione oraria</h3><span class="muted small">per ora del giorno</span></div>
      <div class="hours" role="img" aria-label="Tiri per ora del giorno">${bars}</div>
      <div class="hour-axis"><span>00</span><span>06</span><span>12</span><span>18</span><span>23</span></div>
      <div class="advice">${uiIcon('sparkles', 20)}<p>${escapeHTML(advice)}</p></div>
      ${logs.length ? `<div class="log-list"><div class="section-title"><h3>Ultime registrazioni</h3></div>${logs.slice(-5).reverse().map((log) => `<div class="history-item"><div class="history-main"><strong>1 tiro</strong></div><span class="log-time">${formatTime(log.at)}</span></div>`).join('')}</div>` : '<div class="empty-state">Nessun tiro registrato in questo giorno.<br>Quando aggiungi una registrazione, qui vedrai il dettaglio.</div>'}
    </section>`;
}
function buildAdvice(key, logs, cluster) {
  const count = logs.length;
  const goal = Number(getProfile().goal || 100);
  if (cluster) return `Hai registrato ${cluster.count} tiri tra le ${formatTime(cluster.start)} e le ${formatTime(cluster.end)}: prova a distanziare le sessioni e a fare una pausa. Il dato è descrittivo, non una diagnosi.`;
  if (count > goal) return `Hai registrato ${count - goal} tiri oltre il tuo obiettivo impostato. Puoi provare a scegliere un piccolo passo di riduzione per domani, senza cercare di recuperare tutto in un solo giorno.`;
  const previous = new Date(parseDay(key).getFullYear(), parseDay(key).getMonth(), parseDay(key).getDate() - 1);
  const previousCount = countForDay(dayKey(previous));
  if (count > 0 && previousCount > 0 && count < previousCount && count <= goal) {
    const reduction = Math.round((1 - count / previousCount) * 100);
    return `Giornata sotto il limite e ${reduction}% in meno rispetto al giorno precedente. Riconosci il progresso, anche quando è piccolo.`;
  }
  if (count > 0 && count >= goal * .85) return `Sei vicino al limite che hai scelto. Nota in quali momenti arriva l'impulso e prova a inserire una pausa consapevole.`;
  if (count > 0) return `Oggi sei rimasto entro il tuo obiettivo. Continua a osservare gli orari e le situazioni, senza trasformare il numero in un giudizio.`;
  return 'Non ci sono registrazioni per questa data. Un giorno senza dati non è un successo né un fallimento: puoi semplicemente riprendere il monitoraggio quando vuoi.';
}

function getPuffsBetween(daysBack) {
  const from = new Date();
  from.setHours(0,0,0,0);
  from.setDate(from.getDate() - daysBack + 1);
  return getData().logs.filter((log) => new Date(log.at) >= from).length;
}
function renderPods() {
  const data = getData();
  const profile = getProfile();
  const price = Math.max(0, Number(profile.podPrice || 0));
  const weeklyPuffs = getPuffsBetween(7);
  const monthlyPuffs = getPuffsBetween(30);
  const weeklyCost = weeklyPuffs / POD_CAPACITY * price;
  const monthlyCost = monthlyPuffs / POD_CAPACITY * price;
  const saving = monthlyCost * .2;
  const active = data.activePod || { puffs: 0, installedAt: new Date().toISOString(), taste: getTasteName() };
  const puffs = Number(active.puffs || 0);
  const pref = getThemePref();
  return `
    <div class="page-heading"><div><h1>Il tuo riepilogo</h1><p class="subtitle">Durata, spese e impostazioni.</p></div></div>
    <section class="block first">
      <div class="device-row" style="margin-top:0">
        ${deviceImage(profile, 128)}
        <div class="device-info">
          <h3>${escapeHTML(profile.deviceType)}</h3>
          <p>${escapeHTML(active.taste || getTasteName())}</p>
          <p>Inserita il ${escapeHTML(formatDate(new Date(active.installedAt), { day: 'numeric', month: 'short' }))}</p>
          <div class="progress-track"><div class="progress-fill ${puffs >= 900 ? 'warn' : ''}" style="width:${Math.min(100, puffs / POD_CAPACITY * 100)}%"></div></div>
          <div class="progress-meta"><span>${puffs} / ${POD_CAPACITY} tiri</span><strong>${Math.max(0, POD_CAPACITY - puffs)} rimasti</strong></div>
        </div>
      </div>
      <button class="btn full" type="button" style="margin-top:14px" data-action="replace-pod">${uiIcon('recycle', 18)} Registra sostituzione pod</button>
    </section>
    <section class="block">
      <div class="section-title"><h3>Portafoglio stimato</h3></div>
      <div class="cost-grid">
        <div class="cost"><span>Ultimi 7 giorni</span><strong>${money(weeklyCost)}</strong><span>${weeklyPuffs} tiri</span></div>
        <div class="cost"><span>Ultimi 30 giorni</span><strong>${money(monthlyCost)}</strong><span>${monthlyPuffs} tiri</span></div>
      </div>
      <div class="advice">${uiIcon('chart', 20)}<p>Con una riduzione del 20% dei tiri, il risparmio teorico su 30 giorni sarebbe circa <strong>${money(saving)}</strong>, a costo unitario invariato.</p></div>
      <p class="field-help" style="margin-top:12px">Stima semplificata: costo inserito ÷ 1.000 tiri × tiri registrati. Il consumo reale può variare.</p>
    </section>
    <section class="block">
      <div class="section-title"><h3>Storico pod</h3><span class="muted small">${data.podHistory.length} sostituzioni</span></div>
      ${data.podHistory.length ? data.podHistory.slice(0, 15).map((pod) => `<div class="history-item"><div class="history-main"><strong>${escapeHTML(pod.taste || 'Gusto non indicato')}</strong><span>${formatDate(new Date(pod.finishedAt), { day: 'numeric', month: 'short', year: 'numeric' })} · ${Number(pod.puffs || 0)} tiri</span></div><div class="stars" role="group" aria-label="Voto gusto da 1 a 5">${[1,2,3,4,5].map((rating) => `<button class="star ${Number(pod.rating) >= rating ? 'active' : ''}" type="button" data-action="rate-pod" data-id="${pod.id}" data-rating="${rating}" aria-label="Vota ${rating} stelle">${uiIcon('star', 18)}</button>`).join('')}</div></div>`).join('') : '<div class="empty-state">Non hai ancora registrato sostituzioni.<br>Quando cambi pod, lo storico apparirà qui.</div>'}
    </section>
    <section class="block">
      <div class="section-title"><h3>Impostazioni</h3><span class="muted small">Profilo locale</span></div>
      <div class="settings-row"><div><strong>Tema</strong><span>Chiaro, scuro o come il telefono.</span></div><div class="segmented" role="group" aria-label="Tema">${[['light', 'Chiaro'], ['dark', 'Scuro'], ['auto', 'Auto']].map(([value, label]) => `<button type="button" data-action="theme-pref" data-value="${value}" class="${pref === value ? 'active' : ''}" aria-pressed="${pref === value}">${label}</button>`).join('')}</div></div>
      <div class="settings-row" data-install-slot ${installAvailable() ? '' : 'hidden'}><div><strong>Installa l’app</strong><span>Aggiungila alla schermata Home per usarla a schermo intero e offline.</span></div><button class="btn small-btn" type="button" data-action="install">${uiIcon('download', 16)} Installa</button></div>
      <div class="settings-row"><div><strong>Configuratore dispositivo</strong><span>Modello, colore, gusto, nicotina e obiettivo (${Number(profile.goal)} tiri, ${Number(profile.nicotine)} mg/ml).</span></div><button class="btn small-btn" type="button" data-action="configure">Apri</button></div>
      <div class="settings-row"><div><strong>Esporta i tuoi dati</strong><span>Scarica una copia JSON di log, pod e configurazione.</span></div><button class="btn small-btn" type="button" data-action="export">${uiIcon('download', 16)} Esporta</button></div>
      <div class="settings-row"><div><strong>Esci dal profilo</strong><span>I dati restano salvati su questo dispositivo.</span></div><button class="btn small-btn" type="button" data-action="logout">${uiIcon('log-out', 16)} Esci</button></div>
      <div class="settings-row"><div><strong>Elimina il profilo locale</strong><span>Cancella in modo permanente dati e credenziali da questo browser.</span></div><button class="btn small-btn danger" type="button" data-action="delete-account">${uiIcon('trash', 16)} Elimina</button></div>
    </section>
    <p class="disclaimer">Le stime di pod, costo e nicotina sono approssimative e dipendono dai valori inseriti. Il tracker non misura l’esposizione reale, non fornisce indicazioni cliniche e non sostituisce un professionista sanitario.</p>`;
}

let toastAction = null;
function showToast(message, action = null) {
  const toast = $('#toast');
  toastAction = action;
  toast.textContent = '';
  const text = document.createElement('span');
  text.textContent = message;
  toast.append(text);
  if (action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.action = 'toast-action';
    button.textContent = action.label;
    toast.append(button);
  }
  toast.style.pointerEvents = action ? 'auto' : 'none';
  toast.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => { toast.classList.remove('show'); toast.style.pointerEvents = 'none'; }, action ? 4200 : 2400);
}
function updateCooldownClock() {
  const element = $('#cooldownTimer');
  if (!element) return;
  const cooldown = getActiveCooldown();
  if (!cooldown) {
    element.textContent = '00:00';
    return;
  }
  const seconds = Math.max(0, Math.ceil((cooldown.until - Date.now()) / 1000));
  element.textContent = `${String(Math.floor(seconds / 60)).padStart(2,'0')}:${String(seconds % 60).padStart(2,'0')}`;
}
function exportUserData() {
  const payload = {
    exportedAt: new Date().toISOString(),
    app: 'Kiwi Go Tracker',
    note: 'Esportazione locale; stime non cliniche.',
    profile: currentUser.profile,
    data: currentUser.data
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `kiwi-tracker-backup-${dayKey(new Date())}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast('Backup JSON scaricato.');
}
function openConfigurator() {
  configReturnTab = activeTab;
  draftConfig = { ...defaultProfile(), ...getProfile() };
  view = 'config';
  render();
}
function logout() {
  db.currentUserId = null;
  saveDatabase();
  currentUser = null;
  view = 'auth';
  authMode = 'login';
  render();
  showToast('Sei uscito dal profilo.');
}
function deleteAccount() {
  const confirmed = window.confirm('Eliminare il profilo e tutti i dati salvati in questo browser? Questa operazione non può essere annullata.');
  if (!confirmed) return;
  db.users = db.users.filter((user) => user.id !== currentUser.id);
  db.currentUserId = null;
  saveDatabase();
  currentUser = null;
  view = 'auth';
  render();
  showToast('Profilo locale eliminato.');
}

/* Event delegation: i controlli restano funzionanti anche dopo il re-render della schermata. */
document.addEventListener('click', async (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.tab) {
    switchTab(button.dataset.tab);
    return;
  }
  const action = button.dataset.action;
  if (!action) return;
  switch (action) {
    case 'auth-mode':
      authMode = button.dataset.mode;
      render();
      break;
    case 'config-back':
      if (!getProfile().onboardingDone) return;
      view = 'app';
      render();
      break;
    case 'base-color':
      readConfigForm();
      draftConfig.baseColor = button.dataset.value;
      $$('[data-action="base-color"]').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
      $('#baseColorLabel').textContent = draftConfig.baseColor;
      updateSceneFromDraft();
      break;
    case 'taste':
      readConfigForm();
      draftConfig.taste = button.dataset.value;
      $$('[data-action="taste"]').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
      $('#customTasteWrap').style.display = draftConfig.taste === 'Altro' ? 'flex' : 'none';
      updateSceneFromDraft();
      break;
    case 'device-type':
    case 'nicotine':
    case 'goal': {
      readConfigForm();
      const key = action === 'device-type' ? 'deviceType' : action;
      draftConfig[key] = action === 'device-type' ? button.dataset.value : Number(button.dataset.value);
      $$(`[data-action="${action}"]`).forEach((b) => { b.classList.toggle('active', b === button); b.setAttribute('aria-pressed', String(b === button)); });
      updateSceneFromDraft();
      break;
    }
    case 'scene-view':
      sceneController?.setView(button.dataset.value);
      $$('[data-action="scene-view"]').forEach((b) => b.classList.toggle('active', b === button));
      break;
    case 'install':
      startInstall();
      break;
    case 'close-sheet':
      closeInstallSheet();
      break;
    case 'toggle-theme':
      applyTheme(currentTheme() === 'dark' ? 'light' : 'dark');
      break;
    case 'theme-pref':
      applyTheme(button.dataset.value);
      break;
    case 'toast-action': {
      const run = toastAction?.run;
      toastAction = null;
      $('#toast').classList.remove('show');
      run?.();
      break;
    }
    case 'save-config': saveConfiguration(); break;
    case 'configure': openConfigurator(); break;
    case 'quick-log': addQuickLog(); break;
    case 'replace-pod': replacePod(); break;
    case 'month-prev':
      visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1);
      selectedDay = dayKey(visibleMonth);
      render();
      break;
    case 'month-next':
      visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1);
      selectedDay = dayKey(visibleMonth);
      render();
      break;
    case 'select-day':
      selectedDay = button.dataset.day;
      render();
      break;
    case 'rate-pod': {
      const pod = getData().podHistory.find((item) => item.id === button.dataset.id);
      if (pod) {
        pod.rating = Number(button.dataset.rating);
        saveDatabase();
        render();
        showToast('Voto salvato.');
      }
      break;
    }
    case 'export': exportUserData(); break;
    case 'logout': logout(); break;
    case 'delete-account': deleteAccount(); break;
  }
});

document.addEventListener('input', (event) => {
  if (event.target.id === 'customTaste') {
    readConfigForm();
  }
});
document.addEventListener('change', (event) => {
  if (['podPrice','customTaste'].includes(event.target.id)) {
    readConfigForm();
    updateSceneFromDraft();
  }
});
document.addEventListener('submit', async (event) => {
  if (event.target.id !== 'authForm') return;
  event.preventDefault();
  const form = event.target;
  const errorBox = $('#authError');
  const submit = $('#authSubmit');
  errorBox.textContent = '';
  submit.disabled = true;
  submit.textContent = 'Un momento…';
  const identifier = $('#authIdentifier').value.trim();
  const password = $('#authPassword').value;
  try {
    if (authMode === 'register') {
      const username = $('#authUsername').value.trim();
      if (username.length < 2) throw new Error('Lo username deve contenere almeno 2 caratteri.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) throw new Error('Inserisci un indirizzo email valido.');
      if (password.length < 8) throw new Error('La password deve contenere almeno 8 caratteri.');
      await registerAccount({ username, email: identifier, password });
      draftConfig = { ...defaultProfile() };
      view = 'config';
    } else {
      if (!identifier || !password) throw new Error('Inserisci email/username e password.');
      await loginAccount({ identifier, password });
      draftConfig = { ...defaultProfile(), ...getProfile() };
    }
    render();
  } catch (error) {
    errorBox.textContent = error.message || 'Non è stato possibile completare l’operazione.';
    submit.disabled = false;
    submit.innerHTML = `${authMode === 'register' ? 'Crea il mio profilo' : 'Accedi'} ${uiIcon('arrow-right', 17)}`;
  }
});

$('#headerSettings').addEventListener('click', openConfigurator);
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  updateInstallUI();
});
window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  updateInstallUI();
  showToast('App installata.');
});
window.matchMedia('(display-mode: standalone)').addEventListener?.('change', updateInstallUI);
document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !$('#sheet').hidden) closeInstallSheet(); });
$('#sheet').addEventListener('click', (event) => { if (event.target.matches('.sheet-backdrop')) closeInstallSheet(); });

/* Il service worker gestisce la shell locale; Three.js viene caricato solo quando serve il configuratore. */
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./service-worker.js').catch((error) => console.warn('Service worker non registrato:', error)));
}

$('.brand-mark').innerHTML = BRAND_MARK;
window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (getThemePref() === 'auto') applyTheme('auto', { animate: false }); });
syncCurrentUser();
render();
refreshThemeControls();
setInterval(updateCooldownClock, 1000);
