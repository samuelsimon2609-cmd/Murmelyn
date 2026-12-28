// Motor de animação próprio (js/anima.js): começo, meio, fim, sequência, interrupção e limpeza. Sem rede.
import assert from 'assert'; import { abrir } from './ambiente.mjs';
const { w, d, erros } = await abrir({ so: ['js/nucleo.js'], semIniciar: true }), A = w.Anima, z = ms => new Promise(r => setTimeout(r, ms)), novo = () => { const n = d.createElement('div'); d.body.append(n); return n; };
let n = novo(), fim = 0, passos = []; const perto = (a, b, e = .02) => assert(Math.abs(a - b) < e, `${a} longe de ${b}`);
// vai do começo ao fim e limpa
await new Promise(ok => { A.fromTo(n, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: .12, ease: 'none', clearProps: 'transform,opacity', onUpdate: () => passos.push(+n.style.opacity), onComplete: () => { fim++; ok(); } }); assert.equal(n.style.opacity, '0'); assert.match(n.style.transform, /20px/); });
assert.equal(fim, 1); assert(passos.length > 2 && passos.some(v => v > .2 && v < .8)); assert(!n.getAttribute('style')); assert.equal(A.vivos, 0);
// curvas conhecidas, no meio do caminho
for (const [e, meio] of [['none', .5], ['power2.in', .125], ['power3.out', 1 - .5 ** 4], ['power2.inOut', .5], [t => t * t, .25]]) { const o = { v: 0 }, t = A.to(o, { v: 1, duration: 1, ease: e }); t.progress(.5); perto(o.v, meio); t.progress(1); assert.equal(o.v, 1); }
{ const o = { v: 0 }, t = A.to(o, { v: 1, duration: 1, ease: 'back.out(1.5)' }); t.progress(.7); assert(o.v > 1, 'a mola passa do ponto'); t.progress(1); assert.equal(o.v, 1); }
// textos com números: recorte, círculo e desfoque
{ const t = A.fromTo(n, { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1, ease: 'none' }); t.progress(.25); assert.equal(n.style.clipPath, 'inset(0% 75% 0% 0%)'); t.progress(1); assert.match(n.style.clipPath, /^inset\(0%/); const v = A.to(n, { clipPath: 'inset(0% 40% 0% 0%)', duration: 1, ease: 'none' }); v.progress(.5); assert.equal(n.style.clipPath, 'inset(0% 20% 0% 0%)'); v.kill(); A.set(n, { clearProps: 'clipPath' });
  const c = A.fromTo(n, { clipPath: 'circle(10px at 5px 7px)' }, { clipPath: 'circle(110px at 5px 7px)', duration: 1, ease: 'none' }); c.progress(.5); assert.equal(n.style.clipPath, 'circle(60px at 5px 7px)'); c.kill(); A.set(n, { clearProps: 'clipPath' }); }
// segue de onde o dedo largou
n.style.transform = 'translateX(80px)'; { const t = A.to(n, { x: 0, y: 0, opacity: 1, duration: 1, ease: 'none', clearProps: 'transform,opacity' }); t.progress(.5); assert.match(n.style.transform, /40px/); t.progress(1); assert(!n.style.transform); }
// medidas juntas: mexer em uma não apaga a outra
A.set(n, { x: 10, scale: .5, rotation: 30 }); { const t = A.to(n, { x: 20, duration: 1 }); t.progress(1); assert.match(n.style.transform, /20px.*rotate\(30deg\).*scale\(0.5\)/); A.set(n, { clearProps: 'transform' }); }
// interromper: avisa uma vez, não termina; e quem chega assume
{ let i = 0, f = 0; const a = A.to(n, { y: 50, duration: .3, onInterrupt: () => i++, onComplete: () => f++ }); await z(40); A.to(n, { y: 0, duration: .05, overwrite: true }); await z(120); a.kill(); assert.equal(i, 1); assert.equal(f, 0); assert.equal(A.vivos, 0); A.set(n, { clearProps: 'transform' }); }
{ const a = A.to(n, { opacity: .2, duration: 9 }); A.killTweensOf(n); assert.equal(A.vivos, 0); a.kill(); A.set(n, { clearProps: 'opacity' }); }
// em fila
{ const l = [novo(), novo(), novo()], t = A.fromTo(l, { opacity: 0 }, { opacity: 1, duration: 1, stagger: .5, ease: 'none' }); t.progress(.5); perto(+l[0].style.opacity, 1); perto(+l[1].style.opacity, .5); perto(+l[2].style.opacity, 0); t.progress(1); assert(l.every(e => e.style.opacity === '1')); }
// sequência com nomes e ajustes comuns
{ const a = novo(), b = novo(); let ok = 0; const t = A.timeline({ defaults: { duration: 1, ease: 'none' }, onComplete: () => ok++ }); t.addLabel('meio', .5).fromTo(a, { x: 0 }, { x: 100 }, 0).fromTo(b, { opacity: 0 }, { opacity: 1 }, 'meio+=.5'); assert.equal(b.style.opacity, '0'); assert.equal(t.total, 2); t.progress(.25); assert.match(a.style.transform, /50px/); t.progress(.75); perto(+b.style.opacity, .5); t.progress(1); assert.equal(ok, 1); assert.equal(A.vivos, 0);
  const s = A.timeline(); s.to(a, { x: 0, duration: .1 }).to(a, { x: 30, duration: .1 }); s.progress(1); assert.match(a.style.transform, /30px/); const k = A.timeline({ onComplete: () => ok++ }); k.to(a, { x: 5, duration: 5 }); k.kill(); await z(40); assert.equal(ok, 1); }
// valor que muda a toda hora
{ const q = A.quickTo(n, 'y', { duration: .05, ease: 'none' }); q(-5); q(-9); await z(120); assert.match(n.style.transform, /-9px/); q(0); await z(120); assert.equal(n.style.transform, 'none'); assert.equal(A.vivos, 0); }
// alvo vazio não quebra
A.to(null, { x: 1 }); A.set([], { x: 1 }); A.killTweensOf(null); await z(30); assert.deepEqual(erros, []); console.log('anima ok'); process.exit(0);
