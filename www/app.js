'use strict';
const API = 'https://api.github.com';
const $ = (s) => document.querySelector(s);
const results = $('#results'), statusEl = $('#status');
let current = { q: '', page: 1, sort: 'stars' };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => (n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k' : String(n));
const ago = (d) => (d ? new Date(d).toLocaleDateString() : '—');
const store = {
  get: (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
};

function setStatus(msg, err) { statusEl.textContent = msg || ''; statusEl.className = err ? 'err' : ''; }

async function gh(path) {
  const h = { Accept: 'application/vnd.github+json' };
  const t = store.get('ghtoken');
  if (t) h.Authorization = 'Bearer ' + t;
  const r = await fetch(API + path, { headers: h });
  if (r.status === 403 || r.status === 429) {
    const reset = r.headers.get('x-ratelimit-reset');
    throw new Error('GitHub rate limit hit' + (reset ? ' — resets ' + new Date(reset * 1000).toLocaleTimeString() : '') + '. Add a token in ⚙ Settings.');
  }
  if (!r.ok) { const e = new Error('GitHub error ' + r.status); e.status = r.status; throw e; }
  return r.json();
}

async function waybackFor(fullName) {
  try {
    const r = await fetch('https://archive.org/wayback/available?url=' + encodeURIComponent('github.com/' + fullName));
    const j = await r.json();
    return j.archived_snapshots && j.archived_snapshots.closest ? j.archived_snapshots.closest.url : null;
  } catch { return null; }
}

/* ---------- rendering ---------- */
function repoCard(r, opts = {}) {
  const el = document.createElement('article');
  el.className = 'card';
  el.innerHTML = `
    <h3><a href="${esc(r.html_url)}" target="_blank" rel="noopener">${esc(r.full_name)}</a>${r.fork ? '<span class="badge" style="color:var(--mut);border-color:var(--line)">fork</span>' : ''}${r.archived ? '<span class="badge">archived</span>' : ''}${opts.badge ? `<span class="badge">${esc(opts.badge)}</span>` : ''}</h3>
    <p>${esc(r.description || 'No description')}</p>
    <div class="meta"><span>★ ${num(r.stargazers_count)}</span><span>⑂ ${num(r.forks_count)}</span>${r.language ? `<span>${esc(r.language)}</span>` : ''}<span>updated ${ago(r.pushed_at || r.updated_at)}</span></div>
    ${opts.extra || ''}`;
  if (!opts.noForks) el.appendChild(forksBlock(r));
  return el;
}

function forksBlock(r) {
  const d = document.createElement('details');
  d.className = 'forks';
  d.innerHTML = `<summary>Forks (${num(r.forks_count)})</summary><div class="forklist"></div><div class="fmore" hidden><button class="ghost">Load more forks</button></div>`;
  const list = d.querySelector('.forklist'), more = d.querySelector('.fmore'), btn = more.querySelector('button');
  let page = 0, loaded = false;

  async function load() {
    btn.disabled = true;
    try {
      page++;
      const forks = await gh(`/repos/${r.full_name}/forks?sort=stargazers&per_page=30&page=${page}`);
      if (page === 1 && !forks.length) list.innerHTML = '<div class="empty">No public forks.</div>';
      for (const f of forks) {
        const row = document.createElement('div');
        row.className = 'fork';
        row.innerHTML = `<a href="${esc(f.html_url)}" target="_blank" rel="noopener">${esc(f.full_name)}</a>
          <span class="meta"><span>★ ${num(f.stargazers_count)}</span><span>⑂ ${num(f.forks_count)}</span><span>pushed ${ago(f.pushed_at)}</span></span>`;
        list.appendChild(row);
      }
      more.hidden = forks.length < 30;
    } catch (e) {
      list.insertAdjacentHTML('beforeend', `<div class="empty">${esc(e.message)}</div>`);
    } finally { btn.disabled = false; }
  }
  d.addEventListener('toggle', () => { if (d.open && !loaded) { loaded = true; load(); } });
  btn.addEventListener('click', load);
  return d;
}

/* ---------- normal search ---------- */
async function search(reset) {
  const q = current.q;
  if (reset) { results.innerHTML = ''; current.page = 1; $('#more').hidden = true; }
  setStatus('Searching…');
  try {
    const sort = current.sort ? `&sort=${current.sort}&order=desc` : '';
    const data = await gh(`/search/repositories?q=${encodeURIComponent(q)}${sort}&per_page=20&page=${current.page}`);
    data.items.forEach((r) => results.appendChild(repoCard(r)));
    const shown = results.querySelectorAll(':scope > .card').length;
    setStatus(`${num(data.total_count)} repos found — showing ${shown}.`);
    $('#more').hidden = !(data.items.length === 20 && shown < Math.min(data.total_count, 1000));
  } catch (e) { setStatus(e.message, true); }
}

/* ---------- deleted-repo fork hunt ---------- */
// GitHub's API cannot list deleted repos. Best effort:
//  1) if the query is owner/repo and 404s, treat it as deleted and find forks that kept its name;
//  2) search fork:only by name, then keep forks whose recorded parent/source no longer exists.
async function deletedHunt(q) {
  const sec = document.createElement('section');
  sec.className = 'section';
  sec.innerHTML = '<h2>Forks of deleted / missing repos</h2><div class="muted">Checking…</div>';
  results.appendChild(sec);
  const note = sec.querySelector('.muted');
  try {
    let name = q.trim(), gone = null;
    const m = name.match(/^([\w.-]+)\/([\w.-]+)$/);
    if (m) {
      name = m[2];
      try { await gh(`/repos/${m[1]}/${m[2]}`); }
      catch (e) { if (e.status === 404) gone = `${m[1]}/${m[2]}`; else throw e; }
    }
    if (gone) {
      const snap = await waybackFor(gone);
      sec.insertAdjacentHTML('beforeend', `<p><strong>${esc(gone)}</strong> no longer exists on GitHub. ${snap ? `<a href="${esc(snap)}" target="_blank" rel="noopener">Archived copy (Wayback Machine)</a>` : 'No Wayback snapshot found.'}</p>`);
    }
    const found = await gh(`/search/repositories?q=${encodeURIComponent(name + ' in:name fork:only')}&sort=stars&order=desc&per_page=12`);
    const checked = new Map(); // parent full_name -> exists?
    let shown = 0;
    for (const f of found.items) {
      let full;
      try { full = await gh(`/repos/${f.full_name}`); } catch { continue; }
      const parent = full.parent && full.parent.full_name;
      const source = full.source && full.source.full_name;
      const probe = [parent, source].filter(Boolean);
      let missing = null;
      for (const p of probe) {
        if (!checked.has(p)) {
          try { await gh(`/repos/${p}`); checked.set(p, true); }
          catch (e) { checked.set(p, e.status === 404 ? false : true); }
        }
        if (checked.get(p) === false) { missing = p; break; }
      }
      const matchesGone = gone && f.name.toLowerCase() === name.toLowerCase();
      if (!missing && !matchesGone) continue;
      shown++;
      const target = missing || gone;
      let extra = `<p class="muted">Original: <strong>${esc(target)}</strong> (deleted) · <a class="wb" href="#">find archived copy</a></p>`;
      const card = repoCard(full, { badge: 'parent deleted', extra });
      card.querySelector('.wb').addEventListener('click', async (ev) => {
        ev.preventDefault();
        ev.target.textContent = 'looking…';
        const s = await waybackFor(target);
        if (s) { ev.target.outerHTML = `<a href="${esc(s)}" target="_blank" rel="noopener">archived copy</a>`; }
        else ev.target.textContent = 'no snapshot found';
      });
      sec.appendChild(card);
    }
    note.textContent = shown
      ? `${shown} fork(s) whose original repo is gone. Best-effort: GitHub doesn't expose deleted repos, so only forks that still record a missing parent, or that kept the deleted repo's name, can be found.`
      : 'No forks with a missing parent found. Best-effort: GitHub doesn\'t expose deleted repos; if GitHub re-parented the forks after deletion, they look like normal forks.';
  } catch (e) { note.textContent = e.message; note.style.color = '#f85149'; }
}

/* ---------- wiring ---------- */
$('#searchForm').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  current.q = $('#q').value.trim();
  current.sort = $('#sort').value;
  if (!current.q) return;
  await search(true);
  if ($('#deleted').checked) await deletedHunt(current.q);
});
$('#moreBtn').addEventListener('click', () => { current.page++; search(false); });
$('#sort').addEventListener('change', () => { if (current.q) $('#searchForm').requestSubmit(); });
$('#deleted').addEventListener('change', () => { store.set('deleted', $('#deleted').checked ? '1' : ''); });
$('#deleted').checked = store.get('deleted') === '1';

