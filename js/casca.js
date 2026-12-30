/* Murmelyn: a casca. Barra lateral, topo, vistas, painel da direita (palco), ajustes e botão voltar do celular.

   CA.casca.mostrarVista(id, args)   troca a conversa por uma tela registrada em CA.vistas
   CA.casca.mostrarConversa()        volta para a conversa
   CA.casca.vistaAtual()             id da vista aberta ou null
   CA.casca.alternarLateral(aberta?) abre ou recolhe (gaveta no celular, trilho no computador)
   CA.casca.fecharGaveta()           fecha a gaveta, só tem efeito no celular
   CA.casca.palco.abrir({id, titulo, montar(caixa, barra) -> desmontar?, aoFechar}) / fechar() / alternar() / aberto() / titulo(t)
   CA.casca.abrirAjustes(secaoId)    / fecharAjustes()
   CA.casca.titulo()                 redesenha o título do topo e da aba
   CA.casca.menuConversa(ancora, conv) menu com CA.acoesConversa
   CA.casca.novaConversa(opcoes)
   CA.casca.camada(fechar) -> soltar  registra algo que o botão voltar deve fechar antes de sair da página
   CA.casca.vibrar(padrao)           toque curto no celular, respeitando a preferência
   Eventos: 'vista' {id|null}, 'palco' {id|null}, 'lateral' {aberta}, 'ajustes' {aberto} */
