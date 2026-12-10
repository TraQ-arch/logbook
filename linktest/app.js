// Link test — throwaway page for checking map links and the share target on Android.
(function () {
  'use strict';
  var KEY = 'linktest.v1';
  var DEFAULT = { lat: 21.0288, lng: 105.8523, label: 'default landmark' };
  var point = DEFAULT;

  // ---------- storage (light, per device) ----------
  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || { marks: {}, shares: [], short: [] }; }
    catch (e) { return { marks: {}, shares: [], short: [] }; }
  }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  var state = load();

  var standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var modeName = standalone ? 'installed app' : 'browser';
  document.getElementById('mode').textContent = 'Now running as: ' + modeName + '.';

  // ---------- coordinate parsing ----------
  function dmsToDec(d, m, s, hemi) {
    var v = Number(d) + Number(m || 0) / 60 + Number(s || 0) / 3600;
    return /[SW]/i.test(hemi) ? -v : v;
  }
  function parseCoords(txt) {
    if (!txt) return null;
    var t = String(txt);
    var m;
    // Google target pair !3d…!4d… (preferred over the @ viewport pair)
    m = t.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
    if (m) return { lat: +m[1], lng: +m[2], how: '!3d/!4d pair' };
    // DMS: 21°01'43.7"N 105°51'08.3"E
    m = t.match(/(\d+)°\s*(\d+)['′]\s*([\d.]+)["″]?\s*([NS])[\s,]+(\d+)°\s*(\d+)['′]\s*([\d.]+)["″]?\s*([EW])/i);
    if (m) return { lat: dmsToDec(m[1], m[2], m[3], m[4]), lng: dmsToDec(m[5], m[6], m[7], m[8]), how: 'degrees-minutes-seconds' };
    // q= / query= / destination= / ll=
    m = t.match(/[?&](?:q|query|destination|ll|daddr)=(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
    if (m) return { lat: +m[1], lng: +m[2], how: 'query parameter' };
    // @lat,lng viewport (last resort)
    m = t.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (m) return { lat: +m[1], lng: +m[2], how: '@ viewport pair (less exact)' };
    // plain decimal pair
    m = t.match(/(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/);
    if (m) return { lat: +m[1], lng: +m[2], how: 'decimal pair' };
    return null;
  }
  function valid(p) { return p && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180; }
  function fmt(n) { return Number(n).toFixed(6).replace(/0+$/, '').replace(/\.$/, ''); }

  // ---------- link variants ----------
  var VARIANTS = [
    { id: 'geo-plain', name: 'geo: plain', make: function (a, b) { return 'geo:' + a + ',' + b; } },
    { id: 'geo-q', name: 'geo: with pin', make: function (a, b) { return 'geo:' + a + ',' + b + '?q=' + a + ',' + b; } },
    { id: 'geo-q-label', name: 'geo: with labelled pin', make: function (a, b) { return 'geo:0,0?q=' + a + ',' + b + '(Test%20point)'; } },
    { id: 'gmaps-search', name: 'Google Maps URLs · search', make: function (a, b) { return 'https://www.google.com/maps/search/?api=1&query=' + a + '%2C' + b; } },
    { id: 'gmaps-dir', name: 'Google Maps URLs · directions', make: function (a, b) { return 'https://www.google.com/maps/dir/?api=1&destination=' + a + '%2C' + b; } },
    { id: 'maps-q', name: 'maps.google.com ?q=', make: function (a, b) { return 'https://maps.google.com/?q=' + a + ',' + b; } },
    { id: 'intent', name: 'Android intent to Maps app', make: function (a, b) { return 'intent://maps.google.com/maps?q=' + a + ',' + b + '#Intent;scheme=https;package=com.google.android.apps.maps;end'; } },
    { id: 'nav', name: 'google.navigation: (starts navigation)', warn: 'Starts turn-by-turn navigation straight away; stop it in Maps afterwards.', make: function (a, b) { return 'google.navigation:q=' + a + ',' + b; } }
  ];
  var OUTCOMES = ['Maps app directly', 'App chooser', 'Browser page', 'Nothing / error'];

  function markKey(id) { return id + '|' + modeName; }

  function renderLinks() {
    var box = document.getElementById('links');
    box.innerHTML = '';
    var a = fmt(point.lat), b = fmt(point.lng);
    VARIANTS.forEach(function (v) {
      var href = v.make(a, b);
      var div = document.createElement('div');
      div.className = 'link';
      var link = document.createElement('a');
      link.href = href;
      link.textContent = v.name + ' ↗';
      if (/^https:/.test(href)) link.target = '_blank';
      link.rel = 'noopener';
      div.appendChild(link);
      var code = document.createElement('code');
      code.textContent = href;
      div.appendChild(code);
      if (v.warn) { var w = document.createElement('div'); w.className = 'warn'; w.textContent = v.warn; div.appendChild(w); }
      var opts = document.createElement('div');
      opts.className = 'opts';
      OUTCOMES.forEach(function (o) {
        var btn = document.createElement('button');
        btn.textContent = o;
        if (state.marks[markKey(v.id)] === o) btn.className = 'on';
        btn.onclick = function () {
          state.marks[markKey(v.id)] = o; save(state); renderLinks();
        };
        opts.appendChild(btn);
      });
      div.appendChild(opts);
      box.appendChild(div);
    });
  }

  function setPoint(p, label) {
    point = { lat: p.lat, lng: p.lng, label: label };
    document.getElementById('coordOut').textContent = 'Using ' + fmt(p.lat) + ', ' + fmt(p.lng) + ' (' + label + ').';
    renderLinks();
  }

  document.getElementById('coordGo').onclick = function () {
    var p = parseCoords(document.getElementById('coordIn').value);
    if (valid(p)) { setPoint(p, 'pasted, read as ' + p.how); state.pasteOk = p.how; save(state); }
    else { document.getElementById('coordOut').textContent = 'Could not read coordinates from that text.'; state.pasteFail = document.getElementById('coordIn').value.slice(0, 80); save(state); }
  };

  document.getElementById('gpsGo').onclick = function () {
    var out = document.getElementById('coordOut');
    if (!navigator.geolocation) { out.textContent = 'No GPS available in this browser.'; return; }
    out.textContent = 'Asking for position…';
    var t0 = Date.now();
    navigator.geolocation.getCurrentPosition(function (pos) {
      var acc = Math.round(pos.coords.accuracy);
      setPoint({ lat: pos.coords.latitude, lng: pos.coords.longitude }, 'GPS ±' + acc + ' m');
      state.gps = { accuracy: acc, seconds: Math.round((Date.now() - t0) / 100) / 10, mode: modeName };
      save(state);
    }, function (err) {
      out.textContent = 'GPS error: ' + err.message;
      state.gps = { error: err.message, mode: modeName }; save(state);
    }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  };

  // ---------- short link ----------
  document.getElementById('shortGo').onclick = function () {
    var url = document.getElementById('shortIn').value.trim();
    var out = document.getElementById('shortOut');
    if (!url) return;
    var direct = parseCoords(url);
    var rec = { at: new Date().toISOString(), host: (url.match(/^https?:\/\/([^\/]+)/) || [])[1] || '?', mode: modeName };
    if (valid(direct)) { rec.result = 'coordinates in the link text itself (' + direct.how + ')'; }
    out.textContent = 'Trying to follow the link…';
    fetch(url, { redirect: 'follow' }).then(function (r) {
      var p = parseCoords(r.url);
      rec.result = 'readable; final address ' + (valid(p) ? 'contains coordinates (' + p.how + ')' : 'has no coordinates');
      out.textContent = rec.result;
    }).catch(function (e) {
      rec.result = (rec.result ? rec.result + '; ' : '') + 'blocked by the browser (' + e.message + ')';
      out.textContent = rec.result + '. As expected: coordinates must come from GPS or pasting.';
    }).then(function () { state.short.push(rec); save(state); });
  };

  // ---------- share target ----------
  function receiveShare() {
    var q = new URLSearchParams(location.search);
    if (!q.has('title') && !q.has('text') && !q.has('url')) return;
    var rec = { at: new Date().toISOString(), title: q.get('title') || '', text: q.get('text') || '', url: q.get('url') || '', mode: modeName };
    var all = [rec.title, rec.text, rec.url].join('\n');
    var p = parseCoords(all);
    rec.coords = valid(p) ? p.how : 'none';
    state.shares.push(rec); save(state);
    history.replaceState(null, '', location.pathname);
    var b = document.createElement('div');
    b.className = 'banner';
    b.textContent = 'Received a share from another app. Details in section 4.';
    document.querySelector('header').appendChild(b);
    setTimeout(function () { document.getElementById('shares').scrollIntoView({ behavior: 'smooth' }); }, 200);
  }

  function renderShares() {
    var box = document.getElementById('shares');
    box.innerHTML = '';
    if (!state.shares.length) { box.innerHTML = '<p class="out">Nothing received yet.</p>'; return; }
    state.shares.slice().reverse().forEach(function (s, i) {
      var d = document.createElement('div');
      d.className = 'share';
      d.innerHTML = '<b>Share ' + (state.shares.length - i) + ' · ' + s.at.slice(11, 16) + ' UTC · ' + s.mode + '</b>';
      ['title', 'text', 'url'].forEach(function (k) {
        var l = document.createElement('div'); l.innerHTML = '<b>' + k + '</b>';
        var pre = document.createElement('pre'); pre.textContent = s[k] || '(empty)';
        d.appendChild(l); d.appendChild(pre);
      });
      var c = document.createElement('div'); c.innerHTML = '<b>coordinates found</b> ' + s.coords;
      d.appendChild(c);
      box.appendChild(d);
    });
  }

  // ---------- report ----------
  function report() {
    var L = [];
    L.push('LINK TEST REPORT ' + new Date().toISOString().slice(0, 16));
    L.push('Device: ' + navigator.userAgent);
    L.push('Now running as: ' + modeName);
    L.push('');
    L.push('MAP LINKS');
    ['browser', 'installed app'].forEach(function (m) {
      VARIANTS.forEach(function (v) {
        var o = state.marks[v.id + '|' + m];
        if (o) L.push('- [' + m + '] ' + v.name + ': ' + o);
      });
    });
    L.push('');
    L.push('PASTED COORDINATES: ' + (state.pasteOk ? 'read as ' + state.pasteOk : 'not tried') + (state.pasteFail ? ' | failed once on: ' + state.pasteFail : ''));
    L.push('GPS: ' + (state.gps ? (state.gps.error ? 'error ' + state.gps.error : '±' + state.gps.accuracy + ' m in ' + state.gps.seconds + ' s') + ' [' + state.gps.mode + ']' : 'not tried'));
    L.push('');
    L.push('SHORT LINKS');
    if (!state.short.length) L.push('- not tried');
    state.short.forEach(function (s) { L.push('- ' + s.host + ' [' + s.mode + ']: ' + s.result); });
    L.push('');
    L.push('SHARES RECEIVED');
    if (!state.shares.length) L.push('- none');
    state.shares.forEach(function (s, i) {
      L.push('- Share ' + (i + 1) + ' [' + s.mode + '] coordinates: ' + s.coords);
      L.push('  title: ' + JSON.stringify(s.title));
      L.push('  text: ' + JSON.stringify(s.text));
      L.push('  url: ' + JSON.stringify(s.url));
    });
    return L.join('\n');
  }
  document.getElementById('copyRep').onclick = function () {
    var txt = report();
    document.getElementById('repOut').textContent = txt;
    if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () {
      document.getElementById('copyRep').textContent = 'Copied ✓';
      setTimeout(function () { document.getElementById('copyRep').textContent = 'Copy report'; }, 2000);
    }, function () {});
  };
  document.getElementById('clearRep').onclick = function () {
    if (!confirm('Clear all marks and received shares on this phone?')) return;
    state = { marks: {}, shares: [], short: [] }; save(state); renderLinks(); renderShares();
    document.getElementById('repOut').textContent = '';
  };

  // ---------- start ----------
  receiveShare();
  setPoint(DEFAULT, DEFAULT.label);
  renderShares();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
})();
