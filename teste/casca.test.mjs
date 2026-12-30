// Casca, campo de mensagem e mensagens. O motor é falso: cada teste manda a resposta que quer. Rode: node teste/casca.test.mjs
import assert from 'assert'; import { abrir } from './ambiente.mjs';
const PARTES = ['js/nucleo.js', 'js/icones.js', 'js/ui.js', 'js/movimento.js', 'js/gota.js', 'js/sons.js', 'js/marca.js', 'js/conversas.js', 'js/markdown.js', 'js/casca.js', 'js/compositor.js', 'js/mensagens.js'];
const testes = [], teste = (nome, fn) => testes.push([nome, fn]);

/* motor de mentira com a mesma API: segura a resposta até o teste mandar */
function motorFalso(w, CA) {
  const g = new Map(), pedidos = []; let modelo = { provId: 'openai', modelo: 'gpt-x', info: { nome: 'GPT X', busca: true, pensa: true, niveis: ['low', 'high'] } };
  const abrirResposta = (c, pai) => { const no = CA.conversas.adicionar(c, pai, { papel: 'assistant', partes: [], provId: modelo.provId, modelo: modelo.modelo, estado: 'gerando' }); g.set(c.id, no); CA.bus.emit('resposta:inicio', { conv: c, no }); return no; };
  CA.motor = {
    pedidos, modelo: () => modelo, gerando: id => g.has(id), definirModelo(provId, m) { modelo = { provId, modelo: m, info: { nome: m } }; CA.bus.emit('modelo', modelo); },
    async enviar({ texto, partes = [] }) { pedidos.push(['enviar', texto, partes]); if (CA.motor.falhar) throw Object.assign(new Error('x'), { mensagem: 'Falhou de propósito' }); const c = CA.conversas.atual(), u = CA.conversas.adicionar(c, c.folha, { papel: 'user', partes: [...partes, ...(texto ? [{ tipo: 'texto', texto }] : [])] }); abrirResposta(c, u.id); return true; },
    async refazer(id, op) { pedidos.push(['refazer', id, op]); const c = CA.conversas.atual(); return abrirResposta(c, c.nos[id].pai); },
    async editar(id, texto, partes) { pedidos.push(['editar', id, texto, partes]); const c = CA.conversas.atual(), u = CA.conversas.adicionar(c, c.nos[id].pai, { papel: 'user', partes: [...partes, { tipo: 'texto', texto }] }); abrirResposta(c, u.id); },
    async continuar(id) { pedidos.push(['continuar', id]); const c = CA.conversas.atual(), no = c.nos[id]; no.estado = 'gerando'; g.set(c.id, no); CA.bus.emit('resposta:inicio', { conv: c, no }); },
    parar(id) { pedidos.push(['parar', id]); const no = g.get(id), c = CA.conversas.get(id); g.delete(id); no.estado = 'parado'; CA.bus.emit('resposta:fim', { conv: c, no }); },
    texto(d) { const c = CA.conversas.atual(), no = g.get(c.id), t = no.partes.find(p => p.tipo === 'texto') || (no.partes.push({ tipo: 'texto', texto: '' }), no.partes.at(-1)); t.texto += d; CA.bus.emit('resposta:delta', { conv: c, no, tipo: 'texto', delta: d }); },
    pensar(d) { const c = CA.conversas.atual(), no = g.get(c.id); no.pensamento += d; CA.bus.emit('resposta:delta', { conv: c, no, tipo: 'pensamento', delta: d }); },
    fim(extra = {}) { const c = CA.conversas.atual(), no = g.get(c.id); g.delete(c.id); Object.assign(no, { estado: 'ok' }, extra); CA.bus.emit('resposta:fim', { conv: c, no }); return no; },
    erro(codigo, mensagem, mais = {}) { const c = CA.conversas.atual(), no = g.get(c.id); g.delete(c.id); no.estado = 'erro'; no.erro = { codigo, mensagem, detalhe: mais.detalhe }; CA.bus.emit('resposta:erro', { conv: c, no, erro: { codigo, mensagem, ...mais } }); return no; }
  };
}
async function pagina(op = {}) {
  const p = await abrir({ so: PARTES, semIniciar: true, ...op }); motorFalso(p.w, p.CA); await op.preparar?.(p); await p.CA.iniciar();
  const $ = s => p.d.querySelector(s), campo = $('#campo'), agir = $('.cmp-agir');
  const escrever = t => { campo.value = t; campo.dispatchEvent(new p.w.Event('input', { bubbles: true })); };
  const tecla = (alvo, key, o = {}) => { const e = new p.w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...o }); alvo.dispatchEvent(e); return e; };
  return { ...p, $, $$: s => [...p.d.querySelectorAll(s)], campo, agir, escrever, tecla, M: p.CA.motor };
}
const quadro = p => p.espera(50);

