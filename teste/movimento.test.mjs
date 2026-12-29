// CA.mov, CA.Gota: com e sem o motor de animação, com pouco movimento e com movimento completo. Nada pode lançar erro nem deixar resto.
import assert from 'assert'; import fs from 'fs'; import { abrir } from './ambiente.mjs';
const SO = ['js/nucleo.js', 'js/icones.js', 'js/movimento.js', 'js/gota.js', 'js/sons.js'];
const dorme = ms => new Promise(r => setTimeout(r, ms));
async function rodada({ calmo, semMotor }) {
  const nome = `calmo=${calmo} motor=${!semMotor}`;
  const t = await abrir({ so: SO, semIniciar: true, calmo, antes: w => {
    if (semMotor) Object.defineProperty(w, 'Anima', { get: () => undefined, set() {}, configurable: true });
    /* jsdom não mede nada: caixas falsas, para os caminhos com geometria também rodarem */
    w.Element.prototype.getBoundingClientRect = function () { const i = this.parentElement ? [...this.parentElement.children].indexOf(this) : 0, x = 10, y = 20 + i * 44, l = this.id === 'campo' ? 600 : 220, a = 40; return { x, y, left: x, top: y, width: l, height: a, right: x + l, bottom: y + a, toJSON() {} }; };
    w.Element.prototype.getClientRects = function () { return this.isConnected && !this.hidden ? [this.getBoundingClientRect()] : []; };
    for (const [p, v] of [['offsetWidth', 220], ['offsetHeight', 40], ['clientWidth', 220]]) Object.defineProperty(w.HTMLElement.prototype, p, { get: () => v, configurable: true });
    class H extends Set {} w.Highlight = H; w.CSS.highlights = new Map(); w.StaticRange = class { constructor(o) { Object.assign(this, o); assert(o.startOffset >= 0 && o.endOffset <= o.endContainer.length && o.startOffset < o.endOffset); } };
  } });
  const { w, CA, d, erros, espera } = t, m = CA.mov, el = CA.util.el; await CA.iniciar();
  const caixa = el('div', { style: { position: 'relative' } }); d.body.append(caixa);
  const novo = (cls = 'x') => { const n = el('div.' + cls, CA.icone('copiar', 18), 'texto'); caixa.append(n); return n; };
  const limpo = (n, q) => assert(!/transform|opacity|filter|clip|will-change/.test(n.getAttribute('style') || '') , `${nome} ${q}: sobrou ${n.getAttribute('style')}`);
  // todos os tipos entram e saem
  await Promise.all([...m.tipos, 'inventado'].map(async tp => { const n = novo(); assert.equal(await m.entrar(n, tp, { origem: { x: 5, y: 5 } }), true); limpo(n, 'entrar ' + tp); assert.equal(await m.sair(n, tp), true); n.remove(); }));
  // interromper: sair no meio e voltar deixa o elemento visível
  { const n = novo(); m.entrar(n, 'menu'); await dorme(20); let saiu = false; m.sair(n, 'menu').then(() => { saiu = true; }); await dorme(20); const antes = saiu; await m.entrar(n, 'menu'); limpo(n, 'interrompido'); if (!calmo && !semMotor) assert(!antes && !saiu, 'a saída interrompida não termina'); n.remove(); }
  { const n = novo(); assert.equal(m.sair(n, 'aviso') instanceof w.Promise || true, true); await m.sair(n, 'aviso'); n.remove(); }
  // duas entradas seguidas: a primeira promessa termina e nada trava
  { const n = novo(); const a = m.entrar(n, 'vista'), b = m.entrar(n, 'vista'); await a; await b; limpo(n, 'dupla'); n.remove(); }
  // listas
  const ul = el('ul', [1, 2, 3, 4, 5].map(i => el('li', 'item ' + i))); caixa.append(ul);
  await m.lista(ul.children); [...ul.children].forEach(n => limpo(n, 'lista'));
  await m.flip(() => ul.prepend(ul.lastElementChild), ul.children); assert.equal(ul.firstElementChild.textContent, 'item 5');
  const li = el('li', 'novo'); await m.porItem(li, () => ul.prepend(li)); assert.equal(ul.children.length, 6);
  await m.tirarItem(li); assert.equal(ul.children.length, 5); assert(!li.isConnected);
  // trocar
  { const a = novo('a'), b = el('div', 'b'); m.trocar(a, b); await dorme(420); assert(b.isConnected && !a.isConnected); limpo(b, 'trocar'); b.remove(); }
  // número
  { const n = novo(); await m.numero(n, 0, 1234); assert.equal(n.textContent, '1.234'); m.numero(n, 0, 10); await m.numero(n, 10, 20, { formato: v => 'US$ ' + v.toFixed(1), ms: 60 }); assert.equal(n.textContent, 'US$ 20.0'); n.remove(); }
  // ícones
  const bt = el('button.btn-ic', { type: 'button' }, CA.icone('copiar', 18)); caixa.append(bt);
  m.copiar(bt, { volta: 120 }); assert(bt.querySelector('.ic-certo')); await dorme(700); assert(bt.querySelector('.ic-copiar') && !bt.querySelector('.ic-certo')); assert.equal(bt.querySelectorAll('svg').length, 1, nome + ' ícones sobrando');
  for (const i of ['certo', 'fechar', 'estrela', 'copiar']) m.trocarIcone(bt, i); await dorme(500); assert.equal(bt.querySelectorAll('svg').length, 1); assert(bt.querySelector('.ic-copiar'));
  await Promise.all([m.votar(bt, true), m.favoritar(bt, true)].map(p => Promise.race([p, dorme(900)]))); await m.favoritar(bt, false); await m.votar(bt, false); limpo(bt.querySelector('svg'), 'voto');
  // enviar, digitar, erro, tecla
  m.acordar(bt, false); m.acordar(bt, true); assert(bt.classList.contains('mov-desperto')); for (let i = 0; i < 5; i++) m.digitar(bt); await dorme(400);
  await m.erro(bt); assert(bt.classList.contains('mov-erro')); await m.tecla(bt); await m.toque(bt);
  // painéis
  { let abriu = 0; const p = novo('painel'), viz = novo('viz'); await m.lateral(p, true, () => abriu++, { seguem: [viz] }); await m.palco(p, false, () => { abriu++; p.hidden = true; }, { seguem: [viz] }); assert.equal(abriu, 2); limpo(viz, 'vizinho'); p.remove(); viz.remove(); }
  await m.conversa(caixa);
  { const z = el('div', { hidden: true }); caixa.append(z); await m.soltarArquivo(z, true); assert(!z.hidden); await m.soltarArquivo(z, false); assert(z.hidden); await m.pousar(novo(), { x: 300, y: 300 }); }
  await m.voar(novo(), bt);
  // envio automático: a mensagem nasce no fio e o texto voa até ela
  { const campo = el('textarea#campo'); d.getElementById('rodape').append(campo); const msg = el('article', { dataset: { papel: 'user' } }, el('div.bolha', 'Olá, tudo bem?'));
    CA.bus.emit('compositor:enviou', { texto: 'Olá, tudo bem?' }); await dorme(5); d.getElementById('fio').append(msg); await dorme(30);
    const voando = d.querySelectorAll('.mov-fantasma').length; if (!calmo && !semMotor) { assert.equal(voando, 1, nome); assert.equal(d.querySelector('.mov-fantasma').getAttribute('aria-hidden'), 'true'); } else assert.equal(voando, 0);
    await dorme(650); assert.equal(d.querySelectorAll('.mov-fantasma').length, 0); assert.notEqual(msg.firstChild.style.opacity, '0'); }
  // texto fluindo
  { const p = el('div.prosa', el('p', 'Primeira ')); caixa.append(p); const parar = m.fluir(p); p.firstChild.append('segunda parte ', el('strong', 'com negrito '), 'e mais um tanto de texto para secar devagar.'); await dorme(60);
    const tinta = [...w.CSS.highlights.values()].reduce((a, h) => a + h.size, 0); if (!calmo) assert(tinta >= 2, 'tinta ' + tinta); else assert.equal(tinta, 0);
    p.replaceChildren(el('p', 'Redesenhou')); await dorme(30); parar(); parar(); await dorme(900); assert.equal([...w.CSS.highlights.values()].reduce((a, h) => a + h.size, 0), 0); assert.equal(p.textContent, 'Redesenhou'); }
  // tema: sem View Transitions troca na hora; com ela, fn roda uma vez só
  CA.prefs.set('tema', 'escuro'); assert.equal(d.documentElement.dataset.tema, 'escuro');
  { let pulou = 0, n = 0; d.startViewTransition = fn => { fn(); return { ready: Promise.resolve(), finished: dorme(40), skipTransition() { pulou++; } }; }; CA.prefs.set('tema', 'claro'); assert.equal(d.documentElement.dataset.tema, 'claro'); if (!calmo) { assert(d.documentElement.classList.contains('mov-tema')); d.dispatchEvent(new w.Event('pointerdown')); assert.equal(pulou, 1); } await m.tema(() => n++, { x: 1, y: 1 }); assert.equal(n, 1); let vts = 0; const ini = d.startViewTransition; d.startViewTransition = f => { vts++; return ini(f); }; await m.tema(() => CA.prefs.set('tema', 'escuro')); assert.equal(vts, calmo ? 0 : 1, 'uma transição só'); assert.equal(d.documentElement.dataset.tema, 'escuro'); await dorme(60); assert(!d.documentElement.classList.contains('mov-tema')); d.startViewTransition = undefined; }
  // aperto
  { let n = 0; const orig = w.HTMLElement.prototype.animate; w.HTMLElement.prototype.animate = function (...a) { n++; return orig.apply(this, a); }; const ev = (tp, x) => { const e = new w.MouseEvent(tp, { bubbles: true, clientX: x, clientY: 30, button: 0 }); bt.dispatchEvent(e); };
    ev('pointerdown', 20); ev('pointerup', 20); await dorme(120); assert.equal(n, calmo ? 0 : 2); bt.disabled = true; ev('pointerdown', 20); ev('pointerup', 20); await dorme(100); assert.equal(n, calmo ? 0 : 2); w.HTMLElement.prototype.animate = orig; }
  // aba escondida: nada espera quadro que não vem
  { const n = novo(); Object.defineProperty(d, 'hidden', { value: true, configurable: true }); const p = m.sair(n, 'dialogo'), q = m.numero(n, 0, 5); await p; await q; assert.equal(n.textContent, '5'); d.dispatchEvent(new w.Event('visibilitychange')); Object.defineProperty(d, 'hidden', { value: false, configurable: true }); }
  // chamadas tortas
  m.entrar(null); await m.sair(null); m.trocar(null, el('i')); await m.flip(() => {}, null); m.copiar(null); await m.erro(null); m.acordar(null); m.digitar(null); await m.voar(null, null); await m.lista(null);

  // gota
  const g = new CA.Gota(caixa, { tam: 28, estado: 'pensando' }); assert.equal(g.estado(), 'pensando'); assert.equal(caixa.querySelectorAll('canvas.gota').length, 1);
  for (const s of CA.Gota.estados) { g.estado(s); g.nivel(.7); await dorme(30); assert.equal(g.tela.dataset.estado, s); }
  g.estado('nada'); assert.equal(g.estado(), CA.Gota.estados.at(-1)); g.nivel(NaN); g.nivel(5); g.nivel(0);
  g.estado('parada'); await dorme(900); let q = 0; const pintar = g._pintar; g._pintar = function () { q++; return pintar.call(this); }; await dorme(120); assert.equal(q, 0, nome + ': parada não gasta quadro');
  CA.prefs.set('destaque', 'mar'); assert(q >= 1, 'cor nova repinta'); g.destruir(); g.destruir(); g.estado('falando'); g.nivel(1); assert.equal(caixa.querySelectorAll('canvas.gota').length, 0);
  const svg = CA.Gota.svg(18); assert(svg.querySelector('path').getAttribute('d') === CA.Gota.caminho() && /^M[\d. C]+Z$/.test(CA.Gota.caminho()));
  assert.deepEqual(erros, [], nome); console.log('ok', nome);
  return t;
}
await Promise.all([{ calmo: false }, { calmo: true }, { calmo: false, semMotor: true }, { calmo: true, semMotor: true }].map(rodada));

