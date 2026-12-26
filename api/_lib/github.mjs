// Écrit dans le dépôt GitHub en un seul commit. Vercel republie ensuite le site et l'appli.

export class ConflitGitHub extends Error {}

const api = () => process.env.JP_GITHUB_API || 'https://api.github.com';
const depot = () => process.env.JP_GITHUB_DEPOT || 'KorroAi/jouer-et-planter';

/** Sur un aperçu Vercel, on publie dans la branche de l'aperçu, jamais en production. */
export function branche() {
  if (process.env.JP_GITHUB_BRANCHE) return process.env.JP_GITHUB_BRANCHE;
  if (process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_GIT_COMMIT_REF) return process.env.VERCEL_GIT_COMMIT_REF;
  return 'main';
}

async function appel(chemin, { methode = 'GET', corps, brut = false } = {}) {
  const r = await fetch(`${api()}/repos/${depot()}${chemin}`, {
    method: methode,
    headers: {
      Authorization: `Bearer ${process.env.JP_GITHUB_TOKEN}`,
      Accept: brut ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'appli-jouer-et-planter',
      ...(corps ? { 'Content-Type': 'application/json' } : {}),
    },
    body: corps ? JSON.stringify(corps) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) {
    const e = new Error(`GitHub ${methode} ${chemin.split('?')[0]} : ${r.status}`);
    e.code = r.status;
    throw e;
  }
  return brut ? r.text() : r.json();
}

const refUrl = () => branche().split('/').map(encodeURIComponent).join('/');

export async function tete() {
  return (await appel(`/git/ref/heads/${refUrl()}`)).object.sha;
}

export async function lireFichier(chemin, sha) {
  return appel(`/contents/${chemin}?ref=${sha}`, { brut: true });
}

/**
 * fichiers : [{ chemin, texte } | { chemin, octets } | { chemin, supprimer: true }]
 * Lève ConflitGitHub si quelqu'un a publié entre temps.
 */
export async function publier(parent, fichiers, message) {
  const base = (await appel(`/git/commits/${parent}`)).tree.sha;
  const arbre = await Promise.all(fichiers.map(async (f) => {
    const element = { path: f.chemin, mode: '100644', type: 'blob' };
    if (f.supprimer) return { ...element, sha: null };
    if (f.octets) {
      const b = await appel('/git/blobs', { methode: 'POST', corps: { content: f.octets.toString('base64'), encoding: 'base64' } });
      return { ...element, sha: b.sha };
    }
    return { ...element, content: f.texte };
  }));
  const t = await appel('/git/trees', { methode: 'POST', corps: { base_tree: base, tree: arbre } });
  const c = await appel('/git/commits', { methode: 'POST', corps: { message, tree: t.sha, parents: [parent] } });
  try {
    await appel(`/git/refs/heads/${refUrl()}`, { methode: 'PATCH', corps: { sha: c.sha, force: false } });
  } catch (e) {
    if (e.code === 409 || e.code === 422) throw new ConflitGitHub('conflit');
    throw e;
  }
  return c.sha;
}
