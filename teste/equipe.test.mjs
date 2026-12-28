// Equipe: plano, execução em paralelo, revisão, falha, parar, pausar, limite de custo, recarregar. Rode: node teste/equipe.test.mjs
import assert from 'assert'; import { abrir } from './ambiente.mjs';
const testes = [], teste = (nome, fn) => testes.push([nome, fn]);

/* Provedor de mentira com preço, para testar custo e respostas em JSON. reg.fazer(ped) decide a resposta. */
function falso(CA, reg) {
  CA.provedores.familia('mentira', { modelos: async () => [], testar: async () => [], conversar: async ped => reg.fazer(ped) });
  const m = (id, extra) => ({ id, nome: id, tipo: 'chat', ctx: 100000, saidaMax: 8000, preco: { entrada: 1, saida: 10 }, recomendado: id === 'bom', ...extra });
  CA.provedores.registrar({ id: 'mentira', nome: 'Mentira', familia: 'mentira', base: 'https://x.local', prefixos: [], cors: 'ok', semChave: true, recursos: {}, modelosReserva: [m('bom'), m('ruim'), m('misterio', { preco: null })] });
}
const PLANO = JSON.stringify({ passos: [{ papel: 'Pesquisa', tarefa: 'Levantar dados' }, { papel: 'Textos', tarefa: 'Escrever', depende: [0] }, { papel: 'Visual', tarefa: 'Definir cores' }] });
async function pagina({ mentira, ls = {}, ...op } = {}) {
  const reg = { pedidos: [], vivos: 0, pico: 0, fazer: null };
  const p = await abrir({ semIniciar: true, ls: { 'murmelyn:p:tituloAutomatico': 'false', ...ls }, ...op }); p.CA.demo.ritmo = Infinity;
  const papelDe = q => (/^Papel: (.+)$/m.exec(q.sistema || '') || [])[1] || '', textoDe = q => q.mensagens.at(-1).partes.map(x => x.texto || '').join('\n');
  if (mentira) {
    const uso = (e, s) => ({ entrada: e, cache: 0, saida: s, raciocinio: 0 });
    reg.fazer = async q => {
      const t = q.params.tarefa, papel = papelDe(q); reg.pedidos.push({ t, papel, texto: textoDe(q), sistema: q.sistema, modelo: q.modelo, maxTokens: q.params.maxTokens, busca: q.params.busca }); reg.vivos++; reg.pico = Math.max(reg.pico, reg.vivos);
      try { const r = await mentira({ t, papel, q, vez: reg.pedidos.filter(x => x.t === t && x.papel === papel).length }); const s = typeof r === 'string' ? { texto: r } : r; if (!s.jaFoi && s.texto) q.aoEvento({ tipo: 'texto', delta: s.texto }); return { texto: s.texto, uso: s.uso || uso(1000, 1000), fim: s.fim || 'ok' }; } finally { reg.vivos--; }
    };
    falso(p.CA, reg); p.CA.prefs.set('modelo', { provId: 'mentira', modelo: 'bom' });
  } else p.CA.prefs.set('modelo', { provId: 'demo', modelo: p.CA.provedores.get('demo').modelosReserva.find(m => m.tipo !== 'imagem').id });
  p.CA.provedores.ligar(mentira ? 'mentira' : 'demo'); await p.CA.iniciar();
  const $ = s => p.d.querySelector(s), $$ = s => [...p.d.querySelectorAll(s)], botao = (t, base = p.d) => [...base.querySelectorAll('button')].find(b => b.textContent.trim() === t || b.getAttribute('aria-label') === t);
  return { ...p, reg, $, $$, botao, E: p.CA.equipe, M: p.CA.motor, C: p.CA.conversas };
}
const semErros = p => assert.deepEqual(p.erros, []);
const erro = (CA, codigo, msg = 'deu ruim') => new CA.ErroIA(codigo, msg);

