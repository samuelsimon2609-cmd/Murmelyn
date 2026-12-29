/* Murmelyn: registro de provedores, erros em português, leitor de SSE e a entrada única das conversas.

   COMO UMA FAMÍLIA SE LIGA AQUI
   CA.provedores.familia('nome', { conversar, modelos, testar, gerarImagem, saldo }); todas recebem UM objeto só:
     base comum   { provId, prov, chave, sinal }              prov.base vem sem barra no fim e já com o ajuste da pessoa
     conversar    + { modelo, info, mensagens, sistema, params, aoEvento, tempo:{primeiro, ocioso} }
                  devolve { texto, pensamento, fontes, uso, fim }. Pode devolver só { fim }: o resto é somado pelos eventos
     modelos      devolve modelos PARCIAIS: só os campos que o provedor informou. O que faltar vem da reserva e do palpite
     testar       lança CA.ErroIA se a chave não presta, ou devolve a lista de modelos. Opcional: sem ela, usa modelos
     gerarImagem  + { modelo, info, texto, tamanho, imagens }  devolve [{mime,dados}]
     saldo        devolve { valor, moeda, detalhe } ou null
   uso = { entrada, cache, saida, raciocinio, custo }: `entrada` JÁ inclui `cache`, e `saida` JÁ inclui `raciocinio`.
   mensagens = [{ papel:'user'|'assistant', partes, pensamento? }]: a última é sempre da pessoa.
   Níveis de raciocínio usam os nomes das APIs: none minimal low medium high xhigh max. 'auto' = não mandar nada.
   ErroIA.esperar é em segundos. */
