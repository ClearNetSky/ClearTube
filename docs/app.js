'use strict';

/* ClearTube site — language switching (RU / EN) */

(function () {
  var TITLES = {
    ru: 'ClearTube — чистый YouTube',
    en: 'ClearTube — a clean YouTube'
  };

  function currentLang() {
    var saved = null;
    try { saved = localStorage.getItem('ct-site-lang'); } catch (e) {}
    if (saved === 'ru' || saved === 'en') return saved;
    var nav = (navigator.language || 'en').toLowerCase();
    return nav.indexOf('ru') === 0 ? 'ru' : 'en';
  }

  function setLang(lang) {
    document.documentElement.setAttribute('data-lang', lang);
    document.documentElement.setAttribute('lang', lang);
    document.title = TITLES[lang];
    try { localStorage.setItem('ct-site-lang', lang); } catch (e) {}
    var buttons = document.querySelectorAll('[data-set-lang]');
    for (var i = 0; i < buttons.length; i++) {
      var b = buttons[i];
      b.classList.toggle('active', b.getAttribute('data-set-lang') === lang);
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    setLang(currentLang());
    var buttons = document.querySelectorAll('[data-set-lang]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].addEventListener('click', function (e) {
        setLang(e.currentTarget.getAttribute('data-set-lang'));
      });
    }
  });
})();
