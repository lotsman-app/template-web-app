// Installs the pinned gitleaks release for the pre-push hook (.githooks/pre-push), run by the
// `prepare` script on `npm ci`. Every archive is checked against a pinned sha256 before it is used.
// The binary lands in node_modules/.gitleaks/gitleaks (git-ignored), and a copy is kept outside the
// checkout (~/.cache/gitleaks/<version>), which survives `npm ci`: a later run restores the binary
// from it without the network. A failure prints an install hint and exits zero, so `npm ci` never
// fails here; the hook then blocks the push and reports the missing binary.
// Usage: node scripts/install-gitleaks.mjs
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const VERSION = '8.28.0';
const SHA256 = {
  linux_x64: 'a65b5253807a68ac0cafa4414031fd740aeb55f54fb7e55f386acb52e6a840eb',
  linux_arm64: 'eff65261156100e5d94a6b3dec313d532fddfe19ae1590bf7a2b4f2699128356',
  darwin_arm64: 'd942f3ad147250c9edbaab3fed9e482f98d3b59ba10ae97b8d75647e3ade492c',
  darwin_x64: 'edf5a507008b0d2ef4959575772772770586409c1f6f74dabf19cbe7ec341ced',
};

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const installDir = join(root, 'node_modules', '.gitleaks');
const binary = join(installDir, 'gitleaks');

function fail(message) {
  console.error(`install-gitleaks: ${message}`);
  console.error(
    `install-gitleaks: install gitleaks ${VERSION} yourself (https://github.com/gitleaks/gitleaks/releases) and put it on your PATH; the pre-push hook blocks pushes until gitleaks is found.`,
  );
  process.exit(0);
}

const cacheDir = join(homedir(), '.cache', 'gitleaks');
const cached = join(cacheDir, VERSION, 'gitleaks');

function versionOf(path) {
  if (!existsSync(path)) return null;
  try {
    return execFileSync(path, ['version'], { encoding: 'utf8', stdio: 'pipe' }).trim();
  } catch {
    return null;
  }
}

async function download(url) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (error) {
      lastError = error;
      if (attempt < 3) await new Promise((done) => setTimeout(done, attempt * 2000));
    }
  }
  throw lastError;
}

const platform = `${process.platform}_${process.arch}`;
const expected = SHA256[platform];
if (!expected)
  fail(`no pinned gitleaks release for ${platform}; install gitleaks ${VERSION} yourself`);

/** Copies a binary into place through a temporary name, so a reader never sees half a file. */
function place(from, to) {
  mkdirSync(dirname(to), { recursive: true });
  const part = `${to}.part`;
  copyFileSync(from, part);
  chmodSync(part, 0o755);
  renameSync(part, to);
}

if (versionOf(binary) === VERSION) {
  if (versionOf(cached) !== VERSION) {
    try {
      place(binary, cached);
    } catch {
      // The cache only saves a later download.
    }
  }
  console.log(`install-gitleaks: gitleaks ${VERSION} is already installed`);
  process.exit(0);
}

if (versionOf(cached) === VERSION) {
  mkdirSync(installDir, { recursive: true });
  place(cached, binary);
  console.log(`install-gitleaks: restored gitleaks ${VERSION} from ${cached}`);
  process.exit(0);
}

const asset = `gitleaks_${VERSION}_${platform}.tar.gz`;
const url = `https://github.com/gitleaks/gitleaks/releases/download/v${VERSION}/${asset}`;
mkdirSync(installDir, { recursive: true });
const work = mkdtempSync(join(installDir, 'tmp-'));
try {
  const archive = await download(url);
  const actual = createHash('sha256').update(archive).digest('hex');
  if (actual !== expected) fail(`sha256 of ${asset} is ${actual}, expected ${expected}`);
  const archivePath = join(work, asset);
  writeFileSync(archivePath, archive);
  execFileSync('tar', ['-xzf', archivePath, '-C', work, 'gitleaks'], { stdio: 'pipe' });
  chmodSync(join(work, 'gitleaks'), 0o755);
  renameSync(join(work, 'gitleaks'), binary);
  try {
    place(binary, cached);
  } catch {
    // The cache only saves a later download.
  }
  console.log(`install-gitleaks: installed gitleaks ${VERSION} (${platform}) at ${binary}`);
} catch (error) {
  fail(
    `could not install gitleaks ${VERSION} from ${url}: ${error instanceof Error ? error.message : error}`,
  );
} finally {
  rmSync(work, { recursive: true, force: true });
}
