'use strict';

/* ============================================================
   Helpers
   ============================================================ */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const icon = (name, cls = '') =>
  `<svg class="icon ${cls}" aria-hidden="true" focusable="false"><use href="#i-${name}"></use></svg>`;

const folderGlyph = (kind = 'folder') => {
  const symbol = kind === 'all' ? 'folder-all' : kind;
  return `<svg class="folder-glyph" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><use href="#g-${symbol}"></use></svg>`;
};

const esc = (value) =>
  String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const pad2 = (n) => String(n).padStart(2, '0');

const uid = () => {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') {
    return window.crypto.randomUUID();
  }
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
};

const now = () => Date.now();

const BLOCK_TAGS = new Set([
  'DIV', 'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'PRE', 'BLOCKQUOTE',
  'LI', 'TR', 'UL', 'OL', 'TABLE', 'SECTION', 'ARTICLE', 'TD', 'TH',
]);

function htmlToText(html) {
  const root = document.createElement('div');
  root.innerHTML = html || '';
  const out = [];
  (function walk(node) {
    if (!node) return;
    if (node.nodeType === 3) {
      out.push(node.nodeValue || '');
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName;
    if (tag === 'BR') {
      out.push('\n');
      return;
    }
    if (tag === 'IMG') return;
    const block = BLOCK_TAGS.has(tag);
    if (block) out.push('\n');
    for (const child of node.childNodes) walk(child);
    if (block) out.push('\n');
  })(root);
  return out
    .join('')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function sanitizeHtml(html) {
  if (!html) return '';
  const doc = new DOMParser().parseFromString('<div id="__root">' + html + '</div>', 'text/html');
  const root = doc.getElementById('__root');
  if (!root) return '';
  root.querySelectorAll('script,style,iframe,object,embed,link,meta,base,form,textarea,select,option,button').forEach((el) => el.remove());
  root.querySelectorAll('*').forEach((el) => {
    Array.from(el.attributes).forEach((attr) => {
      const name = attr.name.toLowerCase();
      const value = attr.value || '';
      if (name.startsWith('on') || name === 'srcdoc') {
        el.removeAttribute(attr.name);
      } else if ((name === 'href' || name === 'src' || name === 'xlink:href') && /^\s*javascript:/i.test(value)) {
        el.removeAttribute(attr.name);
      }
    });
  });
  return root.innerHTML;
}

function extractTags(title, html) {
  const text = (title || '') + '\n' + htmlToText(html);
  const tags = [];
  const seen = new Set();
  const re = /(?:^|[^\p{L}\p{N}_#])#([\p{L}\p{N}_-]{1,40})/gu;
  let match;
  while ((match = re.exec(text))) {
    const tag = match[1].toLowerCase();
    if (!seen.has(tag)) {
      seen.add(tag);
      tags.push(tag);
    }
  }
  return tags;
}

function isEmptyNote(note) {
  if (!note) return true;
  if ((note.title || '').trim()) return false;
  if (note.html && /<img\b/i.test(note.html)) return false;
  return !htmlToText(note.html || '').trim();
}

function normalizeNote(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const created = Number(raw.createdAt) || now();
  return {
    id: String(raw.id || uid()),
    folderId: raw.folderId ? String(raw.folderId) : '',
    title: typeof raw.title === 'string' ? raw.title : '',
    html: typeof raw.html === 'string' ? sanitizeHtml(raw.html) : '',
    createdAt: created,
    updatedAt: Number(raw.updatedAt) || created,
    deletedAt: raw.deletedAt ? Number(raw.deletedAt) : null,
    pinned: !!raw.pinned,
    tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
  };
}

function normalizeFolder(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return {
    id: String(raw.id || uid()),
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : '未命名文件夹',
    parentId: raw.parentId ? String(raw.parentId) : null,
    createdAt: Number(raw.createdAt) || now(),
  };
}

function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function formatListDate(ts) {
  if (!ts) return '';
  const date = new Date(ts);
  const today = new Date();
  if (isSameDay(date, today)) return pad2(date.getHours()) + ':' + pad2(date.getMinutes());
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (isSameDay(date, yesterday)) return '昨天';
  if (date.getFullYear() === today.getFullYear()) return (date.getMonth() + 1) + '月' + date.getDate() + '日';
  return date.getFullYear() + '/' + (date.getMonth() + 1) + '/' + date.getDate();
}

function formatEditorDate(ts) {
  if (!ts) return '';
  const date = new Date(ts);
  const today = new Date();
  const time = pad2(date.getHours()) + ':' + pad2(date.getMinutes());
  if (date.getFullYear() === today.getFullYear()) {
    return (date.getMonth() + 1) + '月' + date.getDate() + '日 ' + time;
  }
  return date.getFullYear() + '年' + (date.getMonth() + 1) + '月' + date.getDate() + '日 ' + time;
}

function noteDisplay(note) {
  const rawText = htmlToText(note.html || '');
  const title = (note.title || '').trim();
  let displayTitle = title;
  let restText = rawText;

  if (!displayTitle && rawText) {
    const lines = rawText.split('\n').map((line) => line.trim()).filter(Boolean);
    if (lines.length) {
      displayTitle = lines[0];
      restText = lines.slice(1).join(' ');
    }
  }
  if (!displayTitle) displayTitle = '新备忘录';

  let snippet = restText.replace(/\s+/g, ' ').trim();
  if (!snippet) {
    if (/<img\b/i.test(note.html || '')) snippet = '图片';
    else if (/<table\b/i.test(note.html || '')) snippet = '表格';
    else if (/check-item/.test(note.html || '')) snippet = '清单';
    else if (!title && rawText) snippet = '';
  }
  if (snippet.length > 260) snippet = snippet.slice(0, 259) + '…';
  return { title: displayTitle, snippet };
}

function noteTextForShare(note) {
  const title = noteDisplay(note).title;
  const body = htmlToText(note.html || '');
  return (title ? title + '\n\n' : '') + body;
}

function highlightText(text, query) {
  const escaped = esc(text);
  const terms = String(query || '').trim().split(/\s+/).filter(Boolean).map(escapeRegExp);
  if (!terms.length) return escaped;
  try {
    return escaped.replace(new RegExp('(' + terms.join('|') + ')', 'gi'), '<mark>$1</mark>');
  } catch (e) {
    return escaped;
  }
}

function excerptAround(text, query, maxLen = 150) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const terms = String(query || '').trim().split(/\s+/).filter(Boolean).map((t) => t.toLowerCase());
  const lower = clean.toLowerCase();
  let at = -1;
  for (const term of terms) {
    at = lower.indexOf(term);
    if (at >= 0) break;
  }
  if (maxLen <= 0 || clean.length <= maxLen) return clean;
  if (at < 0) return clean.slice(0, maxLen) + '…';
  let start = Math.max(0, at - Math.floor(maxLen / 3));
  let end = Math.min(clean.length, start + maxLen);
  start = Math.max(0, end - maxLen);
  return (start > 0 ? '…' : '') + clean.slice(start, end) + (end < clean.length ? '…' : '');
}

/* ============================================================
   Privacy space cryptography
   ============================================================ */

const PRIVACY_PBKDF2_ITERATIONS = 150000;
const PRIVACY_SETTINGS_PHRASE_HASH = 0xa639e081;
function privacyPhraseFingerprint(value) {
  const text = String(value || '').trim();
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}
function isPrivacySettingsPhrase(value) {
  return privacyPhraseFingerprint(value) === PRIVACY_SETTINGS_PHRASE_HASH;
}
const APP_VERSION = '1.8';
const CHANGELOG_NOTE_ID = '__changelog__';
const CHANGELOG_CONTENT_VERSION = 2;
const WELCOME_CONTENT_VERSION = 3;

function privacyCryptoAvailable() {
  return !!(window.crypto && window.crypto.subtle && window.TextEncoder && window.TextDecoder);
}

function randomBytes(length) {
  const bytes = new Uint8Array(length);
  window.crypto.getRandomValues(bytes);
  return bytes;
}

function bytesToBase64(bytes) {
  const array = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < array.length; i += chunk) {
    binary += String.fromCharCode.apply(null, array.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function normalizePrivacyConfig(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const wrapped = raw.wrapped;
  if (typeof raw.salt !== 'string' || !wrapped || typeof wrapped !== 'object') return null;
  if (typeof wrapped.iv !== 'string' || typeof wrapped.data !== 'string') return null;
  const iterations = Number(raw.iterations) || PRIVACY_PBKDF2_ITERATIONS;
  if (!Number.isFinite(iterations) || iterations < 10000) return null;
  return {
    version: 1,
    salt: raw.salt,
    iterations,
    wrapped: { iv: wrapped.iv, data: wrapped.data },
  };
}

async function derivePrivacyWrapKey(keyword, salt, iterations) {
  const material = await window.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(keyword),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return window.crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function wrapMasterKeyBytes(rawMaster, keyword) {
  const salt = randomBytes(16);
  const iterations = PRIVACY_PBKDF2_ITERATIONS;
  const wrapKey = await derivePrivacyWrapKey(keyword, salt, iterations);
  const iv = randomBytes(12);
  const wrapped = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    wrapKey,
    rawMaster
  );
  return {
    version: 1,
    salt: bytesToBase64(salt),
    iterations,
    wrapped: { iv: bytesToBase64(iv), data: bytesToBase64(wrapped) },
  };
}

async function createPrivacyConfig(keyword) {
  if (!privacyCryptoAvailable()) throw new Error('crypto unavailable');
  const rawMaster = randomBytes(32);
  const config = await wrapMasterKeyBytes(rawMaster, keyword);
  return { config, rawMaster };
}

async function unlockPrivacyWithKeyword(keyword, config, withRaw = false) {
  if (!privacyCryptoAvailable()) throw new Error('crypto unavailable');
  const wrapKey = await derivePrivacyWrapKey(
    keyword,
    base64ToBytes(config.salt),
    config.iterations
  );
  const raw = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(config.wrapped.iv) },
    wrapKey,
    base64ToBytes(config.wrapped.data)
  );
  const key = await window.crypto.subtle.importKey(
    'raw',
    raw,
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt']
  );
  return withRaw ? { key, raw: new Uint8Array(raw) } : { key };
}

async function encryptPrivateNote(note, masterKey) {
  if (!masterKey) throw new Error('privacy locked');
  const payload = JSON.stringify({
    title: note.title || '',
    html: sanitizeHtml(note.html || ''),
    createdAt: note.createdAt || now(),
    updatedAt: note.updatedAt || now(),
    pinned: !!note.pinned,
    tags: Array.isArray(note.tags) ? note.tags : [],
  });
  const iv = randomBytes(12);
  const data = await window.crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: new TextEncoder().encode(note.id),
    },
    masterKey,
    new TextEncoder().encode(payload)
  );
  return {
    id: note.id,
    version: 1,
    iv: bytesToBase64(iv),
    data: bytesToBase64(data),
  };
}

async function decryptPrivateNote(record, masterKey) {
  const raw = await window.crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: base64ToBytes(record.iv),
      additionalData: new TextEncoder().encode(record.id),
    },
    masterKey,
    base64ToBytes(record.data)
  );
  const payload = JSON.parse(new TextDecoder().decode(raw));
  return {
    id: record.id,
    private: true,
    folderId: null,
    title: typeof payload.title === 'string' ? payload.title : '',
    html: typeof payload.html === 'string' ? sanitizeHtml(payload.html) : '',
    createdAt: Number(payload.createdAt) || now(),
    updatedAt: Number(payload.updatedAt) || Number(payload.createdAt) || now(),
    pinned: !!payload.pinned,
    tags: Array.isArray(payload.tags) ? payload.tags.map(String) : [],
    deletedAt: null,
  };
}

async function tryUnlockPrivacyKeyword(keyword) {
  const config = state.settings.privacy;
  if (!config || !privacyCryptoAvailable()) return null;
  const clean = String(keyword || '').trim();
  if (clean.length < 4) return null;
  try {
    const result = await unlockPrivacyWithKeyword(clean, config);
    return result.key;
  } catch (e) {
    return null;
  }
}

/* ============================================================
   IndexedDB
   ============================================================ */

const DB_NAME = 'apple-notes-local';
const DB_VERSION = 2;
let dbPromise = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('notes')) db.createObjectStore('notes', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('folders')) db.createObjectStore('folders', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings', { keyPath: 'key' });
        if (!db.objectStoreNames.contains('privateNotes')) db.createObjectStore('privateNotes', { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('IndexedDB open failed'));
      request.onblocked = () => reject(new Error('IndexedDB blocked'));
    });
  }
  return dbPromise;
}

async function dbGetAll(storeName) {
  const db = await getDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function dbPut(storeName, value) {
  const db = await getDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.oncomplete = () => resolve(value);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
    tx.objectStore(storeName).put(value);
  });
}

async function dbDelete(storeName, key) {
  const db = await getDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
    tx.objectStore(storeName).delete(key);
  });
}

async function replaceAllData(notes, folders, settings, privateNotes = []) {
  const db = await getDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['notes', 'folders', 'settings', 'privateNotes'], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
    const notesStore = tx.objectStore('notes');
    const foldersStore = tx.objectStore('folders');
    const settingsStore = tx.objectStore('settings');
    const privateStore = tx.objectStore('privateNotes');
    notesStore.clear();
    foldersStore.clear();
    settingsStore.clear();
    privateStore.clear();
    notes.forEach((note) => notesStore.put(note));
    folders.forEach((folder) => foldersStore.put(folder));
    Object.keys(settings).forEach((key) => settingsStore.put({ key, value: settings[key] }));
    privateNotes.forEach((record) => privateStore.put(record));
  });
}

/* ============================================================
   State & settings
   ============================================================ */

const DEFAULT_SETTINGS = Object.freeze({
  theme: 'system',
  sortBy: 'modified',
  moveChecked: false,
  lastFolderId: null,
  initialized: false,
  privacy: null,
  folderSort: 'created',
  autoBackup: true,
  lastAutoBackupAt: 0,
  changelogVersion: null,
  changelogContentVersion: 0,
  welcomeContentVersion: 0,
});

const state = {
  notes: [],
  folders: [],
  settings: { ...DEFAULT_SETTINGS },
  route: { name: 'folders' },
  currentNoteId: null,
  searchQuery: '',
  searchParent: null,
  editorParent: null,
  pendingFocusTitle: false,
  focusSearch: false,
  formatOpen: false,
  nextDirection: null,
  historyStep: 0,
  renderedRouteKey: null,
  scrollMemory: new Map(),
  privateNotes: [],
  privateKey: null,
  privateUnlocked: false,
  privacyProbe: { query: '', status: 'idle', key: null },
  externalActivity: false,
  selectionMode: false,
  selectedNoteIds: new Set(),
};

let editorCtx = null;
let autoBackupRunning = false;
let printCleanupTimer = null;
const noteSaveQueues = new WeakMap();
let activeTransition = null;
let savedBodyRange = null;
let settingsDirty = false;
let searchDebounce = null;
let privacyCheckTimer = null;
let privacyCheckSequence = 0;
let secureClearTimer = null;
let externalActivityTimer = null;
let globalBound = false;
let mediaBound = false;

const darkMedia = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : { matches: false, addEventListener() {} };
let systemDarkOverride = null;

function effectiveTheme() {
  const pref = state.settings.theme || 'system';
  if (pref === 'dark') return 'dark';
  if (pref === 'light') return 'light';
  const systemDark = systemDarkOverride === null ? darkMedia.matches : systemDarkOverride;
  return systemDark ? 'dark' : 'light';
}

function applyTheme() {
  const theme = effectiveTheme();
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#000000' : '#FFFFFF');
  try {
    if (window.AndroidNotes && typeof window.AndroidNotes.setTheme === 'function') {
      window.AndroidNotes.setTheme(theme === 'dark');
    }
  } catch (e) { /* noop */ }
}

async function saveSetting(key, value) {
  state.settings[key] = value;
  try {
    await dbPut('settings', { key, value });
  } catch (e) {
    showToast('设置保存失败');
  }
}

async function loadStateFromDb() {
  const [rawNotes, folders, settingRows] = await Promise.all([
    dbGetAll('notes'),
    dbGetAll('folders'),
    dbGetAll('settings'),
  ]);
  state.notes = rawNotes.map(normalizeNote).filter(Boolean);
  state.folders = folders.map(normalizeFolder).filter(Boolean);
  state.settings = { ...DEFAULT_SETTINGS };
  settingRows.forEach((row) => {
    if (row && typeof row.key === 'string') state.settings[row.key] = row.value;
  });
  if (!['system', 'light', 'dark'].includes(state.settings.theme)) state.settings.theme = 'system';
  if (!['modified', 'created', 'title'].includes(state.settings.sortBy)) state.settings.sortBy = 'modified';
  state.settings.privacy = normalizePrivacyConfig(state.settings.privacy);
  if (!['created', 'name'].includes(state.settings.folderSort)) state.settings.folderSort = 'created';
  state.settings.autoBackup = state.settings.autoBackup !== false;
  state.settings.lastAutoBackupAt = Number(state.settings.lastAutoBackupAt) || 0;
}

function findNote(id) {
  return state.notes.find((note) => note.id === id)
    || state.privateNotes.find((note) => note.id === id)
    || null;
}

function findFolder(id) {
  return state.folders.find((folder) => folder.id === id) || null;
}

function snapshotNoteForSave(note) {
  return {
    id: note.id,
    private: !!note.private,
    folderId: note.folderId || null,
    title: note.title || '',
    html: sanitizeHtml(note.html || ''),
    createdAt: note.createdAt || now(),
    updatedAt: note.updatedAt || now(),
    deletedAt: note.deletedAt || null,
    pinned: !!note.pinned,
    tags: Array.isArray(note.tags) ? note.tags.slice() : [],
  };
}

function queueNoteSave(note) {
  if (!note) return Promise.resolve();
  const previous = noteSaveQueues.get(note) || Promise.resolve();
  let next;
  if (note.private) {
    if (!state.privateKey) return Promise.reject(new Error('隐私空间已锁定'));
    const snapshot = snapshotNoteForSave(note);
    const encrypted = encryptPrivateNote(snapshot, state.privateKey);
    next = previous.catch(() => {}).then(async () => {
      const record = await encrypted;
      await dbPut('privateNotes', record);
    });
  } else {
    const snapshot = snapshotNoteForSave(note);
    next = previous.catch(() => {}).then(() => dbPut('notes', snapshot));
  }
  noteSaveQueues.set(note, next);
  return next;
}

async function deleteNoteRecord(note) {
  const pending = noteSaveQueues.get(note);
  if (pending) {
    try { await pending; } catch (e) { /* noop */ }
  }
  noteSaveQueues.delete(note);
  if (note.private) await dbDelete('privateNotes', note.id);
  else await dbDelete('notes', note.id);
}

function folderName(id) {
  const folder = findFolder(id);
  return folder ? folder.name : '备忘录';
}

function defaultFolderId() {
  const last = state.settings.lastFolderId;
  if (last && findFolder(last)) return last;
  if (state.folders.length) return state.folders[0].id;
  return null;
}

async function ensureDefaultFolder() {
  let id = defaultFolderId();
  if (id) return id;
  const folder = { id: uid(), name: '备忘录', parentId: null, createdAt: now() };
  state.folders.push(folder);
  await dbPut('folders', folder);
  await saveSetting('lastFolderId', folder.id);
  return folder.id;
}

function sortedFolderList(folders) {
  const copy = folders.slice();
  const compare = (a, b) => {
    if (state.settings.folderSort === 'name') {
      const byName = a.name.localeCompare(b.name, 'zh-CN');
      if (byName) return byName;
    }
    return (a.createdAt || 0) - (b.createdAt || 0);
  };
  copy.sort(compare);
  return copy;
}

function topLevelFolders() {
  return sortedFolderList(state.folders.filter((folder) => !folder.parentId || !findFolder(folder.parentId)));
}

function childFolders(parentId) {
  return sortedFolderList(state.folders.filter((folder) => folder.parentId === parentId));
}

function folderTreeIds(rootId) {
  const ids = new Set([rootId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const folder of state.folders) {
      if (folder.parentId && ids.has(folder.parentId) && !ids.has(folder.id)) {
        ids.add(folder.id);
        changed = true;
      }
    }
  }
  return ids;
}

function countNotesInFolderTree(folderId) {
  const ids = folderTreeIds(folderId);
  return activeNotes().filter((note) => ids.has(note.folderId)).length;
}

function flattenFolderTree() {
  const out = [];
  const visited = new Set();
  const walk = (parentId, depth) => {
    const children = parentId == null ? topLevelFolders() : childFolders(parentId);
    for (const folder of children) {
      if (visited.has(folder.id)) continue;
      visited.add(folder.id);
      out.push({ folder, depth });
      walk(folder.id, depth + 1);
    }
  };
  walk(null, 0);
  // Include any folders whose parent chain is invalid.
  for (const folder of sortedFolderList(state.folders)) {
    if (!visited.has(folder.id)) out.push({ folder, depth: 0 });
  }
  return out;
}

function sanitizeFolderParents(folders) {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  let changed = false;
  for (const folder of folders) {
    if (!folder.parentId) {
      if (folder.parentId !== null) {
        folder.parentId = null;
        changed = true;
      }
      continue;
    }
    if (folder.parentId === folder.id || !byId.has(folder.parentId)) {
      folder.parentId = null;
      changed = true;
      continue;
    }
    const seen = new Set([folder.id]);
    let cursor = byId.get(folder.parentId);
    while (cursor) {
      if (seen.has(cursor.id)) {
        folder.parentId = null;
        changed = true;
        break;
      }
      seen.add(cursor.id);
      cursor = cursor.parentId ? byId.get(cursor.parentId) : null;
    }
  }
  return changed;
}

