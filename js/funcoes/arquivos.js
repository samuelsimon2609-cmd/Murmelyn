/* Murmelyn: arquivos e imagens.

   CA.anexos
     adicionar(arquivos, origem)     lê e põe na bandeja do campo (o mesmo que o evento 'arquivos:entrada')
     await ler(arquivo, {aoAndar({valor, texto}), sinal}) -> parte pronta. Lança CA.anexos.Recado com o motivo em português
     await prepararImagem(blob, {max, nome}) -> parte de imagem já virada, reduzida e sem localização
     ver(parte, {lista, extras})     visor: imagem com zoom ou documento com o texto lido
     le(parte, provId, modelo)       '' se o modelo lê a parte, ou o motivo
     problemas()                     o que está na bandeja e o modelo atual não lê
     candidatos(partes)              modelos conectados que leem tudo
     transcrever(parte, {aoAndar})   passa áudio para texto com os serviços de CA.voz.ouvintes
     LIMITES, Recado, extrair: {pdf(bytes), zip(bytes), documento(bytes, nome), decodificar(bytes), inflar(bytes, cru)}
   CA.estudioImagens
     abrir({texto, referencia})      abre a tela Imagens com o formulário preenchido
     modelos() -> [{provId, modelo, info, demo}]   aceitaReferencia(provId, modelo)
     gerar({texto, estilo, provId, modelo, proporcao, qtd, referencias}) -> [Promise<item|null>]
     itens() ; obter(id) -> item com os dados ; apagar(id) -> desfazer
   item na loja 'imagens' = {id, criado, texto, estilo, provId, modelo, modeloNome, proporcao, mime, dados, mini, largura, altura, custo|null, ms, origem|null}
   Campos a mais na parte: paginas, qualidade ('bom'|'parcial'|'ruim'|'vazio'), cortado, colado, lendo (só enquanto lê).

   Tudo é lido dentro da página. Nada sai do aparelho antes de a pessoa enviar, fora a transcrição de áudio que ela pedir. */
