// Junta idiomas/<id>.json em app/js/idiomas/<id>.js. Uso: node idiomas/gerar.mjs [pasta do app]
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const D = path.dirname(fileURLToPath(import.meta.url)), APP = process.argv[2] || (fs.existsSync(path.join(D, '../app/js')) ? path.join(D, '../app') : path.join(D, '..'));
const en = JSON.parse(fs.readFileSync(D + '/en.json', 'utf8')); let ruim = 0; const marcas = s => (s.match(/\{\d\}/g) || []).sort().join();
for (const f of fs.readdirSync(D).filter(f => /^[a-z]{2,3}\.json$/.test(f)).sort()) {
  const id = f.slice(0, -5), d = JSON.parse(fs.readFileSync(path.join(D, f), 'utf8')), fora = {};
  for (const [k, v] of Object.entries(d)) { if (!(k in en)) continue; if (typeof v !== 'string' || marcas(v) !== marcas(k)) { console.log('marca trocada', id, JSON.stringify(k).slice(0, 90)); ruim++; continue; } fora[k] = v; }
  const linhas = Object.keys(fora).map(k => JSON.stringify(k) + ':' + JSON.stringify(fora[k])).join(',\n');
  fs.writeFileSync(path.join(APP, 'js/idiomas', id + '.js'), `/* Murmelyn em ${id}. Feito por idiomas/gerar.mjs a partir de idiomas/${f}: corrija lá. */\nCA.idioma.dicionario('${id}',{\n${linhas}\n});\n`);
  console.log(id, Object.keys(fora).length, 'de', Object.keys(en).length);
}
process.exit(ruim ? 1 : 0);
