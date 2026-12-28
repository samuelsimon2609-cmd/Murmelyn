// Voz direta em tempo real, com WebSocket, RTCPeerConnection, fetch e áudio falsos que repetem as mensagens documentadas.
import { abrir, json } from './ambiente.mjs'; import assert from 'node:assert/strict';
const CHAVE = { gemini: 'AQ.Ab8segredo/gemini+1', openai: 'sk-proj-SEGREDOopenai123', xai: 'xai-SEGREDOgrok456' };
const diario = [];                                                  // tudo que poderia vazar: console, erros, avisos, estados
for (const k of ['log', 'warn', 'error', 'info', 'debug']) { const o = console[k]; console[k] = (...a) => { diario.push(a.map(x => x?.stack || String(x)).join(' ')); if (k === 'log') o(...a); }; }

/* ---------- falsos ---------- */
const relogio = { t: 100 };
class Param { constructor() { this.value = 1; } setTargetAtTime(v) { this.value = v; } setValueAtTime() {} linearRampToValueAtTime() {} }
class No { constructor(c) { this.context = c; this.gain = new Param(); this.delayTime = new Param(); this.frequency = new Param(); } connect(x) { return x; } disconnect() {} getFloatTimeDomainData(b) { b.fill(.1); } getByteFrequencyData() {} }
class Ctx {
  constructor() { this.sampleRate = 48000; this.state = 'running'; this.destination = new No(this); this.fontes = []; this.procs = []; Ctx.ultimo = this; }
  get currentTime() { return relogio.t; }
  resume() { return Promise.resolve(); } close() { this.state = 'closed'; return Promise.resolve(); } addEventListener() {}
  createGain() { return new No(this); } createAnalyser() { return new No(this); } createMediaStreamSource() { return new No(this); }
  createScriptProcessor() { const n = new No(this); this.procs.push(n); return n; }
  createBuffer(_, n, r) { const d = new Float32Array(n); return { length: n, sampleRate: r, duration: n / r, getChannelData: () => d }; }
  createBufferSource() { const c = this, s = new No(this); s.start = t => { s.ini = t; c.fontes.push(s); }; s.stop = () => { eventos.push('som:parou'); }; return s; }
  /* anda o relógio e dispara o fim do que já tocou */
  andar(seg) { relogio.t += seg; for (const s of [...this.fontes]) if (s.ini + s.buffer.duration <= relogio.t + 1e-6) { this.fontes.splice(this.fontes.indexOf(s), 1); s.onended?.(); } }
  falar(ms = 100, v = .5) { const n = Math.round(48 * ms); for (const p of this.procs) for (let i = 0; i < n; i += 1024) p.onaudioprocess?.({ inputBuffer: { getChannelData: () => new Float32Array(1024).fill(v) } }); }
}
const eventos = [];
class Trilha { constructor() { this.enabled = true; this.readyState = 'live'; this.kind = 'audio'; } stop() { this.readyState = 'ended'; eventos.push('mic:parou'); } applyConstraints() { return Promise.resolve(); } getSettings() { return {}; } }
class Fluxo { constructor(t) { this.t = t || [new Trilha()]; } getAudioTracks() { return this.t; } getTracks() { return this.t; } }
class WS {
  constructor(url, prot) { if (WS.explodir) throw new SyntaxError(`The subprotocol '${prot?.[1]}' is invalid.`); this.url = url; this.prot = prot; this.readyState = 0; this.bufferedAmount = 0; this.saiu = []; WS.todos.push(this); queueMicrotask(() => { if (this.readyState) return; this.readyState = 1; this.onopen?.(); WS.aoAbrir?.(this); }); }
  send(t) { const m = JSON.parse(t); this.saiu.push(m); eventos.push('ws:' + (m.type || Object.keys(m)[0])); WS.aoReceber?.(this, m); }
  chega(o, binario) { const t = JSON.stringify(o); this.onmessage?.({ data: binario ? new TextEncoder().encode(t).buffer : t }); }
  cai(code = 1006, reason = '') { this.readyState = 3; this.onclose?.({ code, reason }); }
  close() { this.readyState = 3; this.fechada = true; }
  de(tipo) { return this.saiu.filter(m => (m.type || Object.keys(m)[0]) === tipo); }
}
WS.todos = []; const ultimo = () => WS.todos.at(-1);
class RTC {
  constructor() { RTC.todos.push(this); this.connectionState = 'new'; }
  addTrack(t, s) { this.trilha = t; this.remetente = { replaceTrack: async x => { this.trilha = x; } }; return this.remetente; }
  createDataChannel(nome) { const dc = this.dc = { nome, readyState: 'connecting', saiu: [], send(t) { const m = JSON.parse(t); this.saiu.push(m); eventos.push('dc:' + m.type); if (m.type === 'session.update') queueMicrotask(() => this.onmessage?.({ data: '{"type":"session.updated","session":{}}' })); }, close() { this.readyState = 'closed'; eventos.push('dc:fechou'); } }; return dc; }
  async createOffer() { return { type: 'offer', sdp: 'v=0 oferta' }; } async setLocalDescription(d) { this.local = d; }
  async setRemoteDescription(d) { this.remoto = d; this.connectionState = 'connected'; this.ontrack?.({ streams: [new Fluxo()] }); setTimeout(() => { this.dc.readyState = 'open'; this.dc.onopen?.(); }, 0); }
  close() { this.fechado = true; }
}
RTC.todos = [];
let pedidos = [], responder = async () => { throw new TypeError('Failed to fetch'); };
const rede = async (url, op = {}) => { pedidos.push({ url: String(url), op }); return responder(String(url), op); };
const pcm = ms => Buffer.from(new Int16Array(24 * ms).fill(1000).buffer).toString('base64');

