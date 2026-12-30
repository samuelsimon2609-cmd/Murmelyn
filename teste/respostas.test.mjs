// Ações nas respostas, com a demonstração de verdade e uma voz de mentira. Uso: node teste/respostas.test.mjs (CALMO=0 roda com as animações ligadas)
import assert from 'assert'; import fs from 'fs'; import { abrir } from './ambiente.mjs';
// só a base e as funções que este arquivo usa: as outras têm testes próprios
const SO = [...fs.readFileSync(new URL('../', import.meta.url).pathname + 'index.html', 'utf8').matchAll(/<script src="([^"]+)">/g)].map(m => m[1]).filter(s => !/\/(funcoes|estudios)\//.test(s) || /respostas|comecar/.test(s));
let ok = 0, mau = 0; const teste = async (n, f) => { try { await f(); ok++; console.log('  ok  ' + n); } catch (e) { mau++; console.log('FALHA ' + n + '\n      ' + (e.stack || e).split('\n').slice(0, 6).join('\n      ')); } };
const RESPOSTA = 'A primeira frase explica o assunto. A segunda frase traz **um exemplo** com 3 passos.\n\n' +
  '| Produto | Preço | Desde |\n|---|---|---|\n| Pão | R$ 1.234,50 | 02/03/2025 |\n| Água | R$ 9,90 | 10/01/2026 |\n| Café | R$ 25,00 | 05/12/2024 |\n| Total | R$ 1.269,40 | - |\n\n' +
  '```js\nconst a = 1;\nconst b = 2;\n```\n\nA última frase fecha a conversa com calma e sem pressa nenhuma.';

/* página com a demonstração ligada; responder troca o texto do provedor "falso" */
async function pagina(op = {}) {
  const m = { copiados: [], baixados: [], pedidos: [], falas: [] };
  const a = await abrir({ so: SO, calmo: process.env.CALMO !== '0', ...op, antes(w) {
    Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async t => { m.copiados.push(t); }, write: async l => { m.copiados.push(l[0].itens); } }, configurable: true });
    if (!op.semRico) w.ClipboardItem = class { constructor(o) { this.itens = o; } };
    if (op.realce) { m.realces = new Map(); w.CSS = { ...w.CSS, supports: () => false, escape: s => s, highlights: m.realces }; w.Highlight = class { constructor(r) { this.r = r; } }; }
    if (op.dividir) w.navigator.share = async x => { m.dividido = x; };
  } });
  const { CA } = a; Object.assign(m, a, { R: CA.respostas }); assert(m.R, 'CA.respostas publicado'); CA.prefs.set('tituloAutomatico', false); CA.demo.ritmo = Infinity;
  CA.provedores.familia('falsa', { async conversar(p) { m.pedidos.push(p); const t = m.responder ? m.responder(p) : RESPOSTA; for (const x of t.match(/[\s\S]{1,40}/g) || []) p.aoEvento({ tipo: 'texto', delta: x }); return { texto: t, fim: 'ok', uso: { entrada: 120, cache: 0, saida: 60, raciocinio: 0, custo: .0012 } }; } });
  CA.provedores.registrar({ id: 'falso', nome: 'Falso', familia: 'falsa', base: '', cors: 'ok', modelosReserva: [{ id: 'm1', nome: 'Modelo Um', tipo: 'chat', ctx: 100000 }, { id: 'm2', nome: 'Modelo Dois', tipo: 'chat', ctx: 100000 }] });
  CA.chaves.set('falso', 'sk-segredo-muito-secreto-123'); CA.motor.definirModelo('falso', 'm1');
  // voz de mentira: guarda o pedido e deixa o teste andar frase a frase
  CA.voz.falar = (texto, o) => { m.falas.filter(f => !f.fechou).forEach(f => f.parar()); const l = { texto, o, linhas: texto.split('\n'), n: 0, parar() { if (l.fechou) return; l.fechou = true; o.aoFim?.({ completo: false }); }, passo() { if (l.fechou) return; if (l.n >= l.linhas.length) { l.fechou = true; return o.aoFim?.({ completo: true }); } o.aoFrase?.({ texto: l.linhas[l.n], indice: l.n }); l.n++; } }; m.falas.push(l); return l; };
  CA.util.baixar = (nome, t, tipo) => m.baixados.push({ nome, t, tipo });
  m.enviar = async t => { const r = await CA.motor.enviar({ texto: t }), no = await r.fim; await a.espera(() => m.art(no) && !m.art(no).classList.contains('chegando')); return no; };
  m.art = no => CA.mensagens.elementoDe(no.id); m.conv = () => CA.conversas.atual(); m.bt = (no, id) => m.art(no).querySelector(`[data-acao="${id}"]`);
  m.itens = () => [...m.d.querySelectorAll('.menu-item')]; m.clicar = nome => { const b = m.itens().reverse().find(x => x.querySelector('.menu-nome').textContent === nome); assert(b, 'item de menu: ' + nome + ' em ' + m.itens().map(x => x.textContent)); b.click(); };
  m.fim = () => { m.R.pararDeOuvir(); assert.deepEqual(a.erros, []); a.dom.window.close(); }; return m;
}

