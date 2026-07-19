'use strict';

importScripts('shared/common.js');

const RELEVANT_KEYS = ['settings', 'userWords', 'userChannels', 'userVideos'];
const LIST_KEYS = { words: 'userWords', channels: 'userChannels', videos: 'userVideos' };

let presetsPromise = null;
let compiled = null;

chrome.runtime.onInstalled.addListener(() => { init(); });
chrome.runtime.onStartup.addListener(() => { init(); });
init();

async function init() {
  await ensureDefaults();
  await rebuildMenus();
  getCompiled(); // warm the rule cache and start channel-id resolution right away
}

async function ensureDefaults() {
  const data = await chrome.storage.local.get(null);
  const patch = {};

  if (!data.settings) {
    const s = JSON.parse(JSON.stringify(CT.DEFAULT_SETTINGS));
    s.language = String(self.navigator?.language || 'en').toLowerCase().startsWith('ru') ? 'ru' : 'en';
    patch.settings = s;
  } else {
    const s = data.settings;
    let changed = false;
    s.categories = s.categories || {};
    s.features = s.features || {};
    for (const c of CT.CATEGORIES) {
      if (!(c.id in s.categories)) { s.categories[c.id] = false; changed = true; }
    }
    for (const k of Object.keys(CT.DEFAULT_SETTINGS.features)) {
      if (!(k in s.features)) { s.features[k] = false; changed = true; }
    }
    if (s.language !== 'ru' && s.language !== 'en') { s.language = 'en'; changed = true; }
    if (typeof s.enabled !== 'boolean') { s.enabled = true; changed = true; }
    if (changed) patch.settings = s;
  }

  if (!Array.isArray(data.userWords)) patch.userWords = [];
  if (!Array.isArray(data.userChannels)) patch.userChannels = [];
  if (!Array.isArray(data.userVideos)) patch.userVideos = [];
  if (!data.stats || typeof data.stats.totalBlocked !== 'number') patch.stats = { totalBlocked: 0 };

  if (Object.keys(patch).length) await chrome.storage.local.set(patch);
}

/* ---------------- Preset packs (filters/<category>/*.txt) ---------------- */

function loadPresets() {
  if (!presetsPromise) {
    presetsPromise = (async () => {
      const out = {};
      for (const cat of CT.CATEGORIES) {
        const [channels, videos, words] = await Promise.all(
          ['channels', 'videos', 'words'].map(async name => {
            try {
              const res = await fetch(chrome.runtime.getURL(`filters/${cat.folder}/${name}.txt`));
              if (!res.ok) return [];
              return CT.parseListText(await res.text());
            } catch (e) {
              console.warn(`ClearTube: cannot load filters/${cat.folder}/${name}.txt`, e);
              return [];
            }
          })
        );
        out[cat.id] = { channels, videos, words };
      }
      return out;
    })();
  }
  return presetsPromise;
}

/* ---------------- Rule compilation ---------------- */

async function getCompiled() {
  if (compiled) return compiled;
  const [presets, data] = await Promise.all([
    loadPresets(),
    chrome.storage.local.get(['settings', 'userWords', 'userChannels', 'userVideos'])
  ]);
  const settings = data.settings || CT.DEFAULT_SETTINGS;
  const rules = {
    rev: Date.now(),
    channels: { handles: {}, ids: {}, names: {} },
    videos: {},
    words: { tokens: {}, phrases: [] }
  };

  const idEntries = {};
  const addChannel = (entry, cat) => {
    const p = CT.parseChannelToken(entry);
    if (!p || !p.value) return;
    if (p.type === 'handle') rules.channels.handles[p.value] = cat;
    else if (p.type === 'id') { rules.channels.ids[p.value] = cat; idEntries[p.value] = cat; }
    else rules.channels.names[p.value] = cat;
  };
  const addVideo = (entry, cat) => {
    const id = CT.extractVideoId(entry);
    if (id) rules.videos[id] = cat;
  };
  const addWord = (entry, cat) => {
    const w = CT.normalizeText(entry).trim();
    if (!w) return;
    if (/^[\p{L}\p{N}]+$/u.test(w)) rules.words.tokens[w] = cat;
    else rules.words.phrases.push([w, cat]);
  };

  for (const cat of CT.CATEGORIES) {
    if (!settings.categories?.[cat.id]) continue;
    const p = presets[cat.id];
    if (!p) continue;
    p.channels.forEach(x => addChannel(x, cat.id));
    p.videos.forEach(x => addVideo(x, cat.id));
    p.words.forEach(x => addWord(x, cat.id));
  }
  (data.userChannels || []).forEach(x => addChannel(x, 'custom'));
  (data.userVideos || []).forEach(x => addVideo(x, 'custom'));
  (data.userWords || []).forEach(x => addWord(x, 'custom'));

  // YouTube's DOM links channels via @handles, almost never via /channel/UC…,
  // so bare channel IDs have nothing to match against. Merge known id→handle
  // (and id→display-name) mappings into the rules and resolve missing ones
  // in the background.
  const { idHandleCache } = await chrome.storage.local.get('idHandleCache');
  const cache = idHandleCache || {};
  for (const [id, cat] of Object.entries(idEntries)) {
    const info = normalizeCacheEntry(cache[id]);
    if (!info) continue;
    if (info.h && rules.channels.handles[info.h] == null) {
      rules.channels.handles[info.h] = cat;
    }
    if (info.n) {
      const n = CT.normalizeText(info.n).replace(/^@/, '');
      if (n && rules.channels.names[n] == null) rules.channels.names[n] = cat;
    }
  }
  resolveMissingIds(idEntries);

  compiled = { settings, rules };
  return compiled;
}

