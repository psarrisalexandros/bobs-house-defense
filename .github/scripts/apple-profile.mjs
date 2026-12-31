/* Gets one app ready for signing, with Apple's App Store Connect API: its App ID and its App Store profile.
   It only looks things up and adds what is missing. It never changes, revokes or deletes anything.
   Environment: ASC_KEY_FILE, ASC_KEY_ID, ASC_ISSUER_ID, CERT_SERIAL, BUNDLE_ID, APP_ID_NAME, IAP (yes/no), OUT (profile file, optional) */
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { sign } from 'node:crypto';

const { ASC_KEY_FILE, ASC_KEY_ID, ASC_ISSUER_ID, CERT_SERIAL, BUNDLE_ID, APP_ID_NAME, IAP, OUT, GITHUB_OUTPUT } = process.env;
const b64 = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const head = b64({ alg: 'ES256', kid: ASC_KEY_ID.trim(), typ: 'JWT' }) + '.' + b64({ iss: ASC_ISSUER_ID.trim(), iat: now - 30, exp: now + 900, aud: 'appstoreconnect-v1' });
const token = head + '.' + sign('sha256', Buffer.from(head), { key: readFileSync(ASC_KEY_FILE), dsaEncoding: 'ieee-p1363' }).toString('base64url');

async function api(path, body) {
  const r = await fetch('https://api.appstoreconnect.apple.com/v1/' + path, {
    method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Apple answered ${r.status} to ${path.split('?')[0]}: ${(j.errors ?? []).map(e => e.title + ' ' + e.detail).join(' / ')}`);
  return j;
}
const q = o => '?' + new URLSearchParams(o);
const plain = s => s.toUpperCase().replace(/^0+/, '');
const rel = (type, id) => ({ data: { type, id } });

try {
  /* filters match parts of a name, so the exact one is picked here */
  let app = (await api('bundleIds' + q({ 'filter[identifier]': BUNDLE_ID, limit: 200 }))).data.find(b => b.attributes.identifier === BUNDLE_ID);
  if (app) console.log('App ID exists:', BUNDLE_ID);
  else {
    app = (await api('bundleIds', { data: { type: 'bundleIds', attributes: { identifier: BUNDLE_ID, name: APP_ID_NAME, platform: 'IOS' } } })).data;
    console.log('App ID created:', BUNDLE_ID);
  }
  if (IAP === 'yes') {
    const has = (await api(`bundleIds/${app.id}/bundleIdCapabilities`)).data.some(c => c.attributes.capabilityType === 'IN_APP_PURCHASE');
    if (!has) await api('bundleIdCapabilities', { data: { type: 'bundleIdCapabilities', attributes: { capabilityType: 'IN_APP_PURCHASE' }, relationships: { bundleId: rel('bundleIds', app.id) } } });
    console.log('In-App Purchase:', has ? 'was on' : 'turned on');
  }
  const cert = (await api('certificates' + q({ limit: 200 }))).data.find(c => plain(c.attributes.serialNumber) === plain(CERT_SERIAL));
  if (!cert) throw new Error('The signing certificate in the secrets is not among the certificates of this Apple account.');
  console.log('Certificate valid until', cert.attributes.expirationDate);

  const list = await api('profiles' + q({ 'filter[profileType]': 'IOS_APP_STORE', 'filter[profileState]': 'ACTIVE', include: 'bundleId,certificates', limit: 200 }));
  let profile = list.data.find(p => p.relationships.bundleId.data?.id === app.id && p.relationships.certificates.data?.some(c => c.id === cert.id));
  if (profile) console.log('Profile exists:', profile.attributes.name);
  else {
    profile = (await api('profiles', { data: { type: 'profiles', attributes: { name: `${APP_ID_NAME} App Store ${new Date().toISOString().slice(0, 10)}`, profileType: 'IOS_APP_STORE' },
      relationships: { bundleId: rel('bundleIds', app.id), certificates: { data: [{ type: 'certificates', id: cert.id }] } } } })).data;
    console.log('Profile created:', profile.attributes.name);
  }
  if (OUT) writeFileSync(OUT, Buffer.from(profile.attributes.profileContent, 'base64'));

  /* the app's page in App Store Connect can only be made by hand (Apps > + > New App) */
  const record = (await api('apps' + q({ 'filter[bundleId]': BUNDLE_ID }))).data.find(a => a.attributes.bundleId === BUNDLE_ID);
  console.log(`::notice::${BUNDLE_ID}: App ID and profile are ready. ${record ? 'App Store Connect has it as "' + record.attributes.name + '".' : 'It is not in App Store Connect yet: Apps > + > New App.'}`);
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `record=${record ? 'yes' : 'no'}\n`);
} catch (e) { console.log('::error::' + e.message); process.exit(1); }