function activeNotes() {
  return state.notes.filter((note) => !note.deletedAt && !isEmptyNote(note));
}

function deletedNotes() {
  return state.notes.filter((note) => note.deletedAt);
}

function notesInFolder(folderId) {
  return activeNotes().filter((note) => note.folderId === folderId);
}

function sortNotes(notes, options = {}) {
  const sortBy = options.sortBy || state.settings.sortBy;
  const copy = notes.slice();
  const compare = (a, b) => {
    if (sortBy === 'created') return (b.createdAt || 0) - (a.createdAt || 0);
    if (sortBy === 'title') {
      const ta = noteDisplay(a).title.toLocaleLowerCase();
      const tb = noteDisplay(b).title.toLocaleLowerCase();
      return ta.localeCompare(tb, 'zh-CN');
    }
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  };
  copy.sort(compare);
  if (options.pinFirst) {
    const pinned = copy.filter((note) => note.pinned);
    const rest = copy.filter((note) => !note.pinned);
    return pinned.concat(rest);
  }
  return copy;
}

function sortTrash(notes) {
  return notes.slice().sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0));
}

function tagCounts() {
  const counts = new Map();
  activeNotes().forEach((note) => {
    const tags = note.tags && note.tags.length ? note.tags : extractTags(note.title, note.html);
    tags.forEach((tag) => {
      counts.set(tag, (counts.get(tag) || 0) + 1);
    });
  });
  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'zh-CN'));
}

function notesWithTag(tag) {
  const needle = String(tag).toLowerCase();
  return activeNotes().filter((note) => {
    const tags = note.tags && note.tags.length ? note.tags : extractTags(note.title, note.html);
    return tags.includes(needle);
  });
}

/* ============================================================
   Routing
   ============================================================ */

function parseHash() {
  const raw = (location.hash || '#/folders').slice(1);
  const pathPart = raw.split('?')[0];
  let parts = [];
  try {
    parts = pathPart.split('/').filter(Boolean).map((part) => decodeURIComponent(part));
  } catch (e) {
    parts = pathPart.split('/').filter(Boolean);
  }
  if (parts[0] === 'folder') return { name: 'folder', id: parts[1] || 'all' };
  if (parts[0] === 'note') return { name: 'note', id: parts[1] || '' };
  if (parts[0] === 'search') return { name: 'search' };
  if (parts[0] === 'tag') return { name: 'tag', tag: parts[1] || '' };
  if (parts[0] === 'private') return { name: 'private' };
  return { name: 'folders' };
}

function navigate(hash, historyState, direction = 'push') {
  if (location.hash === hash) {
    if (historyState) {
      try {
        history.replaceState({ ...historyState, step: state.historyStep }, '', location.href);
      } catch (e) { /* noop */ }
    }
    renderRoute();
    return;
  }
  const newStep = state.historyStep + 1;
  const mergedState = { ...(historyState || {}), step: newStep, from: currentRouteHash() };
  state.nextDirection = direction;
  state.historyStep = newStep;
  location.hash = hash;
  try {
    history.replaceState(mergedState, '', location.href);
  } catch (e) { /* noop */ }
}

function navigateBack(fallbackHash) {
  const current = history.state && typeof history.state === 'object' ? history.state : {};
  if (current.from && history.length > 1) {
    state.nextDirection = 'pop';
    history.back();
    return;
  }
  const target = fallbackHash || '#/folders';
  if (currentRouteHash() === target) {
    renderRoute();
    return;
  }
  navigate(target, null, 'pop');
}

function currentRouteHash() {
  return location.hash || '#/folders';
}

function routeLabel(route) {
  if (!route) return '备忘录';
  if (route.name === 'folders') return '文件夹';
  if (route.name === 'folder') {
    if (route.id === 'all') return '所有备忘录';
    if (route.id === 'trash') return '最近删除';
    return folderName(route.id);
  }
  if (route.name === 'search') return '搜索';
  if (route.name === 'tag') return '#' + route.tag;
  if (route.name === 'private') return '隐私空间';
  if (route.name === 'note') {
    const note = findNote(route.id);
    if (note && note.private) return '隐私空间';
    return note && note.deletedAt ? '最近删除' : '备忘录';
  }
  return '备忘录';
}

function folderRouteHash(id) {
  return '#/folder/' + encodeURIComponent(id);
}

function noteParentRoute(note) {
  if (note && note.private) {
    return { hash: '#/private', label: '隐私空间' };
  }
  if (note && note.deletedAt) {
    return { hash: folderRouteHash('trash'), label: '最近删除' };
  }
  const folderId = note && note.folderId && findFolder(note.folderId) ? note.folderId : 'all';
  return { hash: folderRouteHash(folderId), label: folderId === 'all' ? '所有备忘录' : folderName(folderId) };
}

async function onRouteChange() {
  let direction = state.nextDirection;
  state.nextDirection = null;

  const targetStep = history.state && typeof history.state.step === 'number'
    ? history.state.step
    : null;
  if (!direction) {
    if (targetStep != null) direction = targetStep < state.historyStep ? 'pop' : 'push';
    else direction = 'push';
  }
  if (targetStep != null) {
    state.historyStep = targetStep;
  } else {
    state.historyStep += 1;
    try {
      history.replaceState({ ...(history.state || {}), step: state.historyStep }, '', location.href);
    } catch (e) { /* noop */ }
  }

  const route = parseHash();
  if (state.selectionMode) clearNoteSelection();
  closeAllModals();
  closeFormatPanelIfAny();
  const previousNote = state.currentNoteId;
  if (previousNote && !(route.name === 'note' && route.id === previousNote)) {
    await leaveEditorNote(previousNote);
  }

  const nextNote = route.name === 'note' ? findNote(route.id) : null;
  const nextIsPrivate = route.name === 'private' || !!(nextNote && nextNote.private);
  if (state.privateUnlocked && !nextIsPrivate) lockPrivacy();
  if (route.name !== 'search') clearPrivacyProbe();

  state.route = route;
  state.currentNoteId = route.name === 'note' ? route.id : null;
  if (route.name === 'note') {
    state.editorParent = (history.state && history.state.editorParent) || null;
  } else {
    state.editorParent = null;
  }
  if (route.name === 'search' && history.state && history.state.searchParent) {
    state.searchParent = history.state.searchParent;
  }
  renderRoute({ transition: true, direction });
}

function clearPrivacyProbe() {
  privacyCheckSequence += 1;
  if (privacyCheckTimer) {
    clearTimeout(privacyCheckTimer);
    privacyCheckTimer = null;
  }
  state.privacyProbe = { query: '', status: 'idle', key: null };
}

function setNativeSecureScreen(enabled) {
  try {
    if (window.AndroidNotes && typeof window.AndroidNotes.setSecureScreen === 'function') {
      window.AndroidNotes.setSecureScreen(!!enabled);
    }
  } catch (e) { /* noop */ }
}

function setNativePrivacyActive(enabled) {
  try {
    if (window.AndroidNotes && typeof window.AndroidNotes.setPrivacyActive === 'function') {
      window.AndroidNotes.setPrivacyActive(!!enabled);
    }
  } catch (e) { /* noop */ }
}

function enablePrivacySecure() {
  if (secureClearTimer) {
    clearTimeout(secureClearTimer);
    secureClearTimer = null;
  }
  setNativeSecureScreen(true);
}

function schedulePrivacySecureClear() {
  if (secureClearTimer) clearTimeout(secureClearTimer);
  secureClearTimer = setTimeout(() => {
    secureClearTimer = null;
    if (!state.privateUnlocked) setNativeSecureScreen(false);
  }, 700);
}

function markExternalActivity() {
  state.externalActivity = true;
  if (externalActivityTimer) clearTimeout(externalActivityTimer);
  externalActivityTimer = setTimeout(() => {
    externalActivityTimer = null;
    state.externalActivity = false;
  }, 60000);
}

function clearExternalActivitySoon() {
  if (!state.externalActivity) return;
  if (externalActivityTimer) {
    clearTimeout(externalActivityTimer);
    externalActivityTimer = null;
  }
  setTimeout(() => {
    if (document.visibilityState !== 'hidden') state.externalActivity = false;
  }, 350);
}

function lockPrivacy() {
  state.privateUnlocked = false;
  state.privateKey = null;
  state.privateNotes = [];
  clearPrivacyProbe();
  setNativePrivacyActive(false);
  schedulePrivacySecureClear();
}

async function loadPrivateNotesWithKey(masterKey) {
  const records = await dbGetAll('privateNotes');
  const notes = [];
  for (const record of records) {
    try {
      const note = await decryptPrivateNote(record, masterKey);
      if (isEmptyNote(note)) {
        try { await dbDelete('privateNotes', record.id); } catch (e) { /* noop */ }
        continue;
      }
      notes.push(note);
    } catch (e) {
      // A damaged record is skipped rather than leaking anything.
    }
  }
  state.privateKey = masterKey;
  state.privateUnlocked = true;
  state.privateNotes = notes;
  enablePrivacySecure();
  setNativePrivacyActive(true);
}

async function enterPrivacySpace(masterKey) {
  try {
    await loadPrivateNotesWithKey(masterKey);
    state.searchQuery = '';
    state.searchParent = null;
    clearPrivacyProbe();
    const input = $('#search-input');
    if (input) input.value = '';
    const results = $('#search-results');
    if (results) results.innerHTML = searchResultsHtml();
    navigate('#/private', null, 'push');
  } catch (e) {
    lockPrivacy();
    showToast('无法打开隐私空间');
  }
}

async function leavePrivateSpace() {
  navigateBack('#/folders');
}

function autoLockPrivacyForBackground() {
  if (!state.privateUnlocked || state.externalActivity) return;
  if (editorCtx) {
    if (editorCtx.saveTimer) {
      clearTimeout(editorCtx.saveTimer);
      editorCtx.saveTimer = null;
    }
    if (!editorCtx.readonly) {
      syncEditorNote(editorCtx.note, true);
      queueNoteSave(editorCtx.note).catch(() => {});
    }
    editorCtx = null;
    savedBodyRange = null;
  }
  closeAllModals();
  closeFormatPanelIfAny();
  lockPrivacy();
  state.searchQuery = '';
  state.searchParent = null;
  state.pendingFocusTitle = false;
  state.currentNoteId = null;
  state.editorParent = null;
  state.route = { name: 'folders' };
  try {
    history.replaceState({ ...(history.state || {}), step: state.historyStep }, '', '#/folders');
  } catch (e) { /* noop */ }
  renderRoute({ transition: false });
}

async function leaveEditorNote(noteId) {
  const note = findNote(noteId);
  if (editorCtx && editorCtx.noteId === noteId) {
    if (editorCtx.saveTimer) {
      clearTimeout(editorCtx.saveTimer);
      editorCtx.saveTimer = null;
    }
    if (note) {
      note.title = editorCtx.titleEl.value;
      note.html = editorCtx.bodyEl.innerHTML;
      note.tags = extractTags(note.title, note.html);
    }
    editorCtx = null;
    savedBodyRange = null;
  }
  if (!note) return;
  if (!note.deletedAt && isEmptyNote(note)) {
    if (note.private) state.privateNotes = state.privateNotes.filter((item) => item.id !== noteId);
    else state.notes = state.notes.filter((item) => item.id !== noteId);
    try { await deleteNoteRecord(note); } catch (e) { /* noop */ }
    return;
  }
  try { await queueNoteSave(note); } catch (e) { /* noop */ }
}

/* ============================================================
   Screen rendering
   ============================================================ */

function screenShell(inner, className) {
  return `<section class="screen ${className || ''}">${inner}</section>`;
}

function captureScreenSnapshot(screen, scrollTop) {
  const snapshot = screen.cloneNode(true);
  const oldFields = screen.querySelectorAll('input,textarea');
  const snapFields = snapshot.querySelectorAll('input,textarea');
  oldFields.forEach((field, index) => {
    const copy = snapFields[index];
    if (!copy) return;
    if (field.type === 'checkbox' || field.type === 'radio') copy.checked = field.checked;
    else copy.value = field.value;
  });
  snapshot.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  return { snapshot, scrollTop };
}

function abortActiveScreenTransition() {
  if (activeTransition && typeof activeTransition.finish === 'function') {
    activeTransition.finish();
  }
  activeTransition = null;
}

function playScreenTransition(host, newScreen, snapshotData, direction) {
  if (!newScreen || !snapshotData || !newScreen.animate) {
    if (snapshotData && snapshotData.snapshot) snapshotData.snapshot.remove();
    return;
  }
  const snapshot = snapshotData.snapshot;
  const isPop = direction === 'pop';

  snapshot.classList.add('screen-snapshot');
  snapshot.setAttribute('aria-hidden', 'true');
  try { snapshot.inert = true; } catch (e) { /* ignore */ }
  snapshot.style.zIndex = isPop ? '2' : '1';
  newScreen.style.zIndex = isPop ? '1' : '2';
  newScreen.classList.add('screen-transitioning');
  (isPop ? snapshot : newScreen).classList.add('screen-shadow-left');

  host.classList.add('is-transitioning');
  host.dataset.transitionDirection = direction;
  host.appendChild(snapshot);

  const snapScroll = snapshot.querySelector('.scroll');
  if (snapScroll) snapScroll.scrollTop = snapshotData.scrollTop;

  const duration = 360;
  const easing = 'cubic-bezier(0.32, 0.72, 0, 1)';
  let oldAnim;
  let newAnim;
  if (isPop) {
    oldAnim = snapshot.animate([
      { transform: 'translate3d(0, 0, 0)' },
      { transform: 'translate3d(100%, 0, 0)' },
    ], { duration, easing, fill: 'both' });
    newAnim = newScreen.animate([
      { transform: 'translate3d(-28%, 0, 0)' },
      { transform: 'translate3d(0, 0, 0)' },
    ], { duration, easing, fill: 'both' });
  } else {
    oldAnim = snapshot.animate([
      { transform: 'translate3d(0, 0, 0)' },
      { transform: 'translate3d(-28%, 0, 0)' },
    ], { duration, easing, fill: 'both' });
    newAnim = newScreen.animate([
      { transform: 'translate3d(100%, 0, 0)' },
      { transform: 'translate3d(0, 0, 0)' },
    ], { duration, easing, fill: 'both' });
  }

  let finished = false;
  let fallbackTimer = 0;
  const finish = () => {
    if (finished) return;
    finished = true;
    if (fallbackTimer) clearTimeout(fallbackTimer);
    try { newAnim.cancel(); } catch (e) { /* ignore */ }
    try { oldAnim.cancel(); } catch (e) { /* ignore */ }
    newScreen.classList.remove('screen-transitioning', 'screen-shadow-left');
    newScreen.style.zIndex = '';
    snapshot.remove();
    host.classList.remove('is-transitioning');
    delete host.dataset.transitionDirection;
    if (activeTransition && activeTransition.finish === finish) activeTransition = null;
  };

  activeTransition = { finish };
  fallbackTimer = setTimeout(finish, duration + 140);
  Promise.all([oldAnim.finished, newAnim.finished]).then(finish, finish);
}

function renderRouter(options = {}) {
  abortActiveScreenTransition();

  const host = $('#screen');
  const route = state.route;
  let html = '';
  let noteForEditor = null;

  if (route.name === 'folders') {
    html = foldersHtml();
  } else if (route.name === 'folder') {
    const view = folderView(route.id);
    if (!view) {
      showToast('文件夹不存在');
      history.replaceState({ ...(history.state || {}), step: state.historyStep }, '', '#/folders');
      state.route = { name: 'folders' };
      renderRoute();
      return;
    }
    html = folderScreenHtml(view);
  } else if (route.name === 'tag') {
    html = tagScreenHtml(route.tag);
  } else if (route.name === 'search') {
    html = searchScreenHtml();
  } else if (route.name === 'private') {
    if (!state.privateUnlocked) {
      history.replaceState({ ...(history.state || {}), step: state.historyStep }, '', '#/folders');
      state.route = { name: 'folders' };
      renderRoute();
      return;
    }
    html = privateListHtml();
  } else if (route.name === 'note') {
    noteForEditor = findNote(route.id);
    if (!noteForEditor) {
      showToast('备忘录不存在');
      history.replaceState({ ...(history.state || {}), step: state.historyStep }, '', '#/folders');
      state.route = { name: 'folders' };
      state.currentNoteId = null;
      renderRoute();
      return;
    }
    html = editorScreenHtml(noteForEditor);
  } else {
    html = foldersHtml();
  }

  const oldScreen = host.querySelector('.screen');
  const oldRouteKey = state.renderedRouteKey;
  let oldScrollTop = 0;
  if (oldScreen) {
    const oldScroll = oldScreen.querySelector('.scroll');
    oldScrollTop = oldScroll ? oldScroll.scrollTop : 0;
    if (oldRouteKey) state.scrollMemory.set(oldRouteKey, oldScrollTop);
  }

  const willAnimate = options.transition === true && !!oldScreen;
  let snapshotData = null;
  if (willAnimate) {
    snapshotData = captureScreenSnapshot(oldScreen, oldScrollTop);
  }

  host.innerHTML = html;
  const newScreen = host.querySelector('.screen');

  const newRouteKey = currentRouteHash();
  if (newScreen) {
    const newScroll = newScreen.querySelector('.scroll');
    if (newScroll) {
      const remembered = state.scrollMemory.get(newRouteKey);
      if (remembered != null) newScroll.scrollTop = remembered;
    }
  }
  state.renderedRouteKey = newRouteKey;

  if (route.name === 'note' && noteForEditor) {
    bindEditor(noteForEditor);
  } else if (route.name === 'search') {
    bindSearchScreen();
  }

  bindSwipes(host);

  if (willAnimate && newScreen && snapshotData) {
    playScreenTransition(host, newScreen, snapshotData, options.direction === 'pop' ? 'pop' : 'push');
  }

  const focusDelay = willAnimate ? 430 : 60;
  if (route.name === 'search' && state.focusSearch) {
    state.focusSearch = false;
    setTimeout(() => {
      if (state.route.name !== 'search') return;
      const input = $('#search-input');
      if (input) input.focus();
    }, focusDelay);
  }
  if (route.name === 'note' && state.pendingFocusTitle) {
    state.pendingFocusTitle = false;
    const noteId = noteForEditor ? noteForEditor.id : null;
    setTimeout(() => {
      if (!editorCtx || !noteId || editorCtx.noteId !== noteId) return;
      editorCtx.titleEl.focus();
      const len = editorCtx.titleEl.value.length;
      try { editorCtx.titleEl.setSelectionRange(len, len); } catch (e) { /* noop */ }
    }, willAnimate ? focusDelay + 20 : 80);
  }
}

function renderRoute(options = {}) {
  closeFormatPanelIfAny();
  renderRouter(options);
}

function refreshCurrentScreen(options = {}) {
  const oldScroll = $('.scroll', $('#screen'));
  const scrollTop = options.keepScroll && oldScroll ? oldScroll.scrollTop : 0;
  renderRoute();
  if (options.keepScroll) {
    requestAnimationFrame(() => {
      const newScroll = $('.scroll', $('#screen'));
      if (newScroll) newScroll.scrollTop = scrollTop;
    });
  }
}

function swipeWrapHtml(actionCount, actionsHtml, contentHtml, extraClass = '') {
  return `<div class="swipe-wrap ${extraClass}" style="--action-count:${actionCount}">
    <div class="swipe-actions">${actionsHtml}</div>
    ${contentHtml}
  </div>`;
}

function noteRowHtml(note, options = {}) {
  const { trash = false, showFolder = false, search = false } = options;
  const display = noteDisplay(note);
  if (options.selection) {
    const selected = options.selectedIds && options.selectedIds.has(note.id);
    const dateLabel = formatListDate(note.updatedAt);
    const folderLabel = showFolder && !trash ? folderName(note.folderId) : '';
    return `<button class="select-row" data-action="toggle-select" data-id="${esc(note.id)}">
      <span class="select-check ${selected ? 'checked' : ''}">${selected ? icon('check') : ''}</span>
      <span class="note-main">
        <span class="note-row-title">${esc(display.title)}</span>
        <span class="note-row-snippet">${esc(display.snippet)}</span>
      </span>
      <span class="note-row-side">
        <span class="note-row-date">${esc(dateLabel)}</span>
        ${note.pinned ? icon('pin', 'note-pin-mark') : ''}
        ${folderLabel ? `<span class="note-folder-label">${esc(folderLabel)}</span>` : ''}
      </span>
    </button>`;
  }
  const dateSource = trash ? note.deletedAt : note.updatedAt;
  const dateLabel = formatListDate(dateSource);
  const folderLabel = showFolder && !trash ? folderName(note.folderId) : '';
  const snippet = search ? excerptAround(display.snippet || '', state.searchQuery) : display.snippet;
  const snippetHtml = search
    ? highlightText(snippet, state.searchQuery)
    : esc(snippet);

  const actions = trash
    ? `<button class="swipe-action restore" data-action="restore-note" data-id="${esc(note.id)}" aria-label="恢复">${icon('restore')}<span>恢复</span></button>
       <button class="swipe-action delete" data-action="purge-note" data-id="${esc(note.id)}" aria-label="永久删除">${icon('trash')}<span>删除</span></button>`
    : `<button class="swipe-action pin" data-action="pin-note" data-id="${esc(note.id)}" aria-label="${note.pinned ? '取消置顶' : '置顶'}">${icon('pin')}<span>${note.pinned ? '取消置顶' : '置顶'}</span></button>
       <button class="swipe-action delete" data-action="delete-note" data-id="${esc(note.id)}" aria-label="删除">${icon('trash')}<span>删除</span></button>`;

  const content = `<div class="swipe-content note-row ${note.pinned ? 'pinned' : ''}" role="button" tabindex="0" data-action="open-note" data-id="${esc(note.id)}">
    <div class="note-main">
      <span class="note-row-title">${esc(display.title)}</span>
      <div class="note-row-snippet">${snippetHtml}</div>
    </div>
    <div class="note-row-side">
      <span class="note-row-date">${esc(dateLabel)}</span>
      ${note.pinned ? icon('pin', 'note-pin-mark') : ''}
      ${folderLabel ? `<span class="note-folder-label">${esc(folderLabel)}</span>` : ''}
    </div>
  </div>`;

  return swipeWrapHtml(2, actions, content, 'note-wrap');
}

