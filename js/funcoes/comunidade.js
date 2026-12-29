/* Murmelyn: comunidade de projetos (CA.comunidade). Um projeto vira um pacote que se manda por arquivo, link ou código,
   e quem recebe vê tudo antes de aceitar. Não há servidor, conta nem contador: a galeria é uma lista de arquivos do repositório.

   CA.comunidade
     empacotar(projetoId, {assistentes, prompts, habilidades, arquivos, conversa, nome, resumo, autor}) -> Promise<pacote>
     ler(texto|objeto) -> {ok, pacote, erro}      confere e limpa: só texto, só os campos daqui, com limite de tamanho
     vigiar(pacote) -> {travas:[…], avisos:[…]}   procura chave de API, senha, e-mail e telefone antes de compartilhar
     codigo(pacote) -> Promise<texto>             "murmelyn1.…" (deflate em base64url)      link(pacote) -> Promise<url|''>
     abrirCodigo(texto) -> Promise<{ok,…}>        aceita código, link ou o JSON
     mostrar(pacote, {origem})                    a prévia, com o que entra e o que fica de fora
     adicionar(pacote, escolha) -> Promise<projeto>      galeria() -> [pacote]      buscarNovidades()

   pacote = {tipo:'murmelyn-projeto', versao:1, id, nome, resumo, autor, idioma, licenca, etiquetas[], icone, cor, instrucoes,
             comecos[], assistentes[{nome,descricao,instrucoes,abertura,comecos[]}], prompts[{nome,texto}], habilidades[{nome,descricao,texto}],
             arquivos[{nome,texto}], traducoes{en:{nome,resumo,instrucoes,…}}}
   Nunca entram: chaves, conversas (a menos que a pessoa escolha uma), memória, ajustes, servidores MCP e modelo.
   O que chega de fora não liga nada sozinho: habilidade entra desligada, e nenhum ajuste muda. */
