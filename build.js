// Genera public/: la plataforma (index.html) con el widget de comentarios inyectado.
// El HTML original se guarda en el almacén Blob privado (site/index.html);
// la primera vez se copia desde la publicación anterior.
import fs from 'node:fs';
import { get, put } from '@vercel/blob';

const ORIGINAL = 'https://soka-gakkai-plataforma-rikpvw1lj-the-good-people1.vercel.app/';
const KEY = 'site/index.html';

async function loadHtml() {
  if (fs.existsSync('index.html')) return fs.readFileSync('index.html', 'utf8');
  const r = await get(KEY, { access: 'private', useCache: false }).catch(() => null);
  if (r && r.statusCode === 200) return await new Response(r.stream).text();
  const auth = Buffer.from(`${process.env.BASIC_AUTH_USER}:${process.env.BASIC_AUTH_PASSWORD}`).toString('base64');
  const res = await fetch(ORIGINAL, { headers: { Authorization: `Basic ${auth}` } });
  if (!res.ok) throw new Error('No se pudo obtener el HTML original: ' + res.status);
  const html = await res.text();
  await put(KEY, html, { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'text/html; charset=utf-8' });
  return html;
}

const html = await loadHtml();
if (html.length < 500000 || !html.includes('Plataforma Soka Gakkai')) throw new Error('HTML inesperado: ' + html.length);
const tag = '<script src="/feedback.js" defer></script>';
const out = html.includes(tag) ? html : html.replace(/<\/body>(?![\s\S]*<\/body>)/i, tag + '\n</body>');
if (!out.includes(tag)) throw new Error('No se pudo inyectar el widget');
fs.mkdirSync('public', { recursive: true });
fs.writeFileSync('public/index.html', out);
for (const f of fs.readdirSync('static')) fs.copyFileSync('static/' + f, 'public/' + f);
console.log('OK', out.length, 'bytes; static:', fs.readdirSync('static').join(', '));
