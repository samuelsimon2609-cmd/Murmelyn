// Peças 3D: a conta das medidas não roda código, a descrição torta não quebra, e o sólido sai fechado e com o volume certo.
import assert from 'assert'; import fs from 'fs'; import { abrir } from './ambiente.mjs';
const { CA, w, erros } = await abrir(), P = CA.pecas;
assert.equal(P.conta('d/2+4', { d: 80 }), 44); assert.equal(P.conta('-(2+3)*2'), -10); assert.equal(P.conta('max(1, min(5,3))'), 3); assert(Math.abs(P.conta('sin(30)') - .5) < 1e-9);
for (const x of ['alert(1)', 'constructor', 'd', '1/0', '2 3', '(1', '', 'a.b', '__proto__']) assert.throws(() => P.conta(x), undefined, x);
for (const x of ['', '{', '[]', '{"partes":[]}', '{"partes":[null]}', '{"nome":"x"}']) assert.equal(P.ler(x), null, x);
/* o motor de sólidos roda na janela do teste, sem Node, como no navegador */
w.eval(fs.readFileSync(new URL('../js/lib/manifold.min.js', import.meta.url), 'utf8') + ';window.MANIFOLD=MANIFOLD;');
const s = P.ler('{"partes":[{"forma":"caixa","tam":["a",10,10]},{"op":"tirar","forma":"caixa","tam":[4,4,20],"pos":[0,0,-1]}],"parametros":[{"id":"a","valor":10}]}'), r = await P.construir(s), r2 = await P.construir(s, { a: 20 });
assert(Math.abs(r.volume - 840) < .01, r.volume); assert(Math.abs(r2.volume - 1840) < .01); assert.deepEqual([...r2.tam].map(Math.round), [20, 10, 10]);
const arestas = new Map(), q = i => [0, 1, 2].map(k => r.pos[i * 3 + k].toFixed(4)).join(); for (let t = 0; t < r.pos.length / 9; t++) for (let k = 0; k < 3; k++) { const a = q(t * 3 + k), b = q(t * 3 + (k + 1) % 3); arestas.set(a + '|' + b, (arestas.get(a + '|' + b) || 0) + 1); } for (const [e, n] of arestas) { const [a, b] = e.split('|'); assert.equal(arestas.get(b + '|' + a), n, 'malha aberta'); }
const DOIS = new Set(["pote"]); for (const p of P.prontas()) if (!JSON.stringify(p.partes).includes('"texto"')) /* letra precisa de tela de verdade */ for (const lado of ['min', 'valor', 'max']) { const x = await P.construir(p, Object.fromEntries(p.parametros.map(y => [y.id, y[lado] ?? y.valor]))); assert(x.volume > 100 && x.pedacos === (DOIS.has(p.id) ? 2 : 1), `${p.nome} ${lado}: ${x.pedacos} pedaços`); }
await assert.rejects(P.construir(P.ler('{"partes":[{"forma":"cubo"}]}')), /Não conheço/); await assert.rejects(P.construir(P.ler('{"partes":[{"forma":"caixa","tam":[0,1,1]}]}')), /maior que zero/); await assert.rejects(P.construir(P.ler('{"partes":[{"op":"tirar","forma":"esfera","raio":1}]}')), /primeira parte/);
assert.deepEqual(erros, []); console.log('peças ok'); process.exit(0);
