/* Murmelyn: quem lê (texto para voz) e quem ouve (voz para texto).

   CA.voz.leitores / CA.voz.ouvintes: tabelas com lista(), get(id), registrar(def), disponiveis(), atual() e automatico().
     leitor  = {id, nome, provChave, cors:'ok'|'incerto', gratis, custo, vel, disponivel(), await vozes() -> [{id,nome,nota,online}],
                sintetizar(texto,{voz,vel,sinal,anterior}) -> 'direto' | iterável assíncrono de {tipo:'pcm',bytes,taxa} ou {tipo:'codificado',dados,mime}}
               o 'direto' (navegador) tem dizer(texto,{voz,vel,aoComecar}) -> Promise<bool>
     ouvinte = {id, nome, provChave, cors, gratis, custo, aoVivo, disponivel(),
                aoVivo:  await iniciar({trilha,idioma,aoParcial,aoFinal,aoErro}) -> {parar()};  micLivre() = precisa do microfone só para ele
                senão:   await transcrever(wavBlob,{idioma,sinal}) -> texto}
   CA.voz.servicos: contas só de voz (ElevenLabs, Deepgram, Google Cloud) para a tela de chaves: lista(), get(id), await testar(id, chave) -> {ok, erro}.

   Falar:
     falar(texto,{aoFim,aoFrase,aoErro,leitor,voz,vel,idioma})     lê um texto inteiro
     fluxoFala({mesmas opções}) -> {juntar(delta), terminar(), parar()}   lê enquanto a resposta chega
        aoFrase({texto, indice}) quando a frase começa a soar; aoFim({completo, falado, erro}) com o que soou de verdade
     calar()  falando()  faladoAgora()  falaDireta()  vozes(leitorId?)  testarVoz({leitor,voz,vel}) -> {ok, erro}
     definirVoz(leitorId, vozId)  vozEscolhida(leitorId)
   Ouvir (escolhe, troca sozinho quando um serviço falha, e diz quando a pessoa terminou):
     await ouvir({aoInicio, aoParcial, aoFinal(texto), aoTurno(texto), aoSuspeita, aoFalso, aoTranscrevendo(bool), aoNada, aoTroca, aoErro,
                  falando(), saida(), faladoAgora(), esperaMs, ouvinte, idioma})
        -> {parar(), pausar(bool), terminarJa(), ouvinte(), porVoz()}   porVoz() false = interromper só por toque
   Texto: Frases, limparParaFala(), limparTranscricao(), fraseAberta(), pareceEco(), soAcompanha(), pedeParar()
   Preferências: voz.leitor, voz.ouvinte ('auto' ou id), voz.voz ({leitorId: vozId}), voz.velocidade (0.5 a 2), voz.idioma, voz.volume (0 a 100),
     voz.microfone (id), voz.fone (bool)
   Eventos no bus: 'voz:fala' {estado:'comecou'|'parou'}, 'voz:troca' {tipo:'leitor'|'ouvinte', de, para, erro} */
