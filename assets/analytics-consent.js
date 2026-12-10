(function () {
  'use strict';

  if (!/^https?:$/.test(window.location.protocol)) return;

  var counterId = 113108880;
  var storageKey = 'cookie_consent';
  var tag;
  var tagReady = false;
  var counterRunning = false;
  var refusedOnPage = false;
  var queue;

  function readChoice() {
    try {
      var choice = localStorage.getItem(storageKey);
      if (choice !== null) return choice === 'accepted' || choice === 'declined' ? choice : '';

      // Не переносим старый выбор в localStorage: браузер сам учитывает срок cookie.
      var legacy = document.cookie.match(/(?:^|;\s*)ice_analytics_consent=(allow(?:-[a-z0-9-]+)?|deny)(?:;|$)/);
      if (!legacy) return '';
      return legacy[1] === 'deny' ? 'declined' : 'accepted';
    } catch (error) {
      return '';
    }
  }

  function saveChoice(choice) {
    try {
      localStorage.setItem(storageKey, choice);
      return localStorage.getItem(storageKey) === choice;
    } catch (error) {
      return false;
    }
  }

  function analyticsAllowed() {
    return !refusedOnPage && readChoice() === 'accepted';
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
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Использование cookie');
  panel.setAttribute('aria-live', 'polite');
  panel.innerHTML = [
    '<p><span data-message>Мы используем cookie, чтобы сайт работал удобнее.</span> <a href="privacy.html#cookies">Подробнее</a></p>',
    '<div class="analytics-consent__actions">',
    '  <button type="button" class="analytics-consent__accept" data-choice="accepted">Хорошо</button>',
    '  <button type="button" data-choice="declined">Не нужно</button>',
    '</div>'
  ].join('');

  var settings = document.createElement('button');
  settings.type = 'button';
  settings.className = 'footer__legal analytics-consent__settings';
  settings.textContent = 'Настройки cookie';
  settings.setAttribute('aria-expanded', 'false');
  var footer = document.querySelector('.footer__legals');
  if (footer) footer.appendChild(settings);

  var notice = panel.querySelector('[data-message]');
  var defaultMessage = notice.textContent;
  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var showTimer;
  var removeTimer;
  var openedFromFooter = false;

  function openPanel(fromFooter) {
    window.clearTimeout(showTimer);
    window.clearTimeout(removeTimer);
    openedFromFooter = fromFooter;
    notice.textContent = defaultMessage;
    panel.inert = false;
    if (settings.isConnected) settings.after(panel);
    else document.body.appendChild(panel);
    settings.setAttribute('aria-controls', panel.id);
    settings.setAttribute('aria-expanded', 'true');

    if (motion.matches) {
      panel.classList.add('is-visible');
    } else {
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(function () {
          if (panel.isConnected && !panel.inert) panel.classList.add('is-visible');
        });
      });
    }
  }

  function closePanel() {
    if (openedFromFooter && panel.contains(document.activeElement)) settings.focus({ preventScroll: true });
    panel.inert = true;
    panel.classList.remove('is-visible');
    settings.setAttribute('aria-expanded', 'false');
    settings.removeAttribute('aria-controls');
    if (motion.matches) panel.remove();
    else removeTimer = window.setTimeout(function () { panel.remove(); }, 200);
  }

  function syncCounter() {
    if (analyticsAllowed()) startCounter();
    else stopCounter();
  }

  function schedulePanel() {
    if (readChoice() || panel.isConnected) return;
    showTimer = window.setTimeout(function () {
      if (!readChoice()) openPanel(false);
    }, 2000);
  }

  settings.addEventListener('click', function () {
    if (panel.isConnected && !panel.inert) closePanel();
    else openPanel(true);
  });

  panel.querySelectorAll('[data-choice]').forEach(function (button) {
    button.addEventListener('click', function () {
      var choice = button.dataset.choice;
      if (choice === 'declined') {
        refusedOnPage = true;
        stopCounter();
      }

      if (!saveChoice(choice)) {
        refusedOnPage = true;
        stopCounter();
        notice.textContent = 'Выбор не сохранён. Аналитика выключена.';
        return;
      }

      refusedOnPage = choice === 'declined';
      syncCounter();
      closePanel();
    });
  });

  window.iceAnalytics = {
    trackTrial: function () {
      if (counterRunning && analyticsAllowed()) runCounter('reachGoal', 'trial_submit_success');
    }
  };

  window.addEventListener('pageshow', syncCounter);
  window.addEventListener('focus', syncCounter);
  window.addEventListener('storage', function (event) {
    if (event.key === storageKey || event.key === null) syncCounter();
  });
  if (document.readyState === 'complete') schedulePanel();
  else window.addEventListener('load', schedulePanel, { once: true });
  syncCounter();
})();
