// Alertes sur les téléphones (Web Push, RFC 8291 et 8292), sans service payant ni bibliothèque.
import { createCipheriv, createECDH, createHash, createPrivateKey, generateKeyPairSync, hkdfSync, randomBytes, sign } from 'node:crypto';
import { cle, enObjets, redis } from './memoire.mjs';

const CONTACT = 'mailto:joueretplanter@proton.me';
// Seuls les services d'alerte des navigateurs sont appelés, jamais une adresse choisie par un visiteur.
const SERVICES = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[\w-]+\.push\.apple\.com|[\w-]+\.notify\.windows\.com)$/;
const b64 = (b) => Buffer.from(b).toString('base64url');

/** Les clés de l'association se créent toutes seules à la première utilisation. */
export async function cles() {
  let [k] = await redis(['GET', cle('vapid')]);
  if (!k) {
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    await redis(['SET', cle('vapid'), JSON.stringify(privateKey.export({ format: 'jwk' })), 'NX']);
    [k] = await redis(['GET', cle('vapid')]);
  }
  const jwk = JSON.parse(k);
  return { jwk, publique: b64(Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')])) };
}

export function abonnementValide(a) {
  try {
    const u = new URL(a.endpoint), local = process.env.JP_ALERTES_LOCAL && u.hostname === '127.0.0.1';
    return a.endpoint.length < 1000 && (local || (u.protocol === 'https:' && !u.port && SERVICES.test(u.hostname)))
      && Buffer.from(a.keys.p256dh, 'base64url').length === 65 && Buffer.from(a.keys.auth, 'base64url').length === 16;
  } catch { return false; }
}
export const idAbonnement = (endpoint) => createHash('sha256').update(String(endpoint)).digest('base64url');

export function chiffrer(abonnement, texte, { sel = randomBytes(16), privee } = {}) {
  const client = Buffer.from(abonnement.keys.p256dh, 'base64url'), auth = Buffer.from(abonnement.keys.auth, 'base64url');
  const e = createECDH('prime256v1');
  if (privee) e.setPrivateKey(privee); else e.generateKeys();
  const publique = e.getPublicKey();
  const ikm = Buffer.from(hkdfSync('sha256', e.computeSecret(client), auth, Buffer.concat([Buffer.from('WebPush: info\0'), client, publique]), 32));
  const c = createCipheriv('aes-128-gcm', Buffer.from(hkdfSync('sha256', ikm, sel, 'Content-Encoding: aes128gcm\0', 16)), Buffer.from(hkdfSync('sha256', ikm, sel, 'Content-Encoding: nonce\0', 12)));
  const entete = Buffer.alloc(5); entete.writeUInt32BE(4096); entete[4] = publique.length;
  return Buffer.concat([sel, entete, publique, c.update(texte), c.update(Buffer.from([2])), c.final(), c.getAuthTag()]);
}

function autorisation(endpoint, { jwk, publique }) {
  const t = `${b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))}.${b64(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: CONTACT }))}`;
  return `vapid t=${t}.${b64(sign('sha256', Buffer.from(t), { key: createPrivateKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }))}, k=${publique}`;
}

/** Envoie une alerte à tout un groupe (« alertes » ou « equipe »). Rend le nombre de téléphones atteints. */
export async function prevenir(groupe, { titre, texte, lien }, garder = () => true) {
  const [brut] = await redis(['HGETALL', cle(groupe)]), k = await cles();
  const corps = JSON.stringify({ titre: titre.slice(0, 120), texte: texte.slice(0, 300), lien }), morts = [];
  const file = enObjets(brut).filter(([id, a]) => garder(a, id));
  let atteints = 0;
  const suivant = async () => {
    for (let x = file.pop(); x; x = file.pop()) {
      const [id, a] = x;
      try {
        const r = await fetch(a.endpoint, { method: 'POST', headers: { TTL: '86400', Urgency: 'normal', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', Authorization: autorisation(a.endpoint, k) }, body: chiffrer(a, corps), redirect: 'error', signal: AbortSignal.timeout(6000) });
        if (r.status === 404 || r.status === 410) morts.push(id); else if (r.ok) atteints++;
      } catch { /* ce téléphone n'a pas pu être joint */ }
    }
  };
  await Promise.all(Array.from({ length: 40 }, suivant));
  if (morts.length) await redis(['HDEL', cle(groupe), ...morts]);
  return atteints;
}
