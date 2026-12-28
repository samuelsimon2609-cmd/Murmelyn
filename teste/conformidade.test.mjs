// Conformidade dos provedores: cada um passa pelas mesmas provas contra o servidor falso, sempre pela porta da frente (CA.provedores).
// Uso: node conformidade.test.mjs [parte do nome do provedor] [--espera 120]
//   --espera: segundos aguardando arquivos de js/provedores/ que ainda não existem. O que faltar é relatado e o resto roda.
// Sai com código 1 se algo falhar. As falhas saem com o nome do provedor e da prova.
import fs from 'fs'; import { abrir } from './ambiente.mjs';
import { iniciar, TEXTO, PENSAMENTO, FONTES, USO, PNG } from './servidor-falso.mjs';

const args = process.argv.slice(2), iE = args.indexOf('--espera'), ESPERA = iE >= 0 ? +args.splice(iE, 2)[1] : 120, FILTRO = args[0] || '';
const APP = new URL('../', import.meta.url).pathname, html = fs.readFileSync(APP + 'index.html', 'utf8');
const arquivos = ['js/nucleo.js', ...[...html.matchAll(/src="(js\/provedores\/[^"]+)"/g)].map(m => m[1])];
const faltando = () => arquivos.filter(a => !fs.existsSync(APP + a));
for (const t = Date.now(); faltando().length && Date.now() - t < ESPERA * 1000;) await new Promise(r => setTimeout(r, 1000));
const semArquivo = faltando();

const s = await iniciar();
const { CA, w, erros } = await abrir({ fetch: s.fetch, so: arquivos, semIniciar: true });
if (CA.demo) CA.demo.ritmo = Infinity;

/* ---------- apoio ---------- */
const falhas = [], notas = new Set(); let feitas = 0, puladas = 0;
class Pular extends Error {}
const pular = m => { throw new Pular(m); }, exige = (ok, m) => { if (!ok) throw new Error(m); };
const igual = (a, b, m) => exige(Object.is(a, b), `${m}: esperava ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`);
const prazo = (p, ms, m) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('passou de ' + ms / 1000 + ' s: ' + m)), ms); })]).finally(() => clearTimeout(t)); };
const T = texto => ({ tipo: 'texto', texto }), eu = (...partes) => ({ papel: 'user', partes: partes.map(p => typeof p === 'string' ? T(p) : p) }), ia = t => ({ papel: 'assistant', partes: [T(t)] });
const CODIGOS = 'chave saldo permissao modelo contexto limite servidor rede offline filtro formato cancelado desconhecido'.split(' ');
const CAMPOS = { texto: ['delta'], pensamento: ['delta'], busca: ['consulta'], fonte: ['titulo', 'url', 'trecho'], imagem: ['mime', 'dados'], uso: ['uso'], aviso: ['texto'] };
const chaveDe = p => (p.prefixos[0] || '') + 'testeABCDEF1234567890xyz';

async function falar(p, modelo, o = {}) {
  const ev = []; const r = await prazo(CA.provedores.conversar({ provId: p.id, modelo, mensagens: o.mensagens || [eu(o.texto || 'Oi')], sistema: o.sistema, params: { semRepetir: true, ...o.params }, sinal: o.sinal, aoEvento: e => { ev.push(e); o.aoEvento && o.aoEvento(e); } }), o.ms || 15000, 'conversar');
  return { r, ev, junta: t => ev.filter(e => e.tipo === t).map(e => e.delta).join('') };
}
async function deveFalhar(fn, codigos, chave) {
  let e; try { await fn(); } catch (x) { e = x; }
  exige(e, 'deveria falhar com ' + codigos.join(' ou ') + ' e não falhou');
  exige(e instanceof CA.ErroIA, 'o erro não é CA.ErroIA: ' + (e.stack || e));
  exige(codigos.includes(e.codigo), `código esperado ${codigos.join(' ou ')}, veio ${e.codigo} (${e.mensagem} | ${e.detalhe})`);
  exige(e.mensagem && /[.]$/.test(e.mensagem.trim()) && !/undefined|null|\[object/.test(e.mensagem), 'mensagem ruim: ' + e.mensagem);
  if (chave) exige(!JSON.stringify([e.mensagem, e.detalhe, e.message, e.stack, { ...e }]).includes(chave), 'a chave apareceu no erro');
  return e;
}
const limpaFim = t => t.replace(/ \[\d+\]\(https?:[^)]*\)/g, '');   // marcas de fonte são permitidas no texto

