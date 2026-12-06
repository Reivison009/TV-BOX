(function () {
  'use strict';

  var MIN_SPLASH = 2600, MAX_SPLASH = 9000;
  var SS_TIMEOUT = 180000; /* 3 min */

  var state = {
    apps: [], page: 'home', filter: 'all', demo: false,
    toastTimer: null, bootAt: Date.now(), ready: false,
    appsDone: false, tries: 0, sig: null, diag: '', version: '',
    remoteVersion: '', network: { online: navigator.onLine, type: '', ssid: '' },
    ctxApp: null, pinBuffer: '', pinMode: null, /* 'unlock' | 'set' | 'confirm' */
    pinTemp: '', longPressTimer: null, ssTimer: null
  };

  var PREFS_KEY = 'nova_tv_prefs_v13';
  var FAV_KEY = 'nova_tv_favs_v1';
  var REC_KEY = 'nova_tv_recent_v1';
  var GUIDE_KEY = 'nova_tv_guide_seen';

  var DEFAULT_PREFS = {
    theme: 'cinema',
    wallpaper: 'default',
    accent: '#3ecbff',
    scale: 'normal',
    homeMode: 'full',
    animations: true,
    focusSound: false,
    showFeatured: true,
    showRecent: true,
    clock24: true,
    screensaver: true,
    kidsMode: false,
    kidsPin: '0000'
  };

  var prefs = loadJSON(PREFS_KEY, DEFAULT_PREFS);
  var favorites = loadJSON(FAV_KEY, []);
  var recent = loadJSON(REC_KEY, []);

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

  var QUICK = [
    { name: 'YouTube', icon: '▶', match: ['youtube'] },
    { name: 'Netflix', icon: 'N', match: ['netflix'] },
    { name: 'Prime', icon: 'P', match: ['primevideo', 'amazon.avod'] },
    { name: 'Disney+', icon: 'D', match: ['disney'] },
    { name: 'Spotify', icon: '♪', match: ['spotify'] },
    { name: 'Ajustes', icon: '⚙', action: 'android-settings' }
  ];

  var DEMO = ['YouTube', 'Netflix', 'Prime Video', 'Spotify', 'Disney+', 'Globoplay', 'Kodi', 'Chrome', 'Configurações', 'Plex', 'VLC', 'Twitch'];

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
  function loadJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return Array.isArray(fallback) ? fallback.slice() : Object.assign({}, fallback);
      var p = JSON.parse(raw);
      if (Array.isArray(fallback)) return Array.isArray(p) ? p : fallback.slice();
      return Object.assign({}, fallback, p);
    } catch (e) {
      return Array.isArray(fallback) ? fallback.slice() : Object.assign({}, fallback);
    }
  }
  function saveJSON(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  /* Android bridge */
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
        if (o[m]) return { o: o, m: m, label: OBJS[i] + '.' + m };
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
  function log(tag, e) { if (window.console) console.log('NOVA ' + tag + ':', e); }

  /* Scale */
  function scale() {
    var w = window.innerWidth || document.documentElement.clientWidth;
    var h = window.innerHeight || document.documentElement.clientHeight;
    var base = Math.max(8, Math.min(w / 120, h / 67.5));
    if (prefs.scale === 'compact') base *= 0.92;
    if (prefs.scale === 'large') base *= 1.08;
    document.documentElement.style.fontSize = base + 'px';
  }

  /* Focus sound */
  var audioCtx = null;
  function playFocusSound() {
    if (!prefs.focusSound) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      var o = audioCtx.createOscillator();
      var g = audioCtx.createGain();
      o.type = 'sine';
      o.frequency.value = 880;
      g.gain.value = 0.04;
      o.connect(g); g.connect(audioCtx.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.08);
      o.stop(audioCtx.currentTime + 0.09);
    } catch (e) {}
  }

  /* Prefs */
  function savePrefs() { saveJSON(PREFS_KEY, prefs); }
  function effectiveTheme() {
    if (prefs.theme !== 'auto') return prefs.theme;
    var h = new Date().getHours();
    return (h >= 6 && h < 18) ? 'ocean' : 'midnight';
  }
  function applyPrefs() {
    var b = document.body;
    b.className = b.className.replace(/\btheme-\S+/g, '').replace(/\bwall-\S+/g, '').replace(/\bmode-\S+/g, '').replace(/\bscale-\S+/g, '');
    /* keep ready */
    if (state.ready) b.classList.add('ready');
    else b.classList.remove('ready');

    var th = effectiveTheme();
    if (th && th !== 'cinema') b.classList.add('theme-' + th);
    if (prefs.wallpaper && prefs.wallpaper !== 'default') b.classList.add('wall-' + prefs.wallpaper);
    if (prefs.homeMode === 'streaming') b.classList.add('mode-streaming');
    if (!prefs.animations) b.classList.add('no-animations');
    if (!prefs.showFeatured) b.classList.add('hide-featured');
    if (!prefs.showRecent) b.classList.add('hide-recent');
    if (prefs.scale && prefs.scale !== 'normal') b.classList.add('scale-' + prefs.scale);

    document.documentElement.style.setProperty('--accent', prefs.accent || DEFAULT_PREFS.accent);
    document.documentElement.style.setProperty('--accent-glow', prefs.accent || DEFAULT_PREFS.accent);

    all('.segmented[data-pref]').forEach(function (seg) {
      var key = seg.getAttribute('data-pref');
      all('.seg-btn', seg).forEach(function (btn) {
        btn.className = 'seg-btn' + (btn.getAttribute('data-value') === String(prefs[key]) ? ' active' : '');
      });
    });
    all('.color-swatches[data-pref]').forEach(function (wrap) {
      var key = wrap.getAttribute('data-pref');
      all('.swatch', wrap).forEach(function (btn) {
        btn.className = 'swatch' + (btn.getAttribute('data-value') === prefs[key] ? ' active' : '');
      });
    });
    ['animations', 'focusSound', 'showFeatured', 'showRecent', 'clock24', 'screensaver', 'kidsMode'].forEach(function (k) {
      var el = $('toggle-' + k);
      if (el) el.className = 'toggle' + (prefs[k] ? ' on' : '');
    });
    scale();
    clock();
    renderHomeRows();
    renderQuick();
  }
  function setPref(key, value) {
    if (key === 'kidsMode' && value === true) {
      /* enabling is fine; disabling needs PIN */
    }
    if (key === 'kidsMode' && value === false && prefs.kidsMode) {
      openPin('unlock', function () {
        prefs.kidsMode = false;
        savePrefs();
        applyPrefs();
        renderApps();
        toast('Modo infantil desativado.');
      });
      return;
    }
    prefs[key] = value;
    savePrefs();
    applyPrefs();
    if (key === 'kidsMode') renderApps();
  }
  function resetPrefs() {
    prefs = Object.assign({}, DEFAULT_PREFS);
    savePrefs();
    applyPrefs();
    toast('Preferências restauradas.');
  }

  /* Favorites & recent */
  function isFav(pkg) { return favorites.indexOf(pkg) >= 0; }
  function toggleFav(pkg) {
    if (!pkg) return;
    var i = favorites.indexOf(pkg);
    if (i >= 0) favorites.splice(i, 1);
    else favorites.unshift(pkg);
    favorites = favorites.slice(0, 24);
    saveJSON(FAV_KEY, favorites);
    renderHomeRows();
    renderApps();
    toast(isFav(pkg) ? 'Adicionado aos favoritos' : 'Removido dos favoritos');
  }
  function pushRecent(pkg) {
    if (!pkg) return;
    recent = [pkg].concat(recent.filter(function (p) { return p !== pkg; })).slice(0, 12);
    saveJSON(REC_KEY, recent);
  }
  function findAppByPkg(pkg) {
    for (var i = 0; i < state.apps.length; i++) {
      if (state.apps[i].packageName === pkg) return state.apps[i];
    }
    return null;
  }
  function appsByPkgs(list) {
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var a = findAppByPkg(list[i]);
      if (a) out.push(a);
    }
    return out;
  }

  /* UI helpers */
  function splash(pct, msg) {
    if ($('loader-bar')) $('loader-bar').style.width = pct + '%';
    if ($('splash-msg') && msg) $('splash-msg').textContent = msg;
  }
  function finishBoot() {
    if (state.ready) return;
    var wait = MIN_SPLASH - (Date.now() - state.bootAt);
    setTimeout(function () {
      state.ready = true;
      splash(100, 'Pronto!');
      setTimeout(function () {
        document.body.classList.add('ready');
        applyPrefs();
        focusFirst();
        if (!localStorage.getItem(GUIDE_KEY)) showGuide();
        resetScreensaver();
      }, 350);
    }, wait > 0 ? wait : 0);
  }
  function toast(msg) {
    var t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.className = 'toast show';
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { t.className = 'toast'; }, 3000);
  }

  function clock() {
    var d = new Date();
    var h = d.getHours();
    var m = pad(d.getMinutes());
    var txt;
    if (prefs.clock24) txt = pad(h) + ':' + m;
    else {
      var h12 = h % 12; if (h12 === 0) h12 = 12;
      txt = h12 + ':' + m + (h < 12 ? ' AM' : ' PM');
    }
    if ($('clock')) $('clock').textContent = txt;
    if ($('date')) $('date').textContent = DAYS[d.getDay()] + ', ' + d.getDate() + ' de ' + MONTHS[d.getMonth()];
    if ($('greeting')) $('greeting').textContent = (h < 12 ? 'BOM DIA' : h < 18 ? 'BOA TARDE' : 'BOA NOITE');
    if ($('ss-clock')) $('ss-clock').textContent = pad(h) + ':' + m;
    if ($('ss-date')) $('ss-date').textContent = DAYS[d.getDay()] + ', ' + d.getDate() + ' de ' + MONTHS[d.getMonth()];
    /* auto theme refresh hourly-ish */
    if (prefs.theme === 'auto') {
      var th = effectiveTheme();
      var has = document.body.className.indexOf('theme-' + th) >= 0 || (th === 'cinema' && document.body.className.indexOf('theme-') < 0);
      if (!has) applyPrefs();
    }
  }

  /* Network */
  function updateNetworkUI() {
    var el = $('network-status');
    var icon = $('net-icon');
    var label = $('net-label');
    if (!el) return;
    var on = state.network.online !== false;
    el.className = 'network-status ' + (on ? 'online' : 'offline');
    if (icon) icon.textContent = on ? '◉' : '○';
    if (label) {
      if (!on) label.textContent = 'Offline';
      else if (state.network.ssid) label.textContent = state.network.ssid;
      else if (state.network.type) label.textContent = state.network.type;
      else label.textContent = 'Online';
    }
  }

  /* Pages */
  function focusFirst() {
    var el = document.querySelector('#page-' + state.page + ' button, #page-' + state.page + ' input') ||
             document.querySelector('.nav-item');
    if (el) el.focus();
  }
  function goPage(page, filter) {
    hideOverlays(true);
    state.page = page;
    if (page === 'apps') {
      state.filter = filter || 'all';
      if ($('app-search')) $('app-search').value = '';
      if ($('apps-eyebrow')) $('apps-eyebrow').textContent = TITLES[state.filter][0];
      if ($('apps-title')) $('apps-title').textContent = TITLES[state.filter][1];
      renderApps();
    }
    all('.page').forEach(function (p) {
      var isActive = p.id === 'page-' + page;
      var isInner = p.className.indexOf('inner-page') > -1;
      p.className = 'page' + (isActive ? ' active' : '') + (isInner ? ' inner-page' : '');
    });
    all('.nav-item').forEach(function (n) {
      var key = n.getAttribute('data-page') || (n.getAttribute('data-filter') ? 'apps' : (n.getAttribute('data-action') === 'open-search' ? 'search' : ''));
      n.className = 'nav-item' + (key === page ? ' active' : '');
    });
    if (page === 'device') loadDevice();
    focusFirst();
    resetScreensaver();
  }

  /* Apps render */
  function icon(app) {
    var ic = app.icon;
    if (typeof ic === 'string' && ic.length > 40) {
      if (!/^(data:|https?:|file:|content:)/.test(ic)) ic = 'data:image/png;base64,' + ic.replace(/\s/g, '');
      return '<img class="app-icon" alt="" src="' + esc(ic) + '">';
    }
    return '<div class="app-icon-fallback">' + esc(String(app.name || '?').charAt(0).toUpperCase()) + '</div>';
  }
  function card(app) {
    var fav = isFav(app.packageName) ? '<span class="fav-badge">★</span>' : '';
    return '<button class="app-card" type="button" data-package="' + esc(app.packageName) +
           '" data-activity="' + esc(app.activityName) + '">' + fav +
           icon(app) + '<span class="app-name">' + esc(app.name) + '</span></button>';
  }
  function matches(app, list) {
    var s = (app.name + ' ' + app.packageName).toLowerCase();
    for (var i = 0; i < list.length; i++) if (s.indexOf(list[i]) > -1) return true;
    return false;
  }
  function kidsAllowed(app) {
    if (!prefs.kidsMode) return true;
    return matches(app, KEYS.video) || matches(app, KEYS.music) || matches(app, KEYS.recommended);
  }
  function normalize(raw) {
    return raw.filter(function (a) { return a && typeof a === 'object'; }).map(function (a) {
      return {
        name: String(a.name || a.label || a.appName || a.title || a.packageName || 'Aplicativo'),
        packageName: String(a.packageName || a.package || a.pkg || a.id || ''),
        activityName: String(a.activityName || a.activity || a.className || a.mainActivity || ''),
        icon: a.icon || a.iconBase64 || a.image,
        demo: a.demo
      };
    }).sort(function (a, b) {
      return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1;
    });
  }

  function renderApps() {
    var q = ($('app-search') && $('app-search').value || '').replace(/^\s+|\s+$/g, '').toLowerCase();
    var list = state.apps.filter(kidsAllowed);
    var note = '';
    if (state.filter !== 'all') {
      var sub = list.filter(function (a) { return matches(a, KEYS[state.filter]); });
      if (sub.length) list = sub; else note = 'Nenhum app dessa categoria — mostrando permitidos.';
    }
    if (q) list = list.filter(function (a) { return a.name.toLowerCase().indexOf(q) > -1; });
    if ($('all-apps')) {
      $('all-apps').innerHTML = list.length
        ? list.map(card).join('')
        : '<div class="empty-state">' + (state.apps.length ? 'Nenhum aplicativo encontrado.' : 'Nenhum aplicativo disponível. ' + esc(state.diag)) + '</div>';
    }
    if (note) toast(note);
    if ($('apps-count')) {
      $('apps-count').textContent = state.apps.length ? state.apps.length + ' aplicativos' : 'Todos os aplicativos';
    }
    renderHomeRows();
  }

  function renderHomeRows() {
    var favApps = appsByPkgs(favorites).filter(kidsAllowed);
    var recApps = appsByPkgs(recent).filter(kidsAllowed);
    var feat = state.apps.filter(function (a) { return matches(a, KEYS.recommended) && kidsAllowed(a); });
    feat = (feat.length >= 3 ? feat : state.apps.filter(kidsAllowed)).slice(0, 6);

    if ($('home-favorites')) {
      $('home-favorites').innerHTML = favApps.length
        ? favApps.slice(0, 8).map(card).join('')
        : '<div class="empty-state">Segure OK em um app para favoritar.</div>';
    }
    if ($('section-favorites')) $('section-favorites').style.display = favApps.length || state.ready ? '' : 'none';

    if ($('home-recent')) {
      $('home-recent').innerHTML = recApps.length
        ? recApps.slice(0, 8).map(card).join('')
        : '<div class="empty-state">Apps abertos recentemente aparecerão aqui.</div>';
    }
    if ($('home-apps')) {
      $('home-apps').innerHTML = feat.length
        ? feat.map(card).join('')
        : '<div class="empty-state">Os aplicativos instalados aparecerão aqui.</div>';
    }
  }

  function renderQuick() {
    var row = $('quick-row');
    if (!row) return;
    var html = '';
    QUICK.forEach(function (q) {
      if (q.action) {
        html += '<button class="quick-chip" type="button" data-action="' + esc(q.action) + '"><span class="qc-icon">' + q.icon + '</span>' + esc(q.name) + '</button>';
        return;
      }
      var app = null;
      for (var i = 0; i < state.apps.length; i++) {
        if (matches(state.apps[i], q.match)) { app = state.apps[i]; break; }
      }
      if (app && kidsAllowed(app)) {
        html += '<button class="quick-chip" type="button" data-package="' + esc(app.packageName) + '" data-activity="' + esc(app.activityName) + '"><span class="qc-icon">' + q.icon + '</span>' + esc(q.name) + '</button>';
      } else if (state.demo) {
        html += '<button class="quick-chip" type="button" data-package="demo.' + esc(q.name) + '"><span class="qc-icon">' + q.icon + '</span>' + esc(q.name) + '</button>';
      }
    });
    html += '<button class="quick-chip" type="button" data-action="open-search"><span class="qc-icon">⌕</span>Buscar</button>';
    row.innerHTML = html;
  }

  function setStatus(text, warn) {
    if ($('connection-label')) $('connection-label').textContent = text;
    if ($('status-dot')) $('status-dot').className = 'status-dot' + (warn ? ' warn' : '');
  }

  function loadApps() {
    var b = find('apps'), raw = '', list;
    if (!b && !isAndroid) {
      state.demo = true;
      state.apps = normalize(DEMO.map(function (n) { return { name: n, packageName: 'demo.' + n, demo: true }; }));
      state.diag = 'Sem ponte (navegador)';
      setStatus('Modo demonstração (navegador)', true);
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
      renderQuick();
    }
    state.appsDone = true;
    if (!state.apps.length && !state.demo && state.tries < 10) {
      state.tries++;
      setTimeout(loadApps, 1500);
    }
  }
  function waitReady() {
    if (state.apps.length || state.demo || Date.now() - state.bootAt > 6500) finishBoot();
    else setTimeout(waitReady, 400);
  }

  function launch(btn) {
    var pkg = btn.getAttribute('data-package');
    var act = btn.getAttribute('data-activity') || '';
    if (!pkg) return;
    var app = findAppByPkg(pkg);
    if (app && !kidsAllowed(app)) {
      toast('App bloqueado no modo infantil.');
      return;
    }
    pushRecent(pkg);
    renderHomeRows();
    if (state.demo || pkg.indexOf('demo.') === 0) {
      toast('Modo demonstração: abra pelo app NOVA TV na TV Box.');
      return;
    }
    try {
      var r;
      try { r = call('launch', [pkg, act]); }
      catch (e1) { r = call('launch', [pkg]); }
      if (r === false || r === 'false') toast('Não foi possível abrir este aplicativo.');
    } catch (e) {
      log('launchApp', e);
      toast('Erro ao abrir o aplicativo.');
    }
  }

  function loadDevice() {
    var info = {};
    try { if (find('device')) info = parse(call('device')) || {}; } catch (e) { log('device', e); }
    var w = window.screen ? window.screen.width : 0;
    var h = window.screen ? window.screen.height : 0;
    var rows = [
      ['Modelo', info.model || info.device],
      ['Android', info.android || info.androidVersion || info.version],
      ['Fabricante', info.manufacturer],
      ['Resolução', info.resolution || (w ? w + ' × ' + h : '')],
      ['Rede', state.network.online ? (state.network.ssid || state.network.type || 'Online') : 'Offline'],
      ['Ponte Android', state.diag || 'não verificada'],
      ['Interface', 'NOVA TV ' + (state.version || '1.3.0')]
    ];
    if ($('device-details')) {
      $('device-details').innerHTML = rows.map(function (r) {
        return '<div class="detail-item"><span>' + r[0] + '</span><strong>' + esc(r[1] || 'Não identificado') + '</strong></div>';
      }).join('');
    }
  }

  function loadVersion() {
    var r = new XMLHttpRequest();
    r.open('GET', 'version.json?t=' + Date.now(), true);
    r.timeout = 4000;
    r.onreadystatechange = function () {
      if (r.readyState !== 4) return;
      try {
        var data = JSON.parse(r.responseText);
        state.version = data.version;
        state.remoteVersion = data.version;
        if (data.changelog) state.changelog = data.changelog;
      } catch (e) {
        state.version = state.version || '1.3.0';
      }
      if ($('version-label')) $('version-label').textContent = 'Versão ' + state.version + ' · recarrega a interface';
      if ($('footer-version')) $('footer-version').textContent = 'v' + state.version;
    };
    r.send();
  }

  /* Guide / Search / PIN / Screensaver / Context */
  function showGuide() {
    var g = $('guide-overlay');
    if (!g) return;
    g.hidden = false;
    var btn = $('guide-close');
    if (btn) btn.focus();
  }
  function hideGuide() {
    var g = $('guide-overlay');
    if (g) g.hidden = true;
    localStorage.setItem(GUIDE_KEY, '1');
    focusFirst();
  }

  function openSearch() {
    var o = $('search-overlay');
    if (!o) return;
    o.hidden = false;
    var input = $('global-search');
    if (input) { input.value = ''; input.focus(); }
    renderGlobalSearch('');
  }
  function closeSearch() {
    var o = $('search-overlay');
    if (o) o.hidden = true;
    focusFirst();
  }
  function renderGlobalSearch(q) {
    q = (q || '').toLowerCase();
    var list = state.apps.filter(kidsAllowed);
    if (q) list = list.filter(function (a) { return a.name.toLowerCase().indexOf(q) > -1 || a.packageName.toLowerCase().indexOf(q) > -1; });
    list = list.slice(0, 24);
    var box = $('search-results');
    if (!box) return;
    box.innerHTML = list.length ? list.map(card).join('') : '<div class="empty-state">Nenhum resultado.</div>';
  }

  function openPin(mode, onSuccess) {
    state.pinMode = mode;
    state.pinBuffer = '';
    state.pinTemp = '';
    state.pinSuccess = onSuccess;
    var o = $('pin-overlay');
    if (!o) return;
    o.hidden = false;
    if ($('pin-title')) $('pin-title').textContent = mode === 'set' || mode === 'confirm' ? 'Definir PIN' : 'Modo infantil';
    if ($('pin-msg')) $('pin-msg').textContent = mode === 'confirm' ? 'Confirme o novo PIN' : (mode === 'set' ? 'Escolha um PIN de 4 dígitos' : 'Digite o PIN para continuar');
    updatePinDots();
    var first = document.querySelector('#pin-pad button');
    if (first) first.focus();
  }
  function closePin() {
    var o = $('pin-overlay');
    if (o) o.hidden = true;
    state.pinMode = null;
    state.pinBuffer = '';
    focusFirst();
  }
  function updatePinDots() {
    var dots = all('#pin-dots span');
    for (var i = 0; i < dots.length; i++) {
      dots[i].className = i < state.pinBuffer.length ? 'filled' : '';
    }
  }
  function pinDigit(d) {
    if (d === 'clear') { state.pinBuffer = ''; updatePinDots(); return; }
    if (d === 'ok') { pinSubmit(); return; }
    if (state.pinBuffer.length >= 4) return;
    state.pinBuffer += d;
    updatePinDots();
    if (state.pinBuffer.length === 4) setTimeout(pinSubmit, 180);
  }
  function pinSubmit() {
    if (state.pinBuffer.length !== 4) return;
    if (state.pinMode === 'set') {
      state.pinTemp = state.pinBuffer;
      state.pinBuffer = '';
      state.pinMode = 'confirm';
      if ($('pin-msg')) $('pin-msg').textContent = 'Confirme o novo PIN';
      updatePinDots();
      return;
    }
    if (state.pinMode === 'confirm') {
      if (state.pinBuffer === state.pinTemp) {
        prefs.kidsPin = state.pinBuffer;
        savePrefs();
        closePin();
        toast('PIN definido com sucesso.');
      } else {
        state.pinBuffer = '';
        updatePinDots();
        toast('PINs não coincidem. Tente de novo.');
        state.pinMode = 'set';
        if ($('pin-msg')) $('pin-msg').textContent = 'Escolha um PIN de 4 dígitos';
      }
      return;
    }
    /* unlock */
    if (state.pinBuffer === String(prefs.kidsPin || '0000')) {
      var cb = state.pinSuccess;
      closePin();
      if (typeof cb === 'function') cb();
    } else {
      state.pinBuffer = '';
      updatePinDots();
      toast('PIN incorreto.');
    }
  }

  function resetScreensaver() {
    clearTimeout(state.ssTimer);
    hideScreensaver();
    if (!prefs.screensaver || !state.ready) return;
    state.ssTimer = setTimeout(showScreensaver, SS_TIMEOUT);
  }
  function showScreensaver() {
    var s = $('screensaver');
    if (!s) return;
    clock();
    s.hidden = false;
  }
  function hideScreensaver() {
    var s = $('screensaver');
    if (s) s.hidden = true;
  }
  function hideOverlays(keepGuide) {
    closeSearch();
    hideScreensaver();
    var ctx = $('context-menu');
    if (ctx) ctx.hidden = true;
    if (!keepGuide) { /* don't force close guide */ }
  }

  function showContext(btn, x, y) {
    state.ctxApp = btn;
    var menu = $('context-menu');
    if (!menu) return;
    menu.hidden = false;
    menu.style.left = Math.min(x, window.innerWidth - 220) + 'px';
    menu.style.top = Math.min(y, window.innerHeight - 100) + 'px';
    var first = menu.querySelector('button');
    if (first) first.focus();
  }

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
      loadApps();
      toast('Aplicativos atualizados (' + state.apps.length + ').');
    } else if (name === 'reload') {
      window.location.reload();
    } else if (name === 'reset-prefs') {
      resetPrefs();
    } else if (name === 'open-search') {
      openSearch();
    } else if (name === 'show-guide') {
      showGuide();
    } else if (name === 'set-pin') {
      openPin('set');
    }
  }

  function moveFocus(dir) {
    var scopeSel = '#page-' + state.page + ' button, #page-' + state.page + ' input, .nav-item, .icon-btn, .quick-chip';
    if (!$('search-overlay').hidden) scopeSel = '#search-overlay button, #search-overlay input';
    if (!$('pin-overlay').hidden) scopeSel = '#pin-overlay button';
    if (!$('guide-overlay').hidden) scopeSel = '#guide-overlay button';
    var scope = document.querySelectorAll(scopeSel);
    var items = Array.prototype.slice.call(scope).filter(function (e) {
      return e.offsetWidth > 0 && e.offsetHeight > 0 && !e.disabled;
    });
    var cur = document.activeElement;
    if (!cur || items.indexOf(cur) < 0) { if (items[0]) items[0].focus(); return; }
    var a = cur.getBoundingClientRect();
    var ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    var best = null, bs = Infinity;
    items.forEach(function (it) {
      if (it === cur) return;
      var r = it.getBoundingClientRect();
      var dx = r.left + r.width / 2 - ax, dy = r.top + r.height / 2 - ay;
      var fwd = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
      var cross = (dir === 'left' || dir === 'right') ? Math.abs(dy) : Math.abs(dx);
      if (fwd < 4) return;
      var score = fwd + cross * 3 + (cross > fwd * 1.2 ? 2000 : 0);
      if (score < bs) { bs = score; best = it; }
    });
    if (best) {
      best.focus();
      playFocusSound();
    }
  }

  /* Events */
  on(document, 'click', function (e) {
    resetScreensaver();
    var t = e.target, el;
    var ctx = $('context-menu');
    if (ctx && !ctx.hidden && !closest(t, '#context-menu')) ctx.hidden = true;

    if ((el = closest(t, '[data-ctx]'))) {
      var act = el.getAttribute('data-ctx');
      var btn = state.ctxApp;
      if (ctx) ctx.hidden = true;
      if (btn && act === 'favorite') toggleFav(btn.getAttribute('data-package'));
      if (btn && act === 'launch') launch(btn);
      return;
    }
    if ((el = closest(t, '.app-card')) || (el = closest(t, '.quick-chip[data-package]'))) {
      return launch(el);
    }
    if ((el = closest(t, '[data-action]'))) return action(el.getAttribute('data-action'));
    if ((el = closest(t, '[data-filter]'))) return goPage('apps', el.getAttribute('data-filter'));
    if ((el = closest(t, '[data-page]'))) return goPage(el.getAttribute('data-page'));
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
      setPref(el.getAttribute('data-pref-toggle'), !prefs[el.getAttribute('data-pref-toggle')]);
      return;
    }
    if ((el = closest(t, '#pin-pad button'))) {
      pinDigit(el.getAttribute('data-digit'));
      return;
    }
  });

  on(document, 'contextmenu', function (e) {
    var card = closest(e.target, '.app-card');
    if (card) {
      e.preventDefault();
      showContext(card, e.clientX, e.clientY);
    }
  });

  /* Long press for favorite (TV remote center hold approximated by timer on keydown) */
  on(document, 'mousedown', function (e) {
    var card = closest(e.target, '.app-card');
    if (!card) return;
    clearTimeout(state.longPressTimer);
    state.longPressTimer = setTimeout(function () {
      toggleFav(card.getAttribute('data-package'));
    }, 650);
  });
  on(document, 'mouseup', function () { clearTimeout(state.longPressTimer); });
  on(document, 'mouseleave', function () { clearTimeout(state.longPressTimer); });

  on($('app-search'), 'input', function () { renderApps(); resetScreensaver(); });
  on($('global-search'), 'input', function (e) { renderGlobalSearch(e.target.value); });
  on($('guide-close'), 'click', hideGuide);
  on($('pin-cancel'), 'click', closePin);

  on(document, 'keydown', function (e) {
    resetScreensaver();
    var code = e.keyCode || e.which || 0;
    var key = e.key || '';
    var dir = null;

    if (!state.ready && $('guide-overlay').hidden) { e.preventDefault(); return; }

    if (key === 'ArrowLeft' || code === 21 || code === 37) dir = 'left';
    else if (key === 'ArrowRight' || code === 22 || code === 39) dir = 'right';
    else if (key === 'ArrowUp' || code === 19 || code === 38) dir = 'up';
    else if (key === 'ArrowDown' || code === 20 || code === 40) dir = 'down';

    var typing = document.activeElement && document.activeElement.tagName === 'INPUT';

    if (dir) {
      if (typing && (dir === 'left' || dir === 'right')) return;
      e.preventDefault();
      moveFocus(dir);
      return;
    }

    if ((code === 23 || code === 66) && key !== 'Enter' && document.activeElement && !typing) {
      e.preventDefault();
      /* long-press favorite on app-card */
      var ae = document.activeElement;
      if (ae && ae.className.indexOf('app-card') >= 0) {
        clearTimeout(state.longPressTimer);
        state.longPressTimer = setTimeout(function () {
          toggleFav(ae.getAttribute('data-package'));
        }, 650);
      }
      document.activeElement.click();
      return;
    }
    if (code === 23 || key === 'Enter') {
      clearTimeout(state.longPressTimer);
    }

    if (key === 'Escape' || key === 'Backspace' || key === 'GoBack' || code === 4 || code === 27 || (code === 8 && !typing)) {
      e.preventDefault();
      if (!$('screensaver').hidden) { hideScreensaver(); return; }
      if (!$('search-overlay').hidden) { closeSearch(); return; }
      if (!$('pin-overlay').hidden) { closePin(); return; }
      if (!$('guide-overlay').hidden) { hideGuide(); return; }
      if (!$('context-menu').hidden) { $('context-menu').hidden = true; return; }
      if (typing && document.activeElement.value) {
        if (code !== 8 && key !== 'Backspace') document.activeElement.blur();
        return;
      }
      if (state.page !== 'home') goPage('home');
    }

    /* digit keys for PIN */
    if (!$('pin-overlay').hidden && key >= '0' && key <= '9') {
      pinDigit(key);
    }
  });

  on(document, 'keyup', function (e) {
    var code = e.keyCode || e.which || 0;
    if (code === 23 || e.key === 'Enter') clearTimeout(state.longPressTimer);
  });

  on(document, 'visibilitychange', function () {
    if (!document.hidden && state.ready) {
      state.tries = 0;
      loadApps();
      clock();
      state.network.online = navigator.onLine;
      updateNetworkUI();
      resetScreensaver();
    }
  });
  on(window, 'focus', function () {
    if (state.ready) { state.tries = 0; loadApps(); resetScreensaver(); }
  });
  on(window, 'online', function () { state.network.online = true; updateNetworkUI(); });
  on(window, 'offline', function () { state.network.online = false; updateNetworkUI(); });
  on(window, 'resize', scale);
  on(document, 'mousemove', resetScreensaver);
  on(document, 'pointerdown', resetScreensaver);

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
      renderQuick();
    },
    setNetwork: function (info) {
      try {
        if (typeof info === 'string') info = JSON.parse(info);
        state.network = Object.assign({}, state.network, info || {});
        updateNetworkUI();
      } catch (e) { log('setNetwork', e); }
    }
  };

  /* Boot */
  applyPrefs();
  updateNetworkUI();
  scale();
  clock();
  setInterval(clock, 15000);
  splash(12, 'Iniciando sistema...');
  setTimeout(function () { splash(40, 'Carregando interface...'); loadVersion(); }, 500);
  setTimeout(function () { splash(70, 'Buscando aplicativos...'); }, 1100);
  setTimeout(function () {
    try { loadApps(); loadDevice(); } catch (e) { log('boot', e); }
    splash(92, 'Quase pronto...');
    waitReady();
  }, 1700);
  setTimeout(finishBoot, MAX_SPLASH);
}());
