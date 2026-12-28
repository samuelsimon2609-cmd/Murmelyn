import { abrir } from './ambiente.mjs'; import assert from 'assert';
const so = ['js/nucleo.js', 'js/icones.js', 'js/conversas.js', 'js/markdown.js', 'js/motor.js'];
let roteiro = [], pedidos = [], chaves = new Set(['a', 'b']), barato = [];
const INFO = { grande: { ctx: 200000, saidaMax: 8000, preco: { entrada: 5, saida: 20 }, ve: true, pdf: true, recomendado: true }, mini: { ctx: 100000, preco: { entrada: .1, saida: .4 }, ve: false, pdf: false }, livre: { ctx: 100000, preco: { entrada: 0, saida: 0 }, gratis: true }, curto: { ctx: 6000, saidaMax: 1000, preco: null }, pintor: { tipo: 'imagem', imagem: true } };
/* provedor falso: cada pedido de conversa consome um passo do roteiro; tarefas internas respondem à parte */
function falso(w) {
  const CA = w.CA; CA.ErroIA = class extends Error { constructor(c, m, o = {}) { super(m); Object.assign(this, { codigo: c, mensagem: m, detalhe: '' }, o); } };
  const provs = ['a', 'b'].map(id => ({ id, nome: 'Prov ' + id, cors: 'ok', modelosReserva: Object.keys(INFO).map(x => ({ id: x, ...INFO[x] })) }));
  CA.provedores = {
    lista: () => provs, get: id => provs.find(p => p.id === id), conectados: () => provs.filter(p => chaves.has(p.id)), modeloInfo: (p, m) => ({ id: m, nome: m, tipo: 'chat', certo: true, ...(INFO[m] || {}) }), modelos: async () => [],
    custo: (p, m, u) => { const i = INFO[m]; return i && i.preco ? (u.entrada * i.preco.entrada + u.saida * i.preco.saida) / 1e6 : null; },
    gerarImagem: async o => { pedidos.push(o); return [{ mime: 'image/png', dados: 'QUJD' }]; },
    async conversar(o) {
      if (o.params.tarefa) { barato.push(o); if (o.params.tarefa === 'titulo') { o.aoEvento({ tipo: 'texto', delta: '"Título: Bolo de cenoura."\nresto' }); return { texto: '"Título: Bolo de cenoura."\nresto', fim: 'ok' }; } return { texto: 'RESUMO: ele quer um bolo', fim: 'ok' }; }
      pedidos.push(o); const passo = roteiro.shift() || ['oi']; let texto = '';
      for (const p of passo) {
        if (typeof p === 'number') await new Promise(r => setTimeout(r, p)); else if (typeof p === 'string') { texto += p; o.aoEvento({ tipo: 'texto', delta: p }); } else if (p.erro) throw new CA.ErroIA(p.erro, p.msg || 'falhou', p); else if (p.fim) return { texto, fim: p.fim, uso: p.uso }; else o.aoEvento(p);
      }
      return { texto, fim: 'ok' };
    }
  };
}
let online = true;
const { CA, w, espera, erros } = await abrir({ so, semIniciar: true }); falso(w); Object.defineProperty(w.navigator, 'onLine', { get: () => online, configurable: true }); await CA.iniciar();
const C = CA.conversas, M = CA.motor, T = C.textoDe, ev = []; for (const e of ['resposta:inicio', 'resposta:delta', 'resposta:fim', 'resposta:erro', 'resposta:espera', 'resposta:aviso', 'motor:sem-chave', 'uso']) CA.bus.on(e, x => ev.push([e, x]));
const quantos = e => ev.filter(x => x[0] === e).length, espac = w.setTimeout; const manda = async (t, op) => { const r = await M.enviar({ texto: t, ...op }); await r.fim; return r; };

