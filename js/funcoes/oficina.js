/* Murmelyn: Oficina, as ferramentas de mão de quem programa (CA.oficina). Tudo roda no navegador; só o Pedido HTTP usa a rede.
   Cada bancada tem "Perguntar à IA", que leva o que está na tela para o campo da conversa.
   CA.oficina = { abrir(bancada), contas: funções puras usadas aqui e nos testes } */
'use strict';
(function (CA) {
  const U = CA.util, el = U.el, ui = () => CA.ui, plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const guarda = {};      // o que foi digitado continua ao trocar de bancada; some ao fechar a página

  /* ================= contas ================= */
  const bytes = t => new TextEncoder().encode(t), b64 = b => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); };
  const deB64 = t => { const s = t.trim().replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/'), b = atob(s + '='.repeat((4 - s.length % 4) % 4)); return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(b, c => c.charCodeAt(0))); };
  async function resumoHash(t, alg) { const h = await crypto.subtle.digest(alg, bytes(t)); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join(''); }
  function jwt(t) { const p = t.trim().replace(/^Bearer\s+/i, '').split('.'); if (p.length < 2) throw new Error(T('Um JWT tem três partes separadas por ponto.')); const c = JSON.parse(deB64(p[0])), d = JSON.parse(deB64(p[1])), q = k => typeof d[k] === 'number' ? new Date(d[k] * 1000).toLocaleString(CA.idioma.local) : null; return { cabecalho: c, dados: d, criado: q('iat'), vence: q('exp'), vencido: typeof d.exp === 'number' && d.exp * 1000 < Date.now() }; }
  function data(t) { t = t.trim(); const n = /^-?\d+(\.\d+)?$/.test(t) ? +t : NaN, br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(t); const d = !t ? new Date() : br ? new Date(+br[3], br[2] - 1, +br[1], +(br[4] || 0), +(br[5] || 0), +(br[6] || 0)) : isNaN(n) ? new Date(t) : new Date(Math.abs(n) < 1e11 ? n * 1000 : n); if (isNaN(d)) throw new Error(T('Não entendi essa data. Tente 27/12/2026 20:30 ou 1798412400.')); return d; }
  function erroJson(t, e) { const m = /position (\d+)/.exec(e.message), l = /line (\d+) column (\d+)/.exec(e.message); let linha, col; if (l) { linha = +l[1]; col = +l[2]; } else if (m) { const a = t.slice(0, +m[1]).split('\n'); linha = a.length; col = a[a.length - 1].length + 1; } else if (/end of|Unterminated/i.test(e.message)) { const a = t.split('\n'); linha = a.length; col = a[a.length - 1].length + 1; }
    const perto = linha ? (t.split('\n')[linha - 1] || '').trim().slice(0, 60) : ''; return { linha, col, texto: linha ? T`Erro na linha ${linha}, coluna ${col}${perto ? T`, perto de: ${perto}` : ''}. ${/,\s*[}\]]/.test(t) ? T('Há uma vírgula sobrando antes de fechar.') : /'/.test(perto) ? T('JSON usa aspas duplas.') : T('Veja se falta vírgula, aspas ou um fechamento.')}` : T('Isso não é um JSON válido.') }; }
  const ordenar = v => Array.isArray(v) ? v.map(ordenar) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort((a, b) => a.localeCompare(b)).map(k => [k, ordenar(v[k])])) : v;
  function tipoTs(v, nome = T('Dados')) {
    const saida = [], bom = s => { const x = s.replace(/[^\p{L}\p{N}]+(.)?/gu, (_, c) => (c || '').toUpperCase()); return (x[0] || 'X').toUpperCase() + x.slice(1); }, usados = new Set();
    const tipo = (x, n) => { if (x === null) return 'null'; if (Array.isArray(x)) { if (!x.length) return 'unknown[]'; if (x.every(y => y && typeof y === 'object' && !Array.isArray(y))) return objeto(x, n.replace(/ns$/i, 'm').replace(/s$/i, '') || n) + '[]'; const t = [...new Set(x.map(y => tipo(y, n)))]; return t.length > 1 ? `(${t.join(' | ')})[]` : t[0] + '[]'; } return typeof x === 'object' ? objeto([x], n) : typeof x; };
    const objeto = (l, n) => { let nm = bom(n), i = 2; while (usados.has(nm)) nm = bom(n) + i++; usados.add(nm); const pos = saida.push('') - 1, ks = [...new Set(l.flatMap(o => Object.keys(o)))]; saida[pos] = `interface ${nm} {\n${ks.map(k => { const com = l.filter(o => k in o), t = [...new Set(com.map(o => o[k]).every(y => y && typeof y === 'object' && !Array.isArray(y)) ? [objeto(com.map(o => o[k]), k)] : com.map(o => tipo(o[k], k)))].join(' | '); return `  ${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}${com.length < l.length ? '?' : ''}: ${t};`; }).join('\n')}\n}`; return nm; };
    const t = tipo(v, nome); return saida.length && t === saida[0].split(' ')[1] ? saida.join('\n\n') : `type ${bom(nome)}Raiz = ${t};\n\n${saida.join('\n\n')}`.trim();
  }
  /* cor: aceita #rgb, #rrggbb, rgb(), hsl() e nome, pelo próprio navegador quando dá */
  function cor(t) {
    t = String(t).trim(); let m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(t); if (m) { const h = m[1].length === 3 ? [...m[1]].map(x => x + x).join('') : m[1]; return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); }
    m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(t); if (m) return m.slice(1, 4).map(x => Math.min(255, +x)); m = /^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%/i.exec(t); if (m) return deHsl(+m[1], +m[2], +m[3]); return null;
  }
  function deHsl(h, s, l) { s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return [0, 8, 4].map(n => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))))); }
  function paraHsl([r, g, b]) { r /= 255; g /= 255; b /= 255; const M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m; if (!d) return [0, 0, Math.round(l * 100)]; const s = d / (1 - Math.abs(2 * l - 1)), h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return [Math.round(h * 60), Math.round(s * 100), Math.round(l * 100)]; }
  const hex = c => '#' + c.map(x => Math.round(x).toString(16).padStart(2, '0')).join(''), luz = c => { const [r, g, b] = c.map(x => { x /= 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  const contraste = (a, b) => { const x = luz(a), y = luz(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  /* a cor mais próxima, clareando ou escurecendo, que passa do contraste pedido */
  function consertar(texto, fundo, alvo = 4.5) { const [h, s, l] = paraHsl(texto); for (let d = 1; d <= 100; d++) for (const x of [l - d, l + d]) if (x >= 0 && x <= 100) { const c = deHsl(h, s, x); if (contraste(c, fundo) >= alvo) return hex(c); } return luz(fundo) > .18 ? '#000000' : '#ffffff'; }
  const escala = c => { const [h, s] = paraHsl(c); return [96, 90, 80, 68, 56, 46, 37, 28, 20, 12].map((l, i) => [i ? i * 100 : 50, hex(deHsl(h, Math.max(4, s * (l > 85 ? .85 : 1)), l))]); };
  function fluido(min, max, de, ate) { const m = (max - min) / (ate - de), b = min - m * de, r = v => +(v / 16).toFixed(4); return `clamp(${r(Math.min(min, max))}rem, ${r(b)}rem + ${+(m * 100).toFixed(4)}vw, ${r(Math.max(min, max))}rem)`; }
  function deCurl(t) {
    if (!/^\s*curl\b/.test(t)) return null; const a = []; t.replace(/\\\r?\n/g, ' ').replace(/\s+$/, '').replace(/'([^']*)'|"((?:\\.|[^"\\])*)"|(\S+)/g, (_, x, y, z) => { a.push(x ?? (y != null ? y.replace(/\\(["\\$`])/g, '$1') : z)); return ''; });
    const r = { url: '', metodo: '', cabecalhos: {}, corpo: '' }; for (let i = 1; i < a.length; i++) { const x = a[i]; if (/^(-X|--request)$/.test(x)) r.metodo = a[++i]; else if (/^(-H|--header)$/.test(x)) { const h = a[++i] || '', k = h.indexOf(':'); if (k > 0) r.cabecalhos[h.slice(0, k).trim()] = h.slice(k + 1).trim(); } else if (/^(-d|--data|--data-raw|--data-binary|--json)$/.test(x)) { r.corpo += (r.corpo ? '&' : '') + a[++i]; if (x === '--json') r.cabecalhos['Content-Type'] = 'application/json'; } else if (x === '--url') r.url = a[++i]; else if (/^(-u|--user|-o|--output|-A|--user-agent)$/.test(x)) i++; else if (!x.startsWith('-')) r.url = x; }
    r.metodo = (r.metodo || (r.corpo ? 'POST' : 'GET')).toUpperCase(); return r;
  }
  const paraFetch = p => `const r = await fetch(${JSON.stringify(p.url)}, ${JSON.stringify({ method: p.metodo, ...(Object.keys(p.cabecalhos).length ? { headers: p.cabecalhos } : {}), ...(p.corpo && !/^(GET|HEAD)$/.test(p.metodo) ? { body: p.corpo } : {}) }, null, 2)});\nif (!r.ok) throw new Error('Erro ' + r.status);\nconst dados = await r.json();`;

  /* ================= peças ================= */
  const perguntar = (texto, monta) => ui().botao({ texto: T('Perguntar à IA'), icone: 'conversa', tam: 'p', fazer: () => { const t = monta(); if (!t) return ui().aviso(T('Preencha antes de perguntar.')); CA.casca.mostrarConversa(); CA.compositor.definirTexto(`${texto}\n\n${t}`); CA.compositor.focar(); } });
  const cerca = (t, l = '') => '```' + l + '\n' + String(t).slice(0, 20000) + '\n```', copiar = f => ui().botaoIcone('copiar', T('Copiar'), (e, b) => ui().copiar(f(), b), { tam: 'p' });
  function saida(rotulo, extra) { const pre = el('pre.of-saida', { tabindex: 0 }), n = el('div.of-bloco', el('div.of-rot', el('span', rotulo), el('span.of-rot-dir', extra, copiar(() => pre.textContent))), pre); n.pre = pre; n.por = (t, lang) => { const H = window.hljs; if (lang && H?.getLanguage(lang) && t.length < 200000) pre.innerHTML = H.highlight(t, { language: lang, ignoreIllegals: true }).value; else pre.textContent = t; }; return n; }
  const nota = (cl = '') => { const n = el('p.of-nota', { class: cl, role: 'status' }); n.por = (t, tipo = '') => { n.textContent = t; n.dataset.tipo = tipo; n.hidden = !t; }; n.por(''); return n; };
  const lembrar = (id, c, padrao = '') => { c.valor = guarda[id] ?? padrao; (c.entrada || c).addEventListener('input', () => { guarda[id] = c.valor; }); return c; };

  /* ---------- pedido HTTP ---------- */
  function http(caixa) {
    const M = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], g = guarda.http ||= { metodo: 'GET', url: '', cab: '', corpo: '' }; let ultimo = null;
    const metodo = ui().selecao({ rotulo: T('Método'), rotuloOculto: true, opcoes: M.map(x => ({ valor: x, nome: x })), valor: g.metodo, aoMudar: v => { g.metodo = v; ver(); } });
    const url = ui().campo({ rotulo: T('Endereço ou comando curl'), rotuloOculto: true, lugar: T('https://api.exemplo.com/itens ou cole um curl'), valor: g.url, codigo: true, aoMudar: v => { const c = deCurl(v); if (c) { Object.assign(g, { metodo: c.metodo, url: c.url, cab: Object.entries(c.cabecalhos).map(x => x.join(': ')).join('\n'), corpo: c.corpo }); url.valor = g.url; metodo.valor = g.metodo; cab.valor = g.cab; corpo.valor = g.corpo; ver(); ui().aviso(T('Comando curl lido'), { tipo: 'ok' }); } else g.url = v; }, aoEnter: () => mandar.click() });
    const cab = ui().campo({ rotulo: T('Cabeçalhos'), linhas: 3, codigo: true, lugar: 'Authorization: Bearer …\nContent-Type: application/json', valor: g.cab, aoMudar: v => { g.cab = v; } }), corpo = ui().campo({ rotulo: T('Corpo'), linhas: 5, codigo: true, lugar: '{ "nome": "Mel" }', valor: g.corpo, aoMudar: v => { g.corpo = v; } });
    const ver = () => { corpo.hidden = /^(GET|HEAD)$/.test(g.metodo); }, resp = el('div.of-resp', { 'aria-live': 'polite' }); ver();
    const montarP = () => { const h = {}; for (const l of g.cab.split('\n')) { const i = l.indexOf(':'); if (i > 0) h[l.slice(0, i).trim()] = l.slice(i + 1).trim(); } return { url: g.url.trim(), metodo: g.metodo, cabecalhos: h, corpo: g.corpo }; };
    const mandar = ui().botao({ texto: T('Enviar'), icone: 'web', tipo: 'principal', fazer: async () => {
      const p = montarP(); if (!p.url) { url.erro(T('Escreva o endereço.')); url.entrada.focus(); return; } if (!/^https?:/.test(p.url)) { p.url = 'https://' + p.url; g.url = url.valor = p.url; } url.erro('');
      if (g.corpo.trim() && /^[[{]/.test(g.corpo.trim()) && !Object.keys(p.cabecalhos).some(k => /^content-type$/i.test(k))) p.cabecalhos['Content-Type'] = 'application/json';
      try {
        const r = await CA.ferramentas.pedirHttp(p); ultimo = { p, r }; const s = saida(T('Resposta')); let t = r.texto, l = ''; try { t = JSON.stringify(JSON.parse(t), null, 2); l = 'json'; } catch (e) { l = /html|xml/.test(r.cabecalhos['content-type'] || '') ? 'xml' : ''; } s.por(t.slice(0, 200000) || '(vazia)', l);
        resp.replaceChildren(el('div.of-estado', { dataset: { tipo: r.ok ? 'ok' : 'erro' } }, el('strong', `${r.status} ${r.nomeStatus}`.trim()), el('span', `${r.ms} ms`), el('span', U.tamanho(r.tamanho))), s, el('details.of-mais', el('summary', plural(Object.keys(r.cabecalhos).length, T('cabeçalho visível'), T('cabeçalhos visíveis'))), el('pre.of-saida', Object.entries(r.cabecalhos).map(x => x.join(': ')).join('\n'))));
      } catch (e) { ultimo = { p, erro: e.message }; resp.replaceChildren(ui().vazio({ icone: 'tomada-desligada', titulo: T('Sem resposta'), texto: e.message })); } CA.mov?.entrar?.(resp, 'subir');
    } });
    caixa.append(el('div.of-linha.of-http', metodo, url, mandar), el('div.of-dupla', cab, corpo), resp, el('div.of-pe', perguntar(T('Me ajude com este pedido HTTP. Diga o que a resposta quer dizer e, se deu erro, como corrigir:'), () => ultimo && cerca(`${ultimo.p.metodo} ${ultimo.p.url}\n${ultimo.erro || T`Status ${ultimo.r.status}\n\n${ultimo.r.texto.slice(0, 6000)}`}`)), ui().botao({ texto: T('Copiar como fetch'), tam: 'p', icone: 'codigo', fazer: (e, b) => ui().copiar(paraFetch(montarP()), b) }), el('p.of-dica', T('O navegador só lê endereços que liberam páginas da web (CORS). Senhas nos cabeçalhos não vão na pergunta à IA.'))));
  }

  /* ---------- JSON ---------- */
  function json(caixa) {
    const c = lembrar('json', ui().campo({ rotulo: 'JSON', linhas: 10, codigo: true, lugar: '{ "cole": "aqui" }', aoMudar: v => { guarda.json = v; ver(); } })), n = nota(), s = saida(T('Arrumado')); let modo = 'arrumar';
    const e = ui().escolha({ rotulo: T('O que fazer'), rotuloOculto: true, opcoes: [{ valor: 'arrumar', nome: T('Arrumar') }, { valor: 'compactar', nome: T('Compactar') }, { valor: 'ordenar', nome: T('Ordenar chaves') }, { valor: 'tipos', nome: T('Tipos TypeScript') }], valor: modo, aoMudar: v => { modo = v; ver(); } });
    function ver() {
      const t = c.valor; if (!t.trim()) { n.por(''); s.hidden = true; return; } let v; try { v = JSON.parse(t); } catch (x) { n.por(erroJson(t, x).texto, 'erro'); s.hidden = true; return; }
      s.hidden = false; s.querySelector('.of-rot span').textContent = { arrumar: T('Arrumado'), compactar: T('Compacto'), ordenar: T('Com chaves em ordem'), tipos: T('Tipos') }[modo]; const r = modo === 'compactar' ? JSON.stringify(v) : modo === 'ordenar' ? JSON.stringify(ordenar(v), null, 2) : modo === 'tipos' ? tipoTs(v) : JSON.stringify(v, null, 2); s.por(r, modo === 'tipos' ? 'typescript' : 'json');
      n.por(T`Válido. ${Array.isArray(v) ? plural(v.length, T('item'), T('itens')) : v && typeof v === 'object' ? plural(Object.keys(v).length, T('chave'), T('chaves')) : T('Um valor só')}, ${U.tamanho(bytes(r).length)}.`, 'ok');
    }
    caixa.append(c, n, e, s, el('div.of-pe', perguntar(T('Olhe este JSON e me explique o que ele guarda. Se houver erro, corrija:'), () => c.valor.trim() && cerca(c.valor, 'json')))); ver();
  }

  /* ---------- expressão regular ---------- */
  function regex(caixa) {
    const re = lembrar('re', ui().campo({ rotulo: T('Expressão'), codigo: true, lugar: '(\\d{2})/(\\d{2})/(\\d{4})', aoMudar: v => { guarda.re = v; ver(); } })), fl = lembrar('fl', ui().campo({ rotulo: T('Opções'), codigo: true, max: 8, dica: 'g, i, m, s, u', aoMudar: v => { guarda.fl = v; ver(); } }), 'g');
    const tx = lembrar('retx', ui().campo({ rotulo: T('Texto de teste'), linhas: 5, codigo: true, aoMudar: v => { guarda.retx = v; ver(); } }), 'Entrega em 27/12/2026 e revisão em 03/01/2027.'), tr = lembrar('retr', ui().campo({ rotulo: T('Trocar por'), codigo: true, lugar: '$3-$2-$1', aoMudar: v => { guarda.retr = v; ver(); } }));
    const n = nota(), marca = el('div.of-marca', { tabindex: 0 }), grupos = el('div.of-grupos'), s = saida(T('Depois da troca')); let vez = 0;
    /* a conta roda isolada e com prazo: uma expressão ruim trava para sempre, e aqui ela é só interrompida */
    async function ver() {
      const eu = ++vez, f = [...new Set(fl.valor.replace(/[^dgimsuvy]/g, ''))].join(''), t = tx.valor; if (!re.valor) { n.por(''); marca.textContent = t; grupos.replaceChildren(); s.hidden = true; return; } try { new RegExp(re.valor, f); } catch (x) { n.por(T('A expressão tem um erro: ') + x.message.replace(/^Invalid regular expression: /, ''), 'erro'); marca.textContent = t; grupos.replaceChildren(); s.hidden = true; return; }
      await new Promise(ok => setTimeout(ok, 140)); if (eu !== vez) return; const r = await CA.ferramentas.rodarJS(`const re=new RegExp(${JSON.stringify(re.valor)},${JSON.stringify(f.includes('g') ? f : f + 'g')}),t=${JSON.stringify(t)},l=[];for(const m of t.matchAll(re)){l.push({i:m.index,t:m[0],g:m.slice(1),n:m.groups?{...m.groups}:null});if(l.length>=500||!${f.includes('g')})break}\nreturn JSON.stringify({l,troca:t.replace(new RegExp(${JSON.stringify(re.valor)},${JSON.stringify(f)}),${JSON.stringify(tr.valor)})})`, { prazo: 2500 }).catch(e => ({ erro: e.message })); if (eu !== vez) return;
      if (r.erro) { n.por(/laço|segundos/.test(r.erro) ? T('Esta expressão ficou lenta demais e foi parada. Cuidado: ela também travaria o seu site.') : r.erro, 'erro'); return; } const o = JSON.parse(r.volta); let p = 0; const f2 = []; for (const m of o.l) { if (m.i > p) f2.push(t.slice(p, m.i)); f2.push(el('mark', m.t || '\u200b')); p = m.i + m.t.length; } f2.push(t.slice(p)); marca.replaceChildren(...f2);
      n.por(o.l.length ? plural(o.l.length, T('achado'), T('achados')) : T('Nada combina com esse texto.'), o.l.length ? 'ok' : ''); const com = o.l.filter(m => m.g.length).slice(0, 30); grupos.replaceChildren(...(com.length ? [el('table.of-tabela', el('thead', el('tr', el('th', T('Achado')), ...com[0].g.map((_, i) => el('th', '$' + (i + 1))))), el('tbody', com.map(m => el('tr', el('td', m.t), ...m.g.map(x => el('td', x ?? ''))))))] : [])); s.hidden = !tr.valor; s.por(o.troca);
    }
    caixa.append(el('div.of-linha.of-re', re, fl), tx, n, marca, grupos, tr, s, el('div.of-pe', perguntar(T('Explique esta expressão regular parte por parte e diga se ela falha em algum caso:'), () => re.valor && cerca(T`/${re.valor}/${fl.valor}\n\nTexto de teste:\n${tx.valor}`)))); ver();
  }

  /* ---------- comparar textos ---------- */
  function comparar(caixa) {
    const a = lembrar('da', ui().campo({ rotulo: T('Antes'), linhas: 9, codigo: true, aoMudar: v => { guarda.da = v; ver(); } })), b = lembrar('db', ui().campo({ rotulo: T('Depois'), linhas: 9, codigo: true, aoMudar: v => { guarda.db = v; ver(); } })), r = el('div.of-resp');
    const ver = U.adiar ? U.adiar(pintar, 160) : pintar; function pintar() { if (!a.valor && !b.valor) return r.replaceChildren(); r.replaceChildren(a.valor === b.valor ? el('p.of-nota', { dataset: { tipo: 'ok' } }, T('Os dois são iguais.')) : CA.pastaProjeto.verDif(a.valor, b.valor)); }
    caixa.append(el('div.of-dupla', a, b), r, el('div.of-pe', perguntar(T('Diga o que mudou entre estas duas versões e se alguma mudança pode quebrar algo:'), () => (a.valor || b.valor) && T`Antes:\n${cerca(a.valor)}\n\nDepois:\n${cerca(b.valor)}`))); pintar();
  }

  /* ---------- converter ---------- */
  function converter(caixa) {
    const OP = [['b64', T('Texto para Base64'), t => b64(bytes(t))], ['db64', T('Base64 para texto'), t => deB64(t)], ['url', T('Texto para URL'), t => encodeURIComponent(t)], ['durl', T('URL para texto'), t => decodeURIComponent(t.replace(/\+/g, ' '))], ['html', T('Texto para HTML seguro'), t => t.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])],
      ['jwt', T('Ler um token JWT'), t => { const j = jwt(t); return T`${j.vence ? T`${j.vencido ? T('Venceu') : T('Vence')} em ${j.vence}\n` : T('Sem data para vencer\n')}${j.criado ? T`Criado em ${j.criado}\n` : ''}\nCabeçalho\n${JSON.stringify(j.cabecalho, null, 2)}\n\nDados\n${JSON.stringify(j.dados, null, 2)}\n\nA assinatura não foi conferida.`; }], ['sha256', T('Hash SHA-256'), t => resumoHash(t, 'SHA-256')], ['sha1', T('Hash SHA-1'), t => resumoHash(t, 'SHA-1')],
      ['data', T('Data e timestamp'), t => { const d = data(t); return T`Aqui:       ${d.toLocaleString(CA.idioma.local, { dateStyle: 'full', timeStyle: 'medium' })}\nISO (UTC):  ${d.toISOString()}\nSegundos:   ${Math.floor(d / 1000)}\nMilissegs.: ${+d}`; }], ['uuid', T('Gerar UUIDs'), t => Array.from({ length: Math.min(100, Math.max(1, parseInt(t, 10) || 5)) }, () => crypto.randomUUID?.() || ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16))).join('\n')], ['slug', T('Nome para endereço'), t => t.split('\n').map(x => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')).join('\n')]];
    let op = guarda.cop || 'b64'; const sel = ui().selecao({ rotulo: T('Conversão'), opcoes: OP.map(([valor, nome]) => ({ valor, nome })), valor: op, aoMudar: v => { op = guarda.cop = v; ver(); } }), c = lembrar('ct', ui().campo({ rotulo: T('Entrada'), linhas: 5, codigo: true, aoMudar: v => { guarda.ct = v; ver(); } })), n = nota(), s = saida(T('Resultado')); let vez = 0;
    async function ver() { const eu = ++vez, t = c.valor, semTexto = /^(uuid|data)$/.test(op); if (!t && !semTexto) { n.por(''); s.hidden = true; return; } try { const r = await OP.find(o => o[0] === op)[2](t); if (eu !== vez) return; s.hidden = false; s.por(r); n.por(op === 'uuid' ? T('Escreva um número na entrada para gerar mais.') : op === 'data' && !t ? T('Mostrando agora. Escreva uma data ou um número.') : ''); } catch (e) { if (eu !== vez) return; s.hidden = true; n.por(/correctly encoded|decode|URI|JSON|atob|encoded data/i.test(e.message) ? T('A entrada não está nesse formato.') : e.message, 'erro'); } }
    caixa.append(sel, c, n, s, el('p.of-dica', T('Nada do que você cola aqui sai do navegador.'))); ver();
  }

  /* ---------- cores e medidas ---------- */
  function cores(caixa) {
    const linha = (id, rot, pad) => { const p = el('input.of-cor', { type: 'color', 'aria-label': rot + ', escolher' }), c = lembrar(id, ui().campo({ rotulo: rot, codigo: true, aoMudar: v => { guarda[id] = v; const x = cor(v); if (x) p.value = hex(x); ver(); } }), pad); p.value = hex(cor(c.valor) || [0, 0, 0]); p.addEventListener('input', () => { c.valor = guarda[id] = p.value; ver(); }); return { n: el('div.of-corlinha', p, c), get v() { return cor(c.valor); }, c }; };
    const t = linha('cort', T('Cor do texto'), '#5a665e'), f = linha('corf', T('Cor do fundo'), '#f7faf6'), am = el('div.of-amostra', el('strong', T('Pão quente às 6 da manhã')), el('span', T('Texto normal com a sua cor por cima do fundo.'))), n = el('div.of-notas'), es = el('div.of-escala');
    const med = ['min', 'max', 'de', 'ate'].map((k, i) => lembrar('m' + k, ui().campo({ rotulo: [T('Letra menor (px)'), T('Letra maior (px)'), T('Tela menor (px)'), T('Tela maior (px)')][i], tipo: 'number', aoMudar: v => { guarda['m' + k] = v; verM(); } }), ['18', '40', '360', '1280'][i])), sm = saida(T('CSS que cresce com a tela'));
    function ver() {
      const a = t.v, b = f.v; t.c.erro(a ? '' : T('Cor desconhecida')); f.c.erro(b ? '' : T('Cor desconhecida')); if (!a || !b) return; const r = contraste(a, b), v = r.toFixed(2).replace('.', ','), item = (nome, min) => el('span.of-passa', { dataset: { tipo: r >= min ? 'ok' : 'erro' } }, CA.icone(r >= min ? 'certo' : 'fechar', 14), nome); am.style.color = hex(a); am.style.background = hex(b);
      n.replaceChildren(...[el('strong.of-razao', v + ':1'), item(T('Texto normal'), 4.5), item(T('Texto grande'), 3), item(T('Nível AAA'), 7), r < 4.5 ? ui().botao({ texto: T('Usar ') + consertar(a, b), tam: 'p', fazer: () => { t.c.valor = guarda.cort = consertar(a, b); ver(); } }) : null].filter(Boolean));
      es.replaceChildren(...escala(a).map(([nm, h]) => el('button.of-tom', { type: 'button', style: { background: h, color: luz(cor(h)) > .36 ? '#121a15' : '#fff' }, 'aria-label': T`Copiar ${h}, tom ${nm}`, onclick: e => ui().copiar(h) }, el('span', String(nm)), el('span', h))));
    }
    const verM = () => { const [a, b, c, d] = med.map(x => +x.valor); sm.por(d > c && a && b ? `font-size: ${fluido(a, b, c, d)};` : T('A tela maior precisa ser maior que a menor.'), 'css'); };
    caixa.append(el('div.of-dupla', t.n, f.n), am, n, el('div.of-bloco', el('div.of-rot', el('span', T('Tons da cor do texto')), ui().botao({ texto: T('Copiar como variáveis'), tam: 'p', tipo: 'quieto', fazer: (e, b) => t.v && ui().copiar(escala(t.v).map(([k, h]) => `--cor-${k}: ${h};`).join('\n'), b) })), es), el('h3.of-sub', T('Letra que acompanha a tela')), el('div.of-quatro', med), sm, el('div.of-pe', perguntar(T('Monte uma paleta para o meu site a partir destas cores, com o papel de cada uma e o contraste conferido:'), () => T`Texto ${t.c.valor}, fundo ${f.c.valor}`))); ver(); verM();
  }

  const BANCADAS = [{ id: 'http', nome: T('Pedido HTTP'), icone: 'web', montar: http }, { id: 'json', nome: 'JSON', icone: 'json', montar: json }, { id: 'regex', nome: T('Expressão regular'), icone: 'expressao', montar: regex }, { id: 'comparar', nome: T('Comparar'), icone: 'diferenca', montar: comparar }, { id: 'converter', nome: T('Converter'), icone: 'hash', montar: converter }, { id: 'cores', nome: T('Cores e medidas'), icone: 'contraste', montar: cores }];
  let qual = 'http';
  function montar(caixa, args) {
    if (args?.bancada) qual = args.bancada; const abas = ui().abas(BANCADAS.map(b => ({ ...b, montar: c => { qual = b.id; const m = el('div.of-mesa'); c.append(m); b.montar(m); CA.mov?.entrar?.(m, 'surgir'); } })), { valor: qual, rotulo: T('Bancadas da oficina') }); caixa.append(el('div.of', abas));
  }
  const abrir = b => { if (b) qual = b; CA.casca.mostrarVista('oficina', { bancada: qual }); };
  CA.vistas.registrar({ id: 'oficina', nome: T('Oficina'), icone: 'martelo', largura: 'cheia', montar });
  CA.itensLateral.registrar({ id: 'oficina', nome: T('Oficina'), icone: 'martelo', ordem: 52, descricao: T('Pedido HTTP, JSON, expressão regular, comparar textos, converter e cores.'), fazer: () => abrir() });
  for (const b of BANCADAS) CA.comandos.registrar({ id: 'oficina-' + b.id, nome: T('Oficina: ') + b.nome, icone: b.icone, grupo: T('Programar'), fazer: () => abrir(b.id) });
  CA.blocosCodigo.registrar({ id: 'oficina-json', nome: T('Abrir na oficina'), icone: 'martelo', ordem: 60, quando: l => l === 'json', fazer: c => { guarda.json = c; abrir('json'); } });
  CA.oficina = { abrir, contas: { b64: t => b64(bytes(t)), deB64, jwt, data, erroJson, ordenar, tipoTs, cor, hex, paraHsl, deHsl, contraste, consertar, escala, fluido, deCurl, paraFetch, resumoHash } };
})(window.CA);