const amb = await abrir({ fetch: rede, so: ['js/nucleo.js', 'js/provedores/registro.js', 'js/voz/audio.js', 'js/voz/tempo-real.js'], antes(w) {
  w.AudioContext = Ctx; w.WebSocket = WS; w.RTCPeerConnection = RTC; w.MediaStream = Fluxo; w.FormData = FormData;
  Object.defineProperty(w.navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => { eventos.push('mic:abriu'); if (w.negar) throw Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }); return new Fluxo(); }, enumerateDevices: async () => [], addEventListener() {}, removeEventListener() {} } });
  w.HTMLMediaElement.prototype.play = async () => {}; w.HTMLMediaElement.prototype.pause = () => {};
} });
const { w, CA, espera } = amb, TR = CA.voz.tempoReal;
for (const k in CHAVE) CA.chaves.set(k, CHAVE[k]);
const nada = ms => new Promise(r => setTimeout(r, ms));
/* sobe uma sessão guardando tudo que ela avisa */
function subir(op) {
  const r = { estados: [], voce: [], ia: [], erros: [], avisos: [], usos: [], cortes: 0, fontes: [], motivos: [] };
  WS.aoAbrir = WS.aoReceber = null; eventos.length = 0; pedidos = []; WS.todos = []; RTC.todos = [];
  if (op.aoAbrirWS) WS.aoAbrir = op.aoAbrirWS; if (op.aoReceberWS) WS.aoReceber = op.aoReceberWS;
  r.s = TR.conectar({ ...op, aoEstado: (e, x) => { r.estados.push(e); r.motivos.push(x?.motivo); eventos.push('estado:' + e); diario.push(JSON.stringify(x)); }, aoVoce: (...a) => r.voce.push(a), aoIA: (...a) => r.ia.push(a), aoErro: e => { r.erros.push(e); diario.push(JSON.stringify([e.message, e.mensagem, e.detalhe, e.stack])); }, aoAviso: t => { r.avisos.push(t); diario.push(t); }, aoUso: u => r.usos.push(u), aoFonte: f => r.fontes.push(f), aoInterromper: () => { r.cortes++; eventos.push('cortou'); } });
  return r;
}
const okGemini = (ws, m) => { if (m.setup) queueMicrotask(() => ws.chega({ setupComplete: {} }, true)); };
const okRealtime = (ws, m) => { if (m.type === 'session.update') queueMicrotask(() => ws.chega({ type: 'session.updated', session: {} })); };
const T = []; const teste = (nome, fn) => T.push([nome, fn]);
const J = x => JSON.parse(JSON.stringify(x));

/* ---------- lista ---------- */
teste('motores: forma, preço e disponibilidade', () => {
  const l = TR.motores(); assert.deepEqual(J(l.map(m => m.id)), ['gemini', 'openai', 'xai']);
  assert.deepEqual(J(l.map(m => m.certeza)), ['documentado', 'documentado', 'a confirmar']);
  for (const m of l) { assert(m.nome && m.provId && m.modelos.length && m.vozes.length && m.precoMinuto > 0); assert.equal(m.disponivel(), true); }
  assert.equal(l[0].vozes.length, 30); assert.equal(l[1].vozes.length, 10); assert.equal(l[0].modelos[0].id, 'gemini-live-1');
  const k = CA.chaves.get('xai'); CA.chaves.tirar('xai'); assert.equal(TR.motor('xai').disponivel(), false); assert.match(TR.motor('xai').motivo(), /chave/); CA.chaves.set('xai', k);
});

