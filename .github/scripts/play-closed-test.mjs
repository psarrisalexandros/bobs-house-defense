// Sends a signed bundle to an app's closed test in Google Play, through the Google Play Developer API.
// It can only write to the closed test track below. Production is never touched.
//   MODE=check  reads the tracks and changes nothing    MODE=send  uploads the bundle and releases it to the testers
import { readFileSync } from 'node:fs';
const { PLAY_TOKEN, PACKAGE, MODE = 'check', AAB, VERSION, NOTES, PLAY_API = 'https://androidpublisher.googleapis.com' } = process.env;
const TRACK = 'alpha';
const app = `/androidpublisher/v3/applications/${PACKAGE}/edits`;
async function call(method, path, body, type = 'application/json') {
  const r = await fetch(PLAY_API + path, {
    method, signal: AbortSignal.timeout(300000),
    headers: { Authorization: `Bearer ${PLAY_TOKEN}`, ...(body ? { 'Content-Type': type } : {}) },
    body: body && type === 'application/json' ? JSON.stringify(body) : body,
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${text.slice(0, 600)}`);
  return text ? JSON.parse(text) : {};
}
const show = t => `${t.track}: ${(t.releases || []).map(r => `${r.name || '-'} [${(r.versionCodes || []).join(',')}] ${r.status}`).join('; ') || 'empty'}`;
if (!PLAY_TOKEN || !PACKAGE) throw new Error('PLAY_TOKEN and PACKAGE are needed');
const { id } = await call('POST', app, {});
let open = true;
try {
  const { tracks = [] } = await call('GET', `${app}/${id}/tracks`);
  console.log(tracks.map(show).join('\n'));
  const now = tracks.find(t => t.track === TRACK);
  if (!now) throw new Error(`This app has no closed test track "${TRACK}".`);
  if (MODE === 'send') {
    const { versionCode } = await call('POST', `/upload${app}/${id}/bundles?uploadType=media`, readFileSync(AAB), 'application/octet-stream');
    const release = { name: `${versionCode} (${VERSION})`, versionCodes: [String(versionCode)], status: 'completed' };
    if (NOTES) release.releaseNotes = JSON.parse(readFileSync(NOTES, 'utf8'));
    await call('PUT', `${app}/${id}/tracks/${TRACK}`, { track: TRACK, releases: [release] });
    await call('POST', `${app}/${id}:commit`);
    open = false;
    console.log(`::notice::${PACKAGE}: version ${VERSION} (code ${versionCode}) was sent to the closed test. Google may review it first.`);
  } else console.log('::notice::Connection works. Nothing was changed.');
} finally {
  if (open) await call('DELETE', `${app}/${id}`).catch(e => console.log(`Could not discard the draft edit: ${e.message}`));
}
