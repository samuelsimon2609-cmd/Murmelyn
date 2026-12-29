/* Murmelyn: a conversa por voz e o ditado. Aqui mora a troca de turnos; o som fica em audio.js, quem ouve e lê em fala.js,
   a voz direta em tempo-real.js e o que se vê em tela.js.

   CA.voz.conversa
     iniciar({modo, ancora, semMicrofone}) -> Promise<bool>   chamar dentro do toque (o navegador só libera som assim)
     encerrar()   interromper()   mudo(bool?)   digitar(texto)   enviarJa()   segurar(bool)   tentarDeNovo()   continuar()
     ligada()  estado()  modo()  nivel() 0..1   soEscrever()   trocarModo(modo)   reabrir()  info() -> {modo, estado, mudo, semMicrofone, convId, desde, motor, usd}
     situacao() -> {ok, codigo, titulo, texto}      dá para falar aqui? (não pede permissão)
   estados: desligada, conectando, ouvindo, pensando, falando, interrompida, mudo, erro
   modos:   economica    = reconhecimento de fala + o modelo escolhido no chat + leitura em voz alta, frase por frase
            tempo-real   = a própria IA ouve e fala (Gemini Live, OpenAI Realtime, Grok voz)
   As mensagens caem na conversa aberta, com extra.voz marcando o que foi falado.

   CA.voz.ditado
     iniciar(aoTexto) -> Promise<bool>   aoTexto({texto, final, fim}) com o texto inteiro ditado até agora
     parar() confirma    cancelar() desfaz    ativo()    nivel()    temNivel()    desde()

   Eventos no bus
     'voz:estado'  {estado, antes, modo, motivo?, erro?:{codigo,titulo,texto,acoes}}
     'voz:pessoa'  {texto, final}                     legenda de quem fala
     'voz:ia'      {turno, id, texto}                 uma frase começou a soar (no tempo real o texto cresce com o mesmo id)
     'voz:palavra' {id, ate}                          a fala chegou até este caractere da frase
     'voz:cortou'  {turno}                            a fala da IA parou no meio
     'voz:recado'  {texto}                            algo que vale mostrar na legenda sem parar a conversa
     'voz:ditado'  {ativo, transcrevendo?, cancelado?}
   Preferências: voz.modo, voz.motor, voz.motorModelo, voz.motorVoz ({motor: voz}), voz.pausa, voz.segurar, voz.lembrete, voz.pararSozinha, voz.pontuacao */
