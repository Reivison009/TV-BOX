(function () {
  'use strict';

  var MIN_SPLASH = 2600, MAX_SPLASH = 9000;
  var state = {
    apps: [], page: 'home', filter: 'all', demo: false,
    toastTimer: null, bootAt: new Date().getTime(), ready: false,
    appsDone: false, tries: 0, sig: null, diag: '', version: ''
  };

  var PREFS_KEY = 'nova_tv_prefs_v1';
  var DEFAULT_PREFS = {
    theme: 'cinema',
    accent: '#3ecbff',
    scale: 'normal',
    animations: true,
    showFeatured: true,
    clock24: true
  };
  var prefs = loadPrefs();

  function loadPrefs() {
    try {
      var raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return Object.assign({}, DEFAULT_PREFS);
      var p = JSON.parse(raw);
      var clean = Object.assign({}, DEFAULT_PREFS, p && typeof p === 'object' ? p : {});
      if (['cinema', 'ocean', 'midnight'].indexOf(clean.theme) < 0) clean.theme = DEFAULT_PREFS.theme;
      if (['compact', 'normal', 'large'].indexOf(clean.scale) < 0) clean.scale = DEFAULT_PREFS.scale;
      if (!/^#[0-9a-fA-F]{6}$/.test(clean.accent)) clean.accent = DEFAULT_PREFS.accent;
      ['animations', 'showFeatured', 'clock24'].forEach(function (key) {
        clean[key] = typeof clean[key] === 'boolean' ? clean[key] : DEFAULT_PREFS[key];
      });
      return clean;
    } catch (e) {
      return Object.assign({}, DEFAULT_PREFS);
    }
  }

  function savePrefs() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) {}
  }

  function applyPrefs() {
    var b = document.body;
    b.classList.remove('theme-cinema', 'theme-ocean', 'theme-midnight', 'no-animations', 'hide-featured', 'scale-compact', 'scale-normal', 'scale-large');
    if (prefs.theme && prefs.theme !== 'cinema') b.classList.add('theme-' + prefs.theme);
    if (!prefs.animations) b.classList.add('no-animations');
    if (!prefs.showFeatured) b.classList.add('hide-featured');
    if (prefs.scale && prefs.scale !== 'normal') b.classList.add('scale-' + prefs.scale);

    var a = prefs.accent || DEFAULT_PREFS.accent;
    document.documentElement.style.setProperty('--accent', a);
    document.documentElement.style.setProperty('--accent-glow', a);

    // UI controls
    all('.segmented[data-pref]').forEach(function (seg) {
      var key = seg.getAttribute('data-pref');
      all('.seg-btn', seg).forEach(function (btn) {
        btn.className = 'seg-btn' + (btn.getAttribute('data-value') === prefs[key] ? ' active' : '');
      });
    });
    all('.color-swatches[data-pref]').forEach(function (wrap) {
      var key = wrap.getAttribute('data-pref');
      all('.swatch', wrap).forEach(function (btn) {
        btn.className = 'swatch' + (btn.getAttribute('data-value') === prefs[key] ? ' active' : '');
      });
    });
    ['animations', 'showFeatured', 'clock24'].forEach(function (k) {
      var el = $('toggle-' + k);
      if (el) el.className = 'toggle' + (prefs[k] ? ' on' : '');
    });
    clock();
  }

  function setPref(key, value) {
    prefs[key] = value;
    savePrefs();
    applyPrefs();
  }

  function resetPrefs() {
    prefs = Object.assign({}, DEFAULT_PREFS);
    savePrefs();
    applyPrefs();
    toast('Preferências restauradas.');
  }

  var DAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  var MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  var KEYS = {
    video: ['netflix', 'youtube', 'primevideo', 'amazon.avod', 'disney', 'hbo', 'max', 'globo', 'telecine', 'pluto', 'tubi', 'twitch', 'plex', 'kodi', 'iptv', 'smarters', 'vlc', 'player', 'tv', 'video', 'stremio', 'paramount', 'appletv', 'crunchyroll', 'mitv'],
    music: ['spotify', 'deezer', 'music', 'musica', 'radio', 'podcast', 'tidal', 'soundcloud', 'audio', 'napster', 'vagalume'],
    recommended: ['netflix', 'youtube', 'primevideo', 'disney', 'globoplay', 'spotify', 'hbo', 'max', 'plex', 'kodi', 'chrome', 'browser']
  };

  var TITLES = {
    all: ['BIBLIOTECA', 'Meus aplicativos'],
    video: ['STREAMING', 'Vídeos'],
    music: ['ÁUDIO', 'Música'],
    recommended: ['EM DESTAQUE', 'Recomendados']
  };

  var DEMO = ['YouTube', 'Netflix', 'Prime Video', 'Spotify', 'Disney+', 'Globoplay', 'Kodi', 'Chrome', 'Configurações'];

  function $(id) { return document.getElementById(id); }
  function all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function on(el, type, fn) { if (el && el.addEventListener) el.addEventListener(type, fn, false); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function closest(el, sel) {
    var m = Element.prototype.matches || Element.prototype.webkitMatchesSelector;
    while (el && el !== document) {
      if (m.call(el, sel)) return el;
      el = el.parentNode;
    }
    return null;
  }

  /* Ponte com o APK — aceita vários nomes de objeto/método e formatos de resposta */
  var OBJS = ['Android', 'AndroidBridge', 'NovaAndroid', 'NOVA_ANDROID', 'AndroidLauncher', 'Launcher', 'JSBridge', 'NativeBridge', 'AppBridge', 'nova', 'android'];
  var METHODS = {
    apps: ['getApps', 'getInstalledApps', 'getAppList', 'getApplications', 'getAllApps', 'listApps'],
    launch: ['launchApp', 'openApp', 'startApp', 'launchPackage', 'launch'],
    device: ['getDeviceInfo', 'getDeviceDetails', 'deviceInfo']
  };
  var isAndroid = /Android/i.test(navigator.userAgent);

  function find(kind) {
    for (var i = 0; i < OBJS.length; i++) {
      var o = window[OBJS[i]];
      if (!o) continue;
      for (var j = 0; j < METHODS[kind].length; j++) {
        var m = METHODS[kind][j];
        if (typeof o[m] === 'function') return { o: o, m: m, label: OBJS[i] + '.' + m };
      }
    }
    return null;
  }

  function call(kind, args) {
    var b = find(kind);
    if (!b) throw new Error('ponte não encontrada');
    return b.o[b.m].apply(b.o, args || []);
  }

  function parse(v) {
    for (var i = 0; i < 2 && typeof v === 'string'; i++) {
      try { v = JSON.parse(v); } catch (e) { return null; }
    }
    return v;
  }

  function toList(v) {
    if (Object.prototype.toString.call(v) === '[object Array]') return v;
    var keys = ['apps', 'data', 'list', 'items', 'result', 'applications'];
    for (var i = 0; v && i < keys.length; i++) {
      if (Object.prototype.toString.call(v[keys[i]]) === '[object Array]') return v[keys[i]];
    }
    return null;
  }

  function log(tag, e) {
    if (window.console) console.log('NOVA ' + tag + ':', e);
  }

  /* Escala: 1920×1080 ≈ 16px — funciona em qualquer resolução de TV */
  function scale() {
    var w = window.innerWidth || document.documentElement.clientWidth;
    var h = window.innerHeight || document.documentElement.clientHeight;
    document.documentElement.style.fontSize = Math.max(8, Math.min(w / 120, h / 67.5)) + 'px';
  }

  /* Splash */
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
        document.body.classList.add('ready');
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

  /* Relógio */
  function clock() {
    var d = new Date();
    var h = d.getHours();
    var m = pad(d.getMinutes());
    if (prefs.clock24) {
      $('clock').textContent = pad(h) + ':' + m;
    } else {
      var h12 = h % 12; if (h12 === 0) h12 = 12;
      $('clock').textContent = h12 + ':' + m + (h < 12 ? ' AM' : ' PM');
    }
    $('date').textContent = DAYS[d.getDay()] + ', ' + d.getDate() + ' de ' + MONTHS[d.getMonth()];
    $('greeting').textContent = (h < 12 ? 'BOM DIA' : h < 18 ? 'BOA TARDE' : 'BOA NOITE');
  }

  /* Páginas */
  function focusFirst() {
    var el = document.querySelector('#page-' + state.page + ' button, #page-' + state.page + ' input') ||
             document.querySelector('.nav-item');
    if (el) el.focus();
  }

  function goPage(page, filter) {
    if (['home', 'apps', 'device', 'settings'].indexOf(page) < 0) page = 'home';
    if (page === 'apps' && ['all', 'video', 'music', 'recommended'].indexOf(filter || 'all') < 0) filter = 'all';
    state.page = page;
    if (page === 'apps') {
      state.filter = filter || 'all';
      $('app-search').value = '';
      $('apps-eyebrow').textContent = TITLES[state.filter][0];
      $('apps-title').textContent = TITLES[state.filter][1];
      renderApps();
    }
    all('.page').forEach(function (p) {
      var isActive = p.id === 'page-' + page;
      var isInner = p.className.indexOf('inner-page') > -1;
      p.className = 'page' + (isActive ? ' active' : '') + (isInner ? ' inner-page' : '');
    });
    all('.nav-item').forEach(function (n) {
      var key = n.getAttribute('data-page') || 'apps';
      n.className = 'nav-item' + (key === page ? ' active' : '');
    });
    if (page === 'device') loadDevice();
    focusFirst();
  }

  /* Aplicativos */
  function icon(app) {
    var ic = app.icon;
    if (typeof ic === 'string' && ic.length > 40) {
      if (!/^(data:|https?:|file:|content:)/.test(ic)) {
        ic = 'data:image/png;base64,' + ic.replace(/\s/g, '');
      }
      return '<img class="app-icon" alt="" src="' + esc(ic) + '">';
    }
    return '<div class="app-icon-fallback">' + esc(String(app.name || '?').charAt(0).toUpperCase()) + '</div>';
  }

  function card(app) {
    return '<button class="app-card" type="button" data-package="' + esc(app.packageName) +
           '" data-activity="' + esc(app.activityName) + '">' +
           icon(app) + '<span class="app-name">' + esc(app.name) + '</span></button>';
  }

  function matches(app, list) {
    var s = (app.name + ' ' + app.packageName).toLowerCase();
    for (var i = 0; i < list.length; i++) {
      if (s.indexOf(list[i]) > -1) return true;
    }
    return false;
  }

  function renderApps() {
    var q = $('app-search').value.replace(/^\s+|\s+$/g, '').toLowerCase();
    var list = state.apps, note = '';

    if (state.filter !== 'all') {
      var sub = list.filter(function (a) { return matches(a, KEYS[state.filter]); });
      if (sub.length) list = sub;
      else note = 'Nenhum app dessa categoria — mostrando todos.';
    }
    if (q) list = list.filter(function (a) { return a.name.toLowerCase().indexOf(q) > -1; });

    $('all-apps').innerHTML = list.length
      ? list.map(card).join('')
      : '<div class="empty-state">' +
        (state.apps.length ? 'Nenhum aplicativo encontrado.' : 'Nenhum aplicativo disponível. ' + esc(state.diag)) +
        '</div>';

    if (note) toast(note);

    var feat = state.apps.filter(function (a) { return matches(a, KEYS.recommended); });
    feat = (feat.length >= 3 ? feat : state.apps).slice(0, 6);
    $('home-apps').innerHTML = feat.length
      ? feat.map(card).join('')
      : '<div class="empty-state">Os aplicativos instalados aparecerão aqui.</div>';

    $('apps-count').textContent = state.apps.length
      ? state.apps.length + ' aplicativos'
      : 'Todos os aplicativos';
  }

  function normalize(raw) {
    return raw
      .filter(function (a) { return a && typeof a === 'object'; })
      .map(function (a) {
        return {
          name: String(a.name || a.label || a.appName || a.title || a.packageName || 'Aplicativo'),
          packageName: String(a.packageName || a.package || a.pkg || a.id || ''),
          activityName: String(a.activityName || a.activity || a.className || a.mainActivity || ''),
          icon: a.icon || a.iconBase64 || a.image,
          demo: a.demo
        };
      })
      .sort(function (a, b) {
        var left = a.name.toLowerCase(), right = b.name.toLowerCase();
        return left < right ? -1 : left > right ? 1 : 0;
      });
  }

  function setStatus(text, warn) {
    $('connection-label').textContent = text;
    $('status-dot').className = 'status-dot' + (warn ? ' warn' : '');
  }

  function loadApps() {
    var b = find('apps'), raw = '', list, loaded = false;

    if (!b && !isAndroid) {
      state.demo = true;
      state.apps = normalize(DEMO.map(function (n) {
        return { name: n, packageName: 'demo.' + n, demo: true };
      }));
      state.diag = 'Sem ponte (navegador)';
      setStatus('Modo demonstração (navegador)', true);
      loaded = true;
    } else if (!b) {
      state.diag = 'Ponte Android não encontrada (Android.getApps)';
      setStatus('Aguardando o aplicativo Android...', true);
    } else {
      try {
        raw = call('apps');
        list = toList(parse(raw));
        if (!list) throw new Error('formato inesperado');
        state.apps = normalize(list);
        state.demo = false;
        state.diag = b.label + ' → ' + state.apps.length + ' apps';
        setStatus('TV conectada · ' + state.apps.length + ' aplicativos');
        loaded = true;
      } catch (e) {
        state.diag = b.label + ' falhou: ' + String(e && e.message || e) + ' | ' + String(raw).slice(0, 60);
        setStatus('Falha ao ler aplicativos', true);
        log('getApps', e);
      }
    }

    var sig = state.apps.map(function (a) { return a.packageName; }).join(',') + state.diag;
    if (sig !== state.sig) {
      state.sig = sig;
      renderApps();
    }
    state.appsDone = true;
    if (!state.apps.length && !state.demo && state.tries < 10) {
      state.tries++;
      setTimeout(loadApps, 1500);
    }
    return loaded;
  }

  function waitReady() {
    if (state.apps.length || state.demo || new Date().getTime() - state.bootAt > 6500) {
      finishBoot();
    } else {
      setTimeout(waitReady, 400);
    }
  }

  function launch(btn) {
    var pkg = btn.getAttribute('data-package');
    var act = btn.getAttribute('data-activity') || '';
    var r;
    if (state.demo || !pkg) {
      toast('Modo demonstração: abra pelo app NOVA TV na TV Box.');
      return;
    }
    try {
      r = act ? call('launch', [pkg, act]) : call('launch', [pkg]);
      if (r === false || r === 'false') toast('Não foi possível abrir este aplicativo.');
    } catch (e) {
      log('launchApp', e);
      toast('Erro ao abrir o aplicativo.');
    }
  }

  /* Dispositivo */
  function loadDevice() {
    var info = {};
    try {
      if (find('device')) info = parse(call('device')) || {};
    } catch (e) { log('device', e); }

    var w = window.screen ? window.screen.width : 0;
    var h = window.screen ? window.screen.height : 0;

    var rows = [
      ['Modelo', info.model || info.device],
      ['Android', info.android || info.androidVersion || info.version],
      ['Fabricante', info.manufacturer],
      ['Resolução', info.resolution || (w ? w + ' × ' + h : '')],
      ['Ponte Android', state.diag || 'não verificada'],
      ['Interface', 'NOVA TV ' + (state.version || '1.2.0')]
    ];

    $('device-details').innerHTML = rows.map(function (r) {
      return '<div class="detail-item"><span>' + r[0] + '</span><strong>' +
             esc(r[1] || 'Não identificado') + '</strong></div>';
    }).join('');
  }

  function loadVersion() {
    var r = new XMLHttpRequest();
    r.open('GET', 'version.json?t=' + new Date().getTime(), true);
    r.timeout = 4000;
    r.onreadystatechange = function () {
      if (r.readyState !== 4) return;
      try {
        var data = JSON.parse(r.responseText);
        if (!data || !/^\d+\.\d+\.\d+/.test(String(data.version || ''))) throw new Error('versão inválida');
        state.version = String(data.version);
      } catch (e) {
        state.version = state.version || '1.3.5';
      }
      $('version-label').textContent = 'Versão ' + state.version + ' · recarrega a interface';
      $('footer-version').textContent = 'v' + state.version;
    };
    r.onerror = r.ontimeout = function () {
      state.version = state.version || '1.3.5';
      $('version-label').textContent = 'Versão ' + state.version + ' · atualização indisponível';
      $('footer-version').textContent = 'v' + state.version;
    };
    try { r.send(); } catch (e) {
      state.version = state.version || '1.3.5';
      $('version-label').textContent = 'Versão ' + state.version;
      $('footer-version').textContent = 'v' + state.version;
    }
  }

  /* Ações das configurações */
  function action(name) {
    if (name === 'android-settings') {
      var ok = false;
      if (!state.demo) {
        try { ok = call('launch', ['com.android.settings', '']) !== false; }
        catch (e) { log('settings', e); }
      }
      if (!ok) toast(state.demo ? 'Disponível apenas na TV Box.' : 'Não foi possível abrir as configurações.');
    } else if (name === 'refresh') {
      state.tries = 0;
      var loaded = loadApps();
      if (state.demo) toast('Modo demonstração: lista de exemplo carregada.');
      else if (loaded) toast('Lista atualizada: ' + state.apps.length + ' aplicativos.');
      else toast('Não foi possível carregar os aplicativos. Verifique a conexão com o APK.');
    } else if (name === 'reload') {
      window.location.reload();
    } else if (name === 'reset-prefs') {
      resetPrefs();
    }
  }

  /* Navegação por controle remoto — escolhe o item mais alinhado à direção */
  function moveFocus(dir) {
    var scope = document.querySelectorAll('#page-' + state.page + ' button:not([disabled]), #page-' + state.page + ' input:not([disabled]), .nav-item:not([disabled])');
    var items = Array.prototype.slice.call(scope).filter(function (e) {
      return e.offsetWidth > 0 && e.offsetHeight > 0;
    });
    var cur = document.activeElement;
    if (!cur || items.indexOf(cur) < 0) { focusFirst(); return; }

    var a = cur.getBoundingClientRect();
    var ax = a.left + a.width / 2;
    var ay = a.top + a.height / 2;
    var best = null, bs = Infinity;

    items.forEach(function (it) {
      if (it === cur) return;
      var r = it.getBoundingClientRect();
      var dx = r.left + r.width / 2 - ax;
      var dy = r.top + r.height / 2 - ay;
      var fwd = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
      var cross = (dir === 'left' || dir === 'right') ? Math.abs(dy) : Math.abs(dx);
      if (fwd < 4) return;
      var score = fwd + cross * 3 + (cross > fwd * 1.2 ? 2000 : 0);
      if (score < bs) { bs = score; best = it; }
    });
    if (best) best.focus();
  }

  /* Eventos */
  on(document, 'click', function (e) {
    var t = e.target, el;
    if ((el = closest(t, '.app-card'))) return launch(el);
    if ((el = closest(t, '[data-action]'))) return action(el.getAttribute('data-action'));
    if ((el = closest(t, '[data-filter]'))) return goPage('apps', el.getAttribute('data-filter'));
    if ((el = closest(t, '[data-page]'))) return goPage(el.getAttribute('data-page'));

    /* Preferências */
    if ((el = closest(t, '.seg-btn'))) {
      var seg = closest(el, '[data-pref]');
      if (seg) setPref(seg.getAttribute('data-pref'), el.getAttribute('data-value'));
      return;
    }
    if ((el = closest(t, '.swatch'))) {
      var wrap = closest(el, '[data-pref]');
      if (wrap) setPref(wrap.getAttribute('data-pref'), el.getAttribute('data-value'));
      return;
    }
    if ((el = closest(t, '[data-pref-toggle]'))) {
      var key = el.getAttribute('data-pref-toggle');
      setPref(key, !prefs[key]);
      return;
    }
  });

  on($('app-search'), 'input', renderApps);

  on(document, 'keydown', function (e) {
    var code = e.keyCode || e.which || 0;
    var key = e.key || '';
    var dir = null;

    if (!state.ready) { e.preventDefault(); return; }

    if (key === 'ArrowLeft' || code === 21 || code === 37) dir = 'left';
    else if (key === 'ArrowRight' || code === 22 || code === 39) dir = 'right';
    else if (key === 'ArrowUp' || code === 19 || code === 38) dir = 'up';
    else if (key === 'ArrowDown' || code === 20 || code === 40) dir = 'down';

    var typing = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);

    if (dir) {
      if (typing && (dir === 'left' || dir === 'right')) return;
      e.preventDefault();
      moveFocus(dir);
      return;
    }

    /* Center / Enter (DPAD) */
    if ((code === 23 || code === 66) && key !== 'Enter' && document.activeElement && !typing) {
      e.preventDefault();
      document.activeElement.click();
      return;
    }

    /* Back / Escape */
    if (key === 'Escape' || key === 'Backspace' || key === 'GoBack' || code === 4 || code === 27 || (code === 8 && !typing)) {
      e.preventDefault();
      if (typing) {
        if (document.activeElement.value && (key === 'Escape' || key === 'GoBack' || code === 4 || code === 27)) {
          document.activeElement.value = '';
          renderApps();
        }
        document.activeElement.blur();
      }
      if (state.page !== 'home') goPage('home');
    }
  });

  /* Atualiza lista ao voltar para o launcher */
  on(document, 'visibilitychange', function () {
    if (!document.hidden && state.ready) {
      state.tries = 0;
      loadApps();
      clock();
    }
  });
  on(window, 'focus', function () {
    if (state.ready) {
      state.tries = 0;
      loadApps();
    }
  });
  on(window, 'resize', scale);

  /* API pública para o APK */
  window.NOVA = {
    refresh: loadApps,
    navigate: goPage,
    setApps: function (data) {
      var l = toList(parse(data));
      if (!l) return;
      state.apps = normalize(l);
      state.demo = false;
      state.diag = 'NOVA.setApps → ' + state.apps.length + ' apps';
      setStatus('TV conectada · ' + state.apps.length + ' aplicativos');
      state.sig = null;
      renderApps();
    }
  };

  /* Boot */
  applyPrefs();
  scale();
  clock();
  setInterval(clock, 15000);
  splash(12, 'Iniciando sistema...');
  setTimeout(function () {
    splash(40, 'Carregando interface...');
    loadVersion();
  }, 500);
  setTimeout(function () {
    splash(70, 'Buscando aplicativos...');
  }, 1100);
  setTimeout(function () {
    try {
      loadApps();
      loadDevice();
    } catch (e) { log('boot', e); }
    splash(92, 'Quase pronto...');
    waitReady();
  }, 1700);
  setTimeout(finishBoot, MAX_SPLASH);
}());
