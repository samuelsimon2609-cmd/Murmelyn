// Uso e custos: somas por dia e fuso, preço que falta, limites, CSV, medidor, resumo e tempo com 20 mil registros. Rode: node teste/uso.test.mjs
process.env.TZ = 'America/Sao_Paulo';
import assert from 'assert'; import fs from 'fs'; import { abrir } from './ambiente.mjs';
const testes = [], teste = (nome, fn) => testes.push([nome, fn]);
const SO = ['nucleo', 'icones', 'ui', 'movimento', 'gota', 'sons', 'marca', 'provedores/registro', 'provedores/compativel', 'provedores/openai', 'provedores/anthropic', 'provedores/gemini', 'provedores/demo', 'conversas', 'markdown', 'motor', 'casca', 'compositor', 'mensagens', 'funcoes/uso'].map(x => `js/${x}.js`);
let seq = 0;
const reg = (quando, x = {}) => ({ id: 'r' + ++seq, quando: +new Date(quando), provId: 'x1', modelo: 'bom', entrada: 1000, cache: 0, saida: 100, custo: .01, tipo: 'conversa', estimado: false, conv: null, ...x });
const PROV = { id: 'x1', nome: 'Provedor Um', familia: 'faz', base: 'https://um.local', prefixos: [], cors: 'ok', recursos: { saldo: true }, modelosReserva: [{ id: 'bom', nome: 'Modelo Bom', ctx: 10000, preco: { entrada: 1, cache: .1, saida: 4 }, tipo: 'chat', recomendado: true }, { id: 'misterio', nome: 'Sem Tabela', ctx: 10000, tipo: 'chat' }, { id: 'livre', nome: 'Livre', ctx: 8000, preco: { entrada: 0, cache: 0, saida: 0 }, tipo: 'chat' }] };
async function pagina({ regs = [], remendo, prefs = {}, ...op } = {}) {
  const p = await abrir({ so: SO, semIniciar: true, ...op, ls: { 'murmelyn:k:x1': 'chave-secreta-123456', 'murmelyn:p:tituloAutomatico': 'false', ...Object.fromEntries(Object.entries(prefs).map(([k, v]) => ['murmelyn:p:' + k, JSON.stringify(v)])), ...op.ls } });
  const { CA, w } = p; if (remendo) w.eval(remendo(fs.readFileSync(new URL('../', import.meta.url).pathname + 'js/motor.js', 'utf8')));
  const pedidos = []; let saldo = { valor: 12.5, moeda: 'USD', detalhe: '' }, resposta = 'Pronto.';
  CA.provedores.familia('faz', { async conversar(c) { pedidos.push(c); c.aoEvento({ tipo: 'texto', delta: resposta }); c.aoEvento({ tipo: 'uso', uso: { entrada: 1000, cache: 0, saida: 100, raciocinio: 0 } }); return { fim: 'ok' }; }, modelos: async () => [], saldo: async () => saldo });
  CA.provedores.registrar(PROV); CA.prefs.set('modelo', { provId: 'x1', modelo: 'bom' });
  for (const r of regs) await CA.db.por('uso', r); await CA.iniciar(); await CA.uso.registros();
  const $ = s => p.d.querySelector(s), $$ = s => [...p.d.querySelectorAll(s)], botao = t => $$('button').findLast(b => b.textContent.trim() === t);
  const dizer = async t => { const r = await CA.motor.enviar({ texto: t }); if (r) await r.fim; return r; };
  return { ...p, $, $$, botao, dizer, pedidos, mudarSaldo: s => { saldo = s; }, mudarResposta: t => { resposta = t; }, avisos: () => $$('.aviso-texto').map(a => a.textContent) };
}
const perto = (a, b) => assert(Math.abs(a - b) < 1e-9, `${a} devia ser ${b}`);

