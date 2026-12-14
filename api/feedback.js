// Comentarios del cliente: cada acción se guarda como un archivo JSON inmutable
// en un almacén Blob privado (fb/<fecha>-<id>.json). GET devuelve todo agrupado.
import { put, list, get, del } from '@vercel/blob';
import { randomUUID, timingSafeEqual } from 'node:crypto';

const PREFIX = 'fb/';
const clip = (v, n) => String(v ?? '').slice(0, n);

// Solo el equipo (con la clave ADMIN_KEY) puede cambiar el estado de un comentario.
function isAdmin(req) {
  const want = process.env.ADMIN_KEY || '';
  const got = String(req.headers['x-admin-key'] || '');
  if (!want || got.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

async function readEvents() {
  const blobs = [];
  let cursor;
  do {
    const page = await list({ prefix: PREFIX, cursor, limit: 1000 });
    blobs.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  const events = [];
  for (let i = 0; i < blobs.length; i += 25) {
    const batch = await Promise.all(blobs.slice(i, i + 25).map(async (b) => {
      try {
        const r = await get(b.pathname, { access: 'private', useCache: false });
        if (!r || r.statusCode !== 200) return null;
        const ev = JSON.parse(await new Response(r.stream).text());
        ev._path = b.pathname;
        return ev;
      } catch { return null; }
    }));
    events.push(...batch.filter(Boolean));
  }
  events.sort((a, b) => a.ts.localeCompare(b.ts));
  return events;
}

async function readAll() {
  const events = await readEvents();

  const byId = new Map();
  for (const e of events) {
    if (e.type === 'comment') {
      const { _path, ...rest } = e;
      byId.set(e.id, { ...rest, status: 'abierto', replies: [] });
    } else if (byId.has(e.ref)) {
      const c = byId.get(e.ref);
      if (e.type === 'reply') c.replies.push({ name: e.name, text: e.text, ts: e.ts });
      if (e.type === 'status') { c.status = e.status; c.statusBy = e.name; c.statusTs = e.ts; }
    }
  }
  return [...byId.values()].sort((a, b) => b.ts.localeCompare(a.ts));
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      if (req.query && req.query.check === 'admin') {
        return res.status(isAdmin(req) ? 200 : 403).json({ admin: isAdmin(req) });
      }
      return res.status(200).json({ items: await readAll() });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });

    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const ts = new Date().toISOString();
    const name = clip(b.name, 80).trim() || 'Anónimo';

    // Acciones en bloque del panel de administración: resolver, reabrir o borrar.
    if (b.type === 'bulk') {
      if (!isAdmin(req)) return res.status(403).json({ error: 'Solo el equipo puede hacer esto' });
      const refs = [...new Set((Array.isArray(b.refs) ? b.refs : []).map((r) => clip(r, 64)).filter(Boolean))].slice(0, 500);
      if (!refs.length) return res.status(400).json({ error: 'No hay comentarios seleccionados' });
      if (b.action === 'delete') {
        const set = new Set(refs);
        const paths = (await readEvents())
          .filter((e) => (e.type === 'comment' && set.has(e.id)) || set.has(e.ref))
          .map((e) => e._path);
        for (let i = 0; i < paths.length; i += 100) await del(paths.slice(i, i + 100));
        return res.status(200).json({ ok: true, deleted: refs.length });
      }
      if (!['abierto', 'resuelto'].includes(b.action)) return res.status(400).json({ error: 'Acción no válida' });
      await Promise.all(refs.map((ref, i) => {
        const t = new Date(Date.now() + i).toISOString();
        const ev = { type: 'status', id: randomUUID(), ref, ts: t, name, status: b.action };
        return put(`${PREFIX}${t.replace(/[:.]/g, '-')}-${ev.id}.json`, JSON.stringify(ev), {
          access: 'private', addRandomSuffix: false, contentType: 'application/json',
        });
      }));
      return res.status(200).json({ ok: true, updated: refs.length });
    }
    let ev;
    if (b.type === 'comment') {
      const text = clip(b.text, 5000).trim();
      if (!text) return res.status(400).json({ error: 'El comentario está vacío' });
      ev = {
        type: 'comment', id: randomUUID(), ts, name, text,
        route: clip(b.route, 300), section: clip(b.section, 200),
        target: b.target ? {
          selector: clip(b.target.selector, 1000),
          label: clip(b.target.label, 300),
          x: Number.isFinite(b.target.x) ? Math.min(1, Math.max(0, b.target.x)) : 0.5,
          y: Number.isFinite(b.target.y) ? Math.min(1, Math.max(0, b.target.y)) : 0.5,
        } : null,
        viewport: clip(b.viewport, 40), ua: clip(req.headers['user-agent'], 300),
      };
    } else if (b.type === 'reply') {
      const text = clip(b.text, 5000).trim();
      if (!text || !b.ref) return res.status(400).json({ error: 'Respuesta incompleta' });
      ev = { type: 'reply', id: randomUUID(), ref: clip(b.ref, 64), ts, name, text };
    } else if (b.type === 'status') {
      if (!isAdmin(req)) return res.status(403).json({ error: 'Solo el equipo puede marcar comentarios como resueltos' });
      if (!['abierto', 'resuelto'].includes(b.status) || !b.ref) return res.status(400).json({ error: 'Estado no válido' });
      ev = { type: 'status', id: randomUUID(), ref: clip(b.ref, 64), ts, name, status: b.status };
    } else {
      return res.status(400).json({ error: 'Tipo no válido' });
    }

    await put(`${PREFIX}${ts.replace(/[:.]/g, '-')}-${ev.id}.json`, JSON.stringify(ev), {
      access: 'private', addRandomSuffix: false, contentType: 'application/json',
    });
    return res.status(200).json({ ok: true, event: ev });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Error del servidor' });
  }
}