function noteRowsGroupHtml(notes, options = {}) {
  return `<div class="group">${notes.map((note) => noteRowHtml(note, options)).join('')}</div>`;
}

function noteSectionsHtml(notes, options = {}) {
  if (!notes.length) return '';
  if (options.trash) {
    return noteRowsGroupHtml(sortTrash(notes), { ...options, trash: true });
  }
  const sorted = sortNotes(notes, { pinFirst: true });
  const pinned = sorted.filter((note) => note.pinned);
  const rest = sorted.filter((note) => !note.pinned);
  let html = '';
  if (pinned.length) {
    html += `<div class="section-label">置顶</div>${noteRowsGroupHtml(pinned, options)}`;
  }
  if (rest.length) {
    if (pinned.length) html += '<div class="group-gap"></div>';
    html += noteRowsGroupHtml(rest, options);
  }
  return html;
}

function emptyStateHtml(iconName, title, text) {
  return `<div class="empty">
    ${icon(iconName, 'empty-icon')}
    <h3>${esc(title)}</h3>
    ${text ? `<p>${esc(text)}</p>` : ''}
  </div>`;
}

/* ============================================================
   Folders screen
   ============================================================ */

function folderRowHtml(folder) {
  const count = countNotesInFolderTree(folder.id);
  const actions = `<button class="swipe-action rename" data-action="rename-folder" data-id="${esc(folder.id)}" aria-label="重命名">${icon('pencil')}<span>重命名</span></button>
    <button class="swipe-action delete" data-action="delete-folder" data-id="${esc(folder.id)}" aria-label="删除">${icon('trash')}<span>删除</span></button>`;
  const content = `<div class="swipe-content list-row folder-row" role="button" tabindex="0" data-action="open-folder" data-id="${esc(folder.id)}">
    <span class="folder-glyph-wrap">${folderGlyph('folder')}</span>
    <span class="row-label">${esc(folder.name)}</span>
    <span class="row-count">${count}</span>
  </div>`;
  return swipeWrapHtml(2, actions, content, 'folder-wrap');
}

function foldersHtml() {
  const realFolders = topLevelFolders();
  const tags = tagCounts();
  const allCount = activeNotes().length;

  const allRow = `<button class="list-row folder-row" data-action="open-folder" data-id="all">
    <span class="folder-glyph-wrap">${folderGlyph('all')}</span>
    <span class="row-label">所有备忘录</span>
    <span class="row-count">${allCount}</span>
  </button>`;

  const folderRows = realFolders.map((folder) => folderRowHtml(folder)).join('');

  const tagsSection = tags.length ? `
    <div class="section-label">标签</div>
    <div class="group">
      ${tags.map(({ tag, count }) => `<button class="list-row tag-row" data-action="open-tag" data-tag="${esc(tag)}">
        <span class="tag-hash">#</span>
        <span class="row-label">${esc(tag)}</span>
        <span class="row-count">${count}</span>
      </button>`).join('')}
    </div>` : '';

  const trashCount = deletedNotes().length;
  const trashRow = `<button class="list-row folder-row" data-action="open-folder" data-id="trash">
    <span class="folder-glyph-wrap">${folderGlyph('folder')}<span class="glyph-badge">${icon('trash')}</span></span>
    <span class="row-label">最近删除</span>
    <span class="row-count">${trashCount}</span>
  </button>`;

  return screenShell(`
    <header class="nav">
      <div class="nav-side"></div>
      <div class="nav-title"></div>
      <div class="nav-side right">
        <button class="nav-btn round" data-action="folders-menu" aria-label="更多">${icon('more')}</button>
      </div>
    </header>
    <div class="scroll">
      <h1 class="large-title">文件夹</h1>
      <button class="search-button" data-action="search-open">${icon('search')}<span>搜索</span></button>
      <div class="section-label">我的手机</div>
      <div class="group">
        ${allRow}
        ${folderRows}
      </div>
      ${tagsSection}
      <div class="section-label">其他</div>
      <div class="group">${trashRow}</div>
      <div class="list-end"></div>
    </div>
    <footer class="toolbar">
      <button class="tool-btn" data-action="new-folder" aria-label="新建文件夹">${icon('folder-plus')}</button>
      <button class="tool-btn" data-action="new-note" aria-label="新建备忘录">${icon('compose')}</button>
    </footer>
  `, 'folders-screen');
}

/* ============================================================
   Folder / notes list screen
   ============================================================ */

function folderView(id) {
  if (id === 'trash') {
    return {
      id,
      title: '最近删除',
      trash: true,
      all: false,
      real: false,
      notes: deletedNotes(),
    };
  }
  if (id === 'all') {
    return {
      id,
      title: '所有备忘录',
      trash: false,
      all: true,
      real: false,
      notes: activeNotes(),
    };
  }
  const folder = findFolder(id);
  if (!folder) return null;
  return {
    id,
    title: folder.name,
    trash: false,
    all: false,
    real: true,
    folder,
    notes: notesInFolder(id),
  };
}

function selectionFooterHtml(notes) {
  const selected = notes.filter((note) => state.selectedNoteIds.has(note.id));
  const count = selected.length;
  const allPinned = count > 0 && selected.every((note) => note.pinned);
  const disabled = count ? '' : 'disabled';
  return `<footer class="toolbar selection-toolbar">
    <button class="selection-action" data-action="selection-move" ${disabled}>${icon('folder-open')}<span>移动</span></button>
    <button class="selection-action" data-action="selection-pin" ${disabled}>${icon('pin')}<span>${allPinned ? '取消置顶' : '置顶'}</span></button>
    <button class="selection-action danger" data-action="selection-delete" ${disabled}>${icon('trash')}<span>删除</span></button>
  </footer>`;
}

function folderScreenHtml(view) {
  const selecting = state.selectionMode;
  const notes = view.notes;
  const selectedCount = state.selectedNoteIds.size;
  const allSelected = notes.length > 0 && notes.every((note) => state.selectedNoteIds.has(note.id));
  const back = selecting
    ? `<button class="nav-btn" data-action="cancel-selection">取消</button>`
    : `<button class="nav-btn back" data-action="back-folders" aria-label="返回文件夹">${icon('back')}文件夹</button>`;
  const menu = selecting
    ? `<button class="nav-btn" data-action="toggle-select-all">${allSelected ? '取消全选' : '全选'}</button>`
    : `<button class="nav-btn round" data-action="list-menu" data-id="${esc(view.id)}" aria-label="更多">${icon('more')}</button>`;
  const navTitle = selecting
    ? `<div class="nav-title">${selectedCount ? `已选择 ${selectedCount} 项` : '选择备忘录'}</div>`
    : '<div class="nav-title"></div>';
  const search = view.trash || selecting ? '' : `<button class="search-button" data-action="search-open">${icon('search')}<span>搜索</span></button>`;
  const trashInfo = view.trash && !selecting ? `<div class="trash-info">删除的备忘录会在此保留 30 天，之后自动永久删除。</div>` : '';
  const children = view.real && !selecting ? childFolders(view.id) : [];
  const childrenSection = children.length
    ? `<div class="section-label">子文件夹</div><div class="group">${children.map(folderRowHtml).join('')}</div>`
    : '';

  let notesContent = '';
  if (!notes.length) {
    if (view.trash) {
      notesContent = emptyStateHtml('trash', '没有最近删除的备忘录', '');
    } else if (!children.length) {
      notesContent = emptyStateHtml('document', '没有备忘录', '点击右下角按钮新建一条备忘录。');
    }
  } else {
    const options = selecting
      ? { selection: true, selectedIds: state.selectedNoteIds, showFolder: view.all }
      : { trash: view.trash, showFolder: view.all, search: false };
    const notesHtml = noteSectionsHtml(notes, options);
    notesContent = children.length && !selecting
      ? '<div class="section-label">备忘录</div>' + notesHtml
      : notesHtml;
  }
  const content = childrenSection + notesContent;

  const footer = selecting
    ? selectionFooterHtml(notes)
    : (view.trash ? '' : `<footer class="toolbar end">
        <button class="tool-btn" data-action="new-note" aria-label="新建备忘录">${icon('compose')}</button>
      </footer>`);

  return screenShell(`
    <header class="nav">
      <div class="nav-side left">${back}</div>
      ${navTitle}
      <div class="nav-side right">${menu}</div>
    </header>
    <div class="scroll">
      ${selecting ? '' : `<h1 class="large-title">${esc(view.title)}</h1>`}
      ${selecting ? '' : search}
      ${trashInfo}
      ${content}
      <div class="list-end"></div>
    </div>
    ${footer}
  `, 'notes-screen' + (view.trash ? ' trash-screen' : ''));
}

