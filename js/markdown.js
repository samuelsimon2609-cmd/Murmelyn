/* Murmelyn: markdown das respostas. Todo HTML passa pelo DOMPurify com lista fechada de tags e atributos.
   API (CA.markdown):
   renderizar(texto, alvo)      troca o conteúdo de alvo pela resposta pronta
   fluxo(alvo)                  -> {atualizar(textoAcumulado), terminar(textoFinal?), cancelar()} para texto chegando
   paraTexto(md, {modo})        modo 'voz' (padrão: números, símbolos e tabelas falados) ou 'copia' (texto limpo, com código e tabelas)
   linguagem(nome)              nome bonito da linguagem ("js" -> "JavaScript")
   HTML gerado (para o CSS): .md | figure.codigo[data-lang][data-arquivo] > figcaption.codigo__barra (span.codigo__lang, span.codigo__nome,
     span.codigo__botoes) + pre > code.hljs + button.codigo__mais ; estados .codigo--abrindo .codigo--longo .codigo--recolhido .codigo--quebra
     .tabela-rolagem > table ; .mat e .mat--bloco (MathML) ; code.mat-erro ; button.img-remota ; img.img-resposta ; li.tarefa ; sup.nota, p.nota
   Evento: 'codigo:fechou' {codigo, lang, nome, figura} quando um bloco termina de chegar. */
