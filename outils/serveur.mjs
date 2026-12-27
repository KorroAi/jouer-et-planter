// Aperçu local complet : le site, l'appli et l'espace équipe.
//   node outils/serveur.mjs            → http://localhost:8765 (mot de passe : jouer et planter)
// Les publications restent en mémoire : rien n'est écrit dans le dépôt ni envoyé à GitHub.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ics': 'text/calendar; charset=utf-8', '.pdf': 'application/pdf', '.mp3': 'audio/mpeg', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8' };

/** Faux GitHub : juste ce que api/_lib/github.mjs utilise, avec les mêmes refus que le vrai. */
export function fauxGitHub(depart = {}) {
  const etat = { fichiers: new Map(Object.entries(depart)), commits: [], tete: 'c0', panne: null, avantRef: null };
  const arbres = new Map([['t0', etat.fichiers]]), commits = new Map([['c0', 't0']]), blobs = new Map();
  let n = 0;
  etat.serveur = createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x'), ch = u.pathname.replace(/^\/repos\/[^/]+\/[^/]+/, '');
    let corps = ''; for await (const m of req) corps += m; corps = corps ? JSON.parse(corps) : null;
    const rendre = (code, o) => { res.statusCode = code; res.end(typeof o === 'string' || Buffer.isBuffer(o) ? o : JSON.stringify(o)); };
    if (etat.panne) return rendre(etat.panne, { message: 'panne' });
    if (req.method === 'GET' && ch.startsWith('/git/ref/heads/')) return rendre(200, { object: { sha: etat.tete } });
    if (req.method === 'GET' && ch.startsWith('/git/commits/')) return rendre(200, { tree: { sha: commits.get(ch.split('/').pop()) } });
    if (req.method === 'GET' && ch.startsWith('/contents/')) {
      const f = arbres.get(commits.get(u.searchParams.get('ref'))).get(ch.slice(10));
      return f === undefined ? rendre(404, {}) : rendre(200, f);
    }
    if (ch === '/git/blobs') { const s = 'b' + ++n; blobs.set(s, Buffer.from(corps.content, 'base64')); return rendre(201, { sha: s }); }
    if (ch === '/git/trees') {
      const a = new Map(arbres.get(corps.base_tree)), s = 't' + ++n;
      for (const e of corps.tree) {
        if (e.sha === null) { if (!a.delete(e.path)) return rendre(422, { message: 'GitRPC::BadObjectState' }); }
        else a.set(e.path, e.sha ? blobs.get(e.sha) : e.content);
      }
      arbres.set(s, a); return rendre(201, { sha: s });
    }
    if (ch === '/git/commits') { const s = 'c' + ++n; commits.set(s, corps.tree); etat.commits.push({ sha: s, message: corps.message, parent: corps.parents[0] }); return rendre(201, { sha: s }); }
    if (req.method === 'PATCH' && ch.startsWith('/git/refs/heads/')) {
      if (etat.avantRef) { const f = etat.avantRef; etat.avantRef = null; f(); }
      if (etat.commits.find((c) => c.sha === corps.sha).parent !== etat.tete) return rendre(422, { message: 'Update is not a fast forward' });
      etat.tete = corps.sha; etat.fichiers = arbres.get(commits.get(corps.sha)); return rendre(200, {});
    }
    return rendre(404, {});
  });
  /** Simule une autre personne qui publie. */
  etat.commitExterne = (chemin, texte) => {
    const a = new Map(etat.fichiers); a.set(chemin, texte);
    const t = 't' + ++n, c = 'c' + ++n; arbres.set(t, a); commits.set(c, t); etat.commits.push({ sha: c, message: 'externe', parent: etat.tete }); etat.tete = c; etat.fichiers = a;
  };
  return etat;
}

/** Fausse mémoire Upstash : les commandes Redis utilisées par api/, gardées en mémoire. */
export function fausseMemoire() {
  const m = new Map(), h = (k) => { if (!m.has(k)) m.set(k, new Map()); return m.get(k); }, fini = (k) => { if (m.get(k) instanceof Map && !m.get(k).size) m.delete(k); };
  const C = {
    GET: (k) => m.get(k) ?? null, SET: (k, v, ...o) => { if (o.includes('NX') && m.has(k)) return null; m.set(k, v); return 'OK'; }, DEL: (k) => Number(m.delete(k)),
    INCR: (k) => { const n = Number(m.get(k) || 0) + 1; m.set(k, String(n)); return n; }, EXPIRE: () => 1, EXPIREAT: () => 1,
    HSET: (k, c, v) => { h(k).set(c, v); return 1; }, HGET: (k, c) => m.get(k)?.get(c) ?? null, HGETALL: (k) => [...(m.get(k) || [])].flat(), HVALS: (k) => [...(m.get(k)?.values() || [])], HKEYS: (k) => [...(m.get(k)?.keys() || [])],
    HSETNX: (k, c, v) => { if (h(k).has(c)) return 0; h(k).set(c, v); return 1; }, HMGET: (k, ...c) => c.map((x) => m.get(k)?.get(x) ?? null), HINCRBY: (k, c, n) => { const v = Number(h(k).get(c) || 0) + Number(n); h(k).set(c, String(v)); return v; },
    HLEN: (k) => m.get(k)?.size || 0, HEXISTS: (k, c) => Number(!!m.get(k)?.has(c)), HDEL: (k, ...c) => { const n = c.filter((x) => m.get(k)?.delete(x)).length; fini(k); return n; },
  };
  const etat = { m, panne: false, alertes: [] };
  etat.serveur = createServer(async (req, res) => {
    const o = []; for await (const x of req) o.push(x);
    if (req.url.startsWith('/telephone/')) { etat.alertes.push({ telephone: req.url.slice(11), entetes: req.headers, corps: Buffer.concat(o) }); res.statusCode = req.url.endsWith('/perdu') ? 410 : 201; return res.end(); }
    if (etat.panne || req.headers.authorization !== 'Bearer memoire-de-test') { res.statusCode = 500; return res.end('{}'); }
    res.end(JSON.stringify(JSON.parse(Buffer.concat(o)).map(([n, ...a]) => (C[n] ? { result: C[n](...a) } : { error: `commande inconnue ${n}` }))));
  });
  return etat;
}