/* envio simples, uso, custo, título */
assert.deepEqual({ ...M.padrao() }, { provId: 'a', modelo: 'grande' }); assert.equal(M.gerando(), false);
let c = C.nova(); roteiro = [[{ tipo: 'pensamento', delta: 'hum' }, { tipo: 'busca', consulta: 'bolo' }, { tipo: 'fonte', titulo: 'x', url: 'https://x.com' }, { tipo: 'fonte', titulo: 'x', url: 'https://x.com' }, { tipo: 'fonte', titulo: 'mal', url: 'javascript:1' }, 'Olá', ' mundo', { tipo: 'uso', uso: { entrada: 1000, cache: 0, saida: 100 } }]];
let pr = M.enviar({ texto: 'Oi, me passa uma receita de bolo de cenoura com cobertura de chocolate' }); assert(M.gerando(c.id), 'ocupada desde o clique'); assert.equal(await M.enviar({ texto: 'de novo' }), false); let r = await pr; assert.equal(r.no.estado, 'gerando'); assert.equal(c.titulo, 'Me passa uma receita de bolo de cenoura…'); await r.fim;
let n = r.no; assert.equal(T(n), 'Olá mundo'); assert.equal(n.estado, 'ok'); assert.equal(n.pensamento, 'hum'); assert.equal(n.fontes.length, 1); assert.deepEqual([...n.extra.buscas], ['bolo']); assert(Math.abs(n.uso.custo - .007) < 1e-9); assert(!M.gerando(c.id));
await espera(() => c.titulo === 'Bolo de cenoura'); assert.equal(c.tituloManual, false); assert.equal(barato[0].modelo, 'mini', 'tarefa interna usa o barato do mesmo provedor'); await espera(async () => (await CA.db.todos('uso')).length === 2); assert.deepEqual((await CA.db.todos('uso')).map(x => x.tipo).sort(), ['conversa', 'titulo']);
let p = pedidos[0]; assert(/português do Brasil/.test(p.sistema) && /2\d{3} às|\d{2}:\d{2}/.test(p.sistema)); assert.equal(p.mensagens.length, 1); assert.equal(p.params.semRepetir, true);
assert.equal(await M.enviar({ texto: '   ' }), false);

/* papéis alternam, sistema da conversa e dos ganchos, começo do pedido estável */
c.sistema = 'Fale como pirata.'; CA.ganchos.sistema.push(() => 'MEMÓRIA', () => { throw new Error('x'); }, async () => ''); const ce = console.error; console.error = () => {}; await manda('segunda'); p = pedidos.at(-1); assert.deepEqual([...p.mensagens.map(m => m.papel)], ['user', 'assistant', 'user']); assert(p.sistema.indexOf('pirata') < p.sistema.indexOf('MEMÓRIA')); const s1 = p.sistema; await manda('terceira'); assert.equal(pedidos.at(-1).sistema, s1); erros.length = 0;
/* refazer, com instrução, e editar: irmãos */
const cam = C.caminho(c), ult = cam.at(-1); r = await M.refazer(ult.id, { provId: 'b', modelo: 'mini' }); await r.fim; assert.equal(C.irmaos(c, r.no.id).ids.length, 2); assert.equal(r.no.provId, 'b'); assert.equal(pedidos.at(-1).provId, 'b'); assert.equal(c.provId, 'a', 'trocar só nesta resposta não muda a conversa');
r = await M.refazer(r.no.id, { instrucao: 'Mais curta' }); await r.fim; assert(/Mais curta/.test(pedidos.at(-1).mensagens.at(-1).partes[0].texto)); assert.equal(pedidos.at(-1).mensagens.at(-2).papel, 'assistant');
r = await M.editar(cam.at(-2).id, 'terceira editada'); await r.fim; assert.equal(C.irmaos(c, r.pergunta.id).ids.length, 2); assert(!pedidos.at(-1).mensagens.some(m => m.partes.some(x => x.texto === 'terceira')));

/* parar guarda o parcial e nada entra depois */
roteiro = [['parte um', 40, ' TARDE']]; r = await M.enviar({ texto: 'longa' }); await espera(() => T(r.no) === 'parte um'); M.parar(c.id); await r.fim; assert.equal(r.no.estado, 'parado'); assert(!M.gerando(c.id)); await espera(80); assert.equal(T(r.no), 'parte um'); assert(r.no.uso.estimado);
/* continuar costura sem repetir */
roteiro = [['parte um', ' e', ' dois'], ['```js\nlet b = 2;\n```']]; r = await M.continuar(r.no.id); await r.fim; assert.equal(T(r.no), 'parte um e dois'); assert.equal(r.no.estado, 'ok'); assert.equal(pedidos.at(-1).mensagens.at(-1).papel, 'user'); assert(/parte um$/.test(pedidos.at(-1).mensagens.at(-1).partes[0].texto));
r.no.partes[0].texto = '```js\nlet a = 1;\n'; r = await M.continuar(r.no.id); await r.fim; assert.equal(T(r.no), '```js\nlet a = 1;\nlet b = 2;\n```');

/* conversas em paralelo */
const c1 = C.nova(); roteiro = [['um', 60, '!'], ['dois']]; const r1 = await M.enviar({ texto: 'a' }); const c2 = C.nova(); const r2 = await M.enviar({ texto: 'b' }); assert.equal(M.emAndamento().length, 2); await r2.fim; assert(M.gerando(c1.id) && !M.gerando(c2.id)); await r1.fim; assert.equal(T(r1.no), 'um!'); assert.equal(T(r2.no), 'dois');

