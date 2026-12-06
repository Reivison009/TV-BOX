(function () {
  'use strict';

  var MIN_SPLASH = 2600, MAX_SPLASH = 9000;
  var state = { apps: [], page: 'home', filter: 'all', demo: false, toastTimer: null, bootAt: new Date().getTime(), ready: false, appsDone: false };
  var DAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  var MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var KEYS = {
    video: ['netflix', 'youtube', 'primevideo', 'amazon.avod', 'disney', 'hbo', 'max', 'globo', 'telecine', 'pluto', 'tubi', 'twitch', 'plex', 'kodi', 'iptv', 'smarters', 'vlc', 'player', 'tv', 'video', 'stremio', 'paramount', 'appletv', 'crunchyroll', 'mitv'],
    music: ['spotify', 'deezer', 'music', 'musica', 'radio', 'podcast', 'tidal', 'soundcloud', 'audio', 'napster', 'vagalume'],
    recommended: ['netflix', 'youtube', 'primevideo', 'disney', 'globoplay', 'spotify', 'hbo', 'max', 'plex', 'kodi', 'chrome', 'browser']
  };
  var TITLES = { all: ['BIBLIOTECA', 'Meus aplicativos'], video: ['STREAMING', 'Vídeos'], music: ['ÁUDIO', 'Música'], recommended: ['EM DESTAQUE', 'Recomendados'] };
  var DEMO = ['YouTube', 'Netflix', 'Prime Video', 'Spotify', 'Disney+', 'Globoplay', 'Kodi', 'Chrome', 'Configurações'];

  function $(id) { return document.getElementById(id); }
  function all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function on(el, type, fn) { if (el && el.addEventListener) el.addEventListener(type, fn, false); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function closest(el, sel) {
    var m = Element.prototype.matches || Element.prototype.webkitMatchesSelector;
    while (el && el !== document) { if (m.call(el, sel)) return el; el = el.parentNode; }
    return null;
  }
  function bridge(name) { return window.Android && typeof window.Android[name] === 'function'; }
  function parse(v) { if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return null; } } return v; }
  function log(tag, e) { if (window.console) console.log('NOVA ' + tag + ':', e); }

  /* Escala: 1920x1080 = 16px, para qualquer resolução de TV */
  function scale() {
    var w = window.innerWidth || document.documentElement.clientWidth, h = window.innerHeight || document.documentElement.clientHeight;
    document.documentElement.style.fontSize = Math.max(8, Math.min(w / 120, h / 67.5)) + 'px';
  }

  /* Tela de carregamento */
  function splash(pct, msg) {
    if ($('loader-bar')) $('loader-bar').style.width = pct + '%';
    if ($('splash-msg') && msg) $('splash-msg').textContent = msg;
  }
  function finishBoot() {
    if (state.ready) return;
    var wait = MIN_SPLASH - (new Date().getTime() - state.bootAt);
    setTimeout(function () {
      state.ready = true;
      splash(100, 'Pronto!');
      setTimeout(function () {
        document.body.className = 'ready';
        focusFirst();
      }, 350);
    }, wait > 0 ? wait : 0);
  }

  function toast(msg) {
    var t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.className = 'toast show';
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { t.className = 'toast'; }, 2800);
  }

  /* Relógio (horário do aparelho) */
  function clock() {
    var d = new Date();
    $('clock').textContent = pad(d.getHours()) + ':' + pad(d.getMinutes());
    $('date').textContent = DAYS[d.getDay()] + ', ' + d.getDate() + ' de ' + MONTHS[d.getMonth()];
    var h = d.getHours();
    $('greeting').textContent = (h < 12 ? 'BOM DIA' : h < 18 ? 'BOA TARDE' : 'BOA NOITE');
  }

  /* Páginas */
  function focusFirst() {
    var el = document.querySelector('#page-' + state.page + ' button, #page-' + state.page + ' input') || document.querySelector('.nav-item');
    if (el) el.focus();
  }
  function goPage(page, filter) {
    state.page = page;
    if (page === 'apps') {
      state.filter = filter || 'all';
      $('app-search').value = '';
      $('apps-eyebrow').textContent = TITLES[state.filter][0];
      $('apps-title').textContent = TITLES[state.filter][1];
      renderApps();
    }
    all('.page').forEach(function (p) { p.className = 'page' + (p.id === 'page-' + page ? ' active' : '') + (p.className.indexOf('inner-page') > -1 ? ' inner-page' : ''); });
    all('.nav-item').forEach(function (n) {
      var key = n.getAttribute('data-page') || 'apps';
      n.className = 'nav-item' + (key === page ? ' active' : '');
    });
    if (page === 'device') loadDevice();
    focusFirst();
  }

  /* Aplicativos */
  function icon(app) {
    if (typeof app.icon === 'string' && /^data:image|^https?:/.test(app.icon)) return '<img class="app-icon" alt="" src="' + esc(app.icon) + '">';
    return '<div class="app-icon-fallback">' + esc(String(app.name || '?').charAt(0).toUpperCase()) + '</div>';
  }
  function card(app) {
    return '<button class="app-card" type="button" data-package="' + esc(app.packageName) + '" data-activity="' + esc(app.activityName) + '">' +
      icon(app) + '<span class="app-name">' + esc(app.name) + '</span></button>';
  }
  function matches(app, list) {
    var s = (app.name + ' ' + app.packageName).toLowerCase();
    for (var i = 0; i < list.length; i++) if (s.indexOf(list[i]) > -1) return true;
    return false;
  }
  function renderApps() {
    var q = $('app-search').value.replace(/^\s+|\s+$/g, '').toLowerCase();
    var list = state.apps, note = '';
    if (state.filter !== 'all') {
      var sub = list.filter(function (a) { return matches(a, KEYS[state.filter]); });
      if (sub.length) list = sub; else note = 'Nenhum app dessa categoria — mostrando todos.';
    }
    if (q) list = list.filter(function (a) { return a.name.toLowerCase().indexOf(q) > -1; });
    $('all-apps').innerHTML = list.length ? list.map(card).join('') :
      '<div class="empty-state">' + (state.apps.length ? 'Nenhum aplicativo encontrado.' : 'Nenhum aplicativo disponível.') + '</div>';
    if (note) toast(note);
    var feat = state.apps.filter(function (a) { return matches(a, KEYS.recommended); });
    feat = (feat.length >= 3 ? feat : state.apps).slice(0, 6);
    $('home-apps').innerHTML = feat.length ? feat.map(card).join('') : '<div class="empty-state">Os aplicativos instalados aparecerão aqui.</div>';
    $('apps-count').textContent = state.apps.length ? state.apps.length + ' aplicativos' : 'Todos os aplicativos';
  }
  function normalize(raw) {
    return raw.map(function (a) {
      return { name: String(a.name || a.label || 'Aplicativo'), packageName: String(a.packageName || a.package || ''), activityName: String(a.activityName || a.activity || ''), icon: a.icon, demo: a.demo };
    }).sort(function (a, b) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1; });
  }
  function setStatus(text, warn) {
    $('connection-label').textContent = text;
    $('status-dot').className = 'status-dot' + (warn ? ' warn' : '');
  }
  function loadApps() {
    if (!bridge('getApps')) {
      state.demo = true;
      state.apps = normalize(DEMO.map(function (n) { return { name: n, packageName: 'demo.' + n, demo: true }; }));
      setStatus('Modo demonstração (navegador)', true);
    } else {
      try {
        var res = parse(window.Android.getApps());
        if (Object.prototype.toString.call(res) !== '[object Array]') throw new Error('resposta inválida');
        state.apps = normalize(res);
        state.demo = false;
        setStatus('TV conectada · ' + state.apps.length + ' aplicativos');
      } catch (e) {
        log('getApps', e);
        setStatus('Falha ao ler aplicativos', true);
      }
    }
    renderApps();
    state.appsDone = true;
  }
  function launch(btn) {
    var pkg = btn.getAttribute('data-package'), act = btn.getAttribute('data-activity') || '';
    if (state.demo || !pkg) { toast('Modo demonstração: abra pelo app NOVA TV na TV Box.'); return; }
    try {
      if (window.Android.launchApp(pkg, act) === false) toast('Não foi possível abrir este aplicativo.');
    } catch (e) { log('launchApp', e); toast('Erro ao abrir o aplicativo.'); }
  }

  /* Dispositivo */
  function loadDevice() {
    var info = {};
    try { if (bridge('getDeviceInfo')) info = parse(window.Android.getDeviceInfo()) || {}; } catch (e) { log('device', e); }
    var w = window.screen ? window.screen.width : 0, h = window.screen ? window.screen.height : 0;
    var rows = [
      ['Modelo', info.model || info.device], ['Android', info.android || info.androidVersion || info.version],
      ['Fabricante', info.manufacturer], ['Resolução', info.resolution || (w ? w + ' × ' + h : '')],
      ['Aplicativos', state.apps.length], ['Interface', 'NOVA TV ' + (state.version || '')]
    ];
    $('device-details').innerHTML = rows.map(function (r) {
      return '<div class="detail-item"><span>' + r[0] + '</span><strong>' + esc(r[1] || 'Não identificado') + '</strong></div>';
    }).join('');
  }

  function loadVersion() {
    var r = new XMLHttpRequest();
    r.open('GET', 'version.json?t=' + new Date().getTime(), true);
    r.timeout = 4000;
    r.onreadystatechange = function () {
      if (r.readyState !== 4) return;
      try { state.version = JSON.parse(r.responseText).version; } catch (e) { state.version = state.version || '1.1.0'; }
      $('version-label').textContent = 'Versão ' + state.version + ' · recarrega a interface';
      $('footer-version').textContent = 'v' + state.version;
    };
    r.send();
  }

  /* Ações das configurações */
  function action(name) {
    if (name === 'android-settings') {
      var ok = false;
      if (!state.demo) { try { ok = window.Android.launchApp('com.android.settings', '') !== false; } catch (e) { log('settings', e); } }
      if (!ok) toast(state.demo ? 'Disponível apenas na TV Box.' : 'Não foi possível abrir as configurações.');
    } else if (name === 'refresh') { loadApps(); toast('Aplicativos atualizados (' + state.apps.length + ').'); }
    else if (name === 'reload') window.location.reload();
  }

  /* Navegação previsível: grade fixa na home e alinhamento nas páginas internas */
  function visibleFocusable() {
    return all('#page-' + state.page + ' button, #page-' + state.page + ' input, .nav-item').filter(function (e) {
      return e.offsetWidth > 0 && e.offsetHeight > 0 && !e.disabled;
    });
  }
  function moveFocus(dir) {
    var items = visibleFocusable(), cur = document.activeElement, best = null, bs = Infinity;
    if (!cur || items.indexOf(cur) < 0) { focusFirst(); return; }

    var tiles = all('#page-home .launcher-tile').filter(function (e) { return e.offsetWidth > 0; });
    var nav = all('.nav-item').filter(function (e) { return e.offsetWidth > 0; });
    var tileIndex = tiles.indexOf(cur), navIndex = nav.indexOf(cur);
    var homeApps = all('#home-apps .app-card').filter(function (e) { return e.offsetWidth > 0; });
    var homeAppIndex = homeApps.indexOf(cur);

    if (state.page === 'home' && tileIndex > -1) {
      var col = tileIndex % 3, row = Math.floor(tileIndex / 3), next = -1;
      if (dir === 'left' && col > 0) next = tileIndex - 1;
      if (dir === 'right' && col < 2 && tileIndex + 1 < tiles.length) next = tileIndex + 1;
      if (dir === 'up' && row > 0) next = tileIndex - 3;
      if (dir === 'down' && row < 1 && tileIndex + 3 < tiles.length) next = tileIndex + 3;
      if (next > -1 && tiles[next]) { tiles[next].focus(); return; }
      if (dir === 'down' && row === 1) {
        if (homeApps.length) homeApps[0].focus();
        else if (nav.length) nav[0].focus();
      }
      return;
    }
    if (state.page === 'home' && homeAppIndex > -1) {
      if (dir === 'left' && homeAppIndex > 0) homeApps[homeAppIndex - 1].focus();
      else if (dir === 'right' && homeAppIndex < homeApps.length - 1) homeApps[homeAppIndex + 1].focus();
      else if (dir === 'up') tiles[3 + Math.min(homeAppIndex, 2)].focus();
      else if (dir === 'down' && nav.length) nav[0].focus();
      return;
    }
    if (navIndex > -1) {
      if (dir === 'left' && navIndex > 0) nav[navIndex - 1].focus();
      else if (dir === 'right' && navIndex < nav.length - 1) nav[navIndex + 1].focus();
      else if (dir === 'up') {
        var first = document.querySelector('#page-' + state.page + ' button, #page-' + state.page + ' input');
        if (first) first.focus();
      }
      return;
    }

    var a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    items.forEach(function (it) {
      if (it === cur || it.className.indexOf('nav-item') > -1) return;
      var b = it.getBoundingClientRect(), dx = b.left + b.width / 2 - ax, dy = b.top + b.height / 2 - ay;
      var horizontal = dir === 'left' || dir === 'right';
      var forward = horizontal ? (dir === 'left' ? -dx : dx) : (dir === 'up' ? -dy : dy);
      var cross = horizontal ? Math.abs(dy) : Math.abs(dx);
      if (forward < 5) return;
      var tolerance = Math.max(42, Math.min(a.width, a.height) * 0.65);
      var score = forward + cross * 2.4 + (cross > tolerance ? cross * 3 : 0);
      if (score < bs) { bs = score; best = it; }
    });
    if (best) best.focus();
    else if (dir === 'down' && nav.length) nav[0].focus();
  }

  /* O mouse/ponteiro também controla o foco, sem interferir no D-pad */
  function focusFromPointer(e) {
    var target = closest(e.target, 'button, input');
    if (!target || target.disabled || target.offsetWidth === 0 || target.offsetHeight === 0) return;
    if (document.activeElement !== target) target.focus();
  }
  on(document, 'mousemove', focusFromPointer);
  on(document, 'mousedown', focusFromPointer);

  on(document, 'click', function (e) {
    var t = e.target, el;
    if ((el = closest(t, '.app-card'))) return launch(el);
    if ((el = closest(t, '[data-action]'))) return action(el.getAttribute('data-action'));
    if ((el = closest(t, '[data-filter]'))) return goPage('apps', el.getAttribute('data-filter'));
    if ((el = closest(t, '[data-page]'))) return goPage(el.getAttribute('data-page'));
  });
  on($('app-search'), 'input', renderApps);

  on(document, 'keydown', function (e) {
    var code = e.keyCode || e.which || 0, key = e.key || '', dir = null;
    if (!state.ready) { e.preventDefault(); return; }
    if (key === 'ArrowLeft' || code === 21 || code === 37) dir = 'left';
    else if (key === 'ArrowRight' || code === 22 || code === 39) dir = 'right';
    else if (key === 'ArrowUp' || code === 19 || code === 38) dir = 'up';
    else if (key === 'ArrowDown' || code === 20 || code === 40) dir = 'down';
    var typing = document.activeElement && document.activeElement.tagName === 'INPUT';
    if (dir) {
      if (typing && (dir === 'left' || dir === 'right')) return;
      e.preventDefault(); moveFocus(dir); return;
    }
    if ((code === 23 || code === 66) && key !== 'Enter' && document.activeElement && !typing) {
      e.preventDefault(); document.activeElement.click(); return;
    }
    if (key === 'Escape' || key === 'Backspace' || key === 'GoBack' || code === 4 || code === 27 || (code === 8 && !typing)) {
      e.preventDefault();
      if (typing && document.activeElement.value) { if (code !== 8 && key !== 'Backspace') document.activeElement.blur(); return; }
      if (state.page !== 'home') goPage('home');
    }
  });

  /* Ao voltar para o launcher (botão Home), atualiza a lista de apps */
  on(document, 'visibilitychange', function () { if (!document.hidden && state.ready) { loadApps(); clock(); } });
  on(window, 'focus', function () { if (state.ready) loadApps(); });
  on(window, 'resize', scale);
  window.NOVA = { refresh: loadApps, navigate: goPage };

  /* Inicialização */
  scale(); clock();
  setInterval(clock, 15000);
  splash(12, 'Iniciando sistema...');
  setTimeout(function () { splash(40, 'Carregando interface...'); loadVersion(); }, 500);
  setTimeout(function () { splash(70, 'Buscando aplicativos...'); }, 1100);
  setTimeout(function () {
    try { loadApps(); loadDevice(); } catch (e) { log('boot', e); }
    splash(92, 'Quase pronto...');
    finishBoot();
  }, 1700);
  setTimeout(finishBoot, MAX_SPLASH);
}());
