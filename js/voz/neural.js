/* Murmelyn: voz realista que roda no aparelho, de graça e sem chave (CA.voz.neural).
   Modelo Supertonic 3, da Supertone (código MIT, pesos OpenRAIL-M), pelo ONNX Runtime Web (MIT). Dez vozes, 31 idiomas, português entre eles.
   São uns 420 MB, baixados uma vez, só quando a pessoa pede, e guardados no IndexedDB deste navegador. Depois não precisa de internet
   e o texto não sai do aparelho. Tudo roda num trabalhador à parte, então a tela não trava enquanto a voz é feita.

   situacao() -> 'nada'|'baixando'|'pronta'|'erro'   baixar()  cancelar()  apagar()   boa() -> foi medida e fala mais rápido que o tempo real
   linha(soltos, aoMudar) -> linha dos ajustes      sintetizar(texto, {voz, vel, tom, idioma, sinal}) -> {bytes, taxa}
   Preferências: voz.qualidade ('rapida'|'media'|'alta'), voz.tom, voz.neural {versao, rapidez, meio} */
'use strict';
(function (CA) {
  const U = CA.util, el = U.el, V = CA.voz, T0 = 'voz:neural', { Erro } = V, pref = k => CA.prefs.get('voz.' + k);
  const VERSAO = 1, ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/', CASAS = ['https://huggingface.co/supertone-oss-archive/supertonic-3/resolve/main/', 'https://huggingface.co/Supertone/supertonic-3/resolve/main/'];
  const IDS = ['F1', 'F2', 'F3', 'F4', 'F5', 'M1', 'M2', 'M3', 'M4', 'M5'], IDIOMAS = new Set('en ko ja ar bg cs da de el es et fi fr hi hr hu id it lt lv nl pl pt ro ru sk sl sv tr uk vi'.split(' '));
  /* peso em MB, para a barra andar certo antes de o servidor dizer o tamanho */
  const ARQUIVOS = [[ORT + 'ort.webgpu.min.js', 'ort.js', .4], [ORT + 'ort-wasm-simd-threaded.jsep.mjs', 'ort.mjs', .1], [ORT + 'ort-wasm-simd-threaded.jsep.wasm', 'ort.wasm', 22],
    ['onnx/tts.json', 'tts.json', .1], ['onnx/unicode_indexer.json', 'letras.json', .3], ['onnx/duration_predictor.onnx', 'duracao', 3.7], ['onnx/text_encoder.onnx', 'texto', 36.4], ['onnx/vocoder.onnx', 'onda', 101], ['onnx/vector_estimator.onnx', 'som', 257],
    ...IDS.map(v => [`voice_styles/${v}.json`, 'voz-' + v, .3])], TOTAL = ARQUIVOS.reduce((s, a) => s + a[2], 0);
  const PASSOS = { rapida: 5, media: 8, alta: 14 };

  /* ---------- o trabalhador: vira texto e roda isolado, então não usa nada de fora ---------- */
  const OPERARIO = function () {
    let bd, ort, cfg, letras, S = {}, vozes = {}, meio = '', aborto = null, fila = Promise.resolve();
    const abrir = () => bd || (bd = new Promise((ok, no) => { const r = indexedDB.open('murmelyn-voz', 1); r.onupgradeneeded = () => r.result.createObjectStore('arquivos'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
    const tx = async (modo, f) => { const d = await abrir(); return new Promise((ok, no) => { const t = d.transaction('arquivos', modo), r = f(t.objectStore('arquivos')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error || r.error); }); };
    const ler = k => tx('readonly', s => s.get(k)), por = (k, v) => tx('readwrite', s => s.put(v, k));
    async function baixar({ arquivos, casas }) {
      aborto = new AbortController(); let feito = 0; const avisa = n => postMessage({ t: 'andou', mb: feito + n });
      for (const [onde, nome, mb] of arquivos) {
        if (await ler(nome)) { feito += mb; avisa(0); continue; } let falha = null, pronto = false;
        for (const url of /^https:/.test(onde) ? [onde] : casas.map(c => c + onde)) {
          try {
            const r = await fetch(url, { signal: aborto.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error('HTTP ' + r.status);
            const total = +r.headers.get('content-length') || 0, l = r.body.getReader(), ps = []; let n = 0, tick = 0;
            for (;;) { const { done, value } = await l.read(); if (done) break; ps.push(value); n += value.length; if (Date.now() - tick > 200) { tick = Date.now(); avisa(Math.min(mb, n / 1e6)); } }
            if (!n || (total && !r.headers.get('content-encoding') && n !== total)) throw new Error('incompleto'); await por(nome, new Blob(ps)); pronto = true; break;
          } catch (e) { if (aborto.signal.aborted) throw e; falha = e; if (e && e.name === 'QuotaExceededError') throw e; }
        }
        if (!pronto) throw falha; feito += mb; avisa(0);
      }
    }
    async function ligar(so) {
      if (S.som) return meio; const b = async n => { const x = await ler(n); if (!x) throw new Error('falta ' + n); return x; }, u = async (n, tipo) => URL.createObjectURL(new Blob([await b(n)], { type: tipo }));
      if (!ort) { importScripts(await u('ort.js', 'text/javascript')); ort = self.ort; ort.env.wasm.wasmPaths = { mjs: await u('ort.mjs', 'text/javascript'), wasm: await u('ort.wasm', 'application/wasm') }; ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1; ort.env.logLevel = 'error'; }
      cfg = JSON.parse(await (await b('tts.json')).text()); letras = JSON.parse(await (await b('letras.json')).text());
      let gpu = false; try { gpu = so !== 'wasm' && !!(navigator.gpu && await navigator.gpu.requestAdapter()); } catch (e) { /* sem placa */ }
      for (const m of gpu ? ['webgpu', 'wasm'] : ['wasm']) {
        try { const n = {}; for (const k of ['duracao', 'texto', 'som', 'onda']) n[k] = await ort.InferenceSession.create(await (await b(k)).arrayBuffer(), { executionProviders: [m], graphOptimizationLevel: 'all' }); S = n; return (meio = m); } catch (e) { if (m === 'wasm') throw e; }
      }
    }
    async function estilo(id) {
      if (vozes[id]) return vozes[id]; const j = JSON.parse(await (await ler('voz-' + id)).text()), t = x => new ort.Tensor('float32', Float32Array.from(x.data.flat(Infinity)), [1, x.dims[1], x.dims[2]]); return (vozes[id] = { ttl: t(j.style_ttl), dp: t(j.style_dp) });
    }
    /* mesma preparação do exemplo oficial, sem as trocas que só servem para o inglês */
    function preparar(t, lang) {
      t = t.normalize('NFKD').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]+/gu, '').replace(/[–‑—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’´`]/g, "'").replace(/[_[\]|/#→←]/g, ' ').replace(/[♥☆♡©\\]/g, '').replace(/ ([,.!?;:'])/g, '$1').replace(/"{2,}/g, '"').replace(/'{2,}/g, "'").replace(/\s+/g, ' ').trim();
      if (!/[.!?;:,'")\]}…»]$/.test(t)) t += '.'; return `<${lang}>${t}</${lang}>`;
    }
    async function falar({ texto, idioma, voz, vel, passos }) {
      const st = await estilo(voz), t = preparar(texto, idioma), n = t.length, ids = new BigInt64Array(n); for (let i = 0; i < n; i++) { const c = t.codePointAt(i); ids[i] = BigInt(c < letras.length ? letras[c] : -1); }
      const Ten = (tipo, d, f) => new ort.Tensor(tipo, d, f), text_ids = Ten('int64', ids, [1, n]), text_mask = Ten('float32', new Float32Array(n).fill(1), [1, 1, n]);
      const dur = Number((await S.duracao.run({ text_ids, style_dp: st.dp, text_mask })).duration.data[0]) / vel, text_emb = (await S.texto.run({ text_ids, style_ttl: st.ttl, text_mask })).text_emb;
      const taxa = cfg.ae.sample_rate, am = Math.floor(dur * taxa), bloco = cfg.ae.base_chunk_size * cfg.ttl.chunk_compress_factor, L = Math.max(1, Math.ceil(am / bloco)), D = cfg.ttl.latent_dim * cfg.ttl.chunk_compress_factor;
      let x = new Float32Array(D * L); for (let i = 0; i < x.length; i++) x[i] = Math.sqrt(-2 * Math.log(Math.max(1e-4, Math.random()))) * Math.cos(2 * Math.PI * Math.random());
      const latent_mask = Ten('float32', new Float32Array(L).fill(1), [1, 1, L]), total_step = Ten('float32', new Float32Array([passos]), [1]);
      for (let p = 0; p < passos; p++) x = Float32Array.from((await S.som.run({ noisy_latent: Ten('float32', x, [1, D, L]), text_emb, style_ttl: st.ttl, latent_mask, text_mask, current_step: Ten('float32', new Float32Array([p]), [1]), total_step })).denoised_latent.data);
      const o = (await S.onda.run({ latent: Ten('float32', x, [1, D, L]) })).wav_tts.data; return { onda: Float32Array.from(o.subarray(0, Math.min(o.length, am || o.length))), taxa };
    }
    const FAZ = { baixar, ligar: async () => ({ meio: await ligar() }), falar: async m => { await ligar(); return falar(m); },
      medir: async m => { let k = await ligar(); const vez = async () => { await falar({ ...m, texto: 'Oi.' }); const t = performance.now(), r = await falar(m); return r.onda.length / r.taxa / ((performance.now() - t) / 1000); }; let v; try { v = await vez(); } catch (e) { if (k === 'wasm') throw e; S = {}; k = await ligar('wasm'); v = await vez(); } return { meio: k, rapidez: v }; },
      apagar: async () => { S = {}; vozes = {}; await tx('readwrite', s => s.clear()); } };
    onmessage = ({ data: m }) => {
      if (m.t === 'parar') { if (aborto) aborto.abort(); return; }
      const f = async () => { try { const r = await FAZ[m.t](m) || {}; postMessage({ id: m.id, r }, r.onda ? [r.onda.buffer] : []); } catch (e) { postMessage({ id: m.id, erro: String(e && e.name === 'QuotaExceededError' ? 'espaco' : aborto && aborto.signal.aborted && m.t === 'baixar' ? 'parou' : e && e.message || e) }); } };
      if (m.t === 'baixar') f(); else fila = fila.then(f);
    };
  };
  let w = null, seq = 0; const espera = new Map();
  function operario() {
    if (w) return w; const u = URL.createObjectURL(new Blob(['(' + CA.idioma.dentro(OPERARIO.toString()) + ')()'], { type: 'text/javascript' })); w = new Worker(u);
    w.onmessage = ({ data: m }) => { if (m.t === 'andou') { estado.mb = m.mb; CA.bus.emit(T0); return; } const p = espera.get(m.id); if (!p) return; espera.delete(m.id); m.erro ? p.no(new Error(m.erro)) : p.ok(m.r); };
    w.onerror = e => { const f = new Error(e.message || 'a voz parou'); for (const p of espera.values()) p.no(f); espera.clear(); w?.terminate(); w = null; }; return w;
  }
  const pedir = (t, dados = {}) => new Promise((ok, no) => { const id = ++seq; espera.set(id, { ok, no }); try { operario().postMessage({ t, id, ...dados }); } catch (e) { espera.delete(id); no(e); } });

  /* ---------- situação ---------- */
  const estado = { que: 'nada', mb: 0, erro: '' }, dados = () => { const d = pref('neural'); return d && d.versao === VERSAO ? d : null; };
  const temSuporte = () => typeof Worker === 'function' && typeof WebAssembly === 'object' && !!window.indexedDB, pronta = () => temSuporte() && !!dados();
  const situacao = () => estado.que === 'nada' && pronta() ? 'pronta' : estado.que, boa = () => pronta() && dados().rapidez >= 1.25 && serve(V.idiomaAgora());
  const base = i => String(i || 'pt').slice(0, 2).toLowerCase(), serve = i => IDIOMAS.has(base(i)), mudar = o => { Object.assign(estado, o); CA.bus.emit(T0); };
  /* a licença do modelo traz regras de uso, e elas valem para quem usa a voz: a pessoa vê antes de baixar */
  const LICENCA = 'https://huggingface.co/supertone-oss-archive/supertonic-3/blob/main/LICENSE';
  const concordar = () => CA.ui.confirmar({ titulo: T('Antes de baixar a voz'), sim: T('Concordo e quero baixar'), texto: T('A voz é o modelo Supertonic 3, da Supertone, com a licença OpenRAIL-M. Ela é de graça e tem regras: não pode ser usada para enganar, se passar por alguém, assediar ou quebrar a lei. Ao publicar um áudio, diga que a voz é de IA.'), corpo: el('p', el('a', { href: LICENCA, target: '_blank', rel: 'noopener noreferrer' }, T('Ler a licença inteira'))) });
  async function baixar() {
    if (estado.que === 'baixando') return; mudar({ que: 'baixando', mb: 0, erro: '' }); try { await navigator.storage?.persist?.(); } catch (e) { /* o navegador decide */ }
    try {
      await pedir('baixar', { arquivos: ARQUIVOS, casas: CASAS }); mudar({ que: 'medindo' }); const m = await pedir('medir', { texto: 'Pronto, a voz nova já está funcionando neste aparelho.', idioma: 'pt', voz: 'F1', vel: 1, passos: PASSOS.media });
      CA.prefs.set('voz.neural', { versao: VERSAO, rapidez: Math.round(m.rapidez * 100) / 100, meio: m.meio }); mudar({ que: 'nada' }); return true;
    } catch (e) { console.warn('[voz realista]', e); mudar(e.message === 'parou' ? { que: 'nada' } : { que: 'erro', erro: e.message === 'espaco' ? T('Não há espaço livre neste aparelho para guardar a voz.') : navigator.onLine === false ? T('A internet caiu. O que já baixou fica guardado: é só tentar de novo.') : /fetch|network|HTTP|incompleto/i.test(e.message) ? T('Não consegui baixar agora. O que já veio fica guardado: é só tentar de novo.') : T('A voz baixou, mas não funcionou neste navegador. Tente no Chrome ou no Edge atualizados.') }); return false; }
  }
  const cancelar = () => w?.postMessage({ t: 'parar' });
  async function apagar() { CA.prefs.set('voz.neural', null); if (pref('leitor') === 'neural') CA.prefs.set('voz.leitor', 'auto'); try { await pedir('apagar'); } catch (e) { console.warn(e); } w?.terminate(); w = null; mudar({ que: 'nada' }); }

  /* ---------- som ---------- */
  /* O tom muda tocando a onda mais depressa; a fala é pedida mais lenta na mesma medida, então a duração não muda.
     Tira o silêncio das pontas e põe uma pausa do tamanho da pontuação: é o que faz as frases emendarem como gente. */
  function acabar(onda, taxa, tom, texto) {
    let a = 0, b = onda.length; while (a < b && Math.abs(onda[a]) < .006) a++; while (b > a && Math.abs(onda[b - 1]) < .006) b--; const folga = Math.round(taxa * .025); a = Math.max(0, a - folga); b = Math.min(onda.length, b + folga * 2);
    const pausa = /[.!?…]["')\]]*\s*$/.test(texto) ? .26 : /[;:]\s*$/.test(texto) ? .18 : .1, n = Math.max(0, Math.floor((b - a) / tom)), r = new Int16Array(n + Math.round(taxa * pausa));
    for (let i = 0; i < n; i++) { const p = a + i * tom, k = Math.floor(p), f = p - k, v = onda[k] * (1 - f) + (onda[k + 1] || 0) * f; r[i] = Math.max(-1, Math.min(1, v)) * 32767; } return new Uint8Array(r.buffer);
  }
  async function sintetizar(texto, { voz = 'F1', vel = 1, tom = Number(pref('tom')) || 1, idioma = V.idiomaAgora(), sinal } = {}) {
    if (!serve(idioma)) throw new Erro('modelo', T('A voz realista não fala este idioma.')); tom = U.limitar(tom, .8, 1.2); const parou = () => new Erro('cancelado', T('Cancelado.')); if (sinal?.aborted) throw parou();
    const p = pedir('falar', { texto, idioma: base(idioma), voz: IDS.includes(voz) ? voz : 'F1', vel: 1.05 * vel / tom, passos: PASSOS[pref('qualidade')] || PASSOS.media }), corta = new Promise((_, no) => sinal?.addEventListener('abort', () => no(parou()), { once: true })); p.catch(() => {}); corta.catch(() => {});
    let r; try { r = await Promise.race([p, corta]); } catch (e) { throw e.codigo ? e : new Erro('voz', T('A voz realista falhou neste aparelho.'), { detalhe: e.message }); } return { bytes: acabar(r.onda, r.taxa, tom, texto), taxa: r.taxa };
  }
  V.leitores.registrar({ id: 'neural', nome: T('Voz realista, no aparelho'), gratis: true, vel: true, bloco: 0, custo: T('Grátis, sem limite. O texto não sai do aparelho.'), disponivel: () => pronta() && serve(V.idiomaAgora()), falta: () => serve(V.idiomaAgora()) ? T('Baixe primeiro, na linha de cima.') : T('Não fala o idioma escolhido.'),
    vozes: async () => IDS.map((id, i) => ({ id, nome: i < 5 ? T`Feminina ${i + 1}` : T`Masculina ${i - 4}`, nota: '' })), async *sintetizar(texto, o) { const r = await sintetizar(texto, o); yield { tipo: 'pcm', ...r }; } });
  CA.bus.on('voz:estado', e => { if (e.estado === 'conectando' && V.leitores.atual()?.id === 'neural') pedir('ligar').catch(() => {}); });      // esquenta enquanto a pessoa ainda vai falar

  /* ---------- ajustes ---------- */
  function linha(soltos, aoMudar) {
    const u = CA.ui, casa = el('div.voz-neural'); let antes = '';
    const pintar = () => {
      const s = situacao(); if (s === 'baixando' && antes === s) { const p = Math.min(100, estado.mb / TOTAL * 100); casa.querySelector('.voz-neural-barra i').style.width = p + '%'; casa.querySelector('.voz-neural-n').textContent = T`${U.num(Math.round(estado.mb))} de ${Math.round(TOTAL)} MB`; return; }
      const mudou = antes !== s; antes = s; const txt = (t, ...x) => el('div', el('strong', T('Voz realista grátis')), el('p', t), ...x);
      if (!temSuporte()) casa.replaceChildren(txt(T('Este navegador não consegue rodar a voz no aparelho.')));
      else if (s === 'baixando') casa.replaceChildren(txt(T('Baixando. Pode continuar usando o app.'), el('div.voz-neural-barra', el('i')), el('small.voz-neural-n')), u.botao({ texto: T('Parar'), tam: 'p', fazer: cancelar }));
      else if (s === 'medindo') casa.replaceChildren(txt(T('Testando neste aparelho')), u.girando(18));
      else if (s === 'pronta') { const d = dados(), lenta = d.rapidez < 1.25; casa.replaceChildren(txt(lenta ? T('Instalada, mas este aparelho faz a fala mais devagar do que ela toca. Vai haver pausas entre as frases.') : T`Instalada. Este aparelho faz a fala ${U.num(d.rapidez, 1)} vezes mais rápido do que ela toca.`,
        u.escolha({ rotulo: T('Qualidade'), tam: 'p', opcoes: [{ valor: 'rapida', nome: T('Mais rápida') }, { valor: 'media', nome: T('Equilibrada') }, { valor: 'alta', nome: T('Mais natural') }], valor: pref('qualidade'), aoMudar: v => CA.prefs.set('voz.qualidade', v) })),
        u.botao({ texto: T('Apagar'), tam: 'p', tipo: 'quieto', fazer: async () => { if (await u.confirmar({ titulo: T('Apagar a voz realista?'), texto: T('Libera uns 420 MB. Para usar de novo, será preciso baixar outra vez.'), sim: T('Apagar'), perigo: true })) apagar(); } })); }
      else casa.replaceChildren(txt(s === 'erro' ? estado.erro : CA.amb.celular ? T('Dez vozes que soam como gente. São 420 MB, baixados uma vez, melhor no Wi-Fi. Em celular mais simples pode ficar lenta.') : T('Dez vozes que soam como gente, sem chave e sem limite. São 420 MB, baixados uma vez e guardados neste navegador.')), u.botao({ texto: s === 'erro' ? T('Tentar de novo') : T('Baixar'), icone: 'baixar', tam: 'p', fazer: async () => { if (await concordar() && await baixar() && boa()) { CA.prefs.set('voz.leitor', 'neural'); u.aviso(T('Voz realista pronta.'), { tipo: 'ok' }); } } }));
      if (mudou) aoMudar?.();
    };
    pintar(); soltos.push(CA.bus.on(T0, pintar)); return casa;
  }
  V.neural = { situacao, pronta, boa, baixar, cancelar, apagar, sintetizar, linha, _: { acabar, OPERARIO, ARQUIVOS, estado } };
})(window.CA);