function tagScreenHtml(tag) {
  const notes = notesWithTag(tag);
  const selecting = state.selectionMode;
  const selectedCount = state.selectedNoteIds.size;
  const allSelected = notes.length > 0 && notes.every((note) => state.selectedNoteIds.has(note.id));
  const back = selecting
    ? `<button class="nav-btn" data-action="cancel-selection">取消</button>`
    : `<button class="nav-btn back" data-action="back-folders" aria-label="返回文件夹">${icon('back')}文件夹</button>`;
  const menu = selecting
    ? `<button class="nav-btn" data-action="toggle-select-all">${allSelected ? '取消全选' : '全选'}</button>`
    : `<button class="nav-btn round" data-action="list-menu" data-id="tag" aria-label="更多">${icon('more')}</button>`;
  const navTitle = selecting
    ? `<div class="nav-title">${selectedCount ? `已选择 ${selectedCount} 项` : '选择备忘录'}</div>`
    : '<div class="nav-title"></div>';
  const content = notes.length
    ? noteSectionsHtml(notes, selecting
      ? { selection: true, selectedIds: state.selectedNoteIds, showFolder: true }
      : { showFolder: true })
    : emptyStateHtml('tag', '没有带此标签的备忘录', '在备忘录正文里输入 #标签 即可自动归类。');
  const footer = selecting ? selectionFooterHtml(notes) : '';
  return screenShell(`
    <header class="nav">
      <div class="nav-side left">${back}</div>
      ${navTitle}
      <div class="nav-side right">${menu}</div>
    </header>
    <div class="scroll">
      ${selecting ? '' : `<h1 class="large-title">#${esc(tag)}</h1>`}
      ${content}
      <div class="list-end"></div>
    </div>
    ${footer}
  `, 'notes-screen tag-screen');
}

/* ============================================================
   Privacy space list
   ============================================================ */

function privateListHtml() {
  const notes = state.privateNotes.slice();
  const content = notes.length
    ? noteSectionsHtml(notes, {})
    : emptyStateHtml('lock', '隐私空间是空的', '点右下角按钮记一条，或从左下角转入外部备忘录。离开这里后内容会重新加密上锁。');
  const back = `<button class="nav-btn back" data-action="back-folders" aria-label="返回">${icon('back')}返回</button>`;
  return screenShell(`
    <header class="nav">
      <div class="nav-side left">${back}</div>
      <div class="nav-title"></div>
      <div class="nav-side right">
        <button class="nav-btn round" data-action="leave-private" aria-label="锁定隐私空间">${icon('lock')}</button>
      </div>
    </header>
    <div class="scroll">
      <h1 class="large-title">隐私空间</h1>
      <div class="trash-info privacy-info">${icon('lock')} 内容已加密；离开、切到后台或重开会自动上锁，锁屏后会直接退出应用。</div>
      ${content}
      <div class="list-end"></div>
    </div>
    <footer class="toolbar">
      <button class="tool-btn" data-action="import-private" aria-label="从外部添加备忘录">${icon('folder-open')}</button>
      <button class="tool-btn" data-action="new-private-note" aria-label="新建隐私备忘录">${icon('compose')}</button>
    </footer>
  `, 'notes-screen private-screen');
}

/* ============================================================
   Search screen
   ============================================================ */

function searchMatches(query) {
  const terms = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return activeNotes().filter((note) => {
    const display = noteDisplay(note);
    const haystack = (display.title + '\n' + htmlToText(note.html || '')).toLowerCase();
    return terms.every((term) => haystack.includes(term));
  }).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

function privacyMatchForQuery(query) {
  const probe = state.privacyProbe;
  if (!probe || probe.status !== 'match' || !probe.key) return false;
  return probe.query === String(query || '').trim();
}

function privacyEntryHtml(label = '进入隐私空间', action = 'enter-privacy') {
  return `<div class="group privacy-entry-group">
    <button class="privacy-entry" data-action="${action}">
      <span class="privacy-entry-icon">${icon('lock')}</span>
      <span class="privacy-entry-label">${esc(label)}</span>
      <span class="privacy-entry-chevron">${icon('forward')}</span>
    </button>
  </div>`;
}

function searchResultsHtml() {
  const query = state.searchQuery.trim();
  if (!query) {
    return `<div class="empty search-empty">
      ${icon('search', 'empty-icon')}
      <h3>搜索所有备忘录</h3>
      <p>输入关键词，搜索标题和正文内容。</p>
    </div>`;
  }
  const matches = searchMatches(query);
  const showPrivacy = privacyMatchForQuery(query);
  const showSettings = isPrivacySettingsPhrase(query);
  if (!matches.length && !showPrivacy && !showSettings) {
    return emptyStateHtml('search', '没有找到结果', '试试别的关键词，或检查是否输错了字。');
  }
  let html = '';
  if (showSettings) html += privacyEntryHtml('隐私空间设置', 'open-privacy-settings');
  if (showPrivacy) html += privacyEntryHtml();
  if (matches.length) {
    const rows = matches.map((note) => noteRowHtml(note, { showFolder: true, search: true })).join('');
    html += `<div class="search-result-count">找到 ${matches.length} 条备忘录</div>
      <div class="group">${rows}</div>`;
  }
  return html + '<div class="list-end"></div>';
}

function searchScreenHtml() {
  return screenShell(`
    <div class="search-top">
      <div class="search-bar">
        <div class="search-field-wrap">
          ${icon('search')}
          <input id="search-input" class="search-field" type="search" placeholder="搜索" value="${esc(state.searchQuery)}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">
        </div>
        <button class="search-cancel" data-action="search-cancel">取消</button>
      </div>
    </div>
    <div class="scroll">
      <div class="search-results" id="search-results">${searchResultsHtml()}</div>
    </div>
  `, 'search-screen');
}

function refreshSearchResults(resetScroll = true) {
  const results = $('#search-results');
  if (!results) return;
  results.innerHTML = searchResultsHtml();
  bindSwipes(results);
  if (resetScroll) {
    const scroll = $('.scroll');
    if (scroll) scroll.scrollTop = 0;
  }
}

function schedulePrivacyProbe(rawQuery) {
  const query = String(rawQuery || '').trim();
  const sequence = ++privacyCheckSequence;
  if (privacyCheckTimer) {
    clearTimeout(privacyCheckTimer);
    privacyCheckTimer = null;
  }
  state.privacyProbe = { query, status: 'checking', key: null };
  if (!state.settings.privacy || !privacyCryptoAvailable() || query.length < 4) {
    state.privacyProbe = { query, status: 'none', key: null };
    return;
  }
  privacyCheckTimer = setTimeout(async () => {
    privacyCheckTimer = null;
    const key = await tryUnlockPrivacyKeyword(query);
    if (sequence !== privacyCheckSequence) return;
    state.privacyProbe = key
      ? { query, status: 'match', key }
      : { query, status: 'no', key: null };
    refreshSearchResults();
  }, 300);
}

async function enterPrivacyFromSearch() {
  const query = state.searchQuery.trim();
  if (!query) return;
  let key = privacyMatchForQuery(query) ? state.privacyProbe.key : null;
  if (!key) key = await tryUnlockPrivacyKeyword(query);
  if (!key) return;
  await enterPrivacySpace(key);
}

function bindSearchScreen() {
  const input = $('#search-input');
  if (!input) return;
  input.addEventListener('input', () => {
    state.searchQuery = input.value;
    schedulePrivacyProbe(input.value);
    if (searchDebounce) clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      refreshSearchResults();
    }, 110);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      const query = state.searchQuery.trim();
      if (isPrivacySettingsPhrase(query)) {
        openPrivacySettingsFromSearch();
        return;
      }
      enterPrivacyFromSearch();
    }
  });
  if (state.searchQuery.trim()) {
    schedulePrivacyProbe(state.searchQuery);
  }
}

/* ============================================================
   Note editor
   ============================================================ */

function isBodyEmptyHtml(html) {
  return !htmlToText(html || '').trim() && !/<img\b/i.test(html || '');
}

function formatPanelHtml() {
  const styles = [
    { key: 'h1', label: '标题', css: 'font-size:22px;font-weight:700;' },
    { key: 'h2', label: '小标题', css: 'font-size:19px;font-weight:700;' },
    { key: 'p', label: '正文', css: 'font-size:17px;' },
    { key: 'pre', label: '等宽', css: 'font-family:ui-monospace,Menlo,monospace;font-size:15px;' },
  ];
  return `<div class="format-panel" id="format-panel" hidden>
    <div class="fmt-styles">
      ${styles.map((style) => `<button class="fmt-style" data-style="${style.key}">
        <span class="fmt-sample" style="${style.css}">${style.label}</span>
        ${icon('check', 'fmt-check')}
      </button>`).join('')}
    </div>
    <div class="fmt-divider"></div>
    <div class="fmt-commands">
      <button class="fmt-cmd" data-cmd="bold" aria-label="粗体"><b>B</b></button>
      <button class="fmt-cmd" data-cmd="italic" aria-label="斜体"><span class="italic-sample">I</span></button>
      <button class="fmt-cmd" data-cmd="underline" aria-label="下划线"><span class="underline-sample">U</span></button>
      <button class="fmt-cmd" data-cmd="strikeThrough" aria-label="删除线"><span class="strike-sample">S</span></button>
    </div>
  </div>`;
}

function editorScreenHtml(note) {
  const readonly = !!note.deletedAt;
  if (!state.editorParent) state.editorParent = noteParentRoute(note);
  const parent = state.editorParent || noteParentRoute(note);
  const label = parent.label || '文件夹';
  const bodyEmpty = isBodyEmptyHtml(note.html || '');
  const bodyHtml = note.html || '';
  const dateLabel = formatEditorDate(note.updatedAt);
  const rightButtons = `${readonly ? '' : `<button class="nav-btn round" id="editor-undo" aria-label="撤销" disabled>${icon('undo')}</button>
    <button class="nav-btn round" id="editor-redo" aria-label="重做" disabled>${icon('redo')}</button>`}
    <button class="nav-btn round" id="editor-share" aria-label="分享">${icon('share')}</button>
    ${readonly ? '' : `<button class="nav-btn round" id="editor-menu" aria-label="更多">${icon('more')}</button>`}`;

  const banner = readonly
    ? `<div class="trash-banner">此备忘录在「最近删除」中，恢复后才能继续编辑。</div>`
    : '';

  const footer = readonly
    ? `<footer class="toolbar trash-toolbar">
        <button class="text-btn" id="restore-note-btn">恢复</button>
        <button class="text-btn danger" id="purge-note-btn">永久删除</button>
      </footer>`
    : `<footer class="toolbar editor-toolbar">
        <button class="tool-btn aa" data-tool="aa" aria-label="格式">Aa</button>
        <button class="tool-btn" data-tool="checklist" aria-label="清单">${icon('checklist')}</button>
        <button class="tool-btn" data-tool="table" aria-label="表格">${icon('table')}</button>
        <button class="tool-btn" data-tool="image" aria-label="添加图片">${icon('image')}</button>
        <button class="tool-btn" data-tool="draw" aria-label="涂鸦">${icon('draw')}</button>
      </footer>`;

  return screenShell(`
    <header class="nav">
      <div class="nav-side left">
        <button class="nav-btn back" id="editor-back" aria-label="返回"><span class="back-icon">${icon('back')}</span><span class="back-label">${esc(label)}</span></button>
      </div>
      <div class="nav-title"></div>
      <div class="nav-side right">${rightButtons}</div>
    </header>
    <div class="scroll">
      <div class="editor-content">
        ${banner}
        <textarea class="note-title" id="note-title" rows="1" placeholder="标题" ${readonly ? 'readonly' : ''}>${esc(note.title || '')}</textarea>
        <div class="note-date" id="note-date">${esc(dateLabel)}</div>
        <div class="note-body ${bodyEmpty && !readonly ? 'is-empty' : ''}" id="note-body" contenteditable="${readonly ? 'false' : 'true'}" spellcheck="false" role="textbox" aria-multiline="true" data-placeholder="开始记笔记…">${bodyHtml}</div>
      </div>
    </div>
    ${footer}
    ${readonly ? '' : formatPanelHtml()}
    ${readonly ? '' : '<input type="file" id="image-input" accept="image/*" hidden>'}
  `, 'editor' + (readonly ? ' readonly-editor' : ''));
}

function bindEditor(note) {
  const readonly = !!note.deletedAt;
  const titleEl = $('#note-title');
  const bodyEl = $('#note-body');
  const dateEl = $('#note-date');
  const screenEl = $('.screen');

  if (!titleEl || !bodyEl) return;

  editorCtx = {
    noteId: note.id,
    note,
    titleEl,
    bodyEl,
    dateEl,
    screenEl,
    readonly,
    saveTimer: null,
    lastField: null,
    history: null,
  };
  savedBodyRange = null;

  const parent = state.editorParent || noteParentRoute(note);
  state.editorParent = parent;

  const backBtn = $('#editor-back');
  if (backBtn) {
    backBtn.addEventListener('click', () => {
      navigateBack(parent && parent.hash ? parent.hash : '#/folders');
    });
  }

  const shareBtn = $('#editor-share');
  if (shareBtn) {
    shareBtn.addEventListener('click', () => {
      if (!readonly) syncEditorNote(note, false);
      shareNote(note);
    });
  }

  if (readonly) {
    const restoreBtn = $('#restore-note-btn');
    if (restoreBtn) restoreBtn.addEventListener('click', () => restoreNoteFromEditor(note));
    const purgeBtn = $('#purge-note-btn');
    if (purgeBtn) purgeBtn.addEventListener('click', () => purgeNoteFromEditor(note));
    return;
  }

  editorCtx.lastField = state.pendingFocusTitle ? 'title' : null;
  editorCtx.history = {
    undo: [],
    redo: [],
    current: captureEditorSnapshot(),
    groupKind: 'none',
    lastAt: 0,
    applying: false,
  };
  updateEditorHistoryButtons();

  const undoBtn = $('#editor-undo');
  if (undoBtn) undoBtn.addEventListener('click', undoEditor);
  const redoBtn = $('#editor-redo');
  if (redoBtn) redoBtn.addEventListener('click', redoEditor);
  titleEl.addEventListener('focus', syncEditorHistorySelection);
  titleEl.addEventListener('click', syncEditorHistorySelection);
  titleEl.addEventListener('keyup', syncEditorHistorySelection);
  titleEl.addEventListener('select', syncEditorHistorySelection);
  titleEl.addEventListener('beforeinput', syncEditorHistorySelection);
  bodyEl.addEventListener('focus', syncEditorHistorySelection);
  bodyEl.addEventListener('click', syncEditorHistorySelection);
  bodyEl.addEventListener('keyup', syncEditorHistorySelection);
  bodyEl.addEventListener('beforeinput', syncEditorHistorySelection);
  screenEl.addEventListener('keydown', (event) => {
    if (!editorCtx || editorCtx.readonly || event.isComposing) return;
    if (!(event.ctrlKey || event.metaKey)) return;
    const key = String(event.key || '').toLowerCase();
    if (key === 'z') {
      event.preventDefault();
      if (event.shiftKey) redoEditor();
      else undoEditor();
    } else if (key === 'y') {
      event.preventDefault();
      redoEditor();
    }
  });

  const menuBtn = $('#editor-menu');
  if (menuBtn) {
    menuBtn.addEventListener('click', () => {
      syncEditorNote(note, false);
      closeFormatPanelIfAny();
      openNoteMenu(note);
    });
  }

  autoGrowTitle(titleEl);
  updateBodyEmptyState(bodyEl);

  titleEl.addEventListener('input', () => {
    if (titleEl.value.includes('\n')) {
      const position = titleEl.selectionStart;
      titleEl.value = titleEl.value.replace(/\n+/g, ' ');
      try { titleEl.setSelectionRange(position, position); } catch (e) { /* noop */ }
    }
    autoGrowTitle(titleEl);
    editorChanged(note, 'typing');
  });

  titleEl.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      bodyEl.focus();
      placeCaretAtEnd(bodyEl);
    }
  });

  titleEl.addEventListener('paste', (event) => {
    const text = event.clipboardData && event.clipboardData.getData('text/plain');
    if (text == null) return;
    event.preventDefault();
    const value = text.replace(/\s*\n+\s*/g, ' ');
    document.execCommand('insertText', false, value);
  });

  bodyEl.addEventListener('input', () => {
    updateBodyEmptyState(bodyEl);
    editorChanged(note, 'typing');
  });

  bodyEl.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Enter' && !event.shiftKey) {
      const item = currentCheckItem();
      if (item) {
        event.preventDefault();
        handleChecklistEnter(item, note);
        return;
      }
    }
    if (event.key === 'Backspace') {
      const item = currentCheckItem();
      if (item && isCheckItemEmpty(item) && isCaretAtStartOfCheckText(item)) {
        event.preventDefault();
        const div = document.createElement('div');
        div.innerHTML = '<br>';
        item.replaceWith(div);
        placeCaretAtEnd(div);
        editorChanged(note);
        return;
      }
    }
    if (event.key === 'Tab') {
      const cell = closestFromSelection('td,th');
      if (cell) {
        event.preventDefault();
        moveTableFocus(cell, event.shiftKey, note);
      }
    }
  });

  bodyEl.addEventListener('paste', (event) => {
    const data = event.clipboardData;
    if (!data) return;
    const files = Array.from(data.files || []).filter((file) => file.type && file.type.startsWith('image/'));
    if (files.length) {
      event.preventDefault();
      handleImageFiles(files);
      return;
    }
    const text = data.getData('text/plain');
    if (text == null) return;
    event.preventDefault();
    document.execCommand('insertText', false, text);
  });

  bodyEl.addEventListener('drop', (event) => {
    const data = event.dataTransfer;
    if (!data) return;
    const files = Array.from(data.files || []).filter((file) => file.type && file.type.startsWith('image/'));
    if (files.length) {
      event.preventDefault();
      handleImageFiles(files);
      return;
    }
    const types = Array.from(data.types || []);
    if (types.includes('text/html') || types.includes('text/rtf')) {
      event.preventDefault();
      const text = data.getData('text/plain');
      if (text) document.execCommand('insertText', false, text);
    }
  });

  bodyEl.addEventListener('click', (event) => {
    const box = event.target.closest ? event.target.closest('.checkbox') : null;
    if (!box) return;
    const item = box.closest('.check-item');
    if (!item) return;
    event.preventDefault();
    const checked = item.getAttribute('data-checked') === 'true';
    item.setAttribute('data-checked', checked ? 'false' : 'true');
    if (!checked && state.settings.moveChecked) {
      const body = editorCtx.bodyEl;
      body.appendChild(item);
    }
    editorChanged(note);
  });

  bodyEl.addEventListener('keyup', rememberBodySelection);
  bodyEl.addEventListener('mouseup', rememberBodySelection);
  bodyEl.addEventListener('touchend', rememberBodySelection);

  const imageInput = $('#image-input');
  if (imageInput) {
    imageInput.addEventListener('change', () => {
      const files = Array.from(imageInput.files || []);
      imageInput.value = '';
      if (files.length) {
        rememberBodySelection();
        handleImageFiles(files);
      }
    });
  }

  const panel = $('#format-panel');
  if (panel) {
    panel.addEventListener('mousedown', (event) => event.preventDefault());
    $$('.fmt-style', panel).forEach((button) => {
      button.addEventListener('click', () => {
        applyStyle(button.dataset.style, note);
      });
    });
    $$('.fmt-cmd', panel).forEach((button) => {
      button.addEventListener('click', () => {
        applyInlineCommand(button.dataset.cmd, note);
      });
    });
  }

  $$('[data-tool]', screenEl).forEach((button) => {
    button.addEventListener('click', () => {
      const tool = button.dataset.tool;
      if (tool === 'aa') {
        toggleFormatPanel();
        return;
      }
      if (tool === 'checklist') {
        rememberBodySelection();
        toggleChecklist(note);
        return;
      }
      if (tool === 'table') {
        rememberBodySelection();
        insertTableAtSelection(note);
        return;
      }
      if (tool === 'image') {
        rememberBodySelection();
        markExternalActivity();
        const input = $('#image-input');
        if (input) input.click();
        return;
      }
      if (tool === 'draw') {
        rememberBodySelection();
        closeFormatPanelIfAny();
        openDrawingModal(note.id);
      }
    });
  });

  updateBodyEmptyState(bodyEl);
}

function autoGrowTitle(el) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = Math.max(32, el.scrollHeight) + 'px';
}

function syncEditorNote(note, touch = true) {
  if (!editorCtx || editorCtx.noteId !== note.id || editorCtx.readonly) return;
  note.title = editorCtx.titleEl.value;
  note.html = editorCtx.bodyEl.innerHTML;
  note.tags = extractTags(note.title, note.html);
  if (touch) note.updatedAt = now();
}

function editorChanged(note, mode = 'action') {
  if (!editorCtx || editorCtx.noteId !== note.id || editorCtx.readonly) return;
  syncEditorNote(note, true);
  if (editorCtx.dateEl) editorCtx.dateEl.textContent = formatEditorDate(note.updatedAt);
  if (editorCtx.history) recordEditorHistory(mode === 'typing');
  scheduleEditorSave();
}

const EDITOR_HISTORY_LIMIT = 50;
const EDITOR_HISTORY_MAX_CHARS = 8000000;
const EDITOR_HISTORY_COALESCE_MS = 500;

function editorHistorySize(snapshot) {
  if (!snapshot) return 0;
  return (snapshot.title || '').length + (snapshot.html || '').length;
}

function trimEditorHistoryStack(stack, current) {
  if (!stack.length) return;
  const currentSize = editorHistorySize(current);
  let total = stack.reduce((sum, snapshot) => sum + editorHistorySize(snapshot), 0);
  while (stack.length > EDITOR_HISTORY_LIMIT
      || (stack.length > 1 && total + currentSize > EDITOR_HISTORY_MAX_CHARS)) {
    const removed = stack.shift();
    total -= editorHistorySize(removed);
  }
}

function getBodySelectionOffsets(body, range) {
  if (!body || !range || !body.contains(range.startContainer) || !body.contains(range.endContainer)) {
    return null;
  }
  const startRange = document.createRange();
  startRange.selectNodeContents(body);
  startRange.setEnd(range.startContainer, range.startOffset);
  const endRange = document.createRange();
  endRange.selectNodeContents(body);
  endRange.setEnd(range.endContainer, range.endOffset);
  return { start: startRange.toString().length, end: endRange.toString().length };
}

function captureEditorSnapshot(useNoteContent = false) {
  if (!editorCtx) {
    return { title: '', html: '', active: null, titleStart: 0, titleEnd: 0, bodyStart: null, bodyEnd: null };
  }
  const titleEl = editorCtx.titleEl;
  const bodyEl = editorCtx.bodyEl;
  const contentTitle = useNoteContent && editorCtx.note ? editorCtx.note.title : titleEl.value;
  const contentHtml = useNoteContent && editorCtx.note ? editorCtx.note.html : bodyEl.innerHTML;
  const activeEl = document.activeElement;
  let active = null;
  if (activeEl === titleEl) active = 'title';
  else if (activeEl && (activeEl === bodyEl || bodyEl.contains(activeEl))) active = 'body';
  else active = editorCtx.lastField || null;

  let titleStart = 0;
  let titleEnd = 0;
  let bodyStart = null;
  let bodyEnd = null;
  if (active === 'title') {
    titleStart = titleEl.selectionStart == null ? titleEl.value.length : titleEl.selectionStart;
    titleEnd = titleEl.selectionEnd == null ? titleStart : titleEl.selectionEnd;
  }
  const sel = window.getSelection();
  if (sel && sel.rangeCount) {
    const offsets = getBodySelectionOffsets(bodyEl, sel.getRangeAt(0));
    if (offsets) {
      bodyStart = offsets.start;
      bodyEnd = offsets.end;
      if (!active) active = 'body';
    }
  }
  return {
    title: contentTitle,
    html: contentHtml,
    active,
    titleStart,
    titleEnd,
    bodyStart,
    bodyEnd,
  };
}

function textPointAtOffset(root, offset) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let remaining = Math.max(0, Number(offset) || 0);
  let last = null;
  let node;
  while ((node = walker.nextNode())) {
    const len = node.nodeValue.length;
    if (remaining <= len) return { node, offset: remaining };
    remaining -= len;
    last = node;
  }
  if (last) return { node: last, offset: last.nodeValue.length };
  return { node: root, offset: root.childNodes.length };
}

function setBodySelectionFromTextOffsets(body, startOffset, endOffset) {
  const start = Math.max(0, Number(startOffset) || 0);
  const end = Math.max(start, Number(endOffset) || start);
  const startPoint = textPointAtOffset(body, start);
  const endPoint = textPointAtOffset(body, end);
  const range = document.createRange();
  range.setStart(startPoint.node, startPoint.offset);
  range.setEnd(endPoint.node, endPoint.offset);
  const sel = window.getSelection();
  if (!sel) return;
  sel.removeAllRanges();
  sel.addRange(range);
  savedBodyRange = range.cloneRange();
}

function updateEditorHistoryButtons() {
  const undoBtn = $('#editor-undo');
  const redoBtn = $('#editor-redo');
  const history = editorCtx && editorCtx.history;
  if (undoBtn) undoBtn.disabled = !history || history.undo.length === 0;
  if (redoBtn) redoBtn.disabled = !history || history.redo.length === 0;
}

function syncEditorHistorySelection() {
  const history = editorCtx && editorCtx.history;
  if (!history || history.applying) return;
  const activeEl = document.activeElement;
  let active = null;
  if (activeEl === editorCtx.titleEl) active = 'title';
  else if (activeEl && (activeEl === editorCtx.bodyEl || editorCtx.bodyEl.contains(activeEl))) active = 'body';
  if (!active) return;
  editorCtx.lastField = active;
  if (active === 'title') {
    const start = editorCtx.titleEl.selectionStart == null ? editorCtx.titleEl.value.length : editorCtx.titleEl.selectionStart;
    const end = editorCtx.titleEl.selectionEnd == null ? start : editorCtx.titleEl.selectionEnd;
    history.current = { ...history.current, active: 'title', titleStart: start, titleEnd: end };
    return;
  }
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return;
  const offsets = getBodySelectionOffsets(editorCtx.bodyEl, sel.getRangeAt(0));
  if (!offsets) return;
  history.current = { ...history.current, active: 'body', bodyStart: offsets.start, bodyEnd: offsets.end };
}

function sealEditorHistory() {
  if (!editorCtx || !editorCtx.history) return;
  editorCtx.history.groupKind = 'none';
  editorCtx.history.lastAt = 0;
}

function recordEditorHistory(typing) {
  const history = editorCtx && editorCtx.history;
  if (!history || history.applying) return;
  const snapshot = captureEditorSnapshot(true);
  const same = snapshot.title === history.current.title
    && snapshot.html === history.current.html;
  if (same) {
    history.current = {
      ...history.current,
      active: snapshot.active,
      titleStart: snapshot.titleStart,
      titleEnd: snapshot.titleEnd,
      bodyStart: snapshot.bodyStart,
      bodyEnd: snapshot.bodyEnd,
    };
    if (!typing) {
      history.groupKind = 'action';
      history.lastAt = 0;
    }
    updateEditorHistoryButtons();
    return;
  }
  const timestamp = now();
  if (typing && history.groupKind === 'typing' && history.lastAt
      && timestamp - history.lastAt <= EDITOR_HISTORY_COALESCE_MS) {
    history.current = snapshot;
    history.lastAt = timestamp;
  } else {
    history.undo.push(history.current);
    trimEditorHistoryStack(history.undo, snapshot);
    history.current = snapshot;
    history.groupKind = typing ? 'typing' : 'action';
    history.lastAt = typing ? timestamp : 0;
  }
  history.redo = [];
  updateEditorHistoryButtons();
}

function applyEditorHistorySnapshot(snapshot) {
  if (!editorCtx || !editorCtx.history) return;
  const history = editorCtx.history;
  const titleEl = editorCtx.titleEl;
  const bodyEl = editorCtx.bodyEl;
  const active = snapshot.active || editorCtx.lastField || 'body';
  history.applying = true;
  titleEl.value = snapshot.title;
  bodyEl.innerHTML = snapshot.html;
  autoGrowTitle(titleEl);
  updateBodyEmptyState(bodyEl);
  editorCtx.lastField = active;
  syncEditorNote(editorCtx.note, true);
  if (editorCtx.dateEl) editorCtx.dateEl.textContent = formatEditorDate(editorCtx.note.updatedAt);
  scheduleEditorSave();
  if (active === 'title') {
    titleEl.focus();
    const max = titleEl.value.length;
    const start = Math.min(max, Math.max(0, Number(snapshot.titleStart) || 0));
    const end = Math.min(max, Math.max(start, Number(snapshot.titleEnd) || start));
    try { titleEl.setSelectionRange(start, end); } catch (e) { /* noop */ }
  } else {
    bodyEl.focus();
    if (snapshot.bodyStart == null) {
      placeCaretAtEnd(bodyEl);
    } else {
      try {
        setBodySelectionFromTextOffsets(bodyEl, snapshot.bodyStart, snapshot.bodyEnd);
      } catch (e) {
        placeCaretAtEnd(bodyEl);
      }
    }
  }
  history.applying = false;
  updateEditorHistoryButtons();
}

function undoEditor() {
  const history = editorCtx && editorCtx.history;
  if (!history || !history.undo.length) return;
  const previous = history.undo.pop();
  history.redo.push(history.current);
  trimEditorHistoryStack(history.redo, previous);
  history.current = previous;
  history.groupKind = 'none';
  history.lastAt = 0;
  applyEditorHistorySnapshot(previous);
}

function redoEditor() {
  const history = editorCtx && editorCtx.history;
  if (!history || !history.redo.length) return;
  const next = history.redo.pop();
  history.undo.push(history.current);
  trimEditorHistoryStack(history.undo, next);
  history.current = next;
  history.groupKind = 'none';
  history.lastAt = 0;
  applyEditorHistorySnapshot(next);
}

function scheduleEditorSave() {
  if (!editorCtx) return;
  if (editorCtx.saveTimer) clearTimeout(editorCtx.saveTimer);
  editorCtx.saveTimer = setTimeout(() => {
    if (!editorCtx) return;
    editorCtx.saveTimer = null;
    queueNoteSave(editorCtx.note).catch(() => showToast('保存失败，请检查存储空间'));
  }, 320);
}

function flushEditorNow() {
  if (!editorCtx) return;
  if (editorCtx.saveTimer) {
    clearTimeout(editorCtx.saveTimer);
    editorCtx.saveTimer = null;
  }
  if (!editorCtx.readonly) {
    syncEditorNote(editorCtx.note, true);
    queueNoteSave(editorCtx.note).catch(() => { /* handled later */ });
  }
}

function updateBodyEmptyState(body) {
  if (!body) return;
  body.classList.toggle('is-empty', isBodyEmptyHtml(body.innerHTML));
}

function rememberBodySelection() {
  if (!editorCtx) return;
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return;
  const range = sel.getRangeAt(0);
  if (editorCtx.bodyEl.contains(range.startContainer) && editorCtx.bodyEl.contains(range.endContainer)) {
    savedBodyRange = range.cloneRange();
  }
}

function restoreBodySelection() {
  if (!editorCtx) return;
  const body = editorCtx.bodyEl;
  body.focus();
  const sel = window.getSelection();
  if (savedBodyRange && body.contains(savedBodyRange.startContainer) && body.contains(savedBodyRange.endContainer)) {
    sel.removeAllRanges();
    sel.addRange(savedBodyRange.cloneRange());
  } else {
    placeCaretAtEnd(body);
  }
}

function placeCaretAtEnd(el) {
  if (!el) return;
  el.focus();
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
  savedBodyRange = range.cloneRange();
}

function placeCaretAtStart(el) {
  if (!el) return;
  el.focus();
  const range = document.createRange();
  if (el.firstChild) range.setStart(el.firstChild, 0);
  else range.setStart(el, 0);
  range.collapse(true);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
  savedBodyRange = range.cloneRange();
}

function placeCaretAtStartOfElement(el) {
  if (!el) return;
  el.focus();
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(true);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
  savedBodyRange = range.cloneRange();
}

function currentTopLevelBlock() {
  if (!editorCtx) return null;
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return null;
  return closestTopLevelBlock(sel.getRangeAt(0).startContainer, editorCtx.bodyEl);
}

function closestTopLevelBlock(node, root) {
  if (!node || !root) return null;
  let el = node.nodeType === 3 ? node.parentElement : node;
  if (!el) return null;
  while (el && el.parentElement && el.parentElement !== root) el = el.parentElement;
  return el && el.parentElement === root ? el : null;
}

function currentCheckItem() {
  if (!editorCtx) return null;
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return null;
  let el = sel.getRangeAt(0).startContainer;
  el = el.nodeType === 3 ? el.parentElement : el;
  if (!el) return null;
  const item = el.closest ? el.closest('.check-item') : null;
  return item && editorCtx.bodyEl.contains(item) ? item : null;
}

function isCaretAtStartOfCheckText(item) {
  const textEl = item.querySelector('.check-text');
  if (!textEl) return false;
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return false;
  const range = sel.getRangeAt(0);
  if (!range.collapsed) return false;
  const probe = document.createRange();
  probe.selectNodeContents(textEl);
  probe.setEnd(range.startContainer, range.startOffset);
  return probe.toString().length === 0;
}

function closestFromSelection(selector) {
  if (!editorCtx) return null;
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return null;
  let el = sel.getRangeAt(0).startContainer;
  el = el.nodeType === 3 ? el.parentElement : el;
  if (!el || !el.closest) return null;
  const found = el.closest(selector);
  return found && editorCtx.bodyEl.contains(found) ? found : null;
}

/* ---------- checklists ---------- */

function isCheckItemEmpty(item) {
  const textEl = item.querySelector('.check-text');
  return !textEl || !textEl.textContent.trim();
}

function createCheckItem(innerHtml) {
  const item = document.createElement('div');
  item.className = 'check-item';
  item.setAttribute('data-checked', 'false');
  const box = document.createElement('span');
  box.className = 'checkbox';
  box.setAttribute('contenteditable', 'false');
  const text = document.createElement('span');
  text.className = 'check-text';
  text.innerHTML = innerHtml && innerHtml.trim() ? innerHtml : '<br>';
  item.appendChild(box);
  item.appendChild(text);
  return item;
}

function toggleChecklist(note) {
  if (!editorCtx || editorCtx.readonly) return;
  restoreBodySelection();
  const body = editorCtx.bodyEl;

  let blocks = selectedTopLevelBlocks(body);
  if (!blocks.length) {
    const last = body.lastElementChild;
    if (last && last.classList && last.classList.contains('check-item')) {
      blocks = [last];
    } else {
      const item = createCheckItem('');
      if (last) last.after(item);
      else body.appendChild(item);
      placeCaretAtStartOfElement(item.querySelector('.check-text'));
      editorChanged(note);
      return;
    }
  }

  const candidateBlocks = blocks.filter((block) => {
    if (!block || block.nodeType !== 1) return false;
    if (block.classList.contains('table-container')) return false;
    if (block.querySelector('img') || block.matches('img')) return false;
    return true;
  });
  if (!candidateBlocks.length) return;

  const allCheck = candidateBlocks.every((block) => block.classList.contains('check-item'));
  let focusTarget = null;

  candidateBlocks.forEach((block) => {
    if (allCheck) {
      if (!block.classList.contains('check-item')) return;
      const text = block.querySelector('.check-text');
      const div = document.createElement('div');
      div.innerHTML = (text && text.innerHTML) || '<br>';
      block.replaceWith(div);
      if (!focusTarget) focusTarget = div;
    } else {
      if (block.classList.contains('check-item')) {
        if (!focusTarget) focusTarget = block;
        return;
      }
      const inner = (block.tagName === 'UL' || block.tagName === 'OL')
        ? esc(block.textContent.trim())
        : block.innerHTML;
      const item = createCheckItem(inner);
      block.replaceWith(item);
      if (!focusTarget) focusTarget = item;
    }
  });

  if (focusTarget) {
    if (focusTarget.classList.contains('check-item')) {
      placeCaretAtEnd(focusTarget.querySelector('.check-text') || focusTarget);
    } else {
      placeCaretAtEnd(focusTarget);
    }
  }
  editorChanged(note);
}

function ensureBlockAtSelection(body) {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return;
  const range = sel.getRangeAt(0);
  if (range.startContainer.nodeType === 3 && range.startContainer.parentNode === body) {
    const textNode = range.startContainer;
    const start = range.startOffset;
    const end = range.endOffset;
    const div = document.createElement('div');
    const text = textNode.nodeValue || '';
    if (text.includes('\n')) {
      text.split('\n').forEach((line, index) => {
        if (index) div.appendChild(document.createElement('br'));
        div.appendChild(document.createTextNode(line));
      });
    } else {
      div.textContent = text;
    }
    body.replaceChild(div, textNode);
    const newRange = document.createRange();
    if (div.firstChild) {
      const length = div.firstChild.nodeType === 3 ? div.firstChild.nodeValue.length : 0;
      newRange.setStart(div.firstChild, Math.min(start, length));
      newRange.setEnd(div.firstChild, Math.min(end, length));
    } else {
      newRange.setStart(div, 0);
      newRange.collapse(true);
    }
    sel.removeAllRanges();
    sel.addRange(newRange);
  }
}

function selectedTopLevelBlocks(body) {
  if (!body) return [];
  ensureBlockAtSelection(body);
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return [];
  const range = sel.getRangeAt(0);
  if (range.collapsed) {
    const block = closestTopLevelBlock(range.startContainer, body);
    return block ? [block] : [];
  }
  return Array.from(body.children).filter((child) => {
    try { return range.intersectsNode(child); } catch (e) { return false; }
  });
}

function handleChecklistEnter(item, note) {
  if (!editorCtx) return;
  const body = editorCtx.bodyEl;
  let sel = window.getSelection();
  if (!sel || !sel.rangeCount) return;
  let range = sel.getRangeAt(0);
  if (!range.collapsed) {
    range.deleteContents();
    range = sel.getRangeAt(0);
  }

  if (isCheckItemEmpty(item)) {
    const div = document.createElement('div');
    div.innerHTML = '<br>';
    item.replaceWith(div);
    placeCaretAtEnd(div);
    editorChanged(note);
    return;
  }

  const textEl = item.querySelector('.check-text');
  if (!textEl) return;
  if (!textEl.contains(range.startContainer)) {
    const endRange = document.createRange();
    endRange.selectNodeContents(textEl);
    endRange.collapse(false);
    sel.removeAllRanges();
    sel.addRange(endRange);
    range = sel.getRangeAt(0);
  }

  const afterRange = document.createRange();
  afterRange.setStart(range.startContainer, range.startOffset);
  afterRange.setEnd(textEl, textEl.childNodes.length);
  const afterFrag = afterRange.extractContents();

  const newItem = createCheckItem('');
  const newText = newItem.querySelector('.check-text');
  newText.innerHTML = '';
  newText.appendChild(afterFrag);
  if (!newText.firstChild) newText.innerHTML = '<br>';
  item.after(newItem);

  const caret = document.createRange();
  if (newText.firstChild) {
    caret.setStart(newText.firstChild, 0);
  } else {
    caret.setStart(newText, 0);
  }
  caret.collapse(true);
  sel.removeAllRanges();
  sel.addRange(caret);
  savedBodyRange = caret.cloneRange();
  editorChanged(note);
}

/* ---------- tables ---------- */

function createTableElement(rows = 2, cols = 2) {
  const container = document.createElement('div');
  container.className = 'table-container';
  const table = document.createElement('table');
  for (let r = 0; r < rows; r += 1) {
    const tr = document.createElement('tr');
    for (let c = 0; c < cols; c += 1) {
      const td = document.createElement('td');
      td.innerHTML = '<br>';
      tr.appendChild(td);
    }
    table.appendChild(tr);
  }
  container.appendChild(table);
  return container;
}

function insertTableAtSelection(note) {
  if (!editorCtx || editorCtx.readonly) return;
  restoreBodySelection();
  const body = editorCtx.bodyEl;
  const block = currentTopLevelBlock();
  const container = createTableElement(2, 2);
  if (block && block.parentNode === body) {
    block.after(container);
  } else {
    body.appendChild(container);
  }
  const trailing = document.createElement('div');
  trailing.innerHTML = '<br>';
  container.after(trailing);
  const firstCell = container.querySelector('td');
  if (firstCell) placeCaretAtStartOfElement(firstCell);
  editorChanged(note);
}

function moveTableFocus(cell, backwards, note) {
  if (!editorCtx) return;
  const table = cell.closest('table');
  if (!table) return;
  let cells = Array.from(table.querySelectorAll('td,th'));
  let index = cells.indexOf(cell);
  index += backwards ? -1 : 1;
  if (index < 0) return;
  if (index >= cells.length) {
    const lastRow = table.rows[table.rows.length - 1];
    const cols = lastRow ? lastRow.cells.length : 2;
    const tr = document.createElement('tr');
    for (let i = 0; i < cols; i += 1) {
      const td = document.createElement('td');
      td.innerHTML = '<br>';
      tr.appendChild(td);
    }
    table.appendChild(tr);
    cells = Array.from(table.querySelectorAll('td,th'));
    index = cells.indexOf(cell) + 1;
    editorChanged(note);
  }
  const target = cells[index];
  if (target) placeCaretAtStartOfElement(target);
}

/* ---------- formatting ---------- */

function toggleFormatPanel() {
  if (state.formatOpen) closeFormatPanel();
  else openFormatPanel();
}

function openFormatPanel() {
  if (!editorCtx || editorCtx.readonly) return;
  const panel = $('#format-panel');
  if (!panel) return;
  rememberBodySelection();
  panel.hidden = false;
  state.formatOpen = true;
  const aa = $('[data-tool="aa"]');
  if (aa) aa.classList.add('active');

  const block = currentTopLevelBlock();
  let activeStyle = 'p';
  if (block) {
    if (block.tagName === 'H1') activeStyle = 'h1';
    else if (block.tagName === 'H2') activeStyle = 'h2';
    else if (block.tagName === 'PRE') activeStyle = 'pre';
  }
  $$('.fmt-style', panel).forEach((button) => {
    button.classList.toggle('active', button.dataset.style === activeStyle);
  });
}

function closeFormatPanel() {
  const panel = $('#format-panel');
  if (panel) panel.hidden = true;
  state.formatOpen = false;
  const aa = $('[data-tool="aa"]');
  if (aa) aa.classList.remove('active');
}

function closeFormatPanelIfAny() {
  if (state.formatOpen) closeFormatPanel();
}

function applyStyle(style, note) {
  if (!editorCtx) return;
  restoreBodySelection();
  const block = currentTopLevelBlock();
  if (block && block.classList.contains('check-item')) {
    closeFormatPanel();
    return;
  }
  sealEditorHistory();
  try {
    const tag = style === 'p' ? 'P' : style.toUpperCase();
    document.execCommand('formatBlock', false, tag);
  } catch (e) { /* noop */ }
  closeFormatPanel();
  editorChanged(note);
}

function applyInlineCommand(command, note) {
  if (!editorCtx) return;
  restoreBodySelection();
  sealEditorHistory();
  try { document.execCommand(command, false, null); } catch (e) { /* noop */ }
  closeFormatPanel();
  editorChanged(note);
}

/* ---------- images ---------- */

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('read failed'));
    reader.readAsDataURL(file);
  });
}

async function compressImage(file) {
  if (file.type === 'image/gif') {
    return readFileAsDataUrl(file);
  }
  const original = await readFileAsDataUrl(file);
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('无法读取图片'));
      img.src = objectUrl;
    });
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(image.naturalWidth || image.width, image.naturalHeight || image.height));
    const width = Math.max(1, Math.round((image.naturalWidth || image.width) * scale));
    const height = Math.max(1, Math.round((image.naturalHeight || image.height) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0, width, height);
    let dataUrl = canvas.toDataURL('image/webp', 0.82);
    if (!dataUrl || dataUrl === 'data:,') {
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    }
    if (!dataUrl || dataUrl === 'data:,') return original;
    return dataUrl.length < original.length ? dataUrl : original;
  } catch (e) {
    return original;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function handleImageFiles(files) {
  if (!editorCtx || editorCtx.readonly) return;
  const noteId = editorCtx.noteId;
  for (const file of files) {
    if (!file || !file.type || !file.type.startsWith('image/')) continue;
    try {
      const dataUrl = await compressImage(file);
      if (!editorCtx || editorCtx.noteId !== noteId) return;
      insertImageDataUrl(dataUrl, noteId);
    } catch (e) {
      showToast('这张图片无法添加');
    }
  }
}

function insertImageDataUrl(dataUrl, noteId, options = {}) {
  if (!editorCtx || editorCtx.noteId !== noteId || editorCtx.readonly) return;
  restoreBodySelection();
  const body = editorCtx.bodyEl;
  const sel = window.getSelection();
  if (sel && sel.rangeCount) {
    const range = sel.getRangeAt(0);
    if (!range.collapsed) range.deleteContents();
  }
  const block = currentTopLevelBlock();
  const image = document.createElement('img');
  image.src = dataUrl;
  image.alt = '图片';
  if (options.drawing) image.classList.add('drawing');
  const imageBlock = document.createElement('div');
  imageBlock.className = 'image-block';
  imageBlock.appendChild(image);

  if (block && block.parentNode === body) {
    block.after(imageBlock);
  } else {
    body.appendChild(imageBlock);
  }
  const trailing = document.createElement('div');
  trailing.innerHTML = '<br>';
  imageBlock.after(trailing);
  placeCaretAtStartOfElement(trailing);
  editorChanged(editorCtx.note);
}

/* ============================================================
   Toast / modal primitives
   ============================================================ */

function clearToast() {
  const root = $('#toast-root');
  if (root) root.innerHTML = '';
  if (showToast.timer) {
    clearTimeout(showToast.timer);
    showToast.timer = null;
  }
}

function showToast(message, duration = 2000) {
  const root = $('#toast-root');
  if (!root) return;
  root.innerHTML = `<div class="toast">${esc(message)}</div>`;
  const el = root.firstElementChild;
  if (!el) return;
  if (showToast.timer) clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    el.classList.add('hide');
    setTimeout(() => { if (el.parentNode) el.remove(); }, 220);
  }, duration);
}

function closeTopModal() {
  const root = $('#modal-root');
  if (!root) return false;
  const modals = root.querySelectorAll('.modal');
  if (!modals.length) return false;
  modals[modals.length - 1].remove();
  return true;
}

function closeAllModals() {
  const root = $('#modal-root');
  if (root) root.innerHTML = '';
}

function showDialog(options) {
  clearToast();
  const {
    title,
    message = '',
    input = false,
    password = false,
    placeholder = '',
    value = '',
    confirmText = '好',
    cancelText = '取消',
    danger = false,
    validate = null,
    onConfirm = null,
  } = options;

  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.innerHTML = `<div class="alert" role="alertdialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="alert-content">
      <h3 class="alert-title">${esc(title)}</h3>
      ${message ? `<p class="alert-message">${esc(message)}</p>` : ''}
      ${input ? `<input class="alert-input" type="${password ? 'password' : 'text'}" placeholder="${esc(placeholder)}" value="${esc(value)}" autocomplete="${password ? 'new-password' : 'off'}" autocapitalize="off" autocorrect="off" spellcheck="false">` : ''}
    </div>
    <div class="alert-buttons">
      ${cancelText ? `<button class="alert-btn" data-dialog-cancel="1">${esc(cancelText)}</button>` : ''}
      <button class="alert-btn strong ${danger ? 'danger' : ''}" data-dialog-confirm="1">${esc(confirmText)}</button>
    </div>
  </div>`;

  const inputEl = input ? $('.alert-input', modal) : null;
  const close = () => modal.remove();
  const cancelBtn = $('[data-dialog-cancel]', modal);
  if (cancelBtn) cancelBtn.addEventListener('click', close);
  const confirmBtn = $('[data-dialog-confirm]', modal);

  const confirm = () => {
    if (inputEl) {
      const text = inputEl.value.trim();
      if (validate) {
        const error = validate(text);
        if (error) {
          showToast(error);
          inputEl.focus();
          return;
        }
      }
      const val = text;
      close();
      if (onConfirm) onConfirm(val);
    } else {
      close();
      if (onConfirm) onConfirm();
    }
  };

  confirmBtn.addEventListener('click', confirm);
  if (inputEl) {
    inputEl.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault();
        confirm();
      }
    });
    setTimeout(() => {
      inputEl.focus();
      inputEl.select();
    }, 60);
  }

  $('#modal-root').appendChild(modal);
  return modal;
}

function showPrompt(options) {
  return showDialog({ ...options, input: true });
}

function showConfirm(options) {
  return showDialog({ ...options, input: false, cancelText: options.cancelText || '取消' });
}

function showActionSheet(options) {
  clearToast();
  const { title = '', message = '', buttons = [], cancelText = '取消' } = options;
  if (!buttons.length) return null;
  const modal = document.createElement('div');
  modal.className = 'modal sheet-modal';
  modal.innerHTML = `<div class="action-sheet" role="dialog" aria-modal="true">
    <div class="action-sheet-card">
      ${(title || message) ? `<div class="action-sheet-head">
        ${title ? `<strong>${esc(title)}</strong>` : ''}
        ${message ? `<p>${esc(message)}</p>` : ''}
      </div>` : ''}
      ${buttons.map((button, index) => `<button class="action-sheet-btn ${button.danger ? 'danger' : ''}" data-sheet-index="${index}">
        <span>${esc(button.label)}</span>
        ${button.selected ? icon('check-bold', 'radio-check') : ''}
      </button>`).join('')}
    </div>
    <div class="action-sheet-card">
      <button class="action-sheet-btn cancel" data-sheet-cancel="1">${esc(cancelText)}</button>
    </div>
  </div>`;

  const close = () => modal.remove();
  modal.addEventListener('click', (event) => {
    if (event.target === modal) close();
  });
  buttons.forEach((button, index) => {
    const el = modal.querySelector(`[data-sheet-index="${index}"]`);
    if (!el) return;
    el.addEventListener('click', () => {
      close();
      if (typeof button.action === 'function') button.action();
    });
  });
  const cancel = modal.querySelector('[data-sheet-cancel]');
  if (cancel) cancel.addEventListener('click', close);

  $('#modal-root').appendChild(modal);
  return modal;
}

/* ============================================================
   Sort / folder picker / settings / backup
   ============================================================ */

const SORT_LABELS = {
  modified: '修改日期',
  created: '创建日期',
  title: '标题',
};

function showFolderSortSheet() {
  showActionSheet({
    title: '文件夹排序',
    buttons: [
      { label: '按创建时间', selected: state.settings.folderSort === 'created', action: async () => {
        await saveSetting('folderSort', 'created');
        refreshCurrentScreen({ keepScroll: true });
      } },
      { label: '按名称', selected: state.settings.folderSort === 'name', action: async () => {
        await saveSetting('folderSort', 'name');
        refreshCurrentScreen({ keepScroll: true });
      } },
    ],
  });
}

function showSortSheet(onChange) {
  const options = [
    ['modified', '修改日期'],
    ['created', '创建日期'],
    ['title', '标题'],
  ];
  showActionSheet({
    title: '排序方式',
    buttons: options.map(([value, label]) => ({
      label,
      selected: state.settings.sortBy === value,
      action: async () => {
        if (state.settings.sortBy === value) return;
        await saveSetting('sortBy', value);
        if (typeof onChange === 'function') onChange(value);
        else refreshCurrentScreen({ keepScroll: true });
      },
    })),
  });
}

function showFolderPicker(currentFolderId, onPick) {
  clearToast();
  if (!state.folders.length) {
    showToast('还没有文件夹');
    return;
  }
  const folders = flattenFolderTree();
  const modal = document.createElement('div');
  modal.className = 'modal sheet-modal';
  modal.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="移动到文件夹">
    <div class="sheet-header">
      <h2>移动到</h2>
      <button class="sheet-done" data-picker-close="1">取消</button>
    </div>
    <div class="sheet-body">
      <div class="settings-group">
        ${folders.map(({ folder, depth }) => `<button class="folder-picker-row" data-pick-folder="${esc(folder.id)}" style="padding-left:${16 + depth * 18}px">
          <span class="picker-name">${folderGlyph('folder')}<span>${esc(folder.name)}</span></span>
          ${folder.id === currentFolderId ? icon('check', 'check') : ''}
        </button>`).join('')}
      </div>
      <div class="about-text">选择一个文件夹，这条备忘录会被移动过去。</div>
    </div>
  </div>`;

  const close = () => modal.remove();
  modal.addEventListener('click', (event) => {
    if (event.target === modal) close();
  });
  const closeBtn = modal.querySelector('[data-picker-close]');
  if (closeBtn) closeBtn.addEventListener('click', close);
  modal.querySelectorAll('[data-pick-folder]').forEach((button) => {
    button.addEventListener('click', () => {
      const folderId = button.dataset.pickFolder;
      close();
      if (typeof onPick === 'function') onPick(folderId);
    });
  });
  $('#modal-root').appendChild(modal);
}

function showSettings() {
  clearToast();
  settingsDirty = false;
  const theme = state.settings.theme;
  const modal = document.createElement('div');
  modal.className = 'modal sheet-modal';
  modal.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="设置">
    <div class="sheet-header">
      <h2>设置</h2>
      <button class="sheet-done" data-settings-close="1">完成</button>
    </div>
    <div class="sheet-body">
      <div class="settings-section-label">外观</div>
      <div class="settings-group">
        <div class="settings-row">
          <span class="settings-label">外观</span>
          <div class="segmented" role="group" aria-label="外观">
            <button data-theme-pref="system" class="${theme === 'system' ? 'active' : ''}">系统</button>
            <button data-theme-pref="light" class="${theme === 'light' ? 'active' : ''}">浅色</button>
            <button data-theme-pref="dark" class="${theme === 'dark' ? 'active' : ''}">深色</button>
          </div>
        </div>
      </div>

      <div class="settings-section-label">备忘录</div>
      <div class="settings-group">
        <button class="settings-row settings-row-button" id="settings-sort-row">
          <span class="settings-label">排序方式</span>
          <span class="settings-sub" id="settings-sort-value">${esc(SORT_LABELS[state.settings.sortBy] || '修改日期')}</span>
        </button>
        <div class="settings-row">
          <span class="settings-label">勾选后移到末尾</span>
          <button class="switch ${state.settings.moveChecked ? 'on' : ''}" id="settings-move-checked" role="switch" aria-checked="${state.settings.moveChecked ? 'true' : 'false'}" aria-label="勾选后移到末尾"></button>
        </div>
      </div>

      <div class="settings-section-label">数据</div>
      <div class="settings-group">
        <button class="settings-row settings-row-button" id="settings-export">
          <span class="settings-label">导出备份</span>
          ${icon('download', 'settings-arrow')}
        </button>
        <button class="settings-row settings-row-button" id="settings-import">
          <span class="settings-label">导入备份</span>
          ${icon('upload', 'settings-arrow')}
        </button>
        <div class="settings-row">
          <span class="settings-label">自动备份</span>
          <button class="switch ${state.settings.autoBackup ? 'on' : ''}" id="settings-auto-backup" role="switch" aria-checked="${state.settings.autoBackup ? 'true' : 'false'}" aria-label="自动备份"></button>
        </div>
      </div>
      <div class="settings-hint">每天首次打开应用时自动备份到下载目录，保留最近 5 份。备份包含隐私密文，关键词不会写入。</div>

      <div class="about-box">
        <div class="about-title">备忘录 - 本地版 ${APP_VERSION}</div>
        <p class="about-privacy">所有数据只保存在本机，不会上传到任何地方。</p>
        <p class="about-free">本软件无广告、无内购、无任何收费。</p>
        <p class="about-reason">制作原因很简单：市面上的同类应用广告太多，<br>不然就要收费，于是干脆自己做一个。</p>
        <div class="about-author">作者：小北（zl）</div>
        <div class="about-feedback">有 Bug 或好建议，欢迎联系作者。</div>
      </div>
    </div>
  </div>`;

  const closeSettings = () => {
    modal.remove();
    if (settingsDirty && state.route.name !== 'note') {
      refreshCurrentScreen({ keepScroll: true });
    }
    settingsDirty = false;
  };

  modal.addEventListener('click', (event) => {
    if (event.target === modal) closeSettings();
  });
  modal.querySelector('[data-settings-close]').addEventListener('click', closeSettings);

  modal.querySelectorAll('[data-theme-pref]').forEach((button) => {
    button.addEventListener('click', async () => {
      const value = button.dataset.themePref;
      await saveSetting('theme', value);
      applyTheme();
      modal.querySelectorAll('[data-theme-pref]').forEach((item) => {
        item.classList.toggle('active', item === button);
      });
    });
  });

  const sortButton = $('#settings-sort-row', modal);
  if (sortButton) {
    sortButton.addEventListener('click', () => {
      showSortSheet((value) => {
        settingsDirty = true;
        const valueEl = $('#settings-sort-value', modal);
        if (valueEl) valueEl.textContent = SORT_LABELS[value] || '修改日期';
      });
    });
  }

  const moveSwitch = $('#settings-move-checked', modal);
  if (moveSwitch) {
    moveSwitch.addEventListener('click', async () => {
      const next = !state.settings.moveChecked;
      await saveSetting('moveChecked', next);
      moveSwitch.classList.toggle('on', next);
      moveSwitch.setAttribute('aria-checked', next ? 'true' : 'false');
    });
  }

  const autoBackupSwitch = $('#settings-auto-backup', modal);
  if (autoBackupSwitch) {
    autoBackupSwitch.addEventListener('click', async () => {
      const next = !state.settings.autoBackup;
      await saveSetting('autoBackup', next);
      autoBackupSwitch.classList.toggle('on', next);
      autoBackupSwitch.setAttribute('aria-checked', next ? 'true' : 'false');
      if (next) await autoBackupNow(true);
      else showToast('已关闭自动备份');
    });
  }

  const exportButton = $('#settings-export', modal);
  if (exportButton) exportButton.addEventListener('click', () => { exportBackup(); });
  const importButton = $('#settings-import', modal);
  if (importButton) importButton.addEventListener('click', () => { chooseBackupFile(); });

  $('#modal-root').appendChild(modal);
}

function externalNoteRowHtml(note) {
  const display = noteDisplay(note);
  return `<button class="external-note-row" data-external-id="${esc(note.id)}">
    <span class="external-note-main">
      <span class="external-note-title">${esc(display.title)}</span>
      <span class="external-note-snippet">${esc(display.snippet || '无正文')}</span>
    </span>
    <span class="external-note-side">
      <span class="external-note-date">${esc(formatListDate(note.updatedAt))}</span>
      <span class="external-note-folder">${esc(folderName(note.folderId))}</span>
    </span>
  </button>`;
}

function showExternalNotePicker() {
  if (!state.privateUnlocked || !state.privateKey) return;
  clearToast();
  const notes = sortNotes(activeNotes());
  const modal = document.createElement('div');
  modal.className = 'modal sheet-modal';
  modal.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="添加外部备忘录">
    <div class="sheet-header">
      <h2>添加外部备忘录</h2>
      <button class="sheet-done" data-external-close="1">取消</button>
    </div>
    <div class="sheet-body">
      <div class="settings-hint">点一条备忘录可以先预览内容。添加到隐私空间后，外面这条会被永久删除。</div>
      ${notes.length
        ? `<div class="settings-group external-note-list">${notes.map(externalNoteRowHtml).join('')}</div>`
        : emptyStateHtml('document', '没有外部备忘录', '普通文件夹里还没有可以添加的备忘录。')}
    </div>
  </div>`;
  const close = () => modal.remove();
  modal.addEventListener('click', (event) => { if (event.target === modal) close(); });
  const closeBtn = modal.querySelector('[data-external-close]');
  if (closeBtn) closeBtn.addEventListener('click', close);
  modal.querySelectorAll('[data-external-id]').forEach((row) => {
    row.addEventListener('click', () => {
      const note = state.notes.find((item) => item.id === row.dataset.externalId);
      if (note) showExternalNotePreview(note);
    });
  });
  $('#modal-root').appendChild(modal);
}

function showExternalNotePreview(note) {
  const display = noteDisplay(note);
  const modal = document.createElement('div');
  modal.className = 'modal sheet-modal';
  modal.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="预览外部备忘录">
    <div class="sheet-header">
      <h2>预览</h2>
      <button class="sheet-done" data-external-back="1">返回</button>
    </div>
    <div class="sheet-body">
      <div class="external-preview-meta">${esc(formatEditorDate(note.updatedAt))} · ${esc(folderName(note.folderId))}</div>
      <div class="external-preview-title">${esc(display.title)}</div>
      <div class="note-body external-preview-body">${note.html || ''}</div>
    </div>
    <div class="sheet-footer">
      <button class="primary-btn" id="external-add-button">添加并删除外部原件</button>
    </div>
  </div>`;
  const close = () => modal.remove();
  modal.addEventListener('click', (event) => { if (event.target === modal) close(); });
  const backBtn = modal.querySelector('[data-external-back]');
  if (backBtn) backBtn.addEventListener('click', close);
  const addBtn = modal.querySelector('#external-add-button');
  if (addBtn) {
    addBtn.addEventListener('click', async () => {
      addBtn.disabled = true;
      const ok = await addExternalNoteToPrivacy(note);
      if (!ok) addBtn.disabled = false;
    });
  }
  $('#modal-root').appendChild(modal);
}

async function addExternalNoteToPrivacy(source) {
  if (!state.privateUnlocked || !state.privateKey) return false;
  if (!state.notes.some((item) => item.id === source.id)) {
    closeAllModals();
    return false;
  }
  const copy = {
    id: uid(),
    private: true,
    folderId: null,
    title: source.title || '',
    html: source.html || '',
    createdAt: source.createdAt || now(),
    updatedAt: now(),
    deletedAt: null,
    pinned: !!source.pinned,
    tags: Array.isArray(source.tags) ? source.tags.slice() : [],
  };
  state.privateNotes.push(copy);
  try {
    await queueNoteSave(copy);
  } catch (e) {
    state.privateNotes = state.privateNotes.filter((item) => item.id !== copy.id);
    showToast('添加失败，外部备忘录未删除');
    return false;
  }
  state.notes = state.notes.filter((item) => item.id !== source.id);
  try {
    await deleteNoteRecord(source);
  } catch (e) {
    showToast('已加入隐私空间，但外部原件删除失败');
    closeAllModals();
    refreshCurrentScreen({ keepScroll: true });
    return false;
  }
  closeAllModals();
  refreshCurrentScreen({ keepScroll: true });
  showToast('已添加到隐私空间，外部原件已删除');
  return true;
}

function updatePrivacyStatusUi() {
  const status = document.getElementById('settings-privacy-status');
  if (status) status.textContent = state.settings.privacy ? '已开启' : '未开启';
  const label = document.getElementById('settings-privacy-label');
  if (label) label.textContent = state.settings.privacy ? '修改隐私关键词' : '设置隐私关键词';
}

function privacyKeywordError(value, checkingCurrent) {
  if (value.length < 4) return '关键词至少 4 个字符';
  if (!checkingCurrent && isPrivacySettingsPhrase(value)) return '不能使用这个词';
  return '';
}

function showPrivacySettings() {
  clearToast();
  const modal = document.createElement('div');
  modal.className = 'modal sheet-modal';
  modal.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="隐私空间设置">
    <div class="sheet-header">
      <h2>隐私空间设置</h2>
      <button class="sheet-done" data-private-sheet-close="1">完成</button>
    </div>
    <div class="sheet-body">
      <div class="settings-section-label">隐私关键词</div>
      <div class="settings-group">
        <button class="settings-row settings-row-button" id="privacy-settings-keyword">
          <span class="settings-label" id="settings-privacy-label">${state.settings.privacy ? '修改隐私关键词' : '设置隐私关键词'}</span>
          <span class="settings-sub" id="settings-privacy-status">${state.settings.privacy ? '已开启' : '未开启'}</span>
        </button>
      </div>
      <div class="settings-hint">${state.settings.privacy ? '在主页搜索框输入隐私关键词，出现「进入隐私空间」后点它或按搜索键即可进入。' : '设置关键词后，在主页搜索框输入它即可进入隐私空间。'}</div>
      <div class="about-text">隐私内容使用 AES-GCM 加密保存在本机。<br>离开、切到后台或重开应用后会自动上锁；锁屏后会直接退出应用。<br>请牢记关键词，忘记后无法找回。</div>
    </div>
  </div>`;
  const close = () => modal.remove();
  modal.addEventListener('click', (event) => { if (event.target === modal) close(); });
  modal.querySelector('[data-private-sheet-close]').addEventListener('click', close);
  const row = modal.querySelector('#privacy-settings-keyword');
  if (row) row.addEventListener('click', () => { configurePrivacyKeyword(); });
  $('#modal-root').appendChild(modal);
}

function openPrivacySettingsFromSearch() {
  state.searchQuery = '';
  clearPrivacyProbe();
  const input = $('#search-input');
  if (input) input.value = '';
  const results = $('#search-results');
  if (results) results.innerHTML = searchResultsHtml();
  showPrivacySettings();
}

function configurePrivacyKeyword() {
  if (!privacyCryptoAvailable()) {
    showToast('当前环境不支持本地加密');
    return;
  }
  const keywordMessage = '至少 4 个字符。请务必记住这个词；忘记后，隐私空间里的内容无法找回。';

  if (!state.settings.privacy) {
    showPrompt({
      title: '设置隐私空间关键词',
      message: keywordMessage,
      placeholder: '输入关键词',
      password: true,
      confirmText: '下一步',
      validate: (value) => privacyKeywordError(value, false),
      onConfirm: (first) => {
        showPrompt({
          title: '确认关键词',
          message: '再输入一次，确保没有输错。',
          placeholder: '再次输入关键词',
          password: true,
          confirmText: '开启',
          validate: (value) => (value !== first ? '两次输入的关键词不一致' : ''),
          onConfirm: async (second) => {
            try {
              const result = await createPrivacyConfig(second);
              await saveSetting('privacy', result.config);
              updatePrivacyStatusUi();
              showToast('隐私空间已开启');
            } catch (e) {
              showToast('开启隐私空间失败');
            }
          },
        });
      },
    });
    return;
  }

  showPrompt({
    title: '验证当前关键词',
    message: '修改关键词前，先输入当前关键词。',
    placeholder: '当前关键词',
    password: true,
    confirmText: '下一步',
    validate: (value) => privacyKeywordError(value, true),
    onConfirm: async (current) => {
      let opened = null;
      try {
        opened = await unlockPrivacyWithKeyword(current.trim(), state.settings.privacy, true);
      } catch (e) {
        opened = null;
      }
      if (!opened) {
        showToast('关键词不正确');
        return;
      }
      showPrompt({
        title: '设置新关键词',
        message: keywordMessage,
        placeholder: '输入新关键词',
        password: true,
        confirmText: '下一步',
        validate: (value) => privacyKeywordError(value, false),
        onConfirm: (first) => {
          showPrompt({
            title: '确认新关键词',
            message: '再输入一次，确保没有输错。',
            placeholder: '再次输入新关键词',
            password: true,
            confirmText: '更新',
            validate: (value) => (value !== first ? '两次输入的关键词不一致' : ''),
            onConfirm: async (second) => {
              try {
                const config = await wrapMasterKeyBytes(opened.raw, second);
                await saveSetting('privacy', config);
                updatePrivacyStatusUi();
                showToast('隐私关键词已更新');
              } catch (e) {
                showToast('修改关键词失败');
              }
            },
          });
        },
      });
    },
  });
}

function utf8ToBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function backupFilename() {
  const date = new Date();
  return '备忘录备份-' + date.getFullYear() + pad2(date.getMonth() + 1) + pad2(date.getDate()) + '-' + pad2(date.getHours()) + pad2(date.getMinutes()) + '.json';
}

async function buildBackupPayload() {
  let privateNotes = [];
  try { privateNotes = await dbGetAll('privateNotes'); } catch (e) { privateNotes = []; }
  return {
    app: 'apple-notes-clone',
    version: 1,
    exportedAt: new Date().toISOString(),
    folders: state.folders,
    notes: state.notes,
    privateNotes,
    settings: state.settings,
  };
}

function autoBackupFilename() {
  const date = new Date();
  return 'Memo自动备份-' + date.getFullYear() + pad2(date.getMonth() + 1) + pad2(date.getDate())
    + '-' + pad2(date.getHours()) + pad2(date.getMinutes()) + pad2(date.getSeconds()) + '.json';
}

async function autoBackupNow(showResult = false) {
  if (autoBackupRunning) return false;
  if (!window.AndroidNotes || typeof window.AndroidNotes.saveFile !== 'function') return false;
  if (!state.notes.length && !state.folders.length) return false;
  autoBackupRunning = true;
  try {
    const payload = await buildBackupPayload();
    const text = JSON.stringify(payload, null, 2);
    const ok = window.AndroidNotes.saveFile(autoBackupFilename(), 'application/json', utf8ToBase64(text));
    if (ok === false) {
      if (showResult) showToast('自动备份失败');
      return false;
    }
    try {
      if (typeof window.AndroidNotes.pruneAutoBackups === 'function') {
        window.AndroidNotes.pruneAutoBackups('Memo自动备份-', 5);
      }
    } catch (e) { /* noop */ }
    await saveSetting('lastAutoBackupAt', now());
    if (showResult) showToast('已自动备份到下载目录');
    return true;
  } catch (e) {
    if (showResult) showToast('自动备份失败');
    return false;
  } finally {
    autoBackupRunning = false;
  }
}

async function maybeAutoBackup() {
  if (!window.AndroidNotes || typeof window.AndroidNotes.saveFile !== 'function') return;
  if (state.settings.autoBackup === false) return;
  const interval = 24 * 60 * 60 * 1000;
  if (state.settings.lastAutoBackupAt && now() - state.settings.lastAutoBackupAt < interval) return;
  await autoBackupNow(false);
}

async function exportBackup() {
  const payload = await buildBackupPayload();
  const text = JSON.stringify(payload, null, 2);
  const filename = backupFilename();
  try {
    if (window.AndroidNotes && typeof window.AndroidNotes.saveFile === 'function') {
      const ok = window.AndroidNotes.saveFile(filename, 'application/json', utf8ToBase64(text));
      if (ok !== false) {
        showToast('备份已导出到下载文件夹');
        return;
      }
      throw new Error('native save failed');
    }
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
    showToast('备份已导出');
  } catch (e) {
    showToast('导出失败，请检查存储空间');
  }
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('read failed'));
    reader.readAsText(file);
  });
}

