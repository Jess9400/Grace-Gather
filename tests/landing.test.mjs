import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../landing/public/', import.meta.url).pathname;
const page = readFileSync(root + 'index.html', 'utf8');

test('the landing page has every picture and file it points to', () => {
  const local = [...page.matchAll(/(?:src|href)="([^"#:]+\.(?:jpg|png))"/g)].map((m) => m[1]);
  assert.ok(local.length >= 8);
  for (const file of new Set(local)) assert.ok(existsSync(root + file), file);
  assert.ok(existsSync(root + 'share-card.png'));
});

test('the landing page links to the published app and gives the right contact address', () => {
  const app = [...page.matchAll(/href="(https:\/\/[^"]+)"/g)].map((m) => m[1]).filter((url) => !url.includes('fonts.g'));
  assert.ok(app.length >= 1);
  // The privacy policy and support pages are published beside the page, so
  // App Store Connect can link to them on the site's own domain.
  for (const file of ['privacy.html', 'support.html', 'terms.html']) {
    assert.match(page, new RegExp(`href="${file}"`));
    assert.ok(existsSync(root + file), file);
  }
  const store = 'https://apps.apple.com/app/id6833897169';
  assert.equal(app.filter((url) => url === store).length, 3);
  const allowedLinks = new Set([
    store,
    'https://app.graceandgather.online/',
    'https://app.graceandgather.online/sign-in',
    'https://app.graceandgather.online/founding-members',
    'https://www.facebook.com/profile.php?id=61597843364021',
    'https://www.threads.com/@graceandgather.app',
    'https://www.youtube.com/@GraceandGatherApp',
    'https://www.graceandgather.online/',
    'https://www.instagram.com/graceandgather.app/',
    'https://www.tiktok.com/@gracegather_online',
  ]);
  for (const url of app) assert.ok(allowedLinks.has(url), url);
  assert.match(page, /hello@graceandgather\.online/);
  assert.doesNotMatch(page, /Coming soon to the App Store/);
  assert.doesNotMatch(page, /href="https:\/\/grace-gather\.findflockie\.workers\.dev\/"/);
  assert.doesNotMatch(page, /graceandgather\.com/);
});

test('the walk has its three moments and one main heading', () => {
  assert.equal((page.match(/class="moment"/g) || []).length, 3);
  assert.equal((page.match(/<h1[ >]/g) || []).length, 1);
  assert.match(page, /A church away from church/);
  // People who ask for less motion get a still scene.
  assert.match(page, /prefers-reduced-motion/);
});
