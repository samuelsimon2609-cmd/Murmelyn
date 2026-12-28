// Página do repositório: cada âncora, arquivo e imagem citados nos .md existe, e não sobrou endereço de mentira. Sem rede.
import assert from 'assert'; import fs from 'fs'; import path from 'path';
const RAIZ = new URL('../', import.meta.url).pathname.slice(0, -1); if (!fs.existsSync(RAIZ + '/README.md')) { console.log('sem README aqui, nada a conferir'); process.exit(0); }
const mds = []; (function anda(p) { for (const n of fs.readdirSync(p, { withFileTypes: true })) { if (/^(node_modules|\.git|saida|lib)$/.test(n.name)) continue; const q = path.join(p, n.name); if (n.isDirectory()) anda(q); else if (n.name.endsWith('.md')) mds.push(q); } })(RAIZ);
const limpo = t => t.replace(/<!--[\s\S]*?-->/g, '').replace(/```[\s\S]*?```/g, ''), slug = t => t.replace(/<[^>]+>|[`*]/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim().toLowerCase().replace(/[^\p{L}\p{N}\p{M} _-]/gu, '').replace(/ /g, '-');
const ancoras = f => { const vistos = {}, s = new Set(), t = limpo(fs.readFileSync(f, 'utf8')); for (const m of t.matchAll(/^#{1,6} +(.+)$|<h[1-6][^>]*>(.*?)<\/h[1-6]>/gm)) { const b = slug(m[1] ?? m[2]), n = vistos[b] = (vistos[b] ?? -1) + 1; s.add(n ? `${b}-${n}` : b); } return s; };
const ruins = []; let conta = 0, imagens = 0;
for (const f of mds) { const t = limpo(fs.readFileSync(f, 'utf8')), alvos = [...t.matchAll(/\]\(([^)\s]+)\)|(?:href|src|srcset)="([^"]+)"/g)].map(m => m[1] ?? m[2]);
  for (const a of alvos) { if (/^(https?:|mailto:)/.test(a)) { if (/SEU-SITE|localhost|exemplo\.com/.test(a)) ruins.push([f, a]); continue; } conta++;
    const [arq, anc] = a.split('#'), alvo = arq ? path.resolve(path.dirname(f), decodeURIComponent(arq)) : f; if (!fs.existsSync(alvo)) { ruins.push([f, a]); continue; }
    if (/\.png$/.test(alvo)) { imagens++; const b = fs.readFileSync(alvo); if (b.readUInt32BE(12) !== 0x49484452 || b.readUInt32BE(16) < 400) ruins.push([f, a + ' (imagem estragada)']); }
    if (anc && alvo.endsWith('.md') && !ancoras(alvo).has(decodeURIComponent(anc))) ruins.push([f, a]); } }
assert.deepEqual(ruins.map(([f, a]) => path.relative(RAIZ, f) + ' -> ' + a), []);
const v = JSON.parse(fs.readFileSync(RAIZ + '/package.json', 'utf8')).version; assert(fs.readFileSync(RAIZ + '/js/nucleo.js', 'utf8').includes(`'${v}'`), 'versão do app diferente da do pacote'); for (const n of ['README.md', 'README.en.md']) assert(fs.readFileSync(`${RAIZ}/${n}`, 'utf8').includes(`-${v}-`), n + ' com versão antiga no selo'); assert.match(fs.readFileSync(RAIZ + '/CHANGELOG.md', 'utf8'), new RegExp('## ' + v.replace(/\./g, '\\.')));
const [pt, en] = ['README.md', 'README.en.md'].map(n => limpo(fs.readFileSync(`${RAIZ}/${n}`, 'utf8')).match(/^#{2,3} /gm).length); assert.equal(pt, en, 'os dois READMEs têm seções diferentes');
console.log(`ok: ${mds.length} páginas, ${conta} ligações internas, ${imagens} imagens`);
