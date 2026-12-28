// Confere o contraste de cada par texto/fundo de css/tokens.css, nos 2 temas e 4 destaques. Uso: node contraste.test.mjs [--tudo]
import fs from 'fs';
const css = fs.readFileSync(new URL('../', import.meta.url).pathname + 'css/tokens.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const regras = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({ sel: m[1].trim(), v: Object.fromEntries([...m[2].matchAll(/--([\w-]+)\s*:\s*(#[0-9a-f]{6})\b/gi)].map(x => [x[1], x[2]])) })).filter(r => Object.keys(r.v).length);
const casa = (sel, tema, dest) => sel.split(',').some(s => { s = s.trim(); if (!/^(:root|\[data-)/.test(s)) return false; const t = /data-tema="(\w+)"/.exec(s), d = /data-destaque="(\w+)"/.exec(s); return (!t || t[1] === tema) && (!d || d[1] === dest); });
const peso = s => Math.max(...s.split(',').map(x => (x.match(/:root|\[/g) || []).length));
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const razao = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const PAPEIS = ['fundo', 'lateral', 'sup', 'sup-2', 'sup-3', 'codigo-fundo', 'campo'];
const pares = [];
for (const f of PAPEIS) { for (const t of ['tinta', 'tinta-2']) pares.push([t, f, 4.5]); pares.push(['tinta-3', f, 4.5], ['acento', f, f === 'sup-3' ? 3 : 4.5], ['acento-forte', f, 4.5], ['linha-campo', f, f === 'sup-3' ? 2.4 : 3]); for (const e of ['ok', 'alerta', 'perigo']) if (f !== 'sup-3') pares.push([e, f, 4.5]); }
for (const t of ['tinta', 'tinta-2', 'acento-forte']) pares.push([t, 'acento-suave', 4.5]);
pares.push(['acento', 'acento-suave', 4.5], ['tinta', 'selecao', 4.5], ['sobre-acento', 'acento', 4.5], ['sobre-acento', 'acento-forte', 4.5], ['sobre-perigo', 'perigo', 4.5], ['sobre-perigo', 'perigo-forte', 4.5], ['tinta-inv', 'sup-inv', 4.5]);
for (const e of ['ok', 'alerta', 'perigo']) pares.push([e, e + '-suave', 4.5], ['tinta', e + '-suave', 4.5]);
let ruins = 0, n = 0, menor = 99;
for (const tema of ['claro', 'escuro']) for (const dest of ['mata', 'barro', 'erva', 'vinho', 'mar']) {
  const v = {}; regras.map((r, i) => ({ r, i })).filter(({ r }) => casa(r.sel, tema, dest)).sort((a, b) => peso(a.r.sel) - peso(b.r.sel) || a.i - b.i).forEach(({ r }) => Object.assign(v, r.v));
  for (const [a, b, min] of pares) { if (!v[a] || !v[b]) { console.log('sem token', tema, a, b); ruins++; continue; } const x = razao(v[a], v[b]); n++; if (min === 4.5) menor = Math.min(menor, x); if (x < min) { ruins++; console.log('RUIM', tema, dest, `${a} ${v[a]} sobre ${b} ${v[b]}: ${x.toFixed(2)} (pede ${min})`); } else if (process.argv.includes('--tudo')) console.log(tema, dest, a, b, x.toFixed(2)); }
}
console.log(ruins ? `${ruins} pares ruins de ${n}` : `ok: ${n} pares, menor texto ${menor.toFixed(2)}`); process.exit(ruins ? 1 : 0);