function formaCerta({ r, ev, junta }) {
  for (const e of ev) { exige(CAMPOS[e.tipo], 'evento fora do contrato: ' + e.tipo); for (const c of CAMPOS[e.tipo]) exige(e[c] !== undefined, `evento ${e.tipo} sem ${c}`); if ('delta' in e) exige(typeof e.delta === 'string' && e.delta, 'delta vazio em ' + e.tipo); }
  for (const k of ['texto', 'pensamento']) { igual(typeof r[k], 'string', 'tipo de ' + k); igual(junta(k), r[k], k + ' dos eventos diferente do devolvido'); }
  exige(Array.isArray(r.fontes), 'fontes não é lista'); exige(['ok', 'tamanho', 'filtro'].includes(r.fim), 'fim fora do contrato: ' + r.fim);
  for (const f of r.fontes) for (const c of ['titulo', 'url', 'trecho']) igual(typeof f[c], 'string', 'fonte.' + c);
  igual(new Set(r.fontes.map(f => f.url)).size, r.fontes.length, 'fontes repetidas');
  if (r.uso) for (const k of ['entrada', 'cache', 'saida', 'raciocinio']) exige(Number.isFinite(r.uso[k]), 'uso.' + k + ' não é número');
  if (r.uso) exige(r.uso.custo === null || Number.isFinite(r.uso.custo), 'uso.custo não é número nem null');
}

