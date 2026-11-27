// Stands in for Claude's runtime (user / db / downloads) using the /api/db function.
(function () {
  var pass = ''; try { pass = sessionStorage.getItem('iq_admin') || ''; } catch (e) {}
  var pollers = [];
  async function call(body) {
    var h = { 'Content-Type': 'application/json' }; if (pass) h['x-admin-pass'] = pass;
    var r = await fetch('/api/db', { method: 'POST', headers: h, body: JSON.stringify(body) });
    var j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error(j.error || r.status);
    return j;
  }
  function uid() {
    var v = ''; try { v = localStorage.getItem('iq_uid') || ''; } catch (e) {}
    if (!v) { v = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      try { localStorage.setItem('iq_uid', v); } catch (e) {} }
    return v;
  }
  function askPass() {
    if (document.getElementById('iqAdmin')) return;
    var d = document.createElement('div'); d.id = 'iqAdmin';
    d.style.cssText = 'position:fixed;inset:0;z-index:99;background:#0009;display:grid;place-items:center;padding:16px';
    d.innerHTML = '<form style="background:var(--panel,#fff);color:var(--ink,#111);border-radius:16px;padding:22px;max-width:340px;width:100%;box-shadow:0 12px 40px #0006;font:16px system-ui,sans-serif"><b style="display:block;margin-bottom:10px;font-size:18px">Admin password</b><input type="password" autocomplete="current-password" style="width:100%;padding:12px;border:1px solid #d9d5ce;border-radius:10px;font:16px system-ui,sans-serif;margin-bottom:12px"><div style="display:flex;gap:8px"><button style="flex:1;padding:12px;border:0;border-radius:8px;background:#ff773c;color:#0f0f0f;font:600 16px system-ui,sans-serif;cursor:pointer">Unlock</button><button type="button" style="padding:12px;border:1px solid #d9d5ce;border-radius:8px;background:transparent;color:inherit;font:16px system-ui,sans-serif;cursor:pointer">Cancel</button></div><div style="margin-top:10px;color:#d94b36;font-size:14px" role="status"></div></form>';
    document.body.appendChild(d);
    var f = d.firstChild, inp = f.querySelector('input'), st = f.querySelector('[role=status]');
    inp.focus();
    f.querySelectorAll('button')[1].onclick = function () { d.remove(); };
    f.onsubmit = async function (e) {
      e.preventDefault(); pass = inp.value; st.textContent = 'Checking…';
      try { await call({ op: 'verify' }); try { sessionStorage.setItem('iq_admin', pass); } catch (x) {} location.reload(); }
      catch (err) { pass = ''; st.textContent = 'Wrong password, try again.'; inp.select(); }
    };
  }
  var adminChecked = null;
  async function isAdmin() {
    if (adminChecked !== null) return adminChecked;
    if (location.hash === '#admin' && !pass) { askPass(); return (adminChecked = false); }
    if (!pass) return (adminChecked = false);
    try { await call({ op: 'verify' }); try { sessionStorage.setItem('iq_admin', pass); } catch (e) {} adminChecked = true; }
    catch (e) { pass = ''; try { sessionStorage.removeItem('iq_admin'); } catch (e2) {} adminChecked = false; }
    return adminChecked;
  }
  function refresh() { pollers.forEach(function (p) { p(); }); }
  function Doc(c, id) {
    function w(op, data) { return call({ op: op, c: c, id: id, data: data }).then(function (r) { refresh(); return r; }); }
    return { set: function (d) { return w('set', d); }, update: function (d) { return w('update', d); }, delete: function () { return w('delete'); } };
  }
  function Col(c) {
    return {
      doc: function (id) { return Doc(c, id); },
      onSnapshot: function (ok, err) {
        var last = null, stopped = false;
        async function poll() {
          try {
            var j = await call({ op: 'list', c: c }), s = JSON.stringify(j.docs);
            if (s !== last) { last = s; ok({ docs: j.docs.map(function (d) { return { id: d.id, data: function () { return d.data; } }; }) }); }
          } catch (e) { if (last === null && err) { last = ''; err(e); } }
        }
        pollers.push(poll); poll();
        var t = setInterval(function () { if (!document.hidden && !stopped) poll(); }, 8000);
        return function () { stopped = true; clearInterval(t); pollers = pollers.filter(function (p) { return p !== poll; }); };
      }
    };
  }
  var db = { collection: Col };
  var user = { id: async function () { return uid(); }, isOwner: isAdmin, canEdit: isAdmin, me: async function () { return { email: '' }; } };
  var downloads = { save: async function (o) {
    var a = document.createElement('a'), u = URL.createObjectURL(new Blob([o.data], { type: 'text/html' }));
    a.href = u; a.download = o.filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
  } };
  window.addEventListener('hashchange', function () { location.reload(); });
  window.claude = { use: async function (n) { return n === 'db' ? db : n === 'user' ? user : n === 'downloads' ? downloads : null; } };
})();
