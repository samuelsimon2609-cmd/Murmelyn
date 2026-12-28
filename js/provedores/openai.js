/* Murmelyn: família OpenAI (Responses API) e as peças que as três famílias nativas dividem.

   CA.provedores.nativo é usado também por anthropic.js e gemini.js, por isso este arquivo carrega antes deles.
   Extras no modelo, além do contrato: `criado` (ms), `temperatura` (falso = o modelo recusa ou ignora esse ajuste)
   e `voz` ('tempoReal' | 'fala' | 'transcricao') quando tipo é 'voz'.
   Extras na resposta: uso.buscas e uso.escrita (tokens gravados no cache). */
(function (CA) {
  'use strict';
  const U = CA.util, P = CA.provedores, X = P.uteis;

  /* ================= peças comuns ================= */

  const decodificar = dados => new TextDecoder().decode(Uint8Array.from(atob(dados), c => c.charCodeAt(0)));
  const TEXTUAL = /^text\/|json|xml|javascript|yaml|csv|x-sh/i;
  const ehPdf = p => p.mime === 'application/pdf' || /\.pdf$/i.test(p.nome || '');

  /* Avisa uma vez só cada coisa durante a mesma resposta */
  function avisador(aoEvento) { const ja = new Set(); return texto => { if (!ja.has(texto)) { ja.add(texto); aoEvento({ tipo: 'aviso', texto }); } }; }

  const MARCAS = / \[\d+\]\(https?:[^)\s]+\)/g; // marcas de fonte de respostas antigas: só gastariam tokens e o modelo passaria a imitar

  /* Regras de histórico que valem para as três APIs: começa pela pessoa, sem turnos seguidos do mesmo papel, sem texto
     vazio e sem raciocínio antigo (as APIs recusam ou ignoram pensamento fora da conversa em que nasceu).
     Nenhuma aceita imagem numa fala do assistente. A última que ele criou segue junto com a fala seguinte da pessoa,
     assim "agora deixe azul" funciona; as mais velhas viram só uma nota. */
  function preparar(mensagens) {
    const temImagem = m => m.papel === 'assistant' && m.partes.some(p => p.tipo === 'imagem');
    const ultima = mensagens.reduce((a, m, i) => temImagem(m) ? i : a, -1), r = []; let levar = [];
    mensagens.forEach((m, i) => {
      let partes = m.partes.filter(p => p && (p.tipo !== 'texto' || String(p.texto || '').trim()));
      if (m.papel === 'assistant') {
        if (i === ultima) levar = partes.filter(p => p.tipo === 'imagem');
        const texto = partes.filter(p => p.tipo === 'texto').map(p => p.texto).join('\n\n').replace(MARCAS, '').trimEnd();
        partes = [{ tipo: 'texto', texto: texto || (temImagem(m) ? '[Imagem criada]' : '') }].filter(p => p.texto);
      } else {
        /* anexos antes do texto: é a ordem que os provedores recomendam */
        partes = [...levar, ...partes.filter(p => p.tipo !== 'texto'), ...partes.filter(p => p.tipo === 'texto')]; levar = [];
      }
      if (!partes.length) return;
      const antes = r[r.length - 1];
      if (antes && antes.papel === m.papel) antes.partes.push(...partes); else r.push({ papel: m.papel, partes });
    });
    if (r.length && r[0].papel === 'assistant') r.unshift({ papel: 'user', partes: [{ tipo: 'texto', texto: '(início da conversa)' }] });
    return r;
  }

  /* Transforma as partes de uma fala nos blocos da API. `pecas` diz como cada família escreve:
     {texto(t), imagem(p, mime), pdf(p), audio(p), outro(p)}; quem devolve null deixa a parte de fora, com aviso. */
  function converter(partes, pecas, { info, avisar, imagens }) {
    const r = [], por = b => { if (b) r.push(b); return !!b; };
    for (const p of partes) {
      const nome = p.nome ? '"' + p.nome + '"' : '';
      if (p.tipo === 'texto') por(pecas.texto(p.texto));
      else if (p.tipo === 'imagem') {
        const mime = String(p.mime || 'image/png').toLowerCase().replace('image/jpg', 'image/jpeg');
        if (info.certo && info.ve === false) avisar(T('Este modelo não vê imagens. Mandei só o texto.'));
        else if (!imagens.test(mime)) avisar('A imagem ' + (nome || 'anexada') + T(' está num formato que este modelo não lê. Use PNG ou JPEG.'));
        else por(pecas.imagem(p, mime));
      } else if (p.tipo === 'audio') {
        if (!(p.dados && pecas.audio && por(pecas.audio(p)))) { if (String(p.texto || '').trim()) por(pecas.texto(p.texto)); else avisar(T('Este modelo não ouve áudio. Transcreva o áudio ou use o Gemini.')); }
      } else if (p.tipo === 'arquivo') {
        const texto = p.texto || (p.dados && TEXTUAL.test(p.mime || '') ? decodificar(p.dados) : '');
        if (p.dados && ehPdf(p) && !(info.certo && info.pdf === false) && por(pecas.pdf(p))) continue;
        if (texto) por(pecas.texto(X.textoArquivo(Object.assign({}, p, { texto }))));
        else if (!(p.dados && pecas.outro && por(pecas.outro(p)))) avisar(T('Este modelo não abre o arquivo ') + nome + T('. Mande em PDF ou copie o texto.'));
      }
    }
    return r;
  }

  /* O limite de saída das APIs conta também o raciocínio. Sem esta folga, um limite pequeno acaba antes da primeira
     palavra. O valor que a pessoa escolheu continua valendo para o texto. */
  const FOLGA = { none: 0, minimal: 1024, low: 4096, auto: 16000, medium: 16000, high: 32000, xhigh: 48000, max: 64000 };
  const limite = (pedido, nivel, saidaMax) => Math.min(Math.max(16, Math.round(pedido)) + (FOLGA[nivel] ?? 16000), saidaMax || Infinity);

  /* ---------- pedido que se conserta sozinho ----------
     Cada modelo recusa parâmetros diferentes. Num 400 que cita um campo opcional, tira o campo e tenta mais UMA vez.
     opcionais = [{campo:'reasoning.summary', cita:/regex da mensagem/, quando(erro), trocar(valor) -> novo valor|undefined, aviso}] */
  const ler = (o, c) => c.split('.').reduce((x, k) => x == null ? undefined : x[k], o);
  function trocar(o, c, valor) {
    const k = c.split('.'), fim = k.pop(), pai = k.length ? ler(o, k.join('.')) : o; if (!pai) return;
    if (valor === undefined) delete pai[fim]; else pai[fim] = valor;
    if (k.length && !Object.keys(pai).length) trocar(o, k.join('.'), undefined);
  }
  const recusados = new Map(); // o que cada modelo já recusou nesta aba, para não errar de novo a cada mensagem
  CA.bus.on('chaves', ({ provId }) => { for (const k of recusados.keys()) if (k.startsWith(provId + '|')) recusados.delete(k); });
  async function pedirAjustando(url, o, opcionais, avisar) {
    const id = o.provId + '|' + o.modelo, corpo = o.corpo;
    const tirar = op => { trocar(corpo, op.campo, op.trocar ? op.trocar(ler(corpo, op.campo)) : undefined); if (op.aoTirar) op.aoTirar(o); };
    /* campo que pode trocar de valor é lembrado junto com o valor: recusar 'none' não é recusar 'high' */
    const nota = op => op.campo + (op.trocar ? '=' + ler(corpo, op.campo) : ''), sabidos = recusados.get(id) || new Set();
    for (const op of opcionais) if (ler(corpo, op.campo) !== undefined && sabidos.has(nota(op))) { tirar(op); if (op.aviso) avisar(op.aviso); }
    try { return await X.pedir(url, o); } catch (e) {
      if (!e || !e.status || e.status === 404 || ['chave', 'saldo', 'contexto'].includes(e.codigo)) throw e;
      const recusa = e.status === 400 || e.status === 422;
      const op = opcionais.find(q => ler(corpo, q.campo) !== undefined && ((recusa && ((e.param && (e.param === q.campo || e.param.startsWith(q.campo + '.') || e.param.startsWith(q.campo + '['))) || (!e.param && q.cita.test(e.detalhe)))) || (q.quando && q.quando(e))));
      if (!op) throw e;
      if (recusa) recusados.set(id, sabidos.add(nota(op)));
      tirar(op);
      const r = await X.pedir(url, o); if (op.aviso) avisar(op.aviso); // só avisa se o segundo pedido passou
      return r;
    }
  }

  /* Região só para a busca trazer resultado do lugar certo. Vem do idioma e do relógio, nunca da localização. */
  function lugar() {
    const r = { type: 'approximate' }, pais = /-([A-Z]{2})\b/.exec(navigator.language || '');
    if (pais) r.country = pais[1];
    try { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; if (z && z.includes('/')) r.timezone = z; } catch (e) { /* sem fuso */ }
    return r;
  }

  /* '1:1', '16:9', '1536x1024', 'quadrada', 'larga', 'alta' -> largura dividida por altura; 'auto' ou vazio -> null */
  function proporcao(t) {
    t = U.semAcento(t).trim(); const n = { quadrada: 1, quadrado: 1, larga: 1.5, paisagem: 1.5, alta: 2 / 3, retrato: 2 / 3 }[t]; if (n) return n;
    const m = /^(\d+(?:\.\d+)?)\s*[:x]\s*(\d+(?:\.\d+)?)$/.exec(t); return m && +m[1] && +m[2] ? m[1] / m[2] : null;
  }

  /* Fontes citadas ganham número. A marca é um link comum em markdown, então aparece clicável em qualquer lugar */
  const marca = (n, url) => ' [' + n + '](' + String(url).replace(/[\s<>]/g, encodeURIComponent).replace(/\(/g, '%28').replace(/\)/g, '%29') + ')';

  /* Custo em dólar com o que a conta do registro não vê: gravação de cache (1,25x a entrada) e taxa por busca */
  function custear(preco, uso, porBusca = 0) {
    if (!preco || typeof preco.entrada !== 'number') return null;
    let p = X.precoAgora(preco); if (p.longo && uso.entrada > p.longo.acima) p = Object.assign({}, p, p.longo);
    const escrita = uso.escrita || 0, cheia = Math.max(0, uso.entrada - uso.cache - escrita);
    return (cheia * p.entrada + uso.cache * (p.cache ?? p.entrada) + escrita * p.entrada * 1.25 + uso.saida * p.saida) / 1e6 + (uso.buscas || 0) * porBusca;
  }

  const erro = (ctx, codigo, texto, detalhe) => new CA.ErroIA(codigo, texto, { provId: ctx.provId, detalhe: detalhe || '' });
  const caiu = ctx => erro(ctx, 'rede', T('A conexão caiu no meio da resposta. Tente continuar ou refazer.'), T('O fluxo terminou sem o aviso de fim.'));
  const barrado = (ctx, detalhe) => erro(ctx, 'filtro', X.nomes(ctx.prov).quem + T(' barrou este pedido pelas regras de conteúdo. Reescreva o pedido ou use outro modelo.'), detalhe);
  const SEM_ESPACO = T('O limite de tokens acabou antes de sair algum texto. Aumente o limite ou baixe o raciocínio.');
  const SEM_FERRAMENTAS = T('Este modelo não aceitou as ferramentas nem a busca na web. Respondi sem elas.');
  const SEM_BUSCA = T('Este modelo não aceitou a busca na web. Respondi sem buscar.');
  const recente = ms => !!ms && Date.now() - ms < 45 * 864e5;

  P.nativo = { avisador, preparar, converter, limite, pedirAjustando, lugar, proporcao, marca, custear, erro, caiu, barrado, recente, SEM_ESPACO, SEM_BUSCA };

  /* ================= OpenAI ================= */

  const cabecalhos = c => Object.assign({ Authorization: 'Bearer ' + c.chave }, X.cabecalhosExtras(c.prov));

  /* Níveis de raciocínio aceitos por id. Vazio = modelo que não pensa */
  function niveisDe(id) {
    if (/-pro(-|$)/.test(id)) return ['medium', 'high', 'xhigh'];
    if (/^o\d/.test(id)) return ['low', 'medium', 'high'];
    if (/astra|gpt-6\.[1-9]-sol/.test(id)) return ['low', 'medium', 'high', 'xhigh', 'max'];
    if (/^gpt-6/.test(id)) return ['none', 'low', 'medium', 'high', 'xhigh', 'max'];
    if (/^gpt-5/.test(id)) return ['none', 'low', 'medium', 'high', 'xhigh'];
    if (/^gpt-([7-9]|\d\d)/.test(id)) return ['low', 'medium', 'high'];
    return [];
  }

  const FORA = /embedding|moderation|sora|dall-e|gpt-live|audio|translate|search|babbage|davinci|instruct|cyber|daybreak|rosalind|healthcare|codex|computer-use|deep-research/i;
  function descrever(m, ids) {
    const id = m.id, criado = (m.created || 0) * 1000, base = { id, criado, novo: recente(criado) };
    if (m.shutdown_date && new Date(m.shutdown_date) <= new Date()) return null;
    /* versão com data só interessa quando o nome curto não existe */
    const semData = id.replace(/-\d{4}-\d{2}-\d{2}$/, ''); if (semData !== id && ids.has(semData)) return null;
    if (FORA.test(id)) return null;
    if (/^gpt-realtime(-\d|-mini|$)/.test(id)) return Object.assign(base, { tipo: 'voz', voz: 'tempoReal' });
    if (/tts/.test(id)) return Object.assign(base, { tipo: 'voz', voz: 'fala' });
    if (/transcribe|whisper/.test(id)) return Object.assign(base, { tipo: 'voz', voz: 'transcricao' });
    if (/^gpt-image-/.test(id)) return Object.assign(base, { tipo: 'imagem', imagem: true, ve: true });
    if (!/^(gpt-|o\d|chat-latest|chatgpt-|ft:)/.test(id)) return null;
    const niveis = niveisDe(id), ve = !/^o[13]-mini|gpt-3|gpt-4(-\d|$)/.test(id), n6 = /^gpt-6/.test(id);
    return Object.assign(base, { tipo: 'chat', ve, pdf: ve, pensa: niveis.length > 0, niveis, temperatura: !niveis.length || niveis.includes('none'), ctx: n6 ? 1050000 : null, saidaMax: n6 ? 128000 : null });
  }
  async function modelos(c) {
    const r = await X.pedir(c.prov.base + '/models', { provId: c.provId, cabecalhos: cabecalhos(c), sinal: c.sinal }), l = (await r.json()).data || [];
    const ids = new Set(l.map(m => m.id)); return l.map(m => descrever(m, ids)).filter(Boolean);
  }
  async function testar(c) {
    try { return await modelos(c); } catch (e) {
      /* chave restrita sem permissão de listar modelos ainda serve para conversar: a lista vem da reserva */
      if (e.status === 403 && /scope|api\.model\.read/i.test(e.detalhe)) return [];
      throw e;
    }
  }

  const ESCRITORIO = /\.(docx?|rtf|odt|pptx?|xlsx?|csv|tsv)$/i;
  const PECAS = {
    texto: t => ({ type: 'input_text', text: t }),
    imagem: (p, mime) => ({ type: 'input_image', image_url: X.dataUrl({ mime, dados: p.dados }), detail: 'auto' }),
    pdf: p => ({ type: 'input_file', filename: p.nome || 'arquivo.pdf', file_data: X.dataUrl({ mime: 'application/pdf', dados: p.dados }) }),
    outro: p => ESCRITORIO.test(p.nome || '') ? { type: 'input_file', filename: p.nome, file_data: X.dataUrl(p) } : null
  };
  const OPCIONAIS = [
    { campo: 'reasoning.summary', cita: /summar|organization must be verified/i, quando: e => /verif/i.test(e.detalhe) && /summar/i.test(e.detalhe) },
    { campo: 'reasoning.effort', cita: /effort/i, trocar: v => v === 'none' ? 'low' : undefined },
    { campo: 'reasoning', cita: /reasoning/i },
    { campo: 'temperature', cita: /temperature/i },
    { campo: 'max_output_tokens', cita: /max_output_tokens/i },
    { campo: 'include', cita: /\binclude\b/i },
    { campo: 'tools', cita: /web_search|\btools?\b/i, aviso: SEM_FERRAMENTAS, aoTirar: o => { delete o.corpo.include; } }
  ];

  function montar(c, avisar) {
    const { info, params } = c, niveis = info.niveis && info.niveis.length ? info.niveis : niveisDe(c.modelo);
    const pedido = X.nivel(params.raciocinio), nivel = X.nivelPara({ niveis }, pedido);
    const corpo = { model: c.modelo, stream: true, store: false };
    if (c.sistema.trim()) corpo.instructions = c.sistema;
    corpo.input = preparar(c.mensagens).map(m => ({ role: m.papel, content: m.papel === 'assistant' ? m.partes.map(p => ({ type: 'output_text', text: p.texto })) : converter(m.partes, PECAS, { info, avisar, imagens: /^image\/(png|jpeg|webp|gif)$/ }) })).filter(m => m.content.length);
    if (niveis.length) {
      corpo.reasoning = {}; if (nivel !== 'auto') corpo.reasoning.effort = nivel;
      /* quem desligou o raciocínio num modelo que sempre pensa não quer ver o resumo */
      if (pedido !== 'none') corpo.reasoning.summary = 'auto';
    }
    if (params.temperatura != null && (!niveis.length || nivel === 'none')) corpo.temperature = params.temperatura;
    if (params.maxTokens) corpo.max_output_tokens = limite(params.maxTokens, niveis.length ? nivel : 'none', info.saidaMax);
    if (params.busca) { corpo.tools = [{ type: 'web_search', user_location: lugar() }]; corpo.include = ['web_search_call.action.sources']; }
    if ((params.ferramentas || []).length) { corpo.tools = (corpo.tools || []).concat(params.ferramentas.map(f => ({ type: 'function', name: f.nome, description: f.descricao, parameters: f.esquema, strict: false }))); if (niveis.length) corpo.include = (corpo.include || []).concat('reasoning.encrypted_content'); }
    return corpo;
  }

  async function conversar(c) {
    if (c.info.tipo === 'imagem' || /^gpt-image-/.test(c.modelo)) return desenharNaConversa(c);
    const { aoEvento } = c, avisar = avisador(aoEvento), corpo = montar(c, avisar);
    if (!corpo.input.length) throw erro(c, 'formato', T('Este modelo não lê o que você anexou. Escreva uma mensagem ou troque de modelo.'));
    const avisosDe = { provId: c.provId, modelo: c.modelo, cabecalhos: cabecalhos(c), corpo, sinal: c.sinal, primeiro: c.tempo && c.tempo.primeiro }; let usou = false, uso = null;
    for (;;) {
    const r = await pedirAjustando(c.prov.base + '/responses', avisosDe, OPCIONAIS, avisar), pedidas = [], itens = [];
    const textos = new Map(), consultadas = []; let citadas = 0, final = null, algum = false, pensou = false, recusa = '', buscas = 0;
    const escrever = delta => { if (delta) { algum = true; aoEvento({ tipo: 'texto', delta }); } };
    await X.lerSSE(r, e => {
      const k = e.item_id + '/' + (e.content_index || 0);
      switch (e.type) {
        case 'response.output_text.delta': textos.set(k, (textos.get(k) || '') + e.delta); escrever(e.delta); break;
        case 'response.reasoning_summary_part.added': if (pensou) aoEvento({ tipo: 'pensamento', delta: '\n\n' }); break;
        case 'response.reasoning_summary_text.delta': if (e.delta) { pensou = true; aoEvento({ tipo: 'pensamento', delta: e.delta }); } break;
        case 'response.refusal.delta': recusa += e.delta || ''; escrever(e.delta); break;
        case 'response.output_item.added':
          if (e.item && e.item.type === 'message' && algum) escrever('\n\n');
          if (e.item && e.item.type === 'web_search_call') aoEvento({ tipo: 'busca', consulta: '' });
          break;
        case 'response.output_item.done': {
          if (e.item) { itens.push(e.item); if (e.item.type === 'function_call') pedidas.push(e.item); }
          const a = e.item && e.item.type === 'web_search_call' && e.item.action; if (!a) break;
          if (a.type === 'search') { buscas++; const q = a.queries && a.queries.length ? a.queries : a.query ? [a.query] : []; q.forEach(consulta => aoEvento({ tipo: 'busca', consulta })); }
          for (const s of a.sources || []) if (s.url) consultadas.push(s.url);
          break;
        }
        case 'response.output_text.annotation.added': {
          const a = e.annotation || {}; if (a.type !== 'url_citation') break;
          citadas++; aoEvento({ tipo: 'fonte', titulo: a.title || '', url: a.url, trecho: trechoCitado(textos.get(k) || '', a) }); break;
        }
        case 'response.completed': case 'response.incomplete': final = e.response || {}; return false; // nada útil vem depois
      }
    }, c.sinal, Object.assign({ provId: c.provId }, c.tempo));
    if (!final) throw caiu(c);
    if (!citadas) [...new Set(consultadas)].slice(0, 8).forEach(url => aoEvento({ tipo: 'fonte', titulo: '', url, trecho: '' }));
    uso = lerUso(final.usage, buscas); if (uso) { uso.custo = custear(c.info.preco, uso, .01); aoEvento({ tipo: 'uso', uso }); }
    if (pedidas.length && c.usarFerramentas) {
      const saida = await c.usarFerramentas(pedidas.map(x => X.chamada(x.call_id, x.name, x.arguments)));
      if (!saida) { avisar(T('Parei aqui: foram ferramentas demais numa resposta só. Peça para continuar.')); return { uso, fim: 'ok' }; }
      usou = true; corpo.input = corpo.input.concat(itens.filter(x => /^(reasoning|message|function_call|web_search_call)$/.test(x.type)).map(x => { const y = Object.assign({}, x); delete y.status; return y; }), saida.map(x => ({ type: 'function_call_output', call_id: x.id, output: (x.erro ? T('Erro: ') : '') + x.texto })));
      continue;
    }
    const motivo = final.status === 'incomplete' || final.incomplete_details ? (final.incomplete_details || {}).reason : '';
    if (motivo && motivo !== 'max_output_tokens' && !algum) throw barrado(c, motivo);
    if (motivo === 'max_output_tokens' && !algum) avisar(SEM_ESPACO);
    if (!motivo && !algum && !recusa && !usou) throw erro(c, 'servidor', X.nomes(c.prov).quem + T(' terminou sem escrever nada. Tente de novo.'), T('Resposta vazia.'));
    return { uso, fim: motivo === 'max_output_tokens' ? 'tamanho' : motivo || recusa ? 'filtro' : 'ok' };
    }
  }

  /* O intervalo da citação costuma cobrir o próprio link. Nesse caso o trecho útil é a frase que vem antes dele */
  function trechoCitado(texto, a) {
    const s = texto.slice(a.start_index, a.end_index).trim(); if (s && !/https?:|\]\(/.test(s)) return s.slice(0, 300);
    return texto.slice(0, a.start_index).split(/\n/).pop().replace(/\(?\[[^\]]*\]\([^)]*\)\)?/g, '').trim().split(/(?<=[.!?])\s+/).pop().slice(-300);
  }
  function lerUso(u, buscas = 0) {
    if (!u) return null; const e = u.input_tokens_details || {};
    return { entrada: u.input_tokens || 0, cache: e.cached_tokens || 0, escrita: e.cache_write_tokens || 0, saida: u.output_tokens || 0, raciocinio: (u.output_tokens_details || {}).reasoning_tokens || 0, buscas, custo: null };
  }

  /* ---------- imagens ---------- */
  /* Lados múltiplos de 16, o maior com 1536: dentro dos limites da API para qualquer proporção até 3:1 */
  function medida(t) {
    const r = proporcao(t); if (!r) return 'auto'; if (Math.abs(r - 1) < .02) return '1024x1024';
    const q = Math.min(3, Math.max(1 / 3, r)), curto = Math.ceil(1536 / (q > 1 ? q : 1 / q) / 16) * 16;
    return q > 1 ? '1536x' + curto : curto + 'x1536';
  }
  const emBlob = p => new Blob([Uint8Array.from(atob(p.dados), ch => ch.charCodeAt(0))], { type: p.mime || 'image/png' });
  async function desenhar(c, texto, imagens) {
    const corpo = { model: c.modelo || 'gpt-image-2.6-flare', prompt: String(texto).slice(0, 32000), size: medida(c.tamanho), quality: 'auto', output_format: 'webp', output_compression: 90, n: 1 };
    let r; const o = { provId: c.provId, modelo: corpo.model, cabecalhos: cabecalhos(c), sinal: c.sinal, primeiro: 300000 };
    if (imagens.length) {
      const f = new FormData(); for (const [k, v] of Object.entries(corpo)) f.append(k, String(v));
      imagens.slice(0, 16).forEach((p, i) => f.append('image[]', emBlob(p), 'imagem' + (i + 1) + '.' + (/(jpe?g|webp)/.exec(p.mime || '') || ['png'])[0]));
      r = await X.pedir(c.prov.base + '/images/edits', Object.assign(o, { corpo: f }));
    } else r = await pedirAjustando(c.prov.base + '/images/generations', Object.assign(o, { corpo }), [{ campo: 'size', cita: /\bsize\b/i }, { campo: 'output_compression', cita: /compression/i }, { campo: 'quality', cita: /quality/i }], () => {});
    const j = await r.json(), mime = 'image/' + (j.output_format || 'webp');
    const uso = lerUso(j.usage);
    if (uso) {
      const d = (j.usage.input_tokens_details || {}), foto = d.image_tokens || 0;
      uso.custo = ((uso.entrada - foto) * 5 + foto * 8 + uso.saida * 30) / 1e6; // preço da família gpt-image-2.x
    }
    return { imagens: (j.data || []).filter(x => x.b64_json).map(x => ({ mime, dados: x.b64_json })), uso };
  }
  /* Modelo de imagem escolhido na conversa: a última fala vira a descrição, e imagens dela viram a base da edição */
  async function desenharNaConversa(c) {
    const m = preparar(c.mensagens).pop(), texto = m.partes.filter(p => p.tipo === 'texto').map(p => p.texto).join('\n\n');
    if (!texto) throw erro(c, 'formato', T('Descreva a imagem que você quer.'));
    const r = await desenhar(c, texto, m.partes.filter(p => p.tipo === 'imagem' && p.dados));
    if (!r.imagens.length) throw barrado(c, T('Nenhuma imagem na resposta.'));
    r.imagens.forEach(i => c.aoEvento({ tipo: 'imagem', mime: i.mime, dados: i.dados })); if (r.uso) c.aoEvento({ tipo: 'uso', uso: r.uso });
    return { uso: r.uso, fim: 'ok' };
  }

  P.familia('openai', { conversar, modelos, testar, gerarImagem: async c => (await desenhar(c, c.texto, c.imagens || [])).imagens, saldo: async () => null }); // a API não mostra saldo para chave comum
})(window.CA);
