// Fetch the iiif-wasm browser client (Service Worker + WebAssembly) into
// assets/iiif-wasm/, which Canopy copies verbatim into site/.
//
// The client is released by https://github.com/davidschober/rust-iiif. The
// version and its SHA-256 are pinned in package.json under "iiifWasm"; a
// download that doesn't match the pin is refused. Runs automatically before
// `npm run build` and `npm run dev`.
//
//   IIIF_WASM_CLIENT=/path/to/iiif-wasm-client-x.tar.gz npm run dev   # try a local build
//
// Without a pinned sha256 the client is skipped with a warning: the site still
// works, images just aren't rendered in the browser.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, cpSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..', '..');
const target = join(root, 'assets', 'iiif-wasm');
const cacheDir = join(root, '.cache', 'iiif-wasm');
const pin = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).iiifWasm || {};
const url =
  process.env.IIIF_WASM_CLIENT ||
  pin.url ||
  `https://github.com/davidschober/rust-iiif/releases/download/client-v${pin.version}/iiif-wasm-client-${pin.version}.tar.gz`;
const local = !!process.env.IIIF_WASM_CLIENT;

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const log = (msg) => console.log(`[iiif-wasm] ${msg}`);

async function download() {
  if (!url.includes('://')) return readFileSync(url);
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`download failed: ${res.status} ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

async function main() {
  if (!local && !pin.sha256) {
    console.warn(
      `[iiif-wasm] no sha256 pinned for client ${pin.version} in package.json "iiifWasm"; ` +
        'skipping it (images will not be rendered in the browser).',
    );
    return;
  }
  const stamp = join(target, 'VERSION');
  const wanted = local ? 'local' : pin.version;
  if (!local && existsSync(stamp) && readFileSync(stamp, 'utf8').trim() === wanted) {
    log(`client ${wanted} already installed`);
    return;
  }

  mkdirSync(cacheDir, { recursive: true });
  const cached = join(cacheDir, `iiif-wasm-client-${wanted}.tar.gz`);
  let archive = !local && existsSync(cached) ? readFileSync(cached) : null;
  if (!archive || (!local && sha256(archive) !== pin.sha256)) archive = await download();
  if (!local && sha256(archive) !== pin.sha256) {
    throw new Error(`client ${pin.version} from ${url} has sha256 ${sha256(archive)}, expected ${pin.sha256}`);
  }
  writeFileSync(cached, archive);

  const scratch = mkdtempSync(join(tmpdir(), 'iiif-wasm-'));
  try {
    execFileSync('tar', ['-xzf', cached, '-C', scratch]);
    const extracted = join(scratch, 'iiif-wasm');
    for (const f of ['sw.js', 'register.js', 'pkg/iiif_wasm.js', 'pkg/iiif_wasm_bg.wasm']) {
      if (!existsSync(join(extracted, f))) throw new Error(`release is missing iiif-wasm/${f}`);
    }
    rmSync(target, { recursive: true, force: true });
    cpSync(extracted, target, { recursive: true });
    if (local) writeFileSync(stamp, 'local\n');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  log(`installed client ${wanted}${local ? ` from ${url} (not verified)` : ''}`);
}

main().catch((err) => {
  console.error(`[iiif-wasm] ${err.message}`);
  process.exit(1);
});