/* ------------- channel id → @handle / display-name resolution ------------- */

const resolvingIds = new Set();
const failedIds = new Set(); // retried on next service-worker start
const RESOLVE_BATCH = 10;

/** Older cache entries were plain handle strings; new ones are {h, n}. */
function normalizeCacheEntry(v) {
  if (!v) return null;
  return typeof v === 'string' ? { h: v, n: null } : v;
}

async function resolveMissingIds(idEntries) {
  const { idHandleCache } = await chrome.storage.local.get('idHandleCache');
  const cache = idHandleCache || {};
  const missing = Object.keys(idEntries).filter(
    id => !(id in cache) && !resolvingIds.has(id) && !failedIds.has(id)
  );
  if (!missing.length) return;
  missing.forEach(id => resolvingIds.add(id));

  // Resolve in small parallel batches and persist after every batch: the
  // MV3 service worker can be killed at any time, and each storage write
  // both saves progress and resets the worker's idle timer.
  for (let i = 0; i < missing.length; i += RESOLVE_BATCH) {
    const batch = missing.slice(i, i + RESOLVE_BATCH);
    const results = await Promise.all(batch.map(id => fetchChannelInfo(id)));
    let updated = false;
    batch.forEach((id, j) => {
      resolvingIds.delete(id);
      const info = results[j];
      if (info && (info.h || info.n)) {
        cache[id] = info;
        updated = true;
      } else {
        failedIds.add(id);
      }
    });
    if (updated) {
      await chrome.storage.local.set({ idHandleCache: cache });
      compiled = null;
      broadcast();
    }
  }
  console.log(`ClearTube: channel-id resolution finished, ${Object.keys(cache).length} mappings cached`);
}

async function fetchChannelInfo(id) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(`https://www.youtube.com/channel/${id}`, {
      credentials: 'omit',
      signal: ctrl.signal
    });
    if (!res.ok) return null;
    const html = await res.text();

    let handle = null;
    const hm =
      html.match(/"canonicalBaseUrl"\s*:\s*"\/@([^"/]+)"/) ||
      html.match(/rel="canonical"\s+href="https:\/\/www\.youtube\.com\/@([^"/]+)"/) ||
      html.match(/"vanityChannelUrl"\s*:\s*"https?:\/\/www\.youtube\.com\/@([^"/]+)"/);
    if (hm) {
      handle = hm[1];
      try { handle = decodeURIComponent(handle); } catch (e) { /* keep raw */ }
      handle = handle.toLowerCase();
    }

    let name = null;
    const nm = html.match(/<meta property="og:title" content="([^"]+)"/);
    if (nm) {
      name = decodeEntities(nm[1]).trim();
      if (name.length < 3) name = null;
    }

    if (!handle && !name) return null;
    return { h: handle, n: name };
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function decodeEntities(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

/* ---------------- Messaging ---------------- */

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      switch (msg && msg.type) {
        case 'getState':
          sendResponse(await getCompiled());
          break;
        case 'getPresets':
          sendResponse(await loadPresets());
          break;
        case 'addToList':
          sendResponse(await addToList(msg.list, msg.value));
          break;
        case 'removeFromList':
          sendResponse(await removeFromList(msg.list, msg.value));
          break;
        case 'bumpStats': {
          const n = Math.max(0, msg.n | 0);
          if (n) {
            const { stats } = await chrome.storage.local.get('stats');
            const next = stats && typeof stats.totalBlocked === 'number' ? stats : { totalBlocked: 0 };
            next.totalBlocked += n;
            await chrome.storage.local.set({ stats: next });
          }
          sendResponse({ ok: true });
          break;
        }
        default:
          sendResponse({});
      }
    } catch (e) {
      console.error('ClearTube background error:', e);
      sendResponse({ ok: false, error: String(e) });
    }
  })();
  return true;
});

