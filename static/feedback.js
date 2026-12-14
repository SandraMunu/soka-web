/* Widget de comentarios para revisión del cliente.
   Botón flotante → panel con los comentarios de la pantalla actual,
   formulario para añadir uno nuevo y opción de señalar un elemento. */
(function () {
  if (window.__sgfb) return;
  window.__sgfb = true;

  var API = '/api/feedback';
  var NAME_KEY = 'sgfb_name';
  var items = [];
  var showAll = false;
  var pinned = null;      // { selector, label }
  var picking = false;

  /* ---------- utilidades ---------- */
  function route() { return location.hash || '#inicio'; }
  function routeBase(r) { return (r || '').split('/').slice(0, 2).join('/'); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(ts) {
    var d = new Date(ts);
    return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' }) + ' ' +
      d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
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
    var t = (el.getAttribute('aria-label') || el.innerText || el.value || el.alt || el.tagName).replace(/\s+/g, ' ').trim();
    return t.slice(0, 80) || el.tagName.toLowerCase();
  }
  function api(method, body) {
    return fetch(API, {
      method: method, credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) {
      return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Error'); return j; });
    });
  }

  /* ---------- DOM ---------- */
  var host = document.createElement('div');
  host.id = 'sgfb-host';
  host.style.cssText = 'position:fixed;z-index:2147483000;left:0;bottom:0;';
  var root = host.attachShadow({ mode: 'open' });
  root.innerHTML =
    '<style>' +
    ':host{all:initial}' +
    '*{box-sizing:border-box;font-family:Inter,system-ui,-apple-system,sans-serif}' +
    '.fab{position:fixed;left:20px;bottom:20px;background:#1f3a5f;color:#fff;border:0;border-radius:999px;padding:12px 18px;font-size:14px;font-weight:600;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.25);display:flex;gap:8px;align-items:center}' +
    '.fab:hover{background:#2a4d7c}' +
    '.badge{background:#f5a524;color:#1a1a1a;border-radius:999px;padding:1px 8px;font-size:12px}' +
    '.panel{position:fixed;left:20px;bottom:80px;width:380px;max-width:calc(100vw - 40px);max-height:calc(100vh - 110px);background:#fff;color:#1a1a1a;border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.28);display:none;flex-direction:column;overflow:hidden;font-size:14px}' +
    '.panel.open{display:flex}' +
    '.hd{padding:14px 16px;background:#1f3a5f;color:#fff;display:flex;justify-content:space-between;align-items:center}' +
    '.hd b{font-size:15px}.hd small{display:block;opacity:.8;font-size:12px;margin-top:2px}' +
    '.x{background:none;border:0;color:#fff;font-size:22px;cursor:pointer;line-height:1}' +
    '.tabs{display:flex;gap:6px;padding:10px 16px 0}' +
    '.tab{border:1px solid #d5dbe3;background:#fff;border-radius:999px;padding:4px 10px;font-size:12px;cursor:pointer}' +
    '.tab.on{background:#1f3a5f;color:#fff;border-color:#1f3a5f}' +
    '.list{overflow:auto;padding:8px 16px;flex:1;min-height:60px}' +
    '.empty{color:#6b7684;text-align:center;padding:18px 0;font-size:13px}' +
    '.c{border:1px solid #e4e8ee;border-radius:10px;padding:10px 12px;margin:8px 0}' +
    '.c.res{opacity:.6}' +
    '.meta{display:flex;justify-content:space-between;font-size:12px;color:#6b7684;margin-bottom:4px}' +
    '.meta b{color:#1a1a1a}' +
    '.txt{white-space:pre-wrap;word-wrap:break-word}' +
    '.pin{display:inline-block;margin-top:6px;font-size:12px;color:#1f3a5f;background:#eef3fa;border-radius:6px;padding:2px 8px;cursor:pointer}' +
    '.sec{font-size:11px;color:#6b7684;margin-top:4px}' +
    '.rp{border-left:3px solid #d5dbe3;margin:6px 0 0;padding:2px 0 2px 8px;font-size:13px}' +
    '.acts{display:flex;gap:10px;margin-top:6px}' +
    '.lnk{background:none;border:0;color:#1f3a5f;font-size:12px;cursor:pointer;padding:0;text-decoration:underline}' +
    '.st{font-size:11px;border-radius:999px;padding:1px 8px;background:#fdf1dc;color:#8a5a00}' +
    '.st.ok{background:#e3f4e8;color:#1d6b35}' +
    '.form{border-top:1px solid #e4e8ee;padding:12px 16px;display:flex;flex-direction:column;gap:8px;background:#fafbfc}' +
    'input,textarea{width:100%;border:1px solid #d5dbe3;border-radius:8px;padding:8px 10px;font-size:14px;background:#fff;color:#1a1a1a}' +
    'textarea{min-height:70px;resize:vertical}' +
    '.row{display:flex;gap:8px;align-items:center;justify-content:space-between}' +
    '.btn{border:0;border-radius:8px;padding:8px 14px;font-size:14px;font-weight:600;cursor:pointer}' +
    '.pri{background:#1f3a5f;color:#fff}.pri:disabled{opacity:.5;cursor:default}' +
    '.sec2{background:#eef3fa;color:#1f3a5f}' +
    '.chip{font-size:12px;background:#eef3fa;color:#1f3a5f;border-radius:6px;padding:4px 8px;display:flex;gap:6px;align-items:center}' +
    '.msg{font-size:12px;color:#1d6b35}.err{color:#b42318}' +
    '.tip{position:fixed;left:50%;top:16px;transform:translateX(-50%);background:#1f3a5f;color:#fff;padding:10px 16px;border-radius:999px;font-size:14px;box-shadow:0 6px 20px rgba(0,0,0,.25);display:none}' +
    '.tip.on{display:block}' +
    '</style>' +
    '<div class="tip" id="tip">Haz clic en el elemento que quieres comentar · Esc para cancelar</div>' +
    '<button class="fab" id="fab">💬 Comentarios <span class="badge" id="count">0</span></button>' +
    '<div class="panel" id="panel">' +
    '  <div class="hd"><div><b>Comentarios</b><small id="where"></small></div><button class="x" id="close" aria-label="Cerrar">×</button></div>' +
    '  <div class="tabs"><button class="tab on" id="tHere">Esta pantalla</button><button class="tab" id="tAll">Todas</button></div>' +
    '  <div class="list" id="list"></div>' +
    '  <div class="form">' +
    '    <input id="name" placeholder="Tu nombre" maxlength="80">' +
    '    <textarea id="text" placeholder="Escribe tu comentario sobre esta pantalla…" maxlength="5000"></textarea>' +
    '    <div id="pinned"></div>' +
    '    <div class="row"><button class="btn sec2" id="pick">📍 Señalar un elemento</button><button class="btn pri" id="send">Enviar</button></div>' +
    '    <div class="msg" id="msg"></div>' +
    '  </div>' +
    '</div>';
  document.body.appendChild(host);

  var $ = function (id) { return root.getElementById(id); };
  var hl = document.createElement('div');
  hl.style.cssText = 'position:fixed;pointer-events:none;z-index:2147482999;border:2px solid #f5a524;background:rgba(245,165,36,.15);border-radius:4px;display:none;transition:all .05s';
  document.body.appendChild(hl);

  $('name').value = localStorage.getItem(NAME_KEY) || '';

  /* ---------- render ---------- */
  function visible() {
    var base = routeBase(route());
    return showAll ? items : items.filter(function (c) { return routeBase(c.route) === base; });
  }
  function render() {
    var open = items.filter(function (c) { return c.status !== 'resuelto'; }).length;
    $('count').textContent = open;
    $('where').textContent = showAll ? 'Todas las pantallas' : 'Pantalla: ' + sectionTitle();
    $('tHere').classList.toggle('on', !showAll);
    $('tAll').classList.toggle('on', showAll);
    var v = visible();
    if (!v.length) {
      $('list').innerHTML = '<div class="empty">Todavía no hay comentarios ' + (showAll ? '.' : 'en esta pantalla.') + '</div>';
    } else {
      $('list').innerHTML = v.map(function (c) {
        var ok = c.status === 'resuelto';
        return '<div class="c' + (ok ? ' res' : '') + '" data-id="' + esc(c.id) + '">' +
          '<div class="meta"><span><b>' + esc(c.name) + '</b> · ' + fmt(c.ts) + '</span><span class="st' + (ok ? ' ok' : '') + '">' + (ok ? 'Resuelto' : 'Abierto') + '</span></div>' +
          '<div class="txt">' + esc(c.text) + '</div>' +
          (c.target && c.target.selector ? '<span class="pin" data-act="show">📍 ' + esc(c.target.label) + '</span>' : '') +
          (showAll ? '<div class="sec">' + esc(c.section || c.route) + ' · <button class="lnk" data-act="go">ir</button></div>' : '') +
          (c.replies || []).map(function (r) {
            return '<div class="rp"><b>' + esc(r.name) + '</b> · <span style="color:#6b7684;font-size:12px">' + fmt(r.ts) + '</span><div class="txt">' + esc(r.text) + '</div></div>';
          }).join('') +
          '<div class="acts"><button class="lnk" data-act="reply">Responder</button>' +
          '<button class="lnk" data-act="toggle">' + (ok ? 'Reabrir' : 'Marcar resuelto') + '</button></div>' +
          '</div>';
      }).join('');
    }
    var p = $('pinned');
    p.innerHTML = pinned ? '<div class="chip">📍 ' + esc(pinned.label) + ' <button class="lnk" id="unpin">quitar</button></div>' : '';
    if (pinned) $('unpin').onclick = function () { pinned = null; render(); };
  }

  function load() {
    return api('GET').then(function (j) { items = j.items || []; render(); })
      .catch(function () { $('list').innerHTML = '<div class="empty err">No se pudieron cargar los comentarios.</div>'; });
  }

  function flash(el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(function () {
      var r = el.getBoundingClientRect();
      hl.style.display = 'block';
      hl.style.left = r.left - 4 + 'px'; hl.style.top = r.top - 4 + 'px';
      hl.style.width = r.width + 8 + 'px'; hl.style.height = r.height + 8 + 'px';
      setTimeout(function () { hl.style.display = 'none'; }, 1800);
    }, 400);
  }

  /* ---------- acciones ---------- */
  function needName() {
    var n = $('name').value.trim();
    if (!n) { $('msg').className = 'msg err'; $('msg').textContent = 'Escribe tu nombre para poder enviar.'; $('name').focus(); return null; }
    localStorage.setItem(NAME_KEY, n);
    return n;
  }

  $('fab').onclick = function () {
    var p = $('panel');
    p.classList.toggle('open');
    if (p.classList.contains('open')) { load(); }
  };
  $('close').onclick = function () { $('panel').classList.remove('open'); };
  $('tHere').onclick = function () { showAll = false; render(); };
  $('tAll').onclick = function () { showAll = true; render(); };

  $('send').onclick = function () {
    var name = needName(); if (!name) return;
    var text = $('text').value.trim();
    if (!text) { $('msg').className = 'msg err'; $('msg').textContent = 'Escribe un comentario.'; return; }
    $('send').disabled = true;
    api('POST', {
      type: 'comment', name: name, text: text, route: route(), section: sectionTitle(),
      target: pinned, viewport: innerWidth + 'x' + innerHeight
    }).then(function () {
      $('text').value = ''; pinned = null;
      $('msg').className = 'msg'; $('msg').textContent = '¡Gracias! Comentario enviado.';
      setTimeout(function () { $('msg').textContent = ''; }, 3000);
      return load();
    }).catch(function (e) {
      $('msg').className = 'msg err'; $('msg').textContent = 'No se pudo enviar: ' + e.message;
    }).then(function () { $('send').disabled = false; });
  };

  $('list').addEventListener('click', function (ev) {
    var btn = ev.target.closest('[data-act]'); if (!btn) return;
    var card = btn.closest('.c'); var id = card.getAttribute('data-id');
    var c = items.filter(function (x) { return x.id === id; })[0]; if (!c) return;
    var act = btn.getAttribute('data-act');
    if (act === 'go') { location.hash = c.route; showAll = false; setTimeout(render, 300); return; }
    if (act === 'show') {
      var go = function () {
        var el = null; try { el = document.querySelector(c.target.selector); } catch (e) {}
        if (el) flash(el); else { $('msg').className = 'msg err'; $('msg').textContent = 'Ese elemento ya no está visible en pantalla.'; }
      };
      if (routeBase(c.route) !== routeBase(route())) { location.hash = c.route; setTimeout(go, 500); } else go();
      return;
    }
    var name = needName(); if (!name) return;
    if (act === 'toggle') {
      api('POST', { type: 'status', ref: id, name: name, status: c.status === 'resuelto' ? 'abierto' : 'resuelto' }).then(load);
    }
    if (act === 'reply') {
      var t = prompt('Respuesta a ' + c.name + ':');
      if (t && t.trim()) api('POST', { type: 'reply', ref: id, name: name, text: t.trim() }).then(load);
    }
  });

  /* ---------- señalar elemento ---------- */
  function stopPick() {
    picking = false; hl.style.display = 'none'; $('tip').classList.remove('on');
    $('panel').classList.add('open');
    document.removeEventListener('mousemove', onMove, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', onKey, true);
  }
  function onMove(e) {
    var el = e.target; if (el === host) return;
    var r = el.getBoundingClientRect();
    hl.style.display = 'block';
    hl.style.left = r.left + 'px'; hl.style.top = r.top + 'px';
    hl.style.width = r.width + 'px'; hl.style.height = r.height + 'px';
  }
  function onClick(e) {
    if (e.target === host) return;
    e.preventDefault(); e.stopPropagation();
    pinned = { selector: cssPath(e.target), label: labelOf(e.target) };
    stopPick(); render(); $('text').focus();
  }
  function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); stopPick(); } }
  $('pick').onclick = function () {
    picking = true; $('panel').classList.remove('open'); $('tip').classList.add('on');
    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey, true);
  };

  window.addEventListener('hashchange', function () { if (!showAll) setTimeout(render, 200); });
  load();
})();