'use strict';
(function (CA) {
  const U = CA.util, V = CA.voz = CA.voz || {}, bus = CA.bus;
  Object.assign(CA.prefs.padroes, {
    'voz.modo': 'economica', 'voz.motor': '', 'voz.motorModelo': {}, 'voz.motorVoz': {},
    'voz.pausa': 'normal',        // rapido | normal | calmo
    'voz.segurar': false,         // true = só ouve enquanto a pessoa segura espaço ou a gota
    'voz.lembrete': false,        // pergunta "ainda está aí?" depois de um tempo sem fala
    'voz.pararSozinha': 5,        // minutos sem fala até desligar o microfone; 0 = nunca
    'voz.pontuacao': true         // "vírgula", "ponto final", "nova linha" no ditado
  });
  const pref = k => CA.prefs.get('voz.' + k), A = () => V.audio;
  const PAUSAS = { rapido: 500, normal: 800, calmo: 1400 }, LEMBRETE_MS = 40000, CORTE_VAZIO_MS = 2200;
  const som = n => { try { CA.sons?.tocar?.(n); } catch (e) { /* som é acessório */ } };

  /* ================= estado ================= */
  const S = { ligada: false, estado: 'desligada', modo: 'economica', conv: null, vez: 0 };
  function mudar(estado, extra) {
    const antes = S.estado; if (estado === antes && !extra) return;
    S.estado = estado; if (estado !== 'erro') S.erro = null;
    bus.emit('voz:estado', { estado, antes, modo: S.modo, ...extra }); vigiarSilencio();
  }
  const depois = (ms, fn) => { const v = S.vez; return setTimeout(() => { if (S.ligada && v === S.vez) fn(); }, ms); };

  /* ================= dá para falar aqui? ================= */
  const TITULOS = {
    conteudo: T('No celular, a voz precisa de um link https'), inseguro: T('A voz precisa de um link https'), embutido: T('Este navegador não libera o microfone'),
    negado: T('O microfone está bloqueado'), 'negado-sistema': T('O microfone está bloqueado no aparelho'), dispensado: T('Faltou liberar o microfone'), 'sem-microfone': T('Nenhum microfone encontrado'),
    ocupado: T('O microfone está em uso'), 'sem-suporte': T('Este navegador não ouve'), 'sem-ouvinte': T('Este navegador não transcreve fala'), stt: T('A transcrição parou'),
    'sem-modelo': T('Falta conectar uma inteligência artificial'), chave: T('A chave não funcionou'), saldo: T('Acabou o crédito do provedor'), permissao: T('Esta chave não tem acesso'),
    modelo: T('O modelo não está disponível'), limite: T('O provedor pediu para esperar'), offline: T('Você está sem internet'), rede: T('A conexão falhou'), servidor: T('O provedor está com problema'), contexto: T('A conversa ficou longa demais')
  };
  const MIC = /^(conteudo|inseguro|embutido|negado|negado-sistema|dispensado|sem-microfone|ocupado|sem-suporte|sem-ouvinte|stt|microfone)$/;
  /* No iPhone e no Android um arquivo aberto do aparelho quase nunca chega ao microfone. A explicação já diz a saída. */
  const HTTPS = T('O navegador do celular não libera o microfone para uma página aberta como arquivo. Coloque o Murmelyn num endereço https (Vercel, Netlify e GitHub Pages têm plano grátis) e abra por ele. Aqui você ainda pode escrever e ouvir as respostas.');
  const noCelularComoArquivo = () => CA.amb.arquivoLocal && (CA.amb.android || CA.amb.ios);
  function situacao() {
    const nao = (codigo, texto) => ({ ok: false, codigo, titulo: TITULOS[codigo] || T('A voz não abriu'), texto });
    if (!A()) return nao('sem-suporte', T('A parte de voz não carregou. Recarregue a página.'));
    const s = A().situacao();
    if (!s.ok) return nao(s.codigo, noCelularComoArquivo() ? HTTPS : s.mensagem);
    if (!V.ouvintes?.disponiveis?.().length) return nao('sem-ouvinte', T('Use o Chrome ou o Edge no computador, ou conecte uma chave da Groq ou do Gemini, que têm uso grátis e transcrevem a sua fala. Você também pode escrever e ouvir as respostas.'));
    return { ok: true, codigo: 'ok', titulo: '', texto: '' };
  }
  function descrever(e) {
    const codigo = e?.codigo || 'desconhecido', mic = MIC.test(codigo);
    const texto = mic && noCelularComoArquivo() ? HTTPS : e?.mensagem || (e?.codigo && e.message) || T('Algo falhou na conversa por voz. Tente de novo.');
    const acoes = codigo === 'sem-modelo' || codigo === 'chave' ? ['chaves', 'fechar'] : mic ? [/^(conteudo|inseguro|embutido|sem-suporte)$/.test(codigo) ? null : 'tentar', codigo === 'sem-ouvinte' || codigo === 'stt' ? 'chaves' : null, 'escrever'].filter(Boolean) : ['tentar', 'continuar'];
    return { codigo, titulo: TITULOS[codigo] || T('A conversa parou'), texto, acoes };
  }
  function falhou(e) {
    if (e?.codigo === 'cancelado' || !S.ligada) return;
    calarIA(); pausarEscuta(true); const erro = S.erro = descrever(e); som('erro');
    mudar('erro', { erro }); S.erro = erro;
  }

  /* ================= ritmo das palavras =================
     Nenhum leitor diz em que palavra está. A legenda anda por uma estimativa por sílabas e pontuação, que se corrige
     a cada frase com o tempo que a frase levou de verdade. Cada voz guarda o seu ritmo. */
  const ritmos = new Map();                                     // leitor -> ms por unidade
  const UNIDADE = 64, ADIANTE = 60;                             // a palavra acende 60 ms antes: legenda adiantada passa, atrasada incomoda
  const peso = w => 1.2 + (w.match(/[aeiouáéíóúâêôãõàü]+/gi) || []).length * 2.1 + (/\d/.test(w) ? w.replace(/\D/g, '').length * 2.4 : 0) + (/[.!?…]$/.test(w) ? 5 : /[,;:]$/.test(w) ? 2.6 : 0);
  class Ritmo {
    constructor(id, chave, vel = 1) { Object.assign(this, { id, chave, vel, palavras: [], lidas: 0, i: 0, unidades: 0, t: 0, inicio: performance.now() }); }
    crescer(texto) {                                            // texto = a frase inteira até agora
      const re = /\S+/g; re.lastIndex = this.lidas; let m;
      while ((m = re.exec(texto))) { const p = peso(m[0]); this.palavras.push({ fim: re.lastIndex, p }); this.unidades += p; this.lidas = re.lastIndex; }
      if (!this.t && this.i < this.palavras.length) { this.proxima = Math.max(this.proxima || 0, performance.now() - ADIANTE); this.andar(); }
    }
    andar() {
      this.t = 0; const u = (ritmos.get(this.chave) || UNIDADE) / this.vel, agora = performance.now(); let ate = 0;
      while (this.i < this.palavras.length && this.proxima <= agora) { const w = this.palavras[this.i++]; ate = w.fim; this.proxima += w.p * u; }
      if (ate) bus.emit('voz:palavra', { id: this.id, ate });
      if (this.i < this.palavras.length && !this.morto) this.t = setTimeout(() => this.andar(), Math.max(16, this.proxima - agora));
    }
    /* a frase acabou de soar: acende o que faltou e aprende com o tempo real */
    fim() {
      if (this.morto) return; this.parar(); const real = performance.now() - this.inicio;
      if (this.unidades > 25 && real > 400) { const medido = U.limitar(real * this.vel / this.unidades, 30, 130), antes = ritmos.get(this.chave) || UNIDADE; ritmos.set(this.chave, antes * .6 + medido * .4); }
      if (this.palavras.length && this.i < this.palavras.length) bus.emit('voz:palavra', { id: this.id, ate: Infinity });
    }
    parar() { this.morto = true; clearTimeout(this.t); this.t = 0; }
  }

  /* ================= o que a IA precisa saber na voz ================= */
  const noIdioma = l => /^pt/i.test(l || 'pt-BR') ? 'em português do Brasil' : 'no idioma em que a pessoa falar (' + l + ')';
  function instrucao() {
    return 'Você está numa conversa por voz, ' + noIdioma(pref('idioma')) + '. O que você escrever vai ser lido em voz alta, então o que vem a seguir vale mais do que qualquer regra de formato dita antes. Fale como gente: comece direto pela resposta, com uma primeira frase bem curta. '
      + 'Na maioria das vezes bastam de uma a três frases; passe disso só quando a pessoa pedir detalhe. Uma pergunta por vez. '
      + 'Não use Markdown, lista, título, tabela, emoji nem link. Se precisar de código ou de uma lista longa, diga em uma frase o que é e ofereça escrever no chat. '
      + 'Escreva valores, datas, horas e siglas do jeito que se fala. '
      + 'A fala da pessoa passou por um reconhecedor e pode vir com palavra trocada: entenda pelo contexto e, se ficar em dúvida, pergunte em uma frase.'
      + (V.estilos?.instrucao() ? ' ' + V.estilos.instrucao() : '');
  }
  CA.ganchos.sistema.push(conv => {
    if (!S.ligada || S.modo !== 'economica' || !conv || conv.id !== S.conv?.id) return '';
    // a pessoa não ouviu a resposta até o fim: sem isto o modelo acha que ela sabe tudo o que ele escreveu
    const c = S.corte; return instrucao() + (c ? ` A pessoa interrompeu a sua última resposta. Ela só ouviu até aqui: "${c.slice(-220)}".` : '');
  });

  /* ================= modo econômico ================= */
  const eco = { ouvir: null, op: null };
  const porVoz = () => !!eco.ouvir?.porVoz?.();
  const escutando = () => !!eco.ouvir;

  async function abrirEscuta() {
    const v = S.sessao; eco.op = {
      esperaMs: PAUSAS[pref('pausa')] || 800, idioma: pref('idioma') || undefined,
      falando: () => S.estado === 'falando', saida: () => A().nivelSaida(), faladoAgora: () => V.faladoAgora?.() || S.ultimaFrase || '',
      aoInicio: aoComecarAFalar, aoParcial: t => aoTexto(t, false), aoFinal: t => { if (!S.parcial) aoTexto(t, false); },
      aoTurno, aoNada: aoNada,
      aoSuspeita: () => S.estado === 'falando' && A().tocador.abaixar(true), aoFalso: () => A().tocador.abaixar(false),
      aoTranscrevendo: b => { S.transcrevendo = b; if (b && S.estado === 'ouvindo') bus.emit('voz:estado', { estado: 'ouvindo', antes: 'ouvindo', modo: S.modo, motivo: 'transcrevendo' }); },
      aoTroca: x => { const n = V.ouvintes.get(x.para)?.nome; if (n) bus.emit('voz:recado', { texto: T`Troquei a transcrição para ${n}.` }); ajustarDetector(); },
      aoErro: e => { eco.ouvir = null; falhou(e); }
    };
    const o = await V.ouvir(eco.op);
    if (!S.ligada || v !== S.sessao) { o.parar(); return false; }
    eco.ouvir = o; ajustarDetector(); if (S.mudo) pausarEscuta(true); return true;
  }
  /* pausa e fone podem mudar no meio da conversa */
  function ajustarDetector() {
    if (eco.op) eco.op.esperaMs = PAUSAS[pref('pausa')] || 800;
    const d = eco.ouvir?.detector?.(); if (d) Object.assign(d, { esperaMs: eco.op.esperaMs }, A().interrupcao({ direto: V.falaDireta?.() }));
  }
  function pausarEscuta(v) { if (eco.ouvir && eco.pausada !== v) { eco.pausada = v; eco.ouvir.pausar(v); } }

  /* No modo "segurar para falar" o microfone fica mudo de verdade: pausar só deixa de usar o texto, o som continuaria saindo. */
  function fecharOuvido() { pausarEscuta(true); if (S.soSegurando) A()?.mudo?.(true); }
  const taparOuvido = () => { if (S.soSegurando && !S.segurando || !porVoz()) fecharOuvido(); };

  /* ----- a pessoa ----- */
  function aoComecarAFalar(e) {
    S.falaEm = Date.now(); clearTimeout(S.tJunta); clearTimeout(S.tLembrete); vigiarSilencio();
    if (S.mudo || S.soSegurando && !S.segurando) return;
    if (S.estado === 'falando' || S.estado === 'pensando') cortarFala(e?.interrompeu);
  }
  function aoTexto(t, final) {
    if (S.mudo || S.soSegurando && !S.segurando && !S.fechando) return;
    if (S.estado === 'falando' || S.estado === 'pensando') {
      // reconhecedor sem detector (ou detector que não abriu): só corta com fala de verdade
      if (V.pareceEco(t, V.faladoAgora?.() || '') || V.soAcompanha(t) || (!V.pedeParar(t) && t.trim().split(/\s+/).length < 2)) return;
      cortarFala(true);
    }
    S.parcial = t; S.falaEm = Date.now(); clearTimeout(S.tJunta); vigiarSilencio();
    bus.emit('voz:pessoa', { texto: juntar(S.guardado, t), final: !!final });
  }
  const juntar = (a, b) => [a, b].filter(Boolean).join(' ').trim();
  const SAIR = /^(?:pode )?(?:encerr|termin|deslig)(?:ar|a|e) (?:a )?(?:conversa|chamada|ligação|voz)(?: por voz)?[.!]?$/i;

  /* "espera" sozinho é um pedido de silêncio; "espera, e se for de noite?" é uma pergunta */
  const soParar = t => V.pedeParar(t) && !t.replace(/^(?:para|pare|parou|esper[ae]|pera[ií]?|chega|sil[eê]ncio|quieto|stop|cala(?: a boca)?|um momento|s[oó] um (?:minuto|segundo|pouco))/i, '').replace(/\b(?:a[ií]|j[aá]|agora|por favor|um pouco)(?![\p{L}])|[\s.,!]/giu, '');
  function aoTurno(t) {
    S.parcial = ''; t = String(t || '').trim(); if (!t) return aoNada();
    if (S.mudo && !S.fechando) return;
    if (S.segurando) { S.guardado = juntar(S.guardado, t); bus.emit('voz:pessoa', { texto: S.guardado, final: false }); return; }   // ainda segurando: junta e espera soltar
    if (S.soSegurando && !S.fechando) return;
    if (S.estado === 'falando' || S.estado === 'pensando') { if (V.soAcompanha(t) || V.pareceEco(t, V.faladoAgora?.() || '')) return; cortarFala(true); }
    const tudo = juntar(S.guardado, t);
    // "hum", "sim", "tá bom" por cima da resposta são só companhia: retoma de onde parou
    if (S.pausada && !S.guardado && V.soAcompanha(t)) { bus.emit('voz:pessoa', { texto: '', final: true }); return retomar(); }
    if (S.pausada && soParar(tudo)) { S.guardado = ''; desistirDaFala(); bus.emit('voz:pessoa', { texto: tudo, final: true }); return voltarAOuvir(); }
    if (SAIR.test(tudo)) return encerrar();
    const pedido = V.pedidos?.ler(tudo); if (pedido && atenderPedido(pedido, tudo)) return;
    // serviço que só entrega a fala pronta: se ela acabou em "e", "mas", vírgula, espera a continuação antes de responder
    const vivo = V.ouvintes?.get?.(eco.ouvir?.ouvinte?.())?.aoVivo;
    if (!vivo && !S.fechando && V.fraseAberta(tudo)) { S.guardado = tudo; bus.emit('voz:pessoa', { texto: tudo, final: false }); S.tJunta = depois(eco.op.esperaMs + 700, () => { const x = S.guardado; S.guardado = ''; x && responder(x); }); return; }
    S.guardado = ''; responder(tudo);
  }
  /* "mais devagar", "repete": resolvido aqui na hora, sem gastar uma pergunta à IA */
  function atenderPedido(p, frase) {
    const r = S.r; if (p.tipo === 'repetir' && !(r && (r.texto || r.bruto))) return false;
    // mudou só o jeito de falar no meio de uma resposta: aplica e continua de onde parou, já do jeito novo
    if (S.pausada && !S.pausada.local && /^(lento|rapido|ritmo-normal|alto|baixo)$/.test(p.tipo)) { S.guardado = ''; V.pedidos.fazer(p); bus.emit('voz:pessoa', { texto: frase, final: true }); retomar(); return true; }
    S.guardado = ''; const anterior = r?.texto || r?.bruto || '';
    desistirDaFala(); bus.emit('voz:pessoa', { texto: frase, final: true });
    if (p.tipo === 'mudo') { mudo(true); return true; }
    const resposta = p.tipo === 'repetir' ? anterior : V.pedidos.fazer(p); if (!resposta) return false;
    const novo = novaResposta(); novo.acabou = true; novo.local = true; novo.texto = anterior;                        // "repete" depois de um ajuste ainda repete a resposta
    novo.bruto = resposta; taparOuvido(); mudar('pensando'); novo.fala.juntar(resposta); novo.fala.terminar(); return true;
  }
  function aoNada() {
    S.parcial = ''; if (S.fechando) S.fechando = false; if (S.pausada) return retomar();
    if (S.guardado && !S.segurando) { const x = S.guardado; S.guardado = ''; responder(x); }
  }

  /* ----- a resposta ----- */
  function novaResposta() {
    S.pausada = null; clearTimeout(S.tCorte); V.calar(); const r = S.r = { turno: ++S.vez, no: null, bruto: '', acabou: false, n: 0, em: Date.now() };
    A()?.tocador?.abaixar?.(false); r.fala = abrirFala(r); return r;
  }
  function abrirFala(r) {
    let ritmo = null; const chave = () => V.leitores?.atual?.()?.id || 'voz';
    const fecharRitmo = corta => { if (!ritmo) return; corta ? ritmo.parar() : ritmo.fim(); ritmo = null; };
    const f = V.fluxoFala({
      aoFrase: ({ texto }) => {
        if (S.r !== r || r.fala !== f) return; fecharRitmo();
        if (S.estado !== 'falando') { taparOuvido(); mudar('falando'); }
        const id = r.turno + '.' + r.n++; S.ultimaFrase = texto; bus.emit('voz:ia', { turno: r.turno, id, texto });
        ritmo = new Ritmo(id, chave(), U.limitar(Number(pref('velocidade')) || 1, .5, 2)); ritmo.crescer(texto);
      },
      aoFim: res => {
        fecharRitmo(!res.completo); if (S.r !== r || r.fala !== f) return;
        r.ouvido = juntar(r.ouvido, res.falado); r.cortada = res.cortada; r.fala = null;
        if (r.pausando) return;                                  // quem cortou decide o que vem depois
        if (res.erro) { bus.emit('voz:recado', { texto: res.erro.mensagem || T('Não consegui ler a resposta em voz alta. Ela está no chat.') }); }
        S.corte = ''; marcarNo(r, {}); if (S.ligada) voltarAOuvir();
      }
    });
    return f;
  }
  function marcarNo(r, extra) { if (!r?.no) return; r.no.extra = { ...r.no.extra, voz: { ...(r.no.extra?.voz || {}), ...extra } }; CA.conversas?.salvar?.(S.conv); }

  /* parar() do motor só termina na volta seguinte do navegador; enviar antes disso seria recusado */
  async function livre(conv) { for (let i = 0; i < 60 && CA.motor.gerando?.(conv.id); i++) await U.espera(i < 5 ? 0 : 25); }
  async function responder(texto, partes) {
    if (!S.ligada) return; const antes = S.r;
    bus.emit('voz:pessoa', { texto, final: true });
    // continuou a mesma frase logo depois de a IA começar a pensar: junta as duas numa pergunta só
    const emenda = antes && antes.pergunta && !antes.ouvido && !antes.cortada && !antes.n && Date.now() - antes.em < 8000 && antes.no?.pai && S.conv ? antes : null;
    S.fechando = false; clearTimeout(S.tSolta); S.lembrou = false; desistirDaFala(); if (emenda) S.corte = ''; taparOuvido();
    const r = novaResposta(); r.pergunta = emenda ? juntar(emenda.pergunta, texto) : texto; mudar('pensando');
    try {
      if (!CA.motor?.enviar) throw new V.Erro('sem-modelo', T('O motor do chat não carregou. Recarregue a página.'));
      const conv = S.conv; await livre(conv); if (S.r !== r) return;
      const folha = conv.folha; if (emenda) conv.folha = conv.nos[emenda.no.pai]?.pai ?? null;                    // a pergunta emendada vira irmã da primeira
      const nivel = conv.params?.raciocinio;
      const ok = await CA.motor.enviar({ texto: r.pergunta, partes: partes || [], conv, params: { voz: true, ...(!nivel || nivel === 'auto' ? { raciocinio: 'low' } : {}) } });   // pensar muito, na voz, é silêncio
      if (ok === false) { if (emenda) conv.folha = folha; if (S.r === r && !r.no) voltarAOuvir(); }               // um gancho segurou o envio
    } catch (e) { if (S.r === r && S.estado !== 'erro') falhou(e?.codigo ? e : { codigo: 'desconhecido', mensagem: '' }); if (!e?.codigo) console.error('[voz]', e); }
  }

  bus.on('resposta:inicio', ({ conv, no, voz }) => {
    if (voz || !S.ligada || S.modo !== 'economica' || conv?.id !== S.conv?.id) return;
    let r = S.r;
    if (!r || r.no && r.no.id !== no.id || r.acabou) {                 // mandou pelo campo do chat, ou pediu para refazer
      desistirDaFala(true); r = novaResposta(); taparOuvido();
      const pai = conv.nos?.[no.pai], t = pai && CA.conversas?.textoDe?.(pai); if (t) { r.pergunta = t; bus.emit('voz:pessoa', { texto: t, final: true }); } mudar('pensando');
    }
    r.no = no; no.extra = { ...no.extra, voz: { modo: 'economica' } };
  });
  bus.on('resposta:delta', ({ no, tipo, delta, voz }) => {
    const r = S.r; if (voz || !S.ligada || !r || r.no?.id !== no?.id || tipo !== 'texto' || !delta) return;
    r.bruto += delta; if (!S.pausada) r.fala?.juntar(delta);
  });
  bus.on('resposta:fim', ({ no, voz }) => { const r = S.r; if (voz || !S.ligada || !r || r.no?.id !== no?.id) return; r.acabou = true;
    if (no.estado === 'parado' && r.fala) { desistirDaFala(true); return voltarAOuvir(); }       // apertou Parar no chat
    if (!S.pausada) S.corte = ''; r.fala?.terminar();
  });
  bus.on('resposta:erro', ({ no, erro, voz }) => {
    const r = S.r; if (voz || !S.ligada || !r || !r.no || r.no.id !== no?.id) return; r.acabou = true;
    if (!erro || erro.codigo === 'cancelado' || no?.estado === 'parado') { if (r.fala) { desistirDaFala(true); voltarAOuvir(); } return; }
    const e = descrever(erro); falhou(erro);
    // quem está de mãos livres não está olhando a tela: diz o problema em voz alta
    if (V.leitores?.disponiveis?.().length) V.falar(e.titulo + '. ' + e.texto, { leitor: 'navegador', aoFim: res => { if (res.completo && S.ligada && S.erro && S.erro.codigo === e.codigo && /^(limite|servidor|rede)$/.test(e.codigo)) continuar(); } });
  });

  /* ----- interromper -----
     Pela voz: cala na hora, mas deixa o texto chegando. Se era tosse ou "aham", a leitura continua de onde parou.
     Pelo toque: é decisão da pessoa, então para tudo. */
  function calarIA() { const r = S.r; if (r?.fala) { r.pausando = true; r.fala.parar(); r.pausando = false; } A()?.tocador?.abaixar?.(false); }
  function cortarFala() {
    const r = S.r, falava = S.estado === 'falando'; if (!r) return;
    r.pausando = true; r.fala?.parar(); r.pausando = false; r.fala = null; S.pausada = r; S.corte = r.local ? '' : juntar(r.ouvido, r.cortada);
    if (falava) bus.emit('voz:cortou', { turno: r.turno });
    mudar('interrompida'); depois(140, () => { if (S.estado === 'interrompida') mudar(S.mudo ? 'mudo' : 'ouvindo'); });
    S.falaEm = Date.now(); vigiarCorte(r);
  }
  /* cortou e não veio palavra nenhuma: foi alarme falso */
  function vigiarCorte(r) {
    clearTimeout(S.tCorte); S.tCorte = setTimeout(() => {
      if (!S.ligada || S.pausada !== r) return;
      if (S.segurando || S.transcrevendo || S.parcial || S.guardado || eco.ouvir?.detector?.()?.ativa || Date.now() - S.falaEm < CORTE_VAZIO_MS - 50) return vigiarCorte(r);
      retomar();
    }, CORTE_VAZIO_MS);
  }
  function retomar() {
    const r = S.pausada; S.pausada = null; clearTimeout(S.tCorte); if (!r || !S.ligada || S.r !== r) return voltarAOuvir();
    taparOuvido();
    const liso = s => V.limparParaFala(s).replace(/\s+/g, ' ').trim(), tudo = liso(r.bruto), alvo = (r.cortada || '').replace(/\s+/g, ' ').trim(), dito = (r.ouvido || '').replace(/\s+/g, ' ').trim();
    let i = alvo ? tudo.lastIndexOf(alvo) : -1;
    if (i < 0 && dito) { const fim = dito.slice(-40), j = tudo.lastIndexOf(fim); i = j < 0 ? -1 : j + fim.length; }
    if (i < 0 && !dito && !alvo) i = 0;
    const resto = i < 0 ? '' : tudo.slice(i); S.corte = '';
    if (!resto.trim() && r.acabou) return voltarAOuvir();
    mudar('pensando'); r.fala = abrirFala(r); if (resto) r.fala.juntar(resto + (/\s$/.test(r.bruto) ? ' ' : '')); if (r.acabou) r.fala.terminar();
  }
  /* a pessoa seguiu em frente: o que faltava da resposta não interessa mais */
  function desistirDaFala(semParar) {
    const r = S.r; S.pausada = null; clearTimeout(S.tCorte); if (!r) return;
    if (r.fala) { r.pausando = true; r.fala.parar(); r.pausando = false; r.fala = null; S.corte = r.bruto && !r.local ? juntar(r.ouvido, r.cortada) : ''; }
    if (S.corte) marcarNo(r, { interrompida: true, ouvido: S.corte });
    if (!r.acabou) { r.acabou = true; if (!semParar) CA.motor?.parar?.(S.conv?.id); }
  }
  function voltarAOuvir() {
    if (!S.ligada || S.modo !== 'economica') return; S.fechando = false; S.parcial = ''; S.falaEm = Date.now();
    if (S.semMic || S.mudo) return mudar('mudo');
    if (S.soSegurando && !S.segurando) { fecharOuvido(); return mudar('ouvindo', { motivo: 'segurar' }); }
    A()?.mudo?.(false); pausarEscuta(false); mudar('ouvindo');
  }

  /* ================= tempo real ================= */
  const vivo = { s: null };
  function motorAtual() {
    const l = V.tempoReal?.motores?.() || [], p = pref('motor');
    return l.find(m => m.id === p && m.disponivel()) || l.find(m => m.disponivel()) || l.find(m => m.id === p) || l[0] || null;
  }
  function escolhas(m) {
    const mod = pref('motorModelo')?.[m.id], vz = pref('motorVoz')?.[m.id];
    return { modelo: m.modelos.find(x => x.id === mod)?.id || m.modelos.find(x => x.recomendado)?.id || m.modelos[0]?.id, voz: m.vozes.find(x => x.id === vz)?.id || m.vozes.find(x => x.recomendada)?.id || m.vozes[0]?.id };
  }
  async function instrucaoViva() {
    const c = S.conv, extras = Promise.all(CA.ganchos.sistema.map(async f => { try { return await f(c); } catch (e) { return ''; } }));
    const l = await Promise.race([extras, U.espera(500).then(() => [])]);     // memória e assistente entram também, sem segurar a conexão
    return [instrucao(), c?.sistema, ...l].filter(x => typeof x === 'string' && x.trim()).join('\n\n');
  }
  async function abrirVivo() {
    const m = motorAtual(); if (!m) throw new V.Erro('sem-suporte', T('A voz em tempo real não carregou. Use o modo econômico.'));
    if (!m.disponivel()) throw new V.Erro('chave', T`${m.motivo()} Conecte uma chave do ${m.nome} ou volte para o modo econômico.`);
    const v = S.sessao, instrucoes = await instrucaoViva(); if (!S.ligada || v !== S.sessao) return false;
    const meu = fn => (...a) => { if (S.ligada && v === S.sessao) fn(...a); }, e = escolhas(m);
    S.motor = m; Object.assign(vivo, { falas: new Map(), ia: null, ultima: null, pendente: null, uso: null, ultimaOrdem: 0, nivelMic: 0, nivelVoz: 0, ritmo: null });
    const caminho = CA.conversas?.caminho?.(S.conv) || [];
    vivo.s = V.tempoReal.conectar({
      motor: m.id, modelo: e.modelo, voz: e.voz, idioma: pref('idioma') || 'pt-BR', silencioMs: PAUSAS[pref('pausa')] || 800, busca: !!S.conv?.params?.busca,
      instrucoes, historico: caminho.slice(-24),
      aoEstado: meu(estadoVivo), aoNivel: meu((mic, voz) => { vivo.nivelMic = mic; vivo.nivelVoz = voz; }),
      aoVoce: meu(voceVivo), aoIA: meu(iaVivo),
      aoInterromper: meu(() => { bus.emit('voz:cortou', { turno: vivo.ia?.id || 0 }); vivo.ritmo?.parar(); vivo.ritmo = null; mudar('interrompida'); depois(140, () => { if (S.estado === 'interrompida') mudar(S.mudo ? 'mudo' : 'ouvindo'); }); }),
      aoUso: meu(u => { S.usd = u.custo; vivo.uso = u; const f = vivo.ultima; if (f && !vivo.ia) { usoDe(f); CA.conversas.salvar(S.conv); } }), aoFonte: meu(f => { const n = vivo.ia?.no; if (n && !n.fontes.some(x => x.url === f.url)) { n.fontes.push({ titulo: f.titulo, url: f.url, trecho: '' }); CA.conversas.salvar(S.conv); } }),
      aoAviso: meu(t => bus.emit('voz:recado', { texto: t })), aoErro: meu(e2 => { vivo.erro = true; fecharFalas(); falhou(e2); })
    });
    vivo.s.pronta?.catch?.(() => { /* aoErro já contou */ });
    if (S.mudo) vivo.s.mudo(true); return true;
  }
  function estadoVivo(e, { motivo } = {}) {
    if (e === 'encerrado') { fecharFalas(); if (!vivo.erro) encerrar(); return; }
    if (S.estado === 'erro') return;
    if (e === 'ouvindo') { vivo.ritmo?.fim(); vivo.ritmo = null; return mudar(S.mudo ? 'mudo' : 'ouvindo', motivo ? { motivo } : undefined); }
    if (e === 'reconectando') return mudar('conectando', { motivo: 'reconectando' });
    mudar(e);
  }
  /* Um nó por fala. A transcrição da pessoa pode chegar depois da resposta: nesse caso o lugar dela fica guardado. */
  const noVoz = (papel, extra) => ({ papel, partes: [{ tipo: 'texto', texto: '' }], provId: S.motor.provId, modelo: vivo.s?.modelo || '', estado: papel === 'user' ? 'ok' : 'gerando', extra: { voz: { modo: 'tempo-real', ...extra } } });
  function voceVivo(texto, final, { id, ordem }) {
    let f = vivo.falas.get(id); S.falaEm = Date.now(); vigiarSilencio();
    if (!f) {
      f = vivo.pendente && ordem < vivo.pendente.antesDe ? vivo.pendente : null;
      if (f) { vivo.pendente = null; clearTimeout(f.t); f.tarde = true; } else { fecharIA(); f = { no: CA.conversas.adicionar(S.conv, S.conv.folha, noVoz('user')) }; }
      vivo.falas.set(id, f);
    }
    f.no.partes[0].texto = texto; if (!f.tarde) bus.emit('voz:pessoa', { texto, final });
    CA.conversas.salvar(S.conv); bus.emit('conversa:mudou', S.conv); if (final) nomear(texto);
  }
  function iaVivo(texto, final, { id, ordem, interrompido, ouvido }) {
    let f = vivo.falas.get(id);
    if (!f) {
      fecharIA(); const pai = S.conv.nos[S.conv.folha];
      if (!pai || pai.papel !== 'user') {
        const p = vivo.pendente = { no: CA.conversas.adicionar(S.conv, S.conv.folha, noVoz('user', { pendente: true })), antesDe: ordem };
        p.t = setTimeout(() => { if (vivo.pendente === p) { vivo.pendente = null; semTranscricao(p); } }, 9000);
      }
      f = { id, no: CA.conversas.adicionar(S.conv, S.conv.folha, noVoz('assistant')), usoAntes: vivo.uso, em: Date.now() }; vivo.falas.set(id, f); vivo.ia = f;
      bus.emit('resposta:inicio', { conv: S.conv, no: f.no, voz: true });
    }
    const p = f.no.partes[0], delta = texto.startsWith(p.texto) ? texto.slice(p.texto.length) : ''; p.texto = texto;
    if (interrompido) f.no.extra.voz = { ...f.no.extra.voz, interrompida: true, ouvido: ouvido || '' };
    if (f.fechada) { CA.conversas.salvar(S.conv); bus.emit('conversa:mudou', S.conv); return; }
    if (delta) bus.emit('resposta:delta', { conv: S.conv, no: f.no, tipo: 'texto', delta, voz: true });
    if (!interrompido) {
      bus.emit('voz:ia', { turno: id, id, texto });
      if (!vivo.ritmo || vivo.ritmo.id !== id) { vivo.ritmo?.parar(); vivo.ritmo = new Ritmo(id, 'vivo:' + S.motor.id); }
      vivo.ritmo.crescer(texto);
    }
    if (final) fecharIA(f);
  }
  /* a conta da sessão é acumulada; cada resposta fica com a diferença. Costuma chegar depois do fim da fala. */
  function usoDe(f) { const u = vivo.uso, a = f.usoAntes || {}; if (u) f.no.uso = { ...Object.fromEntries(['entrada', 'cache', 'saida', 'raciocinio', 'custo'].map(k => [k, Math.max(0, (u[k] || 0) - (a[k] || 0))])), estimado: true }; }
  function registrarUso() {
    const u = vivo.uso; vivo.uso = vivo.ultima = null; if (!u || !(u.entrada || u.saida || u.custo)) return;
    const x = { id: U.uid('u'), quando: Date.now(), provId: S.motor.provId, modelo: vivo.modelo || '', entrada: u.entrada || 0, cache: u.cache || 0, saida: u.saida || 0, custo: u.custo ?? null, tipo: 'voz', estimado: true, conv: S.conv && !S.conv.temporaria ? S.conv.id : null };
    CA.db.por('uso', x).catch(() => { /* sem espaço: segue sem a conta */ }); bus.emit('uso', x);
  }
  function fecharIA(f = vivo.ia) {
    if (!f || f.fechada) return; f.fechada = true; if (vivo.ia === f) vivo.ia = null; const n = f.no; n.estado = 'ok'; n.ms = Date.now() - f.em;
    vivo.ultima = f; usoDe(f);
    CA.conversas.salvar(S.conv); bus.emit('resposta:fim', { conv: S.conv, no: n, voz: true });
  }
  function semTranscricao(p) { p.no.partes[0].texto = T('(fala sem transcrição)'); CA.conversas.salvar(S.conv); bus.emit('conversa:mudou', S.conv); }
  function fecharFalas() { vivo.ritmo?.parar(); vivo.ritmo = null; fecharIA(); if (vivo.pendente) { const p = vivo.pendente; vivo.pendente = null; clearTimeout(p.t); semTranscricao(p); } }
  /* no tempo real o motor não passa pela conversa, então o título sai daqui */
  function nomear(t) { const c = S.conv; if (!c || c.tituloManual || S.nomeou || c.titulo && c.titulo !== T('Nova conversa')) return; S.nomeou = true; t = t.replace(/\s+/g, ' ').trim(); CA.conversas.renomear(c.id, t.length > 48 ? t.slice(0, 48).replace(/\s+\S*$/, '') + '…' : t, { manual: false }); }

  /* ================= silêncio ================= */
  function vigiarSilencio() {
    clearTimeout(S.tLembrete); clearTimeout(S.tParar);
    if (!S.ligada || S.semMic || !(S.estado === 'ouvindo' || S.estado === 'mudo')) return;
    if (pref('lembrete') && S.estado === 'ouvindo' && !S.lembrou && S.modo === 'economica') S.tLembrete = setTimeout(() => {
      if (S.estado !== 'ouvindo' || S.parcial) return; S.lembrou = true; const r = novaResposta(); r.acabou = true; r.fala.juntar(T('Ainda está aí? Pode falar quando quiser.')); r.fala.terminar();
    }, LEMBRETE_MS);
    const min = Number(pref('pararSozinha')) || 0;
    if (min) S.tParar = setTimeout(() => { encerrar(); CA.ui?.aviso?.(T`Desliguei a voz depois de ${min} ${min === 1 ? T('minuto') : T('minutos')} sem fala.`, { acao: { texto: T('Voltar a falar'), fazer: () => { iniciar(); } } }); }, min * 60000);
  }

  /* ================= comandos ================= */
  async function iniciar({ modo, semMicrofone = false } = {}) {
    if (S.ligada) { bus.emit('voz:mostrar'); return true; }
    if (D) ditado.cancelar();
    const sessao = U.uid('v'); V.calar?.();
    Object.assign(S, { ligada: true, estado: 'desligada', sessao, modo: modo || pref('modo') || 'economica', semMic: !!semMicrofone, mudo: false, segurando: false, soSegurando: !!pref('segurar'), fechando: false, conv: CA.conversas?.atual?.() || CA.conversas?.nova?.({}), r: null, pausada: null, corte: '', parcial: '', guardado: '', desde: Date.now(), falaEm: Date.now(), usd: null, motor: null, lembrou: false, nomeou: false, transcrevendo: false, erro: null });
    if (S.semMic) S.modo = 'economica';
    eco.pausada = false; vivo.erro = false;
    A()?.destravar?.(); A()?.telaAcesa?.(true); mudar('conectando'); som('ligar'); CA.sons?.abaixar?.(true);
    try {
      if (S.modo === 'tempo-real') { const s = A().situacao(); if (!s.ok) throw new V.Erro(s.codigo, s.mensagem); return await abrirVivo(); }
      const m = CA.motor?.modelo?.(); if (!m?.modelo || m.conectado === false) throw new V.Erro('sem-modelo', T('Conecte uma chave de API para ter com quem conversar. A demonstração também serve para experimentar.'));
      if (S.semMic) { mudar('mudo', { motivo: 'escrever' }); return true; }
      const s = situacao(); if (!s.ok) throw new V.Erro(s.codigo, s.texto);
      if (!(await abrirEscuta())) return false;
      voltarAOuvir(); som('ouvir'); return true;
    } catch (e) { if (S.ligada && S.sessao === sessao) { if (!e?.codigo) console.error('[voz]', e); falhou(e); } return false; }
  }
  function fecharTudo() {
    S.sessao = null;                                            // nada que ainda chegar desta sessão conta
    clearTimeout(S.tJunta); clearTimeout(S.tCorte); clearTimeout(S.tLembrete); clearTimeout(S.tParar); clearTimeout(S.tSolta);
    const r = S.r; if (r?.fala) { r.pausando = true; r.fala.parar(); r.fala = null; } S.r = S.pausada = null; V.calar?.();
    eco.ouvir?.parar(); eco.ouvir = null; eco.pausada = false;
    if (vivo.s) { const s = vivo.s; vivo.s = null; if (S.modo === 'tempo-real') { fecharFalas(); vivo.modelo = s.modelo; registrarUso(); } s.encerrar(); }
    A()?.fechar?.();
  }
  /* A resposta que já estava sendo escrita termina no chat; só a voz para. */
  function encerrar() {
    if (!S.ligada) return; const ms = Date.now() - S.desde; S.ligada = false; S.vez++; fecharTudo();
    A()?.telaAcesa?.(false); CA.sons?.abaixar?.(false); som('desligar'); CA.conversas?.salvar?.(S.conv);
    const antes = S.estado; S.estado = 'desligada'; S.sessao = null; S.erro = null; bus.emit('voz:estado', { estado: 'desligada', antes, modo: S.modo, ms });
  }
  function interromper() {
    if (!S.ligada || !/^(falando|pensando|interrompida)$/.test(S.estado)) return false; CA.casca?.vibrar?.(10);
    if (S.modo === 'tempo-real') { vivo.s?.interromper(); return true; }
    const falava = S.estado === 'falando', t = S.r?.turno; desistirDaFala(); if (falava) bus.emit('voz:cortou', { turno: t });
    mudar('interrompida'); depois(140, () => { if (S.estado === 'interrompida') voltarAOuvir(); }); return true;
  }
  function mudo(v) {
    if (v === undefined) return !!S.mudo; if (!S.ligada || S.semMic || !!v === S.mudo) return S.mudo; v = !!v;
    if (v && S.modo === 'economica') { S.fechando = true; if (!eco.ouvir?.terminarJa()) S.fechando = false; else if (S.fechando) S.tSolta = setTimeout(() => { S.fechando = false; }, 8000); }   // o que já foi dito vale
    S.mudo = v; som(v ? 'desligar' : 'ligar');
    if (S.modo === 'tempo-real') vivo.s?.mudo(v); else { A()?.mudo?.(v); if (v) pausarEscuta(true); else if (porVoz() || !/^(falando|pensando)$/.test(S.estado)) pausarEscuta(false); }
    if (/^(ouvindo|mudo|interrompida)$/.test(S.estado)) mudar(v ? 'mudo' : 'ouvindo'); else bus.emit('voz:estado', { estado: S.estado, antes: S.estado, modo: S.modo });
    return v;
  }
  /* Segurar para falar: enquanto segura, nenhuma pausa encerra a vez. */
  function segurar(v) {
    if (!S.ligada || S.semMic || S.estado === 'erro' || S.estado === 'conectando' || S.modo !== 'economica' || !!v === S.segurando) return;
    if (v) {
      if (S.mudo) mudo(false); if (/^(falando|pensando)$/.test(S.estado)) interromper(); clearTimeout(S.tSolta); clearTimeout(S.tJunta);
      S.segurando = true; S.fechando = false; A()?.mudo?.(false); pausarEscuta(false); mudar('ouvindo', { motivo: 'segurando' }); CA.casca?.vibrar?.(8); return;
    }
    // o reconhecedor chega um pouco atrás da voz: dá meio segundo para as últimas palavras
    let faltam = 4; const fechar = () => {
      if (!S.ligada) return; S.segurando = false; S.fechando = true;
      if (eco.ouvir?.terminarJa()) { S.tSolta = setTimeout(() => { S.fechando = false; }, 8000); return; }
      if (S.transcrevendo) return;
      if (S.guardado) { const t = S.guardado; S.guardado = ''; S.fechando = false; return responder(t); }
      if (faltam--) { S.tSolta = setTimeout(fechar, 180); return; }
      S.fechando = false; if (S.estado === 'ouvindo' || S.estado === 'interrompida') voltarAOuvir();
    };
    fechar();
  }
  /* toque na gota enquanto fala: não espera a pausa */
  function enviarJa() { return S.ligada && S.estado === 'ouvindo' && S.modo === 'economica' && !!eco.ouvir?.terminarJa(); }
  function digitar(texto) {
    texto = String(texto || '').trim(); if (!texto || !S.ligada) return false;
    if (S.modo === 'tempo-real') { if (S.estado === 'falando') vivo.s?.interromper(); return !!vivo.s?.enviarTexto(texto); }
    eco.ouvir?.detector?.() && pausarEscuta(true); S.guardado = S.parcial = ''; if (porVoz() && !S.mudo) pausarEscuta(false);
    if (S.estado === 'falando') bus.emit('voz:cortou', { turno: S.r?.turno }); responder(texto); return true;
  }
  async function tentarDeNovo() {
    if (!S.ligada) return iniciar(); const r = S.r, e = S.erro;
    if (S.modo === 'economica' && r?.no && !MIC.test(e?.codigo || '') && CA.motor?.refazer) { V.calar(); r.acabou = true; mudar('pensando'); try { await livre(S.conv); await CA.motor.refazer(r.no.id, { params: { voz: true } }); } catch (x) { if (S.estado === 'pensando') falhou(x); } return true; }
    const modo = S.modo; fecharTudo(); S.ligada = false; S.estado = 'desligada'; return iniciar({ modo });
  }
  function continuar() { if (!S.ligada) return; V.calar(); S.erro = null; if (S.modo === 'economica' && (escutando() || S.semMic)) return voltarAOuvir(); return tentarDeNovo(); }
  /* sem microfone a conversa ainda serve: a pessoa escreve e ouve */
  function soEscrever() { fecharTudo(); S.ligada = false; S.estado = 'desligada'; return iniciar({ semMicrofone: true }); }
  function trocarModo(modo) { CA.prefs.set('voz.modo', modo); if (!S.ligada || modo === S.modo && !S.semMic) return; reabrir(modo); }
  function reabrir(modo = S.modo) { if (!S.ligada) return; desistirDaFala(); fecharTudo(); const m = S.mudo; S.ligada = false; S.estado = 'desligada'; return iniciar({ modo }).then(ok => { if (ok && m) mudo(true); return ok; }); }

  /* 0 a 1, para a gota. Android ouve por fora da página e não dá volume: a gota reage às palavras que chegam. */
  let batida = 0, batidaEm = 0; bus.on('voz:pessoa', e => { if (e.texto && !e.final) { batida = .75; batidaEm = performance.now(); } });
  const eBatida = () => Math.max(0, batida * (1 - (performance.now() - batidaEm) / 420));
  function nivel() {
    if (!S.ligada) return 0;
    if (S.modo === 'tempo-real') return S.estado === 'falando' ? vivo.nivelVoz : S.estado === 'ouvindo' ? vivo.nivelMic : 0;
    if (S.estado === 'falando') return A().nivelSaida(); if (S.estado !== 'ouvindo' || S.soSegurando && !S.segurando) return 0;
    return A().aberto() ? A().nivel() : eBatida();
  }
  const info = () => ({ modo: S.modo, estado: S.estado, mudo: !!S.mudo, semMicrofone: !!S.semMic, segurar: !!S.soSegurando, segurando: !!S.segurando, convId: S.conv?.id || null, desde: S.desde || 0, motor: S.motor, usd: S.usd, erro: S.erro, porVoz: S.modo === 'tempo-real' ? (A()?.interrupcao?.().porVoz ?? true) : porVoz() });

  bus.on('voz:mic', ({ estado, erro }) => {
    if (!S.ligada || S.modo !== 'economica') return;
    if (estado === 'perdido') { eco.ouvir?.parar(); eco.ouvir = null; falhou(erro); }
    else if (estado === 'trocado') { ajustarDetector(); bus.emit('voz:recado', { texto: T('O microfone mudou. Pode continuar falando.') }); }
    else if (estado === 'calado') bus.emit('voz:recado', { texto: T('O sistema silenciou o microfone. Pode ser uma ligação ou a tecla de mudo do teclado.') });
  });
  bus.on('voz:troca', ({ tipo, para }) => { if (S.ligada && tipo === 'leitor') { const l = V.leitores?.get?.(para); if (l) bus.emit('voz:recado', { texto: T`Troquei a voz para ${l.nome}.` }); ajustarDetector(); } });
  bus.on('pref', ({ chave }) => {
    if (!/^voz\./.test(chave)) return; if (chave === 'voz.segurar') { S.soSegurando = !!pref('segurar'); if (S.ligada && S.modo === 'economica' && S.estado === 'ouvindo') voltarAOuvir(); }
    if (chave === 'voz.pausa' || chave === 'voz.fone' || chave === 'voz.leitor') ajustarDetector();
    if (chave === 'voz.lembrete' || chave === 'voz.pararSozinha') vigiarSilencio();
  });
  bus.on('conversa:apagada', x => { if (S.ligada && x?.id === S.conv?.id) encerrar(); });
  window.addEventListener('pagehide', () => { if (S.ligada) encerrar(); if (D) ditado.cancelar(); });
  /* mensagem mandada pelo campo do chat durante o tempo real vai para a voz, não para o modelo de texto */
  CA.ganchos.antesEnviar.push(({ conv, no } = {}) => {
    if (!S.ligada || S.modo !== 'tempo-real' || conv?.id !== S.conv?.id || S.estado === 'erro' || no?.extra?.voz) return true;
    const t = CA.conversas?.textoDe?.(no); if (!t || (no.partes || []).some(p => p.tipo !== 'texto')) return true;
    if (conv.nos?.[no.id]) CA.conversas.tirarNo(conv, no.id);          // a sessão devolve a fala digitada como mensagem
    digitar(t); setTimeout(() => { if (CA.compositor?.texto?.().trim() === t.trim()) CA.compositor.limpar(); }, 80);   // o campo devolve o texto quando o envio é segurado
    return false;
  });

  V.conversa = { iniciar, encerrar, enviarJa, interromper, mudo, digitar, segurar, tentarDeNovo, continuar, soEscrever, trocarModo, reabrir, situacao, descrever, nivel, info, motorAtual, escolhas, ligada: () => S.ligada, estado: () => S.estado, modo: () => S.modo, _S: S, _Ritmo: Ritmo };

  /* ================= ditado ================= */
  let D = null;
  const SINAIS = [[/\s*\bponto de interrogação\b/gi, '?'], [/\s*\bponto de exclamação\b/gi, '!'], [/\s*\bponto e vírgula\b/gi, ';'], [/\s*\bdois pontos\b/gi, ':'], [/\s*\bponto final\b/gi, '.'], [/\s*\bvírgula\b/gi, ','], [/\s*\b(?:nova linha|próxima linha)\b\s*/gi, '\n'], [/\s*\bnovo parágrafo\b\s*/gi, '\n\n']];
  /* o que se dita em inglês e em espanhol */
  const SINAIS_DE = {
    en: [[/\s*\bquestion mark\b/gi, '?'], [/\s*\bexclamation (?:mark|point)\b/gi, '!'], [/\s*\bsemicolon\b/gi, ';'], [/\s*\bcolon\b/gi, ':'], [/\s*\b(?:full stop|period)\b(?=\s*$|\s+[A-Z])/g, '.'], [/\s*\bcomma\b/gi, ','], [/\s*\b(?:new|next) line\b\s*/gi, '\n'], [/\s*\bnew paragraph\b\s*/gi, '\n\n']],
    es: [[/\s*\bsigno de (?:pregunta|interrogación)\b/gi, '?'], [/\s*\bsigno de (?:exclamación|admiración)\b/gi, '!'], [/\s*\bpunto y coma\b/gi, ';'], [/\s*\bdos puntos\b/gi, ':'], [/\s*\bpunto(?: final| y seguido)?\b(?=\s*$|\s+[A-ZÁÉÍÓÚÑ])/g, '.'], [/\s*\bcoma\b/gi, ','], [/\s*\b(?:nueva|próxima) línea\b\s*/gi, '\n'], [/\s*\b(?:nuevo párrafo|punto y aparte)\b\s*/gi, '\n\n']]
  };
  const sinais = () => { const l = String(pref('idioma') || 'pt').slice(0, 2); return l === 'pt' ? SINAIS : SINAIS_DE[l] || []; };
  /* O reconhecimento do navegador não pontua em português: aceita os sinais ditados e acerta as maiúsculas. */
  function arrumar(t) {
    t = String(t || '').replace(/[ \t]+/g, ' ').trim(); if (pref('pontuacao')) for (const [de, para] of sinais()) t = t.replace(de, para);
    return t.replace(/([.!?]\s+|\n\s*|^)(\p{Ll})/gu, (_, a, b) => a + b.toUpperCase()).replace(/ +([,.;:!?])/g, '$1');
  }
  const ditado = V.ditado = {
    ativo: () => !!D, desde: () => D?.em || 0, nivel: () => A()?.aberto?.() ? A().nivel() : 0, temNivel: () => !!A()?.aberto?.(),
    async iniciar(aoTexto) {
      if (D) return true;
      if (S.ligada) { CA.ui?.aviso?.(T('A conversa por voz já está usando o microfone. É só falar.')); return false; }
      const s = situacao(); if (!s.ok) { CA.ui?.aviso?.(s.texto, { tipo: 'erro', ms: 12000 }); return false; }
      V.calar?.(); const d = D = { ao: aoTexto || (() => {}), texto: '', fin: '', par: '', em: Date.now(), ctl: null };
      A().destravar(); bus.emit('voz:ditado', { ativo: true });
      const dizer = extra => { if (D === d || d.saindo && d.vale) d.ao({ texto: arrumar(juntar(d.texto, d.par || d.fin)), final: false, ...extra }); }; d.dizer = dizer;
      try {
        const o = await V.ouvir({
          esperaMs: 1200, falando: () => false, faladoAgora: () => '',
          aoParcial: t => { d.par = t; dizer(); }, aoFinal: t => { d.fin = juntar(d.fin, t); d.par = ''; dizer(); }, aoTurno: t => { d.texto = juntar(d.texto, t); d.fin = d.par = ''; dizer(); },
          aoTranscrevendo: b => { d.transcrevendo = b; if (D === d) bus.emit('voz:ditado', { ativo: true, transcrevendo: b }); else if (!b) d.acabouFila?.(); },
          aoErro: e => { if (D !== d) return d.acabouFila?.(); fim(d); d.ao({ texto: arrumar(juntar(d.texto, d.par || d.fin)), final: true, fim: true }); CA.ui?.aviso?.(descrever(e).texto, { tipo: 'erro', ms: 12000 }); }
        });
        if (D !== d) { o.parar(); if (!D) A().fechar(); return false; }
        d.ctl = o; som('ouvir'); return true;
      } catch (e) { if (D === d) { fim(d); if (e?.codigo !== 'cancelado') CA.ui?.aviso?.(descrever(e).texto, { tipo: 'erro', ms: 12000 }); } return false; }
    },
    /* confirma: o que falta transcrever ainda entra, a menos que a mensagem já tenha sido enviada */
    async parar() {
      const d = D; if (!d) return ''; d.saindo = true; const esperar = d.ctl && d.ctl.terminarJa() && !V.ouvintes?.get?.(d.ctl.ouvinte())?.aoVivo || d.transcrevendo;
      D = null; som('parar'); bus.emit('voz:ditado', { ativo: false }); d.vale = true;
      if (esperar) {
        A().mudo(true); const solta = bus.on('compositor:enviou', () => { d.vale = false; d.acabouFila?.(); });
        await Promise.race([new Promise(r => (d.acabouFila = r)), U.espera(15000)]); solta();
      }
      d.ctl?.parar(); if (!D && !S.ligada) A().fechar(); const t = arrumar(juntar(d.texto, d.par || d.fin)); d.saindo = false;
      if (d.vale) d.ao({ texto: t, final: true, fim: true }); return t;
    },
    cancelar() { const d = D; if (!d) return; fim(d, true); d.ao({ texto: '', final: true, fim: true }); som('parar'); }
  };
  function fim(d, cancelado) { D = null; d.saindo = false; d.ctl?.parar(); A()?.fechar?.(); bus.emit('voz:ditado', { ativo: false, cancelado: !!cancelado }); }
})(window.CA);
