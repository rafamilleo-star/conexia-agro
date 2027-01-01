// Junta o build da prévia num único HTML (para abrir no celular).
import fs from 'node:fs';
import path from 'node:path';
const dir = process.argv[2];
const out = process.argv[3];
let html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
html = html.replace(/<script type="module" crossorigin src="\.\/(assets\/[^"]+\.js)"><\/script>/, (_, f) => {
  const js = fs.readFileSync(path.join(dir, f), 'utf8').replace(/<\/script/g, '<\\/script');
  return '';
}).replace('</body>', () => {
  const f = fs.readdirSync(path.join(dir, 'assets')).find((n) => n.endsWith('.js'));
  const js = fs.readFileSync(path.join(dir, 'assets', f), 'utf8').replace(/<\/script/g, '<\\/script');
  return `<script type="module">${js}</script></body>`;
});
fs.writeFileSync(out, html);
console.log('ok', out, html.length);