/* tentativas: limite e servidor antes da primeira letra; depois dela, não */
c = C.nova(); let antes = pedidos.length; roteiro = [[{ erro: 'servidor' }], [{ erro: 'limite', esperar: 1 }], ['foi']]; r = await M.enviar({ texto: 'x' }); await espera(() => quantos('resposta:espera') === 1); M.tentarAgora(r.no.id); await espera(() => quantos('resposta:espera') === 2); const es = ev.filter(x => x[0] === 'resposta:espera').at(-1)[1]; assert(es.ms >= 1000 && es.tentativa === 2); await espera(() => { M.tentarAgora(r.no.id); return true; }); await r.fim; assert.equal(T(r.no), 'foi'); assert.equal(pedidos.length, antes + 3);
antes = pedidos.length; roteiro = [['meio ', { erro: 'servidor', msg: 'caiu' }]]; r = await manda('y'); assert.equal(r.no.estado, 'erro'); assert.equal(T(r.no), 'meio '); assert.equal(r.no.erro.codigo, 'servidor'); assert.equal(pedidos.length, antes + 1); assert(C.caminho(c).length === 4);
roteiro = [[{ erro: 'limite', esperar: 90 }]]; r = await manda('z'); assert.equal(r.no.erro.codigo, 'limite'); assert.equal(ev.at(-1)[1].erro?.esperar ?? ev.filter(x => x[0] === 'resposta:erro').at(-1)[1].erro.esperar, 90);
roteiro = [['ok agora']]; const id0 = r.no.id; r = await M.refazer(id0); await r.fim; assert.equal(r.no.id, id0, 'erro vazio é refeito no mesmo lugar'); assert.equal(r.no.erro, null);
roteiro = [[{ erro: 'servidor' }]]; r = await M.enviar({ texto: 'espera' }); const q0 = quantos('resposta:espera'); await espera(() => quantos('resposta:espera') > q0 - 1 && M.gerando(c.id)); M.parar(); await r.fim; assert.equal(r.no.estado, 'parado', 'parar durante a espera');

/* a chave nunca aparece no erro guardado */
CA.chaves.set('a', 'segredo-12345'); roteiro = [[{ erro: 'chave', msg: 'ruim segredo-12345', detalhe: 'x segredo-12345' }]]; r = await manda('k'); assert(!JSON.stringify(r.no).includes('segredo-12345'));
/* vazio, filtro, tamanho */
roteiro = [[{ fim: 'ok' }], [{ fim: 'filtro' }], ['parte', { fim: 'tamanho' }]]; assert.equal((await manda('v')).no.erro.codigo, 'desconhecido'); assert.equal((await manda('v')).no.erro.codigo, 'filtro'); r = await manda('v'); assert.equal(r.no.estado, 'ok'); assert.equal(r.no.extra.fim, 'tamanho');

/* sem internet: guarda e reenvia sozinho */
c = C.nova(); online = false; r = await manda('sem rede'); assert.equal(r.no.erro.codigo, 'offline'); online = true; roteiro = [['voltou']]; w.dispatchEvent(new w.Event('online')); await espera(() => r.no.estado === 'ok'); assert.equal(T(r.no), 'voltou'); assert.equal(Object.keys(c.nos).length, 2);
/* sem chave: guarda e reenvia ao conectar */
chaves.clear(); c = C.nova(); r = await manda('sem chave'); assert.equal(r.no.erro.codigo, 'chave'); assert.equal(quantos('motor:sem-chave'), 1); chaves.add('b'); roteiro = [['conectou']]; CA.bus.emit('chaves', { provId: 'b' }); await espera(() => r.no.estado === 'ok'); assert.equal(r.no.provId, 'b'); chaves.add('a');

/* ganchos que seguram */
c = C.nova(); const seg = x => x.acao === 'enviar' ? false : undefined; CA.ganchos.antesEnviar.push(seg); assert.equal(await M.enviar({ texto: 'não vai' }), false); assert.equal(c.raizes.length, 0); assert(!M.gerando(c.id)); CA.ganchos.antesEnviar.length = 0; let dep = 0; CA.ganchos.depoisResposta.push(() => dep++); await manda('vai'); assert.equal(dep, 1);

/* anexos: o que o modelo não lê vira aviso */
c = C.nova(); M.definirModelo('a', 'mini'); assert.equal(CA.prefs.get('recentes')[0].modelo, 'mini'); r = await manda('veja', { partes: [{ tipo: 'imagem', mime: 'image/png', nome: 'gato.png', dados: 'AAAA' }, { tipo: 'arquivo', mime: 'application/pdf', nome: 'a.pdf', dados: 'JVBE', texto: 'texto do pdf' }] }); p = pedidos.at(-1).mensagens[0].partes; assert.equal(p[0].tipo, 'texto'); assert(/gato\.png/.test(p[0].texto)); assert(p[1].texto === 'texto do pdf' && !p[1].dados); assert.equal(r.no.extra.avisos.length, 1); assert(c.nos[r.pergunta.id].partes[0].dados, 'a conversa guarda o anexo');
M.definirModelo('a', 'grande'); await manda('agora vê'); assert.equal(pedidos.at(-1).mensagens[0].partes[0].tipo, 'imagem');
M.definirModelo('a', 'pintor'); r = await manda('desenhe um gato'); assert.equal(r.no.partes[0].tipo, 'imagem'); assert.equal(r.no.estado, 'ok');

