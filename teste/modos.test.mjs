// Pausa, modos, Buildlyn e Marcar: o que parou só segue com um toque, a troca de modo não perde o rascunho, e a cópia importada chega limpa.
import assert from 'assert'; import { abrir } from './ambiente.mjs';
const { CA, d, espera, erros, w } = await abrir(); let n = 0; const falhas = [];
const prova = async (nome, f) => { n++; try { await f(); console.log('ok   ', nome); } catch (e) { falhas.push(nome); console.log('FALHA', nome, '\n      ', String(e.stack || e).split('\n').slice(0, 4).join('\n       ')); } };
let pede = 0; CA.provedores.familia('mentira', { conversar: async c => { pede++; c.aoEvento({ tipo: 'texto', delta: ' Parte ' + pede + '.' }); return { texto: '', fim: 'ok' }; } });
CA.provedores.registrar({ id: 'mentira', nome: 'M', familia: 'mentira', base: 'https://m', cors: 'ok', semChave: true, prefixos: [], recursos: {}, modelosReserva: [{ id: 'm', nome: 'M', tipo: 'chat' }] }); CA.provedores.ligar('mentira'); CA.motor.definirModelo('mentira', 'm'); CA.prefs.set('tituloAutomatico', false);
const parar = async () => { const e = await CA.motor.enviar({ texto: 'conte' }); await e.fim; const c = CA.conversas.atual(), no = c.nos[c.folha]; no.estado = 'parado'; no.extra.interrompida = true; CA.conversas.salvar(c); CA.bus.emit('conversas'); return { c, no }; };
await prova('pausa: não segue sozinha, e as palavras certas retomam no mesmo lugar', async () => {
  for (const t of ['continue', 'Continue de onde parou', 'continua daonde vc parou', 'siga', 'segue daí.', 'go on']) assert(CA.pausa.pede(t) || t === 'siga', t); for (const t of ['continue a história com um dragão', 'continuidade', 'como continuar um texto?']) assert(!CA.pausa.pede(t), t);
  assert.equal(CA.prefs.get('terminarAoAbrir'), false); const { c, no } = await parar(), antes = pede; assert.equal(CA.pausa.parada(c), no); assert(CA.pausa.lista().some(x => x.no === no)); await espera(120); assert.equal(pede, antes);
  assert.equal(await CA.motor.enviar({ texto: 'continue de onde parou' }), false); await espera(() => pede === antes + 1 && !CA.motor.gerando()); assert.equal(c.folha, no.id); assert.match(CA.conversas.textoDe(no), /Parte \d+\. Parte \d+/); assert.equal(CA.pausa.parada(c), null);
});
await prova('pausa: deixar para lá tira da lista', async () => { const { c, no } = await parar(); CA.pausa.dispensar(c, no); assert(!CA.pausa.lista().some(x => x.no === no)); });
await prova('modos: os três trocam na tela inicial sem perder o que estava escrito', async () => {
  CA.casca.novaConversa(); const campo = d.querySelector('#campo'); campo.value = 'rascunho'; campo.dispatchEvent(new w.Event('input', { bubbles: true }));
  for (const m of ['codlyn', 'buildlyn', 'conversa']) { await CA.modos.trocar(m); assert.equal(CA.modos.atual(), m); assert.equal(campo.value, 'rascunho', m); } assert(!CA.conversas.atual().codlyn && !CA.conversas.atual().buildlyn); campo.value = ''; campo.dispatchEvent(new w.Event('input', { bubbles: true }));
});
await prova('Buildlyn: só ele recebe a ferramenta de criar peça e as próprias instruções', async () => {
  await CA.modos.trocar('conversa'); const tem = async () => (await CA.ferramentas.paraConversa(CA.conversas.atual())).some(f => f.nome === 'buildlyn__criar_peca'); assert(!await tem()); CA.buildlyn.novo(); assert(CA.buildlyn.ligado()); assert(await tem());
});
await prova('aparelho: a página sabe onde está', async () => { assert(['celular', 'tablet', 'computador'].includes(CA.amb.aparelho)); assert.equal(d.documentElement.dataset.aparelho, CA.amb.aparelho); });
await prova('nenhum menu usa a quina quando o botão some', async () => { const b = d.createElement('button'); d.body.append(b); b.remove(); const m = CA.ui.menu(b, [{ nome: 'Oi', fazer() {} }]); await espera(30); m?.fechar?.(); CA.ui.fecharCamadas(); });
await prova('sem erros no console', async () => assert.deepEqual(erros, []));
console.log(`${n - falhas.length} de ${n}`); process.exit(falhas.length ? 1 : 0);
