(function () {
  'use strict';

  function byId(id) { return document.getElementById(id); }
  function queryAll(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }
  function addEvent(element, type, handler) {
    if (element && element.addEventListener) element.addEventListener(type, handler, false);
  }
  function closestElement(element, selector) {
    while (element && element !== document) {
      if (element.matches && element.matches(selector)) return element;
      element = element.parentNode;
    }
    return null;
  }

  var state = { apps: [], page: 'home', version: '1.0.0', toastTimer: null };
  var labels = {
    home: ['SEU ESPAÇO DIGITAL', 'Início'],
    apps: ['BIBLIOTECA', 'Aplicativos'],
    device: ['INFORMAÇÕES DO SISTEMA', 'Dispositivo'],
    settings: ['PERSONALIZAÇÃO', 'Configurações']
  };

  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/[&<>"']/g, function (character) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
      });
  }

  function showToast(message) {
    var toast = byId('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { toast.classList.remove('show'); }, 2600);
  }

  function goPage(page, shouldFocus) {
    if (!labels[page]) return;
    state.page = page;

    queryAll('.page').forEach(function (element) {
      element.classList.toggle('active', element.id === 'page-' + page);
    });
    queryAll('.nav-item').forEach(function (element) {
      element.classList.toggle('active', element.getAttribute('data-page') === page);
    });

    if (byId('page-eyebrow')) byId('page-eyebrow').textContent = labels[page][0];
    if (byId('page-title')) byId('page-title').textContent = labels[page][1];

    if (shouldFocus !== false) {
      var nav = document.querySelector('.nav-item[data-page="' + page + '"]');
      if (nav) nav.focus();
    }
  }

  function parseBridgeResult(value) {
    if (typeof value === 'string') {
      try { return JSON.parse(value); } catch (error) { return null; }
    }
    return value;
  }

  function iconMarkup(app) {
    if (app.icon && typeof app.icon === 'string' && app.icon.indexOf('data:image') === 0) {
      return '<img class="app-icon" alt="" src="' + escapeHtml(app.icon) + '">';
    }
    var name = app.name || app.label || '?';
    return '<div class="app-icon-fallback" aria-hidden="true">' +
      escapeHtml(String(name).trim().charAt(0).toUpperCase() || '?') + '</div>';
  }

  function appCard(app) {
    var name = escapeHtml(app.name || app.label || 'Aplicativo');
    var packageName = escapeHtml(app.packageName || app.package || '');
    var activityName = escapeHtml(app.activityName || app.activity || '');
    return '<button class="app-card" type="button" data-package="' + packageName +
      '" data-activity="' + activityName + '" aria-label="Abrir ' + name + '">' +
      iconMarkup(app) + '<span class="app-name">' + name + '</span></button>';
  }

  function renderApps() {
    var search = byId('app-search');
    var query = search ? search.value.trim().toLocaleLowerCase('pt-BR') : '';
    var filtered = state.apps.filter(function (app) {
      return String(app.name || app.label || '').toLocaleLowerCase('pt-BR').indexOf(query) !== -1;
    });
    var all = byId('all-apps');
    var home = byId('home-apps');

    if (all) all.innerHTML = filtered.length ? filtered.map(appCard).join('') :
      '<div class="empty-state">Nenhum aplicativo encontrado.</div>';

    if (home) {
      var featured = state.apps.slice(0, 4);
      home.innerHTML = featured.length ? featured.map(appCard).join('') :
        '<div class="empty-state">Nenhum aplicativo foi encontrado na TV.</div>';
    }
  }

  function loadApps() {
    var label = byId('connection-label');

    if (!window.Android || typeof window.Android.getApps !== 'function') {
      state.apps = [];
      renderApps();
      if (label) label.textContent = 'Interface aberta no navegador';
      if (byId('all-apps')) byId('all-apps').innerHTML =
        '<div class="empty-state">Abra o NOVA TV instalado na TV Box para carregar os aplicativos.</div>';
      if (byId('home-apps')) byId('home-apps').innerHTML =
        '<div class="empty-state">Os aplicativos instalados aparecerão aqui.</div>';
      return;
    }

    try {
      var result = parseBridgeResult(window.Android.getApps());
      if (!result || Object.prototype.toString.call(result) !== '[object Array]') {
        throw new Error('Resposta inválida da ponte Android');
      }
      state.apps = result;
      state.apps.sort(function (a, b) {
        return String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR');
      });
      renderApps();
      if (label) label.textContent = 'TV conectada · ' + state.apps.length + ' aplicativos';
    } catch (error) {
      if (label) label.textContent = 'Falha ao consultar aplicativos';
      if (byId('all-apps')) byId('all-apps').innerHTML =
        '<div class="empty-state">Não foi possível ler os aplicativos. Reinicie o NOVA TV.</div>';
      if (window.console) console.log('NOVA getApps:', error);
    }
  }

  function launchApp(button) {
    var packageName = button.getAttribute('data-package');
    var activityName = button.getAttribute('data-activity');
    if (!packageName) { showToast('Pacote do aplicativo não encontrado.'); return; }

    try {
      if (window.Android && typeof window.Android.launchApp === 'function') {
        var result = window.Android.launchApp(packageName, activityName || '');
        if (result === false) showToast('Não foi possível abrir o aplicativo.');
      } else showToast('Abra pelo aplicativo NOVA TV da sua TV Box.');
    } catch (error) {
      showToast('Erro ao iniciar o aplicativo.');
      if (window.console) console.log('NOVA launchApp:', error);
    }
  }

  function loadDevice() {
    var target = byId('device-details');
    if (!target) return;
    var info = {};

    try {
      if (window.Android && typeof window.Android.getDeviceInfo === 'function') {
        info = parseBridgeResult(window.Android.getDeviceInfo()) || {};
      }
    } catch (error) {
      if (window.console) console.log('NOVA getDeviceInfo:', error);
    }

    var values = [
      ['Modelo', info.model || info.device || 'Não identificado'],
      ['Android', info.android || info.androidVersion || info.version || 'Não identificado'],
      ['Fabricante', info.manufacturer || 'Não identificado'],
      ['Resolução', info.resolution || 'Não identificada']
    ];

    target.innerHTML = values.map(function (item) {
      return '<div class="detail-item"><span>' + escapeHtml(item[0]) +
        '</span><strong>' + escapeHtml(item[1]) + '</strong></div>';
    }).join('');
  }

  function updateClock() {
    var now = new Date();
    if (byId('clock')) byId('clock').textContent =
      now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Recife' });
    if (byId('date')) byId('date').textContent =
      now.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', timeZone: 'America/Recife' });
  }

  function loadVersion() {
    var request = new XMLHttpRequest();
    request.open('GET', 'version.json?update=' + new Date().getTime(), true);
    request.onreadystatechange = function () {
      if (request.readyState !== 4) return;
      if (request.status >= 200 && request.status < 300) {
        try {
          var data = JSON.parse(request.responseText);
          if (data && data.version) state.version = String(data.version);
        } catch (error) {}
      }
      if (byId('version-label')) byId('version-label').textContent = 'Versão ' + state.version;
      if (byId('footer-version')) byId('footer-version').textContent = 'v' + state.version;
    };
    request.onerror = function () {
      if (byId('version-label')) byId('version-label').textContent = 'Versão ' + state.version;
    };
    request.send();
  }

  function visibleFocusable() {
    var page = byId('page-' + state.page);
    var items = queryAll('button:not([disabled]), input:not([disabled])', page);
    return items.filter(function (item) {
      return item.offsetWidth > 0 && item.offsetHeight > 0;
    });
  }

  function moveFocus(direction) {
    var active = document.activeElement;
    var isTile = active && active.classList && active.classList.contains('launcher-tile');
    var isNav = active && active.classList && active.classList.contains('nav-item');

    // Menu principal: navegação fixa em 3 colunas por 2 linhas.
    if (isTile) {
      var tiles = queryAll('.launcher-tile');
      var tileIndex = tiles.indexOf(active);
      var col = tileIndex % 3;
      var row = Math.floor(tileIndex / 3);
      var nextIndex = tileIndex;
      if (direction === 'left' && col > 0) nextIndex--;
      else if (direction === 'right' && col < 2) nextIndex++;
      else if (direction === 'up' && row > 0) nextIndex -= 3;
      else if (direction === 'down' && row < 1) nextIndex += 3;
      if (nextIndex !== tileIndex && tiles[nextIndex]) tiles[nextIndex].focus();
      return;
    }

    // Barra inferior: esquerda/direita percorrem os atalhos.
    if (isNav) {
      var navItems = queryAll('.nav-item');
      var navIndex = navItems.indexOf(active);
      if (direction === 'left' && navIndex > 0) navItems[navIndex - 1].focus();
      else if (direction === 'right' && navIndex < navItems.length - 1) navItems[navIndex + 1].focus();
      else if (direction === 'up' && state.page === 'home') {
        var firstTile = document.querySelector('.launcher-tile');
        if (firstTile) firstTile.focus();
      }
      return;
    }

    // Nas outras páginas, escolhe o item mais alinhado com a direção pressionada.
    var candidates = visibleFocusable().filter(function (item) { return item !== active; });
    if (!candidates.length) return;
    if (!active || !active.getBoundingClientRect) { candidates[0].focus(); return; }

    var a = active.getBoundingClientRect();
    var ax = a.left + a.width / 2;
    var ay = a.top + a.height / 2;
    var best = null;
    var bestScore = Infinity;
    candidates.forEach(function (item) {
      var r = item.getBoundingClientRect();
      var dx = (r.left + r.width / 2) - ax;
      var dy = (r.top + r.height / 2) - ay;
      var forward = direction === 'left' ? -dx :
        direction === 'right' ? dx :
        direction === 'up' ? -dy : dy;
      var cross = direction === 'left' || direction === 'right' ? Math.abs(dy) : Math.abs(dx);
      if (forward <= 1) return;
      var score = forward + cross * 2.8 + (cross > forward ? 1000 : 0);
      if (score < bestScore) { bestScore = score; best = item; }
    });
    if (best) best.focus();
  }

  addEvent(document, 'click', function (event) {
    var target = event.target;
    var nav = closestElement(target, '[data-page]');
    if (nav) { goPage(nav.getAttribute('data-page')); return; }

    var go = closestElement(target, '[data-go]');
    if (go) { goPage(go.getAttribute('data-go')); return; }

    var card = closestElement(target, '.app-card');
    if (card) launchApp(card);
  });

  addEvent(byId('app-search'), 'input', renderApps);

  addEvent(document, 'keydown', function (event) {
    var code = event.keyCode || event.which || 0;
    var key = event.key || '';
    var direction = null;

    // WebView pode entregar ArrowRight ou os códigos nativos DPAD do Android.
    if (key === 'ArrowLeft' || code === 21 || code === 37) direction = 'left';
    else if (key === 'ArrowRight' || code === 22 || code === 39) direction = 'right';
    else if (key === 'ArrowUp' || code === 19 || code === 38) direction = 'up';
    else if (key === 'ArrowDown' || code === 20 || code === 40) direction = 'down';

    if (direction) {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      event.preventDefault();
      event.stopPropagation();
      moveFocus(direction);
      return;
    }

    if (key === 'Escape' || key === 'Backspace' || code === 4 || code === 27) {
      if (state.page !== 'home') {
        event.preventDefault();
        goPage('home', false);
        var firstTile = document.querySelector('.launcher-tile');
        if (firstTile) firstTile.focus();
      }
    }
  });

  updateClock();
  setInterval(updateClock, 15000);
  loadVersion();

  window.NOVA = {
    refresh: function () { loadApps(); loadDevice(); },
    navigate: function (page) { goPage(page); }
  };

  loadApps();
  loadDevice();

  setTimeout(function () {
    var firstTile = document.querySelector('.launcher-tile');
    if (firstTile) firstTile.focus();
  }, 300);
}());