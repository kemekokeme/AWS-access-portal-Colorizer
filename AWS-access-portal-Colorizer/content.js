(function () {
  'use strict';
  const STORAGE_PREFIX = 'awscc_';
  const DISABLED_PREFIX = 'awsccd_';
  const STYLE_ID = 'awscc-injected-style';
  const DATA_ATTR = 'data-awscc-colored';
  const KNOWN_SELECTORS = [
    '#awsc-nav-bar',
    '#nav-bar',
    '[data-testid="awsc-nav-bar"]',
    '[data-analytics-id="nav-bar"]',
  ];

  function findNavBar() {
    for (const sel of KNOWN_SELECTORS) {
      const el = document.querySelector(sel);
      if (el) return el;
    }

    const probeY = 24;
    const probeXList = [
      Math.round(window.innerWidth * 0.1),
      Math.round(window.innerWidth * 0.5),
      Math.round(window.innerWidth * 0.9),
    ];

    for (const px of probeXList) {
      let el = document.elementFromPoint(px, probeY);
      while (el && el !== document.documentElement) {
        const rect = el.getBoundingClientRect();
        if (
          rect.width >= window.innerWidth * 0.7 &&
          rect.top <= 10 &&
          rect.height > 20 &&
          rect.height < 130
        ) {
          return el;
        }
        el = el.parentElement;
      }
    }

    return null;
  }

  let _currentColor = null;

  function applyColor(color) {
    _currentColor = color || null;

    let styleEl = document.getElementById(STYLE_ID);

    if (!color) {
      if (styleEl) styleEl.remove();
      document.querySelectorAll('[' + DATA_ATTR + ']').forEach(function (el) {
        el.removeAttribute(DATA_ATTR);
        el.style.removeProperty('background-color');
      });
      return;
    }

    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = STYLE_ID;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = '[' + DATA_ATTR + '] { background-color: ' + color + ' !important; }';

    const nav = findNavBar();
    if (nav) {
      nav.setAttribute(DATA_ATTR, 'true');
      nav.style.setProperty('background-color', color, 'important');
      if (nav.firstElementChild) {
        nav.firstElementChild.style.setProperty('background-color', color, 'important');
      }
    }
  }

  var _reapplyObserver = null;

  function startReapplyObserver() {
    if (_reapplyObserver) return;
    _reapplyObserver = new MutationObserver(function () {
      if (!_currentColor) return;
      var nav = findNavBar();
      if (nav && !nav.hasAttribute(DATA_ATTR)) {
        applyColor(_currentColor);
      }
    });
    _reapplyObserver.observe(document.documentElement, {
      attributes: true,
      childList: true,
      subtree: true,
      attributeFilter: [DATA_ATTR, 'style', 'class'],
    });
  }

  function extractAccountInfo() {
    var html = document.documentElement.innerHTML;
    var text = document.body ? document.body.innerText : '';

    var arnPattern =
      /arn:aws:(?:sts|iam)::(\d{12}):(?:assumed-role|role)\/(AWSReservedSSO_[A-Za-z0-9_]+(?:\/[A-Za-z0-9._@-]+)?)/;
    var arnMatch = html.match(arnPattern) || text.match(arnPattern);
    if (arnMatch) {
      return { accountId: arnMatch[1], roleName: arnMatch[2] };
    }

    var rolePattern = /AWSReservedSSO_[A-Za-z0-9_]+(?:\/[A-Za-z0-9._@-]+)?/;
    var roleMatch = text.match(rolePattern) || html.match(rolePattern);

    var accountPattern = /\b(\d{12})\b/;
    var accountMatch = text.match(accountPattern) || html.match(accountPattern);

    return {
      accountId: accountMatch ? accountMatch[1] : null,
      roleName: roleMatch ? roleMatch[0] : null,
    };
  }

  function makeStorageKey(accountId, roleName) {
    return STORAGE_PREFIX + accountId + '_' + roleName;
  }

  function loadAndApplyColor() {
    var info = extractAccountInfo();
    if (!info.accountId) return;

    var exactColorKey = info.roleName ? makeStorageKey(info.accountId, info.roleName) : null;
    var wildcardColorKey = makeStorageKey(info.accountId, '*');
    var exactDisabledKey = exactColorKey ? DISABLED_PREFIX + info.accountId + '_' + info.roleName : null;
    var wildcardDisabledKey = DISABLED_PREFIX + info.accountId + '_*';

    var keysToFetch = [wildcardColorKey, wildcardDisabledKey];
    if (exactColorKey) keysToFetch.push(exactColorKey, exactDisabledKey);

    chrome.storage.sync.get(keysToFetch, function (result) {
      var colorToApply = null;
      var disabledKeyToCheck = null;

      if (exactColorKey && result[exactColorKey]) {
        colorToApply = result[exactColorKey];
        disabledKeyToCheck = exactDisabledKey;
      } else if (result[wildcardColorKey]) {
        colorToApply = result[wildcardColorKey];
        disabledKeyToCheck = wildcardDisabledKey;
      }

      if (!colorToApply) return;

      if (disabledKeyToCheck && result[disabledKeyToCheck]) {
        applyColor('');
      } else {
        applyColor(colorToApply);
        startReapplyObserver();
      }
    });
  }

  chrome.runtime.onMessage.addListener(function (message, _sender, sendResponse) {
    if (message.action === 'getAccountInfo') {
      sendResponse(extractAccountInfo());
    } else if (message.action === 'applyColor') {
      applyColor(message.color);
      if (message.color) startReapplyObserver();
      sendResponse({ success: true });
    }
  });

  function init() {
    function tryApply() {
      if (findNavBar()) {
        loadAndApplyColor();
        return true;
      }
      return false;
    }

    if (!tryApply()) {
      var waitObserver = new MutationObserver(function () {
        if (tryApply()) {
          waitObserver.disconnect();
        }
      });
      waitObserver.observe(document.documentElement, { childList: true, subtree: true });
      setTimeout(function () { waitObserver.disconnect(); }, 15000);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