teste('soma por dia no fuso da pessoa e não em UTC', async () => {
  const { CA } = await pagina(); const l = [reg('2026-12-26T23:59:59-03:00', { custo: 1 }), reg('2026-12-27T00:00:00-03:00', { custo: 2 }), reg('2026-12-27T21:30:00-03:00', { custo: 4 }), reg('2026-12-28T00:00:00-03:00', { custo: 8 })];
  const agora = +new Date('2026-12-27T22:00:00-03:00'), I = CA.uso.intervalo, soma = id => CA.uso.agregar(l, I(id, agora)).custo;
  assert.equal(soma('hoje'), 6); assert.equal(soma('semana'), 14, 'a semana começa no domingo, 27'); assert.equal(soma('mes'), 15); assert.equal(soma('mes-passado'), 0);
  const m = I('mes', agora), a = CA.uso.agregar(l, m); assert.equal(m.baldes.length, 31); assert.deepEqual([25, 26, 27].map(i => a.baldes[i].custo), [1, 6, 8]);
  const h = CA.uso.agregar(l, I('hoje', agora)); assert.equal(h.baldes.length, 24); assert.equal(h.baldes[0].custo, 2); assert.equal(h.baldes[21].custo, 4);
});
teste('outros fusos e dias com horário de verão não perdem nem repetem registro', async () => {
  const { CA } = await pagina(); const l = []; const inicio = Date.UTC(2026, 0, 1);
  for (let i = 0; i < 365 * 4; i++) l.push(reg(inicio + i * 6 * 36e5, { custo: 1 }));
  for (const tz of ['America/New_York', 'Asia/Tokyo', 'Europe/Lisbon', 'Asia/Kolkata', 'America/Sao_Paulo']) {
    process.env.TZ = tz;
    for (const [id, agora] of [['mes', Date.UTC(2026, 2, 20)], ['mes', Date.UTC(2026, 10, 15)], ['90d', Date.UTC(2026, 10, 15)], ['ano', Date.UTC(2026, 6, 1)], ['hoje', Date.UTC(2026, 10, 1, 18)], ['hoje', Date.UTC(2026, 2, 8, 18)], ['tudo', Date.UTC(2026, 11, 1)]]) {
      const i = CA.uso.intervalo(id, agora, l), a = CA.uso.agregar(l, i), certo = l.filter(r => r.quando >= i.de && r.quando < i.ate).length, rot = tz + ' ' + id;
      assert.equal(a.custo, certo, rot); assert.equal(a.baldes.reduce((s, b) => s + b.custo, 0), certo, rot); assert(i.baldes.every((b, k) => !k || b > i.baldes[k - 1]), rot); assert.equal(i.baldes[0], i.de);
      if (i.passo === 'dia') assert(i.baldes.every(b => new Date(b).getHours() === 0), rot + ' começa à meia-noite');
    }
    if (tz === 'America/New_York') { assert.equal(CA.uso.intervalo('hoje', Date.UTC(2026, 2, 8, 18)).baldes.length, 23); assert.equal(CA.uso.intervalo('hoje', Date.UTC(2026, 10, 1, 18)).ate - CA.uso.intervalo('hoje', Date.UTC(2026, 10, 1, 18)).de, 25 * 36e5); }
  }
  process.env.TZ = 'America/Sao_Paulo';
});
teste('preço desconhecido não vira zero, e é contado à parte', async () => {
  const { CA } = await pagina(); const l = [reg(1e12), reg(1e12, { modelo: 'misterio', custo: null }), reg(1e12, { modelo: 'livre', custo: null }), reg(1e12, { custo: null }), reg(1e12, { custo: null, entrada: 0, saida: 0, tipo: 'imagem' }), reg(1e12, { provId: 'sumiu', modelo: 'z', custo: null, tipo: 'equipe' })];
  const a = CA.uso.agregar(l); assert.equal(a.n, 6); assert.equal(a.semPreco, 3); perto(a.custo, .01 + (1000 * 1 + 100 * 4) / 1e6);     // o que faltava foi calculado pela tabela do modelo
  perto(a.media, a.custo / 3); assert.equal(a.mensagens, 4);
  const m = a.porModelo.find(x => x.modelo === 'misterio'); assert.equal(m.semPreco, 1); assert.equal(m.custo, 0); assert.equal(m.nome, 'Sem Tabela');
  assert.deepEqual(a.porTipo.map(x => x.nome).sort(), ['Conversa', 'Equipe', 'Imagem']); assert.equal(a.porProvedor[0].nome, 'Provedor Um');
});
teste('CSV abre no Excel em português e não carrega fórmula nem chave', async () => {
  const p = await pagina(), { CA } = p; const c = CA.conversas.nova(); CA.conversas.adicionar(c, null, { papel: 'user', partes: [{ tipo: 'texto', texto: 'x' }] }); CA.conversas.renomear(c.id, '=SOMA(A1;"b")'); CA.uso.definirCambio(5);
  const t = CA.uso.csv([reg('2026-12-27T09:05:03-03:00', { custo: .0000005, conv: c.id }), reg('2026-12-27T10:00:00-03:00', { modelo: 'misterio', custo: null, conv: 'nada' }), reg('2026-12-27T10:00:00-03:00', { custo: 1234.5 })]);
  assert(t.startsWith('\ufeffData;Hora;')); const l = t.trim().split('\r\n'); assert.equal(l.length, 4); assert(l[1].startsWith('27/12/2026;09:05:03;Provedor Um;Modelo Bom;Conversa;"\'=SOMA(A1;""b"")";1000;0;100;0,0000005;0,0000025;5;'), l[1]);
  assert(l[2].includes(';Conversa apagada;')); assert(l[2].endsWith(';;;5;Preço desconhecido')); assert(l[3].includes(';1234,5;6172,5;5;')); assert(!t.includes('secreta'));
});
teste('avisa em 80%, avisa ao passar, uma vez cada, e volta a avisar no outro dia', async () => {
  const p = await pagina(), { CA } = p; CA.uso.definirLimites({ dia: 1 }); const usar = async c => { const r = reg(Date.now(), { custo: c }); await CA.db.por('uso', r); CA.bus.emit('uso', r); await p.espera(20); };
  await usar(.7); assert.deepEqual(p.avisos(), []); await usar(.15); assert.equal(p.avisos().length, 1); assert(/85% do limite de hoje/.test(p.avisos()[0]), p.avisos()[0]);
  await usar(.01); assert.equal(p.avisos().length, 1); await usar(.2); assert(p.avisos().some(a => /passou do limite de hoje: US\$ 1,06 de US\$ 1,00/.test(a)), p.avisos().join());
  assert.equal(CA.prefs.get('usoAvisos').dia.nivel, 100); perto(CA.uso.situacao().dia.gasto, 1.06); perto(CA.uso.situacao(Date.now() + 2 * 864e5).dia.gasto, 0);
});
teste('limite segura o envio, devolve o texto e manda quando a pessoa confirma', async () => {
  const p = await pagina({ regs: [reg(Date.now(), { custo: 2 })] }), { CA } = p; CA.uso.definirLimites({ dia: 1 }); await p.dizer('sem pergunta ligada'); assert.equal(p.pedidos.length, 1);
  CA.uso.definirLimites({ perguntar: true }); CA.compositor.definirTexto('Olá de novo'); const env = CA.compositor.enviar(); await p.espera(() => p.$('dialog[open]'));
  assert.equal(p.pedidos.length, 1); assert(/limite de hoje é US\$ 1,00/.test(p.$('dialog').textContent));
  p.botao('Não enviar').click(); assert.equal(await env, false); await p.espera(() => !p.$('dialog[open]')); await p.espera(30); assert.equal(p.pedidos.length, 1); assert.equal(CA.compositor.texto(), 'Olá de novo');
  CA.compositor.enviar(); await p.espera(() => p.$('dialog[open]')); p.$('dialog .caixa input').click(); p.botao('Enviar mesmo assim').click(); await p.espera(() => p.pedidos.length === 2); assert.equal(CA.compositor.texto(), '');
  await p.espera(() => !CA.motor.gerando()); await p.dizer('mais uma'); assert.equal(p.pedidos.length, 3, 'liberado até amanhã'); assert.deepEqual(p.erros, []);
});
teste('conta a próxima mensagem no limite; modelo sem custo passa; motor que espera recebe a promessa', async () => {
  const p = await pagina({ regs: [reg(Date.now(), { custo: .9999 })] }), { CA } = p, gancho = CA.ganchos.antesEnviar.at(-1); CA.uso.definirLimites({ dia: 1, perguntar: true }); const conv = CA.conversas.atual(), no = { id: 'n', partes: [{ tipo: 'texto', texto: 'oi' }] };
  CA.motor.esperaGancho = true; const r = await gancho({ conv, no, acao: 'enviar' }); assert(r.esperar); await p.espera(() => p.$('dialog[open]')); assert(/Esta mensagem deve custar/.test(p.$('dialog').textContent)); p.botao('Enviar mesmo assim').click(); assert.equal(await r.esperar, true);
  await p.espera(() => !p.$('dialog[open]')); CA.motor.definirModelo('x1', 'livre'); assert.equal(await gancho({ conv, no, acao: 'enviar' }), true); assert.equal(await CA.uso.podeGastar({ conv }), true);
});
teste('tela vazia ensina e mostra o simulador; com uso mostra somas, barras, fatias e tabela', async () => {
  const p = await pagina(), { CA } = p; CA.uso.abrir(); await p.espera(() => p.$('.vazio-titulo')); assert(p.$('.uso-sim tbody').childElementCount === 3); assert(/Não é a cotação de hoje/.test(p.$('.uso').textContent)); assert.equal(p.$('.uso-somas'), null);
  await p.espera(() => /12,50/.test(p.$('.uso-saldo')?.textContent || '')); p.mudarSaldo(null); p.$('[aria-label="Atualizar saldo de Provedor Um"]').click(); await p.espera(() => /não informou/.test(p.$('.uso').textContent));
  CA.casca.mostrarConversa(); await p.dizer('Quanto custa isto?'); await p.espera(30); const antes = reg(Date.now(), { modelo: 'misterio', custo: null }); await CA.db.por('uso', antes);
  CA.uso.abrir('mes'); await p.espera(() => p.$('.uso-barra')); assert.equal(p.$$('.uso-barra').length, 1); assert.equal(p.$('.uso-valor').textContent, 'US$ 0,0014'); assert.equal(p.$('.uso-sub').textContent, 'menos de R$ 0,01'); assert(/1 pedido foi feito em modelo sem preço/.test(p.$('.uso-honesto').textContent));
  assert.equal(p.$$('.uso-fatia').length, 2); assert(p.$$('.uso-fatia-valor').some(x => x.textContent === 'Sem preço')); assert.equal(p.$$('.uso .lista-item').length, 1);
  const g = p.$('.uso-plot'), tecla = key => g.dispatchEvent(new p.w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); tecla('End'); assert.equal(p.$('.uso-dica').hidden, false); assert(/US\$ 0,0014, menos de R\$ 0,01, 2 pedidos/.test(g.getAttribute('aria-valuetext')), g.getAttribute('aria-valuetext')); assert(p.$('.uso-barra.ativa'));
  tecla('Home'); if (new Date().getDate() > 1) assert(/nenhum pedido/.test(g.getAttribute('aria-valuetext'))); tecla('Escape'); assert.equal(p.$('.uso-dica').hidden, true);
  const det = p.$('.uso-det'); det.open = true; det.dispatchEvent(new p.w.Event('toggle')); assert.equal(p.$$('.uso-tabela tbody tr').length, 1);
  const tokens = p.$$('.uso .escolha input')[1]; tokens.checked = true; tokens.dispatchEvent(new p.w.Event('change', { bubbles: true })); assert(/Tokens dia a dia/.test(p.$('.uso').textContent));
  p.$('.uso-outro').click(); await p.espera(() => p.$('.menu-item')); p.$$('.menu-item').find(i => /Mês passado/.test(i.textContent)).click(); assert(p.$('.uso-outro').classList.contains('ativo')); assert(/Nenhum pedido neste período/.test(p.$('.uso').textContent)); assert.deepEqual(p.erros, []);
});
teste('câmbio e limite editados na tela valem na hora', async () => {
  const p = await pagina({ regs: [reg(Date.now(), { custo: 2 })] }), { CA } = p; CA.uso.abrir('hoje'); await p.espera(() => p.$('.uso-valor')); const campos = p.$$('.uso .numero .entrada'), por = (i, v) => { i.value = v; i.dispatchEvent(new p.w.Event('change')); };
  por(campos[2], '6,10'); assert.equal(CA.uso.cambio(), 6.1); por(campos[0], '2,5'); assert.deepEqual({ ...CA.uso.limites() }, { dia: 2.5, mes: null, perguntar: false }); await p.espera(() => p.$('.uso-limitado')); assert.equal(p.$('.uso-sub').textContent, 'R$ 12,20'); assert(/80% do limite de US\$ 2,50/.test(p.$('.uso-limitado').textContent)); assert(p.$('.uso-limitado').classList.contains('perto'));
  por(campos[0], ''); assert.equal(CA.uso.limites().dia, null); assert.equal(CA.uso.definirCambio(0), false); assert.equal(CA.uso.definirCambio('abc'), false); assert.equal(CA.uso.cambio(), 6.1);
  p.botao('Apagar registros de uso').click(); await p.espera(() => p.botao('Apagar registros')); p.botao('Apagar registros').click(); await p.espera(() => p.$('.vazio-titulo')); assert.equal((await CA.db.todos('uso')).length, 0);
});
teste('medidor aparece com a conversa, mostra espaço e custo e respeita o ajuste de custo', async () => {
  const p = await pagina(), { CA } = p, m = () => p.$('.uso-medidor'); assert(m().hidden); await p.dizer('Oi'); await p.espera(() => !m().hidden && /US\$/.test(m().textContent)); assert(/^\d+%US\$ 0,0014$/.test(m().textContent), m().textContent);
  const a = CA.uso.contexto(CA.conversas.atual()); assert.equal(a.janela, 10000); assert(a.tokens > 200 && a.tokens < 1500, a.tokens); CA.compositor.definirTexto('palavra '.repeat(7500)); await p.espera(() => m().dataset.nivel === 'perto' || m().dataset.nivel === 'cheio'); CA.compositor.definirTexto('');
  m().click(); await p.espera(() => p.$('.uso-pop')); assert(/de 10 mil tokens/.test(p.$('.uso-pop').textContent)); assert(/Token é um pedaço de palavra/.test(p.$('.uso-pop').textContent)); CA.ui.fecharCamadas();
  CA.prefs.set('mostrarCusto', false); await p.espera(() => !/US\$/.test(m().textContent)); CA.conversas.nova(); await p.espera(() => m().hidden);
});
teste('nova conversa com resumo começa pelo resumo e a antiga fica inteira', async () => {
  const p = await pagina(), { CA } = p; await p.dizer('Meu nome é Rui'); await p.dizer('E gosto de café'); const velha = CA.conversas.atual(); p.mudarResposta('Rui gosta de café.');
  const nova = await CA.uso.novaComResumo(velha); assert.equal(CA.conversas.atual().id, nova.id); assert.notEqual(nova.id, velha.id); assert(/Rui gosta de café/.test(CA.conversas.textoDe(CA.conversas.caminho(nova)[0]))); assert(/^Continuação de /.test(CA.conversas.get(nova.id).titulo)); assert.equal(Object.keys(velha.nos).length, 4);
  await p.espera(() => /Rui gosta de café/.test(p.$('#fio').textContent)); p.mudarResposta('Oi, Rui.'); await p.dizer('Quem sou eu?'); assert(/Rui gosta de café/.test(p.pedidos.at(-1).sistema)); assert.deepEqual(p.erros, []);
});
/* O pedido ao arquivo do motor, provado aqui: com estas linhas o resumo vale antes de a conversa estourar e a pergunta do limite segura o envio. */
const remendo = s => { if (/resumoPedido/.test(s)) return s; const troca = (a, b) => { assert(s.includes(a), 'o motor mudou: ' + a.slice(0, 50)); s = s.replace(a, b); };
  troca("if (tokens > limite && msgs.length > 1) {", "const pedido = msgs.slice(0, -1).some(x => conv.nos[x.ate]?.extra?.resumoPedido);\n    if ((tokens > limite || pedido) && msgs.length > 1) {");
  troca("for (const g of CA.ganchos.antesEnviar) if (await doGancho(g, { conv, no, acao }) === false) return true; return false; }", "for (const g of CA.ganchos.antesEnviar) { let r = await doGancho(g, { conv, no, acao }); if (r && r.esperar) r = await r.esperar; if (r === false) return true; } return false; }");
  troca("  CA.motor = {\n", "  CA.motor = {\n    resumoPedido: true, esperaGancho: true,\n"); return s; };
