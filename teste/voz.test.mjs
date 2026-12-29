// Conversa por voz, tela e ditado, com ouvido, voz e provedor falsos. Uso: node teste/voz.test.mjs
import { abrir } from './ambiente.mjs'; import assert from 'assert';
let feitos = 0; const falhas = [];
const teste = async (nome, fn) => { try { await fn(); feitos++; console.log('  ok  ' + nome); } catch (e) { falhas.push(nome); console.log('FALHA ' + nome + '\n      ' + (e.stack || e).split('\n').slice(0, 4).join('\n      ')); } };

/* página nova com tudo falso na borda: V.ouvir, V.fluxoFala, microfone e um provedor que responde o que o teste mandar */
async function pagina({ calmo = true, responder, abrirMic, toque = false, largura = 1366, altura = 768, ouvinte = 'navegador', porVoz = true, tempoReal, url, antes } = {}) {
  const a = await abrir({ largura, altura, toque, url, antes, calmo }), { w, CA, espera } = a, V = CA.voz, mundo = { ...a, V, conv: V.conversa, eventos: [], pedidos: [], falas: [], mic: 0 };
  for (const n of ['voz:estado', 'voz:pessoa', 'voz:ia', 'voz:palavra', 'voz:cortou', 'voz:recado', 'voz:ditado']) CA.bus.on(n, e => mundo.eventos.push({ n, ...e }));
  mundo.estados = () => mundo.eventos.filter(e => e.n === 'voz:estado').map(e => e.estado).filter((x, i, l) => x !== l[i - 1]);
  CA.provedores.familia('falsa', { async conversar(p) { mundo.pedidos.push(p); return responder ? responder(p, mundo) : (p.aoEvento({ tipo: 'texto', delta: 'Tudo certo. ' }), p.aoEvento({ tipo: 'texto', delta: 'Vamos conversar.' }), { texto: 'Tudo certo. Vamos conversar.', fim: 'ok' }); }, async modelos() { return []; }, async testar() { return { ok: true }; } });
  CA.provedores.registrar({ id: 'falso', nome: 'Falso', familia: 'falsa', base: '', cors: 'ok', modelosReserva: [{ id: 'm1', nome: 'Modelo Um', recomendado: true }] });
  CA.chaves.set('falso', 'chave-de-teste'); CA.motor.definirModelo('falso', 'm1'); CA.prefs.set('tituloAutomatico', false);
  // microfone
  Object.assign(V.audio, { situacao: () => ({ ok: true, codigo: 'ok', mensagem: '' }), permissao: async () => 'granted', destravar: async () => true, telaAcesa: v => { mundo.tela = v; }, fechar: () => { mundo.mic = 0; }, aberto: () => !!mundo.mic, mudo: v => (v !== undefined && (mundo.mudoMic = v), !!mundo.mudoMic), nivel: () => .4, nivelSaida: () => .5, dispositivos: async () => [{ id: '', nome: 'Padrão do sistema' }], abrir: async () => { mundo.mic = 1; return {}; } });
  // ouvido
  V.ouvintes.disponiveis = () => [{ id: ouvinte, nome: 'Ouvinte', custo: 'Grátis.', aoVivo: ouvinte === 'navegador', disponivel: () => true }]; V.ouvintes.get = id => ({ id, nome: 'Ouvinte', aoVivo: ouvinte === 'navegador' });
  V.ouvir = async o => {
    if (abrirMic) await abrirMic(V); mundo.mic = 1; mundo.o = o; mundo.pausado = false; let parado = false;
    return { parar() { parado = true; mundo.ouvidoFechado = true; }, pausar(v = true) { mundo.pausado = v; }, terminarJa() { const t = mundo.pendente; if (!t) return false; mundo.pendente = ''; o.aoTurno(t); return true; }, ouvinte: () => ouvinte, porVoz: () => porVoz, detector: () => mundo.vad, get parado() { return parado; } };
  };
  mundo.vad = { ativa: false };
  mundo.diz = async t => { mundo.o.aoInicio({ interrompeu: mundo.o.falando() }); let s = ''; for (const p of t.split(' ')) { s += (s ? ' ' : '') + p; mundo.o.aoParcial(s); } mundo.o.aoFinal(t); mundo.o.aoTurno(t); };
  // voz: cada frase dura o que o teste quiser; mundo.passo() solta a próxima
  V.fluxoFala = o => {
    V.calar(); const cort = new V.Frases(o.frases), fila = [], falado = []; let fim = false, parou = false, agora = '', acorda = null; const eu = { recebido: '' }; mundo.falas.push(eu);
    const rodar = async () => { let n = 0; for (;;) { while (!fila.length && !fim && !parou) await new Promise(r => (acorda = r)); if (parou) return; if (!fila.length) break; agora = fila.shift(); o.aoFrase?.({ texto: agora, indice: n++ }); mundo.dizendo = agora; await (mundo.segurarFala ? new Promise(r => (mundo.passo = r)) : w.CA.util.espera(8)); if (parou) return; falado.push(agora); agora = ''; } if (V._atual === eu) V._atual = null; o.aoFim?.({ completo: true, falado: falado.join(' '), cortada: '', erro: null }); };
    const por = l => { fila.push(...l); acorda?.(); };
    Object.assign(eu, { juntar(t) { eu.recebido += t; por(cort.juntar(t)); }, terminar() { por(cort.terminar()); fim = true; acorda?.(); }, parar() { if (parou || (fim && !fila.length && !agora && V._atual !== eu)) return; parou = true; if (V._atual === eu) V._atual = null; acorda?.(); o.aoFim?.({ completo: false, falado: falado.join(' '), cortada: agora, erro: null }); } });
    V._atual = eu; rodar(); return eu;
  };
  V.calar = () => V._atual?.parar(); V.falar = (t, o = {}) => { mundo.avisoFalado = t; const f = V.fluxoFala(o); f.juntar(t); f.terminar(); return f; };
  V.faladoAgora = () => mundo.dizendo || ''; V.leitores.disponiveis = () => [{ id: 'navegador', nome: 'Voz do navegador', custo: 'Grátis.', vozes: async () => [{ id: 'v1', nome: 'Francisca', nota: 'natural' }] }];
  if (tempoReal) V.tempoReal = tempoReal(mundo);
  mundo.caminho = () => CA.conversas.caminho(CA.conversas.atual()); mundo.texto = n => CA.conversas.textoDe(n);
  mundo.fim = () => { mundo.conv.encerrar(); a.dom.window.close(); assert.deepEqual(a.erros, [], 'erros no console'); };
  return mundo;
}
const parado = r => { let solta; const p = new Promise(x => (solta = x)); return { p, solta }; };