function chooseBackupFile() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.style.position = 'fixed';
  input.style.left = '-9999px';
  input.style.top = '-9999px';
  document.body.appendChild(input);
  input.addEventListener('change', async () => {
    const file = input.files && input.files[0];
    input.remove();
    if (!file) return;
    try {
      const text = await readFileAsText(file);
      const data = JSON.parse(text);
      if (!data || !Array.isArray(data.notes) || !Array.isArray(data.folders)) {
        throw new Error('invalid backup');
      }
      const privateCount = Array.isArray(data.privateNotes) ? data.privateNotes.length : 0;
      showConfirm({
        title: '导入备份？',
        message: '将用备份中的 ' + data.notes.length + ' 条备忘录、' + data.folders.length + ' 个文件夹'
          + (privateCount ? '和 ' + privateCount + ' 条隐私备忘录' : '')
          + '，替换当前所有数据。\n此操作无法撤销。',
        confirmText: '替换并导入',
        danger: true,
        onConfirm: () => importBackupData(data),
      });
    } catch (e) {
      showToast('备份文件无法读取或格式不正确');
    }
  });
  input.click();
}

async function importBackupData(data) {
  try {
    const dedupe = (items) => {
      const map = new Map();
      items.forEach((item) => { if (item && item.id) map.set(item.id, item); });
      return Array.from(map.values());
    };

    let notes = dedupe(data.notes.map(normalizeNote).filter(Boolean));
    let folders = dedupe(data.folders.map(normalizeFolder).filter(Boolean));
    notes.forEach((note) => {
      note.html = sanitizeHtml(note.html);
      note.tags = extractTags(note.title, note.html);
    });

    if (!folders.length && notes.length) {
      const folder = { id: uid(), name: '备忘录', parentId: null, createdAt: now() };
      folders.push(folder);
    }
    sanitizeFolderParents(folders);
    const fallbackFolder = folders[0] || null;
    if (fallbackFolder) {
      notes.forEach((note) => {
        if (!folders.some((folder) => folder.id === note.folderId)) note.folderId = fallbackFolder.id;
      });
    }

    const settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
    if (!['system', 'light', 'dark'].includes(settings.theme)) settings.theme = 'system';
    if (!['modified', 'created', 'title'].includes(settings.sortBy)) settings.sortBy = 'modified';
    if (!['created', 'name'].includes(settings.folderSort)) settings.folderSort = 'created';
    settings.privacy = normalizePrivacyConfig(settings.privacy);
    settings.autoBackup = settings.autoBackup !== false;
    settings.lastAutoBackupAt = Number(settings.lastAutoBackupAt) || 0;
    settings.initialized = true;

    const privateRecords = Array.isArray(data.privateNotes)
      ? data.privateNotes.filter((record) => record && typeof record.id === 'string'
          && typeof record.iv === 'string' && typeof record.data === 'string')
        .map((record) => ({ id: record.id, version: 1, iv: record.iv, data: record.data }))
      : [];
    if (!settings.lastFolderId || !folders.some((folder) => folder.id === settings.lastFolderId)) {
      settings.lastFolderId = fallbackFolder ? fallbackFolder.id : null;
    }

    await replaceAllData(notes, folders, settings, privateRecords);

    if (editorCtx && editorCtx.saveTimer) clearTimeout(editorCtx.saveTimer);
    editorCtx = null;
    savedBodyRange = null;
    state.notes = notes;
    state.folders = folders;
    state.settings = settings;
    state.route = { name: 'folders' };
    state.currentNoteId = null;
    state.editorParent = null;
    state.searchParent = null;
    state.searchQuery = '';
    state.focusSearch = false;
    state.pendingFocusTitle = false;
    state.scrollMemory = new Map();
    state.renderedRouteKey = null;
    state.nextDirection = null;
    clearNoteSelection();
    lockPrivacy();
    closeAllModals();
    await ensureWelcomeNoteContent();
    await ensureChangelogNote();
    applyTheme();
    try { history.replaceState({ ...(history.state || {}), step: state.historyStep }, '', '#/folders'); } catch (e) { /* noop */ }
    renderRoute();
    showToast('备份已导入');
  } catch (e) {
    showToast('导入失败');
  }
}

