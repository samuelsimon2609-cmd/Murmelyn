/* Murmelyn: família Google Gemini, pela API nativa (streamGenerateContent). A compatível com OpenAI perde as fontes da busca
   e recusa parte das chaves novas.
   Extras no modelo: `ouve` (aceita áudio), `voz`, `criado`, `temperatura` (ver openai.js).
   Extras na resposta: `textoFinal`, o texto com as marcas de fonte (o Google só diz onde elas entram no fim do fluxo),
   e `sugestoesBusca`, o HTML de sugestões que o Google pede para mostrar junto. É conteúdo de fora: só dentro de iframe com sandbox. */
(function (CA) {
  'use strict';
  const P = CA.provedores, X = P.uteis, N = P.nativo;
  const BMA = ['low', 'medium', 'high'];

  /* preco, grátis e níveis por modelo. Ordem importa: a primeira regra que casa vale */
  const p = (entrada, saida, mais) => Object.assign({ entrada, saida, cache: null }, mais);
  const JANEIRO = { mudanca: { em: '2027-01-01', entrada: 1.5, saida: 7.5, cache: .15 } };
  const REGRAS = [
    [/^gemini-helium/, { niveis: ['minimal', ...BMA, 'xhigh'], preco: p(1.5, 7.5), gratis: true, novo: true }],
    [/^gemini-4-hydrogen/, { niveis: [...BMA, 'xhigh'], preco: p(1.5, 7.5), gratis: true, resumo: 'A geração anterior ao Helium.' }],
    [/^gemini-4-neon/, { niveis: [...BMA, 'xhigh'], preco: p(3, 15) }],
    [/^gemini-4-carbon/, { niveis: BMA, preco: p(4, 20) }],
    [/^gemini-3\.8-flash/, { niveis: BMA, preco: p(.75, 3.75, { ...JANEIRO, cache: .075 }), gratis: true }],
    [/^gemini-3\.6-flash/, { niveis: ['minimal', ...BMA], preco: p(.75, 3.75, JANEIRO), gratis: true }],
    [/^gemini-3\.5-flash-lite/, { niveis: ['minimal', ...BMA], preco: p(.3, 2.5, { cache: .03 }), gratis: true, temperatura: true }],
    [/^gemini-3\.1-flash-lite/, { niveis: ['minimal', ...BMA], preco: p(.25, 1.5, { cache: .025 }), gratis: true, temperatura: true }],
    [/^gemini-3-flash/, { niveis: ['minimal', ...BMA], preco: p(.5, 3), gratis: true, temperatura: true }],
    [/^gemini-3\.1-pro/, { niveis: BMA, preco: p(2, 12, { longo: { acima: 200000, entrada: 4, saida: 18 } }), temperatura: true }],
    [/^gemini-2\.5-flash-lite/, { orcamento: true, niveis: ['none', ...BMA], preco: p(.1, .4), gratis: true, temperatura: true }],
    [/^gemini-2\.5/, { orcamento: true, niveis: ['none', ...BMA], temperatura: true }],
    [/^gemma/, { niveis: [], gratis: true, temperatura: true, busca: false }]
  ];
  const regra = id => (REGRAS.find(([re]) => re.test(id)) || [0, null])[1];
  const ORCAMENTO = { none: 0, low: 1024, medium: 8192, high: 24576 };
  const FORA = /embedding|robotics|lyria|veo|imagen|omni|genie|decision|deep-research|antigravity|computer-use|aqa|duplex|translate/;
  const MORTOS = /^gemini-(1|2\.0|2\.5-(pro|flash)(-\d|-preview|$)|4-argon)/; // desligados, ou o Google responde com outro modelo no lugar
  const ehImagem = id => /-image(-|$)|nano-banana/.test(id);

  const cabecalhos = c => Object.assign({ 'x-goog-api-key': c.chave }, X.cabecalhosExtras(c.prov));
  const caminho = id => id.includes('/') ? id : 'models/' + encodeURIComponent(id);

  function descrever(m) {
    const id = String(m.name || '').replace(/^models\//, ''), faz = m.supportedGenerationMethods || [], base = { id, nome: m.displayName || '', ctx: m.inputTokenLimit || null, saidaMax: m.outputTokenLimit || null };
    if (!id || FORA.test(id) || MORTOS.test(id)) return null;
    if (/transcribe/.test(id)) return Object.assign(base, { tipo: 'voz', voz: 'transcricao' });
    if (faz.includes('bidiGenerateContent') || /-live(-|$)/.test(id)) return Object.assign(base, { tipo: 'voz', voz: 'tempoReal', gratis: true });
    if (/-tts(-|$)/.test(id)) return Object.assign(base, { tipo: 'voz', voz: 'fala' });
    if (!faz.includes('generateContent')) return null;
    if (ehImagem(id)) return Object.assign(base, { tipo: 'imagem', imagem: true, ve: true });
    const g = regra(id) || {}, gemini = !/^gemma/.test(id), niveis = g.niveis || (m.thinking ? BMA : []);
    return Object.assign(base, { tipo: 'chat', resumo: g.resumo || '', preco: g.preco || null, gratis: !!g.gratis, novo: !!g.novo, ve: true, pdf: gemini, ouve: gemini, pensa: niveis.length > 0, niveis, busca: g.busca !== false && gemini, temperatura: !!g.temperatura });
  }
  async function modelos(c) {
    const r = []; let pagina = '';
    for (let i = 0; i < 10; i++) {
      const j = await (await X.pedir(c.prov.base + '/models?pageSize=1000' + (pagina ? '&pageToken=' + encodeURIComponent(pagina) : ''), { provId: c.provId, cabecalhos: cabecalhos(c), sinal: c.sinal })).json();
      r.push(...(j.models || [])); pagina = j.nextPageToken; if (!pagina) break;
    }
    return r.map(descrever).filter(Boolean);
  }

  const dado = (mimeType, data) => ({ inlineData: { mimeType, data } });
  const TIPO_SOM = { 'audio/mp4': 'audio/m4a', 'audio/x-m4a': 'audio/m4a', 'audio/x-wav': 'audio/wav', 'audio/wave': 'audio/wav', 'audio/mp3': 'audio/mpeg' };
  const som = q => { const m = String(q.mime || 'audio/webm').split(';')[0].trim().toLowerCase(); return dado(TIPO_SOM[m] || m, q.dados); }; // a API não aceita ";codecs="
  const PECAS = {
    texto: text => ({ text }), imagem: (q, mime) => dado(mime, q.dados), pdf: q => dado('application/pdf', q.dados), audio: som,
    outro: q => /^audio\//.test(q.mime || '') ? som(q) : /^video\//.test(q.mime || '') ? dado(q.mime.split(';')[0], q.dados) : null
  };
  const SEM_BUSCA_GRATIS = T('O Google recusou a busca na web com esta chave. No plano grátis ela não funciona neste modelo. Respondi sem buscar.');
  const OPCIONAIS = [
    { campo: 'generationConfig.thinkingConfig', cita: /thinking|thought/i },
    { campo: 'systemInstruction', cita: /system.?instruction|developer instruction/i, aoTirar: o => { const s = o.instrucao, m = o.corpo.contents[0]; if (s && m) m.parts.unshift({ text: s }); } },
    /* na chave grátis a recusa pode vir como 403 ou como 429 sem tempo de espera; o limite de ritmo comum diz quanto esperar */
    { campo: 'tools', cita: /search|grounding|\btools?\b/i, aviso: T('O Google recusou a busca ou as ferramentas com esta chave ou neste modelo. Respondi sem elas.'), quando: e => e.status === 403 || (e.status === 429 && (/search|grounding/i.test(e.detalhe) || !e.esperar)) },
    { campo: 'store', cita: /\bstore\b/i },
    { campo: 'generationConfig.temperature', cita: /temperature/i },
    { campo: 'generationConfig.maxOutputTokens', cita: /max_?output_?tokens/i },
    { campo: 'generationConfig.imageConfig', cita: /image_?config|aspect|image_?size/i }
  ];

  function montar(c, avisar) {
    const { info, params } = c, g = regra(c.modelo) || {}, imagem = info.tipo === 'imagem' || ehImagem(c.modelo), cfg = {};
    const corpo = { contents: N.preparar(c.mensagens).map(m => ({ role: m.papel === 'assistant' ? 'model' : 'user', parts: N.converter(m.partes, PECAS, { info, avisar, imagens: /^image\/(png|jpeg|webp|bmp|gif|heic|heif|avif)$/ }) })).filter(m => m.parts.length), generationConfig: cfg, store: false };
    if (c.sistema.trim() && !imagem) corpo.systemInstruction = { parts: [{ text: c.sistema }] };
    if (imagem) { cfg.responseModalities = ['TEXT', 'IMAGE']; const r = razao(c.tamanho); if (r) cfg.imageConfig = { aspectRatio: r }; return corpo; }
    const niveis = g.niveis || info.niveis || [], pedido = X.nivel(params.raciocinio), nivel = X.nivelPara({ niveis }, pedido);
    if (niveis.length) {
      const t = cfg.thinkingConfig = {}; if (pedido !== 'none') t.includeThoughts = true;
      if (nivel !== 'auto') { if (g.orcamento) t.thinkingBudget = ORCAMENTO[nivel]; else t.thinkingLevel = nivel; }
    }
    if (params.temperatura != null && g.temperatura) cfg.temperature = params.temperatura; // os mais novos ignoram ou recusam
    if (params.maxTokens) cfg.maxOutputTokens = N.limite(params.maxTokens, niveis.length ? nivel : 'none', info.saidaMax);
    if (params.busca && info.busca !== false) corpo.tools = [{ googleSearch: {} }];
    if ((params.ferramentas || []).length) { if (corpo.tools) avisar(T('O Google não junta a busca na web com as ferramentas aqui. Usei só as ferramentas.')); corpo.tools = [{ functionDeclarations: params.ferramentas.map(f => ({ name: f.nome, description: f.descricao, parametersJsonSchema: f.esquema })) }]; }
    return corpo;
  }

  const BARRADO = /^(SAFETY|RECITATION|BLOCKLIST|PROHIBITED_CONTENT|SPII|LANGUAGE|IMAGE_SAFETY|IMAGE_PROHIBITED_CONTENT|IMAGE_RECITATION|IMAGE_OTHER|NO_IMAGE)$/;

  async function conversar(c) {
    const { aoEvento } = c, avisar = N.avisador(aoEvento), corpo = montar(c, avisar);
    if (!corpo.contents.length) throw N.erro(c, 'formato', T('Este modelo não lê o que você anexou. Escreva uma mensagem ou troque de modelo.'));
    const o = { provId: c.provId, modelo: c.modelo, cabecalhos: cabecalhos(c), corpo, instrucao: c.sistema, sinal: c.sinal, primeiro: c.tempo && c.tempo.primeiro };
    let usou = false;
    for (;;) {
    const r = await N.pedirAjustando(c.prov.base + '/' + caminho(c.modelo) + ':streamGenerateContent?alt=sse', o, OPCIONAIS, avisar), partes = [];
    let texto = '', motivo = '', recado = '', bloqueio = '', uso = null, imagens = 0, sugestoes = ''; const pedacos = [], apoios = [], consultas = new Set();
    await X.lerSSE(r, e0 => {
      const e = Array.isArray(e0) ? e0[0] || {} : e0, k = (e.candidates || [])[0] || {}, g = k.groundingMetadata;
      if (e.promptFeedback && e.promptFeedback.blockReason) bloqueio = e.promptFeedback.blockReason;
      for (const q of (k.content || {}).parts || []) {
        partes.push(q);
        if (q.text) { if (q.thought) aoEvento({ tipo: 'pensamento', delta: q.text }); else { texto += q.text; aoEvento({ tipo: 'texto', delta: q.text }); } }
        else if (q.inlineData && q.inlineData.data && !q.thought) { imagens++; aoEvento({ tipo: 'imagem', mime: q.inlineData.mimeType || 'image/png', dados: q.inlineData.data }); }
      }
      if (g) {
        for (const q of g.webSearchQueries || []) if (!consultas.has(q)) { consultas.add(q); aoEvento({ tipo: 'busca', consulta: q }); }
        pedacos.push(...(g.groundingChunks || [])); // cada evento traz só os que ainda não vieram, e os índices valem para a lista inteira
        apoios.push(...(g.groundingSupports || []));
        if (g.searchEntryPoint && g.searchEntryPoint.renderedContent) sugestoes = g.searchEntryPoint.renderedContent;
      }
      if (k.finishReason && k.finishReason !== 'FINISH_REASON_UNSPECIFIED') { motivo = k.finishReason; recado = k.finishMessage || ''; }
      if (e.usageMetadata) uso = lerUso(e.usageMetadata);
    }, c.sinal, Object.assign({ provId: c.provId }, c.tempo));

    if (uso) aoEvento({ tipo: 'uso', uso });
    const pedidas = partes.filter(q => q.functionCall);
    if (pedidas.length && c.usarFerramentas) {
      const l = pedidas.map((q, i) => X.chamada(q.functionCall.id || 'g' + i, q.functionCall.name, q.functionCall.args || {})), s = await c.usarFerramentas(l);
      if (!s) { avisar(T('Parei aqui: foram ferramentas demais numa resposta só. Peça para continuar.')); return { uso, fim: 'ok' }; }
      /* as partes voltam inteiras: a assinatura do raciocínio mora nelas e o Google recusa sem ela */
      usou = true; corpo.contents = corpo.contents.concat({ role: 'model', parts: partes.filter(q => !q.thought || q.thoughtSignature) }, { role: 'user', parts: s.map((x, i) => ({ functionResponse: Object.assign(pedidas[i].functionCall.id ? { id: x.id } : {}, { name: x.nome, response: x.erro ? { error: x.texto } : { result: x.texto } }) })) });
      continue;
    }
    const nada = !texto && !imagens && !usou;
    if (nada && bloqueio) throw N.barrado(c, bloqueio);
    if (nada && BARRADO.test(motivo)) throw motivo === 'NO_IMAGE' ? N.erro(c, 'filtro', T('O Google não criou a imagem. Descreva de outro jeito.'), recado || motivo) : N.barrado(c, recado || motivo);
    if (!motivo && !bloqueio) throw N.caiu(c);
    if (nada && motivo !== 'MAX_TOKENS') throw N.erro(c, 'servidor', T('O Google terminou sem escrever nada. Tente de novo ou troque de modelo.'), recado || motivo);
    if (nada) avisar(N.SEM_ESPACO);
    const cit = citar(texto, pedacos, apoios); cit.fontes.forEach(f => aoEvento(f));
    const volta = { uso, fim: motivo === 'MAX_TOKENS' ? 'tamanho' : bloqueio || BARRADO.test(motivo) ? 'filtro' : 'ok' };
    if (cit.texto !== texto) volta.textoFinal = cit.texto;
    if (sugestoes) volta.sugestoesBusca = sugestoes;
    return volta;
    }
  }

  const lerUso = u => ({
    entrada: (u.promptTokenCount || 0) + (u.toolUsePromptTokenCount || 0), cache: u.cachedContentTokenCount || 0,
    saida: (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0), raciocinio: u.thoughtsTokenCount || 0, custo: null
  });

  /* Põe as marcas de fonte no texto. As posições vêm em BYTES de UTF-8: com acento, slice() do JavaScript erra o lugar.
     Insere de trás para frente para as posições que faltam continuarem certas. */
  function citar(texto, pedacos, apoios) {
    const webs = pedacos.map(k => k.web || k.retrievedContext || {}), numero = new Map(), fontes = [];
    const bytes = new TextEncoder().encode(texto), dec = new TextDecoder(), cortes = new Map();
    for (const a of apoios) {
      const s = a.segment || {}, trecho = s.text || ''; let fim = s.endIndex;
      if (fim == null) continue;
      /* confere com o trecho que o Google mandou; se não bater, procura o trecho */
      if (trecho && dec.decode(bytes.slice(s.startIndex || 0, fim)) !== trecho) { const i = texto.indexOf(trecho); if (i < 0) fim = null; else fim = new TextEncoder().encode(texto.slice(0, i + trecho.length)).length; }
      for (const n of a.groundingChunkIndices || []) {
        const w = webs[n]; if (!w || !w.uri) continue;
        if (!numero.has(w.uri)) { numero.set(w.uri, numero.size + 1); fontes.push({ tipo: 'fonte', titulo: w.title || '', url: w.uri, trecho }); }
        if (fim != null && fim <= bytes.length) { if (!cortes.has(fim)) cortes.set(fim, new Set()); cortes.get(fim).add(w.uri); }
      }
    }
    if (!fontes.length) webs.filter(w => w.uri).slice(0, 8).forEach(w => fontes.push({ tipo: 'fonte', titulo: w.title || '', url: w.uri, trecho: '' }));
    let r = '', ate = bytes.length;
    for (const [pos, urls] of [...cortes].sort((a, b) => b[0] - a[0])) { r = [...urls].map(u => N.marca(numero.get(u), u)).join('') + dec.decode(bytes.slice(pos, ate)) + r; ate = pos; }
    return { texto: dec.decode(bytes.slice(0, ate)) + r, fontes };
  }

  /* ---------- imagens ---------- */
  const RAZOES = ['1:1', '1:4', '4:1', '1:8', '8:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9'];
  function razao(t) { const r = N.proporcao(t); return r ? RAZOES.slice().sort((a, b) => Math.abs(Math.log(N.proporcao(a) / r)) - Math.abs(Math.log(N.proporcao(b) / r)))[0] : ''; }
  async function gerarImagem(c) {
    const corpo = montar(Object.assign({}, c, { modelo: c.modelo || 'gemini-nano-banana-3', sistema: '', params: {}, info: { tipo: 'imagem', ve: true }, mensagens: [{ papel: 'user', partes: [...(c.imagens || []).map(i => ({ tipo: 'imagem', mime: i.mime, dados: i.dados })), { tipo: 'texto', texto: c.texto }] }] }), () => {});
    const r = await N.pedirAjustando(c.prov.base + '/' + caminho(c.modelo || 'gemini-nano-banana-3') + ':generateContent', { provId: c.provId, modelo: c.modelo, cabecalhos: cabecalhos(c), corpo, sinal: c.sinal, primeiro: 300000 }, OPCIONAIS, () => {});
    const j = await r.json(), k = (j.candidates || [])[0] || {}, fotos = ((k.content || {}).parts || []).filter(q => q.inlineData && q.inlineData.data && !q.thought).map(q => ({ mime: q.inlineData.mimeType || 'image/png', dados: q.inlineData.data }));
    if (!fotos.length) throw N.barrado(c, k.finishMessage || k.finishReason || (j.promptFeedback || {}).blockReason || T('Nenhuma imagem na resposta.'));
    return fotos;
  }

  P.familia('gemini', { conversar, modelos, testar: modelos, gerarImagem, saldo: async () => null }); // o Google não informa saldo pela API
})(window.CA);
