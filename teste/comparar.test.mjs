// Comparar modelos, com o provedor de demonstração sem espera e um provedor falso para erros e medidas. Rode: node teste/comparar.test.mjs
import assert from 'assert'; import fs from 'fs'; import { abrir } from './ambiente.mjs';
const testes = [], teste = (n, f) => testes.push([n, f]);
const R = { provId: 'demo', modelo: 'demo-rapido' }, D = { provId: 'demo', modelo: 'demo-pensador' };
const PARTES = ['nucleo', 'icones', 'ui', 'movimento', 'gota', 'sons', 'marca', 'provedores/registro', 'provedores/demo', 'conversas', 'markdown', 'motor', 'casca', 'compositor', 'mensagens', 'funcoes/comecar', 'funcoes/comparar'].map(x => `js/${x}.js`);

/* provedor falso: cada modelo faz o que o roteiro manda */
function falso(CA, pedidos) {
  const roteiro = {};
  CA.provedores.familia('teste', { modelos: async () => [], conversar: async p => {
    pedidos.push(p); const r = roteiro[p.params.tarefa || p.modelo] ?? 'Resposta de ' + p.modelo;
    if (typeof r === 'function') return r(p); if (r.codigo) throw r;
    p.aoEvento({ tipo: 'texto', delta: r }); const uso = { entrada: 100, cache: 0, saida: 50, raciocinio: 0, custo: { barato: .001, caro: .02 }[p.modelo] ?? .005 }; return { uso, fim: 'ok' };
  }, gerarImagem: async () => [{ mime: 'image/png', dados: 'AAAA' }] });
  const m = (id, mais) => ({ id, nome: 'Modelo ' + id, tipo: 'chat', ctx: 100000, saidaMax: 4000, preco: { entrada: 1, saida: 2 }, ve: false, fixo: true, ...mais });
  CA.provedores.registrar({ id: 'casa', nome: 'Casa', artigo: 'a', ordem: 1, familia: 'teste', base: 'https://casa.teste/v1', prefixos: [], cors: 'ok', recursos: {}, modelosReserva: [m('barato', { recomendado: true }), m('caro'), m('meio', { ve: true }), m('pintor', { tipo: 'imagem', imagem: true })] });
  CA.chaves.set('casa', 'chave-secreta-123456'); return roteiro;
}
const T = id => ({ provId: 'casa', modelo: id });
async function pagina(op = {}) {
  const p = await abrir({ so: PARTES, ...op }); p.CA.demo.ritmo = Infinity; p.CA.provedores.ligar('demo'); p.CA.prefs.set('tituloAutomatico', false); p.pedidos = []; p.roteiro = op.falso ? falso(p.CA, p.pedidos) : null;
  p.$ = s => p.d.querySelector(s); p.$$ = s => [...p.d.querySelectorAll(s)]; p.X = p.CA.comparar; p.quadro = () => p.espera(60);
  p.limpo = () => assert.deepEqual(p.erros.filter(e => !/\[comparar\]/.test(e)), []); return p;
}
const texto = (p, r) => p.X.textoDe(r);