teste('partida sem erro, tela inicial e estado do botão', async () => {
  const p = await pagina(); assert.deepEqual(p.erros, []);
  assert(p.$('#principal').classList.contains('vazia')); assert(p.$('.inicio-saudacao').textContent.trim()); assert(p.$('#rodape .inicio-ideias').childElementCount);
  assert.equal(p.agir.dataset.estado, 'onda'); assert.equal(p.agir.getAttribute('aria-label'), 'Conversar por voz');
  p.escrever('Oi'); assert.equal(p.agir.dataset.estado, 'enviar');
  const mesmo = p.agir; p.agir.click(); await quadro(p);
  assert.equal(p.agir.dataset.estado, 'parar'); assert.equal(p.$('.cmp-agir'), mesmo, 'é o mesmo botão'); assert.equal(p.campo.value, '');
  assert(!p.$('#principal').classList.contains('vazia')); assert.equal(p.$('.bolha-texto').textContent, 'Oi'); assert(p.$('.msg--ia.chegando .msg-vivo'));
  p.M.texto('Olá, **tudo bem**?'); await p.espera(() => p.$('.msg-texto strong')); assert.equal(p.$('.msg-pe', p.$('.msg--ia')).hidden, false);
  p.M.fim(); await p.espera(() => !p.$('.chegando')); assert.equal(p.agir.dataset.estado, 'onda'); assert(p.$('.msg--ia [data-acao=copiar]')); assert(p.$('.msg--ia .msg-vivo').hidden);
  assert.deepEqual(p.erros, []);
});
teste('parar mantém o parcial e oferece continuar', async () => {
  const p = await pagina(); p.escrever('Conte'); p.agir.click(); await quadro(p); p.M.texto('Era uma vez'); p.agir.click(); await quadro(p);
  assert.equal(p.M.pedidos.at(-1)[0], 'parar'); assert.match(p.$('.msg--ia .msg-texto').textContent, /Era uma vez/); assert.match(p.$('.msg-situacao').textContent, /Interrompida/);
  p.$('.msg-situacao .btn').click(); await quadro(p); assert.equal(p.M.pedidos.at(-1)[0], 'continuar'); p.M.texto(' um rei.'); await quadro(p); p.M.fim(); await p.espera(() => !p.$('.chegando'));
  assert.equal(p.$('.msg--ia .msg-texto').textContent.trim(), 'Era uma vez um rei.'); assert.equal(p.$$('.msg--ia').length, 1); assert(p.$('.msg-situacao').hidden); assert.deepEqual(p.erros, []);
});
teste('teclado: Enter, Shift+Enter, acento em composição, preferência e toque', async () => {
  const p = await pagina(); p.escrever('a');
  assert(!p.tecla(p.campo, 'Enter', { shiftKey: true }).defaultPrevented); assert(!p.tecla(p.campo, 'Enter', { isComposing: true }).defaultPrevented); assert.equal(p.M.pedidos.length, 0);
  p.CA.prefs.set('enviarEnter', false); assert(!p.tecla(p.campo, 'Enter').defaultPrevented); assert(p.tecla(p.campo, 'Enter', { ctrlKey: true }).defaultPrevented); await quadro(p); assert.equal(p.M.pedidos.length, 1);
  p.tecla(p.campo, 'Escape'); assert.equal(p.M.pedidos.at(-1)[0], 'parar');
  const t = await pagina({ toque: true, largura: 390, altura: 844 }); t.escrever('b'); assert(!t.tecla(t.campo, 'Enter').defaultPrevented, 'no toque Enter pula linha'); assert.equal(t.M.pedidos.length, 0);
});
teste('seta para cima edita a última pergunta; Esc cancela; Enter cria outra versão', async () => {
  const p = await pagina(); p.escrever('Primeira'); p.agir.click(); await quadro(p); p.M.texto('R1'); p.M.fim(); await p.espera(() => !p.$('.chegando'));
  p.tecla(p.campo, 'ArrowUp'); let c = p.$('.edita-campo'); assert.equal(c.value, 'Primeira'); p.tecla(c, 'Escape'); assert(!p.$('.edita-campo')); assert.equal(p.$('.bolha-texto').textContent, 'Primeira');
  p.tecla(p.campo, 'ArrowUp'); c = p.$('.edita-campo'); c.value = 'Segunda'; p.tecla(c, 'Enter'); await quadro(p); assert.equal(p.M.pedidos.at(-1)[2], 'Segunda');
  p.M.texto('R2'); p.M.fim(); await p.espera(() => !p.$('.chegando')); assert.equal(p.$('.bolha-texto').textContent, 'Segunda'); assert.equal(p.$('.ramo-n').textContent, '2/2');
  p.$('.ramo-bt').click(); await quadro(p); assert.equal(p.$('.bolha-texto').textContent, 'Primeira'); assert.equal(p.$('.ramo-n').textContent, '1/2'); assert.match(p.$('.msg--ia .msg-texto').textContent, /R1/); assert(p.$('.ramo-bt').disabled); assert.deepEqual(p.erros, []);
});
teste('rascunho e anexos ficam na conversa certa', async () => {
  const p = await pagina(), C = p.CA.conversas; p.escrever('A'); p.agir.click(); await quadro(p); p.M.fim({ partes: [{ tipo: 'texto', texto: 'ok' }] }); await quadro(p);
  const a = C.atual(); p.escrever('meio escrito'); p.CA.compositor.adicionarParte({ tipo: 'arquivo', nome: 'x.txt', mime: 'text/plain', texto: 'oi' }); assert.equal(p.$$('.cmp-anexo').length, 1);
  p.CA.casca.novaConversa(); await quadro(p); assert.equal(p.campo.value, ''); assert.equal(p.$$('.cmp-anexo').length, 0); p.escrever('da nova');
  await C.abrir(a.id); await quadro(p); assert.equal(p.campo.value, 'meio escrito'); assert.equal(p.$$('.cmp-anexo').length, 1);
  p.CA.casca.novaConversa(); await quadro(p); assert.equal(p.campo.value, 'da nova');
});
teste('escrever durante a resposta entra na fila e vai depois', async () => {
  const p = await pagina(); p.escrever('Um'); p.agir.click(); await quadro(p); p.M.texto('...'); p.escrever('Dois'); assert.equal(p.agir.dataset.estado, 'parar'); assert(!p.$('.cmp-depois').hidden);
  p.tecla(p.campo, 'Enter'); await quadro(p); assert.equal(p.M.pedidos.length, 1); assert.match(p.$('.cmp-fila').textContent, /Dois/); assert.equal(p.campo.value, '');
  p.M.fim(); await p.espera(() => p.M.pedidos.length === 2); assert.equal(p.M.pedidos[1][1], 'Dois'); assert(p.$('.cmp-fila').hidden);
  p.escrever('Três'); p.tecla(p.campo, 'Enter'); p.M.parar(p.CA.conversas.atual().id); await quadro(p); assert.equal(p.campo.value, 'Três', 'parou: volta para o campo');
});
teste('erro ao enviar devolve o texto', async () => {
  const p = await pagina(); p.M.falhar = true; p.escrever('Importante'); p.agir.click(); await quadro(p); assert.equal(p.campo.value, 'Importante'); assert.match(p.d.body.textContent, /Falhou de propósito/);
});
teste('cartão de erro: chave, outro modelo e contagem do limite', async () => {
  const p = await pagina(); let aberto = null; p.CA.comecar = { abrirChave: id => (aberto = id), abrirModelos: () => (aberto = 'modelos') };
  p.escrever('X'); p.agir.click(); await quadro(p); p.M.erro('chave', 'A OpenAI recusou esta chave.', { detalhe: '401 <img src=x>' }); await quadro(p);
  const s = p.$('.msg-situacao--erro'); assert.match(s.textContent, /A chave não foi aceita/); assert.match(s.textContent, /recusou esta chave/); assert(!s.querySelector('img'));
  const bt = t => p.$$('.msg-situacao--erro .btn').find(b => b.textContent.includes(t)); bt('Trocar chave').click(); assert.equal(aberto, 'openai');
  p.M.definirModelo('gemini', 'gemini-y'); await quadro(p); bt('Tentar com gemini-y').click(); await quadro(p); assert.deepEqual(p.M.pedidos.at(-1)[2], { provId: 'gemini', modelo: 'gemini-y' });
  p.M.erro('limite', 'Muitos pedidos.', { esperar: 1 }); await quadro(p); assert.match(p.$('.sit-nota').textContent, /Tento de novo em 1 s/); const n = p.M.pedidos.length; await p.espera(() => p.M.pedidos.length === n + 1); assert.equal(p.M.pedidos.at(-1)[0], 'refazer');
  p.M.erro('limite', 'Muitos pedidos.', { esperar: 1 }); await quadro(p); bt('Cancelar').click(); const m = p.M.pedidos.length; await p.espera(1300); assert.equal(p.M.pedidos.length, m, 'cancelou a contagem');
});
teste('pensamento, busca, fontes e detalhes', async () => {
  const p = await pagina(); p.escrever('X'); p.agir.click(); await quadro(p); p.M.pensar('Vamos ver'); await quadro(p); assert.match(p.$('.pensa-bt').textContent, /Pensando há/); assert(p.$('.pensa-corpo').hidden); p.$('.pensa-bt').click(); assert.match(p.$('.pensa-corpo').textContent, /Vamos ver/);
  const c = p.CA.conversas.atual(), no = c.nos[c.folha]; p.CA.bus.emit('resposta:delta', { conv: c, no, tipo: 'busca', delta: 'tempo hoje' }); assert.match(p.$('.msg-busca').textContent, /Buscando “tempo hoje”/);
  p.M.texto('Sol.'); await quadro(p); assert.match(p.$('.pensa-bt').textContent, /Pensou por/);
  p.M.fim({ fontes: [{ titulo: 'Bom', url: 'https://a.com/x' }, { titulo: 'Mau', url: 'javascript:alert(1)' }], uso: { entrada: 1000, saida: 500, custo: .01 }, criado: Date.now() }); await p.espera(() => !p.$('.chegando'));
  assert.equal(p.$$('.fonte').length, 1); assert.equal(p.$('.fonte').rel, 'noopener noreferrer'); assert.match(p.$('.msg-info').textContent, /1,5 mil tokens/); assert.match(p.$('.msg-info').textContent, /US\$/);
  p.CA.prefs.set('mostrarCusto', false); await p.espera(() => !/US\$/.test(p.$('.msg-info').textContent)); assert.deepEqual(p.erros, []);
});
teste('conversa de 500 mensagens abre só com 20 e carrega o resto', async () => {
  const p = await pagina(), C = p.CA.conversas; const nos = {}; let pai = null; for (let i = 0; i < 500; i++) { const id = 'm' + i; nos[id] = { id, pai, filhos: i < 499 ? ['m' + (i + 1)] : [], papel: i % 2 ? 'assistant' : 'user', partes: [{ tipo: 'texto', texto: 'Mensagem ' + i }], estado: 'ok', modelo: 'gpt-x', provId: 'openai', criado: i }; pai = id; }
  const c = await C.importar({ id: 'grande', titulo: 'Grande', nos, raizes: ['m0'], folha: 'm499' }); const t0 = performance.now(); await C.abrir(c.id); const ms = performance.now() - t0;
  assert.equal(p.$$('.msg').length, 20); assert(!p.$('.fio-antes').hidden); assert(ms < 1500, 'abriu em ' + ms); p.$('.fio-antes button').click(); assert.equal(p.$$('.msg').length, 40);
  const ordem = p.$$('.msg').map(m => +m.textContent.match(/Mensagem (\d+)/)[1]); assert.deepEqual(ordem, Array.from({ length: 40 }, (_, i) => 460 + i));
  const ids = Object.keys(C.atual().nos); assert(p.CA.mensagens.rolarPara(C.caminho(C.atual())[10].id)); assert(p.$('.achada')); assert.match(p.$('.achada').textContent, /Mensagem 10/); assert.equal(ids.length, 500);
});
teste('rolagem: quem sobe não é puxado e vê o botão com novidade', async () => {
  const p = await pagina(); p.escrever('X'); p.agir.click(); await quadro(p); const f = p.$('#fio'); Object.defineProperty(f, 'scrollHeight', { value: 3000, configurable: true }); Object.defineProperty(f, 'clientHeight', { value: 600, configurable: true });
  p.M.texto('a'); await p.espera(() => f.scrollTop === 2400); f.dispatchEvent(new p.w.WheelEvent('wheel', { deltaY: -80 })); f.scrollTop = 1500; f.dispatchEvent(new p.w.Event('scroll')); p.M.texto('b'); await quadro(p);
  assert.equal(f.scrollTop, 1500); assert(p.$('.ir-fim').classList.contains('a-vista')); assert.match(p.$('.ir-fim').textContent, /Resposta chegando/); p.M.fim(); await quadro(p); assert.match(p.$('.ir-fim').textContent, /1 resposta nova/);
  p.$('.ir-fim').click(); assert.equal(f.scrollTop, 2400); assert(!p.$('.ir-fim').classList.contains('a-vista'));
});
teste('só a resposta que chega muda', async () => {
  const p = await pagina(); p.escrever('A'); p.agir.click(); await quadro(p); p.M.texto('um'); p.M.fim(); await p.espera(() => !p.$('.chegando')); const velho = p.$('.msg--ia .msg-texto').firstChild;
  p.escrever('B'); p.agir.click(); await quadro(p); p.M.texto('dois'); await quadro(p); assert.equal(p.$('.msg--ia .msg-texto').firstChild, velho); assert.equal(p.$$('.ancorada').length, 1);
});
teste('colagem longa vira anexo e pode voltar a texto', async () => {
  const p = await pagina(), e = new p.w.Event('paste', { bubbles: true, cancelable: true }); e.clipboardData = { files: [], getData: () => 'x'.repeat(5000) }; p.campo.dispatchEvent(e);
  assert(e.defaultPrevented); assert.equal(p.$$('.cmp-anexo').length, 1); assert.equal(p.agir.dataset.estado, 'enviar'); [...p.d.querySelectorAll('#avisos button')].find(b => /Colar como texto/.test(b.textContent)).click(); assert.equal(p.$$('.cmp-anexo').length, 0); assert.equal(p.campo.value.length, 5000);
});
teste('ferramentas: menu do mais e chip ligado', async () => {
  const p = await pagina(); assert.equal(p.$$('.cmp-chip').length, 0); p.$('.cmp-mais').click(); const it = [...p.d.querySelectorAll('.menu-item')].find(x => /Buscar na web/.test(x.textContent)); assert(it); it.click(); await quadro(p);
  assert.equal(p.CA.conversas.atual().params.busca, true); assert.match(p.$('.cmp-chip').textContent, /Buscar na web/); p.$('.cmp-chip').click(); await quadro(p); assert.equal(p.CA.conversas.atual().params.busca, false); assert.equal(p.$$('.cmp-chip').length, 0);
});
teste('barra lateral: lembra o estado, lista e menu', async () => {
  const p = await pagina(); p.CA.casca.alternarLateral(); assert(p.$('#app').classList.contains('lat-recolhida')); assert.equal(p.CA.prefs.get('lateralAberta'), false); assert(p.$('.lat-lista').inert); p.CA.casca.alternarLateral(true); assert(!p.$('#app').classList.contains('lat-recolhida'));
  p.escrever('Oi'); p.agir.click(); await p.espera(() => p.$('.lat-conv.ativa')); p.$('.lat-conv-mais').click(); assert(p.$$('.menu-item').some(x => /Renomear/.test(x.textContent)));
});
teste('celular: voltar fecha gaveta, vista e palco antes de sair', async () => {
  const p = await pagina({ largura: 390, altura: 844, toque: true }), voltar = () => p.w.dispatchEvent(new p.w.PopStateEvent('popstate'));
  p.CA.casca.alternarLateral(); assert(p.$('#app').classList.contains('lat-aberta')); assert(p.$('#principal').inert); voltar(); assert(!p.$('#app').classList.contains('lat-aberta')); assert(!p.$('#principal').inert);
  let saiu = 0; p.CA.vistas.registrar({ id: 'v', nome: 'Tela', montar: c => { c.append('conteúdo'); return () => saiu++; } }); p.CA.casca.mostrarVista('v'); assert.equal(p.$('.topo-vista').textContent, 'Tela'); assert(p.$('#fio').hidden);
  p.CA.casca.palco.abrir({ id: 'z', titulo: 'Prévia', montar: c => c.append('p') }); assert(!p.$('#palco').hidden); voltar(); assert(p.$('#palco').hidden); assert.equal(p.CA.casca.vistaAtual(), 'v'); voltar(); assert.equal(p.CA.casca.vistaAtual(), null); assert.equal(saiu, 1); assert(!p.$('#fio').hidden); assert.deepEqual(p.erros, []);
});
teste('ajustes: duas colunas no computador, níveis no celular', async () => {
  const p = await pagina(); p.CA.casca.abrirAjustes('aparencia'); assert.equal(p.$('.aj').dataset.nivel, 'secao'); assert.equal(p.$('.aj-titulo').textContent, 'Aparência'); p.$('[data-cor=mar]').click(); assert.equal(p.d.documentElement.dataset.destaque, 'mar'); assert.equal(p.$('[data-cor=mar]').getAttribute('aria-checked'), 'true');
  p.CA.casca.abrirAjustes('conversa'); assert.equal(p.$('.aj-titulo').textContent, 'Conversa'); p.CA.casca.fecharAjustes(); await p.espera(() => !p.$('.aj'));
  const c = await pagina({ largura: 390, altura: 844, toque: true }); c.CA.casca.abrirAjustes(); assert.equal(c.$('.aj').dataset.nivel, 'lista'); c.$('[data-secao=conversa]').click(); assert.equal(c.$('.dialogo-titulo').textContent, 'Conversa');
  c.w.dispatchEvent(new c.w.PopStateEvent('popstate')); assert.equal(c.$('.aj').dataset.nivel, 'lista'); c.w.dispatchEvent(new c.w.PopStateEvent('popstate')); await c.espera(() => !c.$('.aj')); assert.deepEqual([...p.erros, ...c.erros], []);
});
teste('conversa temporária leva o texto e não perde o estado', async () => {
  const p = await pagina(); p.escrever('segredo'); p.$('.topo-temp').click(); await quadro(p); assert(p.CA.conversas.atual().temporaria); assert.equal(p.campo.value, 'segredo'); assert.equal(p.$('.topo-temp').getAttribute('aria-pressed'), 'true');
  p.agir.click(); await quadro(p); assert(!p.$('.topo-temp').hidden); assert(p.$('.topo-temp').disabled);
});

