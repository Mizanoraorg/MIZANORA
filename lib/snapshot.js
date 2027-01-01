import fs from 'node:fs/promises';
import path from 'node:path';

// Deployed files: public requests never contact Firestore or GitHub for an archived setting.
// v62: only small public settings are archived (no Live TV / Movies catalogues).
export const SNAPSHOT_TYPES = Object.freeze({
  deals: { label: 'Deals page settings', firestore: 'siteMeta/deals' },
  'app-music': { label: 'App music', firestore: 'siteMeta/appMusic' },
  'reel-music': { label: 'Reels music', firestore: 'siteMeta/reelMusic' },
  theme: { label: 'Season theme', firestore: 'siteMeta/theme' },
  banners: { label: 'Shop banners', firestore: 'banners/*' },
  reels: { label: 'Curated reels', firestore: 'reels/*' },
});
export const snapshotPath = (kind) => {
  if (!Object.hasOwn(SNAPSHOT_TYPES, kind)) throw new Error('Unknown archive setting.');
  return `data/snap/${kind}.json`;
};

export function parseSnapshot(raw, kind) {
  if (!Object.hasOwn(SNAPSHOT_TYPES, kind)) throw new Error('Unknown archive setting');
  const j = JSON.parse(raw);
  if (!j || !Number.isFinite(j.at) || !j.data || typeof j.data !== 'object' || j.version !== 1) throw new Error('Invalid archive manifest');
  return { version: 1, at: j.at, data: j.data };
}

const memo = new Map();
export async function snapshotGet(kind) {
  if (!Object.hasOwn(SNAPSHOT_TYPES, kind)) return null;
  if (!memo.has(kind)) {
    const promise = fs.readFile(path.join(process.cwd(), snapshotPath(kind)), 'utf8')
      .then((raw) => parseSnapshot(raw, kind))
      .catch((e) => {
        memo.delete(kind); // a newly deployed/created file may become available later
        if (e.code !== 'ENOENT') console.error('archive setting unreadable:', kind, e.message);
        return null; // never serve a partial snapshot
      });
    memo.set(kind, promise);
  }
  return memo.get(kind);
}

export async function snapshotList() {
  return Promise.all(Object.entries(SNAPSHOT_TYPES).map(async ([kind, info]) => {
    const s = await snapshotGet(kind);
    return { kind, ...info, deployed: Boolean(s), at: s?.at || 0 };
  }));
}