/* ---------- Gemini ---------- */
teste('gemini: setup exato, espera setupComplete (quadro binário) e caminho do áudio', async () => {
  const r = subir({ motor: 'gemini', voz: 'Leda', busca: true, instrucoes: 'Seja breve.', historico: [{ papel: 'user', texto: 'Oi' }, { papel: 'assistant', partes: [{ tipo: 'texto', texto: 'Olá' }] }] });
  await espera(() => ultimo()?.saiu.length); const ws = ultimo();
  assert.equal(ws.url, 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=AQ.Ab8segredo%2Fgemini%2B1');
  const { setup } = ws.saiu[0], ins = setup.systemInstruction.parts[0].text; delete setup.systemInstruction;
  assert.deepEqual(J(setup), {
    model: 'models/gemini-live-1',
    generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Leda' } }, languageCode: 'pt-BR' }, thinkingConfig: { thinkingLevel: 'MINIMAL' } },
    inputAudioTranscription: { languageCodes: ['pt-BR'] }, outputAudioTranscription: {},
    realtimeInputConfig: { automaticActivityDetection: { disabled: false, startOfSpeechSensitivity: 'START_SENSITIVITY_HIGH', endOfSpeechSensitivity: 'END_SENSITIVITY_HIGH', prefixPaddingMs: 200, silenceDurationMs: 600 }, activityHandling: 'START_OF_ACTIVITY_INTERRUPTS' },
    tools: [{ googleSearch: {} }], contextWindowCompression: { slidingWindow: {} }, sessionResumption: {}
  });
  assert.match(ins, /português do Brasil/); assert.match(ins, /Seja breve\./); assert.match(ins, /Pessoa: Oi\nVocê: Olá/);   // o live-1 recusa turnos: vão nas instruções
  Ctx.ultimo.falar(200); assert.equal(ws.saiu.length, 1, 'nada antes do setupComplete'); assert.deepEqual(r.estados, ['conectando']);
  ws.chega({ setupComplete: {} }, true); assert.equal((await r.s.pronta).motor, 'gemini'); assert.deepEqual(r.estados, ['conectando', 'ouvindo']);
  await nada(20); Ctx.ultimo.falar(200); const a = ws.de('realtimeInput'); assert(a.length >= 4);
  assert.equal(a[0].realtimeInput.audio.mimeType, 'audio/pcm;rate=16000'); assert.deepEqual(Object.keys(a[0]), ['realtimeInput']);
  const b = Buffer.from(a[2].realtimeInput.audio.data, 'base64'); assert.equal(b.length, 1280, '40 ms a 16 kHz em PCM16'); assert(Math.abs(b.readInt16LE(600) - 16384) < 60);
  assert(r.s.nivelEntrada() > 0);
  r.s.mudo(true); const n = ws.saiu.length; assert.deepEqual(J(ws.saiu.at(-1)), { realtimeInput: { audioStreamEnd: true } }); Ctx.ultimo.falar(200); assert.equal(ws.saiu.length, n); assert.equal(r.s.nivelEntrada(), 0);
  r.s.mudo(false); Ctx.ultimo.falar(100); assert(ws.saiu.length > n);
  r.s.enviarTexto('escrevi'); assert.deepEqual(J(ws.saiu.at(-1)), { realtimeInput: { text: 'escrevi' } }); assert.equal(r.voce.at(-1)[0], 'escrevi'); assert.equal(r.s.estado(), 'pensando');
  r.s.encerrar(); assert.equal(r.estados.at(-1), 'encerrado'); assert(ws.fechada); assert(eventos.includes('mic:parou')); assert.equal(CA.voz.audio.aberto(), false); assert.equal(r.erros.length, 0);
});

teste('gemini: conversa, vários campos numa mensagem, uso, custo e fontes', async () => {
  const r = subir({ motor: 'gemini', aoReceberWS: okGemini }); await r.s.pronta; const ws = ultimo();
  ws.chega({ serverContent: { inputTranscription: { text: 'Qual é ' } } }); ws.chega({ serverContent: { inputTranscription: { text: 'a capital?' } } });
  assert.deepEqual(J(r.voce.map(x => [x[0], x[1]])), [['Qual é', false], ['Qual é a capital?', false]]);
  await espera(() => r.s.estado() === 'pensando');                 // sem texto novo por 900 ms
  ws.chega({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: pcm(500) } }, { inlineData: { mimeType: 'audio/pcm;rate=24000', data: pcm(500) } }] }, outputTranscription: { text: 'É Brasília.' } }, usageMetadata: { promptTokenCount: 10, responseTokenCount: 5 } }, true);
  assert.equal(r.s.estado(), 'falando'); assert.deepEqual(J(r.voce.at(-1).slice(0, 2)), ['Qual é a capital?', true]); assert.deepEqual(J(r.ia.at(-1).slice(0, 2)), ['É Brasília.', false]);
  assert(r.voce.at(-1)[2].ordem < r.ia.at(-1)[2].ordem); assert(r.s.nivelSaida() >= 0);
  ws.chega({ serverContent: { inputTranscription: { text: ' (sobra)' } } }); assert.deepEqual(J(r.voce.at(-1).slice(0, 2)), ['Qual é a capital? (sobra)', true]);
  ws.chega({ serverContent: { generationComplete: true, groundingMetadata: { groundingChunks: [{ web: { uri: 'https://ibge.gov.br', title: 'IBGE' } }] } } });
  ws.chega({ serverContent: { turnComplete: true, interactionStatus: 'IDLE' }, usageMetadata: { promptTokenCount: 1000, responseTokenCount: 200, thoughtsTokenCount: 50, promptTokensDetails: [{ modality: 'TEXT', tokenCount: 400 }, { modality: 'AUDIO', tokenCount: 600 }], responseTokensDetails: [{ modality: 'AUDIO', tokenCount: 200 }] } });
  assert.deepEqual(J(r.ia.at(-1).slice(0, 2)), ['É Brasília.', true]); assert.equal(r.fontes[0].url, 'https://ibge.gov.br');
  assert.equal(r.s.estado(), 'falando', 'ainda tem som na fila'); Ctx.ultimo.andar(2); assert.equal(r.s.estado(), 'ouvindo');
  const u = r.usos.at(-1); assert.deepEqual([u.entrada, u.saida, u.raciocinio], [1000, 250, 50]);      // a primeira contagem do turno foi substituída, não somada
  assert.equal(u.custo, +((400 * .75 + 600 * 3 + 50 * 4.5 + 200 * 12) / 1e6).toFixed(6)); assert(u.estimado);
  r.s.encerrar();
});

teste('gemini: a pessoa interrompe; o som para antes de avisar e a fala nova não se parte', async () => {
  const r = subir({ motor: 'gemini', aoReceberWS: okGemini }); await r.s.pronta; const ws = ultimo();
  ws.chega({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: pcm(4000) } }] }, outputTranscription: { text: 'um dois três quatro cinco seis sete oito' } } });
  Ctx.ultimo.andar(2.12); await nada(1550);
  ws.chega({ serverContent: { inputTranscription: { text: 'para' } } });          // chega antes do aviso de interrupção
  ws.chega({ serverContent: { interrupted: true } }); assert.equal(r.cortes, 1); assert.equal(CA.voz.audio.tocador.tocando, false); assert.equal(r.s.estado(), 'ouvindo');
  const [t, fim, meta] = r.ia.at(-1); assert.equal(t, 'um dois três quatro cinco seis sete oito'); assert(fim && meta.interrompido); assert.equal(meta.ouvido, 'um dois três quatro');
  ws.chega({ serverContent: { turnComplete: true } }); ws.chega({ serverContent: { inputTranscription: { text: ' aí' } } });
  assert.equal(r.voce.at(-1)[0], 'para aí'); assert.equal(new Set(r.voce.map(x => x[2].id)).size, 1);
  r.s.encerrar();
});

