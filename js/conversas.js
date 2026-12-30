/* Murmelyn: conversas. Cada conversa é uma árvore de mensagens guardada no IndexedDB deste navegador.
   API (CA.conversas), além do que está no CONTRATO:
   abrir(id) -> Promise<conv>     já muda a atual na hora; busca as imagens guardadas antes de avisar 'conversa:abriu'
   lista()                        todas as que têm mensagem, menos as temporárias (inclui arquivadas: olhe conv.arquivada)
   renomear(id, t, {manual})      manual:false = título automático (não trava o título)
   duplicar(id, {ate})            com ate (id de mensagem) leva só o caminho até ela
   irPara(conv, noId)             troca de ramo até a mensagem aparecer (usado pela busca)
   tirarNo(conv, noId)            tira a mensagem e o que veio depois; devolve função desfazer
   hidratar(conv|no|partes)       traz de volta o base64 que mora na loja 'arquivos' (parte.ref)
   completa(id)                   cópia inteira, com os anexos, para exportar
   importar(obj)                  aceita conversa de fora, limpa e devolve a conversa nova
   guardar(id)                    transforma temporária em conversa normal
   descarregar()                  grava agora tudo que estava esperando
   Eventos: 'conversas', 'conversa:abriu', 'conversa:mudou' (conv), 'conversa:apagada' {id}, 'armazenamento:erro' {erro}. */
