/* Murmelyn: a conversa na tela.

   CA.mensagens.desenhar(conv)       desenha ou atualiza só o que mudou
   CA.mensagens.elementoDe(noId)     <article> da mensagem, ou null se estiver fora da janela desenhada
   CA.mensagens.rolarPara(noId)      abre o ramo certo, carrega o trecho e destaca a mensagem
   CA.mensagens.editar(noId)         troca a pergunta por um campo no lugar
   CA.mensagens.irParaFim()          volta a acompanhar a resposta
   CA.mensagens.erros.registrar({id, codigos:[], nome, icone, ordem, quando(no,conv), fazer(no,conv,botao)})  botão extra no cartão de erro
   Evento 'mensagem:desenhou' {el, no, conv}: a mensagem acabou de ser montada; enfeites vão em el.querySelector('.msg-extra')

   Só a mensagem que está chegando muda, uma vez por quadro. As antigas ficam fora do desenho por content-visibility. */
(function (CA) {
  'use strict';
  const { el, $, $$ } = CA.util;
  const JANELA = 20, MAXIMO = 44, PERTO = 80, SOBRA = 64;     // mensagens por vez, folga do fim, pedaço da conversa anterior à vista
  const L = {};
  const fichas = new Map();                      // noId -> {no, el, ...}
  let conv = null, caminho = [], inicio = 0, desmontarInicio = null, medidor = null;
  const espera = new WeakMap(), tentativas = new Map();

  const ehVazia = c => !c || !(c.raizes || []).length && !Object.keys(c.nos || {}).length;
  const vivo = no => no.estado === 'gerando' && !!CA.motor?.gerando?.(conv?.id);
  const textoDe = no => (no.partes || []).filter(p => p.tipo === 'texto').map(p => p.texto).join('\n\n');
  const nomeModelo = no => { const i = CA.provedores?.modeloInfo?.(no.provId, no.modelo); return i?.nome || String(no.modelo || '').replace(/^.*\//, '') || 'IA'; };
  const segundos = ms => { const s = Math.max(1, Math.round((ms || 0) / 1000)); return s < 60 ? s + ' s' : `${Math.floor(s / 60)} min${s % 60 ? ' ' + (s % 60) + ' s' : ''}`; };
  const botao = (texto, fazer, { icone, tipo = 'padrao' } = {}) => CA.ui?.botao ? CA.ui.botao({ texto, icone, tipo, tam: 'p', fazer: (e, b) => fazer(b) }) : el('button.btn', { type: 'button', class: `btn--${tipo} btn--p`, onclick: e => fazer(e.currentTarget) }, icone && CA.icone(icone, 16), el('span', texto));

  /* ================= rolagem =================
     "seguindo" quer dizer: a tela fica no fim. A resposta nova reserva a altura da janela logo que nasce,
     então a pergunta sobe para perto do topo e o texto cresce embaixo sem mexer em nada até encher. */
  const R = { seguindo: true, pos: 0, quadro: 0, antes: 0, ultimo: 0, novas: 0, k: 14 };
  const fimDe = () => Math.max(0, L.fio.scrollHeight - L.fio.clientHeight);
  function seguir(k = 14) { R.seguindo = true; R.novas = 0; R.k = k; marcarIrFim(); acordar(); }
  function soltar() { if (!R.seguindo) return; R.seguindo = false; cancelAnimationFrame(R.quadro); R.quadro = 0; marcarIrFim(); }
  function pular(y) { L.fio.scrollTop = y; R.ultimo = L.fio.scrollTop; }
  function acordar() {
    if (!R.seguindo || R.quadro) return;
    if (CA.amb.calmo || document.hidden) return pular(fimDe());
    R.pos = L.fio.scrollTop; R.antes = 0; R.quadro = requestAnimationFrame(andar);
  }
  function andar(t) {
    R.quadro = 0; if (!R.seguindo) return;
    const dt = R.antes ? Math.min(.05, (t - R.antes) / 1000) : 1 / 60, alvo = fimDe(), falta = alvo - R.pos; R.antes = t;
    if (Math.abs(falta) < .7) { pular(alvo); R.k = 14; return; }
    R.pos += falta * (1 - Math.exp(-dt * R.k)); pular(R.pos);
    R.quadro = requestAnimationFrame(andar);
  }
  function marcarIrFim() {
    if (!L.irFim) return;
    L.fio.classList.toggle('seguindo', R.seguindo);     // a âncora do navegador brigaria com a nossa
    const mostrar = !R.seguindo && !ehVazia(conv) && fimDe() - L.fio.scrollTop > 160, chegando = !!conv && CA.motor?.gerando?.(conv.id);
    L.irFim.classList.toggle('a-vista', mostrar); L.irFim.tabIndex = mostrar ? 0 : -1; L.irFim.setAttribute('aria-hidden', String(!mostrar));
    const t = R.novas ? (chegando ? T('Resposta chegando') : R.novas === 1 ? T('1 resposta nova') : R.novas + ' respostas novas') : '';
    if (L.irFimTexto.textContent !== t) L.irFimTexto.textContent = t;
    L.irFim.classList.toggle('com-novas', !!t); L.irFim.setAttribute('aria-label', t ? T`Ir para o fim, ${t.toLowerCase()}` : T('Ir para o fim'));
  }
  function ligarRolagem() {
    let y = 0; const f = L.fio;
    f.addEventListener('wheel', e => { if (e.deltaY < 0 && !e.ctrlKey && f.scrollTop > 0) soltar(); }, { passive: true });
    f.addEventListener('touchstart', e => { y = e.touches[0].clientY; if (R.quadro) { cancelAnimationFrame(R.quadro); R.quadro = 0; } }, { passive: true });
    f.addEventListener('touchmove', e => { const n = e.touches[0].clientY; if (n - y > 4) soltar(); y = n; }, { passive: true });
    f.addEventListener('touchend', () => acordar(), { passive: true });
    f.addEventListener('keydown', e => { if (['PageUp', 'ArrowUp', 'Home'].includes(e.key) && !e.target.closest('textarea,input')) soltar(); if (e.key === 'End' && !e.target.closest('textarea,input')) { e.preventDefault(); seguir(); } });
    f.addEventListener('pointerdown', e => { if (e.target === f && e.offsetX > f.clientWidth - 1) soltar(); });   // barra de rolagem
    f.addEventListener('selectstart', () => { if (conv && CA.motor?.gerando?.(conv.id)) soltar(); });
    f.addEventListener('scroll', () => {
      const topo = f.scrollTop, desceu = topo > R.ultimo + 1; R.ultimo = topo;
      if (!R.seguindo && desceu && fimDe() - topo < PERTO) seguir();
      if (topo < 1600 && inicio > 0) carregarAntes();
      marcarIrFim();
    }, { passive: true });
  }
  function medirJanela() { L.fio.style.setProperty('--fio-h', L.fio.clientHeight + 'px'); if (R.seguindo) acordar(); }

  /* ================= montagem da lista ================= */
  function desenhar(c, { abrindo = false } = {}) {
    if (!L.fio) return;
    const trocou = c?.id !== conv?.id, havia = !!conv; conv = c; if (trocou) { abrindo = true; tentativas.clear(); }
    if (ehVazia(c)) return mostrarInicio();
    const eraInicio = L.principal.classList.contains('vazia'); if (eraInicio) sairDoInicio(!trocou);
    caminho = CA.conversas.caminho(c);
    if (abrindo) { limpar(); inicio = Math.max(0, caminho.length - JANELA); }
    if (inicio >= caminho.length) inicio = Math.max(0, caminho.length - JANELA);
    const quero = caminho.slice(inicio), ids = new Set(quero.map(n => n.id));
    for (const [id, f] of fichas) if (!ids.has(id)) { desmontarFicha(f); f.el.remove(); fichas.delete(id); }
    let depois = L.antes;
    quero.forEach(no => {
      let f = fichas.get(no.id);
      if (!f) { f = montar(no); fichas.set(no.id, f); }
      else { f.no = no; if (!f.viva && f.assinatura !== assinar(no)) refazerFicha(f); }
      if (depois.nextElementSibling !== f.el) depois.after(f.el);
      depois = f.el;
    });
    L.antes.hidden = inicio === 0;
    const ult = caminho[caminho.length - 1];
    for (const [id, f] of fichas) f.el.classList.toggle('ultima', id === ult?.id);
    if (ult && vivo(ult) && !fichas.get(ult.id).viva) acender(fichas.get(ult.id));
    if (abrindo) { abrirNoUltimoTurno(); if (trocou && havia) CA.mov?.conversa?.(L.col); }
    marcarIrFim();
  }
  function limpar() {
    for (const f of fichas.values()) { desmontarFicha(f); f.el.remove(); }
    fichas.clear(); R.novas = 0; soltarAncora(); fecharBlobs();
  }
  /* Conversa antiga abre na última pergunta se a resposta não couber na tela; se couber, no fim. */
  function abrirNoUltimoTurno() {
    cancelAnimationFrame(R.quadro); R.quadro = 0;
    const ult = caminho.slice().reverse().find(n => n.papel === 'user'), alvo = ult && fichas.get(ult.id)?.el;
    const y = alvo ? alvo.offsetTop - SOBRA : Infinity, fim = fimDe();
    if (!CA.motor?.gerando?.(conv.id) && y < fim - PERTO) { R.seguindo = false; firmar(alvo); }
    else { R.seguindo = true; pular(fim); }
  }
  /* As mensagens de cima só ganham altura real depois de pintadas: repõe o alvo por dois quadros, se a pessoa não mexeu. */
  function firmar(alvo, vezes = 2) {
    pular(Math.max(0, alvo.offsetTop - SOBRA)); const y = L.fio.scrollTop;
    if (vezes) requestAnimationFrame(() => { if (alvo.isConnected && !R.seguindo && Math.abs(L.fio.scrollTop - y) < 2) firmar(alvo, vezes - 1); });
  }
  /* Quem está no fim não precisa das mensagens de lá de cima: saem da página e voltam ao rolar. */
  function podar() {
    if (fichas.size <= MAXIMO || !R.seguindo || carregando || [...fichas.values()].some(f => f.editando)) return;
    const novo = Math.max(0, caminho.length - JANELA); if (novo <= inicio) return;
    const h = L.fio.scrollHeight, topo = L.fio.scrollTop;
    for (const no of caminho.slice(inicio, novo)) { const f = fichas.get(no.id); if (f && !f.viva) { desmontarFicha(f); f.el.remove(); fichas.delete(no.id); } }
    inicio = novo; L.antes.hidden = inicio === 0; pular(Math.max(0, topo - (h - L.fio.scrollHeight))); R.pos = L.fio.scrollTop;
  }
  let carregando = false;
  function carregarAntes(ate) {
    if (carregando || !inicio) return; carregando = true;
    const novo = Math.max(0, Math.min(ate ?? inicio - JANELA, inicio)), lote = caminho.slice(novo, inicio), alturaAntes = L.fio.scrollHeight, topoAntes = L.fio.scrollTop;
    const frag = document.createDocumentFragment();
    for (const no of lote) { const f = montar(no); fichas.set(no.id, f); frag.append(f.el); }
    L.fio.style.overflowAnchor = 'none';            // a conta é nossa; o Safari não faz sozinho
    L.antes.after(frag); inicio = novo; L.antes.hidden = inicio === 0;
    pular(topoAntes + L.fio.scrollHeight - alturaAntes);
    requestAnimationFrame(() => { L.fio.style.overflowAnchor = ''; carregando = false; });
  }

  /* ================= tela inicial ================= */
  function mostrarInicio() {
    limpar(); caminho = []; inicio = 0; L.antes.hidden = true;
    if (!L.principal.classList.contains('vazia') || !desmontarInicio) {
      L.principal.classList.add('vazia'); desmontarInicio?.();
      L.inicio.hidden = false; L.ideias.hidden = false;
      try { desmontarInicio = CA.marca?.telaInicial?.(L.inicio, { saudacao: L.saudacao, ideias: L.ideias }) || (() => {}); }
      catch (e) { console.error('[tela inicial]', e); desmontarInicio = () => {}; }
      if (!L.saudacao.childNodes.length) L.saudacao.append(el('h1.fio-oi', T('O que você quer fazer?')));
      L.fio.scrollTop = 0; R.seguindo = true;
    }
    marcarIrFim();
  }
  /* Na primeira mensagem o campo desliza do meio para o pé da página e a saudação se desfaz no lugar. */
  function sairDoInicio(deslizar) {
    const doca = $('.cmp-doca'), anima = deslizar && !CA.amb.calmo && doca?.animate, antes = anima && doca.getBoundingClientRect();
    if (anima) {
      const r = L.saudacao.getBoundingClientRect(), base = L.principal.getBoundingClientRect(), fantasma = L.saudacao.cloneNode(true);
      Object.assign(fantasma.style, { position: 'absolute', left: r.left - base.left + 'px', top: r.top - base.top + 'px', width: r.width + 'px', pointerEvents: 'none' });
      fantasma.setAttribute('aria-hidden', 'true'); fantasma.inert = true; L.principal.append(fantasma);
      const a = fantasma.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-6px)' }], { duration: 200, easing: 'ease-out', fill: 'forwards' });
      const tirar = () => fantasma.remove(); a.finished.then(tirar, tirar);
    }
    desmontarInicio?.(); desmontarInicio = null; L.saudacao.replaceChildren(); L.ideias.replaceChildren();
    L.principal.classList.remove('vazia'); L.inicio.hidden = true; L.ideias.hidden = true; medirJanela();
    if (anima) {
      const depois = doca.getBoundingClientRect(), dx = antes.left - depois.left, dy = antes.top - depois.top;
      if (Math.abs(dy) > 2 || Math.abs(dx) > 2) doca.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.165,.84,.44,1)' });
    }
  }

  /* ================= uma mensagem ================= */
  function assinar(no) {
    const i = CA.conversas.irmaos?.(conv, no.id) || { ids: [no.id], indice: 0 };
    return [no.estado, (no.partes || []).map(p => p.tipo + (p.texto || p.dados || '').length + (p.estado || '')).join(), textoDe(no).slice(-24), no.pensamento?.length || 0, no.fontes?.length || 0, no.voto, no.favorita, i.ids.length, i.indice, no.erro?.codigo, no.extra?.avisos?.length, no.extra?.fim, no.modelo, no.uso?.saida, no.uso?.custo].join('|');
  }
  function montar(no) {
    const ia = no.papel !== 'user', tid = 'm-' + no.id;
    const f = { no, ia, textos: [], viva: false };
    f.titulo = el('h3.so-leitor', { id: tid, tabindex: -1 }, ia ? T('Resposta de ') + nomeModelo(no) : T('Você disse'));
    f.corpo = el('div.msg-corpo'); f.extra = el('div.msg-extra'); f.pe = el('footer.msg-pe');
    f.el = el('article.msg', { class: ia ? 'msg--ia' : 'msg--eu', dataset: { no: no.id, papel: ia ? 'assistant' : 'user' }, 'aria-labelledby': tid }, f.titulo);
    if (ia) {
      f.pensa = el('div.msg-pensa', { hidden: true }); f.busca = el('p.msg-busca', { hidden: true }); f.fontes = el('div.msg-fontes', { hidden: true }); f.avisos = el('div.msg-avisos', { hidden: true }); f.situacao = el('div.msg-situacao', { hidden: true }); f.vivoCaixa = el('div.msg-vivo', { hidden: true, 'aria-hidden': 'true' });
      f.el.append(f.pensa, f.busca, f.corpo, f.vivoCaixa, f.fontes, f.avisos, f.situacao, f.extra, f.pe);
    } else f.el.append(f.corpo, f.extra, f.pe);
    preencher(f); return f;
  }
  function preencher(f) {
    const no = f.no; f.assinatura = assinar(no); f.textos = []; f.corpo.replaceChildren();
    if (f.ia) {
      (no.partes || []).forEach((p, i) => porParte(f, p, i, false));
      desenharPensa(f); desenharBusca(f); desenharFontes(f); desenharAvisos(f); desenharSituacao(f);
    } else preencherPergunta(f);
    desenharPe(f); CA.bus.emit('mensagem:desenhou', { el: f.el, no, conv });
  }
  const refazerFicha = f => { if (f.editando) return; preencher(f); };
  function desmontarFicha(f) { clearInterval(f.relogio); clearTimeout(f.contagem); f.gota?.destruir?.(); f.gota = null; f.viva = false; vivas.delete(f); f.desligar?.(); }

  /* pergunta */
  function preencherPergunta(f) {
    const no = f.no, texto = textoDe(no), anexos = (no.partes || []).filter(p => p.tipo !== 'texto');
    if (anexos.length) f.corpo.append(el('div.msg-anexos', anexos.map(desenharAnexo)));
    if (!texto) return;
    const dentro = el('div.bolha-texto'), bolha = el('div.bolha', dentro);
    if (/```/.test(texto) && CA.markdown?.renderizar) { dentro.classList.add('prosa', 'prosa--eu'); CA.markdown.renderizar(texto, dentro); } else dentro.textContent = texto;
    if (texto.length > 1400 || texto.split('\n').length > 16) {
      bolha.classList.add('dobrada');
      const bt = el('button.bolha-mais', { type: 'button', 'aria-expanded': 'false', onclick: () => { const a = bolha.classList.toggle('dobrada'); bt.textContent = a ? T('Mostrar tudo') : T('Mostrar menos'); bt.setAttribute('aria-expanded', String(!a)); } }, T('Mostrar tudo'));
      bolha.append(bt);
    }
    f.corpo.append(bolha); segurar(bolha, f);
  }
  /* toque longo abre todas as ações; na resposta da IA o toque longo continua servindo para selecionar texto */
  function segurar(alvo, f) {
    let t = 0, x = 0, y = 0; const largar = () => { clearTimeout(t); alvo.classList.remove('segurando'); };
    alvo.addEventListener('touchstart', e => {
      if (e.target.closest('button,a')) return; x = e.touches[0].clientX; y = e.touches[0].clientY; alvo.classList.add('segurando');
      t = setTimeout(() => { alvo.classList.remove('segurando'); CA.casca?.vibrar?.(14); menuMensagem(alvo, f, true); }, 460);
    }, { passive: true });
    alvo.addEventListener('touchmove', e => { if (Math.abs(e.touches[0].clientX - x) > 9 || Math.abs(e.touches[0].clientY - y) > 9) largar(); }, { passive: true });
    alvo.addEventListener('touchend', largar); alvo.addEventListener('touchcancel', largar);
    alvo.addEventListener('contextmenu', e => { if (CA.amb.toque) e.preventDefault(); });
  }

  /* anexos e imagens */
  const blobs = new Map();
  function urlDe(p) {
    if (!p.dados) return '';
    if (blobs.has(p)) return blobs.get(p);
    let u; try { const b = atob(p.dados), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); u = URL.createObjectURL(new Blob([a], { type: p.mime })); } catch (e) { u = `data:${p.mime};base64,${p.dados}`; }
    blobs.set(p, u); return u;
  }
  function fecharBlobs() { for (const u of blobs.values()) if (u.startsWith('blob:')) URL.revokeObjectURL(u); blobs.clear(); }
  const extensao = mime => ({ 'image/jpeg': 'jpg', 'image/svg+xml': 'svg' }[mime] || String(mime || '').split('/')[1] || 'bin');
  function baixarParte(p) { const u = urlDe(p), a = el('a', { href: u, download: p.nome || `murmelyn.${extensao(p.mime)}` }); document.body.append(a); a.click(); a.remove(); }
  function verImagem(p) {
    if (CA.anexos?.ver) return CA.anexos.ver(p);
    CA.ui?.dialogo?.({ titulo: p.nome || T('Imagem'), corpo: el('img.ver-imagem', { src: urlDe(p), alt: p.nome || '' }), largura: 'gg', classe: 'ver-imagem-dialogo', acoes: [{ texto: T('Baixar'), tipo: 'padrao', fazer: () => { baixarParte(p); return false; } }] });
  }
  function desenharAnexo(p) {
    if (p.tipo === 'imagem') { const im = el('img', { src: urlDe(p), alt: p.nome || T('Imagem anexada'), loading: 'lazy', decoding: 'async', width: p.largura, height: p.altura }); return el('button.msg-img', { type: 'button', 'aria-label': T('Ver ') + (p.nome || 'imagem'), onclick: () => verImagem(p) }, im); }
    if (p.tipo === 'audio') return el('div.msg-audio', el('audio', { controls: true, src: urlDe(p), preload: 'metadata' }), p.texto && el('p', p.texto));
    return el('button.msg-arquivo', { type: 'button', 'aria-label': T('Abrir ') + (p.nome || 'arquivo'), onclick: () => abrirArquivo(p) }, el('span.msg-arquivo-ic', CA.icone(/csv|sheet|excel/.test(p.mime || '') ? 'planilha' : 'arquivo', 18)),
      el('span.msg-arquivo-txt', el('span.msg-arquivo-nome', p.nome || T('Arquivo')), p.tamanho && el('span.msg-arquivo-tam', CA.util.tamanho(p.tamanho))));
  }
  function abrirArquivo(p) {
    if (CA.anexos?.ver) return CA.anexos.ver(p);
    if (p.texto != null) CA.ui?.dialogo?.({ titulo: p.nome || T('Arquivo'), corpo: el('pre.ver-texto', { tabindex: 0 }, p.texto), largura: 'g' }); else if (p.dados) baixarParte(p);
  }

  /* resposta: uma parte de cada vez */
  function porParte(f, p, i, chegando) {
    if (p.tipo === 'texto') {
      const alvo = el('div.msg-texto.prosa'); f.corpo.append(alvo);
      const t = { alvo, parte: p, visto: 0, fluxo: null }; f.textos[i] = t;
      if (chegando) t.fluxo = CA.markdown?.fluxo?.(alvo) || { atualizar: s => { alvo.textContent = s; }, terminar() {} };
      else if (p.texto) CA.markdown?.renderizar ? CA.markdown.renderizar(p.texto, alvo) : (alvo.textContent = p.texto);
    } else if (p.tipo === 'ferramenta') { f.textos[i] = { pronta: true, ferramenta: true }; if (CA.ferramentas) f.corpo.append(CA.ferramentas.cartao(p, { conv, no: f.no, chegando })); }
    else { f.textos[i] = { pronta: true }; const n = p.tipo === 'imagem' ? el('figure.msg-figura', desenharAnexo(p)) : desenharAnexo(p); f.corpo.append(n); if (chegando) n.classList.add('nova'); }
  }

  /* pensamento */
  function desenharPensa(f) {
    const no = f.no, texto = no.pensamento || '';
    f.pensa.hidden = !texto && !(f.viva && f.pensando); if (f.pensa.hidden) { f.pensa.replaceChildren(); f.pensaBt = null; return; }
    if (!f.pensaBt) {
      f.pensaRotulo = el('span.pensa-rotulo'); f.pensaCorpo = el('div.pensa-corpo', { hidden: true, id: 'p-' + no.id });
      f.pensaBt = el('button.pensa-bt', { type: 'button', 'aria-expanded': 'false', 'aria-controls': 'p-' + no.id, onclick: () => abrirPensa(f) }, f.pensaRotulo, CA.icone('seta-direita', 16));
      f.pensaDobra = el('div.pensa-dobra', f.pensaCorpo); f.pensa.replaceChildren(f.pensaBt, f.pensaDobra);
    }
    f.pensa.classList.toggle('pensando', !!f.pensando);
    f.pensaRotulo.textContent = f.pensando ? T('Pensando há ') + segundos(performance.now() - f.pensouDesde) : no.msPensando ? T('Pensou por ') + segundos(no.msPensando) : T('Ver o raciocínio');
    if (!f.pensaCorpo.hidden) escreverPensa(f);
  }
  function escreverPensa(f) {
    const t = f.no.pensamento || ''; if (f.pensaEscrito === t.length && !(!f.pensando && !f.pensaPronto)) return; f.pensaEscrito = t.length;
    const c = f.pensaCorpo, noFim = c.scrollHeight - c.scrollTop - c.clientHeight < 40;
    if (!f.pensando && CA.markdown?.renderizar) { CA.markdown.renderizar(t, c); f.pensaPronto = true; } else c.textContent = t;
    if (f.pensando && noFim) c.scrollTop = c.scrollHeight;
  }
  /* abre e fecha a altura de verdade: o que está embaixo desce junto, sem salto */
  function abrirPensa(f) {
    const abrir = f.pensaBt.getAttribute('aria-expanded') !== 'true', c = f.pensaCorpo, d = f.pensaDobra; f.pensaBt.setAttribute('aria-expanded', String(abrir));
    if (abrir) { soltar(); c.hidden = false; f.pensaEscrito = -1; escreverPensa(f); }
    if (CA.amb.calmo || !d.animate) { c.hidden = !abrir; return; }
    const de = f.pensaAnim ? getComputedStyle(d).gridTemplateRows : abrir ? '0fr' : '1fr'; f.pensaAnim?.cancel();
    c.style.overflow = 'hidden';
    const a = f.pensaAnim = d.animate([{ gridTemplateRows: de, opacity: abrir ? 0 : 1 }, { gridTemplateRows: abrir ? '1fr' : '0fr', opacity: abrir ? 1 : 0 }], { duration: 220, easing: 'cubic-bezier(.19,1,.22,1)' });
    a.onfinish = () => { if (f.pensaAnim !== a) return; f.pensaAnim = null; c.style.overflow = ''; if (!abrir) c.hidden = true; };
  }

  /* busca na web e fontes */
  const buscasDe = no => { const b = no.extra?.buscas || no.extra?.busca || []; return (Array.isArray(b) ? b : [b]).map(x => typeof x === 'string' ? x : x?.consulta).filter(Boolean); };
  function desenharBusca(f, agora) {
    const lista = f.buscas?.length ? f.buscas : buscasDe(f.no), ult = lista[lista.length - 1];
    f.busca.hidden = !lista.length && !agora; if (f.busca.hidden) return;
    f.busca.classList.toggle('buscando', !!agora);
    f.busca.replaceChildren(CA.icone('globo', 16), el('span', agora ? (ult ? T`Buscando “${ult}”` : T('Buscando na web')) : lista.length > 1 ? T`Fez ${lista.length} buscas na web` : ult ? T`Buscou “${ult}”` : T('Buscou na web')));
    f.busca.title = lista.join('\n');
  }
  const linkSeguro = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x : null; } catch (e) { return null; } };
  function desenharFontes(f) {
    const vistos = new Set(), fontes = (f.no.fontes || []).map(x => ({ ...x, link: linkSeguro(x.url) })).filter(x => x.link && !vistos.has(x.link.href) && vistos.add(x.link.href));
    f.fontes.hidden = !fontes.length || f.viva; if (f.fontes.hidden) return f.fontes.replaceChildren();
    const um = x => el('a.fonte', { href: x.link.href, target: '_blank', rel: 'noopener noreferrer', title: x.trecho ? `${x.titulo || ''}\n${x.trecho}` : x.titulo || x.link.href },
      el('span.fonte-titulo', x.titulo || x.link.hostname), el('span.fonte-site', x.link.hostname.replace(/^www\./, '')));
    const POUCAS = 3, resto = fontes.length - POUCAS, caixa = el('div.fontes-lista', { role: 'group', 'aria-label': T('Fontes') }, fontes.slice(0, resto > 1 ? POUCAS : undefined).map(um));
    if (resto > 1) caixa.append(el('button.fonte.fonte--mais', { type: 'button', onclick: e => { const novas = fontes.slice(POUCAS).map(um); e.currentTarget.replaceWith(...novas); novas[0].focus({ preventScroll: true }); CA.mov?.lista?.(novas); } }, T`Mais ${resto} fontes`));
    f.fontes.replaceChildren(caixa);
    // sugestões do Google: os termos pedem para mostrar, e é HTML de fora, então fica preso num iframe
    if (f.no.extra?.sugestoesBusca) f.fontes.append(el('iframe.fontes-google', { sandbox: 'allow-popups allow-popups-to-escape-sandbox', referrerpolicy: 'no-referrer', title: T('Pesquisas sugeridas pelo Google'), srcdoc: f.no.extra.sugestoesBusca, loading: 'lazy' }));
  }

  /* ================= parada e erro ================= */
  const TITULOS = { chave: T('A chave não foi aceita'), saldo: T('A conta está sem crédito'), permissao: T('Sem acesso a este modelo'), modelo: T('Este modelo não está disponível'), contexto: T('A conversa ficou grande demais'), limite: T('Muitos pedidos de uma vez'), servidor: T('O provedor está com problema'), rede: T('Não consegui falar com o provedor'), offline: T('Você está sem internet'), filtro: T('O provedor bloqueou esta resposta'), formato: T('O provedor não entendeu o pedido'), desconhecido: T('A resposta não chegou') };
  const extras = [];
  const erros = { registrar(x) { const i = extras.findIndex(y => y.id === x.id); i >= 0 ? (extras[i] = x) : extras.push(x); extras.sort((a, b) => (a.ordem ?? 100) - (b.ordem ?? 100)); return x; }, lista: () => extras.slice() };
  const modeloAtual = () => { const m = CA.motor?.modelo?.(); return m && m.modelo ? m : null; };
  function tentarDeNovo(no) { const m = modeloAtual(); parar(no); return CA.motor?.refazer?.(no.id, m ? { provId: m.provId, modelo: m.modelo } : undefined); }
  function parar(no) { const f = fichas.get(no.id); if (f) { clearTimeout(f.contagem); f.contagem = 0; } }
  const abrirModelos = bt => CA.comecar?.abrirModelos ? CA.comecar.abrirModelos(bt) : CA.casca?.abrirAjustes?.('provedores');
  function trocarChave(no) {
    const c = CA.comecar || {}, fn = c.abrirChave || c.conectar || c.abrirConectar;
    return fn ? fn.call(c, no.provId) : CA.casca?.abrirAjustes?.(CA.ajustes.get('provedores') ? 'provedores' : CA.ajustes.get('chaves') ? 'chaves' : undefined);
  }
  function acoesDoErro(f) {
    const no = f.no, cod = no.erro?.codigo || 'desconhecido', atual = modeloAtual(), outro = atual && (atual.modelo !== no.modelo || atual.provId !== no.provId);
    const nomeOutro = outro ? atual.info?.nome || atual.modelo : '', prov = CA.provedores?.get?.(no.provId);
    const tentar = (tipo = 'padrao') => botao(outro ? T`Tentar com ${nomeOutro}` : T('Tentar de novo'), () => tentarDeNovo(no), { icone: 'refazer', tipo: outro ? 'principal' : tipo });
    const modelo = (tipo, nome = T('Escolher outro modelo')) => botao(nome, abrirModelos, { icone: 'chip', tipo: outro ? 'padrao' : tipo });
    const cobranca = prov?.linkSaldo || prov?.linkCobranca || prov?.linkChave, a = [];
    if (no.extra?.esperaChave) a.push(botao(T('Conectar uma IA'), () => trocarChave(no), { icone: 'tomada', tipo: 'principal' }));
    else if (cod === 'chave') a.push(botao(T('Trocar chave'), () => trocarChave(no), { icone: 'chave', tipo: outro ? 'padrao' : 'principal' }), tentar());
    else if (cod === 'saldo') { if (linkSeguro(cobranca)) a.push(el('a.btn.btn--padrao.btn--p.com-ic', { href: linkSeguro(cobranca).href, target: '_blank', rel: 'noopener noreferrer' }, CA.icone('externo', 16), el('span', T('Abrir a conta')))); a.push(modelo('principal', T('Usar outro modelo'))); if (outro) a.push(tentar()); }
    else if (cod === 'permissao') { a.push(modelo('principal')); if (outro) a.push(tentar()); }
    else if (cod === 'modelo') { a.push(modelo('principal')); if (outro) a.push(tentar()); else if (CA.provedores?.modelos) a.push(botao(T('Atualizar a lista'), async bt => { bt.disabled = true; try { await CA.provedores.modelos(no.provId, { atualizar: true }); CA.ui?.aviso?.(T('Lista de modelos atualizada')); } catch (e) { CA.ui?.aviso?.(T('A lista não atualizou. Confira a chave e a internet.'), { tipo: 'erro' }); } bt.disabled = false; }, { icone: 'sincronizar' })); }
    else if (cod === 'contexto') { a.push(modelo('padrao', T('Usar modelo com mais espaço'))); if (outro) a.push(tentar()); a.push(botao(T('Começar outra conversa'), () => CA.casca?.novaConversa?.(), { icone: 'conversa-nova' })); }
    else if (cod === 'filtro') a.push(botao(T('Editar a pergunta'), () => no.pai && editar(no.pai), { icone: 'editar' }), modelo('padrao'));
    else a.push(tentar('principal'), modelo('padrao', T('Trocar modelo')));
    for (const x of extras) if ((!x.codigos || x.codigos.includes(cod)) && (!x.quando || x.quando(no, conv))) a.push(botao(x.nome, bt => x.fazer(no, conv, bt), { icone: x.icone }));
    if (textoDe(no).trim() && CA.motor?.continuar && ['rede', 'servidor', 'limite', 'desconhecido', 'offline'].includes(cod)) a.unshift(botao(T('Continuar daqui'), () => CA.motor.continuar(no.id), { icone: 'tocar', tipo: 'padrao' }));
    return a;
  }
  function desenharSituacao(f) {
    const no = f.no; clearTimeout(f.contagem); f.contagem = 0;
    const interrompida = no.estado === 'parado' || (no.estado === 'gerando' && !vivo(no) && !f.viva);
    f.situacao.hidden = f.viva || !(interrompida || no.estado === 'erro'); f.situacao.className = 'msg-situacao'; f.situacao.replaceChildren();
    if (f.situacao.hidden) return;
    if (interrompida && no.extra?.interrompida && CA.pausa) {
      f.situacao.classList.add('msg-situacao--pausa'); f.situacao.append(CA.pausa.cartao(no, conv)); return;
    }
    if (interrompida) {
      const tem = !!textoDe(no).trim();
      f.situacao.classList.add('msg-situacao--parada');
      f.situacao.append(el('span.sit-texto', tem ? T('Interrompida') : T('Você parou antes de a resposta começar')));
      if (tem && CA.motor?.continuar) f.situacao.append(botao(T('Continuar'), () => CA.motor.continuar(no.id), { icone: 'tocar', tipo: 'quieto' }));
      if (!tem) f.situacao.append(botao(T('Responder agora'), () => tentarDeNovo(no), { icone: 'refazer', tipo: 'quieto' }));
      return;
    }
    const e = no.erro || {}, cod = e.codigo || 'desconhecido', titulo = no.extra?.esperaChave ? T('Falta conectar uma IA') : TITULOS[cod] || TITULOS.desconhecido, msg = e.mensagem || T('Tente de novo ou use outro modelo.');
    f.situacao.classList.add('msg-situacao--erro');
    const nota = el('p.sit-nota', { hidden: true }), acoes = el('div.sit-acoes', acoesDoErro(f));
    f.situacao.append(CA.icone(cod === 'offline' ? 'wifi-off' : 'alerta', 18, 'sit-ic'), el('div.sit-corpo', el('p.sit-titulo', titulo), msg !== titulo && el('p.sit-msg', msg), nota, acoes,
      e.detalhe && el('details.sit-detalhe', el('summary', T('Ver detalhe técnico')), el('pre', { tabindex: 0 }, String(typeof e.detalhe === 'string' ? e.detalhe : JSON.stringify(e.detalhe, null, 2)).slice(0, 4000)))));
    const ult = caminho[caminho.length - 1]?.id === no.id;
    if (cod === 'limite' && ult && espera.has(no)) contar(f, nota, acoes);
    if (cod === 'offline' && ult && navigator.onLine === false) { nota.hidden = false; nota.textContent = T('Esperando a internet voltar.'); }
  }
  /* Limite de pedidos: conta até a hora que o provedor pediu, no máximo três vezes por pergunta. */
  function contar(f, nota, acoes) {
    const no = f.no, ate = espera.get(no), n = tentativas.get(no.pai) || 0; if (n >= 3) return;
    nota.hidden = false; const cancelar = botao(T('Cancelar'), () => { clearTimeout(f.contagem); espera.delete(no); nota.hidden = true; cancelar.remove(); }, { tipo: 'quieto' }); acoes.append(cancelar);
    const passo = () => {
      const s = Math.ceil((ate - Date.now()) / 1000);
      if (s <= 0) { espera.delete(no); if (conv && !CA.motor?.gerando?.(conv.id) && fichas.get(no.id) === f) { tentativas.set(no.pai, n + 1); tentarDeNovo(no); } return; }
      nota.textContent = T`Tento de novo em ${segundos(s * 1000)}`; f.contagem = setTimeout(passo, 1000);
    };
    passo();
  }

  /* Avisos que o motor deixou no nó (conversa resumida, anexo ignorado) e resposta que bateu no teto. */
  function desenharAvisos(f) {
    const no = f.no, l = no.extra?.avisos || [], cortada = no.extra?.fim === 'tamanho' && no.estado === 'ok';
    f.avisos.hidden = f.viva || !(l.length || cortada); if (f.avisos.hidden) return f.avisos.replaceChildren();
    f.avisos.replaceChildren(...l.map(t => el('p.msg-aviso', CA.icone('info', 16), el('span', t))));
    if (cortada) f.avisos.append(el('div.msg-aviso', CA.icone('info', 16), el('span', T('A resposta bateu no limite de tamanho.')), CA.motor?.continuar && botao(T('Continuar'), () => CA.motor.continuar(no.id), { icone: 'tocar', tipo: 'quieto' })));
  }
  /* O motor tenta de novo sozinho quando o provedor pede um tempo curto: mostra quanto falta e deixa pular. */
  function aoEsperar({ conv: c, no, ms, erro }) {
    const f = conv && c.id === conv.id && fichas.get(no.id); if (!f?.viva) return;
    const ate = Date.now() + ms, texto = el('span'), motivo = erro?.codigo === 'limite' ? T('O provedor pediu um tempo.') : T('O provedor não respondeu.');
    fimEspera(f); f.busca.hidden = false; f.busca.classList.remove('buscando'); f.vivoCaixa.classList.add('so-gota');
    f.busca.replaceChildren(CA.icone('relogio', 16), texto, CA.motor.tentarAgora && botao(T('Tentar agora'), () => { fimEspera(f); CA.motor.tentarAgora(no.id); }, { tipo: 'quieto' }));
    const passo = () => { const s = Math.ceil((ate - Date.now()) / 1000); if (s <= 0) return fimEspera(f); texto.textContent = T`${motivo} Tento de novo em ${segundos(s * 1000)}`; f.contagem = setTimeout(passo, 1000); };
    f.esperando = true; passo(); CA.ui?.anunciar?.(texto.textContent);
  }
  function fimEspera(f) { if (!f.esperando) return; f.esperando = false; clearTimeout(f.contagem); f.busca.replaceChildren(); f.busca.hidden = true; }

  /* ================= pé da mensagem ================= */
  const valor = (x, no) => typeof x === 'function' ? x(no, conv) : x;
  const acoesDe = no => CA.acoesMensagem.lista().filter(a => (!a.papel || a.papel === no.papel) && (!a.quando || a.quando(no, conv)));
  function menuMensagem(ancora, f, todas) {
    const itens = acoesDe(f.no).filter(a => todas || !a.principal).map(a => ({ nome: valor(a.nome, f.no), icone: valor(a.icone, f.no), descricao: a.descricao, perigo: a.perigo, sub: a.sub, marcado: a.ativo ? !!a.ativo(f.no, conv) : undefined, fazer: () => a.fazer(f.no, conv, ancora) }));
    CA.ui?.menu?.(ancora, itens);
  }
  function desenharPe(f) {
    const no = f.no; f.pe.replaceChildren(); f.pe.hidden = f.viva; if (f.viva) return;
    const irmaos = CA.conversas.irmaos?.(conv, no.id);
    if (irmaos?.ids.length > 1) {
      const i = irmaos.indice, n = irmaos.ids.length, o = f.ia ? 'resposta' : 'pergunta';
      const seta = (ic, d, nome) => el('button.btn-ic.ramo-bt', { type: 'button', 'aria-label': nome, 'data-dica': nome, disabled: d < 0 ? i === 0 : i === n - 1, onclick: () => trocarRamo(f, d) }, CA.icone(ic, 16));
      f.pe.append(el('div.ramo', { role: 'group', 'aria-label': T`Versões da ${o}` }, seta('seta-esquerda', -1, T`Versão anterior da ${o}`), el('span.ramo-n', { 'aria-label': T`Versão ${i + 1} de ${n}` }, `${i + 1}/${n}`), seta('seta-direita', 1, T`Próxima versão da ${o}`)));
    }
    const lista = acoesDe(no), barra = el('div.msg-acoes', { role: 'group', 'aria-label': T('Ações da mensagem') });
    for (const a of lista.filter(x => x.principal)) {
      const nome = valor(a.nome, no), ligado = a.ativo ? !!a.ativo(no, conv) : null;
      barra.append(el('button.btn-ic.msg-acao', { type: 'button', dataset: { acao: a.id }, class: ligado ? 'ativo' : '', 'aria-label': nome, 'data-dica': nome, 'aria-pressed': ligado == null ? null : String(ligado), onclick: e => a.fazer(no, conv, e.currentTarget) }, CA.icone(valor(a.icone, no), 17)));
    }
    if (lista.some(x => !x.principal)) barra.append(el('button.btn-ic.msg-acao', { type: 'button', dataset: { acao: 'mais' }, 'aria-label': T('Mais ações'), 'data-dica': T('Mais ações'), 'aria-haspopup': 'menu', onclick: e => menuMensagem(e.currentTarget, f) }, CA.icone('mais-opcoes', 17)));
    if (barra.childNodes.length) f.pe.append(barra);
    if (f.ia && no.modelo && (no.partes || []).length) f.pe.append(desenharInfo(no));
  }
  let relogio = null; const hora = t => t ? (relogio ||= new Intl.DateTimeFormat(CA.idioma.local, { hour: '2-digit', minute: '2-digit' })).format(new Date(t)) : '';
  const custoDe = no => { const c = no.uso?.custo ?? CA.provedores?.custo?.(no.provId, no.modelo, no.uso || {}); return typeof c === 'number' && isFinite(c) ? c : null; };
  function desenharInfo(no) {
    const u = no.uso || {}, total = (u.entrada || 0) + (u.saida || 0), custo = custoDe(no), mostra = CA.prefs.get('mostrarCusto');
    return el('button.msg-info', { type: 'button', 'aria-label': T`Detalhes da resposta de ${nomeModelo(no)}`, 'aria-haspopup': 'dialog', onclick: e => verDetalhes(e.currentTarget, no) },
      el('span.info-modelo', nomeModelo(no)), el('span.info-hora', hora(no.criado)), mostra && total > 0 && el('span.info-uso', CA.util.curto(total) + ' tokens'), mostra && custo > 0 && el('span.info-custo', CA.util.usd(custo)));
  }
  function verDetalhes(ancora, no) {
    const u = no.uso || {}, custo = custoDe(no), n = CA.util.num, tempo = ms => (ms / 1000).toLocaleString(CA.idioma.local, { maximumFractionDigits: 1 }) + ' s', linhas = [
      [T('Modelo'), nomeModelo(no)], [T('Provedor'), CA.provedores?.get?.(no.provId)?.nome], [T('Quando'), no.criado && new Date(no.criado).toLocaleString(CA.idioma.local, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })],
      [T('Primeira palavra'), no.msPrimeiro && tempo(no.msPrimeiro)], [T('Tempo total'), no.ms && tempo(no.ms)], [T('Velocidade'), u.saida && no.ms > (no.msPrimeiro || 0) + 300 && n(u.saida / ((no.ms - (no.msPrimeiro || 0)) / 1000)) + T(' tokens por segundo')],
      [T('Tokens lidos'), u.entrada && n(u.entrada)], [T('Reaproveitados do cache'), u.cache && n(u.cache)], [T('Tokens escritos'), u.saida && n(u.saida)], [T('Usados para pensar'), u.raciocinio && n(u.raciocinio)],
      [T('Custo estimado'), custo > 0 ? CA.util.usd(custo) : u.saida ? T('Preço não informado') : null]
    ].filter(l => l[1]);
    CA.ui?.popover?.(ancora, el('dl.info-tabela', linhas.flatMap(([a, b]) => [el('dt', a), el('dd', String(b))])), { titulo: T('Detalhes da resposta') });
  }
  /* Troca de versão mantém a mensagem parada no mesmo ponto da tela. */
  async function trocarRamo(f, d) {
    const antes = f.el.getBoundingClientRect().top, i = CA.conversas.irmaos(conv, f.no.id), novoId = i.ids[i.indice + d]; if (!novoId) return;
    soltar(); await CA.conversas.trocarRamo(conv, f.no.id, d); soltarAncora(); desenhar(conv); CA.gestos?.ramo?.(conv, f.no.pai, d);
    const nova = fichas.get(novoId); if (!nova) return;
    pular(L.fio.scrollTop + nova.el.getBoundingClientRect().top - antes);
    if (!CA.amb.calmo) nova.corpo.animate?.([{ opacity: 0, transform: `translateX(${d * 14}px)` }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.165,.84,.44,1)' });
    const bts = $$('.ramo-bt', nova.el), bt = bts[d < 0 ? 0 : 1]; (bt?.disabled ? bts[d < 0 ? 1 : 0] : bt)?.focus({ preventScroll: true });
    CA.ui?.anunciar?.(T`Versão ${i.indice + d + 1} de ${i.ids.length}`);
  }

  /* ações de fábrica */
  function confirmarNoBotao(bt, ic) {
    if (!bt?.classList?.contains('msg-acao')) return; if (CA.mov?.copiar) return void CA.mov.copiar(bt); const antes = bt.firstElementChild; bt.replaceChildren(CA.icone('certo', 17)); bt.classList.add('feito'); clearTimeout(bt._t);
    bt._t = setTimeout(() => { bt.classList.remove('feito'); bt.replaceChildren(ic ? CA.icone(ic, 17) : antes); }, 1500);
  }
  CA.acoesMensagem.registrar({ id: 'copiar', nome: T('Copiar'), icone: 'copiar', principal: true, ordem: 10, quando: no => !!textoDe(no).trim(), fazer: async (no, c, bt) => {
    const ok = await CA.util.copiar(textoDe(no)); if (ok) { confirmarNoBotao(bt, 'copiar'); CA.ui?.anunciar?.(T('Copiado')); if (!bt?.classList?.contains('msg-acao')) CA.ui?.aviso?.(T('Copiado')); } else CA.ui?.aviso?.(T('O navegador não deixou copiar. Selecione o texto e copie à mão.'), { tipo: 'erro' });
  } });
  CA.acoesMensagem.registrar({ id: 'editar', nome: T('Editar'), icone: 'editar', papel: 'user', principal: true, ordem: 20, quando: (no, c) => !CA.motor?.gerando?.(c?.id), fazer: no => editar(no.id) });
  CA.acoesMensagem.registrar({ id: 'refazer', nome: T('Refazer'), icone: 'refazer', papel: 'assistant', principal: true, ordem: 30, quando: (no, c) => !CA.motor?.gerando?.(c?.id) && no.estado !== 'erro', fazer: no => tentarDeNovo(no) });
  CA.acoesMensagem.registrar({ id: 'continuar', nome: T('Continuar'), icone: 'tocar', papel: 'assistant', ordem: 35, quando: no => no.estado === 'parado' && !!textoDe(no).trim() && !!CA.motor?.continuar, fazer: no => CA.motor.continuar(no.id) });

  /* ================= editar no lugar ================= */
  function editar(noId) {
    if (!fichas.has(noId)) rolarPara(noId);
    const f = fichas.get(noId); if (!f || f.ia || f.editando) return;
    if (CA.motor?.gerando?.(conv.id)) return void CA.ui?.aviso?.(T('Espere a resposta terminar para editar.'));
    soltar(); f.editando = true; f.el.classList.add('editando');
    let anexos = (f.no.partes || []).filter(p => p.tipo !== 'texto'); const original = textoDe(f.no);
    const campo = el('textarea.edita-campo', { rows: 1, 'aria-label': T('Editar mensagem'), value: original }), bandeja = el('div.msg-anexos');
    const pintar = () => { bandeja.hidden = !anexos.length; bandeja.replaceChildren(...anexos.map(p => el('div.edita-anexo', desenharAnexo(p), el('button.cmp-anexo-tirar', { type: 'button', 'aria-label': T('Tirar ') + (p.nome || 'anexo'), onclick: () => { anexos = anexos.filter(x => x !== p); pintar(); medir(); } }, CA.icone('fechar', 14))))); };
    const fechar = () => { f.editando = false; f.el.classList.remove('editando'); preencher(f); CA.compositor?.focar?.(); };
    const mandar = async () => {
      const t = campo.value.trim(); if (!t && !anexos.length) return;
      if (t === original.trim() && anexos.length === (f.no.partes || []).filter(p => p.tipo !== 'texto').length) return fechar();
      ok.disabled = true;
      try { f.editando = false; f.el.classList.remove('editando'); CA.sons?.tocar?.('enviar'); await CA.motor.editar(f.no.id, t, anexos); if (fichas.get(f.no.id) === f) preencher(f); }
      catch (e) { f.editando = false; CA.ui?.aviso?.(e?.mensagem || T('Não deu para enviar a edição. Tente de novo.'), { tipo: 'erro' }); if (fichas.get(f.no.id) === f) { preencher(f); editar(f.no.id); const c = $('.edita-campo', f.el); if (c) c.value = t; } }
    };
    const medir = () => { campo.style.height = 'auto'; const h = campo.scrollHeight; if (h) campo.style.height = Math.min(h, window.innerHeight * .5) + 'px'; ok.disabled = !campo.value.trim() && !anexos.length; };
    const ok = el('button.btn.btn--principal.btn--p', { type: 'button', onclick: mandar }, T('Enviar'));
    f.corpo.replaceChildren(el('div.edita', bandeja, campo, el('div.edita-pe', el('span.edita-nota', T('A versão antiga continua guardada.')), el('button.btn.btn--quieto.btn--p', { type: 'button', onclick: fechar }, T('Cancelar')), ok)));
    f.pe.hidden = true; pintar();
    campo.addEventListener('input', medir);
    campo.addEventListener('keydown', e => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); }
      if (e.key === 'Enter' && !e.shiftKey && (e.ctrlKey || e.metaKey || (CA.prefs.get('enviarEnter') && !CA.amb.toque))) { e.preventDefault(); mandar(); }
    });
    medir(); campo.focus({ preventScroll: true }); campo.setSelectionRange(campo.value.length, campo.value.length);
    f.el.scrollIntoView({ block: 'nearest' });
  }

  /* ================= resposta chegando ================= */
  const vivas = new Set(); let quadroTexto = 0;
  /* Os botões das outras mensagens mudam quando uma resposta começa ou acaba. As que estão à vista mudam já; o resto, nas folgas. */
  const pesDepois = new Set(); let folga = 0;
  function refazerPes(menos) {
    const alto = L.fio.clientHeight, topo = L.fio.scrollTop, medidas = [...fichas.values()].filter(g => g !== menos && !g.viva && !g.editando).map(g => [g, g.el.offsetTop, g.el.offsetHeight]);
    for (const [g, y, h] of medidas) if (y + h > topo - 100 && y < topo + alto + 100) { pesDepois.delete(g); desenharPe(g); } else pesDepois.add(g);
    if (pesDepois.size && !folga) folga = CA.leveza.ocioso(nasFolgas);
  }
  function nasFolgas(prazo) {
    folga = 0; let n = 0; for (const g of pesDepois) { if (n && (prazo.timeRemaining() < 4 || n > 5)) break; pesDepois.delete(g); n++; if (g.el.isConnected && !g.viva && !g.editando) desenharPe(g); }
    if (pesDepois.size) folga = CA.leveza.ocioso(nasFolgas);
  }
  function acender(f) {
    if (f.viva) return; f.viva = true; f.fim = null; f.buscas = []; f.pensando = false; vivas.add(f);
    f.el.classList.add('chegando'); f.el.setAttribute('aria-busy', 'true');
    // continuar uma resposta parada: o que já havia entra pronto e só o resto chega aos poucos
    f.corpo.replaceChildren(); f.textos = [];
    f.situacao.hidden = true; f.fontes.hidden = true; f.avisos.hidden = true; f.pe.hidden = true;
    sincronizar(f); for (const t of f.textos) if (t.fluxo) { t.visto = t.parte.texto.length; if (t.visto) t.fluxo.atualizar(t.parte.texto); }
    const caixa = el('span.vivo-gota'); f.vivoTexto = el('span.vivo-texto', T('Pensando')); f.vivoCaixa.replaceChildren(caixa, f.vivoTexto); f.vivoCaixa.hidden = false;
    try { f.gota = CA.Gota ? new CA.Gota(caixa, { tam: 26, estado: 'pensando', cor: '--acento-vivo' }) : null; } catch (e) { console.error('[gota]', e); }
    if (f.no.pensamento && !textoDe(f.no)) comecarPensar(f);
    desenharPensa(f); marcarVivo(f);
  }
  function sincronizar(f) { (f.no.partes || []).forEach((p, i) => { if (!f.textos[i]) porParte(f, p, i, true); else if (p.tipo === 'texto') f.textos[i].parte = p; }); }
  function comecarPensar(f) {
    if (f.pensando) return; f.pensando = true; f.pensouDesde = performance.now(); f.pensaPronto = false;
    clearInterval(f.relogio); f.relogio = setInterval(() => desenharPensa(f), 1000); desenharPensa(f);
  }
  function pararPensar(f) {
    if (!f.pensando) return; f.pensando = false; clearInterval(f.relogio);
    if (!f.no.msPensando) f.no.msPensando = Math.round(performance.now() - f.pensouDesde); desenharPensa(f);
  }
  function marcarVivo(f) {
    const temTexto = f.textos.some(t => t && (t.visto || t.pronta)); f.vivoCaixa.classList.toggle('so-gota', temTexto || f.pensando || f.buscando);
    const estado = temTexto ? 'falando' : 'pensando'; if (f.gota && f.gotaEstado !== estado) { f.gotaEstado = estado; f.gota.estado?.(estado); }
  }
  function agendar() { if (document.hidden) return despejar(true); if (quadroTexto) return; const vai = () => { quadroTexto = requestAnimationFrame(() => { quadroTexto = 0; despejar(false); }); }; const calado = escondido(); if (calado || CA.leveza.leve) { quadroTexto = 1; setTimeout(vai, calado ? 130 : 34); } else vai(); }
  const escondido = () => { for (const f of vivas) if (f.fim || !f.corpo.querySelector('.codigo--abrindo.pv-virou')) return false; return vivas.size > 0; };
  /* Uma vez por quadro: solta um oitavo do que está na fila, então o ritmo fica liso mesmo com pedaços grandes. */
  function despejar(tudo) {
    let falta = false; const calmo = CA.amb.calmo;
    for (const f of vivas) {
      sincronizar(f);
      for (const t of f.textos) {
        if (!t?.fluxo) continue; const total = t.parte.texto.length, resta = total - t.visto; if (resta <= 0) continue;
        const vencido = f.fim && performance.now() > f.fim; let n = tudo || calmo || vencido || escondido() ? resta : Math.max(1, Math.ceil(resta / 8));
        const c = t.parte.texto.charCodeAt(t.visto + n - 1); if (c >= 0xd800 && c <= 0xdbff && n < resta) n++;    // não corta um emoji no meio
        t.visto += n; t.fluxo.atualizar(t.parte.texto.slice(0, t.visto)); if (t.visto < total) falta = true;
      }
      if (f.pensando && !f.pensaCorpo?.hidden) escreverPensa(f);
      marcarVivo(f);
      if (f.fim && !f.textos.some(t => t?.fluxo && t.visto < t.parte.texto.length)) apagar(f);
    }
    if (R.seguindo) acordar(); else marcarIrFim();
    if (falta) agendar();
  }
  function apagar(f) {
    pararPensar(f); vivas.delete(f); f.viva = false; f.fim = null; f.buscando = false;
    for (const t of f.textos) { t?.fluxo?.terminar?.(); if (t) t.fluxo = null; }
    f.gota?.destruir?.(); f.gota = null; f.gotaEstado = null; f.vivoCaixa.hidden = true; f.vivoCaixa.replaceChildren();
    f.el.classList.remove('chegando'); f.el.removeAttribute('aria-busy');
    f.titulo.textContent = T('Resposta de ') + nomeModelo(f.no);
    fimEspera(f); desenharBusca(f); desenharFontes(f); desenharAvisos(f); desenharSituacao(f); desenharPe(f); f.assinatura = assinar(f.no); f.pe.classList.add('surgiu');
    refazerPes(f);    // editar e refazer voltam a valer
    CA.bus.emit('mensagem:desenhou', { el: f.el, no: f.no, conv });
    if (R.seguindo) acordar(); marcarIrFim();
  }
  /* A resposta que acabou de ser pedida ganha a altura da janela, descontada a pergunta. */
  function ancorar(f) {
    soltarAncora(); const p = f.no.pai && fichas.get(f.no.pai); if (!p) return;
    const alt = p.el.offsetHeight, max = Math.round(L.fio.clientHeight * .4);
    f.el.style.setProperty('--pergunta', Math.min(alt, max) + SOBRA + 'px'); f.el.classList.add('ancorada'); L.ancorada = f.el;
  }
  function soltarAncora() { L.ancorada?.classList.remove('ancorada'); L.ancorada = null; }

  function aoComecar({ conv: c, no }) {
    if (!conv || c.id !== conv.id) return;
    const jaHavia = fichas.has(no.id), noFim = R.seguindo;
    desenhar(c); if (noFim) podar(); const f = fichas.get(no.id); if (!f) return;
    refazerPes(f);
    acender(f); if (!jaHavia || !textoDe(no)) { ancorar(f); seguir(9); } else if (noFim) seguir();
    CA.ui?.anunciar?.(T('Gerando resposta')); clearTimeout(L.demora);
    L.demora = setTimeout(() => { if (f.viva && !textoDe(f.no)) CA.ui?.anunciar?.(T('Ainda pensando')); }, 9000);
    marcarIrFim();
  }
  function aoChegar({ conv: c, no, tipo, delta }) {
    if (!conv || c.id !== conv.id) return; let f = fichas.get(no.id);
    if (!f) { if (!caminho.some(n => n.id === no.id)) desenhar(c); f = fichas.get(no.id); if (!f) return; }
    f.no = no; if (!f.viva) acender(f); fimEspera(f);
    if (tipo === 'pensamento') comecarPensar(f);
    else if (tipo === 'busca') { const q = typeof delta === 'string' ? delta : delta?.consulta; if (q && !f.buscas.includes(q)) f.buscas.push(q); f.buscando = true; desenharBusca(f, true); marcarVivo(f); }
    else if (tipo === 'texto' || tipo === 'imagem') { pararPensar(f); if (f.buscando) { f.buscando = false; desenharBusca(f); } }
    if (!R.seguindo && !R.contou) { R.contou = no.id; R.novas++; } agendar();
  }
  function aoAcabar({ conv: c, no, erro }) {
    R.contou = null; if (!conv || c.id !== conv.id) return;
    clearTimeout(L.demora); if (erro?.esperar && erro.esperar <= 120) espera.set(no, Date.now() + erro.esperar * 1000);
    const f = fichas.get(no.id); if (!f) return desenhar(c); f.no = no;
    const parou = no.estado === 'parado', falhou = !!erro || no.estado === 'erro';
    if (!R.seguindo && !f.contada) { f.contada = true; if (!R.novas) R.novas = 1; }
    if (!f.viva) { preencher(f); }
    else if (no.extra?.textoTrocado) { delete no.extra.textoTrocado; apagar(f); preencher(f); }
    else if (parou || falhou) { sincronizar(f); for (const t of f.textos) if (t?.fluxo) { t.visto = t.parte.texto.length; t.fluxo.atualizar(t.parte.texto); } apagar(f); }   // nada cai na tela depois do Parar
    else { f.fim = performance.now() + 300; agendar(); }
    CA.ui?.anunciar?.(falhou ? `${TITULOS[no.erro?.codigo || erro?.codigo] || TITULOS.desconhecido}. ${no.erro?.mensagem || ''}` : parou ? T('Resposta interrompida') : T('Resposta pronta'));
    if (falhou) CA.sons?.tocar?.('erro'); else if (!parou && !no.extra?.voz && (document.hidden || no.ms > 8000)) CA.sons?.tocar?.('chegou');
  }

  /* ================= ir até uma mensagem ================= */
  function rolarPara(noId) {
    if (!conv?.nos?.[noId]) return false;
    let i = caminho.findIndex(n => n.id === noId);
    if (i < 0) {     // está em outra versão
      CA.conversas.irPara?.(conv, noId); desenhar(conv); i = caminho.findIndex(x => x.id === noId); if (i < 0) return false;
    }
    if (i < inicio) { carregando = false; carregarAntes(Math.max(0, i - 6)); }
    const alvo = fichas.get(noId)?.el; if (!alvo) return false;
    soltar(); firmar(alvo); alvo.classList.remove('achada'); void alvo.offsetWidth; alvo.classList.add('achada');
    setTimeout(() => alvo.classList.remove('achada'), 1800); $('h3', alvo)?.focus({ preventScroll: true }); marcarIrFim(); return true;
  }

  CA.mensagens = { desenhar, elementoDe: id => fichas.get(id)?.el || null, rolarPara, editar, irParaFim: () => seguir(10), erros, seguindo: () => R.seguindo, acompanhar: () => { if (R.seguindo) seguir(); else marcarIrFim(); } };

  CA.aoIniciar(function mensagens() {
    L.principal = $('#principal'); L.fio = $('#fio'); L.fio.setAttribute('role', 'log'); L.fio.setAttribute('aria-live', 'off');
    L.antes = el('div.fio-antes', { hidden: true }, el('button.btn.btn--quieto.btn--p', { type: 'button', onclick: () => { carregando = false; carregarAntes(); } }, T('Mostrar mensagens anteriores')));
    L.saudacao = el('div.inicio-saudacao'); L.inicio = el('div.inicio', { hidden: true }, L.saudacao);
    L.col = el('div.fio-col', L.inicio, L.antes); L.fio.append(L.col);
    L.ideias = el('div.inicio-ideias', { hidden: true }); L.irFimTexto = el('span.ir-fim-texto');
    L.irFim = el('button.ir-fim', { type: 'button', tabindex: -1, 'aria-hidden': 'true', onclick: () => seguir(10) }, CA.icone('ir-fim', 18), L.irFimTexto);
    $('#rodape').append(L.irFim, L.ideias);
    ligarRolagem(); medirJanela();
    if (window.ResizeObserver) {      // imagem que carrega, fonte que troca, campo que cresce, teclado que abre
      medidor = new ResizeObserver(es => { if (es.some(x => x.target === L.fio)) medirJanela(); else if (R.seguindo) acordar(); else marcarIrFim(); });
      medidor.observe(L.fio); medidor.observe(L.col);
    }
    CA.bus.on('conversa:abriu', c => desenhar(c, { abrindo: true }));
    CA.bus.on('conversa:mudou', c => { if (c && conv && c.id === conv.id) desenhar(c); });
    CA.bus.on('resposta:inicio', aoComecar); CA.bus.on('resposta:delta', aoChegar); CA.bus.on('resposta:espera', aoEsperar); CA.bus.on('resposta:fim', aoAcabar); CA.bus.on('resposta:erro', aoAcabar);
    const pes = CA.util.adiar(() => { for (const f of fichas.values()) if (!f.viva && !f.editando) desenharPe(f); }, 30);
    CA.bus.on('registro:acoesMensagem', pes); CA.bus.on('pref:mostrarCusto', pes);
    CA.bus.on('modelo', () => { for (const f of fichas.values()) if (f.ia && !f.viva && f.no.estado === 'erro') desenharSituacao(f); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && vivas.size) { cancelAnimationFrame(quadroTexto); quadroTexto = 0; despejar(true); } });
  }, 40);
  CA.aoIniciar(function mensagensConversa() { const c = CA.conversas?.atual?.(); if (!conv) desenhar(c || null, { abrindo: true }); }, 60);
})(window.CA);