teste('gemini: botão parar cala e descarta o resto; texto por cima usa clientContent', async () => {
  const r = subir({ motor: 'gemini', aoReceberWS: okGemini }); await r.s.pronta; const ws = ultimo(), som = ms => ws.chega({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: pcm(ms) } }] } } });
  som(1000); r.s.interromper(); assert.equal(CA.voz.audio.tocador.tocando, false); assert.equal(r.s.estado(), 'ouvindo'); som(1000); assert.equal(CA.voz.audio.tocador.tocando, false, 'resto jogado fora');
  ws.chega({ serverContent: { turnComplete: true } }); som(500); assert.equal(CA.voz.audio.tocador.tocando, true, 'resposta nova toca');
  r.s.enviarTexto('espera'); assert.deepEqual(J(ws.saiu.at(-1)), { clientContent: { turns: [{ role: 'user', parts: [{ text: 'espera' }] }], turnComplete: true } }); assert.equal(CA.voz.audio.tocador.tocando, false);
  ws.chega({ serverContent: { interrupted: true } }); assert.equal(r.s.estado(), 'pensando'); som(300); assert.equal(r.s.estado(), 'falando');
  r.s.encerrar();
});

teste('gemini: goAway troca na pausa com a alça de retomada e devolve o som guardado', async () => {
  const r = subir({ motor: 'gemini', aoReceberWS: okGemini, historico: [{ papel: 'user', texto: 'antes' }] }); await r.s.pronta; const a = ultimo(); await nada(20); Ctx.ultimo.falar(80);
  a.chega({ sessionResumptionUpdate: { newHandle: 'alca-1', resumable: true } }); a.chega({ goAway: { timeLeft: '50s' } });
  assert.equal(r.s.estado(), 'reconectando'); assert(a.fechada); Ctx.ultimo.falar(400);
  await espera(() => r.s.estado() === 'ouvindo'); const b = ultimo(); assert.notEqual(a, b);
  assert.deepEqual(J(b.saiu[0].setup.sessionResumption), { handle: 'alca-1' }); assert.doesNotMatch(b.saiu[0].setup.systemInstruction.parts[0].text, /antes/, 'com a alça o servidor já lembra');
  assert(b.de('realtimeInput').length >= 8, 'o que a pessoa disse na troca foi enviado');
  // agora falando: espera a pausa
  b.chega({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: pcm(1000) } }] } } }); b.chega({ goAway: { timeLeft: '50s' } }); assert.equal(ultimo(), b);
  b.chega({ serverContent: { turnComplete: true } }); assert.equal(ultimo(), b); Ctx.ultimo.andar(2); await espera(() => ultimo() !== b && r.s.estado() === 'ouvindo');
  r.s.encerrar();
});

teste('gemini: queda volta com espera; alça vencida cai para a conversa nas instruções', async () => {
  let n = 0; const r = subir({ motor: 'gemini', aoReceberWS: (ws, m) => { if (!m.setup) return; n++; if (n === 2) { assert.equal(m.setup.sessionResumption.handle, 'h2'); setTimeout(() => ws.cai(1006), 0); } else if (n === 3) setTimeout(() => ws.cai(1008, 'Session handle expired'), 0); else okGemini(ws, m); } });
  await r.s.pronta; const a = ultimo(); await nada(20); Ctx.ultimo.falar(50); a.chega({ sessionResumptionUpdate: { newHandle: 'h2', resumable: true } }); a.chega({ serverContent: { inputTranscription: { text: 'meu nome é Ana' } } }); a.chega({ serverContent: { outputTranscription: { text: 'Prazer, Ana' }, turnComplete: true } });
  Ctx.ultimo.falar(50); a.cai(1006); assert.equal(r.s.estado(), 'reconectando');
  await espera(() => r.s.estado() === 'ouvindo', 6000); assert(WS.todos.length >= 3); const s = ultimo().saiu[0].setup; assert.equal(n, 4); assert.deepEqual(J(s.sessionResumption), {}); assert.match(s.systemInstruction.parts[0].text, /Pessoa: meu nome é Ana\nVocê: Prazer, Ana/); assert.equal(r.erros.length, 0);
  r.s.encerrar();
});

teste('gemini: 120 s sem som (mudo) dorme em vez de reconectar, e acorda ao falar', async () => {
  const r = subir({ motor: 'gemini', aoReceberWS: okGemini }); await r.s.pronta; const a = ultimo(); a.chega({ sessionResumptionUpdate: { newHandle: 'h9', resumable: true } }); r.s.mudo(true);
  a.cai(1008, 'Connection idle for 120 seconds'); await nada(700); assert.equal(WS.todos.length, 1); assert.equal(r.erros.length, 0); assert.equal(r.s.estado(), 'ouvindo');
  r.s.mudo(false); await espera(() => WS.todos.length === 2 && r.s.estado() === 'ouvindo'); assert.equal(ultimo().saiu[0].setup.sessionResumption.handle, 'h9');
  r.s.mudo(true); ultimo().cai(1008, ''); r.s.enviarTexto('acorda'); await espera(() => WS.todos.length === 3 && ultimo().saiu.length > 1); assert(ultimo().saiu.some(m => m.realtimeInput?.text === 'acorda')); assert(r.s.mudo());
  r.s.encerrar();
});