const regleEntete = (source) => new RegExp('^' + source.replace(/[.]/g, '\\.').replace(/\/:chemin\*/g, '(?:/.*)?').replace(/\(\.\*\)|\(\\\.\*\)/g, '.*') + '$');

/** Sert public/ comme Vercel (en-têtes, barre finale) avec, par dessus, les fichiers publiés en mémoire. */
export async function demarrer({ port = 0, motDePasse = 'jouer et planter', donnees, memoire = true } = {}) {
  const app = donnees ? JSON.stringify(donnees) : await readFile(join(RACINE, 'public/donnees/app.json'), 'utf8');
  const git = fauxGitHub({ 'public/donnees/app.json': app });
  await new Promise((r) => git.serveur.listen(0, '127.0.0.1', r));
  Object.assign(process.env, { JP_GITHUB_API: `http://127.0.0.1:${git.serveur.address().port}`, JP_GITHUB_TOKEN: 'jeton-de-test' });
  if (motDePasse) process.env.JP_ADMIN_MOT_DE_PASSE = motDePasse;
  const mem = fausseMemoire(); await new Promise((r) => mem.serveur.listen(0, '127.0.0.1', r));
  mem.url = `http://127.0.0.1:${mem.serveur.address().port}`;
  if (memoire) Object.assign(process.env, { KV_REST_API_URL: mem.url, KV_REST_API_TOKEN: 'memoire-de-test', JP_ALERTES_LOCAL: '1' }); else delete process.env.KV_REST_API_URL;
  const api = {}; for (const n of ['admin', 'public', 'jeux', 'rappels']) api[n] = (await import(`../api/${n}.mjs`)).default;
  const vercel = JSON.parse(await readFile(join(RACINE, 'vercel.json'), 'utf8'));
  const entetes = (vercel.headers || []).map((h) => [regleEntete(h.source), h.headers]);
  const serveur = createServer(async (req, res) => {
    try {
      const chemin = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const fonction = chemin.match(/^\/api\/(\w+)\/$/)?.[1];
      if (Object.hasOwn(api, fonction || '')) return await api[fonction](req, res);
      for (const [regle, liste] of entetes) if (regle.test(chemin)) liste.forEach((h) => res.setHeader(h.key, h.value));
      if (!extname(chemin) && !chemin.endsWith('/')) { res.statusCode = 308; res.setHeader('Location', chemin + '/'); return res.end(); }
      const relatif = 'public' + normalize(chemin) + (chemin.endsWith('/') ? 'index.html' : '');
      let contenu = git.fichiers.get(relatif), code = 200;
      if (contenu === undefined) {
        try { if (!(await stat(join(RACINE, relatif))).isFile()) throw 0; contenu = await readFile(join(RACINE, relatif)); }
        catch { code = 404; contenu = await readFile(join(RACINE, 'public/404.html')); }
      }
      const etag = `"${createHash('md5').update(contenu).digest('hex')}"`;
      res.setHeader('Content-Type', code === 404 ? TYPES['.html'] : TYPES[extname(relatif)] || 'application/octet-stream');
      res.setHeader('ETag', etag);
      if (!res.hasHeader('Cache-Control')) res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      if (req.headers['if-none-match'] === etag) { res.statusCode = 304; return res.end(); }
      res.statusCode = code; res.end(contenu);
    } catch (e) { console.error(e); res.statusCode = 500; res.end(); }
  });
  await new Promise((r) => serveur.listen(port, r));
  process.env.JP_CONTENU_URL = `http://127.0.0.1:${serveur.address().port}/donnees/app.json`;
  return { url: `http://localhost:${serveur.address().port}`, git, mem, fermer: () => { mem.serveur.closeAllConnections(); mem.serveur.close(); serveur.closeAllConnections(); serveur.close(); git.serveur.closeAllConnections(); git.serveur.close(); } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { url } = await demarrer({ port: Number(process.env.PORT) || 8765 });
  console.log(`Site  : ${url}/\nAppli : ${url}/app/\nÉquipe : ${url}/app/#/equipe (mot de passe : jouer et planter)\nLes publications, inscriptions et demandes restent en mémoire.`);
}
