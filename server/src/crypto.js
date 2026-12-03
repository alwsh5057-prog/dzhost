import crypto from 'node:crypto';
// AES-256-GCM. Format: v1.<iv>.<tag>.<ciphertext> (base64url). AAD binds ciphertext to the bot id.
export function encrypt(plain, masterKeyHex, aad) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', Buffer.from(masterKeyHex, 'hex'), iv);
  c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv, c.getAuthTag(), ct].map((x, i) => (i ? x.toString('base64url') : x)).join('.');
}
export function decrypt(blob, masterKeyHex, aad) {
  const [v, iv, tag, ct] = blob.split('.');
  if (v !== 'v1') throw new Error('bad token format');
  const d = crypto.createDecipheriv('aes-256-gcm', Buffer.from(masterKeyHex, 'hex'), Buffer.from(iv, 'base64url'));
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([d.update(Buffer.from(ct, 'base64url')), d.final()]).toString('utf8');
}