'use strict';
(function (CA) {
  const U = CA.util, el = U.el, ui = () => CA.ui, O = () => CA.organizacao.projetos;
  const REPO = 'samuelsimon2609-cmd/murmelyn', INDICE = `https://raw.githubusercontent.com/${REPO}/main/comunidade/indice.json`, ENVIAR = `https://github.com/${REPO}/upload/main/comunidade/projetos`, GUIA = `https://github.com/${REPO}/blob/main/comunidade/LEIA-ME.md`;
  const MAX = 3 * 1048576, LINK_MAX = 16000;
  const plural = (n, a, b) => `${U.num(n)} ${n === 1 ? a : b}`;

  /* ================= conferir ================= */
  const tira = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]|[\u{e0000}-\u{e007f}]/gu, '');   // letra invisível esconde instrução
  const txt = (v, n) => typeof v === 'string' ? tira(v).slice(0, n).trim() : '', linha = (v, n) => txt(v, n).replace(/\s+/g, ' ');
  const lista = (v, n, fn) => (Array.isArray(v) ? v : []).slice(0, n).map(fn).filter(Boolean);
  const partes = o => ({
    nome: linha(o.nome, 60), resumo: linha(o.resumo, 240), instrucoes: txt(o.instrucoes, 24000), comecos: lista(o.comecos, 8, x => linha(x, 400)),
    assistentes: lista(o.assistentes, 12, a => a && linha(a.nome, 60) && txt(a.instrucoes, 24000) ? { nome: linha(a.nome, 60), descricao: linha(a.descricao, 200), instrucoes: txt(a.instrucoes, 24000), abertura: txt(a.abertura, 600), comecos: lista(a.comecos, 6, x => linha(x, 300)) } : null),
    prompts: lista(o.prompts, 60, p => p && linha(p.nome, 80) && txt(p.texto, 24000) ? { nome: linha(p.nome, 80), texto: txt(p.texto, 24000) } : null),
    habilidades: lista(o.habilidades, 12, h => h && linha(h.nome, 64) && txt(h.texto, 60000) ? { nome: linha(h.nome, 64), descricao: linha(h.descricao, 600), texto: txt(h.texto, 60000) } : null),
    arquivos: lista(o.arquivos, 40, a => a && linha(a.nome, 120) && txt(a.texto, 1000000) ? { nome: linha(a.nome, 120).replace(/[\\/:*?"<>|]/g, '-'), texto: txt(a.texto, 1000000) } : null)
  });
  function ler(t) {
    const ruim = erro => ({ ok: false, erro }); let o = t;
    if (typeof t === 'string') { if (t.length > MAX) return ruim(T('Este arquivo é grande demais para ser um projeto.')); try { o = JSON.parse(t.replace(/^\ufeff/, '')); } catch (e) { return ruim(T('Não reconheci o arquivo. Um projeto termina em .murmelyn.json.')); } }
    if (!o || CA.nomeNovo(o.tipo) !== 'murmelyn-projeto') return ruim(T('Este arquivo não é um projeto do Murmelyn.')); if (+o.versao > 1) return ruim(T('Este projeto foi feito numa versão mais nova do Murmelyn. Atualize o app e tente de novo.'));
    const p = { tipo: 'murmelyn-projeto', versao: 1, id: linha(o.id, 60).toLowerCase().replace(/[^a-z0-9-]/g, '-'), autor: linha(o.autor, 60), idioma: /^[a-z]{2,3}$/.test(o.idioma) ? o.idioma : 'pt', licenca: linha(o.licenca, 40), etiquetas: lista(o.etiquetas, 6, x => linha(x, 24)), icone: CA.icones[o.icone] ? o.icone : 'pasta', cor: linha(o.cor, 10), ...partes(o) };
    if (!p.nome) return ruim(T('Este projeto está sem nome.')); if (!p.instrucoes && !p.assistentes.length && !p.prompts.length && !p.habilidades.length && !p.arquivos.length) return ruim(T('Este projeto está vazio.'));
    if (o.traducoes && typeof o.traducoes === 'object') { p.traducoes = {}; for (const [k, v] of Object.entries(o.traducoes).slice(0, 40)) if (/^[a-z]{2,3}$/.test(k) && v) p.traducoes[k] = partes(v); }
    return { ok: true, pacote: p, erro: '' };
  }
  /* o pacote no idioma da pessoa, se alguém traduziu; senão em inglês; senão como veio */
  function noIdioma(p) {
    const id = CA.idioma.id, t = p.idioma === id ? null : p.traducoes?.[id] || (p.idioma === 'en' ? null : p.traducoes?.en); if (!t) return p;
    const r = { ...p, idioma: p.traducoes[id] ? id : 'en' }; for (const [k, v] of Object.entries(t)) if (Array.isArray(v) ? v.length : v) r[k] = v; return r;
  }

  /* ================= segredo que não pode sair ================= */
  const CHAVE = /\b(sk-[\w-]{16,}|AIza[\w-]{30,}|gsk_\w{20,}|xai-\w{20,}|hf_\w{20,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|AKIA[0-9A-Z]{12,}|pplx-\w{20,}|ey[A-Za-z0-9_-]{20,}\.ey[\w-]{20,}\.[\w-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/, SENHA = /\b(senha|password|passwd|contraseña|token|secret)\s*[:=]\s*\S{4,}/i, EMAIL = /[\w.+-]+@[\w-]+\.[\w.]{2,}/, FONE = /(?:\+?\d{1,3}[ .-]?)?\(?\d{2,3}\)?[ .-]?\d{4,5}[ .-]?\d{4}\b/, CPF = /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/;
  function vigiar(p) {
    const campos = [[T('as instruções'), p.instrucoes], ...p.assistentes.map(a => [a.nome, a.instrucoes + ' ' + a.abertura]), ...p.prompts.map(x => [x.nome, x.texto]), ...p.habilidades.map(h => [h.nome, h.texto]), ...p.arquivos.map(a => [a.nome, a.texto])], travas = [], avisos = [];
    for (const [onde, t] of campos) { if (CHAVE.test(t)) travas.push(T`Parece haver uma chave de acesso em ${onde}. Tire antes de compartilhar.`); if (SENHA.test(t)) avisos.push(T`Pode haver uma senha em ${onde}.`); if (CPF.test(t) || FONE.test(t) || EMAIL.test(t)) avisos.push(T`Há e-mail, telefone ou documento em ${onde}.`); }
    return { travas, avisos };
  }

  /* ================= empacotar ================= */
  async function empacotar(id, e = {}) {
    const p = O().get(id); if (!p) throw new Error(T('Projeto não encontrado')); const A = CA.assistentes, arquivos = [];
    for (const a of p.arquivos) if (!e.arquivos || e.arquivos.includes(a.id)) { const g = await CA.db.get('arquivos', a.id); if (g?.texto) arquivos.push({ nome: a.nome, texto: g.texto }); }
    if (e.conversa) { const c = CA.conversas.get(e.conversa); if (c) arquivos.push({ nome: (c.titulo || T('Conversa')).slice(0, 80) + '.md', texto: CA.conversas.caminho(c).map(n => `## ${n.papel === 'user' ? T('Pessoa') : T('IA')}\n\n${CA.conversas.textoDe(n)}`).join('\n\n') }); }
    const r = ler({ tipo: 'murmelyn-projeto', versao: 1, id: U.semAcento(e.nome || p.nome).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'projeto', nome: e.nome || p.nome, resumo: e.resumo || '', autor: e.autor || '', licenca: e.licenca || 'CC0-1.0', idioma: CA.idioma.id, icone: p.icone, cor: p.cor, instrucoes: p.instrucoes,
      assistentes: (e.assistentes || []).map(i => A.get(i)).filter(Boolean).map(a => ({ nome: a.nome, descricao: a.descricao, instrucoes: a.instrucoes, abertura: a.abertura, comecos: a.comecos })), prompts: (e.prompts || []).map(i => A.prompts.get(i)).filter(Boolean), habilidades: CA.habilidades.lista().filter(h => (e.habilidades || []).includes(h.id)), arquivos });
    if (!r.ok) throw new Error(r.erro); return r.pacote;
  }
  const enxuto = p => { const r = {}; for (const [k, v] of Object.entries(p)) if (Array.isArray(v) ? v.length : v) r[k] = v; return r; };
  const paraTexto = p => JSON.stringify(enxuto(p), null, 1), nomeArquivo = p => (p.id || 'projeto') + '.murmelyn.json';
  const paraB64 = b => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const deB64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  async function codigo(p) { const c = new CompressionStream('deflate-raw'), w = c.writable.getWriter(); w.write(new TextEncoder().encode(JSON.stringify(enxuto(p)))); w.close(); return 'murmelyn1.' + paraB64(new Uint8Array(await new Response(c.readable).arrayBuffer())); }
  async function link(p) { if (!/^https?:$/.test(location.protocol)) return ''; const c = await codigo(p); return c.length > LINK_MAX ? '' : location.href.split('#')[0] + '#projeto=' + c; }
  async function abrirCodigo(t) {
    t = String(t || '').trim(); if (t.startsWith('{')) return ler(t); const m = new RegExp(CA.codigoDoApp + '([A-Za-z0-9_-]+)').exec(t); if (!m) return { ok: false, erro: T('Não reconheci o código. Ele começa com murmelyn1.') };
    try {
      const d = new DecompressionStream('deflate-raw'), w = d.writable.getWriter(); w.write(deB64(m[1])).catch(() => {}); w.close().catch(() => {});
      const r = d.readable.getReader(), pedacos = []; let n = 0; for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > MAX) { r.cancel().catch(() => {}); return { ok: false, erro: T('Este projeto é grande demais.') }; } pedacos.push(value); }
      const junto = new Uint8Array(n); let i = 0; for (const x of pedacos) { junto.set(x, i); i += x.length; } return ler(new TextDecoder().decode(junto));
    } catch (e) { return { ok: false, erro: T('O código chegou incompleto. Peça de novo a quem mandou.') }; }
  }

  /* ================= receber ================= */
  async function adicionar(p, q = {}) {
    const quer = k => q[k] !== false, novo = await O().criar({ nome: p.nome, icone: p.icone, cor: p.cor, instrucoes: quer('instrucoes') ? p.instrucoes : '' });
    if (quer('arquivos')) for (const a of p.arquivos) { try { await O().guardarTexto(novo.id, a.nome, a.texto); } catch (e) { console.error('[comunidade]', e.message); } }
    if (quer('assistentes')) for (const a of p.assistentes) CA.assistentes.salvar({ id: null, nome: a.nome, descricao: a.descricao, instrucoes: a.instrucoes, abertura: a.abertura, comecos: a.comecos, icone: p.icone, grupo: 'meu' });
    if (quer('prompts')) for (const x of [...p.prompts, ...p.comecos.map(c => ({ nome: c.slice(0, 80), texto: c }))]) CA.assistentes.prompts.salvar({ id: null, nome: x.nome, texto: x.texto, pasta: p.nome });
    if (quer('habilidades')) for (const h of p.habilidades) CA.habilidades.salvar({ nome: h.nome, descricao: h.descricao, texto: h.texto, ligada: false });
    return novo;
  }
  const ORIGEM = { galeria: T('Da galeria que vem com o app'), internet: T('Da galeria na internet'), arquivo: T('De um arquivo que você abriu'), link: T('De um link ou código') };
  const conta = p => [p.instrucoes && T('instruções'), p.assistentes.length && plural(p.assistentes.length, T('assistente'), T('assistentes')), (p.prompts.length + p.comecos.length) && plural(p.prompts.length + p.comecos.length, T('pedido pronto'), T('pedidos prontos')), p.habilidades.length && plural(p.habilidades.length, T('habilidade'), T('habilidades')), p.arquivos.length && plural(p.arquivos.length, T('arquivo'), T('arquivos'))].filter(Boolean);
  function mostrar(original, { origem = 'arquivo' } = {}) {
    const p = noIdioma(original), u = ui(), marcas = {}, corpo = [];
    const dobra = (nome, t) => el('details.com-dobra', el('summary', nome), el('pre.com-texto', { tabindex: 0 }, t));
    const parte = (k, nome, desc, itens) => { if (!itens.length) return; marcas[k] = u.caixa({ rotulo: nome, descricao: desc, valor: true }); corpo.push(el('section.com-parte', marcas[k], itens)); };
    corpo.push(el('p.com-origem', CA.icone(origem === 'galeria' ? 'certo' : 'alerta', 16), ORIGEM[origem] + (p.autor ? T`. Quem fez diz ser ${p.autor}` : '') + '.'));
    if (origem !== 'galeria') corpo.push(el('p.com-nota', T('Leia antes de aceitar. As instruções mandam em como a IA responde dentro deste projeto. Nada roda sozinho e nenhum ajuste muda.')));
    parte('instrucoes', T('Instruções do projeto'), '', p.instrucoes ? [dobra(T('Ler as instruções'), p.instrucoes)] : []);
    parte('assistentes', T('Assistentes'), '', p.assistentes.map(a => dobra(a.nome, [a.descricao, a.instrucoes].filter(Boolean).join('\n\n'))));
    parte('prompts', T('Pedidos prontos'), T('Vão para a sua biblioteca de prompts'), [...p.prompts.map(x => dobra(x.nome, x.texto)), ...p.comecos.map(c => el('p.com-comeco', c))]);
    parte('habilidades', T('Habilidades'), T('Entram desligadas. Você liga em Ajustes, Habilidades, depois de ler'), p.habilidades.map(h => dobra(h.nome, [h.descricao, h.texto].filter(Boolean).join('\n\n'))));
    parte('arquivos', T('Arquivos'), '', p.arquivos.map(a => dobra(`${a.nome}, ${U.tamanho(new Blob([a.texto]).size)}`, a.texto.slice(0, 20000) + (a.texto.length > 20000 ? '\n…' : ''))));
    return u.dialogo({ titulo: p.nome, descricao: p.resumo, largura: 'g', classe: 'com-previa', corpo, acoes: [{ texto: T('Agora não') }, { texto: T('Adicionar projeto'), icone: 'mais', tipo: 'principal', fazer: async () => {
      const q = {}; for (const [k, m] of Object.entries(marcas)) q[k] = m.valor; const n = await adicionar(p, q); u.aviso(T`${n.nome} entrou nos seus projetos`, { tipo: 'ok' }); CA.casca.mostrarVista('projeto', { id: n.id });
    } }] });
  }
  async function receber(t, origem) { const r = await abrirCodigo(t); if (!r.ok) { ui().aviso(r.erro, { tipo: 'erro' }); return false; } mostrar(r.pacote, { origem }); return true; }
  async function abrirArquivo() { const f = (await U.escolherArquivo({ aceita: '.json,application/json' }))?.[0]; if (!f) return; if (f.size > MAX) return void ui().aviso(T('Este arquivo é grande demais para ser um projeto.'), { tipo: 'erro' }); return receber(await U.lerArquivo(f), 'arquivo'); }
  async function colar() { const v = await ui().perguntar({ titulo: T('Abrir um projeto'), texto: T('Cole o link ou o código que alguém mandou. Você vê tudo antes de aceitar.'), rotulo: T('Link ou código'), linhas: 4, sim: T('Ver o projeto') }); if (v) return receber(v, 'link'); }

  /* ================= compartilhar ================= */
  async function escolherProjeto() {
    const l = O().lista(); if (!l.length) { ui().aviso(T('Você ainda não tem projeto. Crie um em Projetos e volte aqui.'), { acao: { texto: T('Abrir projetos'), fazer: () => CA.casca.mostrarVista('projetos') } }); return; }
    if (l.length === 1) return compartilhar(l[0].id); let v = l[0].id;
    ui().dialogo({ titulo: T('Qual projeto?'), corpo: ui().selecao({ rotulo: T('Projeto'), valor: v, opcoes: l.map(p => ({ valor: p.id, nome: p.nome, icone: p.icone })), aoMudar: x => { v = x; } }), acoes: [{ texto: T('Cancelar') }, { texto: T('Continuar'), tipo: 'principal', fazer: () => { setTimeout(() => compartilhar(v), 60); } }] });
  }
  function compartilhar(id) {
    const p = O().get(id), u = ui(); if (!p) return; const A = CA.assistentes, marc = { arquivos: new Map(), assistentes: new Map(), prompts: new Map(), habilidades: new Map() };
    const meus = A.lista().filter(a => !a.fabrica || a.mudado), pr = A.prompts.lista().filter(x => !x.fabrica || x.mudado), hb = CA.habilidades.lista(), cs = CA.conversas.lista().filter(c => c.pasta === id && !c.temporaria);
    const nome = u.campo({ rotulo: T('Nome'), valor: p.nome, max: 60 }), resumo = u.campo({ rotulo: T('Para que serve, em uma frase'), lugar: T('Ajuda a planejar a horta de casa'), max: 240 }), autor = u.campo({ rotulo: T('Quem fez (se quiser)'), lugar: T('Um nome ou apelido. Aparece para quem receber'), max: 60 }); let conversa = '';
    const grupo = (k, tit, itens, liga) => itens.length ? el('details.com-dobra', { open: k === 'arquivos' }, el('summary', `${tit} (${itens.length})`), itens.map(i => { const c = u.caixa({ rotulo: i.nome, valor: liga }); marc[k].set(i.id, c); return c; })) : null;
    const saida = el('div.com-saida', { role: 'status' }), pega = k => [...marc[k]].filter(([, c]) => c.valor).map(([i]) => i);
    async function fazer() {
      nome.erro(nome.valor.trim() ? '' : T('Dê um nome.')); resumo.erro(resumo.valor.trim() ? '' : T('Diga para que serve.')); if (!nome.valor.trim() || !resumo.valor.trim()) return null;
      const pac = await empacotar(id, { nome: nome.valor, resumo: resumo.valor, autor: autor.valor, conversa, arquivos: pega('arquivos'), assistentes: pega('assistentes'), prompts: pega('prompts'), habilidades: pega('habilidades') }), v = vigiar(pac);
      saida.replaceChildren(...v.travas.map(t => el('p.com-trava', CA.icone('cadeado', 16), t)), ...v.avisos.map(t => el('p.com-alerta', CA.icone('alerta', 16), t)));
      if (v.travas.length) return null; if (v.avisos.length && !(await u.confirmar({ titulo: T('Compartilhar mesmo assim?'), texto: v.avisos.join(' '), sim: T('Compartilhar'), nao: T('Voltar') }))) return null; return pac;
    }
    const arquivo = async () => { const x = await fazer(); if (!x) return; const f = new File([paraTexto(x)], nomeArquivo(x), { type: 'application/json' }); if (CA.amb.toque && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], title: x.nome }); return; } catch (e) { if (e.name === 'AbortError') return; } } U.baixar(f.name, f); u.aviso(T('Arquivo pronto para mandar'), { tipo: 'ok' }); };
    const mandarLink = async () => { const x = await fazer(); if (!x) return; const l = await link(x), c = l || await codigo(x); if (c.length > 60000) return void u.aviso(T('Este projeto é grande para um link. Mande o arquivo.')); if (await U.copiar(c)) u.aviso(l ? T('Link copiado') : T('Código copiado. Quem receber cola em Comunidade, Abrir link ou código.'), { tipo: 'ok' }); };
    const galeria = async () => { const x = await fazer(); if (!x) return; U.baixar(nomeArquivo(x), new Blob([paraTexto(x)], { type: 'application/json' })); comoEnviar(x); };
    u.dialogo({ titulo: T('Compartilhar projeto'), descricao: T('Vão as instruções e só o que você marcar. Chaves, memória, ajustes e conversas ficam com você.'), largura: 'g', classe: 'com-dividir', corpo: [nome, resumo, autor,
      grupo('arquivos', T('Arquivos do projeto'), p.arquivos, true), grupo('assistentes', T('Assistentes que você criou'), meus, false), grupo('prompts', T('Prompts que você criou'), pr, false), grupo('habilidades', T('Habilidades'), hb, false),
      cs.length ? u.selecao({ rotulo: T('Incluir uma conversa'), dica: T('Quem receber lê a conversa inteira.'), valor: '', opcoes: [{ valor: '', nome: T('Nenhuma') }, ...cs.map(c => ({ valor: c.id, nome: c.titulo || T('Sem título') }))], aoMudar: v => { conversa = v; } }) : null, saida].filter(Boolean),
    acoes: [{ texto: T('Pôr na galeria'), icone: 'globo', fazer: async () => { await galeria(); return false; } }, { texto: /^http/.test(location.protocol) ? T('Copiar link') : T('Copiar código'), icone: 'link', fazer: async () => { await mandarLink(); return false; } }, { texto: T('Mandar arquivo'), icone: 'compartilhar', tipo: 'principal', fazer: async () => { await arquivo(); return false; } }] });
  }
  function comoEnviar(x) {
    ui().dialogo({ titulo: T('Pôr na galeria'), descricao: T('A galeria é uma pasta do repositório no GitHub. O que entra lá fica público, e alguém lê antes de aceitar.'), corpo: el('ol.com-passos', el('li', x ? T`O arquivo ${nomeArquivo(x)} já foi baixado.` : T('Em Projetos, abra o seu e baixe o arquivo em Compartilhar.')), el('li', T('Abra a página de envio e entre na sua conta do GitHub.')), el('li', T('Solte o arquivo na página e toque em "Propose changes".'))),
      acoes: [{ texto: T('Ler as regras'), fazer: () => { window.open(GUIA, '_blank', 'noopener'); return false; } }, { texto: T('Abrir a página de envio'), icone: 'externo', tipo: 'principal', fazer: () => { window.open(ENVIAR, '_blank', 'noopener'); } }] });
  }

  /* ================= galeria ================= */
  let daRede = [];
  const doApp = () => (CA.comunidadeInicial || []).map(p => ler(p)).filter(r => r.ok).map(r => ({ ...r.pacote, de: 'galeria' }));
  const galeria = () => { const m = new Map(doApp().map(p => [p.id, p])); for (const p of daRede) if (!m.has(p.id)) m.set(p.id, p); return [...m.values()]; };
  async function buscarNovidades() {
    let r; try { r = await fetch(INDICE, { cache: 'no-cache', credentials: 'omit', referrerPolicy: 'no-referrer' }); } catch (e) { throw new Error(T('Não consegui abrir a galeria na internet. Os projetos que vieram com o app continuam aqui.')); }
    if (!r.ok) throw new Error(T('A galeria na internet ainda não está no ar. Os projetos que vieram com o app continuam aqui.'));
    const t = await r.text(); if (t.length > 8 * MAX) throw new Error(T('A galeria veio grande demais.')); let o; try { o = JSON.parse(t); } catch (e) { throw new Error(T('A galeria veio com defeito. Tente mais tarde.')); }
    const antes = galeria().length; daRede = (Array.isArray(o.projetos) ? o.projetos : []).slice(0, 500).map(p => ler(p)).filter(x => x.ok).map(x => ({ ...x.pacote, de: 'internet' })); CA.db.por('kv', { id: 'cache:comunidade', lista: daRede, quando: Date.now() }).catch(() => {}); return galeria().length - antes;
  }
  function montar(caixa) {
    const u = ui(), grade = el('div.com-grade'); let busca = '', so = true;
    const cartao = p => { const q = noIdioma(p); return el('button.com-cartao', { type: 'button', dataset: { projeto: p.id }, onclick: () => mostrar(p, { origem: p.de }) }, el('span.com-selo-ic', { dataset: { destaque: p.cor } }, CA.icone(p.icone, 22)), el('strong', q.nome), el('span.com-resumo', q.resumo), el('span.com-tem', conta(q).join(' · ')), el('span.com-autor', [p.autor && T`por ${p.autor}`, q.idioma !== CA.idioma.id && (CA.idioma.LISTA.find(l => l.id === q.idioma)?.nome || q.idioma)].filter(Boolean).join(' · '))); };
    const pintar = () => { const b = U.semAcento(busca), l = galeria().filter(p => { const q = noIdioma(p); return (!so || q.idioma === CA.idioma.id || p.de === 'galeria') && (!b || U.semAcento([q.nome, q.resumo, p.autor, ...p.etiquetas].join(' ')).includes(b)); }); grade.replaceChildren(...(l.length ? l.map(cartao) : [u.vazio({ icone: 'buscar', titulo: T('Nada com esse nome'), texto: T('Tente outra palavra ou veja todos os idiomas.') })])); };
    caixa.append(el('div.com', el('header.com-topo', el('h1.tv', T('Comunidade')), el('p', T('Projetos prontos para usar e um jeito simples de passar os seus adiante. Você vê tudo o que vem dentro antes de aceitar.'))),
      el('div.com-acoes', u.botao({ texto: T('Compartilhar um projeto'), icone: 'compartilhar', tipo: 'principal', fazer: escolherProjeto }), u.botao({ texto: T('Abrir arquivo'), icone: 'pasta-aberta', fazer: abrirArquivo }), u.botao({ texto: T('Abrir link ou código'), icone: 'link', fazer: colar }), u.botao({ texto: T('Pôr na galeria'), icone: 'globo', tipo: 'quieto', fazer: () => comoEnviar() })),
      el('div.com-filtro', u.campo({ rotulo: T('Procurar'), rotuloOculto: true, tipo: 'search', lugar: T('Procurar projeto'), aoMudar: v => { busca = v; pintar(); } }), u.interruptor({ rotulo: T('Só no meu idioma'), valor: so, aoMudar: v => { so = v; pintar(); } }), u.botao({ texto: T('Buscar novidades'), icone: 'sincronizar', titulo: T('Baixa a lista do GitHub'), fazer: async () => { try { const n = await buscarNovidades(); u.aviso(n > 0 ? plural(n, T('projeto novo'), T('projetos novos')) : T('Você já tem todos'), { tipo: 'ok' }); } catch (e) { u.aviso(e.message, { tipo: 'info' }); } pintar(); } })), grade)); pintar();
  }
  CA.comunidade = { REPO, ler, vigiar, empacotar, codigo, link, abrirCodigo, mostrar, adicionar, compartilhar, comoEnviar, galeria, buscarNovidades, noIdioma, paraTexto };
  CA.vistas.registrar({ id: 'comunidade', nome: T('Comunidade'), icone: 'equipe', largura: 'cheia', montar });
  CA.itensLateral.registrar({ id: 'comunidade', nome: T('Comunidade'), icone: 'pessoas', ordem: 25, descricao: T('Projetos prontos de outras pessoas e como compartilhar os seus.'), fazer: () => CA.casca.mostrarVista('comunidade') });
  CA.comandos.registrar({ id: 'compartilhar-projeto', nome: T('Compartilhar um projeto'), icone: 'compartilhar', grupo: T('Comunidade'), termos: 'enviar link pacote exportar', fazer: escolherProjeto });
  CA.comandos.registrar({ id: 'abrir-projeto', nome: T('Abrir projeto de outra pessoa'), icone: 'pasta-aberta', grupo: T('Comunidade'), termos: 'importar link codigo arquivo', fazer: colar });
  CA.aoIniciar(async function comunidade() {
    try { const g = await CA.db.get('kv', 'cache:comunidade'); daRede = (g?.lista || []).map(p => ler(p)).filter(x => x.ok).map(x => ({ ...x.pacote, de: 'internet' })); } catch (e) { /* só a do app */ }
    const vindo = new RegExp('^#projeto=(' + CA.codigoDoApp + '[\\w-]+)$').exec(location.hash); if (vindo) { history.replaceState(history.state, '', location.href.split('#')[0]); setTimeout(() => receber(vindo[1], 'link'), 400); }
  }, 800);
})(window.CA);
