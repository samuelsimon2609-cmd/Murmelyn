/* Murmelyn: a pasta do projeto (CA.pastaProjeto). A pessoa abre uma pasta do computador e a IA passa a listar, ler, buscar e editar,
   sempre mostrando a mudança antes. Dois jeitos:
     'direto'  o navegador deixa gravar na pasta (Chrome e Edge no computador)
     'copia'   os outros: a página lê uma cópia, as mudanças ficam aqui e saem num zip
   CA.pastaProjeto = { abrir(), fechar(), aberta(), nome(), modo(), listar(), ler(c), escrever(c, t), trocar(...), buscar(t), mudancas(), desfazer(id), zip() } */
'use strict';
(function (CA) {
  const U = CA.util, el = U.el, ui = () => CA.ui, plural = (n, a, b) => `${n} ${n === 1 ? a : b}`, F = CA.ferramentas, Recado = F.Recado;
  const FORA = /^(node_modules|\.git|\.svn|\.next|\.nuxt|\.cache|dist|build|out|coverage|vendor|__pycache__|\.venv|venv|\.idea|\.vscode|target|\.DS_Store|Thumbs\.db)$/i;
  const SEGREDO = /(^|\/)(\.env(\..+)?|.*\.(pem|key|p12|pfx|keystore|jks)|id_(rsa|dsa|ecdsa|ed25519)|\.npmrc|\.netrc|credentials(\.json)?|service-account.*\.json)$/i, EXEMPLO = /\.(example|sample|template)$/i;
  const TEXTO = /\.(html?|css|scss|sass|less|m?[jt]sx?|cjs|json5?|md|mdx|txt|csv|tsv|svg|xml|ya?ml|toml|ini|cfg|conf|py|rb|php|java|kt|swift|c|h|cc|cpp|hpp|cs|go|rs|lua|luau|sh|bat|ps1|sql|vue|svelte|astro|glsl|frag|vert|wgsl|gd|gdshader|webmanifest|gitignore|editorconfig)$/i, NOME_TEXTO = /(^|\/)(readme|license|dockerfile|makefile|\.gitignore|\.editorconfig|\.prettierrc|\.eslintrc)$/i;
  const MAX_ARQ = 4000, MAX_LER = 1.5e6; const pode = typeof window.showDirectoryPicker === 'function';
  let raiz = null, copia = null, nome = '', guardada = null, cache = null, historico = []; const postos = new Set();
  const aberta = () => !!(raiz || copia), avisar = () => { CA.bus.emit('pasta'); CA.bus.emit('ferramentas'); CA.compositor?.atualizar?.(); };

  function caminhoCerto(c) {
    const p = String(c || '').replace(/\\/g, '/').replace(/^(\.?\/)+/, '').split('/').filter(x => x && x !== '.'); if (!p.length) throw new Recado('Faltou dizer qual arquivo.');
    if (p.includes('..')) throw new Recado('Só dá para mexer dentro da pasta aberta.'); const s = p.join('/'); if (SEGREDO.test(s) && !EXEMPLO.test(s)) throw new Recado(T`${s} costuma guardar senhas, então fica fora do alcance da IA.`); return s;
  }
  const eTexto = c => TEXTO.test(c) || NOME_TEXTO.test(c);
  async function permissao(pedir) { if (!raiz?.queryPermission) return true; const o = { mode: 'readwrite' }; if (await raiz.queryPermission(o) === 'granted') return true; try { return pedir ? await raiz.requestPermission(o) === 'granted' : false; } catch (e) { return false; } }

  async function listar({ denovo } = {}) {
    if (cache && !denovo) return cache; const r = [];
    if (copia) for (const [c, f] of copia) r.push({ caminho: c, tamanho: f.texto != null ? new Blob([f.texto]).size : f.arquivo.size });
    else if (raiz) {
      const fila = [[raiz, '']]; while (fila.length && r.length < MAX_ARQ) { const [d, pre] = fila.shift(); for await (const [n, h] of d.entries()) { if (FORA.test(n)) continue; if (h.kind === 'directory') fila.push([h, pre + n + '/']); else { r.push({ caminho: pre + n, h }); if (r.length >= MAX_ARQ) break; } } }
    }
    r.sort((a, b) => a.caminho.localeCompare(b.caminho, CA.idioma.local, { numeric: true })); return (cache = r);
  }
  async function pegar(c, criar) {
    const p = c.split('/'), n = p.pop(); let d = raiz; try { for (const x of p) d = await d.getDirectoryHandle(x, { create: !!criar }); return await d.getFileHandle(n, { create: !!criar }); } catch (e) { if (e.name === 'NotFoundError') return null; if (e instanceof Recado) throw e; if (e.name === 'NotAllowedError') throw new Recado(T('O navegador tirou a permissão da pasta. Abra a pasta de novo em Conexões.')); throw new Recado(T`Não consegui abrir ${c}.`); }
  }
  /* devolve o texto, ou null se o arquivo não existe */
  async function bruto(c) {
    if (!aberta()) throw new Recado(T('Nenhuma pasta aberta.')); let f;
    if (copia) { const x = copia.get(c); if (!x) return null; if (x.texto != null) return x.texto; f = x.arquivo; } else { if (!await permissao(true)) throw new Recado(T('O navegador não deixou ler a pasta.')); const h = await pegar(c); if (!h) return null; f = await h.getFile(); }
    if (f.size > MAX_LER) throw new Recado(T`${c} é grande demais para ler (${U.tamanho(f.size)}).`); const t = await f.text(); if (t.slice(0, 4000).includes('\0')) throw new Recado(T`${c} não é um arquivo de texto.`); return t;
  }
  async function ler(c) { c = caminhoCerto(c); const t = await bruto(c); if (t == null) throw new Recado(T`${c} não existe na pasta.`); return t; }
  async function gravarBruto(c, t) {
    if (copia) { if (t == null) copia.delete(c); else copia.set(c, { ...(copia.get(c) || {}), texto: t, mudou: true }); cache = null; return; }
    if (!await permissao(true)) throw new Recado(T('O navegador não deixou gravar na pasta.'));
    if (t == null) { const p = c.split('/'), n = p.pop(); let d = raiz; for (const x of p) d = await d.getDirectoryHandle(x); await d.removeEntry(n); cache = null; return; }
    const h = await pegar(c, true), w = await h.createWritable(); try { await w.write(t); await w.close(); } catch (e) { await w.abort?.().catch(() => {}); throw e instanceof Recado ? e : new Recado(T`Não consegui gravar ${c}.`); } cache = null;
  }
  /* arquivo que não é texto, vindo do próprio app: a IA não chama isto, e não entra no desfazer */
  async function colocar(c, blob) { c = caminhoCerto(c); if (copia) { copia.set(c, { arquivo: new File([blob], c.split('/').pop()) }); cache = null; } else await gravarBruto(c, blob); postos.add(c); avisar(); }
  async function escrever(c, t) { c = caminhoCerto(c); const antes = await bruto(c); await gravarBruto(c, String(t)); return anotar(c, antes, String(t)); }
  function anotar(caminho, antes, depois) { const m = { id: U.uid('m'), caminho, antes, depois, quando: Date.now() }; historico.push(m); if (historico.length > 400) historico.shift(); avisar(); return m; }
  /* só arquivo de texto: o que não dá para guardar aqui também não daria para desfazer */
  async function apagar(c) { c = caminhoCerto(c); const antes = await ler(c); await gravarBruto(c, null); return anotar(c, antes, null); }
  async function mover(de, para) { de = caminhoCerto(de); para = caminhoCerto(para); const t = await ler(de); if (await bruto(para) != null) throw new Recado(T`${para} já existe.`); await escrever(para, t); return apagar(de); }
  async function depoisDaTroca(a) {
    const c = caminhoCerto(a.caminho), t = await ler(c); return { c, antes: t, ...trocarNoTexto(t, a, c) };
  }
  function trocarNoTexto(t, a, c) {
    const velho = String(a.antigo ?? ''), novo = String(a.novo ?? ''); if (!velho) throw new Recado('O trecho antigo veio vazio.'); if (velho === novo) throw new Recado('O trecho novo é igual ao antigo.');
    /* o arquivo pode ter quebra de linha do Windows e o modelo mandar a do Linux */
    const crlf = t.includes('\r\n') && !velho.includes('\r'), v = crlf ? velho.replace(/\n/g, '\r\n') : velho, nv = crlf ? novo.replace(/\r?\n/g, '\r\n') : novo, n = t.split(v).length - 1;
    if (!n) throw new Recado(`Não achei esse trecho em ${c}. Leia o arquivo de novo e copie o trecho exato.`); if (n > 1 && !a.todas) throw new Recado(`Esse trecho aparece ${n} vezes em ${c}. Mande mais linhas em volta, ou todas: true.`); return { depois: t.split(v).join(nv), n };
  }
  async function depoisDasTrocas(a) { let c, antes, t, n = 0; if (!Array.isArray(a.trocas) || !a.trocas.length) throw new Recado('Faltou a lista de trocas.'); c = caminhoCerto(a.caminho); antes = t = await ler(c); for (const [i, x] of a.trocas.entries()) { try { const r = trocarNoTexto(t, x, c); t = r.depois; n += r.n; } catch (e) { throw new Recado(`Troca ${i + 1}: ${e.message} Nada foi gravado.`); } } return { c, antes, depois: t, n }; }
  async function trocarVarios(a) { const x = await depoisDasTrocas(a), m = await escrever(x.c, x.depois); m.vezes = x.n; return m; }
  async function trocar(a) { const x = await depoisDaTroca(a), m = await escrever(x.c, x.depois); m.vezes = x.n; return m; }
  async function desfazer(id) {
    const i = historico.findIndex(m => m.id === id); if (i < 0) return false; const m = historico[i], agora = await bruto(m.caminho);
    if (agora !== m.depois && !await ui().confirmar({ titulo: T('O arquivo mudou depois disso'), texto: T`${m.caminho} tem mudanças mais novas. Voltar agora apaga essas também.`, sim: T('Voltar assim mesmo'), perigo: true })) return false;
    await gravarBruto(m.caminho, m.antes); historico.splice(i, 1); avisar(); return true;
  }
  async function buscar(texto, { regex = false, em = '', max = 200 } = {}) {
    let re; try { re = new RegExp(regex ? texto : texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); } catch (e) { throw new Recado(T('A expressão de busca está errada: ') + e.message); } const r = []; let lidos = 0;
    for (const a of await listar()) { if (em && !a.caminho.toLowerCase().includes(em.toLowerCase())) continue; if (!eTexto(a.caminho) || SEGREDO.test(a.caminho)) continue; let t; try { t = await bruto(a.caminho); } catch (e) { continue; } if (t == null) continue; lidos++;
      t.split('\n').forEach((l, i) => { if (r.length < max && re.test(l.slice(0, 2000))) r.push({ caminho: a.caminho, linha: i + 1, texto: l.trim().slice(0, 220) }); }); if (r.length >= max) break; }
    return { achados: r, lidos };
  }

  /* ---------- zip sem compressão, para levar as mudanças ---------- */
  const TAB = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = 0xFFFFFFFF; for (const x of b) c = TAB[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function fazerZip(itens) {
    const cod = new TextEncoder(), pedacos = [], centro = []; let pos = 0; const d = new Date(), hora = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, dia = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
    for (const { nome: nm, bytes } of itens) {
      const n = cod.encode(nm), k = crc(bytes), cab = new DataView(new ArrayBuffer(30)); [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x800, 2], [8, 0, 2], [10, hora, 2], [12, dia, 2], [14, k, 4], [18, bytes.length, 4], [22, bytes.length, 4], [26, n.length, 2], [28, 0, 2]].forEach(([o, v, t]) => t === 4 ? cab.setUint32(o, v, true) : cab.setUint16(o, v, true));
      const c = new DataView(new ArrayBuffer(46)); [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x800, 2], [10, 0, 2], [12, hora, 2], [14, dia, 2], [16, k, 4], [20, bytes.length, 4], [24, bytes.length, 4], [28, n.length, 2], [42, pos, 4]].forEach(([o, v, t]) => t === 4 ? c.setUint32(o, v, true) : c.setUint16(o, v, true));
      pedacos.push(cab.buffer, n, bytes); centro.push(c.buffer, n); pos += 30 + n.length + bytes.length;
    }
    const tam = centro.reduce((a, x) => a + x.byteLength, 0), f = new DataView(new ArrayBuffer(22)); [[0, 0x06054b50, 4], [8, itens.length, 2], [10, itens.length, 2], [12, tam, 4], [16, pos, 4]].forEach(([o, v, t]) => t === 4 ? f.setUint32(o, v, true) : f.setUint16(o, v, true)); return new Blob([...pedacos, ...centro, f.buffer], { type: 'application/zip' });
  }
  async function zip({ so = false } = {}) {
    const itens = [], mudados = new Set([...historico.map(m => m.caminho), ...postos]);
    for (const a of await listar({ denovo: true })) { if (so && !mudados.has(a.caminho)) continue; const x = copia?.get(a.caminho), b = x ? x.texto != null ? new Blob([x.texto]) : x.arquivo : await a.h.getFile(); itens.push({ nome: a.caminho, bytes: new Uint8Array(await b.arrayBuffer()) }); }
    if (!itens.length) throw new Recado(T('Não há arquivos para baixar.')); return fazerZip(itens);
  }
  async function baixarZip(so) { try { U.baixar(`${nome || T('projeto')}${so ? '-mudancas' : ''}.zip`, await zip({ so })); } catch (e) { ui().aviso(e.message, { tipo: 'erro' }); } }

  /* ---------- abrir e fechar ---------- */
  async function abrir() {
    if (pode) {
      try { raiz = await window.showDirectoryPicker({ mode: 'readwrite', id: 'murmelyn' }); } catch (e) { if (e.name === 'AbortError') return false; ui().aviso(e.name === 'SecurityError' ? T('O navegador não deixa abrir pastas nesta página. Abra o arquivo baixado no Chrome do computador.') : T('Não consegui abrir a pasta.'), { tipo: 'erro' }); return false; }
      copia = null; nome = raiz.name; CA.db.por('kv', { id: 'pasta-projeto', raiz, nome }).catch(() => {});
    } else {
      const i = el('input', { type: 'file', multiple: true, hidden: true }); i.webkitdirectory = true; document.body.append(i);
      const fs = await new Promise(ok => { i.addEventListener('change', () => ok([...i.files])); i.addEventListener('cancel', () => ok([])); i.click(); }); i.remove(); if (!fs.length) return false; usarCopia(fs);
    }
    pronta(); return true;
  }
  function usarCopia(fs) { raiz = null; copia = new Map(); nome = (fs[0].webkitRelativePath || '').split('/')[0] || 'projeto'; for (const f of fs) { const p = (f.webkitRelativePath || f.name).split('/'); if (f.webkitRelativePath) p.shift(); if (p.some(x => FORA.test(x)) || copia.size >= MAX_ARQ) continue; copia.set(p.join('/'), { arquivo: f }); } }
  function pronta() { cache = null; historico = []; postos.clear(); guardada = null; F.ligar(true); avisar(); ui().aviso(copia ? T`${nome} aberta como cópia. As mudanças saem num zip.` : T`${nome} aberta. A IA pede o seu ok antes de gravar.`, { tipo: 'ok' }); }
  function fechar() { raiz = copia = cache = null; nome = ''; historico = []; guardada = null; CA.db.tirar('kv', 'pasta-projeto').catch(() => {}); avisar(); }
  async function reabrir() { if (!guardada) return false; raiz = guardada.raiz; if (!await permissao(true)) { raiz = null; ui().aviso(T('O navegador não deu a permissão.'), { tipo: 'erro' }); return false; } copia = null; nome = guardada.nome; pronta(); return true; }
  CA.aoIniciar(async function pastaProjeto() { const g = await CA.db.get('kv', 'pasta-projeto'); if (!g?.raiz?.queryPermission) return; raiz = g.raiz; if (await permissao(false)) { nome = g.nome; avisar(); } else { raiz = null; guardada = g; avisar(); } }, 46);

  /* ---------- ferramentas da IA ---------- */
  const S = (descricao, extra) => ({ type: 'string', description: descricao, ...extra }), arq = S('Caminho a partir da raiz da pasta, como src/app.js');
  function verDif(antes, depois) {
    const d = CA.palcoCodigo.diferenca(antes || '', depois || ''), perto = new Uint8Array(d.linhas.length); d.linhas.forEach((x, i) => { if (x.t !== '=') for (let k = Math.max(0, i - 2); k <= Math.min(perto.length - 1, i + 2); k++) perto[k] = 1; });
    const corpo = el('div.dif'); let pulou = false, postas = 0;
    d.linhas.forEach((x, i) => { if (!perto[i] || postas > 600) { if (!pulou) { corpo.append(el('div.dif-pulo', '⋯')); pulou = true; } return; } pulou = false; postas++; corpo.append(el('div.dif-l', { class: x.t === '+' ? 'mais' : x.t === '-' ? 'menos' : '' }, el('span.dif-n', { 'aria-hidden': 'true' }, String(x.b || x.a)), el('span.dif-s', x.t === '=' ? ' ' : x.t), el('span.dif-t', x.l.trimEnd() || ' '))); });
    return el('div.dif-caixa', { tabindex: 0 }, el('p.dif-topo', depois == null ? T('Arquivo apagado') : antes == null ? T`Arquivo novo, ${plural(d.mais, T('linha'), T('linhas'))}` : [d.mais && T`${d.mais} a mais`, d.menos && T`${d.menos} a menos`].filter(Boolean).join(', ') || T('Nada muda')), corpo);
  }
  const caixaPasta = F.registrarCaixa({
    id: 'pasta', nome: T('Pasta do projeto'), apelido: 'pasta', icone: 'pasta-aberta', ligada: () => aberta() && CA.prefs.get('caixaPasta', true) !== false, ligar: v => CA.prefs.set('caixaPasta', v), podeLigar: aberta,
    descricao: () => aberta() ? `${nome}${copia ? T(', em cópia') : ''}` : guardada ? `${guardada.nome} estava aberta` : pode ? T('A IA lê e edita os arquivos, com o seu ok') : T('Lê uma cópia da pasta e devolve em zip'),
    acao: () => aberta() ? ui().botao({ texto: T('Ver'), tam: 'p', fazer: () => { CA.casca.fecharAjustes?.(); CA.casca.mostrarVista('pasta'); } }) : guardada ? ui().botao({ texto: T('Reabrir'), tam: 'p', fazer: reabrir }) : ui().botao({ texto: T('Escolher'), tam: 'p', fazer: abrir }),
    guia: () => `A pasta "${nome}" do computador da pessoa está aberta nas ferramentas pasta__*. Leia os arquivos antes de mudar, prefira trocar_trecho a reescrever o arquivo inteiro e faça uma mudança por vez. Quando ela pedir uma mudança no projeto, edite os arquivos em vez de colar o código na conversa.`,
    ferramentas: [
      { nome: 'listar_arquivos', titulo: T('Ver os arquivos'), icone: 'pasta-aberta', perguntar: false, descricao: 'Lista os arquivos da pasta do projeto, sem node_modules, .git e pastas de build.', esquema: { type: 'object', properties: { dentro: S('Só os caminhos que começam assim, opcional') } }, resumo: a => a.dentro || nome,
        fazer: async a => { const l = (await listar({ denovo: true })).filter(x => !a.dentro || x.caminho.startsWith(String(a.dentro).replace(/^\.?\//, ''))); return l.length ? l.slice(0, 1500).map(x => x.caminho).join('\n') + (l.length > 1500 ? T`\n[mais ${l.length - 1500}]` : '') : T('Nenhum arquivo aí.'); } },
      { nome: 'ler_arquivo', titulo: T('Ler arquivo'), icone: 'arquivo-codigo', perguntar: false, descricao: 'Lê um arquivo de texto da pasta, com o número de cada linha na frente. O número não faz parte do arquivo.', esquema: { type: 'object', properties: { caminho: arq, de: { type: 'integer', description: 'Primeira linha, opcional' }, ate: { type: 'integer', description: 'Última linha, opcional' } }, required: ['caminho'] }, resumo: a => a.caminho + (a.de ? `, linha ${a.de}${a.ate ? ' a ' + a.ate : ''}` : ''),
        fazer: async a => { const l = (await ler(a.caminho)).split('\n'), de = Math.max(1, a.de || 1), ate = Math.min(l.length, a.ate || de + 1499); return l.slice(de - 1, ate).map((x, i) => `${de + i}\t${x.replace(/\r$/, '')}`).join('\n') + (ate < l.length ? `\n[O arquivo tem ${l.length} linhas.]` : ''); } },
      { nome: 'buscar_no_projeto', titulo: T('Buscar no projeto'), icone: 'buscar', perguntar: false, descricao: 'Procura um texto ou expressão regular nos arquivos e devolve caminho, linha e trecho.', esquema: { type: 'object', properties: { texto: S('O que procurar'), regex: { type: 'boolean' }, em: S('Só em caminhos que contêm isto, como .css') }, required: ['texto'] }, resumo: a => a.texto,
        fazer: async a => { const r = await buscar(String(a.texto), a); return r.achados.length ? r.achados.map(x => `${x.caminho}:${x.linha}: ${x.texto}`).join('\n') : T`Nada em ${plural(r.lidos, T('arquivo'), T('arquivos'))}.`; } },
      { nome: 'trocar_trecho', titulo: T('Editar arquivo'), icone: 'editar', perguntar: true, pergunta: T('Posso fazer esta mudança?'), descricao: 'Troca um trecho exato de um arquivo por outro. O trecho antigo precisa aparecer uma vez só, com os mesmos espaços.', esquema: { type: 'object', properties: { caminho: arq, antigo: S('Trecho exato que está no arquivo'), novo: S('O que entra no lugar'), todas: { type: 'boolean', description: 'Trocar todas as ocorrências' } }, required: ['caminho', 'antigo', 'novo'] }, resumo: a => a.caminho,
        detalhe: async a => { const x = await depoisDaTroca(a); return verDif(x.antes, x.depois); }, fazer: async a => { const m = await trocar(a); return { texto: T`${m.caminho} mudou${m.vezes > 1 ? T` em ${m.vezes} lugares` : ''}.` }; } },
      { nome: 'escrever_arquivo', titulo: T('Escrever arquivo'), icone: 'arquivo-codigo', perguntar: true, pergunta: T('Posso gravar este arquivo?'), descricao: 'Cria um arquivo novo ou grava um arquivo inteiro por cima. Para mudar um pedaço, use trocar_trecho.', esquema: { type: 'object', properties: { caminho: arq, conteudo: S('Conteúdo inteiro do arquivo') }, required: ['caminho', 'conteudo'] }, resumo: a => a.caminho,
        detalhe: async a => verDif(await bruto(caminhoCerto(a.caminho)), String(a.conteudo)), fazer: async a => { const m = await escrever(a.caminho, a.conteudo); return `${m.caminho} ${m.antes == null ? T('criado') : T('gravado')}.`; } }
    ]
  });

  /* ---------- tela ---------- */
  const PESO = c => (c.match(/\//g) || []).length, icone = c => /\.(png|jpe?g|gif|webp|svg|ico|avif)$/i.test(c) ? 'imagem' : /\.(mp3|wav|ogg)$/i.test(c) ? 'musica' : eTexto(c) ? 'arquivo-codigo' : 'arquivo';
  function montar(caixaV, args) {
    let atual = '', filtro = '', vivo = true; const ficha = el('div.pj-ficha'), arvore = el('div.pj-arvore', { role: 'list', 'aria-label': T('Arquivos') }), topo = el('div.pj-topo'), raizV = el('div.pj', topo, el('div.pj-meio', el('div.pj-lado', ui().campo({ tipo: 'search', rotulo: T('Filtrar arquivos'), rotuloOculto: true, lugar: T('Filtrar arquivos'), aoMudar: v => { filtro = v.toLowerCase(); pintarA(); } }), arvore), ficha));
    async function pintarA() {
      const l = await listar().catch(() => []); if (!vivo) return; const mudou = new Set(historico.map(m => m.caminho)), dirs = new Map(), r = [];
      for (const a of l) { if (filtro && !a.caminho.toLowerCase().includes(filtro)) continue; const i = a.caminho.lastIndexOf('/'), d = i < 0 ? '' : a.caminho.slice(0, i); if (!dirs.has(d)) dirs.set(d, []); dirs.get(d).push(a); }
      const botao = a => el('button.pj-arq', { type: 'button', role: 'listitem', class: mudou.has(a.caminho) ? 'mudou' : '', 'aria-current': a.caminho === atual ? 'true' : null, onclick: () => mostrar(a.caminho) }, CA.icone(icone(a.caminho), 16), el('span', a.caminho.split('/').pop()), mudou.has(a.caminho) ? el('span.pj-ponto', { title: T('Mudou') }) : null);
      for (const [d, xs] of [...dirs].sort((a, b) => (a[0] ? 1 : 0) - (b[0] ? 1 : 0) || a[0].localeCompare(b[0]))) r.push(d ? el('details.pj-dir', { open: !!filtro || PESO(d) < 1 && dirs.size < 12 || xs.some(x => x.caminho === atual) }, el('summary', CA.icone('pasta', 16), el('span', d), el('span.pj-n', String(xs.length))), ...xs.slice(0, 400).map(botao)) : el('div', xs.map(botao)));
      arvore.replaceChildren(...(r.length ? r : [el('p.pj-nada', filtro ? T('Nada com esse nome.') : T('A pasta está vazia.'))]));
    }
    async function mostrar(c) {
      atual = c; raizV.classList.add('com-ficha'); for (const b of arvore.querySelectorAll('.pj-arq')) b.removeAttribute('aria-current'); pintarA();
      const voltar = ui().botaoIcone('voltar', T('Voltar aos arquivos'), () => { raizV.classList.remove('com-ficha'); }, { classe: 'pj-voltar' }), cab = extra => el('div.pj-cab', voltar, el('strong', { title: c }, c), ...extra);
      if (!eTexto(c)) return ficha.replaceChildren(cab([]), ui().vazio({ icone: icone(c), titulo: T('Sem visualização'), texto: T('Só arquivos de texto aparecem aqui.') }));
      let t; try { t = await ler(c); } catch (e) { return ficha.replaceChildren(cab([]), ui().vazio({ icone: 'cadeado', titulo: T('Não dá para mostrar'), texto: e.message })); } if (!vivo || atual !== c) return;
      const lang = c.split('.').pop().toLowerCase(), code = el('code.hljs'), H = window.hljs; if (H && t.length < 120000 && H.getLanguage(lang)) { code.innerHTML = H.highlight(t, { language: lang, ignoreIllegals: true }).value; } else code.textContent = t;
      const acoes = [ui().botao({ texto: T('Perguntar'), icone: 'conversa', tam: 'p', fazer: () => { CA.casca.mostrarConversa(); CA.compositor.adicionarParte({ tipo: 'arquivo', mime: 'text/plain', nome: c, tamanho: new Blob([t]).size, texto: t }); CA.compositor.focar(); } }), CA.palcoCodigo?.temPrevia?.(lang, t) ? ui().botaoIcone('tocar', T('Abrir na prévia'), () => CA.palcoCodigo.abrirCodigo(t, lang)) : null, ui().botaoIcone('copiar', T('Copiar'), (e, b) => ui().copiar(t, b))].filter(Boolean);
      const nl = t.split('\n').length; ficha.replaceChildren(cab(acoes), el('div.pj-codigo', { tabindex: 0 }, el('pre.pj-linhas', { 'aria-hidden': 'true' }, Array.from({ length: Math.min(nl, 20000) }, (_, i) => i + 1).join('\n')), el('pre', code))); CA.mov?.entrar?.(ficha, 'surgir');
    }
    function mostrarMudancas() {
      atual = ''; raizV.classList.add('com-ficha'); ficha.replaceChildren(el('div.pj-cab', ui().botaoIcone('voltar', T('Voltar aos arquivos'), () => raizV.classList.remove('com-ficha'), { classe: 'pj-voltar' }), el('strong', plural(historico.length, T('mudança'), T('mudanças')))), el('div.pj-hist', ...historico.slice().reverse().map(m => el('details.pj-mud', el('summary', CA.icone('diferenca', 16), el('span', m.caminho), ui().botao({ texto: T('Desfazer'), tam: 'p', tipo: 'quieto', fazer: async e => { e.preventDefault(); if (await desfazer(m.id)) ui().aviso(T`${m.caminho} voltou ao que era`, { tipo: 'ok' }); } })), verDif(m.antes, m.depois)))));
    }
    function pintar() {
      raizV.classList.toggle('vazia', !aberta());
      if (!aberta()) { topo.replaceChildren(ui().vazio({ icone: 'pasta-aberta', titulo: guardada ? T`Continuar em ${guardada.nome}?` : T('Abra a pasta do seu projeto'), texto: pode ? T('A IA lê os arquivos, propõe as mudanças e só grava com o seu ok. Arquivos de senha, como .env, ficam de fora.') : T('Este navegador deixa ler uma cópia da pasta. As mudanças saem num zip. Para gravar direto, use o Chrome ou o Edge no computador.'), acao: guardada ? el('div.pj-abrir', ui().botao({ texto: T('Reabrir'), tipo: 'principal', fazer: reabrir }), ui().botao({ texto: T('Escolher outra'), fazer: abrir })) : { texto: T('Escolher pasta'), fazer: abrir } })); return; }
      topo.replaceChildren(el('div.pj-nome', CA.icone('pasta-aberta', 20), el('strong', nome), copia ? el('span.selo', T('Cópia')) : null), el('div.pj-acoes', historico.length ? ui().botao({ texto: plural(historico.length, T('mudança'), T('mudanças')), icone: 'diferenca', tam: 'p', fazer: mostrarMudancas }) : null, ui().botaoIcone('refazer', T('Ler a pasta de novo'), async () => { cache = null; await pintarA(); }), ui().botaoIcone('mais-opcoes', T('Opções da pasta'), (e, b) => { ui().menu(b, [historico.length && { nome: T('Baixar o que mudou'), icone: 'baixar', fazer: () => baixarZip(true) }, { nome: T('Baixar tudo em zip'), icone: 'caixa', fazer: () => baixarZip(false) }, { nome: T('Abrir outra pasta'), icone: 'pasta', fazer: abrir }, '-', { nome: T('Fechar a pasta'), icone: 'fechar', fazer: fechar }].filter(Boolean)); })));
      if (!atual && !raizV.classList.contains('com-ficha')) ficha.replaceChildren(ui().vazio({ icone: 'arquivo-codigo', titulo: T('Escolha um arquivo'), texto: T('Ou volte à conversa e diga o que quer mudar no projeto.'), acao: { texto: T('Ir para a conversa'), tipo: 'padrao', fazer: () => { CA.casca.mostrarConversa(); CA.compositor.focar(); } } })); pintarA();
    }
    caixaV.append(raizV); pintar(); const s = CA.bus.on('pasta', pintar); if (args?.caminho && aberta()) mostrar(args.caminho); return () => { vivo = false; s?.(); };
  }
  CA.vistas.registrar({ id: 'pasta', nome: T('Pasta do projeto'), icone: 'pasta-aberta', largura: 'cheia', montar });
  const irPasta = () => CA.casca.mostrarVista('pasta');
  CA.ferramentasCompositor.registrar({ id: 'pasta', nome: T('Pasta do projeto'), icone: 'pasta-aberta', descricao: T('A IA lê e edita os seus arquivos'), ordem: 57, fazer: irPasta });
  CA.comandos.registrar({ id: 'pasta-projeto', nome: T('Abrir a pasta do projeto'), icone: 'pasta-aberta', grupo: T('Programar'), fazer: irPasta });
  CA.pastaProjeto = { abrir, fechar, reabrir, aberta, nome: () => nome, raiz: () => raiz, modo: () => copia ? 'copia' : raiz ? 'direto' : '', listar, ler, escrever, colocar, apagar, mover, trocar, trocarVarios, depoisDasTrocas, depoisDaTroca, buscar, eTexto, mudancas: () => historico.slice(), desfazer, zip, fazerZip, usarCopia: fs => { usarCopia(fs); pronta(); }, usarRaiz: h => { raiz = h; copia = null; nome = h.name; pronta(); }, verDif, ferramentas: caixaPasta.ferramentas };
})(window.CA);