'use strict';
(function (CA) {
  const U = CA.util, { el } = U, bus = CA.bus;
  const MB = 1048576;
  const LIMITES = { itens: 20, imagem: 60 * MB, lado: 2048, pdf: 30 * MB, pdfTexto: 150 * MB, documento: 80 * MB, texto: 12 * MB, audio: 20 * MB, audioTranscrito: 200 * MB, zip: 300 * MB, letras: 800000 };

  /* Erro com texto pronto para a pessoa */
  class Recado extends Error { constructor(texto, codigo = '') { super(texto); this.name = 'Recado'; this.codigo = codigo; } }
  const cancelou = sinal => { if (sinal && sinal.aborted) throw new Recado(T('Cancelado.'), 'cancelado'); };
  /* Devolve a vez para a tela de tempos em tempos: arquivo grande não pode travar a página */
  function folego() { let t = performance.now(); return () => { if (performance.now() - t < 14) return null; return new Promise(r => setTimeout(() => { t = performance.now(); r(); }, 0)); }; }

  /* ================= bytes ================= */
  const latin = (b, i = 0, f = b.length) => { let s = ''; for (; i < f; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, Math.min(f, i + 8192))); return s; };
  function emendar(ps, n = ps.reduce((a, p) => a + p.length, 0)) { if (ps.length === 1) return ps[0]; const r = new Uint8Array(n); let o = 0; for (const p of ps) { r.set(p, o); o += p.length; } return r; }
  const deBase64 = s => { const t = atob(s), r = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) r[i] = t.charCodeAt(i); return r; };
  const bytesDe = async f => new Uint8Array(f.arrayBuffer ? await f.arrayBuffer() : await U.lerArquivo(f, 'ArrayBuffer'));

  /* Descompactar: o navegador faz. Quando ele não sabe ou reclama de sobra no fim (comum em PDF), entra o nosso, que aproveita o que der. */
  const GRANDE_DEMAIS = T('Este arquivo descompactado fica grande demais para abrir aqui.');
  async function inflar(b, cru = false, teto = 400 * MB) {
    if (typeof DecompressionStream === 'function') {
      try {
        const ds = new DecompressionStream(cru ? 'deflate-raw' : 'deflate'), w = ds.writable.getWriter(), r = ds.readable.getReader(), ps = []; let n = 0;
        w.write(b).catch(() => {}); w.close().catch(() => {});
        for (;;) { const { done, value } = await r.read(); if (done) break; ps.push(value); n += value.length; if (n > teto) { r.cancel().catch(() => {}); throw new Recado(GRANDE_DEMAIS); } }
        return ps.length ? emendar(ps, n) : new Uint8Array(0);
      } catch (e) { if (e instanceof Recado) throw e; }
    }
    return inflarJs(b, cru, teto);
  }
  const L_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], L_MAIS = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const D_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], D_MAIS = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  function inflarJs(b, cru, teto) {
    let p = cru ? 0 : 2, bits = 0, nb = 0, n = 0, out = new Uint8Array(Math.max(4096, b.length * 4));
    const cabe = k => { if (n + k > teto) throw new Recado(GRANDE_DEMAIS); if (n + k > out.length) { const m = new Uint8Array(Math.max(out.length * 2, n + k)); m.set(out.subarray(0, n)); out = m; } };
    const ler = k => { while (nb < k) { if (p >= b.length) throw new Error('fim'); bits |= b[p++] << nb; nb += 8; } const v = bits & ((1 << k) - 1); bits >>>= k; nb -= k; return v; };
    const arvore = l => { const conta = new Uint16Array(16), pos = new Uint16Array(17), simb = new Uint16Array(l.length); for (let i = 0; i < l.length; i++) conta[l[i]]++; conta[0] = 0; for (let i = 1; i < 16; i++) pos[i + 1] = pos[i] + conta[i]; for (let i = 0; i < l.length; i++) if (l[i]) simb[pos[l[i]]++] = i; return { conta, simb }; };
    const codigo = h => { let c = 0, pri = 0, idx = 0; for (let k = 1; k < 16; k++) { c |= ler(1); const q = h.conta[k]; if (c - q < pri) return h.simb[idx + c - pri]; idx += q; pri = (pri + q) << 1; c <<= 1; } throw new Error('código'); };
    let fixas = null;
    try {
      for (let ultimo = 0; !ultimo;) {
        ultimo = ler(1); const tipo = ler(2); let hl, hd;
        if (tipo === 0) { bits = nb = 0; const k = b[p] | b[p + 1] << 8; p += 4; if (p > b.length) break; const q = Math.min(k, b.length - p); cabe(q); out.set(b.subarray(p, p + q), n); n += q; p += q; if (q < k) break; continue; }
        if (tipo === 3) throw new Error('bloco');
        if (tipo === 1) { if (!fixas) { const l = new Uint8Array(288); l.fill(8, 0, 144); l.fill(9, 144, 256); l.fill(7, 256, 280); l.fill(8, 280); fixas = [arvore(l), arvore(new Uint8Array(30).fill(5))]; } [hl, hd] = fixas; } else {
          const a = ler(5) + 257, d = ler(5) + 1, c = ler(4) + 4, cl = new Uint8Array(19), l = new Uint8Array(a + d); for (let i = 0; i < c; i++) cl[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][i]] = ler(3);
          const h = arvore(cl); for (let i = 0; i < a + d;) { const s = codigo(h); if (s < 16) l[i++] = s; else { const v = s === 16 ? l[i - 1] : 0; let k = s === 16 ? 3 + ler(2) : s === 17 ? 3 + ler(3) : 11 + ler(7); while (k-- && i < a + d) l[i++] = v; } }
          hl = arvore(l.subarray(0, a)); hd = arvore(l.subarray(a));
        }
        for (;;) {
          const s = codigo(hl); if (s === 256) break; if (s < 256) { cabe(1); out[n++] = s; continue; }
          const k = L_BASE[s - 257] + ler(L_MAIS[s - 257]), ds = codigo(hd), dist = D_BASE[ds] + ler(D_MAIS[ds]); if (dist > n) throw new Error('distância');
          cabe(k); for (let i = 0; i < k; i++, n++) out[n] = out[n - dist];
        }
      }
    } catch (e) { if (e instanceof Recado || !n) throw e instanceof Recado ? e : new Recado(T('Uma parte deste arquivo está estragada e não abre.')); }
    return out.subarray(0, n);
  }

  /* ================= PDF: só o texto =================
     Leitor compacto: tabela de objetos (ou varredura, se ela estiver quebrada), filtros comuns, fontes com ToUnicode e posição das letras
     para refazer linhas e colunas. Não desenha nada e não abre PDF com senha. */
  const BRANCO = c => c === 32 || c === 10 || c === 13 || c === 9 || c === 12 || c === 0;
  const CORTE = c => c === 40 || c === 41 || c === 60 || c === 62 || c === 91 || c === 93 || c === 123 || c === 125 || c === 47 || c === 37;
  const FIM = { k: '' };                       // {k}: palavra solta. {r}: referência. {s}: texto. Nome é string com barra: '/Font'
  const hexa = c => c >= 48 && c <= 57 ? c - 48 : c >= 65 && c <= 70 ? c - 55 : c >= 97 && c <= 102 ? c - 87 : -1;
  function lexico(b, p = 0) {
    const fim = b.length, L = { get p() { return p; }, set p(v) { p = v; }, pular, ler };
    function pular() { for (; p < fim;) { const c = b[p]; if (BRANCO(c)) p++; else if (c === 37) { while (p < fim && b[p] !== 10 && b[p] !== 13) p++; } else break; } }
    function lista(fecha) { const a = []; for (;;) { const v = ler(); if (v === FIM || (v && v.k === fecha)) return a; if (v && v.k === 'R' && a.length > 1) { const g = a.pop(); a.push({ r: a.pop(), g }); } else a.push(v); } }
    function texto() {
      const s = []; let n = 1; p++;
      for (; p < fim; p++) {
        let c = b[p];
        if (c === 92) {
          c = b[++p]; const i = 'nrtbf'.indexOf(String.fromCharCode(c));
          if (i >= 0) s.push([10, 13, 9, 8, 12][i]); else if (c >= 48 && c <= 55) { let v = c - 48; for (let k = 0; k < 2 && b[p + 1] >= 48 && b[p + 1] <= 55; k++) v = v * 8 + b[++p] - 48; s.push(v & 255); } else if (c === 13) { if (b[p + 1] === 10) p++; } else if (c !== 10) s.push(c);
          continue;
        }
        if (c === 40) n++; else if (c === 41 && !--n) { p++; break; }
        s.push(c);
      }
      return { s: latin(Uint8Array.from(s)) };
    }
    function ler() {
      pular(); if (p >= fim) return FIM; const c = b[p]; let i = p;
      if ((c >= 48 && c <= 57) || c === 45 || c === 46 || c === 43) {      // número na mão: é o que mais aparece numa página
        let neg = false, v = 0, casa = 0, x;
        while (p < fim && (b[p] === 45 || b[p] === 43)) { if (b[p] === 45) neg = true; p++; }
        for (; p < fim; p++) { x = b[p]; if (x >= 48 && x <= 57) { if (casa) { v += (x - 48) * casa; casa /= 10; } else v = v * 10 + x - 48; } else if (x === 46 && !casa) casa = .1; else break; }
        if (p >= fim || BRANCO(b[p]) || CORTE(b[p])) return neg ? -v : v;
        if (b[p] === 45) { while (p < fim && !BRANCO(b[p]) && !CORTE(b[p])) p++; return neg ? -v : v; }      // "12-34", erro comum de alguns programas
        p = i;
      }
      if (c === 47) { i = ++p; while (p < fim && !BRANCO(b[p]) && !CORTE(b[p])) p++; const n = latin(b, i, p); return '/' + (n.includes('#') ? n.replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))) : n); }
      if (c === 40) return texto();
      if (c === 60) {
        if (b[p + 1] === 60) { p += 2; const a = lista('>>'), d = Object.create(null); for (i = 0; i + 1 < a.length; i += 2) if (typeof a[i] === 'string') d[a[i].slice(1)] = a[i + 1]; return d; }
        const s = []; let alto = -1; for (p++; p < fim && b[p] !== 62; p++) { const h = hexa(b[p]); if (h < 0) continue; if (alto < 0) alto = h; else { s.push(alto * 16 + h); alto = -1; } } if (alto >= 0) s.push(alto * 16); p++; return { s: latin(Uint8Array.from(s)) };
      }
      if (c === 91) { p++; return lista(']'); }
      if (c === 62 && b[p + 1] === 62) { p += 2; return { k: '>>' }; }
      if (CORTE(c)) { p++; return { k: String.fromCharCode(c) }; }
      while (p < fim && !BRANCO(b[p]) && !CORTE(b[p])) p++; const t = latin(b, i, p);
      return t === 'true' ? true : t === 'false' ? false : t === 'null' ? null : { k: t };
    }
    return L;
  }
  const tem = (b, i, t) => { for (let k = 0; k < t.length; k++) if (b[i + k] !== t.charCodeAt(k)) return false; return true; };
  function achar(b, t, i = 0, fim = b.length) { const c = t.charCodeAt(0); for (; i <= fim - t.length; i++) { i = b.indexOf(c, i); if (i < 0) return -1; if (tem(b, i, t)) return i; } return -1; }
  const ehDic = o => !!o && typeof o === 'object' && !Array.isArray(o) && o.s === undefined && o.r === undefined && !o.fluxo;
  const utf16 = s => { let t = ''; for (let i = 0; i + 1 < s.length; i += 2) t += String.fromCharCode(s.charCodeAt(i) << 8 | s.charCodeAt(i + 1)); return t; };
  const textoPdf = v => !v || v.s === undefined ? typeof v === 'string' ? v.slice(1) : '' : v.s.startsWith('\xfe\xff') ? utf16(v.s.slice(2)) : v.s.startsWith('\xef\xbb\xbf') ? new TextDecoder().decode(Uint8Array.from(v.s.slice(3), c => c.charCodeAt(0))) : new TextDecoder('windows-1252').decode(Uint8Array.from(v.s, c => c.charCodeAt(0)));

  /* ----- nomes de letras das fontes antigas ----- */
  const LETRAS = (() => {
    const m = Object.create(null), por = (de, nomes) => nomes.split(' ').forEach((n, i) => { m[n] = String.fromCodePoint(de + i); });
    por(32, 'space exclam quotedbl numbersign dollar percent ampersand quotesingle parenleft parenright asterisk plus comma hyphen period slash zero one two three four five six seven eight nine colon semicolon less equal greater question at');
    por(91, 'bracketleft backslash bracketright asciicircum underscore grave'); por(123, 'braceleft bar braceright asciitilde');
    por(0xA1, 'exclamdown cent sterling currency yen brokenbar section dieresis copyright ordfeminine guillemotleft logicalnot sfthyphen registered macron degree plusminus twosuperior threesuperior acute mu paragraph periodcentered cedilla onesuperior ordmasculine guillemotright onequarter onehalf threequarters questiondown');
    por(0x3B1, 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu1 nu xi omicron pi rho sigma1 sigma tau upsilon phi chi psi omega');
    Object.assign(m, { AE: 'Æ', ae: 'æ', OE: 'Œ', oe: 'œ', Oslash: 'Ø', oslash: 'ø', germandbls: 'ß', dotlessi: 'ı', Eth: 'Ð', eth: 'ð', Thorn: 'Þ', thorn: 'þ', Lslash: 'Ł', lslash: 'ł', multiply: '×', divide: '÷', fraction: '⁄', minus: '−',
      fi: 'fi', fl: 'fl', ff: 'ff', ffi: 'ffi', ffl: 'ffl', bullet: '•', endash: '–', emdash: '—', quoteleft: '‘', quoteright: '’', quotesinglbase: '‚', quotedblleft: '“', quotedblright: '”', quotedblbase: '„', ellipsis: '…', dagger: '†', daggerdbl: '‡', perthousand: '‰', guilsinglleft: '‹', guilsinglright: '›', trademark: '™', Euro: '€', euro: '€', florin: 'ƒ',
      nbspace: ' ', nonbreakingspace: ' ', lessequal: '≤', greaterequal: '≥', notequal: '≠', infinity: '∞', summation: '∑', product: '∏', integral: '∫', radical: '√', partialdiff: '∂', approxequal: '≈', arrowright: '→', arrowleft: '←', Omega: 'Ω', Delta: 'Δ', Sigma: 'Σ', Pi: 'Π', circumflex: 'ˆ', tilde: '˜', caron: 'ˇ', ring: '˚', dotaccent: '˙', breve: '˘', ogonek: '˛', hungarumlaut: '˝' });
    return m;
  })();
  const ACENTOS = { grave: '\u0300', acute: '\u0301', circumflex: '\u0302', tilde: '\u0303', macron: '\u0304', breve: '\u0306', dotaccent: '\u0307', dieresis: '\u0308', ring: '\u030a', hungarumlaut: '\u030b', caron: '\u030c', cedilla: '\u0327', ogonek: '\u0328' };
  function letraDe(nome) {
    let m; if (!nome || nome === '.notdef') return ''; if (LETRAS[nome]) return LETRAS[nome]; if (nome.length === 1) return nome;
    if ((m = /^([A-Za-z])(grave|acute|circumflex|tilde|macron|breve|dotaccent|dieresis|ring|hungarumlaut|caron|cedilla|ogonek)$/.exec(nome))) return (m[1] + ACENTOS[m[2]]).normalize('NFC');
    if ((m = /^uni((?:[0-9A-F]{4})+)/i.exec(nome))) return m[1].match(/.{4}/g).map(h => String.fromCharCode(parseInt(h, 16))).join('');
    if ((m = /^u([0-9A-F]{4,6})$/i.exec(nome))) { const c = parseInt(m[1], 16); return c <= 0x10ffff ? String.fromCodePoint(c) : ''; }
    if (/^[A-Za-z]+[._]/.test(nome)) return nome.replace(/\..*$/, '').split('_').map(letraDe).join('');
    return '';
  }
  const PADRAO_ALTO = { 0x27: '’', 0x60: '‘', 0xa1: '¡', 0xa2: '¢', 0xa3: '£', 0xa4: '⁄', 0xa5: '¥', 0xa6: 'ƒ', 0xa7: '§', 0xa9: "'", 0xaa: '“', 0xab: '«', 0xac: '‹', 0xad: '›', 0xae: 'fi', 0xaf: 'fl', 0xb1: '–', 0xb2: '†', 0xb3: '‡', 0xb4: '·', 0xb6: '¶', 0xb7: '•', 0xb8: '‚', 0xb9: '„', 0xba: '”', 0xbb: '»', 0xbc: '…', 0xbd: '‰', 0xbf: '¿', 0xd0: '—', 0xe1: 'Æ', 0xe3: 'ª', 0xe8: 'Ł', 0xe9: 'Ø', 0xea: 'Œ', 0xeb: 'º', 0xf1: 'æ', 0xf5: 'ı', 0xf8: 'ł', 0xf9: 'ø', 0xfa: 'œ', 0xfb: 'ß' };
  function tabelaBase(nome) {
    const b = Uint8Array.from({ length: 256 }, (_, i) => i), d = r => [...new TextDecoder(r).decode(b)].map((c, i) => i < 32 ? '' : c);
    if (nome === '/WinAnsiEncoding') { const t = d('windows-1252'); for (const i of [0x7f, 0x81, 0x8d, 0x8f, 0x90, 0x9d]) t[i] = '•'; t[0xa0] = ' '; t[0xad] = '-'; return t; }
    if (nome === '/MacRomanEncoding') { const t = d('macintosh'); t[0xca] = ' '; return t; }
    return Array.from({ length: 256 }, (_, i) => PADRAO_ALTO[i] || (i >= 32 && i < 127 ? String.fromCharCode(i) : ''));
  }
  const larguraMedia = t => /^[ijl.,:;|!'’ftI ]$/.test(t) ? 278 : /^[mwMW@%]$/.test(t) ? 850 : /^[A-Z]$/.test(t) ? 680 : 540;      // fontes padrão que não dizem a largura
  const num = s => { let v = 0; for (let i = 0; i < s.length; i++) v = v * 256 + s.charCodeAt(i); return v; };

  /* ToUnicode: código da letra -> texto */
  function lerCMap(b) {
    const mapa = new Map(), faixas = [], L = lexico(b); let pilha = [];
    const alvo = v => v && v.s !== undefined ? utf16(v.s.length % 2 ? '\0' + v.s : v.s) : typeof v === 'string' ? letraDe(v.slice(1)) : '';
    for (let v; (v = L.ler()) !== FIM;) {
      if (!v || v.k === undefined || typeof v === 'string') { pilha.push(v); continue; }
      if (v.k === 'endcodespacerange') for (let i = 0; i + 1 < pilha.length; i += 2) { if (pilha[i] && pilha[i].s) faixas.push({ n: pilha[i].s.length, de: num(pilha[i].s), ate: num(pilha[i + 1].s) }); }
      else if (v.k === 'endbfchar') for (let i = 0; i + 1 < pilha.length; i += 2) { if (pilha[i] && pilha[i].s !== undefined) mapa.set(num(pilha[i].s), alvo(pilha[i + 1])); }
      else if (v.k === 'endbfrange') for (let i = 0; i + 2 < pilha.length; i += 3) {
        const [a, z, d] = [pilha[i], pilha[i + 1], pilha[i + 2]]; if (!a || !z || a.s === undefined || z.s === undefined) continue; const de = num(a.s), ate = Math.min(num(z.s), de + 65535);
        if (Array.isArray(d)) d.forEach((x, k) => { if (de + k <= ate) mapa.set(de + k, alvo(x)); }); else { const t = alvo(d), pre = t.slice(0, -1), ult = t.charCodeAt(t.length - 1) || 0; for (let c = de; c <= ate; c++) mapa.set(c, pre + String.fromCharCode(ult + c - de)); }
      }
      pilha = [];
    }
    return { mapa, faixas };
  }
  const mult = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
  const UNIDADE = [1, 0, 0, 1, 0, 0];

  function desfiltrar85(b) {
    const r = []; let g = [];
    const solta = n => { while (g.length < 5) g.push(84); let v = 0; for (const x of g) v = v * 85 + x; r.push(...[v / 16777216 & 255, v / 65536 & 255, v / 256 & 255, v & 255].slice(0, n)); g = []; };
    for (const c of b) { if (c === 126) break; if (BRANCO(c)) continue; if (c === 122 && !g.length) { r.push(0, 0, 0, 0); continue; } if (c < 33 || c > 117) continue; g.push(c - 33); if (g.length === 5) solta(4); }
    if (g.length > 1) solta(g.length - 1); return Uint8Array.from(r);
  }
  function desfiltrarLZW(b, cedo) {
    const out = []; let bits = 0, nb = 0, p = 0, tam = 9, dic = [], ant = null; const zerar = () => { dic = Array.from({ length: 258 }, (_, i) => i < 256 ? [i] : []); tam = 9; ant = null; }; zerar();
    for (;;) {
      while (nb < tam) { if (p >= b.length) return Uint8Array.from(out); bits = (bits << 8 | b[p++]) & 0xffffff; nb += 8; } const c = bits >> (nb - tam) & ((1 << tam) - 1); nb -= tam;
      if (c === 256) { zerar(); continue; } if (c === 257) return Uint8Array.from(out);
      const s = dic[c] || (ant && [...ant, ant[0]]); if (!s) return Uint8Array.from(out); for (const x of s) out.push(x);
      if (ant && dic.length < 4096) dic.push([...ant, s[0]]); ant = s; const t = dic.length + cedo; tam = t >= 2048 ? 12 : t >= 1024 ? 11 : t >= 512 ? 10 : 9;
    }
  }
  function despredizer(b, q) {
    const pr = q.Predictor || 1; if (pr < 2) return b; const bpp = Math.max(1, (q.Colors || 1) * (q.BitsPerComponent || 8) >> 3), lin = Math.ceil((q.Columns || 1) * (q.Colors || 1) * (q.BitsPerComponent || 8) / 8);
    if (pr === 2) { const r = b.slice(); for (let i = 0; i < r.length; i++) if (i % lin >= bpp) r[i] += r[i - bpp]; return r; }
    const n = Math.ceil(b.length / (lin + 1)), r = new Uint8Array(n * lin);
    for (let y = 0; y < n; y++) {
      const f = b[y * (lin + 1)], de = y * (lin + 1) + 1, o = y * lin;
      for (let x = 0; x < lin && de + x < b.length; x++) {
        const a = x >= bpp ? r[o + x - bpp] : 0, c = y ? r[o + x - lin] : 0, d = x >= bpp && y ? r[o + x - lin - bpp] : 0; let v = b[de + x];
        if (f === 1) v += a; else if (f === 2) v += c; else if (f === 3) v += (a + c) >> 1; else if (f === 4) { const q0 = a + c - d, pa = Math.abs(q0 - a), pb = Math.abs(q0 - c), pc = Math.abs(q0 - d); v += pa <= pb && pa <= pc ? a : pb <= pc ? c : d; }
        r[o + x] = v;
      }
    }
    return r;
  }

  async function abrirPdf(b) {
    const cab = achar(b, '%PDF-', 0, Math.min(b.length, 2048)); if (cab < 0) throw new Recado(T('Este arquivo diz que é PDF, mas não é. Confira se o download terminou.')); if (cab) b = b.subarray(cab);
    let onde = new Map(), guarda = new Map(), trailer = null, varreu = false; const fluxos = new Map();
    async function noLugar(pos, espera) {
      const L = lexico(b, pos), n = L.ler(), g = L.ler(), k = L.ler(); if (typeof n !== 'number' || typeof g !== 'number' || !k || k.k !== 'obj' || (espera != null && n !== espera)) throw new Error('lugar');
      const v = L.ler(); if (!ehDic(v)) return v; L.pular(); if (!tem(b, L.p, 'stream')) return v;
      let i = L.p + 6; if (b[i] === 13) i++; if (b[i] === 10) i++;
      let t = v.Length; if (t && t.r !== undefined) { try { t = await obj(t); } catch (e) { t = -1; } }
      let f = i + t; if (!(t >= 0) || f > b.length) f = -1; else { let q = f; while (q < f + 4 && BRANCO(b[q])) q++; if (!tem(b, q, 'endstream')) f = -1; }
      if (f < 0) { f = achar(b, 'endstream', i); if (f < 0) f = b.length; if (b[f - 1] === 10) f--; if (b[f - 1] === 13) f--; }
      return { fluxo: true, d: v, b: b.subarray(i, f) };
    }
    async function obj(o, fundo = 0) {
      if (!o || o.r === undefined) return o; if (fundo > 20) return null;
      if (guarda.has(o.r)) return guarda.get(o.r); const x = onde.get(o.r); if (!x) return null; let v = null;
      try { v = x.em !== undefined ? await doPacote(x, o.r) : await noLugar(x.pos, o.r); } catch (e) { if (!varreu) { await varrer(); return obj(o, fundo + 1); } }
      if (v && v.r !== undefined && v.s === undefined) v = await obj(v, fundo + 1);
      guarda.set(o.r, v); return v;
    }
    async function doPacote({ em }, n) {
      let pac = fluxos.get(em);
      if (!pac) { const f = await obj({ r: em }), c = await decodificarFluxo(f), L = lexico(c), idx = new Map(), N = await obj(f.d.N), pri = await obj(f.d.First); for (let i = 0; i < N; i++) { const a = L.ler(), o = L.ler(); if (typeof a === 'number') idx.set(a, pri + o); } fluxos.set(em, pac = { c, idx }); }
      return pac.idx.has(n) ? lexico(pac.c, pac.idx.get(n)).ler() : null;
    }
    /* devolve null quando sobra um filtro de imagem, que não interessa aqui */
    async function decodificarFluxo(f, ate) {
      let c = f.b, fs = await obj(f.d.Filter || f.d.F), ps = await obj(f.d.DecodeParms || f.d.DP); fs = fs == null || ehDic(fs) ? [] : Array.isArray(fs) ? fs : [fs]; ps = Array.isArray(ps) ? ps : [ps];
      for (let i = 0; i < fs.length; i++) {
        const n = await obj(fs[i]), q = Object.assign({}, await obj(ps[i])); for (const k in q) q[k] = await obj(q[k]); if (n === ate) return c;
        if (n === '/FlateDecode' || n === '/Fl') c = despredizer(await inflar(c), q); else if (n === '/LZWDecode' || n === '/LZW') c = despredizer(desfiltrarLZW(c, q.EarlyChange ?? 1), q);
        else if (n === '/ASCII85Decode' || n === '/A85') c = desfiltrar85(c); else if (n === '/ASCIIHexDecode' || n === '/AHx') { const s = lexico(emendar([Uint8Array.of(60), c, Uint8Array.of(62)])).ler().s; c = Uint8Array.from(s, x => x.charCodeAt(0)); }
        else if (n === '/RunLengthDecode' || n === '/RL') { const r = []; for (let k = 0; k < c.length;) { const t = c[k++]; if (t === 128) break; if (t < 128) { for (let j = 0; j <= t; j++) r.push(c[k++]); } else { for (let j = 0; j < 257 - t; j++) r.push(c[k]); k++; } } c = Uint8Array.from(r); }
        else if (n !== '/Crypt') return null;
      }
      return ate ? null : c;
    }
    async function lerTabela() {
      const cauda = latin(b, Math.max(0, b.length - 2048)), m = [...cauda.matchAll(/startxref\s+(\d+)/g)].pop(); if (!m) throw new Error('sem startxref');
      const fila = [+m[1]], vistos = new Set();
      while (fila.length) {
        const pos = fila.shift(); if (!Number.isFinite(pos) || vistos.has(pos) || pos >= b.length) continue; vistos.add(pos); const L = lexico(b, pos), v = L.ler(); let t;
        if (v && v.k === 'xref') {
          for (;;) {
            const a = L.ler(); if (typeof a !== 'number') { if (!a || a.k !== 'trailer') throw new Error('tabela'); break; } const n = L.ler();
            for (let i = 0; i < n; i++) { const o = L.ler(); L.ler(); const k = L.ler(); if (!k || (k.k !== 'n' && k.k !== 'f')) throw new Error('tabela'); if (k.k === 'n' && o && !onde.has(a + i)) onde.set(a + i, { pos: o }); }
          }
          t = L.ler(); if (!ehDic(t)) throw new Error('trailer'); if (typeof t.XRefStm === 'number') fila.unshift(t.XRefStm);
        } else {
          const f = await noLugar(pos), c = await decodificarFluxo(f), W = f.d.W, tam = W[0] + W[1] + W[2]; t = f.d; let p = 0; const n = k => { let r = 0; while (k--) r = r * 256 + (c[p++] || 0); return r; }, ix = t.Index || [0, t.Size];
          for (let k = 0; k + 1 < ix.length; k += 2) for (let i = 0; i < ix[k + 1] && p + tam <= c.length; i++) { const tipo = W[0] ? n(W[0]) : 1, x = n(W[1]); n(W[2]); if (!onde.has(ix[k] + i)) { if (tipo === 1) onde.set(ix[k] + i, { pos: x }); else if (tipo === 2) onde.set(ix[k] + i, { em: x }); } }
        }
        trailer = trailer || t; if (typeof t.Prev === 'number') fila.push(t.Prev);
      }
      if (!trailer || !trailer.Root) throw new Error('sem raiz');
    }
    /* Sem tabela boa: procura "12 0 obj" no arquivo todo. O último de cada número vale. */
    async function varrer() {
      varreu = true; onde = new Map(); guarda = new Map(); fluxos.clear(); let achado = trailer && trailer.Root ? trailer : null;
      const dig = c => c >= 48 && c <= 57;
      for (let i = achar(b, 'obj'); i >= 0; i = achar(b, 'obj', i + 3)) {
        let p = i - 1; if (!BRANCO(b[p])) continue; while (BRANCO(b[p])) p--; if (!dig(b[p])) continue; while (dig(b[p])) p--; if (!BRANCO(b[p])) continue; while (BRANCO(b[p])) p--; if (!dig(b[p])) continue; while (p >= 0 && dig(b[p])) p--; const n = lexico(b, p + 1).ler(); onde.set(n, { pos: p + 1 });
      }
      for (let i = achar(b, 'trailer'); i >= 0; i = achar(b, 'trailer', i + 7)) { const t = lexico(b, i + 7).ler(); if (ehDic(t) && t.Root) achado = t; }
      for (const [n, x] of [...onde]) {
        let v; try { v = await noLugar(x.pos); } catch (e) { continue; } const d = v && v.fluxo ? v.d : v; if (!ehDic(d)) continue;
        if (d.Type === '/ObjStm') { try { await doPacote({ em: n }, -1); for (const k of fluxos.get(n).idx.keys()) if (!onde.has(k)) onde.set(k, { em: n }); } catch (e) { /* pacote estragado */ } }
        if (!achado && d.Type === '/XRef' && d.Root) achado = d; if (!achado && d.Type === '/Catalog') achado = { Root: { r: n } };
      }
      if (!achado) for (const [n, x] of onde) if (x.em !== undefined) { const v = await obj({ r: n }); if (ehDic(v) && v.Type === '/Catalog') achado = { Root: { r: n } }; }
      trailer = achado;
    }
    try { await lerTabela(); } catch (e) { onde = new Map(); trailer = null; await varrer(); }
    if (trailer && trailer.Encrypt) return { cifrado: true };

    async function folhas() {
      const r = [], vistos = new Set();
      async function descer(ref, herda) {
        const no = await obj(ref); if (!ehDic(no) || (ref.r !== undefined && vistos.has(ref.r))) return; vistos.add(ref.r); const h = { Resources: no.Resources || herda.Resources };
        if (no.Kids) { for (const k of await obj(no.Kids) || []) await descer(k, h); } else r.push({ no, recursos: h.Resources });
      }
      const raiz = trailer && await obj(trailer.Root); if (ehDic(raiz)) await descer(raiz.Pages, {}); return r;
    }
    let paginas = await folhas().catch(() => []); if (!paginas.length && !varreu) { await varrer(); if (trailer && trailer.Encrypt) return { cifrado: true }; paginas = await folhas(); }
    if (!paginas.length) throw new Recado(T('Este PDF está estragado e não abriu. Tente baixar ou exportar de novo.'));

    /* ----- fontes ----- */
    const fontes = new Map();
    async function fonte(ref) { const c = ref && ref.r !== undefined ? ref.r : ref; if (!fontes.has(c)) fontes.set(c, montarFonte(ref).catch(() => ({ ler: s => [{ t: '', cod: 0, l: .5 * s.length, ruim: true }] }))); return fontes.get(c); }
    async function montarFonte(ref) {
      const f = await obj(ref) || {}, tu = await obj(f.ToUnicode); let cm = null; if (tu && tu.fluxo) { try { cm = lerCMap(await decodificarFluxo(tu)); if (!cm.mapa.size) cm = null; } catch (e) { cm = null; } }
      const bom = t => t && !/^[\u0000\ufffd]*$/.test(t) && !(t.charCodeAt(0) >= 0xe000 && t.charCodeAt(0) <= 0xf8ff);
      if (f.Subtype === '/Type0') {
        const desc = await obj((await obj(f.DescendantFonts) || [])[0]) || {}, W = await obj(desc.W) || [], dw = await obj(desc.DW) ?? 1000, larg = new Map(), enc = await obj(f.Encoding), nome = typeof enc === 'string' ? enc : '';
        for (let i = 0; i < W.length;) { const a = await obj(W[i]), x = await obj(W[i + 1]); if (Array.isArray(x)) { for (let k = 0; k < x.length; k++) larg.set(a + k, await obj(x[k])); i += 2; } else { const l = await obj(W[i + 2]); for (let k = a; k <= x && k < a + 65536; k++) larg.set(k, l); i += 3; } }
        let faixas = cm && !/^\/Identity/.test(nome) ? cm.faixas : []; if (enc && enc.fluxo) { try { faixas = lerCMap(await decodificarFluxo(enc)).faixas; } catch (e) { /* fica 2 bytes */ } }
        const direto = /UTF16|UCS2/.test(nome), passo = (s, i) => { for (const n of [1, 2, 3, 4]) { const v = num(s.substr(i, n)); if (faixas.some(x => x.n === n && v >= x.de && v <= x.ate)) return n; } return 2; }, temUm = faixas.some(x => x.n !== 2);
        return { ler(s) { const r = []; for (let i = 0; i < s.length;) { const n = temUm ? passo(s, i) : 2, cod = num(s.substr(i, n)); let t = cm && cm.mapa.get(cod); if (!t && direto) t = String.fromCharCode(cod); i += n; r.push({ t: bom(t) ? t : '', cod: n === 1 ? cod : 0, l: (larg.get(cod) ?? dw) / 1000, ruim: !bom(t) }); } return r; } };
      }
      const enc = await obj(f.Encoding), fd = await obj(f.FontDescriptor), base = ehDic(enc) ? enc.BaseEncoding : enc, tab = tabelaBase(base || (f.Subtype === '/TrueType' ? '/WinAnsiEncoding' : ''));
      if (ehDic(enc) && enc.Differences) { let c = 0; for (const x of await obj(enc.Differences)) { const v = await obj(x); if (typeof v === 'number') c = v; else if (typeof v === 'string') tab[c++] = letraDe(v.slice(1)); } }
      const pri = await obj(f.FirstChar) || 0, ws = await obj(f.Widths), larg = ws ? await Promise.all(ws.map(x => obj(x))) : null, falta = fd && await obj(fd.MissingWidth), fm = f.Subtype === '/Type3' && await obj(f.FontMatrix), esc = fm ? Math.abs(await obj(fm[0])) || .001 : .001, fixa = /Courier|Mono/i.test(String(f.BaseFont));
      const cache = []; for (let c = 0; c < 256; c++) { let t = cm && cm.mapa.get(c); if (!bom(t)) t = tab[c] || ''; const l = larg && larg[c - pri] != null ? larg[c - pri] : larg && falta ? falta : fixa ? 600 : larg ? 0 : larguraMedia(t); cache.push({ t: bom(t) ? t : '', cod: c, l: l * esc, ruim: !bom(t) }); }
      return { ler(s) { const r = new Array(s.length); for (let i = 0; i < s.length; i++) r[i] = cache[s.charCodeAt(i) & 255]; return r; } };
    }

    /* ----- página: letras com posição viram linhas ----- */
    async function lerPagina(pg, vez) {
      const linhas = [], fotos = []; let atual = null, ruins = 0, letras = 0;
      function por(t, u0, u1, v, alt, ang) {
        if (!t) return; const u = atual && atual.f[atual.f.length - 1];
        if (atual && atual.ang === ang && Math.abs(v - atual.v) < .45 * Math.max(alt, atual.alt)) {
          if (u.t === t && Math.abs(u0 - u.u0) < .15 * alt) return;       // negrito falso: a mesma letra impressa duas vezes
          atual.f.push({ t, u0, u1, alt }); atual.alt = Math.max(atual.alt, alt); return;
        }
        linhas.push(atual = { v, alt, ang, f: [{ t, u0, u1, alt }] });
      }
      async function rodar(bytes, recursosRef, ctm0, fundo) {
        const recursos = await obj(recursosRef) || {}, fs = await obj(recursos.Font) || {}, xs = await obj(recursos.XObject) || {}, L = lexico(bytes);
        let g = { ctm: ctm0, fonte: null, tam: 1, tc: 0, tw: 0, tz: 1, tl: 0, ts: 0 }, tm = UNIDADE, tlm = UNIDADE, a = []; const pilha = [];
        const andar = (x, y) => { tm = tlm = mult([1, 0, 0, 1, x, y], tlm); };
        function escrever(s) {
          if (!g.fonte || !s || s.s === undefined) return; const ini = mult([1, 0, 0, 1, 0, g.ts], mult(tm, g.ctm)); let t = '', soma = 0;
          for (const x of g.fonte.ler(s.s)) { t += x.t; if (x.ruim) ruins++; letras++; soma += (x.l * g.tam + g.tc + (x.cod === 32 ? g.tw : 0)) * g.tz; }
          tm = mult([1, 0, 0, 1, soma, 0], tm); const fim = mult([1, 0, 0, 1, 0, g.ts], mult(tm, g.ctm)), ang = Math.atan2(ini[1], ini[0]), c = Math.cos(ang), sn = Math.sin(ang), alt = Math.abs(g.tam) * Math.hypot(ini[2], ini[3]) || 1;
          por(t, ini[4] * c + ini[5] * sn, fim[4] * c + fim[5] * sn, -ini[4] * sn + ini[5] * c, alt, Math.round(ang * 50));
        }
        for (let o; (o = L.ler()) !== FIM;) {
          if (!o || o.k === undefined || typeof o === 'string') { a.push(o); if (a.length > 200) a = a.slice(-20); continue; }
          switch (o.k) {
            case 'q': pilha.push({ ...g }); break; case 'Q': if (pilha.length) g = pilha.pop(); break;
            case 'cm': if (a.length >= 6) g.ctm = mult(a.slice(-6), g.ctm); break;
            case 'BT': tm = tlm = UNIDADE; break;
            case 'Tf': g.tam = +a[a.length - 1] || 0; g.fonte = await fonte(fs[String(a[a.length - 2]).slice(1)]); break;
            case 'Td': andar(+a[0] || 0, +a[1] || 0); break; case 'TD': g.tl = -a[1] || 0; andar(+a[0] || 0, +a[1] || 0); break;
            case 'Tm': if (a.length >= 6) tm = tlm = a.slice(-6); break; case 'T*': andar(0, -g.tl); break;
            case 'Tc': g.tc = +a[0] || 0; break; case 'Tw': g.tw = +a[0] || 0; break; case 'Tz': g.tz = (+a[0] || 100) / 100; break; case 'TL': g.tl = +a[0] || 0; break; case 'Ts': g.ts = +a[0] || 0; break;
            case 'Tj': escrever(a[0]); break; case "'": andar(0, -g.tl); escrever(a[0]); break; case '"': g.tw = +a[0] || 0; g.tc = +a[1] || 0; andar(0, -g.tl); escrever(a[2]); break;
            case 'TJ': if (Array.isArray(a[0])) for (const x of a[0]) typeof x === 'number' ? (tm = mult([1, 0, 0, 1, -x / 1000 * g.tam * g.tz, 0], tm)) : escrever(x); break;
            case 'BI': { let i = L.p; for (;;) { i = achar(bytes, 'EI', i); if (i < 0) { L.p = bytes.length; break; } if (BRANCO(bytes[i - 1]) && (i + 2 >= bytes.length || BRANCO(bytes[i + 2]))) { L.p = i + 2; break; } i += 2; } break; }
            case 'Do': {
              const x = await obj(xs[String(a[0]).slice(1)]); if (!x || !x.fluxo) break; const tipo = await obj(x.d.Subtype);
              if (tipo === '/Image') fotos.push({ x, area: Math.abs(g.ctm[0] * g.ctm[3] - g.ctm[1] * g.ctm[2]) }); else if (tipo === '/Form' && fundo < 8) { const c = await decodificarFluxo(x); if (c) await rodar(c, x.d.Resources || recursosRef, mult(await obj(x.d.Matrix) || UNIDADE, g.ctm), fundo + 1); }
            }
          }
          a = []; const e = vez(); if (e) await e;
        }
      }
      let cs = await obj(pg.no.Contents); cs = Array.isArray(cs) ? cs : cs ? [cs] : []; const ps = [];
      for (const c of cs) { const f = await obj(c); if (f && f.fluxo) { try { const d = await decodificarFluxo(f); if (d) ps.push(d, Uint8Array.of(10)); } catch (e) { /* um pedaço estragado não perde a página */ } } }
      if (ps.length) await rodar(emendar(ps), pg.recursos, UNIDADE, 0);
      let t = '', ant = null;
      for (const l of linhas) {
        l.f.sort((x, y) => x.u0 - y.u0); let s = '', fim = null;
        for (const f of l.f) { if (fim != null) { const vao = f.u0 - fim; if (vao > 1.6 * f.alt) s = s.trimEnd() + '\t'; else if (vao > .16 * f.alt && !/\s$/.test(s) && !/^\s/.test(f.t)) s += ' '; } s += f.t; fim = Math.max(fim ?? -Infinity, f.u1); }
        s = s.replace(/\u00ad/g, '').replace(/[\ufb00-\ufb06]/g, c => c.normalize('NFKC')).replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '').replace(/[ \u00a0]+/g, ' ').trim(); if (!s) continue;
        if (ant) { const desce = ant.v - l.v; t += ant.ang !== l.ang || desce < -.5 * l.alt || desce > 1.75 * Math.max(l.alt, ant.alt) ? '\n\n' : '\n'; } t += s; ant = l;
      }
      return { texto: t, ruins, letras, fotos };
    }
    async function campos() {
      const raiz = await obj(trailer.Root), form = await obj(raiz.AcroForm), r = []; if (!ehDic(form)) return r;
      async function descer(ref, pre, fundo) {
        const c = await obj(ref); if (!ehDic(c) || fundo > 12 || r.length > 500) return; const nome = [pre, textoPdf(await obj(c.T))].filter(Boolean).join('.'), v = textoPdf(await obj(c.V)).trim();
        if (v && v !== 'Off') r.push(nome + ': ' + v); for (const k of await obj(c.Kids) || []) { const f = await obj(k); if (ehDic(f) && f.T) await descer(k, nome, fundo + 1); }
      }
      for (const f of await obj(form.Fields) || []) await descer(f, '', 0); return r;
    }
    return { paginas, lerPagina, campos, async foto(pg, vez) { const r = await lerPagina(pg, vez), f = r.fotos.sort((x, y) => y.area - x.area)[0]; return f ? await decodificarFluxo(f.x, '/DCTDecode') : null; } };
  }

  /* bytes de um PDF -> {texto, paginas, semTexto:[nº], qualidade, cifrado, cortado} */
  async function extrairPdf(bytes, { aoAndar, sinal } = {}) {
    const d = await abrirPdf(bytes); if (d.cifrado) return { texto: '', paginas: 0, semTexto: [], qualidade: 'vazio', cifrado: true };
    const vez = folego(), n = d.paginas.length, ps = [], semTexto = []; let letras = 0, ruins = 0, tam = 0, cortado = false;
    for (let i = 0; i < n; i++) {
      cancelou(sinal); aoAndar && aoAndar({ valor: i / n, texto: n > 1 ? T`Página ${i + 1} de ${n}` : T('Lendo') });
      let p; try { p = await d.lerPagina(d.paginas[i], vez); } catch (e) { p = { texto: '', ruins: 0, letras: 0 }; } const e = vez(); if (e) await e;
      letras += p.letras; ruins += p.ruins; if (p.texto.replace(/\s/g, '').length < 12) semTexto.push(i + 1);
      ps.push(n > 1 ? `[Página ${i + 1}]\n${p.texto || T('(sem texto, deve ser uma imagem)')}` : p.texto); tam += p.texto.length; if (tam > LIMITES.letras) { cortado = i < n - 1; break; }
    }
    let texto = tam ? ps.join('\n\n') : ''; try { const f = await d.campos(); if (f.length) texto += '\n\n[Campos preenchidos do formulário]\n' + f.join('\n'); } catch (e) { /* formulário é acessório */ }
    const falha = letras ? ruins / letras : 0, lidas = ps.length;
    const qualidade = falha > .15 ? 'ruim' : !tam || semTexto.length === lidas && tam < 40 * lidas ? 'vazio' : semTexto.length > lidas * .1 || falha > .03 ? 'parcial' : 'bom';
    return { texto: qualidade === 'ruim' || qualidade === 'vazio' ? '' : texto.trim(), paginas: n, semTexto, qualidade, cifrado: false, cortado };
  }
  /* PDF digitalizado costuma ter um JPEG por página: dá para mandar as páginas como foto */
  async function fotosDoPdf(bytes, max = 12) {
    const d = await abrirPdf(bytes), vez = folego(), r = []; if (d.cifrado) return r;
    for (let i = 0; i < d.paginas.length && r.length < max; i++) { try { const f = await d.foto(d.paginas[i], vez); if (f && f[0] === 0xff && f[1] === 0xd8) r.push({ pagina: i + 1, blob: new Blob([f], { type: 'image/jpeg' }) }); } catch (e) { /* página sem foto simples */ } }
    r.total = d.paginas.length; return r;
  }

  /* ================= ZIP e documentos do Office ================= */
  async function abrirZip(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength); let e = b.length - 22; for (const min = Math.max(0, b.length - 65600); e >= min && v.getUint32(e, true) !== 0x06054b50; e--);
    if (e < 0 || b.length < 22) throw new Recado(T('Este arquivo compactado está incompleto ou estragado.'));
    const itens = []; let p = v.getUint32(e + 16, true); const n = v.getUint16(e + 10, true);
    if (p === 0xffffffff) throw new Recado(T('Este ZIP é grande demais para abrir aqui.'));
    for (let i = 0; i < n && p + 46 <= b.length && v.getUint32(p, true) === 0x02014b50; i++) {
      const marcas = v.getUint16(p + 8, true), metodo = v.getUint16(p + 10, true), junto = v.getUint32(p + 20, true), solto = v.getUint32(p + 24, true), a = v.getUint16(p + 28, true), x = v.getUint16(p + 30, true), c = v.getUint16(p + 32, true), pos = v.getUint32(p + 42, true), bn = b.subarray(p + 46, p + 46 + a);
      let nome; try { nome = new TextDecoder('utf-8', { fatal: !(marcas & 2048) }).decode(bn); } catch (x2) { nome = new TextDecoder('windows-1252').decode(bn); }
      p += 46 + a + x + c;
      itens.push({ nome, tamanho: solto, pasta: nome.endsWith('/'), async ler() {
        if (marcas & 1) throw new Recado(T('Este arquivo tem senha. Tire a senha e tente de novo.')); if (v.getUint32(pos, true) !== 0x04034b50) throw new Recado(T('Este arquivo compactado está estragado.'));
        const de = pos + 30 + v.getUint16(pos + 26, true) + v.getUint16(pos + 28, true), d = b.subarray(de, de + junto); if (metodo === 0) return d; if (metodo !== 8) throw new Recado(T('Este arquivo foi compactado de um jeito que não sei abrir.')); return inflar(d, true);
      } });
    }
    return { itens, get: nome => itens.find(i => i.nome === nome), async xml(nome) { const i = itens.find(x => x.nome === nome); return i ? lerXml(await i.ler()) : null; } };
  }
  const lerXml = b => { const d = new DOMParser().parseFromString(new TextDecoder(b[0] === 0xff ? 'utf-16le' : 'utf-8').decode(b), 'application/xml'); if (d.getElementsByTagName('parsererror').length) throw new Recado(T('Este documento está estragado por dentro.')); return d; };
  const todos = (n, nome) => n ? [...n.getElementsByTagNameNS('*', nome)] : [], filho = (n, nome) => n ? [...n.children].find(c => c.localName === nome) : null, filhos = (n, nome) => n ? [...n.children].filter(c => c.localName === nome) : [];
  const atr = (n, nome) => { if (!n) return null; for (const a of n.attributes) if (a.localName === nome) return a.value; return null; };
  const celula = t => t.replace(/\s*\n\s*/g, ' ').replace(/\|/g, '\\|').trim();
  function tabelaMd(linhas) {
    linhas = linhas.filter(l => l.length); if (!linhas.length) return ''; const n = Math.max(...linhas.map(l => l.length)), li = l => '| ' + Array.from({ length: n }, (_, i) => celula(l[i] || '')).join(' | ') + ' |';
    return [li(linhas[0]), '|' + ' --- |'.repeat(n), ...linhas.slice(1).map(li)].join('\n');
  }
  async function relacoes(z, parte) { const i = parte.lastIndexOf('/'), d = await z.xml(parte.slice(0, i + 1) + '_rels/' + parte.slice(i + 1) + '.rels'), m = {}; for (const r of todos(d, 'Relationship')) m[atr(r, 'Id')] = { tipo: String(atr(r, 'Type')).split('/').pop(), alvo: resolverCaminho(parte.slice(0, i + 1), atr(r, 'Target') || '') }; return m; }
  function resolverCaminho(base, alvo) { if (alvo.startsWith('/')) return alvo.slice(1); const p = (base + alvo).split('/'), r = []; for (const x of p) x === '..' ? r.pop() : x !== '.' && r.push(x); return r.join('/'); }

  const romano = n => { let r = ''; for (const [v, s] of [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]) while (n >= v) { r += s; n -= v; } return r; };
  const letraN = n => { let r = ''; for (; n > 0; n = Math.floor((n - 1) / 26)) r = String.fromCharCode(97 + (n - 1) % 26) + r; return r; };
  const NUMEROS = { lowerLetter: letraN, upperLetter: n => letraN(n).toUpperCase(), lowerRoman: romano, upperRoman: n => romano(n).toUpperCase(), decimalZero: n => String(n).padStart(2, '0') };
  async function lerDocx(z) {
    const doc = await z.xml('word/document.xml'); if (!doc) throw new Recado(T('Este arquivo não é um documento do Word de verdade.'));
    const [est, nums, rodape, coment] = await Promise.all(['styles', 'numbering', 'footnotes', 'comments'].map(n => z.xml('word/' + n + '.xml').catch(() => null)));
    const titulos = {}, numEstilo = {}; for (const s of todos(est, 'style')) { const id = atr(s, 'styleId'), nome = String(atr(filho(s, 'name'), 'val') || ''), m = /^heading (\d)/i.exec(nome); if (m) titulos[id] = Math.min(6, +m[1]); else if (/^title$/i.test(nome)) titulos[id] = 1; const np = filho(filho(s, 'pPr'), 'numPr'); if (np) numEstilo[id] = np; }
    /* numeração automática do Word: "3.2" de um contrato não está no texto, tem de ser contada */
    const abst = {}, listas = {}, conta = {}; for (const a of todos(nums, 'abstractNum')) { abst[atr(a, 'abstractNumId')] = Object.fromEntries(filhos(a, 'lvl').map(l => [atr(l, 'ilvl'), { fmt: atr(filho(l, 'numFmt'), 'val'), txt: atr(filho(l, 'lvlText'), 'val') || '', de: +(atr(filho(l, 'start'), 'val') ?? 1) }])); }
    for (const n of todos(nums, 'num')) listas[atr(n, 'numId')] = atr(filho(n, 'abstractNumId'), 'val');
    function marcador(np) {
      const id = atr(filho(np, 'numId'), 'val'), nv = +(atr(filho(np, 'ilvl'), 'val') || 0), ab = abst[listas[id]]; if (!id || id === '0') return ''; const recuo = '  '.repeat(nv), l = ab && ab[nv]; if (!l || l.fmt === 'bullet' || l.fmt === 'none') return recuo + '- ';
      const c = conta[listas[id]] = conta[listas[id]] || []; c[nv] = c[nv] == null ? l.de : c[nv] + 1; c.length = nv + 1;
      return recuo + l.txt.replace(/%(\d)/g, (_, k) => { const f = ab[k - 1] || {}, v = c[k - 1] ?? f.de ?? 1; return (NUMEROS[f.fmt] || String)(v); }) + ' ';
    }
    const PULA = /^(pPr|rPr|del|moveFrom|Fallback|instrText|delText|sectPr|tblPr|posOffset|fldData)$/;
    function corrido(n) {
      let t = ''; for (const c of n.children) {
        const k = c.localName; if (PULA.test(k)) continue;
        if (k === 't') t += c.textContent; else if (k === 'tab') t += '\t'; else if (k === 'br' || k === 'cr') t += '\n'; else if (k === 'noBreakHyphen') t += '-'; else if (k === 'footnoteReference') t += `[nota ${atr(c, 'id')}]`;
        else if (k === 'docPr') { const d = atr(c, 'descr'); if (d) t += `[imagem: ${d}]`; } else if (k === 'txbxContent') t += '\n' + blocos(c) + '\n'; else t += corrido(c);
      } return t;
    }
    function paragrafo(p) {
      const pr = filho(p, 'pPr'), es = atr(filho(pr, 'pStyle'), 'val'), t = corrido(p).trim(); if (!t) return ''; const np = filho(pr, 'numPr') || numEstilo[es], h = titulos[es] || (/^(?:heading|t[íi]?tulo)\s?(\d)$/i.exec(es || '') || [])[1];
      const m = np ? marcador(np) : ''; return h ? '#'.repeat(h) + ' ' + m.trim().replace(/^-$/, '') + (m.trim() && m.trim() !== '-' ? ' ' : '') + t : m + t;
    }
    function blocos(n) {
      const r = []; let lista = false; const por = (t, ehLista) => { if (!t) return; r.push(r.length ? (ehLista && lista ? '\n' : '\n\n') : '', t); lista = ehLista; };
      for (const c of n.children) { const k = c.localName; if (k === 'p') { const t = paragrafo(c); por(t, /^\s*(- |\S{1,8}[.)] )/.test(t) && !!(filho(filho(c, 'pPr'), 'numPr') || numEstilo[atr(filho(filho(c, 'pPr'), 'pStyle'), 'val')])); } else if (k === 'tbl') por(tabelaMd(filhos(c, 'tr').map(tr => filhos(tr, 'tc').map(blocos))), false); else if (k === 'sdt') por(blocos(filho(c, 'sdtContent') || c), false); else if (/^(ins|customXml|smartTag)$/.test(k)) por(blocos(c), false); }
      return r.join('');
    }
    let t = blocos(filho(doc.documentElement, 'body') || doc.documentElement);
    const notas = todos(rodape, 'footnote').filter(n => !atr(n, 'type')).map(n => `[nota ${atr(n, 'id')}] ${corrido(n).trim()}`); if (notas.length) t += '\n\n## Notas\n' + notas.join('\n');
    const cs = todos(coment, 'comment').map(n => `- ${atr(n, 'author') || T('Alguém')}: ${corrido(n).trim()}`); if (cs.length) t += T('\n\n## Comentários\n') + cs.join('\n');
    return { texto: t };
  }
  const DATAS = new Set([14, 15, 16, 17, 22, 27, 30, 36, 45, 46, 47, 50, 57]), HORAS = new Set([18, 19, 20, 21]), dois = n => String(n).padStart(2, '0');
  function dataExcel(v, so, de1904) {
    const s = Math.round((v + (de1904 ? 1462 : 0)) * 86400), d = new Date(Date.UTC(1899, 11, 30) + s * 1000), h = `${dois(d.getUTCHours())}:${dois(d.getUTCMinutes())}` + (d.getUTCSeconds() ? ':' + dois(d.getUTCSeconds()) : ''); if (so === 'hora' || v < 1) return h;
    return `${dois(d.getUTCDate())}/${dois(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}` + (s % 86400 ? ' ' + h : '');
  }
  async function lerXlsx(z, aoAndar) {
    const wb = await z.xml('xl/workbook.xml'); if (!wb) throw new Recado(T('Este arquivo não é uma planilha do Excel de verdade.'));
    const [rels, ss, est] = [await relacoes(z, 'xl/workbook.xml'), await z.xml('xl/sharedStrings.xml'), await z.xml('xl/styles.xml').catch(() => null)], de1904 = /^(1|true)$/.test(atr(todos(wb, 'workbookPr')[0], 'date1904') || '');
    const rico = n => todos(n, 't').filter(t => !t.parentNode || t.parentNode.localName !== 'rPh').map(t => t.textContent).join(''), textos = todos(ss, 'si').map(rico), fmt = {};
    for (const f of todos(est, 'numFmt')) { const c = String(atr(f, 'formatCode')).replace(/"[^"]*"|\\.|\[[^\]h-s]*\]/gi, ''); fmt[atr(f, 'numFmtId')] = /[dy]|mmm/i.test(c) ? 'data' : /[hs]/i.test(c) ? 'hora' : ''; }
    const xf = filhos(todos(est, 'cellXfs')[0], 'xf').map(x => { const i = +atr(x, 'numFmtId'); return DATAS.has(i) ? 'data' : HORAS.has(i) ? 'hora' : fmt[i] || ''; });
    const r = [], abas = todos(wb, 'sheet'); let tam = 0, cortado = false;
    for (const [k, s] of abas.entries()) {
      const nome = atr(s, 'name') || T('Planilha ') + (k + 1), rel = rels[atr(s, 'id')]; aoAndar && aoAndar({ valor: k / abas.length, texto: T('Lendo ') + nome }); if (!rel || rel.tipo !== 'worksheet') continue; const d = await z.xml(rel.alvo); if (!d) continue;
      const linhas = [];
      for (const tr of todos(d, 'row')) {
        const l = []; let ult = -1;
        for (const c of filhos(tr, 'c')) {
          const ref = /^([A-Z]+)/.exec(atr(c, 'r') || ''), col = ref ? [...ref[1]].reduce((a, x) => a * 26 + x.charCodeAt(0) - 64, 0) - 1 : ult + 1; ult = col; const tipo = atr(c, 't'), v = filho(c, 'v'), f = filho(c, 'f'); let t = v ? v.textContent : '';
          if (tipo === 's') t = textos[+t] ?? ''; else if (tipo === 'inlineStr') t = rico(filho(c, 'is')); else if (tipo === 'b') t = t === '1' ? 'VERDADEIRO' : 'FALSO'; else if (tipo !== 'str' && tipo !== 'e' && t !== '') { const q = xf[+atr(c, 's')]; if (q) t = dataExcel(+t, q, de1904); else if (/\d\.\d{12,}|e-/i.test(t)) t = String(+(+t).toPrecision(12)); }
          if (!t && f && f.textContent) t = '=' + f.textContent; if (col < 1000) l[col] = t.replace(/\s*[\n\t]\s*/g, ' ');
        }
        const s2 = Array.from(l, x => x || '').join('\t').trimEnd(); if (s2) { linhas.push(s2); tam += s2.length; } if (tam > LIMITES.letras) { cortado = true; break; }
      }
      r.push(`## Planilha: ${nome}${/hidden/i.test(atr(s, 'state') || '') ? ' (oculta)' : ''}\n${linhas.join('\n') || '(vazia)'}`); if (cortado) break;
    }
    return { texto: r.join('\n\n'), cortado };
  }
  async function lerPptx(z) {
    const p = await z.xml('ppt/presentation.xml'); if (!p) throw new Recado(T('Este arquivo não é uma apresentação de verdade.')); const rels = await relacoes(z, 'ppt/presentation.xml'), r = [];
    const par = n => filhos(n, 'p').map(x => { const nv = +(atr(filho(x, 'pPr'), 'lvl') || 0), t = todos(x, 't').map(y => y.textContent).join('').trim(); return t && '  '.repeat(nv) + t; }).filter(Boolean).join('\n');
    for (const [i, s] of todos(p, 'sldId').entries()) {
      const rel = rels[[...s.attributes].filter(a => a.localName === 'id').map(a => a.value).find(v => rels[v])]; if (!rel) continue; const d = await z.xml(rel.alvo); if (!d) continue; let titulo = ''; const ps = [];
      for (const n of [...todos(d, 'sp'), ...todos(d, 'graphicFrame')]) {
        const tb = todos(n, 'tbl')[0]; if (tb) { ps.push(tabelaMd(filhos(tb, 'tr').map(tr => filhos(tr, 'tc').map(tc => par(filho(tc, 'txBody')))))); continue; } const t = par(filho(n, 'txBody')); if (!t) continue; const ph = atr(todos(n, 'ph')[0], 'type'); if (/^(sldNum|dt|ftr)$/.test(ph || '')) continue; if (/title/i.test(ph || '') && !titulo) titulo = t.replace(/\n/g, ' '); else ps.push(t);
      }
      const rn = Object.values(await relacoes(z, rel.alvo)).find(x => x.tipo === 'notesSlide'), dn = rn && await z.xml(rn.alvo), notas = dn ? todos(dn, 'sp').filter(n => atr(todos(n, 'ph')[0], 'type') === 'body').map(n => par(filho(n, 'txBody'))).join('\n').trim() : '';
      r.push(`## Slide ${i + 1}${titulo ? ': ' + titulo : ''}\n${ps.join('\n\n')}${notas ? T('\n\nAnotações: ') + notas : ''}`.trim());
    }
    return { texto: r.join('\n\n') };
  }
  async function lerOdf(z) {
    const d = await z.xml('content.xml'), corpo = todos(d, 'body')[0]; if (!corpo) throw new Recado(T('Este documento não abriu. Salve de novo e tente outra vez.'));
    const corrido = n => { let t = ''; for (const c of n.childNodes) { if (c.nodeType === 3) t += c.data.replace(/\s+/g, ' '); else if (c.nodeType === 1) { const k = c.localName; if (k === 's') t += ' '.repeat(+atr(c, 'c') || 1); else if (k === 'tab') t += '\t'; else if (k === 'line-break') t += '\n'; else if (k === 'annotation' || k === 'tracked-changes') continue; else if (k === 'note') t += ' [nota: ' + corrido(filho(c, 'note-body') || c).trim() + ']'; else t += corrido(c); } } return t; };
    const folha = corpo.children[0] && corpo.children[0].localName === 'spreadsheet';
    const linhasDe = tb => { const r = []; for (const tr of todos(tb, 'table-row')) { const l = []; for (const c of tr.children) { if (!/cell$/.test(c.localName)) continue; const t = filhos(c, 'p').map(corrido).join(' '), v = Math.min(200, +atr(c, 'number-columns-repeated') || 1); for (let i = 0; i < v; i++) l.push(t); } while (l.length && !l[l.length - 1]) l.pop(); if (l.length) r.push(l); } return r; };
    function blocos(n, nv = 0) {
      const r = []; for (const c of n.children) {
        const k = c.localName; if (k === 'h') r.push('#'.repeat(Math.min(6, +atr(c, 'outline-level') || 1)) + ' ' + corrido(c).trim()); else if (k === 'p') r.push(corrido(c).trim());
        else if (k === 'list') r.push(filhos(c, 'list-item').map(li => [...li.children].map(x => x.localName === 'list' ? blocos({ children: [x] }, nv + 1) : '  '.repeat(nv) + '- ' + corrido(x).trim()).join('\n')).join('\n'));
        else if (k === 'table') { const l = linhasDe(c); r.push(folha ? `## Planilha: ${atr(c, 'name') || ''}\n${l.map(x => x.map(y => y.replace(/[\n\t]/g, ' ')).join('\t')).join('\n')}` : tabelaMd(l)); }
        else if (k === 'page') r.push(`## Slide: ${atr(c, 'name') || ''}\n${blocos(c, nv)}`); else if (!/^(tracked-changes|sequence-decls|annotation|forms|calculation-settings|notes)$/.test(k)) r.push(blocos(c, nv));
      } return r.filter(Boolean).join('\n\n');
    }
    return { texto: blocos(corpo) };
  }
  function lerRtf(t) {
    const r = []; let i = 0, pula = 0, n = 0; const pilha = []; const PULAR = /^(fonttbl|colortbl|stylesheet|info|pict|header|footer|listtable|listoverridetable|generator|themedata|datastore|object|fldinst)$/;
    for (; i < t.length;) {
      const c = t[i]; if (c === '{') { pilha.push(pula); i++; } else if (c === '}') { pula = pilha.pop() || 0; i++; }
      else if (c === '\\') {
        const m = /^\\(?:([a-z]+)(-?\d+)? ?|'([0-9a-f]{2})|([^a-z]))/i.exec(t.slice(i, i + 40)); if (!m) { i++; continue; } i += m[0].length;
        if (m[1]) { if (PULAR.test(m[1])) pula = 1; else if (!pula) { if (/^(par|line|sect|page)$/.test(m[1])) r.push('\n'); else if (m[1] === 'tab' || m[1] === 'cell') r.push('\t'); else if (m[1] === 'row') r.push('\n'); else if (m[1] === 'u') { r.push(String.fromCharCode((+m[2] + 65536) % 65536)); n = 1; } } }
        else if (m[3]) { if (n) n--; else if (!pula) r.push(new TextDecoder('windows-1252').decode(Uint8Array.of(parseInt(m[3], 16)))); } else if (m[4] === '*') pula = 1; else if (!pula && /[\\{}]/.test(m[4])) r.push(m[4]); else if (!pula && m[4] === '~') r.push(' ');
      } else { if (!pula && c !== '\n' && c !== '\r') { if (n) n--; else r.push(c); } i++; }
    }
    return r.join('').replace(/\n{3,}/g, '\n\n').trim();
  }
  async function extrairDocumento(bytes, nome = '', { aoAndar } = {}) {
    if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new Recado(/x$/i.test(ext(nome)) ? T('Este arquivo tem senha. Tire a senha no Office e mande de novo.') : T`O formato .${ext(nome)} é antigo e não abre aqui. No Office, use Salvar como e escolha .docx, .xlsx, .pptx ou PDF.`);
    const z = await abrirZip(bytes); let r;
    if (z.get('word/document.xml')) r = await lerDocx(z); else if (z.get('xl/workbook.xml')) r = await lerXlsx(z, aoAndar); else if (z.get('ppt/presentation.xml')) r = await lerPptx(z); else if (z.get('content.xml')) r = await lerOdf(z); else throw new Recado(T`Não reconheci o conteúdo de ${nome || T('este arquivo')}. Exporte em PDF e mande de novo.`);
    r.texto = r.texto.replace(/\n{4,}/g, '\n\n\n').trim(); return r;
  }

  /* ================= texto puro ================= */
  /* UTF-8, UTF-16 com ou sem marca, e o Latin-1 dos arquivos antigos do Windows. binario:true quando não é texto. */
  function decodificar(b) {
    if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return { texto: new TextDecoder().decode(b.subarray(3)), codificacao: 'utf-8' };
    if (b[0] === 0xff && b[1] === 0xfe) return { texto: new TextDecoder('utf-16le').decode(b.subarray(2)), codificacao: 'utf-16' }; if (b[0] === 0xfe && b[1] === 0xff) return { texto: new TextDecoder('utf-16be').decode(b.subarray(2)), codificacao: 'utf-16' };
    const a = b.subarray(0, 4096); let z0 = 0, z1 = 0, ctl = 0; a.forEach((c, i) => { if (!c) i % 2 ? z1++ : z0++; else if (c < 32 && c !== 9 && c !== 10 && c !== 13 && c !== 12 && c !== 27) ctl++; });
    if (z1 > a.length * .3 && z0 < 8) return { texto: new TextDecoder('utf-16le').decode(b), codificacao: 'utf-16' };
    if (z0 + z1 > 0 || ctl > a.length * .05) return { texto: '', codificacao: '', binario: true };
    try { return { texto: new TextDecoder('utf-8', { fatal: true }).decode(b), codificacao: 'utf-8' }; } catch (e) { return { texto: new TextDecoder('windows-1252').decode(b), codificacao: 'latin-1' }; }
  }
  function caderno(t) {      // .ipynb: só as células, sem as imagens em base64 das saídas
    const j = JSON.parse(t), junta = x => Array.isArray(x) ? x.join('') : x || '', ling = j.metadata?.language_info?.name || 'python';
    return j.cells.map(c => c.cell_type === 'code' ? '```' + ling + '\n' + junta(c.source) + '\n```' + (c.outputs || []).map(o => junta(o.text || o.data?.['text/plain'])).filter(Boolean).map(s => '\nSaída:\n' + s.slice(0, 4000)).join('') : junta(c.source)).join('\n\n');
  }

  /* ================= ler um arquivo ================= */
  const ext = n => (/\.([a-z0-9]{1,8})$/i.exec(n || '') || ['', ''])[1].toLowerCase();
  const OFFICE = /^(docx|docm|dotx|xlsx|xlsm|xltx|pptx|pptm|ppsx|odt|ods|odp|ott)$/, ANTIGO = /^(doc|xls|ppt|pps)$/, AUDIO = /^(mp3|wav|m4a|aac|ogg|oga|opus|flac|aiff?|amr|weba)$/, VIDEO = /^(mp4|mov|mkv|avi|m4v|3gp|wmv|webm|mpe?g)$/, FOTO = /^(jpe?g|png|gif|webp|avif|bmp|ico|heic|heif|jfif|tiff?)$/;
  const MIME = { mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', aif: 'audio/aiff', aiff: 'audio/aiff', weba: 'audio/webm', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', ods: 'application/vnd.oasis.opendocument.spreadsheet', odt: 'application/vnd.oasis.opendocument.text', csv: 'text/csv', tsv: 'text/tab-separated-values', json: 'application/json', md: 'text/markdown', html: 'text/html', srt: 'application/x-subrip' };
  function especie(f, b) {
    const e = ext(f.name), m = String(f.type || '').toLowerCase(), t = latin(b, 0, 16);
    if (t.includes('%PDF')) return 'pdf'; if (t.startsWith('PK\x03\x04') || t.startsWith('PK\x05\x06')) return OFFICE.test(e) || /officedocument|opendocument/.test(m) ? 'documento' : 'zip'; if (t.startsWith('\xd0\xcf\x11\xe0')) return 'documento'; if (t.startsWith('{\\rtf')) return 'rtf';
    if (t.startsWith('\x89PNG') || t.startsWith('\xff\xd8\xff') || t.startsWith('GIF8') || (t.startsWith('RIFF') && t.slice(8, 12) === 'WEBP')) return 'imagem'; if (t.slice(4, 8) === 'ftyp') return /^(hei|hev|mif1|msf1)/.test(t.slice(8, 12)) ? 'heic' : /^avi/.test(t.slice(8, 12)) ? 'imagem' : /^audio\//.test(m) || AUDIO.test(e) || /^M4A/.test(t.slice(8, 12)) ? 'audio' : 'video';
    if (e === 'svg' || m === 'image/svg+xml') return 'texto'; if (m === 'application/pdf' || e === 'pdf') return 'pdf'; if (ANTIGO.test(e) || OFFICE.test(e)) return 'documento'; if (/^audio\//.test(m) || AUDIO.test(e)) return 'audio';
    if (/hei[cf]/.test(m) || /^hei[cf]$/.test(e)) return 'heic'; if (/^image\//.test(m) || FOTO.test(e)) return 'imagem'; if (/^video\//.test(m) || (VIDEO.test(e) && e !== 'mpg')) return 'video'; return e === 'ipynb' ? 'caderno' : 'texto';
  }
  const HEIC = T('Esta foto está em HEIC, o formato do iPhone, e este navegador não abre. No iPhone, vá em Ajustes, Câmera, Formatos e escolha Mais compatível. Para esta foto, exporte ou compartilhe como JPEG.');

  async function abrirImagem(blob) {
    if (typeof createImageBitmap === 'function') { try { const i = await createImageBitmap(blob, { imageOrientation: 'from-image' }); return { fonte: i, l: i.width, a: i.height, soltar: () => i.close && i.close() }; } catch (e) { /* tenta como <img>, que também respeita a orientação da câmera */ } }
    const u = URL.createObjectURL(blob), im = new Image();
    try { await new Promise((ok, no) => { const t = setTimeout(no, 15000); im.onload = () => { clearTimeout(t); ok(); }; im.onerror = () => { clearTimeout(t); no(new Error('imagem')); }; im.src = u; }); return { fonte: im, l: im.naturalWidth, a: im.naturalHeight, soltar: () => URL.revokeObjectURL(u) }; } catch (e) { URL.revokeObjectURL(u); throw e || new Error('imagem'); }
  }
  function pintar(i, l, a, fundo) { const c = el('canvas'); c.width = Math.max(1, Math.round(l)); c.height = Math.max(1, Math.round(a)); const x = c.getContext('2d'); if (fundo) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } x.imageSmoothingQuality = 'high'; x.drawImage(i.fonte, 0, 0, c.width, c.height); return c; }
  const emBlob = (c, mime, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('canvas')), mime, q));
  function temAlfa(i) { try { const d = pintar(i, 48, 48).getContext('2d').getImageData(0, 0, 48, 48).data; for (let k = 3; k < d.length; k += 4) if (d[k] < 250) return true; } catch (e) { /* sem leitura */ } return false; }
  /* Vira para o lado certo, reduz e grava de novo. Regravar também tira a localização que a câmera põe na foto. */
  async function prepararImagem(blob, { max = LIMITES.lado, nome = blob.name || 'imagem' } = {}) {
    const i = await abrirImagem(blob); if (!i.l || !i.a) throw new Error('imagem vazia');
    try {
      const k = Math.min(1, max / Math.max(i.l, i.a)), l = Math.max(1, Math.round(i.l * k)), a = Math.max(1, Math.round(i.a * k)), png = blob.type === 'image/png'; let s;
      if (png && k === 1 && blob.size < 1.5 * MB) s = blob;                                  // captura de tela: sem perda, letra nítida
      else if (/png|webp|gif|avif|ico/.test(blob.type) && temAlfa(i)) { const c = pintar(i, l, a); s = await emBlob(c, 'image/png'); if (s.size > 2.5 * MB) s = await emBlob(c, 'image/webp', .9); if (s.size > 3.5 * MB) s = await emBlob(pintar(i, l, a, true), 'image/jpeg', .85); }
      else { const c = pintar(i, l, a, true); s = await emBlob(c, 'image/jpeg', .88); if (s.size > 3.5 * MB) s = await emBlob(c, 'image/jpeg', .72); }
      return { tipo: 'imagem', mime: s.type || 'image/jpeg', nome, tamanho: s.size, dados: await U.base64(s), largura: l, altura: a };
    } finally { i.soltar(); }
  }

  const grande = (f, max, dica = '') => new Recado(T`${f.name || T('O arquivo')} tem ${U.tamanho(f.size)} e aqui cabem até ${U.tamanho(max)}.${dica ? ' ' + dica : ''}`);
  async function ler(f, { aoAndar, sinal } = {}) {
    const nome = f.name || 'arquivo'; let cab; try { cab = new Uint8Array(await bytesDe(f.slice(0, 32))); } catch (e) { throw new Recado(T`Não consegui abrir ${nome}. Se for uma pasta, compacte em ZIP e mande o ZIP.`); }
    if (!f.size) throw new Recado(T`${nome} está vazio.`); if (CA.visor?.e3d(nome)) { aoAndar && aoAndar({ valor: null, texto: T('Medindo o modelo') }); return CA.visor.resumo3d(f); } const tipo = especie(f, cab), e = ext(nome), base = { tipo: 'arquivo', mime: f.type || MIME[e] || 'text/plain', nome, tamanho: f.size }; cancelou(sinal);
    if (tipo === 'zip') throw new Recado(T('Abra o ZIP pelo campo de mensagem para escolher os arquivos.'), 'zip');
    if (tipo === 'video') throw new Recado(T`${nome} é um vídeo, e ainda não dá para mandar vídeo aqui. Mande capturas de tela ou só o áudio.`);
    if (tipo === 'imagem' || tipo === 'heic') {
      if (f.size > LIMITES.imagem) throw grande(f, LIMITES.imagem, T('Reduza a imagem antes.')); aoAndar && aoAndar({ valor: null, texto: T('Preparando') });
      try { return await prepararImagem(f, { nome }); } catch (x) { throw new Recado(tipo === 'heic' ? HEIC : T`Este navegador não abre a imagem ${nome}. Converta para JPEG ou PNG.`); }
    }
    if (tipo === 'audio') { if (f.size > LIMITES.audioTranscrito) throw grande(f, LIMITES.audioTranscrito, T('Corte o áudio em partes.')); return { ...base, tipo: 'audio', mime: /^audio\//.test(f.type) ? f.type : MIME[e] || 'audio/mpeg', dados: await U.base64(f) }; }
    if (tipo === 'pdf') {
      if (f.size > LIMITES.pdfTexto) throw grande(f, LIMITES.pdfTexto, T('Divida o PDF em partes.')); const b = await bytesDe(f); let r;
      try { r = await extrairPdf(b, { aoAndar, sinal }); } catch (x) { if (x.codigo === 'cancelado' || latin(b, 0, 1024).indexOf('%PDF-') < 0) throw x; console.warn('[pdf]', x); r = { texto: '', paginas: 0, semTexto: [], qualidade: 'vazio' }; }
      const cabe = f.size <= LIMITES.pdf; if (!cabe && !r.texto) throw new Recado(T`${nome} tem ${U.tamanho(f.size)} e não tem texto para tirar. Divida em partes de até ${U.tamanho(LIMITES.pdf)}.`);
      return { ...base, mime: 'application/pdf', ...(cabe ? { dados: await U.base64(f) } : {}), texto: r.texto, paginas: r.paginas, qualidade: r.qualidade, ...(r.cifrado ? { cifrado: true } : {}), ...(r.cortado ? { cortado: true } : {}), ...(r.semTexto.length ? { semTexto: r.semTexto.length } : {}) };
    }
    if (tipo === 'documento') { if (f.size > LIMITES.documento) throw grande(f, LIMITES.documento); const r = await extrairDocumento(await bytesDe(f), nome, { aoAndar }); cancelou(sinal); if (!r.texto) throw new Recado(T`${nome} não tem texto. Se ele só tem imagens, mande capturas de tela.`); return { ...base, mime: MIME[e] || base.mime, ...cortar(r.texto, r.cortado) }; }
    if (f.size > LIMITES.texto) throw grande(f, LIMITES.texto, T('Mande só o trecho que interessa.'));
    const d = decodificar(await bytesDe(f)); if (d.binario) throw new Recado(T`Não sei ler ${nome}. Aceito imagem, PDF, Word, Excel, PowerPoint, texto, código, áudio e ZIP.`);
    let t = d.texto.replace(/\r\n?/g, '\n'); if (tipo === 'rtf') t = lerRtf(d.texto); if (tipo === 'caderno') { try { t = caderno(t); } catch (x) { /* vai como JSON mesmo */ } } if (!t.trim()) throw new Recado(T`${nome} está vazio.`);
    return { ...base, ...cortar(t) };
  }
  const cortar = (t, ja) => t.length > LIMITES.letras ? { texto: t.slice(0, LIMITES.letras) + '\n\n[o arquivo continua, mas só esta parte coube]', cortado: true } : ja ? { texto: t, cortado: true } : { texto: t };

  /* ================= áudio para texto ================= */
  const ouvinteDeArquivo = () => { const O = CA.voz && CA.voz.ouvintes; if (!O || !CA.voz.audio?.wav || !(window.OfflineAudioContext || window.webkitOfflineAudioContext)) return null; return (O.fila ? O.fila() : O.disponiveis()).find(o => typeof o.transcrever === 'function') || null; };
  /* Converte para WAV de 16 kHz e manda em pedaços de uns 4 minutos, cortados no silêncio: serve para qualquer serviço e mostra o andamento */
  async function transcrever(parte, { aoAndar, sinal, tempos } = {}) {
    const o = ouvinteDeArquivo(); if (!o) throw new Recado(T('Para transcrever, conecte Groq ou Gemini nos ajustes. Os dois têm uso grátis.')); if (!parte.dados) await CA.conversas?.hidratar?.([parte]); aoAndar && aoAndar({ valor: null, texto: T('Abrindo o áudio') });
    const TAXA = 16000, ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, TAXA); let ab;
    try { ab = await new Promise((ok, no) => { const p = ctx.decodeAudioData(deBase64(parte.dados).buffer, ok, no); if (p && p.then) p.then(ok, no); }); } catch (e) { throw new Recado(T`Este navegador não abre o áudio de ${parte.nome}. Converta para MP3.`); }
    const n = ab.length, m = new Float32Array(n), cs = ab.numberOfChannels; for (let c = 0; c < cs; c++) { const d = ab.getChannelData(c); for (let i = 0; i < n; i++) m[i] += d[i] / cs; }
    const cortes = [0]; while (n - cortes[cortes.length - 1] > 260 * TAXA) { const alvo = cortes[cortes.length - 1] + 240 * TAXA; let melhor = alvo, min = Infinity; for (let i = alvo - 8 * TAXA; i < alvo + 8 * TAXA; i += TAXA / 10) { let s = 0; for (let k = 0; k < TAXA / 10; k += 4) s += Math.abs(m[i + k] || 0); if (s < min) { min = s; melhor = i + TAXA / 20; } } cortes.push(Math.round(melhor)); } cortes.push(n);
    const r = []; for (let i = 0; i + 1 < cortes.length; i++) {
      cancelou(sinal); aoAndar && aoAndar({ valor: i / (cortes.length - 1), texto: T('Transcrevendo com ') + o.nome }); const f = m.subarray(cortes[i], cortes[i + 1]), p = new Int16Array(f.length); for (let k = 0; k < f.length; k++) p[k] = Math.max(-1, Math.min(1, f[k])) * 32767;
      const t = await o.transcrever(CA.voz.audio.wav(p, TAXA), { sinal }); if (t && !/^\[vazio\]$/i.test(t.trim())) { const s = Math.round(cortes[i] / TAXA); r.push((tempos ? `[${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}] ` : '') + t.trim()); }
    }
    parte.duracao = Math.round(n / TAXA * 1000);
    if (!r.length) throw new Recado(T('Não encontrei fala neste áudio.')); parte.texto = `[Transcrição do áudio "${parte.nome || T('áudio')}"]\n${r.join('\n\n')}`; return parte.texto;
  }

  /* ================= o modelo lê isto? ================= */
  const P = () => CA.provedores, nomeDe = i => i && i.nome || T('Este modelo'), ehPdf = p => p.tipo === 'arquivo' && /pdf/i.test(p.mime || '');
  const aceitaReferencia = (provId, modelo) => { const f = P()?.get(provId)?.familia; return f === 'openai' || f === 'gemini' || provId === 'openrouter'; };
  const contas = new WeakMap();
  const tokens = p => { if (!p.texto) return 0; let c = contas.get(p); if (!c || c.t !== p.texto) contas.set(p, c = { t: p.texto, n: CA.motor?.estimar?.(p.texto) ?? Math.ceil(p.texto.length / 3.6) }); return c.n; };
  /* '' = lê. Capacidade só adivinhada pelo nome do modelo não vira alarme. */
  function le(p, provId, modelo) {
    const i = P()?.modeloInfo(provId, modelo), prov = P()?.get(provId); if (!i || !prov || p.tipo === 'texto' || p.lendo) return ''; const sabe = i.certo !== false;
    if (i.tipo === 'imagem') return p.tipo !== 'imagem' ? T('cria imagens e não lê arquivos') : aceitaReferencia(provId, modelo) || provId === 'demo' ? '' : T('não edita imagens, só cria a partir do texto');
    if (p.tipo === 'imagem') return sabe && i.ve === false ? T('não vê imagens') : '';
    if (p.tipo === 'audio') { if (p.texto) return ''; const ouve = prov.familia === 'gemini' ? i.ouve !== false : provId === 'openrouter' && i.ouve === true; return !ouve ? T('não ouve áudio') : p.tamanho > LIMITES.audio ? T`recebe áudio de até ${U.tamanho(LIMITES.audio)}` : ''; }
    if (p.texto) return ''; if (ehPdf(p) && p.dados) { const nativo = prov.familia !== 'compativel' || provId === 'openrouter' || provId === 'mistral'; return nativo && (i.pdf || !sabe) ? '' : p.cifrado ? T('só recebe o texto do PDF, e este está protegido por senha') : p.qualidade === 'ruim' ? T('só recebe o texto do PDF, e as letras deste saíram trocadas') : T('só recebe o texto do PDF, e este é feito de imagens'); }
    return '';
  }
  const ressalva = (p, provId, modelo) => ehPdf(p) && p.texto && p.qualidade === 'parcial' && !P()?.modeloInfo(provId, modelo)?.pdf ? (p.semTexto ? T`recebe só o texto, e ${p.semTexto === 1 ? T('uma página deste PDF é imagem') : p.semTexto + T(' páginas deste PDF são imagem')}` : T('recebe só o texto, e algumas letras deste PDF não saíram')) : '';
  const naBandeja = () => CA.compositor?.partes?.() || [];
  function problemas(partes = naBandeja(), m = CA.motor?.modelo?.()) {
    if (!m || !m.provId || !m.modelo || !partes.length) return []; const i = P()?.modeloInfo(m.provId, m.modelo), r = [];
    for (const p of partes) { const mot = le(p, m.provId, m.modelo), res = mot ? '' : ressalva(p, m.provId, m.modelo); if (mot || res) r.push({ parte: p, grave: !!mot, motivo: mot || res }); }
    const soma = partes.reduce((s, p) => s + tokens(p), 0); if (i && i.ctx && i.tipo !== 'imagem' && soma > i.ctx * .85) r.push({ parte: partes.reduce((a, b) => tokens(b) > tokens(a) ? b : a), grave: true, tamanho: true, motivo: T`lê até ${U.curto(i.ctx)} tokens, e os anexos têm perto de ${U.curto(soma)}` });
    return r;
  }
  function candidatos(partes = naBandeja(), at = CA.motor?.modelo?.()) {
    const vistos = new Set(), r = [], por = (provId, id, peso) => {
      const k = provId + '/' + id, i = P().modeloInfo(provId, id); if (vistos.has(k) || !i || i.tipo !== 'chat' || i.certo === false || (at && k === at.provId + '/' + at.modelo) || (provId === 'demo' && at?.provId !== 'demo')) return; vistos.add(k);
      if (!problemas(partes, { provId, modelo: id }).length) r.push({ provId, modelo: id, info: i, peso: peso + (at && provId === at.provId ? -10 : 0) + (i.recomendado ? -5 : 0) });
    };
    const con = P()?.conectados?.() || [], ids = new Set(con.map(p => p.id)); for (const m of [...(CA.prefs.get('recentes') || []), ...(CA.prefs.get('favoritos') || [])]) if (m && m.provId && m.modelo && ids.has(m.provId)) por(m.provId, m.modelo, -3);
    for (const p of con) (p.modelosReserva || []).forEach((m, k) => por(p.id, m.id, Math.min(k, 9) / 10)); return r.sort((a, b) => a.peso - b.peso);
  }

  /* ================= bandeja do campo ================= */
  const leituras = new Map();        // parte -> {ctrl, conv}
  const linhas = new WeakMap();      // parte -> <li>
  const rotuloDe = p => p.nome || (p.tipo === 'imagem' ? T('Imagem') : p.tipo === 'audio' ? T('Áudio') : T('Arquivo'));
  const bandeja = () => { const c = CA.compositor?.elemento?.(); return c ? U.$('.cmp-bandeja', c) : null; };
  function icone(p) { const e = ext(p.nome); return p.tipo === 'imagem' ? 'imagem' : p.tipo === 'audio' ? 'musica' : /^(xlsx|xlsm|ods|csv|tsv)$/.test(e) || /sheet|excel|csv/.test(p.mime || '') ? 'planilha' : /^(html?|css|m?jsx?|tsx?|py|java|c|cpp|cs|go|rs|php|rb|sh|sql|json|xml|svg|ipynb|ya?ml)$/.test(e) ? 'arquivo-codigo' : 'arquivo'; }
  const detalhe = p => p.lendo ? T('Lendo') : p.paginas ? (p.paginas === 1 ? T('1 página') : p.paginas + T(' páginas')) : p.tipo === 'audio' && p.texto ? T('Transcrito') : p.tamanho ? U.tamanho(p.tamanho) : p.texto ? U.curto(p.texto.length) + ' letras' : '';
  function montarLi(p) {      // o mesmo desenho do compositor, para trocar um item sem refazer a fila
    const nome = rotuloDe(p), tirar = el('button.cmp-anexo-tirar', { type: 'button', 'aria-label': T('Tirar ') + nome, onclick: () => CA.compositor.tirarParte(p) }, CA.icone('fechar', 14));
    if (p.tipo === 'imagem') return el('li.cmp-anexo.cmp-anexo--img', { title: nome }, el('img', { src: `data:${p.mime};base64,${p.dados}`, alt: nome }), tirar);
    return el('li.cmp-anexo', { class: p.lendo ? 'lendo' : '', title: nome }, el('span.cmp-anexo-ic', CA.icone(icone(p), 18)), el('span.cmp-anexo-txt', el('span.cmp-anexo-nome', nome), el('span.cmp-anexo-tam', detalhe(p))), tirar);
  }
  /* Põe na linha o que é nosso: abrir ao tocar, barra de andamento e estado para o modelo atual */
  function vestir() {
    const b = bandeja(); if (!b) return; const ps = naBandeja(), conv = CA.conversas?.atual?.()?.id;
    for (const [p, l] of leituras) if (l.conv === conv && !ps.includes(p)) { l.ctrl.abort(); leituras.delete(p); }
    const caiu = ps.find(p => p.falhou); if (caiu) return CA.compositor.tirarParte(caiu);
    ps.forEach((p, i) => {
      const li = b.children[i]; if (!li) return; linhas.set(p, li); if (li.dataset.anx) return; li.dataset.anx = '1'; const dt = U.$('.cmp-anexo-tam', li), ic = U.$('.cmp-anexo-ic', li); if (dt) dt.textContent = detalhe(p); if (ic) ic.replaceChildren(CA.icone(icone(p), 18));
      if (p.lendo) li.append(el('span.anx-andar', { 'aria-hidden': 'true' })); else li.insertBefore(el('button.anx-abrir', { type: 'button', 'aria-label': T('Ver ') + rotuloDe(p), onclick: () => ver(p) }), U.$('.cmp-anexo-tirar', li));
    });
    conferir();
  }
  function redesenhar(p) { if (CA.compositor.atualizarParte) return CA.compositor.atualizarParte(p); const li = linhas.get(p); if (li && li.isConnected) { const n = montarLi(p); li.replaceWith(n); if (p.tipo === 'imagem') CA.mov?.entrar?.(n, 'desfocar'); } CA.compositor.atualizar?.(); bus.emit('compositor:mudou', { texto: CA.compositor.texto(), partes: naBandeja() }); }
  function andar(p, { valor, texto }) { const li = linhas.get(p); if (!li) return; const b = U.$('.anx-andar', li), t = U.$('.cmp-anexo-tam', li); if (b) { b.classList.toggle('sem-fim', valor == null); b.style.transform = valor == null ? '' : `scaleX(${Math.max(.03, valor)})`; } if (t && texto) t.textContent = texto; }

  /* faixa de aviso dentro do campo, entre os anexos e o texto */
  let faixa = null, faixaDe = '';
  function trocarModelo(m) { CA.motor.definirModelo(m.provId, m.modelo); CA.ui?.anunciar?.(T('Agora usando ') + m.info.nome); CA.ui?.aviso?.(T`Agora você está usando ${m.info.nome}`, { tipo: 'ok' }); }
  const conectar = b => CA.comecar?.abrirModelos ? CA.comecar.abrirModelos(b) : CA.casca?.abrirAjustes?.('provedores');
  function conferir() {
    const b = bandeja(); if (!b) return; const ps = naBandeja(), pr = problemas(ps), m = CA.motor?.modelo?.(), graves = pr.filter(x => x.grave), x = graves[0] || pr[0];
    ps.forEach(p => { const li = linhas.get(p); if (li) li.classList.toggle('anx-fora', graves.some(g => g.parte === p && !g.tamanho)); });
    if (!x) { if (faixa) { const f = faixa; faixa = null; faixaDe = ''; const some = () => f.remove(); CA.mov?.sair ? CA.mov.sair(f, 'suave').then(some) : some(); setTimeout(some, 400); } return; }
    const op = candidatos(ps), audio = graves.find(g => g.parte.tipo === 'audio'), pdf = graves.find(g => ehPdf(g.parte) && !g.parte.cifrado), chave = [m.provId, m.modelo, x.motivo, pr.length, op.slice(0, 1).map(o => o.modelo), !!(audio && ouvinteDeArquivo())].join('|'); if (faixa && faixa.isConnected && chave === faixaDe) return; faixaDe = chave;
    const outros = graves.length - 1, bt = (texto, fazer, tipo) => CA.ui.botao({ texto, tipo, tam: 'p', fazer }), acoes = [];
    if (op[0]) acoes.push(bt(T('Usar ') + op[0].info.nome, () => trocarModelo(op[0]), 'padrao'));
    if (audio && ouvinteDeArquivo()) acoes.unshift(bt(T('Transcrever'), () => transcreverNaBandeja(audio.parte), 'padrao'));
    if (pdf && P().modeloInfo(m.provId, m.modelo).ve) acoes.push(bt(T('Mandar páginas como imagem'), () => pdfEmFotos(pdf.parte), op[0] ? 'quieto' : 'padrao'));
    if (op.length > 1) acoes.push(CA.ui.botaoIcone('mais-opcoes', T('Outros modelos'), (e, b2) => { CA.ui.menu(b2, [{ titulo: T('Leem tudo o que você anexou') }, ...op.slice(0, 7).map(o => ({ nome: o.info.nome, descricao: P().get(o.provId).nome, fazer: () => trocarModelo(o) }))], { lado: 'cima', alinhar: 'fim' }); }, { tam: 'p' }));
    if (!op.length && x.grave && !acoes.length) acoes.push(bt(T('Escolher outro modelo'), (e, b2) => { conectar(b2); }, 'padrao'));
    const nova = el('div.anx-faixa', { role: 'status', class: x.grave ? 'grave' : '' }, CA.icone(x.grave ? 'alerta' : 'info', 16), el('p.anx-faixa-texto', `${nomeDe(m.info)} ${x.motivo}.` + (!x.grave || !outros ? '' : graves.every(g => g.motivo === x.motivo) ? T` Vale para ${graves.length} anexos.` : outros === 1 ? T(' Outro anexo também ficaria de fora.') : T` Outros ${outros} anexos também ficariam de fora.`)), el('div.anx-faixa-acoes', acoes));
    if (faixa && faixa.isConnected) faixa.replaceWith(nova); else { b.after(nova); CA.mov?.entrar?.(nova, 'suave'); } faixa = nova;
  }
  async function transcreverNaBandeja(p) {
    const ctrl = new AbortController(); leituras.set(p, { ctrl, conv: CA.conversas?.atual?.()?.id }); p.lendo = true; redesenhar(p);
    try { await transcrever(p, { sinal: ctrl.signal, aoAndar: a => andar(p, a) }); } catch (e) { if (e.codigo !== 'cancelado') CA.ui?.aviso?.(e instanceof Recado ? e.message : e.mensagem || T('A transcrição falhou. Tente de novo.'), { tipo: 'erro' }); } finally { delete p.lendo; leituras.delete(p); redesenhar(p); }
  }
  async function pdfEmFotos(p) {
    if (!p.dados) await CA.conversas?.hidratar?.([p]); const fs = await fotosDoPdf(deBase64(p.dados), Math.max(1, LIMITES.itens - naBandeja().length + 1));
    if (!fs.length) { CA.ui.aviso(T('Não consegui tirar as páginas deste PDF. Mande capturas de tela ou use um modelo que lê PDF.'), { tipo: 'erro' }); return; }
    const im = []; for (const f of fs) { try { im.push(await prepararImagem(f.blob, { nome: T`${p.nome.replace(/\.pdf$/i, '')}, página ${f.pagina}.jpg` })); } catch (e) { /* página em formato raro */ } } if (!im.length) { CA.ui.aviso(T('Este navegador não abriu as páginas deste PDF. Use um modelo que lê PDF.'), { tipo: 'erro' }); return; }
    CA.compositor.tirarParte(p); im.forEach(CA.compositor.adicionarParte); CA.ui.aviso(im.length < fs.total ? T`Entraram ${im.length} de ${fs.total} páginas` : `${im.length === 1 ? T('1 página virou imagem') : im.length + T(' páginas viraram imagem')}`, { tipo: 'ok' });
  }

  /* ----- entrada ----- */
  function contarErros(l) {
    if (!l.length || !CA.ui) return; if (l.length === 1) { CA.ui.aviso(l[0], { tipo: 'erro', ms: Math.min(16000, 6000 + l[0].length * 40) }); return; }
    CA.ui.aviso(T`${l.length} arquivos não entraram`, { tipo: 'erro', ms: 12000, acao: { texto: T('Ver motivos'), fazer: () => CA.ui.dialogo({ titulo: T('O que não entrou'), corpo: el('ul.anx-motivos', l.map(t => el('li', t))), acoes: [{ texto: T('Entendi'), tipo: 'principal' }] }) } });
  }
  async function adicionar(arquivos, origem = '') {
    const l = [...(arquivos || [])], erros = [], C = CA.compositor; if (!l.length || !C) return []; const prontas = [], fila = []; if (window.innerWidth >= 1000 && l.some(f => CA.visor?.e3d(f.name))) CA.visor.abrirArquivos(l);
    for (const f of l) {
      let zip = false; try { zip = especie(f, await bytesDe(f.slice(0, 32))) === 'zip' && !CA.visor?.e3d(f.name); } catch (e) { /* ler() explica */ }
      if (zip) { try { const dentro = await escolherDoZip(f); if (dentro) prontas.push(...await adicionar(dentro, 'zip')); } catch (e) { erros.push(e instanceof Recado ? `${f.name}: ${e.message}` : T`Não consegui abrir ${f.name}.`); } continue; }
      if (naBandeja().length >= LIMITES.itens) { erros.push(T`${f.name} ficou de fora. Cabem ${LIMITES.itens} anexos por mensagem.`); continue; }
      const p = { tipo: 'arquivo', mime: f.type || '', nome: f.name || (/^image\//.test(f.type) ? T('Imagem') : T('Arquivo')), tamanho: f.size, lendo: true }; leituras.set(p, { ctrl: new AbortController(), conv: CA.conversas?.atual?.()?.id }); C.adicionarParte(p); vestir(); fila.push([f, p]);
    }
    const um = async () => {
      for (let x; (x = fila.shift());) {
        const [f, p] = x, sinal = leituras.get(p)?.ctrl.signal || AbortSignal.abort();
        try { const r = await ler(f, { sinal, aoAndar: a => andar(p, a) }); cancelou(sinal); Object.assign(p, r); if (!r.dados) delete p.dados; delete p.lendo; prontas.push(p); leituras.delete(p); redesenhar(p); if (p.cortado) CA.ui?.aviso?.(T`${p.nome} é longo. Entrou só o começo, perto de ${U.curto(LIMITES.letras)} letras.`, { ms: 9000 }); }
        catch (e) { leituras.delete(p); delete p.lendo; if (e.codigo === 'cancelado') continue; if (!(e instanceof Recado)) console.error('[anexo]', e); erros.push(e instanceof Recado ? e.message : T`Não consegui ler ${p.nome}. Tente exportar em PDF.`); if (naBandeja().includes(p)) C.tirarParte(p); else p.falhou = true; }
      }
    };
    await Promise.all([um(), um()]); contarErros(erros); vestir();
    if (prontas.length && origem !== 'zip') CA.ui?.anunciar?.(prontas.length === 1 ? prontas[0].nome + ' anexado' : prontas.length + ' arquivos anexados'); return prontas;
  }

  /* ----- ZIP: escolher o que entra ----- */
  const LIXO = /(^|\/)(__MACOSX|\.git|node_modules|\.DS_Store|Thumbs\.db|\.idea|\.vscode|dist|build)(\/|$)/, TEXTUAL = /^(txt|md|csv|tsv|json|js|mjs|cjs|jsx|ts|tsx|css|scss|less|html?|xml|svg|py|java|kt|c|h|cpp|hpp|cs|go|rs|php|rb|sh|bat|ps1|sql|ya?ml|toml|ini|env|log|srt|vtt|vue|svelte|lua|luau|gd|dart|swift|r|tex|gitignore|dockerfile|makefile)$/i;
  async function escolherDoZip(f) {
    if (f.size > LIMITES.zip) throw grande(f, LIMITES.zip); const z = await abrirZip(await bytesDe(f)), itens = z.itens.filter(i => !i.pasta && !/(^|\/)(__MACOSX|\.DS_Store)/.test(i.nome)); if (!itens.length) throw new Recado(T('o ZIP está vazio.'));
    if (z.get('[Content_Types].xml') || z.get('mimetype')) return [Object.assign(f.slice(), { name: f.name + (z.get('word/document.xml') ? '.docx' : z.get('xl/workbook.xml') ? '.xlsx' : z.get('ppt/presentation.xml') ? '.pptx' : '.odt') })];
    const raiz = itens[0].nome.split('/')[0] + '/', comum = itens.every(i => i.nome.startsWith(raiz)) ? raiz.length : 0, vagas = LIMITES.itens - naBandeja().length;
    itens.sort((a, b) => LIXO.test(a.nome) - LIXO.test(b.nome) || a.nome.localeCompare(b.nome, CA.idioma.local, { numeric: true })); const mostra = itens.slice(0, 600), bons = mostra.filter(i => !LIXO.test(i.nome)), ehTexto = i => TEXTUAL.test(ext(i.nome) || i.nome.split('/').pop());
    const marcados = new Set(bons.filter(ehTexto).length > 5 ? bons.filter(ehTexto) : bons.slice(0, vagas));
    return new Promise(ok => {
      let res = null; const caixas = new Map(), resumo = el('p.anx-zip-resumo.tab', { role: 'status' });
      const juntar = CA.ui.interruptor({ rotulo: T('Juntar os textos num anexo só'), descricao: T('Bom para código: a IA recebe o projeto inteiro, com o caminho de cada arquivo.'), valor: [...marcados].filter(ehTexto).length > 5, aoMudar: contar });
      const lista = el('div.anx-zip', { role: 'group', 'aria-label': T('Arquivos do ZIP') }, mostra.map(i => { const c = CA.ui.caixa({ rotulo: i.nome.slice(comum), valor: marcados.has(i), aoMudar: v => { v ? marcados.add(i) : marcados.delete(i); contar(); } }); caixas.set(i, c); c.append(el('span.anx-zip-tam.tab', U.tamanho(i.tamanho))); return c; }));
      const todosBt = CA.ui.botao({ texto: '', tipo: 'quieto', tam: 'p', fazer: () => { const tudo = marcados.size < mostra.length; mostra.forEach(i => { tudo ? marcados.add(i) : marcados.delete(i); caixas.get(i).valor = tudo; }); contar(); } });
      const d = CA.ui.dialogo({ titulo: f.name, descricao: itens.length > 600 ? T`São ${U.num(itens.length)} arquivos. Aqui estão os primeiros 600.` : T('Escolha o que a IA deve ler.'), largura: 'm', classe: 'anx-zip-dialogo', foco: false, corpo: [el('div.anx-zip-topo', resumo, todosBt), lista, juntar], aoFechar: () => ok(res),
        acoes: [{ texto: T('Cancelar') }, { texto: T('Anexar'), tipo: 'principal', fazer: async () => { const sel = mostra.filter(i => marcados.has(i)); if (!sel.length) return false; res = await montar(sel); } }] });
      function contar() { const s = [...marcados], n = juntar.valor ? s.filter(i => !ehTexto(i)).length + (s.some(ehTexto) ? 1 : 0) : s.length, passa = n > vagas; resumo.textContent = passa ? T`Cabem mais ${vagas} anexos nesta mensagem` : s.length === 1 ? '1 escolhido' : s.length + ' escolhidos'; resumo.classList.toggle('demais', passa); todosBt.texto(marcados.size < mostra.length ? T('Marcar todos') : T('Desmarcar todos')); const b = U.$('.dialogo-pe .btn--principal', d.el); if (b) b.disabled = !s.length || passa; }
      async function montar(sel) {
        const r = [], textos = [], blob = (b, nome) => Object.assign(new Blob([b]), { name: nome });
        for (const i of sel) { if (i.tamanho > LIMITES.documento) { CA.ui.aviso(T`${i.nome.slice(comum)} é grande demais e ficou de fora.`, { tipo: 'erro' }); continue; } const b = await i.ler(); if (juntar.valor && ehTexto(i)) { const t = decodificar(b); if (!t.binario) { textos.push(`===== ${i.nome.slice(comum)} =====\n${t.texto}`); continue; } } r.push(blob(b, i.nome.slice(comum))); }
        if (textos.length) r.unshift(blob(textos.join('\n\n'), f.name.replace(/\.zip$/i, '') + '.txt')); return r;
      }
      contar();
    });
  }

  /* ================= visor =================
     Um item é {nome, mini, carregar() -> parte, legenda, acoes:[{texto, icone, fazer}]}. Parte solta vira item sozinha. */
  const itemDe = p => ({ parte: p, nome: rotuloDe(p), carregar: async () => { if (!p.dados) await CA.conversas?.hidratar?.([p]); return p; } });
  const extensao = m => ({ 'image/jpeg': 'jpg', 'image/svg+xml': 'svg' })[m] || String(m || '').split('/')[1] || 'bin';
  const blobDe = p => new Blob([deBase64(p.dados)], { type: p.mime });
  function nomeArquivo(p) { const n = String(p.nome || 'imagem').replace(/[\\/:*?"<>|\n]+/g, ' ').trim().slice(0, 80) || 'imagem'; return p.tipo === 'imagem' ? n.replace(/\.(jpe?g|png|webp|gif|heic|avif|bmp)$/i, '') + '.' + extensao(p.mime) : n; }
  const baixar = p => U.baixar(nomeArquivo(p), p.dados ? blobDe(p) : p.texto || '');
  async function copiarImagem(p) {
    if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') throw new Recado(T('Este navegador não copia imagens. Use Baixar.'));
    const png = (async () => { if (p.mime === 'image/png') return blobDe(p); const i = await abrirImagem(blobDe(p)); try { return await emBlob(pintar(i, i.l, i.a), 'image/png'); } finally { i.soltar(); } })(); await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
  }
  function imagensAoRedor(p) {
    const c = CA.conversas?.atual?.(), l = c ? CA.conversas.caminho(c).flatMap(n => n.partes || []).filter(x => x.tipo === 'imagem' && (x.dados || x.ref) && !x.perdido) : [], b = naBandeja().filter(x => x.tipo === 'imagem' && !x.lendo); return l.includes(p) ? l : b.includes(p) ? b : [p];
  }
  function ver(p, { lista, extras } = {}) {
    if (!p) return; if (p.tipo === 'audio') return verAudio(p); if (p.tipo !== 'imagem') return verDocumento(p);
    const l = (lista || imagensAoRedor(p)).map(x => x.carregar ? x : itemDe(x)); if (extras) l.forEach(x => { x.acoes = x.acoes || extras; }); return abrirLuz(l, Math.max(0, l.findIndex(x => x === p || x.parte === p)));
  }

  function abrirLuz(itens, i = 0) {
    const nome = el('span.anx-luz-nome'), conta = el('span.anx-luz-conta.tab'), pct = el('button.anx-luz-pct.tab', { type: 'button', 'aria-label': T('Voltar ao tamanho da tela'), 'data-dica': T('Voltar ao tamanho da tela'), onclick: () => zoomPara(1) }, '100%'), legenda = el('div.anx-luz-legenda'), barra = el('div.anx-luz-acoes'), trilho = el('div.anx-trilho'), palco = el('div.anx-palco', trilho), urls = [];
    const B = (ic, r, fn, c) => CA.ui.botaoIcone(ic, r, fn, { classe: c }), antes = B('seta-esquerda', T('Imagem anterior'), () => ir(i - 1, true), 'anx-luz-seta anx-luz-antes'), depois = B('seta-direita', T('Próxima imagem'), () => ir(i + 1, true), 'anx-luz-seta anx-luz-depois');
    const topo = el('div.anx-luz-topo', el('div.anx-luz-quem', nome, conta), el('div.anx-luz-zoom', B('menos', T('Diminuir'), () => zoomPara(z / 1.5)), pct, B('mais', T('Aumentar'), () => zoomPara(z * 1.5))), B('fechar', T('Fechar'), () => { d.fechar(); }));
    const quadros = itens.map(() => { const q = el('div.anx-quadro'); trilho.append(q); return q; }), postos = new Map(); let z = 1, x = 0, y = 0, fechado = false;
    async function por(k) {
      if (k < 0 || k >= itens.length || postos.has(k)) return; const it = itens[k], im = el('img', { alt: it.nome || T('Imagem'), draggable: 'false', src: it.mini || null }); postos.set(k, { im, parte: null }); quadros[k].append(im); if (!it.mini) im.classList.add('vindo');
      try { const p = await it.carregar(); if (fechado) return; if (!p || !p.dados) throw new Error(T('sem dados')); let u; try { u = URL.createObjectURL(blobDe(p)); urls.push(u); } catch (e) { u = `data:${p.mime};base64,${p.dados}`; } if (p.largura) { im.width = p.largura; im.height = p.altura; } im.onload = () => im.classList.remove('vindo'); im.src = u; postos.get(k).parte = p; if (k === i) escrever(); } catch (e) { im.remove(); quadros[k].append(el('p.anx-luz-falta', T('Esta imagem não está mais guardada neste navegador.'))); }
    }
    const atual = () => postos.get(i) || {}, macio = sim => { trilho.classList.toggle('macio', sim); atual().im?.classList.toggle('macio', sim); };
    function aplicar() { const { im } = atual(); if (im) im.style.transform = z === 1 ? '' : `translate3d(${x}px,${y}px,0) scale(${z})`; pct.textContent = Math.round(z * 100) + '%'; palco.classList.toggle('perto', z > 1); }
    function conter() { const { im } = atual(); if (!im) return; const mx = Math.max(0, (im.offsetWidth * z - palco.clientWidth) / 2), my = Math.max(0, (im.offsetHeight * z - palco.clientHeight) / 2); x = U.limitar(x, -mx, mx); y = U.limitar(y, -my, my); }
    const teto = () => { const { im } = atual(); return Math.max(4, im && im.offsetWidth ? (im.naturalWidth || 0) / im.offsetWidth * 3 : 4); };
    /* o ponto debaixo do dedo ou do mouse fica parado enquanto a imagem cresce */
    function zoomPara(nz, ponto, gesto) { nz = U.limitar(nz, 1, teto()); const r = palco.getBoundingClientRect(), px = ponto ? ponto.x - r.left - r.width / 2 : 0, py = ponto ? ponto.y - r.top - r.height / 2 : 0; x = px - (px - x) * nz / z; y = py - (py - y) * nz / z; z = nz; if (z === 1) x = y = 0; conter(); macio(!gesto); aplicar(); }
    function mover(dx = 0) { trilho.style.transform = `translate3d(calc(${-i * 100}% + ${dx}px),0,0)`; }
    function ir(k, suave) { k = U.limitar(k, 0, itens.length - 1); if (k !== i) { z = 1; x = y = 0; aplicar(); i = k; } macio(!!suave && !CA.amb.calmo); mover(); por(i); por(i + 1); por(i - 1); escrever(); }
    function escrever() {
      const it = itens[i], p = atual().parte; nome.textContent = it.nome || T('Imagem'); conta.textContent = [itens.length > 1 && T`${i + 1} de ${itens.length}`, p?.largura && `${p.largura} x ${p.altura}`].filter(Boolean).join(', '); antes.disabled = i === 0; depois.disabled = i === itens.length - 1; antes.hidden = depois.hidden = itens.length < 2; pct.textContent = Math.round(z * 100) + '%';
      legenda.replaceChildren(...(it.legenda ? [it.legenda] : [])); legenda.hidden = !it.legenda;
      const b = (texto, icone, fazer) => CA.ui.botao({ texto, icone, tipo: 'quieto', desligado: !p, fazer });
      barra.replaceChildren(b(T('Baixar'), 'baixar', () => baixar(p)), b(T('Copiar'), 'copiar', async () => { try { await copiarImagem(p); CA.sons?.tocar?.('ok'); CA.ui.aviso(T('Imagem copiada'), { tipo: 'ok' }); } catch (e) { CA.ui.aviso(e instanceof Recado ? e.message : T('O navegador não deixou copiar a imagem. Use Baixar.'), { tipo: 'erro' }); } }),
        ...(CA.marcar ? [b(T('Marcar para mudar'), 'alvo', async () => { await d.fechar(); CA.marcar.naImagem(`data:${p.mime};base64,${p.dados}`); })] : []),
        ...(it.acoes || [{ texto: T('Editar esta imagem'), icone: 'pincel', fazer: q => CA.estudioImagens.abrir({ referencia: q }) }]).map(a => b(a.texto, a.icone, async () => { await d.fechar(); a.fazer(p, it); })));
    }
    /* ----- gestos: arrastar troca de imagem, pinça aproxima, puxar para baixo fecha ----- */
    const dedos = new Map(); let g = null, toqueEm = 0, andou = false;
    const meio = () => { const [a, b] = [...dedos.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
    palco.addEventListener('pointerdown', e => { if (e.button || e.target.closest('button')) return; try { palco.setPointerCapture(e.pointerId); } catch (x2) { /* sem captura */ } dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); andou = dedos.size > 1; macio(false); if (dedos.size === 2) { const m = meio(); g = { pinca: true, d: m.d, z }; } else g = { x0: e.clientX, y0: e.clientY, x, y, t: performance.now(), modo: '', alvo: e.target }; });
    palco.addEventListener('pointermove', e => {
      if (!dedos.has(e.pointerId) || !g) return; dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (g.pinca) { if (dedos.size > 1) { const m = meio(); zoomPara(g.z * m.d / g.d, m, true); } return; }
      const dx = e.clientX - g.x0, dy = e.clientY - g.y0; if (!andou && Math.hypot(dx, dy) < 6) return; andou = true;
      if (z > 1) { x = g.x + dx; y = g.y + dy; conter(); aplicar(); return; } if (!g.modo) g.modo = Math.abs(dy) > Math.abs(dx) * 1.2 && dy > 0 ? 'fechar' : 'trocar';
      if (g.modo === 'fechar') { palco.style.transform = `translateY(${Math.max(0, dy)}px)`; d.el.style.setProperty('--sumindo', String(U.limitar(dy / 400, 0, .8))); } else if (itens.length > 1) mover((i === 0 && dx > 0) || (i === itens.length - 1 && dx < 0) ? dx / 4 : dx);
    });
    const soltar = (e, cancelou2) => {
      if (!dedos.delete(e.pointerId)) return; if (dedos.size) { const [q] = dedos.values(); g = { x0: q.x, y0: q.y, x, y, t: performance.now(), modo: 'trocar' }; return; } const f = g; g = null; if (!f || f.pinca) return; const dx = e.clientX - f.x0, dy = e.clientY - f.y0, v = dx / Math.max(1, performance.now() - f.t);
      if (f.modo === 'fechar') { if (!cancelou2 && dy > 110) { d.fechar(); return; } palco.style.transform = ''; d.el.style.removeProperty('--sumindo'); }
      if (f.modo === 'trocar' && z === 1) { ir(cancelou2 ? i : dx < -palco.clientWidth * .22 || v < -.45 ? i + 1 : dx > palco.clientWidth * .22 || v > .45 ? i - 1 : i, true); return; }
      if (andou || cancelou2) return; const t = performance.now();
      if (t - toqueEm < 320) { toqueEm = 0; zoomPara(z > 1 ? 1 : 2.5, { x: e.clientX, y: e.clientY }); } else { toqueEm = t; if (f.alvo && f.alvo.tagName !== 'IMG' && z === 1 && e.pointerType === 'mouse') d.fechar(); }
    };
    palco.addEventListener('pointerup', e => soltar(e)); palco.addEventListener('pointercancel', e => soltar(e, true));
    palco.addEventListener('wheel', e => { e.preventDefault(); zoomPara(z * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0022)), { x: e.clientX, y: e.clientY }, true); }, { passive: false });
    const d = CA.ui.dialogo({ rotulo: T('Imagem'), classe: 'anx-luz', largura: 'gg', foco: false, corpo: el('div.anx-luz-dentro', topo, palco, antes, depois, el('div.anx-luz-pe', legenda, barra)), aoFechar: () => { fechado = true; urls.forEach(u => URL.revokeObjectURL(u)); } });
    d.el.addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; const f = { ArrowLeft: () => ir(i - 1, true), ArrowRight: () => ir(i + 1, true), '+': () => zoomPara(z * 1.5), '=': () => zoomPara(z * 1.5), '-': () => zoomPara(z / 1.5), 0: () => zoomPara(1) }[e.key]; if (f) { e.preventDefault(); f(); } });
    ir(i); return { ...d, ir, get indice() { return i; }, get zoom() { return z; } };
  }

  /* ----- documento: o texto que a IA recebe ----- */
  const LINGUAGEM = { js: 'js', mjs: 'js', cjs: 'js', jsx: 'jsx', ts: 'ts', tsx: 'tsx', css: 'css', scss: 'scss', html: 'html', htm: 'html', svg: 'xml', xml: 'xml', json: 'json', py: 'python', java: 'java', kt: 'kotlin', c: 'c', h: 'c', cpp: 'cpp', cs: 'csharp', go: 'go', rs: 'rust', php: 'php', rb: 'ruby', sh: 'bash', bat: 'dos', ps1: 'powershell', sql: 'sql', yml: 'yaml', yaml: 'yaml', lua: 'lua', luau: 'lua', gd: 'gdscript', swift: 'swift', vue: 'html', svelte: 'html' };
  const planilhaDe = p => icone(p) === 'planilha';
  function lerCsv(t, sep) {      // aspas, quebra de linha dentro da célula e o ponto e vírgula do Excel brasileiro
    if (!sep) { const l = t.slice(0, 4000).split('\n').slice(0, 5).join('\n'); sep = [';', '\t', ',', '|'].map(s => [l.split(s).length, s]).sort((a, b) => b[0] - a[0])[0][1]; }
    const r = []; let l = [], c = '', a = false; for (let i = 0; i < t.length && r.length < 2000; i++) { const x = t[i]; if (a) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else a = false; } else c += x; } else if (x === '"' && !c) a = true; else if (x === sep) { l.push(c); c = ''; } else if (x === '\n') { l.push(c); r.push(l); l = []; c = ''; } else c += x; } if (c || l.length) { l.push(c); r.push(l); } return r;
  }
  function tabelaDe(linhas) {
    const [cab = [], ...resto] = linhas, n = Math.min(60, Math.max(1, ...linhas.slice(0, 200).map(l => l.length))), cols = Array.from({ length: n }, (_, i) => ({ id: i, nome: cab[i] || '' })), t = CA.ui.tabela({ colunas: cols, linhas: resto.slice(0, 300), rotulo: T('Conteúdo da planilha') });
    return el('div.pilha', t, resto.length > 300 && el('p.campo-dica', T`Aqui estão as primeiras 300 linhas. A IA recebe todas as que foram lidas.`));
  }
  function conteudo(p) {
    const t = p.texto || '', e = ext(p.nome);
    if (planilhaDe(p) && CA.ui.tabela) { if (/^(csv|tsv)$/.test(e) || !/^## Planilha: /.test(t)) return tabelaDe(lerCsv(t, e === 'tsv' ? '\t' : '')); const abas = t.split(/^## Planilha: /m).slice(1).map((s, i) => { const k = s.indexOf('\n'); return { id: 'a' + i, nome: s.slice(0, k), linhas: s.slice(k + 1).trim().split('\n').map(l => l.split('\t')) }; }); return abas.length === 1 ? tabelaDe(abas[0].linhas) : CA.ui.abas(abas.map(a => ({ id: a.id, nome: a.nome, montar: c => { c.append(tabelaDe(a.linhas)); } })), { rotulo: T('Planilhas') }); }
    if (ehPdf(p) && /^\[Página \d+\]$/m.test(t)) { const pg = t.split(/^\[Página (\d+)\]\n/m).slice(1), c = el('div.anx-paginas'); let k = 0; const mais = () => { for (let n = 0; n < 30 && k < pg.length; n++, k += 2) c.append(el('section.anx-pagina', el('h3', T('Página ') + pg[k]), el('div.anx-texto', pg[k + 1].trim()))); if (k < pg.length) { const b = CA.ui.botao({ texto: T('Mostrar mais páginas'), tam: 'p', fazer: () => { b.remove(); mais(); } }); c.append(b); } }; mais(); return c; }
    if (t.length < 150000 && CA.markdown?.renderizar) {
      if (LINGUAGEM[e]) { const cerca = '`'.repeat(Math.max(3, ...(t.match(/`+/g) || []).map(s => s.length + 1))), c = el('div.prosa'); CA.markdown.renderizar(cerca + LINGUAGEM[e] + '\n' + t + '\n' + cerca, c); return c; }
      if (/^(md|markdown|ipynb)$/.test(e) || OFFICE.test(e)) { const c = el('div.prosa.anx-prosa'); CA.markdown.renderizar(t, c); return c; }
    }
    const c = el('div.anx-texto', t.slice(0, 120000)); if (t.length <= 120000) return c; const b = CA.ui.botao({ texto: T('Mostrar o resto'), tam: 'p', fazer: () => { c.textContent = t; b.remove(); } }); return el('div.pilha', c, b);
  }
  const NOTAS = { ruim: T('As letras deste PDF saem trocadas quando tiro o texto. Use um modelo que lê PDF, como os da OpenAI, Claude ou Gemini.'), vazio: T('Este PDF não tem texto por dentro, só imagem, como documento digitalizado. Use um modelo que lê PDF ou mande as páginas como imagem.'), cifrado: T('Este PDF está protegido por senha e não consigo tirar o texto. Salve uma cópia sem proteção e mande de novo.') };
  async function verDocumento(p) {
    if (p.lendo) return; if (!p.dados && p.ref) await CA.conversas?.hidratar?.([p]); const nota = p.cifrado ? NOTAS.cifrado : ehPdf(p) ? NOTAS[p.qualidade] || (p.qualidade === 'parcial' ? T('Parte deste PDF é imagem ou tem letras que não saíram. Modelos que não leem PDF recebem só o que está aqui embaixo.') : '') : '';
    const m = CA.motor?.modelo?.(), inteiro = ehPdf(p) && p.dados && m?.info?.pdf, desc = [p.paginas && (p.paginas === 1 ? T('1 página') : p.paginas + T(' páginas')), p.tamanho && U.tamanho(p.tamanho), p.texto && T`perto de ${U.curto(tokens(p))} tokens`].filter(Boolean).join(', '), nb = naBandeja().includes(p);
    const corpo = [nota && el('p.anx-nota', CA.icone('alerta', 16), el('span', nota)), !nota && ehPdf(p) && el('p.campo-dica', inteiro ? T('Este modelo recebe o PDF inteiro, com imagens. Abaixo está o texto que ele contém.') : T('Este é o texto que o modelo recebe.')), p.cortado && el('p.campo-dica', T('O arquivo era longo e entrou só o começo.')), p.texto ? conteudo(p) : !nota && el('p.t2', T('Não há texto para mostrar.'))].filter(Boolean);
    return CA.ui.dialogo({ titulo: rotuloDe(p), descricao: desc, largura: planilhaDe(p) ? 'gg' : 'g', classe: 'anx-doc', foco: false, corpo, acoes: [
      nb && p.texto && /^Texto colado/.test(p.nome) && { texto: T('Colar como texto'), fazer: () => { CA.compositor.tirarParte(p); CA.compositor.inserir(p.texto); } },
      ehPdf(p) && p.dados && { texto: T('Abrir o PDF'), icone: 'externo', fazer: () => { const u = URL.createObjectURL(blobDe(p)); if (!window.open(u, '_blank')) baixar(p); setTimeout(() => URL.revokeObjectURL(u), 60000); return false; } },
      (p.dados || !OFFICE.test(ext(p.nome))) && { texto: T('Baixar'), icone: 'baixar', fazer: () => { baixar(p); return false; } },
      p.texto && { texto: T('Copiar texto'), icone: 'copiar', tipo: 'principal', fazer: async () => { await CA.ui.copiar(p.texto); return false; } }].filter(Boolean) });
  }
  function verAudio(p) {
    const u = p.dados ? URL.createObjectURL(blobDe(p)) : '', texto = el('div.anx-texto', { hidden: !p.texto }, p.texto || ''), estado = el('p.campo-dica', { role: 'status' });
    return CA.ui.dialogo({ titulo: rotuloDe(p), descricao: U.tamanho(p.tamanho), largura: 'm', corpo: [u && el('audio.anx-audio', { controls: true, src: u }), estado, texto].filter(Boolean), aoFechar: () => u && URL.revokeObjectURL(u), acoes: [p.dados && { texto: T('Baixar'), icone: 'baixar', fazer: () => { baixar(p); return false; } }, !p.texto && ouvinteDeArquivo() && { texto: T('Transcrever'), tipo: 'principal', fazer: async (c, b) => { try { texto.textContent = await transcrever(p, { aoAndar: a => { estado.textContent = a.texto; } }); texto.hidden = false; estado.textContent = ''; b.hidden = true; if (naBandeja().includes(p)) redesenhar(p); } catch (e) { estado.textContent = e instanceof Recado ? e.message : e.mensagem || T('A transcrição falhou. Tente de novo.'); } return false; } }].filter(Boolean) });
  }

  /* ================= estúdio de imagens ================= */
  const PROPORCOES = [['1:1', T('Quadrada'), 1024, 1024], ['3:4', T('Retrato'), 768, 1024], ['4:3', T('Paisagem'), 1024, 768], ['9:16', T('Celular'), 720, 1280], ['16:9', T('Tela'), 1280, 720]];
  const ESTILOS = [
    [T('Foto'), 'Fotografia com luz natural de fim de tarde, lente de 50 mm, fundo levemente desfocado e cores reais.'], [T('Produto'), 'Foto de produto sobre fundo liso e claro, luz suave vindo do lado, sombra curta e nítida, sem objetos em volta.'], [T('Comida'), 'Foto de comida vista de cima, prato no centro, mesa de madeira gasta e luz de janela.'],
    [T('Aquarela'), 'Aquarela em papel texturizado, bordas soltas, poucas cores e bastante branco do papel aparecendo.'], [T('Nanquim'), 'Desenho a nanquim com traço de espessura variada, sombra em hachura e fundo de papel limpo.'], [T('Livro infantil'), 'Ilustração de livro infantil em guache, formas arredondadas, cores quentes e personagens expressivos.'],
    [T('Cartaz'), 'Cartaz em serigrafia com três cores chapadas, formas grandes e pequenas falhas de tinta.'], [T('Maquete 3D'), 'Maquete 3D de massinha fosca, cantos arredondados, luz de estúdio macia, vista de cima em diagonal.'], [T('Pixel art'), 'Pixel art de 16 bits, paleta curta, contornos firmes e pixels bem visíveis.'], [T('Símbolo'), 'Símbolo de marca em uma cor só, formas geométricas simples, centralizado em fundo branco e sem texto.']
  ];
  const IDEIAS = [T('Um barco de pesca no rio Uruguai ao amanhecer, com neblina baixa'), T('A fachada de um mercado de bairro com caixas de laranja na calçada'), T('Uma xícara de café ao lado de um notebook, numa mesa perto da janela')];
  const E = { itens: [], carregou: null, trabalhos: [], form: { texto: '', estilo: '', refs: [] }, tela: null };
  const prefE = () => CA.prefs.get('estudio', {}) || {}, guardarPref = o => CA.prefs.set('estudio', { ...prefE(), ...o }), semDados = i => { const { dados, ...r } = i; return r; };
  const carregarItens = () => E.carregou || (E.carregou = CA.db.todos('imagens').then(l => { E.itens = (l || []).map(semDados).sort((a, b) => b.criado - a.criado); return E.itens; }).catch(() => { E.carregou = null; return []; }));
  const obter = id => CA.db.get('imagens', id), parteDe = i => ({ tipo: 'imagem', mime: i.mime, dados: i.dados, nome: nomeCurto(i), largura: i.largura, altura: i.altura });
  const nomeCurto = i => { const t = String(i.texto || T('Imagem')).replace(/\s+/g, ' ').trim(); return t.length > 60 ? t.slice(0, 60).replace(/\s\S*$/, '') : t; };

  const ehDeImagem = i => i && (i.tipo === 'imagem' || i.imagem === true), demoImagem = () => (P()?.get('demo')?.modelosReserva || []).map(m => ({ provId: 'demo', modelo: m.id, info: P().modeloInfo('demo', m.id), demo: true })).filter(m => m.info.tipo === 'imagem');
  /* só quem está conectado e cria imagem; a demonstração entra sempre, no fim */
  function modelosImagem() {
    const r = []; for (const p of P()?.conectados?.() || []) { if (p.id === 'demo') continue; const ids = new Set((p.modelosReserva || []).map(m => m.id)); for (const m of vivos.get(p.id) || []) ids.add(m); for (const id of ids) { const info = P().modeloInfo(p.id, id); if (ehDeImagem(info)) r.push({ provId: p.id, modelo: id, info, demo: false }); } } return [...r, ...demoImagem()];
  }
  const vivos = new Map();
  async function buscarVivos() { let mudou = false; await Promise.all((P()?.conectados?.() || []).filter(p => p.id !== 'demo' && p.recursos?.gerarImagem).map(async p => { try { const l = (await P().modelos(p.id)).filter(ehDeImagem).map(m => m.id); if (l.length !== (vivos.get(p.id) || []).length) { vivos.set(p.id, l); mudou = true; } } catch (e) { /* fica com a reserva */ } })); return mudou; }
  function escolhido() { const l = modelosImagem(), p = prefE().modelo; return l.find(m => p && m.provId === p.provId && m.modelo === p.modelo && (!m.demo || !l.some(x => !x.demo))) || l.find(m => m.info.recomendado && !m.demo) || l[0] || null; }

  async function medir(img) {      // tamanho real e miniatura leve para a galeria
    try { const i = await abrirImagem(new Blob([deBase64(img.dados)], { type: img.mime })); try { const k = Math.min(1, 560 / Math.min(i.l, i.a)), b = await emBlob(pintar(i, i.l * k, i.a * k, true), 'image/jpeg', .82); return { largura: i.l, altura: i.a, mini: `data:${b.type || 'image/jpeg'};base64,${await U.base64(b)}` }; } finally { i.soltar(); } } catch (e) { return { mini: '' }; }
  }
  /* Um pedido por imagem: cada uma aparece quando fica pronta e pode ser cancelada sozinha */
  function gerar({ texto, estilo = '', provId, modelo, proporcao = '1:1', qtd = 1, referencias = [], origem = null } = {}) {
    texto = String(texto || '').trim(); if (!provId || !modelo) { const m = escolhido(); if (m) ({ provId, modelo } = m); } const r = [];
    for (let n = 0; n < U.limitar(qtd, 1, 4); n++) { const t = { id: U.uid('g'), criado: Date.now() + n, estado: 'gerando', texto, estilo, provId, modelo, proporcao, referencias, origem, erro: '' }; E.trabalhos.unshift(t); r.push(rodar(t)); } E.tela?.pintar(); return r;
  }
  async function rodar(t) {
    t.ctrl = new AbortController(); t.estado = 'gerando'; t.erro = ''; t.desde = performance.now(); const pr = PROPORCOES.find(p => p[0] === t.proporcao) || PROPORCOES[0], prov = P().get(t.provId), pedido = [t.texto, t.estilo].filter(Boolean).join('\n\n');
    try {
      const tamanho = prov?.familia === 'compativel' && t.provId !== 'openrouter' ? `${pr[2]}x${pr[3]}` : t.proporcao;      // quem segue o formato da OpenAI só entende pixels
      const l = await P().gerarImagem({ provId: t.provId, modelo: t.modelo, texto: pedido, tamanho, sinal: t.ctrl.signal, imagens: t.referencias }), img = l[0], info = P().modeloInfo(t.provId, t.modelo), uso = l.map(x => x.uso).find(Boolean), custo = uso?.custo ?? (info.gratis ? 0 : null);
      const item = { id: U.uid('i'), criado: Date.now(), texto: t.texto, estilo: t.estilo, provId: t.provId, modelo: t.modelo, modeloNome: info.nome, proporcao: t.proporcao, mime: img.mime || 'image/png', dados: img.dados, largura: pr[2], altura: pr[3], mini: '', custo, ms: Math.round(performance.now() - t.desde), origem: t.origem, ...(await medir(img)) };
      await carregarItens(); try { await CA.db.por('imagens', item); } catch (e) { CA.ui?.aviso?.(T('Não coube guardar a imagem neste navegador. Baixe agora e apague algumas antigas.'), { tipo: 'erro', ms: 14000, acao: { texto: T('Baixar'), fazer: () => baixar(parteDe(item)) } }); }
      if (t.provId !== 'demo' && uso) { const u = { id: U.uid('u'), quando: Date.now(), provId: t.provId, modelo: t.modelo, entrada: uso.entrada || 0, cache: uso.cache || 0, saida: uso.saida || 0, custo: uso.custo ?? null, tipo: 'imagem', estimado: false, conv: null }; CA.db.por('uso', u).catch(() => {}); bus.emit('uso', u); }
      E.trabalhos = E.trabalhos.filter(x => x !== t); const m = semDados(item); E.itens.unshift(m); E.tela?.pintar(m.id); if (!E.trabalhos.some(x => x.estado === 'gerando')) CA.sons?.tocar?.('chegou');
      if (!E.tela) CA.ui?.aviso?.(T('Sua imagem ficou pronta'), { tipo: 'ok', acao: { texto: T('Ver'), fazer: () => abrirEstudio() } }); else CA.ui?.anunciar?.(T('Imagem pronta')); return m;
    } catch (e) {
      if (t.ctrl.signal.aborted || e?.codigo === 'cancelado') E.trabalhos = E.trabalhos.filter(x => x !== t); else { t.estado = 'erro'; t.erro = e?.mensagem || T('A imagem não saiu. Tente de novo.'); if (!e?.codigo) console.error('[imagens]', e); if (!E.tela) CA.ui?.aviso?.(T('Uma imagem não saiu: ') + t.erro, { tipo: 'erro', acao: { texto: T('Ver'), fazer: () => abrirEstudio() } }); }
      E.tela?.pintar(); return null;
    }
  }
  async function apagar(id) {
    const g = await obter(id), m = E.itens.find(i => i.id === id); await CA.db.tirar('imagens', id); E.itens = E.itens.filter(i => i.id !== id); E.tela?.pintar();
    return async () => { if (!g) return; await CA.db.por('imagens', g); if (!E.itens.some(i => i.id === id)) E.itens = [...E.itens, m || semDados(g)].sort((a, b) => b.criado - a.criado); E.tela?.pintar(id); };
  }
  function abrirEstudio({ texto, referencia } = {}) {
    if (texto != null) E.form.texto = texto; if (referencia) E.form.refs = [referencia]; if (CA.casca?.vistaAtual?.() === 'imagens' && E.tela) { E.tela.preencher(!!referencia); return true; } return CA.casca?.mostrarVista?.('imagens', { editar: !!referencia });
  }

  function montarEstudio(caixa, args = {}) {
    const F = E.form; let vivo = true, colunas = 0; const cartoes = new Map(), gotas = new Set();
    /* ----- formulário ----- */
    const campo = CA.ui.campo({ rotulo: T('O que você quer ver'), linhas: 4, valor: F.texto, lugar: T('Descreva a cena, a luz e o enquadramento'), aoMudar: v => { F.texto = v; ligar(); } }); campo.entrada.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); criar(); } });
    const estiloTexto = el('p.est-estilo-texto', { hidden: true, 'aria-live': 'polite' }), chips = ESTILOS.map(([n, t]) => CA.ui.chip({ texto: n, marcado: F.estilo === t, fazer: () => { F.estilo = F.estilo === t ? '' : t; CA.sons?.tocar?.('clique'); pintarEstilo(true); } }));
    function pintarEstilo(mexeu) { chips.forEach((c, i) => c.marcar(ESTILOS[i][1] === F.estilo)); estiloTexto.hidden = !F.estilo; estiloTexto.textContent = F.estilo; if (mexeu && F.estilo) CA.mov?.entrar?.(estiloTexto, 'suave'); }
    let prop = PROPORCOES.some(p => p[0] === prefE().proporcao) ? prefE().proporcao : '1:1'; const nomeG = U.uid('p');
    const props = el('div.est-props', { role: 'radiogroup', 'aria-label': T('Proporção') }, PROPORCOES.map(([v, n, l, a]) => { const k = 26 / Math.sqrt(l * a), r = el('input', { type: 'radio', name: nomeG, value: v, checked: v === prop }); r.addEventListener('change', () => { prop = v; guardarPref({ proporcao: v }); }); return el('label.est-prop', { title: v }, r, el('span.est-forma', el('i', { style: { width: Math.round(l * k) + 'px', height: Math.round(a * k) + 'px' } })), el('span.est-prop-nome', n)); }));
    const qtd = CA.ui.escolha({ rotulo: T('Quantas'), tam: 'p', opcoes: [1, 2, 3, 4].map(n => ({ valor: n, nome: String(n) })), valor: U.limitar(+prefE().qtd || 1, 1, 4), aoMudar: v => { guardarPref({ qtd: v }); ligar(); } });
    const chaveM = m => m ? m.provId + '|' + m.modelo : ''; let atual = escolhido();
    const modelo = CA.ui.selecao({ rotulo: T('Modelo'), opcoes: () => modelosImagem().map(m => ({ valor: chaveM(m), nome: m.demo ? T('Demonstração') : m.info.nome, descricao: m.demo ? T('Desenho simples feito no seu navegador') : m.info.resumo, grupo: m.demo ? T('Sem chave') : P().get(m.provId).nome })), valor: chaveM(atual), aoMudar: v => { atual = modelosImagem().find(m => chaveM(m) === v); guardarPref({ modelo: { provId: atual.provId, modelo: atual.modelo } }); ligar(); } });
    const notaModelo = el('p.campo-dica'), refs = el('div.est-refs'), botao = CA.ui.botao({ texto: T('Criar imagem'), tipo: 'principal', tam: 'g', largo: true, fazer: () => { criar(); } });
    async function juntarRefs(fs) { for (const f of fs) { if (F.refs.length >= 4) { CA.ui.aviso(T('Cabem até 4 imagens de referência')); break; } try { const p = f.tipo ? f : await ler(f); if (p.tipo !== 'imagem') throw new Recado(T('Use uma imagem como referência.')); F.refs.push(p); } catch (e) { CA.ui.aviso(e instanceof Recado ? e.message : T('Não consegui abrir esta imagem.'), { tipo: 'erro' }); } } pintarRefs(); ligar(); }
    function pintarRefs() {
      const pode = atual && aceitaReferencia(atual.provId, atual.modelo); refs.replaceChildren(...F.refs.map((p, i) => el('div.est-ref', el('img', { src: `data:${p.mime};base64,${p.dados}`, alt: T('Referência ') + (i + 1) }), el('button.cmp-anexo-tirar', { type: 'button', 'aria-label': T('Tirar referência ') + (i + 1), onclick: () => { F.refs = F.refs.filter(x => x !== p); pintarRefs(); ligar(); } }, CA.icone('fechar', 14)))),
        ...(F.refs.length < 4 && (pode || F.refs.length) ? [CA.ui.botao({ texto: F.refs.length ? T('Outra') : T('Juntar uma imagem de referência'), icone: 'imagem', tipo: F.refs.length ? 'padrao' : 'quieto', tam: 'p', fazer: async () => { juntarRefs(await U.escolherArquivo({ aceita: 'image/*', varios: true })); } })] : []));
    }
    function ligar() {
      const pode = atual && aceitaReferencia(atual.provId, atual.modelo), sobra = F.refs.length && !pode; botao.desligar(!atual || !F.texto.trim() || !!sobra); botao.texto(F.refs.length ? (qtd.valor > 1 ? T`Criar ${qtd.valor} versões` : T('Editar imagem')) : qtd.valor > 1 ? T`Criar ${qtd.valor} imagens` : T('Criar imagem'));
      campo.entrada.placeholder = F.refs.length ? T('O que muda nesta imagem? Ex.: deixe o céu nublado e mantenha o resto') : T('Descreva a cena, a luz e o enquadramento'); notaModelo.classList.toggle('est-alerta', !!sobra);
      notaModelo.textContent = !atual ? T('Nenhum modelo de imagem disponível.') : sobra ? (atual.demo ? T('A demonstração não edita imagens. Conecte OpenAI, Gemini ou OpenRouter, ou tire a referência.') : T`${atual.info.nome} não edita imagens. Troque de modelo ou tire a referência.`) : atual.demo ? T('Nenhuma IA participa. Serve para você ver como a tela funciona.') : atual.info.gratis ? T('Sem custo neste modelo.') : T`Cada imagem é cobrada na sua conta ${P().uteis?.nomes?.(P().get(atual.provId))?.de || ''}.`;
    }
    async function criar() {
      if (botao.disabled) { campo.entrada.focus(); return; } if (!atual.demo && CA.uso?.podeGastar && !(await CA.uso.podeGastar({}))) return; CA.sons?.tocar?.('enviar'); gerar({ texto: F.texto, estilo: F.estilo, provId: atual.provId, modelo: atual.modelo, proporcao: prop, qtd: qtd.valor, referencias: F.refs.slice(), origem: F.refs[0]?.origem || null }); if (CA.amb.celular) galeria.scrollIntoView({ behavior: CA.amb.calmo ? 'auto' : 'smooth', block: 'start' });
    }

    /* ----- galeria ----- */
    const conta = el('p.est-conta.tab'), galeria = el('div.est-galeria'), nada = el('div.est-nada'), lado = el('div.est-lado', conta, nada, galeria);
    const acoesDe = i => [{ nome: T('Usar na conversa'), icone: 'conversa', fazer: () => usar(i) }, { nome: T('Editar'), icone: 'pincel', descricao: T('Mudar algo nesta imagem'), fazer: () => editar(i) }, { nome: T('Variar'), icone: 'varinha', descricao: T('Outra parecida com esta'), fazer: () => variar(i) }, { nome: T('Repetir o pedido'), icone: 'refazer', descricao: T('Mesma descrição, imagem nova'), fazer: () => repetir(i) }, '-', { nome: T('Baixar'), icone: 'baixar', fazer: async () => { const g = await obter(i.id); if (g) baixar(parteDe(g)); } }, { nome: T('Copiar descrição'), icone: 'copiar', fazer: () => { CA.ui.copiar(i.texto); } }, '-', { nome: T('Apagar'), icone: 'lixo', perigo: true, fazer: () => tirar(i) }];
    async function usar(i) { const g = await obter(i.id); if (!g) return; CA.casca.mostrarConversa(); CA.compositor.adicionarParte(parteDe(g)); CA.compositor.focar(); }
    async function editar(i) { const g = await obter(i.id); if (!g) return; F.refs = [{ ...parteDe(g), origem: i.id }]; F.texto = ''; F.estilo = ''; preencher(true); }
    const modeloDe = i => modelosImagem().find(m => m.provId === i.provId && m.modelo === i.modelo) || atual;
    async function variar(i) { const m = modeloDe(i), g = await obter(i.id); if (!m || !g) return; const ref = aceitaReferencia(m.provId, m.modelo); gerar({ texto: ref ? T`Faça uma variação desta imagem. Mantenha o assunto e o estilo, mude o enquadramento e os detalhes.\nDescrição original: ${i.texto}` : i.texto, estilo: i.estilo, provId: m.provId, modelo: m.modelo, proporcao: i.proporcao, referencias: ref ? [parteDe(g)] : [], origem: i.id }); }
    function repetir(i) { const m = modeloDe(i); if (m) gerar({ texto: i.texto, estilo: i.estilo, provId: m.provId, modelo: m.modelo, proporcao: i.proporcao, origem: i.origem }); }
    async function tirar(i) { const desfazer = await apagar(i.id); CA.ui.aviso(T('Imagem apagada'), { acao: { texto: T('Desfazer'), fazer: desfazer } }); }
    const legendaDe = i => el('div.est-legenda', el('p', i.texto), i.estilo && el('p.t2', i.estilo), el('p.est-ficha.tab', [i.modeloNome, i.custo ? U.usd(i.custo) : i.custo === 0 ? T('Sem custo') : null, U.dataCurta(i.criado)].filter(Boolean).join(', ')));
    function abrirItem(i) { const l = E.itens.map(x => ({ id: x.id, nome: nomeCurto(x), mini: x.mini, legenda: legendaDe(x), carregar: async () => { const g = await obter(x.id); return g && parteDe(g); }, acoes: [{ texto: T('Editar'), icone: 'pincel', fazer: () => editar(x) }, { texto: T('Usar na conversa'), icone: 'conversa', fazer: () => usar(x) }] })); abrirLuz(l, Math.max(0, E.itens.indexOf(i))); }
    function cartao(i) {
      const mais = CA.ui.botaoIcone('mais-opcoes', T('Mais opções'), (e, b) => { CA.ui.menu(b, acoesDe(i), { alinhar: 'fim' }); }, { tam: 'p' }), im = el('img', { src: i.mini || null, alt: '', loading: 'lazy', decoding: 'async' }); if (!i.mini) obter(i.id).then(g => { if (g) im.src = `data:${g.mime};base64,${g.dados}`; });
      return el('figure.est-cartao', { dataset: { id: i.id } }, el('button.est-foto', { type: 'button', 'aria-label': T('Ver imagem: ') + nomeCurto(i), style: { 'aspect-ratio': `${i.largura} / ${i.altura}`, aspectRatio: `${i.largura} / ${i.altura}` }, onclick: () => abrirItem(i), oncontextmenu: e => CA.ui.menuContexto(e, acoesDe(i)) }, im), el('figcaption.est-pe', el('span.est-texto', i.texto), mais));
    }
    function espera(t) {
      const p = PROPORCOES.find(x => x[0] === t.proporcao), n = el('div.est-cartao.est-espera', { dataset: { id: t.id } }), folha = el('div.est-folha', { style: { aspectRatio: `${p[2]} / ${p[3]}` } }); n.append(folha, el('p.est-pe', el('span.est-texto', t.texto))); n.t = t;
      n.atualizar = () => {
        if (n.estado === t.estado) return; n.estado = t.estado; soltarGota(n); n.classList.toggle('erro', t.estado === 'erro');
        if (t.estado === 'gerando') { const c = el('span.est-gota'), rel = el('span.est-tempo.tab', T('Desenhando')); folha.replaceChildren(el('div.est-dentro', { role: 'status' }, c, rel), CA.ui.botaoIcone('fechar', T('Cancelar esta imagem'), () => t.ctrl.abort(), { tam: 'p', classe: 'est-cancelar' })); if (CA.Gota) { try { n.gota = new CA.Gota(c, { tam: 40, estado: 'pensando' }); gotas.add(n); } catch (e) { /* segue sem o símbolo */ } } const bater = () => { if (!vivo || t.estado !== 'gerando') return; const s = Math.round((performance.now() - t.desde) / 1000); rel.textContent = s > 4 ? T`Desenhando, ${s} s` : T('Desenhando'); n.relogio = setTimeout(bater, 1000); }; bater(); }
        else folha.replaceChildren(el('div.est-dentro', { role: 'alert' }, CA.icone('alerta', 20), el('p', t.erro), el('div.est-erro-acoes', CA.ui.botao({ texto: T('Tentar de novo'), tam: 'p', fazer: () => { rodar(t); pintar(); } }), CA.ui.botao({ texto: T('Tirar'), tipo: 'quieto', tam: 'p', fazer: () => { E.trabalhos = E.trabalhos.filter(x => x !== t); pintar(); } }))));
      }; return n;
    }
    function soltarGota(n) { clearTimeout(n.relogio); if (n.gota) { try { n.gota.destruir(); } catch (e) { /* já foi */ } n.gota = null; gotas.delete(n); } }
    const altura = n => n.t ? (([, , l, a]) => a / l)(PROPORCOES.find(x => x[0] === n.t.proporcao)) : n.razao;
    /* Cada imagem entra na coluna mais curta. A altura vem da proporção, então nada pula quando a foto carrega. */
    function arrumar(forcar) {
      const w = galeria.clientWidth || 640, n = U.limitar(Math.floor((w + 16) / 216), w < 260 ? 1 : 2, 6), todosN = [...E.trabalhos.map(t => cartoes.get(t.id)), ...E.itens.map(i => cartoes.get(i.id))].filter(Boolean); if (!forcar && n === colunas) return; colunas = n;
      const cs = Array.from({ length: n }, () => ({ h: 0, l: [] })); for (const c of todosN) { const m = cs.reduce((a, b) => b.h < a.h - .001 ? b : a); m.l.push(c); m.h += altura(c) + .28; }
      const por = () => { while (galeria.children.length > n) galeria.lastChild.remove(); while (galeria.children.length < n) galeria.append(el('div.est-coluna')); cs.forEach((c, i) => { const col = galeria.children[i]; if (c.l.length !== col.children.length || c.l.some((x, k) => col.children[k] !== x)) col.replaceChildren(...c.l); }); }; CA.mov?.flip && vivo ? CA.mov.flip(por, todosN.filter(x => x.isConnected)) : por();
    }
    function pintar(novo) {
      if (!vivo) return; const ids = new Set([...E.trabalhos, ...E.itens].map(x => x.id)); for (const [id, n] of cartoes) if (!ids.has(id)) { soltarGota(n); n.remove(); cartoes.delete(id); }
      for (const t of E.trabalhos) { if (!cartoes.has(t.id)) { const n = espera(t); cartoes.set(t.id, n); } cartoes.get(t.id).atualizar(); } for (const i of E.itens) if (!cartoes.has(i.id)) { const n = cartao(i); n.razao = i.altura / i.largura || 1; if (i.id === novo) n.classList.add('revela'); cartoes.set(i.id, n); }
      arrumar(true); const q = E.itens.length; conta.hidden = !q; conta.textContent = (q === 1 ? '1 imagem, guardada' : q + ' imagens, guardadas') + T(' só neste navegador'); pintarVazio();
    }
    function pintarVazio() {
      const real = modelosImagem().some(m => !m.demo), vazia = !E.itens.length && !E.trabalhos.length, partes = [];
      if (!real) partes.push(el('div.est-sem', el('p', el('strong', T('Nenhum provedor conectado cria imagens.')), T(' OpenAI, Gemini (no plano pago) e OpenRouter criam. '), demoImagem().length ? T('Sem eles, a demonstração desenha cenas simples aqui mesmo.') : ''), CA.ui.botao({ texto: T('Conectar um provedor'), tam: 'p', fazer: (e, b) => { conectar(b); } })));
      if (vazia) partes.push(CA.ui.vazio({ icone: 'imagens', titulo: T('Suas imagens aparecem aqui'), texto: T('Descreva uma cena ao lado ou comece por uma destas.'), acao: el('div.est-ideias', IDEIAS.map(t => el('button.est-ideia', { type: 'button', onclick: () => { F.texto = t; preencher(true); } }, t))) }));
      nada.replaceChildren(...partes); nada.hidden = !partes.length;
    }
    function preencher(foco) { campo.valor = F.texto; pintarEstilo(); pintarRefs(); ligar(); if (foco) { if (CA.amb.celular) form.scrollIntoView({ block: 'start' }); campo.entrada.focus({ preventScroll: true }); } }
    function reverModelos() { const l = modelosImagem(); if (!l.some(m => chaveM(m) === chaveM(atual)) || (atual && atual.demo && !prefE().modelo)) atual = escolhido(); modelo.valor = chaveM(atual); pintarRefs(); ligar(); pintarVazio(); }

    const form = el('form.est-form', { onsubmit: e => { e.preventDefault(); criar(); } }, campo, refs, el('div.campo', el('span.campo-rotulo', T('Estilo')), el('div.est-chips', chips), estiloTexto), el('div.campo', el('span.campo-rotulo', T('Proporção')), props), el('div.est-par', qtd, modelo), notaModelo, el('div.est-criar', botao));
    caixa.append(el('div.est', form, lado));
    const soltarRe = window.ResizeObserver ? new ResizeObserver(U.adiar(() => vivo && arrumar(), 80)) : null; soltarRe?.observe(galeria); let sobre = 0;
    const arrasta = e => [...(e.dataTransfer?.types || [])].includes('Files'), alvo = caixa.closest('#vista') || caixa; const aoDrop = e => { if (!arrasta(e)) return; e.preventDefault(); sobre = 0; juntarRefs([...e.dataTransfer.files]); }, aoColar = e => { const f = [...(e.clipboardData?.files || [])].filter(x => /^image\//.test(x.type)); if (f.length) { e.preventDefault(); juntarRefs(f); } };
    alvo.addEventListener('drop', aoDrop); caixa.addEventListener('paste', aoColar); const soltas = ['chaves', 'provedores', 'modelos'].map(n => bus.on(n, U.adiar(() => vivo && reverModelos(), 60)));
    E.tela = { pintar, preencher }; preencher(!!args?.editar || (!CA.amb.toque && !E.trabalhos.length)); pintar(); carregarItens().then(() => { if (vivo) pintar(); }); buscarVivos().then(m => { if (m && vivo) reverModelos(); });
    return () => { vivo = false; E.tela = null; soltarRe?.disconnect(); alvo.removeEventListener('drop', aoDrop); soltas.forEach(f => f()); for (const n of [...gotas]) soltarGota(n); };
  }

  /* ================= encaixes ================= */
  CA.anexos = { adicionar, ler, prepararImagem, ver, le, problemas, candidatos, transcrever, aceitaReferencia, LIMITES, Recado, extrair: { pdf: extrairPdf, zip: abrirZip, documento: extrairDocumento, decodificar, inflar, inflarJs, fotosDoPdf } };
  CA.estudioImagens = { abrir: abrirEstudio, modelos: modelosImagem, aceitaReferencia, gerar, itens: () => E.itens.slice(), carregar: carregarItens, obter, apagar, estilos: ESTILOS };

  const escolher = async (op, origem) => adicionar(await U.escolherArquivo(op), origem);
  CA.ferramentasCompositor.registrar({ id: 'anexar-arquivo', nome: T('Enviar arquivo'), icone: 'anexo', ordem: 10, descricao: T('PDF, Word, Excel, código, áudio, ZIP'), fazer: () => escolher({ varios: true }, 'menu') });
  CA.ferramentasCompositor.registrar({ id: 'anexar-imagem', nome: T('Enviar imagem'), icone: 'imagem', ordem: 12, fazer: () => escolher({ aceita: 'image/*', varios: true }, 'menu') });
  CA.ferramentasCompositor.registrar({ id: 'anexar-foto', nome: T('Tirar foto'), icone: 'camera', ordem: 14, quando: () => CA.amb.toque, fazer: () => escolher({ aceita: 'image/*', camera: true }, 'camera') });
  CA.ferramentasCompositor.registrar({ id: 'criar-imagem', nome: T('Criar imagem'), icone: 'pincel', ordem: 40, fazer: () => abrirEstudio(CA.compositor.texto().trim() ? { texto: CA.compositor.texto().trim() } : {}) });
  CA.vistas.registrar({ id: 'imagens', nome: T('Imagens'), icone: 'imagens', largura: 'cheia', montar: montarEstudio });
  CA.itensLateral.registrar({ id: 'imagens', nome: T('Imagens'), icone: 'imagens', ordem: 40, fazer: () => abrirEstudio() });
  CA.comandos.registrar({ id: 'imagens', nome: T('Abrir o estúdio de imagens'), icone: 'imagens', grupo: T('Ir para'), fazer: () => abrirEstudio() });
  CA.comandos.registrar({ id: 'anexar', nome: T('Enviar arquivo'), icone: 'anexo', grupo: T('Conversa'), fazer: () => { CA.casca?.mostrarConversa?.(); escolher({ varios: true }, 'comando'); } });

  bus.on('arquivos:entrada', ({ arquivos, origem } = {}) => { adicionar(arquivos, origem); });
  CA.aoIniciar(function anexos() {
    const b = bandeja(); if (!b) return; if (window.MutationObserver) new MutationObserver(vestir).observe(b, { childList: true });
    const depois = U.adiar(conferir, 40); for (const n of ['modelo', 'modelos', 'chaves', 'provedores', 'conversa:abriu', 'compositor:mudou']) bus.on(n, depois); vestir();
  }, 65);
})(window.CA);