teste('lerPlano aguenta JSON torto, contagem do um, nomes, círculos e lista em Markdown', async () => {
  const { E } = await pagina(), nomes = (l, p) => p.depende.map(d => l.find(x => x.id === d).papel).join();
  let l = E.lerPlano('Claro, aqui vai:\n```json\n{"passos":[{"papel":"A","tarefa":"um {x}"},{"papel":"B","tarefa":"dois","depende":[0]},]}\n```\nPronto.'); assert.equal(l.length, 2); assert.equal(nomes(l, l[1]), 'A');
  l = E.lerPlano('{"steps":[{"role":"A","task":"x"},{"role":"B","task":"y","depends_on":[1]},{"role":"C","task":"z","depends_on":[2,3]}]}'); assert.equal(nomes(l, l[1]), 'A'); assert.equal(nomes(l, l[2]), 'B', 'contagem do um corrigida');
  l = E.lerPlano('[{"papel":"A","tarefa":"x","depende":["B"]},{"papel":"B","tarefa":"y","depende":["a"]}]'); assert.equal(l[0].depende.length + l[1].depende.length, 1, 'círculo desfeito');
  l = E.lerPlano('1. **Pesquisa**: levantar os dados do bairro\n2. **Textos:** escrever a página toda'); assert.deepEqual(l.map(x => x.papel), ['Pesquisa', 'Textos']); assert.equal(E.lerPlano('não sei fazer'), null); assert.equal(E.lerPlano(JSON.stringify(Array.from({ length: 12 }, (_, i) => ({ papel: 'P' + i, tarefa: 't' })))).length, 8);
});

teste('demonstração: chip, envio, plano editável, trabalho, resposta e linha de resumo', async () => {
  const p = await pagina(), { CA, $, $$, E, C, M } = p, chip = CA.compositor.chips.get('equipe'); assert(chip); chip.alternar(); assert(E.ligada());
  CA.compositor.definirTexto('Crie o site de uma padaria'); await CA.compositor.enviar(); await p.espera(() => $('.eqp-plano'));
  const conv = C.atual(), no = conv.nos[conv.folha], eq = no.extra.equipe; assert.equal(eq.etapa, 'plano'); assert.equal(no.estado, 'parado'); assert(!M.gerando(conv.id)); assert(!E.ligada(), 'o chip vale para um pedido só'); assert.equal(CA.compositor.texto(), '');
  assert.equal($$('.eqp-item').length, 4); assert.match($('.eqp-valor').textContent, /chamadas.*tokens/); assert.match($('.eqp-pe .eqp-dica').textContent, /gasta mais/); assert.equal(conv.titulo, 'Crie o site de uma padaria');
  // editar: papel, ordem pelo teclado, tirar e desfazer, adicionar
  const papel = $('.eqp-in--papel'); papel.value = 'Investigação'; papel.dispatchEvent(new p.w.Event('input', { bubbles: true })); assert.equal(eq.passos[0].papel, 'Investigação');
  $$('.eqp-pega')[0].dispatchEvent(new p.w.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })); assert.equal(eq.passos[1].papel, 'Investigação'); assert.equal($$('.eqp-in--papel')[1].value, 'Investigação');
  p.botao('Adicionar especialista').click(); assert.equal(eq.passos.length, 5); const nova = $$('.eqp-item')[4]; for (const [s, v] of [['.eqp-in--papel', 'Preços'], ['.eqp-in--tarefa', 'Dizer os preços']]) { const c = nova.querySelector(s); c.value = v; c.dispatchEvent(new p.w.Event('input', { bubbles: true })); }
  eq.rodadas = 1; p.botao('Começar').click(); assert(M.gerando(conv.id)); assert.equal(await M.enviar({ texto: 'outra' }), false, 'a conversa fica ocupada');
  await p.espera(() => no.estado === 'ok'); await p.espera(() => $('.eqp-topo-bt')?.getAttribute('aria-expanded') === 'false');
  assert.equal(eq.etapa, 'pronto'); assert(eq.passos.every(x => x.estado === 'pronto' && x.texto)); assert(C.textoDe(no).length > 100); assert.match($('.eqp-frase').textContent, /^5 agentes, \d+ s$/); assert.equal(eq.gasto.chamadas, 1 + 5 + 1 + 1); assert(no.uso.saida > 0);
  $('.eqp-topo-bt').click(); assert.equal($$('.eqp-linha').length, 5 + 3); assert($('.eqp-fio')); $('.eqp-linha[data-tipo=passo] button').click(); assert($('.eqp-texto').textContent.length > 20); assert($('.eqp-tarefa').textContent);
  assert($('.msg--ia [data-acao=copiar]')); semErros(p);
});

