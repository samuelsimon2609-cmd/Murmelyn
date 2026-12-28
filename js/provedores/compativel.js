/* Murmelyn: família 'compativel'. Fala o formato chat completions da OpenAI com cada provedor do jeito que ele aceita:
   OpenRouter, Groq, DeepSeek, Mistral, xAI, Cerebras, Together, Fireworks, Moonshot, Qwen, Cohere, Hugging Face, Z.ai,
   NVIDIA, SambaNova, Ollama, LM Studio e os servidores que a pessoa cadastra.
   Duas buscas na web saem desse formato: xAI (/responses) e Mistral (/conversations). */
(function (CA) {
  'use strict';
  const X = CA.provedores.uteis, { pedir, lerSSE, erroDaResposta, nivelPara, nivel } = X;
  const erro = (c, m, o) => new CA.ErroIA(c, m, o);

  /* ---------- diferenças de cada um ----------
     maximo: nome do campo de limite   uso: pede uso no fluxo   imagens: máximo por pedido
     pensar(corpo, nivel, info, id): nível já ajustado ao modelo, ou 'auto'
     Cabeçalho: só Authorization e Content-Type. Um a mais derruba o preflight de vários deles. */
  const porEsforco = (c, n) => { if (n !== 'auto') c.reasoning_effort = n; };
  const JEITO = {
    openrouter: { uso: false, cab: () => Object.assign({ 'X-Title': 'Murmelyn' }, /^https?:$/.test(location.protocol) ? { 'HTTP-Referer': location.origin } : null), pensar: (c, n) => { if (n !== 'auto') c.reasoning = { effort: n }; } },
    groq: { maximo: 'max_completion_tokens', imagens: 3, pensar(c, n, info, id) { porEsforco(c, n); if (/qwen/i.test(id) && info.pensa) c.reasoning_format = 'parsed'; } },
    cerebras: { maximo: 'max_completion_tokens' },
    xai: { maximo: 'max_completion_tokens' },
    deepseek: { pensar(c, n) { if (n === 'none') c.thinking = { type: 'disabled' }; else if (n !== 'auto') { c.thinking = { type: 'enabled' }; c.reasoning_effort = n; } } },
    mistral: { uso: false, imagemTexto: true },
    together: { pensar(c, n, info, id) { if (n === 'auto') return; if (/gpt-oss|glm-5/i.test(id)) c.reasoning_effort = n; else c.reasoning = { enabled: n !== 'none' }; } },
    qwen: { pensar: (c, n) => { if (n !== 'auto') c.enable_thinking = n !== 'none'; } },
    zai: { pensar(c, n, info) { if (n === 'none') c.thinking = { type: 'disabled' }; else if (n !== 'auto') { c.thinking = { type: 'enabled' }; if (info.niveis.includes('low')) c.reasoning_effort = n; } } }
  };
  const jeito = prov => Object.assign({ maximo: 'max_tokens', uso: true, imagens: 0, pensar: porEsforco }, JEITO[prov.id]);

  function cabecalhos(prov, chave, corpo) {
    const h = {}; if (chave) h.Authorization = 'Bearer ' + chave; if (corpo) h['Content-Type'] = 'application/json';
    const j = JEITO[prov.id]; if (j && j.cab) Object.assign(h, j.cab());
    return Object.assign(h, X.cabecalhosExtras(prov));
  }

  /* ---------- chamada com endereço reserva (xAI mudou de host em dez/2026) ---------- */
  const baseBoa = new Map();
  async function chamar(ctx, caminho, o = {}) {
    const { prov, provId, chave, sinal } = ctx, reserva = prov.baseReserva && prov.base === prov.baseOriginal ? prov.baseReserva : '';
    const bases = reserva ? (baseBoa.get(provId) === reserva ? [reserva, prov.base] : [prov.base, reserva]) : [prov.base];
    for (let i = 0; i < bases.length; i++) {
      const ultimo = i === bases.length - 1;
      try {
        const r = await pedir(/^https?:/.test(caminho) ? caminho : bases[i] + caminho, Object.assign({ provId, sinal, cabecalhos: cabecalhos(prov, chave, o.corpo), semDiagnostico: !ultimo, modelo: ctx.modelo }, o));
        if (reserva) baseBoa.set(provId, bases[i]); return r;
      } catch (e) { if (e.codigo !== 'rede' || ultimo) throw e; }
    }
  }
  async function lerJson(ctx, caminho, o) {
    const r = await chamar(ctx, caminho, Object.assign({ primeiro: 25000 }, o)), t = await r.text();
    try { return JSON.parse(t); } catch (e) { throw erro('formato', T('O endereço de ') + ctx.prov.nome + T(' respondeu algo que não é uma API. Confira se ele termina em /v1.'), { provId: ctx.provId, detalhe: t.slice(0, 200) }); }
  }

  /* ---------- mensagens ---------- */
  const formatoAudio = m => { m = String(m || '').split(';')[0]; return ({ 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/ogg': 'ogg', 'audio/flac': 'flac', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a' })[m] || ''; };

  /* Devolve {mensagens, pdf}. Avisa quando algo do anexo não pode ir. */
  function montar(ctx, { semImagem } = {}) {
    const { prov, info, aoEvento, sistema } = ctx, j = jeito(prov), avisos = new Set(); let pdf = false;
    /* capacidade adivinhada pelo nome não impede o envio: quem decide é o provedor */
    const ve = !semImagem && (info.ve || !info.certo), maxImg = j.imagens || Infinity;
    let sobra = maxImg; const cabe = new Set();
    for (let i = ctx.mensagens.length - 1; i >= 0; i--) for (const p of ctx.mensagens[i].partes) if (p.tipo === 'imagem' && p.dados && sobra > 0) { cabe.add(p); sobra--; }
    const saida = []; let herdadas = [];
    ctx.mensagens.forEach(m => {
      if (m.papel === 'assistant') {
        /* imagem criada pela IA não pode ir em fala do assistente: segue com a próxima mensagem da pessoa */
        herdadas = m.partes.filter(p => p.tipo === 'imagem' && p.dados);
        const texto = m.partes.filter(p => p.tipo === 'texto').map(p => p.texto).join('\n').trim() || (herdadas.length ? '[imagem criada]' : '');
        if (texto) saida.push({ role: 'assistant', content: texto, pensamento: m.pensamento }); return;
      }
      const c = [], texto = t => c.push({ type: 'text', text: t });
      const imagem = p => {
        if (!ve) { avisos.add(T('Este modelo não vê imagens. Mandei só o texto.')); return texto('[imagem não enviada' + (p.nome ? ': ' + p.nome : '') + ']'); }
        if (!cabe.has(p)) { avisos.add(T('Este modelo aceita até ') + maxImg + T(' imagens. Mandei as mais recentes.')); return texto('[imagem anterior não enviada]'); }
        c.push({ type: 'image_url', image_url: j.imagemTexto ? X.dataUrl(p) : { url: X.dataUrl(p) } });
      };
      if (ve) herdadas.forEach(imagem); herdadas = [];
      for (const p of m.partes) {
        if (p.tipo === 'texto') texto(p.texto);
        else if (p.tipo === 'imagem') { if (p.dados) imagem(p); }
        else if (p.tipo === 'arquivo') {
          if (String(p.texto || '').trim()) texto(X.textoArquivo(p));
          else if (p.dados && /pdf/i.test(p.mime) && prov.id === 'openrouter') { pdf = true; c.push({ type: 'file', file: { filename: p.nome || 'documento.pdf', file_data: X.dataUrl(p) } }); }
          else if (p.dados && /pdf/i.test(p.mime) && prov.id === 'mistral') c.push({ type: 'document_url', document_url: X.dataUrl(p), document_name: p.nome || 'documento.pdf' });
          else { avisos.add(T('Não consegui mandar "') + (p.nome || 'arquivo') + '": ' + prov.nome + T(' não lê este tipo de arquivo.')); texto('[arquivo não enviado: ' + (p.nome || T('sem nome')) + ']'); }
        } else if (p.tipo === 'audio') {
          const f = formatoAudio(p.mime);
          if (String(p.texto || '').trim()) texto(p.texto);
          else if (p.dados && f && prov.id === 'openrouter' && info.ouve !== false) c.push({ type: 'input_audio', input_audio: { data: p.dados, format: f } });
          else { avisos.add(prov.nome + T(' não ouve este áudio. Mandei só o texto.')); texto('[áudio não enviado]'); }
        }
      }
      if (c.length) saida.push({ role: 'user', content: c });
    });
    /* junta falas seguidas do mesmo lado, comuns depois de uma resposta que falhou */
    const juntas = [];
    for (const m of saida) {
      const a = juntas[juntas.length - 1];
      if (a && a.role === m.role) { if (m.role === 'user') a.content = a.content.concat(m.content); else a.content += '\n\n' + m.content; } else juntas.push(Object.assign({}, m));
    }
    /* só texto vai como string: servidores simples não entendem lista */
    for (const m of juntas) if (Array.isArray(m.content) && m.content.every(p => p.type === 'text')) m.content = m.content.map(p => p.text).join('\n\n');
    if (sistema.trim()) juntas.unshift({ role: 'system', content: sistema });
    const ja = ctx.avisados || (ctx.avisados = new Set()); avisos.forEach(t => { if (!ja.has(t)) { ja.add(t); aoEvento({ tipo: 'aviso', texto: t }); } });
    return { mensagens: juntas, pdf };
  }
  const limpar = l => l.map(({ role, content }) => ({ role, content }));
  /* DeepSeek com ferramentas exige de volta o raciocínio de cada resposta anterior. Sem ele, o histórico vira texto. */
  function historicoDeepSeek(l) {
    const as = l.filter(m => m.role === 'assistant'); if (!as.length) return limpar(l);
    if (as.every(m => m.pensamento)) return l.map(m => m.role === 'assistant' ? { role: m.role, content: m.content, reasoning_content: m.pensamento } : { role: m.role, content: m.content });
    const sis = l.filter(m => m.role === 'system'), resto = l.filter(m => m.role !== 'system'), fim = resto.pop();
    const antes = resto.map(m => (m.role === 'user' ? 'Pessoa: ' : T('Você: ')) + (typeof m.content === 'string' ? m.content : m.content.filter(p => p.type === 'text').map(p => p.text).join('\n'))).join('\n\n');
    const imgs = resto.flatMap(m => Array.isArray(m.content) ? m.content.filter(p => p.type === 'image_url') : []);
    const c = [{ type: 'text', text: 'Conversa até aqui:\n\n' + antes + '\n\nNova mensagem da pessoa:' }, ...imgs, ...(typeof fim.content === 'string' ? [{ type: 'text', text: fim.content }] : fim.content)];
    return limpar(sis).concat({ role: 'user', content: c.every(p => p.type === 'text') ? c.map(p => p.text).join('\n\n') : c });
  }

  /* ---------- <think> dentro do texto ----------
     Só vale no começo da resposta: mais adiante pode ser alguém falando sobre a etiqueta. A etiqueta pode vir partida entre pedaços. */
  function separador(emitir) {
    let buf = '', modo = 'inicio', fecho = '', limparInicio = false;
    const ABRE = ['<think>', '<thinking>', '<thought>'];
    const rabo = (s, alvo) => { for (let n = Math.min(s.length, alvo.length - 1); n > 0; n--) if (alvo.startsWith(s.slice(-n))) return n; return 0; };
    const texto = t => { if (limparInicio) { t = t.replace(/^\s+/, ''); if (!t) return; limparInicio = false; } if (t) emitir('texto', t); };
    return {
      por(t) {
        buf += t;
        if (modo === 'inicio') {
          const s = buf.trimStart(), b = s.toLowerCase(); if (!s) return;
          const a = ABRE.find(x => b.startsWith(x));
          if (a) { modo = 'dentro'; fecho = '</' + a.slice(1); buf = s.slice(a.length).replace(/^\s+/, ''); }
          else if (ABRE.some(x => x.startsWith(b))) return;
          else modo = 'texto';
        }
        if (modo === 'dentro') {
          const i = buf.toLowerCase().indexOf(fecho);
          if (i < 0) { const n = rabo(buf.toLowerCase(), fecho), v = buf.slice(0, buf.length - n); buf = buf.slice(buf.length - n); if (v) emitir('pensamento', v); return; }
          if (i) emitir('pensamento', buf.slice(0, i)); buf = buf.slice(i + fecho.length); modo = 'texto'; limparInicio = true;
        }
        if (modo === 'texto') { const v = buf; buf = ''; texto(v); }
      },
      fim() { if (buf) { modo === 'dentro' ? emitir('pensamento', buf) : texto(buf); buf = ''; } }
    };
  }

  /* ---------- uso ---------- */
  function lerUso(u) {
    if (!u || typeof u !== 'object') return null;
    const n = v => { v = Number(v); return isFinite(v) && v > 0 ? v : 0; };
    const dp = u.prompt_tokens_details || u.input_tokens_details || {}, dc = u.completion_tokens_details || u.output_tokens_details || {};
    const entrada = n(u.prompt_tokens ?? u.input_tokens), raciocinio = n(dc.reasoning_tokens ?? u.reasoning_tokens); let saida = n(u.completion_tokens ?? u.output_tokens);
    /* alguns contam o raciocínio fora da saída: o total entrega */
    if (raciocinio && n(u.total_tokens) === entrada + saida + raciocinio) saida += raciocinio;
    const uso = { entrada, cache: n(dp.cached_tokens ?? u.prompt_cache_hit_tokens ?? u.cached_tokens), saida, raciocinio };
    if (!entrada && !saida) return null;
    if (typeof u.cost === 'number') uso.custo = u.cost + (u.is_byok && u.cost_details ? n(u.cost_details.upstream_inference_cost) : 0);
    return uso;
  }
  const fimDe = f => /length|max_tokens|max_output|token_limit/.test(f || '') ? 'tamanho' : /content_filter|safety|refusal|sensitive/.test(f || '') ? 'filtro' : 'ok';

  /* ---------- parâmetro recusado: tira só ele e tenta mais uma vez ---------- */
  const recusas = new Map(), OPCIONAIS = ['max_completion_tokens', 'reasoning_effort', 'reasoning_format', 'enable_thinking', 'stream_options', 'temperature', 'max_tokens', 'modalities', 'reasoning', 'thinking', 'plugins', 'top_p', 'tools'];
  const liso = s => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
  function tirarRecusado(corpo, e) {
    if (!/^(400|415|422)$/.test(e.status) || !/^(formato|modelo)$/.test(e.codigo)) return null;
    const tem = OPCIONAIS.filter(k => k in corpo), param = liso(String(e.param).split(/[.[]/)[0]), msg = liso(e.detalhe);
    let k = param && tem.find(x => liso(x) === param);
    if (!k) k = tem.slice().sort((a, b) => b.length - a.length).find(x => msg.includes(liso(x)));
    if (!k && /includeusage/.test(msg)) k = tem.find(x => x === 'stream_options');
    if (!k && /think|reasoning|effort/.test(msg)) k = tem.find(x => /reason|think/.test(x));
    if (!k && /tooluse|websearch|functioncall/.test(msg)) k = tem.find(x => x === 'tools');
    if (!k) return null;
    const novo = Object.assign({}, corpo); delete novo[k];
    /* troca o nome do limite quando o erro pede o outro */
    const outro = k === 'max_tokens' ? 'max_completion_tokens' : k === 'max_completion_tokens' ? 'max_tokens' : '';
    if (outro && new RegExp('\\b' + outro + '\\b').test(e.detalhe)) { novo[outro] = corpo[k]; return { corpo: novo, k, troca: outro }; }
    return { corpo: novo, k };
  }
  function aplicarRecusas(chaveModelo, corpo) {
    for (const { k, valor, troca } of recusas.get(chaveModelo) || []) if (k in corpo && (valor === '*' || valor === JSON.stringify(corpo[k]))) { if (troca) corpo[troca] = corpo[k]; delete corpo[k]; }
    return corpo;
  }
  async function enviar(ctx, caminho, corpo) {
    const id = ctx.provId + '|' + ctx.modelo; aplicarRecusas(id, corpo);
    const o = { primeiro: ctx.tempo.primeiro, cru: true };
    let r = await chamar(ctx, caminho, Object.assign({ corpo }, o));
    if (r.ok) return r;
    const e = await erroDaResposta(ctx.provId, r, { modelo: ctx.modelo }), t = tirarRecusado(corpo, e); if (!t) throw e;
    r = await chamar(ctx, caminho, Object.assign({ corpo: t.corpo }, o));
    if (!r.ok) throw await erroDaResposta(ctx.provId, r, { modelo: ctx.modelo });
    /* não erra duas vezes o mesmo: temperatura e limite valem para qualquer valor, o resto só para o valor recusado */
    recusas.set(id, (recusas.get(id) || []).concat({ k: t.k, valor: /^(temperature|top_p|max_)/.test(t.k) ? '*' : JSON.stringify(corpo[t.k]), troca: t.troca }));
    if (t.k === 'tools') ctx.aoEvento({ tipo: 'aviso', texto: (ctx.params.ferramentas || []).length ? T('Este modelo não aceitou as ferramentas. Respondi sem elas.') : T('Este modelo não busca na web. Respondi sem buscar.') });
    return r;
  }

  /* ---------- leitura de cada pedaço ---------- */
  function leitorDeTrechos(ctx) {
    const { aoEvento } = ctx, est = { chamadas: [], fim: '', uso: null, escreveu: false, pensou: false, imagens: new Set(), fontes: 0, achadas: [], modelo: '' };
    const emitir = (tipo, delta) => { if (!delta) return; if (tipo === 'texto') est.escreveu = true; else est.pensou = true; aoEvento({ tipo, delta }); };
    const sep = separador(emitir);
    const citacao = a => { const c = a && (a.url_citation || a); if (!c || !c.url) return; est.fontes++; aoEvento({ tipo: 'fonte', titulo: /^\d*$/.test(c.title || '') ? '' : c.title, url: c.url, trecho: String(c.content || c.snippet || '').slice(0, 300) }); };
    const imagem = i => { const d = X.deDataUrl(i && (i.image_url ? i.image_url.url || i.image_url : i.url)); if (!d) return; const h = d.dados.length + d.dados.slice(-40); if (est.imagens.has(h)) return; est.imagens.add(h); aoEvento(Object.assign({ tipo: 'imagem' }, d)); };
    const conteudo = c => {
      if (typeof c === 'string') return sep.por(c);
      for (const p of Array.isArray(c) ? c : c ? [c] : []) {
        if (p.type === 'thinking') emitir('pensamento', typeof p.thinking === 'string' ? p.thinking : (p.thinking || []).map(t => t.text || '').join(''));
        else if (p.type === 'tool_reference') citacao({ url: p.url, title: p.title, snippet: p.description });
        else if (p.type === 'image_url') imagem(p);
        else if (typeof p.text === 'string') sep.por(p.text);
      }
    };
    function trecho(o) {
      if (o.model && !est.modelo) est.modelo = o.model;
      const esc = o.choices && o.choices[0], u = lerUso(o.usage || (esc && esc.usage) || (o.x_groq && o.x_groq.usage)); if (u) est.uso = u;
      if (!esc) return;
      const d = esc.delta || esc.message || {};
      /* um ramo só: o OpenRouter manda o mesmo raciocínio em dois campos */
      if (typeof d.reasoning_content === 'string' && d.reasoning_content) emitir('pensamento', d.reasoning_content);
      else {
        const det = Array.isArray(d.reasoning_details) ? d.reasoning_details.map(x => x.text || (typeof x.summary === 'string' ? x.summary : '') || '').join('') : '';
        emitir('pensamento', det || (typeof d.reasoning === 'string' ? d.reasoning : ''));
      }
      for (const t of d.tool_calls || []) {
        const n = t.index ?? (t.id ? est.chamadas.findIndex(x => x && x.id === t.id) >= 0 ? est.chamadas.findIndex(x => x && x.id === t.id) : est.chamadas.length : Math.max(0, est.chamadas.length - 1));
        const x = est.chamadas[n] || (est.chamadas[n] = { id: '', nome: '', args: '' }), f = t.function || {};
        if (t.id) x.id = t.id; if (f.name) x.nome = x.nome && f.name !== x.nome && !x.nome.endsWith(f.name) ? x.nome + f.name : f.name; if (f.arguments != null) x.args = typeof f.arguments === 'string' ? x.args + f.arguments : f.arguments; if (t.extra_content) x.extra = t.extra_content;
      }
      if (d.content) conteudo(d.content); else if (typeof esc.text === 'string') sep.por(esc.text);
      if (typeof d.refusal === 'string' && d.refusal) emitir('texto', d.refusal);
      (d.images || []).forEach(imagem); const citas = d.annotations || esc.annotations || []; if (citas.length && ctx.provId === 'openrouter' && !est.avisouBusca) { est.avisouBusca = true; aoEvento({ tipo: 'busca', consulta: '' }); } citas.forEach(citacao);
      const f = esc.server_tool_event || d.server_tool_event; // busca da DeepSeek
      if (f) {
        const a = f.action || {}; if (f.type === 'call_started' && /search/.test(a.type || '')) (a.queries || [a.query]).filter(Boolean).forEach(q => aoEvento({ tipo: 'busca', consulta: String(q.query || q) }));
        if (f.type === 'call_completed') est.achadas.push(...(f.sources || a.sources || []));
      }
      if (esc.finish_reason) est.fim = esc.finish_reason;
    }
    function terminar(viuFim) {
      sep.fim(); const { provId, prov } = ctx;
      if (/^(error|insufficient_system_resource|aborted)$/.test(est.fim) && !est.escreveu) throw erro('servidor', X.nomes(prov).quem + T(' interrompeu a resposta. Tente de novo ou troque de modelo.'), { provId, detalhe: est.fim });
      if (/^(error|insufficient_system_resource|aborted)$/.test(est.fim)) aoEvento({ tipo: 'aviso', texto: X.nomes(prov).quem + T(' interrompeu a resposta no meio.') });
      if (!est.fontes) est.achadas.slice(0, 8).forEach(citacao);
      if (est.uso) aoEvento({ tipo: 'uso', uso: est.uso });
      const fim = fimDe(est.fim);
      if (est.chamadas.some(Boolean)) return { fim, uso: est.uso, modelo: est.modelo, chamadas: est.chamadas.filter(x => x && x.nome) };
      if (!est.escreveu && !est.imagens.size && fim !== 'filtro' && !ctx.usou) {
        if (fim === 'tamanho') throw erro('formato', T('O modelo gastou todo o limite de tamanho pensando e não chegou a responder. Aumente o tamanho máximo ou baixe o raciocínio.'), { provId });
        throw erro('servidor', X.nomes(prov).quem + T(' terminou sem escrever nada. Tente de novo.'), { provId, detalhe: T('Resposta vazia') + (est.fim ? ' (' + est.fim + ').' : '.') });
      }
      if (!viuFim && !est.fim) aoEvento({ tipo: 'aviso', texto: T('A conexão fechou sem o sinal de fim. A resposta pode estar incompleta.') });
      return { fim, uso: est.uso, modelo: est.modelo };
    }
    return { trecho, terminar, est, citacao, emitir, conteudo };
  }
  const opcoesSSE = ctx => ({ provId: ctx.provId, primeiro: ctx.tempo.primeiro, ocioso: ctx.tempo.ocioso });

  /* ---------- conversar ---------- */
  async function conversar(ctx) {
    const { provId, prov, info, params, modelo } = ctx, j = jeito(prov);
    let busca = !!params.busca; const fer = params.ferramentas || [];
    if (busca && !info.busca) { busca = false; ctx.aoEvento({ tipo: 'aviso', texto: (prov.recursos.busca ? T('Este modelo') : prov.nome) + T(' não busca na web por aqui. Respondi sem buscar.') }); }
    if (busca && fer.length && /^(xai|mistral|deepseek)$/.test(provId)) { busca = false; ctx.aoEvento({ tipo: 'aviso', texto: prov.nome + T(' não junta busca na web com ferramentas. Usei só as ferramentas.') }); }
    if (busca && (provId === 'xai' || provId === 'mistral')) {
      try { return await (provId === 'xai' ? buscarXai(ctx) : buscarMistral(ctx)); } catch (e) {
        if (!/^(formato|modelo|rede|permissao)$/.test(e.codigo) || ctx.comecou) throw e;
        ctx.aoEvento({ tipo: 'aviso', texto: T('A busca na web não funcionou agora. Respondi sem buscar.') }); busca = false;
      }
    }
    const { mensagens, pdf } = montar(ctx), corpo = { model: modelo, messages: limpar(mensagens), stream: true };
    if (j.uso) corpo.stream_options = { include_usage: true };
    if (params.temperatura != null) corpo.temperature = +params.temperatura; if (params.topP != null) corpo.top_p = +params.topP;
    if (params.maxTokens) corpo[j.maximo] = +params.maxTokens;
    let n = nivelPara(info, params.raciocinio);
    /* servidor da pessoa, modelo sem níveis conhecidos: manda o que ela escolheu */
    if (n === 'auto' && !info.niveis.length && (prov.personalizado || (prov.cors === 'local' && info.pensa))) n = nivel(params.raciocinio);
    j.pensar(corpo, n, info, modelo);
    if (provId === 'openrouter') {
      if (busca) { if (info.ferramentas === false) corpo.plugins = [{ id: 'web', max_results: 5 }]; else corpo.tools = [{ type: 'openrouter:web_search', parameters: { engine: 'auto', max_results: 5, max_uses: 3 } }]; }
      /* sem motor definido o OpenRouter pode cair num leitor pago */
      if (pdf) corpo.plugins = (corpo.plugins || []).concat({ id: 'file-parser', pdf: { engine: info.pdfNativo ? 'native' : 'cloudflare-ai' } });
      if (info.imagem) corpo.modalities = ['image', 'text'];
    }
    if (provId === 'deepseek' && busca) { corpo.tools = [{ type: 'deepseek_web_search' }, { type: 'deepseek_read_url' }]; corpo.messages = historicoDeepSeek(mensagens); }
    if (fer.length) corpo.tools = (corpo.tools || []).concat(fer.map(f => ({ type: 'function', function: { name: f.nome, description: f.descricao, parameters: f.esquema } })));
    for (;;) {
      let texto = '', pensou = ''; const ouve = ctx.aoEvento, c2 = Object.assign({}, ctx, { aoEvento: e => { if (e.tipo === 'texto') texto += e.delta; else if (e.tipo === 'pensamento') pensou += e.delta; ouve(e); } });
      const r = await enviar(c2, '/chat/completions', corpo), l = leitorDeTrechos(c2), s = await lerSSE(r, l.trecho, ctx.sinal, opcoesSSE(ctx)), f = l.terminar(s.fim);
      if (!f.chamadas || !f.chamadas.length || !ctx.usarFerramentas) return f;
      const l2 = f.chamadas.map((x, i) => X.chamada(x.id || 'c' + Date.now().toString(36) + i, x.nome, x.args)), saida = await ctx.usarFerramentas(l2);
      if (!saida) { ctx.aoEvento({ tipo: 'aviso', texto: T('Parei aqui: foram ferramentas demais numa resposta só. Peça para continuar.') }); return { fim: 'ok', uso: f.uso }; }
      ctx.usou = true;
      const eu = { role: 'assistant', content: texto || null, tool_calls: l2.map((x, i) => Object.assign({ id: x.id, type: 'function', function: { name: x.nome, arguments: JSON.stringify(x.args) } }, f.chamadas[i].extra ? { extra_content: f.chamadas[i].extra } : null)) };
      if (pensou && /^(deepseek|moonshot|zai|qwen|openrouter)$/.test(provId)) eu[provId === 'openrouter' ? 'reasoning' : 'reasoning_content'] = pensou;
      corpo.messages = corpo.messages.concat(eu, saida.map(x => ({ role: 'tool', tool_call_id: x.id, content: (x.erro ? T('Erro: ') : '') + x.texto })));
    }
  }

  /* xAI só busca na web pela API de respostas */
  async function buscarXai(ctx) {
    const { info, params, aoEvento, modelo } = ctx, { mensagens } = montar(ctx), l = leitorDeTrechos(ctx);
    const corpo = { model: modelo, stream: true, store: false, tools: [{ type: 'web_search' }], input: mensagens.filter(m => m.role !== 'system').map(m => ({ role: m.role, content: typeof m.content === 'string' ? [{ type: m.role === 'user' ? 'input_text' : 'output_text', text: m.content }] : m.content.map(p => p.type === 'text' ? { type: 'input_text', text: p.text } : { type: 'input_image', image_url: p.image_url.url, detail: 'auto' }) })) };
    if (ctx.sistema.trim()) corpo.instructions = ctx.sistema; if (params.maxTokens) corpo.max_output_tokens = +params.maxTokens; if (params.temperatura != null) corpo.temperature = +params.temperatura;
    const n = nivelPara(info, params.raciocinio); if (n !== 'auto') corpo.reasoning = { effort: n };
    const r = await enviar(ctx, '/responses', corpo); let acabou = false;
    const item = i => { if (i && i.type === 'web_search_call') { const a = i.action || {}; const q = a.query || (a.queries || [])[0]; if (q) aoEvento({ tipo: 'busca', consulta: String(q) }); } };
    await lerSSE(r, o => {
      const t = o.type || '';
      if (t === 'response.output_text.delta') { ctx.comecou = true; l.emitir('texto', o.delta); }
      else if (t === 'response.reasoning_summary_text.delta' || t === 'response.reasoning_text.delta') { ctx.comecou = true; l.emitir('pensamento', o.delta); }
      else if (t === 'response.output_text.annotation.added') l.citacao(o.annotation);
      else if (t === 'response.output_item.done') item(o.item);
      else if (t === 'response.completed' || t === 'response.incomplete' || o.object === 'response') {
        const f = o.response || o; acabou = true; l.est.uso = lerUso(f.usage) || l.est.uso;
        for (const i of f.output || []) for (const c of i.content || []) { if (!l.est.escreveu && typeof c.text === 'string') l.emitir('texto', c.text); (c.annotations || []).forEach(l.citacao); }
        l.est.fim = t === 'response.incomplete' ? ((f.incomplete_details || {}).reason || 'length') : 'stop'; return false;
      }
    }, ctx.sinal, opcoesSSE(ctx));
    return l.terminar(acabou);
  }

  /* Mistral só busca na web pela API de conversas */
  async function buscarMistral(ctx) {
    const { params, aoEvento, modelo } = ctx, { mensagens } = montar(ctx), l = leitorDeTrechos(ctx), args = {};
    if (params.maxTokens) args.max_tokens = +params.maxTokens; if (params.temperatura != null) args.temperature = +params.temperatura;
    const corpo = { model: modelo, stream: true, store: false, tools: [{ type: 'web_search' }], inputs: limpar(mensagens.filter(m => m.role !== 'system')) };
    if (ctx.sistema.trim()) corpo.instructions = ctx.sistema; if (Object.keys(args).length) corpo.completion_args = args;
    const r = await enviar(ctx, '/conversations', corpo); let acabou = false;
    await lerSSE(r, (o, { evento }) => {
      const t = o.type || evento;
      if (t === 'message.output.delta') { ctx.comecou = true; l.conteudo(o.content); }
      else if (t === 'tool.execution.started') { let q = ''; try { q = (typeof o.arguments === 'string' ? JSON.parse(o.arguments) : o.arguments || {}).query || ''; } catch (e) { /* sem consulta */ } aoEvento({ tipo: 'busca', consulta: q }); }
      else if (t === 'conversation.response.done') { acabou = true; l.est.uso = lerUso(o.usage); l.est.fim = 'stop'; }
      else if (t === 'conversation.response.error') throw X.erroDoCorpo(ctx.provId, o, +o.code || 500);
    }, ctx.sinal, opcoesSSE(ctx));
    return l.terminar(acabou);
  }

  /* ---------- listas de modelos ---------- */
  const num = v => { v = Number(v); return isFinite(v) && v > 0 ? v : undefined; };
  /* preço por token (OpenRouter, Cerebras) ou por milhão (Together, Hugging Face): o tamanho do número entrega */
  const milhao = v => { if (v === '' || v == null) return undefined; v = Number(v); if (!isFinite(v) || v < 0) return undefined; return +(v > 0 && v < .001 ? v * 1e6 : v).toPrecision(8); };
  function lerPreco(p) {
    if (!p) return undefined; const e = milhao(p.prompt ?? p.input), s = milhao(p.completion ?? p.output); if (e === undefined || s === undefined) return undefined;
    return { entrada: e, cache: milhao(p.input_cache_read ?? p.cached_input ?? p.cache_read) ?? null, saida: s };
  }
  function traduzir(m) {
    if (typeof m === 'string') m = { id: m };
    const id = String(m.id || m.name || '').replace(/^models\//, ''), cap = m.capabilities || {}, arq = m.architecture || {}, lim = m.limits || {}, topo = m.top_provider || {};
    const ent = arq.input_modalities || m.input_modalities, sai = arq.output_modalities || m.output_modalities, ps = m.supported_parameters, rac = m.reasoning && typeof m.reasoning === 'object' ? m.reasoning : null;
    const hosp = (m.providers || []).filter(p => p && p.status !== 'error'), comPreco = hosp.find(p => p.pricing);
    const r = { id, criado: num(m.created), descricao: m.description ? String(m.description).slice(0, 300) : undefined };
    const nome = m.display_name || (m.name && m.name !== id ? m.name : ''); if (nome) r.nome = String(nome).replace(/^[^:/]{1,30}:\s+/, '').replace(/\s*\(free\)/i, T(' (grátis)'));
    r.ctx = num(m.context_length || m.context_window || m.max_context_length || m.max_model_len || lim.max_context_length || lim.context_length || topo.context_length || Math.max(0, ...hosp.map(p => p.context_length || 0)));
    r.saidaMax = num(topo.max_completion_tokens || m.max_completion_tokens || m.max_output_tokens || lim.max_completion_tokens);
    r.preco = lerPreco(m.pricing || (comPreco && comPreco.pricing));
    const v = Array.isArray(ent) ? ent.includes('image') : m.supports_image_input ?? m.supports_image_in ?? cap.vision; if (v !== undefined) r.ve = !!v;
    if (Array.isArray(ent)) r.ouve = ent.includes('audio');
    const pe = ps ? ps.includes('reasoning') || ps.includes('reasoning_effort') || ps.includes('include_reasoning') : cap.reasoning ?? m.supports_reasoning; if (pe !== undefined) r.pensa = !!pe;
    if (rac) { const l = (rac.supported_efforts || []).map(nivel).filter(x => x !== 'auto'); if (l.length) r.niveis = X.NIVEIS.filter(x => l.includes(x) || (x === 'none' && rac.mandatory === false)); r.pensa = true; }
    if (Array.isArray(m.effort)) r.niveis = X.NIVEIS.filter(x => m.effort.includes(x));
    if (ps) r.ferramentas = ps.includes('tools'); else if (cap.tools !== undefined) r.ferramentas = !!cap.tools;
    if (Array.isArray(sai)) { r.imagem = sai.includes('image'); if (r.imagem && !sai.includes('text')) r.tipo = 'imagem'; else if (sai.includes('text')) r.tipo = 'chat'; else r.fora = true; }
    if (r.criado && Date.now() / 1000 - r.criado < 45 * 86400) r.novo = true;
    return r;
  }
  const itens = j => Array.isArray(j) ? j : (j && (j.data || j.models)) || [];
  const conversa = m => !X.NAO_CONVERSA.test(m.id) && !X.GERA_IMAGEM.test(m.id);

  const LISTAS = {
    async openrouter(ctx) {
      let j; try { j = await lerJson(ctx, '/models?output_modalities=all'); } catch (e) { if (e.codigo !== 'formato') throw e; j = await lerJson(ctx, '/models'); }
      return itens(j).filter(m => !(m.expiration_date && Date.parse(m.expiration_date) < Date.now())).map(m => {
        const r = traduzir(m), a = (m.architecture || {}).input_modalities || []; r.pdf = true; r.pdfNativo = a.includes('file'); r.ferramentas = r.ferramentas ?? true; r.busca = r.tipo !== 'imagem'; return r;
      }).filter(m => !m.fora && (m.tipo === 'imagem' || !X.NAO_CONVERSA.test(m.id)));
    },
    async groq(ctx) { return itens(await lerJson(ctx, '/models')).filter(m => m.active !== false).map(traduzir).filter(conversa); },
    async cerebras(ctx) {
      /* /v1/models só dá nomes. A lista pública tem preço e capacidades, e pode falhar sem prejuízo */
      const l = itens(await lerJson(ctx, '/models')).map(traduzir); let pub = [];
      try { pub = itens(await lerJson(Object.assign({}, ctx, { chave: '' }), ctx.prov.base.replace(/\/v1$/, '/public/v1') + '/models')).filter(m => !m.deprecated).map(traduzir); } catch (e) { /* segue com os nomes */ }
      return l.map(m => Object.assign({}, m, pub.find(p => p.id === m.id))).filter(conversa);
    },
    async together(ctx) { return itens(await lerJson(ctx, '/models')).filter(m => !m.type || m.type === 'chat').map(traduzir).filter(conversa); },
    async fireworks(ctx) { return itens(await lerJson(ctx, '/models')).filter(m => m.supports_chat !== false).map(traduzir).filter(conversa); },
    async mistral(ctx) {
      const l = itens(await lerJson(ctx, '/models')).filter(m => !m.capabilities || m.capabilities.completion_chat !== false), res = new Set(ctx.prov.modelosReserva.map(m => m.id)), dados = new Set();
      /* a lista repete o mesmo modelo para cada apelido: fica o que está na reserva, ou o primeiro */
      l.sort((a, b) => res.has(b.id) - res.has(a.id));
      return l.filter(m => { const k = m.name && m.name !== m.id ? m.name : m.id, grupo = [m.id, k, ...(m.aliases || [])]; if (!res.has(m.id) && grupo.some(x => dados.has(x))) return false; grupo.forEach(x => dados.add(x)); return true; }).map(traduzir).filter(conversa);
    },
    async xai(ctx) {
      const l = itens(await lerJson(ctx, '/models')); let extra = [];
      try { extra = itens(await lerJson(ctx, '/language-models')); } catch (e) { /* só perde a informação de imagem */ }
      return l.map(m => {
        const e = extra.find(x => x.id === m.id) || {}, r = traduzir(Object.assign({}, m, { input_modalities: e.input_modalities || m.input_modalities })), c = v => v === undefined || v === null ? undefined : Number(v) / 10000; // centavos de dólar por 100 milhões
        const en = c(m.prompt_text_token_price), sa = c(m.completion_text_token_price); if (en !== undefined && sa !== undefined) { r.preco = { entrada: en, saida: sa }; const ca = c(m.cached_prompt_text_token_price); if (ca !== undefined) r.preco.cache = ca; }
        return r;
      }).filter(conversa).filter(m => !/imagine/i.test(m.id));
    },
    async deepseek(ctx) { return itens(await lerJson(ctx, '/models')).map(m => { const r = traduzir(m); r.busca = /flash/.test(r.id); return r; }).filter(conversa); },
    async cohere(ctx) { return itens(await lerJson(ctx, '/models')).map(traduzir).filter(m => conversa(m) && /command|aya|north/i.test(m.id)); },
    /* A API própria do Ollama conta o que cada modelo sabe fazer */
    async ollama(ctx) {
      const raiz = ctx.prov.base.replace(/\/v1$/, ''); let l;
      try { l = itens(await lerJson(ctx, raiz + '/api/tags')); } catch (e) { if (e.codigo === 'rede') throw e; return itens(await lerJson(ctx, '/models')).map(traduzir).filter(conversa); }
      return (await Promise.all(l.map(async (m, i) => {
        const r = { id: m.model || m.name, nome: X.nomeBonito(String(m.name || m.model)), tamanho: m.size, preco: { entrada: 0, cache: 0, saida: 0 } }; let d = {};
        if (i < 24) { try { d = await lerJson(ctx, raiz + '/api/show', { corpo: { model: r.id }, primeiro: 8000 }); } catch (e) { /* fica o palpite pelo nome */ } }
        if (Array.isArray(d.capabilities)) { const c = d.capabilities; if (!c.includes('completion')) return null; r.ve = c.includes('vision'); r.pensa = c.includes('thinking'); if (r.pensa) r.niveis = ['none', 'low', 'medium', 'high']; }
        for (const [k, v] of Object.entries(d.model_info || {})) if (k.endsWith('.context_length')) r.ctx = num(v);
        return r;
      }))).filter(m => m && conversa(m));
    },
    async lmstudio(ctx) {
      /* /api/v0 diz tipo e contexto. Se não existir nesta versão, vale a lista comum */
      try { const l = itens(await lerJson(ctx, ctx.prov.base.replace(/\/v1$/, '') + '/api/v0/models')); if (l.length && l.some(m => m.type)) return l.filter(m => /^(llm|vlm)$/.test(m.type)).map(m => Object.assign(traduzir(m), { ve: m.type === 'vlm', preco: { entrada: 0, cache: 0, saida: 0 } })); } catch (e) { if (e.codigo === 'rede') throw e; }
      return itens(await lerJson(ctx, '/models')).map(traduzir).filter(conversa);
    }
  };
  async function modelos(ctx) {
    if (LISTAS[ctx.provId]) return LISTAS[ctx.provId](ctx);
    const l = itens(await lerJson(ctx, '/models')).map(traduzir).filter(m => m.id && conversa(m));
    if (ctx.prov.cors === 'local') l.forEach(m => { m.preco = m.preco || { entrada: 0, cache: 0, saida: 0 }; });
    return l;
  }

  /* ---------- testar a chave ---------- */
  async function testar(ctx) {
    const { provId, prov } = ctx;
    /* nestes dois a lista é pública: ela sozinha não prova a chave */
    if (provId === 'openrouter') await lerJson(ctx, '/key');
    if (provId === 'huggingface' && prov.base === prov.baseOriginal) { try { await lerJson(ctx, 'https://huggingface.co/api/whoami-v2'); } catch (e) { if (e.codigo === 'chave') throw e; } }
    try { return await modelos(ctx); } catch (e) {
      if (!prov.personalizado || (e.codigo !== 'modelo' && e.codigo !== 'formato' && e.codigo !== 'permissao')) throw e;
      /* esqueceram o /v1 no endereço: tenta com ele e guarda o que deu certo */
      if (/^https?:\/\/[^/]+$/.test(prov.base)) {
        try { const l = await modelos(Object.assign({}, ctx, { prov: Object.assign({}, prov, { base: prov.base + '/v1' }) })); CA.provedores.salvarPersonalizado({ id: provId, base: prov.base + '/v1' }); return l; } catch (e2) { if (e2.codigo === 'chave') throw e2; }
      }
      /* servidor sem /models, mas com modelos digitados: o primeiro serve de prova */
      if (!prov.modelosReserva.length) throw erro('modelo', T('Este servidor não informa a lista de modelos. Escreva o nome de pelo menos um e teste de novo.'), { provId, detalhe: e.detalhe });
      const r = await chamar(ctx, '/chat/completions', { corpo: { model: prov.modelosReserva[0].id, messages: [{ role: 'user', content: 'oi' }], max_tokens: 1 }, primeiro: 60000 }); try { await r.body.cancel(); } catch (x) { /* já lido */ }
      return [];
    }
  }

  /* ---------- imagens e saldo ---------- */
  async function gerarImagem(ctx) {
    const { provId, modelo, texto, tamanho, imagens = [], sinal } = ctx, op = { primeiro: 180000 };
    if (provId === 'openrouter') {
      if (imagens.length || (ctx.info.tipo === 'chat' && ctx.info.imagem)) { // editar uma imagem, ou modelo que conversa e desenha
        const c = [{ type: 'text', text: texto }, ...imagens.map(p => ({ type: 'image_url', image_url: { url: X.dataUrl(p) } }))];
        const r = await (await chamar(ctx, '/chat/completions', Object.assign({ corpo: { model: modelo, messages: [{ role: 'user', content: c }], modalities: ctx.info.tipo === 'chat' ? ['image', 'text'] : ['image'] } }, op))).json();
        if (r.error) throw X.erroDoCorpo(provId, r, 200); const m = ((r.choices || [])[0] || {}).message || {}; return (m.images || []).map(i => X.deDataUrl((i.image_url || {}).url)).filter(Boolean);
      }
      const corpo = { model: modelo, prompt: texto, n: 1 }; if (tamanho) /^\d+:\d+$/.test(tamanho) ? (corpo.aspect_ratio = tamanho) : (corpo.size = tamanho);
      const j = await (await chamar(ctx, '/images', Object.assign({ corpo }, op))).json(); if (j.error) throw X.erroDoCorpo(provId, j, 200);
      return (j.data || []).map(d => ({ mime: d.media_type || 'image/png', dados: d.b64_json }));
    }
    if (imagens.length) throw erro('formato', X.nomes(ctx.prov).quem + T(' não edita imagens por aqui. Descreva a imagem sem anexo.'), { provId });
    const corpo = { model: modelo, prompt: texto, n: 1, response_format: 'b64_json' }; if (/^\d+x\d+$/.test(tamanho || '')) corpo.size = tamanho;
    const j = await (await chamar(ctx, '/images/generations', Object.assign({ corpo }, op))).json(), saida = [];
    for (const d of j.data || []) {
      if (d.b64_json) saida.push({ mime: d.media_type || 'image/png', dados: d.b64_json });
      else if (/^https:\/\//.test(d.url || '')) { const b = await (await pedir(d.url, { provId, sinal, primeiro: 60000 })).blob(); saida.push({ mime: b.type || 'image/png', dados: await CA.util.base64(b) }); }
    }
    return saida;
  }
  async function saldo(ctx) {
    if (ctx.provId === 'openrouter') {
      const d = (await lerJson(ctx, '/key')).data || {}, f = d.free_model_daily_requests, det = [];
      if (d.usage != null) det.push(CA.util.usd(d.usage) + T(' usados com esta chave.'));
      if (d.limit_remaining == null) det.push(T('Esta chave não tem limite de gasto.'));
      if (f && f.limit) det.push(f.used + T(' de ') + f.limit + T(' pedidos grátis hoje.'));
      return { valor: d.limit_remaining ?? null, moeda: 'USD', detalhe: det.join(' '), usado: d.usage ?? null };
    }
    if (ctx.provId === 'deepseek') {
      const j = await lerJson(ctx, '/user/balance'), l = j.balance_infos || [], b = l.find(x => +x.total_balance > 0) || l[0]; if (!b) return null;
      return { valor: +b.total_balance, moeda: b.currency, detalhe: j.is_available === false ? T('Sem crédito suficiente para usar a API.') : +b.granted_balance > 0 ? T('Inclui crédito de presente.') : '' };
    }
    return null;
  }

  CA.provedores.familia('compativel', { conversar, modelos, testar, gerarImagem, saldo });
  Object.assign(CA.provedores.uteis, { separador, lerUso, traduzirModelo: traduzir, cabecalhosCompativel: cabecalhos, chamarCompativel: chamar });
})(window.CA);