'use strict';
(function (CA) {
  const U = CA.util, bus = CA.bus;
  const GRANDE = 2048;               // base64 maior que isto sai da conversa e vai para a loja 'arquivos'
  const ESPERA = 400, ESPERA_MAX = 2000;
  const mapa = new Map();            // id -> conversa em memória
  const bases = new Map();           // id -> retrato (hashes) da última versão gravada, para juntar com outra aba
  const filas = new Map();           // id -> Promise da gravação em curso
  const pendentes = new Map();       // id -> {t, desde}
  const gravados = new WeakSet();    // partes cujo base64 já está no banco
  const gerandoAqui = new Set();     // ids de mensagens que ESTA aba está gerando (o motor avisa)
  const ABA = U.uid('a');
  let idAtual = null, carga = null, avisouErro = false;

  /* ---------- formato ---------- */
  const PARAMS = { temperatura: null, maxTokens: null, raciocinio: 'auto', busca: false };
  const ID_OK = /^[\w-]{1,80}$/;
  const texto = v => typeof v === 'string' ? v : '';
  function normalizarParte(p) {
    if (!p || typeof p !== 'object') return null;
    if (p.tipo === 'texto') return { ...p, texto: texto(p.texto) };
    if (p.tipo === 'ferramenta') return { tipo: 'ferramenta', id: texto(p.id), nome: texto(p.nome), titulo: texto(p.titulo), servidor: texto(p.servidor), icone: texto(p.icone), args: p.args && typeof p.args === 'object' ? p.args : {}, estado: ['ok', 'erro', 'negada'].includes(p.estado) ? p.estado : 'parada', resultado: texto(p.resultado), ms: +p.ms || 0, ...(Array.isArray(p.imagens) ? { imagens: p.imagens.filter(i => i && /^image\/(png|jpeg|webp|gif)$/.test(i.mime) && typeof i.dados === 'string').slice(0, 4).map(i => ({ mime: i.mime, dados: i.dados })) } : {}), ...(Array.isArray(p.saidas) ? { saidas: p.saidas.filter(s => s && typeof s.nome === 'string' && typeof s.dados === 'string').slice(0, 6).map(s => ({ nome: s.nome, dados: s.dados })) } : {}) };
    return ['imagem', 'arquivo', 'audio'].includes(p.tipo) ? { ...p, mime: texto(p.mime), nome: texto(p.nome) } : null;
  }
  function novoNo(n = {}) {
    return {
      id: U.uid('n'), pai: null, papel: 'user', pensamento: '', msPensando: 0, provId: null, modelo: null, uso: null, msPrimeiro: 0, ms: 0,
      estado: 'ok', erro: null, criado: Date.now(), voto: 0, favorita: false, ...n,
      filhos: Array.isArray(n.filhos) ? n.filhos.slice() : [], fontes: Array.isArray(n.fontes) ? n.fontes : [],
      partes: (Array.isArray(n.partes) ? n.partes : []).map(normalizarParte).filter(Boolean), extra: n.extra && typeof n.extra === 'object' ? n.extra : {}
    };
  }
  function novaConv(c = {}) {
    const agora = Date.now();
    return {
      id: U.uid('c'), titulo: T('Nova conversa'), tituloManual: false, criada: agora, mudada: agora, fixada: false, arquivada: false, pasta: null,
      provId: null, modelo: null, assistente: null, sistema: '', nos: {}, raizes: [], folha: null, temporaria: false, rascunho: '', ativos: {}, rev: 0, vv: {}, ...c,
      etiquetas: Array.isArray(c.etiquetas) ? c.etiquetas.slice() : [], params: { ...PARAMS, ...(c.params || {}) }
    };
  }
  /* Conserta o que veio do banco ou de um arquivo: ligações quebradas, ciclos, campos faltando. */
  function normalizar(c) {
    const conv = novaConv(c), nos = {};
    for (const [id, n] of Object.entries(c.nos || {})) if (ID_OK.test(id) && id !== '__proto__' && n && typeof n === 'object') { nos[id] = novoNo({ ...n, id }); if (nos[id].papel !== 'user') nos[id].papel = 'assistant'; }
    for (const n of Object.values(nos)) {
      if (n.pai != null && !nos[n.pai]) n.pai = null;
      for (let p = n.pai, vistos = new Set([n.id]); p != null; p = nos[p].pai) { if (vistos.has(p)) { n.pai = null; break; } vistos.add(p); }
    }
    for (const n of Object.values(nos)) n.filhos = n.filhos.filter((f, i, a) => nos[f] && nos[f].pai === n.id && a.indexOf(f) === i);
    conv.raizes = (Array.isArray(c.raizes) ? c.raizes : []).filter((r, i, a) => nos[r] && nos[r].pai == null && a.indexOf(r) === i);
    for (const n of Object.values(nos)) { const l = n.pai == null ? conv.raizes : nos[n.pai].filhos; if (!l.includes(n.id)) l.push(n.id); }
    conv.nos = nos; conv.titulo = texto(c.titulo) || T('Conversa sem título'); conv.ativos = c.ativos && typeof c.ativos === 'object' ? { ...c.ativos } : {};
    if (!nos[conv.folha]) conv.folha = conv.raizes.length ? descer(conv, conv.raizes[conv.raizes.length - 1]) : null;
    return conv;
  }
  const vazia = c => !c.raizes.length;
  const visiveis = () => [...mapa.values()].filter(c => !c.temporaria && !vazia(c));

  /* ---------- árvore ---------- */
  const chavePai = pai => pai == null ? 'raiz' : pai;
  const irmaosDe = (conv, n) => n.pai == null ? conv.raizes : conv.nos[n.pai].filhos;
  function descer(conv, id) {
    for (;;) {
      const f = conv.nos[id].filhos.filter(x => conv.nos[x]); if (!f.length) return id;
      const a = conv.ativos && conv.ativos[id]; id = f.includes(a) ? a : f[f.length - 1];
    }
  }
  function caminho(conv, ate) {
    const r = []; let id = ate === undefined ? conv && conv.folha : ate;
    const vistos = new Set();
    while (id != null && conv.nos[id] && !vistos.has(id)) { vistos.add(id); r.push(conv.nos[id]); id = conv.nos[id].pai; }
    return r.reverse();
  }
  function marcarAtivos(conv, id) { for (const n of caminho(conv, id)) conv.ativos[chavePai(n.pai)] = n.id; }
  function adicionar(conv, paiId, dados, { folha = true, silencioso = false } = {}) {
    if (paiId != null && !conv.nos[paiId]) paiId = null;
    const n = novoNo({ ...dados, pai: paiId ?? null, filhos: [] });
    if (conv.nos[n.id]) n.id = U.uid('n');
    const eraVazia = vazia(conv);
    conv.nos[n.id] = n; irmaosDe(conv, n).push(n.id);
    if (folha) { conv.folha = n.id; marcarAtivos(conv, n.id); }
    conv.mudada = Date.now(); mapa.set(conv.id, conv);
    if (eraVazia && !conv.temporaria) CA.ls.tirar('rascunho-novo');
    salvar(conv);
    if (!silencioso) bus.emit('conversa:mudou', conv);
    if (!conv.temporaria) bus.emit('conversas');
    return n;
  }
  function irmaos(conv, noId) { const n = conv.nos[noId]; if (!n) return { ids: [], indice: 0 }; const ids = irmaosDe(conv, n).slice(); return { ids, indice: ids.indexOf(noId) }; }
  function trocarRamo(conv, noId, passo) {
    const { ids, indice } = irmaos(conv, noId), alvo = ids[indice + (passo < 0 ? -1 : 1)];
    if (alvo) irPara(conv, alvo);
    return alvo || null;
  }
  function irPara(conv, noId) {
    if (!conv.nos[noId]) return;
    if (!caminho(conv).some(n => n.id === noId)) {
      marcarAtivos(conv, noId); conv.folha = descer(conv, noId); marcarAtivos(conv, conv.folha); salvar(conv); bus.emit('conversa:mudou', conv);
    }
    return conv.nos[noId];
  }
  function tirarNo(conv, noId) {
    const n = conv.nos[noId]; if (!n) return () => {};
    const antes = { nos: { ...conv.nos }, raizes: conv.raizes.slice(), folha: conv.folha, filhosPai: n.pai != null ? conv.nos[n.pai].filhos.slice() : null };
    const fora = [noId]; for (let i = 0; i < fora.length; i++) fora.push(...conv.nos[fora[i]].filhos.filter(f => conv.nos[f]));
    const lista = irmaosDe(conv, n), pos = lista.indexOf(noId); lista.splice(pos, 1); fora.forEach(id => delete conv.nos[id]);
    if (!conv.nos[conv.folha]) { const viz = lista[Math.min(pos, lista.length - 1)]; conv.folha = viz ? descer(conv, viz) : n.pai; }
    const pronto = () => { salvar(conv); bus.emit('conversa:mudou', conv); bus.emit('conversas'); };
    pronto();
    return () => {
      for (const id of fora) if (!conv.nos[id]) conv.nos[id] = antes.nos[id];
      const l = irmaosDe(conv, n); if (!l.includes(noId)) l.splice(pos, 0, noId);
      conv.folha = antes.folha; pronto();
    };
  }
  const textoDe = n => (n && n.partes || []).filter(p => p.tipo === 'texto' || p.tipo === 'audio').map(p => p.texto || '').filter(Boolean).join('\n\n');

  /* ---------- anexos grandes ---------- */
  const partesDe = alvo => !alvo ? [] : Array.isArray(alvo) ? alvo : alvo.nos ? Object.values(alvo.nos).flatMap(n => n.partes) : alvo.partes || [];
  const falta = p => p.ref && !p.dados && !p.perdido;
  async function hidratar(alvo) {
    await Promise.all(partesDe(alvo).filter(falta).map(async p => {
      let a = null; try { a = await CA.db.get('arquivos', p.ref); } catch (e) { return; }
      if (p.dados) return;
      if (a && a.dados) { p.dados = a.dados; gravados.add(p); } else p.perdido = true;
    }));
    return alvo;
  }
  /* Solta o base64 das conversas que saíram da tela. Só o que já está gravado. */
  function aliviar(conv) {
    if (!conv || conv.temporaria || Object.keys(conv.nos).some(id => gerandoAqui.has(id))) return;
    for (const p of partesDe(conv)) if (p.ref && p.dados && gravados.has(p)) p.dados = '';
  }
  const refsDe = conv => partesDe(conv).map(p => p.ref).filter(Boolean);
  function refsEmUso() { const s = new Set(); for (const c of mapa.values()) refsDe(c).forEach(r => s.add(r)); return s; }
  /* Apagar conversa deixa os anexos numa lista de espera, para o desfazer funcionar. A faxina roda depois ou na próxima abertura. */
  async function marcarLixo(refs) {
    if (!refs.length) return;
    const l = await CA.db.get('kv', 'lixo-anexos') || { id: 'lixo-anexos', refs: [] }; l.refs = [...new Set([...l.refs, ...refs])]; await CA.db.por('kv', l);
  }
  async function faxina() {
    try {
      const l = await CA.db.get('kv', 'lixo-anexos'); if (!l || !l.refs.length) return;
      const uso = refsEmUso(); for (const r of l.refs) if (!uso.has(r)) await CA.db.tirar('arquivos', r);
      await CA.db.tirar('kv', 'lixo-anexos');
    } catch (e) { /* fica para a próxima */ }
  }

  /* ---------- gravar ---------- */
  const semPrivados = o => { const r = {}; for (const k in o) if (k[0] !== '_') r[k] = o[k]; return r; };
  /* Cópia leve para o banco: sem base64 grande e sem campos internos (começam com _). */
  const noRaso = n => ({ ...semPrivados(n), partes: n.partes.map(p => { const q = semPrivados(p); if (q.ref) delete q.dados; return q; }) });
  function raso(conv) { const nos = {}; for (const [id, n] of Object.entries(conv.nos)) nos[id] = noRaso(n); return { ...semPrivados(conv), nos }; }
  function serializar(conv) {
    const c = raso(conv);
    try { return structuredClone(c); } catch (e) { return JSON.parse(JSON.stringify(c)); }
  }
  /* texto longo é resumido uma vez só: o mesmo texto não é lido de novo a cada gravação */
  const resumos = new Map();
  function resumo(s) { let r = resumos.get(s); if (r === undefined) { r = '\u0000' + s.length + ':' + U.hash(s); if (resumos.size > 1500) { let n = 500; for (const k of resumos.keys()) { resumos.delete(k); if (!--n) break; } } resumos.set(s, r); } return r; }
  const h = v => U.hash(JSON.stringify(v, (k, x) => typeof x === 'string' && x.length > 400 ? resumo(x) : x) ?? '');
  const FORA = new Set(['id', 'rev', 'nos', 'raizes', 'vv']);
  const SO_DA_ABA = new Set(['folha', 'ativos', 'rascunho', 'mudada']);   // diferença só nisto não pede nova gravação
  function retrato(serial) {
    const nos = {}, campos = {};
    const emOrdem = o => Object.keys(o).sort().map(k => [k, o[k]]);
    for (const [id, n] of Object.entries(serial.nos)) nos[id] = h(emOrdem({ ...n, filhos: 0 }));
    for (const k in serial) if (!FORA.has(k)) campos[k] = h(serial[k]);
    return { nos, campos };
  }
  const garantirBase = conv => { if (conv && !conv.temporaria && conv.rev && !bases.has(conv.id)) bases.set(conv.id, { ...retrato(raso(conv)), antes: null }); return conv; };
  function falhou(e) {
    console.error('[conversas] não consegui gravar', e && e.name);
    bus.emit('armazenamento:erro', { erro: e });
    if (!avisouErro) { avisouErro = true; CA.ui?.aviso?.(T('Não consegui guardar a conversa neste navegador. O espaço pode ter acabado.'), { tipo: 'erro', id: 'sem-espaco', ms: Infinity, acao: { texto: T('Ver'), fazer: () => CA.casca?.abrirAjustes?.('dados') } }); }
  }
  function soltarAnexos(conv) {
    const r = [];
    for (const p of partesDe(conv)) {
      if (!p.dados || p.dados.length <= GRANDE || gravados.has(p)) continue;
      if (!p.ref) p.ref = 'cv:' + U.uid();
      r.push(CA.db.por('arquivos', { id: p.ref, conv: conv.id, mime: p.mime || '', nome: p.nome || '', quando: Date.now(), dados: p.dados }).then(() => gravados.add(p)));
    }
    return Promise.all(r);
  }
  async function gravar(conv, rapido) {
    if (conv.temporaria || !mapa.has(conv.id) || (vazia(conv) && !conv.rev)) return;
    if (!rapido && !(canal && minhas.has(conv.id))) { const g = await CA.db.get('conversas', conv.id); if (g && conv.rev && Object.entries(g.vv || {}).some(([a, v]) => ((conv.vv || {})[a] || 0) < v)) { if (mesclar(conv, g)) bus.emit('conversa:mudou', conv); } }
    if (!mapa.has(conv.id)) return;
    const anexos = soltarAnexos(conv);       // define as refs antes da cópia
    conv.rev = (conv.rev || 0) + 1;
    conv.vv = Object.fromEntries([...Object.entries(conv.vv || {}).filter(([k]) => k !== ABA).slice(-7), [ABA, conv.rev]]);   // quem já viu o quê
    const s = raso(conv), antes = bases.get(conv.id);
    const g = CA.db.por('conversas', s).catch(e => { if (e && e.name === 'DataCloneError') return CA.db.por('conversas', serializar(conv)); throw e; });
    bases.set(conv.id, { ...retrato(s), antes: antes ? { nos: antes.nos, campos: antes.campos } : null });
    await Promise.all([anexos, g]);
    // apagada enquanto gravava: não deixa a conversa voltar
    if (!mapa.has(conv.id)) return void CA.db.tirar('conversas', conv.id);
    avisouErro = false; if (!rapido) minhas.add(conv.id); inteiras.set(conv.id, new Set(Object.keys(s.nos))); tirarDiario(conv.id); dizer({ tipo: 'salvou', id: conv.id, rev: s.rev });
  }
  /* ---------- diário: enquanto a resposta chega, só ela é gravada ----------
     A conversa inteira vai para o banco no começo e no fim. No meio, vai um registro pequeno com a mensagem viva.
     Se o app cair, carregar() junta o diário à conversa e nada do que chegou se perde. */
  const minhas = new Set(), inteiras = new Map();      // conversas que só esta aba mexeu ; ids que já estão gravados por inteiro
  const esqueceMinhas = () => minhas.clear(); window.addEventListener('pageshow', esqueceMinhas); document.addEventListener('visibilitychange', esqueceMinhas); document.addEventListener('resume', esqueceMinhas);
  const lerDiarios = () => { try { const l = JSON.parse(CA.ls.ler('diarios') || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  function tirarDiario(id) { const l = lerDiarios(); if (!l.includes(id)) return; CA.ls.gravar('diarios', JSON.stringify(l.filter(x => x !== id))); CA.db.tirar('kv', 'diario:' + id).catch(() => {}); }
  function gravarDiario(conv) {
    const ids = [...gerandoAqui].filter(id => conv.nos[id]), ja = inteiras.get(conv.id), so = pendentes.get(conv.id)?.leve; if (so && conv.rev && !inteiras.has(conv.id) && Object.values(conv.nos).every(n => n.estado !== 'gerando')) inteiras.set(conv.id, new Set()); if (!(ids.length || so) || !conv.rev || !(ja || so) || !ids.every(id => ja && ja.has(id)) || conv.temporaria) return null;
    const p = pendentes.get(conv.id); if (p) { clearTimeout(p.t); pendentes.delete(conv.id); }
    const nos = {}; soltarAnexos({ id: conv.id, partes: ids.flatMap(id => conv.nos[id].partes) }).catch(falhou); for (const id of ids) nos[id] = noRaso(conv.nos[id]);
    const campos = semPrivados(conv); delete campos.nos; delete campos.raizes;
    const l = lerDiarios(); if (!l.includes(conv.id)) CA.ls.gravar('diarios', JSON.stringify([...l, conv.id]));
    return CA.db.por('kv', { id: 'diario:' + conv.id, rev: conv.rev, campos, nos }).catch(falhou);
  }
  async function juntarDiarios(todas) {
    for (const id of lerDiarios()) {
      const c = todas.find(x => x && x.id === id); let d = null; try { d = await CA.db.get('kv', 'diario:' + id); } catch (e) { continue; }
      if (!c || !d || (c.rev || 0) > d.rev) { tirarDiario(id); continue; }
      Object.assign(c, d.campos); for (const [k, n] of Object.entries(d.nos || {})) if (c.nos && c.nos[k]) c.nos[k] = { ...n, filhos: c.nos[k].filhos };
    }
  }
  function salvarJa(conv, rapido) {
    if (!conv) return Promise.resolve();
    const p = pendentes.get(conv.id); if (p) { clearTimeout(p.t); pendentes.delete(conv.id); }
    if (conv.temporaria) return Promise.resolve();
    if (vazia(conv) && !conv.rev) { conv.rascunho ? CA.ls.gravar('rascunho-novo', conv.rascunho) : CA.ls.tirar('rascunho-novo'); return Promise.resolve(); }
    if (rapido) return gravarDiario(conv) || gravar(conv, true).catch(falhou);
    const trava = async f => { if (!navigator.locks) return f(); let entrou = false; try { return await navigator.locks.request('murmelyn:' + conv.id, () => { entrou = true; return f(); }); } catch (e) { if (entrou) throw e; return f(); } };
    const f = (filas.get(conv.id) || Promise.resolve()).then(() => trava(() => gravar(conv))).catch(falhou);
    filas.set(conv.id, f); f.then(() => { if (filas.get(conv.id) === f) filas.delete(conv.id); });
    return f;
  }
  /* Adia a gravação, mas nunca mais que 2 s: numa resposta longa, uma queda perde no máximo isso. */
  /* leve: mudou só um campo da conversa, como o rascunho. As mensagens não precisam ir de novo. */
  function salvar(conv, leve) {
    if (!conv || conv.temporaria) return;
    const p = pendentes.get(conv.id) || { desde: Date.now(), leve: true }; clearTimeout(p.t); p.leve = p.leve && leve === true;
    p.t = setTimeout(() => gravarDiario(conv) || salvarJa(conv), Math.max(0, Math.min(ESPERA, p.desde + ESPERA_MAX - Date.now()))); p.conv = conv; pendentes.set(conv.id, p);
  }
  function descarregar(rapido) { return Promise.all([...[...pendentes.values()].map(p => salvarJa(p.conv, rapido)), ...filas.values()]); }   // inclui o que já está gravando

  /* ---------- duas abas ---------- */
  let canal = null; const perguntas = new Map(), vigias = new Map();
  function dizer(m) { try { canal && canal.postMessage({ ...m, aba: ABA }); } catch (e) { /* canal fechado */ } }
  /* Junção de três pontas: compara o que mudou aqui e lá com a última versão que as duas abas tinham em comum.
     Se a outra aba gravou sem ter visto a nossa última versão, o ponto em comum é o anterior.
     Em conflito na mesma mensagem, vale a daqui. Devolve true se algo mudou na conversa local. */
  function mesclar(conv, remoto) {
    const b = bases.get(conv.id), minha = conv.vv && conv.vv[ABA], viu = !minha || ((remoto.vv || {})[ABA] || 0) >= minha;
    const base = (viu ? b : b && b.antes) || { nos: {}, campos: {} }, aqui = serializar(conv), rl = retrato(aqui), la = normalizar(remoto), rr = retrato(serializar(la));
    let mudou = false;
    const folha = conv.folha;
    for (const k in rr.campos) if (k !== 'folha' && k !== 'ativos' && rl.campos[k] !== rr.campos[k] && rl.campos[k] === base.campos[k]) { conv[k] = la[k]; mudou = true; }
    for (const id in la.nos) {
      const r = la.nos[id], l = conv.nos[id];
      if (!l) { if (!(id in base.nos)) { conv.nos[id] = r; mudou = true; } continue; }
      if (rl.nos[id] === rr.nos[id] || gerandoAqui.has(id) || rl.nos[id] !== base.nos[id]) continue;
      const dados = new Map(l.partes.filter(p => p.ref && p.dados).map(p => [p.ref, p.dados]));
      for (const p of r.partes) if (dados.has(p.ref)) { p.dados = dados.get(p.ref); gravados.add(p); }
      const filhos = l.filhos; Object.assign(l, r, { filhos }); mudou = true;
    }
    for (const id in conv.nos) if (!la.nos[id] && id in base.nos && rl.nos[id] === base.nos[id]) { delete conv.nos[id]; mudou = true; }
    // só acompanha a outra aba se ela continuou o mesmo ramo que está aberto aqui
    if (la.folha !== folha && la.nos[la.folha] && caminho(la).some(n => n.id === folha)) { conv.folha = la.folha; mudou = true; }
    conv.ativos = { ...la.ativos, ...conv.ativos };
    // refaz as listas de filhos: ordem de lá primeiro, depois as novas daqui
    const unir = (a, b, pai) => [...new Set([...(a || []), ...(b || [])])].filter(x => conv.nos[x] && (conv.nos[x].pai ?? null) === pai);
    conv.raizes = unir(la.raizes, conv.raizes, null);
    for (const id in conv.nos) conv.nos[id].filhos = unir(la.nos[id] && la.nos[id].filhos, conv.nos[id].filhos, id);
    if (!conv.nos[conv.folha]) conv.folha = conv.raizes.length ? descer(conv, conv.raizes[conv.raizes.length - 1]) : null;
    conv.rev = Math.max(conv.rev || 0, remoto.rev || 0); conv.vv = { ...(remoto.vv || {}), ...(minha ? { [ABA]: minha } : {}) };
    bases.set(conv.id, { ...rr, antes: null });
    const f = retrato(serializar(conv));   // sobrou algo só daqui? grava de novo
    if (Object.keys(f.nos).some(k => f.nos[k] !== rr.nos[k]) || Object.keys(rr.nos).some(k => !f.nos[k]) || Object.keys(f.campos).some(k => !SO_DA_ABA.has(k) && f.campos[k] !== rr.campos[k])) salvar(conv);
    return mudou;
  }
  async function chegou(id, rev, aba) {
    const conv = mapa.get(id); if (conv && ((conv.vv || {})[aba] || 0) >= rev) return;
    let g = null; try { g = await CA.db.get('conversas', id); } catch (e) { return; }
    if (!g || (conv && g.vv && Object.entries(g.vv).every(([a, v]) => ((conv.vv || {})[a] || 0) >= v))) return;
    if (!conv) mapa.set(id, normalizar(g));
    else if (mesclar(conv, g)) { if (id === idAtual) { await hidratar(conv); bus.emit('conversa:mudou', conv); } }
    vigiar(mapa.get(id)); bus.emit('conversas');
  }
  /* A outra aba pode fechar no meio de uma resposta. Sem notícia por 12 s, pergunta se alguém ainda gera; se não, marca como parada. */
  function vigiar(conv) {
    clearTimeout(vigias.get(conv.id)); vigias.delete(conv.id);
    const soltas = () => Object.values(conv.nos).filter(n => n.estado === 'gerando' && !gerandoAqui.has(n.id));
    if (!soltas().length) return;
    vigias.set(conv.id, setTimeout(async () => { if (await recuperar(conv, soltas())) { salvar(conv); bus.emit('conversa:mudou', conv); } else vigiar(conv); }, 12000));
  }
  async function quemGera(ids) {
    if (!canal || !ids.length) return new Set();
    const q = U.uid('q'), achados = new Set(); perguntas.set(q, achados); dizer({ tipo: 'quem', q, ids }); await U.espera(180); perguntas.delete(q); return achados;
  }
  /* Mensagens que ficaram 'gerando' numa sessão que caiu viram 'parado', com o que já tinha chegado. */
  async function recuperar(conv, nos) {
    const vivos = await quemGera(nos.map(n => n.id)); let mudou = false;
    for (const n of nos) if (!vivos.has(n.id) && n.estado === 'gerando') { n.estado = 'parado'; n.extra.interrompida = true; mudou = true; bus.emit('resposta:caiu', { conv, no: n }); }
    return mudou;
  }
  function abrirCanal() {
    if (canal || typeof BroadcastChannel === 'undefined') return;
    canal = new BroadcastChannel('murmelyn');
    canal.unref?.();
    canal.onmessage = ({ data: m }) => {
      if (!m || m.aba === ABA) return;
      if (m.tipo === 'salvou') { minhas.delete(m.id); chegou(m.id, m.rev, m.aba); }
      else if (m.tipo === 'apagou') { const c = mapa.get(m.id); if (c && !Object.keys(c.nos).some(id => gerandoAqui.has(id))) { esquecer(c); if (idAtual === m.id) nova(); bus.emit('conversa:apagada', { id: m.id }); bus.emit('conversas'); } }
      else if (m.tipo === 'quem') { const ids = m.ids.filter(i => gerandoAqui.has(i)); if (ids.length) dizer({ tipo: 'eu', q: m.q, ids }); }
      else if (m.tipo === 'eu') { const s = perguntas.get(m.q); if (s) m.ids.forEach(i => s.add(i)); }
    };
  }
  function esquecer(conv) { const p = pendentes.get(conv.id); if (p) { clearTimeout(p.t); pendentes.delete(conv.id); } clearTimeout(vigias.get(conv.id)); mapa.delete(conv.id); bases.delete(conv.id); inteiras.delete(conv.id); minhas.delete(conv.id); tirarDiario(conv.id); }

  /* ---------- operações ---------- */
  function carregar() {
    return carga || (carga = (async () => {
      abrirCanal();
      let todas = []; try { todas = await CA.db.todos('conversas') || []; } catch (e) { falhou(e); }
      await juntarDiarios(todas);
      for (const c of todas) if (c && c.id && !mapa.has(c.id)) mapa.set(c.id, normalizar(c));
      const caidas = [...mapa.values()].map(c => [c, Object.values(c.nos).filter(n => n.estado === 'gerando')]).filter(x => x[1].length);
      await Promise.all(caidas.map(async ([c, nos]) => (await recuperar(c, nos)) ? salvar(c) : vigiar(c)));
      setTimeout(faxina, 4000);
      bus.emit('conversas'); return lista();
    })());
  }
  const lista = () => visiveis().sort((a, b) => b.mudada - a.mudada);
  const get = id => garantirBase(mapa.get(id)) || null;
  function criar(op = {}) {
    const m = op.modelo && typeof op.modelo === 'object' ? op.modelo : null;
    const c = novaConv({ temporaria: !!op.temporaria, pasta: op.pasta ?? null, assistente: op.assistente ?? null, sistema: op.sistema || '', params: op.params, provId: m ? m.provId : null, modelo: m ? m.modelo : null });
    if (!c.temporaria) c.rascunho = CA.ls.ler('rascunho-novo') || '';
    return c;
  }
  function trocarAtual(id) {
    const antes = mapa.get(idAtual); idAtual = id;
    if (!antes || antes.id === id) return;
    if (vazia(antes) && !antes.rev) { if (!antes.temporaria) salvarJa(antes); esquecer(antes); }
    else if (antes.temporaria && !Object.keys(antes.nos).some(n => gerandoAqui.has(n))) esquecer(antes);   // temporária some ao sair dela
    else salvarJa(antes).then(() => { if (idAtual !== antes.id) aliviar(antes); });
  }
  function nova(op) {
    const antes = mapa.get(idAtual); if (antes && !antes.temporaria && vazia(antes)) salvarJa(antes);   // leva o rascunho junto
    const c = criar(op); trocarAtual(c.id); mapa.set(c.id, c); bus.emit('conversa:abriu', c); return c;
  }
  /* Sempre devolve uma conversa: se não há nenhuma aberta, cria uma vazia sem avisar ninguém. */
  function atual() { let c = mapa.get(idAtual); if (!c) { c = criar(); mapa.set(c.id, c); idAtual = c.id; } return garantirBase(c); }
  async function abrir(id) {
    const c = get(id); if (!c) return null;
    trocarAtual(id);
    if (partesDe(c).some(falta)) { await hidratar(c); if (idAtual !== id) return c; }   // clicou em outra enquanto carregava
    bus.emit('conversa:abriu', c); return c;
  }
  const mudar = (id, f, avisarConv) => { const c = get(id); if (!c) return null; f(c); salvar(c); if (avisarConv) bus.emit('conversa:mudou', c); bus.emit('conversas'); return c; };
  function apagar(id) {
    const c = get(id); if (!c) return () => {};
    CA.motor?.parar?.(id);
    const eraAtual = idAtual === id, refs = c.temporaria ? [] : refsDe(c);
    esquecer(c);
    const feito = (filas.get(id) || Promise.resolve()).then(() => CA.db.tirar('conversas', id)).then(() => { dizer({ tipo: 'apagou', id }); return marcarLixo(refs); }).catch(falhou);
    const t = setTimeout(faxina, 60000);
    if (eraAtual) nova();
    bus.emit('conversa:apagada', { id }); bus.emit('conversas');
    return async () => {
      clearTimeout(t); if (mapa.has(id)) return c;
      mapa.set(id, c); c.rev = (c.rev || 0) + 1; bus.emit('conversas');
      if (eraAtual) abrir(id);
      await feito; await salvarJa(c); return c;
    };
  }
  async function apagarTodas() {
    const refs = visiveis().flatMap(refsDe);
    for (const c of visiveis()) { CA.motor?.parar?.(c.id); esquecer(c); dizer({ tipo: 'apagou', id: c.id }); }
    nova(); bus.emit('conversas');
    try { await CA.db.limpar('conversas'); await marcarLixo(refs); await faxina(); } catch (e) { falhou(e); }
  }
  /* Ids novos em tudo: duas conversas nunca dividem id de mensagem. */
  function comIdsNovos(serial, extras) {
    const troca = {}; for (const id in serial.nos) troca[id] = U.uid('n');
    const c = normalizar(serial), nos = {}, t = id => troca[id] ?? null;
    for (const n of Object.values(c.nos)) nos[t(n.id)] = { ...n, id: t(n.id), pai: t(n.pai), filhos: n.filhos.map(t), estado: n.estado === 'gerando' ? 'parado' : n.estado };
    const ativos = {}; for (const [k, v] of Object.entries(c.ativos)) if (t(v)) ativos[k === 'raiz' ? k : t(k)] = t(v);
    return { ...c, id: U.uid('c'), nos, raizes: c.raizes.map(t), folha: t(c.folha), ativos, rev: 0, vv: {}, temporaria: false, ...extras };
  }
  function duplicar(id, { ate } = {}) {
    const c = get(id); if (!c) return null;
    const s = serializar(c);
    if (ate && s.nos[ate]) { const cam = caminho(c, ate).map(n => n.id), so = {}; cam.forEach((x, i) => { so[x] = { ...s.nos[x], filhos: cam[i + 1] ? [cam[i + 1]] : [] }; }); s.nos = so; s.raizes = [cam[0]]; s.folha = ate; s.ativos = {}; }
    const agora = Date.now(), d = comIdsNovos(s, { titulo: c.titulo + T(' (cópia)'), tituloManual: true, criada: agora, mudada: agora, fixada: false });
    mapa.set(d.id, d); salvar(d); bus.emit('conversas'); return d;      // anexos: a cópia usa a mesma ref; a faxina só apaga o que ninguém usa
  }
  async function completa(id) {
    const c = get(id); if (!c) return null;
    const s = serializar(c);
    for (const [nid, n] of Object.entries(s.nos)) n.partes.forEach((p, i) => { const v = c.nos[nid].partes[i]; if (v.dados) p.dados = v.dados; });
    await hidratar(s); for (const p of partesDe(s)) delete p.ref;
    return s;
  }
  function importar(obj) {
    if (!obj || typeof obj !== 'object' || !obj.nos) throw new Error(T('Este arquivo não tem uma conversa do Murmelyn.'));
    let s; try { s = JSON.parse(JSON.stringify(obj)); } catch (e) { throw new Error(T('Não consegui ler esta conversa.')); }
    for (const p of partesDe({ partes: Object.values(s.nos).flatMap(n => Array.isArray(n && n.partes) ? n.partes : []) })) if (p) delete p.ref;   // ref de outro navegador não vale aqui
    const c = comIdsNovos(s, { criada: Number(s.criada) || Date.now(), mudada: Number(s.mudada) || Date.now() });
    if (c.codlyn) c.codlyn = { modo: 'perguntar', tarefas: Array.isArray(c.codlyn.tarefas) ? c.codlyn.tarefas : [], regras: [] };   // permissão dada noutro lugar não vale aqui
    mapa.set(c.id, c); salvar(c); bus.emit('conversas'); return c;
  }

  /* ---------- busca ---------- */
  const cacheBusca = new WeakMap();   // nó -> {t: texto original, d: sem acento}
  function dobrado(n) { const t = textoDe(n), c = cacheBusca.get(n); if (c && c.t === t) return c; const v = { t, d: U.semAcento(t) }; cacheBusca.set(n, v); return v; }
  function recorte(t, d, pos, tam) {
    // se tirar acento mudou o comprimento (letras raras), procura a posição letra por letra
    if (d.length !== t.length) { let k = 0, i = 0; for (; i < t.length && k < pos; i++) k += U.semAcento(t[i]).length; pos = i; }
    let a = Math.max(0, pos - 40), b = Math.min(t.length, pos + tam + 90);
    if (a > 0) { const e = t.indexOf(' ', a); if (e > 0 && e < pos) a = e + 1; }
    if (b < t.length) { const e = t.lastIndexOf(' ', b); if (e > pos + tam) b = e; }
    const limpa = s => s.replace(/\s+/g, ' '), antes = (a > 0 ? '…' : '') + limpa(t.slice(a, pos)), meio = limpa(t.slice(pos, pos + tam));
    return { trecho: antes + meio + limpa(t.slice(pos + tam, b)) + (b < t.length ? '…' : ''), inicio: antes.length, fim: antes.length + meio.length };
  }
  /* Todas as palavras precisam aparecer. Olha título e mensagens de todos os ramos. no:null = achou no título. */
  function buscar(q, { max = 80, porConversa = 5 } = {}) {
    const frase = U.semAcento(q).trim(); if (!frase) return [];
    const termos = frase.split(/\s+/), tit = [], corpo = [];
    for (const conv of lista()) {
      const dt = U.semAcento(conv.titulo);
      if (termos.every(x => dt.includes(x))) { const p = dt.indexOf(frase) >= 0 ? dt.indexOf(frase) : dt.indexOf(termos[0]); tit.push({ conv, no: null, ...recorte(conv.titulo, dt, p, dt.indexOf(frase) >= 0 ? frase.length : termos[0].length) }); }
      let k = 0;
      for (const n of Object.values(conv.nos).sort((a, b) => b.criado - a.criado)) {
        const { t, d } = dobrado(n); if (!termos.every(x => d.includes(x))) continue;
        const f = d.indexOf(frase); corpo.push({ conv, no: n, ...recorte(t, d, f >= 0 ? f : d.indexOf(termos[0]), f >= 0 ? frase.length : termos[0].length) });
        if (++k >= porConversa) break;
      }
      if (tit.length + corpo.length >= max) break;
    }
    return [...tit, ...corpo].slice(0, max);
  }

  CA.conversas = {
    carregar, lista, atual, nova, abrir, get, salvar, salvarJa, descarregar,
    renomear: (id, t, { manual = true } = {}) => { t = String(t || '').trim(); return t ? mudar(id, c => { c.titulo = t.slice(0, 120); if (manual) c.tituloManual = true; }, true) : get(id); },
    fixar: (id, v) => mudar(id, c => { c.fixada = !!v; }), arquivar: (id, v) => mudar(id, c => { c.arquivada = !!v; }),
    guardar(id) { const c = mapa.get(id); if (!c || !c.temporaria) return c || null; c.temporaria = false; salvar(c); bus.emit('conversa:mudou', c); bus.emit('conversas'); return c; },
    apagar, apagarTodas, duplicar, importar, completa, hidratar,
    caminho, adicionar, irmaos, trocarRamo, irPara, tirarNo, buscar, textoDe,
    gerandoAqui
  };

  addEventListener('pagehide', () => descarregar(true));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') descarregar(true); });
  CA.aoIniciar(function conversas() { return carregar(); }, 20);
})(window.CA);