teste('com o motor e a demonstração de verdade, do envio ao fim', async () => {
  const p = await abrir({}); const { CA, d, w } = p, $ = s => d.querySelector(s); assert($('#campo'), 'página inteira montou');
  const nossos = p.erros.filter(e => /casca|compositor|mensagens/.test(e)); assert.deepEqual(nossos, []);
  CA.provedores.ligar('demo'); CA.motor.definirModelo('demo', CA.provedores.get('demo').modelosReserva[0].id); $('#campo').value = 'Oi'; $('#campo').dispatchEvent(new w.Event('input', { bubbles: true })); $('.cmp-agir').click();
  await p.espera(() => $('.msg--ia .msg-texto')?.textContent.length > 5, 8000); await p.espera(() => $('.cmp-agir').dataset.estado === 'onda', 60000); await p.espera(() => !$('.chegando'), 2000);
  assert.equal($('.msg--ia .msg-situacao').hidden, true); assert.equal(d.querySelectorAll('.msg').length, 2); assert($('.msg--ia .msg-info').textContent);
});
teste('espera do motor e avisos no nó', async () => {
  const p = await pagina(); p.escrever('X'); p.agir.click(); await quadro(p); const c = p.CA.conversas.atual(), no = c.nos[c.folha]; let pulou = 0; p.M.tentarAgora = () => pulou++;
  p.CA.bus.emit('resposta:espera', { conv: c, no, ms: 4000, tentativa: 1, erro: { codigo: 'limite' } }); assert.match(p.$('.msg-busca').textContent, /Tento de novo em 4 s/); p.$('.msg-busca .btn').click(); assert.equal(pulou, 1); assert(p.$('.msg-busca').hidden);
  no.extra = { avisos: ['Resumi o começo.'], fim: 'tamanho' }; p.M.texto('metade'); p.M.fim(); await p.espera(() => !p.$('.chegando')); assert.match(p.$('.msg-avisos').textContent, /Resumi o começo.*limite de tamanho/); assert.deepEqual(p.erros, []);
});
teste('sem chave: cartão pede para conectar', async () => {
  const p = await pagina(); p.escrever('X'); p.agir.click(); await quadro(p); const c = p.CA.conversas.atual(); c.nos[c.folha].extra = { esperaChave: true }; p.M.erro('chave', 'Conecte uma IA.'); await quadro(p); assert.match(p.$('.msg-situacao--erro').textContent, /Falta conectar uma IA/);
});