/* ---------- provas ---------- */
const demo = p => p.familia === 'demo', chat = p => (p.modelosReserva.find(m => m.tipo !== 'imagem') || { id: 'qwen3:8b' }).id;
const com = (p, campo) => (p.modelosReserva.map(m => CA.provedores.modeloInfo(p.id, m.id)).find(m => m[campo] && m.tipo !== 'imagem') || {}).id;
const pedido = () => s.pedidos.filter(x => /messages$|responses$|completions$|GenerateContent$|conversations$/i.test(x.caminho)).pop();
const PROVAS = {
  'definição completa': p => {
    for (const k of ['id', 'nome', 'familia', 'resumo']) exige(p[k], 'falta ' + k); exige(['ok', 'incerto', 'bloqueado', 'local'].includes(p.cors), 'cors: ' + p.cors);
    for (const k of ['imagem', 'pdf', 'busca', 'raciocinio', 'gerarImagem', 'tts', 'stt', 'tempoReal', 'saldo']) igual(typeof p.recursos[k], 'boolean', 'recursos.' + k);
    exige(/^https:\/\//.test(p.linkChave) || p.semChave, 'sem linkChave');
    for (const m of p.modelosReserva) { const i = CA.provedores.modeloInfo(p.id, m.id); exige(i.nome && i.resumo, 'modelo sem nome ou resumo: ' + m.id); exige(['chat', 'imagem', 'voz'].includes(i.tipo), 'tipo: ' + i.tipo); exige(Array.isArray(i.niveis), 'niveis'); }
    if (p.modelosReserva.length) igual(p.modelosReserva.filter(m => m.recomendado).length, 1, 'modelos recomendados');
  },
  'resposta simples': async p => {
    const x = await falar(p, chat(p)); formaCerta(x); igual(x.r.fim, 'ok', 'fim'); exige(x.r.texto, 'sem texto');
    exige(x.ev.filter(e => e.tipo === 'texto').length > (demo(p) ? 0 : 2), 'o texto não veio em pedaços');
    if (!demo(p)) igual(x.r.texto, TEXTO, 'texto'); exige(x.r.uso, 'sem uso');
    if (!demo(p)) for (const k of Object.keys(USO)) igual(x.r.uso[k], USO[k], 'uso.' + k);
    if (demo(p)) igual(x.r.uso.custo, 0, 'custo');
  },
  'bytes partidos e CRLF': async p => { if (demo(p)) pular(); s.usar('picado'); const x = await falar(p, chat(p)); formaCerta(x); igual(x.r.texto, TEXTO, 'texto'); },
  'linhas estranhas no fluxo': async p => { if (demo(p)) pular(); s.usar('lixo'); const x = await falar(p, chat(p)); formaCerta(x); igual(x.r.texto, TEXTO, 'texto'); },
  'raciocínio': async p => {
    const m = com(p, 'pensa'); if (!m) pular(); const x = await falar(p, m, { params: { raciocinio: 'high' } }); formaCerta(x);
    if (demo(p)) exige(x.r.pensamento, 'sem pensamento'); else igual(x.r.pensamento.trim(), PENSAMENTO, 'pensamento'); exige(!/think>/.test(x.r.texto), 'etiqueta <think> vazou no texto');
    if (!demo(p)) igual(x.r.texto, TEXTO, 'texto');
    exige(x.ev.findIndex(e => e.tipo === 'pensamento') < x.ev.findIndex(e => e.tipo === 'texto'), 'pensamento depois do texto');
  },
  'todos os níveis de raciocínio': async p => { const m = com(p, 'pensa'); if (!m) pular(); for (const n of ['auto', 'none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']) formaCerta(await falar(p, m, { params: { raciocinio: n } })); },
  'temperatura e limite de tokens': async p => { const x = await falar(p, chat(p), { params: { temperatura: .7, maxTokens: 3000 } }); formaCerta(x); if (demo(p)) return; const c = pedido().corpo, n = c.max_tokens || c.max_completion_tokens || c.max_output_tokens || (c.generationConfig || {}).maxOutputTokens; exige(n >= 3000, 'o limite não foi no pedido: ' + n); },
  'busca na web': async p => {
    if (!p.recursos.busca) pular(); const m = p.modelosReserva.map(x => CA.provedores.modeloInfo(p.id, x.id)).find(x => x.busca && x.tipo === 'chat'); exige(m, 'recursos.busca ligado sem nenhum modelo que busca');
    const x = await falar(p, m.id, { texto: 'preço da soja hoje', params: { busca: true } }); formaCerta(x); exige(x.r.fontes.length >= 2, 'sem fontes'); exige(x.r.fontes.every(f => f.titulo), 'fonte sem título');
    exige(!x.ev.some(e => e.tipo === 'aviso'), 'avisou: ' + (x.ev.find(e => e.tipo === 'aviso') || {}).texto);
    if (!demo(p)) { igual(limpaFim(x.r.texto), TEXTO, 'texto'); for (const f of FONTES) exige(x.r.fontes.some(y => y.url === f.url), 'faltou a fonte ' + f.url); }
    if (!x.ev.some(e => e.tipo === 'busca')) notas.add(p.nome + ': não avisa quando está buscando (sem evento "busca")');
  },
  'imagem no pedido': async p => {
    const m = com(p, 've'); if (!p.recursos.imagem || !m) pular(); const x = await falar(p, m, { mensagens: [eu({ tipo: 'imagem', mime: 'image/png', dados: PNG, nome: 'a.png', largura: 1, altura: 1 }, 'O que é isto?')] }); formaCerta(x);
    if (!demo(p)) { const c = JSON.stringify(pedido().corpo); exige(c.includes(PNG), 'a imagem não foi'); exige(c.includes('O que é isto?'), 'o texto junto da imagem não foi'); }
  },
  'PDF no pedido': async p => { const m = com(p, 'pdf'); if (!p.recursos.pdf || !m) pular(); formaCerta(await falar(p, m, { mensagens: [eu({ tipo: 'arquivo', mime: 'application/pdf', nome: 'nota.pdf', tamanho: 9, dados: 'JVBERi0xLjQK' }, 'Resuma')] })); if (!demo(p)) exige(JSON.stringify(pedido().corpo).includes('JVBERi0xLjQK'), 'o PDF não foi'); },
  'arquivo de texto no pedido': async p => { formaCerta(await falar(p, chat(p), { mensagens: [eu({ tipo: 'arquivo', mime: 'text/plain', nome: 'notas.txt', tamanho: 9, texto: 'segredo da vó' }, 'Resuma')] })); if (!demo(p)) { const c = JSON.stringify(pedido().corpo); exige(c.includes('segredo da vó') && c.includes('notas.txt'), 'o texto ou o nome do arquivo não foi'); } },
  'conversa longa e instrução': async p => {
    formaCerta(await falar(p, chat(p), { sistema: 'Seja breve XYZ', mensagens: [eu('Primeira'), ia('Resposta um'), eu('Segunda'), eu('Terceira'), ia('Resposta dois')] })); if (demo(p)) return;
    const b = pedido().corpo, c = JSON.stringify(b), l = b.messages || b.input || b.contents; for (const t of ['Seja breve XYZ', 'Primeira', 'Resposta um', 'Segunda', 'Terceira', 'Resposta dois']) exige(c.includes(t), 'sumiu do pedido: ' + t);
    igual(l[l.length - 1].role, 'user', 'última fala'); const sem = l.filter(m => m.role !== 'system'); for (let i = 1; i < sem.length; i++) exige(sem[i].role !== sem[i - 1].role, 'falas seguidas do mesmo lado');
  },
  'parar no meio': async p => {
    const c = new AbortController(); if (demo(p)) CA.demo.ritmo = 1; else s.usar('lento'); const t = Date.now();
    try { const e = await deveFalhar(() => falar(p, chat(p), { sinal: c.signal, aoEvento: x => { if (x.tipo === 'texto') setTimeout(() => c.abort(), 30); } }), ['cancelado']); exige(e.parcial && e.parcial.texto, 'o texto parcial se perdeu'); } finally { if (demo(p)) CA.demo.ritmo = Infinity; }
    exige(Date.now() - t < 4000, 'demorou para parar');
  },
  'já parado antes de começar': async p => { const c = new AbortController(); c.abort(); const n = s.pedidos.length; await deveFalhar(() => falar(p, chat(p), { sinal: c.signal }), ['cancelado']); igual(s.pedidos.length, n, 'pedidos feitos'); },
  ...Object.fromEntries(['chave', 'saldo', 'permissao', 'modelo', 'contexto', 'limite', 'servidor'].map(k => ['erro: ' + k, async p => {
    if (demo(p)) { const e = await deveFalhar(() => falar(p, chat(p), { texto: '/erro ' + k }), [k]); if (k === 'limite') exige(e.esperar > 0, 'sem tempo de espera'); return; }
    s.usar(k); const e = await deveFalhar(() => falar(p, chat(p)), [k], chaveDe(p)); if (k === 'limite') igual(e.esperar, 37, 'esperar'); igual(e.provId, p.id, 'provId do erro');
  }])),
  'erro no meio do fluxo': async p => { const m = demo(p) ? { texto: '/erro meio' } : (s.usar('meio'), {}); const e = await deveFalhar(() => falar(p, chat(p), m), ['servidor', 'rede'], chaveDe(p)); exige(e.parcial.texto, 'o texto parcial se perdeu'); },
  'conexão cortada': async p => { if (demo(p)) pular(); s.usar('corte'); const e = await deveFalhar(() => falar(p, chat(p)), ['rede', 'servidor'], chaveDe(p)); exige(e.parcial.texto, 'o texto parcial se perdeu'); },
  'cortada no limite de tokens': async p => { const m = demo(p) ? { texto: '/erro tamanho' } : (s.usar('tamanho'), {}); const x = await falar(p, chat(p), m); formaCerta(x); igual(x.r.fim, 'tamanho', 'fim'); },
  'barrada pelo filtro': async p => { if (demo(p)) return void await deveFalhar(() => falar(p, chat(p), { texto: '/erro filtro' }), ['filtro']); s.usar('filtro'); const x = await falar(p, chat(p)); formaCerta(x); igual(x.r.fim, 'filtro', 'fim'); },
  'resposta vazia': async p => { if (demo(p)) pular(); s.usar('vazio'); let x; try { x = await falar(p, chat(p)); } catch (e) { return void exige(e instanceof CA.ErroIA && ['servidor', 'formato', 'filtro'].includes(e.codigo), 'erro estranho: ' + (e.codigo || e)); } formaCerta(x); notas.add(p.nome + ': resposta vazia passa como "ok", sem erro nem aviso'); },
  'página HTML no lugar da API': async p => { if (demo(p)) pular(); s.usar('html'); await deveFalhar(() => falar(p, chat(p)), ['formato', 'servidor', 'rede', 'desconhecido']); },
  'sem internet': async p => {
    if (demo(p)) return void formaCerta(await falar(p, chat(p))); const f = w.fetch; w.fetch = async () => { throw new TypeError('Failed to fetch'); };
    try { await deveFalhar(() => falar(p, chat(p)), ['rede', 'offline'], chaveDe(p)); } finally { w.fetch = f; }
  },
  'testar a chave': async p => {
    const r = await prazo(CA.provedores.testar(p.id, p.semChave ? undefined : chaveDe(p)), 15000, 'testar'); igual(r.ok, true, 'ok (' + (r.erro && r.erro.mensagem) + ')'); exige(r.modelos.length, 'sem modelos'); if (demo(p) || p.semChave) return;
    s.usar('chave'); const n = await prazo(CA.provedores.testar(p.id, chaveDe(p)), 15000, 'testar'); igual(n.ok, false, 'chave ruim passou no teste'); exige(n.erro instanceof CA.ErroIA, 'erro não é ErroIA'); igual(n.erro.codigo, 'chave', 'código');
  },
  'lista de modelos': async p => {
    const l = await prazo(CA.provedores.modelos(p.id, { atualizar: true }), 15000, 'modelos'); exige(l.length, 'lista vazia'); if (l.erro) throw new Error('caiu na reserva: ' + l.erro.mensagem + ' ' + l.erro.detalhe);
    igual(new Set(l.map(m => m.id)).size, l.length, 'ids repetidos'); for (const m of l) { exige(m.nome && m.resumo && ['chat', 'imagem', 'voz'].includes(m.tipo), 'modelo incompleto: ' + m.id); exige(!(m.tipo === 'chat' && /embed|whisper|orpheus/.test(m.id)), 'não conversa e está na lista: ' + m.id); }
    exige(l.some(m => m.tipo === 'chat'), 'nenhum modelo de conversa');
  },
  'criar imagem': async p => {
    if (!p.recursos.gerarImagem) pular(); const m = p.modelosReserva.find(x => x.tipo === 'imagem'), id = m ? m.id : 'openai/gpt-image-2';
    const l = await prazo(CA.provedores.gerarImagem({ provId: p.id, modelo: id, texto: 'uma casa', tamanho: '16:9' }), 15000, 'gerarImagem'); exige(l.length && l.every(i => /^image\//.test(i.mime) && i.dados && !/^data:/.test(i.dados)), 'formato da imagem');
    if (m) { const x = await falar(p, id, { texto: 'uma casa' }); formaCerta(x); exige(x.ev.some(e => e.tipo === 'imagem'), 'modelo de imagem na conversa não mandou imagem'); }
  },
  'saldo': async p => { const r = await prazo(CA.provedores.saldo(p.id), 15000, 'saldo'); if (!p.recursos.saldo) return void igual(r, null, 'saldo'); exige(r && Number.isFinite(r.valor) && r.moeda, 'saldo: ' + JSON.stringify(r)); },
  'demonstração: respostas e tarefas internas': async p => {
    if (!demo(p)) pular(); const D = CA.demo.escolher, pede = async (texto, params, modelo = 'demo-rapido') => (await falar(p, modelo, { texto, params })).r.texto;
    for (const [t, id] of Object.entries({ 'Crie o site de um restaurante': 'site', 'faça um jogo em html': 'jogo', 'Timer pomodoro': 'pomodoro', 'monte um plano de estudo para história': 'estudo', 'desenhe um gato': 'imagem', 'quanto é 12 vezes 8?': 'conta', '2026-12-27': 'geral', 'qual a capital da França?': 'geral', 'Corrija o texto abaixo': 'precisaLer' })) igual(D(t), id, t);
    igual((await pede('quanto é 1.500 + 15% de 200')).includes('1.530'), true, 'conta');
    for (const t of ['crie um site de restaurante', 'faça um jogo em html', 'timer pomodoro', 'faça um formulário']) exige(/```html\n<!doctype html>[\s\S]+<\/html>\n```/.test(await pede(t)), 'página incompleta: ' + t);
    const pagina = await pede('crie um site de restaurante'), nova = (await falar(p, 'demo-rapido', { mensagens: [eu('crie um site'), ia(pagina), eu('troca o nome para Cantina da Vila e deixa verde')] })).r.texto;
    exige(nova.includes('Cantina da Vila') && !nova.includes('Panela Cheia') && nova.includes('--cor: #1f6b45'), 'o ajuste da página não pegou');
    exige(!/[`#|*]/.test(await pede('crie um site', { voz: true })), 'resposta de voz com marcação'); exige((await pede('explique a fotossíntese', { voz: true })).length < 200, 'resposta de voz longa');
    const plano = JSON.parse(await pede('Pedido: um site para a padaria', { tarefa: 'plano' })); exige(plano.passos.length > 2 && plano.passos.every(x => x.papel && x.tarefa), 'plano');
    const sug = JSON.parse(await pede('crie um site', { tarefa: 'sugestoes' })); exige(sug.length === 3 && sug.every(x => typeof x === 'string'), 'sugestoes');
    igual(JSON.stringify(JSON.parse(await pede('me chamo Ana e moro em Recife', { tarefa: 'memoria' }))), '["Se chama Ana","Mora em Recife"]', 'memoria'); igual(await pede('bom dia', { tarefa: 'memoria' }), '[]', 'memoria vazia');
    const juiz = JSON.parse(await pede('Resposta 1:\nOi\n\nResposta 2:\n# T\n- a\n- b', { tarefa: 'juiz' })); igual(juiz.vencedor, 1, 'juiz'); igual(juiz.notas.length, 2, 'notas');
    for (const t of ['titulo', 'especialista', 'juntar', 'resumo', 'traduzir']) exige((await pede('Pessoa: qual óleo usar na moto?', { tarefa: t })).length > 3, 'tarefa ' + t); exige((await pede('Pessoa: qual óleo usar na moto?', { tarefa: 'titulo' })).length < 50, 'título longo');
  },
  'pedidos dentro da documentação': p => { if (demo(p)) return void igual(s.pedidos.length, 0, 'pedidos de rede da demonstração'); const u = [...new Set(p._regras)]; exige(!u.length, u.join(' | ')); }
};

/* ---------- roda tudo ---------- */
if (!CA.provedores) { console.error('js/provedores/registro.js não carregou.', semArquivo, erros); process.exit(1); }
const todos = CA.provedores.lista().filter(p => !FILTRO || (p.id + ' ' + p.nome + ' ' + p.familia).toLowerCase().includes(FILTRO.toLowerCase())), largura = Math.max(10, ...todos.map(p => p.nome.length)) + 2;
for (const p of todos) {
  if (!CA.provedores.temFamilia(p.familia)) { console.log(p.nome.padEnd(largura) + 'família "' + p.familia + '" ainda não existe'); falhas.push([p.nome, 'família', 'não registrada']); continue; }
  if (!p.semChave) CA.chaves.set(p.id, chaveDe(p)); s.limpar(); p._regras = []; let ok = 0, ruins = 0, pul = 0;
  for (const [nome, prova] of Object.entries(PROVAS)) {
    s.usar(''); feitas++;
    try { await prova(p); ok++; } catch (e) { if (e instanceof Pular) { pul++; puladas++; } else { ruins++; falhas.push([p.nome, nome, e.message || String(e)]); } }
    p._regras.push(...s.regras.splice(0)); if (nome !== 'pedidos dentro da documentação' && !demo(p)) s.pedidos.length = 0;
  }
  console.log(p.nome.padEnd(largura) + String(ok).padStart(3) + ' ok' + (ruins ? `, ${ruins} com falha` : '') + (pul ? `, ${pul} não se aplicam` : ''));
}
await s.fechar();
if (notas.size) console.log('\nObservações:\n' + [...notas].map(n => '  ' + n).join('\n'));
if (semArquivo.length) { console.log('\nArquivos que não apareceram: ' + semArquivo.join(', ')); }
if (erros.length) { console.log('\nErros no console da página:\n  ' + [...new Set(erros)].slice(0, 10).join('\n  ')); }
if (falhas.length) { console.log('\nFalhas:'); for (const [a, b, c] of falhas) console.log(`  ${a} / ${b}: ${String(c).slice(0, 420)}`); }
console.log(`\n${feitas - puladas - falhas.length} de ${feitas - puladas} provas passaram em ${todos.length} provedores.`);
process.exit(falhas.length || semArquivo.length || erros.length ? 1 : 0);
