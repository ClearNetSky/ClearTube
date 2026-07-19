'use strict';

/* ClearTube popup logic */

let settings = null;

const FEATURES = [
  { id: 'blockShorts', labelKey: 'featShorts', emoji: '📱' },
  { id: 'hideComments', labelKey: 'featComments', emoji: '💬' },
  { id: 'hideHomeFeed', labelKey: 'featHome', emoji: '🏠' },
  { id: 'hideTrending', labelKey: 'featTrending', emoji: '🔥' }
];

document.addEventListener('DOMContentLoaded', init);

async function init() {
  const data = await chrome.storage.local.get(['settings', 'stats']);
  settings = data.settings || JSON.parse(JSON.stringify(CT.DEFAULT_SETTINGS));
  if (settings.language !== 'ru' && settings.language !== 'en') settings.language = 'en';

  document.getElementById('statTotal').textContent =
    formatNum((data.stats && data.stats.totalBlocked) || 0);

  wireStatic();
  render();
  fetchTabCount();
}

function L(key) {
  return CT.t(settings.language, key);
}

function formatNum(n) {
  return new Intl.NumberFormat(settings.language === 'ru' ? 'ru-RU' : 'en-US').format(n);
}

function save() {
  return chrome.storage.local.set({ settings });
}

/* ------------------------------- render ------------------------------- */

function render() {
  document.getElementById('byLabel').textContent = L('by');
  document.getElementById('tagline').textContent = L('tagline');
  document.getElementById('langBtn').textContent = settings.language === 'ru' ? '🌐 RU' : '🌐 EN';

  const masterToggle = document.getElementById('masterToggle');
  masterToggle.checked = settings.enabled;
  document.getElementById('masterLabel').textContent =
    settings.enabled ? L('protectionOn') : L('protectionOff');
  document.querySelector('.master-card').classList.toggle('off', !settings.enabled);

  document.getElementById('statTotalLbl').textContent = L('blockedTotal');
  document.getElementById('statTabLbl').textContent = L('blockedHere');
  document.getElementById('catHdr').textContent = L('categories');
  document.getElementById('featHdr').textContent = L('features');
  document.getElementById('mfHdr').textContent = L('myFilters');
  document.getElementById('mfHint').textContent = L('myFiltersHint');
  document.getElementById('manageBtn').textContent = L('manageLists');
  document.getElementById('supHdr').textContent = L('support');
  document.getElementById('ghLabel').textContent = L('githubNote');

  renderCategories();
  renderFeatures();
}

function renderCategories() {
  const grid = document.getElementById('catGrid');
  grid.textContent = '';

  const allOn = CT.CATEGORIES.every(c => settings.categories[c.id]);

  CT.CATEGORIES.forEach((cat, i) => {
    // The freedom button sits in the middle of the category grid.
    if (i === 4) grid.appendChild(freedomButton(allOn));
    grid.appendChild(categoryCard(cat));
  });
}

function categoryCard(cat) {
  const on = !!settings.categories[cat.id];
  const card = document.createElement('div');
  card.className = 'cat-card' + (on ? ' on' : '');
  card.setAttribute('role', 'switch');
  card.setAttribute('aria-checked', String(on));
  card.tabIndex = 0;

  const emoji = document.createElement('span');
  emoji.className = 'cat-emoji';
  emoji.textContent = cat.emoji;

  const name = document.createElement('span');
  name.className = 'cat-name';
  name.textContent = L('cat_' + cat.id);

  const sw = document.createElement('span');
  sw.className = 'switch';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = on;
  input.tabIndex = -1;
  const slider = document.createElement('span');
  slider.className = 'slider';
  sw.append(input, slider);

  const toggle = async () => {
    settings.categories[cat.id] = !settings.categories[cat.id];
    await save();
    render();
  };
  card.addEventListener('click', toggle);
  card.addEventListener('keydown', e => {
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); }
  });

  card.append(emoji, name, sw);
  return card;
}

function freedomButton(allOn) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'freedom' + (allOn ? ' active' : '');

  const title = document.createElement('span');
  title.className = 'f-title';
  title.textContent = allOn ? '✓ ' + L('freedomActive') : '🕊️ ' + L('freedom');

  const sub = document.createElement('span');
  sub.className = 'f-sub';
  sub.textContent = allOn ? L('freedomQuote') : L('freedomHint');

  btn.append(title, sub);
  btn.addEventListener('click', async () => {
    const next = !allOn;
    for (const c of CT.CATEGORIES) settings.categories[c.id] = next;
    if (next) settings.enabled = true;
    await save();
    render();
  });
  return btn;
}

function renderFeatures() {
  const list = document.getElementById('featList');
  list.textContent = '';
  for (const f of FEATURES) {
    const row = document.createElement('label');
    row.className = 'feat-row';

    const name = document.createElement('span');
    name.className = 'feat-name';
    name.textContent = `${f.emoji} ${L(f.labelKey)}`;

    const sw = document.createElement('span');
    sw.className = 'switch';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = !!settings.features[f.id];
    input.addEventListener('change', async () => {
      settings.features[f.id] = input.checked;
      await save();
    });
    const slider = document.createElement('span');
    slider.className = 'slider';
    sw.append(input, slider);

    row.append(name, sw);
    list.appendChild(row);
  }
}

/* ------------------------------- wiring ------------------------------- */

function wireStatic() {
  document.getElementById('masterToggle').addEventListener('change', async e => {
    settings.enabled = e.target.checked;
    await save();
    render();
  });

  document.getElementById('langBtn').addEventListener('click', async () => {
    settings.language = settings.language === 'ru' ? 'en' : 'ru';
    await save();
    render();
  });

  document.getElementById('optionsBtn').addEventListener('click', () => chrome.runtime.openOptionsPage());
  document.getElementById('manageBtn').addEventListener('click', () => chrome.runtime.openOptionsPage());

  document.getElementById('bmcLink').href = CT.LINKS.buyMeACoffee;
  document.getElementById('daLink').href = CT.LINKS.donationAlerts;
  document.getElementById('ghLink').href = CT.LINKS.github;
}

async function fetchTabCount() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) return;
    chrome.tabs.sendMessage(tab.id, { type: 'getTabStats' }, res => {
      void chrome.runtime.lastError;
      if (res && typeof res.count === 'number') {
        document.getElementById('statTab').textContent = formatNum(res.count);
      }
    });
  } catch (e) { /* not a YouTube tab */ }
}