teste('paralelo, dependência recebe o resultado, revisor manda refazer, redator recebe tudo', async () => {
  const p = await pagina({ mentira: async ({ t, papel, vez }) => { if (t !== 'plano') await new Promise(r => setTimeout(r, 20)); if (t === 'plano') return PLANO; if (t === 'juntar') return 'Resposta pronta.'; if (papel === 'Revisão crítica') return vez === 1 ? '{"observacoes":"Quase lá.","ajustes":[{"passo":2,"pedido":"Troque o azul"}]}' : '{"observacoes":"Bom.","ajustes":[]}'; return `Texto de ${papel}, versão ${vez}.`; } }), { E, reg, C } = p;
  const r = await E.iniciar({ texto: 'Site da padaria', agentes: 3, rodadas: 2, direto: true }); await r.fim; const eq = r.no.extra.equipe; assert.equal(r.no.estado, 'ok'); assert.equal(C.textoDe(r.no), 'Resposta pronta.');
  const de = x => reg.pedidos.filter(q => q.papel === x); assert.equal(reg.pico, 2, 'quem não depende de ninguém anda junto'); assert.match(de('Textos')[0].texto, /Resultado de Pesquisa:\nTexto de Pesquisa, versão 1\./); assert.equal(de('Pesquisa').length, 1);
  assert.equal(de('Visual').length, 2); assert.match(de('Visual')[1].texto, /Troque o azul/); assert.match(de('Visual')[1].texto, /versão anterior:\nTexto de Visual, versão 1/); assert.equal(de('Revisão crítica').length, 2); assert.equal(eq.passos[2].texto, 'Texto de Visual, versão 2.');
  const f = reg.pedidos.find(q => q.t === 'juntar').texto; assert.match(f, /Texto de Pesquisa/); assert.match(f, /versão 2/); assert.match(f, /Observações do revisor:\nBom\./); assert.equal(eq.gasto.chamadas, 8); assert(Math.abs(eq.gasto.custo - 8 * .011) < 1e-9); assert.match(E.resumo(eq), /^3 agentes, \d+ s, US\$\s0,09$/);
  assert.equal((await p.CA.db.todos('uso')).filter(u => u.tipo === 'equipe').length, 8); semErros(p);
});