(function (CA) {
  'use strict';
  const U = CA.util;

  /* ---------- segredos: nada que pareça chave sai em mensagem ---------- */
  const vistos = new Set();
  const lembrarSegredo = s => { s = String(s || '').replace(/^Bearer\s+/i, ''); if (s.length >= 8) vistos.add(s); };
  function esconder(texto) {
    let t = String(texto ?? '');
    for (const p of defs.values()) lembrarSegredo(CA.chaves.get(p.id));
    for (const s of vistos) { t = t.split(s).join('[chave]'); const e = encodeURIComponent(s); if (e !== s) t = t.split(e).join('[chave]'); }
    return t
      .replace(/\b(?:sk|gsk|csk|xai|hf|fw|nvapi|pplx|tgp|ek)[-_][\w*.-]{6,}/g, '[chave]')
      .replace(/\bAIza[\w-]{10,}/g, '[chave]').replace(/\bAQ\.[\w-]{10,}/g, '[chave]')
      .replace(/\bBearer\s+[^\s"',]+/gi, 'Bearer [chave]').replace(/\*{3,}[\w-]*/g, '[chave]');
  }

  /* ---------- erro único de todo o app ---------- */
  class ErroIA extends Error {
    constructor(codigo, mensagem, { detalhe = '', status = 0, esperar = null, provId = '', param = '' } = {}) {
      const m = esconder(mensagem); super(m);
      this.name = 'ErroIA'; this.codigo = codigo || 'desconhecido'; this.mensagem = m; this.detalhe = esconder(detalhe).slice(0, 2000);
      this.status = status; this.esperar = esperar; this.provId = provId; this.param = param;
    }
    toJSON() { return { codigo: this.codigo, mensagem: this.mensagem, detalhe: this.detalhe }; }
  }
  CA.ErroIA = ErroIA;

  /* ---------- provedores ---------- */
  const defs = new Map(), familias = new Map();
  const RECURSOS = { imagem: false, pdf: false, busca: false, raciocinio: false, gerarImagem: false, tts: false, stt: false, tempoReal: false, saldo: false };
  const semBarra = s => String(s || '').trim().replace(/\/+$/, '');

  function registrar(def) {
    const antes = defs.get(def.id) || {};
    const d = Object.assign(antes, def, { recursos: Object.assign({}, RECURSOS, antes.recursos, def.recursos) });
    d.prefixos = d.prefixos || []; d.modelosReserva = d.modelosReserva || []; d.cors = d.cors || 'incerto'; d.semChave = !!d.semChave;
    d.gratis = !!d.gratis; d.notaGratis = d.notaGratis || ''; d.resumo = d.resumo || ''; d.artigo = d.artigo ?? ''; d.ordem = d.ordem ?? 100;
    d.baseOriginal = semBarra(def.base ?? d.baseOriginal ?? d.base);
    defs.set(d.id, d); aplicarAjuste(d); limparInfo(d.id);
    CA.bus.emit('provedores', { provId: d.id });
    return d;
  }
  /* Endereço e proxy que a pessoa trocou num provedor de fábrica */
  function aplicarAjuste(d) {
    const a = (CA.prefs.get('provedoresAjustes', {}) || {})[d.id] || {};
    d.base = semBarra(a.base) || d.baseOriginal; d.proxy = d.personalizado ? (d.proxy || '') : (a.proxy || '');
  }
  function ajustar(id, { base, proxy } = {}) {
    const d = exigir(id), t = Object.assign({}, CA.prefs.get('provedoresAjustes', {})), a = Object.assign({}, t[id]);
    if (base !== undefined) a.base = base ? normalizarBase(base) : '';
    if (proxy !== undefined) a.proxy = proxy ? conferirProxy(proxy) : '';
    if (a.base || a.proxy) t[id] = a; else delete t[id];
    CA.prefs.set('provedoresAjustes', t); aplicarAjuste(d); esquecerLista(id); CA.bus.emit('provedores', { provId: id });
    return d;
  }
  function exigir(id) {
    const d = defs.get(id);
    if (!d) throw new ErroIA('modelo', T('Este provedor não está mais na sua lista. Escolha outro modelo.'), { provId: id });
    return d;
  }
  const lista = () => [...defs.values()].sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome));
  const ligados = () => CA.prefs.get('provedoresLigados', []) || [];
  /* Quem não usa chave (Ollama, demonstração) só conta como conectado depois de um teste que deu certo ou de ligar() */
  const ligar = id => { if (!ligados().includes(id)) CA.prefs.set('provedoresLigados', [...ligados(), id]); CA.bus.emit('provedores', { provId: id }); };
  const desligar = id => { CA.prefs.set('provedoresLigados', ligados().filter(x => x !== id)); CA.bus.emit('provedores', { provId: id }); };
  const conectados = () => lista().filter(d => CA.chaves.tem(d.id) || (d.semChave && (d.personalizado || ligados().includes(d.id))));

  /* ---------- texto com artigo: "A OpenAI", "da OpenAI", "na OpenAI" ---------- */
  function nomes(prov) {
    const n = prov ? prov.nome : 'O provedor', a = prov ? prov.artigo : '';
    if (!prov) return { quem: T('O provedor'), de: T('do provedor'), em: T('no provedor') };
    if (CA.idioma.id !== 'pt') return { quem: n, de: T`de ${n}`, em: T`em ${n}` };
    return a ? { quem: a.toUpperCase() + ' ' + n, de: 'd' + a + ' ' + n, em: 'n' + a + ' ' + n } : { quem: n, de: 'de ' + n, em: 'em ' + n };
  }

  /* ---------- chaves: limpar e reconhecer ---------- */
  function limparChave(c) {
    c = String(c || '').trim().replace(/^(?:export\s+|set\s+)?[A-Z][A-Z0-9_]*\s*=\s*/, '').replace(/^Authorization:\s*/i, '').replace(/^Bearer\s+/i, '');
    return c.replace(/^["'`\u201c\u201d]+|["'`\u201c\u201d;,]+$/g, '').replace(/[\s\u200b\ufeff]+/g, '');
  }
  function reconhecer(chave) {
    const c = limparChave(chave); if (c.length < 8) return [];
    const existe = l => l.filter(i => defs.has(i));
    /* o prefixo mais longo vence; 'sk-' sozinho é de vários, então fica para depois */
    let melhor = 0, achados = [];
    for (const d of lista()) for (const p of d.prefixos) {
      if (p === 'sk-' || !c.startsWith(p)) continue;
      if (p.length > melhor) { melhor = p.length; achados = [d.id]; } else if (p.length === melhor && !achados.includes(d.id)) achados.push(d.id);
    }
    if (achados.length) return achados;
    if (c.startsWith('sk-')) {
      if (c.includes('T3BlbkFJ')) return existe(['openai']);
      if (/^sk-[0-9a-f]{32}$/i.test(c)) return existe(['deepseek', 'qwen', 'openai', 'moonshot']);
      return existe(['openai', 'moonshot', 'deepseek', 'qwen']);
    }
    if (/^[0-9a-f]{32}\.\w{8,}$/i.test(c)) return existe(['zai']);
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{22}$/i.test(c)) return existe(['sambanova']);
    if (/^[0-9a-f]{64}$/i.test(c)) return existe(['together', 'mistral', 'cohere']);
    if (/^\w{40}$/.test(c)) return existe(['cohere', 'mistral', 'together']);
    if (/^\w{32}$/.test(c)) return existe(['mistral', 'cohere', 'together']);
    return c.length >= 20 ? existe(['mistral', 'cohere', 'together', 'cerebras', 'zai', 'sambanova']) : [];
  }
  /* Problemas que dá para ver sem mandar a chave a ninguém */
  function conferirChave(prov, chave) {
    const n = nomes(prov);
    if (!chave) { if (prov.semChave) return; throw new ErroIA('chave', T('Falta a chave ') + n.de + T('. Cole a sua para conversar.'), { provId: prov.id }); }
    if (!/^[\x21-\x7e]+$/.test(chave)) throw new ErroIA('chave', T('Esta chave tem espaço ou caractere estranho no meio. Copie de novo na página ') + n.de + '.', { provId: prov.id });
    if (prov.personalizado || prov.semChave || prov.base !== prov.baseOriginal) return;
    if (chave.startsWith('sk-kimi-')) throw new ErroIA('chave', T('Esta chave é da assinatura Kimi Code e não funciona aqui. Crie uma chave de API na plataforma da Moonshot.'), { provId: prov.id });
    if (chave.startsWith('sk-ant-admin')) throw new ErroIA('chave', T('Esta é uma chave de administração da Anthropic, que não conversa com os modelos. Crie uma chave de API comum.'), { provId: prov.id });
    const r = reconhecer(chave);
    if (r.length === 1 && r[0] !== prov.id) { const o = nomes(defs.get(r[0])); throw new ErroIA('chave', T('Esta chave parece ser ') + o.de + T(', não ') + n.de + '. Conecte ' + defs.get(r[0]).nome + T(' ou cole outra chave.'), { provId: prov.id }); }
  }

  /* ---------- endereços ---------- */
  function normalizarBase(b) {
    b = String(b || '').trim(); if (!b) throw new ErroIA('formato', T('Falta o endereço do servidor. Exemplo: https://api.exemplo.com/v1'));
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(b)) b = (espaco('http://' + b) ? 'http://' : 'https://') + b;
    let u; try { u = new URL(b); } catch (e) { throw new ErroIA('formato', T('Este endereço não parece certo. Use algo como https://api.exemplo.com/v1')); }
    if (!/^https?:$/.test(u.protocol)) throw new ErroIA('formato', T('O endereço precisa começar com http:// ou https://'));
    if (u.username || u.password) throw new ErroIA('formato', T('Não coloque usuário nem senha no endereço. Use o campo da chave.'));
    return semBarra(u.origin + u.pathname.replace(/\/(chat\/completions|completions|models|responses|messages)\/?$/, ''));
  }
  function conferirProxy(p) {
    p = String(p || '').trim(); if (!p) return '';
    if (!/^https?:\/\//i.test(p)) p = 'https://' + p;
    try { new URL(p.replace('{url}', 'x')); } catch (e) { throw new ErroIA('formato', T('O endereço do proxy não parece certo.')); }
    return p;
  }
  /* 'https://proxy/{url}' recebe o endereço codificado; sem {url}, o endereço entra no fim */
  const comProxy = (prov, url) => !prov || !prov.proxy ? url : prov.proxy.includes('{url}') ? prov.proxy.replace('{url}', encodeURIComponent(url)) : prov.proxy.replace(/\/*$/, '/') + url;
  /* 'loopback' = este aparelho, 'local' = rede de casa, '' = internet */
  function espaco(url) {
    let h; try { h = new URL(url).hostname.toLowerCase(); } catch (e) { return ''; }
    if (h === 'localhost' || h.endsWith('.localhost') || /^127\./.test(h) || h === '[::1]' || h === '0.0.0.0') return 'loopback';
    if (/^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h) || h.endsWith('.local') || !h.includes('.')) return 'local';
    return '';
  }
  /* Navegador antigo recusa um valor que não conhece em targetAddressSpace: testa uma vez */
  const aceitaEspaco = {};
  function podeEspaco(v) {
    if (!(v in aceitaEspaco)) { try { new Request('http://localhost/', { targetAddressSpace: v }); aceitaEspaco[v] = true; } catch (e) { aceitaEspaco[v] = false; } }
    return aceitaEspaco[v];
  }

  /* ---------- ajuda dos servidores no computador ---------- */
  function ajudaLocal(provId) {
    const web = /^https?:$/.test(location.protocol), origem = web ? location.origin : '*';
    if (provId === 'ollama') return {
      titulo: T('Liberar o Ollama para esta página'),
      passos: [
        { sistema: 'Windows', texto: T('Feche o Ollama no ícone perto do relógio, abra o PowerShell, rode o comando e abra o Ollama de novo.'), comando: 'setx OLLAMA_ORIGINS "' + origem + '"' },
        { sistema: 'macOS', texto: T('Rode no Terminal e reinicie o Ollama.'), comando: 'launchctl setenv OLLAMA_ORIGINS "' + origem + '"' },
        { sistema: 'Linux', texto: T('Abra a configuração com systemctl edit ollama.service, cole as duas linhas e reinicie o serviço.'), comando: '[Service]\nEnvironment="OLLAMA_ORIGINS=' + origem + '"', depois: 'sudo systemctl daemon-reload && sudo systemctl restart ollama' }
      ],
      aviso: web ? T('Só esta página ganha acesso ao seu Ollama.') : T('Com o asterisco, qualquer site aberto no seu navegador consegue falar com o seu Ollama. Abrindo o Murmelyn por um endereço https, dá para liberar só ele.')
    };
    if (provId === 'lmstudio') return {
      titulo: T('Liberar o LM Studio para esta página'),
      passos: [
        { sistema: 'LM Studio', texto: T('Abra a aba Developer, entre em Server Settings, ligue "Enable CORS" e inicie o servidor.'), comando: '' },
        { sistema: 'Terminal', texto: T('Se preferir, inicie o servidor já liberado.'), comando: 'lms server start --cors' }
      ],
      aviso: T('Com o CORS ligado, outras páginas abertas no navegador também conseguem falar com o LM Studio enquanto ele roda.')
    };
    return { titulo: T('Liberar o servidor para esta página'), passos: [{ sistema: T('Servidor'), texto: T('Ele precisa responder com o cabeçalho Access-Control-Allow-Origin e aceitar Authorization e Content-Type.'), comando: '' }], aviso: '' };
  }
  const passosEmTexto = a => a.passos.map(p => p.sistema + ': ' + p.texto + (p.comando ? '\n' + p.comando : '') + (p.depois ? '\n' + p.depois : '')).join('\n\n') + (a.aviso ? '\n\n' + a.aviso : '');

  /* ---------- erros de rede ---------- */
  /* O navegador dá o mesmo TypeError para internet caída, CORS e chave recusada sem cabeçalho. Um pedido "no-cors",
     sem chave, diz ao menos se o endereço responde. */
  async function respondeAlgo(url) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 4000);
    try {
      const o = { mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: c.signal }, e = espaco(url); if (e && podeEspaco(e)) o.targetAddressSpace = e;
      await fetch(url, o); return true;
    } catch (e) { return false; } finally { clearTimeout(t); }
  }
  async function permissaoLocal() { try { return (await navigator.permissions.query({ name: 'loopback-network' })).state; } catch (e) { return ''; } }
  async function erroDeRede(provId, url, causa, { semDiagnostico } = {}) {
    const prov = defs.get(provId), n = nomes(prov), extra = { provId, detalhe: causa ? String(causa.message || causa) : '' };
    const local = espaco(url || (prov && prov.base) || '');
    if (navigator.onLine === false && !local) return new ErroIA('offline', T('Você está sem internet. Tente de novo quando a conexão voltar.'), extra);
    const responde = semDiagnostico || !url ? null : await respondeAlgo(url);
    if (local) {
      const a = ajudaLocal(provId), nome = prov ? prov.nome : T('O servidor'); extra.detalhe = passosEmTexto(a);
      if (local === 'loopback' && await permissaoLocal() === 'denied') return new ErroIA('rede', T('O navegador está proibido de falar com programas deste aparelho. Libere "Apps no dispositivo" nas permissões do site e tente de novo.'), extra);
      if (responde) return new ErroIA('rede', (prov && prov.personalizado ? T('O servidor ') + nome : (CA.idioma.id === 'pt' ? 'O ' : '') + nome) + T(' está ligado, mas não aceita pedidos desta página. Libere o acesso nas configurações dele.'), extra);
      return new ErroIA('rede', T('Não encontrei ') + (prov && prov.personalizado ? T('o servidor ') : CA.idioma.id === 'pt' ? 'o ' : '') + nome + T(' em ') + (prov ? prov.base : url) + T('. Veja se ele está aberto e se o servidor foi iniciado.'), extra);
    }
    if (prov && prov.cors === 'bloqueado' && !prov.proxy) return new ErroIA('rede', n.quem + T(' não aceita pedidos feitos direto do navegador. Use os mesmos modelos pelo OpenRouter ou configure um proxy seu.'), extra);
    const saida = provId === 'openrouter' ? '' : T(' Se continuar, use o mesmo modelo pelo OpenRouter.');
    if (responde) return new ErroIA('rede', n.quem + T(' respondeu, mas o navegador não deixou ler. Costuma ser chave errada ou bloqueio a páginas da web. Confira a chave.') + saida, extra);
    if (responde === false) return new ErroIA('rede', T('Não consegui chegar até ') + (prov && prov.artigo && CA.idioma.id === 'pt' ? prov.artigo + ' ' : '') + (prov ? prov.nome : T('o provedor')) + T('. Confira a internet, a VPN e extensões que bloqueiam sites.'), extra);
    return new ErroIA('rede', T('Não consegui ler a resposta ') + n.de + T('. Pode ser chave errada, bloqueio do provedor ou a rede.') + saida, extra);
  }

  /* ---------- erros HTTP ---------- */
  function segundos(corpo, cab) {
    const h = k => { try { return cab && cab.get(k); } catch (e) { return null; } };
    const ms = parseFloat(h('retry-after-ms')); if (ms > 0) return Math.ceil(ms / 1000);
    const ra = h('retry-after'); if (ra) { const s = parseFloat(ra); if (/^[\d.]+$/.test(ra.trim())) return Math.ceil(s); const d = Date.parse(ra) - Date.now(); if (d > 0) return Math.ceil(d / 1000); }
    const cru = JSON.stringify(corpo || '');
    let m = /"retryDelay":"([\d.]+)s"/.exec(cru); if (m) return Math.ceil(+m[1]);
    m = /X-RateLimit-Reset"?:"?(\d{12,})/i.exec(cru); if (m && +m[1] > Date.now()) return Math.ceil((+m[1] - Date.now()) / 1000);
    m = /(?:try again|retry) (?:in|after) (?:(\d+)h)?(?:(\d+)m(?!s))?(?:([\d.]+)\s?(ms|s))?/i.exec(cru);
    if (m && (m[1] || m[2] || m[3])) return Math.ceil((+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) / (m[4] === 'ms' ? 1000 : 1));
    return null;
  }
  const tempoFalado = s => s < 90 ? s + ' s' : s < 5400 ? Math.round(s / 60) + ' min' : Math.round(s / 3600) + ' h';

  /* Aceita os formatos de todos: {error:{message,code,type,param}}, {error:'x'}, {message}, {detail}, {type:'error',code,message}, [{error}] */
  function erroDoCorpo(provId, corpo, status = 0, cab = null, { modelo } = {}) {
    const prov = defs.get(provId), n = nomes(prov);
    let b = Array.isArray(corpo) ? corpo[0] : corpo; if (b && b.response && b.response.error) b = b.response;
    const e = b && typeof b === 'object' ? (b.error && typeof b.error === 'object' ? b.error : b) : {}, d = b && b.detail;
    const msg = String((typeof corpo === 'string' ? corpo : '') || e.message || (typeof (b && b.error) === 'string' ? b.error : '') || (d ? (typeof d === 'string' ? d : JSON.stringify(d)) : '') || '');
    const cru = (b && JSON.stringify(b)) || msg, bruto = e.metadata && e.metadata.raw ? ' ' + (typeof e.metadata.raw === 'string' ? e.metadata.raw : JSON.stringify(e.metadata.raw)) : '';
    if (!status || status === 200) status = +(e.status_code || e.raw_status_code || (typeof e.code === 'number' || /^[45]\d\d$/.test(e.code) ? e.code : 0) || 0);
    const cod = [e.code, e.type, e.status].filter(x => typeof x === 'string').join(' '), t = msg + bruto, tudo = cod + ' ' + t, tem = r => r.test(tudo);
    const esperar = segundos(b, cab), local = prov && espaco(prov.base);
    const x = (codigo, texto) => new ErroIA(codigo, texto, { detalhe: (status ? 'HTTP ' + status + '. ' : '') + (t || cod || T('Sem explicação do provedor.')), status, esperar, provId, param: typeof e.param === 'string' ? e.param : '' });

    if (tem(/CORS requests are not allowed/i)) return x('permissao', T('A sua organização ') + n.em + T(' não permite chamadas feitas do navegador. Use uma chave de outra conta.'));
    if (tem(/reported as leaked/i)) return x('chave', T('O Google bloqueou esta chave porque ela vazou em algum lugar. Crie outra no AI Studio.'));
    if (status === 402 || tem(/insufficient[_ ](quota|balance|credits?|funds)|credit_balance|credit balance|out of credits|no credits|used all available credits|spend(ing)?[_ ]limit|usage_limit_exceeded|billing_(error|wallet|hard)|requires more credits/i)) {
      if (tem(/spend(ing)?[_ ]limit|usage_limit|monthly limit|limit_remaining/i)) return x('saldo', T('O limite de gasto que você definiu ') + n.em + T(' foi atingido. Aumente o limite ou use outro provedor.'));
      return x('saldo', T('Sua conta ') + n.em + T(' está sem crédito. Coloque crédito lá ou use outro provedor.'));
    }
    if (status === 413 && tem(/tokens? per minute|\bTPM\b/i)) return x('limite', T('Esta conversa passa do limite de tokens por minuto da sua conta ') + n.em + T('. Comece uma conversa nova ou use outro modelo.'));
    if (status === 401 || tem(/invalid_api_key|API_KEY_INVALID|incorrect api key|invalid (x-)?api[- ]?key|api key not valid|authentication[_ ](error|fails)|no auth credentials|ACCESS_TOKEN_TYPE_UNSUPPORTED|invalid (access )?token\b/i)) {
      if (tem(/ip_not_authorized/)) return x('permissao', T('Sua chave só funciona em endereços de rede autorizados. Ajuste isso na sua conta ') + n.em + '.');
      return x('chave', n.quem + T(' recusou esta chave. Ela pode ter sido apagada ou copiada pela metade.'));
    }
    if (tem(/context[_ ](length|window)|maximum context|prompt is too long|too many (input )?tokens|(input|prompt)[^.]{0,60}(exceed|longer than)[^.]{0,60}token|reduce the length|exceeds? the (available )?context|exceeds the maximum number of tokens/i)) return x('contexto', T('A conversa passou do tamanho que este modelo aguenta. Comece outra, resuma o começo ou escolha um modelo com mais contexto.'));
    if (status === 413 || tem(/request_too_large|payload too large|request entity too large/i)) return x('contexto', T('A mensagem ficou grande demais. Tire um anexo ou mande uma imagem menor.'));
    if (tem(/content[_ ]?(filter|policy)|moderation|flagged|PROHIBITED_CONTENT|data_inspection_failed/i) && status !== 429) return x('filtro', n.quem + T(' barrou esta mensagem pelas regras de conteúdo. Reescreva o pedido ou use outro modelo.'));
    if (status === 404 || tem(/model_not_found|not a valid model|no endpoints found|(model|modelo)\b[^.]{0,120}(not found|does not exist|not exist|not supported|decommissioned|no longer available|not available)/i)) {
      if (local) return x('modelo', 'O modelo ' + (modelo ? '"' + modelo + '" ' : '') + T('não está instalado ') + n.em + T('. Baixe o modelo ou escolha outro da lista.'));
      if (tem(/data policy|privacy/i)) return x('permissao', T('As suas opções de privacidade no OpenRouter não deixam usar este modelo. Mude em openrouter.ai/settings/privacy ou escolha outro.'));
      return x('modelo', 'O modelo ' + (modelo ? '"' + modelo + '" ' : '') + T('não existe mais ou a sua conta não tem acesso. Escolha outro da lista.'));
    }
    if (tem(/must be verified|verify your organization|VERIFICATION_REQUIRED/i)) return x('permissao', n.quem + T(' pede que você verifique a conta antes de usar este recurso. Faça isso no site ou escolha outro modelo.'));
    if (tem(/unsupported_country|not (available|supported) in your (country|region)|location is not supported/i)) return x('permissao', n.quem + T(' não atende o país desta conexão. Se você usa VPN, desligue e tente de novo.'));
    if (status === 403) return x('permissao', T('Sua conta não tem acesso a este modelo ou recurso ') + n.em + T('. Escolha outro modelo ou veja as permissões da chave.'));
    if (status === 429 || tem(/rate[_ ]limit|RESOURCE_EXHAUSTED|slow_down|too many requests/i)) {
      if (/per[-_ ]?day|\bRPD\b|\bTPD\b|daily/i.test(tudo + cru)) return x('limite', T('O limite de hoje acabou ') + n.em + T('. Volte amanhã ou use outro modelo.'));
      return x('limite', T('Muitos pedidos seguidos ') + n.em + '. ' + (esperar ? T('Espere ') + tempoFalado(esperar) + T(' e tente de novo.') : T('Espere um pouco e tente de novo.')));
    }
    if (status >= 500 || status === 408 || tem(/overloaded|unavailable|internal[_ ](server[_ ])?error|server_error|timeout|provider returned error|capacity/i)) return x('servidor', n.quem + (tem(/overload|capacity/i) || status === 503 || status === 529 ? (CA.idioma.id === 'pt' ? ' está sobrecarregad' + (prov && prov.artigo === 'a' ? 'a' : 'o') + ' agora' : T(' está sobrecarregado agora')) : T(' teve um problema para responder')) + T('. Tente de novo ou troque de modelo.'));
    if (status === 400 || status === 422 || status === 415 || tem(/invalid_request|INVALID_ARGUMENT/i)) return x('formato', tem(/image|vision|multimodal/i) ? T('Este modelo não aceitou a imagem. Tire a imagem ou escolha um modelo que vê imagens.') : n.quem + T(' não aceitou este pedido. Tente outro modelo ou volte os ajustes para o padrão.'));
    return x('desconhecido', n.quem + T(' devolveu um erro que não conheço') + (msg ? ': ' + msg.slice(0, 200) : '.'));
  }
  async function erroDaResposta(provId, resposta, opts) {
    let texto = ''; try { texto = await resposta.text(); } catch (e) { /* corpo ilegível */ }
    let corpo = null; try { corpo = JSON.parse(texto); } catch (e) { corpo = /^\s*</.test(texto) ? null : texto.slice(0, 500); }
    return erroDoCorpo(provId, corpo ?? (resposta.statusText || ''), resposta.status, resposta.headers, opts);
  }
  const cancelado = provId => new ErroIA('cancelado', T('Resposta interrompida.'), { provId });
  /* Qualquer coisa vira ErroIA */
  function comoErro(e, provId) {
    if (e instanceof ErroIA) return e;
    if (e && e.name === 'AbortError') return cancelado(provId);
    return new ErroIA('desconhecido', T('Algo deu errado ao ler a resposta. Tente de novo.'), { provId, detalhe: e && (e.message || String(e)) });
  }

  /* ---------- pedido HTTP ----------
     pedir(url, {provId, metodo, cabecalhos, corpo, sinal, primeiro, cru, semDiagnostico, modelo})
     corpo: objeto vira JSON; string e FormData vão como estão. Lança ErroIA, inclusive em HTTP de erro (menos com cru). */
  async function pedir(url, o = {}) {
    const prov = defs.get(o.provId), cab = Object.assign({}, o.cabecalhos);
    for (const [k, v] of Object.entries(cab)) if (/authorization|key|token|secret/i.test(k)) lembrarSegredo(v);
    let corpo = o.corpo;
    if (corpo != null && typeof corpo === 'object' && Object.prototype.toString.call(corpo) === '[object Object]') { corpo = JSON.stringify(corpo); if (!Object.keys(cab).some(k => k.toLowerCase() === 'content-type')) cab['Content-Type'] = 'application/json'; }
    if (o.sinal && o.sinal.aborted) throw cancelado(o.provId);
    if (navigator.onLine === false && !espaco(url)) throw await erroDeRede(o.provId, url, null, { semDiagnostico: true });
    /* o vínculo com o sinal da pessoa continua valendo durante a leitura do corpo */
    const c = new AbortController(); let estourou = false;
    const aoParar = () => c.abort(); if (o.sinal) o.sinal.addEventListener('abort', aoParar, { once: true });
    const t = setTimeout(() => { estourou = true; c.abort(); }, o.primeiro || 60000);
    const final = comProxy(prov, url), op = { method: o.metodo || (corpo != null ? 'POST' : 'GET'), headers: cab, signal: c.signal };
    if (corpo != null) op.body = corpo; if (o.cache) op.cache = o.cache;
    const e = espaco(final); if (e && podeEspaco(e)) op.targetAddressSpace = e;
    let r;
    const correio = op.method === 'POST' && CA.correio?.de(o.sinal);
    try { r = await (correio ? correio.mandar(final, op, o.corpo) : fetch(final, op)); } catch (err) {
      if (o.sinal) o.sinal.removeEventListener('abort', aoParar);
      if (o.sinal && o.sinal.aborted) throw cancelado(o.provId);
      if (estourou) throw demora(o.provId);
      throw await erroDeRede(o.provId, final, err, o);
    } finally { clearTimeout(t); }
    if (!r.ok && !o.cru) throw await erroDaResposta(o.provId, r, { modelo: o.modelo });
    return r;
  }
  const demora = provId => new ErroIA('servidor', nomes(defs.get(provId)).quem + T(' demorou demais para responder. Tente de novo ou troque de modelo.'), { provId, detalhe: T('Tempo esgotado.') });

  /* ---------- leitor de SSE ----------
     await lerSSE(resposta, (json, {evento, bruto}) => ..., sinal, {provId, primeiro, ocioso}) -> {fim:bool viu [DONE], eventos:n}
     Devolver false no aoEvento encerra a leitura. Erro dentro do fluxo lança ErroIA. Resposta JSON comum chega como um evento só. */
  async function lerSSE(resposta, aoEvento, sinal, { provId = '', primeiro = 60000, ocioso = 90000 } = {}) {
    const estado = { fim: false, eventos: 0 };
    const entregar = (obj, meta) => {
      const o = Array.isArray(obj) && obj[0] && obj[0].error ? obj[0] : obj;
      if (o && typeof o === 'object' && (o.type === 'error' || o.object === 'error' || (o.error && !(o.choices && o.choices[0] && (o.choices[0].delta || {}).content)) || (o.type === 'response.failed'))) throw erroDoCorpo(provId, o, 200, resposta.headers);
      estado.eventos++; return aoEvento(obj, meta);
    };
    const tentar = s => { try { return { v: JSON.parse(s) }; } catch (e) { return null; } };
    if (!resposta.body || !resposta.body.getReader) { // reserva para navegador sem corpo em fluxo
      const txt = await resposta.text(), inteiro = tentar(txt); if (inteiro) { entregar(inteiro.v, { evento: '', bruto: txt }); return estado; }
      return lerSSE(new Response(txt, { headers: resposta.headers }), aoEvento, sinal, { provId, primeiro, ocioso });
    }
    const leitor = resposta.body.getReader(), dec = new TextDecoder(); // o TextDecoder em fluxo junta letras partidas e tira o BOM
    let buf = '', dados = [], evento = '', solto = '', parar = false, chegou = false, soltar;
    const parada = new Promise((_, no) => { soltar = () => no(cancelado(provId)); if (sinal) sinal.aborted ? soltar() : sinal.addEventListener('abort', soltar, { once: true }); });
    parada.catch(() => {});
    const despachar = () => {
      const l = dados, ev = evento; dados = []; evento = ''; if (!l.length || parar) return;
      const s = l.join('\n').trim(); if (!s) return;
      if (s === '[DONE]') { estado.fim = parar = true; return; }
      const j = tentar(s); if (j) { if (entregar(j.v, { evento: ev, bruto: s }) === false) parar = true; return; }
      for (const x of l) { // servidor que esquece a linha em branco entre eventos
        const y = x.trim(); if (y === '[DONE]') { estado.fim = parar = true; return; }
        const k = y && tentar(y); if (k && entregar(k.v, { evento: ev, bruto: y }) === false) { parar = true; return; }
      }
    };
    const linha = l => {
      if (parar) return;
      if (l === '') return despachar();
      if (l[0] === ':') return;
      const i = l.indexOf(':'), campo = i < 0 ? l : l.slice(0, i); let v = i < 0 ? '' : l.slice(i + 1); if (v[0] === ' ') v = v.slice(1);
      if (campo === 'data') { if (dados.length && /^\s*(\{|\[DONE\])/.test(v) && tentar(dados.join('\n'))) despachar(); dados.push(v); }
      else if (campo === 'event') evento = v;
      else if (campo !== 'id' && campo !== 'retry') solto += l + '\n'; // JSON cru no meio do fluxo, quase sempre um erro
    };
    const cortar = fim => {
      /* um \r no fim do pedaço pode ser a metade de um \r\n */
      const re = /\r\n|\n|\r/g; let i = 0, m;
      while (!parar && (m = re.exec(buf))) { if (m[0] === '\r' && m.index === buf.length - 1 && !fim) break; linha(buf.slice(i, m.index)); i = re.lastIndex; }
      buf = buf.slice(i); if (fim) { if (buf) linha(buf); buf = ''; despachar(); }
    };
    let t;
    try {
      while (!parar) {
        const limite = new Promise((_, no) => { t = setTimeout(() => no(chegou ? new ErroIA('servidor', nomes(defs.get(provId)).quem + T(' parou de responder no meio. Tente de novo.'), { provId, detalhe: 'Sem dados por ' + Math.round(ocioso / 1000) + ' s.' }) : demora(provId)), chegou ? ocioso : primeiro); });
        let p; try { p = await Promise.race([leitor.read(), parada, limite]); } finally { clearTimeout(t); }
        if (p.done) { buf += dec.decode(); cortar(true); break; }
        chegou = true; buf += dec.decode(p.value, { stream: true }); cortar(false);
      }
      if (!parar && solto) { const j = tentar(solto); if (j) entregar(j.v, { evento: '', bruto: solto }); else if (!estado.eventos) throw erroDoCorpo(provId, /^\s*</.test(solto) ? T('O servidor devolveu uma página em vez de uma resposta.') : solto.slice(0, 500), 502); }
      return estado;
    } catch (e) {
      if (e instanceof ErroIA) throw e;
      if (sinal && sinal.aborted) throw cancelado(provId);
      if (e && /TypeError|NetworkError|AbortError/.test(e.name) && /network|fetch|terminated|aborted|load failed|input stream|connection/i.test(e.message || '')) {
        if (navigator.onLine === false) throw new ErroIA('offline', T('A internet caiu no meio da resposta.'), { provId });
        throw new ErroIA('rede', T('A conexão caiu no meio da resposta. Tente continuar ou refazer.'), { provId, detalhe: e.message });
      }
      throw e;
    } finally { if (sinal) sinal.removeEventListener('abort', soltar); try { const c = leitor.cancel(); if (c && c.catch) c.catch(() => {}); } catch (e) { /* já fechado */ } }
  }

  /* ---------- modelos: palpite, reserva e lista viva ---------- */
  const NAO_CONVERSA = /embed|rerank|moderation|guard|safeguard|whisper|transcri|[-_/]tts|tts[-_]|speech|orpheus|parakeet|[-_/]asr|asr[-_]|[-_]ocr|ocr[-_]|realtime|voice|diariz|reward|retriev|upscal|video|sora|veo-|lyria|babbage|davinci|clip-|bge-|e5-|translate/i;
  const GERA_IMAGEM = /gpt-image|dall-e|flux|seedream|stable-diffusion|sdxl|imagen|nano-banana|[-_]image(-|$)|grok-imagine-image|ideogram|recraft|qwen-image|hidream/i;
  const VE = /vision|[-_/]vl|vl[-_]|omni|multimodal|gpt-(4o|4\.1|5|6)|chatgpt|claude|gemini|gemma-?[34]|pixtral|llava|llama-?4|llama-?3\.2-(11|90)b|mistral-(large-[34]|medium-3|small-(3|2[5-9])|5)|ministral-3|grok-4|kimi-k(2\.[5-9]|3)|qwen-?(3\.[5-9]|4)|glm-(\d(\.\d)?v|5[.p]3-flash|5[.p]4)|minicpm-v|moondream|command-a-(vision|plus)|deepseek-flash|inkling/i;
  const PENSA = /gpt-(5|6|oss)|(^|\/)o[1-9](-|$)|deepseek-(r\d|v3\.[1-9]|v4|flash)|qwq|qwen-?[34]|think|reason|magistral|mistral-(large-4|5)|grok-(4|3-mini)|gemini-(2\.5|3|4|helium)|claude-(fable|opus-[45]|sonnet-[45]|haiku-[45])|glm-(4\.[5-9]|5)|kimi-k(2-thinking|3)|nemotron-3|command-a-(reasoning|plus)|minimax-m/i;
  const JEITOS = { gpt: 'GPT', oss: 'OSS', glm: 'GLM', vl: 'VL', ai: 'AI', deepseek: 'DeepSeek', qwq: 'QwQ', openai: 'OpenAI', minimax: 'MiniMax', chatgpt: 'ChatGPT', moe: 'MoE', it: 'IT', r1: 'R1' };
  function nomeBonito(id) {
    let s = String(id).split('/').pop(), livre = /:free$/.test(s); s = s.replace(/:free$/, '').replace(/:latest$/, '').replace(/(\d)p(\d)/g, '$1.$2');
    const p = s.split(/[-_ :]+/).filter(Boolean).map(w => JEITOS[w.toLowerCase()] || (/^(\d+(\.\d+)?[bm]|a\d+b|v\d.*|k\d.*|r\d.*)$/i.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)));
    return p.join(' ').replace(/^(GPT|GLM) (?=\d)/, '$1-') + (livre ? T(' (grátis)') : '');
  }
  const VAZIO = { id: '', nome: '', resumo: '', ctx: null, saidaMax: null, preco: null, ve: false, pdf: false, pensa: false, niveis: [], busca: false, imagem: false, gratis: false, novo: false, recomendado: false, tipo: 'chat', conferido: null };
  const vale = v => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length);
  function gerarResumo(m) {
    if (m.tipo === 'imagem') return T('Cria imagens a partir do que você descreve.');
    const f = []; if (m.pensa) f.push(T('pensa antes de responder')); if (m.ve) f.push(T('vê imagens')); if (m.imagem) f.push('cria imagens'); if (m.pdf) f.push(T('lê PDF'));
    if (!f.length) return T('Modelo de texto.');
    const t = f.length > 1 ? f.slice(0, -1).join(', ') + ' e ' + f[f.length - 1] : f[0]; return t[0].toUpperCase() + t.slice(1) + '.';
  }
  function completar(prov, id, vivo) {
    const res = prov.modelosReserva.find(m => m.id === id), curto = String(id);
    const m = Object.assign({}, VAZIO, { id, tipo: GERA_IMAGEM.test(curto) ? 'imagem' : 'chat', ve: VE.test(curto), pensa: PENSA.test(curto), imagem: GERA_IMAGEM.test(curto), gratis: !!(prov.cors === 'local'), busca: !!prov.recursos.busca, pdf: prov.familia === 'compativel' && prov.recursos.pdf });
    if (res) for (const k in res) if (vale(res[k])) m[k] = res[k];
    if (vivo) for (const k in vivo) {
      if (!vale(vivo[k])) continue;
      if (res && vale(res[k]) && (k === 'nome' || k === 'resumo' || (vivo[k] === false && res[k] === true))) continue;
      m[k] = vivo[k];
    }
    m.certo = !!((res && res.ve !== undefined) || (vivo && vivo.ve !== undefined)); // falso = capacidades adivinhadas pelo nome
    if (res && res.preco && vivo && vivo.preco) m.preco = Object.assign({}, res.preco, vivo.preco); // o preço vivo não conta das faixas
    m.conferido = !m.preco ? null : vivo && vivo.preco && prov.familia === 'compativel' ? 'vivo' : res && res.preco && res.conferido !== false ? prov.conferido || null : null; // de onde veio o preço: 'vivo', a data da conferência no site oficial, ou nada
    if (m.preco) { m.tabela = m.preco; m.preco = precoAgora(m.tabela); }
    if (m.preco && m.preco.entrada === 0 && m.preco.saida === 0) m.gratis = true;
    if (!m.nome) m.nome = nomeBonito(id); if (!m.resumo) m.resumo = gerarResumo(m);
    if (m.tipo === 'imagem') { m.imagem = true; if (!res || res.busca === undefined) m.busca = false; }
    if (m.pensa && !m.niveis.length && prov.niveisPadrao) m.niveis = prov.niveisPadrao;
    m.niveis = m.niveis.slice(); if (m.niveis.length) m.pensa = true;
    return m;
  }

  /* ---------- preços ----------
     preco = {entrada, cache, saida} em US$ por 1M, com extras opcionais:
     mudanca:{em:'AAAA-MM-DD', entrada, cache, saida}  pico:{entrada,cache,saida} (DeepSeek)  longo:{acima, entrada, cache, saida} */
  const emPico = (d = new Date()) => { const s = d.getUTCDay(), h = d.getUTCHours(); return s >= 1 && s <= 5 && ((h >= 1 && h < 4) || (h >= 6 && h < 10)); };
  function precoAgora(p, d = new Date()) {
    let r = Object.assign({}, p);
    if (p.mudanca && d >= new Date(p.mudanca.em)) { r = Object.assign(r, p.mudanca); delete r.em; delete r.mudanca; }
    if (p.pico && emPico(d)) r = Object.assign(r, p.pico, { emPico: true });
    return r;
  }
  function custo(provId, modeloId, uso) {
    if (!uso) return null; if (typeof uso.custo === 'number' && isFinite(uso.custo)) return uso.custo;
    const m = modeloInfo(provId, modeloId); if (m.gratis && !m.preco) return 0; if (!m.preco) return null;
    const ent = +uso.entrada || 0, cache = Math.min(ent, +uso.cache || 0); let p = precoAgora(m.tabela || m.preco);
    if (p.longo && ent > p.longo.acima) p = Object.assign({}, p, p.longo);
    if (typeof p.entrada !== 'number' || typeof p.saida !== 'number') return null;
    return ((ent - cache) * p.entrada + cache * (p.cache ?? p.entrada) + (+uso.saida || 0) * p.saida) / 1e6;
  }

  const DIA = 864e5, vivas = new Map(), infos = new Map(), buscando = new Map(), testados = new Map();
  const limparInfo = id => infos.delete(id);
  function guardarLista(id, parciais) {
    const reg = { id: 'modelos:' + id, quando: Date.now(), lista: parciais }; vivas.set(id, reg); limparInfo(id);
    CA.db.por('kv', reg).catch(() => {}); CA.bus.emit('modelos', { provId: id });
  }
  function esquecerLista(id) { vivas.delete(id); limparInfo(id); CA.db.tirar('kv', 'modelos:' + id).catch(() => {}); }
  function montarLista(prov, parciais) {
    const l = parciais.map(p => completar(prov, p.id, p)), tem = new Set(l.map(m => m.id));
    for (const r of prov.modelosReserva) if (r.fixo && !tem.has(r.id)) l.push(completar(prov, r.id));
    const ordem = new Map(prov.modelosReserva.map((m, i) => [m.id, i]));
    return l.sort((a, b) => (b.recomendado - a.recomendado) || (ordem.get(a.id) ?? 999) - (ordem.get(b.id) ?? 999) || (b.criado || 0) - (a.criado || 0) || a.nome.localeCompare(b.nome));
  }
  const comOrigem = (l, origem, erro) => Object.assign(l, { origem, erro: erro || null });
  const daReserva = (prov, erro) => comOrigem(prov.modelosReserva.map(m => completar(prov, m.id)), 'reserva', erro);
  function limparParciais(l) {
    const vistosIds = new Set();
    return (l || []).filter(m => m && m.id && !vistosIds.has(m.id) && vistosIds.add(m.id) && (m.tipo || !NAO_CONVERSA.test(m.id)));
  }
  /* Lista com cache de 24 h. Nunca lança: em falha devolve o que tiver, com lista.erro e lista.origem ('vivo'|'cache'|'reserva') */
  async function modelos(id, { atualizar = false, sinal } = {}) {
    const prov = exigir(id); let reg = vivas.get(id);
    if (!reg) { try { reg = await CA.db.get('kv', 'modelos:' + id); } catch (e) { /* sem banco */ } if (reg && Array.isArray(reg.lista)) { vivas.set(id, reg); limparInfo(id); } else reg = null; }
    if (reg && !atualizar && Date.now() - reg.quando < DIA) return comOrigem(montarLista(prov, reg.lista), 'cache');
    const chave = CA.chaves.get(id), fam = familias.get(prov.familia);
    if (!fam || !fam.modelos || (!chave && !prov.semChave && !prov.listaSemChave)) return reg ? comOrigem(montarLista(prov, reg.lista), 'cache') : daReserva(prov);
    if (!buscando.has(id)) buscando.set(id, (async () => {
      try { const l = limparParciais(await fam.modelos({ provId: id, prov, chave, sinal })); if (l.length) guardarLista(id, l); return l; } finally { buscando.delete(id); }
    })());
    try { const l = await buscando.get(id); return l.length ? comOrigem(montarLista(prov, l), 'vivo') : daReserva(prov); }
    catch (e) { const erro = comoErro(e, id); return reg ? comOrigem(montarLista(prov, reg.lista), 'cache', erro) : daReserva(prov, erro); }
  }
  function modeloInfo(provId, modeloId) {
    const prov = defs.get(provId); if (!prov) return Object.assign({}, VAZIO, { id: modeloId, nome: nomeBonito(modeloId || ''), niveis: [] });
    let m = infos.get(provId); if (!m) infos.set(provId, (m = new Map()));
    if (!m.has(modeloId)) { const reg = vivas.get(provId); m.set(modeloId, completar(prov, modeloId, reg && reg.lista.find(x => x.id === modeloId))); }
    return m.get(modeloId);
  }
  /* Trocou a chave: a lista antiga não vale mais, a não ser que o teste acabou de trazer uma nova */
  CA.bus.on('chaves', ({ provId }) => {
    if (!defs.has(provId)) return;
    const t = testados.get(provId), c = CA.chaves.get(provId); testados.delete(provId);
    if (t && c && t.chave === c && t.lista.length) guardarLista(provId, t.lista); else esquecerLista(provId);
    CA.bus.emit('provedores', { provId });
  });

  /* Testa sem gravar a chave. Nunca lança. */
  async function testar(id, chave) {
    let prov; try {
      prov = exigir(id); const c = limparChave(chave === undefined ? CA.chaves.get(id) : chave); lembrarSegredo(c); conferirChave(prov, c);
      const fam = familias.get(prov.familia); if (!fam) throw new ErroIA('desconhecido', T('Esta parte do Murmelyn não carregou. Recarregue a página.'), { provId: id });
      const ctx = { provId: id, prov, chave: c };
      let l = fam.testar ? await fam.testar(ctx) : null; if (l && !Array.isArray(l)) { if (l.ok === false) throw l.erro || new ErroIA('chave', nomes(prov).quem + T(' recusou esta chave.'), { provId: id }); l = l.modelos; }
      if (!Array.isArray(l) && fam.modelos) l = await fam.modelos(ctx);
      l = limparParciais(l);
      if (prov.semChave) { ligar(id); if (l.length) guardarLista(id, l); }
      if (c) testados.set(id, { chave: c, lista: l });
      return { ok: true, modelos: l.length ? comOrigem(montarLista(prov, l), 'vivo') : daReserva(prov), erro: null };
    } catch (e) { return { ok: false, modelos: [], erro: comoErro(e, id) }; }
  }

  /* ---------- provedores que a pessoa cadastra ---------- */
  const PERSO = 'provedoresPersonalizados', SENSIVEL = /auth|key|token|secret|cookie|senha/i;
  function defPersonalizado(p) {
    const local = !!espaco(p.base);
    return { id: p.id, nome: p.nome, familia: p.familia || 'compativel', base: p.base, linkChave: '', prefixos: [], cors: local ? 'local' : 'incerto', gratis: local, notaGratis: '', artigo: '', ordem: 500,
      resumo: T('Servidor que você cadastrou em ') + p.base.replace(/^https?:\/\//, '') + '.', recursos: { imagem: true, raciocinio: true }, modelosReserva: (p.modelos || []).map(id => ({ id, fixo: true })),
      semChave: !!p.semChave, personalizado: true, cabecalhosExtras: p.cabecalhos || {}, proxy: p.proxy || '' };
  }
  /* {id?, nome, base, chave?, semChave?, cabecalhos?:{}, modelos?:[ids]|'a, b', proxy?, familia?}. A chave vai para CA.chaves,
     e valores de cabeçalho com cara de segredo também: nas preferências fica só o nome deles. */
  function salvarPersonalizado(o) {
    const todos = (CA.prefs.get(PERSO, []) || []).slice(), i = todos.findIndex(p => p.id === o.id), antes = i >= 0 ? todos[i] : {};
    const nome = String(o.nome ?? antes.nome ?? '').trim(); if (!nome) throw new ErroIA('formato', T('Dê um nome para este provedor.'));
    const listaIds = v => (Array.isArray(v) ? v : String(v || '').split(/[\n,]+/)).map(s => String(s).trim()).filter(Boolean);
    const id = antes.id || (o.id && !defs.has(o.id) && /^p-/.test(o.id) ? o.id : 'p-' + (U.semAcento(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'meu') + '-' + U.uid().slice(-4));
    const p = { id, nome, base: normalizarBase(o.base ?? antes.base), semChave: !!(o.semChave ?? antes.semChave), modelos: listaIds(o.modelos ?? antes.modelos), proxy: conferirProxy(o.proxy ?? antes.proxy), familia: ['openai', 'anthropic', 'gemini', 'compativel'].includes(o.familia ?? antes.familia) ? (o.familia ?? antes.familia) : 'compativel', cabecalhos: antes.cabecalhos || {} };
    if (o.cabecalhos) {
      const seg = {}; p.cabecalhos = {};
      for (const [k, v] of Object.entries(o.cabecalhos)) {
        const n = k.trim(), val = String(v ?? '').trim(); if (!n) continue;
        if (!/^[\w!#$%&'*+.^`|~-]+$/.test(n) || !/^[\x20-\x7e]*$/.test(val)) throw new ErroIA('formato', T('O cabeçalho "') + n + T('" tem caractere que não pode ser enviado.'));
        if (SENSIVEL.test(n)) { seg[n] = val; p.cabecalhos[n] = null; } else p.cabecalhos[n] = val;
      }
      CA.chaves.set(id + ':cab', Object.keys(seg).length ? JSON.stringify(seg) : '');
    }
    if (i >= 0) todos[i] = p; else todos.push(p);
    CA.prefs.set(PERSO, todos); const d = registrar(defPersonalizado(p)); esquecerLista(id);
    if (o.chave !== undefined) CA.chaves.set(id, limparChave(o.chave));
    return d;
  }
  function tirarPersonalizado(id) {
    const d = defs.get(id); if (!d || !d.personalizado) return false;
    CA.prefs.set(PERSO, (CA.prefs.get(PERSO, []) || []).filter(p => p.id !== id)); CA.chaves.tirar(id); CA.chaves.tirar(id + ':cab');
    esquecerLista(id); defs.delete(id); CA.bus.emit('provedores', { provId: id }); return true;
  }
  /* Só para quem monta pedido: junta os cabeçalhos guardados com os secretos */
  function cabecalhosExtras(prov) {
    const r = {}; let seg = {}; try { seg = JSON.parse(CA.chaves.get(prov.id + ':cab') || '{}'); } catch (e) { /* nada guardado */ }
    for (const [k, v] of Object.entries(prov.cabecalhosExtras || {})) { const x = v === null ? seg[k] : v; if (x) r[k] = x; if (v === null) lembrarSegredo(x); }
    return r;
  }
  const personalizados = () => (CA.prefs.get(PERSO, []) || []).slice();
  /* Chamado também depois de importar uma cópia de segurança */
  function recarregar() {
    for (const d of [...defs.values()]) { if (d.personalizado && !personalizados().some(p => p.id === d.id)) defs.delete(d.id); else if (!d.personalizado) { aplicarAjuste(d); } }
    for (const p of personalizados()) { try { registrar(defPersonalizado(p)); } catch (e) { console.warn('Provedor personalizado ignorado', p && p.id); } }
  }

  /* ---------- raciocínio ---------- */
  const NIVEIS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
  const nomesNivel = { auto: T('Automático'), none: T('Sem raciocínio'), minimal: T('Mínimo'), low: T('Baixo'), medium: T('Médio'), high: T('Alto'), xhigh: T('Muito alto'), max: T('Máximo') };
  const APELIDOS = { nenhum: 'none', sem: 'none', nao: 'none', desligado: 'none', off: 'none', false: 'none', minimo: 'minimal', baixo: 'low', pouco: 'low', medio: 'medium', normal: 'medium', alto: 'high', muito: 'high', ligado: 'high', on: 'high', true: 'high', 'muito alto': 'xhigh', maximo: 'max' };
  const nivel = v => { v = U.semAcento(v ?? 'auto').trim(); v = APELIDOS[v] || v; return NIVEIS.includes(v) ? v : 'auto'; };
  /* O nível aceito mais perto do pedido. Modelo sem níveis conhecidos devolve 'auto' */
  function nivelPara(info, v) {
    v = nivel(v); if (v === 'auto' || !info || !info.niveis.length) return 'auto'; if (info.niveis.includes(v)) return v;
    const i = NIVEIS.indexOf(v), l = info.niveis.filter(x => NIVEIS.includes(x)); if (!l.length) return 'auto';
    /* 'none' nunca é escolhido por aproximação: quem pediu "mínimo" quer algum raciocínio */
    const c = v === 'none' ? l : l.filter(x => x !== 'none'); return (c.length ? c : l).slice().sort((a, b) => Math.abs(NIVEIS.indexOf(a) - i) - Math.abs(NIVEIS.indexOf(b) - i))[0];
  }

  /* ---------- conversar: a entrada única ---------- */
  const esperas = [900, 2600]; // novas tentativas automáticas, só antes da primeira letra
  function dormir(ms, sinal, provId) { return new Promise((ok, no) => { const t = setTimeout(() => { if (sinal) sinal.removeEventListener('abort', f); ok(); }, ms); const f = () => { clearTimeout(t); no(cancelado(provId)); }; if (sinal) sinal.aborted ? f() : sinal.addEventListener('abort', f, { once: true }); }); }
  const VOLTAS = 40;
  function prepararMensagens(l) {
    const r = (l || []).map(m => ({ papel: m.papel === 'assistant' ? 'assistant' : 'user', partes: (m.partes || (m.texto ? [{ tipo: 'texto', texto: m.texto }] : [])).filter(p => p && p.tipo !== 'ferramenta' && (p.tipo !== 'texto' || String(p.texto || '').trim())), pensamento: m.pensamento || '' })).filter(m => m.partes.length);
    /* vários provedores recusam terminar com fala do assistente */
    if (r.length && r[r.length - 1].papel === 'assistant') r.push({ papel: 'user', partes: [{ tipo: 'texto', texto: 'Continue exatamente de onde você parou, sem repetir o que já escreveu.' }], pensamento: '' });
    return r;
  }
  /* Ferramentas: params.ferramentas = [{nome, descricao, esquema}] e usarFerramentas([{id,nome,args,falha}]) -> [{id,nome,texto,erro}].
     Quando o modelo pede uma, a família chama usarFerramentas, devolve o resultado e segue a mesma resposta, por até VOLTAS rodadas. */
  async function conversar({ provId, modelo, mensagens, sistema = '', params = {}, sinal, aoEvento, usarFerramentas } = {}) {
    const prov = exigir(provId), fam = familias.get(prov.familia), chave = CA.chaves.get(provId);
    if (!fam || !fam.conversar) throw new ErroIA('desconhecido', T('Esta parte do Murmelyn não carregou. Recarregue a página.'), { provId });
    if (!modelo) throw new ErroIA('modelo', T('Escolha um modelo para conversar.'), { provId });
    conferirChave(prov, chave); lembrarSegredo(chave);
    const msgs = prepararMensagens(mensagens); if (!msgs.length) throw new ErroIA('formato', T('Escreva alguma coisa antes de enviar.'), { provId });
    const info = modeloInfo(provId, modelo), pr = Object.assign({ temperatura: null, maxTokens: null, raciocinio: 'auto', busca: false }, params);
    const ac = { texto: '', pensamento: '', fontes: [], uso: null, imagens: 0 }, urls = new Set();
    let rodadas = 0, base = null, emenda = false; const fer = usarFerramentas && Array.isArray(pr.ferramentas) ? pr.ferramentas : [];
    if (fer.length && info.ferramentas === false && aoEvento) aoEvento({ tipo: 'aviso', texto: T('Este modelo não usa ferramentas. Respondi sem elas.') });
    pr.ferramentas = info.ferramentas === false ? [] : fer;
    const usar = async (l, op = {}) => {
      if (rodadas++ >= (pr.voltas > 0 ? Math.min(pr.voltas, 300) : VOLTAS)) return null;
      if (!op.usoTotal) base = ac.uso; const s = await usarFerramentas(l); if (sinal && sinal.aborted) throw cancelado(provId); emenda = !!ac.texto; return s;
    };
    const ev = e => {
      if (!e || (sinal && sinal.aborted)) return;
      if (e.tipo === 'texto') { if (!e.delta) return; if (emenda) { emenda = false; ac.texto += '\n\n'; } ac.texto += e.delta; }
      else if (e.tipo === 'pensamento') { if (!e.delta) return; ac.pensamento += e.delta; }
      else if (e.tipo === 'fonte') { if (!/^https?:\/\//i.test(e.url || '') || urls.has(e.url)) return; urls.add(e.url); e = { tipo: 'fonte', titulo: e.titulo || e.url.replace(/^https?:\/\/(www\.)?|\/.*$/g, ''), url: e.url, trecho: e.trecho || '' }; ac.fontes.push({ titulo: e.titulo, url: e.url, trecho: e.trecho }); }
      else if (e.tipo === 'uso') { if (!e.uso) return; ac.uso = Object.assign({ entrada: 0, cache: 0, saida: 0, raciocinio: 0, custo: null }, base ? null : ac.uso, e.uso); if (base) for (const k in base) if (typeof base[k] === 'number') ac.uso[k] = ac.uso[k] == null ? (k === 'custo' ? null : base[k]) : ac.uso[k] + base[k]; e = { tipo: 'uso', uso: ac.uso }; }
      else if (e.tipo === 'imagem') ac.imagens++;
      try { if (aoEvento) aoEvento(e); } catch (x) { console.error('[aoEvento]', x); }
    };
    const local = espaco(prov.base), longo = info.pensa || local;
    const tempo = { primeiro: longo ? 240000 : 60000, ocioso: longo ? 300000 : 90000 };
    if (local && location.protocol === 'https:' && await permissaoLocal() === 'prompt') ev({ tipo: 'aviso', texto: T('Se o navegador perguntar, permita o acesso a apps deste aparelho.') });
    for (let n = 0; ; n++) {
      try {
        const r = await fam.conversar({ provId, prov, chave, modelo, info, mensagens: msgs, sistema: String(sistema || ''), params: pr, sinal, aoEvento: ev, tempo, usarFerramentas: pr.ferramentas.length ? usar : null }) || {};
        if (sinal && sinal.aborted) throw cancelado(provId);
        const uso = rodadas ? ac.uso : r.uso || ac.uso; if (uso && uso.custo == null) uso.custo = custo(provId, modelo, uso);
        return Object.assign({}, r, { texto: ac.texto || r.texto || '', pensamento: ac.pensamento || r.pensamento || '', fontes: ac.fontes.length ? ac.fontes : r.fontes || [], uso: uso || null, fim: r.fim || 'ok' });
      } catch (e) {
        const erro = sinal && sinal.aborted ? cancelado(provId) : comoErro(e, provId), nada = !ac.texto && !ac.pensamento && !ac.imagens && !rodadas;
        const espera = erro.codigo === 'servidor' ? Math.max(esperas[n] || 0, (erro.esperar || 0) * 1000) : erro.codigo === 'limite' && erro.esperar ? erro.esperar * 1000 + 250 : 0;
        if (nada && n < esperas.length && !pr.semRepetir && espera > 0 && espera <= 12000 && erro.detalhe !== T('Tempo esgotado.')) {
          ev({ tipo: 'aviso', texto: (erro.codigo === 'limite' ? T('Muitos pedidos seguidos ') : T('Sem resposta ')) + (erro.codigo === 'limite' ? nomes(prov).em : nomes(prov).de) + T('. Tentando de novo em ') + Math.ceil(espera / 1000) + ' s.' });
          await dormir(espera, sinal, provId); continue;
        }
        erro.parcial = { texto: ac.texto, pensamento: ac.pensamento, fontes: ac.fontes, uso: ac.uso }; throw erro;
      }
    }
  }
  async function gerarImagem({ provId, modelo, texto, tamanho, sinal, imagens = [] } = {}) {
    const prov = exigir(provId), fam = familias.get(prov.familia), chave = CA.chaves.get(provId); conferirChave(prov, chave); lembrarSegredo(chave);
    if (!fam || !fam.gerarImagem) throw new ErroIA('formato', nomes(prov).quem + T(' não cria imagens por aqui. Escolha um modelo de imagem de outro provedor.'), { provId });
    if (!String(texto || '').trim()) throw new ErroIA('formato', T('Descreva a imagem que você quer.'), { provId });
    try {
      const r = (await fam.gerarImagem({ provId, prov, chave, modelo, info: modeloInfo(provId, modelo), texto, tamanho, sinal, imagens }) || []).filter(i => i && i.dados);
      if (!r.length) throw new ErroIA('filtro', nomes(prov).quem + T(' não devolveu nenhuma imagem. Tente descrever de outro jeito.'), { provId });
      return r;
    } catch (e) { throw sinal && sinal.aborted ? cancelado(provId) : comoErro(e, provId); }
  }
  /* Sem saldo para mostrar é normal: devolve null em qualquer falha */
  async function saldo(id) {
    const prov = defs.get(id), fam = prov && familias.get(prov.familia), chave = CA.chaves.get(id);
    if (!prov || !prov.recursos.saldo || !fam || !fam.saldo || !chave) return null;
    try { return await fam.saldo({ provId: id, prov, chave }) || null; } catch (e) { return null; }
  }

  /* ---------- peças prontas para as famílias ---------- */
  const dataUrl = p => 'data:' + (p.mime || 'application/octet-stream') + ';base64,' + p.dados;
  const deDataUrl = u => { const m = /^data:([^;,]+)[^,]*;base64,(.+)$/s.exec(String(u || '')); return m ? { mime: m[1], dados: m[2] } : null; };
  /* argumentos chegam como texto em pedaços; se vier quebrado, o modelo recebe o erro e corrige */
  const chamada = (id, nome, bruto) => { if (bruto && typeof bruto === 'object') return { id, nome, args: bruto }; try { const a = JSON.parse(bruto || '{}'); return { id, nome, args: a && typeof a === 'object' ? a : {} }; } catch (e) { return { id, nome, args: {}, falha: 'Os argumentos não são um JSON válido: ' + e.message }; } };
  const textoArquivo = p => '<arquivo nome="' + String(p.nome || 'arquivo').replace(/"/g, "'") + '">\n' + p.texto + '\n</arquivo>';

  CA.provedores = {
    lista, get: id => defs.get(id), conectados, registrar, ajustar, ligar, desligar, reconhecer, testar, modelos, modeloInfo, custo, conversar, gerarImagem, saldo,
    salvarPersonalizado, tirarPersonalizado, personalizados, recarregar, ajudaLocal, nomesNivel,
    familia(nome, impl) { familias.set(nome, Object.assign(familias.get(nome) || {}, impl)); },
    temFamilia: nome => familias.has(nome),
    uteis: { chamada, lerSSE, pedir, erroDaResposta, erroDoCorpo, erroDeRede, comoErro, cancelado, esconder, limparChave, nivel, nivelPara, NIVEIS, nomes, espaco, comProxy, cabecalhosExtras, normalizarBase, dataUrl, deDataUrl, textoArquivo, nomeBonito, precoAgora, emPico, esperas, NAO_CONVERSA, GERA_IMAGEM }
  };

  /* ================= definições ================= */
  const P = (entrada, saida, cache, mais) => Object.assign({ entrada, cache: cache ?? null, saida }, mais);
  const M = (id, nome, resumo, mais) => Object.assign({ id, nome, resumo }, mais);
  const MI = 1000000, SEM = ['none'], BMA = ['low', 'medium', 'high'], TODOS = [...BMA, 'xhigh', 'max'];
  const LONGO = (e, c, s) => ({ longo: { acima: 272000, entrada: e, cache: c, saida: s } });

  [
    { id: 'openai', nome: 'OpenAI', artigo: 'a', ordem: 10, conferido: '2026-12-28', familia: 'openai', base: 'https://api.openai.com/v1', linkChave: 'https://platform.openai.com/api-keys', prefixos: ['sk-proj-', 'sk-svcacct-', 'sk-'], cors: 'ok', gratis: false,
      notaGratis: T('Não tem plano grátis para a API. Você coloca crédito e paga pelo que usar.'), resumo: T('Os modelos GPT, com busca na web, imagens e conversa por voz em tempo real.'),
      recursos: { imagem: true, pdf: true, busca: true, raciocinio: true, gerarImagem: true, tts: Date.now() < Date.UTC(2027, 0, 6), stt: true, tempoReal: true },
      modelosReserva: [
        M('gpt-6.2-sol', 'GPT-6.2 Sol', T('Equilíbrio para o dia a dia.'), { ctx: 1050000, saidaMax: 128000, preco: P(2, 10, .1, LONGO(4, .2, 15)), ve: true, pdf: true, niveis: TODOS, recomendado: true }),
        M('gpt-6.3-astra', 'GPT-6.3 Astra', T('O mais capaz da OpenAI, para problemas difíceis.'), { ctx: 1050000, saidaMax: 128000, preco: P(8, 40, .4, LONGO(16, .8, 60)), ve: true, pdf: true, niveis: TODOS, novo: true }),
        M('gpt-6.1-terra', 'GPT-6.1 Terra', T('Rápido e bom com imagens.'), { ctx: 1050000, saidaMax: 128000, preco: P(1, 5, .05, LONGO(2, .1, 7.5)), ve: true, pdf: true, niveis: [...SEM, ...TODOS] }),
        M('gpt-6-luna', 'GPT-6 Luna', T('O mais barato, para tarefas simples.'), { ctx: 1050000, saidaMax: 128000, preco: P(.1, .5, .01, LONGO(.2, .02, .75)), ve: true, pdf: true, niveis: [...SEM, ...TODOS] }),
        M('gpt-image-2.6-flare', 'GPT Image 2.6 Flare', T('Cria imagens com rapidez.'), { tipo: 'imagem', imagem: true, fixo: true, ve: true }),
        M('gpt-image-2.6-sunburst', 'GPT Image 2.6 Sunburst', T('Cria imagens com mais detalhe.'), { tipo: 'imagem', imagem: true, fixo: true, ve: true })] },

    { id: 'anthropic', nome: 'Anthropic (Claude)', artigo: 'a', ordem: 20, conferido: '2026-12-28', familia: 'anthropic', base: 'https://api.anthropic.com', linkChave: 'https://platform.claude.com/settings/keys', prefixos: ['sk-ant-'], cors: 'ok', gratis: false,
      notaGratis: T('Não tem plano grátis para a API. A compra mínima de crédito é de US$ 5.'), resumo: T('Os modelos Claude, fortes em texto, código e documentos longos.'),
      recursos: { imagem: true, pdf: true, busca: true, raciocinio: true },
      modelosReserva: [
        M('claude-opus-5-6', 'Claude Opus 5.6', T('Muito forte em código, análise e texto longo.'), { ctx: MI, saidaMax: 128000, preco: P(4, 20, .2), ve: true, pdf: true, niveis: TODOS, recomendado: true }),
        M('claude-sonnet-5-6', 'Claude Sonnet 5.6', T('Rápido e capaz, por metade do preço do Opus.'), { ctx: MI, saidaMax: 128000, preco: P(2, 10, .1), ve: true, pdf: true, niveis: TODOS }),
        M('claude-haiku-5-5', 'Claude Haiku 5.5', T('O mais barato e rápido da família.'), { ctx: MI, saidaMax: 128000, preco: P(.1, .5, .01, { longo: { acima: 100000, entrada: .5, cache: .05, saida: 2.5 } }), ve: true, pdf: true, niveis: [...SEM, ...TODOS] }),
        M('claude-fable-5-2', 'Claude Fable 5.2', T('O topo da linha, para trabalho pesado.'), { ctx: MI, saidaMax: 128000, preco: P(8, 40, .2), ve: true, pdf: true, niveis: TODOS }),
        M('claude-opus-5-5', 'Claude Opus 5.5', T('A versão anterior do Opus.'), { ctx: MI, saidaMax: 128000, preco: P(4, 20, .2), ve: true, pdf: true, niveis: TODOS }),
        M('claude-haiku-4-5', 'Claude Haiku 4.5', T('Geração anterior, com contexto menor.'), { ctx: 200000, saidaMax: 64000, preco: P(1, 5, .1), ve: true, pdf: true, pensa: true })] },

    { id: 'gemini', nome: 'Google Gemini', artigo: 'o', ordem: 30, conferido: '2026-12-28', familia: 'gemini', base: 'https://generativelanguage.googleapis.com/v1beta', linkChave: 'https://aistudio.google.com/api-keys', prefixos: ['AIza', 'AQ.'], cors: 'ok', gratis: true,
      notaGratis: T('Dá para usar de graça, com limite por dia. No plano grátis o Google pode usar suas conversas para melhorar os produtos dele.'), resumo: T('Bom para começar sem pagar, com voz em tempo real, imagens e PDF.'),
      recursos: { imagem: true, pdf: true, busca: true, raciocinio: true, gerarImagem: true, tts: true, stt: true, tempoReal: true },
      modelosReserva: [
        M('gemini-helium', 'Gemini Helium', T('O mais novo do Google, bom em quase tudo.'), { ctx: 1048576, saidaMax: 65536, preco: P(1.5, 7.5), ve: true, pdf: true, niveis: ['minimal', ...BMA, 'xhigh'], gratis: true, novo: true, recomendado: true }),
        M('gemini-3.5-flash-lite', 'Gemini 3.5 Flash Lite', T('Rápido e com a maior cota grátis.'), { ctx: 1048576, saidaMax: 65536, preco: P(.3, 2.5, .03), ve: true, pdf: true, niveis: ['minimal', ...BMA], gratis: true }),
        M('gemini-3.8-flash', 'Gemini 3.8 Flash', T('Ágil, com bom raciocínio.'), { ctx: 1048576, saidaMax: 65536, preco: P(.75, 3.75, .075, { mudanca: { em: '2027-01-01', entrada: 1.5, cache: .15, saida: 7.5 } }), ve: true, pdf: true, niveis: BMA, gratis: true }),
        M('gemini-4-neon', 'Gemini 4 Neon', T('Mais capaz, só no plano pago.'), { ctx: 1048576, saidaMax: 65536, preco: P(3, 15), ve: true, pdf: true, niveis: [...BMA, 'xhigh'] }),
        M('gemini-4-carbon', 'Gemini 4 Carbon', T('O melhor raciocínio do Google, só no plano pago.'), { ctx: 1048576, saidaMax: 65536, preco: P(4, 20), ve: true, pdf: true, niveis: BMA }),
        M('gemini-3.1-flash-lite', 'Gemini 3.1 Flash Lite', T('Geração anterior, muito barato.'), { ctx: 1048576, saidaMax: 65536, preco: P(.25, 1.5, .025), ve: true, pdf: true, niveis: ['minimal', ...BMA], gratis: true }),
        M('gemini-nano-banana-3', 'Nano Banana 3', T('Cria e edita imagens. Só no plano pago.'), { tipo: 'imagem', imagem: true, ve: true, novo: true, fixo: true })] },

    { id: 'openrouter', nome: 'OpenRouter', artigo: 'o', ordem: 5, familia: 'compativel', base: 'https://openrouter.ai/api/v1', linkChave: 'https://openrouter.ai/keys', prefixos: ['sk-or-'], cors: 'ok', gratis: true, listaSemChave: true,
      notaGratis: T('Tem modelos grátis, até 50 pedidos por dia. Quem já comprou 10 dólares de crédito ganha até 1.000 por dia.'), resumo: T('Uma chave só para centenas de modelos, de quase todas as empresas.'),
      recursos: { imagem: true, pdf: true, busca: true, raciocinio: true, gerarImagem: true, tts: true, stt: true, saldo: true }, niveisPadrao: BMA,
      modelosReserva: [
        M('openrouter/free', T('Grátis automático'), T('Escolhe um modelo grátis que dê conta do pedido.'), { preco: P(0, 0, 0), gratis: true, ve: true, recomendado: true, fixo: true }),
        M('openrouter/auto', T('Escolha automática'), T('O OpenRouter decide o modelo. O preço varia.'), { ve: true, pensa: true }),
        M('deepseek/deepseek-v4.1-flash', 'DeepSeek V4.1 Flash', T('Barato e bom no geral.'), { ve: true, pensa: true }),
        M('google/gemini-3.8-flash', 'Gemini 3.8 Flash', T('Ágil, vê imagens e lê PDF.'), { ve: true, pdf: true, pensa: true }),
        M('x-ai/grok-4.7', 'Grok 4.7', T('O mais novo da xAI.'), { ve: true, pensa: true }),
        M('openai/gpt-6-sol', 'GPT-6 Sol', T('O modelo do dia a dia da OpenAI.'), { ve: true, pdf: true, pensa: true })] },

    { id: 'groq', nome: 'Groq', artigo: 'a', ordem: 40, conferido: '2026-12-28', familia: 'compativel', base: 'https://api.groq.com/openai/v1', linkChave: 'https://console.groq.com/keys', prefixos: ['gsk_'], cors: 'ok', gratis: true,
      notaGratis: T('Grátis até cerca de 100 pedidos por dia em cada modelo. A transcrição de voz tem um limite parecido, contado à parte.'), resumo: T('Respostas quase instantâneas e transcrição de voz muito boa em português.'),
      recursos: { imagem: true, raciocinio: true, stt: true },
      modelosReserva: [
        M('openai/gpt-oss-120b', 'GPT OSS 120B', T('Muito rápido, bom raciocínio.'), { ctx: 131072, saidaMax: 65536, preco: P(.33, .71), ve: false, niveis: BMA, gratis: true, recomendado: true }),
        M('openai/gpt-oss-20b', 'GPT OSS 20B', T('Menor e ainda mais rápido.'), { ctx: 131072, saidaMax: 65536, preco: P(.17, .36), ve: false, niveis: BMA, gratis: true }),
        M('qwen/qwen3.8-27b', 'Qwen3.8 27B', T('Vê até 3 imagens por vez.'), { ctx: 131072, saidaMax: 16384, preco: P(.8, 4), ve: true, niveis: [...SEM, ...BMA], gratis: true })] },

    { id: 'deepseek', nome: 'DeepSeek', artigo: 'a', ordem: 50, conferido: '2026-12-28', familia: 'compativel', base: 'https://api.deepseek.com', linkChave: 'https://platform.deepseek.com/api_keys', prefixos: ['sk-'], cors: 'ok', gratis: false,
      notaGratis: T('Não tem plano grátis. O preço dobra em alguns horários de dia útil, como das 22h à 1h em Brasília.'), resumo: T('Bom raciocínio por centavos, com busca na web incluída.'),
      recursos: { imagem: true, busca: true, raciocinio: true, stt: true, saldo: true },
      modelosReserva: [
        M('deepseek-flash', 'DeepSeek Flash', T('Rápido, vê imagens e busca na web.'), { ctx: MI, saidaMax: 393216, preco: P(.15, .6, .003, { pico: { entrada: .3, cache: .006, saida: 1.2 } }), ve: true, niveis: [...SEM, 'low', 'high', 'max'], busca: true, recomendado: true }),
        M('deepseek-v4-pro', 'DeepSeek V4 Pro', T('Mais forte em raciocínio e código, só texto.'), { ctx: MI, saidaMax: 393216, preco: P(.66, 1.98, .022, { pico: { entrada: 1.32, cache: .044, saida: 3.96 } }), ve: false, niveis: [...SEM, 'low', 'high', 'max'], busca: false })] },

    { id: 'mistral', nome: 'Mistral', artigo: 'a', ordem: 60, conferido: '2026-12-28', familia: 'compativel', base: 'https://api.mistral.ai/v1', linkChave: 'https://console.mistral.ai/home?profile_dialog=api-keys', prefixos: [], cors: 'ok', gratis: false,
      notaGratis: T('Não confirmei plano grátis. Os modelos menores custam centavos.'), resumo: T('Empresa francesa, com modelos baratos e voz em português.'),
      recursos: { imagem: true, pdf: true, busca: true, raciocinio: true, tts: true, stt: true },
      modelosReserva: [
        M('mistral-large-4', 'Mistral Large 4', T('O mais capaz da Mistral.'), { ctx: MI, preco: P(.7, 2.1, .07), ve: true, niveis: BMA, recomendado: true }),
        M('mistral-5-flash', 'Mistral 5 Flash', T('Novo, rápido e barato.'), { ctx: MI, saidaMax: 256000, preco: P(.21, .6, .025), ve: true, pensa: true, novo: true }),
        M('mistral-5-nano', 'Mistral 5 Nano', T('O mais barato dos novos.'), { ctx: MI, saidaMax: 256000, preco: P(.105, .3, .0125), ve: true, pensa: true, novo: true }),
        M('mistral-small-latest', 'Mistral Small', T('Pequeno e estável.'), { ctx: 256000, preco: P(.15, .6), ve: true, niveis: [...SEM, 'high'] })] },

    { id: 'xai', nome: 'xAI (Grok)', artigo: 'a', ordem: 70, conferido: '2026-12-28', familia: 'compativel', base: 'https://api.grok.com/v1', baseReserva: 'https://api.x.ai/v1', linkChave: 'https://console.x.ai/team/default/api-keys', prefixos: ['xai-'], cors: 'incerto', gratis: false,
      notaGratis: T('Não tem plano grátis. Há relatos de bloqueio a páginas da web. Se não conectar, use o Grok pelo OpenRouter.'), resumo: T('Os modelos Grok, com busca na web.'),
      recursos: { imagem: true, busca: true, raciocinio: true, tts: true, stt: true, tempoReal: true },
      modelosReserva: [
        M('grok-4.7', 'Grok 4.7', T('O mais novo da xAI.'), { ctx: 500000, preco: P(2, 6, .5, { longo: { acima: 200000, entrada: 4, cache: 1, saida: 12 } }), ve: true, niveis: [...BMA, 'xhigh'], recomendado: true }),
        M('grok-4.6', 'Grok 4.6', T('A versão anterior, pelo mesmo preço.'), { ctx: 500000, preco: P(2, 6, .5, { longo: { acima: 200000, entrada: 4, cache: 1, saida: 12 } }), ve: true, niveis: [...BMA, 'xhigh'] }),
        M('grok-4.5', 'Grok 4.5', T('Geração anterior.'), { ctx: 500000, preco: P(2, 6, .3, { longo: { acima: 200000, entrada: 4, cache: .6, saida: 12 } }), ve: true, niveis: BMA }),
        M('grok-4.3', 'Grok 4.3', T('Mais barato, com contexto maior.'), { ctx: MI, preco: P(1.25, 2.5, .2, { longo: { acima: 200000, entrada: 2.5, cache: .4, saida: 5 } }), ve: true, niveis: ['none', 'low', 'medium'] })] },

    { id: 'cerebras', nome: 'Cerebras', artigo: 'a', ordem: 80, familia: 'compativel', base: 'https://api.cerebras.ai/v1', linkChave: 'https://cloud.cerebras.ai', prefixos: ['csk-'], cors: 'ok', gratis: false,
      notaGratis: T('Dá 5 dólares para testar por 30 dias, mas pede um cartão.'), resumo: T('Feito para responder rápido, com poucos modelos.'), recursos: { imagem: true, raciocinio: true },
      modelosReserva: [
        M('gpt-oss-120b', 'GPT OSS 120B', T('Muito rápido, bom raciocínio.'), { preco: P(.35, .75), ve: false, niveis: BMA, recomendado: true }),
        M('qwen-3.8-27b', 'Qwen 3.8 27B', T('Rápido e vê imagens.'), { preco: P(.99, 1.49), ve: true, niveis: [...SEM, ...BMA] })] },

    { id: 'together', nome: 'Together AI', artigo: 'a', ordem: 90, familia: 'compativel', base: 'https://api.together.ai/v1', linkChave: 'https://api.together.ai/settings/api-keys', prefixos: ['tgp_v1_'], cors: 'ok', gratis: false,
      notaGratis: T('Não tem plano grátis. É preciso comprar crédito antes de usar.'), resumo: T('Grande coleção de modelos abertos.'), recursos: { imagem: true, raciocinio: true }, niveisPadrao: [...SEM, 'high'],
      modelosReserva: [
        M('deepseek-ai/DeepSeek-V4.1-Flash-1214', 'DeepSeek V4.1 Flash', T('Barato e bom no geral.'), { pensa: true, recomendado: true }),
        M('moonshotai/Kimi-K3', 'Kimi K3', T('Forte em código e textos longos.'), { ve: true, pensa: true }),
        M('openai/gpt-oss-120b', 'GPT OSS 120B', T('Aberto, com bom raciocínio.'), { ve: false, niveis: BMA }),
        M('Qwen/Qwen3.5-9B', 'Qwen3.5 9B', T('Pequeno e vê imagens.'), { ve: true, pensa: true })] },

    { id: 'fireworks', nome: 'Fireworks', artigo: 'a', ordem: 100, familia: 'compativel', base: 'https://api.fireworks.ai/inference/v1', linkChave: 'https://app.fireworks.ai/settings/users/api-keys', prefixos: ['fw_'], cors: 'ok', gratis: false,
      notaGratis: T('Dá 1 dólar para experimentar. Depois pede uma forma de pagamento.'), resumo: T('Modelos abertos com boa velocidade.'), recursos: { imagem: true, raciocinio: true },
      modelosReserva: [
        M('accounts/fireworks/models/deepseek-v4p1-flash-1214', 'DeepSeek V4.1 Flash', T('Barato e bom no geral.'), { preco: P(.15, .6), pensa: true, recomendado: true }),
        M('accounts/fireworks/models/glm-5p3-flash', 'GLM-5.3 Flash', T('Rápido e vê imagens.'), { preco: P(.15, .5, .03), ve: true, pensa: true }),
        M('accounts/fireworks/models/kimi-k3', 'Kimi K3', T('Forte em código e textos longos.'), { ve: true, pensa: true })] },

    { id: 'moonshot', nome: 'Moonshot (Kimi)', artigo: 'a', ordem: 110, familia: 'compativel', base: 'https://api.moonshot.ai/v1', linkChave: 'https://platform.moonshot.ai/console/api-keys', prefixos: ['sk-'], cors: 'ok', gratis: false,
      notaGratis: T('Não tem plano grátis. Começa com 1 dólar de crédito. Chaves da assinatura Kimi Code não funcionam aqui.'), resumo: T('Os modelos Kimi, com contexto enorme.'), recursos: { imagem: true, raciocinio: true },
      modelosReserva: [
        M('kimi-k3.1-pro', 'Kimi K3.1 Pro', T('O mais novo da família Kimi.'), { ctx: MI, preco: P(2, 10), ve: true, niveis: ['low', 'high', 'max'], recomendado: true }),
        M('kimi-k3', 'Kimi K3', T('Forte em código e textos longos.'), { ctx: MI, preco: P(3, 15), ve: true, niveis: ['low', 'high', 'max'] })] },

    { id: 'qwen', nome: 'Qwen (Alibaba)', artigo: 'o', ordem: 120, conferido: '2026-12-28', familia: 'compativel', base: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', linkChave: 'https://modelstudio.console.alibabacloud.com', prefixos: ['sk-'], cors: 'ok', gratis: true,
      notaGratis: T('Na região de Singapura são 1 milhão de tokens grátis por modelo, por 90 dias. Ligue "Free Quota Only" lá para não ser cobrado depois.'), resumo: T('Os modelos Qwen, com preço baixo. A chave precisa ser da região do endereço.'),
      recursos: { imagem: true, raciocinio: true }, niveisPadrao: [...SEM, 'high'],
      bases: [{ nome: T('Singapura'), base: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1' }, { nome: T('Estados Unidos'), base: 'https://dashscope-us.aliyuncs.com/compatible-mode/v1' }, { nome: T('Pequim'), base: 'https://dashscope.aliyuncs.com/compatible-mode/v1' }],
      modelosReserva: [
        M('qwen4-max', 'Qwen4 Max', T('O mais capaz da família.'), { ctx: MI, preco: P(1.5, 4.5), ve: true, pensa: true, recomendado: true }),
        M('qwen3.8-flash', 'Qwen3.8 Flash', T('Rápido e barato.'), { conferido: false, preco: P(.15, .47), ve: true, pensa: true }),
        M('qwen4-35b-a3b', 'Qwen4 35B', T('O mais barato, para tarefas simples.'), { conferido: false, preco: P(.06, .36), ve: true, pensa: true })] },

    { id: 'cohere', nome: 'Cohere', artigo: 'a', ordem: 130, familia: 'compativel', base: 'https://api.cohere.ai/compatibility/v1', linkChave: 'https://dashboard.cohere.com/api-keys', prefixos: [], cors: 'ok', gratis: true,
      notaGratis: T('A chave de teste é grátis e vale para 1.000 pedidos por mês.'), resumo: T('Modelos Command, bons para texto de trabalho em vários idiomas.'), recursos: { imagem: true, raciocinio: true },
      modelosReserva: [
        M('command-a-plus-05-2026', 'Command A Plus', T('O mais capaz, vê imagens.'), { ve: true, pensa: true, gratis: true, recomendado: true }),
        M('command-a-03-2025', 'Command A', T('Bom para escrever e resumir.'), { ve: false, pensa: false, gratis: true }),
        M('command-r7b-12-2024', 'Command R7B', T('Pequeno e rápido.'), { ve: false, pensa: false, gratis: true })] },

    { id: 'huggingface', nome: 'Hugging Face', artigo: 'a', ordem: 140, familia: 'compativel', base: 'https://router.huggingface.co/v1', linkChave: 'https://huggingface.co/settings/tokens/new?ownUserPermissions=inference.serverless.write&tokenType=fineGrained', prefixos: ['hf_'], cors: 'ok', gratis: false, listaSemChave: true,
      notaGratis: T('A conta grátis não inclui mais uso de modelos. A conta PRO dá 2 dólares por mês.'), resumo: T('Modelos abertos servidos por várias empresas, com um token só.'), recursos: { imagem: true, raciocinio: true },
      modelosReserva: [
        M('deepseek-ai/DeepSeek-V4.1-Flash', 'DeepSeek V4.1 Flash', T('Barato e bom no geral.'), { pensa: true, recomendado: true }),
        M('openai/gpt-oss-120b', 'GPT OSS 120B', T('Aberto, com bom raciocínio.'), { ve: false, niveis: BMA }),
        M('zai-org/GLM-5.3-Flash', 'GLM-5.3 Flash', T('Rápido e vê imagens.'), { ve: true, pensa: true })] },

    { id: 'zai', nome: 'Z.ai (GLM)', artigo: 'a', ordem: 200, conferido: '2026-12-28', familia: 'compativel', base: 'https://api.z.ai/api/paas/v4', linkChave: 'https://z.ai/manage-apikey/apikey-list', prefixos: [], cors: 'incerto', gratis: true,
      notaGratis: T('Os modelos Flash são grátis. O acesso direto do navegador falha com frequência. Pelo OpenRouter costuma ir melhor.'), resumo: T('Os modelos GLM, alguns grátis. A conexão pelo navegador é instável.'), recursos: { imagem: true, raciocinio: true },
      modelosReserva: [
        M('glm-4.7-flash', 'GLM-4.7 Flash', T('Grátis, para o dia a dia.'), { preco: P(0, 0, 0), ve: false, niveis: [...SEM, 'high'], gratis: true, recomendado: true, fixo: true }),
        M('glm-4.6v-flash', 'GLM-4.6V Flash', T('Grátis e vê imagens.'), { preco: P(0, 0, 0), ve: true, niveis: [...SEM, 'high'], gratis: true, fixo: true }),
        M('glm-4.5-flash', 'GLM-4.5 Flash', T('Grátis, geração anterior.'), { preco: P(0, 0, 0), ve: false, niveis: [...SEM, 'high'], gratis: true, fixo: true }),
        M('glm-5.4', 'GLM-5.4', T('O mais capaz da Z.ai.'), { preco: P(1.4, 4.4, .26), ve: true, niveis: ['low', 'high', 'max'] }),
        M('glm-5.3-flash', 'GLM-5.3 Flash', T('Rápido, barato e vê imagens.'), { preco: P(.15, .5, .03), ve: true, niveis: ['low', 'high', 'max'] })] },

    { id: 'nvidia', nome: 'NVIDIA', artigo: 'a', ordem: 210, familia: 'compativel', base: 'https://integrate.api.nvidia.com/v1', linkChave: 'https://build.nvidia.com/settings/api-keys', prefixos: ['nvapi-'], cors: 'bloqueado', gratis: true,
      notaGratis: T('É grátis para testar, mas a NVIDIA bloqueia páginas da web. Só funciona com um proxy seu.'), resumo: T('Vários modelos abertos. Bloqueia o navegador, então precisa de proxy.'), recursos: { imagem: true, raciocinio: true },
      modelosReserva: [
        M('nvidia/nemotron-3.5-super-vl-120b-a12b', 'Nemotron 3.5 Super VL', T('Vê imagens.'), { ve: true, pensa: true, gratis: true, recomendado: true }),
        M('nvidia/nemotron-3.5-lightning-30b-a3b', 'Nemotron 3.5 Lightning', T('Rápido, só texto.'), { ve: false, pensa: true, gratis: true }),
        M('qwen/qwen4-35b-a3b', 'Qwen4 35B', T('Leve e barato.'), { pensa: true, gratis: true })] },

    { id: 'sambanova', nome: 'SambaNova', artigo: 'a', ordem: 220, familia: 'compativel', base: 'https://api.sambanova.ai/v1', linkChave: 'https://cloud.sambanova.ai', prefixos: [], cors: 'bloqueado', gratis: true,
      notaGratis: T('Grátis até 20 pedidos por dia, mas costuma bloquear páginas da web. Se não conectar, precisa de um proxy seu.'), resumo: T('Modelos abertos com boa velocidade. Costuma bloquear o navegador.'), recursos: { raciocinio: true },
      modelosReserva: [
        M('gpt-oss-120b', 'GPT OSS 120B', T('Bom raciocínio.'), { ve: false, niveis: BMA, gratis: true, recomendado: true }),
        M('DeepSeek-V3.1', 'DeepSeek V3.1', T('Bom no geral.'), { ve: false, pensa: true, gratis: true }),
        M('Meta-Llama-3.3-70B-Instruct', 'Llama 3.3 70B', T('Clássico aberto da Meta.'), { ve: false, gratis: true })] },

    { id: 'ollama', nome: 'Ollama', artigo: 'o', ordem: 300, familia: 'compativel', base: 'http://localhost:11434/v1', linkChave: 'https://ollama.com/download', prefixos: [], cors: 'local', gratis: true, semChave: true,
      notaGratis: T('Grátis e sem internet. Usa a memória e a placa de vídeo do seu computador.'), resumo: T('Modelos rodando no seu computador, sem mandar nada para fora.'), recursos: { imagem: true, raciocinio: true }, modelosReserva: [] },
    { id: 'lmstudio', nome: 'LM Studio', artigo: 'o', ordem: 310, familia: 'compativel', base: 'http://localhost:1234/v1', linkChave: 'https://lmstudio.ai/download', prefixos: [], cors: 'local', gratis: true, semChave: true,
      notaGratis: T('Grátis e sem internet. Usa a memória e a placa de vídeo do seu computador.'), resumo: T('Programa com janela para baixar e rodar modelos no seu computador.'), recursos: { imagem: true, raciocinio: true }, modelosReserva: [] }
  ].forEach(registrar);
  recarregar();

  /* Traz as listas guardadas para a memória: modeloInfo é síncrono e precisa delas */
  CA.aoIniciar(async function listasDeModelos() {
    try { for (const r of await CA.db.todos('kv')) if (r && String(r.id).startsWith('modelos:') && Array.isArray(r.lista) && !vivas.has(r.id.slice(8))) { vivas.set(r.id.slice(8), r); limparInfo(r.id.slice(8)); } } catch (e) { /* sem banco, fica a reserva */ }
  }, 20);
})(window.CA);
