import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

// The real checklist may be complete. Exercise a missing review in isolation.
export function runBlockedRelease(env) {
  const root = mkdtempSync(join(tmpdir(), 'gg-preflight-'));
  try {
    mkdirSync(join(root, 'mobile', 'scripts'), { recursive: true });
    mkdirSync(join(root, 'release'));
    const script = join(root, 'mobile', 'scripts', 'preflight.mjs');
    copyFileSync(new URL('../scripts/preflight.mjs', import.meta.url), script);
    writeFileSync(join(root, 'release', 'readiness.json'), JSON.stringify({
      privacyPolicyReviewed: false,
      privacyPolicyUrl: 'https://example.invalid/privacy',
      supportUrl: 'https://example.invalid/support',
    }));
    return spawnSync(process.execPath, [script, '--if-release'], {
      encoding: 'utf8', env: { PATH: process.env.PATH, ...env },
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
