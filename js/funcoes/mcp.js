/* Murmelyn: cliente MCP para a página (CA.mcp). Fala com servidores pela internet ou no próprio computador, por HTTP.
   Protocolo 2026-07-28 (sem sessão) primeiro; se o servidor for mais antigo, cai para o initialize de 2025-11-25.
   O que a página não alcança: servidor que roda por linha de comando (stdio) sem uma ponte, e servidor que não libera
   o acesso do navegador (CORS). Entrada com OAuth também fica de fora: a pessoa cola o token.

   new CA.mcp.Cliente({url, cabecalhos: () => ({...}), nome}) -> { conectar(), ferramentas(), chamar(nome, args, {sinal}), info, versao, fechar() }
   Erros: CA.mcp.Erro com .codigo 'rede' | 'cors' | 'entrada' | 'protocolo' | 'servidor' | 'tempo' | 'endereco' */
'use strict';
(function (CA) {
  const NOVA = '2026-07-28', ANTIGA = '2025-11-25', META = 'io.modelcontextprotocol/';
  const TEMPO = 20000, TEMPO_CHAMADA = 180000, MAX_PAGINAS = 20;
  const EU = { name: 'murmelyn', version: '1.1.0' };
  class Erro extends Error { constructor(codigo, texto, extra) { super(texto); this.name = 'ErroMCP'; this.codigo = codigo; Object.assign(this, extra); } }

  /* cabeçalho HTTP só leva ASCII visível: o resto vai em base64, no formato que o protocolo define */
  function paraCabecalho(v) {
    const s = String(v); if (/^[\x21-\x7e]([\x20-\x7e]*[\x21-\x7e])?$/.test(s) && !/^=\?base64\?.*\?=$/.test(s)) return s;
    let b = ''; for (const x of new TextEncoder().encode(s)) b += String.fromCharCode(x); return '=?base64?' + btoa(b) + '?=';
  }
  /* propriedades marcadas com x-mcp-header precisam ir repetidas no cabeçalho */
  function espelhos(esquema, args, caminho = [], saida = {}) {
    for (const [k, p] of Object.entries(esquema?.properties || {})) {
      if (!p || typeof p !== 'object') continue; const v = args?.[k];
      if (typeof p['x-mcp-header'] === 'string' && /^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/.test(p['x-mcp-header']) && ['string', 'number', 'boolean'].includes(typeof v)) saida['Mcp-Param-' + p['x-mcp-header']] = paraCabecalho(v);
      else if (p.type === 'object' && v && typeof v === 'object') espelhos(p, v, caminho.concat(k), saida);
    }
    return saida;
  }
  function validarEndereco(t) {
    let u; try { u = new URL(String(t || '').trim()); } catch (e) { throw new Erro('endereco', T('Escreva o endereço completo, começando com https://')); }
    if (!/^https?:$/.test(u.protocol)) throw new Erro('endereco', T('O endereço precisa começar com https:// ou http://'));
    if (u.username || u.password) throw new Erro('endereco', T('Tire o usuário e a senha do endereço e use o campo do token.'));
    return u.href;
  }
  const local = url => { try { return /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|.*\.localhost)$/.test(new URL(url).hostname); } catch (e) { return false; } };

  /* lê a resposta: um JSON só, ou um fluxo de eventos com avisos no meio e a resposta no fim */
  async function lerResposta(r, id, aoAviso) {
    const tipo = r.headers.get('content-type') || '';
    if (!/event-stream/.test(tipo)) { const t = await r.text(); if (!t.trim()) return null; try { const j = JSON.parse(t); return Array.isArray(j) ? j.find(x => x && x.id === id) || j[0] : j; } catch (e) { throw new Erro('protocolo', T('Esse endereço respondeu, mas não como um servidor MCP. Confira se falta /mcp no fim.'), { status: r.status }); } }
    const l = r.body.getReader(), d = new TextDecoder(); let resto = '';
    try {
      for (;;) {
        const { done, value } = await l.read(); resto += done ? d.decode() + '\n\n' : d.decode(value, { stream: true }); resto = resto.replace(/\r\n?/g, '\n');
        let i; while ((i = resto.indexOf('\n\n')) >= 0) {
          const bloco = resto.slice(0, i); resto = resto.slice(i + 2);
          const dados = bloco.split('\n').filter(x => x.startsWith('data:')).map(x => x.slice(5).replace(/^ /, '')).join('\n'); if (!dados) continue;
          let m; try { m = JSON.parse(dados); } catch (e) { continue; }
          for (const x of Array.isArray(m) ? m : [m]) { if (x.id === id && ('result' in x || 'error' in x)) return x; if (x.method && aoAviso) aoAviso(x); }
        }
        if (done) throw new Erro('servidor', T('O servidor fechou a conexão antes de responder.'));
      }
    } finally { l.cancel().catch(() => {}); }
  }

  class Cliente {
    constructor({ url, cabecalhos, buscar } = {}) { this.url = validarEndereco(url); this.extras = cabecalhos || (() => ({})); this.buscar = buscar || ((...a) => fetch(...a)); this.n = 0; this.versao = ''; this.sessao = ''; this.info = null; this.lista = null; this.semVersao = false; }

    async mandar(corpo, cab, { sinal, tempo = TEMPO } = {}) {
      const ac = new AbortController(), parar = () => ac.abort(); let demorou = false; const t = setTimeout(() => { demorou = true; ac.abort(); }, tempo);
      if (sinal) { if (sinal.aborted) ac.abort(); else sinal.addEventListener('abort', parar, { once: true }); }
      const segredos = this.extras() || {};
      try {
        const r = await this.buscar(this.url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...segredos, ...cab }, body: JSON.stringify(corpo), signal: ac.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', redirect: Object.keys(segredos).length ? 'error' : 'follow' });
        const m = corpo.id === undefined ? null : await this.interpretar(r, corpo.id); return { r, m };
      } catch (e) {
        if (sinal?.aborted) throw new Erro('cancelado', T('Você parou.'));
        if (demorou) throw new Erro('tempo', T('O servidor demorou demais para responder.'));
        if (e instanceof Erro) throw e; throw new Erro('rede', T('Não alcancei o servidor.'), { causa: e });
      } finally { clearTimeout(t); sinal?.removeEventListener('abort', parar); }
    }
    async interpretar(r, id) {
      if (r.status === 401 || r.status === 403) { r.body?.cancel?.().catch(() => {}); throw new Erro('entrada', r.status === 401 ? T('O servidor pediu entrada. Cole um token válido nesta conexão.') : T('O servidor recusou o acesso com esse token.'), { status: r.status }); }
      let m = null; try { m = await lerResposta(r, id, x => this.aoAviso?.(x)); } catch (e) { if (r.ok || e.codigo !== 'protocolo') throw e; }
      if (!r.ok && !m?.error) throw new Erro('servidor', r.status === 404 ? T('Não há servidor MCP nesse endereço. Confira se falta /mcp no fim.') : T`O servidor respondeu com erro ${r.status}.`, { status: r.status });
      return m;
    }
    resultado(m) { if (!m) throw new Erro('protocolo', T('O servidor respondeu vazio.')); if (m.error) throw new Erro('servidor', m.error.message || T('O servidor recusou o pedido.'), { rpc: m.error.code, dados: m.error.data }); if (!('result' in m)) throw new Erro('protocolo', T('Esse endereço não fala MCP.')); return m.result || {}; }

    /* cada pedido novo leva a versão e o que este app sabe fazer; não há sessão para guardar */
    async novo(method, params = {}, { nome, espelho, ...op } = {}) {
      const id = ++this.n, corpo = { jsonrpc: '2.0', id, method, params: { ...params, _meta: { [META + 'protocolVersion']: NOVA, [META + 'clientInfo']: EU, [META + 'clientCapabilities']: {} } } };
      const { m } = await this.mandar(corpo, { 'MCP-Protocol-Version': NOVA, 'Mcp-Method': method, ...(nome ? { 'Mcp-Name': paraCabecalho(nome) } : {}), ...espelho }, op); return this.resultado(m);
    }
    async antigo(method, params, op = {}) {
      const id = ++this.n, base = this.sessao ? { 'Mcp-Session-Id': this.sessao } : {};
      const corpo = { jsonrpc: '2.0', id, method, ...(params ? { params } : {}) }, comVersao = method !== 'initialize' && !this.semVersao;
      let x; try { x = await this.mandar(corpo, comVersao ? { ...base, 'MCP-Protocol-Version': this.versao } : base, op); } catch (e) {
        /* servidor que libera o navegador mas esqueceu este cabeçalho: sem ele, vale a versão antiga */
        if (e.codigo !== 'rede' || !comVersao || method === 'tools/call') throw e; x = await this.mandar(corpo, base, op); this.semVersao = true;
      }
      if (method === 'initialize') this.sessao = x.r.headers.get('mcp-session-id') || '';
      return this.resultado(x.m);
    }

    async conectar() {
      this.versao = ''; this.sessao = ''; this.lista = null; let primeiro = null;
      try {
        const d = await this.novo('server/discover'); if (Array.isArray(d.supportedVersions) && !d.supportedVersions.includes(NOVA)) throw new Erro('servidor', T('versão'), { rpc: -32022 });
        this.versao = NOVA; this.info = d._meta?.[META + 'serverInfo'] || null; this.guia = d.instructions || ''; return this;
      } catch (e) { if (['entrada', 'tempo', 'cancelado'].includes(e.codigo)) throw e; primeiro = e; }
      try {
        const i = await this.antigo('initialize', { protocolVersion: ANTIGA, capabilities: {}, clientInfo: EU });
        if (!i.protocolVersion) throw new Erro('protocolo', T('Esse endereço não fala MCP.'));
        this.versao = i.protocolVersion; this.info = i.serverInfo || null; this.guia = i.instructions || '';
        try { await this.mandar({ jsonrpc: '2.0', method: 'notifications/initialized' }, { ...(this.sessao ? { 'Mcp-Session-Id': this.sessao } : {}), 'MCP-Protocol-Version': this.versao }); } catch (e) { if (e.codigo !== 'rede') throw e; this.semVersao = true; await this.mandar({ jsonrpc: '2.0', method: 'notifications/initialized' }, this.sessao ? { 'Mcp-Session-Id': this.sessao } : {}); }
        return this;
      } catch (e) {
        if (e.codigo === 'rede' && primeiro?.codigo === 'rede') throw await this.porQue(); if (e.codigo === 'rede') throw new Erro('cors', T('O servidor respondeu uma vez e depois barrou o navegador. Falta ele liberar os cabeçalhos do MCP (CORS).'));
        throw e;
      }
    }
    /* o navegador esconde o motivo da falha: um pedido sem leitura separa "não existe" de "não deixa" */
    async porQue() {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return new Erro('rede', T('Você está sem internet.'));
      if (typeof location !== 'undefined' && location.protocol === 'https:' && this.url.startsWith('http:') && !local(this.url)) return new Erro('rede', T('Uma página segura não pode falar com um endereço http://. Use o https:// do servidor.'));
      let vivo = false; const ac = new AbortController(), t = setTimeout(() => ac.abort(), 6000); try { await this.buscar(this.url, { method: 'GET', mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ac.signal }); vivo = true; } catch (e) { vivo = ac.signal.aborted; } finally { clearTimeout(t); }
      return vivo ? new Erro('cors', T('O servidor existe, mas não deixa páginas do navegador falarem com ele (CORS). Quem cuida do servidor precisa liberar, ou você usa uma ponte.'))
        : new Erro('rede', local(this.url) ? T('Nada respondeu nesse endereço. Veja se o servidor está ligado no computador e se a porta é essa.') : T('Não alcancei esse endereço. Confira se está escrito certo.'));
    }
    get nova() { return this.versao === NOVA; }
    async ferramentas({ denovo } = {}) {
      if (this.lista && !denovo) return this.lista; if (!this.versao) await this.conectar(); const l = []; let cursor;
      for (let i = 0; i < MAX_PAGINAS; i++) {
        const p = cursor ? { cursor } : {}, r = this.nova ? await this.novo('tools/list', p) : await this.antigo('tools/list', p);
        for (const f of r.tools || []) if (f && typeof f.name === 'string' && f.name) l.push({ nome: f.name, titulo: f.title || f.annotations?.title || f.name, descricao: String(f.description || ''), esquema: f.inputSchema && typeof f.inputSchema === 'object' ? f.inputSchema : { type: 'object', properties: {} }, notas: f.annotations || {} });
        cursor = r.nextCursor; if (!cursor) break;
      }
      return (this.lista = l);
    }
    async chamar(nome, args, { sinal, tempo = TEMPO_CHAMADA, _de = 0 } = {}) {
      if (!this.versao) await this.conectar(); const f = this.lista?.find(x => x.nome === nome), op = { sinal, tempo }, p = { name: nome, arguments: args || {} };
      let r; try { r = this.nova ? await this.novo('tools/call', p, { ...op, nome, espelho: espelhos(f?.esquema, args) }) : await this.antigo('tools/call', p, op); } catch (e) {
        /* sessão vencida: abre outra e tenta uma vez. O servidor recusou antes de fazer, então não repete ação. */
        if (!_de && !this.nova && this.sessao && e.status === 404) { await this.conectar(); return this.chamar(nome, args, { sinal, tempo, _de: 1 }); }
        if (e.codigo === 'rede') throw new Erro('rede', T('A conexão caiu durante a ação. Ela pode ter acontecido: confira antes de repetir.')); throw e;
      }
      if (r.resultType === 'input_required') return { texto: T('O servidor pediu mais dados no meio da ação, e este app ainda não responde a esse tipo de pedido.'), erro: true, imagens: [] };
      return traduzir(r);
    }
    fechar() { if (this.sessao) { const s = this.sessao; this.sessao = ''; this.buscar(this.url, { method: 'DELETE', headers: { ...this.extras(), 'Mcp-Session-Id': s }, credentials: 'omit' }).catch(() => {}); } this.versao = ''; this.lista = null; }
  }
  function traduzir(r) {
    const t = [], imagens = [];
    for (const c of Array.isArray(r.content) ? r.content : []) {
      if (c.type === 'text') t.push(String(c.text ?? '')); else if (c.type === 'image' && /^image\/(png|jpeg|webp|gif)$/.test(c.mimeType || '') && typeof c.data === 'string') { imagens.push({ mime: c.mimeType, dados: c.data }); t.push('[A ferramenta devolveu uma imagem, que aparece para a pessoa]'); }
      else if (c.type === 'resource' && c.resource) t.push(typeof c.resource.text === 'string' ? `${c.resource.uri || ''}\n${c.resource.text}`.trim() : `[Arquivo ${c.resource.uri || ''}]`); else if (c.type === 'resource_link') t.push(`[Arquivo ${c.name || ''}: ${c.uri || ''}]`); else if (c.type === 'audio') t.push('[A ferramenta devolveu um áudio]');
    }
    if (!t.length && r.structuredContent !== undefined) t.push(JSON.stringify(r.structuredContent, null, 2));
    return { texto: t.join('\n\n') || 'Feito, sem texto de volta.', erro: !!r.isError, imagens };
  }
  CA.mcp = { Cliente, Erro, validarEndereco, local, NOVA, ANTIGA, _: { paraCabecalho, espelhos, traduzir } };
})(window.CA);
