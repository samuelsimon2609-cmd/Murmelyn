/* Murmelyn: voz direta em tempo real (a própria IA ouve e fala, sem passar por texto).
   Três motores com a mesma cara: Gemini Live (WebSocket), OpenAI Realtime (WebRTC, com WebSocket de reserva)
   e Grok voz (chave temporária e WebSocket).

   CA.voz.tempoReal
     motores() -> [{id, nome, provId, resumo, modelos:[{id,nome,precoMinuto,precos}], vozes:[{id,nome,descricao}],
                    disponivel(), motivo(), certeza:'documentado'|'a confirmar', precoMinuto, precos:{ouvindo,falando}}]
       precoMinuto é número em US$ (média de uma conversa meio a meio, sem contar o histórico que cresce).
     motor(id)              -> um deles
     await carregarVozes(id)-> lista de vozes atualizada (só o Grok precisa buscar)
     conectar(opcoes)       -> sessao, na hora (chame dentro do clique, para o navegador liberar o som)

   opcoes: motor, modelo, voz, idioma ('pt-BR'), instrucoes, historico ([{papel,texto}] ou nós da conversa),
           busca (bool, pesquisa na web no Gemini e no Grok), raciocinio ('baixo'...), silencioMs,
           porVoz (bool: a voz da pessoa interrompe a IA; o padrão vem de CA.voz.audio.interrupcao()),
           trilha (MediaStreamTrack ou MediaStream já aberto; quem abriu é quem fecha),
           audio (substitui CA.voz.audio)
     aoEstado(estado, {motivo})        conectando | ouvindo | pensando | falando | reconectando | encerrado
     aoNivel(microfone, voz)           dois números de 0 a 1, a cada quadro
     aoVoce(texto, final, meta)        texto acumulado da fala; meta = {id, ordem}
     aoIA(texto, final, meta)          idem; meta = {id, ordem, interrompido, ouvido}
       A mesma fala pode chegar outra vez com final=true (a transcrição atrasou, ou foi interrompida): vale a última.
       Use meta.ordem para ordenar: a transcrição da pessoa pode chegar depois do começo da resposta.
     aoInterromper()                   a pessoa cortou a fala da IA
     aoUso(uso)                        {entrada, cache, saida, raciocinio, custo, segundos, estimado:true}, total da sessão
     aoFonte({titulo,url})             fontes da busca (Gemini)
     aoAviso(texto)                    algo falhou e a conversa segue
     aoErro(CA.ErroIA)                 a conversa acabou por erro; em seguida vem o estado 'encerrado'

   sessao: pronta (Promise; falha com ErroIA), mudo(bool), enviarTexto(t), interromper(), encerrar(),
           nivelSaida(), nivelEntrada(), estado(), uso(), turnos(), transporte(), motor, modelo, voz

   A chave nunca vai para log nem para mensagem de erro: todo texto de fora passa por limpar(). */
