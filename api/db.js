// Single serverless function: a tiny database API backed by Upstash Redis (Vercel Marketplace).
const crypto = require('crypto');
const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOK = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const PASS = process.env.ADMIN_PASSWORD || '';
const COLS = ['games', 'ideas'];

async function redis(cmd) {
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: 'Bearer ' + TOK }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
const h = (s) => crypto.createHash('sha256').update(String(s)).digest();
const isAdmin = (req) => !!PASS && crypto.timingSafeEqual(h(req.headers['x-admin-pass'] || ''), h(PASS));
const str = (v, n) => String(v == null ? '' : v).slice(0, n);

module.exports = async (req, res) => {
  const fail = (code, error) => res.status(code).json({ error });
  if (req.method !== 'POST') return fail(405, 'POST only');
  if (!URL_ || !TOK) return fail(500, 'Database not connected');
  const { op, c, id, data } = req.body || {};
  const admin = isAdmin(req);
  try {
    if (op === 'verify') return admin ? res.json({ ok: true }) : fail(401, 'Wrong password');
    if (!COLS.includes(c)) return fail(400, 'Unknown collection');
    const key = 'iq:' + c;

    if (op === 'list') {
      if (c === 'ideas' && !admin) return fail(403, 'Admin only');
      const flat = (await redis(['HGETALL', key])) || [];
      const docs = [];
      for (let i = 0; i < flat.length; i += 2) docs.push({ id: flat[i], data: JSON.parse(flat[i + 1]) });
      return res.json({ docs });
    }

    if (!/^[A-Za-z0-9_-]{4,80}$/.test(id || '')) return fail(400, 'Bad id');
    if (!['set', 'update', 'delete'].includes(op)) return fail(400, 'Bad op');

    if (admin) {
      if (op === 'delete') { await redis(['HDEL', key, id]); return res.json({ ok: true }); }
      let next = data || {};
      if (op === 'update') {
        const cur = await redis(['HGET', key, id]);
        if (cur == null) return fail(404, 'No such doc');
        next = Object.assign(JSON.parse(cur), next);
      }
      await redis(['HSET', key, id, JSON.stringify(next)]);
      return res.json({ ok: true });
    }

    // Public visitors: may only submit new ideas into their own record.
    if (c !== 'ideas' || op === 'delete') return fail(403, 'Admin only');
    const ip = String(req.headers['x-forwarded-for'] || 'x').split(',')[0].trim();
    const rl = 'iq:rl:' + ip;
    const n = await redis(['INCR', rl]);
    if (n === 1) await redis(['EXPIRE', rl, 3600]);
    if (n > 10) return fail(429, 'Too many submissions, try again later');

    const cur = await redis(['HGET', key, id]);
    if (op === 'update' && cur == null) return fail(404, 'No such doc');
    const doc = cur ? JSON.parse(cur) : {};
    const keys = Object.keys(data || {}).slice(0, 3);
    for (const k of keys) {
      if (!/^[A-Za-z0-9_-]{4,40}$/.test(k) || doc[k]) continue; // never overwrite existing ideas
      const v = data[k] || {};
      doc[k] = {
        type: ['game', 'app', 'extension'].includes(v.type) ? v.type : 'game',
        title: str(v.title, 200), desc: str(v.desc, 3000), who: str(v.who, 200),
        email: str(v.email, 200), status: 'new', createdAt: Date.now(),
      };
    }
    if (Object.keys(doc).length > 200) return fail(400, 'Too many ideas from one visitor');
    await redis(['HSET', key, id, JSON.stringify(doc)]);
    return res.json({ ok: true });
  } catch (e) {
    return fail(500, 'Server error');
  }
};
