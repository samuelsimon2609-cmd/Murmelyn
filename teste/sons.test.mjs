// Calcula cada som fora do navegador, com a mesma função do app, e mede pico, volume e duração.
import assert from 'assert'; import fs from 'fs'; import { createRequire } from 'module'; import { abrir } from './ambiente.mjs';
const tocados = []; let agora = 0;
const par = v => ({ value: v, cancelScheduledValues() {}, setTargetAtTime(x) { this.value = x; } });
class AC { constructor() { this.state = 'suspended'; this.sampleRate = 48000; this.currentTime = 0; this.destination = {}; AC.n = (AC.n || 0) + 1; }
  createGain() { return { gain: par(1), connect() {}, disconnect() {} }; } createDynamicsCompressor() { return { threshold: par(0), knee: par(0), ratio: par(0), attack: par(0), release: par(0), connect() {} }; }
  createBuffer(c, n) { const d = new Float32Array(n); return { length: n, getChannelData: () => d }; }
  createBufferSource() { const s = { playbackRate: par(1), connect() {}, disconnect() {}, start() { if (s.buffer.length > 1) { tocados.push(s); setTimeout(() => s.onended && s.onended(), 5); } } }; return s; }
  addEventListener() {} async resume() { this.state = 'running'; } async suspend() { this.state = 'suspended'; } }
const { w, CA, erros, d, espera } = await abrir({ so: ['js/nucleo.js', 'js/icones.js', 'js/sons.js'], antes: x => { x.AudioContext = AC; } });
const S = CA.sons, dbf = v => 20 * Math.log10(v || 1e-9), linhas = [];
for (const nome of S.nomes) for (const taxa of [44100, 48000]) {
  const y = S.amostras(nome, taxa, 1), r = S.receitas[nome]; let p = 0, e = 0, salto = 0, dc = 0; y.forEach((v, i) => { assert(Number.isFinite(v)); p = Math.max(p, Math.abs(v)); e += v * v; dc += v; if (i) salto = Math.max(salto, Math.abs(v - y[i - 1])); });
  const ms = y.length / taxa * 1000; let t60 = y.length; while (t60 && Math.abs(y[t60 - 1]) < p * .001) t60--;
  assert(Math.abs(dbf(p) - r.pico) < .3, nome + ' pico ' + dbf(p)); assert(dbf(p) <= -13.9); assert(ms < 950, nome + ' longo ' + ms); assert(Math.abs(y[0]) < 1e-3 && Math.abs(y.at(-1)) < 1e-3, nome + ' estala'); assert(Math.abs(dc / y.length) < 2e-3);
  if (taxa === 48000) linhas.push([nome.padEnd(10), 'pico', dbf(p).toFixed(1), 'rms', dbf(Math.sqrt(e / y.length)).toFixed(1), 'ms', ms.toFixed(0), 'audível', (t60 / taxa * 1000).toFixed(0), 'salto', (salto / p).toFixed(2)].join(' '));
}
assert.notDeepEqual([...S.amostras('chegou', 48000, 1)].slice(0, 400), [...S.amostras('chegou', 48000, 2)].slice(0, 400));
assert.equal(S.ganhoDe(0), 0); assert(Math.abs(dbf(S.ganhoDe(50)) + 12) < .1); assert.equal(S.ganhoDe(100), 1);
assert.equal(AC.n || 0, 0, 'sem gesto, sem contexto'); assert.equal(await S.destravar(), true);
assert.equal(S.tocar('nada'), false); for (const n of ['clique', 'tecla', 'abrir', 'fechar', 'enviar', 'ok', 'copiar']) assert.equal(S.tocar(n), false, n + ' não faz som'); assert.equal(S.tocar('ligar'), true); assert.equal(S.tocar('ligar'), false, 'folga'); await espera(20); assert.equal(tocados.length, 1);
S.abaixar(true); assert.equal(S.tocar('ouvir'), true); S.abaixar(false); await espera(20);
CA.prefs.set('sons', false); assert.equal(S.tocar('chegou'), false); CA.prefs.set('sons', true); CA.prefs.set('volumeSons', 0); assert.equal(S.tocar('erro'), false); CA.prefs.set('volumeSons', 50);
const b = d.createElement('button'); b.dataset.som = 'desligar'; d.body.append(b); const n = tocados.length; b.click(); assert.equal(tocados.length, n + 1); assert.equal(AC.n, 1); assert.equal(S.ctx(), S.ctx());
assert.equal(S.vibrar('enviar'), false);
assert.deepEqual(erros, []); console.log(linhas.join('\n')); console.log('sons ok');
// sem Web Audio
{ const { CA } = await abrir({ so: ['js/nucleo.js', 'js/sons.js'] }); assert.equal(CA.sons.tocar('ok'), false); assert.equal(CA.sons.ctx(), null); assert.equal(await CA.sons.destravar(), false); }
if (process.argv[2]) { // node sons.test.mjs sons.png -> desenha as ondas para conferir a forma
  const { createCanvas } = createRequire(new URL('../', import.meta.url).pathname + 'package.json')('@napi-rs/canvas'); const c = createCanvas(1200, S.nomes.length * 60), x = c.getContext('2d'); x.fillStyle = '#faf8f4'; x.fillRect(0, 0, 1200, c.height); x.fillStyle = '#b4532f';
  S.nomes.forEach((n, j) => { const y = S.amostras(n, 48000, 1); x.fillText(n, 6, j * 60 + 12); for (let px = 0; px < 1100; px++) { const a = px * 48; let m = 0; for (let i = a; i < a + 48 && i < y.length; i++) m = Math.max(m, Math.abs(y[i])); x.fillRect(90 + px, j * 60 + 30 - m * 140, 1, Math.max(.5, m * 280)); } }); fs.writeFileSync(process.argv[2], c.toBuffer('image/png')); }
process.exit(0);
