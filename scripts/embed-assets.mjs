// Embeds the built frontend (dist/) into a JS module so the server can serve it
// without a separate static-asset upload. Binary files are stored as base64.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
const root = 'dist';
const TEXT = /\.(html|js|css|svg|json|txt|map)$/;
const out = {};
const walk = (d) => readdirSync(d).forEach((f) => {
  const p = join(d, f);
  if (statSync(p).isDirectory()) return walk(p);
  const key = '/' + relative(root, p).replaceAll('\\', '/');
  out[key] = TEXT.test(p) ? readFileSync(p, 'utf8') : { b64: readFileSync(p).toString('base64') };
});
walk(root);
writeFileSync('worker/assets.gen.js', `export default ${JSON.stringify(out)};\n`);
console.log('embedded', Object.keys(out));
