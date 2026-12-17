// Packs the map into one self-contained file: dist/khokana3d.html.
// Run: node build.mjs
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');
let html = read('index.html');
html = html.replace(/<link href="([^"]+)" rel="stylesheet">/g, (_, f) => `<style>${read(f)}</style>`)
  .replace(/<script src="([^"]+)"><\/script>/g, (_, f) => `<script>${read(f).replaceAll('</script', '<\\/script')}</script>`);
if (/(src|href)="(?!https?:|#|data:)[^"]+\.(js|css)"/.test(html)) throw new Error('Something was not packed');
for (const dir of ['dist/']) {
  mkdirSync(new URL(dir, import.meta.url), {recursive: true});
  writeFileSync(new URL(dir + 'khokana3d.html', import.meta.url), html);
}
console.log(`khokana3d.html: ${(html.length / 1e6).toFixed(1)} MB`);