(function (CA) {
  'use strict';
  const { el, $, $$ } = CA.util;
  const raiz = document.documentElement;
  const largoPalco = 900;               // abaixo disto o palco cobre a tela
  const palcoCobre = () => window.innerWidth <= largoPalco;
  const L = {};                         // elementos guardados depois de montar

  const icone = (nome, rotulo, fazer, classe = '') =>
    el('button.btn-ic', { type: 'button', 'aria-label': rotulo, 'data-dica': rotulo, class: classe, onclick: fazer }, CA.icone(nome, 20));

  function vibrar(padrao = 8) {
    if (!CA.prefs.get('vibrar') || !CA.amb.toque) return;
    try { navigator.vibrate?.(padrao); } catch (e) { /* sem suporte */ }
  }

  /* ---------- botão voltar ----------
     Existe no máximo UMA entrada extra no histórico enquanto houver algo aberto por cima.
     Voltar gasta a entrada e fecha a camada do topo. Fechar pela tela devolve a entrada. */
  const camadas = [];
  let sentinela = false, voltando = false, tVoltando = 0;
  function garantirEntrada() {
    if (sentinela || voltando) return;
    try { history.pushState({ murmelyn: 1 }, ''); sentinela = true; } catch (e) { /* página sem histórico */ }
  }
  const devolverEntrada = CA.util.adiar(() => {
    if (camadas.length || !sentinela) return;
    sentinela = false; voltando = true;
    clearTimeout(tVoltando); tVoltando = setTimeout(() => { voltando = false; if (camadas.length) garantirEntrada(); }, 500);
    history.back();
  }, 90);
  function camada(fechar) {
    const c = { fechar }; camadas.push(c); garantirEntrada();
    return () => { const i = camadas.indexOf(c); if (i < 0) return; camadas.splice(i, 1); if (!camadas.length) devolverEntrada(); };
  }
  window.addEventListener('popstate', () => {
    if (voltando) { voltando = false; clearTimeout(tVoltando); if (camadas.length) garantirEntrada(); return; }
    sentinela = false;
    const c = camadas.pop();
    if (c) { try { c.fechar(); } catch (e) { console.error('[voltar]', e); } }
    if (camadas.length) garantirEntrada();
  });

  /* ---------- movimento de encaixe ----------
     A largura muda de uma vez e o conteúdo desliza da posição antiga para a nova: só transform. */
  function encaixar(mudar) {
    const alvos = [$('.fio-col', L.fio), $('.cmp-doca', L.rodape), $('.vista-col', L.vista), $('.topo-esq', L.topo)].filter(n => n && n.offsetParent !== null);
    if (CA.amb.calmo || !alvos.length || !Element.prototype.animate) return mudar();
    const centro = n => { const r = n.getBoundingClientRect(); return n.classList.contains('topo-esq') ? r.left : r.left + r.width / 2; };
    const antes = alvos.map(centro); mudar();
    alvos.forEach((n, i) => {
      const d = antes[i] - centro(n);
      if (Math.abs(d) > 1) n.animate([{ transform: `translateX(${d}px)` }, { transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.165,.84,.44,1)' });
    });
  }

  /* ---------- barra lateral ---------- */
  let gavetaAberta = false, soltarGaveta = null, focoAntes = null;
  const naMao = () => CA.amb.aparelho === 'tablet', chaveLat = () => naMao() ? 'lateralTablet' : 'lateralAberta', recolhida = () => !CA.prefs.get(chaveLat());      // no tablet ela começa recolhida e abre por cima

  function marcarLateral() {
    L.app.classList.toggle('lat-recolhida', recolhida());
    L.app.classList.toggle('lat-aberta', gavetaAberta);
    const aberta = CA.amb.celular ? gavetaAberta : !recolhida();
    if (L.btRecolher) {
      const nome = aberta ? T('Recolher barra lateral') : T('Abrir barra lateral');
      L.btRecolher.setAttribute('aria-label', nome); L.btRecolher.dataset.dica = nome; L.btRecolher.setAttribute('aria-expanded', String(aberta));
    }
    L.btMenu?.setAttribute('aria-expanded', String(gavetaAberta));
    // no trilho a lista some por completo, inclusive para o teclado
    if (L.lista) L.lista.inert = !CA.amb.celular && recolhida();
    L.lateral.inert = CA.amb.celular && !gavetaAberta;
    L.principal.inert = CA.amb.celular && gavetaAberta;
  }
  function abrirGaveta(sim) {
    if (sim === gavetaAberta) return;
    gavetaAberta = sim;
    if (sim) { focoAntes = document.activeElement; soltarGaveta = camada(() => { soltarGaveta = null; abrirGaveta(false); }); }
    else if (soltarGaveta) { soltarGaveta(); soltarGaveta = null; }
    marcarLateral(); vibrar(6);
    if (sim) L.btNova?.focus({ preventScroll: true });
    else if (focoAntes && focoAntes !== document.body && focoAntes.id !== 'campo' && focoAntes.isConnected) focoAntes.focus({ preventScroll: true });
    CA.bus.emit('lateral', { aberta: sim });
  }
  function alternarLateral(aberta) {
    if (CA.amb.celular) return abrirGaveta(typeof aberta === 'boolean' ? aberta : !gavetaAberta);
    const nova = typeof aberta === 'boolean' ? aberta : recolhida();
    let feito = false; const muda = () => { if (feito) return; feito = true; CA.prefs.set(chaveLat(), nova); marcarLateral(); };
    try { naMao() ? muda() : encaixar(muda); } catch (e) { console.error('[lateral]', e); muda(); }      // o enfeite pode falhar, o menu não
    CA.bus.emit('lateral', { aberta: nova });
  }
  const fecharGaveta = () => { abrirGaveta(false); if (naMao() && !recolhida()) alternarLateral(false); };
  document.addEventListener('pointerdown', e => { if (naMao() && !recolhida() && L.lateral && !L.lateral.contains(e.target) && !e.target.closest?.('.menu,dialog')) alternarLateral(false); }, true);
  CA.bus.on('aparelho', () => { if (gavetaAberta) abrirGaveta(false); marcarLateral(); desenharItens(); });

  function itemLateral({ nome, icone: ic, atalho, fazer, id, classe = '' }) {
    return el('button.lat-item', { type: 'button', class: classe, dataset: { id: id || '' }, 'aria-label': nome, title: nome, onclick: ev => fazer(ev) },
      CA.icone(ic, 18), el('span.lat-rotulo', nome), atalho && el('kbd.lat-atalho', { 'aria-hidden': 'true' }, atalho));
  }
  function novaConversa(opcoes = {}) {
    const atual = CA.conversas?.atual?.();
    const vazia = atual && !Object.keys(atual.nos || {}).length && !!atual.temporaria === !!opcoes.temporaria && !opcoes.assistente && !opcoes.pasta && !atual.codlyn && !opcoes.codlyn && !atual.buildlyn && !opcoes.buildlyn;
    mostrarConversa(); fecharGaveta();
    if (!vazia) CA.conversas?.nova?.(opcoes);
    CA.sons?.tocar?.('clique');
    CA.compositor?.focar?.();
  }
  function buscar() {
    fecharGaveta();
    const c = CA.comandos.get('buscar') || CA.comandos.get('paleta');
    if (CA.organizacao?.abrirBusca) CA.organizacao.abrirBusca(); else if (c) c.fazer(); else CA.bus.emit('buscar');
  }
  function montarLateral() {
    const mod = CA.amb.mac ? '⌘' : T('Ctrl');
    L.btRecolher = icone('lateral', T('Recolher barra lateral'), () => alternarLateral());
    const marca = el('button.lat-marca', { type: 'button', 'aria-label': T('Murmelyn, início'), onclick: () => novaConversa() });
    let logo = null; try { logo = CA.marca?.logotipo?.(); } catch (e) { console.error(e); }
    logo ? marca.append(logo) : marca.append(el('span.lat-nome', 'Murmelyn'));
    L.btNova = itemLateral({ id: 'nova', nome: T('Nova conversa'), icone: 'conversa-nova', fazer: () => novaConversa() });
    L.itens = el('div.lat-itens');
    L.lista = el('div.lat-lista', { role: 'navigation', 'aria-label': T('Lista de conversas') });
    L.pe = el('div.lat-pe');
    L.painel = el('div.lat-painel',
      el('div.lat-topo', marca, L.btRecolher),
      el('div.lat-acoes', el('div.lat-comeco', L.btNova, itemLateral({ id: 'buscar', nome: T('Buscar'), icone: 'buscar', atalho: mod + ' K', fazer: buscar })), L.itens),
      L.lista, L.pe);
    // recolhida, a faixa inteira abre o menu: não é preciso acertar o ícone
    L.painel.addEventListener('click', e => { if (!CA.amb.celular && recolhida() && !e.target.closest('button,a,input')) alternarLateral(true); });
    L.veu = el('div.lat-veu', { onclick: fecharGaveta });
    L.lateral.append(L.veu, L.painel);
    L.lateral.addEventListener('keydown', e => { if (e.key === 'Escape' && gavetaAberta) { e.stopPropagation(); fecharGaveta(); } });
    desenharItens(); desenharPe(); montarLista(); marcarLateral();
  }
  /* As conversas são o assunto da barra. Na frente ficam só os projetos (e o cofre, quando pede a senha);
     as outras telas abrem no menu "Mais", que flutua no computador e sobe como folha no celular, sem empurrar a lista. */
  const FRENTE = new Set(['cofre', 'projetos', 'codlyn', 'buildlyn']);
  /* no "Mais", cada tela fica junto das que servem para a mesma coisa. Tela nova sem grupo cai no último */
  const GRUPOS = [[T('Seus arquivos'), ['biblioteca', 'planilhas', 'quadros', 'animacoes', 'criacoes', 'imagens']], [T('Rotina'), ['diaadia', 'agenda', 'trabalho', 'mes']], [T('Do seu jeito'), ['assistentes', 'prompts', 'comunidade']], [T('Ferramentas'), ['oficina', 'uso']]];
  function itensDoMais(ir) {
    const l = telasDoMenu().filter(i => !FRENTE.has(i.id)), usados = new Set(), item = i => ({ nome: i.nome, icone: i.icone, marcado: vista?.id === i.id || undefined, fazer: ir(i) }), r = [];
    GRUPOS.forEach(([titulo, ids], n) => { const g = [...ids.map(id => l.find(i => i.id === id)).filter(Boolean), ...(n === GRUPOS.length - 1 ? l.filter(i => !GRUPOS.some(x => x[1].includes(i.id))) : [])].filter(i => !usados.has(i.id) && usados.add(i.id)); if (g.length) r.push({ titulo }, ...g.map(item)); });
    return r;
  }
  function telasDoMenu() { return CA.itensLateral.lista().filter(i => !i.quando || i.quando()); }
  function desenharItens() {
    if (!L.itens) return;
    const l = telasDoMenu(), ir = i => ev => { fecharGaveta(); i.fazer(ev); }, resto = l.filter(i => !FRENTE.has(i.id)), dentro = resto.some(i => i.id === vista?.id);
    const comFoco = L.itens.contains(document.activeElement) && document.activeElement.dataset.id;
    const bt = !resto.length ? null : itemLateral({ id: 'mais', nome: T('Mais'), icone: 'mais-opcoes', classe: 'lat-mais' + (dentro ? ' ativo' : ''), fazer: () => CA.ui.menu(bt, itensDoMais(ir), { titulo: T('Mais'), busca: false, lado: !CA.amb.celular && recolhida() ? 'direita' : 'baixo' }) });
    bt?.setAttribute('aria-haspopup', 'menu');
    L.itens.replaceChildren(...l.filter(i => FRENTE.has(i.id)).map(i => itemLateral({ ...i, classe: vista && vista.id === i.id ? 'ativo' : '', fazer: ir(i) })), ...(bt ? [bt] : []));
    if (comFoco) L.itens.querySelector(`[data-id="${comFoco}"]`)?.focus({ preventScroll: true });
  }
  function desenharPe() {
    if (!L.pe) return;
    const nome = String(CA.prefs.get('nome') || '').trim();
    L.pe.replaceChildren(el('button.lat-conta', { type: 'button', 'aria-haspopup': 'menu', 'aria-label': nome ? T`${nome}, menu e ajustes` : T('Menu e ajustes'), onclick: e => menuConta(e.currentTarget) },
      el('span.lat-avatar', { 'aria-hidden': 'true' }, nome ? [...nome][0].toLocaleUpperCase(CA.idioma.local) : CA.icone('pessoa', 16)),
      el('span.lat-rotulo.lat-quem', nome || T('Ajustes')), CA.icone('ajustes', 16, 'lat-engrenagem')));
  }
  function mudarTema(valor, ancora) {
    const r = ancora?.getBoundingClientRect?.(), fn = () => CA.prefs.set('tema', valor);
    CA.mov?.tema ? CA.mov.tema(fn, r && { x: r.left + r.width / 2, y: r.top + r.height / 2 }) : fn();
  }
  function menuConta(ancora) {
    const tema = CA.prefs.get('tema'), t = (valor, nome, ic) => ({ nome, icone: ic, marcado: tema === valor, fazer: () => mudarTema(valor, ancora) });
    const atalhos = CA.comandos.get('atalhos');
    const itens = [
      { nome: T('Ajustes'), icone: 'ajustes', fazer: () => { fecharGaveta(); abrirAjustes(); } },
      atalhos && { nome: T('Atalhos do teclado'), icone: 'teclado', fazer: () => { fecharGaveta(); atalhos.fazer(); } },
      CA.dados && { nome: T('Baixar tudo'), icone: 'baixar', fazer: () => { fecharGaveta(); CA.dados.abrirCopia(); } },
      CA.dados && { nome: T('Trazer tudo de volta'), icone: 'subir', fazer: () => { fecharGaveta(); CA.dados.abrirArquivo(); } },
      '-', { titulo: T('Tema') }, t('claro', T('Claro'), 'sol'), t('escuro', T('Escuro'), 'lua'), t('auto', T('Igual ao aparelho'), 'tela')
    ].filter(Boolean);
    if (CA.ui?.menu) CA.ui.menu(ancora, itens, { lado: 'cima' }); else abrirAjustes();
  }

  /* Lista simples. js/funcoes/organizacao.js assume o lugar quando existe. */
  let listaAlheia = false;
  function montarLista() {
    if (CA.organizacao?.montarLista) {
      try { L.lista.replaceChildren(); CA.organizacao.montarLista(L.lista); listaAlheia = true; return; } catch (e) { console.error('[lista]', e); }
    }
    desenharLista();
  }
  function grupoDe(c) {
    if (c.fixada) return T('Fixadas');
    const h = new Date(); h.setHours(0, 0, 0, 0); const d = h.getTime() - c.mudada;
    return d <= 0 ? T('Hoje') : d <= 864e5 ? T('Ontem') : d <= 7 * 864e5 ? T('Últimos 7 dias') : d <= 30 * 864e5 ? T('Últimos 30 dias') : T('Mais antigas');
  }
  function desenharLista() {
    if (listaAlheia || !L.lista) return;
    const todas = (CA.conversas?.lista?.() || []).filter(c => !c.arquivada && !c.temporaria && (Object.keys(c.nos || {}).length || c.titulo));
    const ordem = [...todas.filter(c => c.fixada), ...todas.filter(c => !c.fixada)].slice(0, 200), atual = CA.conversas?.atual?.()?.id;
    const topo = L.lista.scrollTop, frag = document.createDocumentFragment(); let grupo = '', ul = null;
    for (const c of ordem) {
      const g = grupoDe(c);
      if (g !== grupo) { grupo = g; ul = el('ul.lat-ul', { 'aria-label': g }); frag.append(el('p.lat-grupo', { 'aria-hidden': 'true' }, g), ul); }
      ul.append(el('li.lat-conv', { class: (c.id === atual ? 'ativa ' : '') + (CA.motor?.gerando?.(c.id) ? 'gerando' : '') },
        el('button.lat-conv-abrir', { type: 'button', 'aria-current': c.id === atual ? 'page' : null, title: c.titulo || T('Sem título'), onclick: () => { fecharGaveta(); mostrarConversa(); CA.conversas.abrir(c.id); } }, c.titulo || T('Sem título')),
        el('button.btn-ic.lat-conv-mais', { type: 'button', 'aria-label': T('Opções de ') + (c.titulo || T('conversa sem título')), 'aria-haspopup': 'menu', onclick: e => menuConversa(e.currentTarget, c) }, CA.icone('mais-opcoes', 16))));
    }
    if (!ordem.length) frag.append(el('p.lat-vazio', T('Suas conversas vão aparecer aqui.')));
    L.lista.replaceChildren(frag); L.lista.scrollTop = topo;
  }
  const listaDepois = CA.util.adiar(desenharLista, 60);

  /* ---------- menu da conversa ---------- */
  function menuConversa(ancora, conv, opcoes) {
    if (!conv) return;
    const itens = CA.acoesConversa.lista().filter(a => !a.quando || a.quando(conv));
    const com = a => ({ nome: typeof a.nome === 'function' ? a.nome(conv) : a.nome, icone: a.icone, perigo: a.perigo, atalho: a.atalho, sub: a.sub, fazer: () => a.fazer(conv) });
    const seguras = itens.filter(a => !a.perigo).map(com), perigosas = itens.filter(a => a.perigo).map(com);
    CA.ui?.menu?.(ancora, perigosas.length && seguras.length ? [...seguras, '-', ...perigosas] : [...seguras, ...perigosas], opcoes);
  }
  async function renomear(conv) {
    const t = await CA.ui?.perguntar?.({ titulo: T('Renomear conversa'), rotulo: T('Nome'), valor: conv.titulo || '', sim: T('Renomear') });
    if (t && t.trim()) await CA.conversas.renomear(conv.id, t.trim());
  }
  async function apagar(conv) {
    const desfazer = await CA.conversas.apagar(conv.id);
    CA.ui?.aviso?.(T('Conversa apagada'), { acao: typeof desfazer === 'function' ? { texto: T('Desfazer'), fazer: desfazer } : undefined, ms: 8000 });
  }
  /* Ações básicas. Se outra função já registrou uma igual (pelo id ou pelo nome), a dela vale. */
  function registrarAcoesBasicas() {
    const ha = new Set(CA.acoesConversa.lista().flatMap(a => [a.id, typeof a.nome === 'string' ? a.nome.split(' ')[0].toLowerCase() : '']));
    const temAlgo = c => Object.keys(c.nos || {}).length > 0;
    [
      { id: 'renomear', nome: T('Renomear'), icone: 'editar', ordem: 10, fazer: renomear },
      { id: 'fixar', nome: c => c.fixada ? T('Desafixar') : T('Fixar'), icone: 'fixar', ordem: 20, quando: c => !c.temporaria, fazer: c => CA.conversas.fixar(c.id, !c.fixada) },
      { id: 'duplicar', nome: T('Duplicar'), icone: 'copiar', ordem: 30, quando: temAlgo, fazer: c => CA.conversas.duplicar(c.id) },
      { id: 'arquivar', nome: T('Arquivar'), icone: 'arquivar', ordem: 80, quando: c => temAlgo(c) && !c.temporaria && !c.arquivada, fazer: c => CA.conversas.arquivar(c.id, true) },
      { id: 'apagar', nome: T('Apagar'), icone: 'lixo', perigo: true, ordem: 900, fazer: apagar }
    ].forEach(a => { if (!ha.has(a.id)) CA.acoesConversa.registrar(a); });
  }

  /* ---------- topo ---------- */
  function montarTopo() {
    L.btMenu = icone('menu', T('Abrir conversas'), () => abrirGaveta(true), 'topo-menu');
    L.btVoltar = icone('voltar', T('Voltar para a conversa'), () => mostrarConversa(), 'topo-voltar'); L.btVoltar.hidden = true;
    L.tituloTexto = el('span.topo-titulo-texto');
    L.btTitulo = el('button.topo-titulo', { type: 'button', 'aria-haspopup': 'menu', onclick: e => menuConversa(e.currentTarget, CA.conversas?.atual?.()) }, L.tituloTexto, CA.icone('seta-baixo', 16));
    L.tituloVista = el('h1.topo-vista', { hidden: true });
    L.temp = el('button.topo-temp', { type: 'button', onclick: alternarTemporaria }, CA.icone('fantasma', 18), el('span', T('Temporária')));
    L.btPalco = icone('palco', T('Abrir painel'), () => palco.alternar()); L.btPalco.hidden = true;
    L.btNovaTopo = icone('conversa-nova', T('Nova conversa'), () => novaConversa(), 'topo-nova');
    L.topo.append(el('div.topo-esq', L.btMenu, L.btVoltar, L.btTitulo, L.tituloVista), el('div.topo-dir', L.temp, L.btPalco, L.btNovaTopo));
  }
  function alternarTemporaria() {
    const c = CA.conversas?.atual?.(); if (!c || Object.keys(c.nos || {}).length) return;
    const ligar = !c.temporaria;
    // a conversa nova nasce com outro id: o que já estava escrito vai junto
    const texto = CA.compositor?.texto?.() || '';
    CA.conversas.nova({ temporaria: ligar });
    if (texto) CA.compositor?.definirTexto?.(texto);
    CA.sons?.tocar?.(ligar ? 'ligar' : 'desligar');
    CA.ui?.aviso?.(ligar ? T('Conversa temporária ligada. Ela some quando você sair.') : T('Conversa temporária desligada'));
    CA.compositor?.focar?.();
  }
  function titulo() {
    if (!L.btTitulo) return;
    const c = CA.conversas?.atual?.(), vazia = !c || !Object.keys(c.nos || {}).length, naVista = !!vista;
    const t = c && !vazia ? (c.titulo || T('Nova conversa')) : '';
    if (L.tituloTexto.textContent !== t) {
      const surgiu = L.tituloTexto.textContent && t; L.tituloTexto.textContent = t;
      if (surgiu && !CA.amb.calmo) L.tituloTexto.animate?.([{ opacity: 0, filter: 'blur(3px)' }, { opacity: 1, filter: 'blur(0)' }], { duration: 260, easing: 'ease-out' });
    }
    L.btTitulo.setAttribute('aria-label', T`${t || T('Conversa')}, opções da conversa`);
    L.btTitulo.hidden = naVista || !t;
    L.tituloVista.hidden = !naVista; L.btVoltar.hidden = !naVista;
    if (naVista) L.tituloVista.textContent = vista.def.nome || '';
    const temp = !!c?.temporaria;
    L.temp.hidden = naVista || (!vazia && !temp);
    L.temp.classList.toggle('ativo', temp); L.temp.disabled = !vazia;
    L.temp.setAttribute('aria-pressed', String(temp));
    L.temp.setAttribute('aria-label', temp ? T('Conversa temporária ligada') : T('Conversa temporária'));
    L.temp.dataset.dica = temp ? T('Não fica salva no histórico') : T('Conversa que não fica salva');
    L.btNovaTopo.hidden = vazia && !naVista;
    document.title = (naVista ? vista.def.nome : t) ? `${naVista ? vista.def.nome : t} | Murmelyn` : 'Murmelyn';
  }

  /* ---------- vistas ---------- */
  let vista = null;   // {id, def, desmontar, soltar}
  function limparVista() {
    if (!vista) return;
    try { typeof vista.desmontar === 'function' && vista.desmontar(); } catch (e) { console.error(e); }
    vista.soltar?.(); vista = null; const velha = L.vista.firstElementChild; CA.gestos?.sairTela?.(velha, L.vista); L.vista.replaceChildren();
  }
  function mostrarVista(id, args) {
    const def = CA.vistas.get(id); if (!def) return false;
    const de = vista?.id; fecharGaveta(); limparVista();
    const col = el('div.vista-col', { class: def.largura === 'cheia' ? 'vista-col--cheia' : '' });
    L.vista.append(col); if (!de) CA.gestos?.sairConversa?.(L.fio, L.rodape); L.vista.hidden = false; L.vista.parentElement.classList.add('com-tela'); L.fio.hidden = true; L.rodape.hidden = true;
    vista = { id, def }; vista.soltar = camada(() => { if (vista) vista.soltar = null; mostrarConversa(); });
    L.vista.scrollTop = 0; L.vista.setAttribute('aria-label', def.nome || id);
    try {
      const r = def.montar(col, args);
      if (typeof r === 'function') vista.desmontar = r; else if (r && typeof r.then === 'function') r.then(f => { if (typeof f === 'function') { if (vista?.def === def) vista.desmontar = f; else f(); } }, e => console.error('[vista ' + id + ']', e));
    } catch (e) { console.error('[vista ' + id + ']', e); col.append(el('p.vista-falha', T('Esta tela não abriu. Recarregue a página e tente de novo.'))); }
    if (/^(projetos|assistentes|prompts|equipe|oficina|imagens|uso)$/.test(id) && !col.querySelector('h1')) (col.querySelector('.of') || col).prepend(el('h1.tv.tv-solto', def.nome));
    CA.gestos?.entrarTela ? CA.gestos.entrarTela(col, de, id) : CA.mov?.entrar?.(col, 'vista');
    const comTitulo = () => { if (vista?.def === def) L.vista.parentElement.classList.toggle('com-titulo', !!L.vista.querySelector('h1.tv')); }; comTitulo(); setTimeout(comTitulo, 250);
    titulo(); desenharItens(); CA.bus.emit('vista', { id });
    return true;
  }
  function mostrarConversa() {
    if (!vista) return;
    limparVista(); L.vista.hidden = true; L.vista.parentElement.classList.remove('com-tela', 'com-titulo'); L.fio.hidden = false; L.rodape.hidden = false; CA.gestos?.voltarConversa?.(L.fio, L.rodape);
    titulo(); desenharItens(); CA.bus.emit('vista', { id: null });
  }

  /* ---------- palco: painel da direita ---------- */
  const P = { atual: null, ultimo: null, soltar: null, desmontar: null, cheio: false };
  const LARG_MIN = 340;
  function larguraPalco(px, guardar) {
    const lat = CA.amb.celular ? 0 : L.lateral.offsetWidth, teto = Math.max(LARG_MIN, window.innerWidth - lat - 380);
    const v = Math.round(CA.util.limitar(px, LARG_MIN, teto));
    L.app.style.setProperty('--palco-l', v + 'px'); L.alca?.setAttribute('aria-valuenow', v); L.alca?.setAttribute('aria-valuemax', teto);
    if (guardar) CA.ls.gravar('palcoL', String(v));
    return v;
  }
  function montarPalco() {
    L.alca = el('div.palco-alca', { role: 'separator', tabindex: 0, 'aria-orientation': 'vertical', 'aria-label': T('Largura do painel'), 'aria-valuemin': LARG_MIN });
    L.palcoTitulo = el('h2.palco-titulo'); L.palcoBarra = el('div.palco-barra'); L.palcoCaixa = el('div.palco-caixa');
    L.btCheio = icone('tela-cheia', T('Aumentar o painel'), () => cheio(!P.cheio), 'palco-cheio-bt');
    L.palco.append(L.alca, el('header.palco-topo', L.palcoTitulo, L.palcoBarra, L.btCheio, icone('fechar', T('Fechar painel'), () => palco.fechar())), L.palcoCaixa);
    L.alca.addEventListener('pointerdown', e => {
      if (e.button) return; e.preventDefault(); L.alca.setPointerCapture?.(e.pointerId); L.app.classList.add('arrastando');
      const x0 = e.clientX, l0 = L.palco.offsetWidth; let l = l0;
      const mover = ev => { l = larguraPalco(l0 + (x0 - ev.clientX) * (CA.idioma.dir === 'rtl' ? -1 : 1)); };
      const fim = () => { L.app.classList.remove('arrastando'); larguraPalco(l, true); L.alca.removeEventListener('pointermove', mover); L.alca.removeEventListener('pointerup', fim); L.alca.removeEventListener('pointercancel', fim); };
      L.alca.addEventListener('pointermove', mover); L.alca.addEventListener('pointerup', fim); L.alca.addEventListener('pointercancel', fim);
    });
    L.alca.addEventListener('dblclick', () => larguraPalco(window.innerWidth * .42, true));
    L.alca.addEventListener('keydown', e => {
      const passo = { ArrowLeft: 32, ArrowRight: -32 }[e.key]; if (!passo) return;
      e.preventDefault(); larguraPalco(L.palco.offsetWidth + passo, true);
    });
    L.palco.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented && P.cheio) { e.stopPropagation(); cheio(false); } });
  }
  function cheio(sim) {
    P.cheio = sim; L.app.classList.toggle('palco-cheio', sim);
    const nome = sim ? T('Diminuir o painel') : T('Aumentar o painel');
    L.btCheio.replaceChildren(CA.icone(sim ? 'sair-tela-cheia' : 'tela-cheia', 20)); L.btCheio.setAttribute('aria-label', nome); L.btCheio.dataset.dica = nome;
  }
  function limparPalco() { try { P.desmontar?.(); } catch (e) { console.error(e); } P.desmontar = null; L.palcoCaixa.replaceChildren(); L.palcoBarra.replaceChildren(); }
  const palco = {
    abrir(def) {
      if (!def) return;
      const estava = !!P.atual, focoVem = document.activeElement;
      limparPalco(); P.atual = P.ultimo = def; if (!estava) P.foco = focoVem;
      L.palcoTitulo.textContent = def.titulo || T('Prévia');
      const mudar = () => { L.palco.hidden = false; L.app.classList.add('com-palco'); larguraPalco(+CA.ls.ler('palcoL') || window.innerWidth * .42); };
      if (!estava) {
        palcoCobre() ? mudar() : encaixar(mudar);
        if (!CA.amb.calmo) L.palco.animate?.(palcoCobre() ? [{ transform: 'translateY(100%)' }, { transform: 'none' }] : [{ transform: 'translateX(32px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 360, easing: 'cubic-bezier(.165,.84,.44,1)' });
        P.soltar = camada(() => { P.soltar = null; palco.fechar(); });
        CA.sons?.tocar?.('abrir');
      }
      try { const r = def.montar?.(L.palcoCaixa, L.palcoBarra); if (typeof r === 'function') P.desmontar = r; } catch (e) { console.error('[palco]', e); L.palcoCaixa.append(el('p.vista-falha', T('Não deu para mostrar esta prévia.'))); }
      L.btPalco.hidden = false; marcarBtPalco(); CA.bus.emit('palco', { id: def.id });
    },
    fechar() {
      if (!P.atual) return;
      const def = P.atual; P.atual = null; P.soltar?.(); P.soltar = null;
      const sumir = () => encaixar(() => { L.palco.hidden = true; L.app.classList.remove('com-palco'); cheio(false); });
      if (palcoCobre() && !CA.amb.calmo && L.palco.animate) {
        const a = L.palco.animate([{ transform: 'none' }, { transform: 'translateY(100%)' }], { duration: 220, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' });
        const fim = () => { if (!P.atual) sumir(); a.cancel(); }; a.finished.then(fim, fim);
      } else sumir();
      limparPalco(); try { def.aoFechar?.(); } catch (e) { console.error(e); }
      marcarBtPalco(); CA.sons?.tocar?.('fechar'); CA.bus.emit('palco', { id: null });
      if (P.foco?.isConnected && !CA.amb.toque) P.foco.focus({ preventScroll: true });
    },
    alternar() { P.atual ? palco.fechar() : P.ultimo && palco.abrir(P.ultimo); },
    aberto: () => P.atual ? P.atual.id || true : null,
    titulo(t) { if (P.atual) { P.atual.titulo = t; L.palcoTitulo.textContent = t; } }
  };
  function marcarBtPalco() {
    const nome = P.atual ? T('Fechar painel') : T('Abrir painel'); L.btPalco.setAttribute('aria-pressed', String(!!P.atual));
    L.btPalco.setAttribute('aria-label', nome); L.btPalco.dataset.dica = nome;
  }

  /* ---------- ajustes ---------- */
  let aj = null;   // {dlg, soltar, desmontar, secao}
  function fecharAjustes() { aj?.dlg.fechar(); }
  function abrirAjustes(secaoId) {
    const secoes = CA.ajustes.lista().filter(s => !s.quando || s.quando()); if (!secoes.length || !CA.ui?.dialogo) return;
    if (aj) { if (secaoId) aj.ir(secaoId); return; }
    fecharGaveta();
    const nav = el('nav.aj-nav', { 'aria-label': T('Seções dos ajustes') }), corpo = el('div.aj-corpo', { tabindex: -1 }), caixa = el('div.aj', nav, corpo);
    const nomeDlg = t => estado.dlg?.titulo?.(t);
    const estado = aj = { secao: null, desmontar: null, soltarNivel: null };
    const limpar = () => { try { typeof estado.desmontar === 'function' && estado.desmontar(); } catch (e) { console.error(e); } estado.desmontar = null; };
    const lista = () => { limpar(); estado.soltarNivel?.(); estado.soltarNivel = null; const s = estado.secao; estado.secao = null; caixa.dataset.nivel = 'lista'; nomeDlg(T('Ajustes')); $(`[data-secao="${CSS.escape(s || '')}"]`, nav)?.focus(); };
    const ir = id => {
      const s = secoes.find(x => x.id === id) || secoes[0]; if (estado.secao === s.id) return;
      limpar(); estado.secao = s.id; caixa.dataset.nivel = 'secao';
      $$('.aj-item', nav).forEach(b => { const ativa = b.dataset.secao === s.id; b.classList.toggle('ativo', ativa); ativa ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
      if (CA.amb.celular) nomeDlg(s.nome);
      const dentro = el('div.aj-conteudo');
      corpo.replaceChildren(el('header.aj-cab', el('button.btn.btn--quieto.btn--p.com-ic.aj-voltar', { type: 'button', onclick: lista }, CA.icone('voltar', 16), el('span', T('Todos os ajustes'))), el('h3.aj-titulo', s.nome)), s.descricao ? el('p.aj-desc', s.descricao) : '', dentro);
      corpo.scrollTop = 0;
      try { estado.desmontar = s.montar(dentro); } catch (e) { console.error('[ajustes ' + s.id + ']', e); dentro.append(el('p.vista-falha', T('Esta parte não abriu. Recarregue a página e tente de novo.'))); }
      if (CA.amb.celular) { if (!estado.soltarNivel) estado.soltarNivel = camada(() => { estado.soltarNivel = null; lista(); }); corpo.focus({ preventScroll: true }); }
      if (!CA.amb.calmo) dentro.animate?.([{ opacity: 0, transform: CA.amb.celular ? 'translateX(20px)' : 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.165,.84,.44,1)' });
    };
    estado.ir = ir;
    for (const s of secoes) nav.append(el('button.aj-item', { type: 'button', dataset: { secao: s.id }, onclick: () => ir(s.id) }, CA.icone(s.icone || 'ajustes', 18), el('span', s.nome), CA.icone('seta-direita', 16, 'aj-seta')));
    caixa.dataset.nivel = 'lista';
    estado.dlg = CA.ui.dialogo({ titulo: T('Ajustes'), corpo: caixa, largura: 900, classe: 'aj-dialogo', aoFechar: () => {
      limpar(); estado.soltarNivel?.(); aj = null; CA.bus.emit('ajustes', { aberto: false });
    } });
    if (!CA.amb.celular || secaoId) ir(secaoId || secoes[0].id);
    CA.bus.emit('ajustes', { aberto: true });
  }

  function montarAparencia(caixa) {
    const ui = CA.ui, ler = k => CA.prefs.get(k), por = k => v => CA.prefs.set(k, v);
    const escolha = (nome, k, opcoes, descricao) => ui.ajuste({ nome, descricao, controle: ui.escolha({ rotulo: nome, rotuloOculto: true, opcoes, valor: ler(k), aoMudar: por(k) }) });
    const cores = el('div.aj-cores', { role: 'radiogroup', 'aria-label': T('Cor de destaque') }), nomes = { mata: T('Verde-mata'), barro: T('Barro'), erva: T('Erva'), vinho: T('Vinho'), mar: T('Mar') };
    // cada amostra é uma ilha com o próprio destaque: a cor vem de tokens.css
    const pintar = () => cores.replaceChildren(...Object.entries(nomes).map(([id, nome]) => {
      const e = id === ler('destaque');
      return el('button.aj-cor', { type: 'button', role: 'radio', 'aria-checked': String(e), tabindex: e ? 0 : -1, dataset: { cor: id }, onclick: () => escolher(id) },
        el('span.aj-cor-amostra', { dataset: { tema: raiz.dataset.tema, destaque: id } }, e && CA.icone('certo', 16)), el('span', nome));
    }));
    const escolher = id => { const foco = cores.contains(document.activeElement); CA.prefs.set('destaque', id); pintar(); if (foco) $(`[data-cor=${id}]`, cores)?.focus(); };
    cores.addEventListener('keydown', e => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
      e.preventDefault(); const ids = Object.keys(nomes); escolher(ids[(ids.indexOf(ler('destaque')) + d + ids.length) % ids.length]);
    });
    pintar(); const solto = CA.bus.on('pref:tema', () => pintar());
    const pct = v => v + '%', provar = CA.util.adiar(() => CA.sons?.tocar?.('chegou'), 220);
    const volume = ui.ajuste({ nome: T('Volume dos sons'), controle: ui.deslizante({ rotulo: T('Volume dos sons'), rotuloOculto: true, min: 0, max: 100, passo: 5, formato: pct, valor: ler('volumeSons'), aoMudar: v => { CA.prefs.set('volumeSons', v); provar(); } }) });
    volume.hidden = !ler('sons');
    const amostra = el('div.aj-amostra.prosa', { 'aria-hidden': 'true' }, el('p', T('As respostas aparecem assim. Escolha a letra e o tamanho que cansam menos a sua vista.')));
    caixa.append(
      ui.grupo({ titulo: T('Cores'), filhos: [
        escolha(T('Tema'), 'tema', [{ valor: 'auto', nome: T('Aparelho'), icone: 'tela' }, { valor: 'claro', nome: T('Claro'), icone: 'sol' }, { valor: 'escuro', nome: T('Escuro'), icone: 'lua' }]),
        ui.ajuste({ nome: T('Cor de destaque'), controle: cores }) ] }),
      ui.grupo({ titulo: T('Leitura'), filhos: [amostra,
        escolha(T('Letra das respostas'), 'fonteChat', [{ valor: 'serifada', nome: T('Serifada') }, { valor: 'simples', nome: T('Simples') }, { valor: 'acessivel', nome: T('Espaçada') }]),
        ui.ajuste({ nome: T('Tamanho da letra'), controle: ui.deslizante({ rotulo: T('Tamanho da letra'), rotuloOculto: true, min: 85, max: 160, passo: 5, formato: pct, padrao: 100, valor: ler('tamanhoFonte'), aoMudar: por('tamanhoFonte') }) }),
        escolha(T('Espaço na tela'), 'densidade', [{ valor: 'normal', nome: T('Normal') }, { valor: 'compacta', nome: T('Compacto') }]) ] }),
      ui.grupo({ titulo: T('Movimento e som'), filhos: [
        escolha(T('Animações'), 'movimento', [{ valor: 'auto', nome: T('Aparelho') }, { valor: 'completo', nome: T('Completas') }, { valor: 'pouco', nome: T('Poucas') }]),
        ui.interruptor({ rotulo: T('Sons'), descricao: T('Só na voz, em erros e quando uma resposta demorada chega'), valor: ler('sons'), aoMudar: v => { CA.prefs.set('sons', v); volume.hidden = !v; if (v) CA.sons?.tocar?.('ligar'); } }), volume,
        'vibrate' in navigator && CA.amb.toque && ui.interruptor({ rotulo: T('Vibrar'), descricao: T('Um toque leve ao enviar e ao abrir menus'), valor: ler('vibrar'), aoMudar: v => { CA.prefs.set('vibrar', v); vibrar(12); } }) ].filter(Boolean) }));
    return () => { solto(); provar.cancelar(); };
  }
  function montarConversaAjustes(caixa) {
    const ui = CA.ui, ler = k => CA.prefs.get(k), gravar = CA.util.adiar(v => CA.prefs.set('nome', v.trim().slice(0, 40)), 300);
    caixa.append(ui.grupo({ filhos: [
      ui.ajuste({ nome: T('Como você quer ser chamado'), descricao: T('Aparece na saudação e na barra lateral.'), controle: ui.campo({ rotulo: T('Seu nome'), rotuloOculto: true, lugar: T('Seu nome'), max: 40, valor: ler('nome'), aoMudar: v => gravar(v) }) }),
      ui.interruptor({ rotulo: T('Enter envia a mensagem'), descricao: CA.amb.toque ? T('Vale para teclado de computador. No celular, Enter pula linha.') : T('Desligado, Enter pula linha e ') + (CA.amb.mac ? '⌘' : T('Ctrl')) + ' Enter envia.', valor: ler('enviarEnter'), aoMudar: v => CA.prefs.set('enviarEnter', v) }),
      ui.interruptor({ rotulo: T('Mostrar o custo das respostas'), descricao: T('Estimativa em dólar pelo preço divulgado do modelo'), valor: ler('mostrarCusto'), aoMudar: v => CA.prefs.set('mostrarCusto', v) }),
      ui.interruptor({ rotulo: T('Continuar a resposta com o app fechado'), descricao: CA.correio?.temVia?.() ? T('Se você fechar no meio, ela continua chegando por alguns minutos e aparece pronta quando você abrir.') : T('Neste jeito de abrir o app, vale para a OpenAI, que guarda a resposta até o app buscar e mandar apagar. Publicado em https, vale para qualquer IA.'), valor: ler('seguirFechado'), aoMudar: v => CA.prefs.set('seguirFechado', v) }),
      ui.interruptor({ rotulo: T('Continuar sozinho ao abrir'), descricao: T('Desligado, o que parou quando você saiu fica em pausa e espera você pedir para continuar. Ligado, o app pede à IA o que faltou, e isso gasta.'), valor: ler('terminarAoAbrir'), aoMudar: v => CA.prefs.set('terminarAoAbrir', v) }),
      ui.ajuste({ nome: T('Arquivar conversas paradas'), descricao: T('Saem da lista e continuam em Arquivadas. As fixadas ficam.'), controle: ui.selecao({ rotulo: T('Arquivar conversas paradas'), rotuloOculto: true, opcoes: [[0, T('Nunca')], [30, T('Depois de 30 dias')], [90, T('Depois de 90 dias')], [180, T('Depois de 6 meses')]].map(([valor, nome]) => ({ valor, nome })), valor: +ler('arquivarDias') || 0, aoMudar: v => { CA.prefs.set('arquivarDias', v); const n = CA.arquivarParadas?.() || 0; if (n) ui.aviso(T`${n} conversas paradas foram para as arquivadas`); } }) }) ] }));
  }
  CA.ajustes.registrar({ id: 'aparencia', nome: T('Aparência'), icone: 'paleta', ordem: 20, montar: montarAparencia });
  CA.ajustes.registrar({ id: 'conversa', nome: T('Conversa'), icone: 'conversa', ordem: 30, montar: montarConversaAjustes });

  /* ---------- gesto de puxar a gaveta ---------- */
  function ligarGesto() {
    let g = null;
    const rolaDeLado = n => { for (; n && n !== L.app; n = n.parentElement) { if (n.scrollWidth > n.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return true; } return false; };
    L.app.addEventListener('touchstart', e => {
      g = null; if (!CA.amb.celular || CA.idioma.dir === 'rtl' || e.touches.length !== 1 || L.palco.contains(e.target)) return;
      const t = e.touches[0];
      if (!gavetaAberta && (t.clientX > window.innerWidth * .4 || e.target.closest('textarea,input,[role=slider],canvas') || rolaDeLado(e.target))) return;
      g = { x: t.clientX, y: t.clientY, t: performance.now(), l: L.painel.offsetWidth, dx: 0, puxando: false };
    }, { passive: true });
    L.app.addEventListener('touchmove', e => {
      if (!g) return; const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
      if (!g.puxando) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { g = null; return; }
        if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
        if (gavetaAberta ? dx > 0 : dx < 0) { g = null; return; }
        if (!gavetaAberta && String(window.getSelection?.() || '')) { g = null; return; }
        g.puxando = true; g.x0 = t.clientX; L.app.classList.add('puxando');
      }
      g.v = (t.clientX - (g.ux ?? t.clientX)) / Math.max(1, e.timeStamp - (g.ut ?? e.timeStamp)); g.ux = t.clientX; g.ut = e.timeStamp;
      g.dx = CA.util.limitar((gavetaAberta ? 0 : -g.l) + t.clientX - g.x0, -g.l, 0);
      L.painel.style.transform = `translateX(${g.dx}px)`; L.veu.style.opacity = 1 + g.dx / g.l;
    }, { passive: true });
    const fim = () => {
      if (!g) return; const era = g; g = null; if (!era.puxando) return;
      const abrir = Math.abs(era.v || 0) > .35 ? era.v > 0 : era.dx > -era.l / 2;
      L.app.classList.remove('puxando'); void L.painel.offsetWidth; L.painel.style.transform = ''; L.veu.style.opacity = '';
      abrirGaveta(abrir);
    };
    L.app.addEventListener('touchend', fim, { passive: true }); L.app.addEventListener('touchcancel', fim, { passive: true });
  }

  /* ---------- teclado do celular ---------- */
  function ligarTeclado() {
    const vv = window.visualViewport; if (!vv) return;
    let maior = 0, largura = 0;
    const medir = () => {
      // 0 no Android com interactive-widget; no iOS é a altura do teclado
      const kb = vv.scale > 1.05 ? 0 : Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      raiz.style.setProperty('--kb', (kb > 80 ? Math.round(kb) : 0) + 'px');
      /* no Android a própria janela encolhe: teclado é campo em foco com a tela bem mais baixa do que a maior altura vista nesta largura */
      if (largura !== window.innerWidth) { largura = window.innerWidth; maior = 0; } maior = Math.max(maior, vv.height); raiz.classList.toggle('teclado', CA.amb.toque && vv.scale < 1.05 && (kb > 80 || vv.height < maior * .76));
      if (kb > 80 && window.scrollY) window.scrollTo(0, 0);
    };
    vv.addEventListener('resize', medir); vv.addEventListener('scroll', medir); medir();
  }

  /* No toque, voltar fecha a folha ou o diálogo aberto, como nos aplicativos. */
  function voltarFechaDialogo() {
    const abrir = CA.ui?.dialogo; if (!abrir) return;
    CA.ui.dialogo = op => {
      if (!(CA.amb.toque || CA.amb.celular) || op?.fechavel === false) return abrir(op);
      let solta = null; const d = abrir({ ...op, aoFechar: v => { solta?.(); solta = null; op?.aoFechar?.(v); } });
      if (d.el?.open !== false) solta = camada(() => { solta = null; d.fechar(); });
      return d;
    };
  }

  /* A tela de voz é de outro arquivo: basta notar quando aparece para o voltar encerrar a conversa por voz. */
  function vigiarVoz() {
    const voz = $('#voz'); if (!voz || !window.MutationObserver) return; let soltar = null;
    new MutationObserver(() => {
      if (!voz.hidden && !soltar) soltar = camada(() => { soltar = null; CA.voz?.conversa?.encerrar?.(); });
      else if (voz.hidden && soltar) { soltar(); soltar = null; }
    }).observe(voz, { attributes: true, attributeFilter: ['hidden'] });
  }

  CA.casca = { mostrarVista, mostrarConversa, vistaAtual: () => vista?.id || null, alternarLateral, fecharGaveta, palco, abrirAjustes, fecharAjustes, titulo, menuConversa, novaConversa, camada, vibrar };

  CA.aoIniciar(function casca() {
    Object.assign(L, { app: $('#app'), lateral: $('#lateral'), principal: $('#principal'), topo: $('#topo'), fio: $('#fio'), vista: $('#vista'), rodape: $('#rodape'), palco: $('#palco') });
    if (history.state?.murmelyn) { sentinela = true; devolverEntrada(); }   // sobrou de antes de recarregar
    montarTopo(); montarPalco(); montarLateral(); ligarGesto(); ligarTeclado(); vigiarVoz(); voltarFechaDialogo(); titulo();
    let eraCelular = CA.amb.celular;
    window.addEventListener('resize', CA.util.adiar(() => {
      if (eraCelular !== CA.amb.celular) { eraCelular = CA.amb.celular; if (!eraCelular) abrirGaveta(false); marcarLateral(); }
      if (P.atual) larguraPalco(+CA.ls.ler('palcoL') || window.innerWidth * .42);
    }, 120));
    CA.bus.on('registro:itensLateral', desenharItens);
    CA.bus.on('pref:nome', desenharPe);
    CA.bus.on('conversas', () => { listaDepois(); titulo(); });
    CA.bus.on('conversa:abriu', () => { mostrarConversa(); listaDepois(); titulo(); });
    CA.bus.on('conversa:mudou', () => titulo());
    CA.bus.on('resposta:inicio', listaDepois); CA.bus.on('resposta:fim', listaDepois);
  }, 20);
  CA.aoIniciar(function cascaFim() { registrarAcoesBasicas(); if (!listaAlheia) montarLista(); titulo(); }, 900);
})(window.CA);