teste('gemini: 4-live semeia turnos; campo recusado sai; modelo sem acesso cai para o próximo', async () => {
  const h = [{ papel: 'user', texto: 'Oi' }, { papel: 'assistant', texto: 'Olá' }];
  let r = subir({ motor: 'gemini', modelo: 'gemini-4-live', historico: h, aoReceberWS: okGemini }); await r.s.pronta; let ws = ultimo();
  assert.deepEqual(J(ws.saiu[0].setup.historyConfig), { initialHistoryInClientContent: true }); assert.doesNotMatch(ws.saiu[0].setup.systemInstruction.parts[0].text, /Pessoa:/);
  assert.deepEqual(J(ws.saiu[1]), { clientContent: { turns: [{ role: 'user', parts: [{ text: 'Oi' }] }, { role: 'model', parts: [{ text: 'Olá' }] }], turnComplete: true } }); r.s.encerrar();
  r = subir({ motor: 'gemini', modelo: 'gemini-3.8-live', aoReceberWS: okGemini }); await r.s.pronta; assert.equal(ultimo().saiu[0].setup.generationConfig.thinkingConfig, undefined); r.s.encerrar();
  let n = 0; r = subir({ motor: 'gemini', aoReceberWS: (s, m) => { if (!m.setup) return; if (!n++) setTimeout(() => s.cai(1007, 'Invalid JSON payload received. Unknown name "languageCodes" at \'setup.input_audio_transcription\': Cannot find field.'), 0); else okGemini(s, m); } });
  await r.s.pronta; assert.deepEqual(J(ultimo().saiu[0].setup.inputAudioTranscription), {}); assert.equal(ultimo().saiu[0].setup.generationConfig.speechConfig.languageCode, 'pt-BR'); r.s.encerrar();
  r = subir({ motor: 'gemini', aoReceberWS: (s, m) => { if (!m.setup) return; if (m.setup.model === 'models/gemini-live-1') setTimeout(() => s.cai(1008, 'models/gemini-live-1 is not found for API version v1beta'), 0); else okGemini(s, m); } });
  await r.s.pronta; assert.equal(r.s.modelo, 'gemini-4-live'); assert.equal(r.avisos.length, 1); r.s.encerrar();
});

teste('gemini: erros viram ErroIA em português e sem a chave', async () => {
  for (const [code, motivo, cod] of [[1007, `API key not valid. Please pass a valid API key. ${CHAVE.gemini} key=${encodeURIComponent(CHAVE.gemini)}`, 'chave'], [1008, 'Permission denied on the service.', 'permissao'], [1011, 'You exceeded your current quota, please check your plan and billing details.', 'limite']]) {
    const r = subir({ motor: 'gemini', aoReceberWS: (s, m) => { if (m.setup) setTimeout(() => s.cai(code, motivo), 0); } });
    await assert.rejects(() => Promise.resolve(r.s.pronta)); assert.equal(r.erros.length, 1); assert.equal(r.erros[0].codigo, cod); assert.equal(r.estados.at(-1), 'encerrado'); assert(!JSON.stringify([r.erros[0].detalhe, r.erros[0].message]).includes('segredo'));
  }
});

/* ---------- OpenAI ---------- */
const SESSAO_WS = { type: 'realtime', output_modalities: ['audio'], audio: { input: { format: { type: 'audio/pcm', rate: 24000 }, noise_reduction: { type: 'near_field' }, transcription: { model: 'gpt-transcribe', languages: ['pt'] }, turn_detection: { type: 'semantic_vad', eagerness: 'auto', create_response: true, interrupt_response: true } }, output: { format: { type: 'audio/pcm', rate: 24000 }, voice: 'marin' } }, reasoning: { effort: 'low' }, truncation: { type: 'retention_ratio', retention_ratio: .8 } };
teste('openai: WebRTC com a chave da pessoa, session.update sem formatos, histórico em itens', async () => {
  responder = async () => new Response('v=0 resposta', { status: 201 });
  const r = subir({ motor: 'openai', historico: [{ papel: 'user', texto: 'Oi' }, { papel: 'assistant', texto: 'Olá' }] }); await r.s.pronta; const pc = RTC.todos[0], dc = pc.dc;
  assert.equal(pedidos.length, 1); const p = pedidos[0]; assert.equal(p.url, 'https://api.openai.com/v1/realtime/calls'); assert.deepEqual(J(p.op.headers), { Authorization: 'Bearer ' + CHAVE.openai });
  assert.equal(p.op.body.get('sdp'), 'v=0 oferta'); const base = JSON.parse(p.op.body.get('session')); assert.equal(base.type, 'realtime'); assert.equal(base.model, 'gpt-realtime-2.1-mini'); assert.deepEqual(base.audio, { output: { voice: 'marin' } });
  assert.deepEqual(J(pc.remoto), { type: 'answer', sdp: 'v=0 resposta' }); assert.equal(dc.nome, 'oai-events'); assert.equal(r.s.transporte(), 'webrtc');
  const u = J(dc.saiu[0]); assert.equal(u.type, 'session.update'); const { instructions, ...ses } = u.session; const alvo = J(SESSAO_WS); delete alvo.audio.input.format; delete alvo.audio.output.format; assert.deepEqual(ses, alvo); assert.match(instructions, /português do Brasil/);
  assert.deepEqual(J(dc.saiu.slice(1)), [{ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Oi' }] } }, { type: 'conversation.item.create', item: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Olá' }] } }]);
  const ch = m => dc.onmessage({ data: JSON.stringify(m) });
  ch({ type: 'input_audio_buffer.speech_started', item_id: 'u1', audio_start_ms: 0 }); ch({ type: 'input_audio_buffer.speech_stopped', item_id: 'u1' }); assert.equal(r.s.estado(), 'pensando');
  ch({ type: 'response.created', response: { id: 'r1' } }); ch({ type: 'response.output_audio_transcript.delta', response_id: 'r1', item_id: 'a1', delta: 'Tudo ' }); ch({ type: 'output_audio_buffer.started', response_id: 'r1' }); assert.equal(r.s.estado(), 'falando');
  ch({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'u1', transcript: 'Como vai?', usage: { type: 'duration', seconds: 60 } });
  assert.deepEqual(J(r.voce.at(-1).slice(0, 2)), ['Como vai?', true]); assert(r.voce.at(-1)[2].ordem < r.ia.at(-1)[2].ordem, 'a transcrição atrasada ainda vem antes');
  ch({ type: 'response.done', response: { id: 'r1', status: 'completed', usage: { input_tokens: 1000, output_tokens: 300, input_token_details: { text_tokens: 200, audio_tokens: 800, cached_tokens: 100, cached_tokens_details: { text_tokens: 0, audio_tokens: 100 } }, output_token_details: { text_tokens: 50, audio_tokens: 250 } } } });
  assert.equal(r.s.estado(), 'falando', 'response.done chega antes de o som acabar'); const x = r.usos.at(-1); assert.deepEqual([x.entrada, x.cache, x.saida], [1000, 100, 300]); assert.equal(x.custo, +((200 * .6 + 700 * 10 + 100 * .3 + 50 * 2.4 + 250 * 20) / 1e6 + .0045).toFixed(6));
  ch({ type: 'output_audio_buffer.stopped', response_id: 'r1' }); assert.equal(r.s.estado(), 'ouvindo');
  // botão parar
  ch({ type: 'response.created', response: { id: 'r2' } }); ch({ type: 'output_audio_buffer.started', response_id: 'r2' }); const n = dc.saiu.length; r.s.interromper();
  assert.deepEqual(J(dc.saiu.slice(n).map(m => m.type)), ['response.cancel', 'output_audio_buffer.clear']); assert.equal(r.cortes, 1); assert.equal(r.s.estado(), 'ouvindo');
  ch({ type: 'error', error: { type: 'invalid_request_error', code: 'response_cancel_not_active', message: 'Cancellation failed: no active response found', event_id: 'corte_1' } }); assert.equal(r.avisos.length, 0);
  r.s.mudo(true); assert.equal(pc.trilha.enabled, false); r.s.mudo(false);
  CA.bus.emit('voz:trilha', 'outra'); await nada(5); assert.equal(pc.trilha, 'outra');
  r.s.encerrar(); assert(pc.fechado); assert.equal(dc.readyState, 'closed'); assert(eventos.includes('mic:parou')); assert.equal(WS.todos.length, 0);
});

