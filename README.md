<div align="center">

<img src="icons/icon128.png" width="90" alt="ClearTube logo">

# ClearTube

**Clean YouTube extension by Clear Net Sky**

![Version](https://img.shields.io/badge/version-1.0.0-2563eb)
![Manifest](https://img.shields.io/badge/manifest-v3-38bdf8)
![License](https://img.shields.io/badge/license-MIT-green)
![Platform](https://img.shields.io/badge/platform-Chrome-ffdd00)

**[🇬🇧 English](#en--english)** · **[🇷🇺 Русский](#ru--русский)**

</div>

---

# EN — English

A Google Chrome extension that keeps YouTube clean: it blocks unwanted channels, videos and comments using your own lists and preset filter packs. Works only on `www.youtube.com`. Everything is stored locally — no data ever leaves your browser.

> Freedom begins with what you refuse to watch.

## Features

- **8 preset filter packs** — NSFW, AI Trash, Casino & Gambling, Military Propaganda, Religious Sects, Harmful Content, Violence & Gore, Trash Channels. Each pack is a folder with three plain text files.
- **The “I want to be free” button** — turns on every preset category with one click.
- **Custom lists** — your own words, channels and videos on the options page.
- **One-click blocking** — a 🚫 button on every video (on hover), right-click context menu on any link, and a ✕ button on comments that hides the author in every video.
- **Shorts blocking** — the feed, shelves, the sidebar button and `/shorts/` pages.
- **Extras** — hide all comments, the home feed, or Trending.
- **Blocked page overlay** — a blocked video or channel opened directly is covered by an overlay with “Go back” and “Show anyway” buttons.
- **Two UI languages** — English and Russian, switched with one button.
- **Statistics** — a counter of blocked items.
- **Backup** — settings export / import as a single JSON file.

## Installation

1. Download or clone this repository.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select the `ClearTube` folder.
5. Open YouTube — the shield is already working.

## Preset filter packs

Each category is a folder in `filters/` with three files:

```
filters/
├── nsfw/
│   ├── channels.txt   ← channel URLs, @handles or IDs (UC…)
│   ├── videos.txt     ← video URLs or 11-character IDs
│   └── words.txt      ← words and phrases to filter
├── ai-trash/
├── casino/
├── military-propaganda/
├── religious-sects/
├── harmful-content/
├── violence-gore/
└── trash-channels/
```

**File format:** one entry per line; lines starting with `#` are comments; matching is case-insensitive; multi-word phrases are matched as substrings in video titles, channel names and comments.

Edit the files, then reload the extension on `chrome://extensions` (the ↻ button) — the lists apply immediately.

## How to use

- **Popup (extension icon):** master switch, categories, the freedom button 🕊️, extra modes, language, donations.
- **Hover over any video** — a 🚫 button appears: block the video or the whole channel.
- **Right-click** a video or channel link → “ClearTube: block…”.
- **In comments** — the ✕ button next to an author hides them in every video.
- **Options page** (⚙️): your own words / channels / videos, import / export, statistics, preset pack contents.

## Privacy

ClearTube does not collect or transmit any data. There are no servers, no analytics and no telemetry. All lists and settings are stored locally in your browser (`chrome.storage.local`), and the manifest requests access to nothing but `youtube.com`.

## Project structure

```
ClearTube/
├── manifest.json          # Manifest V3
├── background.js          # service worker: rules, context menus
├── shared/common.js       # categories, i18n, parsers
├── content/               # YouTube DOM filtering
├── popup/                 # popup UI
├── options/               # options page
├── filters/               # preset packs (txt)
├── icons/                 # PNG icons
├── docs/                  # project website (GitHub Pages)
└── tools/make-icons.ps1   # icon generator
```

Regenerate icons with: `powershell -ExecutionPolicy Bypass -File tools\make-icons.ps1`

## Support the project

- ☕ [Buy Me a Coffee](https://buymeacoffee.com/aristarh.ucolov)
- 🧡 [DonationAlerts](https://www.donationalerts.com/r/aristarh_ucolov)
- ⭐ GitHub: [github.com/ClearNetSky](https://github.com/ClearNetSky)

## License

MIT © 2026 Clear Net Sky

---

# RU — Русский

Расширение для Google Chrome, которое делает YouTube чистым: блокирует нежелательные каналы, видео и комментарии по вашим спискам и готовым пакетам фильтров. Работает только на `www.youtube.com`. Всё хранится локально — никакие данные никуда не отправляются.

> Свобода начинается с того, что ты отказываешься смотреть.

## Возможности

- **8 готовых категорий фильтров** — NSFW, AI-мусор, Казино и ставки, Военная пропаганда, Религиозные секты, Вредный контент, Насилие и жесть, Треш-каналы. Каждая категория — папка с тремя текстовыми файлами.
- **Кнопка «Я хочу быть свободным»** — включает все категории одним нажатием.
- **Свои списки** — слова, каналы и видео на странице настроек.
- **Блокировка в один клик** — кнопка 🚫 на каждом видео (при наведении), пункт в контекстном меню правой кнопки и кнопка ✕ в комментариях, скрывающая автора во всех видео.
- **Блокировка Shorts** — лента, полки, кнопка в боковом меню и страницы `/shorts/`.
- **Дополнительно** — скрытие всех комментариев, ленты на главной и раздела «В тренде».
- **Оверлей на заблокированных страницах** — открытое напрямую заблокированное видео или канал закрывается оверлеем с кнопками «Назад» и «Показать всё равно».
- **Два языка интерфейса** — русский и английский, переключение одной кнопкой.
- **Статистика** — счётчик заблокированного.
- **Резервная копия** — экспорт и импорт настроек одним JSON-файлом.

## Установка

1. Скачайте или клонируйте этот репозиторий.
2. Откройте `chrome://extensions` в Chrome.
3. Включите **Режим разработчика** (справа сверху).
4. Нажмите **Загрузить распакованное расширение** и выберите папку `ClearTube`.
5. Откройте YouTube — щит уже работает.

## Готовые пакеты фильтров

Каждая категория — это папка в `filters/` с тремя файлами:

```
filters/
├── nsfw/
│   ├── channels.txt   ← URL каналов, @имена или ID (UC…)
│   ├── videos.txt     ← URL видео или 11-символьные ID
│   └── words.txt      ← слова и фразы для фильтра
├── ai-trash/
├── casino/
├── military-propaganda/
├── religious-sects/
├── harmful-content/
├── violence-gore/
└── trash-channels/
```

**Формат файлов:** одна запись на строку; строки, начинающиеся с `#`, — комментарии; регистр не важен; фразы из нескольких слов ищутся как подстрока в названиях видео, именах каналов и комментариях.

Отредактируйте файлы и перезагрузите расширение на `chrome://extensions` (кнопка ↻) — списки применятся сразу.

## Как пользоваться

- **Попап (иконка расширения):** главный выключатель, категории, кнопка свободы 🕊️, дополнительные режимы, язык, донаты.
- **Наведите курсор на любое видео** — появится кнопка 🚫: заблокировать видео или весь канал.
- **Правый клик** по ссылке на видео или канал → «ClearTube: заблокировать…».
- **В комментариях** — кнопка ✕ рядом с автором скрывает его во всех видео.
- **Страница настроек** (⚙️): свои слова / каналы / видео, импорт / экспорт, статистика, содержимое готовых пакетов.

## Приватность

ClearTube не собирает и не отправляет никаких данных. Нет серверов, аналитики и телеметрии. Все списки и настройки хранятся локально в вашем браузере (`chrome.storage.local`), а манифест запрашивает доступ только к `youtube.com`.

## Структура проекта

```
ClearTube/
├── manifest.json          # Manifest V3
├── background.js          # service worker: правила, контекстные меню
├── shared/common.js       # категории, переводы, парсеры
├── content/               # фильтрация DOM YouTube
├── popup/                 # попап
├── options/               # страница настроек
├── filters/               # готовые пакеты (txt)
├── icons/                 # PNG-иконки
├── docs/                  # сайт проекта (GitHub Pages)
└── tools/make-icons.ps1   # генератор иконок
```

Пересоздать иконки: `powershell -ExecutionPolicy Bypass -File tools\make-icons.ps1`

## Поддержать проект

- ☕ [Buy Me a Coffee](https://buymeacoffee.com/aristarh.ucolov)
- 🧡 [DonationAlerts](https://www.donationalerts.com/r/aristarh_ucolov)
- ⭐ GitHub: [github.com/ClearNetSky](https://github.com/ClearNetSky)

## Лицензия

MIT © 2026 Clear Net Sky
