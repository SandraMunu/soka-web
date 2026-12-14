(function () {
  if (window.__sgfb) return;
  window.__sgfb = true;

  var API = '/api/feedback';
  var NAME_KEY = 'sgfb_name';
  var SEEN_KEY = 'sgfb_seen';
  var items = [];
  var TOUCH = window.matchMedia && matchMedia('(pointer:coarse)').matches;
  var mode = 'idle';
  var openId = null;
  var draft = null;
  var listOpen = false;
  var listAll = false;
  var showResolved = false;

  function route() { return location.hash || '#inicio'; }
  function routeBase(r) { return (r || '#inicio').split('/').slice(0, 2).join('/'); }
  function sameScreen(c) { return routeBase(c.route) === routeBase(route()); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function ago(ts) {
    var s = (Date.now() - new Date(ts).getTime()) / 1000;
    if (s < 60) return 'ahora';
    if (s < 3600) return 'hace ' + Math.floor(s / 60) + ' min';
    if (s < 86400) return 'hace ' + Math.floor(s / 3600) + ' h';
    return new Date(ts).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
  }
  function sectionTitle() {
    var h = document.querySelector('#view h1, main h1, h1, h2');
    return h ? h.innerText.replace(/\s+/g, ' ').trim().slice(0, 120) : document.title;
  }
  function cssPath(el) {
    var parts = [];
    while (el && el.nodeType === 1 && el !== document.body && parts.length < 8) {
      if (el.id && !/^\d/.test(el.id)) { parts.unshift('#' + CSS.escape(el.id)); break; }
      var tag = el.tagName.toLowerCase();
      var sib = el.parentElement ? Array.prototype.filter.call(el.parentElement.children, function (c) { return c.tagName === el.tagName; }) : [];
      parts.unshift(sib.length > 1 ? tag + ':nth-of-type(' + (sib.indexOf(el) + 1) + ')' : tag);
      el = el.parentElement;
    }
    return parts.join(' > ');
  }
  function labelOf(el) {
    var t = (el.getAttribute('aria-label') || el.innerText || el.value || el.alt || '').replace(/\s+/g, ' ').trim();
    return t.slice(0, 60) || el.tagName.toLowerCase();
  }
  function initials(n) {
    return String(n || '?').trim().split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase();
  }
  function myName() { return localStorage.getItem(NAME_KEY) || ''; }
  function api(method, body) {
    return fetch(API, {
      method: method, credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) {
      return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Error'); return j; });
    });
  }

  function numbered() {
    return items.filter(function (c) { return sameScreen(c); })
      .slice().sort(function (a, b) { return a.ts.localeCompare(b.ts); });
  }
  function numberOf(c) {
    var all = items.filter(function (x) { return routeBase(x.route) === routeBase(c.route); })
      .slice().sort(function (a, b) { return a.ts.localeCompare(b.ts); });
    return all.indexOf(c) + 1;
  }

  var host = document.createElement('div');
  host.id = 'sgfb-host';
  host.style.cssText = 'position:fixed;z-index:2147483000;left:0;top:0;width:0;height:0;';
  var root = host.attachShadow({ mode: 'open' });
  root.innerHTML =
    '<style>' +
    ':host{all:initial}' +
    '*{box-sizing:border-box;font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif}' +
    'button{font:inherit}' +
    '.bar{position:fixed;left:20px;bottom:20px;display:flex;gap:8px;align-items:center}' +
    '.add{background:#1f3a5f;color:#fff;border:0;border-radius:999px;padding:13px 20px;font-size:15px;font-weight:600;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.25);display:flex;gap:8px;align-items:center}' +
    '.add:hover{background:#2a4d7c}' +
    '.add.on{background:#f5a524;color:#1a1a1a}' +
    '.see{background:#fff;color:#1f3a5f;border:1px solid #d5dbe3;border-radius:999px;padding:11px 16px;font-size:14px;font-weight:600;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.12);display:flex;gap:6px;align-items:center}' +
    '.see:hover{background:#f3f6fa}' +
    '.n{background:#f5a524;color:#1a1a1a;border-radius:999px;padding:0 7px;font-size:12px;min-width:20px;text-align:center}' +
    '.hint{position:fixed;left:20px;bottom:82px;width:300px;background:#fff;color:#1a1a1a;border-radius:14px;padding:16px;box-shadow:0 12px 40px rgba(0,0,0,.25);font-size:14px;line-height:1.45;display:none}' +
    '.hint.on{display:block}' +
    '.hint:after{content:"";position:absolute;left:34px;bottom:-8px;border:8px solid transparent;border-bottom:0;border-top-color:#fff}' +
    '.hint b{display:block;font-size:15px;margin-bottom:4px}' +
    '.hint .ok{margin-top:10px}' +
    '.banner{position:fixed;left:50%;top:14px;transform:translateX(-50%);background:#1f3a5f;color:#fff;border-radius:999px;padding:8px 8px 8px 18px;font-size:14px;box-shadow:0 8px 24px rgba(0,0,0,.28);display:none;align-items:center;gap:10px;white-space:nowrap;max-width:calc(100vw - 24px)}' +
    '.banner.on{display:flex}' +
    '.banner span{overflow:hidden;text-overflow:ellipsis}' +
    '.banner button{border:0;border-radius:999px;padding:7px 12px;font-size:13px;font-weight:600;cursor:pointer}' +
    '.bgen{background:rgba(255,255,255,.15);color:#fff}' +
    '.bcan{background:#fff;color:#1f3a5f}' +
    '.hl{position:fixed;pointer-events:none;border:2px solid #f5a524;background:rgba(245,165,36,.12);border-radius:6px;display:none}' +
    '.pin{position:fixed;width:30px;height:30px;margin:-30px 0 0 -2px;border-radius:15px 15px 15px 2px;background:#f5a524;color:#1a1a1a;border:2px solid #fff;font-size:13px;font-weight:700;cursor:pointer;box-shadow:0 3px 10px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;padding:0;transition:transform .1s}' +
    '.pin:hover,.pin.act{transform:scale(1.15);background:#1f3a5f;color:#fff}' +
    '.pin.new{background:#1f3a5f;color:#fff}' +
    '.pop{position:fixed;width:320px;max-width:calc(100vw - 24px);background:#fff;color:#1a1a1a;border-radius:14px;box-shadow:0 14px 44px rgba(0,0,0,.3);font-size:14px;display:none;flex-direction:column;max-height:min(480px,calc(100vh - 24px));overflow:hidden}' +
    '.pop.on{display:flex}' +
    '.ph{padding:12px 14px;border-bottom:1px solid #eef0f3;display:flex;justify-content:space-between;align-items:flex-start;gap:8px}' +
    '.ph b{font-size:14px}' +
    '.ph small{display:block;color:#6b7684;font-size:12px;margin-top:2px}' +
    '.x{background:none;border:0;color:#6b7684;font-size:22px;line-height:1;cursor:pointer;padding:0 2px}' +
    '.pb{padding:12px 14px;overflow:auto;display:flex;flex-direction:column;gap:10px}' +
    '.pf{padding:10px 14px 12px;border-top:1px solid #eef0f3;display:flex;flex-direction:column;gap:8px}' +
    '.msg{display:flex;gap:10px}' +
    '.av{flex:none;width:30px;height:30px;border-radius:50%;background:#e8eef7;color:#1f3a5f;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center}' +
    '.mt{flex:1;min-width:0}' +
    '.mt .who{font-size:13px}.mt .who b{font-weight:600}.mt .who span{color:#6b7684;font-size:12px;margin-left:4px}' +
    '.mt .tx{white-space:pre-wrap;word-wrap:break-word;margin-top:2px;line-height:1.4}' +
    'input,textarea{width:100%;border:1px solid #d5dbe3;border-radius:10px;padding:9px 11px;font-size:14px;background:#fff;color:#1a1a1a;outline:none}' +
    'input:focus,textarea:focus{border-color:#1f3a5f;box-shadow:0 0 0 3px rgba(31,58,95,.12)}' +
    'textarea{min-height:76px;resize:vertical;line-height:1.4}' +
    '.row{display:flex;gap:8px;align-items:center;justify-content:space-between}' +
    '.tip{font-size:12px;color:#6b7684}' +
    '.btn{border:0;border-radius:10px;padding:9px 16px;font-size:14px;font-weight:600;cursor:pointer}' +
    '.pri{background:#1f3a5f;color:#fff}.pri:hover{background:#2a4d7c}.pri:disabled{opacity:.45;cursor:default}' +
    '.ghost{background:#f1f4f8;color:#1f3a5f}.ghost:hover{background:#e6ebf2}' +
    '.okb{background:#e3f4e8;color:#1d6b35}.okb:hover{background:#d3eedb}' +
    '.lnk{background:none;border:0;color:#1f3a5f;font-size:12px;cursor:pointer;padding:0;text-decoration:underline}' +
    '.st{font-size:11px;font-weight:600;border-radius:999px;padding:2px 8px;background:#fdf1dc;color:#8a5a00;white-space:nowrap}' +
    '.st.ok{background:#e3f4e8;color:#1d6b35}' +
    '.err{color:#b42318;font-size:12px}' +
    '.drawer{position:fixed;left:20px;bottom:82px;width:360px;max-width:calc(100vw - 40px);max-height:calc(100vh - 110px);background:#fff;color:#1a1a1a;border-radius:16px;box-shadow:0 14px 44px rgba(0,0,0,.28);display:none;flex-direction:column;overflow:hidden;font-size:14px}' +
    '.drawer.on{display:flex}' +
    '.dh{padding:14px 16px 10px;display:flex;justify-content:space-between;align-items:center}' +
    '.dh b{font-size:16px}' +
    '.seg{display:flex;gap:6px;padding:0 16px 10px;align-items:center;flex-wrap:wrap}' +
    '.chip{border:1px solid #d5dbe3;background:#fff;border-radius:999px;padding:5px 11px;font-size:12px;cursor:pointer;color:#1a1a1a}' +
    '.chip.on{background:#1f3a5f;color:#fff;border-color:#1f3a5f}' +
    '.chk{margin-left:auto;font-size:12px;color:#6b7684;display:flex;gap:5px;align-items:center;cursor:pointer}' +
    '.chk input{width:auto;margin:0}' +
    '.dl{overflow:auto;padding:0 10px 10px;flex:1}' +
    '.it{display:flex;gap:10px;padding:10px 8px;border-radius:10px;cursor:pointer;align-items:flex-start;border:0;background:none;width:100%;text-align:left;color:inherit}' +
    '.it:hover{background:#f4f6f9}' +
    '.num{flex:none;width:26px;height:26px;border-radius:13px 13px 13px 2px;background:#f5a524;color:#1a1a1a;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center}' +
    '.num.ok{background:#e3f4e8;color:#1d6b35}' +
    '.it .tx{-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.35;margin-top:2px}' +
    '.it .sub{font-size:12px;color:#6b7684;margin-top:3px}' +
    '.empty{text-align:center;color:#6b7684;padding:26px 16px;line-height:1.5}' +
    '.empty .btn{margin-top:10px}' +
    '.toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%) translateY(20px);background:#1d6b35;color:#fff;border-radius:999px;padding:11px 18px;font-size:14px;font-weight:600;box-shadow:0 8px 24px rgba(0,0,0,.25);opacity:0;transition:all .25s;pointer-events:none}' +
    '.toast.on{opacity:1;transform:translateX(-50%) translateY(0)}' +
    '@media (max-width:760px){.bar{left:12px;bottom:86px}.hint,.drawer{left:12px;bottom:146px}.see .lbl{display:none}.banner{top:calc(env(safe-area-inset-top) + 10px);left:12px;right:12px;transform:none;max-width:none;flex-wrap:wrap;justify-content:center;border-radius:18px;padding:12px;gap:10px;font-size:15px}.banner span{flex:1 1 100%;text-align:center;font-weight:600}.banner button{flex:1 1 0;padding:10px 12px;font-size:14px}.add{padding:11px 16px;font-size:14px}}' +
    '@media (pointer:coarse){.kb{display:none}input,textarea{font-size:16px}}' +
    '@media (max-width:760px){.pop{left:0!important;right:0;top:auto!important;bottom:0;width:100%;max-width:100%;border-radius:18px 18px 0 0;max-height:72vh;box-shadow:0 -10px 40px rgba(0,0,0,.3);padding-bottom:env(safe-area-inset-bottom)}' +
    '.drawer{left:0;right:0;bottom:0;width:100%;max-width:100%;border-radius:18px 18px 0 0;max-height:80vh;padding-bottom:env(safe-area-inset-bottom)}' +
    '.btn{padding:11px 18px}.x{font-size:28px;padding:0 6px}.ph,.pb,.pf{padding-left:16px;padding-right:16px}}' +
    '</style>' +
    '<div class="hl" id="hl"></div>' +
    '<div class="bar"><button class="add" id="add">💬 Comentar</button>' +
    '<button class="see" id="see" title="Ver todos los comentarios"><span class="lbl">Comentarios</span> <span class="n" id="count">0</span></button></div>' +
    '<div id="pins"></div>' +
    '<div class="banner" id="banner"><span>👆 ' + (TOUCH ? 'Toca' : 'Haz clic') + ' donde quieras comentar</span>' +
    '<button class="bgen" id="general">Comentario general</button><button class="bcan" id="cancel">Cancelar</button></div>' +
    '<div class="pop" id="pop" role="dialog"></div>' +
    '<div class="drawer" id="drawer" role="dialog" aria-label="Comentarios"></div>' +
    '<div class="hint" id="hint"><b>👋 ¿Algo que comentar?</b>Pulsa «Comentar» y luego ' + (TOUCH ? 'toca' : 'haz clic en') + ' cualquier parte de la web. Tu comentario quedará pegado justo ahí.<div class="ok"><button class="btn pri" id="hintOk">Entendido</button></div></div>' +
    '<div class="toast" id="toast"></div>';
  document.body.appendChild(host);

  var $ = function (id) { return root.getElementById(id); };

  function toast(t) {
    var el = $('toast'); el.textContent = t; el.classList.add('on');
    clearTimeout(toast._t); toast._t = setTimeout(function () { el.classList.remove('on'); }, 2600);
  }

  function elFor(c) {
    if (!c.target || !c.target.selector) return null;
    try { return document.querySelector(c.target.selector); } catch (e) { return null; }
  }
  function pinPoint(c) {
    var el = elFor(c); if (!el) return null;
    var r = el.getBoundingClientRect();
    if (!r.width && !r.height) return null;
    var fx = typeof c.target.x === 'number' ? c.target.x : 0.5;
    var fy = typeof c.target.y === 'number' ? c.target.y : 0.5;
    return { x: r.left + fx * r.width, y: r.top + fy * r.height };
  }
  function drawPins() {
    var html = '', placed = [];
    numbered().forEach(function (c, i) {
      if (c.status === 'resuelto' && openId !== c.id) return;
      var p = pinPoint(c); if (!p) return;
      for (var k = 0; k < placed.length; k++) {
        if (Math.abs(placed[k].x - p.x) < 26 && Math.abs(placed[k].y - p.y) < 26) { p.x = placed[k].x + 30; k = -1; }
      }
      placed.push({ x: p.x, y: p.y });
      if (p.x < -20 || p.y < -20 || p.x > innerWidth + 20 || p.y > innerHeight + 20) return;
      html += '<button class="pin' + (openId === c.id ? ' act' : '') + '" data-id="' + esc(c.id) + '" style="left:' + p.x + 'px;top:' + p.y + 'px" title="' + esc(c.name) + ': ' + esc(c.text.slice(0, 60)) + '">' + (i + 1) + '</button>';
    });
    if (draft && draft.px != null) {
      html += '<div class="pin new" style="left:' + draft.px + 'px;top:' + draft.py + 'px">+</div>';
    }
    var pins = $('pins');
    if (pins.innerHTML !== html) pins.innerHTML = html;
  }
  var raf = 0;
  function schedule() { if (!raf) raf = requestAnimationFrame(function () { raf = 0; drawPins(); placePop(); }); }
  addEventListener('scroll', schedule, true);
  addEventListener('resize', schedule);
  if (window.visualViewport) { visualViewport.addEventListener('resize', schedule); visualViewport.addEventListener('scroll', schedule); }
  setInterval(schedule, 700);

  $('pins').addEventListener('click', function (e) {
    var b = e.target.closest('.pin[data-id]'); if (!b) return;
    openThread(b.getAttribute('data-id'));
  });

  var popAnchor = null;
  function placePop() {
    var pop = $('pop'); if (!pop.classList.contains('on') || !popAnchor) return;
    if (innerWidth <= 760) {
      var vv = window.visualViewport, kb = vv ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0;
      pop.style.bottom = kb + 'px';
      if (vv) pop.style.maxHeight = Math.round(vv.height * 0.9) + 'px';
      return;
    }
    pop.style.bottom = ''; pop.style.maxHeight = '';
    var a = popAnchor(); if (!a) return;
    var w = pop.offsetWidth, h = pop.offsetHeight;
    if (a.dock) { var br = $('add').getBoundingClientRect(); pop.style.left = Math.max(12, br.left) + 'px'; pop.style.top = Math.max(12, br.top - h - 12) + 'px'; return; }
    var x = a.x + 18, y = a.y - 20;
    if (x + w > innerWidth - 12) x = a.x - w - 18;
    if (x < 12) x = Math.max(12, (innerWidth - w) / 2);
    y = Math.min(Math.max(12, y), innerHeight - h - 12);
    pop.style.left = x + 'px'; pop.style.top = y + 'px';
  }
  function closePop() {
    $('pop').classList.remove('on'); openId = null; draft = null; popAnchor = null; drawPins();
  }

  function composeHTML() {
    var n = myName();
    return '<div class="ph"><div><b>Nuevo comentario</b><small>' +
      (draft.target ? '📍 ' + esc(draft.target.label) : '🗂 Sobre la pantalla «' + esc(sectionTitle()) + '»') +
      '</small></div><button class="x" data-a="close" aria-label="Cerrar">×</button></div>' +
      '<div class="pb">' +
      (n ? '' : '<input id="cName" placeholder="Tu nombre (solo la primera vez)" maxlength="80" autocomplete="name">') +
      '<textarea id="cText" placeholder="¿Qué te gustaría cambiar o comentar aquí?" maxlength="5000"></textarea>' +
      '<div class="err" id="cErr"></div></div>' +
      '<div class="pf"><div class="row"><span class="tip">' +
      (n ? 'Como <b>' + esc(n) + '</b> · <button class="lnk" data-a="rename">cambiar</button>' : '<span class="kb">Ctrl + Enter para enviar</span>') +
      '</span><span style="display:flex;gap:6px"><button class="btn ghost" data-a="close">Cancelar</button>' +
      '<button class="btn pri" data-a="send">Enviar</button></span></div></div>';
  }
  function openCompose(target, px, py) {
    draft = { target: target, px: px, py: py };
    openId = null;
    var pop = $('pop');
    pop.innerHTML = composeHTML();
    pop.classList.add('on');
    popAnchor = px != null ? function () { return { x: px, y: py }; }
                           : function () { return { dock: true }; };
    drawPins(); placePop();
    var f = $(myName() ? 'cText' : 'cName'); if (f) f.focus();
  }

  function threadHTML(c) {
    var ok = c.status === 'resuelto';
    var msgs = [{ name: c.name, text: c.text, ts: c.ts }].concat(c.replies || []);
    return '<div class="ph"><div><b>Comentario ' + numberOf(c) + '</b> <span class="st' + (ok ? ' ok' : '') + '">' + (ok ? 'Resuelto' : 'Abierto') + '</span>' +
      '<small>' + (c.target && c.target.label ? '📍 ' + esc(c.target.label) : '🗂 ' + esc(c.section || c.route)) + '</small></div>' +
      '<button class="x" data-a="close" aria-label="Cerrar">×</button></div>' +
      '<div class="pb">' + msgs.map(function (m) {
        return '<div class="msg"><div class="av">' + esc(initials(m.name)) + '</div><div class="mt"><div class="who"><b>' + esc(m.name) + '</b><span>' + ago(m.ts) + '</span></div><div class="tx">' + esc(m.text) + '</div></div></div>';
      }).join('') + '</div>' +
      '<div class="pf">' +
      (myName() ? '' : '<input id="rName" placeholder="Tu nombre" maxlength="80">') +
      '<textarea id="rText" placeholder="Responder…" maxlength="5000" style="min-height:44px"></textarea>' +
      '<div class="err" id="rErr"></div>' +
      '<div class="row" style="justify-content:flex-end"><button class="btn pri" data-a="reply">Responder</button></div></div>';
  }
  function openThread(id) {
    var c = items.filter(function (x) { return x.id === id; })[0]; if (!c) return;
    closeList();
    var show = function () {
      openId = id; draft = null;
      var pop = $('pop'); pop.innerHTML = threadHTML(c); pop.classList.add('on');
      var el = elFor(c);
      if (el) {
        var r = el.getBoundingClientRect();
        if (r.top < 60 || r.bottom > innerHeight - 60) el.scrollIntoView({ block: 'center' });
        popAnchor = function () { return pinPoint(c); };
      } else {
        popAnchor = function () { return { dock: true }; };
      }
      drawPins(); placePop();
    };
    if (!sameScreen(c)) { location.hash = c.route; setTimeout(show, 450); } else show();
  }

  function takeName(inputId, errId) {
    var n = myName();
    var inp = $(inputId);
    if (inp) {
      n = inp.value.trim();
      if (!n) { $(errId).textContent = 'Escribe tu nombre para que sepamos quién comenta.'; inp.focus(); return null; }
      localStorage.setItem(NAME_KEY, n);
    }
    return n;
  }

  $('pop').addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]'); if (!b) return;
    var a = b.getAttribute('data-a');
    if (a === 'close') return closePop();
    if (a === 'rename') {
      var nn = prompt('¿Cómo te llamas?', myName());
      if (nn && nn.trim()) {
        var keep = $('cText').value;
        localStorage.setItem(NAME_KEY, nn.trim());
        $('pop').innerHTML = composeHTML(); $('cText').value = keep; $('cText').focus();
      }
      return;
    }
    if (a === 'send') return sendComment(b);
    var c = items.filter(function (x) { return x.id === openId; })[0]; if (!c) return;
    if (a === 'reply') {
      var name = takeName('rName', 'rErr'); if (!name) return;
      var t = $('rText').value.trim();
      if (!t) { $('rErr').textContent = 'Escribe una respuesta.'; $('rText').focus(); return; }
      b.disabled = true;
      api('POST', { type: 'reply', ref: c.id, name: name, text: t })
        .then(load).then(function () { openThread(c.id); toast('Respuesta enviada'); })
        .catch(function (er) { $('rErr').textContent = 'No se pudo enviar: ' + er.message; b.disabled = false; });
    }
  });
  $('pop').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      var b = root.querySelector('[data-a=send]') || root.querySelector('[data-a=reply]');
      if (b) { e.preventDefault(); b.click(); }
    }
  });

  function sendComment(btn) {
    var name = takeName('cName', 'cErr'); if (!name) return;
    var text = $('cText').value.trim();
    if (!text) { $('cErr').textContent = 'Escribe tu comentario.'; $('cText').focus(); return; }
    btn.disabled = true;
    api('POST', {
      type: 'comment', name: name, text: text, route: route(), section: sectionTitle(),
      target: draft && draft.target, viewport: innerWidth + 'x' + innerHeight
    }).then(function () {
      closePop(); toast('¡Gracias! Comentario guardado');
      return load();
    }).catch(function (er) {
      $('cErr').textContent = 'No se pudo enviar: ' + er.message; btn.disabled = false;
    });
  }

  function insideUI(e) { return e.composedPath && e.composedPath().indexOf(host) >= 0; }
  function onMove(e) {
    if (insideUI(e)) { $('hl').style.display = 'none'; return; }
    var r = e.target.getBoundingClientRect(), hl = $('hl');
    hl.style.display = 'block';
    hl.style.left = r.left - 2 + 'px'; hl.style.top = r.top - 2 + 'px';
    hl.style.width = r.width + 4 + 'px'; hl.style.height = r.height + 4 + 'px';
  }
  var down = null, placedAt = 0;
  function swallow(e) {
    if (insideUI(e)) return;
    if (e.type === 'pointerdown') down = { x: e.clientX, y: e.clientY, t: e.pointerType };
    if (e.pointerType !== 'touch' && e.type !== 'touchstart') e.preventDefault();
    e.stopPropagation();
  }
  function onUp(e) {
    if (insideUI(e) || e.pointerType === 'mouse' || !down) return;
    var moved = Math.abs(e.clientX - down.x) > 10 || Math.abs(e.clientY - down.y) > 10; down = null;
    if (moved) return;                       /* era un desplazamiento, no un toque */
    e.preventDefault(); e.stopPropagation();
    placeAt(document.elementFromPoint(e.clientX, e.clientY) || e.target, e.clientX, e.clientY);
  }
  function onPlace(e) {
    if (insideUI(e)) return;
    var ghost = Date.now() - placedAt < 800;  /* el toque ya lo colocó: este clic sobra */
    if (mode !== 'placing' && !ghost) return;
    e.preventDefault(); e.stopPropagation();
    if (!ghost) placeAt(e.target, e.clientX, e.clientY);
  }
  function placeAt(el, cx, cy) {
    if (mode !== 'placing') return;
    placedAt = Date.now();
    var e = { clientX: cx, clientY: cy };
    var r = el.getBoundingClientRect();
    var target = {
      selector: cssPath(el), label: labelOf(el),
      x: r.width ? Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) : 0.5,
      y: r.height ? Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) : 0.5
    };
    stopPlacing();
    openCompose(target, e.clientX, e.clientY);
  }
  function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); stopPlacing(); } }
  function startPlacing() {
    closePop(); closeList(); hideHint();
    mode = 'placing';
    $('add').classList.add('on'); $('add').textContent = '✕ Cancelar';
    $('banner').classList.add('on');
    document.documentElement.style.cursor = 'crosshair';
    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('pointerdown', swallow, true);
    document.addEventListener('mousedown', swallow, true);
    document.addEventListener('pointerup', onUp, true);
    document.addEventListener('click', onPlace, true);
    document.addEventListener('keydown', onKey, true);
  }
  function stopPlacing() {
    mode = 'idle';
    $('add').classList.remove('on'); $('add').textContent = '💬 Comentar';
    $('banner').classList.remove('on'); $('hl').style.display = 'none';
    document.documentElement.style.cursor = '';
    document.removeEventListener('mousemove', onMove, true);
    document.removeEventListener('pointerdown', swallow, true);
    document.removeEventListener('mousedown', swallow, true);
    document.removeEventListener('pointerup', onUp, true);
    setTimeout(function () { if (mode !== 'placing') document.removeEventListener('click', onPlace, true); }, 400);
    document.removeEventListener('keydown', onKey, true);
  }
  $('add').onclick = function () { if (mode === 'placing') stopPlacing(); else startPlacing(); };
  $('cancel').onclick = stopPlacing;
  $('general').onclick = function () { stopPlacing(); openCompose(null, null, null); };

  function listHTML() {
    var v = (listAll ? items : items.filter(sameScreen))
      .filter(function (c) { return showResolved || c.status !== 'resuelto'; });
    var body = v.length ? v.map(function (c) {
      var ok = c.status === 'resuelto';
      var nr = (c.replies || []).length;
      return '<button class="it" data-id="' + esc(c.id) + '"><span class="num' + (ok ? ' ok' : '') + '">' + (ok ? '✓' : numberOf(c)) + '</span>' +
        '<span style="flex:1;min-width:0"><span style="font-size:13px"><b>' + esc(c.name) + '</b> <span style="color:#6b7684;font-size:12px">· ' + ago(c.ts) + '</span></span>' +
        '<span class="tx" style="display:-webkit-box">' + esc(c.text) + '</span>' +
        '<span class="sub" style="display:block">' + (listAll ? esc(c.section || c.route) + ' · ' : '') +
        (nr ? '💬 ' + nr + ' respuesta' + (nr > 1 ? 's' : '') : (c.target && c.target.label ? '📍 ' + esc(c.target.label) : '🗂 General')) +
        '</span></span></button>';
    }).join('') : '<div class="empty">' + (listAll ? 'Todavía no hay comentarios.' : 'No hay comentarios ' + (showResolved ? '' : 'abiertos ') + 'en esta pantalla.') +
      '<br><button class="btn pri" data-a="new">💬 Añadir un comentario</button></div>';
    return '<div class="dh"><b>Comentarios</b><button class="x" data-a="closeList" aria-label="Cerrar">×</button></div>' +
      '<div class="seg"><button class="chip' + (listAll ? '' : ' on') + '" data-a="here">Esta pantalla</button>' +
      '<button class="chip' + (listAll ? ' on' : '') + '" data-a="all">Todas</button>' +
      '<label class="chk"><input type="checkbox" data-a="res"' + (showResolved ? ' checked' : '') + '> Ver resueltos</label></div>' +
      '<div class="dl">' + body + '</div>';
  }
  function renderList() { if (listOpen) $('drawer').innerHTML = listHTML(); }
  function openList() { closePop(); hideHint(); listOpen = true; $('drawer').classList.add('on'); renderList(); load(); }
  function closeList() { listOpen = false; $('drawer').classList.remove('on'); }
  $('see').onclick = function () { if (listOpen) closeList(); else openList(); };
  $('drawer').addEventListener('click', function (e) {
    var it = e.target.closest('.it'); if (it) { openThread(it.getAttribute('data-id')); return; }
    var b = e.target.closest('[data-a]'); if (!b) return;
    var a = b.getAttribute('data-a');
    if (a === 'closeList') closeList();
    if (a === 'here') { listAll = false; renderList(); }
    if (a === 'all') { listAll = true; renderList(); }
    if (a === 'res') { showResolved = b.checked; renderList(); }
    if (a === 'new') { closeList(); startPlacing(); }
  });

  function hideHint() { $('hint').classList.remove('on'); localStorage.setItem(SEEN_KEY, '1'); }
  $('hintOk').onclick = hideHint;
  if (!localStorage.getItem(SEEN_KEY)) setTimeout(function () { $('hint').classList.add('on'); }, 1200);

  function updateCount() {
    $('count').textContent = items.filter(function (c) { return c.status !== 'resuelto'; }).length;
  }
  function load() {
    return api('GET').then(function (j) { items = j.items || []; updateCount(); renderList(); drawPins(); })
      .catch(function () {});
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && mode === 'idle') { if ($('pop').classList.contains('on')) closePop(); else if (listOpen) closeList(); }
  });
  addEventListener('hashchange', function () { closePop(); setTimeout(function () { renderList(); drawPins(); }, 250); });
  setInterval(function () { if (!document.hidden && mode === 'idle' && !$('pop').classList.contains('on')) load(); }, 30000);
  load();
})();
