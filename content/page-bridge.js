'use strict';

/**
 * ClearTube — page bridge (runs in the page's MAIN world).
 *
 * YouTube keeps the channel ID (UC…) inside each rendered element's JS data,
 * not in the DOM (links use @handles). This script reads that data directly
 * and stamps the ID onto the element as a data-ct-cid attribute, where the
 * isolated-world content script can see it. Blocking by channel ID is then
 * instant for any list size, with no network lookups.
 */
(() => {
  if (window.top !== window) return;

  const SELECTOR = [
    'ytd-rich-item-renderer',
    'ytd-video-renderer',
    'ytd-compact-video-renderer',
    'ytd-grid-video-renderer',
    'ytd-playlist-video-renderer',
    'ytd-playlist-panel-video-renderer',
    'ytd-channel-renderer',
    'ytd-playlist-renderer',
    'ytd-compact-playlist-renderer',
    'ytd-reel-item-renderer',
    'yt-lockup-view-model'
  ].join(',');

  const UC_RE = /^UC[A-Za-z0-9_-]{22}$/;
  const lastData = new WeakMap();
  let timer = null;

  /** Depth- and budget-limited search for the first UC… browseId/channelId. */
  function findChannelId(node, depth, budget) {
    if (!node || typeof node !== 'object' || depth > 14 || budget.n <= 0) return null;
    budget.n--;
    if (Array.isArray(node)) {
      for (const item of node) {
        const found = findChannelId(item, depth + 1, budget);
        if (found) return found;
      }
      return null;
    }
    const direct = node.browseId || node.channelId;
    if (typeof direct === 'string' && UC_RE.test(direct)) return direct;
    for (const key in node) {
      const v = node[key];
      if (v && typeof v === 'object') {
        const found = findChannelId(v, depth + 1, budget);
        if (found) return found;
      }
    }
    return null;
  }

  function getData(el) {
    try {
      return el.data || (el.polymerController && el.polymerController.data) || null;
    } catch (e) {
      return null;
    }
  }

  function pass() {
    for (const el of document.querySelectorAll(SELECTOR)) {
      const d = getData(el);
      if (!d) continue;
      if (lastData.get(el) === d) continue; // same data object → already stamped
      lastData.set(el, d);
      const cid = findChannelId(d, 0, { n: 600 });
      if (cid) el.setAttribute('data-ct-cid', cid);
      else el.removeAttribute('data-ct-cid');
    }

    // Expose the current watch page's channel id for the overlay check.
    try {
      const wf = document.querySelector('ytd-watch-flexy');
      const cid =
        (wf && wf.playerData && wf.playerData.videoDetails && wf.playerData.videoDetails.channelId) ||
        (window.ytInitialPlayerResponse &&
          window.ytInitialPlayerResponse.videoDetails &&
          window.ytInitialPlayerResponse.videoDetails.channelId);
      if (cid && UC_RE.test(cid)) {
        document.documentElement.setAttribute('data-ct-watch-cid', cid);
      }
    } catch (e) { /* ignore */ }
  }

  function schedule() {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      try { pass(); } catch (e) { /* keep observers alive */ }
    }, 300);
  }

  const start = () => {
    new MutationObserver(schedule).observe(document.documentElement, {
      childList: true,
      subtree: true
    });
    document.addEventListener('yt-navigate-finish', schedule, true);
    setInterval(schedule, 1500); // safety net: data can change without DOM mutations
    schedule();
  };

  if (document.documentElement) start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