teste('falha: tenta uma vez de novo, avisa o redator; modelo do especialista ruim cai no principal; tudo falhando vira erro', async () => {
  let p; p = await pagina({ mentira: async ({ t, papel, q }) => { if (t === 'plano') return PLANO; if (t === 'juntar') return 'ok'; if (q.modelo === 'ruim') throw erro(p.CA, 'modelo', 'não existe'); if (papel === 'Visual') throw erro(p.CA, 'filtro', 'bloqueado'); return 'feito ' + papel; } });
  const { E, reg, $ } = p; let r = await E.iniciar({ texto: 'Objetivo', agentes: 3, rodadas: 0 }); await r.fim; const eq = r.no.extra.equipe; eq.passos[0].modelo = { provId: 'mentira', modelo: 'ruim' }; r = E.comecar(r.no.id); await r.fim;
  assert.equal(r.no.estado, 'ok'); assert.equal(reg.pedidos.filter(q => q.papel === 'Visual').length, 2); assert.deepEqual(reg.pedidos.filter(q => q.papel === 'Pesquisa').map(q => q.modelo), ['ruim', 'bom']); assert.equal(eq.passos[0].estado, 'pronto');
  assert.equal(eq.passos[2].estado, 'falhou'); assert.deepEqual([...eq.faltou], ['Visual']); assert.match(reg.pedidos.at(-1).texto, /Faltou a parte de Visual/); assert.match(E.resumo(eq), /faltou 1 parte$/);
  p = await pagina({ mentira: async ({ t }) => { if (t === 'plano') return PLANO; throw erro(p.CA, 'saldo', 'Sem crédito na conta.'); } }); r = await p.E.iniciar({ texto: 'x', direto: true }); await r.fim; assert.equal(r.no.estado, 'erro'); assert.equal(r.no.erro.codigo, 'saldo'); assert(!p.reg.pedidos.some(q => q.t === 'juntar')); assert.equal(p.reg.pedidos.length, 4, 'sem crédito não adianta repetir');
  // "Tentar de novo" retoma a equipe em vez de trocar por uma resposta comum
  p.reg.fazer = async q => { const t = q.params.tarefa === 'juntar' ? 'agora foi' : 'parte'; q.aoEvento({ tipo: 'texto', delta: t }); return { texto: t, uso: { entrada: 1, saida: 1 }, fim: 'ok' }; }; r = await p.M.refazer(r.no.id); await r.fim; assert.equal(r.no.estado, 'ok'); assert.equal(p.C.textoDe(r.no), 'agora foi'); assert.equal(Object.keys(r.conv.nos).length, 2); semErros(p);
  assert.equal(E.lerPlano(''), null);
});

teste('coordenador fora do formato usa o plano padrão e conta isso', async () => {
  const p = await pagina({ mentira: async ({ t }) => t === 'plano' ? 'Vou pensar no assunto.' : 'x' }), r = await p.E.iniciar({ texto: 'Ajuda', time: 'estudo' }); await r.fim; const eq = r.no.extra.equipe;
  assert.deepEqual(eq.passos.map(x => x.papel), ['Professor', 'Exemplos', 'Exercícios', 'Dúvidas comuns']); assert.equal(eq.passos[2].depende[0], eq.passos[0].id); await p.espera(() => p.$('.eqp-pe .eqp-dica')); assert.match(p.$('.eqp-pe .eqp-dica').textContent, /plano padrão/); semErros(p);
});

