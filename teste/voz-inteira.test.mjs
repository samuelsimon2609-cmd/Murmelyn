// A conversa por voz com audio.js e fala.js de verdade; só o navegador é de mentira (microfone, reconhecimento e voz). Uso: node teste/voz-inteira.test.mjs
import { abrir } from './ambiente.mjs'; import assert from 'assert';
let ok = 0, mau = 0; const teste = async (n, f) => { try { await f(); ok++; console.log('  ok  ' + n); } catch (e) { mau++; console.log('FALHA ' + n + '\n      ' + (e.stack || e).split('\n').slice(0, 5).join('\n      ')); } };
class No { constructor(c) { this.context = c; this.gain = { value: 1, setTargetAtTime(v) { this.value = v; } }; } connect(x) { return x; } disconnect() {} }
class Ctx {
  constructor() { this.sampleRate = 48000; this.state = 'running'; this.t0 = performance.now(); this.destination = new No(this); this.audioWorklet = { async addModule() {} }; Ctx.ult = this; }
  get currentTime() { return (performance.now() - this.t0) / 1000; } addEventListener() {} async resume() {} async close() {} createGain() { return new No(this); }
  createAnalyser() { const a = new No(this); a.fftSize = 1024; a.getFloatTimeDomainData = b => b.fill(.05); return a; } createMediaStreamSource() { return new No(this); }
  createBuffer(c, n, sr) { const f = new Float32Array(n); return { length: n, sampleRate: sr, duration: n / sr, getChannelData: () => f }; }
  createBufferSource() { const s = new No(this); s.start = () => setTimeout(() => s.onended?.(), 5); s.stop = () => {}; return s; }
  createBiquadFilter() { const f = new No(this); f.frequency = f.Q = { value: 0, setValueAtTime() {} }; return f; } createOscillator() { const o = new No(this); o.frequency = { value: 0, setValueAtTime() {} }; o.start = o.stop = () => {}; return o; }
}
const UA = { win: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/159.0.0.0 Safari/537.36', droid: 'Mozilla/5.0 (Linux; Android 15; K) Chrome/159.0.0.0 Mobile Safari/537.36' };
async function pagina({ ua = 'win', resposta = 'Tudo certo por aqui. O que você quer saber hoje?', durar = 60, negar } = {}) {
  const m = { srs: [], ditas: [], gum: 0 };
  class SR { constructor() { m.srs.push(this); } start(t) { this.trilha = t; this.viva = true; m.sr = this; setTimeout(() => { if (negar) { this.onerror?.({ error: 'not-allowed' }); this.viva = false; return this.onend?.(); } this.onstart?.(); }, 1); } abort() { if (!this.viva) return; this.viva = false; setTimeout(() => this.onend?.(), 1); } stop() { this.abort(); }
    diz(t, final) { const r = [{ transcript: t, confidence: .9 }]; r.isFinal = final; this.onresult({ resultIndex: 0, results: [r] }); } }
  if (ua === 'win') SR.available = async () => 'available';
  const S = { getVoices: () => [{ name: 'Microsoft Maria', lang: 'pt-BR', voiceURI: 'maria', localService: true }], speaking: false, paused: false, resume() {}, addEventListener() {}, cancel() { S.speaking = false; const u = S.u; S.u = null; u?.onerror?.({ error: 'canceled' }); }, speak(u) { if (u.volume === 0 && u.text === ' ') return; m.ditas.push(u.text); S.u = u; S.speaking = true; setTimeout(() => S.u === u && u.onstart?.(), 2); setTimeout(() => { if (S.u === u) { S.u = null; S.speaking = false; u.onend?.(); } }, m.durar ?? durar); } };
  const a = await abrir({ toque: ua === 'droid', largura: ua === 'droid' ? 360 : 1366, altura: ua === 'droid' ? 640 : 768, antes(w) {
    Object.defineProperty(w.navigator, 'userAgent', { value: UA[ua], configurable: true }); w.isSecureContext = true; w.AudioContext = Ctx; w.AudioWorkletNode = class extends No { constructor(c) { super(c); this.port = { postMessage() {} }; m.wk = this; } };
    Object.defineProperty(w.navigator, 'mediaDevices', { value: { async getUserMedia() { m.gum++; if (negar) throw Object.assign(new Error('x'), { name: 'NotAllowedError' }); const t = { readyState: 'live', enabled: true, stop() { this.readyState = 'ended'; m.trilhaFechada = true; }, applyConstraints: async () => {} }; m.trilha = t; m.trilhaFechada = false; return { getTracks: () => [t], getAudioTracks: () => [t] }; }, async enumerateDevices() { return []; }, addEventListener() {}, removeEventListener() {} }, configurable: true });
    w.SpeechRecognition = SR; w.speechSynthesis = S; w.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; this.volume = 1; } }; w.setTimeout = setTimeout; w.clearTimeout = clearTimeout;
  } });
  Object.assign(m, a, { V: a.CA.voz, conv: a.CA.voz.conversa, pedidos: [], estados: [] }); a.CA.bus.on('voz:estado', e => m.estados.at(-1) !== e.estado && m.estados.push(e.estado));
  a.CA.provedores.familia('falsa', { async conversar(p) { m.pedidos.push(p); for (const x of resposta.match(/\S+\s*/g)) { if (p.sinal?.aborted) break; p.aoEvento({ tipo: 'texto', delta: x }); await new Promise(r => setTimeout(r, 1)); } return { fim: 'ok' }; } });
  a.CA.provedores.registrar({ id: 'falso', nome: 'Falso', familia: 'falsa', base: '', cors: 'ok', modelosReserva: [{ id: 'm1', nome: 'Um' }] }); a.CA.chaves.set('falso', 'k'); a.CA.motor.definirModelo('falso', 'm1'); a.CA.prefs.set('tituloAutomatico', false); a.CA.prefs.set('voz.pausa', 'rapido');
  let fase = 0; m.som = async (ms, forte) => { for (let i = 0; i < ms / 20; i++) { const f = new Float32Array(960); for (let k = 0; k < 960; k++, fase++) { const s = fase / 48000; f[k] = forte ? .3 * (.15 + .85 * Math.abs(Math.sin(14 * s))) * (Math.sin(6.283 * 420 * s) + .6 * Math.sin(6.283 * 840 * s) + .4 * Math.sin(6.283 * 1700 * s)) / 2 : (Math.random() - .5) * .0008; } m.wk?.port.onmessage?.({ data: f }); if (i % 10 === 9) await new Promise(r => setTimeout(r, 0)); } };
  m.fim = () => { m.conv.encerrar(); a.dom.window.close(); assert.deepEqual(a.erros, []); }; m.textos = () => a.CA.conversas.caminho(a.CA.conversas.atual()).map(a.CA.conversas.textoDe); return m;
}
await teste('computador: fala, silêncio, resposta em voz alta, volta a ouvir', async () => {
  const m = await pagina(); assert(await m.conv.iniciar()); assert.equal(m.gum, 1, 'um pedido de microfone só'); assert.equal(m.sr.trilha, m.trilha, 'reconhecimento usa a trilha sem eco'); await m.espera(() => m.wk?.port.onmessage);
  await m.som(400); await m.som(600, true); m.sr.diz('oi tudo'); await m.som(400, true); m.sr.diz('oi tudo bem com você', true); await m.som(900); await m.espera(() => m.conv.estado() === 'falando'); await m.espera(() => m.conv.estado() === 'ouvindo');
  assert.deepEqual(m.textos(), ['oi tudo bem com você', 'Tudo certo por aqui. O que você quer saber hoje?']); assert.equal(m.ditas.join(' '), 'Tudo certo por aqui. O que você quer saber hoje?'); assert.equal(m.d.querySelector('.voz-fala--ia').textContent.replace(/\s+/g, ' ').trim(), 'Tudo certo por aqui. O que você quer saber hoje?'); assert(!m.d.querySelector('.voz-w.vem'), 'todas as palavras acesas no fim');
  m.conv.encerrar(); assert(m.trilhaFechada, 'microfone solto'); m.fim();
});
await teste('computador: falar por cima interrompe e a próxima pergunta segue', async () => {
  const m = await pagina({ durar: 4000 }); await m.conv.iniciar(); m.CA.prefs.set('voz.fone', true); await m.espera(() => m.wk?.port.onmessage); await m.som(400); await m.som(600, true); m.sr.diz('conta uma história', true); await m.som(900); await m.espera(() => m.conv.estado() === 'falando');
  await m.espera(400); await m.som(2400); assert.equal(m.conv.estado(), 'falando', 'silêncio não interrompe'); await m.som(700, true); await m.espera(() => m.estados.includes('interrompida')); assert(!m.w.speechSynthesis.speaking); m.durar = 40;
  m.sr.diz('espera, fala de outra coisa', true); await m.som(1000); await m.espera(() => m.pedidos.length === 2); await m.espera(() => m.conv.estado() === 'ouvindo'); assert.equal(m.textos()[2], 'espera, fala de outra coisa'); m.fim();
});
await teste('Android: reconhecimento sozinho com o microfone, fecha enquanto fala e reabre', async () => {
  const m = await pagina({ ua: 'droid', durar: 80 }); assert(await m.conv.iniciar()); assert.equal(m.gum, 0, 'não disputa o microfone'); const antes = m.srs.length; m.sr.diz('que dia é hoje', true); await m.espera(() => m.conv.estado() === 'falando', 4000); assert(!m.sr.viva, 'surdo enquanto fala');
  await m.espera(() => m.conv.estado() === 'ouvindo'); await m.espera(() => m.srs.length > antes && m.sr.viva); m.sr.diz('e amanhã', true); await m.espera(() => m.textos().length === 4, 4000); assert(m.V.tela.aberta()); m.fim();
});
await teste('microfone negado de verdade: recado com o caminho para liberar', async () => {
  const m = await pagina({ negar: true }); assert.equal(await m.conv.iniciar(), false); assert.equal(m.conv.estado(), 'erro'); assert.match(m.d.querySelector('.voz-recado').textContent, /libere o Microfone/); m.fim();
});
await teste('ditado de verdade no campo', async () => {
  const m = await pagina(); m.d.querySelector('.cmp-mic').click(); await m.espera(() => m.sr?.viva); await m.espera(() => m.wk?.port.onmessage); await m.som(400); await m.som(500, true); m.sr.diz('comprar pão'); await m.espera(() => /Comprar pão/.test(m.CA.compositor.texto())); m.sr.diz('comprar pão e leite', true); m.d.querySelector('.voz-ditado-certo').click(); await m.espera(() => m.CA.compositor.texto() === 'Comprar pão e leite'); assert(m.trilhaFechada); m.fim();
});
console.log(`${ok} passaram, ${mau} falharam`); process.exit(mau ? 1 : 0);