/* ============================================================
   Sharing / clipboard
   ============================================================ */

async function copyToClipboard(text) {
  try {
    if (window.AndroidNotes && typeof window.AndroidNotes.copy === 'function') {
      const ok = window.AndroidNotes.copy(text);
      if (ok !== false) {
        showToast('已复制');
        return;
      }
    }
  } catch (e) { /* fallback */ }

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      showToast('已复制');
      return;
    }
  } catch (e) { /* fallback */ }

  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    area.remove();
    showToast('已复制');
  } catch (e) {
    showToast('复制失败');
  }
}

async function shareText(text) {
  try {
    if (window.AndroidNotes && typeof window.AndroidNotes.share === 'function') {
      const ok = window.AndroidNotes.share(text);
      if (ok !== false) return;
    }
  } catch (e) { /* fallback */ }

  if (navigator.share) {
    try {
      await navigator.share({ title: '备忘录', text });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  await copyToClipboard(text);
  showToast('当前环境不支持系统分享，已复制文本');
}

async function shareNote(note) {
  await shareText(noteTextForShare(note));
}

/* ============================================================
   Drawing
   ============================================================ */

function openDrawingModal(noteId) {
  if (!editorCtx || editorCtx.readonly) return;
  clearToast();
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.innerHTML = `<div class="draw-sheet" role="dialog" aria-modal="true" aria-label="涂鸦">
    <div class="draw-header">
      <button id="draw-cancel">取消</button>
      <h2>涂鸦</h2>
      <button class="save" id="draw-save">完成</button>
    </div>
    <div class="draw-canvas-wrap"><canvas id="draw-canvas"></canvas></div>
    <div class="draw-tools">
      ${['#1c1c1e', '#007aff', '#ff3b30', '#34c759', '#ffffff'].map((color, index) => `<button class="draw-color ${index === 0 ? 'active' : ''}" data-draw-color="${color}" style="background:${color}" aria-label="${color === '#ffffff' ? '橡皮' : '颜色'}"></button>`).join('')}
      <button class="draw-tool-btn" id="draw-clear" aria-label="清空">${icon('trash-bin')}</button>
    </div>
  </div>`;
  $('#modal-root').appendChild(modal);
  modal.addEventListener('click', (event) => {
    if (event.target === modal) modal.remove();
  });

  const canvas = $('#draw-canvas', modal);
  const ctx = canvas.getContext('2d');
  const colors = $$('.draw-color', modal);
  let currentColor = '#1c1c1e';
  let logicalSize = 300;
  let drawing = false;
  let lastPoint = null;
  let dpr = 1;

  const setupCanvas = () => {
    const rect = canvas.getBoundingClientRect();
    logicalSize = Math.max(1, Math.min(rect.width, rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(logicalSize * dpr);
    canvas.height = Math.round(logicalSize * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, logicalSize, logicalSize);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };
  requestAnimationFrame(setupCanvas);

  const setColor = (color) => {
    currentColor = color;
    colors.forEach((button) => button.classList.toggle('active', button.dataset.drawColor === color));
  };
  colors.forEach((button) => {
    button.addEventListener('click', () => setColor(button.dataset.drawColor));
  });

  const pointFromEvent = (event) => {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const startDraw = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    drawing = true;
    lastPoint = pointFromEvent(event);
    try { canvas.setPointerCapture(event.pointerId); } catch (e) { /* noop */ }
    ctx.fillStyle = currentColor;
    const radius = currentColor === '#ffffff' ? 6 : 1.8;
    ctx.beginPath();
    ctx.arc(lastPoint.x, lastPoint.y, radius, 0, Math.PI * 2);
    ctx.fill();
  };

  const moveDraw = (event) => {
    if (!drawing) return;
    event.preventDefault();
    const point = pointFromEvent(event);
    if (!lastPoint) lastPoint = point;
    ctx.beginPath();
    ctx.moveTo(lastPoint.x, lastPoint.y);
    ctx.lineTo(point.x, point.y);
    ctx.strokeStyle = currentColor;
    ctx.lineWidth = currentColor === '#ffffff' ? 12 : 3.6;
    ctx.stroke();
    lastPoint = point;
  };

  const endDraw = (event) => {
    if (!drawing) return;
    drawing = false;
    lastPoint = null;
    if (event && event.pointerId != null) {
      try { canvas.releasePointerCapture(event.pointerId); } catch (e) { /* noop */ }
    }
  };

  canvas.addEventListener('pointerdown', startDraw);
  canvas.addEventListener('pointermove', moveDraw);
  canvas.addEventListener('pointerup', endDraw);
  canvas.addEventListener('pointercancel', endDraw);
  canvas.addEventListener('pointerleave', endDraw);

  const clearBtn = $('#draw-clear', modal);
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, logicalSize, logicalSize);
      ctx.restore();
    });
  }

  const cancelBtn = $('#draw-cancel', modal);
  if (cancelBtn) cancelBtn.addEventListener('click', () => modal.remove());
  const saveBtn = $('#draw-save', modal);
  if (saveBtn) {
    saveBtn.addEventListener('click', () => {
      let dataUrl = '';
      try { dataUrl = canvas.toDataURL('image/png'); } catch (e) { /* noop */ }
      modal.remove();
      if (dataUrl && editorCtx && editorCtx.noteId === noteId && !editorCtx.readonly) {
        insertImageDataUrl(dataUrl, noteId, { drawing: true });
      }
    });
  }
}

