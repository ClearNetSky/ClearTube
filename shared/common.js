'use strict';

/**
 * ClearTube — shared module (categories, i18n, parsing helpers).
 * Loaded by: background service worker (importScripts), content script,
 * popup and options pages (<script> tag).
 */
const CT = (() => {

  const CATEGORIES = [
    { id: 'nsfw',      folder: 'nsfw',                emoji: '🔞' },
    { id: 'ai_trash',  folder: 'ai-trash',            emoji: '🤖' },
    { id: 'casino',    folder: 'casino',              emoji: '🎰' },
    { id: 'military',  folder: 'military-propaganda', emoji: '🪖' },
    { id: 'religion',  folder: 'religious-sects',     emoji: '🙏' },
    { id: 'humanity',  folder: 'harmful-content',     emoji: '⚠️' },
    { id: 'violence',  folder: 'violence-gore',       emoji: '🩸' },
    { id: 'trash',     folder: 'trash-channels',      emoji: '🗑️' }
  ];

  const DEFAULT_SETTINGS = {
    enabled: true,
    language: null, // resolved to 'ru' | 'en' on first run
    categories: Object.fromEntries(CATEGORIES.map(c => [c.id, false])),
    features: {
      blockShorts: false,
      hideComments: false,
      hideHomeFeed: false,
      hideTrending: false
    }
  };

  const LINKS = {
    github: 'https://github.com/ClearNetSky',
    buyMeACoffee: 'https://buymeacoffee.com/aristarh.ucolov',
    donationAlerts: 'https://www.donationalerts.com/r/aristarh_ucolov'
  };

  const I18N = {
    en: {
      appName: 'ClearTube',
      by: 'by Clear Net Sky',
      tagline: 'A clear YouTube — a clear mind',
      protectionOn: 'Protection is ON',
      protectionOff: 'Protection is OFF',
      blockedTotal: 'blocked in total',
      blockedHere: 'on this page',
      categories: 'Filter categories',
      freedom: 'I want to be free',
      freedomActive: 'Freedom mode is ON',
      freedomHint: 'Turns on every preset category at once',
      freedomQuote: 'Freedom begins with what you refuse to watch.',
      features: 'Extras',
      featShorts: 'Block Shorts',
      featComments: 'Hide all comments',
      featHome: 'Hide home feed',
      featTrending: 'Hide Trending',
      myFilters: 'My filters',
      myFiltersHint: 'Your own words, channels and videos',
      manageLists: 'Manage my lists',
      support: 'Support the project',
      donateBanner: 'ClearTube is a free, open-source project. Your support keeps it going.',
      githubNote: 'Open source on GitHub',
      optTitle: 'ClearTube — Settings',
      optWords: 'My blocked words',
      optWordsHint: 'One word or phrase per line. Lines starting with # are ignored.',
      optChannels: 'My blocked channels',
      optChannelsHint: 'Channel URL, @handle, channel ID (UC…) or exact channel name — one per line.',
      optVideos: 'My blocked videos',
      optVideosHint: 'Video URL or 11-character video ID — one per line.',
      save: 'Save',
      saved: 'Saved ✓',
      exportBtn: 'Export backup',
      importBtn: 'Import backup',
      importOk: 'Imported ✓',
      importErr: 'Could not import this file',
      stats: 'Statistics',
      resetStats: 'Reset counter',
      presets: 'Preset filter packs',
      presetsHint: 'Preset lists live in the extension folder: filters/<category>/channels.txt, videos.txt, words.txt. Edit them, then reload the extension on chrome://extensions.',
      words: 'words',
      channels: 'channels',
      videos: 'videos',
      blockVideo: 'Block this video',
      blockChannel: 'Block this channel',
      blockAuthor: 'Hide this author everywhere',
      videoBlockedTitle: 'Video hidden by ClearTube',
      channelBlockedTitle: 'Channel hidden by ClearTube',
      shortsBlockedTitle: 'Shorts are turned off',
      shortsBlockedText: 'You chose to stay away from Shorts. Keep going — your time belongs to you.',
      reason: 'Reason',
      showAnyway: 'Show anyway',
      goBack: 'Go back',
      toastChannel: 'Channel blocked',
      toastVideo: 'Video blocked',
      toastAuthor: 'Author hidden',
      undo: 'Undo',
      ctxBlockChannel: 'ClearTube: block this channel',
      ctxBlockVideo: 'ClearTube: block this video',
      cat_nsfw: 'NSFW',
      cat_ai_trash: 'AI Trash',
      cat_casino: 'Casino & Gambling',
      cat_military: 'Military Propaganda',
      cat_religion: 'Religious Sects',
      cat_humanity: 'Harmful Content',
      cat_violence: 'Violence & Gore',
      cat_trash: 'Trash Channels',
      cat_custom: 'My filter',
      cat_shorts: 'Shorts'
    },
    ru: {
      appName: 'ClearTube',
      by: 'от Clear Net Sky',
      tagline: 'Чистый YouTube — ясный ум',
      protectionOn: 'Защита включена',
      protectionOff: 'Защита выключена',
      blockedTotal: 'заблокировано всего',
      blockedHere: 'на этой странице',
      categories: 'Категории фильтров',
      freedom: 'Я хочу быть свободным',
      freedomActive: 'Режим свободы включён',
      freedomHint: 'Включает сразу все категории',
      freedomQuote: 'Свобода начинается с того, что ты отказываешься смотреть.',
      features: 'Дополнительно',
      featShorts: 'Блокировать Shorts',
      featComments: 'Скрыть все комментарии',
      featHome: 'Скрыть ленту на главной',
      featTrending: 'Скрыть «В тренде»',
      myFilters: 'Мои фильтры',
      myFiltersHint: 'Свои слова, каналы и видео',
      manageLists: 'Управлять списками',
      support: 'Поддержать проект',
      donateBanner: 'ClearTube — бесплатный проект с открытым кодом. Ваша поддержка помогает его развивать.',
      githubNote: 'Открытый код на GitHub',
      optTitle: 'ClearTube — Настройки',
      optWords: 'Мои слова',
      optWordsHint: 'Одно слово или фраза на строку. Строки с # игнорируются.',
      optChannels: 'Мои каналы',
      optChannelsHint: 'URL канала, @имя, ID (UC…) или точное название — по одному на строку.',
      optVideos: 'Мои видео',
      optVideosHint: 'URL видео или 11-символьный ID — по одному на строку.',
      save: 'Сохранить',
      saved: 'Сохранено ✓',
      exportBtn: 'Экспорт настроек',
      importBtn: 'Импорт настроек',
      importOk: 'Импортировано ✓',
      importErr: 'Не удалось импортировать файл',
      stats: 'Статистика',
      resetStats: 'Сбросить счётчик',
      presets: 'Готовые пакеты фильтров',
      presetsHint: 'Списки лежат в папке расширения: filters/<категория>/channels.txt, videos.txt, words.txt. Отредактируйте их и перезагрузите расширение на chrome://extensions.',
      words: 'слов',
      channels: 'каналов',
      videos: 'видео',
      blockVideo: 'Заблокировать это видео',
      blockChannel: 'Заблокировать этот канал',
      blockAuthor: 'Скрыть автора во всех видео',
      videoBlockedTitle: 'Видео скрыто ClearTube',
      channelBlockedTitle: 'Канал скрыт ClearTube',
      shortsBlockedTitle: 'Shorts отключены',
      shortsBlockedText: 'Вы решили держаться подальше от Shorts. Так держать — ваше время принадлежит вам.',
      reason: 'Причина',
      showAnyway: 'Показать всё равно',
      goBack: 'Назад',
      toastChannel: 'Канал заблокирован',
      toastVideo: 'Видео заблокировано',
      toastAuthor: 'Автор скрыт',
      undo: 'Отменить',
      ctxBlockChannel: 'ClearTube: заблокировать канал',
      ctxBlockVideo: 'ClearTube: заблокировать видео',
      cat_nsfw: 'NSFW',
      cat_ai_trash: 'AI-мусор',
      cat_casino: 'Казино и ставки',
      cat_military: 'Военная пропаганда',
      cat_religion: 'Религиозные секты',
      cat_humanity: 'Вредный контент',
      cat_violence: 'Насилие и жесть',
      cat_trash: 'Треш-каналы',
      cat_custom: 'Мой фильтр',
      cat_shorts: 'Shorts'
    }
  };

  function t(lang, key) {
    const table = I18N[lang] || I18N.en;
    return table[key] || I18N.en[key] || key;
  }

  /** NFKC-fold stylized Unicode (𝐚𝐝𝐮𝐥𝐭 → adult), lowercase, unify Cyrillic yo. */
  function normalizeText(s) {
    return String(s || '').normalize('NFKC').toLowerCase().replace(/ё/g, 'е');
  }

  /** Split text into unicode word tokens. */
  function tokenize(s) {
    return normalizeText(s).match(/[\p{L}\p{N}]+/gu) || [];
  }

  /** Parse a .txt list: trim, drop blanks, BOM and # comments. */
  function parseListText(text) {
    return String(text || '')
      .replace(/^﻿/, '')
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(l => l && !l.startsWith('#'));
  }

  /** Extract an 11-char YouTube video id from a URL / href / bare id. */
  function extractVideoId(str) {
    if (!str) return null;
    const s = String(str).trim();
    const m = s.match(/(?:[?&]v=|youtu\.be\/|\/shorts\/|\/embed\/|\/live\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/);
    if (m) return m[1];
    if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
    return null;
  }

  /**
   * Parse a channel reference (URL, @handle, UC… id or plain name).
   * Returns { type: 'handle' | 'id' | 'name', value } or null.
   */
  function parseChannelToken(str) {
    if (!str) return null;
    const s = String(str).trim();
    if (!s) return null;
    let m;
    if (s.startsWith('@')) {
      return { type: 'handle', value: safeDecode(s.slice(1)).toLowerCase() };
    }
    if ((m = s.match(/\/channel\/(UC[A-Za-z0-9_-]{10,})/))) {
      return { type: 'id', value: m[1] };
    }
    if ((m = s.match(/\/@([^/?#\s]+)/))) {
      return { type: 'handle', value: safeDecode(m[1]).toLowerCase() };
    }
    if ((m = s.match(/\/(?:c|user)\/([^/?#\s]+)/))) {
      return { type: 'name', value: normalizeText(safeDecode(m[1])) };
    }
    if (/^UC[A-Za-z0-9_-]{20,}$/.test(s)) {
      return { type: 'id', value: s };
    }
    if (/^https?:\/\//.test(s)) return null; // some other URL — not a channel
    return { type: 'name', value: normalizeText(s) };
  }

  function safeDecode(s) {
    try { return decodeURIComponent(s); } catch (e) { return s; }
  }

  return {
    CATEGORIES,
    DEFAULT_SETTINGS,
    LINKS,
    I18N,
    t,
    normalizeText,
    tokenize,
    parseListText,
    extractVideoId,
    parseChannelToken
  };
})();
