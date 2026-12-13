const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const mobileDirectory = path.join(__dirname, '..', 'mobile');

test('iPhone PWA 使用 standalone 模式并预缓存可离线启动的本地资源', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(mobileDirectory, 'manifest.webmanifest'), 'utf8'));
  const html = fs.readFileSync(path.join(mobileDirectory, 'index.html'), 'utf8');
  const appScript = fs.readFileSync(path.join(mobileDirectory, 'app.js'), 'utf8');
  const serviceWorker = fs.readFileSync(path.join(mobileDirectory, 'service-worker.js'), 'utf8');

  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  assert.match(html, /apple-mobile-web-app-capable/);
  assert.match(appScript, /serviceWorker\.register\('\.\/service-worker\.js'\)/);

  const appShell = serviceWorker.match(/const APP_SHELL = \[([\s\S]*?)\];/);
  assert.ok(appShell, 'Service Worker 必须列出离线启动资源');
  const resources = [...appShell[1].matchAll(/'([^']+)'/g)].map(match => match[1]);
  for (const resource of resources) {
    if (resource === './') continue;
    assert.ok(fs.existsSync(path.join(mobileDirectory, resource)), `${resource} 必须在 PWA 目录中`);
  }
});
