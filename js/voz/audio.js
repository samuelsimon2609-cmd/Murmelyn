/* Murmelyn: base de áudio da voz. Publica CA.voz.audio.

   Microfone (um getUserMedia só, repartido por todos):
     situacao() -> {ok, codigo, mensagem}      diz na hora se dá para usar o microfone aqui (sem pedir nada)
     await permissao() -> 'granted'|'denied'|'prompt'|'desconhecida'
     await abrir({dispositivo}) -> MediaStreamTrack     fechar()   aberto()   trilha()   fluxo()
     await dispositivos() -> [{id,nome}]   await trocar(id)   mudo(bool?)   nivel() 0..1
     capturar({taxa, quadroMs, aoQuadro({pcm:Int16Array, db, banda})}) -> {parar(), pausar(bool)}
     escutar({esperaMs, falando(), saida(), aoInicio, aoPedaco, aoSuspeita, aoFalso, aoFim({wav,pcm,ms}), aoDescartar}) -> {parar(), terminarJa(), vad}
     gravar({maxMs, aoNivel, aoLimite}) -> {terminar() -> {wav,ms,teveFala}, cancelar()}     (ditado, apertar para falar)
   Som que sai:
     tocador.pcm(bytes, taxa) | await tocador.codificado(arrayBuffer) | tocador.marca(fn) -> Promise<bool>
     tocador.parar() corta na hora | tocador.abaixar(bool) | tocador.restante() | tocador.tocando
     nivelSaida() 0..1
   Peças: Vad, Reamostrador, reamostrar(), wav(), deBase64(), paraBase64(), Tocador, medidor()
   Aparelho: ctx(), destravar() (chamar dentro de um toque), telaAcesa(bool), interrupcao({direto})
   Eventos no bus: 'voz:mic' {estado:'aberto'|'fechado'|'trocado'|'perdido'|'calado'|'voltou'}, 'voz:trilha' (trilha nova),
     'voz:dispositivos', 'voz:aba' {escondida}, 'voz:ctx' {estado}
   Erros são CA.voz.Erro {codigo, message, mensagem, detalhe}. */