teste('parar, pausar, dispensar um, instruir um, juntar agora', async () => {
  const solta = new Map(); const segura = ({ q, papel, t }) => t === 'plano' ? PLANO : t === 'juntar' ? 'fim' : new Promise(ok => { q.aoEvento({ tipo: 'texto', delta: `Começo de ${papel}. ` }); solta.set(papel, () => ok({ texto: `Começo de ${papel}. Final.`, jaFoi: true })); });
  const p = await pagina({ mentira: segura }), { E, M, C, reg, $ } = p; let r = await E.iniciar({ texto: 'Coisa', agentes: 3, rodadas: 0, direto: true }); const no = r.no, eq = no.extra.equipe;
  await p.espera(() => solta.has('Pesquisa') && solta.has('Visual')); await p.espera(() => /Começo de Pesquisa/.test($('.eqp')?.textContent || '')); assert.match($('.eqp').textContent, /Espera Pesquisa/); assert($('.eqp-fio--vivo')); assert(M.emAndamento().some(x => x.no === no));
  M.parar(r.conv.id); await r.fim; assert.equal(no.estado, 'parado'); assert.equal(eq.etapa, 'parado'); assert(!M.gerando(r.conv.id)); assert.equal(eq.passos[0].texto, 'Começo de Pesquisa. '); assert(eq.gasto.chamadas === 3, 'o que foi cortado entra na conta'); await p.espera(() => /Você parou a equipe/.test($('.eqp-fim')?.textContent || ''));
  // retomar: recomeça só quem não entregou; pausa segura quem ainda não começou
  solta.clear(); p.botao('Continuar', $('.eqp-fim')).click(); assert(E.rodando(no.id)); await p.espera(() => solta.size === 2); E.pausar(no.id, true); solta.get('Pesquisa')(); await p.espera(() => eq.passos[0].estado === 'pronto'); await p.espera(50); assert(!solta.has('Textos')); await p.espera(() => /em pausa/.test($('.eqp-frase').textContent)); E.pausar(no.id, false); await p.espera(() => solta.has('Textos'));
  // instrução: recomeça a parte com o pedido junto
  solta.delete('Visual'); E.refazerPasso(no.id, eq.passos[2].id, 'Use verde'); await p.espera(() => solta.has('Visual')); assert.match(reg.pedidos.at(-1).texto, /- Use verde/);
  assert(E.dispensar(no.id, eq.passos[2].id)); await p.espera(() => eq.passos[2].dispensado && eq.passos[2].estado === 'parado'); assert(E.juntarAgora(no.id)); await p.espera(() => no.estado === 'ok'); assert.equal(C.textoDe(no), 'fim'); assert.match(reg.pedidos.at(-1).texto, /Visual \(incompleta/);
  // depois de pronta, refazer uma parte cria outra versão e guarda a antiga
  solta.clear(); r = E.refazerPasso(no.id, eq.passos[2].id, 'Agora azul'); await p.espera(() => solta.has('Visual')); assert.equal(solta.size, 1); solta.get('Visual')(); await r.fim; assert.notEqual(r.no.id, no.id); assert.equal(C.irmaos(r.conv, r.no.id).ids.length, 2); assert.equal(C.textoDe(no), 'fim'); assert.equal(eq.passos[2].instrucoes.length, 1);
  C.apagar(r.conv.id); semErros(p);
});

teste('refazer alguém enquanto a resposta final sai: ela espera e recomeça', async () => {
  let vezes = 0, seguro; const p = await pagina({ mentira: ({ t, q, papel, vez }) => { if (t === 'plano') return PLANO; if (t !== 'juntar') return `${papel} ${vez}.`; if (++vezes === 1) return new Promise(() => { q.aoEvento({ tipo: 'texto', delta: 'Velha ' }); seguro = true; }); return 'Nova'; } });
  const r = await p.E.iniciar({ texto: 'Coisa', rodadas: 0, direto: true }), eq = r.no.extra.equipe; await p.espera(() => seguro); p.E.refazerPasso(r.no.id, eq.passos[1].id); await r.fim; assert.equal(p.C.textoDe(r.no), 'Nova'); assert.equal(eq.passos[1].texto, 'Textos 2.'); await p.espera(() => !p.$('.chegando')); assert(!/Velha/.test(p.$('.msg--ia').textContent)); semErros(p);
});

teste('limite de custo: não passa, guarda o que ficou pronto e continua depois de aumentar', async () => {
  const p = await pagina({ mentira: async ({ t }) => t === 'plano' ? PLANO : { texto: 'parte '.repeat(20), uso: { entrada: 1000, cache: 0, saida: 1500, raciocinio: 0 } } }), { E, reg } = p;
  // plano 0,011; cada parte 0,016. Com 0,04 cabem o plano e duas partes, a terceira ou a final não
  let r = await E.iniciar({ texto: 'Coisa', agentes: 3, rodadas: 0, direto: true, limite: { custo: .04 } }); await r.fim; const eq = r.no.extra.equipe;
  assert.equal(r.no.estado, 'parado'); assert.equal(eq.motivo, 'limite'); assert(eq.gasto.custo <= .04 + .016, 'gasto ' + eq.gasto.custo); assert(!reg.pedidos.some(q => q.t === 'juntar')); assert(reg.pedidos.every(q => q.maxTokens > 0 && q.maxTokens < 4000), 'cada chamada leva um teto'); await p.espera(() => /limite de US\$\s0,04/.test(p.$('.eqp-fim')?.textContent || '')); assert(p.botao('Aumentar o limite'));
  const feitos = eq.passos.filter(x => x.estado === 'pronto').length; assert(feitos >= 1); const n = reg.pedidos.length; r = E.retomar(r.no.id, { limite: { custo: 1 } }); await r.fim; assert.equal(r.no.estado, 'ok'); assert.equal(reg.pedidos.length - n, 3 - feitos + 1, 'o que estava pronto não foi refeito'); semErros(p);
  // no meio do texto: o que já saiu passa do limite, corta na hora
  const q = await pagina({ mentira: ({ t, q }) => t === 'plano' ? { texto: PLANO, uso: { entrada: 100, saida: 100 } } : new Promise(() => { q.aoEvento({ tipo: 'texto', delta: 'a'.repeat(3.6 * 9000) }); }) }); r = await q.E.iniciar({ texto: 'Coisa', rodadas: 0, direto: true, limite: { custo: .08 } }); await r.fim; assert.equal(r.no.extra.equipe.motivo, 'limite'); semErros(q);
  // sem preço: o limite conta tokens
  const s = await pagina({ mentira: async ({ t }) => t === 'plano' ? PLANO : 'x' }); r = await s.E.iniciar({ texto: 'Coisa', rodadas: 0, direto: true, modelo: { provId: 'mentira', modelo: 'misterio' }, limite: { custo: .01, tokens: 5000 } }); await r.fim; assert.equal(r.no.extra.equipe.motivo, 'limite'); assert(r.no.extra.equipe.gasto.semPreco); const e = s.E.estimar(r.no.extra.equipe, r.conv); assert.equal(e.custo, null); semErros(s);
});

teste('recarregar: pronta volta igual; interrompida no meio volta parada e continua', async () => {
  let p = await pagina(), db; const banco = {}; let r = await p.E.iniciar({ texto: 'Plano de estudo para história', direto: true, rodadas: 1 }); await r.fim; await p.C.descarregar();
  const lerTudo = async () => { for (const l of p.CA.db.lojas) banco[l] = await p.CA.db.todos(l); }, repor = async q => { for (const l of q.CA.db.lojas) for (const x of banco[l] || []) await q.CA.db.por(l, x); };
  await lerTudo(); const id = r.conv.id, noId = r.no.id, linha = p.E.resumo(r.no.extra.equipe);
  // segunda página com o mesmo banco
  const outra = async () => { const q = await abrir({ semIniciar: true }); q.CA.demo.ritmo = Infinity; q.CA.prefs.set('modelo', p.CA.prefs.get('modelo')); await repor(q); q.CA.provedores.ligar('demo'); await q.CA.iniciar(); await q.CA.conversas.carregar(); await q.CA.conversas.abrir(id); return q; };
  let q = await outra(), $ = s => q.d.querySelector(s); await q.espera(() => $('.eqp-frase')); assert.equal($('.eqp-frase').textContent, linha); assert.equal($('.eqp-lista').hidden, true); $('.eqp-topo-bt').click(); assert.equal(q.d.querySelectorAll('.eqp-linha[data-estado=pronto]').length, r.no.extra.equipe.passos.length + 3); assert.deepEqual(q.erros, []);
  // caiu no meio: alguém pronto, alguém trabalhando
  const c = banco.conversas.find(x => x.id === id), no = c.nos[noId], eq = no.extra.equipe; no.estado = 'gerando'; no.partes = []; eq.etapa = 'trabalhando'; eq.passos[1].estado = 'trabalhando'; eq.passos[1].texto = 'metade'; eq.passos[2].estado = 'esperando'; eq.passos[2].texto = '';
  q = await outra(); $ = s => q.d.querySelector(s); await q.espera(() => $('.eqp-fim') && !$('.eqp-fim').hidden); assert.match($('.eqp-fim').textContent, /A página fechou/); const n2 = q.CA.conversas.get(id).nos[noId]; assert.equal(n2.extra.equipe.etapa, 'parado'); const antes = n2.extra.equipe.passos[0].texto; r = await q.CA.motor.continuar(noId); await r.fim; assert.equal(n2.estado, 'ok'); assert.equal(n2.extra.equipe.passos[0].texto, antes); assert(n2.extra.equipe.passos.every(x => x.estado === 'pronto')); assert.deepEqual(q.erros, []);
});

teste('tela própria, equipes guardadas, comando e menu', async () => {
  const p = await pagina(), { CA, E, $, $$ } = p; assert(CA.comandos.get('equipe')); assert(CA.ferramentasCompositor.get('equipe')); CA.compositor.definirTexto('Planejar a festa'); CA.comandos.get('equipe').fazer(); assert.equal(CA.casca.vistaAtual(), 'equipe'); assert.equal($('.eqp-esq textarea').value, 'Planejar a festa'); assert.equal($$('.eqp-times .opcao').length, 7);
  const t = E.guardarTime({ nome: 'Festa', passos: [{ id: 'a', papel: 'Comida', tarefa: 'Lista' }, { id: 'b', papel: 'Som', tarefa: 'Músicas', depende: ['a'] }] }); assert.deepEqual([...t.passos[1].depende], [0]); CA.casca.mostrarVista('equipe', { texto: 'Planejar a festa', time: t.id }); assert.equal($$('.eqp-times .opcao').length, 8); assert.match($('.eqp-times').textContent, /Comida, Som/); assert.match($('.eqp-dir .eqp-valor').textContent, /Estimativa/);
  p.botao('Montar equipe').click(); await p.espera(() => $('.eqp-plano')); assert.equal(CA.casca.vistaAtual(), null); assert.equal(CA.compositor.texto(), ''); const volta = E.tirarTime(t.id); assert.equal(E.times().length, 6); volta(); assert.equal(E.times().length, 7);
  // responder sem equipe volta ao caminho comum
  $('.eqp-pe .btn-ic').click(); await p.espera(() => $('.menu')); [...$$('.menu-item')].find(x => /Responder sem equipe/.test(x.textContent)).click(); const no = CA.conversas.atual().nos[CA.conversas.atual().folha]; await p.espera(() => CA.conversas.atual().nos[CA.conversas.atual().folha].estado === 'ok'); assert(!no.extra.equipe); assert(!$('.eqp')); semErros(p);
});

teste('sem modelo conectado avisa e devolve o texto; troca de conversa não derruba a equipe', async () => {
  let p = await pagina({ mentira: async ({ t }) => { await new Promise(r => setTimeout(r, 25)); return t === 'plano' ? PLANO : 'x'; } }); const r = await p.E.iniciar({ texto: 'Coisa', direto: true, rodadas: 0 }); p.C.nova(); await r.fim; assert.equal(r.no.estado, 'ok'); await p.C.abrir(r.conv.id); await p.espera(() => p.$('.eqp-frase')); assert.match(p.$('.eqp-frase').textContent, /^3 agentes/); semErros(p);
  p = await pagina(); p.M.modeloDe = () => ({ provId: 'x', modelo: 'y', conectado: false }); assert.equal(await p.E.iniciar({ texto: 'a' }), false); assert.equal(p.C.atual().raizes.length, 0); assert.match(p.$('#avisos').textContent, /conectado/);
});

let falhas = 0; const so = process.argv[2];
for (const [nome, fn] of testes) { if (so && !nome.includes(so)) continue; try { await fn(); console.log('ok   ' + nome); } catch (e) { falhas++; console.log('ERRO ' + nome + '\n' + (e.stack || e)); } }
console.log(falhas ? falhas + ' com erro' : 'equipe ok'); process.exit(falhas ? 1 : 0);
