// Lance Edge (sans fenêtre) avec l'extension et renvoie un contexte Playwright.
// Depuis Edge 156, le lancement de Playwright par tube (--remote-debugging-pipe) ne marche plus : Edge rend la main tout de suite.
// On lance donc Edge nous-mêmes avec un port de débogage (choisi par Edge : fichier DevToolsActivePort), puis on s'y connecte.
// CTS_PIPE=1 : l'ancien lancement (launchPersistentContext), pour un navigateur où il marche encore.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const EDGE = process.env.CTS_EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

// arrête tous les msedge.exe d'un profil de test (le nom du dossier cts-… est dans leur ligne de commande)
function killProfile(dir) {
  if (process.platform !== 'win32') return;
  const name = path.basename(dir).replace(/[^\w-]/g, '');
  try {
    require('child_process').execFileSync('powershell', ['-NoProfile', '-Command',
      `Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*${name}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`],
    { stdio: 'ignore', timeout: 20000 });
  } catch (e) { /* plus rien à arrêter */ }
}

async function launch(ext, opts) {
  opts = opts || {};
  // les profils de test d'il y a plus d'une heure (un fichier encore bloqué à la fin d'un test) : effacés maintenant
  try { for (const d of fs.readdirSync(os.tmpdir())) { if (!/^cts-\w+$/.test(d)) continue; const p = path.join(os.tmpdir(), d); if (Date.now() - fs.statSync(p).mtimeMs > 36e5) fs.rmSync(p, { recursive: true, force: true }); } } catch (e) { /* encore occupé : la prochaine fois */ }
  const width = opts.width || 1450, height = opts.height || 900, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cts-'));
  if (process.env.CTS_PIPE === '1') {
    return chromium.launchPersistentContext(dir, { headless: false, channel: 'msedge', ignoreDefaultArgs: ['--disable-extensions'], viewport: { width, height }, args: ['--headless=new', `--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
  }
  const proc = spawn(EDGE, ['--headless=new', `--user-data-dir=${dir}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--disable-search-engine-choice-screen',
    `--window-size=${width},${height}`, `--disable-extensions-except=${ext}`, `--load-extension=${ext}`, 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(dir, 'DevToolsActivePort');
  let port = null;
  for (let i = 0; i < 150 && !port; i++) { try { port = +fs.readFileSync(portFile, 'utf8').split('\n')[0]; } catch (e) { await new Promise((r) => setTimeout(r, 100)); } }
  if (!port) { proc.kill(); throw new Error('Edge ne démarre pas (pas de DevToolsActivePort)'); }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const ctx = browser.contexts()[0];
  // Edge a ses propres extensions (service workers) : les tests ne voient que celui de Chess Theme Studio
  const all = ctx.serviceWorkers.bind(ctx), mine = () => all().filter((w) => /\/background\/background\.js$/.test(w.url()));
  for (let i = 0; i < 100 && !mine().length; i++) await new Promise((r) => setTimeout(r, 100));
  ctx.serviceWorkers = mine;
  // les pages ouvertes par les tests ont la taille voulue
  ctx.on('page', (p) => { p.setViewportSize({ width, height }).catch(() => {}); });
  ctx.pages().forEach((p) => p.setViewportSize({ width, height }).catch(() => {}));
  // Fermer pour de bon. Avec connectOverCDP, browser.close() ne fait que se déconnecter, et le msedge.exe lancé ici n'est qu'un
  // lanceur (Edge se relance lui-même) : proc.kill() ne touchait rien et chaque test laissait un Edge invisible tourner.
  // On demande donc à Edge de se fermer (CDP Browser.close), on force ce qui resterait de ce profil, puis on efface le profil temporaire.
  // un test qui plante sans fermer : Edge est arrêté quand même à la sortie
  let closed = false;
  process.on('exit', () => { if (closed) return; killProfile(dir); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* tant pis */ } });
  const close = async () => {
    closed = true;
    try { const s = await browser.newBrowserCDPSession(); await Promise.race([s.send('Browser.close'), new Promise((r) => setTimeout(r, 3000))]); } catch (e) { /* déjà fermé */ }
    try { await browser.close(); } catch (e) { /* déjà fermé */ }
    try { proc.kill(); } catch (e) { /* déjà fini */ }
    for (let i = 0; i < 24; i++) {
      try { fs.rmSync(dir, { recursive: true, force: true }); return; } catch (e) { await new Promise((r) => setTimeout(r, 250)); }
      if (i === 8) killProfile(dir); // encore occupé au bout de 2 s : les processus de ce profil sont arrêtés de force
    }
  };
  ctx.close = close;
  return ctx;
}
module.exports = { launch };