'use strict';
(function (CA) {
  const U = CA.util, voz = CA.voz = CA.voz || {};
  const limitar = U.limitar;

  /* Erro com texto pronto para mostrar. Os códigos de provedor são os mesmos de CA.ErroIA. */
  class Erro extends Error {
    constructor(codigo, mensagem, extra = {}) { super(mensagem); this.name = 'ErroVoz'; this.codigo = codigo; this.mensagem = mensagem; Object.assign(this, extra); }
  }
  voz.Erro = Erro;

  /* ---------- matemática do som ---------- */
  const db = rms2 => 10 * Math.log10(rms2 + 1e-10);

  /* Reamostrador em fluxo: seno cardinal com janela de Blackman, tabela de fases interpolada.
     Alinhado no tempo (a saída n cai em n*de/para) e contínuo entre pedaços, então emenda sem estalo. */
  class Reamostrador {
    constructor(de, para) {
      this.de = de; this.para = para; this.passo = de / para; this.igual = Math.abs(this.passo - 1) < 1e-9;
      const corte = Math.min(1, para / de) * 0.94, meio = this.meio = Math.ceil(16 / corte), F = this.fases = 256, L = this.larg = 2 * meio;
      this.tab = new Float32Array((F + 1) * L);
      for (let f = 0; f <= F && !this.igual; f++) {
        let soma = 0; const ini = f * L;
        for (let k = 0; k < L; k++) {
          const x = k - meio + 1 - f / F, r = x / meio;      // distância do ponto de saída, em amostras de entrada
          const jan = Math.abs(r) >= 1 ? 0 : 0.42 + 0.5 * Math.cos(Math.PI * r) + 0.08 * Math.cos(2 * Math.PI * r);
          const s = Math.abs(x) < 1e-9 ? corte : Math.sin(Math.PI * x * corte) / (Math.PI * x);
          soma += this.tab[ini + k] = s * jan;
        }
        for (let k = 0; k < L; k++) this.tab[ini + k] /= soma; // ganho 1 em toda fase
      }
      this.zerar();
    }
    zerar() { this.res = new Float32Array(this.meio - 1); this.pos = this.meio - 1; this.entrou = 0; this.saiu = 0; }
    processar(x) {
      if (this.igual) return x;
      this.entrou += x.length;
      const b = new Float32Array(this.res.length + x.length); b.set(this.res); b.set(x, this.res.length);
      return this._gerar(b, Infinity);
    }
    _gerar(b, max) {
      const { meio, larg: L, fases: F, tab, passo } = this, ult = b.length - meio - 1;
      const n = Math.max(0, Math.min(max, Math.floor((ult - this.pos) / passo) + 1)), y = new Float32Array(n);
      let p = this.pos;
      for (let i = 0; i < n; i++, p += passo) {
        const c = Math.floor(p), fr = (p - c) * F, f = Math.floor(fr), g = fr - f, a = f * L, z = a + L, ini = c - meio + 1;
        let s = 0; for (let k = 0; k < L; k++) s += b[ini + k] * (tab[a + k] + g * (tab[z + k] - tab[a + k]));
        y[i] = s;
      }
      const corta = Math.max(0, Math.min(b.length, Math.floor(p) - meio + 1));
      this.res = b.slice(corta); this.pos = p - corta; this.saiu += n;
      return y;
    }
    /* Solta o que ficou preso no filtro e recomeça do zero. */
    terminar() {
      if (this.igual) return new Float32Array(0);
      const faltam = Math.round(this.entrou / this.passo) - this.saiu;
      const b = new Float32Array(this.res.length + this.larg + 2); b.set(this.res);
      const y = faltam > 0 ? this._gerar(b, faltam) : new Float32Array(0); this.zerar(); return y;
    }
  }
  function reamostrar(x, de, para) {
    if (de === para) return x;
    const r = new Reamostrador(de, para), a = r.processar(x), b = r.terminar(), y = new Float32Array(a.length + b.length);
    y.set(a); y.set(b, a.length); return y;
  }
  function paraInt16(f) { const y = new Int16Array(f.length); for (let i = 0; i < f.length; i++) { const s = f[i] < -1 ? -1 : f[i] > 1 ? 1 : f[i]; y[i] = Math.round(s * 32767); } return y; }
  function paraFloat(i16) { const y = new Float32Array(i16.length); for (let i = 0; i < y.length; i++) y[i] = i16[i] / 32768; return y; }
  function juntar(pedacos) { if (!Array.isArray(pedacos)) return pedacos; const y = new Int16Array(pedacos.reduce((a, c) => a + c.length, 0)); let o = 0; for (const c of pedacos) { y.set(c, o); o += c.length; } return y; }

  function wavBytes(pcm, taxa = 16000) {
    pcm = juntar(pcm); const n = pcm.length * 2, d = new DataView(new ArrayBuffer(44 + n)), t = (o, s) => { for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)); };
    t(0, 'RIFF'); d.setUint32(4, 36 + n, true); t(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
    d.setUint32(24, taxa, true); d.setUint32(28, taxa * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); t(36, 'data'); d.setUint32(40, n, true);
    for (let i = 0; i < pcm.length; i++) d.setInt16(44 + i * 2, pcm[i], true);
    return new Uint8Array(d.buffer);
  }
  const wav = (pcm, taxa = 16000) => new Blob([wavBytes(pcm, taxa)], { type: 'audio/wav' });

  function deBase64(s) { const b = atob(s), y = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) y[i] = b.charCodeAt(i); return y; }
  function paraBase64(x) {
    const u = x instanceof Uint8Array ? x : new Uint8Array(x.buffer || x, x.byteOffset || 0, x.byteLength); let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }

  /* Volume do quadro em dBFS e quanto dele está na faixa da voz (300 a 3400 Hz). */
  function medidor(taxa) {
    const ah = Math.exp(-2 * Math.PI * 300 / taxa), al = 1 - Math.exp(-2 * Math.PI * 3400 / taxa); let ant = 0, hp = 0, lp = 0;
    return f => {
      let e = 0, b = 0;
      for (let i = 0; i < f.length; i++) { const s = f[i]; hp = ah * (hp + s - ant); ant = s; lp += al * (hp - lp); e += s * s; b += lp * lp; }
      return { db: db(e / (f.length || 1)), banda: b / (e + 1e-12) };
    };
  }

  /* ---------- detector de voz ----------
     quadro({db, banda}, {falando, saida}) devolve null ou:
       'inicio'      a pessoa começou        'fim'        terminou (silêncio de esperaMs)
       'descartado'  era curto ou era ruído  'suspeita' / 'falso'  possível interrupção enquanto a IA fala, e o desmentido
     falando = a IA está com som saindo; saida = volume desse som (0..1), se souber. */
  class Vad {
    constructor(o = {}) {
      Object.assign(this, {
        quadroMs: 20, abreDb: 10, fechaDb: 6, minDb: -52, abreMs: 100, esperaMs: 700, minFalaMs: 250, maxMs: 60000,
        extraDb: 8, interrompeMs: 280, suspeitaMs: 120, desmentirMs: 400, carenciaMs: 300, primeiraCarenciaMs: 1000, porVoz: true,
        ruidoMs: 1800, ruidoDb: 5
      }, o);
      this.zerar(true);
    }
    zerar(tudo) {
      this.ativa = false; this.jan = []; this.calado = 0; this.dur = 0; this.suspeito = 0; this.hist = []; this.firme = 0;
      if (tudo) { this.piso = -60; this.n = 0; this.eco = -90; this.carencia = 0; this.falas = 0; this.falava = false; }
    }
    get limiar() { return Math.max(this.piso + this.abreDb, this.minDb); }
    /* Ruído novo (ventilador, rua) tomado por voz: aceita o volume atual como silêncio. */
    elevarPiso(v = this.ultimo) { this.piso = limitar(v ?? this.piso, -75, -25); this.zerar(); }
    quadro({ db: d, banda }, { falando = false, saida = null } = {}) {
      this.ultimo = d; const ms = this.quadroMs;
      if (this.n++ < 15) { this.piso = limitar(this.n === 1 ? d : this.piso + (d - this.piso) * .2, -75, -35); return null; } // 300 ms para conhecer o ambiente
      if (falando && !this.falava) { this.carencia = this.falas++ ? this.carenciaMs : this.primeiraCarenciaMs; this.jan = []; } // no começo o cancelador de eco ainda se ajusta
      if (!falando && this.falava && this.suspeito) this.suspeito = 0;
      this.falava = falando;

      if (falando && !this.ativa) {
        // Aprende quanto da própria voz da IA vaza no microfone e só aceita o que passa disso.
        const soando = saida == null || saida > .04;
        if (this.carencia > 0) { if (soando) { this.carencia -= ms; if (d > this.eco) this.eco += (d - this.eco) * .5; } return null; }
        this.eco += d > this.eco ? (d - this.eco) * .004 : -.02;
      }
      const lim = falando ? Math.max(this.limiar + this.extraDb, this.eco + 6) : this.limiar;
      const forte = d > lim && banda > .3;

      if (!this.ativa) {
        if (!falando) this.piso = limitar(this.piso + (d - this.piso) * (d < this.piso ? .15 : forte ? .002 : .02), -75, -30); // desce rápido, sobe devagar
        if (falando && !this.porVoz) return null;
        const precisa = Math.round((falando ? this.interrompeMs : this.abreMs) / ms);
        this.jan.push(forte ? 1 : 0); while (this.jan.length > Math.ceil(precisa * 1.4)) this.jan.shift();
        const soma = this.jan.reduce((a, b) => a + b, 0);
        if (soma >= precisa) { this.ativa = true; this.jan = []; this.calado = 0; this.dur = precisa * ms; this.hist = []; this.firme = 0; this.suspeito = 0; return 'inicio'; }
        if (falando) {
          if (!this.suspeito && soma * ms >= this.suspeitaMs) { this.suspeito = 1; return 'suspeita'; }
          if (this.suspeito && (this.suspeito += ms) > this.desmentirMs) { this.suspeito = 0; this.jan = []; return 'falso'; }
        }
        return null;
      }

      this.dur += ms; this.calado = d > this.piso + this.fechaDb ? 0 : this.calado + ms;
      // Voz oscila a cada sílaba. Som parado no mesmo volume por quase dois segundos é ruído: vira o novo silêncio.
      this.hist.push(d); if (this.hist.length > this.ruidoMs / ms) this.hist.shift();
      if (this.hist.length * ms >= this.ruidoMs && this.dur % 200 < ms && !this.calado) {
        const o = [...this.hist].sort((a, b) => a - b), n = o.length;
        if (o[Math.floor(n * .97)] - o[Math.floor(n * .03)] < this.ruidoDb) {
          const antes = this.dur - n * ms; this.elevarPiso(o[Math.floor(n / 2)]); this.sobraMs = n * ms;
          return antes >= this.minFalaMs + this.abreMs + 200 ? 'fim' : 'descartado';
        }
      }
      if (this.calado >= this.esperaMs || this.dur >= this.maxMs) { const fala = this.dur - this.calado; this.sobraMs = this.calado; this.zerar(); return fala >= this.minFalaMs ? 'fim' : 'descartado'; }
      return null;
    }
  }

  /* ---------- contexto de áudio ---------- */
  let ctxProprio = null; const vistos = new WeakSet();
  function ctx() {
    let c = null; try { c = CA.sons && CA.sons.ctx && CA.sons.ctx(); } catch (e) { /* módulo de sons falhou: usa o próprio */ }
    if (!c || c.state === 'closed') {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return null;
      c = ctxProprio && ctxProprio.state !== 'closed' ? ctxProprio : (ctxProprio = new A({ latencyHint: 'interactive' }));
    }
    if (!vistos.has(c)) { vistos.add(c); c.addEventListener && c.addEventListener('statechange', () => CA.bus.emit('voz:ctx', { estado: c.state })); }
    return c;
  }
  /* resume() fica pendente para sempre quando não houve toque: nunca espera mais de 1,2 s. */
  async function acordar() {
    const c = ctx(); if (!c) return false;
    if (c.state !== 'running') { try { await Promise.race([c.resume(), U.espera(1200)]); } catch (e) { /* iOS 'interrupted': volta no próximo toque */ } }
    return c.state === 'running';
  }
  /* Chamar DENTRO do toque que começa a conversa: libera o som da página e a voz do navegador no iPhone. */
  let falaSolta = false;
  function destravar() {
    const c = ctx();
    if (c) { try { c.resume && c.resume().catch(() => {}); const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, c.sampleRate); s.connect(c.destination); s.start(0); } catch (e) { /* tudo bem */ } }
    const ss = window.speechSynthesis;
    if (ss && !falaSolta && window.SpeechSynthesisUtterance) { try { falaSolta = true; if (!ss.speaking) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; ss.speak(u); } } catch (e) { /* tudo bem */ } }
    return acordar();
  }
  /* A cada começo e fim de uso: abaixa os sons da interface enquanto a voz trabalha e devolve o contexto quando ela termina.
     iPhone: com a sessão certa o som sai no volume normal e ignora a chave de silencioso. Safari 16.4+. */
  function ajustar() {
    const uso = !!mic.fluxo || tocador.tocando; if (CA.sons) { CA.sons.abaixar && CA.sons.abaixar(uso); if (!uso && CA.sons.devolver) CA.sons.devolver(); }
    const s = navigator.audioSession; if (!s) return; try { s.type = mic.fluxo ? 'play-and-record' : tocador.tocando ? 'playback' : 'auto'; } catch (e) { /* não aceita o tipo */ }
  }

  /* ---------- por que o microfone não abre, em português ---------- */
  function navegador() {
    const a = navigator.userAgent;
    if (/Instagram|FBAN|FBAV|WhatsApp|Line\/|; wv\)/.test(a)) return 'embutido';
    if (/Edg/.test(a)) return 'edge'; if (/SamsungBrowser/.test(a)) return 'samsung'; if (/OPR\/|Opera/.test(a)) return 'opera';
    if (/Firefox|FxiOS/.test(a)) return 'firefox'; if (/CriOS|Chrome|Chromium/.test(a)) return 'chrome'; if (/Safari/.test(a)) return 'safari';
    return 'outro';
  }
  function comoLiberar() {
    const n = navegador();
    if (CA.amb.ios) return n === 'safari' ? T('Toque no botão da página ao lado do endereço, entre em Ajustes do Site e deixe Microfone em Permitir. Depois recarregue.') : T('Abra os Ajustes do iPhone, entre em Apps, escolha este navegador e ligue Microfone. Depois recarregue.');
    if (CA.amb.android) return n === 'firefox' ? T('Toque no cadeado ao lado do endereço e libere o Microfone. Depois recarregue.') : T('Toque no ícone ao lado do endereço, entre em Permissões e libere o Microfone. Depois recarregue.');
    if (n === 'firefox') return T('Clique no ícone de microfone riscado ao lado do endereço e tire o bloqueio. Depois tente de novo.');
    if (n === 'safari') return T('No menu Safari, abra Ajustes para Este Site e deixe Microfone em Permitir. Depois tente de novo.');
    return CA.amb.arquivoLocal ? T('Recarregue a página e clique em Permitir quando o navegador perguntar pelo microfone.') : T('Clique no ícone à esquerda do endereço, libere o Microfone e recarregue a página.');
  }
  function situacao() {
    const nao = (codigo, mensagem) => ({ ok: false, codigo, mensagem });
    if (location.protocol === 'content:') return nao('conteudo', T('O celular abriu este arquivo num modo que não libera o microfone. Para falar por voz, abra o Murmelyn por um link https. O texto funciona normalmente.'));
    if (window.isSecureContext === false) return nao('inseguro', T('O navegador só libera o microfone em endereço https. Abra o Murmelyn por um link https.'));
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return navegador() === 'embutido' ? nao('embutido', T('Este navegador de dentro do aplicativo não libera o microfone. Abra o link no Chrome ou no Safari.')) : nao('sem-suporte', T('Este navegador não dá acesso ao microfone. Use o Chrome, o Edge ou o Safari atualizado.'));
    return { ok: true, codigo: 'ok', mensagem: '' };
  }
  async function permissao() { try { return (await navigator.permissions.query({ name: 'microphone' })).state; } catch (e) { return 'desconhecida'; } }
  async function traduzirErro(e) {
    if (e instanceof Erro) return e;
    const n = (e && e.name) || '', d = { detalhe: n + (e && e.message ? ': ' + e.message : '') };
    if (/NotAllowed|Security|PermissionDenied/.test(n)) {
      if (/system/i.test(e.message || '')) return new Erro('negado-sistema', CA.amb.mac ? T('O macOS está bloqueando o microfone deste navegador. Libere em Ajustes do Sistema, Privacidade e Segurança, Microfone.') : CA.amb.android ? T('O Android está bloqueando o microfone deste navegador. Libere em Configurações, Apps, Permissões, Microfone.') : T('O Windows está bloqueando o microfone. Abra Configurações, Privacidade e segurança, Microfone, e libere para aplicativos da área de trabalho.'), d);
      const p = await permissao();
      if (p === 'prompt') return new Erro('dispensado', T('O pedido do microfone foi fechado sem resposta. Tente de novo e escolha Permitir.'), d);
      return new Erro('negado', T('O microfone está bloqueado para esta página. ') + comoLiberar(), d);
    }
    if (/NotFound|DevicesNotFound|Overconstrained/.test(n)) return new Erro('sem-microfone', T('Nenhum microfone encontrado. Conecte um microfone ou fone e tente de novo.'), d);
    if (/NotReadable|TrackStart|Abort/.test(n)) return new Erro('ocupado', T('Outro programa está usando o microfone. Feche a chamada ou o gravador e tente de novo.'), d);
    return new Erro('microfone', T('Não consegui abrir o microfone. Recarregue a página e tente de novo.'), d);
  }

  /* ---------- microfone ---------- */
  const mic = { fluxo: null, trilha: null, fonte: null, entrada: null, an: null, abrindo: null, calado: false, capturas: new Set(), proc: null, geracao: 0 };
  const restricoes = id => ({ channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(id ? { deviceId: { ideal: id } } : {}) }); // 'ideal': aparelho sumiu, usa o padrão sem novo pedido

  async function abrir({ dispositivo } = {}) {
    if (mic.fluxo && mic.trilha.readyState !== 'ended') return mic.trilha;
    if (mic.abrindo) return mic.abrindo;
    const s = situacao(); if (!s.ok) throw new Erro(s.codigo, s.mensagem);
    const g = ++mic.geracao;
    mic.abrindo = (async () => {
      const id = dispositivo || CA.prefs.get('voz.microfone') || '';
      if (navigator.audioSession) { try { navigator.audioSession.type = 'play-and-record'; } catch (e) { /* tudo bem */ } }
      let f; try { f = await navigator.mediaDevices.getUserMedia({ audio: restricoes(id) }); } catch (e) { ajustar(); throw await traduzirErro(e); }
      if (g !== mic.geracao) { f.getTracks().forEach(t => t.stop()); throw new Erro('cancelado', T('Microfone fechado.')); } // fecharam enquanto o navegador perguntava
      usarFluxo(f); ligarGlobais(); ajustar(); await acordar(); CA.bus.emit('voz:mic', { estado: 'aberto' }); return mic.trilha;
    })();
    try { return await mic.abrindo; } finally { mic.abrindo = null; }
  }
  function usarFluxo(f) {
    const c = ctx(); soltarFluxo();
    mic.fluxo = f; const t = mic.trilha = f.getAudioTracks()[0]; t.enabled = !mic.calado;
    // Chrome 141+ sabe cancelar todo o som do sistema, inclusive a voz do Windows. Se não der, fica o cancelamento comum.
    if (t.applyConstraints) t.applyConstraints({ ...restricoes(), echoCancellation: 'all' }).catch(() => {});
    if (c) {
      if (!mic.entrada || mic.entrada.context !== c) { mic.entrada = c.createGain(); mic.an = c.createAnalyser(); mic.an.fftSize = 1024; mic.entrada.connect(mic.an); mic.proc = null; }
      mic.fonte = c.createMediaStreamSource(f); mic.fonte.connect(mic.entrada);
    }
    t.onended = () => { if (mic.trilha === t) recuperar(); };           // fone desligado, permissão tirada
    t.onmute = () => mic.trilha === t && CA.bus.emit('voz:mic', { estado: 'calado' });   // ligação chegando, tecla de mudo do sistema
    t.onunmute = () => mic.trilha === t && CA.bus.emit('voz:mic', { estado: 'voltou' });
  }
  function soltarFluxo() {
    if (mic.fonte) { try { mic.fonte.disconnect(); } catch (e) { /* já solto */ } mic.fonte = null; }
    if (mic.trilha) mic.trilha.onended = mic.trilha.onmute = mic.trilha.onunmute = null;
    if (mic.fluxo) mic.fluxo.getTracks().forEach(t => t.stop());
    mic.fluxo = mic.trilha = null;
  }
  /* O aparelho sumiu no meio da conversa: tenta uma vez com o que sobrou. As capturas continuam ligadas. */
  async function recuperar() {
    const g = mic.geracao;
    try {
      const f = await navigator.mediaDevices.getUserMedia({ audio: restricoes() });
      if (g !== mic.geracao) return f.getTracks().forEach(t => t.stop());
      usarFluxo(f); CA.bus.emit('voz:trilha', mic.trilha); CA.bus.emit('voz:mic', { estado: 'trocado' });
    } catch (e) { const erro = await traduzirErro(e); if (g === mic.geracao) { fechar(); CA.bus.emit('voz:mic', { estado: 'perdido', erro }); } }
  }
  async function trocar(id) {
    CA.prefs.set('voz.microfone', id || ''); if (!mic.fluxo) return null;
    const g = mic.geracao; let f; try { f = await navigator.mediaDevices.getUserMedia({ audio: restricoes(id) }); } catch (e) { throw await traduzirErro(e); }
    if (g !== mic.geracao) { f.getTracks().forEach(t => t.stop()); return null; }
    usarFluxo(f); CA.bus.emit('voz:trilha', mic.trilha); CA.bus.emit('voz:mic', { estado: 'trocado' }); return mic.trilha;
  }
  function fechar() {
    mic.geracao++; const tinha = !!mic.fluxo;
    for (const c of [...mic.capturas]) c.parar();
    soltarFluxo(); mic.calado = false; nivelMic.valor = 0; ajustar(); desligarGlobais();
    if (tinha) CA.bus.emit('voz:mic', { estado: 'fechado' });
  }
  function mudo(v) { if (v !== undefined) { mic.calado = !!v; if (mic.trilha) mic.trilha.enabled = !v; } return mic.calado; }
  async function dispositivos() {
    try {
      const l = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId !== 'communications');
      return l.map((d, i) => ({ id: d.deviceId === 'default' ? '' : d.deviceId, nome: d.deviceId === 'default' ? T('Padrão do sistema') : d.label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '') || T('Microfone ') + (i + 1) }));
    } catch (e) { return []; }
  }

  /* Nível suave: sobe em 60 ms, desce em 220 ms. */
  function leitorNivel(pegar) {
    const buf = new Float32Array(1024), o = { valor: 0, t: 0, ler() {
      const an = pegar(), agora = performance.now(), dt = Math.min(100, agora - o.t); o.t = agora; let alvo = 0;
      if (an) { an.getFloatTimeDomainData(buf); const n = Math.min(buf.length, an.fftSize); let e = 0; for (let i = 0; i < n; i++) e += buf[i] * buf[i]; alvo = limitar((db(e / n) + 56) / 40, 0, 1); }
      o.valor += (alvo - o.valor) * (1 - Math.exp(-dt / (alvo > o.valor ? 60 : 220))); return o.valor < .004 ? 0 : o.valor;
    } };
    return o;
  }
  const nivelMic = leitorNivel(() => mic.fluxo && !mic.calado ? mic.an : null);

  /* ---------- captura ---------- */
  const CODIGO = `class Cap extends AudioWorkletProcessor{constructor(){super();this.n=Math.round(sampleRate*.02);this.b=new Float32Array(this.n);this.i=0;this.v=true;this.port.onmessage=()=>{this.v=false}}
process(e){const x=e[0]&&e[0][0];if(x)for(let k=0;k<x.length;k++){this.b[this.i++]=x[k];if(this.i===this.n){this.port.postMessage(this.b,[this.b.buffer]);this.b=new Float32Array(this.n);this.i=0}}return this.v}}
registerProcessor('murmelyn-captura',Cap)`;
  const modulos = new WeakMap();
  function carregarModulo(c) {
    if (!c.audioWorklet || !window.AudioWorkletNode) return Promise.resolve(false);
    if (!modulos.has(c)) modulos.set(c, (async () => {
      // data: funciona em file://; blob: é recusado lá, mas salva quem hospeda com política que barra data:
      try { await c.audioWorklet.addModule('data:text/javascript;charset=utf-8,' + encodeURIComponent(CODIGO)); return true; } catch (e) { /* tenta blob */ }
      const u = URL.createObjectURL(new Blob([CODIGO], { type: 'text/javascript' }));
      try { await c.audioWorklet.addModule(u); return true; } catch (e) { return false; } finally { URL.revokeObjectURL(u); }
    })());
    return modulos.get(c);
  }
  function distribuir(bloco) { for (const c of [...mic.capturas]) c._entrar(bloco); }
  async function ligarProcessador() {
    const c = ctx(); if (!c || !mic.entrada || mic.proc) return;
    const p = mic.proc = { no: null, mudo: c.createGain() }; p.mudo.gain.value = 0; p.mudo.connect(c.destination);
    const ok = await carregarModulo(c); if (mic.proc !== p) return;                    // desligaram enquanto carregava (desligarProcessador já soltou tudo)
    if (ok) { p.no = new AudioWorkletNode(c, 'murmelyn-captura', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' }); p.no.port.onmessage = e => distribuir(e.data); }
    else { p.no = c.createScriptProcessor(1024, 1, 1); p.no.onaudioprocess = e => distribuir(new Float32Array(e.inputBuffer.getChannelData(0))); }
    mic.entrada.connect(p.no); p.no.connect(p.mudo);                                     // sem ligar à saída o navegador não puxa o áudio
  }
  function desligarProcessador() {
    const p = mic.proc; if (!p) return; mic.proc = null;
    try { if (p.no) { if (p.no.port) { p.no.port.onmessage = null; p.no.port.postMessage(0); } else p.no.onaudioprocess = null; mic.entrada.disconnect(p.no); p.no.disconnect(); } p.mudo.disconnect(); } catch (e) { /* já solto */ }
  }
  /* Quadros de PCM16 na taxa pedida (16000 para transcrição, 24000 para tempo real). O microfone precisa estar aberto. */
  function capturar({ taxa = 16000, quadroMs = 20, aoQuadro }) {
    const c = ctx(); if (!c || !mic.fluxo) throw new Erro('microfone', T('O microfone ainda não foi aberto.'));
    const re = new Reamostrador(c.sampleRate, taxa), med = medidor(taxa), n = Math.round(taxa * quadroMs / 1000); let q = new Float32Array(n), i = 0, pausada = false;
    const cap = {
      taxa, _entrar(bloco) {
        if (pausada) return; const y = re.processar(bloco);
        for (let k = 0; k < y.length;) {
          const m = Math.min(n - i, y.length - k); q.set(y.subarray(k, k + m), i); i += m; k += m;
          if (i === n) { const f = q; q = new Float32Array(n); i = 0; try { aoQuadro({ pcm: paraInt16(f), ...med(f) }); } catch (e) { console.error('[captura]', e); } if (!mic.capturas.has(cap)) return; }
        }
      },
      pausar(v = true) { pausada = v; if (v) { re.zerar(); i = 0; } },
      parar() { if (mic.capturas.delete(cap) && !mic.capturas.size) desligarProcessador(); }
    };
    mic.capturas.add(cap); ligarProcessador(); return cap;
  }

  /* Escuta mãos livres: recorta cada fala e entrega em WAV de 16 kHz, com o comecinho que veio antes do detector abrir. */
  function escutar(o = {}) {
    const vad = new Vad({ esperaMs: o.esperaMs || 700, ...interrupcao(), ...(o.vad || {}) }), Q = 20;
    let antes = [], fala = null, comIA = false;
    const fechar_ = motivo => {
      const pcm = fala, sobra = motivo === 'fim' ? Math.max(0, Math.floor((vad.sobraMs - 240) / Q)) : 0; fala = null; vad.zerar();
      const corte = pcm.slice(0, Math.max(1, pcm.length - sobra));                       // tira o silêncio do fim, deixa 240 ms
      antes = pcm.slice(-10);
      return { pcm: juntar(corte), ms: corte.length * Q };
    };
    const cap = capturar({ taxa: 16000, quadroMs: Q, aoQuadro(q) {
      const falando = !!(o.falando && o.falando()), saida = falando && o.saida ? o.saida() : null;
      const ev = vad.quadro(q, { falando, saida }); o.aoQuadro && o.aoQuadro(q);
      if (fala) { fala.push(q.pcm); o.aoPedaco && o.aoPedaco(q.pcm); } else { antes.push(q.pcm); const max = falando ? 28 : 16; while (antes.length > max) antes.shift(); }
      if (ev === 'inicio') { fala = antes; antes = []; comIA = falando; o.aoInicio && o.aoInicio({ interrompeu: falando }); if (o.aoPedaco && fala) for (const p of fala) o.aoPedaco(p); }
      else if (ev === 'suspeita') o.aoSuspeita && o.aoSuspeita();
      else if (ev === 'falso') o.aoFalso && o.aoFalso();
      else if (ev === 'fim' && fala) { const r = fechar_('fim'); o.aoFim && o.aoFim({ ...r, wav: wav(r.pcm), interrompeu: comIA }); }
      else if (ev === 'descartado' && fala) { fechar_('fim'); o.aoDescartar && o.aoDescartar(); }
    } });
    return {
      vad, ativa: () => !!fala,
      /* "Enviar agora": fecha a fala sem esperar o silêncio. */
      terminarJa() { if (!fala) return false; const r = fechar_('ja'); o.aoFim && o.aoFim({ ...r, wav: wav(r.pcm), interrompeu: comIA }); return true; },
      descartar() { fala = null; antes = []; vad.zerar(); },
      pausar(v = true) { cap.pausar(v); if (v) { fala = null; antes = []; vad.zerar(); } },
      parar() { cap.parar(); fala = null; }
    };
  }
  /* Gravação comandada pela pessoa (ditado, apertar para falar). */
  function gravar({ maxMs = 600000, aoNivel, aoLimite } = {}) {
    const pcm = [], vad = new Vad(); let vozMs = 0, ms = 0, fim = false;
    const cap = capturar({ taxa: 16000, aoQuadro(q) { pcm.push(q.pcm); ms += 20; vad.quadro(q); if (vad.ativa || q.db > -38) vozMs += 20; aoNivel && aoNivel(q.db); if (ms >= maxMs) { cap.parar(); if (!fim) { fim = true; aoLimite && aoLimite(); } } } });
    return { terminar() { fim = true; cap.parar(); return { wav: wav(pcm), ms, teveFala: vozMs >= 160 }; }, cancelar() { fim = true; cap.parar(); pcm.length = 0; } };
  }

  /* Como interromper a IA neste aparelho. direto = a voz é a do navegador, que não passa pelo som da página. */
  function interrupcao({ direto = false } = {}) {
    if (CA.prefs.get('voz.fone', false)) return { porVoz: true, extraDb: 2, interrompeMs: 200 };   // de fone não há eco
    if (CA.amb.ios) return { porVoz: false, extraDb: 12, interrompeMs: 400 };
    if (direto) return { porVoz: true, extraDb: 12, interrompeMs: 400 };
    return CA.amb.android ? { porVoz: true, extraDb: 10, interrompeMs: 350 } : { porVoz: true, extraDb: 8, interrompeMs: 280 };
  }

  /* ---------- tocador ----------
     Um ganho por turno: ao cortar, o turno velho some em 15 ms e o novo já pode começar no volume certo.
     O nível é medido antes do volume escolhido, para a animação não murchar com o som baixo. */
  class Tocador {
    constructor(pegarCtx) { this.pegar = pegarCtx; this.turno = 0; this.fontes = new Set(); this.marcas = new Set(); this.em = 0; this.vez = null; this.pend = 0; this.baixo = false; }
    get c() {
      const c = this.pegar(); if (!c) throw new Erro('sem-suporte', T('Este navegador não toca áudio gerado na página.'));
      if (this._c !== c) { this._c = c; this.fontes.clear(); this.em = 0; this.saida = c.createGain(); this.duck = c.createGain(); this.an = c.createAnalyser(); this.an.fftSize = 1024; this.duck.connect(this.an); this.an.connect(this.saida); this.saida.connect(c.destination); this.volume(); this._bus(); }
      return c;
    }
    _bus() { this.bus = this._c.createGain(); this.bus.connect(this.duck); }
    /* pref 0..100 ao quadrado: o ouvido percebe o controle por igual do começo ao fim. Nunca passa de 1, senão distorce e quebra o cancelador de eco. */
    volume() { const v = limitar((CA.prefs.get('voz.volume', 100) || 0) / 100, 0, 1); if (this.saida) this.saida.gain.value = v * v; }
    get tocando() { return this.fontes.size > 0 || this.pend > 0; }
    restante() { return this._c && this.fontes.size ? Math.max(0, this.em - this._c.currentTime) : 0; }
    _agendar(ab, silencioso) {
      const c = this._c, t = this.turno, s = c.createBufferSource(); s.buffer = ab; s.connect(this.bus);
      const sr = c.sampleRate, agora = c.currentTime; if (c.state !== 'running') acordar();
      if (this.em < agora + .005) { this.em = agora + (this.jaTocou ? .06 : .12); if (!silencioso) entradaSuave(ab, sr); }   // folga no começo e quando a rede atrasa
      this.jaTocou = true; this.em = Math.round(this.em * sr) / sr;                       // cai em amostra inteira: emenda exata
      s.start(this.em); this.em += ab.length / ab.sampleRate; const comecou = !this.fontes.size; this.fontes.add(s);
      if (comecou) ajustar();
      s.onended = () => { this.fontes.delete(s); if (t !== this.turno) return; s.aoFim && s.aoFim(); if (!this.fontes.size && !this.pend) { ajustar(); this.aoVazio && this.aoVazio(); } };
      return s;
    }
    _ordem(fn) {                                                                          // decodificar demora: quem chega depois espera a vez
      const t = this.turno; this.pend++;
      const p = (this.vez || Promise.resolve()).then(() => t === this.turno ? fn() : undefined).finally(() => { if (t === this.turno && !--this.pend) this.vez = null; });
      this.vez = p.catch(() => {}); return p;
    }
    /* PCM16 mono little-endian, em pedaços de qualquer tamanho (byte ímpar fica para o próximo). */
    pcm(bytes, taxa = 24000) {
      if (this.pend) { this._ordem(() => this._pcm(bytes, taxa)).catch(e => console.error('[tocador]', e)); return; } this._pcm(bytes, taxa);
    }
    _pcm(u, taxa) {
      const c = this.c; if (u instanceof Int16Array) u = new Uint8Array(u.buffer, u.byteOffset, u.byteLength); else if (!(u instanceof Uint8Array)) u = new Uint8Array(u);
      if (this.impar != null) { const j = new Uint8Array(u.length + 1); j[0] = this.impar; j.set(u, 1); u = j; this.impar = null; }
      if (u.length & 1) { this.impar = u[u.length - 1]; u = u.subarray(0, u.length - 1); }
      if (!u.length) return;
      const d = new DataView(u.buffer, u.byteOffset, u.byteLength), f = new Float32Array(u.length >> 1); for (let i = 0; i < f.length; i++) f[i] = d.getInt16(i * 2, true) / 32768;
      if (!this.re || this.re.de !== taxa || this.re.para !== c.sampleRate) { this._soltarResto(); this.re = new Reamostrador(taxa, c.sampleRate); }
      this._float(this.re.processar(f));
    }
    _float(y) { if (!y.length) return; const ab = this._c.createBuffer(1, y.length, this._c.sampleRate); ab.getChannelData(0).set(y); this._agendar(ab); }
    _soltarResto() { if (this.re && this._c) this._float(this.re.terminar()); }
    /* Arquivo inteiro (mp3, wav, ogg): uma frase por vez. */
    codificado(ab) { return this._ordem(async () => { const t = this.turno, c = this.c, b = await decodificar(c, ab); if (t !== this.turno) return; this.impar = null; this._soltarResto(); this._agendar(b); }); }
    /* Avisa quando a reprodução chega neste ponto. Resolve true, ou false se cortaram antes. */
    marca(fn) {
      return new Promise(ok => {
        const m = { fim: v => { if (this.marcas.delete(m)) { if (v && fn) { try { fn(); } catch (e) { console.error('[marca]', e); } } ok(v); } } }; this.marcas.add(m);
        const por = () => { if (!this.marcas.has(m)) return; try { const c = this.c; this.impar = null; this._soltarResto(); this._agendar(c.createBuffer(1, 1, c.sampleRate), true).aoFim = () => m.fim(true); } catch (e) { m.fim(false); } };
        this.pend ? this._ordem(por).catch(() => m.fim(false)) : por();
      });
    }
    abaixar(v) { this.baixo = !!v; if (this._c) this.duck.gain.setTargetAtTime(v ? .15 : 1, this._c.currentTime, v ? .02 : .08); }
    parar() {
      this.turno++; this.pend = 0; this.vez = null; this.impar = null; this.re = null; this.em = 0; this.jaTocou = false;
      const velhas = [...this.fontes], bus = this.bus; this.fontes.clear(); for (const m of [...this.marcas]) m.fim(false);
      if (this._c && bus) { bus.gain.setTargetAtTime(0, this._c.currentTime, .005); this._bus(); setTimeout(() => { for (const s of velhas) { try { s.stop(); } catch (e) { /* já parou */ } } bus.disconnect(); }, 60); }
      if (this.baixo) this.abaixar(false); if (velhas.length) ajustar();
    }
  }
  function entradaSuave(ab, sr) { const f = ab.getChannelData(0), n = Math.min(f.length, Math.round(sr * .002)); for (let i = 0; i < n; i++) f[i] *= i / n; }
  /* Safari antigo só conhece a forma com funções; a nova devolve promessa. */
  function decodificar(c, ab) {
    return new Promise((ok, no) => { const nao = () => no(new Erro('formato', T('O serviço de voz mandou um áudio que este navegador não abre.'))); let p; try { p = c.decodeAudioData(ab, ok, nao); } catch (e) { return nao(); } if (p && p.then) p.then(ok, nao); });
  }
  const tocador = new Tocador(ctx);
  CA.bus.on('pref:voz.volume', () => tocador.volume());

  const nivelTocador = leitorNivel(() => tocador.fontes.size ? tocador.an : null);
  /* A voz do navegador não passa pela página, então não dá para medir. Enquanto ela fala, um balanço no ritmo de sílabas. */
  let pulsoDesde = 0;
  function pulso(v) { pulsoDesde = v ? performance.now() : 0; }
  function nivelSaida() {
    const real = nivelTocador.ler(); if (!pulsoDesde) return real;
    const t = (performance.now() - pulsoDesde) / 1000, sil = Math.abs(Math.sin(t * 13.2 + Math.sin(t * 2.7))), pal = .62 + .38 * Math.sin(t * 3.9 + 1.3 * Math.sin(t * 1.1));
    return Math.max(real, limitar((.18 + .55 * sil * pal) * Math.min(1, t * 6), 0, 1));
  }

  /* ---------- tela acesa, aba escondida, aparelhos ---------- */
  let querTela = false, trava = null, globais = false;
  async function telaAcesa(v) {
    querTela = !!v;
    if (v) { ligarGlobais(); if (navigator.wakeLock && !trava && !document.hidden) { try { const t = await navigator.wakeLock.request('screen'); if (!querTela) return void t.release(); trava = t; t.addEventListener('release', () => { if (trava === t) trava = null; }); } catch (e) { /* bateria fraca ou sem suporte */ } } }
    else { const t = trava; trava = null; if (t) t.release().catch(() => {}); desligarGlobais(); }
  }
  function aoVisivel() { const escondida = document.hidden; if (!escondida) { acordar(); if (querTela) telaAcesa(true); } CA.bus.emit('voz:aba', { escondida }); }
  const aoTrocarAparelho = () => CA.bus.emit('voz:dispositivos');
  function ligarGlobais() { if (globais) return; globais = true; document.addEventListener('visibilitychange', aoVisivel); if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange', aoTrocarAparelho); }
  function desligarGlobais() { if (!globais || mic.fluxo || querTela) return; globais = false; document.removeEventListener('visibilitychange', aoVisivel); if (navigator.mediaDevices && navigator.mediaDevices.removeEventListener) navigator.mediaDevices.removeEventListener('devicechange', aoTrocarAparelho); }

  voz.audio = {
    ctx, destravar, acordar, situacao, permissao, comoLiberar, navegador, traduzirErro,
    abrir, fechar, trocar, dispositivos, mudo, aberto: () => !!mic.fluxo, trilha: () => mic.trilha, fluxo: () => mic.fluxo, nivel: () => nivelMic.ler(),
    capturar, escutar, gravar, interrupcao,
    tocador, Tocador, nivelSaida, pulso, telaAcesa,
    Vad, Reamostrador, reamostrar, medidor, wav, wavBytes, juntar, paraInt16, paraFloat, deBase64, paraBase64
  };
})(window.CA);
