// Basic Auth for the whole site (Vercel Routing Middleware)
export const config = { matcher: '/(.*)' };

export default function middleware(request) {
  const user = process.env.BASIC_AUTH_USER;
  const pass = process.env.BASIC_AUTH_PASSWORD;

  // Fail closed if the variables are missing
  if (!user || !pass) {
    return new Response('Auth no configurada', { status: 500 });
  }

  const header = request.headers.get('authorization') || '';
  const [scheme, encoded] = header.split(' ');

  if (scheme === 'Basic' && encoded) {
    try {
      const decoded = atob(encoded);
      const i = decoded.indexOf(':');
      if (i !== -1 && decoded.slice(0, i) === user && decoded.slice(i + 1) === pass) {
        return; // credentials OK: continue to the site
      }
    } catch (e) {}
  }

  return new Response('Autenticación requerida', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="Soka", charset="UTF-8"' },
  });
}