'use strict';
(function (CA) {
  const U = CA.util, el = U.el, M = window.marked, LIMITE_LINHAS = 30;

  /* ---------- linguagens ---------- */
  const NOMES = { js: 'JavaScript', javascript: 'JavaScript', mjs: 'JavaScript', jsx: 'JSX', ts: 'TypeScript', typescript: 'TypeScript', tsx: 'TSX', html: 'HTML', xml: 'XML', svg: 'SVG', css: 'CSS', scss: 'SCSS', json: 'JSON', py: 'Python', python: 'Python', sh: 'Terminal', bash: 'Terminal', shell: 'Terminal', zsh: 'Terminal', console: 'Terminal', ps1: 'PowerShell', powershell: 'PowerShell', sql: 'SQL', java: 'Java', c: 'C', cpp: 'C++', 'c++': 'C++', cs: 'C#', csharp: 'C#', php: 'PHP', rb: 'Ruby', ruby: 'Ruby', go: 'Go', rs: 'Rust', rust: 'Rust', kt: 'Kotlin', kotlin: 'Kotlin', swift: 'Swift', dart: 'Dart', lua: 'Lua', luau: 'Luau', md: 'Markdown', markdown: 'Markdown', yaml: 'YAML', yml: 'YAML', ini: 'INI', toml: 'TOML', diff: 'Diff', dockerfile: 'Dockerfile', glsl: 'GLSL', ino: 'Arduino', arduino: 'Arduino', mermaid: 'Mermaid', csv: 'CSV', tex: 'LaTeX', latex: 'LaTeX', text: T('Texto'), txt: T('Texto'), plaintext: T('Texto') };
  const linguagem = l => NOMES[l] || (l ? l.charAt(0).toUpperCase() + l.slice(1) : T('Código'));
  function lerInfo(info) {
    const p = String(info || '').trim().split(/[\s,{]+/).filter(Boolean), [l, doisPontos] = (p[0] || '').split(':');
    const nome = [doisPontos, ...p.slice(1)].map(x => String(x || '').replace(/^(?:title|file|filename|nome)=/i, '').replace(/^["']|["'}]+$/g, '')).find(x => /^[\w./-]+\.\w{1,6}$/.test(x)) || '';
    return { lang: l.toLowerCase().replace(/[^\w+#.-]/g, '').slice(0, 24), nome };
  }

  /* ---------- fórmulas ---------- */
  const temConta = t => /[\\^_=+\-*/<>{}|\d]/.test(t) || !/\s/.test(t.trim());
  /* Devolve {raw, tex, bloco} se src começa com uma fórmula. Preço não vira fórmula: "$5 e R$ 10", "$HOME/$USER". */
  function casarFormula(src) {
    let m;
    if (src[0] === '$') {
      if (src[1] === '$') return (m = /^\$\$(?!\$)((?:[^$\\]|\\[\s\S]|\$(?!\$)){1,6000}?)\$\$/.exec(src)) && m[1].trim() ? { raw: m[0], tex: m[1].trim(), bloco: true } : null;
      m = /^\$(?![\s$])((?:\\[\s\S]|[^$\\`\n]|\n(?!\s*\n)){1,1500})\$(?![\w{])/.exec(src);
      if (!m) return null;
      const t = m[1];
      if (/\s$/.test(t) || (/(?:^|\W)(?:R|US)$/.test(t) && /^\s?\d/.test(src.slice(m[0].length)))) return null;
      if (/^\d/.test(t) && /\s/.test(t) && !/[\\^_=+*/<>{}]/.test(t)) return null;
      return { raw: m[0], tex: t, bloco: false };
    }
    if (src[0] === '\\' && (src[1] === '(' || src[1] === '[')) {
      m = src[1] === '(' ? /^\\\(([\s\S]{1,4000}?)\\\)/.exec(src) : /^\\\[([\s\S]{1,6000}?)\\\]/.exec(src);
      return m && m[1].trim() && temConta(m[1]) ? { raw: m[0], tex: m[1].trim(), bloco: src[1] === '[' } : null;
    }
    return null;
  }
  const extensoes = [
    { name: 'formula', level: 'inline',
      start(src) { const r = /\$|\\[([]/g; let m; while ((m = r.exec(src))) { const i = m.index; if (!(src[i] === '$' && i && /[\w$\\]/.test(src[i - 1])) && casarFormula(src.slice(i, i + 6100))) return i; if (src[i] === '$' && src[i + 1] === '$') r.lastIndex++; } },
      tokenizer(src) { const f = casarFormula(src); if (f) return { type: 'formula', raw: f.raw, tex: f.tex, bloco: f.bloco }; },
      renderer: t => `<span data-mat="${t.bloco ? 'b' : 'i'}">${U.esc(t.tex)}</span>` },
    { name: 'formulaBloco', level: 'block',
      start(src) { const fim = src.indexOf('\n\n'), r = /\n {0,3}(?=\$\$|\\\[)/g; let m; while ((m = r.exec(src)) && (fim < 0 || m.index < fim)) if (casarBloco(src.slice(m.index + 1, m.index + 6100))) return m.index + 1; },
      tokenizer(src) { const f = casarBloco(src); if (f) return { type: 'formulaBloco', ...f }; },
      renderer: t => `<p><span data-mat="b">${U.esc(t.tex)}</span></p>` },
    { name: 'notaRef', level: 'inline', start: src => { const i = src.search(/\[\^[\w-]{1,20}\](?!:)/); return i < 0 ? undefined : i; },
      tokenizer(src) { const m = /^\[\^([\w-]{1,20})\](?!:)/.exec(src); if (m) return { type: 'notaRef', raw: m[0], id: m[1] }; },
      renderer: t => `<sup class="nota">${U.esc(t.id)}</sup>` },
    /* de onde a resposta tirou: [[contrato.pdf: "trecho copiado"]]. Quem confere é js/funcoes/fontes.js */
    { name: 'fonte', level: 'inline', start: src => { const i = src.search(/\[\[[^[\]\n]{1,160}?:\s*["“]/); return i < 0 ? undefined : i; },
      tokenizer(src) { const m = /^\[\[([^[\]\n]{1,160}?):\s*["“]([^\n]{1,900}?)["”]\s*\]\]/.exec(src) || /^\[\[([^[\]\n]{1,160}?):\s*["“]([^\]\n]{0,900})$/.exec(src); if (m) return { type: 'fonte', raw: m[0], nome: m[1].trim(), trecho: m[2].trim() }; },
      renderer: t => `<span data-fonte="${U.esc(t.nome)}">${U.esc(t.trecho)}</span>` },
    { name: 'nota', level: 'block', childTokens: ['tokens'],
      tokenizer(src) { const m = /^\[\^([\w-]{1,20})\]:[ \t]*([^\n]*(?:\n(?![ \t]*(?:\n|$)|\[\^)[^\n]+)*)(?:\n|$)/.exec(src); if (m) { const t = { type: 'nota', raw: m[0], id: m[1], tokens: [] }; this.lexer.inline(m[2], t.tokens); return t; } },
      renderer(t) { return `<p class="nota"><sup>${U.esc(t.id)}</sup> ${this.parser.parseInline(t.tokens)}</p>`; } }
  ];
  function casarBloco(src) {
    const e = /^ {0,3}/.exec(src)[0], f = casarFormula(src.slice(e.length)); if (!f || !f.bloco) return null;
    const r = /^[ \t]*(?:\n|$)/.exec(src.slice(e.length + f.raw.length)); return r ? { raw: e + f.raw + r[0], tex: f.tex } : null;
  }
  const cacheMat = new Map();
  let purMat = null;
  function formula(tex, bloco) {
    const k = (bloco ? 'b' : 'i') + tex; let molde = cacheMat.get(k);
    if (!molde) {
      molde = document.createElement('span'); molde.className = 'mat' + (bloco ? ' mat--bloco' : ''); molde.dataset.tex = tex;
      try {
        const h = window.katex.renderToString(tex, { output: 'mathml', displayMode: bloco, throwOnError: true, strict: 'ignore', trust: false, maxSize: 20, maxExpand: 400 })
          .replace(/<annotation[\s\S]*?<\/annotation>/g, '').replace(/<\/?semantics>/g, '');
        purMat = purMat || window.DOMPurify(window);
        molde.append(purMat.sanitize(h, { USE_PROFILES: { mathMl: true, html: true }, FORBID_ATTR: ['href', 'src', 'id', 'name'], RETURN_DOM_FRAGMENT: true }));
      } catch (e) { molde.replaceChildren(el('code.mat-erro', { title: T('Não consegui desenhar esta fórmula') }, tex)); }
      if (cacheMat.size > 400) cacheMat.delete(cacheMat.keys().next().value);
      cacheMat.set(k, molde);
    }
    return molde.cloneNode(true);
  }

  /* ---------- marked ---------- */
  // Tags que o texto pode usar. As outras aparecem como texto ("use a tag <section>"), nunca viram elemento.
  const NA_LINHA = new Set('a b strong i em u s del ins mark small sub sup kbd samp var abbr q cite code br img'.split(' '));
  const EM_BLOCO = new Set([...NA_LINHA, ...'p div span center h1 h2 h3 h4 h5 h6 hr blockquote ul ol li dl dt dd table caption thead tbody tfoot tr th td details summary pre'.split(' ')]);
  const domar = (html, tags) => html.replace(/<!--[\s\S]*?(?:-->|$)/g, '').replace(/<(\/?)([a-zA-Z][\w:-]*)?/g, (m, b, n) => n && tags.has(n.toLowerCase()) ? m : '&lt;' + b + (n || ''));
  const fecha = raw => { const a = /^ {0,3}(`{3,}|~{3,})/.exec(raw); if (!a) return true; const l = raw.trimEnd().split('\n'); return l.length > 1 && new RegExp('^\\s*' + a[1][0] + '{' + a[1].length + ',}\\s*$').test(l[l.length - 1]); };
  const inst = new M.Marked({ gfm: true, breaks: true });
  inst.use({ extensions: extensoes, renderer: {
    code: t => `<pre${fecha(t.raw) ? '' : ' data-aberto="1"'}><code data-info="${U.esc(t.lang || '')}">${U.esc(t.text)}\n</code></pre>`,
    html: t => domar(t.text, t.block ? EM_BLOCO : NA_LINHA)
  } });
  const analisar = (texto, links) => { const l = new M.Lexer(inst.defaults); if (links) l.tokens.links = links; return l.lex(texto); };

  /* Junta tokens em blocos independentes. HTML que abre num token e fecha em outro (<details>) fica num bloco só. */
  function agrupar(tokens) {
    const g = []; let nivel = 0;
    for (const t of tokens) {
      const ult = g[g.length - 1];
      if (nivel > 0 || (t.type === 'space' && ult)) { ult.raw += t.raw; if (t.type !== 'space') { ult.tokens.push(t); } else ult.espaco = true; } else g.push({ raw: t.raw, tokens: t.type === 'space' ? [] : [t] });
      if (t.type === 'html') { for (const m of t.raw.matchAll(/<(\/?)(details|div|center|table|dl|ul|ol|blockquote)\b[^>]*>/gi)) nivel = Math.max(0, nivel + (m[1] ? -1 : 1)); g[g.length - 1].aberto = nivel > 0; }
    }
    return g;
  }

  /* ---------- limpeza ---------- */
  const LINK_OK = /^(?:https?:\/\/|mailto:|tel:)/i, IMG_DADOS = /^data:image\/(?:png|jpe?g|gif|webp|avif|bmp|svg\+xml)[;,]/i;
  const pur = window.DOMPurify(window);
  pur.addHook('uponSanitizeAttribute', (n, a) => { if (a.attrName === 'class' && !(a.attrValue === 'nota' && /^(SUP|P)$/.test(n.nodeName))) a.keepAttr = false; });
  pur.addHook('afterSanitizeAttributes', n => {
    if (n.nodeName === 'A') {
      const u = (n.getAttribute('href') || '').trim();
      if (!LINK_OK.test(u)) n.removeAttribute('href');
      else { n.setAttribute('target', '_blank'); n.setAttribute('rel', 'noopener noreferrer nofollow'); if (!n.getAttribute('title')) n.setAttribute('title', u.slice(0, 300)); }
    } else if (n.nodeName === 'IMG') {
      // o endereço remoto sai do src ainda no documento inerte: nada é baixado sem a pessoa pedir
      const u = (n.getAttribute('src') || '').trim(); n.removeAttribute('src');
      if (IMG_DADOS.test(u) || /^https:\/\//i.test(u)) n.setAttribute('data-src', u);
    } else if (n.nodeName === 'INPUT') {
      if (n.getAttribute('type') !== 'checkbox') return n.remove();
      n.setAttribute('disabled', ''); n.setAttribute('aria-label', n.hasAttribute('checked') ? T('Feito') : 'A fazer');
    }
  });
  const CONFIG = {
    ALLOWED_TAGS: [...EM_BLOCO, 'input'], ALLOWED_ATTR: ['href', 'title', 'alt', 'src', 'colspan', 'rowspan', 'align', 'start', 'type', 'checked', 'disabled', 'open', 'class', 'data-mat', 'data-fonte', 'data-info', 'data-aberto'],
    ALLOW_DATA_ATTR: false, ALLOW_ARIA_ATTR: false, RETURN_DOM_FRAGMENT: true
  };

  /* Tokens -> nós. Código, fórmula e imagem saem como marcadores (_atomo) e só viram elemento de verdade ao entrar na página. */
  function construir(tokens, aberto) {
    if (tokens.length === 1 && tokens[0].type === 'code') { const t = tokens[0], p = document.createElement('pre'); p._atomo = { tipo: 'cod', ...lerInfo(t.lang), codigo: t.text, fechado: !aberto || fecha(t.raw) }; return [p]; }
    const f = pur.sanitize(M.Parser.parse(tokens, inst.defaults), CONFIG);
    for (const p of f.querySelectorAll('pre')) { const c = p.querySelector('code[data-info]'); p._atomo = { tipo: 'cod', ...lerInfo(c && c.dataset.info), codigo: p.textContent.replace(/\n$/, ''), fechado: !aberto || !p.dataset.aberto }; }
    for (const c of f.querySelectorAll('code[data-info]')) c.removeAttribute('data-info');
    for (const s of f.querySelectorAll('span[data-mat]')) s._atomo = { tipo: 'mat', tex: s.textContent, bloco: s.dataset.mat === 'b' };
    for (const s of f.querySelectorAll('span[data-fonte]')) s._atomo = { tipo: 'fonte', nome: s.dataset.fonte, trecho: s.textContent };
    for (const i of f.querySelectorAll('img')) i._atomo = { tipo: 'img', src: i.dataset.src || '', alt: i.getAttribute('alt') || '' };
    for (const i of f.querySelectorAll('input')) i.closest('li')?.classList.add('tarefa');
    for (const t of f.querySelectorAll('table')) { if (t.parentElement?.closest('table')) continue; const d = el('div.tabela-rolagem', { tabindex: 0, role: 'region', 'aria-label': T('Tabela') }); t.replaceWith(d); d.append(t); }
    return [...f.childNodes].filter(n => n.nodeType !== 3 || n.data.trim());
  }

  /* ---------- átomos ---------- */
  const criar = a => a.tipo === 'cod' ? figura(a) : a.tipo === 'mat' ? formula(a.tex, a.bloco) : a.tipo === 'fonte' ? CA.fontes?.selo?.(a.nome, a.trecho) || el('span.fonte', a.nome) : imagem(a);
  function montar(n) {
    if (n._atomo) { const v = criar(n._atomo); v._vivo = n._atomo; return v; }
    if (n.nodeType === 1) for (const f of [...n.childNodes]) { const v = montar(f); if (v !== f) f.replaceWith(v); }
    return n;
  }
  const liberadas = new Set();   // imagens remotas que a pessoa já mandou carregar
  function verImagem(src, alt) {
    const img = el('img', { src, alt, referrerpolicy: 'no-referrer', style: { maxWidth: '100%', height: 'auto' } });
    if (CA.ui && CA.ui.dialogo) CA.ui.dialogo({ titulo: alt || T('Imagem'), corpo: img, largura: 'gg', classe: 'dialogo--imagem', acoes: CA.marcar && IMG_DADOS.test(src) ? [{ texto: T('Marcar para mudar'), icone: 'alvo', fazer: () => { CA.marcar.naImagem(src); } }] : undefined });
  }
  function imagem({ src, alt }) {
    if (!src) return el('span.img-perdida', alt ? T('Imagem: ') + alt : T('Imagem sem endereço válido'));
    if (!IMG_DADOS.test(src) && !liberadas.has(src)) {
      let host = ''; try { host = new URL(src).host; } catch (e) { return el('span.img-perdida', T('Imagem com endereço inválido')); }
      const b = el('button.img-remota.btn.btn--quieto', { type: 'button', title: src.slice(0, 300) }, CA.icone ? CA.icone('imagem', 18) : null, el('span', T('Carregar imagem de ') + host + (alt ? ': ' + alt : '')));
      b.onclick = () => { liberadas.add(src); const i = imagem({ src, alt }); i._vivo = b._vivo; b.replaceWith(i); };
      return b;
    }
    const abrir = () => verImagem(src, alt);
    const i = el('img.img-resposta', { alt, tabindex: 0, role: 'button', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', 'aria-label': T('Ampliar imagem') + (alt ? ': ' + alt : ''), onclick: abrir, onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(); } } });
    i.src = src; return i;
  }

  /* ---------- bloco de código ---------- */
  const cacheCor = new Map();
  function colorir(code, codigo, lang) {
    if (!window.hljs || !lang || codigo.length > 80000 || !window.hljs.getLanguage(lang)) return;
    const k = lang + '\0' + codigo; let h = cacheCor.get(k);
    if (h === undefined) {
      try { h = window.hljs.highlight(codigo, { language: lang, ignoreIllegals: true }).value; } catch (e) { h = null; }
      if (cacheCor.size > 80) cacheCor.delete(cacheCor.keys().next().value);
      cacheCor.set(k, h);
    }
    if (h != null) code.innerHTML = h;   // saída do highlight.js: código escapado com <span class="hljs-...">
  }
  function botao(icone, rotulo, fazer, extra) {
    const b = el('button.btn-ic.btn-ic--p', { type: 'button', 'aria-label': rotulo, 'data-dica': rotulo, ...extra }, CA.icone ? CA.icone(icone, 16) : rotulo);
    b.onclick = () => fazer(b); return b;
  }
  async function copiar(b, codigo) {
    const ok = await U.copiar(codigo); clearTimeout(b._t);
    b.classList.toggle('feito', ok); b.replaceChildren(CA.icone(ok ? 'certo' : 'erro', 16)); b.setAttribute('aria-label', ok ? T('Copiado') : T('Não consegui copiar')); b.dataset.dica = b.getAttribute('aria-label');
    if (ok) CA.sons?.tocar?.('ok');
    b._t = setTimeout(() => { b.classList.remove('feito'); b.replaceChildren(CA.icone('copiar', 16)); b.setAttribute('aria-label', T('Copiar código')); b.dataset.dica = T('Copiar código'); }, 1600);
  }
  const contar = s => { let n = 0, i = -1; while ((i = s.indexOf('\n', i + 1)) >= 0) n++; return n; };
  function figura(a) {
    const code = el('code.hljs'), pre = el('pre', { tabindex: 0 }, code), botoes = el('span.codigo__botoes');
    const rot = el('span.codigo__lang'), arq = el('span.codigo__nome'), f = el('figure.codigo', el('figcaption.codigo__barra', rot, arq, botoes), pre);
    let codigo = '', lang = null, linhas = 1, mais = null, fechado = false, escolheu = false;
    const txt = document.createTextNode(''); code.append(txt);
    const rotular = () => { if (mais) mais.textContent = f.classList.contains('codigo--recolhido') ? T`Mostrar as ${linhas} linhas` : T('Recolher'); };
    function ferramentas() {
      const info = { figura: f, get nome() { return f.dataset.arquivo || ''; } }, r = [];
      for (const x of CA.blocosCodigo ? CA.blocosCodigo.lista() : []) {
        try { if (x.quando && !x.quando(lang, codigo)) continue; } catch (e) { continue; }
        const b = botao(x.icone, x.nome, b => x.fazer(codigo, lang, { ...info, nome: info.nome, botao: b }));
        if (x.principal) { b.className = 'btn btn--quieto btn--p'; b.append(x.nome); }
        r.push(b);
      }
      const quebra = botao('quebra', T('Quebrar linhas longas'), b => { const v = f.classList.toggle('codigo--quebra'); b.setAttribute('aria-pressed', v); CA.prefs.set('quebrarCodigo', v); }, { 'aria-pressed': f.classList.contains('codigo--quebra') });
      botoes.replaceChildren(...r, quebra, botao('copiar', T('Copiar código'), b => copiar(b, codigo)));
    }
    /* ```lista, ```cartoes e ```quiz viram peça de tocar quando o bloco fecha (js/funcoes/blocos.js) */
    let peca = null;
    function vivo(pronto) {
      peca?.remove(); peca = null; const fn = pronto && CA.blocosVivos?.get?.(lang); if (fn) { try { peca = fn(codigo, f); } catch (e) { console.error('[bloco ' + lang + ']', e); } }
      f.classList.toggle('codigo--vivo', !!peca); if (peca) f.append(peca);
    }
    function atualizar(n) {
      if (n.lang !== lang || (n.nome || '') !== (f.dataset.arquivo || '')) { lang = n.lang; f.dataset.lang = lang; rot.textContent = linguagem(lang); arq.textContent = n.nome || ''; arq.hidden = !n.nome; n.nome ? (f.dataset.arquivo = n.nome) : delete f.dataset.arquivo; }
      const mudou = n.codigo !== codigo;
      if (mudou || (fechado && !n.fechado)) {
        if (!fechado && n.codigo.startsWith(codigo)) { const d = n.codigo.slice(codigo.length); txt.appendData(d); linhas += contar(d); }
        else { txt.data = n.codigo; code.replaceChildren(txt); linhas = contar(n.codigo) + 1; }
        codigo = n.codigo;
      }
      if (!mais && linhas > LIMITE_LINHAS) {
        f.classList.add('codigo--longo'); if (!escolheu) f.classList.add('codigo--recolhido');
        mais = el('button.codigo__mais', { type: 'button' }); mais.onclick = () => { escolheu = true; const r = f.classList.toggle('codigo--recolhido'); mais.setAttribute('aria-expanded', !r); if (r) { pre.scrollTop = 0; f.scrollIntoView({ block: 'nearest' }); } rotular(); };
        mais.setAttribute('aria-expanded', 'false'); f.append(mais);
      } else if (mais && linhas <= LIMITE_LINHAS) { mais.remove(); mais = null; f.classList.remove('codigo--longo', 'codigo--recolhido'); }
      if (mudou) rotular();
      f.classList.toggle('codigo--abrindo', !n.fechado);
      if (!n.fechado && f.isConnected && !f.classList.contains('pv-virou') && f.classList.contains('codigo--recolhido')) pre.scrollTop = 1e7;   // recolhido: acompanha o fim, sem crescer a página
      if (n.fechado && (mudou || !fechado)) { if (codigo.length < 5000 || cacheCor.has(lang + '\0' + codigo)) colorir(code, codigo, lang); else { const c0 = codigo; CA.leveza.ocioso(() => { if (codigo === c0 && f._codigo) colorir(code, c0, lang); }); } ferramentas(); if (f.classList.contains('codigo--recolhido')) pre.scrollTop = 0; }
      if (mudou || n.fechado !== fechado) vivo(n.fechado);
      if (!n.fechado && botoes.firstChild) botoes.replaceChildren();
      const fechouAgora = n.fechado && !fechado; fechado = n.fechado; return fechouAgora;
    }
    if (CA.prefs.get('quebrarCodigo', false)) f.classList.add('codigo--quebra');
    f._atualizar = atualizar; f._codigo = () => codigo; atualizar(a);
    return f;
  }

  /* ---------- atualização no lugar ---------- */
  function atributos(v, n) {
    for (const a of [...v.attributes]) if (!n.hasAttribute(a.name)) v.removeAttribute(a.name);
    for (const a of n.attributes) if (v.getAttribute(a.name) !== a.value) v.setAttribute(a.name, a.value);
  }
  const casa = (v, n) => v._vivo || n._atomo ? !!(v._vivo && n._atomo) && v._vivo.tipo === n._atomo.tipo && (n._atomo.tipo === 'cod' || JSON.stringify(v._vivo) === JSON.stringify(n._atomo)) : v.nodeName === n.nodeName;
  /* Leva os nós vivos até a forma nova mexendo no mínimo: não reinicia animação, não perde seleção nem imagem aberta. */
  function ajustar(pai, vivos, novos, depois) {
    const r = [];
    for (let i = 0; i < novos.length; i++) {
      const v = vivos[i], n = novos[i];
      if (v && casa(v, n)) {
        if (n._atomo) { if (n._atomo.tipo === 'cod' && v._atualizar(n._atomo)) avisarFim(v); v._vivo = n._atomo; }
        else if (v.nodeType === 3) { if (v.data !== n.data) n.data.startsWith(v.data) ? v.appendData(n.data.slice(v.data.length)) : (v.data = n.data); }
        else if (v.nodeType === 1) { atributos(v, n); ajustar(v, [...v.childNodes], [...n.childNodes], null); }
        r.push(v);
      } else {
        const m = montar(n);
        if (v) v.replaceWith(m); else pai.insertBefore(m, i ? r[i - 1].nextSibling : depois || null);
        if (m.nodeType === 1) for (const f of m._atualizar ? [m] : m.querySelectorAll('figure.codigo')) if (!f.classList.contains('codigo--abrindo')) avisarFim(f);   // chegou inteiro de uma vez
        r.push(m);
      }
    }
    for (let i = novos.length; i < vivos.length; i++) vivos[i].remove();
    return r;
  }
  function avisarFim(f) { CA.bus.emit('codigo:fechou', { codigo: f._codigo(), lang: f.dataset.lang, nome: f.dataset.arquivo || '', figura: f }); }

  /* ---------- texto pela metade ---------- */
  const reDelim = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
  const celulas = l => l.trim().replace(/^\||\|$/g, '').split('|').length;
  /* Fecha por enquanto o que ficou aberto (código, negrito, link), ou esconde o pedaço que ainda não dá para saber o que é. Só para mostrar. */
  function provisorio(s) {
    // 1. cerca de código aberta?
    let cerca = null, ini = 0, pos = 0;
    while (pos <= s.length) {
      let fim = s.indexOf('\n', pos); if (fim < 0) fim = s.length;
      const c0 = s.slice(pos, Math.min(fim, pos + 200)), m = /^[ \t]*(?:(?:[-*+]|\d{1,9}[.)])[ \t]+|>[ \t]?)*(`{3,}|~{3,})(.*)$/.exec(c0);
      if (m) { if (!cerca) { if (!(m[1][0] === '`' && m[2].includes('`'))) { cerca = m[1]; ini = pos; } } else if (m[1][0] === cerca[0] && m[1].length >= cerca.length && !m[2].trim()) cerca = null; }
      pos = fim + 1;
    }
    const corte = s.lastIndexOf('\n') + 1, ultima = s.slice(corte);
    if (cerca) { if (ini === corte) return s.slice(0, corte); return /^[ \t>]*(?:`+|~+)[ \t]*$/.test(ultima) ? s.slice(0, corte) : s; }
    // 2. última linha que só tem um sinal: "-" viraria título da linha de cima, "1." viraria lista vazia
    if (/^\s*(?:>\s?)*(?:#{1,6}|[-+*]|\d{1,9}[.)]?|-{2,}|=+|\*{2,}|_{2,}|>|`{1,2}|~{1,2}|\|)?\s*$/.test(ultima)) s = s.slice(0, corte);
    s = s.replace(/((?:^|\n)[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+)\[[ xX]?\]?$/, '$1');
    // 3. trecho vivo: da última linha em branco, item ou título até o fim
    let a = s.length, linhas = 0;
    while (a > 0 && linhas < 60) { const p = s.lastIndexOf('\n', a - 2) + 1, l = s.slice(p, a); if (!l.trim() && a < s.length) break; a = p; linhas++; if (/^[ \t]*(?:[-*+]|\d{1,9}[.)]|#{1,6}|>)[ \t]/.test(l) || /^\s*\|/.test(l)) break; if (p === 0) break; }
    let cab = s.slice(0, a), seg = s.slice(a);
    // 4. tabela: só aparece quando a linha |---| chega inteira
    if (/^\s*\|/.test(seg)) {
      let t = a; while (t > 0) { const p = s.lastIndexOf('\n', t - 2) + 1; if (!/^\s*\|/.test(s.slice(p, t))) break; t = p; }
      const ls = s.slice(t).split('\n').filter(Boolean);
      if (ls.length === 1 || (ls.length === 2 && /^[\s|:-]*$/.test(ls[1]) && !(reDelim.test(ls[1]) && celulas(ls[0]) === celulas(ls[1])))) return s.slice(0, t);
    }
    // 5. tag pela metade
    seg = seg.replace(/<(?:[a-zA-Z/!][^<>]{0,300})?$/, '');
    // 6. marcas de linha. "limpo" tem o mesmo tamanho de seg, com o que já fechou apagado
    const apagar = m => 'x'.repeat(m.length);
    let limpo = seg.replace(/\\[`*_~[\]$]/g, apagar).replace(/(`+)(?!`)[\s\S]*?[^`]\1(?!`)/g, apagar), fim = '';
    const cr = /`+/.exec(limpo);
    if (cr) {
      if (cr.index + cr[0].length >= limpo.trimEnd().length) { seg = seg.slice(0, cr.index); limpo = limpo.slice(0, cr.index); }
      else { fim = cr[0]; seg = seg.replace(/\s*`*$/, ''); limpo = limpo.slice(0, cr.index); }
    }
    limpo = limpo.replace(/\$\$[^$]+\$\$|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]/g, apagar);
    const mt = /\$\$|\\\(|\\\[/.exec(limpo); if (mt && limpo.length - mt.index < 3000) { fim = ''; seg = seg.slice(0, mt.index); limpo = limpo.slice(0, mt.index); }
    if (!fim) {
      if (/\\$/.test(limpo)) { seg = seg.slice(0, -1); limpo = limpo.slice(0, -1); }
      let m = /(!?)\[([^[\]\n]*)\](?:\((?:[^()\n]|\([^()\n]*\))*(?:\([^()\n]*)?)?$/.exec(limpo) || /(!?)\[([^[\]\n]*)$/.exec(limpo);
      if (m) { const o = seg.slice(m.index + m[1].length + 1, m.index + m[1].length + 1 + m[2].length), t = m[1] || /^\^/.test(o) ? '' : o; limpo = limpo.slice(0, m.index) + (t ? m[2] : ''); seg = seg.slice(0, m.index) + t; }
      else if (/!$/.test(limpo) && /\s!$/.test(' ' + limpo)) { seg = seg.slice(0, -1); limpo = limpo.slice(0, -1); }
    }
    limpo = limpo.replace(/\]\([^)\n]*\)/g, apagar).replace(/https?:\/\/\S+/g, apagar);
    const pilha = [], re = /\*{1,3}|_{1,3}|~~/g;
    for (let m; (m = re.exec(limpo));) {
      const d = m[0], antes = limpo[m.index - 1], dep = limpo[m.index + d.length], noFim = dep === undefined && !fim;
      const i = pilha.lastIndexOf(d);
      if (i >= 0 && antes && /\S/.test(antes)) { pilha.length = i; continue; }
      if (noFim) { seg = seg.slice(0, m.index); break; }
      if (dep !== undefined && /\s/.test(dep)) continue;
      if (antes && /\w/.test(antes) && d !== '**' && d !== '~~') continue;
      pilha.push(d);
    }
    fim += pilha.reverse().join('');
    return cab + (fim ? seg.trimEnd() + fim : seg);
  }

  /* ---------- texto chegando ---------- */
  const normal = t => String(t ?? '').replace(/\r\n?/g, '\n');
  function fluxo(alvo) {
    let texto = '', base = 0, vivos = [], links = {}, comLink = [], raf = 0, proximo = 0, fim = false, prefixo = '';
    const zerar = () => { base = 0; prefixo = ''; vivos = []; links = {}; comLink = []; alvo.replaceChildren(); };
    alvo.classList.add('md'); zerar();
    function desenhar(final) {
      const t0 = performance.now(), src = final ? texto : texto.replace(/\r$/, '');
      if (!src.startsWith(prefixo)) zerar();     // o texto recomeçou (resposta refeita no lugar)
      const resto = src.slice(base), todos = { ...links }, g = agrupar(analisar(final ? resto : provisorio(resto), todos));
      const ult = g.length - 1; let prontos = 0;
      // Um bloco congela quando o seguinte já tem a primeira linha inteira: antes disso "2" ainda pode virar "2." e continuar a lista.
      if (!final && ult > 0) {
        const u = g[ult]; prontos = u.espaco || u.raw.includes('\n') ? ult : ult - 1;
        while (prontos > 0 && !resto.startsWith(g.slice(0, prontos).map(x => x.raw).join(''))) prontos--;
      }
      for (let i = 0; i < g.length || i < vivos.length; i++) {
        const b = g[i], v = vivos[i];
        if (!b) { v.nos.forEach(n => n.remove()); v.nos = []; continue; }
        const aberto = !final && i === ult;
        if (v && v.raw === b.raw && v.aberto === aberto && b.tokens.length) continue;
        let depois = null; for (let k = i + 1; k < vivos.length && !depois; k++) depois = vivos[k].nos[0] || null;
        const nos = ajustar(alvo, v ? v.nos : [], b.tokens.length ? construir(b.tokens, aberto) : [], depois);
        vivos[i] = { raw: b.raw, nos, aberto };
      }
      vivos.length = g.length;
      if (prontos > 0) {
        for (const v of vivos.splice(0, prontos)) { base += v.raw.length; if (v.raw.includes('[') && !/^ {0,3}(?:`{3}|~{3})/.test(v.raw)) { comLink.push(v); if (v.raw.includes(']:')) analisar(v.raw, links); } }   // só endereço completo entra na lista
        prefixo = src.slice(0, base);
      }
      // "[texto][1]" com o endereço só no fim da resposta: refaz os blocos que podem usar
      if (final && Object.keys(todos).length) for (const v of comLink) { const u = v.nos[v.nos.length - 1]; if (u && u.parentNode === alvo) v.nos = ajustar(alvo, v.nos, construir(analisar(v.raw, todos).filter(t => t.type !== 'space'), false), u.nextSibling); }
      const gasto = performance.now() - t0; proximo = gasto > 8 ? performance.now() + gasto * 2 : 0;   // aparelho lento: menos quadros, sem travar
    }
    const agendar = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (fim) return; if (performance.now() < proximo) return agendar(); desenhar(false); }); };
    return {
      atualizar(t) { if (fim) return; t = normal(t); if (t === texto) return; texto = t; agendar(); },
      terminar(t) { if (fim) return; if (t !== undefined) texto = normal(t); fim = true; cancelAnimationFrame(raf); raf = 0; desenhar(true); comLink = []; vivos = []; },
      cancelar() { fim = true; cancelAnimationFrame(raf); raf = 0; }
    };
  }
  function renderizar(texto, alvo) {
    alvo.classList.add('md');
    // Blocos sem HTML cru saem bem formados do marked e podem ser limpos juntos: bem mais rápido em conversa longa.
    const nos = []; let lote = [];
    const soltar = () => { if (lote.length) nos.push(...construir(lote, false).map(montar)); lote = []; };
    for (const b of agrupar(analisar(normal(texto)))) {
      if (!b.tokens.length) continue;
      if (b.raw.includes('<') || b.tokens[0].type === 'code') { soltar(); nos.push(...construir(b.tokens, false).map(montar)); } else lote.push(...b.tokens);
    }
    soltar();
    alvo.replaceChildren(...nos); return alvo;
  }

  /* ---------- texto puro ---------- */
  const inteiro = s => s.replace(/\./g, '');
  const MESES = 'janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro'.split(' ');
  const moeda = (sing, plur, c1, cn) => (_, v, escala) => {
    if (escala) return `${v} ${escala} de ${plur}`;
    const [a, b = ''] = inteiro(v).split(','), n = +a, c = b ? +(b + '0').slice(0, 2) : 0;
    const p1 = n || !c ? `${n} ${n === 1 ? sing : plur}` : '', p2 = c ? `${c} ${c === 1 ? c1 : cn}` : ''; return [p1, p2].filter(Boolean).join(' e ');
  };
  const GREGAS = { alpha: 'alfa', beta: 'beta', gamma: 'gama', delta: 'delta', Delta: 'delta', theta: 'teta', lambda: 'lambda', mu: 'mi', pi: 'pi', sigma: 'sigma', Sigma: 'sigma', phi: 'fi', omega: 'ômega', Omega: 'ômega', infty: 'infinito', times: 'vezes', cdot: 'vezes', div: 'dividido por', pm: 'mais ou menos', leq: 'menor ou igual a', le: 'menor ou igual a', geq: 'maior ou igual a', ge: 'maior ou igual a', neq: 'diferente de', ne: 'diferente de', approx: 'aproximadamente', sum: 'soma de', int: 'integral de', to: 'tende a', rightarrow: 'leva a', in: 'pertence a', lim: 'limite', log: 'log', ln: 'logaritmo natural de', sin: 'seno de', cos: 'cosseno de', tan: 'tangente de' };
  /* os nomes dos símbolos e dos números só valem para voz em português; nas outras, cada voz lê do jeito dela */
  const vozPt = () => /^pt/i.test(CA.voz?.idiomaAgora?.() || CA.idioma.voz);
  const leve = t => t.replace(/https?:\/\/(?:www\.)?([^\s/)]+)[^\s)]*/g, '$1').replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D\u20E3]/gu, m => /[©®™]/.test(m) ? m : '').replace(/\s?(?:→|⇒|->|=>)\s?/g, ', ').replace(/[←↑↓•·●■▪◦✓✔✗✘]/g, ' ').replace(/\s[–—]\s?/g, ', ').replace(/[*_~`#|\\^]+/g, ' ').replace(/[ \t]+/g, ' ').replace(/ ([.,;:!?])/g, '$1').replace(/,\s*,/g, ',').trim();
  function falarTex(t) {
    if (!vozPt()) return t.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, ' $1 / $2 ').replace(/\\([a-zA-Z]+)/g, ' $1 ').replace(/[{}&\\$_]/g, ' ').replace(/\s+/g, ' ').trim();
    for (let i = 0; i < 4; i++) t = t.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, ' $1 sobre $2 ').replace(/\\sqrt\s*\{([^{}]*)\}/g, ' raiz de $1 ').replace(/\\(?:text|mathrm|mathbf|operatorname|textbf)\s*\{([^{}]*)\}/g, ' $1 ');
    return t.replace(/\\(?:left|right|begin\{\w+\*?\}|end\{\w+\*?\}|displaystyle|quad|[,;:! ]|\\)/g, ' ').replace(/\^\{?2\}?(?!\d)/g, ' ao quadrado ').replace(/\^\{?3\}?(?!\d)/g, ' ao cubo ').replace(/\^\s*(?:\{([^{}]*)\}|(\w))/g, (_, a, b) => ` elevado a ${a || b} `)
      .replace(/_\s*(?:\{([^{}]*)\}|(\w))/g, ' $1$2 ').replace(/\\([a-zA-Z]+)/g, (_, n) => ' ' + (GREGAS[n] || '') + ' ').replace(/=/g, ' igual a ').replace(/\+/g, ' mais ').replace(/(?<=[\w)\s])-/g, ' menos ').replace(/</g, ' menor que ').replace(/>/g, ' maior que ').replace(/[{}&\\]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  /* Deixa números e símbolos do jeito que se fala no Brasil. */
  function falavel(t) {
    if (!vozPt()) return leve(t);
    return t
      .replace(/https?:\/\/(?:www\.)?([^\s/)]+)[^\s)]*/g, 'link de $1')
      .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D\u20E3]/gu, m => /[©®™]/.test(m) ? m : '')
      .replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (m, d, a, y) => a >= 1 && a <= 12 && d >= 1 && d <= 31 ? `${+d === 1 ? 'primeiro' : +d} de ${MESES[a - 1]} de ${y}` : m)
      .replace(/\b([01]?\d|2[0-3])(?::|h)([0-5]\d)(?:min)?\b(?!:)/g, (_, h, m) => +m ? `${+h} e ${+m}` : `${+h} ${+h === 1 ? 'hora' : 'horas'}`).replace(/\b([01]?\d|2[0-3])h\b/g, (_, h) => `${+h} ${+h === 1 ? 'hora' : 'horas'}`)
      .replace(/R\$\s?(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?)(?:\s(mil|milhão|milhões|bilhão|bilhões)(?![\p{L}]))?/gu, (m, v, e) => e === 'mil' ? `${v} mil reais` : moeda('real', 'reais', 'centavo', 'centavos')(m, v, e))
      .replace(/(?:US\$|U\$|\$)\s?(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?)(?:\s(mil|milhão|milhões|bilhão|bilhões)(?![\p{L}]))?/gu, (m, v, e) => e === 'mil' ? `${v} mil dólares` : moeda('dólar', 'dólares', 'centavo', 'centavos')(m, v, e))
      .replace(/€\s?(\d[\d.,]*\d|\d)/g, '$1 euros')
      .replace(/(?<![\w.,-])\d{1,3}(?:\.\d{3})+(?![\d.])/g, inteiro).replace(/(?<![\w.,-])(\d+)\.(\d+)(?![\w.]*\d|\.\d)/g, '$1,$2')
      .replace(/(\d)\s?%/g, '$1 por cento').replace(/(\d)\s?°\s?C\b/g, '$1 graus Celsius').replace(/(\d)\s?°\s?F\b/g, '$1 graus Fahrenheit').replace(/(\d)\s?°/g, '$1 graus').replace(/\bkm\/h\b/g, 'quilômetros por hora')
      .replace(/(\d)\s?(k?m)²/g, (_, d, u) => d + (u === 'km' ? ' quilômetros' : ' metros') + ' quadrados').replace(/²/g, ' ao quadrado').replace(/³/g, ' ao cubo').replace(/\bn[º°]\s?(?=\d)/gi, 'número ')
      .replace(/(\d)\s?[–—]\s?(?=\d)/g, '$1 a ').replace(/(\d)\s?[x×]\s?(?=\d)/g, '$1 por ').replace(/(\d)\s\*\s(?=\d)/g, '$1 vezes ').replace(/(\d)\s?\+\s?(?=\d)/g, '$1 mais ').replace(/(\d)\s-\s(?=\d)/g, '$1 menos ').replace(/(\d)\s?÷\s?(?=\d)/g, '$1 dividido por ')
      .replace(/\s=\s/g, ' igual a ').replace(/\s?≈\s?/g, ' aproximadamente ').replace(/\s?≠\s?/g, ' diferente de ').replace(/\s?(?:≤|<=)\s?/g, ' menor ou igual a ').replace(/\s?(?:≥|>=)\s?/g, ' maior ou igual a ').replace(/\s<\s/g, ' menor que ').replace(/\s>\s/g, ' maior que ').replace(/±/g, ' mais ou menos ')
      .replace(/\s?(?:→|⇒|->|=>)\s?/g, ', ').replace(/[←↑↓•·●■▪◦✓✔✗✘]/g, ' ').replace(/\s&\s/g, ' e ').replace(/\be\/ou\b/g, 'e ou').replace(/\s[–—]\s?/g, ', ').replace(/[*_~`#|\\^]+/g, ' ')
      .replace(/[ \t]+/g, ' ').replace(/ ([.,;:!?])/g, '$1').replace(/,\s*,/g, ',').trim();
  }
  const ESCAPES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
  const desescapar = s => s.replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, m => ESCAPES[m]);
  function paraTexto(md, { modo = 'voz' } = {}) {
    const voz = modo !== 'copia', ponto = s => !voz || !s || /[.!?:;…,]["')\]]?$/.test(s) ? s : s + '.', fala = s => voz ? falavel(s) : s.replace(/[ \t]+\n/g, '\n').trim();
    const linha = ts => (ts || []).map(t => {
      switch (t.type) {
        case 'br': return voz ? '. ' : '\n';
        case 'formula': return voz ? ' ' + falarTex(t.tex) + ' ' : t.raw;
        case 'fonte': return voz ? '' : ` (${t.nome})`;
        case 'image': return t.text ? (voz ? T('imagem: ') : '') + t.text : '';
        case 'link': if (voz && /^\[?\d+\]?$/.test(String(t.text || '').trim())) return '';   // marca de fonte, tipo [1](url)
          return !voz && t.href && t.text !== t.href && LINK_OK.test(t.href) ? `${linha(t.tokens)} (${t.href})` : linha(t.tokens);
        case 'html': return /^<br/i.test(t.raw) ? ' ' : '';
        case 'notaRef': return voz || !t.id ? '' : `[${t.id}]`;
        case 'checkbox': return voz ? '' : t.checked ? '[x] ' : '[ ] ';
        case 'codespan': case 'escape': return desescapar(t.text);
        default: return t.tokens ? linha(t.tokens) : desescapar(t.text || '');
      }
    }).join('');
    const tabela = t => {
      const cab = t.header.map(c => fala(linha(c.tokens))), ls = t.rows.map(r => r.map(c => fala(linha(c.tokens))));
      if (!voz) return [cab, ...ls].map(l => l.join('\t')).join('\n');
      if (ls.length <= 4 && cab.length <= 4) return ls.map(l => ponto(l.map((c, i) => cab[i] && c ? `${cab[i]}: ${c}` : c).filter(Boolean).join(', '))).join('\n');
      return T`Tabela na tela com ${cab.length} colunas, ${cab.filter(Boolean).join(', ')}, e ${ls.length} ${ls.length === 1 ? T('linha') : T('linhas')}.`;
    };
    const blocos = (ts, nivel = 0) => (ts || []).map(t => {
      switch (t.type) {
        case 'space': case 'hr': case 'def': return '';
        case 'code': return voz ? '' : t.text;
        case 'html': return domar(t.raw, EM_BLOCO).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
        case 'formulaBloco': return voz ? ponto(falarTex(t.tex)) : t.raw.trim();
        case 'nota': return voz ? '' : `[${t.id}] ${fala(linha(t.tokens))}`;
        case 'table': return tabela(t);
        case 'blockquote': return blocos(t.tokens, nivel);
        case 'list': return t.items.map((it, i) => { const d = blocos(it.tokens, nivel + 1); return voz ? (t.ordered ? `${(+t.start || 1) + i}: ` : '') + ponto(d) : '  '.repeat(nivel) + (t.ordered ? `${(+t.start || 1) + i}. ` : '- ') + d; }).join('\n');
        case 'checkbox': return voz ? '' : t.checked ? '[x] ' : '[ ] ';
        default: return ponto(fala(t.tokens ? linha(t.tokens) : desescapar(t.text || '')));
      }
    }).filter(Boolean).join(nivel ? '\n' : voz ? '\n' : '\n\n').replace(/^(\[[x ]\]) \n/, '$1 ');
    return blocos(analisar(normal(md))).trim();
  }

  CA.markdown = { renderizar, fluxo, paraTexto, linguagem, _provisorio: provisorio };
})(window.CA);