teste('openai: chamada SDP falha, tenta chave temporária e cai para WebSocket com subprotocolo', async () => {
  responder = async () => { throw new TypeError('Failed to fetch'); };
  const r = subir({ motor: 'openai', aoReceberWS: okRealtime }); await r.s.pronta; const ws = ultimo();
  assert.deepEqual(pedidos.map(p => p.url), ['https://api.openai.com/v1/realtime/calls', 'https://api.openai.com/v1/realtime/client_secrets']);
  assert.deepEqual(JSON.parse(pedidos[1].op.body).expires_after, { anchor: 'created_at', seconds: 600 });
  assert.equal(ws.url, 'wss://api.openai.com/v1/realtime?model=gpt-realtime-2.1-mini'); assert.deepEqual(J(ws.prot), ['realtime', 'openai-insecure-api-key.' + CHAVE.openai]); assert(RTC.todos[0].fechado); assert.equal(r.s.transporte(), 'websocket');
  const { instructions, ...ses } = J(ws.saiu[0].session); assert.deepEqual(ses, SESSAO_WS); assert.deepEqual(r.estados, ['conectando', 'ouvindo']);
  await nada(20); Ctx.ultimo.falar(200); const a = ws.de('input_audio_buffer.append'); assert(a.length >= 4); assert.equal(Buffer.from(a[1].audio, 'base64').length, 1920, '40 ms a 24 kHz');
  // reconecta direto no WebSocket, com o que já foi dito
  ws.chega({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'u1', transcript: 'meu nome é Ana' }); pedidos = []; ws.cai(1006); assert.equal(r.s.estado(), 'reconectando'); await espera(() => r.s.estado() === 'ouvindo'); assert.equal(pedidos.length, 0); assert.equal(ultimo().de('conversation.item.create')[0].item.content[0].text, 'meu nome é Ana');
  r.s.encerrar();
});

teste('openai: chave temporária serve quando o pedido em partes é recusado', async () => {
  responder = async (u, op) => u.endsWith('client_secrets') ? json({ value: 'ek_temporaria123', expires_at: 1 }) : op.headers['Content-Type'] ? new Response('v=0 r', { status: 201 }) : json({ error: { message: 'bad' } }, 400);
  const r = subir({ motor: 'openai' }); await r.s.pronta; assert.deepEqual(J(pedidos[2].op.headers), { Authorization: 'Bearer ek_temporaria123', 'Content-Type': 'application/sdp' }); assert.equal(pedidos[2].op.body, 'v=0 oferta'); r.s.encerrar();
});

