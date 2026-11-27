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
  var adminChecked = null;
  async function isAdmin() {
    if (adminChecked !== null) return adminChecked;
    if (location.hash === '#admin' && !pass) {
      var p = prompt('Admin password'); if (p) pass = p;
    }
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
  window.claude = { use: async function (n) { return n === 'db' ? db : n === 'user' ? user : n === 'downloads' ? downloads : null; } };
})();
