// Launches Edge (headless) with the extension and returns a Playwright context.
// Since Edge 156, Playwright's pipe launch (--remote-debugging-pipe) no longer works: Edge returns right away.
// So we launch Edge ourselves with a debugging port (chosen by Edge: DevToolsActivePort file), then connect to it.
// CTS_PIPE=1: the old launch (launchPersistentContext), for a browser where it still works.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const EDGE = process.env.CTS_EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

// stops every msedge.exe of a test profile (the cts-… folder name is in their command line)
function killProfile(dir) {
  if (process.platform !== 'win32') return;
  const name = path.basename(dir).replace(/[^\w-]/g, '');
  try {
    require('child_process').execFileSync('powershell', ['-NoProfile', '-Command',
      `Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*${name}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`],
    { stdio: 'ignore', timeout: 20000 });
  } catch (e) { /* nothing left to stop */ }
}

async function launch(ext, opts) {
  opts = opts || {};
  // test profiles from more than an hour ago (a file still locked at the end of a test): deleted now
  try { for (const d of fs.readdirSync(os.tmpdir())) { if (!/^cts-\w+$/.test(d)) continue; const p = path.join(os.tmpdir(), d); if (Date.now() - fs.statSync(p).mtimeMs > 36e5) fs.rmSync(p, { recursive: true, force: true }); } } catch (e) { /* still busy: next time */ }
  const width = opts.width || 1450, height = opts.height || 900, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cts-'));
  if (process.env.CTS_PIPE === '1') {
    return chromium.launchPersistentContext(dir, { headless: false, channel: 'msedge', ignoreDefaultArgs: ['--disable-extensions'], viewport: { width, height }, args: ['--headless=new', `--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
  }
  const proc = spawn(EDGE, ['--headless=new', `--user-data-dir=${dir}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--disable-search-engine-choice-screen',
    `--window-size=${width},${height}`, `--disable-extensions-except=${ext}`, `--load-extension=${ext}`, 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(dir, 'DevToolsActivePort');
  let port = null;
  for (let i = 0; i < 150 && !port; i++) { try { port = +fs.readFileSync(portFile, 'utf8').split('\n')[0]; } catch (e) { await new Promise((r) => setTimeout(r, 100)); } }
  if (!port) { proc.kill(); throw new Error('Edge does not start (no DevToolsActivePort)'); }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const ctx = browser.contexts()[0];
  // Edge has its own extensions (service workers): the tests only see Chess Theme Studio's
  const all = ctx.serviceWorkers.bind(ctx), mine = () => all().filter((w) => /\/background\/background\.js$/.test(w.url()));
  for (let i = 0; i < 100 && !mine().length; i++) await new Promise((r) => setTimeout(r, 100));
  ctx.serviceWorkers = mine;
  // the pages opened by the tests have the wanted size
  ctx.on('page', (p) => { p.setViewportSize({ width, height }).catch(() => {}); });
  ctx.pages().forEach((p) => p.setViewportSize({ width, height }).catch(() => {}));
  // Close for good. With connectOverCDP, browser.close() only disconnects, and the msedge.exe launched here is only a
  // launcher (Edge relaunches itself): proc.kill() touched nothing and every test left an invisible Edge running.
  // So we ask Edge to close (CDP Browser.close), force whatever would remain of this profile, then delete the temporary profile.
  // a test that crashes without closing: Edge is stopped anyway on exit
  let closed = false;
  process.on('exit', () => { if (closed) return; killProfile(dir); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* never mind */ } });
  const close = async () => {
    closed = true;
    try { const s = await browser.newBrowserCDPSession(); await Promise.race([s.send('Browser.close'), new Promise((r) => setTimeout(r, 3000))]); } catch (e) { /* already closed */ }
    try { await browser.close(); } catch (e) { /* already closed */ }
    try { proc.kill(); } catch (e) { /* already finished */ }
    for (let i = 0; i < 24; i++) {
      try { fs.rmSync(dir, { recursive: true, force: true }); return; } catch (e) { await new Promise((r) => setTimeout(r, 250)); }
      if (i === 8) killProfile(dir); // still busy after 2 s: this profile's processes are force-stopped
    }
  };
  ctx.close = close;
  return ctx;
}
module.exports = { launch };
