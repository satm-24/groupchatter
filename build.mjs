// Puts the app together. No packages, no downloads: it only joins files in this folder.
//   node build.mjs
// dist/groupchatter.html  the real app, one file, works offline
// dist/online.html       the same app, for hosting as a page on claude.ai
// dist/_headers          security headers for hosting the real app
//   node build.mjs --site _site [--guides guides]
// _site/index.html       the real app plus any locked guides, for GitHub Pages
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const read = p => readFileSync(join(root, p), 'utf8');
const fill = (t, vals) => t.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => { if (!(k in vals)) throw new Error('missing ' + k); return vals[k]; });
const sha = t => `'sha256-${createHash('sha256').update(t, 'utf8').digest('base64')}'`;
const font = (family, file, extra = '') => `@font-face{font-family:'${family}';src:url(data:font/woff2;base64,${readFileSync(join(root, 'src/fonts', file)).toString('base64')}) format('woff2');font-display:block;${extra}}`;

const engine = ['sqlite', 'messages', 'model', 'mood', 'lexicon', 'analyze', 'demo', 'worker'].map(f => read(`src/engine/${f}.js`)).join('\n');
const css = [font('Vollkorn', 'vollkorn.woff2', 'font-weight:700 800;'), font('Vollkorn', 'vollkorn-italic.woff2', 'font-weight:500;font-style:italic;'), font('Alegreya Sans', 'alegreya-400.woff2', 'font-weight:400;'), font('Alegreya Sans', 'alegreya-700.woff2', 'font-weight:700;'), read('src/app.css')].join('\n');
// Browsers can't block peer-to-peer connections through page rules, so the page deletes the feature before anything else runs.
// Browser storage goes too, so nothing can be saved by accident.
const boot = `'use strict';
for (const k of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'RTCDataChannel', 'WebTransport', 'localStorage', 'sessionStorage', 'indexedDB']) { try { delete window[k]; Object.defineProperty(window, k, { value: undefined }); } catch (e) { /* not there */ } }
const TT = window.trustedTypes ? trustedTypes.createPolicy('groupchatter', { createScriptURL: u => { if (!u.startsWith('blob:')) throw new TypeError('no'); return u; } }) : null;
`;
const ui = `(() => {\n${boot}${['dom', 'birds', 'copy', 'charts', 'state', 'pair', 'locked', 'pages', 'book', 'main'].map(f => read(`src/ui/${f}.js`)).join('\n')}\n})();`;
for (const [n, t] of [['engine', engine], ['ui', ui]]) if (/<\/script|<!--/i.test(t)) throw new Error(n + ' contains text that would end the script early');

const TITLE = 'A field guide to your iMessage group chat';
const engineTag = `<script type="text/x-engine" id="engine">${engine}</script>`;

// The real app, with or without locked guides inside it. They're data, not code, so the script fingerprints don't change.
const app = locked => fill(read('src/app.html'), { TITLE, ATTR: '', HEAD: '', CSS: css, ENGINE: engineTag, LOCKED: JSON.stringify(locked), UI: ui });
const shellCss = 'html,body,iframe{margin:0;border:0;width:100%;height:100%;display:block;overflow:hidden;background:#bfdde3}';
const shellJs = `'use strict';
(() => {
  // The app runs inside a locked frame: no saved data, no pop-ups, no way to move this page elsewhere.
  const html = document.getElementById('app-source').textContent.replaceAll('<\\\\/script', '</' + 'script');
  const safe = window.trustedTypes ? trustedTypes.createPolicy('groupchatter', { createHTML: t => t }) : null;
  const f = document.createElement('iframe');
  f.setAttribute('sandbox', 'allow-scripts allow-downloads'); f.setAttribute('allow', 'clipboard-write'); f.title = '${TITLE}';
  f.srcdoc = safe ? safe.createHTML(html) : html;
  // Ask before leaving while a guide is open. The frame can only say one of two words, and that's all this listens for.
  let open = false;
  addEventListener('message', e => { if (e.source === f.contentWindow) open = e.data === 'open'; });
  addEventListener('beforeunload', e => { if (open) e.preventDefault(); });
  document.body.append(f);
})();`;
const rules = (header) => [
  "default-src 'none'", `script-src ${sha(shellJs)} ${sha(ui)}`, `style-src ${sha(shellCss)} ${sha(css)}`, "connect-src 'none'", 'worker-src blob:', 'img-src data: blob:', 'font-src data:', "media-src 'none'", "object-src 'none'",
  "frame-src 'none'", "form-action 'none'", "base-uri 'none'", "require-trusted-types-for 'script'", 'trusted-types groupchatter', ...(header ? ["frame-ancestors 'none'"] : [])].join('; ');