await teste('refazer: cada opção cria uma irmã, com a instrução certa e o mesmo modelo', async () => {
  const m = await pagina(), no = await m.enviar('oi'); m.CA.motor.definirModelo('falso', 'm2');
  m.bt(no, 'refazer-opcoes').click(); assert.deepEqual(m.itens().map(i => i.querySelector('.menu-nome').textContent), ['Tentar de novo', 'Mais curta', 'Mais detalhada', 'Mais simples', 'Outro tom', 'Com outro modelo', 'Com instrução']);
  m.clicar('Mais curta'); await m.espera(() => m.pedidos.length === 2 && !m.CA.motor.gerando(m.conv().id));
  const irmas = m.CA.conversas.irmaos(m.conv(), no.id).ids; assert.equal(irmas.length, 2); const nova = m.conv().nos[irmas[1]]; assert.equal(nova.modelo, 'm1'); assert.equal(nova.extra.ajuste.nome, 'Mais curta');
  assert.match(m.pedidos[1].mensagens.at(-1).partes[0].texto, /bem mais curta/); assert.equal(m.pedidos[1].mensagens.at(-2).papel, 'assistant');
  await m.espera(() => m.bt(nova, 'refazer-opcoes')); m.bt(nova, 'refazer-opcoes').click(); m.clicar('Com outro modelo'); await m.espera(() => m.itens().some(i => /Modelo Dois/.test(i.textContent))); m.itens().find(i => /Modelo Dois/.test(i.textContent)).click();
  await m.espera(() => m.pedidos.length === 3 && !m.CA.motor.gerando(m.conv().id)); assert.equal(m.pedidos[2].modelo, 'm2'); assert.equal(m.CA.conversas.irmaos(m.conv(), no.id).ids.length, 3); m.fim();
});
await teste('refazer com instrução escrita e escolhendo na janela de modelos', async () => {
  const m = await pagina(), no = await m.enviar('oi'); m.bt(no, 'refazer-opcoes').click(); m.clicar('Com instrução'); const campo = await m.espera(() => m.d.querySelector('dialog textarea')); campo.value = 'fale de barcos'; campo.dispatchEvent(new m.w.Event('input', { bubbles: true }));
  [...m.d.querySelectorAll('dialog .btn--principal')].at(-1).click(); await m.espera(() => m.pedidos.length === 2 && !m.CA.motor.gerando(m.conv().id)); assert.match(m.pedidos[1].mensagens.at(-1).partes[0].texto, /^fale de barcos/);
  let op; m.CA.comecar.abrirModelos = (a, o) => { op = o; }; m.CA.prefs.set('recentes', []); const n2 = m.conv().nos[m.conv().folha]; m.bt(n2, 'refazer-opcoes').click(); m.clicar('Com outro modelo'); assert.equal(op.marcado.modelo, 'm1');
  op.aoEscolher('falso', 'm2'); await m.espera(() => m.pedidos.length === 3 && !m.CA.motor.gerando(m.conv().id)); assert.equal(m.pedidos[2].modelo, 'm2'); assert.equal(m.CA.motor.modelo().modelo, 'm1', 'o modelo da conversa não muda'); m.fim();
});
await teste('ouvir: marca a frase, pula, pausa, volta, muda a velocidade e fecha no fim', async () => {
  const m = await pagina({ realce: true }), no = await m.enviar('oi'); m.bt(no, 'ouvir').click(); const tocador = m.art(no).querySelector('.msg-extra .rsp-ouvir'); assert(tocador); assert.equal(m.bt(no, 'ouvir').getAttribute('aria-label'), 'Parar de ouvir');
  const f = m.falas[0]; f.passo(); assert.match(m.realces.get('rsp-lendo').r.toString(), /^A primeira frase explica o assunto$/); f.passo(); assert.match(m.realces.get('rsp-lendo').r.toString(), /^A segunda frase traz um exemplo com 3 passos$/); assert.equal(m.R.ouvindo().frase, 1);
  tocador.querySelector('[aria-label="Pausar"]').click(); assert.equal(m.R.ouvindo().estado, 'pausado'); assert(f.fechou); assert(tocador.isConnected, 'pausar não fecha');
  tocador.querySelector('[aria-label="Continuar"]').click(); assert.match(m.falas[1].texto, /^A segunda frase/); m.falas[1].passo(); m.R.velocidade(1.5); assert.equal(m.falas[2].o.vel, 1.5); assert.match(m.falas[2].texto, /^A segunda frase/); assert.equal(tocador.querySelector('.rsp-vel').textContent, '1,5×');
  m.falas[2].passo(); tocador.querySelector('[aria-label="Pular frase"]').click(); assert.equal(m.R.ouvindo().frase, 2); assert(tocador.isConnected);
  const trilho = tocador.querySelector('.trilho'); trilho.value = m.R.ouvindo().total - 1; trilho.dispatchEvent(new m.w.Event('change')); m.falas.at(-1).passo(); assert.match(m.realces.get('rsp-lendo').r.toString(), /^A última frase fecha/); m.falas.at(-1).passo();
  await m.espera(() => !tocador.isConnected); assert.equal(m.R.ouvindo(), null); assert.equal(m.realces.size, 0); assert.equal(m.bt(no, 'ouvir').getAttribute('aria-label'), 'Ouvir'); m.fim();
});
await teste('ouvir: outra resposta, outra voz ou outra conversa param a primeira', async () => {
  const m = await pagina(), a = await m.enviar('um'), b = await m.enviar('dois'); m.bt(a, 'ouvir').click(); m.falas[0].passo(); assert(m.art(a).querySelector('.rsp-lendo'), 'sem CSS.highlights marca o parágrafo'); m.bt(b, 'ouvir').click(); await m.espera(() => m.d.querySelectorAll('.rsp-ouvir').length === 1);
  assert(m.art(b).querySelector('.rsp-ouvir')); assert(!m.art(a).querySelector('.rsp-lendo')); m.CA.voz.falar('outra coisa', {}); await m.espera(() => !m.d.querySelector('.rsp-ouvir'));
  m.bt(b, 'ouvir').click(); m.CA.conversas.nova(); await m.espera(() => !m.R.ouvindo()); m.fim();
});
await teste('ouvir de verdade: o cortador do app devolve uma frase por linha, sem recortar', async () => {
  const m = await pagina(), F = m.CA.voz.Frases, corta = (t, o) => { const f = new F(o); return [...f.juntar(t), ...f.terminar()]; }, no = await m.enviar('oi'); m.R.ouvir(no, m.conv()); const linhas = m.falas[0].linhas; assert(linhas.length >= 4); assert.deepEqual(corta(m.falas[0].texto, m.falas[0].o.frases), linhas); m.fim();
});
await teste('voto: guarda, tira, pede motivo, refaz corrigindo e entra no ranking', async () => {
  const m = await pagina(), no = await m.enviar('oi'); let votos = 0; m.CA.bus.on('voto', () => votos++); let animou = null; m.CA.mov.votar = b => { animou = b; };
  m.bt(no, 'joinha').click(); assert.equal(no.voto, 1); assert.equal(m.bt(no, 'joinha').getAttribute('aria-pressed'), 'true'); assert.equal(animou, m.bt(no, 'joinha'), 'anima o botão já redesenhado'); assert.match(m.d.querySelector('#avisos').textContent, /só neste navegador/);
  m.bt(no, 'desjoinha').click(); assert.equal(no.voto, -1); assert.equal(m.bt(no, 'joinha').getAttribute('aria-pressed'), 'false'); const pop = m.d.querySelector('.rsp-motivo'); assert(pop); const refaz = [...pop.querySelectorAll('.btn')].at(-1); assert(refaz.disabled);
  [...pop.querySelectorAll('.chip')].find(c => c.textContent === 'Tem erro').click(); assert.deepEqual(no.extra.motivo.itens, ['Tem erro']); assert(!refaz.disabled); refaz.click(); await m.espera(() => m.pedidos.length === 2 && !m.CA.motor.gerando(m.conv().id)); assert.match(m.pedidos[1].mensagens.at(-1).partes[0].texto, /Havia erro/);
  assert.doesNotMatch(JSON.stringify(m.pedidos[1].mensagens), /Tem erro|"voto"/); const n2 = m.conv().nos[m.conv().folha]; await m.espera(() => m.bt(n2, 'joinha')); m.bt(n2, 'joinha').click(); const r = m.R.ranking(); assert.deepEqual([r[0].bons, r[0].ruins, r[0].nome], [1, 1, 'Modelo Um']);
  m.bt(n2, 'joinha').click(); assert.equal(n2.voto, 0); assert.equal(m.R.ranking()[0].total, 1); assert.equal(votos, 4); m.R.abrirRanking(); assert.match(m.d.querySelector('.rsp-ranking').textContent, /Modelo Um.*0%/s); m.fim();
});
await teste('favoritar: estrela aparece na barra, lista abre a conversa certa, dá para desfazer', async () => {
  const m = await pagina(), no = await m.enviar('oi'); assert(!m.bt(no, 'favorita')); m.bt(no, 'mais').click(); m.clicar('Favoritar'); assert(no.favorita); assert.equal(m.bt(no, 'favorita').getAttribute('aria-pressed'), 'true'); const de = m.conv().id;
  m.CA.conversas.nova(); let foi; const antes = m.CA.mensagens.rolarPara; m.CA.mensagens.rolarPara = id => { foi = id; return antes(id); }; m.R.abrirFavoritas(); m.d.querySelector('dialog .lista-alvo').click(); await m.espera(() => foi === no.id); assert.equal(m.conv().id, de);
  m.bt(no, 'favorita').click(); assert(!no.favorita); [...m.d.querySelectorAll('.aviso-acao')].find(b => b.textContent === 'Desfazer').click(); assert(no.favorita); m.fim();
});
await teste('ramificar leva só até aqui e deixa voltar', async () => {
  const m = await pagina(), a = await m.enviar('um'); await m.enviar('dois'); const de = m.conv(); m.bt(a, 'mais').click(); m.clicar('Continuar em outra conversa'); await m.espera(() => m.conv().id !== de.id); assert.equal(m.CA.conversas.caminho(m.conv()).length, 2); assert.equal(m.CA.conversas.caminho(de).length, 4);
  const v = await m.espera(() => [...m.d.querySelectorAll('.aviso-acao')].find(b => /original/.test(b.textContent))); v.click(); await m.espera(() => m.conv().id === de.id); m.fim();
});
await teste('copiar como: formatação, texto, markdown e só o código; submenu por mensagem', async () => {
  const m = await pagina({ dividir: true }), no = await m.enviar('oi'); m.responder = () => 'Sem bloco nenhum aqui.'; const b = await m.enviar('dois');
  m.bt(no, 'mais').click(); m.clicar('Copiar como'); await m.espera(() => m.itens().some(i => i.textContent === 'Só o código')); m.clicar('Só o código'); await m.espera(() => m.copiados.length === 1); assert.equal(m.copiados[0], 'const a = 1;\nconst b = 2;');
  await m.R.copiarComo(no, 'html'); const html = await m.copiados[1]['text/html'].text?.() ?? ''; if (html) { assert.match(html, /<table>/); assert.match(html, /<strong>um exemplo<\/strong>/); assert.doesNotMatch(html, /<button|class=|<svg|figcaption/); }
  const d = m.R._teste.htmlDe(RESPOSTA).innerHTML; assert.match(d, /<pre><code>const a = 1;/); assert.doesNotMatch(d, /<button|class=|<svg|figcaption/);
  await m.R.copiarComo(no, 'texto'); assert.doesNotMatch(m.copiados[2], /\*\*|```/); await m.R.copiarComo(no, 'markdown'); assert.equal(m.copiados[3], RESPOSTA);
  m.bt(b, 'mais').click(); m.clicar('Copiar como'); await m.espera(() => m.itens().some(i => i.textContent === 'Markdown')); assert(!m.itens().some(i => i.textContent === 'Só o código')); m.CA.ui.fecharCamadas();
  m.bt(b, 'mais').click(); m.clicar('Compartilhar'); await m.espera(() => m.dividido); assert.match(m.dividido.text, /Sem bloco/); m.fim();
});
await teste('traduzir no lugar: chega aos poucos, alterna, sobrevive a fechar e abrir', async () => {
  const m = await pagina(), no = await m.enviar('oi'); m.responder = () => 'The **first** sentence.'; m.bt(no, 'mais').click(); m.clicar('Traduzir'); await m.espera(() => m.itens().some(i => i.textContent === 'Inglês')); m.clicar('Inglês'); assert.match(m.art(no).querySelector('.rsp-trad-barra').textContent, /Traduzindo para inglês/);
  await m.espera(() => /Traduzido para inglês/.test(m.art(no).textContent)); assert.equal(m.pedidos[1].params.tarefa, 'traduzir'); const vis = () => [...m.art(no).querySelectorAll('.msg-texto')].filter(x => !x.hidden).map(x => x.textContent).join('|'); assert.match(vis(), /^The first sentence/); assert.equal(m.CA.conversas.textoDe(no), RESPOSTA, 'o original fica intacto');
  const bt = t => [...m.art(no).querySelectorAll('.rsp-trad-barra button')].find(b => b.textContent === t); bt('Ver original').click(); assert.match(vis(), /A primeira frase/); bt('Ver em inglês').click(); await m.espera(() => /^The first/.test(vis())); assert.equal(m.pedidos.length, 2, 'não paga de novo');
  const id = m.conv().id; m.CA.conversas.nova(); await m.CA.conversas.abrir(id); assert.match(vis(), /^The first/); m.R.ouvir(no, m.conv()); assert.match(m.falas[0].texto, /^The first/); m.fim();
});
await teste('traduzir: parar e falha voltam ao original', async () => {
  const m = await pagina(), no = await m.enviar('oi'); m.responder = () => { throw new m.CA.ErroIA('saldo', 'A conta está sem crédito.'); }; await m.R.traduzir(no, m.conv(), 'en'); assert(!m.art(no).querySelector('.rsp-trad-barra')); assert(![...m.art(no).querySelectorAll('.msg-texto')].some(x => x.hidden)); assert.match(m.d.querySelector('#avisos').textContent, /sem crédito/); m.fim();
});
await teste('resumir: abre embaixo, fecha, reabre sem gastar', async () => {
  const m = await pagina(); m.responder = () => 'Palavra comprida. '.repeat(60); const no = await m.enviar('oi'); m.responder = () => 'Em resumo, é isso.'; await m.R.resumir(no, m.conv()); const cx = () => m.art(no).querySelector('.rsp-resumo'); assert.match(cx().textContent, /ResumoEm resumo, é isso/);
  cx().querySelector('button').click(); await m.espera(() => !cx()); await m.R.resumir(no, m.conv()); assert(cx()); assert.equal(m.pedidos.length, 2); assert.notEqual(no.extra.resumo, 'Em resumo, é isso.', 'não encosta no resumo do motor'); m.fim();
});
await teste('detalhes: números, contexto e pedido sem a chave', async () => {
  const m = await pagina(), no = await m.enviar('minha chave é sk-segredo-muito-secreto-123 viu'); m.bt(no, 'mais').click(); m.clicar('Detalhes'); const d = m.d.querySelector('dialog.rsp-detalhes'); assert.match(d.textContent, /Modelo Um/); assert.match(d.textContent, /US\$ 0,0012/); assert.match(d.textContent, /tokens de \d+ mil possíveis/);
  const cx = d.querySelector('details'); cx.open = true; cx.dispatchEvent(new m.w.Event('toggle')); const t = await m.espera(() => { const x = d.querySelector('.rsp-pedido').textContent; return x.startsWith('{') && x; }); const o = JSON.parse(t); assert.equal(o.modelo, 'm1'); assert.equal(o.mensagens[0].papel, 'user'); assert(o.sistema.length > 100); assert.doesNotMatch(t, /segredo/); m.fim();
});
await teste('sugestões: ligadas na demonstração, só na última, somem ao digitar e enviam ao tocar', async () => {
  const m = await pagina(); m.CA.motor.definirModelo('demo', m.CA.provedores.get('demo').modelosReserva[0].id); m.CA.provedores.ligar?.('demo'); const a = await m.enviar('faça um site de restaurante'); assert.equal(a.provId, 'demo'); const cx = await m.espera(() => m.art(a).querySelector('.rsp-sugestoes')); const chips = [...cx.querySelectorAll('.chip')]; assert.equal(chips.length, 3); assert.equal(cx.previousElementSibling.className.split(' ')[0], 'msg-pe', 'embaixo das ações');
  m.CA.compositor.definirTexto('estou escre'); await m.espera(() => cx.classList.contains('recuada')); assert(cx.inert); m.CA.compositor.definirTexto(''); await m.espera(() => !cx.classList.contains('recuada'));
  const t = chips[0].textContent; chips[0].click(); await m.espera(() => m.CA.conversas.caminho(m.conv()).length === 4); assert.equal(m.CA.conversas.textoDe(m.CA.conversas.caminho(m.conv())[2]), t); assert(!m.art(a).querySelector('.rsp-sugestoes'));
  await m.espera(() => m.d.querySelector('.rsp-sugestoes')); assert.equal(m.d.querySelectorAll('.rsp-sugestoes').length, 1); m.d.querySelector('.rsp-sug-x').click(); [...m.d.querySelectorAll('.aviso-acao')].find(b => /todas/.test(b.textContent)).click(); assert.equal(m.CA.prefs.get('sugestoes'), false); m.fim();
});
await teste('sugestões: desligadas em provedor pago até a pessoa ligar; quem digita não é interrompido', async () => {
  const m = await pagina(); const a = await m.enviar('oi'); await m.espera(60); assert.equal(m.pedidos.length, 1, 'nenhum pedido escondido'); m.responder = p => p.params.tarefa === 'sugestoes' ? '```json\n["Quanto custa?","oi","Quanto custa?","Mostre em tabela","E no celular?","Quarta"]\n```' : RESPOSTA;
  const caixa = m.d.createElement('div'); m.CA.ajustes.get('respostas').montar(caixa); const chave = caixa.querySelector('input[role=switch]'); assert(!chave.checked); chave.checked = true; m.CA.compositor.definirTexto('escrevendo'); chave.dispatchEvent(new m.w.Event('change'));
  const cx = await m.espera(() => m.art(a).querySelector('.rsp-sugestoes')); assert(cx.classList.contains('recuada')); assert.deepEqual([...cx.querySelectorAll('.chip')].map(c => c.textContent), ['Quanto custa?', 'Mostre em tabela', 'E no celular?']); assert.equal(m.pedidos[1].params.tarefa, 'sugestoes'); m.fim();
});
await teste('tabela: ordena preço, data e texto com o total no fim; TSV e CSV; tela cheia', async () => {
  const m = await pagina(), no = await m.enviar('oi'), t = m.art(no).querySelector('.rsp-tabela table'), col = i => [...t.tBodies[0].rows].map(r => r.cells[i].textContent), th = i => t.querySelectorAll('th')[i], b = i => th(i).querySelector('.rsp-ord');
  b(1).click(); assert.deepEqual(col(0), ['Água', 'Café', 'Pão', 'Total']); assert.equal(th(1).getAttribute('aria-sort'), 'ascending'); b(1).click(); assert.deepEqual(col(0), ['Pão', 'Café', 'Água', 'Total']); b(1).click(); assert.deepEqual(col(0), ['Pão', 'Água', 'Café', 'Total']); assert(!th(1).hasAttribute('aria-sort'));
  b(2).click(); assert.deepEqual(col(0), ['Café', 'Pão', 'Água', 'Total']); b(0).click(); assert.deepEqual(col(0), ['Água', 'Café', 'Pão', 'Total']); assert(!th(2).hasAttribute('aria-sort'));
  const f = n => m.art(no).querySelector(`.rsp-tab-barra [aria-label="${n}"]`); f('Copiar para planilha').click(); await m.espera(() => m.copiados.length); assert.equal(m.copiados[0].split('\n')[1], 'Água\tR$ 9,90\t10/01/2026'); f('Baixar em CSV').click(); assert.match(m.baixados[0].nome, /^tabela.*\.csv$/); assert(m.baixados[0].t.startsWith('\ufeffProduto;Preço;Desde\r\n'));
  f('Ver em tela cheia').click(); const g = m.d.querySelector('.rsp-tab-cheia table'); assert.equal(g.querySelectorAll('.rsp-ord').length, 3); assert.equal(g.querySelectorAll('th svg').length, 3); g.querySelector('.rsp-ord').click(); assert.equal(g.tBodies[0].rows[0].cells[0].textContent, 'Água'); m.fim();
});
await teste('números, datas e fórmulas de planilha', async () => {
  const m = await pagina(), { numero, data, blocosDe } = m.R._teste; for (const [s, v] of [['R$ 1.234,56', 1234.56], ['1,234.56', 1234.56], ['12%', 12], ['-4', -4], ['3,5 mil', 3500], ['1.500', 1500], ['US$ 0,10', .1], ['10 km', 10], ['abc', null], ['1.2.3', null], ['', null]]) assert.equal(numero(s), v, s);
  assert(data('02/03/2025') < data('10/01/2026')); const t = m.d.createElement('table'); t.innerHTML = '<tr><td>=HYPERLINK("x")</td><td>-5</td><td>+soma</td><td>a;"b"</td></tr>'; assert.equal(m.R.tabelaPara(t, 'csv'), '"\'=HYPERLINK(""x"")";-5;\'+soma;"a;""b"""'); assert.deepEqual(blocosDe('a\n```js\nx\n```\nb\n```\ny\nz'), ['x', 'y\nz']); m.fim();
});
await teste('código: conta linhas e baixa com o nome certo', async () => {
  const m = await pagina(), no = await m.enviar('oi'), f = m.art(no).querySelector('figure.codigo'); assert.equal(f.querySelector('.rsp-linhas').textContent, '2 linhas'); f.querySelector('[aria-label="Baixar arquivo"]').click(); assert.deepEqual([m.baixados[0].nome, m.baixados[0].t], ['codigo.js', 'const a = 1;\nconst b = 2;']); m.fim();
});
await teste('mapa: botão aparece com 4 perguntas, mostra as versões e pula de ramo', async () => {
  const m = await pagina(), bt = m.d.querySelector('.rsp-bt-mapa'); assert(bt.hidden); const nos = []; for (const t of ['um', 'dois', 'três']) nos.push(await m.enviar(t)); assert(bt.hidden); nos.push(await m.enviar('quatro')); await m.espera(() => !bt.hidden);
  const c = m.conv(), q2 = c.nos[nos[1].pai]; await (await m.CA.motor.editar(q2.id, 'dois corrigido', [])).fim; await m.espera(() => m.R.mapa().length === 2); let l = m.R.mapa(); assert.deepEqual(l.map(x => x.texto), ['um', 'dois corrigido']); assert.deepEqual(l[1].versoes.map(v => v.texto), ['dois']);
  await (await m.CA.motor.refazer(c.folha, {})).fim; l = m.R.mapa(); assert.equal(l[1].versoes.length, 2); assert.match(l[1].versoes[1].texto, /^Modelo Um: A primeira frase/); assert(l.some(x => x.atual));
  m.R.abrirMapa(); const cx = m.d.querySelector('.rsp-mapa'); assert.equal(cx.querySelectorAll('.rsp-mapa-perg').length, 2); [...cx.querySelectorAll('.rsp-mapa-ramo')].find(b => b.textContent === 'dois').click(); await m.espera(() => m.R.mapa().length === 4); assert(m.art(q2)); m.fim();
});
await teste('celular: as ações abrem como folha e nada quebra em 360', async () => {
  const m = await pagina({ largura: 360, altura: 640, toque: true }), no = await m.enviar('oi'); m.bt(no, 'refazer-opcoes').click(); assert(m.d.querySelector('dialog .menu-folha')); m.clicar('Outro tom'); await m.espera(() => m.itens().some(i => i.textContent === 'Mais formal')); m.clicar('Mais formal'); await m.espera(() => m.pedidos.length === 2); await m.espera(() => !m.CA.motor.gerando(m.conv().id)); m.R.abrirMapa(); assert(m.d.querySelector('dialog .rsp-mapa')); m.fim();
});
console.log(`\n${ok} passaram, ${mau} falharam`); process.exit(mau ? 1 : 0);