teste('com animação ligada: texto liso, ritmo e limpeza', async () => {
  const p = await pagina({ calmo: false }); p.CA.prefs.set('movimento', 'completo'); p.escrever('Oi'); p.agir.click(); await quadro(p); const longo = 'palavra 👋🏽 '.repeat(200);
  p.M.texto(longo); await p.espera(() => p.$('.msg-texto')?.textContent.length > 5); const parcial = p.$('.msg-texto').textContent.length; assert(parcial < longo.length, 'entra aos poucos'); assert(!/\ufffd/.test(p.$('.msg-texto').textContent));
  p.M.fim(); await p.espera(() => !p.$('.chegando'), 1500); assert.equal(p.$('.msg-texto').textContent.trim(), longo.trim()); assert.equal(p.$('.bolha-texto').textContent, 'Oi');
  p.CA.casca.palco.abrir({ id: 'a', titulo: 'A', montar: c => c.append('x') }); p.CA.casca.palco.fechar(); p.CA.casca.alternarLateral(); await p.espera(500); assert(p.$('#palco').hidden); assert.deepEqual(p.erros, []);
});

teste('barra recolhida: a faixa abre, animação quebrada e armazenamento cheio não prendem o menu', async () => {
  const p = await pagina(), app = p.$('#app'), rec = () => app.classList.contains('lat-recolhida'), clique = n => n.dispatchEvent(new p.w.MouseEvent('click', { bubbles: true }));
  p.CA.casca.alternarLateral(false); assert(rec()); clique(p.$('.lat-topo')); assert(!rec()); p.CA.casca.alternarLateral(false);
  clique(p.$('.lat-topo>.btn-ic')); assert(!rec(), 'o ícone abre uma vez só');
  const P = p.w.Storage.prototype, velho = P.setItem; P.setItem = () => { throw new Error('cheio'); };
  try { for (const q of [true, false, true]) { p.CA.casca.alternarLateral(); assert.equal(rec(), q); } } finally { P.setItem = velho; }
});

let ruins = 0; const so = process.argv[2];
for (const [nome, fn] of testes) { if (so && !nome.includes(so)) continue; try { await fn(); console.log('ok   ' + nome); } catch (e) { ruins++; console.log('ERRO ' + nome + '\n     ' + (e.stack || e).split('\n').slice(0, 5).join('\n     ')); } }
console.log(ruins ? ruins + ' com erro' : 'tudo certo'); process.exit(ruins ? 1 : 0);
