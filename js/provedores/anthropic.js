/* Murmelyn: família Anthropic (Messages API), chamada direto do navegador com a chave da pessoa.
   O cabeçalho anthropic-dangerous-direct-browser-access é o que libera o CORS: sem ele o navegador nem mostra o erro. */
(function (CA) {
  'use strict';
  const P = CA.provedores, X = P.uteis, N = P.nativo;
  const TODOS = ['low', 'medium', 'high', 'xhigh', 'max'], SEM = 'none';
  const VOLTA = 'server-side-fallback-2026-07-01';

  /* Como cada modelo trata o raciocínio:
     sempre     não dá para desligar, só baixar o esforço
     entre      desliga com between_tools (só o Sonnet 5.5)
     desliga    ligado de fábrica, aceita disabled
     liga       desligado de fábrica, liga com adaptive
     orcamento  geração antiga, com número de tokens e sem effort
     `volta`: aceita que outro Claude assuma quando o filtro de segurança recusa. preco: entrada, saída e leitura de cache. */
  const p = (entrada, saida, cache, mais) => Object.assign({ entrada, saida, cache }, mais);
  const REGRAS = [
    [/^claude-(fable|mythos)-5-2/, { modo: 'sempre', volta: true, preco: p(8, 40, .2), resumo: T('O topo da linha, para trabalho pesado.') }],
    [/^claude-(fable|mythos)-5-1/, { modo: 'sempre', volta: true, preco: p(10, 50, .25), resumo: T('O topo da linha anterior.') }],
    [/^claude-(fable|mythos)-5/, { modo: 'sempre', preco: p(10, 50, 1) }],
    [/^claude-opus-5-[56]/, { modo: 'sempre', volta: true, preco: p(4, 20, .2) }],
    [/^claude-sonnet-5-6/, { modo: 'sempre', volta: true, preco: p(2, 10, .1) }],
    [/^claude-sonnet-5-5/, { modo: 'entre', volta: true, preco: p(2, 10, .1), resumo: T('A versão anterior do Sonnet.') }],
    [/^claude-opus-5$/, { modo: 'desliga', volta: true, preco: p(5, 25, .5), resumo: T('Geração anterior do Opus.') }],
    [/^claude-sonnet-5$/, { modo: 'desliga', preco: p(2, 10, .2), resumo: T('Geração anterior do Sonnet.') }],
    [/^claude-haiku-5-5/, { modo: 'desliga', preco: p(.1, .5, .01, { longo: { acima: 100000, entrada: .5, saida: 2.5, cache: .05 } }) }],
    [/^claude-opus-4-[78]/, { modo: 'liga', preco: p(5, 25, .5) }],
    [/^claude-opus-4-6/, { modo: 'liga', niveis: ['low', 'medium', 'high', 'max'], preco: p(5, 25, .5) }],
    [/^claude-sonnet-4-6/, { modo: 'liga', niveis: ['low', 'medium', 'high', 'max'], preco: p(3, 15, .3) }],
    [/^claude-haiku-4-5/, { modo: 'orcamento', niveis: ['low', 'medium', 'high'], preco: p(1, 5, .1), saidaMax: 64000 }],
    [/^claude-(opus|sonnet)-4/, { modo: 'orcamento', niveis: ['low', 'medium', 'high'], saidaMax: 64000 }]
  ];
  /* Modelo que ainda não existia: trata como os novos, que recusam desligar e aceitam os três níveis comuns */
  const regra = id => { const s = String(id).replace(/-\d{8}$/, ''), a = REGRAS.find(([re]) => re.test(s)); return a ? a[1] : { modo: 'sempre', niveis: ['low', 'medium', 'high'] }; };
  const niveisDe = r => [...(r.modo === 'sempre' ? [] : [SEM]), ...(r.niveis || TODOS)];
  const ORCAMENTO = { low: 2048, medium: 8192, high: 24000 };

  const endereco = c => c.prov.base.replace(/\/v1$/, '') + '/v1';
  const cabecalhos = c => Object.assign({ 'x-api-key': c.chave, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' }, X.cabecalhosExtras(c.prov));
  function explicar(e, c) {
    if (e && /workspace[-_ ]id/i.test(e.detalhe || '') && e.status < 500) return N.erro(c, 'chave', T('Esta chave vale para a organização inteira e pede um workspace. Crie uma chave dentro de um workspace da Anthropic.'), e.detalhe);
    return e;
  }

  async function modelos(c) {
    const r = []; let depois = '';
    for (let i = 0; i < 10; i++) {
      let j; try { j = await (await X.pedir(endereco(c) + '/models?limit=100' + (depois ? '&after_id=' + encodeURIComponent(depois) : ''), { provId: c.provId, cabecalhos: cabecalhos(c), sinal: c.sinal })).json(); } catch (e) { throw explicar(e, c); }
      r.push(...(j.data || [])); if (!j.has_more || !j.last_id) break; depois = j.last_id;
    }
    return r.filter(m => /^claude-/.test(m.id)).map(m => {
      const g = regra(m.id), k = m.capabilities || {}, tem = (o, alt) => o && typeof o.supported === 'boolean' ? o.supported : alt, criado = Date.parse(m.created_at) || 0;
      const niveis = niveisDe(g).filter(n => n === SEM || g.modo === 'orcamento' || tem((k.effort || {})[n], true));
      return { id: m.id, nome: m.display_name || '', resumo: g.resumo || '', tipo: 'chat', criado, novo: N.recente(criado), ctx: m.max_input_tokens || null, saidaMax: m.max_tokens || g.saidaMax || null, preco: g.preco || null,
        ve: tem(k.image_input, true), pdf: tem(k.pdf_input, true), pensa: tem(k.thinking, true), niveis, busca: tem((k.server_tools || {}).web_search, true), temperatura: false };
    });
  }

  const PECAS = {
    texto: text => ({ type: 'text', text }),
    imagem: (q, mime) => ({ type: 'image', source: { type: 'base64', media_type: mime, data: q.dados } }),
    pdf: q => ({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: q.dados } })
  };
  const OPCIONAIS = [
    { campo: 'fallbacks', cita: /fallback|anthropic-beta/i, aoTirar: o => { delete o.cabecalhos['anthropic-beta']; } },
    { campo: 'cache_control', cita: /cache_control/i },
    { campo: 'output_config', cita: /effort|output_config/i },
    { campo: 'thinking.display', cita: /display/i },
    { campo: 'thinking', cita: /thinking/i },
    { campo: 'tools.0.user_location', cita: /user_location|country|timezone/i },
    { campo: 'tools', cita: /web_search|web search|\btools?\b/i, aviso: N.SEM_BUSCA }
  ];

  function montar(c, avisar) {
    const { info, params } = c, g = regra(c.modelo), pedido = X.nivel(params.raciocinio), nivel = X.nivelPara({ niveis: niveisDe(g) }, pedido), saidaMax = info.saidaMax || g.saidaMax || 128000;
    const corpo = { model: c.modelo, max_tokens: 0, stream: true };
    if (c.sistema.trim()) corpo.system = c.sistema;
    corpo.messages = N.preparar(c.mensagens).map(m => ({ role: m.papel, content: m.papel === 'assistant' ? m.partes.map(q => ({ type: 'text', text: q.texto })) : N.converter(m.partes, PECAS, { info, avisar, imagens: /^image\/(png|jpeg|webp|gif)$/ }) })).filter(m => m.content.length);

    /* max_tokens é obrigatório e conta o raciocínio */
    corpo.max_tokens = params.maxTokens ? N.limite(params.maxTokens, g.modo === 'orcamento' && nivel === 'auto' ? 'none' : nivel, saidaMax) : Math.min(saidaMax, nivel === 'xhigh' || nivel === 'max' ? 128000 : 64000);
    if (g.modo === 'orcamento') {
      const n = ORCAMENTO[nivel]; if (n && corpo.max_tokens > 2048) corpo.thinking = { type: 'enabled', budget_tokens: Math.min(n, corpo.max_tokens - 1024) };
    } else if (nivel === SEM) {
      if (g.modo === 'desliga') corpo.thinking = { type: 'disabled' }; else if (g.modo === 'entre') corpo.thinking = { type: 'between_tools' };
    } else {
      /* sem display o texto do raciocínio chega vazio. Quem pediu para desligar não quer ver */
      corpo.thinking = pedido === SEM ? { type: 'adaptive' } : { type: 'adaptive', display: 'summarized' };
      if (nivel !== 'auto') corpo.output_config = { effort: nivel };
    }
    /* web_search_20250305 e não a versão nova: funciona em todos os modelos e não mistura blocos de execução de código no fluxo */
    if (params.busca) corpo.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: 5, user_location: N.lugar() }];
    if ((params.ferramentas || []).length) corpo.tools = (corpo.tools || []).concat(params.ferramentas.map(f => ({ name: f.nome, description: f.descricao, input_schema: f.esquema })));
    /* Guardar o começo da conversa barateia as próximas mensagens. Numa pergunta curta e avulsa só encareceria */
    if (corpo.messages.length > 1 || JSON.stringify(corpo.messages).length > 20000) corpo.cache_control = { type: 'ephemeral' };
    /* between_tools só existe no Sonnet 5.5, então nenhum outro modelo poderia assumir o pedido */
    if (g.volta && !c.prov.personalizado && !(corpo.thinking && corpo.thinking.type === 'between_tools')) corpo.fallbacks = 'default';
    return corpo;
  }

  async function conversar(c) {
    const { aoEvento } = c, avisar = N.avisador(aoEvento), corpo = montar(c, avisar), estado = { algum: false, pensou: false, numero: new Map(), achados: new Map() };
    if (!corpo.messages.length) throw N.erro(c, 'formato', T('Este modelo não lê o que você anexou. Escreva uma mensagem ou troque de modelo.'));
    const uso = { entrada: 0, cache: 0, escrita: 0, saida: 0, raciocinio: 0, buscas: 0, custo: 0 }, cab = cabecalhos(c);
    if (corpo.fallbacks) cab['anthropic-beta'] = VOLTA;
    const o = { provId: c.provId, modelo: c.modelo, cabecalhos: cab, corpo, sinal: c.sinal, primeiro: c.tempo && c.tempo.primeiro };
    let volta, pausas = 0, usou = false;
    for (;;) {
      let r; try { r = await N.pedirAjustando(endereco(c) + '/messages', o, OPCIONAIS, avisar); } catch (e) { throw explicar(e, c); }
      volta = await lerMensagem(c, r, estado, avisar);
      somar(uso, volta, c); aoEvento({ tipo: 'uso', uso: Object.assign({}, uso) });
      /* pausa: a busca ainda não acabou. Devolve o que veio, sem mexer, e o servidor segue de onde parou */
      const pedidas = volta.motivo === 'tool_use' && c.usarFerramentas ? volta.blocos.filter(b => b.type === 'tool_use') : [];
      if (!pedidas.length && (volta.motivo !== 'pause_turn' || pausas++ >= 5)) break;
      const corte = volta.blocos.map(b => b.type).lastIndexOf('fallback'); let resposta = null;
      if (pedidas.length) {
        const s = await c.usarFerramentas(pedidas.map(b => b._ruim ? { id: b.id, nome: b.name, args: {}, falha: 'Os argumentos não são um JSON válido: ' + b._ruim } : { id: b.id, nome: b.name, args: b.input }), { usoTotal: true });
        if (!s) { avisar(T('Parei aqui: foram ferramentas demais numa resposta só. Peça para continuar.')); estado.algum = true; break; }
        usou = true; volta.blocos.forEach(b => { delete b._ruim; }); resposta = { role: 'user', content: s.map(x => ({ type: 'tool_result', tool_use_id: x.id, content: x.texto || '(vazio)', ...(x.erro ? { is_error: true } : {}) })) };
      }
      corpo.messages = [...corpo.messages, { role: 'assistant', content: volta.blocos.filter((b, n) => (n > corte || !/thinking/.test(b.type)) && !(b.type === 'text' && !b.text)) }, ...(resposta ? [resposta] : [])];
    }
    if (!estado.numero.size) [...estado.achados.values()].slice(0, 8).forEach(f => aoEvento(f));
    if (volta.motivo === 'refusal') {
      const d = volta.detalhes || {}, porque = [d.category, d.explanation].filter(Boolean).join(': ');
      if (!estado.algum) throw N.barrado(c, porque);
      avisar(T('A Anthropic interrompeu esta resposta pelas regras de conteúdo.'));
    }
    const cortou = volta.motivo === 'max_tokens' || volta.motivo === 'model_context_window_exceeded';
    if (cortou && !estado.algum) avisar(N.SEM_ESPACO);
    if (!cortou && !estado.algum && !usou && volta.motivo !== 'refusal') throw N.erro(c, 'servidor', T('A Anthropic terminou sem escrever nada. Tente de novo.'), T('Resposta vazia (') + (volta.motivo || 'sem motivo') + ').');
    return { uso, fim: cortou ? 'tamanho' : volta.motivo === 'refusal' ? 'filtro' : 'ok' };
  }

  async function lerMensagem(c, r, estado, avisar) {
    const { aoEvento } = c, blocos = [], uso = {}; let motivo = '', detalhes = null, modelo = c.modelo, terminou = false;
    const escrever = delta => { if (delta) { estado.algum = true; aoEvento({ tipo: 'texto', delta }); } };
    const juntar = u => { for (const k in u || {}) if (u[k] != null) uso[k] = u[k]; }; // os números do message_delta já são o total
    await X.lerSSE(r, e => {
      const b = blocos[e.index];
      switch (e.type) {
        case 'message_start': modelo = (e.message || {}).model || modelo; juntar((e.message || {}).usage); break;
        case 'content_block_start': {
          const n = blocos[e.index] = Object.assign({}, e.content_block);
          if (n.type === 'text') { if (n.citations) n.citations = [...n.citations]; escrever(n.text); }
          else if (n.type === 'thinking') { if (estado.pensou) estado.separar = true; }
          else if (n.type === 'server_tool_use' || n.type === 'tool_use') n._json = '';
          else if (n.type === 'web_search_tool_result') {
            /* erro de busca vem com HTTP 200: um objeto no lugar da lista */
            if (Array.isArray(n.content)) for (const x of n.content) { if (x.url && !estado.achados.has(x.url)) estado.achados.set(x.url, { tipo: 'fonte', titulo: x.title || '', url: x.url, trecho: '' }); }
            else avisar((n.content || {}).error_code === 'max_uses_exceeded' ? T('A busca chegou ao limite de consultas desta resposta.') : T('Uma busca na web falhou. A resposta pode estar incompleta.'));
          } else if (n.type === 'fallback') { modelo = (n.to || {}).model || modelo; avisar(X.nomeBonito((n.from || {}).model || c.modelo) + T(' recusou este pedido por segurança. ') + X.nomeBonito(modelo) + T(' continuou a resposta.')); }
          break;
        }
        case 'content_block_delta': {
          const d = e.delta || {}; if (!b) break;
          if (d.type === 'text_delta') { b.text = (b.text || '') + d.text; escrever(d.text); }
          else if (d.type === 'thinking_delta') { // os vazios só mantêm a conexão aberta
            if (!d.thinking) break; b.thinking = (b.thinking || '') + d.thinking;
            if (estado.separar) { estado.separar = false; aoEvento({ tipo: 'pensamento', delta: '\n\n' }); }
            estado.pensou = true; aoEvento({ tipo: 'pensamento', delta: d.thinking });
          } else if (d.type === 'signature_delta') b.signature = (b.signature || '') + d.signature;
          else if (d.type === 'input_json_delta' && '_json' in b) b._json += d.partial_json || '';
          else if (d.type === 'citations_delta' && d.citation) (b.citations = b.citations || []).push(d.citation);
          break;
        }
        case 'content_block_stop':
          if (!b) break;
          if ('_json' in b) {
            if (b._json) { try { b.input = JSON.parse(b._json); } catch (x) { b._ruim = x.message; } } delete b._json; if (!b.input) b.input = {};
            if (b.name === 'web_search') aoEvento({ tipo: 'busca', consulta: (b.input || {}).query || '' });
          }
          if (b.type === 'text') citar(b);
          break;
        case 'message_delta': motivo = (e.delta || {}).stop_reason || motivo; detalhes = (e.delta || {}).stop_details || detalhes; juntar(e.usage); break;
        case 'message_stop': terminou = true; return false;
      }
    }, c.sinal, Object.assign({ provId: c.provId }, c.tempo));
    if (!terminou && !motivo) throw N.caiu(c);
    return { blocos: blocos.filter(Boolean), motivo, detalhes, modelo, uso };

    /* Cada trecho com fonte é um bloco de texto só dele: a marca entra no fim do bloco */
    function citar(b) {
      const urls = new Set();
      for (const x of b.citations || []) {
        if (!x.url) continue;
        if (!estado.numero.has(x.url)) { estado.numero.set(x.url, estado.numero.size + 1); aoEvento({ tipo: 'fonte', titulo: x.title || '', url: x.url, trecho: x.cited_text || '' }); }
        urls.add(x.url);
      }
      for (const u of urls) escrever(N.marca(estado.numero.get(u), u));
    }
  }

  function somar(t, v, c) {
    const u = v.uso, cache = u.cache_read_input_tokens || 0, escrita = u.cache_creation_input_tokens || 0;
    const x = { entrada: (u.input_tokens || 0) + cache + escrita, cache, escrita, saida: u.output_tokens || 0, raciocinio: (u.output_tokens_details || {}).thinking_tokens || 0, buscas: (u.server_tool_use || {}).web_search_requests || 0 };
    /* quem respondeu pode ser outro modelo, com outro preço */
    const custo = N.custear(regra(v.modelo).preco || c.info.preco, x, .01);
    for (const k in x) t[k] += x[k]; t.custo = custo == null || t.custo == null ? null : t.custo + custo;
  }

  P.familia('anthropic', { conversar, modelos, testar: modelos, saldo: async () => null }); // sem API de saldo nem de imagem para chave comum
})(window.CA);