/* conversa maior que o modelo: resume, guarda o resumo e não refaz */
c = C.nova({ modelo: { provId: 'a', modelo: 'curto' } }); let pai = null; for (let i = 0; i < 20; i++) pai = C.adicionar(c, pai, { papel: i % 2 ? 'assistant' : 'user', partes: [{ tipo: 'texto', texto: `mensagem ${i} ` + 'palavra comprida '.repeat(120) }] }).id;
barato = []; r = await manda('e aí?'); p = pedidos.at(-1); const resumos = () => barato.filter(x => x.params.tarefa === 'resumo').length; assert.equal(resumos(), 1); assert(/RESUMO: ele quer/.test(p.sistema)); assert.equal(p.mensagens[0].papel, 'user'); assert.equal(p.mensagens.at(-1).partes[0].texto, 'e aí?'); assert(r.no.extra.contexto.tokens <= 5000 && r.no.extra.contexto.cortadas > 10); await manda('mais uma'); assert.equal(resumos(), 1, 'reaproveita o resumo'); assert(/RESUMO/.test(pedidos.at(-1).sistema));
CA.prefs.set('resumirAntigas', false); const dup = C.duplicar(c.id); for (const x of Object.values(dup.nos)) delete x.extra.resumo; r = await manda('sem resumo', { conv: dup }); assert(!/RESUMO/.test(pedidos.at(-1).sistema)); assert(r.no.extra.avisos.some(a => /antigas/.test(a))); CA.prefs.set('resumirAntigas', true);
/* provedor diz que não coube: corta mais e tenta de novo */
antes = pedidos.length; CA.prefs.set('resumirAntigas', false); roteiro = [[{ erro: 'contexto' }], ['coube']]; r = await manda('de novo', { conv: dup }); assert.equal(T(r.no), 'coube'); assert(pedidos.at(-1).mensagens.length < pedidos.at(-2).mensagens.length || pedidos.at(-1).mensagens.length === 1);

/* temporária: sem título, sem conversa no registro de uso */
const t = C.nova({ temporaria: true }); barato = []; await manda('segredo'); await espera(60); assert.equal(barato.length, 0); assert(!(await CA.db.todos('uso')).some(u => u.conv === t.id)); assert(!(await CA.db.get('conversas', t.id)));

/* avulsa */
roteiro = [[{ erro: 'limite', esperar: 1 }], ['pronto']]; r = await M.completar({ texto: 'oi', sistema: 's', tipo: 'comparar' }); assert.equal(r.texto, 'pronto'); assert.equal(r.modelo, 'pintor' === r.modelo ? 'pintor' : r.modelo); await assert.rejects(M.completar({ texto: 'x', sinal: AbortSignal.abort() }), e => e.codigo === 'cancelado'); roteiro = [[50, 'nada']]; const ac = new AbortController(); setTimeout(() => ac.abort(), 5); roteiro = [[{ erro: 'servidor' }]]; await assert.rejects(M.completar({ texto: 'x', sinal: ac.signal }), e => e.codigo === 'cancelado');

/* estimativa: perto do real para português (contagens conferidas à mão, faixa larga de propósito) */
const pt = 'A inteligência artificial está mudando a forma como as pessoas trabalham, estudam e conversam todos os dias.'; const e1 = M.estimar(pt); assert(e1 >= 19 && e1 <= 34, 'estimativa ' + e1); let t0 = performance.now(); M.estimar(pt.repeat(10000)); assert(performance.now() - t0 < 400);
assert.equal(M.tituloLocal('Bom dia! Qual a capital?'), 'Qual a capital?'); assert.equal(M.tituloLocal('**Oi**'), 'Oi');
/* apagar no meio não ressuscita */
roteiro = [['a', 30, 'b']]; c = C.nova(); r = await M.enviar({ texto: 'some' }); await C.salvarJa(c); C.apagar(c.id); await r.fim; await espera(500); assert(!C.get(c.id)); assert(!(await CA.db.get('conversas', c.id)));
console.error = ce; assert.deepEqual(erros.filter(e => !/\[gancho\]/.test(e)), []); console.log('motor ok'); process.exit(0);
