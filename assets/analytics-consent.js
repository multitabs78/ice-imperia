(function () {
  'use strict';

  if (!/^https?:$/.test(window.location.protocol)) return;

  var counterId = 113108880;
  var cookieName = 'ice_analytics_consent';
  var tag;
  var tagReady = false;
  var counterRunning = false;
  var queue;

  function readChoice() {
    var match = document.cookie.match(/(?:^|;\s*)ice_analytics_consent=(allow|deny)(?:;|$)/);
    return match ? match[1] : '';
  }

  function runCounter(method, value) {
    try {
      window.ym(counterId, method, value);
    } catch (error) {
      // Сбой аналитики не должен мешать работе сайта.
    }
  }

  function startCounter() {
    if (counterRunning) return;

    window.disableYaCounter113108880 = false;
    counterRunning = true;

    if (!tag) {
      queue = function () { (queue.a = queue.a || []).push(arguments); };
      window.ym = queue;
      queue.l = Date.now();

      tag = document.createElement('script');
      tag.async = true;
      tag.src = 'https://mc.yandex.ru/metrika/tag.js?id=' + counterId;
      tag.addEventListener('load', function () { tagReady = true; });
      document.head.appendChild(tag);
    }

    runCounter('init', {
      accurateTrackBounce: false,
      clickmap: false,
      disableYtm: true,
      ecommerce: false,
      trackLinks: false,
      webvisor: false
    });
  }

  function stopCounter() {
    window.disableYaCounter113108880 = true;
    if (!counterRunning) return;

    counterRunning = false;
    if (tagReady) runCounter('destruct');
    else queue.a = [];
  }

  var panel = document.createElement('section');
  panel.className = 'analytics-consent';
  panel.id = 'analytics-consent';
  panel.hidden = true;
  panel.setAttribute('aria-labelledby', 'analytics-consent-title');
  panel.innerHTML = [
    '<h2 id="analytics-consent-title">Настройки cookie</h2>',
    '<p>Яндекс Метрика помогает нам узнавать, как люди находят сайт. Включим её только с вашего разрешения.</p>',
    '<a href="privacy.html#cookies">Как мы используем cookie</a>',
    '<div class="analytics-consent__actions">',
    '  <button type="button" data-choice="deny">Отказаться</button>',
    '  <button type="button" data-choice="allow">Разрешить аналитику</button>',
    '</div>',
    '<p data-status role="status" hidden></p>'
  ].join('');
  document.body.appendChild(panel);

  var settings = document.createElement('button');
  settings.type = 'button';
  settings.className = 'footer__legal analytics-consent__settings';
  settings.textContent = 'Настройки cookie';
  settings.setAttribute('aria-controls', panel.id);
  var footer = document.querySelector('.footer__legals');
  if (footer) footer.appendChild(settings);

  function showPanel(open) {
    panel.hidden = !open;
    settings.setAttribute('aria-expanded', String(open));
  }

  function syncCounter() {
    if (readChoice() === 'allow') startCounter();
    else stopCounter();
  }

  var status = panel.querySelector('[data-status]');
  var settingsOpened = false;
  settings.addEventListener('click', function () {
    settingsOpened = panel.hidden;
    showPanel(settingsOpened);
    if (settingsOpened) panel.querySelector('button').focus();
  });

  panel.querySelectorAll('[data-choice]').forEach(function (button) {
    button.addEventListener('click', function () {
      var choice = button.dataset.choice;
      var cookie = cookieName + '=' + choice + '; Max-Age=15552000; Path=/; SameSite=Lax';
      document.cookie = cookie + (window.location.protocol === 'https:' ? '; Secure' : '');
      syncCounter();

      if (choice === 'allow' && readChoice() !== 'allow') {
        status.textContent = 'Браузер не сохранил выбор. Аналитика выключена.';
        status.hidden = false;
        return;
      }

      status.hidden = true;
      showPanel(false);
      if (settingsOpened) settings.focus();
      settingsOpened = false;
    });
  });

  window.iceAnalytics = {
    trackTrial: function () {
      if (counterRunning && readChoice() === 'allow') runCounter('reachGoal', 'trial_submit_success');
    }
  };

  window.addEventListener('pageshow', syncCounter);
  window.addEventListener('focus', syncCounter);
  showPanel(!readChoice());
  syncCounter();
})();
