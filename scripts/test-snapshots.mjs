// Run: node --experimental-loader ./scripts/test-snapshot-loader.mjs scripts/test-snapshots.mjs
// Uses a temporary deploy directory and in-memory GitHub/Firestore. No production changes.
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cleanSnapshotData, assertNoCredentials, readSetting } from '../lib/snapshotStore.js';
import { snapshotGet } from '../lib/snapshot.js';
import { POST } from '../app/api/admin/snapshots/route.js';

const realCwd = process.cwd();
const temp = await mkdtemp(join(tmpdir(), 'mz-snap-test-'));
const docs = {
  'siteMeta/theme': { season: 'winter' },
};
let reads = 0;
const db = {
  collection(coll) {
    return {
      doc(id) {
        return {
          get: async () => { reads++; const data = docs[`${coll}/${id}`]; return { exists: Boolean(data), data: () => data }; },
        };
      },
      limit() { return { get: async () => { reads++; return { docs: [], size: 0 }; } }; },
    };
  },
};
globalThis.__snapshotTest = { connected: true, head: 'a'.repeat(40), files: {}, blobs: new Map(), writes: [], db };
const state = globalThis.__snapshotTest;
const call = async (body, admin = true) => {
  const req = new Request('https://test.example/api/admin/snapshots', { method: 'POST',
    headers: { 'content-type': 'application/json', ...(admin ? { authorization: 'Bearer test-admin' } : {}) },
    body: JSON.stringify(body) });
  const response = await POST(req);
  return { status: response.status, body: await response.json() };
};
const deployed = async (kind) => {
  const file = join(temp, 'data', 'snap', `${kind}.json`);
  await mkdir(join(temp, 'data', 'snap'), { recursive: true });
  await writeFile(file, state.files[`data/snap/${kind}.json`], 'utf8');
};
const noWrite = async (b) => {
  const before = state.writes.length;
  const r = await call(b);
  assert.notEqual(r.status, 200, JSON.stringify(b));
  assert.equal(state.writes.length, before, 'failed request must not commit');
  return r;
};

try {
  process.chdir(temp);
  assert.equal((await call({ action: 'status' }, false)).status, 401, 'all actions require verified admin');
  assert.equal((await call({ action: 'read', kind: 'bad' })).status, 400, 'kinds are allowlisted');
  assert.equal((await noWrite({ action: 'capture', kind: 'theme' })).status, 400, 'capture needs explicit public confirmation');
  assert.equal(await snapshotGet('theme'), null, 'no deployed file yet');
  const captured = await call({ action: 'capture', kind: 'theme', confirm: 'PUBLIC' });
  assert.equal(captured.status, 200);
  assert.equal(state.writes.length, 1);
  assert.equal(JSON.parse(state.files['data/snap/theme.json']).data.season, 'winter');
  assert.ok(reads > 0, 'capture reads legacy Firestore once');
  assert.deepEqual(await readSetting('theme'), { data: null, source: 'pending', at: 0 }, 'pending capture must block legacy edits');
  await deployed('theme');
  assert.equal((await readSetting('theme')).source, 'archive', 'deployment activates repo reads');
  assert.equal((await snapshotGet('theme')).data.season, 'winter');
  const beforeVerify = reads;
  const verified = await call({ action: 'verify', kind: 'theme' });
  assert.equal(verified.body.repoMatches, true);
  assert.equal(verified.body.liveMatches, true);
  assert.ok(reads > beforeVerify, 'admin-only verify reads old Firestore source');
  docs['siteMeta/theme'].season = 'summer';
  assert.equal((await call({ action: 'verify', kind: 'theme' })).body.liveMatches, false,
    'verify reports divergence without changing deployed snapshot');
  const lastRead = reads;
  const changed = await call({ action: 'save', kind: 'theme', data: { season: 'spring' } });
  assert.equal(changed.status, 200);
  assert.equal(reads, lastRead, 'archive edit uses zero Firestore reads or writes');
  assert.equal((await snapshotGet('theme')).data.season, 'winter', 'public serves deployed version until next deploy');
  assert.equal((await readSetting('theme')).source, 'pending', 'editor detects repo ahead of deployed copy');
  assert.equal((await call({ action: 'verify', kind: 'theme' })).body.repoMatches, false);
  assert.equal((await noWrite({ action: 'save', kind: 'theme', data: { season: 'autumn' } })).status, 409,
    'second edit cannot overwrite an un-deployed change');
  assert.equal((await noWrite({ action: 'upsert', kind: 'banners', id: 'b1', data: {} })).status, 409);

  // Separate deployed type for concurrent writes: only one can commit at the same head.
  state.files['data/snap/banners.json'] = JSON.stringify({ version: 1, at: Date.now(), data: [
    { id: 'one', data: { image: 'https://cdn.example/a.jpg', title: 'One', link: '/products', active: true } },
  ] });
  await deployed('banners');
  const one = await snapshotGet('banners');
  assert.equal(one.data.length, 1);
  const beforeRace = state.writes.length;
  const results = await Promise.all([
    call({ action: 'upsert', kind: 'banners', id: 'two', data: { image: 'https://cdn.example/b.jpg', title: 'Two' } }),
    call({ action: 'delete', kind: 'banners', id: 'one' }),
  ]);
  assert.deepEqual(results.map((x) => x.status).sort(), [200, 409], 'race cannot silently lose an edit');
  assert.equal(state.writes.length, beforeRace + 1);
  assert.equal((await readSetting('banners')).source, 'pending');
  assert.equal((await noWrite({ action: 'upsert', kind: 'banners', id: 'two', data: { image: 'https://cdn.example/b.jpg' } })).status, 409);

  // Credential scans happen on the cleaned payload before any public commit.
  assert.throws(() => assertNoCredentials({ title: 'Copy https://host.example/media?password=hunter2' }), /credential/i);
  assert.throws(() => assertNoCredentials({ note: 'Bearer: hidden-token' }), /key/i);
  assert.deepEqual(cleanSnapshotData('banners', [{ id: 'one', data: { image: 'https://cdn.example/img.jpg', password: 'no', title: 'Safe' } }])[0],
    { id: 'one', data: { image: 'https://cdn.example/img.jpg', title: 'Safe', subtitle: '', link: '/products', cta: 'Shop now', order: 0, active: true } });
  assert.equal(cleanSnapshotData('reels', [{ id: 'r1', data: { url: 'https://youtube.com/watch?v=abcdefghijk', productSlug: 'a' } }]).length, 1);
  assert.throws(() => cleanSnapshotData('banners', Array.from({ length: 501 }, (_, i) => ({ id: String(i) }))), /500/);
  assert.throws(() => cleanSnapshotData('livetv', {}), /cannot be archived/);
  assert.equal(state.writes.length, beforeRace + 1, 'tests never commit or delete real data');
  console.log('Snapshot integration: auth, capture, deploy, verify, pending, races and credential guard OK.');
} finally {
  process.chdir(realCwd);
  await rm(temp, { recursive: true, force: true });
}
