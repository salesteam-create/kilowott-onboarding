// Embeds the built frontend (dist/) into a JS module so the Worker can serve it
// without Cloudflare's separate static-asset upload.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
const root = 'dist';
const out = {};
const walk = (d) => readdirSync(d).forEach((f) => {
  const p = join(d, f);
  if (statSync(p).isDirectory()) return walk(p);
  out['/' + relative(root, p).replaceAll('\\', '/')] = readFileSync(p, 'utf8');
});
walk(root);
writeFileSync('worker/assets.gen.js', `export default ${JSON.stringify(out)};\n`);
console.log('embedded', Object.keys(out));