'use strict';
(function (CA) {
  const U = CA.util, voz = CA.voz = CA.voz || {}, A = voz.audio, { Erro } = voz;
  let idiomaDaVez = '';      // o tradutor lê uma frase noutro idioma sem mexer no ajuste da pessoa
  Object.assign(CA.prefs.padroes, { 'voz.leitor': 'auto', 'voz.ouvinte': 'auto', 'voz.voz': {}, 'voz.velocidade': 1, 'voz.tom': 1, 'voz.qualidade': 'media', 'voz.idioma': CA.idioma.voz, 'voz.volume': 100, 'voz.microfone': '', 'voz.fone': false });
  const pref = k => CA.prefs.get('voz.' + k), idiomaAtual = () => idiomaDaVez || pref('idioma') || 'pt-BR', curto = l => String(l || 'pt').split(/[-_]/)[0].toLowerCase();
  const normal = s => U.semAcento(s).match(/[a-z0-9]+/g) || [];

  /* ================= texto que vira fala ================= */
  const EMOJI = /[\p{Extended_Pictographic}\u200d\ufe0f\u20e3\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}]/gu;
  function limparParaFala(md) {
    let t = String(md || '');
    t = t.replace(/^[ \t]*(```|~~~)[\s\S]*?(^[ \t]*\1[ \t]*$|$(?![\s\S]))/gm, '\n').replace(/\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]/g, T(' (fórmula na tela) '));
    t = t.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[?\[\d+\]\]?(\([^)]*\))?/g, '').replace(/\[([^\]]+)\]\((?:[^()]|\([^)]*\))*\)/g, '$1');
    t = t.replace(/^\s*\|?[\s:|-]*-{3,}[\s:|-]*\|?\s*$/gm, '');                                  // linha que separa o cabeçalho da tabela, e ---
    t = t.replace(/^\s*\|(.+)\|\s*$/gm, (_, l) => l.split('|').map(c => c.trim()).filter(Boolean).join(', ') + '.');
    if (CA.markdown && CA.markdown.paraTexto) { try { const x = CA.markdown.paraTexto(t); if (typeof x === 'string') t = x; } catch (e) { /* segue só com a limpeza daqui */ } }
    t = t.replace(/https?:\/\/(?:www\.)?([^\s/)\]>"']+)[^\s)\]>"']*/g, (_, h) => h.replace(/[.,;:]+$/, ''));
    t = t.replace(/<\/?[a-z][^>\n]*>/gi, ' ').replace(/^\s{0,3}#{1,6}\s+/gm, '').replace(/^\s*>\s?/gm, '').replace(/^\s*[-*+•]\s+(\[[ xX]\]\s+)?/gm, '');
    t = t.replace(/`+([^`]*)`+/g, '$1').replace(/(\*\*|__|~~)(\S)/g, '$2').replace(/(\S)(\*\*|__|~~)/g, '$1').replace(/(^|[^\w*])[*_](\S)/gm, '$1$2').replace(/(\S)[*_](?=[^\w*]|$)/gm, '$1').replace(/[`*]+/g, ' ');
    t = t.replace(EMOJI, '').replace(/\s*(?:->|→|=>)\s*/g, ', ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, 'e');
    return t.replace(/[ \t]+/g, ' ').replace(/ +([.,;:!?])/g, '$1').replace(/\n{2,}/g, '\n').trim();
  }
  voz.idiomaAgora = () => idiomaAtual();
  const temVoz = s => /[\p{L}\p{N}]/u.test(s);

  /* Abreviações que levam ponto e não terminam frase. */
  const ABREV = new Set('dr dra drs sr sra srta srs prof profa exmo exma ilmo ex p pag pags pág págs art arts n nº num núm tel cel av r rod tv jr ltda cia min máx max aprox vol cap fig ed séc sec gov gen gal cap eng arq adv obs ref vs v cf op sta sto st mr mrs ms inc no depto dep dir pres min fl fls inf sup jan fev mar abr jun jul ago set out nov dez seg ter qua qui sex sáb'.split(' '));
  // Estas também existem como palavra ou fecham frase: só contam como abreviação quando o que vem depois não começa frase nova.
  const DUVIDA = new Set('etc cia ltda jr min no set out mar ex ed r v p n sec max dir dez seg sup inf cap'.split(' '));

  /* Corta o texto que vai chegando em frases prontas para ler. Pula blocos de código e fórmulas. */
  class Frases {
    constructor({ minimo = 25, primeiro = 12, maximo = 180, avisoCodigo = T('O código está na tela.') } = {}) { Object.assign(this, { minimo, primeiro, maximo, avisoCodigo, buf: '', saiu: 0, cerca: null, avisou: false }); }
    juntar(t) { this.buf += String(t || ''); return this._tirar(false); }
    terminar() { const r = this._tirar(true); this.buf = ''; this.cerca = null; return r; }
    _tirar(fim) {
      const out = [];
      for (;;) {
        if (this.cerca) {                                                                    // dentro de código: joga fora até a cerca fechar
          const i = this.buf.search(this.cerca.fecha); if (i < 0) { this.buf = fim ? '' : this.buf.slice(-12); return out; }
          this.buf = this.buf.slice(i).replace(this.cerca.fecha, '\n'); this.cerca = null; continue;
        }
        const c = /(^|\n)[ \t]*(```|~~~|\$\$|\\\[)/.exec(this.buf);
        if (c) {
          this._cortar(this.buf.slice(0, c.index) + '\n', true, out); const abre = c[2]; this.buf = this.buf.slice(c.index + c[0].length);
          if (abre === '```' || abre === '~~~') { this.cerca = { fecha: abre === '```' ? /(^|\n)[ \t]*```+[^\n]*(?=\n|$)/ : /(^|\n)[ \t]*~~~+[^\n]*(?=\n|$)/ }; if (this.avisoCodigo && !this.avisou) { this.avisou = true; out.push(this.avisoCodigo); this.saiu++; } }
          else this.cerca = { fecha: abre === '$$' ? /\$\$/ : /\\\]/ };
          continue;
        }
        this.buf = this._cortar(this.buf, fim, out); return out;
      }
    }
    /* Devolve o que sobrou sem frase completa. */
    _cortar(b, fim, out) {
      let ini = 0, busca = 0;
      const soltar = ate => { const s = limparParaFala(b.slice(ini, ate)); ini = busca = ate; if (temVoz(s)) for (const p of partir(s.replace(/([.!?…:;,])?\s*\n+/g, (_, p) => p ? p + ' ' : '. '), this.maximo)) { out.push(p); this.saiu++; } };
      const re = /\n|[.!?…:;]+["'”’»)\]*_]*(?=\s|$)/g;
      for (;;) {
        re.lastIndex = busca; const m = re.exec(b); if (!m) break;
        const f = m.index + m[0].length;
        if (m[0] === '\n') { if (temVoz(b.slice(ini, m.index)) || f - ini > 3) soltar(f); else busca = f; continue; }
        const resto = b.slice(f), prox = /\S/.exec(resto);
        if (!prox && !fim) break;                                                            // precisa ver o que vem depois para decidir
        const min = this.saiu || out.length ? this.minimo : this.primeiro;
        if (this._fecha(b.slice(ini, m.index), m[0], prox ? prox[0] : '', /^\s*\n/.test(resto)) && (f - ini >= min || !prox)) soltar(f); else busca = f;
      }
      if (fim) { soltar(b.length); return ''; }
      let r = b.slice(ini);
      if (r.length > this.maximo * 1.4) { const p = pontoDeCorte(r, this.maximo); if (p > 40) { const s = limparParaFala(r.slice(0, p)); if (temVoz(s)) { out.push(s); this.saiu++; } r = r.slice(p); } } // frase que não acaba nunca
      return r;
    }
    _fecha(antes, sinal, prox, quebra) {
      if (!/^\./.test(sinal) || /^\.{3}/.test(sinal)) return /^[:;]/.test(sinal) || !/^\p{Ll}/u.test(prox) || /[!?]/.test(sinal);
      if (sinal[1] === '.' ) return !/^\p{Ll}/u.test(prox);
      if (quebra || !prox) return true;
      const linha = antes.slice(antes.lastIndexOf('\n') + 1);
      if (/^[\s>*#-]*(\d{1,3}|[a-zA-Z])$/.test(linha)) return false;                         // "1. Abra o site"
      if (/^\p{Ll}/u.test(prox)) return false;                                               // "aprox. dez", "p. ex. isto"
      const pal = (/([\p{L}º°.]+)$/u.exec(antes) || [])[1] || '';
      if (/^\p{Lu}$/u.test(pal) || /^(\p{L}\.)+\p{L}$/u.test(pal)) return false;             // J. R. R. Tolkien, a.C., S.A.
      const p = pal.toLowerCase(); if (!ABREV.has(p)) return true;
      if (/\d/.test(prox) && !/^(etc|ltda|cia|jr)$/.test(p)) return false;                   // "art. 5", "pág. 12", "tel. 55"
      return DUVIDA.has(p) && (p === 'etc' || p === 'ltda' || p === 'cia' || p === 'jr' || /^\p{Ll}/u.test(pal) && /^(no|set|out|mar|seg|dez|dir|sup|inf|min|max)$/.test(p));
    }
  }
  function pontoDeCorte(s, max) {
    const j = s.slice(0, max); let p = Math.max(j.lastIndexOf(', '), j.lastIndexOf('; '), j.lastIndexOf(': '), j.lastIndexOf(' ('));
    if (p < max * .4) p = j.lastIndexOf(' '); return p > 0 ? p + 1 : max;
  }
  function partir(s, max) { const o = []; s = s.trim(); while (s.length > max) { const p = pontoDeCorte(s, max); o.push(s.slice(0, p).trim()); s = s.slice(p).trim(); } if (temVoz(s)) o.push(s); return o; }

  /* A pessoa parou no meio do pensamento? Vale esperar mais um pouco. */
  const fraseAberta = t => /(,|\b(e|ou|que|mas|porque|pra|para|de|do|da|com|se|quando|como|então|tipo|assim|aí|é|eh|hum|um|uma|o|a|os|as|em|no|na|por|sobre|and|or|but|because|the|to|of|with|if|when|like|so|then|for|y|pero|con|si|cuando|el|la|los|las|del|entonces))\s*$/i.test(String(t || '').trim());
  const ACOMP = /^(a?h[aã]m?|uh?um|hum+|sim|t[aá]|t[aá] bom|ok|okay|certo|isso|entendi|legal|beleza|aham|pois [eé]|claro|yes|yeah|yep|right|sure|got it|i see|mm-?hm+|vale|bueno|entiendo|s[ií]|ya|de acuerdo)[\s.!,]*$/i;
  const soAcompanha = t => ACOMP.test(String(t || '').trim());
  const pedeParar = t => /^(para|pare|parou|espera|esper[ae] a[ií]|pera|pera[ií]|chega|sil[eê]ncio|quieto|stop|cala(?: a boca)?|um momento|s[oó] um (?:minuto|segundo|pouco)|wait|hold on|hang on|enough|quiet|be quiet|shut up|one (?:moment|second|minute)|just a (?:moment|second|minute)|basta|c[aá]llate|un momento|un segundo|alto)\b/i.test(String(t || '').trim()) && normal(t).length <= 6;
  function pareceEco(ouvido, falado) { const h = normal(ouvido), s = new Set(normal(falado)); if (!h.length) return true; return h.length >= 3 && h.filter(w => s.has(w)).length / h.length > .7; }
  /* O Whisper inventa frases de legenda quando só há silêncio. */
  function limparTranscricao(t, ms = Infinity) {
    t = String(t || '').trim().replace(/^["“]([\s\S]*)["”]$/, '$1').replace(/\s+/g, ' ').trim();
    if (/^[[(]?\s*(vazio|sil[eê]ncio|m[uú]sica|aplausos|risos|ru[ií]do|inaud[ií]vel|sem fala)\s*[\])]?[.!]?$/i.test(t) || /amara\.org|^legendas? (pela|por|em)\b|^transcri[cç][aã]o (e legendas )?(por|de)\b|^inscreva-se no canal/i.test(t)) return '';
    if (ms < 700 && /^(obrigad[oa]|e a[ií]|tchau|at[eé] mais|valeu)[.!]?$/i.test(t)) return '';
    return temVoz(t) ? t : '';
  }

  /* ================= rede ================= */
  const chaveDe = id => CA.chaves.get(id);
  async function erroHttp(r, nome, provId) {
    let txt = ''; try { txt = await r.text(); } catch (e) { /* sem corpo */ }
    let b = null; try { b = JSON.parse(txt); } catch (e) { /* não é JSON */ } if (Array.isArray(b)) b = b[0];
    const d = b && b.detail; let m = String((b && ((b.error && b.error.message) || (typeof b.error === 'string' && b.error) || b.message || b.err_msg)) || (d && (d.message || (typeof d === 'string' ? d : ''))) || txt || '').slice(0, 300);
    const k = provId && chaveDe(provId); if (k) m = m.split(k).join('•••'); m = m.replace(/\b(sk|gsk|AIza|xai|AQ)[-_.\w*]{8,}/g, '•••');
    const s = r.status, estado = (d && d.status) || '', x = { status: s, detalhe: m, provId };
    const espera = Number(r.headers && r.headers.get('retry-after')) || Number((/retry(?:Delay)?\D{1,12}(\d+(?:\.\d+)?)\s*s/i.exec(txt) || [])[1]) || 0; if (espera) x.esperar = Math.ceil(espera);
    if (/paid_plan_required/.test(estado + txt)) return new Erro('permissao', T`Essa voz pede um plano pago do ${nome}. Escolha uma voz da lista padrão.`, x);
    if (s === 402 || /credit|quota_exceeded|insufficient_quota|billing|balance/i.test(estado + ' ' + m) && s !== 429) return new Erro('saldo', T`O crédito do ${nome} acabou. Recarregue a conta ou escolha outra voz.`, x);
    if (s === 401 || /invalid.{0,12}api.?key|incorrect api key|api key not valid/i.test(m)) return new Erro('chave', T`O ${nome} não aceitou a chave. Confira em Ajustes, Chaves.`, x);
    if (s === 403) return new Erro('permissao', T`A chave do ${nome} não tem permissão para usar voz.`, x);
    if (s === 429) return new Erro('limite', /insufficient_quota|exceeded your current quota/i.test(txt) && !espera ? T`A cota do ${nome} acabou por agora.` : T`Muitos pedidos seguidos ao ${nome}. Espere um pouco.`, x);
    if (s === 404 || /model.{0,40}(not found|not exist|deprecated|shut ?down)/i.test(m)) return new Erro('modelo', T`O ${nome} não oferece mais este modelo de voz.`, x);
    if (s >= 500) return new Erro('servidor', T`O ${nome} está com problema agora. Tente de novo daqui a pouco.`, x);
    return new Erro('formato', T`O ${nome} recusou o pedido de voz.`, x);
  }
  async function pedir(nome, provId, url, op = {}) {
    let r; try { r = await fetch(url, op); } catch (e) {
      if (op.signal && op.signal.aborted || e && e.name === 'AbortError') throw new Erro('cancelado', T('Cancelado.'));
      if (navigator.onLine === false) throw new Erro('offline', T('Você está sem internet.'), { provId });
      throw new Erro('rede', T`Não consegui falar com o ${nome}. A internet caiu ou ele não aceita chamadas feitas pelo navegador.`, { provId, detalhe: String(e && e.message || '') });
    }
    if (!r.ok) throw await erroHttp(r, nome, provId); return r;
  }
  const json = (o, extra) => ({ method: 'POST', headers: { 'content-type': 'application/json', ...extra }, body: JSON.stringify(o) });
  async function* pedacos(r) { if (!r.body || !r.body.getReader) { yield new Uint8Array(await r.arrayBuffer()); return; } const l = r.body.getReader(); try { for (;;) { const { done, value } = await l.read(); if (done) return; if (value && value.length) yield value; } } finally { l.cancel && l.cancel().catch(() => {}); } }
  async function* eventos(r) {
    const d = new TextDecoder(); let b = '';
    const ler = function* (bl) { const t = bl.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('\n'); if (t && t !== '[DONE]') { let o = null; try { o = JSON.parse(t); } catch (e) { /* linha estranha */ } if (o) yield o; } };
    for await (const p of pedacos(r)) { b += d.decode(p, { stream: true }); const bl = b.split(/\r?\n\r?\n/); b = bl.pop(); for (const x of bl) yield* ler(x); }
    yield* ler(b);
  }
  function abrirWs(nome, url, protos, sinal) {
    return new Promise((ok, no) => {
      if (sinal && sinal.aborted) return no(new Erro('cancelado', T('Cancelado.')));
      let ws; try { ws = new WebSocket(url, protos); } catch (e) { return no(new Erro('rede', T`Não consegui conectar ao ${nome}.`)); }
      ws.binaryType = 'arraybuffer'; const t = setTimeout(() => { fim(new Erro('rede', T`O ${nome} demorou demais para responder.`)); }, 8000);
      const fim = e => { clearTimeout(t); ws.onopen = ws.onerror = ws.onclose = null; if (e) { try { ws.close(); } catch (x) { /* já fechou */ } no(e); } else ok(ws); };
      const cai = () => fim(navigator.onLine === false ? new Erro('offline', T('Você está sem internet.')) : new Erro('chave', T`O ${nome} recusou a conexão. Confira a chave e o crédito da conta.`)); // o navegador não conta o motivo
      ws.onopen = () => fim(); ws.onerror = cai; ws.onclose = cai; if (sinal) sinal.addEventListener('abort', () => { fim(new Erro('cancelado', T('Cancelado.'))); try { ws.close(); } catch (x) { /* já fechou */ } }, { once: true });
    });
  }

  /* ================= tabelas ================= */
  const falta = new Map();                                                                    // 'leitor:gemini' -> até quando não insistir
  function marcarFalta(tipo, id, e) { const s = e.codigo === 'limite' ? Math.min(3600, e.esperar || 60) : e.codigo === 'rede' || e.codigo === 'servidor' || e.codigo === 'offline' ? 120 : 900; falta.set(tipo + ':' + id, Date.now() + s * 1000); }
  const emFalta = (tipo, id) => (falta.get(tipo + ':' + id) || 0) > Date.now();
  CA.bus.on('chaves', () => falta.clear()); CA.bus.on('pref:voz.leitor', () => falta.clear()); CA.bus.on('pref:voz.ouvinte', () => falta.clear());

  function tabela(tipo, ordem) {
    const itens = [];
    const t = {
      registrar(d) { d.provChave = d.provChave || ''; d.cors = d.cors || 'ok'; d.disponivel = d.disponivel || (() => !!chaveDe(d.provChave)); const i = itens.findIndex(x => x.id === d.id); i < 0 ? itens.push(d) : (itens[i] = d); return d; },
      lista: () => itens.filter(x => !x.oculto || !x.oculto()), get: id => itens.find(x => x.id === id),
      disponiveis: () => t.lista().filter(x => x.disponivel()),
      /* Ordem de tentativa: o escolhido pela pessoa, depois os gratuitos, depois os pagos com chave. */
      fila(forcado, menos = []) {
        const p = forcado || pref(tipo), pos = o => { const i = ordem().indexOf(o.id); return i < 0 ? 99 : i; };
        const l = t.disponiveis().filter(x => !menos.includes(x.id)).sort((a, b) => pos(a) - pos(b)), bons = l.filter(x => !emFalta(tipo, x.id) || x.id === forcado);
        const e = bons.find(x => x.id === p); return e ? [e, ...bons.filter(x => x !== e)] : bons;
      },
      automatico: () => { const l = t.disponiveis(); return ordem().map(id => l.find(x => x.id === id)).find(Boolean) || l[0] || null; },
      atual: () => t.fila()[0] || null
    };
    return t;
  }
  const temSR = () => window.SpeechRecognition || window.webkitSpeechRecognition;
  // Padrão sem custo: a voz do navegador. Só passa na frente dela quem a pessoa escolher, ou todos quando ela não tem voz no idioma.
  const L = voz.leitores = tabela('leitor', () => { const n = ['googlevoz', 'gemini', 'elevenlabs', 'openai', 'deepgram', 'mistral', 'xai', 'openrouter']; if (voz.neural?.boa?.()) n.unshift('neural'); return voz.neural?.boa?.() ? [...n.slice(0, 1), 'navegador', ...n.slice(1)] : semVozNoIdioma() ? [...n, 'navegador'] : ['navegador', ...n]; });
  // Computador: reconhecimento do navegador recebe a nossa trilha, sem eco. Android: ele briga com o microfone aberto, então Groq primeiro. iPhone: ele emudece, fica por último.
  const O = voz.ouvintes = tabela('ouvinte', () => {
    const nuvem = ['gemini', 'mistral', 'openai', 'deepgram', 'elevenlabs-vivo', 'elevenlabs', 'xai', 'deepseek', 'openrouter'], ff = /Firefox/.test(navigator.userAgent);
    if (CA.amb.ios || ff) return ['groq', ...nuvem, 'navegador', 'navegador-local']; return CA.amb.android ? ['groq', 'navegador', ...nuvem] : ['navegador', 'groq', ...nuvem, 'navegador-local'];
  });

  const servicos = [
    { id: 'elevenlabs', nome: 'ElevenLabs', linkChave: 'https://elevenlabs.io/app/settings/api-keys', prefixos: ['sk_'], cors: 'ok', gratis: true, notaGratis: T('Plano gratuito com cota mensal de caracteres.'), resumo: T('Vozes muito naturais em português e transcrição.'), recursos: { tts: true, stt: true },
      testar: k => pedir('ElevenLabs', 'elevenlabs', 'https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': k } }) },
    { id: 'deepgram', nome: 'Deepgram', linkChave: 'https://console.deepgram.com/', prefixos: [], cors: 'ok', gratis: true, notaGratis: T('US$ 200 de crédito ao criar a conta, sem cartão.'), resumo: T('Transcrição ao vivo em português, palavra por palavra.'), recursos: { tts: true, stt: true },
      testar: async k => { (await abrirWs('Deepgram', DG_OUVIR + '&language=pt-BR', ['token', k])).close(); } },                     // o endereço comum deles não aceita navegador, só o WebSocket
    { id: 'googlevoz', nome: T('Google Cloud Voz'), linkChave: 'https://console.cloud.google.com/apis/credentials', prefixos: ['AIza'], cors: 'ok', gratis: true, notaGratis: T('1 milhão de caracteres por mês sem custo nas vozes Chirp 3 HD. Pede conta de faturamento.'), resumo: T('Vozes brasileiras do Google, com sotaque certo.'), recursos: { tts: true },
      testar: k => pedir('Google Cloud', 'googlevoz', 'https://texttospeech.googleapis.com/v1/voices?languageCode=pt-BR', { headers: { 'x-goog-api-key': k } }) }
  ];
  voz.servicos = { lista: () => servicos.slice(), get: id => servicos.find(s => s.id === id), registrar: d => (servicos.push(d), d),
    async testar(id, chave) { const s = voz.servicos.get(id); try { await s.testar(String(chave || chaveDe(id)).trim()); return { ok: true, erro: null }; } catch (e) { if (chave && e.detalhe) e.detalhe = e.detalhe.split(chave).join('•••'); return { ok: false, erro: e }; } } };

  /* ================= leitores ================= */
  const guardadas = new Map();                                                                // lista de vozes por conta, para não pedir toda hora
  CA.bus.on('chaves', () => guardadas.clear());
  async function lembrar(id, fn) { const k = id + idiomaAtual(); if (!guardadas.has(k)) guardadas.set(k, fn().catch(e => { guardadas.delete(k); throw e; })); return guardadas.get(k); }

  /* ----- navegador (speechSynthesis) ----- */
  const ss = () => window.speechSynthesis, lng = l => String(l || '').replace('_', '-').toLowerCase();
  const RANK = [/thalita.*natural/i, /francisca.*natural/i, /antonio.*natural/i, /natural/i, /google/i, /luciana/i, /fernanda|felipe/i, /maria|daniel/i];
  let vozesNav = null;
  const semVozNoIdioma = () => !ss() || !!(vozesNav && vozesNav.length && !vozesNav.some(v => lng(v.lang).startsWith(curto(idiomaAtual()))));
  function carregarVozes(ms = 2000) {
    if (!ss()) return Promise.resolve([]); const agora = ss().getVoices(); if (agora.length) return Promise.resolve(vozesNav = agora);
    return new Promise(ok => { const t0 = Date.now(); (function ver() { const v = ss() ? ss().getVoices() : []; if (v.length || Date.now() - t0 > ms) { vozesNav = v; ok(v); } else setTimeout(ver, 100); })(); });
  }
  function ordenar(vs, idioma) {
    const alvo = lng(idioma), base = curto(idioma), nota = v => { const i = RANK.findIndex(r => r.test(v.name)); return (lng(v.lang) === alvo ? 0 : 100) + (i < 0 ? 50 : i) + (v.localService === false && navigator.onLine === false ? 60 : 0); };
    return vs.filter(v => lng(v.lang).startsWith(base)).sort((a, b) => nota(a) - nota(b));
  }
  const nomeVoz = n => n.replace(/^Microsoft\s+/i, '').replace(/\s*Online\s*\(Natural\)/i, '').replace(/Multilingual/i, '').replace(/\s+-\s+.*$/, '').replace(/^Google .*/i, 'Google').trim() || n;
  let canceladoEm = 0, fala = null, vezNav = 0;
  const navegadorTTS = L.registrar({
    id: 'navegador', nome: T('Voz do navegador'), gratis: true, vel: true, bloco: 0, custo: T('Grátis.'), disponivel: () => !!(ss() && window.SpeechSynthesisUtterance),
    async vozes() { return ordenar(await carregarVozes(), idiomaAtual()).map(v => ({ id: v.voiceURI || v.name, nome: nomeVoz(v.name), nota: (lng(v.lang) === 'pt-pt' ? T('Portugal, ') : '') + (/natural/i.test(v.name) ? 'natural, online' : v.localService === false ? 'online' : T('no aparelho')), online: v.localService === false })); },
    sintetizar: () => 'direto',
    async dizer(texto, { voz: id, vel = 1, aoComecar } = {}) {
      const eu = vezNav, vs = await carregarVozes(), boas = ordenar(vs, idiomaAtual()); if (eu !== vezNav) return false;
      let v = vs.find(x => (x.voiceURI || x.name) === id) || boas[0] || null;
      for (let tentativa = 0; tentativa < 2; tentativa++) {
        const falta_ = 60 - (Date.now() - canceladoEm); if (falta_ > 0) await U.espera(falta_); if (eu !== vezNav) return false;   // speak() colado em cancel() é engolido pelo Chrome
        const r = await umaFala(texto, v, vel, aoComecar, eu); if (r === 'ok') return true; if (eu !== vezNav) return false;
        const local = boas.find(x => x.localService !== false && x !== v);
        if (r === 'travou') return true;                                                      // soou, mas o Google online às vezes não avisa que acabou
        if (tentativa || !local) throw new Erro(navigator.onLine === false ? 'offline' : 'voz', T('A voz do navegador não respondeu. Recarregue a página ou escolha outra voz.'), { detalhe: r });
        v = local;                                           // sem internet ou voz online fora do ar: usa a do aparelho
      }
      return false;
    },
    calar() { vezNav++; canceladoEm = Date.now(); A.pulso(false); fala = null; try { ss() && ss().cancel(); } catch (e) { /* nada tocando */ } }
  });
  function umaFala(texto, v, vel, aoComecar, eu) {
    return new Promise(ok => {
      const u = fala = new SpeechSynthesisUtterance(texto); let soou = false, feito = false;      // 'fala' segura a referência: sem ela o Chrome perde o onend
      u.lang = v ? v.lang.replace('_', '-') : idiomaAtual(); if (v) u.voice = v; u.rate = U.limitar(vel, .5, 2); u.pitch = U.limitar(Number(pref('tom')) || 1, .7, 1.3); const vol = U.limitar((pref('volume') ?? 100) / 100, 0, 1); u.volume = vol * vol;
      const fim = r => { if (feito) return; feito = true; clearTimeout(t1); clearTimeout(t2); if (eu === vezNav) A.pulso(false); if (r !== 'ok' && eu === vezNav) { canceladoEm = Date.now(); try { ss().cancel(); } catch (e) { /* ok */ } } ok(r); };
      const comecou = () => { if (soou || feito || eu !== vezNav) return; soou = true; clearTimeout(t1); A.pulso(true); aoComecar && aoComecar(); };
      const t1 = setTimeout(() => { if (!soou) CA.amb.android && ss().speaking ? comecou() : fim('mudo'); }, 5000), t2 = setTimeout(() => fim(soou ? 'travou' : 'mudo'), 5000 + texto.length * 120 / u.rate);
      u.onstart = comecou; u.onboundary = comecou; u.onend = () => { comecou(); fim('ok'); }; u.onerror = e => fim(/cancel|interrupt/.test(e.error || '') ? 'cancelado' : e.error || 'erro');
      try { if (!CA.amb.android && ss().paused) ss().resume(); ss().speak(u); } catch (e) { fim('erro'); }
    });
  }
  CA.aoIniciar(function vozesDoNavegador() { if (!ss()) return; carregarVozes(4000); if (ss().addEventListener) ss().addEventListener('voiceschanged', () => { vozesNav = ss().getVoices(); }); }, 80);

  /* ----- Gemini ----- */
  const GEM = 'https://generativelanguage.googleapis.com/v1beta/';
  const VOZES_GEM = 'Kore firme|Sulafat acolhedora|Achird amigável|Aoede leve|Leda jovem|Puck animada|Charon informativa|Zephyr clara|Fenrir empolgada|Orus firme|Callirrhoe tranquila|Autonoe clara|Enceladus sussurrada|Iapetus nítida|Umbriel tranquila|Algieba macia|Despina macia|Erinome nítida|Algenib rouca|Rasalgethi informativa|Laomedeia animada|Achernar suave|Alnilam firme|Schedar constante|Gacrux madura|Pulcherrima direta|Zubenelgenubi casual|Vindemiatrix gentil|Sadachbia viva|Sadaltager sábia'
    .split('|').map(x => { const [id, nota] = x.split(' '); return { id, nome: id, nota: 'voz ' + nota, online: true }; });
  const estilo = vel => T`natural, conversa tranquila${curto(idiomaAtual()) === 'pt' && lng(idiomaAtual()) !== 'pt-pt' ? T(', sotaque brasileiro') : ''}${vel > 1.1 ? T(', ritmo rápido') : vel < .9 ? T(', ritmo bem devagar') : ''}`;
  L.registrar({
    id: 'gemini', nome: 'Gemini', provChave: 'gemini', gratis: true, vel: true, bloco: 420, custo: T('Tem cota grátis, com poucos pedidos por dia. Na conta paga, perto de US$ 0,02 por minuto de fala.'),
    vozes: async () => VOZES_GEM,
    async *sintetizar(texto, { voz: v = 'Kore', vel = 1, sinal } = {}) {
      const r = await pedir('Gemini', 'gemini', GEM + 'models/gemini-3.8-flash-lite-tts:streamGenerateContent?alt=sse', { ...json({ contents: [{ role: 'user', parts: [{ text: texto, speechMetadata: { style: estilo(vel) } }] }],
        generationConfig: { responseModalities: ['AUDIO'], speechConfig: { languageCode: idiomaAtual(), voiceConfig: { voice: v } } } }, { 'x-goog-api-key': chaveDe('gemini') }), signal: sinal });
      let veio = false;
      for await (const e of eventos(r)) for (const p of (((e.candidates || [])[0] || {}).content || {}).parts || []) {
        const d = p.inlineData; if (!d || !d.data) continue; veio = true; const b = A.deBase64(d.data);
        if (/wav|mp3|mpeg|ogg/i.test(d.mimeType || '')) yield { tipo: 'codificado', dados: b.buffer, mime: d.mimeType }; else yield { tipo: 'pcm', bytes: b, taxa: +(/rate=(\d+)/.exec(d.mimeType || '') || [])[1] || 24000 };
      }
      if (!veio) throw new Erro('filtro', T('O Gemini não quis ler este trecho.'));
    }
  });

  /* ----- Google Cloud ----- */
  L.registrar({
    id: 'googlevoz', nome: 'Google Cloud', provChave: 'googlevoz', gratis: true, vel: true, bloco: 300, custo: T('Um milhão de caracteres grátis por mês nas vozes Chirp 3 HD, depois US$ 30 por milhão.'),
    vozes: () => lembrar('googlevoz', async () => {
      const j = await (await pedir('Google Cloud', 'googlevoz', 'https://texttospeech.googleapis.com/v1/voices?languageCode=' + encodeURIComponent(idiomaAtual()), { headers: { 'x-goog-api-key': chaveDe('googlevoz') } })).json();
      const peso = n => [/Chirp3-HD/, /Neural2/, /Wavenet/i, /./].findIndex(r => r.test(n)), tipos = ['Chirp 3 HD', 'Neural2', 'WaveNet', T('padrão')];
      return (j.voices || []).filter(v => (v.languageCodes || []).includes(idiomaAtual())).sort((a, b) => peso(a.name) - peso(b.name) || a.name.localeCompare(b.name)).map(v => ({ id: v.name, nome: v.name.split('-').pop(), nota: tipos[peso(v.name)] + (v.ssmlGender === 'FEMALE' ? ', feminina' : v.ssmlGender === 'MALE' ? ', masculina' : ''), online: true }));
    }),
    async *sintetizar(texto, { voz: v, vel = 1, sinal } = {}) {
      const n = v || idiomaAtual() + '-Chirp3-HD-Kore', audioConfig = { audioEncoding: 'MP3' }; if (vel !== 1) audioConfig.speakingRate = U.limitar(vel, .5, 2);
      const r = await pedir('Google Cloud', 'googlevoz', 'https://texttospeech.googleapis.com/v1/text:synthesize', { ...json({ input: { text: texto }, voice: { languageCode: n.split('-').slice(0, 2).join('-'), name: n }, audioConfig }, { 'x-goog-api-key': chaveDe('googlevoz') }), signal: sinal });
      yield { tipo: 'codificado', dados: A.deBase64((await r.json()).audioContent).buffer, mime: 'audio/mpeg' };
    }
  });

  /* ----- ElevenLabs ----- */
  const vozesEleven = () => lembrar('elevenlabs', async () => {
    const j = await (await pedir('ElevenLabs', 'elevenlabs', 'https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': chaveDe('elevenlabs') } })).json(), p = v => v.category === 'premade' ? 0 : 1; // no plano grátis só as 'premade' funcionam pela API
    return (j.voices || []).sort((a, b) => p(a) - p(b)).map(v => ({ id: v.voice_id, nome: String(v.name || '').split(' - ')[0], nota: v.category === 'premade' ? T('padrão') : T('sua conta'), online: true }));
  });
  L.registrar({
    id: 'elevenlabs', nome: 'ElevenLabs', provChave: 'elevenlabs', gratis: false, vel: true, bloco: 0, custo: T('Cota mensal grátis, depois US$ 0,04 a cada mil caracteres.'), vozes: vozesEleven,
    async *sintetizar(texto, { voz: v, vel = 1, sinal, anterior } = {}) {
      if (!v) { const l = await vozesEleven(); if (!l.length) throw new Erro('modelo', T('Sua conta do ElevenLabs não tem nenhuma voz.')); v = l[0].id; }
      const b = { text: texto, model_id: 'eleven_flash_v2_5', language_code: curto(idiomaAtual()) }; if (anterior) b.previous_text = anterior.slice(-300); if (vel !== 1) b.voice_settings = { speed: U.limitar(vel, .7, 1.2) };
      const r = await pedir('ElevenLabs', 'elevenlabs', `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(v)}/stream?output_format=pcm_24000`, { ...json(b, { 'xi-api-key': chaveDe('elevenlabs') }), signal: sinal });
      for await (const p of pedacos(r)) yield { tipo: 'pcm', bytes: p, taxa: 24000 };
    }
  });

  /* ----- OpenAI: o endereço de leitura deixa de existir em 6 de janeiro de 2027 ----- */
  const FIM_OPENAI = Date.UTC(2027, 0, 6), openaiAcabou = () => Date.now() >= FIM_OPENAI, nomes = l => l.split(' ').map(id => ({ id, nome: id[0].toUpperCase() + id.slice(1), nota: '', online: true }));
  L.registrar({
    id: 'openai', nome: 'OpenAI', provChave: 'openai', cors: 'incerto', gratis: false, vel: true, bloco: 0, custo: T('Pago. A OpenAI desliga esta voz em 6 de janeiro de 2027.'), oculto: openaiAcabou, disponivel: () => !openaiAcabou() && !!chaveDe('openai'),
    vozes: async () => nomes('marin cedar alloy ash ballad coral echo fable nova onyx sage shimmer verse'),
    async *sintetizar(texto, { voz: v = 'marin', vel = 1, sinal } = {}) {
      if (openaiAcabou()) throw new Erro('modelo', T('A OpenAI desligou esta voz. Escolha outra em Ajustes, Voz.'));
      const r = await pedir('OpenAI', 'openai', 'https://api.openai.com/v1/audio/speech', { ...json({ model: 'gpt-4o-mini-tts', voice: v, input: texto, instructions: 'Tom natural de conversa' + (curto(idiomaAtual()) === 'pt' ? T(', português do Brasil.') : '.'), response_format: 'pcm', speed: U.limitar(vel, .25, 4), stream_format: 'audio' }, { Authorization: 'Bearer ' + chaveDe('openai') }), signal: sinal });
      for await (const p of pedacos(r)) yield { tipo: 'pcm', bytes: p, taxa: 24000 };
    }
  });

  /* ----- Deepgram Flux, só por WebSocket ----- */
  const DG_OUVIR = 'wss://api.deepgram.com/v1/listen?model=nova-3&encoding=linear16&sample_rate=16000&interim_results=true&smart_format=true&endpointing=300';
  L.registrar({
    id: 'deepgram', nome: 'Deepgram', provChave: 'deepgram', cors: 'incerto', gratis: false, vel: false, bloco: 0, custo: T('US$ 0,045 a cada mil caracteres. A conta nova vem com crédito.'),
    disponivel: () => !!chaveDe('deepgram') && curto(idiomaAtual()) === 'pt',
    vozes: async () => ['mariana', 'claudia', 'rodrigo'].map(n => ({ id: `flux-${n}-pt`, nome: n[0].toUpperCase() + n.slice(1), nota: 'brasileira', online: true })),
    async *sintetizar(texto, { voz: v = 'flux-mariana-pt', sinal } = {}) {
      const ws = await abrirWs('Deepgram', `wss://api.deepgram.com/v2/speak?model=${encodeURIComponent(v)}&encoding=linear16&sample_rate=24000`, ['token', chaveDe('deepgram')], sinal), f = canal(); let t = 0;
      const ocioso = () => { clearTimeout(t); t = setTimeout(() => f.fechar(), 1500); };                   // o nome do aviso de fim não está confirmado: vale também o silêncio na linha
      ws.onmessage = e => { if (typeof e.data === 'string') { let m = {}; try { m = JSON.parse(e.data); } catch (x) { /* ignora */ } if (/error/i.test(m.type || '')) f.fechar(new Erro('servidor', T('O Deepgram não conseguiu ler este trecho.'), { detalhe: m.description || m.message || '' })); else if (/flushed|complete|done|speech_?finished/i.test(m.type || '')) f.fechar(); } else { f.por({ tipo: 'pcm', bytes: new Uint8Array(e.data), taxa: 24000 }); ocioso(); } };
      ws.onclose = () => f.fechar(); t = setTimeout(() => f.fechar(new Erro('servidor', T('O Deepgram demorou demais para falar.'))), 10000);
      ws.send(JSON.stringify({ type: 'Speak', text: texto })); ws.send(JSON.stringify({ type: 'Flush' }));
      try { yield* f; } finally { clearTimeout(t); ws.onclose = null; try { ws.close(); } catch (e) { /* já fechou */ } }
    }
  });

  /* ----- Mistral, xAI, OpenRouter: chamada pelo navegador ainda sem confirmação ----- */
  L.registrar({
    id: 'mistral', nome: 'Mistral', provChave: 'mistral', cors: 'incerto', gratis: false, vel: false, bloco: 0, custo: T('US$ 13 por milhão de caracteres.'),
    vozes: () => lembrar('mistral', async () => {
      const base = [{ id: 'voice_480', nome: 'Gabriela', nota: 'brasileira', online: true }];
      try { const j = await (await pedir('Mistral', 'mistral', 'https://api.mistral.ai/v1/audio/voices', { headers: { Authorization: 'Bearer ' + chaveDe('mistral') } })).json(); const l = (Array.isArray(j) ? j : j.items || j.data || j.voices || []).map(v => ({ id: v.voice_id || v.id, nome: v.name || v.id, nota: [].concat(v.languages || v.language || []).join(', '), online: true })).filter(v => v.id && v.id !== 'voice_480'); return [...base, ...l.sort((a, b) => /pt/i.test(b.nota) - /pt/i.test(a.nota))]; } catch (e) { return base; }
    }),
    async *sintetizar(texto, { voz: v = 'voice_480', sinal } = {}) {
      const r = await pedir('Mistral', 'mistral', 'https://api.mistral.ai/v1/audio/speech', { ...json({ model: 'voxtral-mini-tts-3-0', input: texto, voice_id: v, response_format: 'mp3' }, { Authorization: 'Bearer ' + chaveDe('mistral') }), signal: sinal });
      yield { tipo: 'codificado', dados: A.deBase64((await r.json()).audio_data).buffer, mime: 'audio/mpeg' };
    }
  });
  /* A xAI mudou de endereço em dezembro de 2026: tenta o novo e, se a rede recusar, o antigo. */
  async function xai(caminho, op) { try { return await pedir('Grok', 'xai', 'https://api.grok.com/v1' + caminho, op()); } catch (e) { if (e.codigo !== 'rede') throw e; return pedir('Grok', 'xai', 'https://api.x.ai/v1' + caminho, op()); } }
  L.registrar({
    id: 'xai', nome: 'Grok', provChave: 'xai', cors: 'incerto', gratis: false, vel: false, bloco: 0, custo: T('US$ 15 por milhão de caracteres.'),
    vozes: () => lembrar('xai', async () => { try { const j = await (await xai('/tts/voices', () => ({ headers: { Authorization: 'Bearer ' + chaveDe('xai') } }))).json(); const l = (j.voices || []).map(v => ({ id: v.voice_id, nome: v.name || v.voice_id, nota: v.language || '', online: true })); if (l.length) return l; } catch (e) { /* fica a que se conhece */ } return [{ id: 'eve', nome: 'Eve', nota: '', online: true }]; }),
    async *sintetizar(texto, { voz: v = 'eve', sinal } = {}) {
      const r = await xai('/tts', () => ({ ...json({ text: texto, voice_id: v, language: idiomaAtual(), output_format: { codec: 'mp3', sample_rate: 24000 } }, { Authorization: 'Bearer ' + chaveDe('xai') }), signal: sinal })), j = await r.json();
      yield { tipo: 'codificado', dados: A.deBase64(j.audio).buffer, mime: j.content_type || 'audio/mpeg' };
    }
  });
  L.registrar({
    id: 'openrouter', nome: 'OpenRouter', provChave: 'openrouter', cors: 'incerto', gratis: false, vel: false, bloco: 300, custo: T('Pago, no preço do Gemini de voz.'), vozes: async () => VOZES_GEM,
    async *sintetizar(texto, { voz: v = 'Kore', sinal } = {}) {
      const r = await pedir('OpenRouter', 'openrouter', 'https://openrouter.ai/api/v1/audio/speech', { ...json({ model: 'google/gemini-3.8-flash-lite-tts', input: texto, voice: v, response_format: 'pcm' }, { Authorization: 'Bearer ' + chaveDe('openrouter') }), signal: sinal });
      for await (const p of pedacos(r)) yield { tipo: 'pcm', bytes: p, taxa: 24000 };
    }
  });

  /* Fila assíncrona: quem produz e quem consome andam em ritmos diferentes. */
  function canal() {
    const q = []; let fim = false, erro = null, acorda = null; const toca = () => { const a = acorda; acorda = null; a && a(); };
    return { por(x) { if (!fim) { q.push(x); toca(); } }, fechar(e) { if (!fim) { fim = true; erro = e || null; toca(); } },
      async *[Symbol.asyncIterator]() { for (;;) { if (q.length) yield q.shift(); else if (fim) { if (erro) throw erro; return; } else await new Promise(r => { acorda = r; }); } } };
  }

  /* ================= falar ================= */
  function vozEscolhida(id) { const v = idiomaDaVez && /^(navegador|googlevoz)$/.test(id) ? null : pref('voz'); return !v ? undefined : typeof v === 'string' ? (pref('leitor') === id ? v : undefined) : v[id] || undefined; }
  function definirVoz(id, v) { const a = pref('voz'), o = a && typeof a === 'object' ? { ...a } : {}; if (v) o[id] = v; else delete o[id]; CA.prefs.set('voz.voz', o); }

  let atual = null;
  class Locucao {
    constructor(o = {}) {
      this.o = o; this.cortador = new Frases(o.frases); this.fila = []; this.acabou = false; this.parou = false; this.n = 0; this.falado = []; this.agora = ''; this.ctl = new AbortController(); this.acorda = null; this.leitor = null;
    }
    juntar(t) { if (this.parou || this.acabou) return; this._por(this.cortador.juntar(t)); }
    terminar() { if (this.parou || this.acabou) return; this._por(this.cortador.terminar()); this.acabou = true; this._acordar(); }
    _por(fs) { for (const texto of fs) this.fila.push({ texto, indice: this.n++ }); if (fs.length) this._acordar(); }
    _acordar() { const a = this.acorda; this.acorda = null; a && a.forEach(f => f()); }
    /* Próximo bloco para ler. Junta frases curtas que já chegaram, para gastar menos pedidos; a primeira vai sozinha, para começar logo. */
    async _bloco(max, vale = () => true) {
      while (!this.fila.length && !this.acabou && !this.parou && vale()) await new Promise(r => (this.acorda = this.acorda || []).push(r));
      if (this.parou || !vale() || !this.fila.length) return null;
      const b = [this.fila.shift()]; let n = b[0].texto.length;
      if (max && b[0].indice > 0) while (this.fila.length && n + this.fila[0].texto.length + 1 <= max) { n += this.fila[0].texto.length + 1; b.push(this.fila.shift()); }
      return { frases: b, texto: b.map(f => f.texto).join(' '), indice: b[0].indice };
    }
    async rodar() {
      let erro = null; const usados = [];
      try {
        await carregarVozes(800);
        for (;;) {
          if (this.parou) break; this.leitor = L.fila(usados.length ? null : this.o.leitor, usados)[0];
          if (!this.leitor) throw erro || new Erro('sem-voz', T('Este navegador não tem voz para ler. Conecte o Gemini ou o ElevenLabs em Ajustes, Chaves.'));
          const r = await (this.leitor.id === 'navegador' ? this._direto() : this._nuvem()); if (!r) break;                      // terminou
          erro = r; usados.push(this.leitor.id); marcarFalta('leitor', this.leitor.id, erro); const prox = L.fila(null, usados)[0];
          if (prox) CA.bus.emit('voz:troca', { tipo: 'leitor', de: this.leitor.id, para: prox.id, erro });
        }
        if (!this.parou) erro = null;
      } catch (e) { erro = e && e.codigo ? e : new Erro('desconhecido', T('A leitura em voz alta falhou.'), { detalhe: String(e && e.message || e) }); }
      this._fim(erro);
    }
    _soar(b) { if (this.parou) return; this.agora = b.texto; if (!this.comecou) { this.comecou = true; CA.bus.emit('voz:fala', { estado: 'comecou' }); } try { this.o.aoFrase && this.o.aoFrase({ texto: b.texto, indice: b.indice }); } catch (e) { console.error('[aoFrase]', e); } }
    async _direto() {
      if (A.tocador.tocando) await Promise.race([A.tocador.marca(), U.espera(A.tocador.restante() * 1000 + 1500)]);                                                              // se trocou no meio, espera acabar o que a nuvem já mandou
      for (;;) {
        const b = await this._bloco(0); if (!b) return null;
        try { const ok = await navegadorTTS.dizer(voz.falado?.(b.texto, idiomaAtual()) ?? b.texto, { voz: this.o.voz || vozEscolhida('navegador'), vel: this._vel(), aoComecar: () => this._soar(b) }); if (ok) this.falado.push(b.texto); else if (this.parou) return null; }
        catch (e) { this.fila.unshift(...b.frases); return e; }
      }
    }
    _vel() { return U.limitar(Number(this.o.vel || pref('velocidade')) || 1, .5, 2); }
    _pedido(b) {
      const f = canal(), l = this.leitor; let um; const j = { b, f, primeiro: new Promise(r => { um = r; }) };
      (async () => { try { for await (const p of l.sintetizar(voz.falado?.(b.texto, idiomaAtual()) ?? b.texto, { voz: this.o.leitor === l.id && this.o.voz || vozEscolhida(l.id), vel: this._vel(), sinal: this.ctl.signal, anterior: this.ultimo })) { f.por(p); um(); } f.fechar(); } catch (e) { f.fechar(e && e.codigo ? e : e && e.name === 'AbortError' ? new Erro('cancelado', T('Cancelado.')) : new Erro('formato', T`O ${l.nome} mandou uma resposta que não entendi.`, { detalhe: String(e && e.message || e) })); } um(); })();
      this.ultimo = b.texto; return j;
    }
    async _nuvem() {
      const max = this.leitor.bloco || 0, T = A.tocador; await A.acordar();
      let b = await this._bloco(max); if (!b) return null; let job = this._pedido(b);
      while (job) {
        // Adianta só o próximo trecho, e só quando faltam poucos segundos: se a pessoa interromper, nada foi pago à toa.
        const eu = job, vale = () => !eu.falhou, adiante = (async () => { await eu.primeiro; while (!this.parou && vale() && T.restante() > 8) await U.espera(150); const x = await this._bloco(max, vale); return x ? this._pedido(x) : null; })();
        let soou = false, erro = null;
        try {
          for await (const p of job.f) {
            if (this.parou) return null; if (!soou) T.marca(() => this._soar(eu.b));
            if (p.tipo === 'pcm') T.pcm(p.bytes, p.taxa); else await T.codificado(p.dados); soou = true;
          }
          if (this.parou) return null; if (!soou) throw new Erro('formato', T`O ${this.leitor.nome} não mandou áudio.`);
        } catch (e) { erro = e; }
        if (this.parou) return null;
        if (soou) T.marca(() => this.falado.push(eu.b.texto));
        if (erro) {
          eu.falhou = true; this._acordar(); const outro = await adiante; this.ctl.abort(); this.ctl = new AbortController();
          if (outro) this.fila.unshift(...outro.b.frases); if (!soou) this.fila.unshift(...eu.b.frases);              // devolve o que não soou, na ordem
          return erro.codigo ? erro : new Erro('formato', T('O áudio veio com defeito.'));
        }
        job = await adiante;
      }
      await T.marca(); return null;
    }
    _fim(erro) {
      if (this.fechou) return; this.fechou = true; if (atual === this) atual = null; if (this.comecou) CA.bus.emit('voz:fala', { estado: 'parou' });
      const completo = !this.parou && !erro; if (erro && erro.codigo !== 'cancelado' && this.o.aoErro) this.o.aoErro(erro);
      if (this.o.aoFim) this.o.aoFim({ completo, falado: this.falado.join(' '), cortada: completo ? '' : this.agora && this.falado[this.falado.length - 1] !== this.agora ? this.agora : '', erro: erro || null });
    }
    parar() { if (this.parou || this.fechou) return; this.parou = true; this.fila = []; A.tocador.parar(); navegadorTTS.calar(); this.ctl.abort(); this._acordar(); this._fim(null); }
  }
  function fluxoFala(o = {}) { calar(); idiomaDaVez = o.idioma || ''; const l = atual = new Locucao(o); l.rodar(); return l; }
  function falar(texto, o = {}) { const l = fluxoFala(o); l.juntar(texto); l.terminar(); return l; }
  function calar() { if (atual) atual.parar(); }
  const falando = () => !!atual;
  const AMOSTRA = { pt: T('Oi. Esta é a minha voz lendo as respostas para você.'), en: 'Hi. This is my voice reading the answers to you.', es: 'Hola. Esta es mi voz leyendo las respuestas.' };
  function testarVoz({ leitor, voz: v, vel, texto } = {}) { return new Promise(ok => { const id = leitor || (L.atual() || {}).id, l = L.get(id); if (leitor && !(l && l.disponivel())) return ok({ ok: false, erro: new Erro('chave', T`Falta a chave ${l && l.nome ? 'do ' + l.nome : T('deste serviço')}. Cole em Ajustes, Chaves.`) }); let troca = null; const solta = CA.bus.on('voz:troca', t => { if (t.tipo === 'leitor' && t.de === id) troca = t.erro; }); falar(texto || AMOSTRA[curto(idiomaAtual())] || AMOSTRA.pt, { leitor: id, voz: v, vel, aoFim: r => { solta(); ok({ ok: r.completo && !troca, erro: troca || r.erro }); } }); }); }
  const vozes = async id => { const l = id ? L.get(id) : L.atual(); return l ? l.vozes() : []; };

  /* ================= ouvintes ================= */
  /* ----- navegador, ao vivo ----- */
  function comTrilha() { const SR = temSR(); return !!SR && !CA.amb.android && !CA.amb.ios && !!SR.available; }     // sinal de Chromium 139+ ou Firefox 160+, que aceitam start(trilha)
  /* perguntar pela fala no aparelho derruba a página nos Chromium que saem sem ela. Só quem se diz Chrome ou Edge a tem; quem não é Chromium responde normalmente */
  const temFalaLocal = () => { const m = navigator.userAgentData?.brands; return !m || m.some(b => /Google Chrome|Microsoft Edge/.test(b.brand)); };
  async function iniciarNativo(o, local) {
    const SR = temSR(); if (!SR) throw new Erro('sem-suporte', T('Este navegador não transcreve fala sozinho.'));
    const r = new SR(), droid = CA.amb.android, usa = comTrilha(); let trilha = usa ? o.trilha : null;
    r.lang = o.idioma || idiomaAtual(); r.continuous = !CA.amb.ios; r.interimResults = true; r.maxAlternatives = 1; if (local) r.processLocally = true;
    let quer = true, teve = false, falhas = 0, relampago = 0, abriu = 0, parcial = '', guarda = null, tG = 0, tR = 0, cao = 0, ultimo = '', ultEm = 0, solta = null;
    const chega = t => { t = t.replace(/\s+/g, ' ').trim(); if (!t || (t === ultimo && Date.now() - ultEm < 1500)) return; ultimo = t; ultEm = Date.now(); o.aoFinal && o.aoFinal(t); };
    const largar = () => { clearTimeout(tG); if (guarda != null) { const g = guarda; guarda = null; chega(g); } };
    /* Android antigo e Samsung mandam "oi", "oi tudo", "oi tudo bem" como três finais: segura um instante e fica com o mais comprido. */
    const final = t => { if (!droid) return chega(t); const a = normal(guarda || '').join(' '), b = normal(t).join(' '); if (guarda != null && !(b.startsWith(a) || a.startsWith(b))) largar(); if (guarda == null || b.length >= a.length) guarda = t; clearTimeout(tG); tG = setTimeout(largar, 350); };
    const morrer = e => { if (!quer) return; quer = false; limpar(); try { r.abort(); } catch (x) { /* já parou */ } o.aoErro && o.aoErro(e); };
    const limpar = () => { clearTimeout(tR); clearTimeout(cao); if (solta) solta(); document.removeEventListener('visibilitychange', voltar); };
    const ligar = () => { if (!quer || document.hidden) return; abriu = Date.now(); try { trilha && trilha.readyState === 'live' ? r.start(trilha) : r.start(); } catch (e) { if (e.name === 'InvalidStateError') return; if (trilha) { trilha = null; ligar(); } else morrer(new Erro('stt', T('O reconhecimento de fala do navegador não abriu.'), { detalhe: e.message })); } };
    const voltar = () => { if (!document.hidden && quer) { clearTimeout(tR); tR = setTimeout(ligar, 200); } };
    const vigiar = () => { clearTimeout(cao); if (CA.amb.ios) cao = setTimeout(() => morrer(new Erro('stt', T('O reconhecimento de fala do iPhone parou de responder.'))), 6000); };   // falha conhecida do iOS 27: abre e fica surdo
    r.onstart = vigiar;
    r.onresult = e => {
      teve = true; falhas = relampago = 0; vigiar(); let fin = '', mid = '';
      for (let i = e.resultIndex; i < e.results.length; i++) { const x = e.results[i], t = x[0].transcript; if (x.isFinal && !(droid && x[0].confidence === 0)) fin += t; else mid += t; }
      parcial = mid.trim(); if (fin.trim()) final(fin); if (parcial) o.aoParcial && o.aoParcial(parcial);
    };
    r.onerror = e => {
      const c = e.error; if (c === 'no-speech' || c === 'aborted') return; falhas++;
      if (c === 'language-not-supported') return morrer(new Erro('stt', T('O navegador não transcreve neste idioma.'), { detalhe: c }));
      if (!teve && /not-allowed|service-not-allowed/.test(c)) return morrer(A.situacao().ok ? new Erro('negado', T('O navegador bloqueou o reconhecimento de fala. ') + A.comoLiberar(), { detalhe: c }) : new Erro(A.situacao().codigo, A.situacao().mensagem));
      if (c === 'audio-capture' && !teve) return morrer(new Erro('sem-microfone', T('O reconhecimento de fala não conseguiu usar o microfone.'), { detalhe: c }));
      if ((!teve && c === 'network') || falhas > 3) morrer(new Erro('stt', navigator.onLine === false ? T('Sem internet para transcrever a fala.') : T('O reconhecimento de fala não funciona neste navegador.'), { detalhe: c }));
    };
    r.onend = () => {
      clearTimeout(cao); if (parcial) { const p = parcial; parcial = ''; if (quer) final(p); }                   // terminou sem confirmar o último trecho
      if (!quer) return; if (Date.now() - abriu < 300 && ++relampago > 5) return morrer(new Erro('stt', T('O reconhecimento de fala do navegador fecha sozinho.')));
      if (!document.hidden) tR = setTimeout(ligar, 250 * 2 ** Math.min(falhas + Math.max(0, relampago - 1), 4));
    };
    if (usa) solta = CA.bus.on('voz:trilha', t => { trilha = t; try { r.abort(); } catch (e) { /* onend religa */ } });
    document.addEventListener('visibilitychange', voltar); ligar();
    return { parar() { if (!quer) return; quer = false; limpar(); largar(); try { r.abort(); } catch (e) { /* já parou */ } } };
  }
  O.registrar({ id: 'navegador', nome: T('Reconhecimento do navegador'), gratis: true, custo: T('Grátis. O áudio vai para o serviço do próprio navegador.'), aoVivo: true, disponivel: () => !!temSR() && location.protocol !== 'content:', micLivre: () => !comTrilha(), iniciar: o => iniciarNativo(o, false) });
  O.registrar({
    id: 'navegador-local', nome: T('No aparelho'), gratis: true, custo: T('Grátis. O áudio não sai do computador, depois de baixar o pacote do idioma.'), aoVivo: true, disponivel: () => comTrilha() && temFalaLocal(), micLivre: () => false,
    async iniciar(o) {
      const SR = temSR(), p = { langs: [o.idioma || idiomaAtual()], processLocally: true }; let a = await SR.available(p).catch(() => 'unavailable');
      if (a !== 'available' && a !== 'unavailable') a = await SR.install(p).catch(() => false) ? 'available' : 'unavailable';
      if (a !== 'available') throw new Erro('stt', T('Este navegador não tem o pacote de fala neste idioma.')); return iniciarNativo(o, true);
    }
  });

  /* ----- nuvem, uma fala por vez ----- */
  function porFormulario(d) {
    O.registrar({ aoVivo: false, ...d, async transcrever(blob, { idioma, sinal } = {}) {
      const f = new FormData(), arq = () => f.append('file', blob, 'fala.wav'); if (!d.arquivoPorUltimo) arq();
      for (const [k, v] of Object.entries(d.campos(curto(idioma || idiomaAtual()), idioma || idiomaAtual()))) f.append(k, v); if (d.arquivoPorUltimo) arq();
      const cab = d.cab ? d.cab(chaveDe(d.provChave)) : { Authorization: 'Bearer ' + chaveDe(d.provChave) }, op = () => ({ method: 'POST', headers: cab, body: f, signal: sinal });   // sem content-type: o navegador põe o separador
      const j = await (await (d.id === 'xai' ? xai('/stt', op) : pedir(d.nome, d.provChave, d.url, op()))).json(); return String(j.text || '').trim();
    } });
  }
  porFormulario({ id: 'groq', nome: 'Groq', provChave: 'groq', gratis: true, custo: T('Grátis até 100 falas por dia. Depois, US$ 0,04 por hora.'), url: 'https://api.groq.com/openai/v1/audio/transcriptions', campos: l => ({ model: 'whisper-large-v3-turbo', language: l, temperature: '0', response_format: 'json' }) });
  porFormulario({ id: 'openai', nome: 'OpenAI', provChave: 'openai', cors: 'incerto', gratis: false, custo: T('US$ 0,0045 por minuto.'), url: 'https://api.openai.com/v1/audio/transcriptions', campos: l => ({ model: 'gpt-transcribe', 'languages[]': l }) });
  porFormulario({ id: 'mistral', nome: 'Mistral', provChave: 'mistral', cors: 'incerto', gratis: false, custo: T('US$ 0,0035 por minuto.'), url: 'https://api.mistral.ai/v1/audio/transcriptions', campos: l => ({ model: 'voxtral-mini-transcribe-3', language: l }) });
  porFormulario({ id: 'elevenlabs', nome: 'ElevenLabs', provChave: 'elevenlabs', cors: 'incerto', gratis: false, custo: T('US$ 0,20 por hora.'), url: 'https://api.elevenlabs.io/v1/speech-to-text', cab: k => ({ 'xi-api-key': k }), campos: l => ({ model_id: 'scribe_v3', language_code: l }) });
  porFormulario({ id: 'xai', nome: 'Grok', provChave: 'xai', cors: 'incerto', gratis: false, custo: T('US$ 0,10 por hora.'), arquivoPorUltimo: true, campos: l => ({ language: l }) });
  porFormulario({ id: 'deepseek', nome: 'DeepSeek', provChave: 'deepseek', cors: 'incerto', gratis: false, custo: T('Perto de US$ 0,06 por hora.'), url: 'https://api.deepseek.com/v1/tools/asr', campos: () => ({}) });
  porFormulario({ id: 'openrouter', nome: 'OpenRouter', provChave: 'openrouter', cors: 'incerto', gratis: false, custo: T('Pago, no preço do Whisper.'), url: 'https://openrouter.ai/api/v1/audio/transcriptions', campos: l => ({ model: 'openai/whisper-large-v3', language: l }) });
  O.registrar({
    id: 'gemini', nome: 'Gemini', provChave: 'gemini', gratis: true, custo: T('Usa a cota grátis do Gemini. Na conta paga, menos de US$ 0,01 por minuto.'), aoVivo: false,
    async transcrever(blob, { idioma, sinal } = {}) {
      const r = await pedir('Gemini', 'gemini', GEM + 'models/gemini-3.5-flash-lite:generateContent', { ...json({
        systemInstruction: { parts: [{ text: `Você é um transcritor. Escreva palavra por palavra o que a pessoa fala, no idioma ${idioma || idiomaAtual()}, com pontuação. Nunca responda ao que foi dito nem comente. Se não houver fala, escreva [vazio].` }] },
        contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'audio/wav', data: await U.base64(blob) } }, { text: 'Transcreva este áudio.' }] }], generationConfig: { temperature: 0 }, store: false }, { 'x-goog-api-key': chaveDe('gemini') }), signal: sinal });
      const c = ((await r.json()).candidates || [])[0]; return (((c || {}).content || {}).parts || []).filter(p => !p.thought).map(p => p.text || '').join('').trim();
    }
  });

  /* ----- nuvem, ao vivo ----- */
  function aoVivoWs(d) {
    O.registrar({ aoVivo: true, micLivre: () => false, ...d, async iniciar(o) {
      let quer = true, ws = null, quedas = 0; const ctl = new AbortController(), espera = [];
      const conectar = async () => {
        ws = await d.conectar(o.idioma || idiomaAtual(), ctl.signal); if (!quer) return ws.close(); for (const p of espera.splice(0)) d.mandar(ws, p); const desde = Date.now();
        ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } const er = d.receber(m, o); if (er) cair(er); };
        ws.onclose = () => { if (!quer) return; if (Date.now() - desde > 20000) quedas = 0; if (++quedas > 3) return cair(new Erro('rede', T`A conexão com o ${d.nome} caiu.`)); setTimeout(() => quer && conectar().catch(cair), 400 * quedas); };
      };
      const cair = e => { if (!quer) return; parar(); o.aoErro && o.aoErro(e); };
      let cap = null; const parar = () => { quer = false; cap && cap.parar(); if (ws) { ws.onclose = null; try { ws.readyState === 1 && d.fim && ws.send(d.fim); ws.close(); } catch (e) { /* já fechou */ } } ctl.abort(); };
      await conectar();
      cap = A.capturar({ taxa: 16000, quadroMs: 60, aoQuadro: q => { if (ws && ws.readyState === 1) d.mandar(ws, q.pcm); else { espera.push(q.pcm); if (espera.length > 80) espera.shift(); } } });
      return { parar };
    } });
  }
  aoVivoWs({
    id: 'deepgram', nome: 'Deepgram', provChave: 'deepgram', gratis: false, custo: T('US$ 0,0048 por minuto. A conta nova vem com crédito.'), fim: '{"type":"CloseStream"}',
    conectar: (id, s) => abrirWs('Deepgram', DG_OUVIR + '&language=' + encodeURIComponent(id), ['token', chaveDe('deepgram')], s), mandar: (ws, p) => ws.send(p.buffer),
    receber(m, o) { const t = m.channel && m.channel.alternatives && m.channel.alternatives[0] && m.channel.alternatives[0].transcript; if (t) m.is_final ? o.aoFinal && o.aoFinal(t) : o.aoParcial && o.aoParcial(t); }
  });
  aoVivoWs({
    id: 'elevenlabs-vivo', nome: T('ElevenLabs ao vivo'), provChave: 'elevenlabs', cors: 'incerto', gratis: false, custo: T('US$ 0,22 por hora.'),
    async conectar(id, s) { const { token } = await (await pedir('ElevenLabs', 'elevenlabs', 'https://api.elevenlabs.io/v1/single-use-token/realtime_scribe', { method: 'POST', headers: { 'xi-api-key': chaveDe('elevenlabs') }, signal: s })).json();
      return abrirWs('ElevenLabs', `wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v3_live&token=${encodeURIComponent(token)}&audio_format=pcm_16000&language_code=${curto(id)}&commit_strategy=vad`, undefined, s); },
    mandar: (ws, p) => ws.send(JSON.stringify({ message_type: 'input_audio_chunk', audio_base_64: A.paraBase64(p), commit: false })),
    receber(m, o) { const t = m.message_type || m.type || ''; if (/error|quota|rate_limited/.test(t)) return new Erro('servidor', T('O ElevenLabs parou de transcrever.'), { detalhe: String(m.error || m.message || t).slice(0, 200) }); if (/^partial_transcript/.test(t)) m.text && o.aoParcial && o.aoParcial(m.text); else if (/^committed_transcript$/.test(t)) m.text && o.aoFinal && o.aoFinal(m.text); }
  });

  /* ================= ouvir: um jeito só de usar qualquer ouvinte ================= */
  async function ouvir(o = {}) {
    const avisar = (n, ...a) => { try { return o[n] && o[n](...a); } catch (e) { console.error('[ouvir ' + n + ']', e); } };
    let quer = true, pausado = false, ov = null, ctl = null, esc = null, ac = new AbortController(), vez = Promise.resolve(), filaT = 0;
    let finais = [], parcial = '', relogio = 0, tomado = null, vozEm = 0; const usados = [], idioma = o.idioma || idiomaAtual();
    const esperaMs = () => o.esperaMs || 700, falandoIA = () => !!(o.falando ? o.falando() : falando()), dito = () => (o.faladoAgora ? o.faladoAgora() : voz.faladoAgora());
    const juntos = () => [...finais, parcial].join(' ').replace(/\s+/g, ' ').trim();

    /* Fim da vez no modo ao vivo: silêncio no detector, ou nenhum texto novo por um tempo. */
    function armar(ms) { clearTimeout(relogio); relogio = setTimeout(fecharVez, ms); }
    function fecharVez() {
      clearTimeout(relogio); const t = juntos(); if (!t) return; if (esc && esc.ativa()) return armar(250);
      if (parcial) tomado = { p: normal(t), em: Date.now() }; finais = []; parcial = ''; avisar('aoTurno', t);
    }
    /* O final de um trecho que já foi aproveitado como parcial não pode virar outra pergunta. */
    function novo(t) {
      if (!tomado || Date.now() - tomado.em > 10000) return t; const a = tomado.p, b = normal(t); let n = 0; while (n < b.length && a.includes(b[n])) n++;
      if (n / (b.length || 1) >= .7) { if (b.length <= a.length + 1) return ''; return t.split(/\s+/).slice(a.length).join(' '); } return t;
    }
    const eco = t => { if (!falandoIA()) return false; return (esc && Date.now() - vozEm > 1500 && !esc.ativa()) || pareceEco(t, dito()); };
    const aoVivoCb = {
      aoParcial(t) { if (!quer || pausado || eco(t) || !(t = novo(t))) return; if (!juntos() && !esc) avisar('aoInicio', { interrompeu: falandoIA() }); parcial = t; avisar('aoParcial', juntos()); armar(esperaMs() + (esc ? 900 : 300) + (fraseAberta(t) ? 600 : 0)); },
      aoFinal(t) { if (!quer || pausado || eco(t) || !(t = limparTranscricao(t))) return; t = novo(t); tomado = null; if (!t) return; if (!juntos() && !esc) avisar('aoInicio', { interrompeu: falandoIA() }); finais.push(t); parcial = ''; avisar('aoFinal', t); armar((esc ? Math.min(esperaMs(), 500) : esperaMs()) + (fraseAberta(t) ? 600 : 0)); },
      aoErro: e => quer && trocar(e)
    };
    function transcrever(f) {
      if (!filaT++) avisar('aoTranscrevendo', true);
      vez = vez.then(async () => {
        for (let meu = ov; quer && meu;) {
          try {
            const t = limparTranscricao(await meu.transcrever(f.wav, { idioma, sinal: ac.signal }), f.ms); if (!quer) return;
            if (!t || (f.interrompeu && pareceEco(t, dito()))) avisar('aoNada', f); else { avisar('aoFinal', t); avisar('aoTurno', t); } return;
          } catch (e) {
            if (!quer || e.codigo === 'cancelado') return; if (ov === meu) await trocar(e.codigo ? e : new Erro('formato', T('A transcrição falhou.'), { detalhe: String(e.message) }));
            if (!quer) return; if (!ov || ov.aoVivo || ov === meu) return void avisar('aoNada', { ...f, erro: e }); meu = ov;      // a mesma fala vai para o próximo serviço
          }
        }
      }).finally(() => { if (!--filaT) avisar('aoTranscrevendo', false); });
    }
    function detector(ao) { return A.escutar({ esperaMs: esperaMs(), vad: { ...A.interrupcao({ direto: falaDireta() }), ...(o.vad || {}) }, falando: falandoIA, saida: o.saida || A.nivelSaida, aoInicio: e => { vozEm = Date.now(); if (!pausado) avisar('aoInicio', e); }, aoSuspeita: () => avisar('aoSuspeita'), aoFalso: () => avisar('aoFalso'), aoDescartar: () => avisar('aoNada', {}), ...ao }); }
    async function ligar() {
      ov = O.fila(o.ouvinte && !usados.length ? o.ouvinte : null, usados)[0]; if (!ov) return false;
      if (ov.aoVivo && ov.micLivre()) { A.fechar(); esc = null; } else await A.abrir(); if (!quer) return true;
      if (ov.aoVivo) { ctl = await ov.iniciar({ trilha: A.trilha(), idioma, ...aoVivoCb }); if (!quer) { ctl.parar(); return true; } if (!ov.micLivre()) esc = detector({ aoFim: () => { vozEm = Date.now(); if (juntos()) armar(fraseAberta(juntos()) ? 700 : parcial ? 450 : 120); } }); }
      else esc = detector({ aoFim: f => { if (!pausado) transcrever(f); } });
      if (pausado) pausar(true); return true;
    }
    function soltar() { clearTimeout(relogio); if (ctl) ctl.parar(); if (esc) esc.parar(); ctl = esc = null; }
    const DO_MICROFONE = /^(negado|negado-sistema|dispensado|sem-microfone|ocupado|inseguro|conteudo|embutido|microfone|cancelado)$/;
    async function trocar(e) {
      const de = ov, outro = O.fila(null, [...usados, de && de.id])[0];
      if (!outro && de && !de.aoVivo && /^(servidor|rede|offline|limite|formato|filtro)$/.test(e.codigo)) return;                 // tropeço passageiro e ninguém para pôr no lugar: continua ouvindo
      soltar(); if (de) { usados.push(de.id); if (!DO_MICROFONE.test(e.codigo)) marcarFalta('ouvinte', de.id, e); }
      if (DO_MICROFONE.test(e.codigo) && !(de && de.aoVivo && de.micLivre() && A.situacao().ok && outro)) return acabar(e);        // microfone negado não melhora com outro serviço
      try {
        if (!(await ligar())) return acabar(e.codigo === 'stt' ? new Erro('stt', e.mensagem + T(' Conecte o Groq, que é grátis, em Ajustes, Chaves, ou escreva a mensagem.'), { detalhe: e.detalhe }) : e);
        if (quer) { const x = { tipo: 'ouvinte', de: de && de.id, para: ov.id, erro: e }; CA.bus.emit('voz:troca', x); avisar('aoTroca', x); }
      } catch (e2) { if (quer) await trocar(e2.codigo ? e2 : new Erro('desconhecido', T('A escuta falhou.'), { detalhe: String(e2.message) })); }
    }
    // Voz da página e voz do navegador vazam diferente no microfone: ajusta o detector quando o leitor muda.
    const afinar = () => { if (esc) Object.assign(esc.vad, A.interrupcao({ direto: falaDireta() }), o.vad || {}); }, soltas = [CA.bus.on('voz:troca', x => x.tipo === 'leitor' && afinar()), CA.bus.on('pref:voz.leitor', afinar), CA.bus.on('pref:voz.fone', afinar)];
    const desinscrever = () => soltas.splice(0).forEach(f => f());
    let fatal = null, ligou = false;
    function acabar(e) { if (!quer) return; quer = false; fatal = e; desinscrever(); soltar(); ov = null; if (ligou) avisar('aoErro', e); }        // antes de ligar, o erro sai pela promessa
    function pausar(v = true) {
      pausado = v; if (v) { clearTimeout(relogio); finais = []; parcial = ''; } if (esc) esc.pausar(v);
      if (ov && ov.aoVivo && ov.micLivre()) { if (v) { ctl && ctl.parar(); ctl = null; } else if (!ctl && quer) { const c = ctl = { parar() { this.morto = true; } }; ov.iniciar({ idioma, ...aoVivoCb }).then(x => { if (c.morto || !quer) x.parar(); else if (ctl === c) ctl = x; }, e => quer && trocar(e)); } }
    }
    try { if (!(await ligar())) throw new Erro('sem-ouvinte', T('Este navegador não transcreve fala. Conecte o Groq, que é grátis, em Ajustes, Chaves.')); }
    catch (e) { if (!ov) { quer = false; desinscrever(); throw e; } await trocar(e.codigo ? e : new Erro('desconhecido', T('A escuta falhou.'), { detalhe: String(e.message) })); if (!quer) throw fatal || e; }
    ligou = true;
    return {
      parar() { if (!quer) return; quer = false; desinscrever(); soltar(); ac.abort(); }, pausar, terminarJa() { if (ov && ov.aoVivo) { if (!juntos()) return false; if (esc) esc.descartar(); fecharVez(); return true; } return esc ? esc.terminarJa() : false; },
      ouvinte: () => ov && ov.id, porVoz: () => !!esc && esc.vad.porVoz, detector: () => esc && esc.vad
    };
  }
  const falaDireta = () => { const l = atual && atual.leitor || L.atual(); return !!l && l.id === 'navegador'; };

  Object.assign(voz, { Frases, limparParaFala, limparTranscricao, fraseAberta, pareceEco, soAcompanha, pedeParar, falar, fluxoFala, calar, falando, falaDireta, faladoAgora: () => atual ? [atual.falado[atual.falado.length - 1] || '', atual.agora].join(' ').trim() : '', vozes, testarVoz, vozEscolhida, definirVoz, ouvir });
})(window.CA);