teste('openai: interrupção no WebSocket: som local, depois truncate com os ms ouvidos', async () => {
  responder = async () => { throw new TypeError('x'); };
  const r = subir({ motor: 'openai', aoReceberWS: okRealtime }); await r.s.pronta; const ws = ultimo();
  ws.chega({ type: 'response.created', response: { id: 'r1' } }); ws.chega({ type: 'response.output_audio_transcript.delta', response_id: 'r1', item_id: 'item_1234', delta: 'aaa bbb ccc ddd' });
  for (let i = 0; i < 3; i++) ws.chega({ type: 'response.output_audio.delta', response_id: 'r1', item_id: 'item_1234', content_index: 0, delta: pcm(1000) }); assert.equal(r.s.estado(), 'falando');
  Ctx.ultimo.andar(1.62); eventos.length = 0; ws.chega({ type: 'input_audio_buffer.speech_started', item_id: 'u2', audio_start_ms: 0 });
  assert.equal(CA.voz.audio.tocador.tocando, false); assert.deepEqual(eventos.filter(e => /cortou|ws:/.test(e)), ['cortou', 'ws:conversation.item.truncate'], 'com VAD o servidor cancela sozinho');
  const t = J(ws.de('conversation.item.truncate')[0]); delete t.event_id; assert(Math.abs(t.audio_end_ms - 1500) <= 2, String(t.audio_end_ms)); t.audio_end_ms = 1500; assert.deepEqual(t, { type: 'conversation.item.truncate', item_id: 'item_1234', content_index: 0, audio_end_ms: 1500 });
  ws.chega({ type: 'response.output_audio.delta', response_id: 'r1', item_id: 'item_1234', delta: pcm(1000) }); assert.equal(CA.voz.audio.tocador.tocando, false, 'pedaço atrasado não toca'); assert(r.ia.at(-1)[2].interrompido); assert.equal(r.ia.at(-1)[2].ouvido, 'aaa bbb');
  ws.chega({ type: 'response.done', response: { id: 'r1', status: 'cancelled', status_details: { reason: 'turn_detected' } } }); assert.equal(r.s.estado(), 'ouvindo');
  // botão: cala, cancela, corta, nesta ordem
  ws.chega({ type: 'response.created', response: { id: 'r2' } }); ws.chega({ type: 'response.output_audio.delta', response_id: 'r2', item_id: 'i2', delta: pcm(1000) }); eventos.length = 0; r.s.interromper();
  assert.deepEqual(eventos.filter(e => /cortou|ws:/.test(e)), ['cortou', 'ws:response.cancel', 'ws:conversation.item.truncate']);
  // mudo fecha a frase com silêncio; texto usa item + response.create
  r.s.mudo(true); assert.equal(Buffer.from(ws.saiu.at(-1).audio, 'base64').every(b => b === 0), true); r.s.enviarTexto('oi'); assert.deepEqual(J(ws.saiu.slice(-2)), [{ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'oi' }] } }, { type: 'response.create' }]);
  r.s.encerrar();
});

teste('openai: campo opcional recusado sai e repete; erros fatais e chave torta', async () => {
  let n = 0, r = subir({ motor: 'openai', modelo: 'gpt-realtime-2.1', aoReceberWS: (ws, m) => { if (m.type !== 'session.update') return; if (!n++) queueMicrotask(() => ws.chega({ type: 'error', error: { type: 'invalid_request_error', code: 'unsupported_value', param: 'session.reasoning.effort', message: 'x' } })); else okRealtime(ws, m); } });
  await r.s.pronta; const l = ultimo().de('session.update'); assert.equal(l.length, 2); assert(l[0].session.reasoning); assert.equal(l[1].session.reasoning, undefined);
  ultimo().chega({ type: 'error', error: { type: 'invalid_request_error', message: 'coisa boba' } }); assert.equal(r.avisos.length, 1); assert.equal(r.erros.length, 0);
  ultimo().chega({ type: 'response.done', response: { id: 'r', status: 'failed', status_details: { error: { code: 'insufficient_quota', message: 'You exceeded your current quota ' + CHAVE.openai } } } }); assert.equal(r.erros[0].codigo, 'saldo'); assert.equal(r.estados.at(-1), 'encerrado');
  responder = async () => json({ error: { message: 'Incorrect API key provided: sk-pr***23.', code: 'invalid_api_key' } }, 401); r = subir({ motor: 'openai' }); await espera(() => r.erros.length); assert.equal(r.erros[0].codigo, 'chave'); assert.equal(pedidos.length, 1); assert.equal(WS.todos.length, 0);
  responder = async () => { throw new TypeError('x'); }; WS.explodir = true; r = subir({ motor: 'openai' }); await espera(() => r.erros.length); WS.explodir = false; assert.equal(r.erros[0].codigo, 'chave');
  // sessão de 60 min vencida: reconecta sem erro
  r = subir({ motor: 'openai', aoReceberWS: okRealtime }); await r.s.pronta; await nada(20); Ctx.ultimo.falar(50); const a = ultimo(); a.chega({ type: 'error', error: { code: 'session_expired', message: 'Your session hit the maximum duration of 60 minutes.' } }); assert.equal(r.s.estado(), 'reconectando'); await espera(() => r.s.estado() === 'ouvindo'); assert.notEqual(ultimo(), a); r.s.encerrar();
});