/* ============================================================
   Actions
   ============================================================ */

function openFolder(id) {
  if (id === 'all' || id === 'trash') {
    navigate(folderRouteHash(id));
    return;
  }
  const folder = findFolder(id);
  if (!folder) {
    showToast('文件夹不存在');
    return;
  }
  saveSetting('lastFolderId', id);
  navigate(folderRouteHash(id));
}

function openTag(tag) {
  navigate('#/tag/' + encodeURIComponent(tag));
}

function openNote(id) {
  const note = findNote(id);
  if (!note) {
    showToast('备忘录不存在');
    return;
  }
  const parent = { hash: currentRouteHash(), label: routeLabel(state.route) };
  state.editorParent = parent;
  state.pendingFocusTitle = false;
  closeFormatPanelIfAny();
  navigate('#/note/' + encodeURIComponent(id), { editorParent: parent });
}

function openSearch() {
  const parent = { hash: currentRouteHash(), label: routeLabel(state.route) };
  state.scrollMemory.delete('#/search');
  state.searchParent = parent;
  state.searchQuery = '';
  clearPrivacyProbe();
  state.focusSearch = true;
  navigate('#/search', { searchParent: parent });
}

function cancelSearch() {
  const parent = state.searchParent;
  state.searchQuery = '';
  state.searchParent = null;
  navigateBack(parent && parent.hash ? parent.hash : '#/folders');
}

async function createNewNote() {
  let folderId = null;
  if (state.route.name === 'folder' && state.route.id !== 'all' && state.route.id !== 'trash') {
    folderId = state.route.id;
  }
  if (!folderId || !findFolder(folderId)) folderId = defaultFolderId();
  if (!folderId) folderId = await ensureDefaultFolder();

  const note = {
    id: uid(),
    folderId,
    title: '',
    html: '',
    createdAt: now(),
    updatedAt: now(),
    deletedAt: null,
    pinned: false,
    tags: [],
  };
  state.notes.push(note);
  try { await dbPut('notes', note); } catch (e) { showToast('无法新建备忘录'); state.notes = state.notes.filter((item) => item.id !== note.id); return; }

  let parent;
  if (state.route.name === 'folders') {
    parent = { hash: folderRouteHash(folderId), label: folderName(folderId) };
  } else {
    parent = { hash: currentRouteHash(), label: routeLabel(state.route) };
  }
  state.editorParent = parent;
  state.pendingFocusTitle = true;
  await saveSetting('lastFolderId', folderId);
  navigate('#/note/' + encodeURIComponent(note.id), { editorParent: parent });
}

async function createPrivateNote() {
  if (!state.privateUnlocked || !state.privateKey) return;
  const note = {
    id: uid(),
    private: true,
    folderId: null,
    title: '',
    html: '',
    createdAt: now(),
    updatedAt: now(),
    deletedAt: null,
    pinned: false,
    tags: [],
  };
  state.privateNotes.push(note);
  try {
    await queueNoteSave(note);
  } catch (e) {
    state.privateNotes = state.privateNotes.filter((item) => item.id !== note.id);
    showToast('无法新建隐私备忘录');
    return;
  }
  const parent = { hash: '#/private', label: '隐私空间' };
  state.editorParent = parent;
  state.pendingFocusTitle = true;
  navigate('#/note/' + encodeURIComponent(note.id), { editorParent: parent });
}

function promptNewFolder(parentId = null) {
  const safeParentId = parentId && findFolder(parentId) ? parentId : null;
  showPrompt({
    title: safeParentId ? '新建子文件夹' : '新建文件夹',
    placeholder: '文件夹名称',
    confirmText: '存储',
    validate: (value) => {
      if (!value) return '请输入文件夹名称';
      if (state.folders.some((folder) => folder.name === value)) return '已有同名文件夹';
      return '';
    },
    onConfirm: async (value) => {
      const folder = { id: uid(), name: value, parentId: safeParentId, createdAt: now() };
      state.folders.push(folder);
      try { await dbPut('folders', folder); } catch (e) { showToast('新建失败'); return; }
      refreshCurrentScreen({ keepScroll: true });
    },
  });
}

function renameFolder(folderId) {
  const folder = findFolder(folderId);
  if (!folder) return;
  showPrompt({
    title: '重命名文件夹',
    value: folder.name,
    placeholder: '文件夹名称',
    confirmText: '存储',
    validate: (value) => {
      if (!value) return '请输入文件夹名称';
      if (state.folders.some((item) => item.id !== folderId && item.name === value)) return '已有同名文件夹';
      return '';
    },
    onConfirm: async (value) => {
      folder.name = value;
      try { await dbPut('folders', folder); } catch (e) { showToast('重命名失败'); return; }
      if (state.route.name === 'folder' && state.route.id === folderId) {
        refreshCurrentScreen({ keepScroll: true });
      } else {
        refreshCurrentScreen({ keepScroll: true });
      }
    },
  });
}

function deleteFolder(folderId) {
  const folder = findFolder(folderId);
  if (!folder) return;
  const ids = folderTreeIds(folderId);
  const childCount = Math.max(0, ids.size - 1);
  const notes = state.notes.filter((note) => ids.has(note.folderId) && !note.deletedAt);
  showConfirm({
    title: '删除文件夹？',
    message: (childCount ? '“' + folder.name + '”及其 ' + childCount + ' 个子文件夹' : '“' + folder.name + '”')
      + (notes.length ? '中的 ' + notes.length + ' 条备忘录会移到“最近删除”。' : '会被删除。'),
    confirmText: '删除',
    danger: true,
    onConfirm: async () => {
      for (const note of notes) {
        note.deletedAt = now();
        note.pinned = false;
        try { await dbPut('notes', note); } catch (e) { /* noop */ }
      }
      for (const id of ids) {
        try { await dbDelete('folders', id); } catch (e) { /* noop */ }
      }
      state.folders = state.folders.filter((item) => !ids.has(item.id));
      if (state.settings.lastFolderId && ids.has(state.settings.lastFolderId)) {
        await saveSetting('lastFolderId', null);
      }
      if (state.route.name === 'folder' && ids.has(state.route.id)) {
        navigateBack('#/folders');
      } else {
        refreshCurrentScreen({ keepScroll: true });
      }
      showToast('已删除文件夹');
    },
  });
}

function togglePinNote(noteId) {
  const note = findNote(noteId);
  if (!note) return;
  note.pinned = !note.pinned;
  queueNoteSave(note).catch(() => showToast('保存失败'));
  refreshCurrentScreen({ keepScroll: true });
  showToast(note.pinned ? '已置顶' : '已取消置顶');
}

function deleteNoteFromList(noteId) {
  const note = findNote(noteId);
  if (!note) return;
  if (note.private) {
    showConfirm({
      title: '永久删除？',
      message: '隐私空间中的备忘录不会进入最近删除，删除后无法恢复。',
      confirmText: '删除',
      danger: true,
      onConfirm: async () => {
        state.privateNotes = state.privateNotes.filter((item) => item.id !== noteId);
        try { await deleteNoteRecord(note); } catch (e) { /* noop */ }
        refreshCurrentScreen({ keepScroll: true });
        showToast('已永久删除');
      },
    });
    return;
  }
  note.deletedAt = now();
  note.pinned = false;
  queueNoteSave(note).catch(() => showToast('删除失败'));
  refreshCurrentScreen({ keepScroll: true });
  showToast('已移到最近删除');
}

async function restoreNoteFromList(noteId) {
  const note = findNote(noteId);
  if (!note) return;
  note.deletedAt = null;
  if (!note.folderId || !findFolder(note.folderId)) {
    note.folderId = await ensureDefaultFolder();
  }
  await dbPut('notes', note).catch(() => showToast('恢复失败'));
  refreshCurrentScreen({ keepScroll: true });
  showToast('已恢复');
}

function purgeNoteFromList(noteId) {
  const note = findNote(noteId);
  if (!note) return;
  showConfirm({
    title: '永久删除？',
    message: '这条备忘录会被彻底删除，此操作无法撤销。',
    confirmText: '删除',
    danger: true,
    onConfirm: async () => {
      state.notes = state.notes.filter((item) => item.id !== noteId);
      try { await dbDelete('notes', noteId); } catch (e) { /* noop */ }
      refreshCurrentScreen({ keepScroll: true });
      showToast('已永久删除');
    },
  });
}

function confirmEmptyTrash() {
  const deleted = deletedNotes();
  if (!deleted.length) {
    showToast('最近删除是空的');
    return;
  }
  showConfirm({
    title: '清空最近删除？',
    message: '将永久删除 ' + deleted.length + ' 条备忘录，此操作无法撤销。',
    confirmText: '清空',
    danger: true,
    onConfirm: async () => {
      const ids = deleted.map((note) => note.id);
      state.notes = state.notes.filter((note) => !note.deletedAt);
      for (const id of ids) {
        try { await dbDelete('notes', id); } catch (e) { /* noop */ }
      }
      refreshCurrentScreen({ keepScroll: true });
      showToast('已清空最近删除');
    },
  });
}

function currentSelectionNotes() {
  if (state.route.name === 'folder') {
    if (state.route.id === 'trash') return [];
    const view = folderView(state.route.id);
    return view ? view.notes.filter((note) => !note.deletedAt) : [];
  }
  if (state.route.name === 'tag') {
    return notesWithTag(state.route.tag).filter((note) => !note.deletedAt);
  }
  return [];
}

function selectedActionNotes() {
  const notes = currentSelectionNotes();
  return notes.filter((note) => state.selectedNoteIds.has(note.id));
}

function clearNoteSelection() {
  state.selectionMode = false;
  state.selectedNoteIds = new Set();
}

function beginNoteSelection() {
  const notes = currentSelectionNotes();
  if (!notes.length) {
    showToast('没有可选择的备忘录');
    return;
  }
  state.selectionMode = true;
  state.selectedNoteIds = new Set();
  refreshCurrentScreen();
}

function toggleNoteSelection(noteId) {
  if (!state.selectionMode) return;
  const selected = new Set(state.selectedNoteIds);
  if (selected.has(noteId)) selected.delete(noteId);
  else selected.add(noteId);
  state.selectedNoteIds = selected;
  refreshCurrentScreen({ keepScroll: true });
}

function toggleSelectAllNotes() {
  if (!state.selectionMode) return;
  const notes = currentSelectionNotes();
  const allSelected = notes.length > 0 && notes.every((note) => state.selectedNoteIds.has(note.id));
  state.selectedNoteIds = allSelected ? new Set() : new Set(notes.map((note) => note.id));
  refreshCurrentScreen({ keepScroll: true });
}

function cancelNoteSelection() {
  clearNoteSelection();
  refreshCurrentScreen({ keepScroll: true });
}

async function selectionPinNotes() {
  const notes = selectedActionNotes();
  if (!notes.length) return;
  const target = !notes.every((note) => note.pinned);
  notes.forEach((note) => { note.pinned = target; });
  try {
    await Promise.all(notes.map((note) => queueNoteSave(note)));
  } catch (e) {
    showToast('保存失败');
    return;
  }
  showToast(target ? '已置顶所选备忘录' : '已取消置顶');
  refreshCurrentScreen({ keepScroll: true });
}

function selectionMoveNotes() {
  const notes = selectedActionNotes();
  if (!notes.length) return;
  showFolderPicker(null, async (folderId) => {
    const targets = selectedActionNotes();
    targets.forEach((note) => { note.folderId = folderId; });
    try {
      await Promise.all(targets.map((note) => queueNoteSave(note)));
    } catch (e) {
      showToast('移动失败');
      return;
    }
    clearNoteSelection();
    refreshCurrentScreen({ keepScroll: true });
    showToast('已移动 ' + targets.length + ' 条备忘录');
  });
}

function selectionDeleteNotes() {
  const notes = selectedActionNotes();
  if (!notes.length) return;
  showConfirm({
    title: '删除 ' + notes.length + ' 条备忘录？',
    message: '所选备忘录会移到“最近删除”。',
    confirmText: '删除',
    danger: true,
    onConfirm: async () => {
      const targets = selectedActionNotes();
      targets.forEach((note) => {
        note.deletedAt = now();
        note.pinned = false;
      });
      try {
        await Promise.all(targets.map((note) => queueNoteSave(note)));
      } catch (e) {
        showToast('删除失败');
        return;
      }
      clearNoteSelection();
      refreshCurrentScreen({ keepScroll: true });
      showToast('已移到最近删除');
    },
  });
}

function openFoldersMenu() {
  showActionSheet({
    buttons: [
      { label: '新建文件夹', action: promptNewFolder },
      { label: '文件夹排序', action: showFolderSortSheet },
      { label: '设置', action: showSettings },
    ],
  });
}

function openListMenu() {
  const route = state.route;
  if (route.name === 'folder' && route.id === 'trash') {
    if (!deletedNotes().length) {
      showToast('最近删除是空的');
      return;
    }
    showActionSheet({
      buttons: [{ label: '清空最近删除', danger: true, action: confirmEmptyTrash }],
    });
    return;
  }
  const buttons = [{ label: '排序方式', action: () => showSortSheet() }];
  if (route.name === 'folder' && route.id !== 'all' && route.id !== 'trash') {
    buttons.push({ label: '新建子文件夹', action: () => promptNewFolder(route.id) });
    buttons.push({ label: '重命名文件夹', action: () => renameFolder(route.id) });
  }
  if (currentSelectionNotes().length) {
    buttons.push({ label: '选择备忘录', action: beginNoteSelection });
  }
  showActionSheet({ buttons });
}

function cleanupPrintDocument() {
  const doc = document.getElementById('print-document');
  if (doc) doc.remove();
  if (printCleanupTimer) {
    clearTimeout(printCleanupTimer);
    printCleanupTimer = null;
  }
}

function preparePrintDocument(note) {
  cleanupPrintDocument();
  const title = noteDisplay(note).title || '未命名';
  const date = formatEditorDate(note.updatedAt);
  const doc = document.createElement('div');
  doc.id = 'print-document';
  doc.innerHTML = `<div class="print-title">${esc(title)}</div>
    <div class="print-date">${esc(date)}</div>
    <div class="note-body print-body">${sanitizeHtml(note.html || '')}</div>`;
  document.body.appendChild(doc);
  return doc;
}

function exportNotePdf(note) {
  if (!note) return;
  preparePrintDocument(note);
  printCleanupTimer = setTimeout(cleanupPrintDocument, 300000);
  if (window.AndroidNotes && typeof window.AndroidNotes.printCurrentPage === 'function') {
    const ok = window.AndroidNotes.printCurrentPage(noteDisplay(note).title || '备忘录');
    if (ok === false) {
      cleanupPrintDocument();
      showToast('无法打开系统打印');
    }
    return;
  }
  setTimeout(() => {
    try { window.print(); } catch (e) { /* noop */ }
    cleanupPrintDocument();
  }, 80);
}

function openNoteMenu(note) {
  syncEditorNote(note, false);
  const buttons = [
    {
      label: note.pinned ? '取消置顶' : '置顶',
      action: async () => {
        note.pinned = !note.pinned;
        try { await queueNoteSave(note); } catch (e) { showToast('保存失败'); return; }
        showToast(note.pinned ? '已置顶' : '已取消置顶');
      },
    },
  ];
  if (!note.private) {
    buttons.push({
      label: '移动到…',
      action: () => {
        showFolderPicker(note.folderId, async (folderId) => {
          if (folderId === note.folderId) return;
          note.folderId = folderId;
          try { await queueNoteSave(note); } catch (e) { showToast('移动失败'); return; }
          showToast('已移到「' + folderName(folderId) + '」');
        });
      },
    });
  }
  buttons.push(
    { label: '复制文本', action: () => copyToClipboard(noteTextForShare(note)) },
    { label: '导出 PDF', action: () => exportNotePdf(note) },
    { label: '分享', action: () => shareNote(note) },
    { label: '删除', danger: true, action: () => confirmDeleteFromEditor(note) }
  );
  showActionSheet({
    title: noteDisplay(note).title,
    buttons,
  });
}

function confirmDeleteFromEditor(note) {
  if (note.private) {
    showConfirm({
      title: '永久删除？',
      message: '隐私空间中的备忘录不会进入最近删除，删除后无法恢复。',
      confirmText: '删除',
      danger: true,
      onConfirm: async () => {
        if (editorCtx && editorCtx.noteId === note.id) {
          if (editorCtx.saveTimer) {
            clearTimeout(editorCtx.saveTimer);
            editorCtx.saveTimer = null;
          }
        }
        state.privateNotes = state.privateNotes.filter((item) => item.id !== note.id);
        try { await deleteNoteRecord(note); } catch (e) { /* noop */ }
        showToast('已永久删除');
        navigateBack('#/private');
      },
    });
    return;
  }
  showConfirm({
    title: '删除备忘录？',
    message: '此备忘录会移到“最近删除”。',
    confirmText: '删除',
    danger: true,
    onConfirm: async () => {
      note.deletedAt = now();
      note.pinned = false;
      try { await queueNoteSave(note); } catch (e) { /* noop */ }
      const parent = state.editorParent || noteParentRoute(note);
      showToast('已移到最近删除');
      navigateBack(parent.hash || '#/folders');
    },
  });
}

async function restoreNoteFromEditor(note) {
  note.deletedAt = null;
  if (!note.folderId || !findFolder(note.folderId)) {
    note.folderId = await ensureDefaultFolder();
  }
  try { await dbPut('notes', note); } catch (e) { showToast('恢复失败'); return; }
  showToast('已恢复');
  navigate(folderRouteHash(note.folderId || 'all'), null, 'pop');
}