async function addToList(list, value) {
  const key = LIST_KEYS[list];
  const v = String(value || '').trim();
  if (!key || !v) return { ok: false };
  const data = await chrome.storage.local.get(key);
  const arr = Array.isArray(data[key]) ? data[key] : [];
  if (!arr.includes(v)) {
    arr.push(v);
    await chrome.storage.local.set({ [key]: arr });
  }
  return { ok: true, list, value: v };
}

async function removeFromList(list, value) {
  const key = LIST_KEYS[list];
  if (!key) return { ok: false };
  const data = await chrome.storage.local.get(key);
  const arr = (Array.isArray(data[key]) ? data[key] : []).filter(x => x !== value);
  await chrome.storage.local.set({ [key]: arr });
  return { ok: true };
}

/* ---------------- React to changes ---------------- */

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (!RELEVANT_KEYS.some(k => k in changes)) return;
  compiled = null;
  if (changes.settings) {
    const oldLang = changes.settings.oldValue && changes.settings.oldValue.language;
    const newLang = changes.settings.newValue && changes.settings.newValue.language;
    if (oldLang !== newLang) rebuildMenus();
  }
  broadcast();
});

async function broadcast() {
  try {
    const tabs = await chrome.tabs.query({ url: '*://www.youtube.com/*' });
    for (const tab of tabs) {
      chrome.tabs.sendMessage(tab.id, { type: 'stateChanged' }).catch(() => {});
    }
  } catch (e) { /* no open YouTube tabs */ }
}

/* ---------------- Context menus ---------------- */

const VIDEO_TARGETS = [
  '*://www.youtube.com/watch*',
  '*://www.youtube.com/shorts/*',
  '*://youtu.be/*'
];
const CHANNEL_TARGETS = [
  '*://www.youtube.com/@*',
  '*://www.youtube.com/channel/*',
  '*://www.youtube.com/c/*',
  '*://www.youtube.com/user/*'
];

async function rebuildMenus() {
  const { settings } = await chrome.storage.local.get('settings');
  const lang = (settings && settings.language) || 'en';
  chrome.contextMenus.removeAll(() => {
    const mk = (props) => chrome.contextMenus.create(props, () => void chrome.runtime.lastError);
    mk({
      id: 'ct-link-video',
      title: CT.t(lang, 'ctxBlockVideo'),
      contexts: ['link'],
      targetUrlPatterns: VIDEO_TARGETS
    });
    mk({
      id: 'ct-link-channel',
      title: CT.t(lang, 'ctxBlockChannel'),
      contexts: ['link'],
      targetUrlPatterns: CHANNEL_TARGETS
    });
    mk({
      id: 'ct-page-video',
      title: CT.t(lang, 'ctxBlockVideo'),
      contexts: ['page'],
      documentUrlPatterns: VIDEO_TARGETS.slice(0, 2)
    });
    mk({
      id: 'ct-page-channel',
      title: CT.t(lang, 'ctxBlockChannel'),
      contexts: ['page'],
      documentUrlPatterns: CHANNEL_TARGETS
    });
  });
}

chrome.contextMenus.onClicked.addListener((info) => {
  const url = String(info.linkUrl || info.pageUrl || '');
  if (!url) return;
  if (info.menuItemId === 'ct-link-video' || info.menuItemId === 'ct-page-video') {
    const id = CT.extractVideoId(url);
    if (id) addToList('videos', id);
  } else if (info.menuItemId === 'ct-link-channel' || info.menuItemId === 'ct-page-channel') {
    const p = CT.parseChannelToken(url);
    if (!p) return;
    const value = p.type === 'handle' ? '@' + p.value : p.value;
    addToList('channels', value);
  }
});