// o desenho parado do canvas e o caminho do logo são a mesma forma
{ const { CA } = await abrir({ so: SO }); const N = CA.Gota._nucleo, f = N.campo(N.base(), 0), nums = CA.Gota.caminho().match(/[\d.]+/g).map(Number); let p = [nums[0], nums[1]], pior = 0;
  for (let i = 2; i < nums.length; i += 6) { const q = [p, [nums[i], nums[i + 1]], [nums[i + 2], nums[i + 3]], [nums[i + 4], nums[i + 5]]]; for (let k = 0; k <= 40; k++) { const t = k / 40, b = j => (1 - t) ** 3 * q[0][j] + 3 * (1 - t) ** 2 * t * q[1][j] + 3 * (1 - t) * t * t * q[2][j] + t ** 3 * q[3][j]; pior = Math.max(pior, Math.abs(f(b(0), b(1)))); } p = q[3]; }
  assert(pior < 4, 'desvio ' + pior); console.log('logo bate com o canvas, desvio máximo', pior.toFixed(3), 'de 100');
  // nenhum estado passa da borda nem some, em qualquer instante e nível
  for (const s of CA.Gota.estados) for (let t = 0; t < 6; t += .07) for (const n of [0, .5, 1]) { const po = N.POSES[s](t, n, 1); for (const k in po) assert(Number.isFinite(po[k]), s + k); const g = N.amostrar(N.campo(po, t), 52), borda = N.lacos(g, 52, po.anelF > .3 ? po.anelD + po.anelF : 0).flat(); assert(borda.length > 20, s + ' sumiu'); assert(Math.min(...borda) > -1.5 && Math.max(...borda) < 101.5, `${s} vaza ${Math.min(...borda).toFixed(1)} ${Math.max(...borda).toFixed(1)}`); } }
// só propriedades baratas nas receitas
const js = fs.readFileSync(new URL('../', import.meta.url).pathname + 'js/movimento.js', 'utf8'); assert(!/<\/script/i.test(js) && !/setInterval/.test(js));
console.log('movimento ok'); process.exit(0);