function purgeNoteFromEditor(note) {
  showConfirm({
    title: '永久删除？',
    message: '这条备忘录会被彻底删除，此操作无法撤销。',
    confirmText: '删除',
    danger: true,
    onConfirm: async () => {
      state.notes = state.notes.filter((item) => item.id !== note.id);
      try { await dbDelete('notes', note.id); } catch (e) { /* noop */ }
      showToast('已永久删除');
      navigateBack(folderRouteHash('trash'));
    },
  });
}

const ACTIONS = {
  'open-folder': (el) => openFolder(el.dataset.id),
  'open-tag': (el) => openTag(el.dataset.tag),
  'open-note': (el) => openNote(el.dataset.id),
  'back-folders': () => navigateBack('#/folders'),
  'folders-menu': () => openFoldersMenu(),
  'list-menu': () => openListMenu(),
  'new-folder': () => promptNewFolder(),
  'new-note': () => createNewNote(),
  'search-open': () => openSearch(),
  'search-cancel': () => cancelSearch(),
  'pin-note': (el) => togglePinNote(el.dataset.id),
  'delete-note': (el) => deleteNoteFromList(el.dataset.id),
  'restore-note': (el) => restoreNoteFromList(el.dataset.id),
  'purge-note': (el) => purgeNoteFromList(el.dataset.id),
  'rename-folder': (el) => renameFolder(el.dataset.id),
  'delete-folder': (el) => deleteFolder(el.dataset.id),
  'leave-private': () => leavePrivateSpace(),
  'new-private-note': () => createPrivateNote(),
  'import-private': () => showExternalNotePicker(),
  'enter-privacy': () => enterPrivacyFromSearch(),
  'open-privacy-settings': () => openPrivacySettingsFromSearch(),
  'toggle-select': (el) => toggleNoteSelection(el.dataset.id),
  'toggle-select-all': () => toggleSelectAllNotes(),
  'cancel-selection': () => cancelNoteSelection(),
  'selection-pin': () => selectionPinNotes(),
  'selection-move': () => selectionMoveNotes(),
  'selection-delete': () => selectionDeleteNotes(),
};

/* ============================================================
   Swipe rows
   ============================================================ */

function closeAllSwipes() {
  $$('.swipe-wrap.open, .swipe-wrap.dragging').forEach((wrap) => {
    wrap.classList.remove('open', 'dragging');
    const content = wrap.querySelector('.swipe-content');
    if (content) content.style.transform = '';
  });
}

function closeSwipesExcept(except) {
  $$('.swipe-wrap.open, .swipe-wrap.dragging').forEach((wrap) => {
    if (wrap === except) return;
    wrap.classList.remove('open', 'dragging');
    const content = wrap.querySelector('.swipe-content');
    if (content) content.style.transform = '';
  });
}

function bindSwipes(scope) {
  $$('.swipe-wrap', scope).forEach((wrap) => {
    if (wrap.dataset.swipeBound === '1') return;
    const content = wrap.querySelector('.swipe-content');
    if (!content) return;
    wrap.dataset.swipeBound = '1';
    const actionCount = Number(wrap.style.getPropertyValue('--action-count')) || 2;
    const maxOffset = 86 * actionCount;
    let pointerId = null;
    let startX = 0;
    let startY = 0;
    let baseOffset = 0;
    let horizontal = false;

    const resetDrag = () => {
      pointerId = null;
      horizontal = false;
      wrap.classList.remove('dragging');
    };

    const finishDrag = (event) => {
      if (pointerId == null || (event && event.pointerId != null && event.pointerId !== pointerId)) return;
      if (horizontal) {
        const dx = (event ? event.clientX : startX) - startX;
        let shouldOpen;
        if (baseOffset === 0) shouldOpen = dx < -(maxOffset * 0.35);
        else shouldOpen = !(dx > maxOffset * 0.35);
        wrap.classList.remove('dragging');
        content.style.transform = '';
        wrap.classList.toggle('open', shouldOpen);
        wrap.dataset.justDragged = '1';
        setTimeout(() => { delete wrap.dataset.justDragged; }, 450);
      } else {
        wrap.classList.remove('dragging');
        content.style.transform = '';
      }
      try { wrap.releasePointerCapture(pointerId); } catch (e) { /* noop */ }
      resetDrag();
    };

    wrap.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (event.target.closest && event.target.closest('.swipe-action')) return;
      const other = $$('.swipe-wrap.open').find((item) => item !== wrap);
      if (other) {
        closeSwipesExcept(wrap);
        wrap.dataset.justDragged = '1';
        setTimeout(() => { delete wrap.dataset.justDragged; }, 300);
        return;
      }
      pointerId = event.pointerId;
      startX = event.clientX;
      startY = event.clientY;
      baseOffset = wrap.classList.contains('open') ? -maxOffset : 0;
      horizontal = false;
    });

    wrap.addEventListener('pointermove', (event) => {
      if (pointerId == null || event.pointerId !== pointerId) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      if (!horizontal) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        if (Math.abs(dy) > Math.abs(dx)) {
          finishDrag(event);
          return;
        }
        horizontal = true;
        wrap.classList.add('dragging');
        try { wrap.setPointerCapture(pointerId); } catch (e) { /* noop */ }
      }
      const offset = Math.max(-maxOffset, Math.min(0, baseOffset + dx));
      content.style.transform = 'translateX(' + offset + 'px)';
      event.preventDefault();
    });

    wrap.addEventListener('pointerup', finishDrag);
    wrap.addEventListener('pointercancel', finishDrag);

    wrap.addEventListener('click', (event) => {
      if (event.target.closest && event.target.closest('.swipe-action')) return;
      if (wrap.dataset.justDragged === '1') {
        event.preventDefault();
        event.stopPropagation();
        delete wrap.dataset.justDragged;
        return;
      }
      if (wrap.classList.contains('open')) {
        event.preventDefault();
        event.stopPropagation();
        closeAllSwipes();
      }
    }, true);
  });
}

/* ============================================================
   Global events
   ============================================================ */

function bindGlobal() {
  if (globalBound) return;
  globalBound = true;

  window.addEventListener('hashchange', onRouteChange);

  document.addEventListener('click', async (event) => {
    const target = event.target;
    if (!target || !target.closest) return;
    if (target.closest('.modal')) return;

    if (state.formatOpen && !target.closest('#format-panel') && !target.closest('[data-tool="aa"]')) {
      closeFormatPanel();
    }

    const actionEl = target.closest('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    const handler = ACTIONS[action];
    if (!handler) return;
    event.preventDefault();
    try {
      await handler(actionEl);
    } catch (e) {
      showToast('操作失败');
    }
    closeAllSwipes();
  });

  document.addEventListener('click', (event) => {
    if (!state.formatOpen) return;
    const target = event.target;
    if (!target || !target.closest) return;
    if (target.closest('#format-panel') || target.closest('[data-tool="aa"]')) return;
    closeFormatPanel();
  }, true);

  document.addEventListener('pointerdown', (event) => {
    if (!event.target || !event.target.closest) return;
    if (!event.target.closest('.swipe-wrap')) closeAllSwipes();
  }, true);

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (closeTopModal()) return;
      if (state.formatOpen) { closeFormatPanel(); return; }
      if ($('.swipe-wrap.open')) closeAllSwipes();
      return;
    }
    if ((event.key === 'Enter' || event.key === ' ') && event.target && event.target.closest) {
      const button = event.target.closest('[role="button"][data-action]');
      if (button && !button.isContentEditable) {
        event.preventDefault();
        button.click();
      }
    }
  });

  document.addEventListener('selectionchange', () => {
    if (editorCtx) rememberBodySelection();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (state.privateUnlocked && !state.externalActivity) {
        autoLockPrivacyForBackground();
      } else {
        flushEditorNow();
      }
    } else {
      clearExternalActivitySoon();
    }
  });
  window.addEventListener('focus', () => {
    clearExternalActivitySoon();
  });
  window.addEventListener('pagehide', flushEditorNow);
  window.addEventListener('resize', () => {
    if (editorCtx && editorCtx.titleEl) autoGrowTitle(editorCtx.titleEl);
  });

  if (darkMedia && darkMedia.addEventListener) {
    darkMedia.addEventListener('change', () => {
      if (systemDarkOverride === null && state.settings.theme === 'system') applyTheme();
    });
  } else if (darkMedia && darkMedia.addListener) {
    darkMedia.addListener(() => {
      if (systemDarkOverride === null && state.settings.theme === 'system') applyTheme();
    });
  }

}

/* Native WebView bridge hooks are registered at script evaluation time so
   Android can call them even while IndexedDB is still opening. */
window.__syncSystemTheme = function () {
  if (state.settings.theme === 'system') applyTheme();
};

window.__setSystemDark = function (dark) {
  systemDarkOverride = !!dark;
  if (state.settings.theme === 'system') applyTheme();
};

window.__flushNotes = function () {
  flushEditorNow();
};
window.__onAppPause = function () {
  if (state.privateUnlocked && !state.externalActivity) autoLockPrivacyForBackground();
  else flushEditorNow();
};
window.__onAppResume = function () {
  if (state.privateUnlocked && !state.externalActivity) autoLockPrivacyForBackground();
};
window.__onPrintFinished = function () {
  cleanupPrintDocument();
};

window.__androidBack = function () {
  if (closeTopModal()) return true;
  if (state.formatOpen) {
    closeFormatPanel();
    return true;
  }
  if (state.selectionMode) {
    cancelNoteSelection();
    return true;
  }
  if ($('.swipe-wrap.open')) {
    closeAllSwipes();
    return true;
  }
  return false;
};

/* ============================================================
   Startup
   ============================================================ */

function showFatalError(message) {
  const host = $('#screen');
  if (!host) return;
  host.innerHTML = `<section class="screen">
    <div class="empty" style="padding-top:30vh;">
      ${icon('alert', 'empty-icon')}
      <h3>无法打开备忘录</h3>
      <p>${esc(message || '本机存储不可用')}</p>
    </div>
  </section>`;
}

async function purgeExpiredTrash() {
  const cutoff = now() - 30 * 24 * 60 * 60 * 1000;
  const expired = state.notes.filter((note) => note.deletedAt && note.deletedAt < cutoff);
  if (!expired.length) return;
  const ids = expired.map((note) => note.id);
  state.notes = state.notes.filter((note) => !expired.includes(note));
  for (const id of ids) {
    try { await dbDelete('notes', id); } catch (e) { /* noop */ }
  }
}

async function removeEmptyNotes() {
  const empty = state.notes.filter((note) => isEmptyNote(note));
  if (!empty.length) return;
  const ids = empty.map((note) => note.id);
  state.notes = state.notes.filter((note) => !empty.includes(note));
  for (const id of ids) {
    try { await dbDelete('notes', id); } catch (e) { /* noop */ }
  }
}

function changelogHtml() {
  return [
    '<div>备忘录更新记录</div>',
    '<div><br></div>',
    '<h2>1.8</h2>',
    '<div>· 在主页搜索框输入「小北制作」可以打开「隐私空间设置」，设置自己的隐私关键词；设置后搜索自己的关键词即可进入隐私空间。</div>',
    '<div>· 设置里新增自动备份：每天首次打开应用时保存到下载目录，保留最近 5 份；备份包含隐私密文，关键词不会写入。</div>',
    '<div>· 编辑器菜单新增导出 PDF，可经系统打印保存为 PDF。</div>',
    '<div>· 顶部返回不再重复压入历史记录，按系统返回时会沿实际来路回退。</div>',
    '<div>· 列表新增选择模式，可批量移动、删除和置顶。</div>',
    '<div>· 文件夹现在可以建子文件夹，并能按名称或创建时间排序；删除文件夹会一并处理其中的子文件夹。</div>',
    '<div>· 插入图片进一步压缩：最长边 1600 像素、WebP 质量 0.82，保留透明背景。</div>',
    '<div><br></div>',
    '<h2>1.7</h2>',
    '<div>· 编辑器顶部新增撤销、重做按钮，支持苹果备忘录式回滚；标题、正文、格式、清单、表格和图片操作都可撤销与重做。</div>',
    '<div><br></div>',
    '<h2>1.6</h2>',
    '<div>· 移除「关于」里的图标和字体署名行。</div>',
    '<div><br></div>',
    '<h2>1.5</h2>',
    '<div>· 更新「设置」里的关于信息：本地存储、无广告无收费、制作原因和作者。</div>',
    '<div><br></div>',
    '<h2>1.4</h2>',
    '<div>· 在隐私空间内锁屏或熄屏后，保存内容并直接退出应用，同时移出最近任务。</div>',
    '<div>· 普通状态下的锁屏行为不变；从隐私空间切到其他应用仍会自动上锁。</div>',
    '<div><br></div>',
    '<h2>1.3</h2>',
    '<div>· 隐私空间相关入口不再显示在普通设置中，改为隐藏入口。</div>',
    '<div>· 隐私空间可以预览外部备忘录，并一键转入；转入后外部原件会自动删除。</div>',
    '<div>· 隐私空间切到后台自动上锁，增加截屏与最近任务预览保护。</div>',
    '<div>· 排查并修复隐私空间访问与数据隔离问题。</div>',
    '<div>· 新增更新公告（本备忘录）。</div>',
    '<div><br></div>',
    '<h2>1.2</h2>',
    '<div>· 主页新增搜索入口。</div>',
    '<div>· 新增本地加密的隐私空间，可以使用自定义关键词进入。</div>',
    '<div>· 隐私空间有独立列表与编辑器；普通文件夹、标签、搜索、最近删除都看不到其中内容。</div>',
    '<div>· 备份导入导出包含隐私数据；隐私备忘录删除后不进入最近删除。</div>',
    '<div><br></div>',
    '<h2>1.1</h2>',
    '<div>· 文件夹、列表、编辑器之间加入推入和返回的过渡动画。</div>',
    '<div>· 返回时恢复滚动位置，优化新建和搜索时的焦点时机。</div>',
    '<div><br></div>',
    '<h2>1.0</h2>',
    '<div>· 初始版本：文件夹、所有备忘录、搜索、标签、置顶、排序、最近删除。</div>',
    '<div>· 清单、富文本、表格、图片、涂鸦、深色模式。</div>',
    '<div>· 备份导入导出与分享。</div>',
  ].join('');
}

async function ensureChangelogNote() {
  if (state.settings.changelogVersion === APP_VERSION
      && Number(state.settings.changelogContentVersion) === CHANGELOG_CONTENT_VERSION) return;
  let note = state.notes.find((item) => item.id === CHANGELOG_NOTE_ID);
  const html = changelogHtml();
  if (!note) {
    let folder = state.folders.find((item) => item.name === '备忘录');
    if (!folder) {
      const id = await ensureDefaultFolder();
      folder = findFolder(id);
    }
    if (!folder) return;
    note = {
      id: CHANGELOG_NOTE_ID,
      folderId: folder.id,
      title: '更新公告',
      html,
      createdAt: now(),
      updatedAt: now(),
      deletedAt: null,
      pinned: false,
      tags: [],
    };
    state.notes.push(note);
  } else {
    if (!findFolder(note.folderId)) {
      const id = await ensureDefaultFolder();
      if (!id) return;
      note.folderId = id;
    }
    note.title = '更新公告';
    note.html = html;
    note.deletedAt = null;
    note.updatedAt = now();
    note.tags = [];
  }
  note.tags = extractTags(note.title, note.html);
  try {
    await queueNoteSave(note);
  } catch (e) {
    return;
  }
  await saveSetting('changelogVersion', APP_VERSION);
  await saveSetting('changelogContentVersion', CHANGELOG_CONTENT_VERSION);
}

function welcomeNoteHtml() {
  return '<div>欢迎使用这台安卓手机上的「备忘录」。</div>'
    + '<div><br></div>'
    + '<div>界面和操作习惯尽量向 iPhone 靠近：大标题、文件夹、搜索、置顶、清单、格式化、表格、图片、涂鸦、撤销和重做、隐私空间，还有深色模式。</div>'
    + '<div><br></div>'
    + '<div>试试这几步：</div>'
    + '<div class="check-item" data-checked="false"><span class="checkbox" contenteditable="false"></span><span class="check-text">点右下角按钮新建一条备忘录</span></div>'
    + '<div class="check-item" data-checked="false"><span class="checkbox" contenteditable="false"></span><span class="check-text">在列表里向左滑动，可以置顶或删除</span></div>'
    + '<div class="check-item" data-checked="false"><span class="checkbox" contenteditable="false"></span><span class="check-text">在正文里输入 #标签 可以自动归类</span></div>'
    + '<div class="check-item" data-checked="false"><span class="checkbox" contenteditable="false"></span><span class="check-text">在编辑器顶部点撤销或重做，可以回滚刚才的修改</span></div>'
    + '<div class="check-item" data-checked="false"><span class="checkbox" contenteditable="false"></span><span class="check-text">在设置里可以导出备份，换机时导入即可恢复</span></div>'
    + '<div class="check-item" data-checked="false"><span class="checkbox" contenteditable="false"></span><span class="check-text">在主页搜索框输入「小北制作」可以打开隐私空间设置，设置自己的关键词；之后搜索自己的关键词即可进入隐私空间</span></div>'
    + '<div><br></div>'
    + '<div>本软件无广告、无内购、无任何收费。</div>'
    + '<div>备忘录只保存在这台手机上，不会上传。iCloud 同步和协作这类苹果账户能力不包含在内。</div>'
    + '<div>版本变化都记在「更新公告」里。</div>';
}

async function ensureWelcomeNoteContent() {
  const current = Number(state.settings.welcomeContentVersion) || 0;
  if (current >= WELCOME_CONTENT_VERSION) return;
  const candidates = state.notes
    .filter((note) => !note.deletedAt && note.title === '欢迎使用备忘录')
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  const note = candidates[0];
  if (note) {
    note.html = welcomeNoteHtml();
    note.tags = extractTags(note.title, note.html);
    note.updatedAt = now();
    try {
      await queueNoteSave(note);
    } catch (e) {
      return;
    }
  }
  await saveSetting('welcomeContentVersion', WELCOME_CONTENT_VERSION);
}

async function seedWelcome() {
  const folder = { id: uid(), name: '备忘录', parentId: null, createdAt: now() };
  state.folders.push(folder);
  const welcomeHtml = welcomeNoteHtml();
  const welcome = {
    id: uid(),
    folderId: folder.id,
    title: '欢迎使用备忘录',
    html: welcomeHtml,
    createdAt: now(),
    updatedAt: now(),
    deletedAt: null,
    pinned: false,
    tags: extractTags('欢迎使用备忘录', welcomeHtml),
  };
  state.notes.push(welcome);
  try {
    await dbPut('folders', folder);
    await dbPut('notes', welcome);
    await saveSetting('lastFolderId', folder.id);
    await saveSetting('initialized', true);
    await saveSetting('welcomeContentVersion', WELCOME_CONTENT_VERSION);
    await saveSetting('lastAutoBackupAt', now());
  } catch (e) { /* noop */ }
}

async function repairData() {
  if (!state.folders.length && state.notes.length) {
    const folder = { id: uid(), name: '备忘录', parentId: null, createdAt: now() };
    state.folders.push(folder);
    try { await dbPut('folders', folder); } catch (e) { /* noop */ }
  }
  const firstFolder = state.folders[0];
  if (!firstFolder) return;
  let changed = false;
  if (sanitizeFolderParents(state.folders)) {
    for (const folder of state.folders) {
      try { await dbPut('folders', folder); } catch (e) { /* noop */ }
    }
    changed = true;
  }
  for (const note of state.notes) {
    if (!findFolder(note.folderId)) {
      note.folderId = firstFolder.id;
      try { await dbPut('notes', note); } catch (e) { /* noop */ }
      changed = true;
    }
  }
  if (changed && (!state.settings.lastFolderId || !findFolder(state.settings.lastFolderId))) {
    await saveSetting('lastFolderId', firstFolder.id);
  }
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (window.AndroidNotes) return;
  if (!/^https?:$/.test(location.protocol)) return;
  const start = () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  };
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}

async function init() {
  try {
    await loadStateFromDb();
    await purgeExpiredTrash();
    await removeEmptyNotes();

    if (!state.settings.initialized) {
      if (!state.notes.length && !state.folders.length) {
        await seedWelcome();
      } else {
        state.settings.initialized = true;
        try { await dbPut('settings', { key: 'initialized', value: true }); } catch (e) { /* noop */ }
      }
    }

    await repairData();
    await ensureWelcomeNoteContent();
    await ensureChangelogNote();
    applyTheme();
    bindGlobal();
    setNativeSecureScreen(false);
    setNativePrivacyActive(false);
    try {
      if (navigator.storage && typeof navigator.storage.persist === 'function') {
        navigator.storage.persist().catch(() => {});
      }
    } catch (e) { /* noop */ }

    const previousHistoryState = history.state && typeof history.state === 'object' ? history.state : {};
    const initialStep = typeof previousHistoryState.step === 'number' ? previousHistoryState.step : 0;
    state.historyStep = initialStep;
    try {
      history.replaceState({ ...previousHistoryState, step: initialStep }, '', location.hash ? location.href : '#/folders');
    } catch (e) {
      if (!location.hash) {
        try { history.replaceState({ ...previousHistoryState, step: initialStep }, '', '#/folders'); } catch (e2) { /* noop */ }
      }
    }
    state.route = parseHash();
    state.currentNoteId = state.route.name === 'note' ? state.route.id : null;
    if (state.route.name === 'note') {
      state.editorParent = (history.state && history.state.editorParent) || null;
    }
    renderRoute();
    registerServiceWorker();
    setTimeout(() => { maybeAutoBackup().catch(() => {}); }, 1800);
  } catch (e) {
    showFatalError(e && e.message ? e.message : '本机存储不可用');
  }
}

init();
