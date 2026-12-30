// Estúdios: exemplos prontos, conserto do que a IA manda e pedido que vale só para o elemento marcado. Uso: node teste/estudios.test.mjs
import assert from 'assert'; import fs from 'fs'; import { abrir } from './ambiente.mjs';
const { CA, w, d, erros, espera } = await abrir({}), X = CA.cinema, C = CA.movielyn;
let ok = 0, mau = 0; const caso = async (n, f) => { try { await f(); ok++; console.log('ok   ', n); } catch (e) { mau++; console.log('FALHA', n, '\n', e.stack); } };
const ESTUDIOS = ['movielyn', 'songlyn', 'podlyn', 'worldlyn', 'screenlyn', 'flowlyn'];
await caso('os seis abrem a casa', async () => {
  for (const id of ESTUDIOS) { CA.casca.mostrarVista(id); await espera(() => d.querySelector('.std-abre')); assert.ok(d.querySelector('.std-hero h1').textContent, id); }
});
await caso('Movielyn: exemplos inteiros, com início em ordem e legenda que cabe no vídeo', () => {
  const l = C.prontos(); assert.equal(l.length, 4);
  for (const v of l) { const c = X.certo(v), t = X.inicios(c), fim = X.duracao(c); assert.ok(fim > 3 && fim < 60, v.titulo); assert.ok(t.every((x, i) => !i || x > t[i - 1])); assert.deepEqual(JSON.parse(JSON.stringify(X.certo(c))), JSON.parse(JSON.stringify(c)), 'certo muda o que já estava certo: ' + v.titulo); }
  assert.match(X.srt(l[1]), /^1\n00:00:00,\d{3} --> 00:00:0\d,\d{3}\n/);
});
await caso('Movielyn: resposta sem cenas é recusada com motivo, e a torta vira um vídeo válido', () => {
  for (const x of [null, 7, 'oi', {}, { cenas: 'x' }]) assert.throws(() => X.certo(x), /faltou/);
  for (const x of [{ cenas: [null, { dur: 'muito', itens: [{ tipo: 'nada' }, { tipo: 'texto', t: 9, x: NaN }] }], cores: 3 }]) { const v = X.certo(x); assert.ok(v.cenas.length >= 1); assert.ok(Number.isFinite(X.duracao(v))); }
});
await caso('Worldlyn: o mapa.js funciona sozinho, com o mesmo chão do app, e segura quem anda nas paredes', () => {
  const m = CA.estudios.get('worldlyn').prontos()[0], alvo = {}; new Function('globalThis', CA.mapas.script(m, 'ilha'))(alvo);
  const TR = new Function(fs.readFileSync(new URL('../js/lib/tres.min.js', import.meta.url), 'utf8') + ';return TRES;')(), mapa = alvo.Mapas.ilha.criar(TR), aqui = CA.worldlyn.relevo(m);
  for (const [x, z] of [[0, 0], [31, -12], [-60, 44]]) assert.equal(mapa.altura(x, z), aqui.alto(x, z));
  const c = mapa.colisoes[0], p = mapa.livre(c.x + .1, c.z); assert.ok(Math.hypot(p.x - c.x, p.z - c.z) >= c.raio); assert.equal(mapa.segredos.length, 4); assert.ok(mapa.inicio.y > mapa.agua); mapa.passo(1, .016, { x: 0, y: 5, z: 0 });
});
await caso('a IA de cada estúdio: escolha própria, volta ao modelo da conversa sem chave, e folga para o raciocínio', () => {
  CA.chaves.set('deepseek', 'sk-' + '0'.repeat(32)); const conversa = CA.motor.modelo().modelo;
  CA.prefs.set('estudiosIA', { songlyn: { m: { provId: 'deepseek', modelo: 'deepseek-v4-pro' }, raciocinio: 'high', busca: true } });
  const s = CA.iaDe.de('songlyn'), p = CA.iaDe.params('songlyn', { maxTokens: 12000 }); assert.equal(s.modelo, 'deepseek-v4-pro'); assert.equal(p.raciocinio, 'high'); assert.equal(p.maxTokens, 44000); assert.equal(p.busca, false, 'este modelo não busca');
  assert.equal(CA.iaDe.params('podlyn', { maxTokens: 12000 }).maxTokens, 12000); assert.equal(CA.iaDe.de('podlyn').propria, false); assert.equal(CA.motor.modelo().modelo, conversa);
  CA.chaves.tirar('deepseek'); assert.equal(CA.iaDe.de('songlyn').propria, false); CA.prefs.tirar('estudiosIA');
});
await caso('o fundo da tela inicial segue o modo', async () => {
  for (const m of ['codlyn', 'buildlyn', 'conversa']) { await CA.modos.trocar(m); assert.equal(CA.fundo.atual, m); assert.equal(d.querySelector('.fundo-vivo').dataset.forma, m); }
});
await caso('nenhum erro na página', () => assert.deepEqual(erros, []));
console.log(`${ok} de ${ok + mau}`); process.exit(mau ? 1 : 0);