/* ---------- Sign in with GitHub (device flow) ---------- */
// Public Client ID of this app's GitHub OAuth App (Device Flow enabled). Not a secret.
const CLIENT_ID = 'Ov23ctZQu6oaNvl65Wh8';
// One-tap login for the hosted web version: a tiny Cloudflare Worker finishes GitHub's OAuth handshake.
const LOGIN_URL = ''; // e.g. https://forksearch-login.<you>.workers.dev
// Back from the Worker: token arrives in the URL fragment, never sent to any server.
(function () {
  const m = location.hash.match(/[#&]token=([^&]+)/);
  if (m) { store.set('ghtoken', decodeURIComponent(m[1])); store.set('guest', ''); }
  if (m || /[#&]error=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
})();
async function loginPost(url, body) {
  // Windows app: main process. Android app: native HTTP (CapacitorHttp). Browser: blocked by CORS.
  if (window.forkNative && window.forkNative.post) return window.forkNative.post(url, body);
  const r = await fetch(url, { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return r.json();
}
async function refreshAccount() {
  const on = !!store.get('ghtoken');
  $('#signin').hidden = on; $('#signout').hidden = !on;
  const pill = $('#settingsBtn'), av = $('#avatar');
  const show = (login, avatar) => {
    pill.classList.toggle('on', on);
    $('#pill').textContent = on ? (login ? '@' + login : 'Signed in') : 'Guest';
    av.hidden = !(on && avatar); if (on && avatar) av.src = avatar;
    $('#who').textContent = on ? (login ? 'Signed in as ' + login + ' ✓' : 'Signed in with GitHub ✓') : 'Guest mode. Sign in for higher search limits.';
  };
  show(on ? store.get('login') : '', on ? store.get('avatar') : '');
  if (on) {
    try { const u = await gh('/user'); store.set('login', u.login); store.set('avatar', u.avatar_url); show(u.login, u.avatar_url); }
    catch (e) { if (e.status === 401) { store.set('ghtoken', ''); store.set('login', ''); store.set('avatar', ''); refreshAccount(); } }
  }
}
let signingIn = false;
async function signIn() {
  if (LOGIN_URL && /^https?:$/.test(location.protocol) && !window.Capacitor) { location.href = LOGIN_URL + '/login'; return; }
  const box = $('#devbox'); box.hidden = false; box.className = 'muted';
  if (!LOGIN_URL && !window.forkNative && !window.Capacitor) { box.textContent = 'Sign-in isn\'t switched on for the web version yet. You\'re in guest mode, and search works fine.'; return; }
  if (!CLIENT_ID) { box.textContent = 'Sign-in is not set up in this build yet.'; return; }
  if (signingIn) return;
  signingIn = true; box.textContent = 'Contacting GitHub…';
  try {
    const dc = await loginPost('https://github.com/login/device/code', { client_id: CLIENT_ID, scope: '' });
    if (!dc.device_code) throw new Error(dc.error_description || dc.error || 'GitHub refused the request');
    box.innerHTML = `<p>1. Copy the code <button type="button" class="ghost" id="cpy">Copy</button></p><p style="font-size:26px;letter-spacing:4px;margin:6px 0;color:var(--fg)"><strong>${esc(dc.user_code)}</strong></p><p>2. <a href="${esc(dc.verification_uri)}" target="_blank" rel="noopener">Open GitHub</a> and paste it</p><p>Waiting for you…</p>`;
    $('#cpy').onclick = () => { try { navigator.clipboard.writeText(dc.user_code); $('#cpy').textContent = 'Copied'; } catch {} };
    let wait = (dc.interval || 5) * 1000; const end = Date.now() + dc.expires_in * 1000;
    while (Date.now() < end) {
      await new Promise((r) => setTimeout(r, wait));
      const t = await loginPost('https://github.com/login/oauth/access_token', { client_id: CLIENT_ID, device_code: dc.device_code, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' });
      if (t.access_token) { store.set('ghtoken', t.access_token); store.set('guest', ''); box.hidden = true; await refreshAccount(); return; }
      if (t.error === 'slow_down') wait += 5000;
      else if (t.error && t.error !== 'authorization_pending') throw new Error(t.error_description || t.error);
    }
    throw new Error('Code expired. Try again.');
  } catch (e) {
    box.textContent = /fetch|network|load failed/i.test(e.message || '') ? 'Sign-in isn\'t available here. You can keep using guest mode.' : (e.message || 'Failed');
  } finally { signingIn = false; }
}
function openAccount() { $('#manual').hidden = !!(LOGIN_URL || window.forkNative || window.Capacitor) || !!store.get('ghtoken'); $('#devbox').hidden = true; refreshAccount(); $('#settings').showModal(); }
$('#settingsBtn').addEventListener('click', openAccount);
$('#signin').addEventListener('click', signIn);
$('#signout').addEventListener('click', () => { store.set('ghtoken', ''); store.set('login', ''); store.set('avatar', ''); store.set('guest', '1'); refreshAccount(); });

/* ---------- first launch: sign in or continue as guest ---------- */
$('#gateGuest').addEventListener('click', () => { store.set('guest', '1'); $('#gate').close(); });
$('#gateSignin').addEventListener('click', () => { $('#gate').close(); openAccount(); signIn(); });
if (!store.get('ghtoken') && !store.get('guest')) $('#gate').showModal();

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !window.Capacitor) navigator.serviceWorker.register('sw.js').catch(() => {});

refreshAccount();

$('#saveTok').addEventListener('click', async () => {
  const t = $('#token').value.trim(), msg = $('#tokmsg');
  if (!t) { msg.textContent = 'Paste the token first.'; return; }
  msg.textContent = 'Checking…'; store.set('ghtoken', t);
  try { await gh('/user'); store.set('guest', ''); $('#token').value = ''; msg.textContent = ''; $('#manual').hidden = true; await refreshAccount(); }
  catch (e) { store.set('ghtoken', ''); msg.textContent = e.status === 401 ? 'GitHub rejected that token. Make sure you copied all of it.' : e.message; }
});
