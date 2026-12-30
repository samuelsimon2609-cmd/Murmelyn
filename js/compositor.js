/* Murmelyn: o campo de mensagem.

   CA.compositor.texto() definirTexto(t) inserir(t) focar() partes() adicionarParte(p) tirarParte(i) limpar() enviar()
   CA.compositor.chips   registro de ferramentas que ligam e desligam: {id, nome, icone, ordem, quando(), ativo(), alternar()}
                         desligadas aparecem no menu "+", ligadas viram um chip dentro do campo
   CA.compositor.fila()  mensagem que espera a resposta atual terminar, ou null
   CA.compositor.atualizar()  relê modelo, chips e estado do botão
   Eventos: 'compositor:mudou' {texto, partes}, 'compositor:enviou' {texto, partes}, 'arquivos:entrada' {arquivos, origem} */
(function (CA) {
  'use strict';
  const { el, $ } = CA.util;
  const LONGO = 4000, LINHAS = 120;     // colagem maior que isto vira anexo
  const L = {};
  let partes = [], convId = null, idFila = 0, ponto = null;   // ponto: onde o arquivo foi solto
  const filas = new Map(), anexosGuardados = new Map();   // por conversa, só nesta aba

  const conv = () => CA.conversas?.atual?.() || null;
  const gerando = () => !!CA.motor?.gerando?.(conv()?.id);
  const vazia = () => { const c = conv(); return !c || !Object.keys(c.nos || {}).length; };
  const temAlgo = () => !!L.campo && (!!L.campo.value.trim() || partes.length > 0);
  const novoRegistro = () => {
    const itens = [];
    return {
      registrar(x) { const i = itens.findIndex(y => y.id === x.id); i >= 0 ? (itens[i] = x) : itens.push(x); itens.sort((a, b) => (a.ordem ?? 100) - (b.ordem ?? 100)); desenharChips(); return x; },
      tirar(id) { const i = itens.findIndex(y => y.id === id); if (i >= 0) itens.splice(i, 1); desenharChips(); },
      lista: () => itens.slice(), get: id => itens.find(x => x.id === id)
    };
  };
  const chips = novoRegistro();

  /* ---------- montagem ---------- */
  function botao(classe, ic, rotulo, fazer, extra = {}) {
    return el('button', { type: 'button', class: classe, 'aria-label': rotulo, 'data-dica': rotulo, onclick: fazer, ...extra }, CA.icone(ic, 20));
  }
  function montar() {
    L.campo = el('textarea.cmp-campo#campo', { rows: 1, placeholder: T('Escreva sua mensagem'), 'aria-label': T('Mensagem'), autocomplete: 'off', spellcheck: 'true', enterkeyhint: CA.amb.toque ? 'enter' : 'send' });
    L.bandeja = el('ul.cmp-bandeja', { 'aria-label': T('Anexos'), hidden: true });
    L.mais = botao('btn-ic cmp-mais', 'mais', T('Anexos e ferramentas'), e => menuMais(e.currentTarget), { 'aria-haspopup': 'menu' });
    L.chips = el('div.cmp-chips');
    L.modeloNome = el('span.cmp-modelo-nome');
    L.modelo = el('button.cmp-modelo', { type: 'button', 'aria-haspopup': 'dialog', onclick: e => CA.comecar?.abrirModelos?.(e.currentTarget) }, L.modeloNome, CA.icone('seta-baixo', 16));
    /* no Codlyn e no Buildlyn, quanto pensar muda muito o resultado: fica à vista, sem abrir a janela dos modelos */
    L.nivelNome = el('span.cmp-modelo-nome'); L.nivel = el('button.cmp-modelo.cmp-nivel', { type: 'button', 'aria-haspopup': 'menu', hidden: true, onclick: e => { const m = CA.motor.modelo(); CA.iaDe.menuNivel(e.currentTarget, m.info, nivelAtual(m), n => mudarParam('raciocinio', n)); } }, CA.icone('ajustes', 17), L.nivelNome);
    L.mic = botao('btn-ic cmp-mic', 'microfone', T('Ditar'), ditar, { 'aria-pressed': 'false' });
    L.depois = botao('btn-ic cmp-depois', 'enviar', T('Enviar depois desta resposta'), () => enviar(), { hidden: true });
    // os três ícones moram no mesmo botão; o CSS troca um pelo outro
    L.agir = el('button.cmp-agir', { type: 'button', onclick: agir },
      el('span.cmp-ic.cmp-ic--onda', CA.icone('onda', 20)), el('span.cmp-ic.cmp-ic--enviar', CA.icone('enviar', 20)), el('span.cmp-ic.cmp-ic--parar', el('i')));
    L.seta = $('.cmp-ic--enviar svg', L.agir);
    L.caixa = el('div.cmp', { onpointerdown: focarPeloFundo }, L.bandeja, L.campo,
      el('div.cmp-barra', L.mais, L.chips, el('div.cmp-dir', L.modelo, L.nivel, L.mic, L.depois, L.agir)));
    L.fila = el('div.cmp-fila', { hidden: true });
    L.nota = el('p.cmp-nota', T('A IA pode errar. Confira o que for importante.'));
    L.doca = el('div.cmp-doca', L.fila, L.caixa, L.nota);
    $('#rodape').append(L.doca);

    L.campo.addEventListener('input', aoEscrever);
    L.campo.addEventListener('keydown', aoTeclar);
    L.campo.addEventListener('paste', aoColar);
    L.campo.addEventListener('focus', () => document.documentElement.classList.toggle('digitando', CA.amb.toque));
    L.campo.addEventListener('blur', () => { document.documentElement.classList.remove('digitando'); guardarJa(); });
  }
  function focarPeloFundo(e) { if (e.button || e.target.closest('button,textarea,a,input,li')) return; e.preventDefault(); L.campo.focus(); }

  /* ---------- tamanho ---------- */
  const cresceSozinho = !!window.CSS?.supports?.('field-sizing', 'content');
  function ajustarAltura() {
    if (cresceSozinho || !L.campo) return;
    const teto = Math.round((window.visualViewport?.height || window.innerHeight) * .4);
    L.campo.style.height = 'auto';
    const h = L.campo.scrollHeight; if (!h) return;
    L.campo.style.height = Math.min(h, teto) + 'px'; L.campo.style.overflowY = h > teto ? 'auto' : 'hidden';
  }

  /* ---------- estado ---------- */
  function nomeCurto(m) {
    const info = m?.info, nome = String(info?.nome || m?.modelo || '').replace(/^.*\//, '');
    return nome.replace(/\s*\((latest|preview|free|grátis)\)\s*$/i, '').replace(/-\d{8}$/, '') || '';
  }
  function dicaDoCampo() {
    const c = conv();
    if (gerando()) return T('Escreva a próxima mensagem');
    if (partes.some(p => p.tipo === 'imagem')) return T('O que você quer saber da imagem?');
    if (partes.length) return T('O que fazer com o arquivo?');
    if (c?.codlyn) return T('Diga o que fazer no projeto. / comandos, @ arquivos');
    if (c?.buildlyn) return c.buildlyn.atual ? T('Peça uma mudança na peça') : T('Descreva o objeto, com as medidas que souber');
    if (c?.temporaria && vazia()) return T('Esta conversa não fica salva');
    return vazia() ? T('Pergunte ou peça alguma coisa') : T('Responder');
  }
  const ROTULOS = { onda: T('Conversar por voz'), enviar: T('Enviar'), parar: T('Parar resposta') };
  function atualizar() {
    if (!L.campo) return;
    const g = gerando(), algo = temAlgo(), estado = g ? 'parar' : algo ? 'enviar' : 'onda';
    if (L.agir.dataset.estado !== estado) {
      L.agir.dataset.estado = estado; L.agir.setAttribute('aria-label', ROTULOS[estado]); L.agir.dataset.dica = ROTULOS[estado];
    }
    L.depois.hidden = !(g && algo);
    L.campo.placeholder = dicaDoCampo();
    const m = CA.motor?.modelo?.(), nome = nomeCurto(m);
    const auto = !!nome && CA.escolha?.vale(CA.conversas?.atual?.());
    L.modeloNome.textContent = auto ? T('Automático') : nome || T('Escolher modelo'); L.modelo.classList.toggle('sem-modelo', !nome);
    const c = CA.conversas?.atual?.(), ver = !auto && !!(c?.codlyn || c?.buildlyn) && !!m?.info?.niveis?.length; L.nivel.hidden = !ver;
    if (ver) { L.nivelNome.textContent = CA.iaDe.nomeNivel(nivelAtual(m)); L.nivel.setAttribute('aria-label', T`Raciocínio: ${L.nivelNome.textContent}`); L.nivel.dataset.dica = T('Raciocínio'); }
    L.modelo.setAttribute('aria-label', nome ? T`Modelo: ${m.info?.nome || nome}. Trocar` : T('Escolher modelo'));
  }
  const nivelAtual = m => CA.provedores?.uteis?.nivelPara?.(m?.info, conv()?.params?.raciocinio) || 'auto';
  const avisar = CA.util.adiar(() => CA.bus.emit('compositor:mudou', { texto: L.campo.value, partes }), 80);
  function aoEscrever() { if (L.agir?.dataset.estado === 'enviar') CA.mov?.digitar?.(L.seta); ajustarAltura(); atualizar(); guardarJa(); avisar(); }

  /* ---------- rascunho por conversa ---------- */
  function guardarJa() {
    const c = donoDoCampo; if (!c || c.id !== convId || !L.campo || (c.rascunho || '') === L.campo.value) return;
    c.rascunho = L.campo.value; CA.conversas?.salvar?.(c, true);      // salvar já espera sozinho; conversa vazia guarda só o texto
  }
  let donoDoCampo = null;
  function aoAbrirConversa(c) {
    if (!c || c === donoDoCampo) { atualizar(); return; }
    if (convId) { guardarJa(); partes.length ? anexosGuardados.set(convId, partes) : anexosGuardados.delete(convId); }
    convId = c.id; donoDoCampo = c; partes = anexosGuardados.get(c.id) || [];
    L.campo.value = c.rascunho || ''; ajustarAltura(); desenharBandeja(); desenharChips(); desenharFila(); atualizar();
    if (!CA.amb.toque && !document.querySelector('dialog[open]')) focar();
  }

  /* ---------- enviar ---------- */
  function agir() {
    const e = L.agir.dataset.estado;
    if (e === 'parar') { CA.casca?.vibrar?.(12); return CA.motor?.parar?.(conv()?.id); }
    if (e === 'onda') return CA.voz?.conversa?.iniciar ? CA.voz.conversa.iniciar() : CA.ui?.aviso?.(T('A conversa por voz não abriu. Recarregue a página.'), { tipo: 'erro' });
    return enviar();
  }
  function limpar() {
    partes = []; if (convId) anexosGuardados.delete(convId);
    L.campo.value = ''; desenharBandeja(); ajustarAltura(); atualizar(); guardarJa(); avisar();
  }
  async function enviar() {
    if (!temAlgo()) return false;
    if (partes.some(p => p.lendo)) { CA.ui?.aviso?.(T('Ainda estou lendo o arquivo. Espere um instante.')); return false; }
    if (CA.voz?.ditado && L.mic.getAttribute('aria-pressed') === 'true') pararDitado();
    const msg = { texto: L.campo.value.trim(), partes: partes.slice() }, c = conv();
    if (gerando()) { porNaFila(c.id, msg); limpar(); return true; }
    CA.sons?.tocar?.('enviar'); CA.casca?.vibrar?.(8);
    limpar(); CA.bus.emit('compositor:enviou', msg);
    return despachar(msg, c?.id);
  }
  async function despachar(msg, id) {
    const devolver = () => {
      if (conv()?.id !== id && id) { const c = CA.conversas?.get?.(id); if (c && !c.rascunho) { c.rascunho = msg.texto; CA.conversas.salvar?.(c); } if (msg.partes.length) anexosGuardados.set(id, msg.partes); return; }
      if (temAlgo()) return;             // a pessoa já escreveu outra coisa: não passa por cima
      definirTexto(msg.texto); msg.partes.forEach(adicionarParte);
    };
    try {
      const r = await CA.motor.enviar({ texto: msg.texto, partes: msg.partes });
      if (r === false) { devolver(); return false; }
      return true;
    } catch (e) {
      console.error('[enviar]', e?.codigo || e); devolver(); CA.mov?.erro?.(L.caixa);
      CA.ui?.aviso?.(e?.mensagem || (e?.codigo && e.message) || T('Não deu para enviar. Seu texto voltou para o campo.'), { tipo: 'erro' });
      return false;
    } finally { atualizar(); }
  }

  /* ---------- fila: escrever enquanto a resposta chega ---------- */
  function porNaFila(id, msg) {
    const f = filas.get(id);
    // uma segunda mensagem na fila junta com a primeira, como quem completa o que disse
    filas.set(id, f ? { ...f, texto: [f.texto, msg.texto].filter(Boolean).join('\n\n'), partes: [...f.partes, ...msg.partes] } : { ...msg, n: ++idFila });
    desenharFila(); CA.ui?.anunciar?.(T('Mensagem guardada. Ela vai quando a resposta terminar.'));
  }
  function desenharFila() {
    const f = filas.get(convId); L.fila.hidden = !f; if (!f) { L.fila.replaceChildren(); return; }
    const parada = f.parada;
    L.fila.replaceChildren(CA.icone('relogio', 16),
      el('span.cmp-fila-texto', { title: f.texto }, f.texto || (f.partes.length === 1 ? '1 anexo' : f.partes.length + ' anexos')),
      parada ? el('button.btn.btn--quieto.btn--p', { type: 'button', onclick: soltarFila }, T('Enviar agora')) : el('span.cmp-fila-nota', T('Vai em seguida')),
      botao('btn-ic', 'editar', T('Voltar para o campo'), tirarDaFila), botao('btn-ic', 'fechar', T('Descartar'), () => { filas.delete(convId); desenharFila(); focar(); }));
  }
  function tirarDaFila() {
    const f = filas.get(convId); if (!f) return; filas.delete(convId); desenharFila();
    const ja = L.campo.value.trim(); definirTexto([f.texto, ja].filter(Boolean).join('\n\n')); f.partes.forEach(adicionarParte); focar();
  }
  function soltarFila() { const f = filas.get(convId); if (!f || gerando()) return; filas.delete(convId); desenharFila(); CA.bus.emit('compositor:enviou', f); despachar(f, convId); }
  function aoTerminar({ conv: c, no, erro }) {
    atualizar(); const f = c && filas.get(c.id); if (!f) return;
    const bem = !erro && (no?.estado === 'ok' || !no?.estado);
    if (bem && c.id === conv()?.id) { setTimeout(() => { if (filas.get(c.id) === f && !gerando() && conv()?.id === c.id) soltarFila(); }, 350); return; }
    if (!bem && c.id === conv()?.id && !temAlgo()) { tirarDaFila(); return; }   // parou ou falhou: a decisão volta para a pessoa
    f.parada = true; if (c.id === convId) desenharFila();
  }

  /* ---------- teclado ---------- */
  function aoTeclar(e) {
    if (e.isComposing || e.keyCode === 229) return;       // acento ou IME no meio
    if (e.defaultPrevented) return;                       // outra função (ex.: lista do "/") já tratou
    if (e.key === 'Enter' && !e.shiftKey && !e.altKey) {
      const mod = e.ctrlKey || e.metaKey;
      if (mod || (CA.prefs.get('enviarEnter') && !CA.amb.toque)) { e.preventDefault(); enviar(); }
      return;
    }
    if (e.key === 'ArrowUp' && !L.campo.value && !partes.length && !gerando()) {
      const c = conv(), cam = c ? CA.conversas.caminho(c) : [], ult = cam.findLast ? cam.findLast(n => n.papel === 'user') : cam.slice().reverse().find(n => n.papel === 'user');
      if (ult && CA.mensagens?.editar) { e.preventDefault(); CA.mensagens.editar(ult.id); }
      return;
    }
    if (e.key === 'Escape' && gerando()) { e.preventDefault(); CA.motor.parar(conv()?.id); }
    if (e.key === 'Backspace' && !L.campo.value && partes.length) { e.preventDefault(); tirarParte(partes.length - 1); }
  }
  /* começar a digitar em qualquer lugar leva ao campo */
  function teclaSolta(e) {
    if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || CA.amb.toque) return;
    if (e.key.length !== 1 || e.key === ' ') return;
    const a = document.activeElement;
    if (a && a !== document.body && (a.matches('input,textarea,select,[contenteditable],iframe,[role=menuitem],[role=option],[role=slider]') || a.closest('dialog,[role=dialog],[role=menu],#palco,#lateral,#voz'))) return;
    if (document.querySelector('dialog[open],[role=dialog]:not([hidden]),[role=menu]') || CA.casca?.vistaAtual?.() || $('#rodape').hidden || !$('#voz')?.hidden) return;
    L.campo.focus();
  }

  /* ---------- colar e soltar ---------- */
  function entrada(arquivos, origem) {
    if (!arquivos.length) return;
    if (CA.anexos) CA.bus.emit('arquivos:entrada', { arquivos, origem }); else lerSozinho(arquivos);
  }
  /* Reserva para quando js/funcoes/arquivos.js não está presente: imagem e texto puro. */
  async function lerSozinho(arquivos) {
    for (const f of arquivos) {
      if (f.type.startsWith('image/')) adicionarParte({ tipo: 'imagem', mime: f.type, nome: f.name, dados: await CA.util.base64(f) });
      else if (/^text\/|json|xml|javascript|csv/.test(f.type) || /\.(txt|md|csv|json|js|ts|css|html|py|log)$/i.test(f.name)) adicionarParte({ tipo: 'arquivo', mime: f.type || 'text/plain', nome: f.name, tamanho: f.size, texto: await CA.util.lerArquivo(f) });
      else CA.ui?.aviso?.(T`Não consigo ler ${f.name}. Mande imagem ou texto.`, { tipo: 'erro' });
    }
  }
  function aoColar(e) {
    const d = e.clipboardData; if (!d) return;
    const arquivos = [...(d.files || [])], texto = d.getData('text/plain') || '';
    if (arquivos.length && !texto.trim()) { e.preventDefault(); entrada(arquivos, 'colar'); return; }
    if (texto.length > LONGO || texto.split('\n').length > LINHAS) {
      e.preventDefault();
      const parte = { tipo: 'arquivo', mime: 'text/plain', nome: T('Texto colado.txt'), tamanho: new Blob([texto]).size, texto };
      adicionarParte(parte);
      CA.ui?.aviso?.(T('O texto era longo e virou anexo'), { acao: { texto: T('Colar como texto'), fazer: () => { const i = partes.indexOf(parte); if (i >= 0) tirarParte(i); inserir(texto); } }, ms: 7000 });
    }
  }
  function ligarSoltar() {
    let n = 0; const temArquivo = e => [...(e.dataTransfer?.types || [])].includes('Files');
    const zona = el('div.cmp-soltar', { hidden: true, 'aria-hidden': 'true' }, el('div.cmp-soltar-aviso', CA.icone('subir', 28), el('p', T('Solte para anexar'))));
    $('#app').append(zona);
    const mostrar = sim => CA.mov?.soltarArquivo ? CA.mov.soltarArquivo(zona, sim) : (zona.hidden = !sim);
    const fechar = () => { if (n > 0 || !zona.hidden) mostrar(false); n = 0; };
    document.addEventListener('dragenter', e => { if (!temArquivo(e) || document.querySelector('dialog[open]')) return; e.preventDefault(); if (++n === 1) mostrar(true); });
    document.addEventListener('dragover', e => { if (temArquivo(e)) { e.preventDefault(); if (!zona.hidden) e.dataTransfer.dropEffect = 'copy'; } });
    document.addEventListener('dragleave', e => { if (temArquivo(e) && --n <= 0) fechar(); });
    document.addEventListener('drop', e => {
      if (!temArquivo(e)) return; const aberta = !zona.hidden, tratado = e.defaultPrevented; e.preventDefault(); fechar();
      if (tratado || !aberta) return; CA.casca?.mostrarConversa?.(); ponto = { x: e.clientX, y: e.clientY }; setTimeout(() => { ponto = null; }, 2500); entrada([...e.dataTransfer.files], 'soltar'); focar();
    });
  }

  /* ---------- anexos ---------- */
  function desenharBandeja() {
    L.bandeja.hidden = !partes.length;
    L.bandeja.replaceChildren(...partes.map((p, i) => {
      const nome = p.nome || (p.tipo === 'imagem' ? T('Imagem') : p.tipo === 'audio' ? T('Áudio') : T('Arquivo')), tirar = el('button.cmp-anexo-tirar', { type: 'button', 'aria-label': T('Tirar ') + nome, onclick: () => tirarParte(i) }, CA.icone('fechar', 14));
      if (p.tipo === 'imagem') return el('li.cmp-anexo.cmp-anexo--img', { class: p.lendo ? 'lendo' : '', title: nome }, el('img', { src: `data:${p.mime};base64,${p.dados}`, alt: nome }), tirar);
      const linha = p.lendo ? T('Lendo') : p.tamanho ? CA.util.tamanho(p.tamanho) : p.texto ? CA.util.curto(p.texto.length) + ' letras' : '';
      return el('li.cmp-anexo', { class: p.lendo ? 'lendo' : '', title: nome }, el('span.cmp-anexo-ic', CA.icone(p.tipo === 'audio' ? 'musica' : /csv|sheet|excel/.test(p.mime || '') ? 'planilha' : 'arquivo', 18)),
        el('span.cmp-anexo-txt', el('span.cmp-anexo-nome', nome), linha && el('span.cmp-anexo-tam', linha)), tirar);
    }));
  }
  function adicionarParte(p) { if (!p) return; partes = [...partes, p]; desenharBandeja(); const li = L.bandeja.lastElementChild; if (li) ponto ? CA.mov?.pousar?.(li, ponto) : CA.mov?.entrar?.(li, 'surgir'); atualizar(); avisar(); }
  function tirarParte(i) { if (typeof i === 'object') i = partes.indexOf(i); if (i < 0 || !partes[i]) return; const li = L.bandeja.children[i]; partes = partes.filter((_, k) => k !== i); CA.gestos?.tirarDaBandeja ? CA.gestos.tirarDaBandeja(L.bandeja, li, desenharBandeja) : desenharBandeja(); atualizar(); avisar(); if (!CA.amb.toque) focar(); }

  /* ---------- menu "+" e chips ---------- */
  /* o que se usa todo dia fica à mão, em três grupos; o resto mora em "Mais ferramentas" */
  const PERTO = [[T('Juntar à mensagem'), ['anexar-arquivo', 'anexar-imagem', 'anexar-foto', 'desenhar', 'anotar']], [T('Criar'), ['criar-imagem', 'peca-3d', 'gravar', 'pesquisa']], [T('Esta mensagem'), ['melhorar', 'estilo']]];
  const usaveis = () => chips.lista().filter(c => !c.quando || c.quando());
  function menuMais(ancora) {
    const item = f => ({ nome: f.nome, icone: f.icone, descricao: f.descricao, atalho: f.atalho, sub: f.sub, fazer: () => f.fazer(L.mais) }), todas = CA.ferramentasCompositor.lista().filter(f => !f.quando || f.quando());
    const grupos = PERTO.map(([titulo, ids]) => [{ titulo }, ...ids.map(id => todas.find(f => f.id === id)).filter(Boolean).map(item)]).filter(g => g.length > 1), longe = todas.filter(f => !PERTO.some(g => g[1].includes(f.id))), fer = [...grupos.flat(), ...(longe.length ? longe.length < 3 ? longe.map(item) : [{ nome: T('Mais ferramentas'), icone: 'mais-ferramentas', sub: () => longe.map(item) }] : [])];
    const liga = usaveis().map(c => ({ nome: c.nome, icone: c.icone, descricao: c.descricao, marcado: !!c.ativo(), fazer: () => alternarChip(c) }));
    if (!CA.ferramentasCompositor.lista().some(f => /anex|arquiv/i.test(f.id))) fer.unshift({ nome: T('Anexar arquivo'), icone: 'anexo', fazer: async () => entrada(await CA.util.escolherArquivo({ varios: true }), 'menu') });
    CA.ui?.menu?.(ancora, fer.length && liga.length ? [...fer, { titulo: T('Ligar nesta conversa') }, ...liga] : [...fer, ...liga], { lado: 'cima' });
  }
  async function alternarChip(c) { await c.alternar(); CA.sons?.tocar?.(c.ativo() ? 'ligar' : 'desligar'); desenharChips(); }
  function desenharChips() {
    if (!L.chips) return; const ativos = usaveis().filter(c => c.ativo()), antes = new Set([...L.chips.children].map(n => n.dataset.id));
    L.chips.replaceChildren(...ativos.map(c => el('button.cmp-chip', { type: 'button', dataset: { id: c.id }, 'aria-pressed': 'true', 'aria-label': T`${c.nome}, ligado. Desligar`, title: T('Desligar ') + c.nome, onclick: () => alternarChip(c) },
      CA.icone(c.icone, 16), el('span.cmp-chip-nome', c.nome), CA.icone('fechar', 14, 'cmp-chip-x'))));
    for (const n of L.chips.children) if (!antes.has(n.dataset.id)) CA.mov?.entrar?.(n, 'surgir');
  }
  function mudarParam(k, v) { const c = conv(); if (!c) return; c.params = { ...(c.params || {}), [k]: v }; if (!vazia()) CA.conversas.salvar?.(c); CA.bus.emit('conversa:mudou', c); }
  const infoModelo = () => CA.motor?.modelo?.()?.info || {};
  const nivelAlto = () => { const n = infoModelo().niveis || []; return n.find(x => /^(high|alto)$/.test(x)) || n[n.length - 1] || 'high'; };
  chips.registrar({ id: 'busca', nome: T('Buscar na web'), icone: 'globo', ordem: 10, descricao: T('O modelo pesquisa antes de responder'), quando: () => !!infoModelo().busca, ativo: () => !!conv()?.params?.busca, alternar: () => mudarParam('busca', !conv()?.params?.busca) });
  chips.registrar({ id: 'pensar', nome: T('Pensar mais'), icone: 'cerebro', ordem: 20, descricao: T('Demora mais e acerta mais em problema difícil'), quando: () => !!infoModelo().pensa,
    ativo: () => { const r = conv()?.params?.raciocinio; return !!r && r === nivelAlto(); }, alternar: () => mudarParam('raciocinio', conv()?.params?.raciocinio === nivelAlto() ? 'auto' : nivelAlto()) });

  /* ---------- ditado ---------- */
  let base = '';
  function ditar() {
    if (!CA.voz?.ditado?.iniciar) return CA.ui?.aviso?.(T('Este navegador não tem ditado. Tente o Chrome ou o Edge.'), { tipo: 'erro' });
    if (L.mic.getAttribute('aria-pressed') === 'true') return pararDitado();
    base = L.campo.value ? L.campo.value.replace(/\s*$/, ' ') : ''; marcarMic(true);
    try {
      const r = CA.voz.ditado.iniciar(aoDitar);
      r?.then?.(ok => { if (ok === false) marcarMic(false); }, () => marcarMic(false));
    } catch (e) { marcarMic(false); console.error('[ditado]', e); }
  }
  /* aceita aoTexto('texto todo', final) ou aoTexto({texto, final, fim}) */
  function aoDitar(t, final) {
    const o = t && typeof t === 'object' ? t : { texto: t, final };
    if (o.texto != null) { L.campo.value = base + o.texto; aoEscrever(); L.campo.scrollTop = L.campo.scrollHeight; }
    if (o.fim) marcarMic(false);
  }
  function pararDitado() { marcarMic(false); CA.voz?.ditado?.parar?.(); }
  function marcarMic(sim) { L.mic.setAttribute('aria-pressed', String(sim)); const n = sim ? T('Parar de ditar') : T('Ditar'); L.mic.setAttribute('aria-label', n); L.mic.dataset.dica = n; }

  /* ---------- API ---------- */
  function texto() { return L.campo ? L.campo.value : ''; }
  function definirTexto(t) { if (!L.campo) return; L.campo.value = t || ''; L.campo.setSelectionRange?.(L.campo.value.length, L.campo.value.length); aoEscrever(); }
  function inserir(t) {
    const c = L.campo; if (!c) return; const a = c.selectionStart ?? c.value.length, b = c.selectionEnd ?? a;
    c.focus();
    // execCommand mantém o Ctrl+Z funcionando; setRangeText é a reserva
    let ok = false; try { ok = document.execCommand?.('insertText', false, t); } catch (e) { /* sem suporte */ }
    if (!ok) c.setRangeText ? c.setRangeText(t, a, b, 'end') : (c.value = c.value.slice(0, a) + t + c.value.slice(b));
    aoEscrever();
  }
  function focar() { L.campo?.focus({ preventScroll: true }); }

  CA.compositor = { texto, definirTexto, inserir, focar, partes: () => partes.slice(), adicionarParte, tirarParte, limpar, enviar, chips, fila: () => filas.get(convId) || null, atualizar, elemento: () => L.caixa };

  CA.aoIniciar(function compositor() {
    montar(); ligarSoltar(); atualizar();
    document.addEventListener('keydown', teclaSolta);
    window.addEventListener('resize', CA.util.adiar(ajustarAltura, 100));
    window.addEventListener('pagehide', guardarJa);
    CA.bus.on('conversa:abriu', aoAbrirConversa);
    CA.bus.on('conversa:mudou', () => { atualizar(); desenharChips(); });
    CA.bus.on('modelo', () => { atualizar(); desenharChips(); });  CA.bus.on('escolha', atualizar); CA.bus.on('conversa:abriu', atualizar);
    CA.bus.on('chaves', atualizar); CA.bus.on('ferramentas', () => desenharChips()); CA.bus.on('provedores', () => { atualizar(); desenharChips(); }); CA.bus.on('modelos', () => { atualizar(); desenharChips(); });
    CA.bus.on('resposta:inicio', atualizar); CA.bus.on('modo:trocou', () => { atualizar(); desenharChips(); });
    CA.bus.on('resposta:fim', aoTerminar); CA.bus.on('resposta:erro', aoTerminar);
    CA.bus.on('voz:ditado', e => { if (e && e.ativo === false) marcarMic(false); });
  }, 30);
  CA.aoIniciar(function compositorConversa() { const c = conv(); if (c && c !== donoDoCampo) aoAbrirConversa(c); else atualizar(); desenharChips(); }, 61);
})(window.CA);
