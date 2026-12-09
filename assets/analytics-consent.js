(function () {
  'use strict';

  if (!/^https?:$/.test(window.location.protocol)) return;

  var counterId = 113108880;
  var cookieName = 'ice_analytics_consent';
  var tag;
  var tagReady = false;
  var counterRunning = false;
  var refusedOnPage = false;
  var queue;

  function readChoice() {
    try {
      var match = document.cookie.match(/(?:^|;\s*)ice_analytics_consent=(allow(?:-[a-z0-9-]+)?|deny)(?:;|$)/);
      return match ? match[1] : '';
    } catch (error) {
      return '';
    }
  }

  function saveChoice(choice) {
    // Новое значение позволяет отличить сохранённое согласие от старой cookie.
    var value = choice === 'allow'
      ? 'allow-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
      : 'deny';
    var cookie = cookieName + '=' + value + '; Max-Age=15552000; Path=/; SameSite=Lax';
    try {
      document.cookie = cookie + (window.location.protocol === 'https:' ? '; Secure' : '');
    } catch (error) {
      return false;
    }
    return readChoice() === value;
  }

  function analyticsAllowed() {
    return !refusedOnPage && readChoice().startsWith('allow');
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
  var main = document.querySelector('main');
  if (main) main.before(panel);
  else document.body.appendChild(panel);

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
    if (analyticsAllowed()) startCounter();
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
      var denied = button.dataset.choice === 'deny';
      if (denied) {
        refusedOnPage = true;
        stopCounter();
      }

      if (!saveChoice(button.dataset.choice)) {
        refusedOnPage = true;
        stopCounter();
        status.textContent = denied
          ? 'Аналитика выключена на этой странице. Браузер не сохранил ваш выбор'
          : 'Браузер не сохранил выбор. Аналитика выключена.';
        status.hidden = false;
        return;
      }

      if (!denied) {
        refusedOnPage = false;
        syncCounter();
      }

      status.hidden = true;
      showPanel(false);
      if (settingsOpened) settings.focus();
      settingsOpened = false;
    });
  });

  window.iceAnalytics = {
    trackTrial: function () {
      if (counterRunning && analyticsAllowed()) runCounter('reachGoal', 'trial_submit_success');
    }
  };

  window.addEventListener('pageshow', syncCounter);
  window.addEventListener('focus', syncCounter);
  showPanel(!readChoice());
  syncCounter();
})();