/* ---------- Grok ---------- */
teste('xai: chave temporária, subprotocolo, sessão exata e interrupção com cancel', async () => {
  responder = async () => json({ value: 'tok-SEGREDOtemporario', expires_at: 1 });
  const r = subir({ motor: 'xai', busca: true, historico: [{ papel: 'user', texto: 'Oi' }], aoReceberWS: okRealtime }); await r.s.pronta; const ws = ultimo();
  assert.equal(pedidos[0].url, 'https://api.grok.com/v1/realtime/client_secrets'); assert.deepEqual(JSON.parse(pedidos[0].op.body), { expires_after: { seconds: 600 } });
  assert.equal(ws.url, 'wss://api.grok.com/v1/realtime?model=grok-voice-latest'); assert.deepEqual(J(ws.prot), ['xai-client-secret.tok-SEGREDOtemporario']);
  const { instructions, ...ses } = J(ws.saiu[0].session); assert.deepEqual(ses, { voice: 'eve', reasoning: { effort: 'none' }, turn_detection: { type: 'server_vad' }, audio: { input: { format: { type: 'audio/pcm', rate: 24000 }, transcription: { language_hint: 'pt-BR' } }, output: { format: { type: 'audio/pcm', rate: 24000 } } }, tools: [{ type: 'web_search' }] }); assert.match(instructions, /Pessoa: Oi/);
  ws.chega({ type: 'conversation.item.input_audio_transcription.updated', item_id: 'u1', transcript: 'bom' }); ws.chega({ type: 'conversation.item.input_audio_transcription.updated', item_id: 'u1', transcript: 'bom dia' }); ws.chega({ type: 'response.created', response: { id: 'r1' } }); assert.deepEqual(J(r.voce.at(-1).slice(0, 2)), ['bom dia', true]);
  ws.chega({ type: 'response.audio.delta', response_id: 'r1', item_id: 'a1', delta: pcm(1000) }); eventos.length = 0; ws.chega({ type: 'input_audio_buffer.speech_started', item_id: 'u2' }); assert.deepEqual(eventos.filter(e => /cortou|ws:/.test(e)), ['cortou', 'ws:response.cancel']); assert.equal(ws.de('response.cancel')[0].event_id, undefined);
  r.s.enviarTexto('oi'); assert(r.s.uso().custo >= .004); r.s.encerrar();
});
teste('xai: criação da chave bloqueada vira mensagem honesta', async () => {
  responder = async () => { throw new TypeError('Failed to fetch'); }; const r = subir({ motor: 'xai' }); await espera(() => r.erros.length);
  assert.deepEqual(pedidos.map(p => new URL(p.url).host), ['api.grok.com', 'api.x.ai']); assert.match(r.erros[0].message, /xAI pode aceitar esse pedido só de um servidor/); assert.equal(WS.todos.length, 0); assert.equal(r.estados.at(-1), 'encerrado');
});
teste('xai: vozes buscadas em tempo de execução', async () => {
  responder = async () => json({ voices: [{ voice_id: 'eve', name: 'Eve', language: 'multi' }, { voice_id: 'leo', name: 'Leo' }] }); assert.deepEqual(J((await TR.carregarVozes('xai')).map(v => v.id)), ['eve', 'leo']);
});

/* ---------- geral ---------- */
teste('microfone negado, sem chave, encerrar no meio e trilha emprestada', async () => {
  w.negar = true; let r = subir({ motor: 'gemini' }); await espera(() => r.erros.length); w.negar = false; assert.equal(r.erros[0].codigo, 'permissao'); assert(r.erros[0] instanceof CA.ErroIA); assert.equal(r.erros[0].causa, 'negado'); assert.match(r.erros[0].message, /microfone/i); assert.equal(WS.todos.length, 0);
  CA.chaves.tirar('gemini'); r = subir({ motor: 'gemini' }); await espera(() => r.erros.length); assert.equal(r.erros[0].codigo, 'chave'); CA.chaves.set('gemini', CHAVE.gemini);
  r = subir({ motor: 'gemini' }); r.s.encerrar(); await nada(30); assert.deepEqual(r.estados, ['conectando', 'encerrado']); assert.equal(WS.todos.length, 0); assert.equal(r.erros.length, 0); assert.equal(CA.voz.audio.aberto(), false);
  const t = await CA.voz.audio.abrir(); r = subir({ motor: 'gemini', trilha: t, aoReceberWS: okGemini }); await r.s.pronta; r.s.mudo(true); r.s.encerrar(); assert.equal(t.readyState, 'live', 'quem abriu é quem fecha'); assert.equal(t.enabled, true); CA.voz.audio.fechar();
});
teste('sem internet espera a volta', async () => {
  const r = subir({ motor: 'gemini', aoReceberWS: okGemini }); await r.s.pronta; await nada(20); Ctx.ultimo.falar(50);
  Object.defineProperty(w.navigator, 'onLine', { configurable: true, value: false }); ultimo().cai(1006); await nada(900); assert.equal(WS.todos.length, 1); assert.equal(r.s.estado(), 'reconectando'); assert.equal(r.erros.length, 0);
  Object.defineProperty(w.navigator, 'onLine', { configurable: true, value: true }); w.dispatchEvent(new w.Event('online')); await espera(() => r.s.estado() === 'ouvindo'); assert.equal(WS.todos.length, 2); r.s.encerrar();
});
teste('sem CA.voz.audio usa a versão mínima', async () => {
  const guarda = CA.voz.audio; CA.voz.audio = null; try {
    const r = subir({ motor: 'gemini', aoReceberWS: okGemini }); await r.s.pronta; const ws = ultimo(), c = Ctx.ultimo; c.falar(200); assert.equal(Buffer.from(ws.de('realtimeInput')[0].realtimeInput.audio.data, 'base64').length, 1280);
    ws.chega({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: pcm(500) } }] } } }); assert.equal(r.s.estado(), 'falando'); assert(r.s.nivelSaida() > 0); ws.chega({ serverContent: { turnComplete: true } }); c.andar(1); assert.equal(r.s.estado(), 'ouvindo'); r.s.encerrar(); assert.equal(c.state, 'closed');
  } finally { CA.voz.audio = guarda; }
});
teste('a chave nunca aparece em log, aviso, estado ou erro', () => {
  const tudo = diario.join('\n'); for (const s of ['segredo/gemini', 'segredo%2Fgemini', 'SEGREDOopenai', 'SEGREDOgrok', 'SEGREDOtemporario', 'ek_temporaria']) assert(!tudo.includes(s), s);
  assert.deepEqual(amb.erros, []);
});

let ruins = 0; for (const [nome, fn] of T) { try { await fn(); console.log('ok  ' + nome); } catch (e) { ruins++; console.log('FALHOU  ' + nome + '\n' + (e.stack || e)); } }
console.log(ruins ? ruins + ' falha(s)' : 'tudo certo: ' + T.length + ' testes'); process.exit(ruins ? 1 : 0);