(function (CA) {
  'use strict';
  CA.voz = CA.voz || {};

  /* ---------- motores ---------- */
  const voz = (id, descricao, recomendada) => ({ id, nome: id[0].toUpperCase() + id.slice(1), descricao: descricao || '', recomendada: !!recomendada });
  const modelo = (id, nome, ouvindo, falando, extra) => ({ id, nome, precoMinuto: +((ouvindo + falando) / 2).toFixed(4), precos: { ouvindo, falando }, ...extra });
  const VOZES_GEMINI = 'Kore firme|Puck animada|Zephyr clara|Charon informativa|Fenrir empolgada|Leda jovem|Orus firme|Aoede leve|Callirrhoe tranquila|Autonoe clara|Enceladus sussurrada|Iapetus nítida|Umbriel tranquila|Algieba suave|Despina suave|Erinome nítida|Algenib rouca|Rasalgethi informativa|Laomedeia animada|Achernar macia|Alnilam firme|Schedar equilibrada|Gacrux madura|Pulcherrima direta|Achird amigável|Zubenelgenubi casual|Vindemiatrix gentil|Sadachbia viva|Sadaltager culta|Sulafat calorosa'
    .split('|').map((x, i) => voz(x.split(' ')[0], x.split(' ')[1], i === 0));

  /* preço em US$ por 1 milhão de tokens: t = texto, a = áudio, i = imagem */
  const PRECO_GEMINI = { ent: { t: .75, a: 3, i: 1 }, sai: { t: 4.5, a: 12 } };
  const PRECO_OPENAI = {
    'gpt-realtime-2.1': { ent: { t: 4, a: 32, i: 5 }, cache: { t: .4, a: .4, i: .5 }, sai: { t: 24, a: 64 } },
    'gpt-realtime-2.1-mini': { ent: { t: .6, a: 10, i: .8 }, cache: { t: .06, a: .3, i: .08 }, sai: { t: 2.4, a: 20 } }
  };
  const TRANSCRICAO_MIN = .0045;             // gpt-transcribe, US$ por minuto
  const XAI_MIN = .08, XAI_TEXTO = .004;     // Grok cobra por minuto de conexão e por texto enviado

  const MOTORES = [
    {
      id: 'gemini', nome: 'Gemini Live', provs: ['gemini', 'google'], certeza: 'documentado',
      resumo: T('Tem cota grátis no Google AI Studio. O áudio vai direto do navegador para o Google.'),
      modelos: [
        modelo('gemini-live-1', 'Gemini Live 1', .005, .018, { recomendado: true, pensa: true }),
        modelo('gemini-4-live', 'Gemini 4 Live', .005, .018, { pensa: true, historico: true }),
        modelo('gemini-3.8-live', 'Gemini 3.8 Live', .005, .018, { historico: true })
      ],
      vozes: VOZES_GEMINI
    },
    {
      id: 'openai', nome: 'OpenAI Realtime', provs: ['openai'], certeza: 'documentado',
      resumo: T('Precisa de crédito na conta da OpenAI. O preço por minuto sobe em conversas longas.'),
      modelos: [
        modelo('gpt-realtime-2.1-mini', 'GPT Realtime 2.1 mini', .006, .024, { recomendado: true, pensa: true }),
        modelo('gpt-realtime-2.1', 'GPT Realtime 2.1', .019, .077, { pensa: true })
      ],
      vozes: [voz('marin', 'recomendada', true), voz('cedar', 'recomendada'), ...'alloy ash ballad coral echo sage shimmer verse'.split(' ').map(v => voz(v))]
    },
    {
      id: 'xai', nome: T('Grok voz'), provs: ['xai', 'grok'], certeza: 'a confirmar',
      resumo: T('Cobra por minuto de conexão. A xAI pode recusar o acesso direto do navegador.'),
      modelos: [modelo('grok-voice-latest', 'Grok Voice', XAI_MIN, XAI_MIN, { recomendado: true })],
      vozes: [voz('eve', '', true)]
    }
  ];
  const provDe = m => m.provs.find(p => CA.chaves.tem(p)) || m.provs.find(p => CA.provedores?.get?.(p)) || m.provs[0];
  function motivoDe(m) {
    if (!CA.chaves.tem(provDe(m))) return T('Falta a chave de API.');
    if (!window.WebSocket) return T('Este navegador não tem conexão em tempo real.');
    if (!navigator.mediaDevices?.getUserMedia) return T('Este navegador não libera o microfone nesta página.');
    return '';
  }
  function vista(m) {
    const p = m.modelos.find(x => x.recomendado) || m.modelos[0];
    return {
      id: m.id, nome: m.nome, provId: provDe(m), resumo: m.resumo, certeza: m.certeza,
      modelos: m.modelos.map(x => ({ ...x })), vozes: m.vozes.map(x => ({ ...x })),
      precoMinuto: p.precoMinuto, precos: p.precos, disponivel: () => !motivoDe(m), motivo: () => motivoDe(m)
    };
  }

  /* ---------- erros ---------- */
  class ErroReserva extends Error { constructor(codigo, mensagem, extra) { super(mensagem); this.name = 'ErroIA'; this.codigo = codigo; this.mensagem = mensagem; Object.assign(this, extra); } }
  const erroIA = (codigo, mensagem, extra) => new (CA.ErroIA || ErroReserva)(codigo, mensagem, extra || {});
  function limpar(texto, segredos) {
    let t = String(texto ?? '');
    for (const s of segredos || []) if (s) for (const f of new Set([s, encodeURIComponent(s)])) t = t.split(f).join('[chave]');
    // reforço: qualquer coisa com cara de chave ou parâmetro secreto
    return t.replace(/(?:\b(?:sk-|ek[-_]|xai-|AIza|AQ\.)|api-key\.|client-secret\.)[-\w.*]{6,}/g, '[chave]').replace(/([?&](?:key|access_token|token)=)[^&\s"']+/gi, '$1[chave]').slice(0, 400);
  }
  const QUEM = { gemini: 'o Google', openai: 'a OpenAI', xai: 'a xAI' };
  /* transforma código HTTP, código do serviço ou motivo de fechamento em ErroIA */
  function mapear(motorId, { status, codigo, texto }, segredos) {
    const pt = CA.idioma.id === 'pt', q = pt ? QUEM[motorId] : QUEM[motorId].replace(/^[oa] /, ''), Q = q[0].toUpperCase() + q.slice(1), t = String(texto || ''), c = String(codigo || '');
    const extra = { detalhe: limpar([c, t].filter(Boolean).join(': '), segredos), status, provId: motorId };
    const novo = (cod, msg) => erroIA(cod, msg, extra);
    if (navigator.onLine === false) return novo('offline', T('Você está sem internet. Conecte e tente de novo.'));
    // no Google, "quota" quase sempre é o limite grátis do minuto ou do dia, e não falta de crédito
    const semSaldo = motorId === 'gemini' ? /credits?.{0,30}(deplet|exhaust|insufficient)|insufficient.{0,20}credit/i : /insufficient_quota|credit_balance|spend_limit|usage_limit_exceeded|billing|exceeded your current quota|\bcredits?\b/i;
    if (semSaldo.test(c + ' ' + t) || status === 402) return novo('saldo', T`Acabou o crédito ou o limite de gasto da sua conta. Veja o faturamento ${pt ? 'n' + q : T`em ${q}`} e tente de novo.`);
    if (/invalid_api_key|api[_ ]key[_ ](not[_ ]valid|invalid)|incorrect api key|invalid api key|reported as leaked|UNAUTHENTICATED/i.test(c + ' ' + t) || status === 401) return novo('chave', Q + T(' não aceitou esta chave. Confira em Provedores se ela está inteira e ativa.'));
    if (/model_not_found|not found for|is not supported for|does not exist|models?\/\S+ (is )?not (found|supported)/i.test(c + ' ' + t) || status === 404) return novo('modelo', T('Sua conta não tem acesso a este modelo de voz. Escolha outro modelo.'));
    if (/rate_limit|slow_down|RESOURCE_EXHAUSTED|too many|quota/i.test(c + ' ' + t) || status === 429) return novo('limite', Q + T(' pediu uma pausa: muitos pedidos ou cota do dia esgotada. Espere um pouco e tente de novo.'));
    if (/permission|forbidden|not (allowed|supported) in your (country|region)|unsupported_country|location is not supported/i.test(c + ' ' + t) || status === 403) return novo('permissao', Q + T(' recusou o acesso à voz com esta chave. Confira se a chave é válida e se a conta tem a voz liberada.'));
    if (/safety|content_filter|policy/i.test(c + ' ' + t)) return novo('filtro', Q + T(' interrompeu a conversa por causa das regras de conteúdo.'));
    if (/overloaded|unavailable|internal|server_error|try again/i.test(c + ' ' + t) || status >= 500) return novo('servidor', T`O serviço ${pt ? 'd' + q : q} está com problema agora. Tente de novo em alguns minutos.`);
    if (status === 400 || /invalid|unknown (name|parameter)|unsupported/i.test(c + ' ' + t)) return novo('formato', Q + T(' recusou a configuração da voz. Troque o modelo ou a voz e tente de novo.'));
    return novo('rede', T('Não consegui falar com ') + q + T('. Confira a chave, a internet e se alguma extensão bloqueia a conexão.'));
  }
  function erroMicrofone(e) {
    if (e?.name === 'ErroIA') return e;
    const n = e?.name || '', x = { detalhe: n };
    // js/voz/audio.js já explica o motivo para cada navegador; aqui só entra na mesma família de erro
    if (e?.codigo) return Object.assign(erroIA(e.codigo === 'cancelado' ? 'cancelado' : 'permissao', e.mensagem || e.message, { detalhe: e.detalhe || e.codigo }), { causa: e.codigo });
    if (e instanceof TypeError || e instanceof ReferenceError) return erroIA('desconhecido', T('A conversa por voz não abriu neste navegador. Atualize o navegador ou use outro motor de voz.'), { detalhe: String(e.message || '').slice(0, 200) });
    if (n === 'NotAllowedError' || n === 'SecurityError') return erroIA('permissao', T('O microfone está bloqueado. Libere no cadeado ao lado do endereço da página e tente de novo.'), x);
    if (n === 'NotFoundError' || n === 'OverconstrainedError') return erroIA('permissao', T('Não encontrei nenhum microfone. Conecte um e tente de novo.'), x);
    if (n === 'NotReadableError' || n === 'AbortError') return erroIA('permissao', T('O microfone está ocupado por outro programa. Feche o outro e tente de novo.'), x);
    return erroIA('permissao', T('Não consegui abrir o microfone neste navegador.'), x);
  }
  const TEMPORARIO = new Set(['rede', 'offline', 'servidor', 'desconhecido']);

  /* ---------- áudio: usa CA.voz.audio e, se faltar, uma versão mínima ---------- */
  function paraBase64(int16) {
    const b = new Uint8Array(int16.buffer, int16.byteOffset, int16.byteLength); let s = '';
    for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
    return btoa(s);
  }
  function deBase64(t) { const s = atob(t), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
  function medidor(ctx, origem) {
    const an = ctx.createAnalyser(); an.fftSize = 512; origem.connect(an); const b = new Float32Array(512);
    return { nivel() { an.getFloatTimeDomainData(b); let e = 0; for (const x of b) e += x * x; return Math.min(1, Math.sqrt(e / 512) * 4); }, parar() { try { origem.disconnect(an); } catch (e) { /* já solto */ } } };
  }
  /* captura simples com ScriptProcessor: antiga, mas existe em todo navegador e funciona em file:// */
  function capturaReserva(ctx, stream, taxa, aoPedaco) {
    const src = ctx.createMediaStreamSource(stream), sp = ctx.createScriptProcessor(1024, 1, 1), zero = ctx.createGain(); zero.gain.value = 0;
    const passo = ctx.sampleRate / taxa, lote = Math.round(taxa * .04); let pos = 0, soma = 0, n = 0, saida = new Int16Array(lote), i = 0;
    sp.onaudioprocess = ev => {
      const x = ev.inputBuffer.getChannelData(0);
      for (let k = 0; k < x.length; k++) {
        soma += x[k]; n++; pos++; if (pos < passo) continue;
        pos -= passo; saida[i++] = Math.max(-1, Math.min(1, soma / n)) * 32767; soma = 0; n = 0;
        if (i === lote) { const p = saida; saida = new Int16Array(lote); i = 0; aoPedaco(p); }
      }
    };
    src.connect(sp); sp.connect(zero); zero.connect(ctx.destination);
    return { parar() { sp.onaudioprocess = null; for (const no of [src, sp, zero]) try { no.disconnect(); } catch (e) { /* já solto */ } } };
  }
  /* mesmas funções de CA.voz.audio.tocador que este arquivo usa */
  class TocadorReserva {
    constructor(ctx) { this.ctx = ctx; this.fontes = new Set(); this.em = 0; this.aoVazio = null; this.ligar(); }
    ligar() { this.ganho = this.ctx.createGain(); this.ganho.connect(this.ctx.destination); this.med = medidor(this.ctx, this.ganho); }
    get tocando() { return this.fontes.size > 0; }
    restante() { return this.fontes.size ? Math.max(0, this.em - this.ctx.currentTime) : 0; }
    pcm(b, taxa) {
      const n = b.length >> 1; if (!n) return; const v = new DataView(b.buffer, b.byteOffset, b.byteLength), ab = this.ctx.createBuffer(1, n, taxa), f = ab.getChannelData(0);
      for (let i = 0; i < n; i++) f[i] = v.getInt16(i * 2, true) / 32768;
      const s = this.ctx.createBufferSource(); s.buffer = ab; s.connect(this.ganho);
      this.em = Math.max(this.em, this.ctx.currentTime + (this.fontes.size ? .02 : .12)); s.start(this.em); this.em += n / taxa; this.fontes.add(s);
      s.onended = () => { if (this.fontes.delete(s) && !this.fontes.size) this.aoVazio?.(); };
    }
    parar() { const g = this.ganho, l = [...this.fontes]; this.fontes.clear(); this.em = 0; this.med.parar(); l.forEach(s => { s.onended = null; try { s.stop(); } catch (e) { /* nem começou */ } }); g.disconnect(); this.ligar(); }
    nivel() { return this.tocando ? this.med.nivel() : 0; }
  }
  /* Sabe quanto de cada fala já saiu na caixa de som. É daqui que vem o audio_end_ms:
     sem ele, a IA acharia que a pessoa ouviu a resposta inteira. */
  class Fila {
    constructor(toc) { this.toc = toc; this.falas = new Map(); this.antes = toc.aoVazio; }
    set aoVazio(fn) { this.meuVazio = fn; this.toc.aoVazio = fn; }
    get tocando() { return this.toc.tocando; }
    tocar(bytes, taxa, id) { this.falas.set(id, (this.falas.get(id) || 0) + bytes.length / 2 / taxa * 1000); this.toc.pcm(bytes, taxa); }
    /* o que falta tocar pertence às últimas falas da fila */
    medir(id) {
      let falta = this.toc.restante() * 1000; const l = [...this.falas].reverse();
      for (const [k, ms] of l) { const f = Math.min(ms, falta); if (k === id) return { ouvidoMs: Math.floor(ms - f), totalMs: Math.floor(ms) }; falta -= f; }
      return { ouvidoMs: 0, totalMs: 0 };
    }
    pelaMetade() { return [...this.falas.keys()].map(id => ({ id, ...this.medir(id) })).filter(m => m.ouvidoMs < m.totalMs); }
    esvaziar() { this.falas.clear(); this.toc.parar(); }
    destruir() { if (this.toc.aoVazio !== this.meuVazio) return; this.toc.aoVazio = this.antes || null; this.esvaziar(); }   // se já é de outra conversa, não mexe
  }

  /* ---------- textos ---------- */
  const LINGUAS = { 'pt-BR': 'português do Brasil', 'pt-PT': 'português de Portugal', 'en-US': 'inglês', 'es-ES': 'espanhol', 'es-419': 'espanhol' };
  function nomeLingua(c) { if (LINGUAS[c]) return LINGUAS[c]; try { return new Intl.DisplayNames([CA.idioma.local], { type: 'language' }).of(c) || c; } catch (e) { return c; } }
  function textoDoNo(h) { return String(h.texto ?? (h.partes || []).filter(p => p.tipo === 'texto' || p.texto).map(p => p.texto).join('\n')).trim(); }
  function arrumarHistorico(lista, maxTurnos = 30, maxLetras = 12000) {
    const r = []; let n = 0;
    for (const h of [...(lista || [])].reverse()) {
      let t = textoDoNo(h); if (!t) continue; if (t.length > 2000) t = t.slice(0, 2000) + ' [...]';
      if (r.length >= maxTurnos || n + t.length > maxLetras) break;
      n += t.length; r.unshift({ papel: h.papel === 'user' ? 'user' : 'assistant', texto: t });
    }
    return r;
  }
  function montarInstrucoes(o, historico) {
    const p = [];
    if (o.idioma && o.idioma !== 'auto') p.push(`Responda sempre em ${nomeLingua(o.idioma)}, sem trocar de idioma, a menos que a pessoa peça.`);
    p.push('Esta é uma conversa por voz: fale de um jeito natural, em frases curtas, sem listas, sem markdown e sem ler endereços de sites.');
    if (o.instrucoes) p.push(String(o.instrucoes).trim());
    if (historico?.length) p.push('A conversa já começou. Continue de onde ela parou, sem repetir nem ler em voz alta o que está abaixo:\n' + historico.map(h => (h.papel === 'user' ? 'Pessoa: ' : T('Você: ')) + h.texto).join('\n'));
    return p.join('\n\n');
  }

  /* ---------- sessão: o que é igual nos três motores ---------- */
  const PRAZO = 12000, MAX_TENTATIVAS = 6;
  class Sessao {
    constructor(o) {
      this.o = { idioma: 'pt-BR', ...o };
      this.def = MOTORES.find(m => m.id === o.motor) || MOTORES.find(m => !motivoDe(m)) || MOTORES[0];
      this.motor = this.def.id; this.provId = provDe(this.def); this.chave = CA.chaves.get(this.provId); this.segredos = [this.chave];
      this.modelo = o.modelo || (this.def.modelos.find(m => m.recomendado) || this.def.modelos[0]).id;
      this.voz = (this.motor !== 'openai' || this.def.vozes.some(v => v.id === o.voz)) && o.voz || (this.def.vozes.find(v => v.recomendada) || this.def.vozes[0]).id;
      this._estado = ''; this.acabou = false; this._mudo = false; this.dormindo = false; this.tentativas = 0; this.jaConectou = false;
      this.falas = []; this.contador = 0; this.usos = new Map(); this.extraCusto = 0; this.segundos = 0; this.espera = []; this.travas = new Set(); this.lig = null;
      this.semCampos = new Set();                                   // campos que o servidor recusou nesta sessão
      this.pronta = new Promise((ok, no) => { this._ok = ok; this._no = no; }); this.pronta.catch(() => { /* quem quiser escuta */ });
    }
    avisar(nome, ...a) { const f = this.o[nome]; if (typeof f === 'function') try { f(...a); } catch (e) { console.error('[voz em tempo real]', nome, e?.name || ''); } }
    estado(e, extra) { if (e === undefined) return this._estado; if (this.acabou && e !== 'encerrado') return; if (e === this._estado) return; this._estado = e; this.avisar('aoEstado', e, extra || {}); }
    depois(ms, fn) { const t = setTimeout(() => { this.travas.delete(t); fn(); }, ms); this.travas.add(t); return t; }
    cancelar(t) { clearTimeout(t); this.travas.delete(t); return null; }
    erro(info) { return mapear(this.motor, info, this.segredos); }

    async iniciar() {
      this.estado('conectando');
      const A = this.A = this.o.audio || CA.voz.audio || null;
      try { this.ctx = (typeof A?.ctx === 'function' ? A.ctx() : null) || CA.sons?.ctx?.() || null; } catch (e) { this.ctx = null; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!this.ctx && AC) { this.ctx = new AC(); this.ctxMeu = true; }
      // libera o som ainda dentro do toque que chamou conectar()
      try { if (A?.destravar) A.destravar(); else this.ctx?.resume?.()?.catch?.(() => { /* tenta de novo ao voltar */ }); } catch (e) { /* ok */ }
      this.aoVoltar = () => { if (!document.hidden && this.ctx && this.ctx.state !== 'running') try { this.ctx.resume?.()?.catch?.(() => { /* ok */ }); } catch (e) { /* ok */ } };
      document.addEventListener('visibilitychange', this.aoVoltar);
      this.porVoz = this.o.porVoz ?? A?.interrupcao?.().porVoz ?? true;
      try {
        const falta = motivoDe(this.def);
        if (!this.chave) throw erroIA('chave', T('Falta a chave de API para usar ') + this.def.nome + T('. Adicione em Provedores.'), { provId: this.provId });
        if (!this.ctx) throw erroIA('desconhecido', T('Este navegador não toca áudio em tempo real.'));
        if (!window.WebSocket) throw erroIA('desconhecido', falta);
        this.fila = new Fila(A?.tocador || new TocadorReserva(this.ctx)); this.fila.aoVazio = () => this.talvezOuvir();
        await this.abrirMicrofone();
        if (this.acabou) return this.soltarMicrofone();
        this.animar();
        await this.conectar();
      } catch (e) { this.falhar(erroMicrofone(e)); }
    }

    /* ----- microfone ----- */
    async abrirMicrofone() {
      const t = this.o.trilha, A = this.A, faixa = t?.getAudioTracks ? t.getAudioTracks()[0] : t;
      this.daBase = !!A?.capturar && (!t || faixa === A.trilha?.());   // o microfone é o repartido por CA.voz.audio?
      if (this.daBase) {
        this.micMeu = !A.aberto?.(); if (this.micMeu) await A.abrir();
        if (this.acabou) return;
        this.stream = A.fluxo(); this.trilha = A.trilha(); this._mudo ? A.mudo(true) : A.mudo(false);
        this.soltarBus = [
          CA.bus.on('voz:trilha', nova => { this.stream = A.fluxo(); this.trilha = nova; this.lig?.trocarTrilha?.(nova); }),
          CA.bus.on('voz:mic', e => { if (e.estado === 'perdido') this.falhar(erroMicrofone(e.erro)); else if (e.estado === 'fechado') this.terminar(); })
        ];
        return;
      }
      if (!t && !navigator.mediaDevices?.getUserMedia) throw erroIA('permissao', T('Este navegador não libera o microfone nesta página.'));
      this.stream = t ? (t.getAudioTracks ? t : new MediaStream([t])) : await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      this.micMeu = !t; if (this.acabou) return;
      this.trilha = this.stream.getAudioTracks()[0]; this.trilha.enabled = !this._mudo;
      if (this.micMeu) this.trilha.onended = () => this.falhar(erroIA('permissao', T('O microfone foi desligado. Conecte de novo e comece outra conversa.')));
      try { this.origemMic = this.ctx.createMediaStreamSource(this.stream); this.medMic = medidor(this.ctx, this.origemMic); } catch (e) { this.medMic = null; }
    }
    ligarCaptura(taxa) {
      if (this.captura && this.taxa === taxa) return;
      this.captura?.parar(); this.taxa = taxa;
      this.captura = this.daBase ? this.A.capturar({ taxa, quadroMs: 40, aoQuadro: q => this.pedaco(q.pcm) }) : capturaReserva(this.ctx, this.stream, taxa, p => this.pedaco(p));
    }
    pedaco(p) {
      if (this.acabou || this._mudo) return;
      this.ultimoPedaco = Date.now();
      if (!this.porVoz && this.fila.tocando) p = new Int16Array(p.length);   // no iPhone a IA se ouviria e se cortaria sozinha: manda silêncio enquanto ela fala
      if (this.dormindo) this.acordar();
      if (this.lig?.pronto) return this.lig.audio(p);
      if (!this.jaConectou) return;                                 // antes da primeira conexão não guarda nada
      this.espera.push(p); this.esperaMs = (this.esperaMs || 0) + p.length / this.taxa * 1000;   // guarda até 6 s durante a reconexão
      while (this.esperaMs > 6000) this.esperaMs -= this.espera.shift().length / this.taxa * 1000;
    }
    soltarMicrofone() {
      this.captura?.parar(); this.captura = null; this.medMic?.parar(); this.medMic = null; try { this.origemMic?.disconnect(); } catch (e) { /* ok */ }
      this.soltarBus?.forEach(f => f()); this.soltarBus = null;
      const meu = this.micMeu; this.micMeu = false;                   // só fecha uma vez: outra conversa pode já ter aberto de novo
      if (this.daBase) { if (this._mudo) this.A.mudo(false); if (meu) this.A.fechar(); return; }
      if (this.trilha) { this.trilha.onended = null; if (!meu) this.trilha.enabled = true; }
      if (meu) this.stream?.getTracks().forEach(t => t.stop());
    }
    animar() {
      if (!this.o.aoNivel || !window.requestAnimationFrame) return;
      const q = () => { if (this.acabou) return; this.avisar('aoNivel', this.nivelEntrada(), this.nivelSaida()); this.raf = requestAnimationFrame(q); };
      this.raf = requestAnimationFrame(q);
    }
    nivelEntrada() { return this._mudo || this.acabou ? 0 : this.daBase ? this.A.nivel?.() || 0 : this.medMic?.nivel() || 0; }
    nivelSaida() { return this.acabou ? 0 : Math.max(this.lig?.nivelSaida?.() || 0, (this.A?.tocador ? this.A.nivelSaida?.() : this.fila?.toc.nivel()) || 0); }

    /* ----- conexão ----- */
    async conectar() {
      const Tipo = { gemini: LigacaoGemini, openai: LigacaoOpenAI, xai: LigacaoXai }[this.motor];
      const lig = this.lig = new Tipo(this);
      try { await lig.abrir(); } catch (e) {
        if (this.lig !== lig || this.acabou) return lig.fechar();
        lig.fechar(); return this.caiu(e?.codigo ? e : this.erro({ texto: e?.name || '' }), lig);
      }
      if (this.acabou || this.lig !== lig) return lig.fechar();
    }
    /* a ligação avisa quando o servidor aceitou a configuração */
    conectou(lig) {
      if (this.lig !== lig || this.acabou) return;
      this.trocaEm = this.cancelar(this.trocaEm); this.pessoaFalando = false;
      this.jaConectou = true; this.inicio = Date.now(); this.dormindo = false;
      this.depois(10000, () => { if (this.lig === lig) this.tentativas = 0; });   // só zera depois de provar que está estável
      if (lig.taxa) this.ligarCaptura(lig.taxa);
      const guardados = this.espera; this.espera = []; this.esperaMs = 0; if (lig.taxa) for (const p of guardados) lig.audio(p);
      if (this._mudo) lig.mudo(true);
      for (const f of this.falas) f.pendente = false;
      if (this.textoPendente) { const t = this.textoPendente; this.textoPendente = ''; this.estado('pensando'); lig.texto(t); } else this.estado('ouvindo');
      this._ok(this.publica);
    }
    /* queda de uma ligação que já tinha sido ou seria usada */
    caiu(erro, lig) {
      if (this.acabou || (lig && this.lig !== lig)) return;
      this.contarTempo(); this.lig = null; lig?.fechar(); this.cortarSom(true);
      if (!TEMPORARIO.has(erro.codigo)) return this.falhar(erro);
      // Parada por falta de som (mudo ou aba dormindo): não vale a pena reconectar para cair de novo.
      if (this.jaConectou && (this._mudo || (this.taxa && Date.now() - (this.ultimoPedaco || 0) > 60000)) && !this.textoPendente) { this.dormindo = true; return this.estado('ouvindo', { motivo: 'dormindo' }); }
      if (++this.tentativas > (this.jaConectou ? MAX_TENTATIVAS : 2)) return this.falhar(erro);
      this.reconectar(erro.mensagem);
    }
    reconectar(motivo) {
      this.estado(this.jaConectou ? 'reconectando' : 'conectando', { motivo });
      if (navigator.onLine === false) {                             // sem internet: espera ela voltar em vez de gastar tentativas
        const ir = () => { soltar(); this.tentativas = 0; if (!this.acabou && !this.lig) this.conectar(); };
        const soltar = this.semRede = () => { window.removeEventListener('online', ir); this.cancelar(t); this.semRede = null; };
        const t = this.depois(120000, () => { soltar(); this.falhar(erroIA('offline', T('Você ficou sem internet e a conversa por voz parou. Comece outra quando a conexão voltar.'))); });
        window.addEventListener('online', ir); return;
      }
      const ms = this.tentativas ? Math.min(8000, 400 * 2 ** (this.tentativas - 1)) * (.8 + Math.random() * .4) : 0;
      this.depois(ms, () => { if (!this.acabou && !this.lig) this.conectar(); });
    }
    /* o servidor vai encerrar em breve: troca numa pausa da conversa, ou à força no fim do prazo */
    agendarTroca(ms) {
      if (this.trocaEm) return;
      const lig = this.lig, trocar = () => { this.trocaEm = this.cancelar(this.trocaEm); if (this.acabou || this.lig !== lig) return; this.contarTempo(); this.lig = null; lig.fechar(); this.cortarSom(true); this.tentativas = 0; this.reconectar('troca'); };
      this.trocarJa = trocar; this.trocaEm = this.depois(Math.max(0, ms), trocar);
      if (this._estado === 'ouvindo' && !this.pessoaFalando) trocar();
    }
    dormir() { const l = this.lig; if (!l || this.acabou) return; this.contarTempo(); this.lig = null; l.fechar(); this.dormindo = true; this.estado('ouvindo', { motivo: 'dormindo' }); }
    acordar() { if (!this.dormindo || this.acabou) return; this.dormindo = false; this.tentativas = 0; this.reconectar('acordar'); }

    /* ----- falas ----- */
    novaFala(papel, ordem) { const n = ++this.contador, f = { id: papel[0] + n, ordem: ordem ?? n, papel, texto: '', final: false }; this.falas.push(f); return f; }
    emitir(f, final) {
      if (!f.texto.trim()) return;
      f.final = !!final; const meta = { id: f.id, ordem: f.ordem };
      if (f.papel === 'user') return this.avisar('aoVoce', f.texto.trim(), f.final, meta);
      this.avisar('aoIA', f.texto.trim(), f.final, { ...meta, interrompido: !!f.interrompido, ouvido: f.ouvido ?? (final ? f.texto.trim() : '') });
    }
    /* estima o trecho que saiu na caixa de som, para o histórico não guardar o que ninguém ouviu */
    marcarCorte(f, m) {
      if (!f) return; f.interrompido = true; const t = f.texto.trim(), r = m && m.totalMs ? m.ouvidoMs / m.totalMs : 1;
      f.ouvido = r >= 1 ? t : t.slice(0, Math.round(t.length * r)).replace(/\s+\S*$/, '');
    }
    historico() { return arrumarHistorico([...arrumarHistorico(this.o.historico), ...this.falas.filter(f => f.texto.trim() && !f.pendente).sort((a, b) => a.ordem - b.ordem).map(f => ({ papel: f.papel, texto: f.interrompido ? (f.ouvido ? f.ouvido + ' [interrompido]' : '') : f.texto }))]); }
    /* primeiro cala a caixa de som; só depois quem chamou fala com o servidor */
    cortarSom(quieto) { const tocava = this.fila?.tocando; if (tocava) this.fila.esvaziar(); if (tocava && !quieto) this.avisar('aoInterromper'); return tocava; }
    talvezOuvir() {
      if (this.acabou || !this.lig?.pronto || this.fila.tocando || this.lig.ocupado()) return;
      this.fila.falas.clear(); this.lig.fimDoSom?.(); this.estado('ouvindo'); if (this.trocaEm && !this.pessoaFalando) this.trocarJa();
    }

    /* ----- uso ----- */
    contarTempo() { if (this.inicio) { this.segundos += (Date.now() - this.inicio) / 1000; this.inicio = 0; } }
    uso() {
      const u = { entrada: 0, cache: 0, saida: 0, raciocinio: 0, custo: this.extraCusto, segundos: Math.round(this.segundos + (this.inicio ? (Date.now() - this.inicio) / 1000 : 0)), estimado: true };
      for (const x of this.usos.values()) for (const k of ['entrada', 'cache', 'saida', 'raciocinio', 'custo']) u[k] += x[k] || 0;
      if (this.motor === 'xai') u.custo += u.segundos / 60 * XAI_MIN;
      u.custo = +u.custo.toFixed(6); return u;
    }
    guardarUso(id, u) { this.usos.set(id, u); this.avisar('aoUso', this.uso()); }

    /* ----- comandos da pessoa ----- */
    mudo(v) {
      if (v === undefined) return this._mudo; v = !!v; if (v === this._mudo || this.acabou) return this._mudo;
      this._mudo = v; if (this.daBase) this.A.mudo(v); else if (this.trilha) this.trilha.enabled = !v;
      this.sonoMudo = this.cancelar(this.sonoMudo);
      if (v) { this.espera = []; this.esperaMs = 0; if (this.lig?.pronto) this.lig.mudo(true); if (this.motor === 'xai') this.sonoMudo = this.depois(120000, () => this.dormir()); }   // o Grok cobra até calado
      else if (this.dormindo) this.acordar(); else if (this.lig?.pronto) this.lig.mudo(false);
      return v;
    }
    enviarTexto(t) {
      t = String(t || '').trim(); if (!t || this.acabou) return false;
      const f = this.novaFala('user'); f.texto = t; this.emitir(f, true);
      if (this.lig?.pronto) { this.lig.texto(t); this.estado('pensando'); } else { this.textoPendente = [this.textoPendente, t].filter(Boolean).join('\n'); f.pendente = true; if (this.dormindo) this.acordar(); }
      return true;
    }
    interromper() { if (this.acabou || !this.lig?.pronto) return; this.lig.interromper(); if (this._estado !== 'encerrado') this.estado('ouvindo'); }
    encerrar() { this.terminar(); }
    falhar(e) { if (this.acabou) return; this.avisar('aoErro', e); this._no(e); this.terminar(); }
    terminar() {
      if (this.acabou) return; this.contarTempo(); this.acabou = true;
      for (const t of this.travas) clearTimeout(t); this.travas.clear(); this.semRede?.();
      if (this.raf) cancelAnimationFrame(this.raf); document.removeEventListener('visibilitychange', this.aoVoltar);
      const l = this.lig; this.lig = null; try { l?.fechar(); } catch (e) { /* já fechada */ }
      this.soltarMicrofone(); this.fila?.destruir(); if (this.ctxMeu) try { this.ctx.close?.(); } catch (e) { /* ok */ }
      this.espera = []; this.chave = '';
      for (const f of this.falas) if (!f.final) this.emitir(f, true);
      if (this.usos.size || this.segundos) this.avisar('aoUso', this.uso());
      this._no(erroIA('cancelado', T('A conversa por voz foi encerrada.'))); this.estado('encerrado');
    }
  }

  /* ---------- WebSocket comum ---------- */
  class LigacaoWS {
    constructor(s) { this.s = s; this.pronto = false; this.viva = true; }
    /* resolve quando a configuração for aceita; falha se fechar antes */
    ligar(url, protocolos) {
      return new Promise((ok, no) => {
        let ws; try { ws = protocolos ? new WebSocket(url, protocolos) : new WebSocket(url); } catch (e) {
          // o texto deste erro do navegador repete o endereço e o protocolo, onde a chave vai: não pode seguir adiante
          return no(erroIA('chave', T('A chave tem caracteres que não funcionam na conexão de voz. Copie de novo, sem espaços.'), { provId: this.s.motor }));
        }
        this.ws = ws; ws.binaryType = 'arraybuffer'; this.ok = ok; this.no = no;
        this.prazo = this.s.depois(PRAZO, () => { no(erroIA('rede', T('A conexão de voz demorou demais. Confira a internet e tente de novo.'), { provId: this.s.motor })); });
        ws.onopen = () => { if (this.viva) this.aoAbrir(); };
        ws.onmessage = ev => { if (this.viva) this.receber(ev.data); };
        ws.onerror = () => { /* o navegador não conta o motivo; o onclose vem em seguida */ };
        ws.onclose = ev => { if (!this.viva) return; const e = this.erroVisto || this.erroDeFechamento(ev); if (this.pronto) { this.pronto = false; this.s.caiu(e, this); } else no(e); };
      });
    }
    /* o JSON pode vir como texto ou como quadro binário (o Gemini faz isso) */
    async receber(d) {
      if (typeof d !== 'string') { if (typeof d?.arrayBuffer === 'function') d = await d.arrayBuffer(); d = new TextDecoder().decode(d); }
      let m; try { m = JSON.parse(d); } catch (e) { return; }
      if (this.viva) this.tratar(m);
    }
    enviar(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }
    audio(p) { if (this.ws && this.ws.bufferedAmount > 1e6) return; this.enviarAudio(paraBase64(p)); }   // rede lenta: perde som em vez de atrasar a conversa
    aprontar() { if (this.pronto || !this.viva) return; this.pronto = true; this.s.cancelar(this.prazo); this.ok(); this.s.conectou(this); }
    erroDeFechamento(ev) { return this.s.erro({ codigo: ev.code === 1011 ? 'server_error' : '', texto: ev.reason }); }
    fechar() { this.viva = false; this.pronto = false; this.s.cancelar(this.prazo); this.no?.(erroIA('cancelado', T('Conexão encerrada.'))); const ws = this.ws; this.ws = null; if (ws) { ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null; try { ws.close(1000); } catch (e) { /* já fechada */ } } }
  }

  /* ---------- Gemini Live ---------- */
  const URL_GEMINI = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=';
  class LigacaoGemini extends LigacaoWS {
    constructor(s) { super(s); this.taxa = 16000; this.respondendo = false; this.descartar = false; this.turno = 0; }
    info() { return this.s.def.modelos.find(m => m.id === this.s.modelo) || {}; }
    configuracao() {
      const s = this.s, o = s.o, sem = s.semCampos, info = this.info();
      this.retomando = !!s.alca; const hist = this.retomando ? [] : s.historico();
      this.semear = hist.length && info.historico && !sem.has('historyConfig') ? hist : null;   // o live-1 recusa turnos antigos: vão nas instruções
      const fala = { voiceConfig: { prebuiltVoiceConfig: { voiceName: s.voz } } }; if (o.idioma && o.idioma !== 'auto' && !sem.has('languageCode')) fala.languageCode = o.idioma;
      const ger = { responseModalities: ['AUDIO'], speechConfig: fala };
      if (info.pensa && !sem.has('thinkingConfig')) ger.thinkingConfig = { thinkingLevel: { baixo: 'LOW', medio: 'MEDIUM', alto: 'HIGH' }[o.raciocinio] || 'MINIMAL' };
      const setup = {
        model: 'models/' + s.modelo, generationConfig: ger,
        systemInstruction: { parts: [{ text: montarInstrucoes(o, this.semear ? null : hist) }] },
        inputAudioTranscription: o.idioma && o.idioma !== 'auto' && !sem.has('languageCodes') ? { languageCodes: [o.idioma] } : {},
        outputAudioTranscription: {},
        realtimeInputConfig: {
          automaticActivityDetection: { disabled: false, startOfSpeechSensitivity: 'START_SENSITIVITY_HIGH', endOfSpeechSensitivity: 'END_SENSITIVITY_HIGH', prefixPaddingMs: 200, silenceDurationMs: o.silencioMs || 600 },
          activityHandling: s.porVoz ? 'START_OF_ACTIVITY_INTERRUPTS' : 'NO_INTERRUPTION'
        }
      };
      if (o.busca && !sem.has('googleSearch')) setup.tools = [{ googleSearch: {} }];
      if (!sem.has('contextWindowCompression')) setup.contextWindowCompression = { slidingWindow: {} };
      if (!sem.has('sessionResumption')) setup.sessionResumption = s.alca ? { handle: s.alca } : {};
      if (this.semear) setup.historyConfig = { initialHistoryInClientContent: true };
      return { setup };
    }
    async abrir() {
      try { await this.ligar(URL_GEMINI + encodeURIComponent(this.s.chave)); } catch (e) {
        if (!this.viva) throw e;
        const s = this.s, texto = this.fechou?.reason || '';
        // 1) o servidor recusou a alça de retomada: começa outra sessão levando a conversa nas instruções
        //    (1006 é queda de rede: a alça ainda pode valer na próxima tentativa)
        if (this.retomando && (this.fechou && this.fechou.code !== 1006 || s.tentativas > 2)) { s.alca = ''; this.outra(); return; }
        // 2) o servidor apontou um campo opcional: tira e repete
        const campo = this.fechou?.code === 1007 && ['historyConfig', 'thinkingConfig', 'thinkingLevel', 'languageCodes', 'languageCode', 'googleSearch', 'contextWindowCompression', 'sessionResumption'].find(c => new RegExp(c.replace(/[A-Z]/g, x => '_?' + x), 'i').test(texto));
        const nome = campo === 'thinkingLevel' ? 'thinkingConfig' : campo;
        if (nome && !s.semCampos.has(nome)) { s.semCampos.add(nome); this.outra(); return; }
        // 3) sem acesso ao modelo: tenta o próximo da lista
        if (e.codigo === 'modelo' && !s.jaConectou) { const l = s.def.modelos, i = l.findIndex(m => m.id === s.modelo); if (l[i + 1]) { s.modelo = s.publica.modelo = l[i + 1].id; s.avisar('aoAviso', T('Sua chave não tem o modelo escolhido. Usando ') + l[i + 1].nome + '.'); this.outra(); return; } }
        throw e;
      }
    }
    outra() { this.fechar(); if (!this.s.acabou && this.s.lig === this) { this.s.lig = null; this.s.conectar(); } }
    erroDeFechamento(ev) { this.fechou = ev; if (ev.code === 1008 && this.pronto && !/key|permission|quota/i.test(ev.reason)) return erroIA('rede', T('O Google fechou a conexão por falta de som.'), { provId: 'gemini' }); return super.erroDeFechamento(ev); }
    aoAbrir() { this.enviar(this.configuracao()); }
    enviarAudio(b64) { this.enviar({ realtimeInput: { audio: { data: b64, mimeType: 'audio/pcm;rate=16000' } } }); }
    mudo(v) { if (v) this.enviar({ realtimeInput: { audioStreamEnd: true } }); }
    ocupado() { return this.respondendo && !this.descartar; }

    texto(t) {
      const falando = this.s.fila.tocando || this.respondendo;
      if (falando) { this.cortarLocal(); this.digitou = true; this.enviar({ clientContent: { turns: [{ role: 'user', parts: [{ text: t }] }], turnComplete: true } }); }   // clientContent corta a fala em andamento
      else this.enviar({ realtimeInput: { text: t } });
      this.voce = null;
    }
    /* o Gemini não tem comando de parar: cala aqui e joga fora o resto da resposta */
    interromper() { this.cortarLocal(); }
    fecharIA(m) { const f = this.ia || (m?.totalMs && this.ultimaIA); this.ia = this.ultimaIA = null; if (f) { this.s.marcarCorte(f, m); this.s.emitir(f, true); } }
    fimDoSom() { this.ultimaIA = null; }
    cortarLocal() {
      const s = this.s, m = s.fila.medir(this.turno); s.cortarSom();
      if (this.respondendo) this.descartar = true;
      this.fecharIA(m);
    }

    tratar(m) {
      const s = this.s;
      if (m.setupComplete) {
        if (this.semear) this.enviar({ clientContent: { turns: this.semear.map(h => ({ role: h.papel === 'user' ? 'user' : 'model', parts: [{ text: h.texto }] })), turnComplete: true } });
        this.aprontar();
      }
      if (m.sessionResumptionUpdate) { const r = m.sessionResumptionUpdate; if (r.resumable && r.newHandle) s.alca = r.newHandle; }
      if (m.voiceActivity) this.atividade(m.voiceActivity.type);
      if (m.serverContent) this.conteudo(m.serverContent);
      if (m.usageMetadata) this.somarUso(m.usageMetadata);
      if (m.goAway) { const t = parseFloat(m.goAway.timeLeft), seg = Number.isFinite(t) ? t : 10; s.agendarTroca(Math.max(0, seg - 3) * 1000); }
      if (m.error) { this.erroVisto = s.erro({ codigo: m.error.status, status: m.error.code, texto: m.error.message }); }
    }
    atividade(tipo) {
      if (/START/.test(tipo)) { this.s.pessoaFalando = true; this.s.cancelar(this.relogio); if (!this.ocupado() && !this.s.fila.tocando) this.s.estado('ouvindo'); }
      else if (/END/.test(tipo)) { this.s.pessoaFalando = false; this.esperarResposta(0); }
    }
    /* o servidor nem sempre avisa que a pessoa parou: sem texto novo por um tempo, mostra "pensando" */
    esperarResposta(ms) {
      const s = this.s; s.cancelar(this.relogio);
      this.relogio = s.depois(ms, () => { if (s._estado !== 'ouvindo' || !this.pronto) return; s.pessoaFalando = false; s.estado('pensando'); this.relogio = s.depois(9000, () => s.talvezOuvir()); });
    }
    conteudo(c) {
      const s = this.s;
      if (c.interrupted) {                                          // primeiro o som, depois o resto
        const m = s.fila.medir(this.turno); s.cortarSom(); this.fecharIA(m);
        if (this.voce && this.voce.ordem <= this.ordemTurno) this.voce = null;   // se já é a fala nova, continua nela
        this.respondendo = false; this.descartar = false;
        if (this.digitou) { this.digitou = false; s.estado('pensando'); } else { s.pessoaFalando = true; s.estado('ouvindo'); }
      }
      if (c.interimInputTranscription?.text) this.ouvi(c.interimInputTranscription.text, true);
      if (c.inputTranscription?.text) this.ouvi(c.inputTranscription.text, false);
      const partes = (c.modelTurn?.parts || []).filter(p => p.inlineData?.data), dito = c.outputTranscription?.text;
      if (!this.descartar && (partes.length || dito)) {
        this.comecou();
        if (dito) { this.ia = this.ia || s.novaFala('assistant'); this.ia.texto += dito; s.emitir(this.ia, false); }
        for (const p of partes) { s.fila.tocar(deBase64(p.inlineData.data), +(/rate=(\d+)/.exec(p.inlineData.mimeType || '') || [])[1] || 24000, this.turno); s.estado('falando'); }
      }
      for (const g of c.groundingMetadata?.groundingChunks || []) if (g.web?.uri) s.avisar('aoFonte', { titulo: g.web.title || g.web.uri, url: g.web.uri });
      if (c.turnComplete) this.terminou(c.interactionStatus);
    }
    comecou() {
      if (this.respondendo) return;
      const s = this.s; s.cancelar(this.relogio); this.digitou = false; s.pessoaFalando = false; this.respondendo = true; this.turno++; this.inicioIA = Date.now();
      if (this.voce) s.emitir(this.voce, true); else this.vaga = ++s.contador;   // guarda o lugar da pessoa: a transcrição pode chegar depois da resposta
      this.ordemTurno = s.contador;
    }
    ouvi(t, provisorio) {
      const s = this.s, sobra = this.respondendo && Date.now() - this.inicioIA < 1500;
      if (this.respondendo) {                                       // sobra da última fala, ou a pessoa falando por cima?
        if (!sobra && this.voce && this.voce.ordem <= this.ordemTurno) this.voce = null;
        if (!this.voce) { this.voce = s.novaFala('user', sobra ? this.vaga : undefined); this.vaga = undefined; }
      } else {
        if (s.fila.tocando) { const m = s.fila.medir(this.turno); s.cortarSom(); this.fecharIA(m); }   // resto de som de um turno já encerrado
        this.voce = this.voce || s.novaFala('user');
      }
      const f = this.voce; f.base = (f.base || '') + (provisorio ? '' : t); f.texto = f.base + (provisorio ? t : '');
      const velha = this.respondendo && f.ordem <= this.ordemTurno; s.emitir(f, velha);
      if (!this.respondendo) { s.pessoaFalando = true; s.estado('ouvindo'); this.esperarResposta(900); }
    }
    terminou(status) {
      const s = this.s;
      if (this.respondendo && status && status !== 'IDLE') { if (!s.fila.tocando) s.estado('pensando'); return; }   // com raciocínio, turnComplete ainda não é o fim
      if (this.ia) { s.emitir(this.ia, true); this.ultimaIA = this.ia; this.ia = null; }
      if (this.respondendo && this.voce && this.voce.ordem <= this.ordemTurno) this.voce = null;
      this.respondendo = false; this.descartar = false; s.talvezOuvir();
    }
    /* a contagem pode chegar mais de uma vez por turno: vale a última de cada um */
    somarUso(u) {
      const det = (l, total, padrao) => { const r = { t: 0, a: 0, i: 0 }; let n = 0; for (const d of l || []) { const k = { TEXT: 't', AUDIO: 'a', IMAGE: 'i', VIDEO: 'i' }[d.modality] || 't'; r[k] += d.tokenCount || 0; n += d.tokenCount || 0; } if (total > n) r[padrao] += total - n; return r; };
      const e = det(u.promptTokensDetails, u.promptTokenCount || 0, 'a'), r = det(u.responseTokensDetails, u.responseTokenCount || 0, 'a'), pens = u.thoughtsTokenCount || 0, P = PRECO_GEMINI;
      const custo = (e.t * P.ent.t + e.a * P.ent.a + e.i * P.ent.i + (r.t + pens) * P.sai.t + r.a * P.sai.a) / 1e6;
      this.idLig = this.idLig || CA.util.uid('g');
      this.s.guardarUso(this.idLig + ':' + this.turno, { entrada: u.promptTokenCount || 0, cache: 0, saida: (u.responseTokenCount || 0) + pens, raciocinio: pens, custo });
    }
  }

  /* ---------- protocolo Realtime (OpenAI e Grok falam a mesma língua) ---------- */
  const comRealtime = Base => class extends Base {
    constructor(s) { super(s); this.taxa = 24000; this.itens = new Map(); this.resposta = null; this.cortadas = new Set(); this.nCorte = 0; }
    ocupado() { return !!this.resposta || !!this.tocandoRtc; }
    fala(itemId, papel) { let f = this.itens.get(itemId); if (!f) { f = this.s.novaFala(papel); f.item = itemId; this.itens.set(itemId, f); } return f; }
    enviarAudio(b64) { this.enviar({ type: 'input_audio_buffer.append', audio: b64 }); }
    /* sem um pouco de silêncio no fim, o servidor ficaria esperando a frase terminar */
    mudo(v) { if (v && !this.rtc) this.enviarAudio(paraBase64(new Int16Array(24000 * 1.2))); }
    texto(t) {
      this.parar();
      this.enviar({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text: t }] } });
      this.enviar({ type: 'response.create' });
      if (this.xai) this.s.extraCusto += XAI_TEXTO;
    }
    interromper() { this.parar(); }
    comando(o) { this.enviar(this.xai ? o : { ...o, event_id: 'corte_' + (++this.nCorte) }); }
    /* interrupção pedida por aqui: som local primeiro, depois cancelar e cortar no servidor */
    parar() {
      const s = this.s;
      if (this.rtc) {
        if (!this.tocandoRtc && !this.resposta) return; this.som.muted = true;
        if (this.resposta) { this.cortadas.add(this.resposta); this.comando({ type: 'response.cancel' }); }
        this.comando({ type: 'output_audio_buffer.clear' }); this.encerrarFala(null); this.tocandoRtc = false; this.resposta = null; s.avisar('aoInterromper'); return;
      }
      this.cortar(true);
    }
    /* no WebSocket: cala, cancela (se pedido) e conta ao servidor até onde a pessoa ouviu */
    cortar(cancelar) {
      const s = this.s, meias = s.fila.pelaMetade(), tocava = s.cortarSom();
      if (this.resposta) { this.cortadas.add(this.resposta); if (cancelar) this.comando({ type: 'response.cancel' }); if (!tocava) this.encerrarFala({ ouvidoMs: 0, totalMs: 1 }); this.resposta = null; }
      for (const m of meias) {
        if (this.itens.has(m.id) || !this.xai) this.comando({ type: 'conversation.item.truncate', item_id: m.id, content_index: 0, audio_end_ms: m.ouvidoMs });
        const f = this.itens.get(m.id); if (f) { s.marcarCorte(f, m); s.emitir(f, true); if (f === this.ia) this.ia = null; }
      }
    }
    fimDoSom() { this.ia = null; }
    encerrarFala(m) { const f = this.ia; if (!f) return; this.s.marcarCorte(f, m); this.s.emitir(f, true); this.ia = null; }

    tratar(m) {
      const s = this.s, t = m.type;
      switch (t) {
        case 'session.created': this.viuSessao = true; break;
        case 'session.updated': this.comecarUso(); break;

        case 'input_audio_buffer.speech_started': {
          s.pessoaFalando = true; if (m.item_id) this.fala(m.item_id, 'user');
          if (this.rtc) { if (this.tocandoRtc) s.avisar('aoInterromper'); }   // no WebRTC o servidor corta o som sozinho
          else this.cortar(!!this.xai);                             // na OpenAI o interrupt_response já cancela
          s.estado('ouvindo'); break;
        }
        case 'input_audio_buffer.speech_stopped': s.pessoaFalando = false; s.estado('pensando'); s.cancelar(this.relogio); this.relogio = s.depois(9000, () => s.talvezOuvir()); break;
        case 'conversation.item.input_audio_transcription.delta': { const f = this.fala(m.item_id, 'user'); f.texto += m.delta || ''; s.emitir(f, false); break; }
        case 'conversation.item.input_audio_transcription.updated': { const f = this.fala(m.item_id, 'user'); f.texto = m.transcript ?? m.text ?? m.delta ?? f.texto; s.emitir(f, !!f.final); break; }   // Grok: vem acumulado
        case 'conversation.item.input_audio_transcription.completed': {
          const f = this.fala(m.item_id, 'user'); if (m.transcript != null) f.texto = m.transcript; s.emitir(f, true);
          if (m.usage?.type === 'duration' && !this.xai) { s.extraCusto += (m.usage.seconds || 0) / 60 * TRANSCRICAO_MIN; } break;
        }

        case 'response.created': this.resposta = m.response?.id || 'atual'; s.cancelar(this.relogio); if (!s.fila.tocando && !this.tocandoRtc) s.estado('pensando'); if (this.xai) this.fecharPessoa(); break;
        case 'response.output_audio.delta': case 'response.audio.delta':
          if (this.rtc || this.cortadas.has(m.response_id) || !m.delta) break;
          s.fila.tocar(deBase64(m.delta), 24000, m.item_id || m.response_id || 'atual'); s.estado('falando'); break;
        case 'response.output_audio_transcript.delta': case 'response.audio_transcript.delta': case 'response.output_text.delta': case 'response.text.delta':
          if (this.cortadas.has(m.response_id)) break; this.ia = this.fala(m.item_id || m.response_id || 'atual', 'assistant'); this.ia.texto += m.delta || ''; s.emitir(this.ia, false); break;
        case 'response.output_audio_transcript.done': case 'response.audio_transcript.done': case 'response.output_text.done': case 'response.text.done': {
          if (this.cortadas.has(m.response_id)) break; const f = this.ia = this.fala(m.item_id || m.response_id || 'atual', 'assistant'); f.texto = m.transcript ?? m.text ?? f.texto; s.emitir(f, true); break;
        }
        case 'output_audio_buffer.started': if (this.som) this.som.muted = false; this.tocandoRtc = true; s.estado('falando'); break;
        case 'output_audio_buffer.stopped': this.tocandoRtc = false; this.ia = null; s.talvezOuvir(); break;
        case 'output_audio_buffer.cleared': this.tocandoRtc = false; this.encerrarFala(null); if (!s.pessoaFalando) s.talvezOuvir(); break;
        case 'response.done': this.fimResposta(m.response || {}); break;
        case 'error': this.erro(m.error || m); break;
      }
    }
    fecharPessoa() { for (const f of this.itens.values()) if (f.papel === 'user' && !f.final && f.texto) this.s.emitir(f, true); }
    fimResposta(r) {
      const s = this.s; if (!this.resposta || !r.id || this.resposta === r.id) this.resposta = null;
      if (r.usage) this.somarUso(r.id || CA.util.uid('r'), r.usage); else if (this.xai) s.avisar('aoUso', s.uso());
      if (r.status === 'failed') {
        const e = r.status_details?.error || {}, x = s.erro({ codigo: e.code || e.type, texto: e.message });
        if (!TEMPORARIO.has(x.codigo) && x.codigo !== 'formato') { this.viva = false; return s.falhar(x); }
        s.avisar('aoAviso', x.mensagem);
      }
      if (r.status === 'incomplete' && r.status_details?.reason === 'content_filter') s.avisar('aoAviso', T('A resposta foi cortada pelas regras de conteúdo do provedor.'));
      s.talvezOuvir();
    }
    somarUso(id, u) {
      const e = u.input_token_details || {}, sd = u.output_token_details || {}, c = e.cached_tokens_details || {}, P = PRECO_OPENAI[s2modelo(this.s.modelo)];
      let custo = 0;
      if (P && !this.xai) {
        const parte = (tot, cache, k) => ((tot || 0) - (cache || 0)) * P.ent[k] + (cache || 0) * P.cache[k];
        custo = (parte(e.audio_tokens, c.audio_tokens, 'a') + parte(e.text_tokens, c.text_tokens, 't') + parte(e.image_tokens, c.image_tokens, 'i') + (sd.audio_tokens || 0) * P.sai.a + Math.max(0, (u.output_tokens || 0) - (sd.audio_tokens || 0)) * P.sai.t) / 1e6;
      }
      this.s.guardarUso(id, { entrada: u.input_tokens || 0, cache: e.cached_tokens || 0, saida: u.output_tokens || 0, raciocinio: sd.reasoning_tokens || 0, custo });
    }
    erro(e) {
      const s = this.s, cod = e.code || e.type || '', msg = String(e.message || ''), param = String(e.param || '');
      // cancelar ou cortar algo que já tinha acabado devolve erro sem importância
      if (/^corte_/.test(e.event_id || '') || /cancel_not_active|no active response|already shorter|output_audio_buffer|truncat/i.test(cod + ' ' + msg)) return;
      if (!this.pronto) {
        const campo = ['reasoning', 'noise_reduction', 'transcription', 'truncation', 'turn_detection', 'speed', 'max_output_tokens', 'tools'].find(c => param.includes(c) || (!param && msg.includes(c)));
        if (campo && !s.semCampos.has(campo)) { s.semCampos.add(campo); return this.configurar(); }
        this.erroVisto = s.erro({ codigo: cod, texto: msg }); return this.no?.(this.erroVisto);
      }
      const x = s.erro({ codigo: cod, texto: msg });
      if (/session_expired|session.*(expired|maximum duration)/i.test(cod + ' ' + msg)) return s.caiu(erroIA('rede', T('A sessão de voz chegou ao tempo máximo.'), { provId: s.motor }), this);
      if (['chave', 'saldo', 'permissao'].includes(x.codigo)) return s.falhar(x);
      s.avisar('aoAviso', x.mensagem);
    }
    comecarUso() { if (this.pronto || !this.viva) return; this.s.cancelar(this.folga); this.semearHistorico(); this.aprontar(); }
    configurar() {
      this.s.cancelar(this.folga); this.folga = this.s.depois(4000, () => { if (this.viuSessao) this.comecarUso(); });   // sessão aberta que não confirma o ajuste: segue com o que tem
      this.enviar({ type: 'session.update', session: this.sessao() });
    }
    semearHistorico() { for (const h of this.semear || []) this.enviar({ type: 'conversation.item.create', item: { type: 'message', role: h.papel, content: [{ type: h.papel === 'user' ? 'input_text' : 'output_text', text: h.texto }] } }); this.semear = null; }
  };
  const s2modelo = id => PRECO_OPENAI[id] ? id : /mini/.test(id) ? 'gpt-realtime-2.1-mini' : 'gpt-realtime-2.1';

  /* sessão da OpenAI; no WebRTC os formatos ficam de fora porque o SDP já combina */
  function sessaoOpenAI(s, rtc) {
    const o = s.o, sem = s.semCampos, info = s.def.modelos.find(m => m.id === s.modelo), pcm = { type: 'audio/pcm', rate: 24000 };
    const ent = rtc ? {} : { format: pcm }, sai = rtc ? {} : { format: { ...pcm } };
    if (!sem.has('noise_reduction')) ent.noise_reduction = { type: 'near_field' };
    if (!sem.has('transcription')) { ent.transcription = { model: 'gpt-transcribe' }; if (o.idioma && o.idioma !== 'auto') ent.transcription.languages = [o.idioma.split('-')[0]]; }
    ent.turn_detection = sem.has('turn_detection') || o.silencioMs
      ? { type: 'server_vad', threshold: .5, prefix_padding_ms: 300, silence_duration_ms: o.silencioMs || 500, create_response: true, interrupt_response: true }
      : { type: 'semantic_vad', eagerness: 'auto', create_response: true, interrupt_response: true };
    sai.voice = s.voz;
    const r = { type: 'realtime', instructions: montarInstrucoes(o, null), output_modalities: ['audio'], audio: { input: ent, output: sai } };
    if (!sem.has('reasoning') && (info ? info.pensa : /realtime-2/.test(s.modelo))) r.reasoning = { effort: { medio: 'medium', alto: 'high' }[o.raciocinio] || 'low' };
    if (!sem.has('truncation')) r.truncation = { type: 'retention_ratio', retention_ratio: .8 };
    return r;
  }

  class OpenAIWS extends comRealtime(LigacaoWS) {
    async abrir() { this.semear = this.s.historico(); await this.ligar('wss://api.openai.com/v1/realtime?model=' + encodeURIComponent(this.s.modelo), ['realtime', 'openai-insecure-api-key.' + this.s.chave]); this.s.agendarTrocaLonga(this); }
    sessao() { return sessaoOpenAI(this.s, false); }
    aoAbrir() { this.configurar(); }
  }

  const CHAMADAS = 'https://api.openai.com/v1/realtime/calls', TEMPORARIAS = 'https://api.openai.com/v1/realtime/client_secrets';
  async function pedir(url, op, ms = 10000) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
    try { return await fetch(url, { ...op, signal: c.signal }); } finally { clearTimeout(t); }
  }
  async function erroHTTP(s, r) { let b = null, t = ''; try { t = await r.text(); b = JSON.parse(t); } catch (e) { /* corpo vazio ou texto */ } const e = b?.error || b || {}; return s.erro({ status: r.status, codigo: e.code || e.type, texto: e.message || (typeof b?.error === 'string' ? b.error : '') || t }); }

  class OpenAIRTC extends comRealtime(class { constructor(s) { this.s = s; this.pronto = false; this.viva = true; } }) {
    constructor(s) { super(s); this.rtc = true; this.taxa = 0; }        // taxa 0: o navegador cuida do áudio
    sessao() { return sessaoOpenAI(this.s, true); }
    async abrir() {
      const s = this.s; this.semear = s.historico();
      const pc = this.pc = new RTCPeerConnection();
      const som = this.som = document.createElement('audio'); som.autoplay = true; som.setAttribute('playsinline', '');
      const volume = () => { som.volume = Math.min(1, Math.max(0, (CA.prefs.get('voz.volume', 100) || 0) / 100)) ** 2; }; volume(); this.soltarVolume = CA.bus.on('pref:voz.volume', volume);
      pc.ontrack = ev => { const st = ev.streams[0]; som.srcObject = st; som.play?.()?.catch?.(() => { /* libera no próximo toque */ }); try { this.origem = s.ctx.createMediaStreamSource(st); this.med = medidor(s.ctx, this.origem); } catch (e) { /* sem medidor */ } };
      this.envio = pc.addTrack(s.trilha, s.stream);
      const dc = this.dc = pc.createDataChannel('oai-events');
      const oferta = await pc.createOffer(); await pc.setLocalDescription(oferta);
      const resposta = await this.negociar(oferta.sdp); if (!this.viva) return;
      await pc.setRemoteDescription({ type: 'answer', sdp: resposta });
      await new Promise((ok, no) => {
        this.ok = ok; this.no = no; this.prazo = s.depois(PRAZO, () => no(erroIA('rede', T('A conexão de voz não abriu a tempo.'), { provId: 'openai' })));
        dc.onopen = () => { if (this.viva) this.configurar(); };
        dc.onmessage = ev => { if (!this.viva) return; let m; try { m = JSON.parse(typeof ev.data === 'string' ? ev.data : new TextDecoder().decode(ev.data)); } catch (e) { return; } this.tratar(m); };
        dc.onclose = () => this.perdeu();
        pc.onconnectionstatechange = () => {
          const e = pc.connectionState; this.oscila = s.cancelar(this.oscila);
          if (e === 'failed' || e === 'closed') this.perdeu(); else if (e === 'disconnected') this.oscila = s.depois(5000, () => this.perdeu());   // oscilação curta costuma voltar sozinha
        };
        if (dc.readyState === 'open') dc.onopen();
      });
      s.agendarTrocaLonga(this);
    }
    /* A) a chave da pessoa com o pedido em partes; B) chave temporária criada por esta página. Quem falhar passa para o WebSocket. */
    async negociar(sdp) {
      const s = this.s, base = { type: 'realtime', model: s.modelo, instructions: montarInstrucoes(s.o, null), audio: { output: { voice: s.voz } } };
      const aceita = async r => { if (r.ok) return r.text(); const e = await erroHTTP(s, r); if (['chave', 'saldo', 'limite'].includes(e.codigo) || /model_not_found/.test(e.detalhe)) e.definitivo = true; throw e; };
      try {
        const fd = new FormData(); fd.set('sdp', sdp); fd.set('session', JSON.stringify(base));
        return await aceita(await pedir(CHAMADAS, { method: 'POST', headers: { Authorization: 'Bearer ' + s.chave }, body: fd }));
      } catch (e) { if (e.definitivo || !this.viva) throw e; }
      const r = await pedir(TEMPORARIAS, { method: 'POST', headers: { Authorization: 'Bearer ' + s.chave, 'Content-Type': 'application/json' }, body: JSON.stringify({ expires_after: { anchor: 'created_at', seconds: 600 }, session: base }) });
      const curta = JSON.parse(await aceita(r)).value; if (!curta) throw s.erro({ texto: '' }); s.segredos.push(curta);
      return aceita(await pedir(CHAMADAS, { method: 'POST', headers: { Authorization: 'Bearer ' + curta, 'Content-Type': 'application/sdp' }, body: sdp }));
    }
    perdeu() { if (!this.viva) return; const e = erroIA('rede', T('A conexão de voz caiu.'), { provId: 'openai' }); if (this.pronto) { this.pronto = false; this.s.caiu(e, this); } else this.no?.(e); }
    enviar(o) { if (this.dc?.readyState === 'open') this.dc.send(JSON.stringify(o)); }
    audio() { /* a trilha vai direto pela conexão */ }
    aprontar() { if (this.pronto || !this.viva) return; this.pronto = true; this.s.cancelar(this.prazo); this.ok(); this.s.conectou(this); }
    trocarTrilha(t) { this.envio?.replaceTrack?.(t)?.catch?.(() => this.perdeu()); }
    nivelSaida() { return this.tocandoRtc && this.med ? this.med.nivel() : 0; }
    fechar() {
      this.viva = false; this.pronto = false; this.s.cancelar(this.prazo); this.s.cancelar(this.oscila); this.no?.(erroIA('cancelado', T('Conexão encerrada.')));
      this.soltarVolume?.(); this.med?.parar(); try { this.origem?.disconnect(); } catch (e) { /* ok */ }
      if (this.som) { try { this.som.pause?.(); } catch (e) { /* ok */ } this.som.srcObject = null; }
      if (this.dc) { this.dc.onopen = this.dc.onmessage = this.dc.onclose = null; try { this.dc.close(); } catch (e) { /* ok */ } }
      if (this.pc) { this.pc.ontrack = this.pc.onconnectionstatechange = null; try { this.pc.close(); } catch (e) { /* ok */ } }
    }
  }

  /* escolhe o caminho: WebRTC primeiro; se a negociação falhar, WebSocket (e continua nele nas reconexões) */
  function LigacaoOpenAI(s) {
    const rtc = !s.soWS && !!window.RTCPeerConnection, lig = new (rtc ? OpenAIRTC : OpenAIWS)(s); s.via = rtc ? 'webrtc' : 'websocket';
    if (!rtc) return lig;
    const abrir = lig.abrir.bind(lig);
    lig.abrir = async () => {
      try { await abrir(); } catch (e) {
        if (!lig.viva || s.acabou || s.lig !== lig) throw e;
        if (e?.definitivo || ['chave', 'saldo'].includes(e?.codigo) || s.jaConectou && e?.codigo !== 'rede') throw e?.codigo ? e : s.erro({ texto: '' });
        s.soWS = true; lig.fechar(); s.lig = null; await s.conectar();
      }
    };
    return lig;
  }
  /* a OpenAI encerra em 60 min: troca um pouco antes, numa pausa */
  Sessao.prototype.agendarTrocaLonga = function (lig) { this.depois(55 * 60000, () => { if (this.lig === lig) this.agendarTroca(4 * 60000); }); };

  /* ---------- Grok ---------- */
  const HOSTS_XAI = ['api.grok.com', 'api.x.ai'];
  class LigacaoXai extends comRealtime(LigacaoWS) {
    constructor(s) { super(s); this.xai = true; }
    async abrir() {
      const s = this.s; let host = null, valor = '';
      for (const h of HOSTS_XAI) {
        let r; try { r = await pedir('https://' + h + '/v1/realtime/client_secrets', { method: 'POST', headers: { Authorization: 'Bearer ' + s.chave, 'Content-Type': 'application/json' }, body: JSON.stringify({ expires_after: { seconds: 600 } }) }); } catch (e) { if (!this.viva) return; continue; }
        if (!r.ok) throw await erroHTTP(s, r);
        const j = await r.json().catch(() => null); valor = j?.value || j?.client_secret?.value || ''; host = h; break;
      }
      if (!this.viva) return;
      if (!valor) {
        if (navigator.onLine === false) throw s.erro({});
        // o navegador não diz se foi CORS, extensão ou rede: a mensagem conta o provável sem afirmar
        throw erroIA(s.jaConectou ? 'rede' : 'permissao', T('Não consegui abrir a voz do Grok a partir desta página. A xAI pode aceitar esse pedido só de um servidor. Use a voz do Gemini ou da OpenAI, ou a conversa por voz comum com o Grok.'), { provId: 'xai', detalhe: T('O pedido da chave temporária não teve resposta legível: pode ser bloqueio do navegador (CORS), extensão ou rede.') });
      }
      s.segredos.push(valor);
      await this.ligar('wss://' + host + '/v1/realtime?model=' + encodeURIComponent(s.modelo), ['xai-client-secret.' + valor]);
    }
    aoAbrir() { this.configurar(); }
    sessao() {
      const s = this.s, o = s.o, sem = s.semCampos, pcm = { type: 'audio/pcm', rate: 24000 }, ent = { format: pcm };
      if (!sem.has('transcription')) ent.transcription = o.idioma && o.idioma !== 'auto' ? { language_hint: o.idioma } : {};
      const r = { voice: s.voz, instructions: montarInstrucoes(o, s.historico()), turn_detection: { type: 'server_vad' }, audio: { input: ent, output: { format: { ...pcm } } } };
      if (!sem.has('reasoning')) r.reasoning = { effort: o.raciocinio === 'alto' ? 'high' : 'none' };
      if (o.busca && !sem.has('tools')) r.tools = [{ type: 'web_search' }];
      return r;
    }
  }

  /* ---------- API pública ---------- */
  function conectar(o = {}) {
    const s = new Sessao(o);
    const p = s.publica = {
      motor: s.motor, provId: s.provId, modelo: s.modelo, voz: s.voz, pronta: s.pronta,
      mudo: v => s.mudo(v), enviarTexto: t => s.enviarTexto(t), interromper: () => s.interromper(), encerrar: () => s.encerrar(),
      nivelSaida: () => s.nivelSaida(), nivelEntrada: () => s.nivelEntrada(), estado: () => s._estado, uso: () => s.uso(),
      turnos: () => s.falas.filter(f => f.texto.trim()).sort((a, b) => a.ordem - b.ordem).map(f => ({ id: f.id, ordem: f.ordem, papel: f.papel, texto: f.texto.trim(), interrompido: !!f.interrompido, ouvido: f.ouvido })),
      transporte: () => s.via || 'websocket'
    };
    s.iniciar(); return p;
  }
  async function carregarVozes(id) {
    const m = MOTORES.find(x => x.id === id); if (!m) return [];
    const chave = CA.chaves.get(provDe(m));
    if (id === 'xai' && chave && !m.vozesLidas) for (const h of HOSTS_XAI) {
      try {
        const r = await pedir('https://' + h + '/v1/tts/voices', { headers: { Authorization: 'Bearer ' + chave } }); if (!r.ok) break;
        const l = (await r.json()).voices || []; if (l.length) { m.vozesLidas = true; m.vozes = l.map(v => ({ id: v.voice_id, nome: v.name || v.voice_id, descricao: v.language || '', recomendada: v.voice_id === 'eve' })); if (!m.vozes.some(v => v.recomendada)) m.vozes[0].recomendada = true; }
        break;
      } catch (e) { /* tenta o outro endereço; se não der, fica a lista mínima */ }
    }
    return m.vozes.map(v => ({ ...v }));
  }
  CA.voz.tempoReal = { motores: () => MOTORES.map(vista), motor: id => { const m = MOTORES.find(x => x.id === id); return m ? vista(m) : null; }, carregarVozes, conectar };
})(window.CA);
