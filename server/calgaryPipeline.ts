import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import type {
  LiveAnalysisBundle,
  SyncStatusResponse,
} from '../src/types/research.ts';

const SNAPSHOT_FILE = path.resolve(
  process.cwd(),
  'public/data/calgary-snapshot.json.gz'
);

let currentStatus: SyncStatusResponse = {
  state: 'idle',
  step: 'Waiting to load pre-computed Calgary Open Data snapshot',
  progressPct: 0,
};

let memoryBundle: LiveAnalysisBundle | null = null;
let activeLoadPromise: Promise<LiveAnalysisBundle> | null = null;

function readGzipSnapshot(): LiveAnalysisBundle | null {
  if (!fs.existsSync(SNAPSHOT_FILE)) return null;
  try {
    const gz = fs.readFileSync(SNAPSHOT_FILE);
    const raw = zlib.gunzipSync(gz).toString('utf-8');
    const parsed = JSON.parse(raw) as LiveAnalysisBundle;
    if (parsed && parsed.meta && Array.isArray(parsed.communities)) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

export function getSyncStatus(): SyncStatusResponse {
  return currentStatus;
}

export function getCachedBundle(): LiveAnalysisBundle | null {
  if (memoryBundle) return memoryBundle;
  const loaded = readGzipSnapshot();
  if (loaded) {
    memoryBundle = loaded;
    currentStatus = {
      state: 'ready',
      step: 'Pre-computed snapshot mode (public/data/calgary-snapshot.json.gz)',
      progressPct: 100,
      lastSyncedAt: loaded.meta.syncedAt,
    };
    return loaded;
  }
  return null;
}

export async function runLiveCalgaryPipeline(): Promise<LiveAnalysisBundle> {
  if (activeLoadPromise) return activeLoadPromise;

  activeLoadPromise = (async () => {
    currentStatus = {
      state: 'syncing',
      step: 'Loading pre-computed Calgary Open Data snapshot',
      progressPct: 40,
    };
    const loaded = readGzipSnapshot();
    if (!loaded) {
      const msg =
        'Pre-computed snapshot not found at public/data/calgary-snapshot.json.gz. Run scripts/build_site_snapshot.py first.';
      currentStatus = {
        state: 'error',
        step: 'Pre-computed snapshot unavailable',
        progressPct: 0,
        errorMessage: msg,
      };
      throw new Error(msg);
    }

    memoryBundle = loaded;
    currentStatus = {
      state: 'ready',
      step: 'Pre-computed snapshot mode (public/data/calgary-snapshot.json.gz)',
      progressPct: 100,
      lastSyncedAt: loaded.meta.syncedAt,
    };
    return loaded;
  })().finally(() => {
    activeLoadPromise = null;
  });

  return activeLoadPromise;
}