teste('resumir o começo encolhe o próximo pedido e dá para desfazer', async () => {
  const p = await pagina({ remendo }), { CA } = p, conv = () => CA.conversas.atual(); for (let i = 1; i <= 4; i++) { p.mudarResposta(`Resposta ${i} ` + 'bem comprida '.repeat(120)); await p.dizer('Pergunta ' + i); }
  p.mudarResposta('Resumo curto.'); p.$('.uso-medidor').click(); await p.espera(() => p.$('.uso-pop')); p.botao('Resumir o começo').click(); await p.espera(() => p.avisos().some(a => /Começo resumido/.test(a))); const c = CA.uso.contexto(conv()); assert(c.resumida);
  await p.dizer('E agora?'); const u = p.pedidos.at(-1); assert(/Resumo curto\./.test(u.sistema)); assert.equal(u.mensagens.length, 5, 'duas trocas inteiras e a pergunta nova'); assert.equal(CA.conversas.caminho(conv()).length, 10); const d = CA.uso.contexto(conv()); assert(Math.abs(d.tokens - c.tokens) < 120, `${c.tokens} previsto, ${d.tokens} depois`);
  p.$$('.aviso-acao').find(b => b.textContent === 'Desfazer').click(); await p.dizer('Voltou?'); assert.equal(p.pedidos.at(-1).mensagens.length, 11); assert.deepEqual(p.erros, []);
});
teste('com o motor que espera, refazer também pergunta e segue', async () => {
  const p = await pagina({ remendo }), { CA } = p; const r = await p.dizer('Oi'); CA.uso.definirLimites({ dia: .001, perguntar: true }); const f = CA.motor.refazer(r.no.id); await p.espera(() => p.$('dialog[open]')); assert.equal(p.pedidos.length, 1); p.botao('Enviar mesmo assim').click(); await (await f).fim; assert.equal(p.pedidos.length, 2);
});
teste('simulador cobra a releitura da conversa', async () => {
  const { CA } = await pagina(); const [c, mil, pag] = CA.uso.simular('x1', 'bom'); assert.equal(c.entrada, 10 * 410 + 410 * 45); assert.equal(c.saida, 3500); perto(c.custo, (22550 + 3500 * 4) / 1e6); perto(mil.custo, c.custo * 100); perto(pag.custo, (600 + 40000) / 1e6); assert.equal(CA.uso.simular('x1', 'misterio')[0].custo, null); assert.equal(CA.uso.simular('x1', 'livre')[0].custo, 0);
});
teste('20 mil registros: somas, tela e CSV rápidos', async () => {
  const agora = Date.now(), regs = Array.from({ length: 20000 }, (_, i) => reg(agora - i * 3e5, { modelo: ['bom', 'misterio', 'livre'][i % 3], custo: i % 3 ? null : .001, conv: 'c' + i % 400 })); const p = await pagina(), { CA } = p, t = async fn => { const a = performance.now(); const r = await fn(); return [performance.now() - a, r]; };
  CA.db.todos = async () => regs.slice(); await CA.uso.registros({ atualizar: true }); const [ms, a] = await t(() => CA.uso.agregar(regs, CA.uso.intervalo('tudo', agora, regs.slice().sort((x, y) => x.quando - y.quando)))); assert.equal(a.n, 20000);
  const [tela] = await t(async () => { CA.uso.abrir('tudo'); await p.espera(() => p.$('.uso-barra')); }), [plan, s] = await t(() => CA.uso.csv(regs)), [sit] = await t(() => CA.uso.situacao()); assert.equal(s.split('\r\n').length, 20002);
  console.log(`      somar ${ms.toFixed(0)} ms, abrir a tela ${tela.toFixed(0)} ms, CSV ${plan.toFixed(0)} ms, conferir limite ${sit.toFixed(1)} ms`); assert(ms < 250 && tela < 1500 && plan < 800 && sit < 40); assert.equal(p.$$('.uso .lista-item').length, 6);
});

let ruins = 0; const so = process.argv[2];
for (const [nome, fn] of testes) { if (so && !nome.includes(so)) continue; try { await fn(); console.log('ok    ' + nome); } catch (e) { ruins++; console.log('FALHA ' + nome + '\n      ' + (e.stack || e).split('\n').slice(0, 6).join('\n      ')); } }
console.log(ruins ? `${ruins} com falha` : `todos os ${testes.length} passaram`); process.exit(ruins ? 1 : 0);
