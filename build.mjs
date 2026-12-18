// Packs the map into one self-contained page, dist/index.html, ready to upload.
// Run: node build.mjs
import {readFileSync, writeFileSync, mkdirSync, existsSync, rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {fingerprint} from './tools/bake_ground.mjs';
const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');
// ground.js must match the data it was worked out from; bake it again when any of that changed.
const groundFile = new URL('ground.js', import.meta.url);
if (!existsSync(groundFile) || !read('ground.js').includes(`inputs ${fingerprint()}`)) {
  console.log('ground.js is out of date, baking it again (about 20 s)…');
  execFileSync(process.execPath, [fileURLToPath(new URL('tools/bake_ground.mjs', import.meta.url))], {stdio: 'inherit'});
}
let html = read('index.html');
html = html.replace(/<link href="([^"]+)" rel="stylesheet">/g, (_, f) => `<style>${read(f)}</style>`)
  .replace(/<script src="([^"]+)"><\/script>/g, (_, f) => `<script>${read(f).replaceAll('</script', '<\\/script')}</script>`);
if (/(src|href)="(?!https?:|#|data:)[^"]+\.(js|css)"/.test(html)) throw new Error('Something was not packed');
// dist/ is what goes on the web host: the one page, and an .htaccess for Apache (cPanel) that zips it on the way out
// (3.8 MB becomes about 1.2 MB) and makes browsers check for a new version each visit.
const dist = new URL('dist/', import.meta.url);
mkdirSync(dist, {recursive: true});
rmSync(new URL('khokana3d.html', dist), {force: true}); // the old name
writeFileSync(new URL('index.html', dist), html);
writeFileSync(new URL('.htaccess', dist), read('tools/htaccess'));
for (const f of ['maplibre-gl.LICENSE.txt', 'three.LICENSE.txt']) writeFileSync(new URL(f, dist), read('vendor/' + f)); // their licences ask for this
console.log(`dist/index.html: ${(html.length / 1e6).toFixed(1)} MB. Upload everything in dist/ (with .htaccess) to the site's folder.`);
