/* Murmelyn: a IA de cada estúdio (CA.iaDe). Modelo, raciocínio, criatividade e busca, escolhidos antes de criar e lembrados por estúdio.
   CA.iaDe.de(id) -> { provId, modelo, info, nivel, temperatura, busca, propria }     sem escolha própria, vale o modelo da conversa
   CA.iaDe.params(id, {maxTokens, busca}) -> params do motor     CA.iaDe.botoes(id) -> { n, fim() }     CA.iaDe.botao(id) -> { n, fim() }, para a barra do editor
   CA.iaDe.menuNivel(ancora, info, atual, escolher)              o mesmo menu que o Codlyn e o Buildlyn usam no campo da conversa */
'use strict';
(function (CA) {
  const el = CA.util.el, P = () => CA.provedores, CHAVE = 'estudiosIA', nomes = () => P()?.nomesNivel || {};
  const VAZIA = { m: null, raciocinio: 'auto', temperatura: null, busca: false };
  const todas = () => CA.prefs.get(CHAVE, {}) || {}, ler = id => ({ ...VAZIA, ...(todas()[id] || {}) });
  function gravar(id, mais) { const t = { ...todas() }, v = { ...ler(id), ...mais }; if (JSON.stringify(v) === JSON.stringify(VAZIA)) delete t[id]; else t[id] = v; CA.prefs.set(CHAVE, t); }
  const conectado = p => (P()?.conectados() || []).some(x => x.id === p);
  const niveisDe = info => info?.niveis?.length ? ['auto', ...info.niveis] : [];
  /* na OpenAI, modelo que raciocina só aceita temperatura com o raciocínio desligado */
  const semCriatividade = (provId, info, nivel) => info?.temperatura === false || P()?.get(provId)?.familia === 'openai' && niveisDe(info).length > 0 && nivel !== 'none';

  function de(id) {
    const c = ler(id), propria = !!(c.m?.provId && c.m.modelo && conectado(c.m.provId)), m = propria ? { ...c.m, info: P().modeloInfo(c.m.provId, c.m.modelo) } : CA.motor.modelo(), info = m.info || null;
    const nivel = P()?.uteis?.nivelPara?.(info, c.raciocinio) || 'auto';
    return { provId: m.provId, modelo: m.modelo, info, propria, nivel, temperatura: semCriatividade(m.provId, info, nivel) ? null : c.temperatura, busca: !!(c.busca && info?.busca) };
  }
  /* Nestes provedores o raciocínio gasta do mesmo limite da resposta: pensar mais sem folga cortaria a peça no meio. Os outros já somam a folga sozinhos. */
  const FOLGA = { minimal: 1024, low: 4096, medium: 16000, high: 32000, xhigh: 48000, max: 64000 };
  function params(id, { maxTokens, busca } = {}) {
    const x = de(id), teto = x.info?.saidaMax, folga = P()?.get(x.provId)?.familia === 'compativel' && teto ? FOLGA[x.nivel] || 0 : 0;
    return { maxTokens: folga ? Math.max(maxTokens, Math.min(teto, maxTokens + folga)) : maxTokens, busca: !!busca || x.busca, raciocinio: x.nivel, temperatura: x.temperatura };
  }

  const nomeDe = x => x.modelo ? x.info?.nome || x.modelo : T('Escolher modelo'), nomeNivel = n => nomes()[n] || n;
  function trocarModelo(id, ancora) {
    const x = de(id), conversa = CA.motor.modelo();
    CA.comecar.abrirModelos(ancora, { titulo: T`Modelo do ${CA.estudios.get(id)?.nome || id}`, marcado: x, serve: i => i.tipo === 'chat', aoEscolher: (provId, modelo) => gravar(id, { m: { provId, modelo } }), nenhum: { nome: T`Usar o da conversa (${nomeDe(conversa)})`, marcado: !x.propria, fazer: () => gravar(id, { m: null }) } });
  }
  function menuNivel(ancora, info, atual, escolher) {
    CA.ui.menu(ancora, niveisDe(info).map(n => ({ nome: nomeNivel(n), marcado: n === atual, fazer: () => escolher(n) })), { rotulo: T('Raciocínio'), titulo: T('Raciocínio'), alinhar: 'fim' });
  }

  function abrir(id, ancora) {
    const u = CA.ui, corpo = el('div.std-ajustes'); let api = null, solta = null;
    const pintar = () => {
      const x = de(id), c = ler(id), ns = niveisDe(x.info), l = [];
      l.push(el('div.campo', el('span.rotulo', T('Modelo')), el('button.selecao', { type: 'button', 'aria-haspopup': 'dialog', 'aria-label': T`Modelo: ${nomeDe(x)}. Trocar`, onclick: () => { const alvo = ancora.isConnected ? ancora : null; api?.fechar(true); setTimeout(() => trocarModelo(id, alvo), 0); } }, el('span.selecao-nome', nomeDe(x)), CA.icone('seta-baixo', 16)), x.propria || !x.modelo ? null : el('p.campo-dica', T('É o mesmo da conversa.'))));
      if (ns.length) l.push(u.deslizante({ rotulo: T('Raciocínio'), min: 0, max: ns.length - 1, valor: Math.max(0, ns.indexOf(x.nivel)), formato: i => nomeNivel(ns[i]), dica: T('Mais alto demora e custa mais, e acerta mais em problema difícil.'), aoMudar: i => { gravar(id, { raciocinio: ns[i] }); travar(); } }));
      else if (x.modelo) l.push(el('div.campo', el('span.rotulo', T('Raciocínio')), el('p.campo-dica', T('Este modelo não deixa mudar.'))));
      const cria = x.info?.temperatura === false ? null : u.deslizante({ rotulo: T('Criatividade'), min: -1, max: 15, padrao: -1, valor: c.temperatura == null ? -1 : Math.round(c.temperatura * 10), formato: v => v < 0 ? T('Padrão do modelo') : CA.util.num(v / 10, 1), pontas: [T('Previsível'), T('Solta')], dica: ' ', aoMudar: v => gravar(id, { temperatura: v < 0 ? null : v / 10 }) });
      const travar = () => { if (!cria) return; const t = semCriatividade(x.provId, x.info, de(id).nivel), d = cria.querySelector('.campo-dica'); cria.desligar(t); d.hidden = !t; d.textContent = t ? T`Neste modelo, só muda com o raciocínio em "${nomes().none || T('Sem raciocínio')}".` : ''; };
      if (cria) { l.push(cria); travar(); }
      l.push(u.interruptor({ rotulo: T('Buscar na web'), descricao: x.info?.busca ? '' : T('Este modelo não pesquisa por aqui.'), valor: x.busca, desligado: !x.info?.busca, aoMudar: v => gravar(id, { busca: v }) }));
      l.push(el('div.std-ajustes-pe', u.botao({ texto: T('Voltar ao padrão'), tipo: 'quieto', tam: 'p', fazer: () => { gravar(id, VAZIA); pintar(); } }), u.botao({ texto: T('Usar em todos os estúdios'), tam: 'p', fazer: () => { const v = ler(id), t = {}; if (JSON.stringify(v) !== JSON.stringify(VAZIA)) for (const d of CA.estudios.lista()) t[d.id] = { ...v }; CA.prefs.set(CHAVE, t); u.aviso(T('Todos os estúdios usam estes ajustes agora.'), { tipo: 'ok' }); } })));
      corpo.replaceChildren(...l);
    };
    pintar(); const titulo = T`IA do ${CA.estudios.get(id)?.nome || id}`; api = CA.ui.popover(ancora, corpo, { titulo, rotulo: titulo, largura: 360, classe: 'std-ajustes-caixa' }); return api;
  }

  /* o rótulo acompanha troca de modelo, de chave e de preço da lista, venha de onde vier */
  function vigiar(pintar) { const s = ['modelo', 'chaves', 'provedores', 'modelos', 'conversa:mudou', 'pref:' + CHAVE].map(e => CA.bus.on(e, pintar)); pintar(); return () => s.forEach(f => f?.()); }
  function botoes(id) {
    const nome = el('span.corta'), nivel = el('span.corta');
    const bM = el('button.std-ia-b', { type: 'button', 'aria-haspopup': 'dialog', onclick: () => trocarModelo(id, bM) }, CA.icone('assistente', 17), nome, CA.icone('seta-baixo', 15));
    const bA = el('button.std-ia-b', { type: 'button', 'aria-haspopup': 'dialog', onclick: () => abrir(id, bA) }, CA.icone('ajustes', 17), nivel);
    const fim = vigiar(() => { const x = de(id), ns = niveisDe(x.info); nome.textContent = nomeDe(x); bM.setAttribute('aria-label', x.modelo ? T`Modelo: ${nomeDe(x)}. Trocar` : T('Escolher modelo')); bM.classList.toggle('falta', !x.modelo); const n = ns.length ? T`Raciocínio: ${nomeNivel(x.nivel)}` : T('Ajustes'); nivel.textContent = n; nivel.dataset.curto = ns.length ? nomeNivel(x.nivel) : n; bA.setAttribute('aria-label', n); bA.hidden = !x.modelo; });
    return { n: el('div.std-ia', { role: 'group', 'aria-label': T('IA que vai criar') }, bM, bA), fim };
  }
  function botao(id) {
    const nome = el('span.corta'), b = el('button.std-ia-b.std-ia-ed', { type: 'button', 'aria-haspopup': 'dialog', onclick: () => de(id).modelo ? abrir(id, b) : trocarModelo(id, b) }, CA.icone('ajustes', 17), nome);
    const fim = vigiar(() => { const x = de(id), ns = niveisDe(x.info), t = nomeDe(x) + (ns.length && x.nivel !== 'auto' ? ', ' + nomeNivel(x.nivel) : ''); nome.textContent = t; b.dataset.dica = T('Modelo e ajustes da IA'); b.setAttribute('aria-label', T('Modelo e ajustes da IA') + ': ' + t); });
    return { n: b, fim };
  }
  CA.iaDe = { de, params, botoes, botao, abrir, menuNivel, niveisDe, nomeNivel };
})(window.CA);
