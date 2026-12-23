// Puts the app together. No packages, no downloads: it only joins files in this folder.
//   node build.mjs
// dist/groupchatter.html  the real app, one file, works offline
// dist/preview.html      sample chats only, for showing people
// dist/_headers          security headers for hosting the real app
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const read = p => readFileSync(join(root, p), 'utf8');
const fill = (t, vals) => t.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => { if (!(k in vals)) throw new Error('missing ' + k); return vals[k]; });
const sha = t => `'sha256-${createHash('sha256').update(t, 'utf8').digest('base64')}'`;
const font = (family, file, extra = '') => `@font-face{font-family:'${family}';src:url(data:font/woff2;base64,${readFileSync(join(root, 'src/fonts', file)).toString('base64')}) format('woff2');font-display:block;${extra}}`;

const engine = ['sqlite', 'messages', 'lexicon', 'analyze', 'demo', 'worker'].map(f => read(`src/engine/${f}.js`)).join('\n');
const css = [font('Vollkorn', 'vollkorn.woff2', 'font-weight:700 800;'), font('Vollkorn', 'vollkorn-italic.woff2', 'font-weight:500;font-style:italic;'), font('Alegreya Sans', 'alegreya-400.woff2', 'font-weight:400;'), font('Alegreya Sans', 'alegreya-700.woff2', 'font-weight:700;'), read('src/app.css')].join('\n');
// Browsers can't block peer-to-peer connections through page rules, so the page deletes the feature before anything else runs.
const boot = `'use strict';
for (const k of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'RTCDataChannel', 'WebTransport']) { try { delete window[k]; Object.defineProperty(window, k, { value: undefined }); } catch (e) { /* not there */ } }
const TT = window.trustedTypes ? trustedTypes.createPolicy('groupchatter', { createScriptURL: u => { if (!u.startsWith('blob:')) throw new TypeError('no'); return u; } }) : null;
`;
const ui = `(() => {\n${boot}${['dom', 'birds', 'copy', 'charts', 'state', 'pages', 'book', 'main'].map(f => read(`src/ui/${f}.js`)).join('\n')}\n})();`;
for (const [n, t] of [['engine', engine], ['ui', ui]]) if (/<\/script|<!--/i.test(t)) throw new Error(n + ' contains text that would end the script early');

// The real app.
const app = fill(read('src/app.html'), { ATTR: '', HEAD: '', CSS: css, ENGINE: `<script type="text/x-engine" id="engine">${engine}</script>`, UI: ui });
const shellCss = 'html,body,iframe{margin:0;border:0;width:100%;height:100%;display:block;overflow:hidden;background:#bfdde3}';
const shellJs = `'use strict';
(() => {
  // The app runs inside a locked frame: no saved data, no pop-ups, no way to move this page elsewhere.
  const html = document.getElementById('app-source').textContent.replaceAll('<\\\\/script', '</' + 'script');
  const safe = window.trustedTypes ? trustedTypes.createPolicy('groupchatter', { createHTML: t => t }) : null;
  const f = document.createElement('iframe');
  f.setAttribute('sandbox', 'allow-scripts allow-downloads'); f.setAttribute('allow', 'clipboard-write'); f.title = 'GroupChatter';
  f.srcdoc = safe ? safe.createHTML(html) : html;
  document.body.append(f);
})();`;
const rules = (header) => [
  "default-src 'none'", `script-src ${sha(shellJs)} ${sha(ui)}`, `style-src ${sha(shellCss)} ${sha(css)}`, "connect-src 'none'", 'worker-src blob:', 'img-src data: blob:', 'font-src data:', "media-src 'none'", "object-src 'none'",
  "frame-src 'none'", "form-action 'none'", "base-uri 'none'", "require-trusted-types-for 'script'", 'trusted-types groupchatter', ...(header ? ["frame-ancestors 'none'"] : [])].join('; ');
const shell = fill(read('src/shell.html'), { CSP: rules(false), SHELL_CSS: shellCss, SHELL_JS: shellJs, APP: app.replaceAll('</script', '<\\/script') });

// The preview: no importer, no file reading, sample chats only.
const about = 'GroupChatter: a field guide to a sample group chat. Every friend is a bird, with superlatives, moods, who flocks together and all the numbers. Working mock-up with sample data only.';
const preview = fill(read('src/app.html'), { ATTR: ' data-preview', HEAD: `<meta name="claude:search" content="${about}">\n`, CSS: css, ENGINE: `<script>const PD_HOST = {};\n${engine}</script>`, UI: ui });

mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist/groupchatter.html'), shell);
writeFileSync(join(root, 'dist/preview.html'), preview);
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
console.log('groupchatter.html', (shell.length / 1024).toFixed(0) + ' KB', ' preview.html', (preview.length / 1024).toFixed(0) + ' KB');
console.log('fingerprint', createHash('sha256').update(shell).digest('hex'));