const page = locked => fill(read('src/shell.html'), { TITLE, CSP: rules(false), SHELL_CSS: shellCss, SHELL_JS: shellJs, APP: app(locked).replaceAll('</script', '<\\/script') });

// The online copy: the same app, hosted as a page on claude.ai. claude.ai adds scripts of its own to the page, so the scripts
// can't be pinned by fingerprint here, and there is no outer locked frame because claude.ai supplies one. See SECURITY.md.
const about = 'A field guide to your iMessage group chat. Every friend is a bird, with superlatives, moods, who flocks together and all the numbers. To see your own chat, add your own Messages file (chat.db from a Mac, or an iPhone backup on a PC). It is read in your browser and never uploaded. A made-up sample chat is included.';
const onlineRules = "default-src 'none'; script-src 'self' 'unsafe-inline' blob:; worker-src blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'";
const online = fill(read('src/app.html'), { TITLE, ATTR: ' data-online', HEAD: `<meta name="claude:search" content="${about}">\n<meta http-equiv="Content-Security-Policy" content="${onlineRules}">\n`, CSS: css, ENGINE: engineTag, LOCKED: '[]', UI: ui });
const shell = page([]);

// Anything in the guides folder that isn't a locked guide stops the build, so a stray contacts file never reaches the site.
function lockedGuides(dir) {
  const b64 = (t, n) => typeof t === 'string' && /^[A-Za-z0-9+/]+=*$/.test(t) && (n ? Buffer.from(t, 'base64').length === n : t.length < 5e6);
  return readdirSync(dir).filter(f => f !== 'README.md' && f !== '.DS_Store').sort().map(f => {
    let g = null; try { g = JSON.parse(readFileSync(join(dir, f), 'utf8')); } catch (e) { g = null; }
    if (!g || Object.keys(g).sort().join() !== 'data,field-guide,iv,salt' || g['field-guide'] !== 1 || !b64(g.salt, 16) || !b64(g.iv, 12) || !b64(g.data)) throw new Error(`guides/${f} is not a locked guide, so nothing was built. Remove it. If this repo is public, treat what was in it as seen.`);
    return g;
  });
}
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
if (arg('--site')) {
  const guides = lockedGuides(arg('--guides') || join(root, 'guides')), html = page(guides);
  mkdirSync(arg('--site'), { recursive: true }); writeFileSync(join(arg('--site'), 'index.html'), html);
  console.log('site', (html.length / 1024).toFixed(0) + ' KB', ' locked guides', guides.length); console.log('fingerprint', createHash('sha256').update(html).digest('hex'));
  process.exit(0);
}

mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist/groupchatter.html'), shell);
writeFileSync(join(root, 'dist/online.html'), online);
writeFileSync(join(root, 'dist/_headers'), `/*
  Content-Security-Policy: ${rules(true)}
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Cross-Origin-Opener-Policy: same-origin
  Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), browsing-topics=()
  Cache-Control: no-cache
`);
console.log('groupchatter.html', (shell.length / 1024).toFixed(0) + ' KB', ' online.html', (online.length / 1024).toFixed(0) + ' KB');
console.log('fingerprint', createHash('sha256').update(shell).digest('hex'));