teste('entradas registradas e tela de preparação', async () => {
  const p = await pagina(), { CA } = p; assert(CA.vistas.get('comparar')); assert(CA.comandos.get('comparar')); assert(CA.ferramentasCompositor.get('comparar')); assert.equal(CA.acoesMensagem.get('comparar').papel, 'user');
  CA.compositor.definirTexto('Quanto é 15% de 200?'); CA.ferramentasCompositor.get('comparar').fazer(); await p.quadro();
  assert.equal(CA.casca.vistaAtual(), 'comparar'); assert.equal(p.$('.cpr-texto').value, 'Quanto é 15% de 200?'); assert.equal(p.$$('.cpr-vaga').length, 2); assert(!p.$('.cpr-enviar').disabled);
  p.$('.cpr-mais').click(); await p.espera(() => p.$$('.cms-linha').length >= 3); p.$('.cms-linha').click(); await p.espera(() => !p.$('.cms')); await p.quadro(); assert.equal(p.$$('.cpr-vaga').length, 3);
  p.$('.cpr-vaga .btn-ic').click(); await p.quadro(); assert.equal(p.$$('.cpr-vaga').length, 2); assert(!p.$('.cpr-vaga .btn-ic'), 'com dois não dá para tirar');
  p.$('.cpr-enviar').click(); await p.X.terminou(p.X.sessao()); await p.quadro(); assert.equal(CA.compositor.texto(), '', 'o texto levado sai do campo'); assert.equal(p.$$('.cpr-resposta .prosa').length, 2);
  assert.equal(p.$('.cpr-pergunta-texto').textContent, 'Quanto é 15% de 200?'); p.limpo();
});
teste('quatro modelos ao mesmo tempo, medidas, uso e histórico próprio de cada coluna', async () => {
  const p = await pagina({ falso: true }), { CA, X } = p; CA.casca.mostrarVista('comparar');
  const s = X.iniciar({ texto: 'Primeira', modelos: [T('barato'), T('caro'), T('meio'), R] }); await X.terminou(s); await p.quadro(); const r = s.rodadas[0].respostas;
  assert.deepEqual(Object.keys(r), ['a', 'b', 'c', 'd']); assert(Object.values(r).every(x => x.estado === 'ok' && x.msPrimeiro > 0 && x.ms >= 0 && x.uso.saida)); assert.equal(p.$$('.cpr-col').length, 4); assert.match(p.$('[data-col=a] .cpr-medidas').textContent, /Começou em .* s.*Terminou em .*50 tokens.*US\$ 0,001/); assert.match(p.$('[data-col=a] .cpr-medidas').textContent, /mais barata|0,001/);
  assert.equal((await CA.db.todos('uso')).filter(u => u.tipo === 'comparar').length, 4);
  p.$('.cpr-texto').value = 'Segunda'; p.$('.cpr-texto').dispatchEvent(new p.w.Event('input', { bubbles: true })); p.$('.cpr-enviar').click(); await X.terminou(s); await p.quadro(); assert.equal(s.rodadas.length, 2);
  const ped = p.pedidos.filter(x => x.modelo === 'caro').at(-1); assert.deepEqual(ped.mensagens.map(m => m.partes[0].texto), ['Primeira', 'Resposta de caro', 'Segunda']); assert(ped.sistema.length > 50);
  assert.match(p.$('.cpr-rodadas').textContent, /2\/2/); p.$('.cpr-rodadas .btn-ic').click(); await p.quadro(); assert.equal(p.$('.cpr-pergunta-texto').textContent, 'Primeira'); p.limpo();
});
teste('erro numa coluna não derruba as outras; tentar de novo e trocar modelo', async () => {
  const p = await pagina({ falso: true }), { CA, X } = p; p.roteiro.caro = new CA.ErroIA('saldo', 'Sua conta na Casa está sem crédito. Coloque crédito e tente de novo.'); CA.casca.mostrarVista('comparar');
  const s = X.iniciar({ texto: 'Oi', modelos: [T('barato'), T('caro'), T('meio')], cego: true }); await X.terminou(s); await p.quadro();
  const col = s.modelos.find(m => m.modelo === 'caro').id, c = p.$(`[data-col=${col}]`); assert.equal(s.rodadas[0].respostas[col].erro.codigo, 'saldo'); assert.match(c.textContent, /sem crédito/); assert.match(c.querySelector('.cpr-nome').textContent, /Modelo caro/, 'quem falhou aparece mesmo às cegas');
  assert.equal(p.$$('.cpr-col .cpr-nome').filter(n => /^Resposta [A-D]$/.test(n.textContent)).length, 2); assert(X.votar(s, col) === false);
  p.roteiro.caro = 'agora foi'; await X.refazer(s, col); await p.quadro(); assert.equal(texto(p, s.rodadas[0].respostas[col]), 'agora foi'); await X.refazer(s, col, R); assert.equal(s.modelos.find(m => m.id === col).provId, 'demo');
  assert(!JSON.stringify(s).includes('chave-secreta')); p.limpo();
});
teste('parar uma coluna guarda o parcial e deixa as outras', async () => {
  const p = await pagina({ falso: true }), { X, CA } = p; p.roteiro.caro = q => { q.aoEvento({ tipo: 'texto', delta: 'metade da resposta' }); return new Promise(() => {}); }; CA.casca.mostrarVista('comparar');
  const s = X.iniciar({ texto: 'Oi', modelos: [T('barato'), T('caro')] }); await p.espera(() => texto(p, s.rodadas[0].respostas.b)); await p.quadro(); assert.match(p.$('.cpr-dizer').textContent, /1 de 2/); assert.equal(p.$('.cpr-enviar').dataset.estado, 'parar');
  const bt = p.$('[data-col=b] .cpr-col-topo .btn-ic'); assert(!bt.hidden); bt.click(); await X.terminou(s); await p.quadro(); const r = s.rodadas[0].respostas.b; assert.equal(r.estado, 'parado'); assert.equal(texto(p, r), 'metade da resposta'); assert(r.uso.estimado); assert.match(p.$('[data-col=b]').textContent, /Interrompida/); assert.equal(p.$('.cpr-enviar').dataset.estado, 'enviar'); p.limpo();
});
teste('às cegas: nomes, tempo e custo só depois do voto; placar por modelo e assunto', async () => {
  const p = await pagina({ falso: true }), { X, CA } = p; CA.casca.mostrarVista('comparar'); const ordens = new Set();
  for (let i = 0; i < 24; i++) { const s = X.iniciar({ texto: 'x', modelos: [T('barato'), T('caro'), T('meio')], cego: true }); ordens.add(s.modelos.map(m => m.modelo).join()); await X.terminou(s); } assert(ordens.size > 1, 'a ordem muda');
  const s = X.iniciar({ texto: 'Crie um site em HTML', modelos: [T('barato'), T('caro'), T('meio')], cego: true }); await X.terminou(s); await p.quadro(); assert.equal(s.tema, 'codigo');
  const tela = () => p.$('.cpr').textContent; assert(!/Modelo (barato|caro|meio)|US\$/.test(tela()), 'nada entrega os nomes'); const g = s.modelos.find(m => m.modelo === 'caro').id;
  p.$(`[data-col=${g}] .cpr-acoes .btn`).click(); await p.quadro(); assert.equal(s.rodadas[0].voto, g); assert.match(tela(), /Você escolheu Modelo caro/); assert.match(tela(), /US\$/); const c = p.$(`[data-col=${g}]`); assert(c.classList.contains('foco')); assert.equal(c.style.order, '1', 'a escolhida fica no meio'); assert(!c.querySelector('.cpr-selo').hidden); assert.match(c.querySelector('.cpr-acoes .btn').textContent, /Continuar com esta/);
  let l = await X.placar(); assert.equal(l[0].nome, 'Modelo caro'); assert.equal(l[0].vitorias, 1); assert.equal(l.length, 3);
  X.votar(s, 'empate'); l = await X.placar(); assert(l.every(x => x.vitorias === 0 && x.empates === 1), 'mudar o voto troca, não soma'); assert.equal((await X.placar({ tema: 'estudo' })).length, 0); await X.mudarTema(s, 'estudo'); assert.equal((await X.placar({ tema: 'estudo' })).length, 3); X.votar(s, null); assert.equal((await X.placar()).length, 0); p.limpo();
});
teste('juiz: notas nas colunas, sem os nomes no pedido, e formato ruim vira recado', async () => {
  const p = await pagina({ falso: true }), { X, CA } = p; CA.casca.mostrarVista('comparar'); const s = X.iniciar({ texto: 'Qual a capital?', modelos: [T('barato'), T('caro')] }); await X.terminou(s);
  let j = await X.pedirJuiz(s, R); await p.quadro(); assert.equal(j.estado, 'ok'); assert(j.vencedor); assert.equal(p.$$('.cpr-nota:not([hidden])').length, 2); assert.match(p.$('.cpr-parecer').textContent, /Rápido ficou com/);
  p.roteiro.juiz = q => { q.aoEvento({ tipo: 'texto', delta: '```json\n{"vencedor":2,"notas":[{"indice":1,"nota":4,"motivo":"curta"},{"indice":2,"nota":9.5,"motivo":"boa"}],"resumo":"ok"}\n```' }); return {}; };
  j = await X.pedirJuiz(s, T('meio')); assert.equal(j.vencedor, 'b', 'aceita contagem a partir de 1'); assert.equal(j.notas.b.nota, 9.5); assert(!/Modelo|Casa/.test(p.pedidos.at(-1).mensagens[0].partes[0].texto)); assert.match(p.pedidos.at(-1).mensagens[0].partes[0].texto, /^Pergunta: Qual a capital\?\n\nResposta 1:\n/);
  p.roteiro.juiz = 'não sei'; j = await X.pedirJuiz(s, T('meio')); await p.quadro(); assert.equal(j.estado, 'erro'); assert.match(p.$('.cpr-parecer').textContent, /fora do formato/); p.limpo();
});
teste('juntar vira mais uma coluna, no centro', async () => {
  const p = await pagina(), { X, CA } = p; CA.casca.mostrarVista('comparar'); const s = X.iniciar({ texto: 'Explique juros compostos', modelos: [R, D] }); await X.terminou(s); await X.juntar(s, R); await p.quadro();
  assert.equal(s.rodadas[0].junta.estado, 'ok'); const c = p.$('[data-col=junta]'); assert(c.classList.contains('foco')); assert.match(c.textContent, /Resposta juntada/); assert(c.querySelector('.prosa')); const r = await X.continuar(s, 'junta'); assert.equal(CA.conversas.irmaos(r.conv, r.no.id).ids.length, 3); p.limpo();
});
teste('continuar: conversa nova, outras viram versões, sem duplicar', async () => {
  const p = await pagina({ falso: true }), { X, CA } = p, C = CA.conversas; CA.casca.mostrarVista('comparar');
  const s = X.iniciar({ texto: 'Primeira pergunta', modelos: [T('barato'), T('caro'), T('meio')] }); await X.terminou(s); X.perguntar(s, 'Segunda'); await X.terminou(s); X.votar(s, 'b');
  const r = await X.continuar(s, 'b'); await p.quadro(); assert.equal(CA.casca.vistaAtual(), null); assert.equal(C.atual().id, r.conv.id); assert.deepEqual(C.caminho(r.conv).map(n => C.textoDe(n)), ['Primeira pergunta', 'Resposta de caro', 'Segunda', 'Resposta de caro']); assert.equal(r.no.voto, 1);
  assert.equal(r.conv.raizes.length, 1); assert.equal(r.conv.nos[r.conv.raizes[0]].filhos.length, 3); assert.equal(Object.keys(r.conv.nos).length, 1 + 3 * 3); assert.equal(CA.motor.modelo().modelo, 'caro'); assert.equal(r.conv.titulo, 'Primeira pergunta'); assert.match(p.$('#fio').textContent, /Segunda/);
  const r2 = await X.continuar(s, 'a'); assert.equal(r2.conv.id, r.conv.id); assert.equal(Object.keys(r2.conv.nos).length, 10, 'nada em dobro'); assert.equal(C.textoDe(C.caminho(r2.conv).at(-1)), 'Resposta de barato'); assert.deepEqual(Object.values(r2.conv.nos).filter(n => n.pai && !r2.conv.nos[n.pai].filhos.includes(n.id)), []); p.limpo();
});
teste('a partir de uma pergunta: leva o contexto e entra como versão da resposta', async () => {
  const p = await pagina({ falso: true }), { X, CA } = p, C = CA.conversas; CA.motor.definirModelo('casa', 'meio'); let e = await CA.motor.enviar({ texto: 'Olá' }); await e.fim; e = await CA.motor.enviar({ texto: 'E agora?' }); await e.fim; const conv = e.conv, no = e.pergunta;
  const acao = CA.acoesMensagem.get('comparar'); assert(acao.quando(no, conv)); await acao.fazer(no, conv); await p.quadro(); assert.equal(p.$('.cpr-texto').value, 'E agora?'); assert.match(p.$('.cpr-bandeja').textContent, /Com a conversa/);
  p.$('.cpr-enviar').click(); const s = X.sessao(); await X.terminou(s); assert.deepEqual(p.pedidos.at(-1).mensagens.map(m => m.partes[0].texto), ['Olá', 'Resposta de meio', 'E agora?']);
  const antes = no.filhos.length, r = await X.continuar(s, 'a'); assert.equal(r.no.pai, no.id); assert.equal(no.filhos.length, antes + s.modelos.length); assert.equal(C.atual().folha, r.no.id); assert.equal(r.conv.id, conv.id); p.limpo();
});
teste('histórico: volta depois de sair, apaga e desfaz; temporária não deixa rastro', async () => {
  const p = await pagina(), { X, CA } = p; const s = X.iniciar({ texto: 'Guardar isto', modelos: [R, D] }); await X.terminou(s); let h = await X.historico(); assert.equal(h.length, 1); assert.equal(h[0].titulo, 'Guardar isto');
  const volta = await X.apagar(s.id); assert.equal((await X.historico()).length, 0); assert.equal(X.sessao(), null); await volta(); assert.equal((await X.historico()).length, 1); const s2 = await X.carregar(s.id); assert.notEqual(s2, s); assert.equal(texto(p, s2.rodadas[0].respostas.a), texto(p, s.rodadas[0].respostas.a));
  await X.abrir({ id: s.id }); await p.quadro(); assert.equal(p.$$('.cpr-resposta .prosa').length, 2); p.$('[aria-label="Comparações anteriores"]').click(); await p.quadro(); assert.match(p.$('dialog').textContent, /Guardar isto/);
  CA.conversas.nova({ temporaria: true }); CA.ferramentasCompositor.get('comparar').fazer(); const t = X.iniciar({ texto: 'segredo', modelos: [R, D], temporaria: true }); await X.terminou(t); X.votar(t, 'a'); assert.equal((await X.historico()).length, 1); assert(!JSON.stringify(await CA.db.todos('kv')).includes('segredo')); p.limpo();
});
teste('celular: abas com andamento, ação de desenho e anexo que o modelo não vê', async () => {
  const p = await pagina({ falso: true, largura: 390, altura: 844, toque: true }), { X, CA } = p; CA.casca.mostrarVista('comparar');
  const s = X.iniciar({ texto: 'Descreva', partes: [{ tipo: 'imagem', mime: 'image/png', nome: 'a.png', dados: 'AAAA' }], modelos: [T('barato'), T('meio'), T('pintor')] }); await p.quadro(); assert.equal(p.$$('.cpr-aba').length, 3); await X.terminou(s); await p.quadro(); assert.match(p.$('.cpr-aba-estado').textContent, /Pronta em/);
  assert.match(p.$('[data-col=a] .cpr-avisos').textContent, /não vê imagens/); assert.equal(p.pedidos.find(x => x.modelo === 'meio').mensagens[0].partes[0].tipo, 'imagem'); assert(p.$('[data-col=c] .msg-img img')); assert(!p.$('[aria-label="Rolar as colunas juntas"]')); assert.equal(p.$$('.cpr-aba[aria-selected=true]').length, 1); p.limpo();
});
teste('rolar juntas segue a proporção', async () => {
  const p = await pagina(), { X, CA } = p; CA.prefs.set('compararJuntas', true); CA.casca.mostrarVista('comparar'); const s = X.iniciar({ texto: 'Oi', modelos: [R, D] }); await X.terminou(s); await p.quadro(); const [a, b] = p.$$('.cpr-corpo'); for (const [n, h] of [[a, 1100], [b, 600]]) { Object.defineProperty(n, 'scrollHeight', { value: h }); Object.defineProperty(n, 'clientHeight', { value: 100 }); }
  a.dispatchEvent(new p.w.Event('pointerover', { bubbles: true })); a.scrollTop = 500; a.dispatchEvent(new p.w.Event('scroll')); assert.equal(b.scrollTop, 250); b.dispatchEvent(new p.w.Event('scroll')); assert.equal(a.scrollTop, 500, 'sem eco'); p.limpo();
});
teste('sem provedor, conjuntos salvos, sair no meio e desmontar', async () => {
  const p = await abrir({ so: PARTES }); p.CA.casca.mostrarVista('comparar'); assert.match(p.d.querySelector('#vista').textContent, /Conecte uma IA/); p.CA.demo.ritmo = Infinity; p.CA.provedores.ligar('demo'); await p.espera(60); assert.equal(p.d.querySelectorAll('.cpr-vaga').length, 2);
  p.CA.prefs.set('compararConjuntos', [{ id: 'k1', nome: 'Meus', modelos: [R, D, R] }]); p.CA.casca.mostrarVista('comparar', {}); [...p.d.querySelectorAll('.cpr-conjuntos button')].find(b => /Meus/.test(b.textContent)).click(); await p.espera(60); assert.equal(p.d.querySelectorAll('.cpr-vaga').length, 3);
  const s = p.CA.comparar.iniciar({ texto: 'Oi', modelos: [R, D] }); p.CA.casca.mostrarConversa(); await p.CA.comparar.terminou(s); await p.espera(60); assert.match(p.d.querySelector('#avisos').textContent, /A comparação terminou/); p.d.querySelector('.aviso-acao').click(); await p.espera(60); assert.equal(p.CA.casca.vistaAtual(), 'comparar'); assert.equal(p.d.querySelectorAll('.cpr-resposta .prosa').length, 2); assert.deepEqual(p.erros, []);
});
teste('com animação ligada nada quebra', async () => {
  const p = await pagina({ calmo: false }), { X, CA } = p; CA.casca.mostrarVista('comparar'); const s = X.iniciar({ texto: 'Oi', modelos: [R, D, R], cego: true }); await X.terminou(s); await p.quadro(); X.votar(s, 'c'); await p.quadro(); p.$('[aria-label="Ampliar"]').click(); await p.quadro(); assert(p.$('.cpr').classList.contains('com-cheia')); p.$('.cpr').dispatchEvent(new p.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); assert(!p.$('.cpr').classList.contains('com-cheia')); p.limpo();
});
teste('textos e CSS dentro das regras', () => {
  const js = fs.readFileSync(new URL('../', import.meta.url).pathname + 'js/funcoes/comparar.js', 'utf8'), css = fs.readFileSync(new URL('../', import.meta.url).pathname + 'css/funcoes/comparar.css', 'utf8');
  assert(!/<\/script|innerHTML|[—–]/.test(js)); assert(!/#[0-9a-f]{3,8}\b|rgba?\(|gradient/i.test(css)); for (const v of new Set([...css.matchAll(/var\((--[\w-]+)/g)].map(m => m[1]))) assert(fs.readFileSync(new URL('../', import.meta.url).pathname + 'css/tokens.css', 'utf8').includes(v + ':') || css.includes(v + ':') || /'--n'/.test(js) && v === '--n', v);
});
const so = process.argv[2]; let falhas = 0;
for (const [n, f] of testes) { if (so && !n.includes(so)) continue; try { await f(); console.log('ok   ', n); } catch (e) { falhas++; console.log('FALHA', n, '\n', e.stack?.split('\n').slice(0, 7).join('\n')); } }
process.exit(falhas ? 1 : 0);
