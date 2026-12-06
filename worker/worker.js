// Cloudflare Worker: finishes GitHub's OAuth web flow for Fork Search.
// Env: CLIENT_ID (var), RETURN_URL (var, the app's page), CLIENT_SECRET (secret).
// The return URL is fixed in settings, so this can't be used as an open redirect.
const GH = 'https://github.com';
const back = (to, extra = {}) => new Response(null, { status: 302, headers: { Location: to, 'Set-Cookie': 'st=; Max-Age=0; Path=/; Secure; HttpOnly', ...extra } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/login') {
      const nonce = crypto.randomUUID();
      const a = new URL(GH + '/login/oauth/authorize');
      a.searchParams.set('client_id', env.CLIENT_ID);
      a.searchParams.set('redirect_uri', url.origin + '/callback');
      a.searchParams.set('state', nonce);
      return new Response(null, { status: 302, headers: { Location: a.toString(), 'Set-Cookie': `st=${nonce}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=600` } });
    }
    if (url.pathname === '/callback') {
      const code = url.searchParams.get('code'), state = url.searchParams.get('state');
      const ck = (req.headers.get('Cookie') || '').match(/(?:^|; )st=([^;]+)/);
      if (!code || !state || !ck || ck[1] !== state) return back(env.RETURN_URL + '#error=expired');
      const r = await fetch(GH + '/login/oauth/access_token', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: env.CLIENT_ID, client_secret: env.CLIENT_SECRET, code, redirect_uri: url.origin + '/callback' }),
      });
      const j = await r.json();
      if (!j.access_token) return back(env.RETURN_URL + '#error=' + encodeURIComponent(j.error || 'failed'));
      return back(env.RETURN_URL + '#token=' + encodeURIComponent(j.access_token));
    }
    return new Response('Fork Search login service', { headers: { 'content-type': 'text/plain' } });
  },
};
