'use strict';

/**
 * ClearTube — content script.
 * Scans the YouTube DOM, hides blocked videos / channels / comments,
 * overlays blocked watch & channel pages, adds per-item block buttons.
 */
(() => {
  if (window.top !== window) return;

  const ITEM_SELECTORS = [
    'ytd-rich-item-renderer',
    'ytd-video-renderer',
    'ytd-compact-video-renderer',
    'ytd-grid-video-renderer',
    'ytd-playlist-video-renderer',
    'ytd-playlist-panel-video-renderer',
    'ytd-channel-renderer',
    'ytd-playlist-renderer',
    'ytd-compact-playlist-renderer',
    'ytd-radio-renderer',
    'ytd-compact-radio-renderer',
    'ytd-reel-item-renderer',
    'ytm-shorts-lockup-view-model',
    'ytm-shorts-lockup-view-model-v2',
    'yt-lockup-view-model'
  ];
  const ITEM_SELECTOR = ITEM_SELECTORS.join(',');
  const COMMENT_SELECTOR = 'ytd-comment-thread-renderer, ytd-comment-view-model, ytd-comment-renderer';

  let state = null;          // { settings, rules }
  let tabBlocked = 0;        // items hidden in this tab
  let pendingStats = 0;
  let statsTimer = null;
  let scanTimer = null;
  let overlayActive = false;
  let menuEl = null;
  let menuTarget = null;
  let toastEl = null;
  let toastTimer = null;
  let lastUrl = location.href;

  const shownAnyway = loadShownAnyway();

  init();

  async function init() {
    await refreshState();
    listen();
    observe();
    scheduleScan();
    setInterval(() => {
      if (location.href !== lastUrl) {
        lastUrl = location.href;
        scheduleScan();
      }
    }, 700);
  }

  function send(msg) {
    return new Promise(resolve => {
      try {
        chrome.runtime.sendMessage(msg, res => {
          void chrome.runtime.lastError;
          resolve(res || null);
        });
      } catch (e) {
        resolve(null); // extension was reloaded
      }
    });
  }

  async function refreshState() {
    const res = await send({ type: 'getState' });
    if (res && res.settings && res.rules) state = res;
    applyFeatureClasses();
  }

  function listen() {
    try {
      chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
        if (msg && msg.type === 'stateChanged') {
          refreshState().then(scheduleScan);
        } else if (msg && msg.type === 'getTabStats') {
          sendResponse({ count: tabBlocked });
        }
        return false;
      });
    } catch (e) { /* ignore */ }

    document.addEventListener('yt-navigate-finish', () => scheduleScan(), true);

    // Keep blocked pages paused even if the player tries to resume.
    document.addEventListener('play', e => {
      if (overlayActive && e.target instanceof HTMLMediaElement) e.target.pause();
    }, true);

    document.addEventListener('click', e => {
      if (menuEl && !menuEl.contains(e.target)) hideMenu();
    }, true);
    document.addEventListener('scroll', () => hideMenu(), true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') hideMenu(); }, true);
  }

  function observe() {
    const mo = new MutationObserver(() => scheduleScan());
    const start = () => mo.observe(document.documentElement, { childList: true, subtree: true });
    if (document.documentElement) start();
    else document.addEventListener('DOMContentLoaded', start, { once: true });
  }

  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      try { scan(); } catch (e) { /* keep observer alive */ }
    }, 220);
  }

  /* ------------------------------ language ------------------------------ */

  function L(key) {
    const lang = state && state.settings ? state.settings.language : 'en';
    return CT.t(lang, key);
  }

  function catLabel(cat) {
    return L('cat_' + cat);
  }

  /* ------------------------------ matching ------------------------------ */

  function matchChannel(handle, id, name) {
    if (!state) return null;
    const ch = state.rules.channels;
    if (handle && ch.handles[handle] != null) return ch.handles[handle];
    if (id && ch.ids[id] != null) return ch.ids[id];
    if (name) {
      const n = CT.normalizeText(name).replace(/^@/, '');
      if (ch.names[n] != null) return ch.names[n];
    }
    return null;
  }

  function matchVideoId(id) {
    if (!state || !id) return null;
    const cat = state.rules.videos[id];
    return cat != null ? cat : null;
  }

  function matchText(text) {
    if (!state || !text) return null;
    const words = state.rules.words;
    for (const tok of CT.tokenize(text)) {
      if (words.tokens[tok] != null) return words.tokens[tok];
    }
    if (words.phrases.length) {
      const hay = CT.normalizeText(text);
      for (const [phrase, cat] of words.phrases) {
        if (hay.includes(phrase)) return cat;
      }
    }
    return null;
  }

  /* --------------------------- item processing --------------------------- */

  function scan() {
    if (!state) return;
    const enabled = state.settings.enabled;

    const items = document.querySelectorAll(ITEM_SELECTOR);
    for (const el of items) {
      if (el.parentElement && el.parentElement.closest(ITEM_SELECTOR)) continue; // outermost only
      if (!enabled) { setHidden(el, false, null); continue; }
      processItem(el);
    }

    const comments = document.querySelectorAll(COMMENT_SELECTOR);
    for (const el of comments) {
      if (!enabled) { setHidden(el, false, null); continue; }
      processComment(el);
    }

    checkPageBlock();
  }

  function extractItemInfo(el) {
    let videoId = null, handle = null, channelId = null, isShorts = false;

    // Channel id stamped by the MAIN-world page bridge (instant, no network).
    const stamped = el.getAttribute('data-ct-cid');
    if (stamped && /^UC[A-Za-z0-9_-]{22}$/.test(stamped)) channelId = stamped;

    for (const a of el.querySelectorAll('a[href]')) {
      const href = a.getAttribute('href') || '';
      if (!videoId) {
        const id = CT.extractVideoId(href);
        if (id) videoId = id;
      }
      if (href.startsWith('/shorts/') || href.includes('/shorts/')) isShorts = true;
      if (!handle && !channelId) {
        const p = CT.parseChannelToken(href);
        if (p) {
          if (p.type === 'handle') handle = p.value;
          else if (p.type === 'id') channelId = p.value;
        }
      }
    }

    let channelName = '';
    const chNameEl = el.querySelector(
      'ytd-channel-name #text, ytd-channel-name yt-formatted-string, ' +
      '.yt-content-metadata-view-model-wiz__metadata-text, #channel-name'
    );
    if (chNameEl) channelName = chNameEl.textContent.trim();
    if (!channelName) {
      const chLink = el.querySelector('a[href^="/@"], a[href^="/channel/"]');
      if (chLink) channelName = chLink.textContent.trim();
    }

    let title = '';
    const titleEl = el.querySelector(
      '#video-title, a#video-title-link, h3 a[title], ' +
      '.yt-lockup-metadata-view-model-wiz__title, h3, [id="title"]'
    );
    if (titleEl) title = (titleEl.getAttribute('title') || titleEl.textContent || '').trim();
    if (!title) {
      const labeled = el.querySelector('a[aria-label]');
      if (labeled) title = labeled.getAttribute('aria-label') || '';
    }

    return { videoId, handle, channelId, channelName, title, isShorts };
  }

  function processItem(el) {
    const info = extractItemInfo(el);
    let cat = null;

    if (state.settings.features.blockShorts &&
        (info.isShorts || /^ytm-shorts|^ytd-reel/i.test(el.tagName.toLowerCase()))) {
      cat = 'shorts';
    }
    if (cat == null) cat = matchVideoId(info.videoId);
    if (cat == null) cat = matchChannel(info.handle, info.channelId, info.channelName);
    if (cat == null) cat = matchText(info.title + ' ' + info.channelName);

    setHidden(el, cat != null, cat);
    if (cat == null) addBlockButton(el, info);
  }

  function processComment(el) {
    const tag = el.tagName.toLowerCase();
    if (tag !== 'ytd-comment-thread-renderer') {
      // Top-level comment inside a thread is handled at thread level.
      if (el.closest('ytd-comment-thread-renderer') && !el.closest('ytd-comment-replies-renderer')) return;
    }
    const scope = tag === 'ytd-comment-thread-renderer'
      ? (el.querySelector('#comment') || el)
      : el;

    const authorLink = scope.querySelector('#author-text');
    const href = authorLink ? authorLink.getAttribute('href') || '' : '';
    const p = CT.parseChannelToken(href);
    const handle = p && p.type === 'handle' ? p.value : null;
    const channelId = p && p.type === 'id' ? p.value : null;
    const authorName = authorLink ? authorLink.textContent.trim() : '';
    const text = (scope.querySelector('#content-text') || {}).textContent || '';

    let cat = matchChannel(handle, channelId, authorName);
    if (cat == null) cat = matchText(text);

    setHidden(el, cat != null, cat);
    if (cat == null) addCommentButton(scope, handle, channelId, authorName);
  }

  function setHidden(el, hidden, cat) {
    if (hidden) {
      if (!el.classList.contains('ct-hidden')) {
        el.classList.add('ct-hidden');
        if (!el.dataset.ctCounted) {
          el.dataset.ctCounted = '1';
          tabBlocked++;
          pendingStats++;
          queueStats();
        }
      }
      el.dataset.ctCat = cat || '';
    } else if (el.classList.contains('ct-hidden')) {
      el.classList.remove('ct-hidden');
      delete el.dataset.ctCat;
    }
  }

  function queueStats() {
    if (statsTimer) return;
    statsTimer = setTimeout(() => {
      statsTimer = null;
      const n = pendingStats;
      pendingStats = 0;
      if (n) send({ type: 'bumpStats', n });
    }, 1500);
  }

  /* --------------------------- block buttons --------------------------- */

  function addBlockButton(el, info) {
    if (!info.videoId && !info.handle && !info.channelId && !info.channelName) return;
    if (el.querySelector(':scope > .ct-block-btn')) {
      el.classList.add('ct-host');
      return;
    }
    el.classList.add('ct-host');
    const btn = document.createElement('button');
    btn.className = 'ct-block-btn';
    btn.type = 'button';
    btn.textContent = '🚫';
    btn.title = 'ClearTube';
    btn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      showMenu(e.clientX, e.clientY, extractItemInfo(el));
    });
    btn.addEventListener('pointerdown', e => e.stopPropagation());
    el.appendChild(btn);
  }

  function addCommentButton(scope, handle, channelId, authorName) {
    if (!handle && !channelId) return;
    const header = scope.querySelector('#header-author') || scope.querySelector('#author-text')?.parentElement;
    if (!header || header.querySelector('.ct-cbtn')) return;
    const btn = document.createElement('button');
    btn.className = 'ct-cbtn';
    btn.type = 'button';
    btn.textContent = '✕';
    btn.title = L('blockAuthor');
    btn.addEventListener('click', async e => {
      e.preventDefault();
      e.stopPropagation();
      const value = handle ? '@' + handle : channelId;
      const res = await send({ type: 'addToList', list: 'channels', value });
      if (res && res.ok) showToast(L('toastAuthor'), 'channels', res.value);
    });
    header.appendChild(btn);
  }

  function showMenu(x, y, info) {
    hideMenu();
    menuTarget = info;
    menuEl = document.createElement('div');
    menuEl.className = 'ct-menu';

    const channelKey = info.handle ? '@' + info.handle : (info.channelId || info.channelName || null);

    if (info.videoId) {
      menuEl.appendChild(menuItem('⛔ ' + L('blockVideo'), async () => {
        const res = await send({ type: 'addToList', list: 'videos', value: info.videoId });
        hideMenu();
        if (res && res.ok) showToast(L('toastVideo'), 'videos', res.value);
      }));
    }
    if (channelKey) {
      const label = info.channelName ? `${L('blockChannel')} — ${info.channelName}` : L('blockChannel');
      menuEl.appendChild(menuItem('🚫 ' + label, async () => {
        const res = await send({ type: 'addToList', list: 'channels', value: channelKey });
        hideMenu();
        if (res && res.ok) showToast(L('toastChannel'), 'channels', res.value);
      }));
    }
    if (!menuEl.childElementCount) return;

    document.body.appendChild(menuEl);
    const rect = menuEl.getBoundingClientRect();
    menuEl.style.left = Math.min(x, window.innerWidth - rect.width - 12) + 'px';
    menuEl.style.top = Math.min(y, window.innerHeight - rect.height - 12) + 'px';
  }

  function menuItem(text, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ct-menu-item';
    b.textContent = text;
    b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); onClick(); });
    return b;
  }

  function hideMenu() {
    if (menuEl) { menuEl.remove(); menuEl = null; menuTarget = null; }
  }

  /* ------------------------------- toast ------------------------------- */

  function showToast(text, undoList, undoValue) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'ct-toast';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = '';
    const shield = document.createElement('span');
    shield.textContent = '🛡️ ';
    const label = document.createElement('span');
    label.textContent = text;
    toastEl.append(shield, label);
    if (undoList && undoValue) {
      const undo = document.createElement('button');
      undo.type = 'button';
      undo.className = 'ct-toast-undo';
      undo.textContent = L('undo');
      undo.addEventListener('click', async () => {
        await send({ type: 'removeFromList', list: undoList, value: undoValue });
        hideToast();
      });
      toastEl.appendChild(undo);
    }
    toastEl.classList.add('ct-toast-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 5000);
  }

  function hideToast() {
    if (toastEl) toastEl.classList.remove('ct-toast-show');
  }

  /* -------------------------- page-level block -------------------------- */

  function checkPageBlock() {
    if (!state || !state.settings.enabled) { removeOverlay(); return; }
    const path = location.pathname;

    if (path === '/watch') {
      const videoId = new URLSearchParams(location.search).get('v');
      const key = 'v:' + videoId;
      if (shownAnyway.has(key)) { removeOverlay(); return; }

      let cat = matchVideoId(videoId);
      let handle = null, channelId = null, channelName = '';
      const owner = document.querySelector('ytd-watch-metadata #owner a[href], ytd-video-owner-renderer a[href]');
      if (owner) {
        const p = CT.parseChannelToken(owner.getAttribute('href') || '');
        if (p && p.type === 'handle') handle = p.value;
        if (p && p.type === 'id') channelId = p.value;
      }
      if (!channelId) {
        const meta = document.querySelector('meta[itemprop="channelId"], meta[itemprop="identifier"]');
        const v = meta && meta.getAttribute('content');
        if (v && /^UC[A-Za-z0-9_-]{10,}$/.test(v)) channelId = v;
      }
      if (!channelId) {
        const v = document.documentElement.getAttribute('data-ct-watch-cid');
        if (v && /^UC[A-Za-z0-9_-]{22}$/.test(v)) channelId = v;
      }
      const chName = document.querySelector('ytd-watch-metadata ytd-channel-name yt-formatted-string, ytd-video-owner-renderer ytd-channel-name yt-formatted-string');
      if (chName) channelName = chName.textContent.trim();
      const titleEl = document.querySelector('ytd-watch-metadata h1');
      const title = titleEl ? titleEl.textContent.trim() : document.title.replace(/ - YouTube$/, '');

      if (cat == null) cat = matchChannel(handle, channelId, channelName);
      if (cat == null) cat = matchText(title + ' ' + channelName);

      if (cat != null) showOverlay('video', cat, key);
      else removeOverlay();
      return;
    }

    if (path.startsWith('/shorts/')) {
      const id = CT.extractVideoId(path);
      const key = 's:' + (id || path);
      if (shownAnyway.has(key)) { removeOverlay(); return; }
      if (state.settings.features.blockShorts) { showOverlay('shorts', 'shorts', key); return; }
      const cat = matchVideoId(id);
      if (cat != null) showOverlay('video', cat, key);
      else removeOverlay();
      return;
    }

    const chMatch = path.match(/^\/(@[^/]+|channel\/UC[A-Za-z0-9_-]{10,})/);
    if (chMatch) {
      const p = CT.parseChannelToken('/' + chMatch[1]);
      const key = 'c:' + (p ? p.value : chMatch[1]);
      if (shownAnyway.has(key)) { removeOverlay(); return; }
      const cat = p ? matchChannel(p.type === 'handle' ? p.value : null, p.type === 'id' ? p.value : null, null) : null;
      if (cat != null) showOverlay('channel', cat, key);
      else removeOverlay();
      return;
    }

    removeOverlay();
  }

  function showOverlay(kind, cat, key) {
    let ov = document.getElementById('ct-overlay');
    if (ov && ov.dataset.key === key) return;
    removeOverlay();

    ov = document.createElement('div');
    ov.id = 'ct-overlay';
    ov.dataset.key = key;

    const card = document.createElement('div');
    card.className = 'ct-overlay-card';

    const icon = document.createElement('div');
    icon.className = 'ct-overlay-icon';
    icon.textContent = kind === 'shorts' ? '🕊️' : '🛡️';

    const title = document.createElement('div');
    title.className = 'ct-overlay-title';
    title.textContent = kind === 'channel' ? L('channelBlockedTitle')
      : kind === 'shorts' ? L('shortsBlockedTitle')
      : L('videoBlockedTitle');

    const reason = document.createElement('div');
    reason.className = 'ct-overlay-reason';
    reason.textContent = kind === 'shorts'
      ? L('shortsBlockedText')
      : `${L('reason')}: ${catLabel(cat)}`;

    const actions = document.createElement('div');
    actions.className = 'ct-overlay-actions';

    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'ct-overlay-btn ct-overlay-primary';
    back.textContent = '← ' + L('goBack');
    back.addEventListener('click', () => {
      if (history.length > 1) history.back();
      else location.assign('https://www.youtube.com/');
    });

    const show = document.createElement('button');
    show.type = 'button';
    show.className = 'ct-overlay-btn';
    show.textContent = L('showAnyway');
    show.addEventListener('click', () => {
      shownAnyway.add(key);
      saveShownAnyway();
      removeOverlay();
      document.querySelectorAll('video').forEach(v => { try { v.play(); } catch (e) {} });
    });

    actions.append(back, show);

    const brand = document.createElement('div');
    brand.className = 'ct-overlay-brand';
    brand.textContent = 'ClearTube · Clear Net Sky';

    card.append(icon, title, reason, actions, brand);
    ov.appendChild(card);
    (document.body || document.documentElement).appendChild(ov);
    overlayActive = true;
    document.querySelectorAll('video').forEach(v => { try { v.pause(); } catch (e) {} });
  }

  function removeOverlay() {
    const ov = document.getElementById('ct-overlay');
    if (ov) ov.remove();
    overlayActive = false;
  }

  /* --------------------------- feature classes --------------------------- */

  function applyFeatureClasses() {
    const root = document.documentElement;
    if (!root) return;
    const on = state && state.settings.enabled;
    const f = (state && state.settings.features) || {};
    root.classList.toggle('ct-no-shorts', !!(on && f.blockShorts));
    root.classList.toggle('ct-no-comments', !!(on && f.hideComments));
    root.classList.toggle('ct-no-home', !!(on && f.hideHomeFeed));
    root.classList.toggle('ct-no-trending', !!(on && f.hideTrending));
  }

  /* ---------------------------- session state ---------------------------- */

  function loadShownAnyway() {
    try {
      return new Set(JSON.parse(sessionStorage.getItem('ct-shown-anyway') || '[]'));
    } catch (e) {
      return new Set();
    }
  }

  function saveShownAnyway() {
    try {
      sessionStorage.setItem('ct-shown-anyway', JSON.stringify([...shownAnyway]));
    } catch (e) { /* ignore */ }
  }
})();