await teste('ciclo mãos livres: ouve, pensa, fala e volta a ouvir, duas vezes', async () => {
  const m = await pagina(); assert.equal(await m.conv.iniciar(), true); assert.equal(m.conv.estado(), 'ouvindo'); assert.equal(m.tela, true, 'tela acesa');
  await m.diz('oi tudo bem'); await m.espera(() => m.conv.estado() === 'falando'); await m.espera(() => m.conv.estado() === 'ouvindo');
  let c = m.caminho(); assert.deepEqual(c.map(n => n.papel), ['user', 'assistant']); assert.equal(m.texto(c[0]), 'oi tudo bem'); assert.equal(m.texto(c[1]), 'Tudo certo. Vamos conversar.');
  assert.equal(m.pedidos[0].params.voz, true); assert.equal(m.pedidos[0].params.raciocinio, 'low'); assert.match(m.pedidos[0].sistema, /conversa por voz/);
  assert.deepEqual(m.eventos.filter(e => e.n === 'voz:ia').map(e => e.texto).join(' '), 'Tudo certo. Vamos conversar.');
  await m.diz('e agora outra coisa'); await m.espera(() => m.caminho().length === 4 && m.conv.estado() === 'ouvindo');
  assert.deepEqual(m.estados(), ['conectando', 'ouvindo', 'pensando', 'falando', 'ouvindo', 'pensando', 'falando', 'ouvindo']);
  m.conv.encerrar(); assert.equal(m.conv.estado(), 'desligada'); assert(m.ouvidoFechado); assert.equal(m.mic, 0); assert.equal(m.tela, false); m.fim();
});
await teste('a primeira frase sai enquanto o texto ainda chega', async () => {
  const g = parado(); const m = await pagina({ responder: async p => { p.aoEvento({ tipo: 'texto', delta: 'Claro, vamos lá. A segunda' }); await g.p; p.aoEvento({ tipo: 'texto', delta: ' parte vem agora.' }); return { texto: '', fim: 'ok' }; } });
  await m.conv.iniciar(); await m.diz('conta aí'); await m.espera(() => m.conv.estado() === 'falando'); assert.equal(m.caminho()[1].estado, 'gerando'); assert.equal(m.eventos.find(e => e.n === 'voz:ia').texto, 'Claro, vamos lá.');
  g.solta(); await m.espera(() => m.conv.estado() === 'ouvindo'); m.fim();
});
await teste('interromper pela voz: cala, para o modelo e manda a pergunta nova com o que foi ouvido', async () => {
  let n = 0; const m = await pagina({ responder: async p => { if (n++) { p.aoEvento({ tipo: 'texto', delta: 'Beleza, mudei.' }); return { fim: 'ok' }; } p.aoEvento({ tipo: 'texto', delta: 'Primeira frase da resposta. Segunda frase bem mais comprida. ' }); await new Promise((_, no) => p.sinal.addEventListener('abort', () => no(Object.assign(new Error('x'), { name: 'AbortError' })))); } });
  m.segurarFala = true; await m.conv.iniciar(); await m.diz('explica o motor'); await m.espera(() => m.conv.estado() === 'falando');
  m.o.aoInicio({ interrompeu: true }); assert.equal(m.V._atual, null, 'calou na hora'); assert.equal(m.eventos.at(-1).estado, 'interrompida'); assert(m.eventos.some(e => e.n === 'voz:cortou')); assert(m.CA.motor.gerando(m.CA.conversas.atual().id), 'ainda não jogou o texto fora');
  m.segurarFala = false; m.o.aoParcial('não era'); m.o.aoTurno('não era isso, fala do freio'); await m.espera(() => m.pedidos.length === 2 && m.conv.estado() === 'ouvindo');
  const c = m.caminho(); assert.deepEqual(c.map(x => x.estado), ['ok', 'parado', 'ok', 'ok']); assert.equal(c[1].extra.voz.interrompida, true); assert.match(m.pedidos[1].sistema, /Ela só ouviu até aqui: "Primeira frase/); m.fim();
});
await teste('"aham" por cima da resposta não interrompe: a leitura continua de onde parou', async () => {
  const m = await pagina({ responder: async p => { p.aoEvento({ tipo: 'texto', delta: 'Primeira frase da resposta. Segunda frase bem mais comprida. ' }); return { fim: 'ok' }; } });
  m.segurarFala = true; await m.conv.iniciar(); await m.diz('explica o motor'); await m.espera(() => m.conv.estado() === 'falando'); m.passo(); await m.espera(() => /^Segunda/.test(m.dizendo));
  m.o.aoInicio({ interrompeu: true }); m.segurarFala = false; m.o.aoTurno('aham'); await m.espera(() => m.conv.estado() === 'ouvindo' && !m.V._atual);
  assert.equal(m.pedidos.length, 1); assert.match(m.falas.at(-1).recebido, /^Segunda frase bem mais comprida\./); m.fim();
});
await teste('barulho sem palavras: volta a falar sozinha', async () => {
  const m = await pagina(); m.segurarFala = true; await m.conv.iniciar(); await m.diz('oi tudo bem'); await m.espera(() => m.conv.estado() === 'falando');
  m.o.aoInicio({ interrompeu: true }); m.segurarFala = false; m.o.aoNada({}); await m.espera(() => m.conv.estado() === 'ouvindo' && !m.V._atual); assert.equal(m.pedidos.length, 1); assert(m.falas.length >= 2); m.fim();
});
await teste('eco da própria fala não conta como interrupção', async () => {
  const m = await pagina({ responder: async p => { p.aoEvento({ tipo: 'texto', delta: 'O motor elétrico gira com ímãs fortes. ' }); return { fim: 'ok' }; } }); m.segurarFala = true; await m.conv.iniciar(); await m.diz('como gira'); await m.espera(() => m.conv.estado() === 'falando');
  m.o.aoParcial('motor elétrico gira com'); assert.equal(m.conv.estado(), 'falando'); m.o.aoTurno('motor elétrico gira com ímãs'); assert.equal(m.conv.estado(), 'falando'); assert.equal(m.pedidos.length, 1); m.fim();
});
await teste('pedido falado: "mais devagar" no meio da resposta continua de onde parou, sem nova pergunta', async () => {
  const m = await pagina({ responder: async p => { p.aoEvento({ tipo: 'texto', delta: 'Primeira frase da resposta. Segunda frase bem mais comprida. ' }); return { fim: 'ok' }; } });
  m.segurarFala = true; await m.conv.iniciar(); await m.diz('explica o motor'); await m.espera(() => m.conv.estado() === 'falando'); m.passo(); await m.espera(() => /^Segunda/.test(m.dizendo));
  m.o.aoInicio({ interrompeu: true }); m.segurarFala = false; m.o.aoTurno('fala mais devagar'); await m.espera(() => m.conv.estado() === 'ouvindo' && !m.V._atual);
  assert.equal(m.pedidos.length, 1); assert.equal(m.CA.prefs.get('voz.velocidade'), .85); assert.match(m.falas.at(-1).recebido, /^Segunda frase bem mais comprida\./); m.fim();
});
await teste('pedido falado: repete e troca de modo sem gastar pergunta', async () => {
  const m = await pagina(); await m.conv.iniciar(); await m.diz('oi tudo bem'); await m.espera(() => m.conv.estado() === 'ouvindo' && m.caminho().length === 2);
  await m.diz('repete'); await m.espera(() => m.conv.estado() === 'ouvindo' && !m.V._atual); assert.equal(m.falas.at(-1).recebido, 'Tudo certo. Vamos conversar.');
  await m.diz('modo professor'); await m.espera(() => m.conv.estado() === 'ouvindo' && !m.V._atual); assert.equal(m.pedidos.length, 1); assert.equal(m.V.estilos.atual().id, 'professor');
  await m.diz('me explica frações'); await m.espera(() => m.pedidos.length === 2 && m.conv.estado() === 'ouvindo'); assert.match(m.pedidos[1].sistema, /professor paciente/); assert.doesNotMatch(m.pedidos[1].sistema, /interrompeu/); m.fim();
});
await teste('interromper pelo toque para tudo; "para" falado também', async () => {
  const m = await pagina(); m.segurarFala = true; await m.conv.iniciar(); await m.diz('oi tudo bem'); await m.espera(() => m.conv.estado() === 'falando');
  assert(m.conv.interromper()); assert.equal(m.V._atual, null); await m.espera(() => m.conv.estado() === 'ouvindo');
  await m.diz('mais uma pergunta'); await m.espera(() => m.conv.estado() === 'falando'); m.o.aoInicio({ interrompeu: true }); m.o.aoTurno('para'); await m.espera(() => m.conv.estado() === 'ouvindo'); assert.equal(m.pedidos.length, 2, '"para" não vira pergunta'); m.fim();
});
await teste('parar enquanto pensa cancela o pedido e volta a ouvir', async () => {
  let abortou = false; const m = await pagina({ responder: p => new Promise((_, no) => p.sinal.addEventListener('abort', () => { abortou = true; no(Object.assign(new Error('x'), { name: 'AbortError' })); })) });
  await m.conv.iniciar(); await m.diz('pensa em algo'); await m.espera(() => m.pedidos.length === 1); assert.equal(m.conv.estado(), 'pensando'); m.conv.interromper(); await m.espera(() => m.conv.estado() === 'ouvindo' && abortou); assert.equal(m.falas.at(-1).recebido, ''); m.fim();
});
await teste('continuar a frase enquanto ela pensa junta tudo numa pergunta', async () => {
  let n = 0; const m = await pagina({ responder: p => n++ ? (p.aoEvento({ tipo: 'texto', delta: 'Pronto.' }), { fim: 'ok' }) : new Promise((_, no) => p.sinal.addEventListener('abort', () => no(Object.assign(new Error('x'), { name: 'AbortError' })))) });
  await m.conv.iniciar(); await m.diz('quero um bolo'); await m.espera(() => m.pedidos.length === 1); await m.diz('de cenoura'); await m.espera(() => m.pedidos.length === 2 && m.conv.estado() === 'ouvindo');
  const c = m.caminho(); assert.equal(c.length, 2); assert.equal(m.texto(c[0]), 'quero um bolo de cenoura'); assert.equal(m.CA.conversas.irmaos(m.CA.conversas.atual(), c[0].id).ids.length, 2); m.fim();
});
await teste('mudo: envia o que já foi dito, não ouve mais nada e volta', async () => {
  const m = await pagina(); await m.conv.iniciar(); m.pendente = 'só isso mesmo'; m.conv.mudo(true); assert.equal(m.mudoMic, true); await m.espera(() => m.pedidos.length === 1); await m.espera(() => m.conv.estado() === 'mudo'); assert(m.pausado);
  m.o.aoTurno('não era para ouvir'); assert.equal(m.pedidos.length, 1); assert.equal(m.d.querySelector('.voz-estado-palavra').textContent, 'Microfone desligado');
  m.conv.mudo(false); assert.equal(m.conv.estado(), 'ouvindo'); assert.equal(m.mudoMic, false); assert(!m.pausado); m.fim();
});
await teste('segurar para falar: junta as pausas e só envia ao soltar', async () => {
  const m = await pagina(); m.CA.prefs.set('voz.segurar', true); await m.conv.iniciar(); assert(m.pausado); assert.equal(m.mudoMic, true, 'mudo de verdade enquanto não segura');
  const tecla = (t, k) => m.d.dispatchEvent(new m.w.KeyboardEvent(t, { key: k, bubbles: true, cancelable: true }));
  tecla('keydown', ' '); assert(!m.pausado); assert.equal(m.mudoMic, false); m.o.aoTurno('primeira parte'); m.o.aoTurno('segunda parte'); assert.equal(m.pedidos.length, 0); tecla('keyup', ' ');
  await m.espera(() => m.pedidos.length === 1); assert.equal(m.texto(m.caminho()[0]), 'primeira parte segunda parte'); await m.espera(() => m.conv.estado() === 'ouvindo'); assert.equal(m.mudoMic, true); m.fim();
});
await teste('serviço que transcreve a fala pronta: espera quando a frase ficou aberta', async () => {
  const m = await pagina({ ouvinte: 'groq' }); await m.conv.iniciar(); m.o.esperaMs = 100; m.o.aoTurno('eu queria saber se'); assert.equal(m.pedidos.length, 0); m.o.aoInicio({}); m.o.aoTurno('vai chover'); await m.espera(() => m.pedidos.length === 1); assert.equal(m.texto(m.caminho()[0]), 'eu queria saber se vai chover'); m.fim();
});
await teste('celular sem interrupção por voz: fecha o ouvido enquanto fala', async () => {
  const m = await pagina({ porVoz: false, toque: true, largura: 360, altura: 640 }); m.segurarFala = true; await m.conv.iniciar(); assert(!m.pausado); await m.diz('oi tudo bem'); await m.espera(() => m.conv.estado() === 'falando'); assert(m.pausado); m.conv.interromper(); await m.espera(() => m.conv.estado() === 'ouvindo'); assert(!m.pausado); m.fim();
});
await teste('microfone negado: explica, oferece escrever e a conversa segue falada', async () => {
  const m = await pagina({ abrirMic: V => { throw new V.Erro('negado', 'O microfone está bloqueado para esta página. Clique no ícone.'); } });
  assert.equal(await m.conv.iniciar(), false); assert.equal(m.conv.estado(), 'erro'); const r = m.d.querySelector('.voz-recado'); assert(!r.hidden); assert.match(r.textContent, /microfone está bloqueado/i); const bs = [...r.querySelectorAll('button')].map(b => b.textContent); assert.deepEqual(bs, ['Tentar de novo', 'Escrever e ouvir']);
  r.querySelectorAll('button')[1].click(); await m.espera(() => m.conv.estado() === 'mudo'); await m.espera(() => !m.d.querySelector('.voz-escrever').hidden); const t = m.d.querySelector('.voz-escrever textarea'); t.value = 'oi por escrito'; t.dispatchEvent(new m.w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  await m.espera(() => m.estados().includes('falando')); await m.espera(() => m.conv.estado() === 'mudo'); assert.equal(m.texto(m.caminho()[0]), 'oi por escrito'); m.fim();
});
await teste('arquivo aberto no celular: diz que precisa de https', async () => {
  const m = await pagina({ url: 'file:///sdcard/murmelyn.html', antes: w => { Object.defineProperty(w.navigator, 'userAgent', { value: 'Mozilla/5.0 (Linux; Android 15) Chrome/159 Mobile', configurable: true }); }, abrirMic: V => { throw new V.Erro('negado', 'x'); } });
  await m.conv.iniciar(); assert.match(m.d.querySelector('.voz-recado').textContent, /endereço https/); m.fim();
});
await teste('erro do provedor: mostra, fala e deixa tentar de novo', async () => {
  let n = 0; const m = await pagina({ responder: async p => { if (!n++) throw new m.CA.ErroIA('chave', 'A chave foi recusada. Confira em Ajustes.', {}); p.aoEvento({ tipo: 'texto', delta: 'Agora foi.' }); return { fim: 'ok' }; } });
  await m.conv.iniciar(); await m.diz('oi tudo bem'); await m.espera(() => m.conv.estado() === 'erro'); assert.match(m.avisoFalado, /chave/i); assert.match(m.d.querySelector('.voz-recado').textContent, /chave foi recusada/); assert(m.pausado);
  await m.conv.tentarDeNovo(); await m.espera(() => m.conv.estado() === 'ouvindo' && n === 2); assert.equal(m.texto(m.caminho().at(-1)), 'Agora foi.'); m.fim();
});
await teste('digitar na voz e mandar pelo campo do chat com a tela minimizada', async () => {
  const m = await pagina(); await m.conv.iniciar(); m.conv.digitar('escrevi isto'); await m.espera(() => m.caminho().length === 2 && m.conv.estado() === 'ouvindo');
  m.V.tela.minimizar(); assert(m.d.getElementById('voz').hidden); assert(m.d.querySelector('.voz-pilula')); assert(m.conv.ligada());
  await m.CA.motor.enviar({ texto: 'pelo campo' }); await m.espera(() => m.estados().filter(x => x === 'falando').length === 2); await m.espera(() => m.conv.estado() === 'ouvindo'); assert.match(m.d.querySelector('.voz-pilula-fala').textContent, /conversar/);
  m.d.querySelector('.voz-pilula-abrir').click(); assert(!m.d.getElementById('voz').hidden); assert(!m.d.querySelector('.voz-pilula')); m.V.tela.minimizar(); m.conv.encerrar(); await m.espera(() => !m.d.querySelector('.voz-pilula')); m.fim();
});
await teste('legenda: palavras acendem, corte apaga o resto, memória limitada', async () => {
  const m = await pagina(); m.segurarFala = true; await m.conv.iniciar(); await m.diz('oi tudo bem'); assert.equal(m.d.querySelector('.voz-fala--pessoa').textContent.trim(), 'oi tudo bem'); assert(m.d.querySelector('.voz-fala--pessoa.assentou'));
  await m.espera(() => m.conv.estado() === 'falando'); const ws = [...m.d.querySelectorAll('.voz-fala--ia .voz-w')]; assert.deepEqual(ws.map(x => x.textContent), ['Tudo', 'certo.', 'Vamos', 'conversar.']); m.CA.bus.emit('voz:palavra', { id: m.eventos.findLast(e => e.n === 'voz:ia').id, ate: 4 }); assert(!ws[0].classList.contains('vem')); 
  const L = m.V.tela._T().legenda; for (let i = 0; i < 20; i++) { L.pessoa('fala ' + i, true); L.ia('t' + i, 'f' + i, 'resposta ' + i); } assert(L.blocos.length <= 5); assert(L.fita.children.length <= 5); L.cortar(); await m.espera(() => !m.d.querySelector('.voz-w.vem.cortada')); m.fim();
});
await teste('ritmo aprende com a duração real da frase', async () => {
  const m = await pagina(), R = m.conv._Ritmo, vistos = []; m.CA.bus.on('voz:palavra', e => vistos.push(e)); const r = new R('x', 'v1'); r.crescer('uma frase com algumas palavras para testar o andamento'); await m.espera(500); assert(vistos.length >= 1); r.fim(); assert.equal(vistos.at(-1).ate, Infinity); m.fim();
});
await teste('tempo real: transcrições viram mensagens na ordem certa, com uso e corte', async () => {
  let o, fechou = false; const enviados = [];
  const m = await pagina({ tempoReal: mundo => { const mot = { id: 'gemini', nome: 'Gemini Live', provId: 'gemini', resumo: 'r', certeza: 'documentado', precoMinuto: .0115, precos: { ouvindo: .005, falando: .018 }, modelos: [{ id: 'gemini-live-1', nome: 'Live', recomendado: true, precos: { ouvindo: .005, falando: .018 } }], vozes: [{ id: 'Kore', nome: 'Kore', descricao: '', recomendada: true }], disponivel: () => true, motivo: () => '' };
    return { motores: () => [mot], motor: () => mot, carregarVozes: async () => mot.vozes, conectar(x) { o = x; mundo.mic = 1; setTimeout(() => { x.aoEstado('conectando', {}); x.aoEstado('ouvindo', {}); }, 5); return { motor: 'gemini', modelo: x.modelo, voz: x.voz, pronta: Promise.resolve(), mudo: v => { mundo.mudoVivo = v; }, enviarTexto: t => { enviados.push(t); x.aoVoce(t, true, { id: 'd1', ordem: 90 }); return true; }, interromper() { mundo.cortouVivo = true; x.aoEstado('ouvindo', {}); }, encerrar() { fechou = true; x.aoEstado('encerrado', {}); } }; } }; } });
  await m.conv.iniciar({ modo: 'tempo-real' }); await m.espera(() => m.conv.estado() === 'ouvindo'); assert.equal(o.modelo, 'gemini-live-1'); assert.equal(o.voz, 'Kore'); assert.match(o.instrucoes, /conversa por voz/);
  o.aoVoce('oi', false, { id: 'u1', ordem: 1 }); o.aoVoce('oi, tudo bem?', true, { id: 'u1', ordem: 1 }); o.aoEstado('pensando', {}); o.aoEstado('falando', {}); o.aoIA('Tudo', false, { id: 'a1', ordem: 2 }); o.aoIA('Tudo ótimo.', true, { id: 'a1', ordem: 2, ouvido: 'Tudo ótimo.' }); o.aoUso({ entrada: 100, cache: 0, saida: 50, raciocinio: 0, custo: .001 }); o.aoEstado('ouvindo', {});
  // agora a transcrição atrasa: a resposta chega antes da pergunta
  o.aoEstado('falando', {}); o.aoIA('São três horas e', false, { id: 'a2', ordem: 4 }); o.aoVoce('que horas são', true, { id: 'u2', ordem: 3 }); o.aoInterromper(); o.aoIA('São três horas', true, { id: 'a2', ordem: 4, interrompido: true, ouvido: 'São três' });
  const c = m.caminho(); assert.deepEqual(c.map(n => n.papel + ':' + m.texto(n)), ['user:oi, tudo bem?', 'assistant:Tudo ótimo.', 'user:que horas são', 'assistant:São três horas']); assert(c.every(n => n.estado === 'ok')); assert.equal(c[1].extra.voz.modo, 'tempo-real'); assert.deepEqual({ i: c[3].extra.voz.interrompida, o: c[3].extra.voz.ouvido }, { i: true, o: 'São três' }); assert.equal(c[1].provId, 'gemini'); assert.equal(m.CA.conversas.atual().titulo, 'oi, tudo bem?'); assert.equal(m.pedidos.length, 0, 'o modelo de texto não foi chamado');
  m.conv.mudo(true); assert.equal(m.mudoVivo, true); assert.equal(await m.CA.motor.enviar({ texto: 'digitado no campo' }), false); assert.deepEqual(enviados, ['digitado no campo']); assert.equal(m.texto(m.caminho().at(-1)), 'digitado no campo');
  assert.equal(c[1].uso.entrada, 100); const usos = []; m.CA.bus.on('uso', u => usos.push(u)); m.conv.encerrar(); assert.equal(usos.length, 1); assert.deepEqual([usos[0].provId, usos[0].modelo, usos[0].tipo, usos[0].saida], ['gemini', 'gemini-live-1', 'voz', 50]); assert(fechou); assert.equal(m.conv.estado(), 'desligada'); m.fim();
});
const motorFalso = (mundo, op = {}) => { const mot = { id: 'gemini', nome: 'Gemini Live', provId: 'gemini', resumo: 'r', certeza: 'documentado', precoMinuto: .0115, precos: { ouvindo: .005, falando: .018 }, modelos: [{ id: 'g1', nome: 'Live', recomendado: true, precos: { ouvindo: .005, falando: .018 } }], vozes: [{ id: 'Kore', nome: 'Kore', descricao: '', recomendada: true }], disponivel: () => true, motivo: () => '' }; mundo.sessoes = 0; return { motores: () => [mot], motor: () => mot, carregarVozes: async () => mot.vozes, conectar(x) { mundo.vivo = x; mundo.sessoes++; setTimeout(() => op.erro ? (x.aoErro(op.erro), x.aoEstado('encerrado', {})) : x.aoEstado('ouvindo', {}), 5); return { modelo: x.modelo, pronta: Promise.resolve(), mudo() {}, enviarTexto() {}, interromper() {}, encerrar() { x.aoEstado('encerrado', {}); } }; } }; };
await teste('trocar de modo no meio da conversa não fecha a tela', async () => {
  const m = await pagina({ tempoReal: motorFalso }); await m.conv.iniciar({ modo: 'tempo-real' }); await m.espera(() => m.conv.estado() === 'ouvindo'); m.conv.trocarModo('economica'); await m.espera(() => m.conv.modo() === 'economica' && m.conv.estado() === 'ouvindo'); assert(m.V.tela.aberta()); assert(!m.estados().includes('desligada'));
  m.conv.trocarModo('tempo-real'); await m.espera(() => m.sessoes === 2 && m.conv.estado() === 'ouvindo'); assert(m.V.tela.aberta()); m.fim();
});
await teste('tempo real: erro fica explicado na tela', async () => {
  const m = await pagina({ tempoReal: x => motorFalso(x, { erro: { codigo: 'chave', mensagem: 'O Google recusou a chave.' } }) }); await m.conv.iniciar({ modo: 'tempo-real' }); await m.espera(() => m.conv.estado() === 'erro'); assert.match(m.d.querySelector('.voz-recado').textContent, /recusou a chave.*Conectar uma chave/); m.fim();
});
await teste('com movimento: abre do botão, minimiza, volta e fecha sem sobras', async () => {
  const m = await pagina({ calmo: false }), v = m.d.getElementById('voz'); m.d.querySelector('.cmp-agir').click(); await m.espera(() => m.conv.estado() === 'ouvindo'); assert(!v.hidden); assert(m.d.getElementById('app').inert); assert.match(v.querySelector('.voz-papel').style.clipPath, /circle/);
  await m.espera(() => !v.querySelector('.voz-papel').style.clipPath && !v.querySelector('.voz-gota').style.transform, 2500); m.V.tela.minimizar(); await m.espera(() => v.hidden, 2500); assert(!m.d.getElementById('app').inert); assert(m.conv.ligada());
  m.d.querySelector('.voz-pilula-abrir').click(); m.conv.encerrar(); await m.espera(() => v.hidden, 2500); assert(!m.d.querySelector('.voz-pilula')); assert.equal(v.querySelectorAll('canvas').length, 0); await m.conv.iniciar(); await m.espera(() => m.conv.estado() === 'ouvindo'); assert(!v.hidden); m.fim();
});
await teste('desliga sozinha depois do silêncio e nunca fica com o microfone aberto', async () => {
  const m = await pagina(); m.CA.prefs.set('voz.pararSozinha', .003); await m.conv.iniciar(); await m.espera(() => m.conv.estado() === 'desligada', 1500); assert.equal(m.mic, 0); assert(m.d.getElementById('voz').hidden); m.fim();
});
await teste('fechar a aba encerra tudo', async () => { const m = await pagina(); await m.conv.iniciar(); m.w.dispatchEvent(new m.w.Event('pagehide')); assert.equal(m.conv.ligada(), false); assert.equal(m.mic, 0); m.fim(); });
await teste('ditado: parcial ao vivo, pontuação falada, confirmar', async () => {
  const m = await pagina(), vistos = []; m.CA.compositor.definirTexto('Antes.'); assert.equal(await m.V.ditado.iniciar(e => vistos.push(e)), true); assert(m.V.ditado.ativo()); assert(m.d.querySelector('.voz-ditado'));
  m.o.aoParcial('comprar pão'); assert.equal(vistos.at(-1).texto, 'Comprar pão'); m.o.aoFinal('comprar pão vírgula leite ponto final'); m.o.aoTurno('comprar pão vírgula leite ponto final'); m.o.aoParcial('nova linha amanhã'); assert.equal(vistos.at(-1).texto, 'Comprar pão, leite.\nAmanhã'); m.pendente = 'nova linha amanhã cedo';
  assert.equal(await m.V.ditado.parar(), 'Comprar pão, leite.\nAmanhã cedo'); assert.deepEqual([vistos.at(-1).final, vistos.at(-1).fim], [true, true]); assert(!m.V.ditado.ativo()); assert(!m.d.querySelector('.voz-ditado')); assert.equal(m.mic, 0); m.fim();
});
await teste('ditado pelo botão do campo: cancelar devolve o texto de antes', async () => {
  const m = await pagina(); m.CA.compositor.definirTexto('Texto de antes'); m.d.querySelector('.cmp-mic').click(); await m.espera(() => m.o); await m.espera(0); m.o.aoParcial('não quero isto'); assert.match(m.CA.compositor.texto(), /Texto de antes Não quero isto/);
  m.d.querySelector('.voz-ditado button').click(); assert.equal(m.CA.compositor.texto().trim(), 'Texto de antes'); assert.equal(m.d.querySelector('.cmp-mic').getAttribute('aria-pressed'), 'false'); assert.equal(m.mic, 0); m.fim();
});
await teste('ditado com serviço que demora: enviar a mensagem descarta o resto', async () => {
  const m = await pagina({ ouvinte: 'groq' }), vistos = []; await m.V.ditado.iniciar(e => vistos.push(e)); m.o.aoTranscrevendo(true); const p = m.V.ditado.parar(); m.CA.bus.emit('compositor:enviou', {}); m.o.aoFinal('atrasado'); await p; assert(!vistos.some(v => /atrasado/i.test(v.texto))); m.fim();
});
await teste('ditado e conversa não disputam o microfone', async () => { const m = await pagina(); await m.conv.iniciar(); assert.equal(await m.V.ditado.iniciar(() => {}), false); assert(m.conv.ligada()); m.conv.encerrar(); await m.V.ditado.iniciar(() => {}); await m.conv.iniciar(); assert(!m.V.ditado.ativo()); m.fim(); });
await teste('teclado: M, Esc e T; menu de modo e ajustes montam e desmontam', async () => {
  const m = await pagina(), tecla = k => m.d.dispatchEvent(new m.w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); m.segurarFala = true; await m.conv.iniciar();
  tecla('m'); assert.equal(m.conv.mudo(), true); tecla('m'); assert.equal(m.conv.mudo(), false); tecla('t'); assert(!m.d.querySelector('.voz-escrever').hidden); tecla('Escape'); assert(m.d.querySelector('.voz-escrever').hidden);
  await m.diz('oi tudo bem'); await m.espera(() => m.conv.estado() === 'falando'); tecla('Escape'); await m.espera(() => m.conv.estado() === 'ouvindo'); assert(m.V.tela.aberta()); tecla('Escape'); assert(m.V.tela.minimizada()); m.d.querySelector('.voz-pilula-abrir').click();
  m.d.querySelector('.voz-modo').click(); assert.equal(m.conv.mudo(), true, 'mudo enquanto escolhe'); const dl = m.d.querySelector('dialog'); assert.match(dl.textContent, /Econômica/); assert.match(dl.textContent, /Tempo real/); [...dl.querySelectorAll('button')].find(b => /Pronto/.test(b.textContent)).click(); await m.espera(() => m.conv.mudo() === false); m.conv.encerrar();
  const cx = m.d.createElement('div'); m.d.body.append(cx); const solta = m.CA.ajustes.get('voz').montar(cx); await m.espera(30); for (const t of ['Quando você faz uma pausa', 'Estou de fone', 'Segurar para falar', 'Ler com', 'Velocidade', 'Ouvir com', 'Idioma', 'Teste do microfone', 'a confirmar']) if (t !== 'a confirmar') assert.match(cx.textContent, new RegExp(t)); solta(); 
  assert.doesNotMatch(cx.textContent, /—|undefined|NaN|\[object/); m.fim();
});
console.log(`${feitos} passaram, ${falhas.length} falharam`); process.exit(falhas.length ? 1 : 0);
