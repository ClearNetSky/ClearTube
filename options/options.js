'use strict';

/* ClearTube options page logic */

let settings = null;

document.addEventListener('DOMContentLoaded', init);

async function init() {
  const data = await chrome.storage.local.get(['settings', 'userWords', 'userChannels', 'userVideos', 'stats']);
  settings = data.settings || JSON.parse(JSON.stringify(CT.DEFAULT_SETTINGS));
  if (settings.language !== 'ru' && settings.language !== 'en') settings.language = 'en';

  fillArea('wordsArea', data.userWords);
  fillArea('channelsArea', data.userChannels);
  fillArea('videosArea', data.userVideos);
  document.getElementById('statTotal').textContent =
    formatNum((data.stats && data.stats.totalBlocked) || 0);

  wire();
  render();
  renderPresets();
}

function L(key) {
  return CT.t(settings.language, key);
}

function formatNum(n) {
  return new Intl.NumberFormat(settings.language === 'ru' ? 'ru-RU' : 'en-US').format(n);
}

function fillArea(id, arr) {
  document.getElementById(id).value = (Array.isArray(arr) ? arr : []).join('\n');
}

function readArea(id) {
  return document.getElementById(id).value
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l && !l.startsWith('#'));
}

/* ------------------------------- render ------------------------------- */

function render() {
  document.title = L('optTitle');
  document.getElementById('pageTitle').textContent = L('optTitle');
  document.getElementById('langBtn').textContent = settings.language === 'ru' ? '🌐 RU' : '🌐 EN';

  document.getElementById('wordsHdr').textContent = L('optWords');
  document.getElementById('wordsHint').textContent = L('optWordsHint');
  document.getElementById('channelsHdr').textContent = L('optChannels');
  document.getElementById('channelsHint').textContent = L('optChannelsHint');
  document.getElementById('videosHdr').textContent = L('optVideos');
  document.getElementById('videosHint').textContent = L('optVideosHint');

  document.getElementById('saveBtn').textContent = L('save');
  document.getElementById('exportBtn').textContent = '⬇️ ' + L('exportBtn');
  document.getElementById('importBtn').textContent = '⬆️ ' + L('importBtn');
  document.getElementById('statsHdr').textContent = L('stats');
  document.getElementById('statTotalLbl').textContent = L('blockedTotal');
  document.getElementById('resetStatsBtn').textContent = L('resetStats');
  document.getElementById('presetsHdr').textContent = L('presets');
  document.getElementById('presetsHint').textContent = L('presetsHint');

  updateCounts();

  document.getElementById('bmcLink').href = CT.LINKS.buyMeACoffee;
  document.getElementById('daLink').href = CT.LINKS.donationAlerts;
  document.getElementById('ghLink').href = CT.LINKS.github;
}

function updateCounts() {
  document.getElementById('wordsCount').textContent = `(${readArea('wordsArea').length})`;
  document.getElementById('channelsCount').textContent = `(${readArea('channelsArea').length})`;
  document.getElementById('videosCount').textContent = `(${readArea('videosArea').length})`;
}

async function renderPresets() {
  const presets = await new Promise(resolve => {
    chrome.runtime.sendMessage({ type: 'getPresets' }, res => {
      void chrome.runtime.lastError;
      resolve(res || {});
    });
  });

  const list = document.getElementById('presetList');
  list.textContent = '';

  for (const cat of CT.CATEGORIES) {
    const p = presets[cat.id] || { channels: [], videos: [], words: [] };

    const details = document.createElement('details');
    details.className = 'preset-item';

    const summary = document.createElement('summary');
    const emoji = document.createElement('span');
    emoji.textContent = cat.emoji;
    const name = document.createElement('span');
    name.textContent = L('cat_' + cat.id);
    const counts = document.createElement('span');
    counts.className = 'preset-counts';
    counts.textContent =
      `${p.words.length} ${L('words')} · ${p.channels.length} ${L('channels')} · ${p.videos.length} ${L('videos')}`;
    summary.append(emoji, name, counts);

    const body = document.createElement('div');
    body.className = 'preset-body';
    const pre = document.createElement('pre');
    pre.textContent = [
      `# words.txt (${p.words.length})`, ...p.words, '',
      `# channels.txt (${p.channels.length})`, ...p.channels, '',
      `# videos.txt (${p.videos.length})`, ...p.videos
    ].join('\n');
    body.appendChild(pre);

    details.append(summary, body);
    list.appendChild(details);
  }
}

/* ------------------------------- actions ------------------------------- */

function wire() {
  document.getElementById('langBtn').addEventListener('click', async () => {
    settings.language = settings.language === 'ru' ? 'en' : 'ru';
    await chrome.storage.local.set({ settings });
    render();
    renderPresets();
  });

  document.getElementById('saveBtn').addEventListener('click', saveLists);

  for (const id of ['wordsArea', 'channelsArea', 'videosArea']) {
    document.getElementById(id).addEventListener('input', updateCounts);
  }
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      saveLists();
    }
  });

  document.getElementById('exportBtn').addEventListener('click', exportBackup);
  document.getElementById('importBtn').addEventListener('click', () =>
    document.getElementById('importFile').click());
  document.getElementById('importFile').addEventListener('change', importBackup);

  document.getElementById('resetStatsBtn').addEventListener('click', async () => {
    await chrome.storage.local.set({ stats: { totalBlocked: 0 } });
    document.getElementById('statTotal').textContent = '0';
  });
}

async function saveLists() {
  await chrome.storage.local.set({
    userWords: readArea('wordsArea'),
    userChannels: readArea('channelsArea'),
    userVideos: readArea('videosArea')
  });
  flashSaved(L('saved'));
}

function flashSaved(text) {
  const mark = document.getElementById('savedMark');
  mark.textContent = text;
  setTimeout(() => { mark.textContent = ''; }, 2500);
}

async function exportBackup() {
  const data = await chrome.storage.local.get(['settings', 'userWords', 'userChannels', 'userVideos']);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'cleartube-backup.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

async function importBackup(e) {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const patch = {};
    if (data.settings && typeof data.settings === 'object') patch.settings = data.settings;
    for (const key of ['userWords', 'userChannels', 'userVideos']) {
      if (Array.isArray(data[key])) patch[key] = data[key].map(String);
    }
    if (!Object.keys(patch).length) throw new Error('empty backup');
    await chrome.storage.local.set(patch);
    const fresh = await chrome.storage.local.get(['settings', 'userWords', 'userChannels', 'userVideos']);
    settings = fresh.settings || settings;
    fillArea('wordsArea', fresh.userWords);
    fillArea('channelsArea', fresh.userChannels);
    fillArea('videosArea', fresh.userVideos);
    render();
    renderPresets();
    flashSaved(L('importOk'));
  } catch (err) {
    flashSaved(L('importErr'));
  }
}
