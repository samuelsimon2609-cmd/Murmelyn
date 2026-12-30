// Primeira vez, chaves e escolha de modelo. Provedores de verdade falando com o servidor falso. Rode: node teste/comecar.test.mjs
import assert from 'assert'; import fs from 'fs'; import { abrir } from './ambiente.mjs'; import { iniciar } from './servidor-falso.mjs';
const srv = await iniciar(), testes = [], teste = (nome, fn) => testes.push([nome, fn]);
const K = { groq: 'gsk_' + 'a1B2c3D4'.repeat(6), gemini: 'AIza' + 'Sy12345678'.repeat(3) + 'abcde', or: 'sk-or-v1-' + 'ab12'.repeat(16), sk: 'sk-' + 'Zz9'.repeat(14), deep: 'sk-' + '0a1b2c3d'.repeat(4) };
// das outras funções nada entra aqui: cada uma tem o seu teste
const BASE = [...fs.readFileSync(new URL('../', import.meta.url).pathname + 'index.html', 'utf8').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]).filter(f => !/\/(funcoes|estudios)\//.test(f) || f.endsWith('/comecar.js'));
async function pagina(op = {}) {
  srv.usar(''); const p = await abrir({ fetch: srv.fetch, so: BASE, ...op }), $ = (s, b = p.d) => b.querySelector(s), $$ = (s, b = p.d) => [...b.querySelectorAll(s)];
  const tecla = (alvo, key, o = {}) => { const e = new p.w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...o }); alvo.dispatchEvent(e); return e; };
  const digitar = (i, t) => { i.value = t; i.dispatchEvent(new p.w.Event('input', { bubbles: true })); };
  const colar = (i, t) => { i.dispatchEvent(new p.w.Event('paste', { bubbles: true })); digitar(i, t); };
  const botao = (t, b) => $$('button,a.btn', b).find(x => x.textContent.trim() === t), campoChave = () => $('.cmc-campo .entrada');
  const mandar = async t => { $('#campo').value = t; $('#campo').dispatchEvent(new p.w.Event('input', { bubbles: true })); return p.CA.compositor.enviar(); };
  return { ...p, $, $$, tecla, digitar, colar, botao, campoChave, mandar, C: p.CA.comecar, texto: s => $(s)?.textContent || '' };
}
const semErro = p => assert.deepEqual(p.erros.filter(e => !/\[enviar\]/.test(e)), []);

teste('sem chave o chat abre livre; mandar guarda a mensagem, abre a janela e a chave colada envia', async () => {
  const p = await pagina(); assert(!p.$('dialog[open]'), 'nada bloqueia a primeira tela');
  await p.mandar('Oi, tudo bem?'); await p.espera(() => p.$('.cmc-dialogo'));
  assert.match(p.texto('.cmc-dialogo .dialogo-descricao'), /guardada/); assert.equal(p.$('.bolha-texto').textContent, 'Oi, tudo bem?'); assert.equal(p.campoChave().type, 'password');
  p.colar(p.campoChave(), '  export GROQ_API_KEY="' + K.groq + '"\n'); assert.match(p.texto('.cmc-estado'), /Testando na Groq/); assert.equal(p.texto('.cmc-lugar'), 'Gr');
  await p.espera(() => /Funcionou, \d+ modelos?/.test(p.texto('.cmc-estado'))); assert.equal(p.CA.chaves.get('groq'), K.groq); assert.equal(p.CA.chaves.modo('groq'), 'aparelho');
  assert.equal(p.CA.motor.modelo().provId, 'groq'); assert(!p.$('.cmc-dialogo').innerHTML.includes(K.groq)); assert.equal(p.campoChave().value, '•••• ' + K.groq.slice(-4));
  await p.espera(() => p.CA.conversas.atual().nos[p.CA.conversas.atual().folha].estado === 'ok', 5000); await p.espera(() => /Olá, ação/.test(p.texto('.msg--ia .msg-texto'))); assert.equal(p.$$('.msg--ia').length, 1);
  await p.espera(() => !p.$('.cmc-dialogo'), 4000); semErro(p);
});
teste('chave de mais de um provedor pergunta antes de mandar a chave a alguém', async () => {
  const p = await pagina(), n = srv.pedidos.length; p.C.abrir(); p.colar(p.campoChave(), K.sk); await p.espera(30);
  assert.equal(srv.pedidos.length, n, 'nenhum pedido saiu'); const ids = p.$$('.cmc-qual').map(b => b.dataset.prov); assert(ids.includes('openai') && ids.includes('moonshot'));
  p.$('.cmc-qual[data-prov=openai]').click(); await p.espera(() => /Funcionou/.test(p.texto('.cmc-estado'))); assert(p.CA.chaves.tem('openai')); assert(!p.CA.chaves.tem('moonshot')); semErro(p);
});
teste('digitar à mão não testa sozinho; chave curta e endereço têm resposta própria', async () => {
  const p = await pagina(), n = srv.pedidos.length; p.C.abrir(); const c = p.campoChave();
  p.digitar(c, K.gemini); await p.espera(30); assert.equal(srv.pedidos.length, n); assert.equal(p.texto('.cmc-lugar'), 'Ge'); assert(p.botao('Testar a chave'));
  p.colar(c, 'abc'); assert.match(p.texto('.cmc-campo .campo-erro'), /curta/); p.colar(c, 'http://localhost:9999/v1'); p.botao('Cadastrar servidor').click(); await p.espera(() => p.$$('.dialogo-titulo').some(x => /Adicionar servidor/.test(x.textContent)));
  assert(p.$$('.entrada').some(i => i.value === 'http://localhost:9999/v1')); semErro(p);
});
teste('chave recusada explica e deixa trocar; sem crédito dá para guardar assim mesmo', async () => {
  const p = await pagina(); p.C.abrir(); srv.usar('chave'); p.colar(p.campoChave(), K.groq); await p.espera(() => p.$('.cmc-campo [aria-invalid=true]'));
  assert.match(p.texto('.cmc-campo .campo-erro'), /recusou esta chave/); assert(!p.CA.chaves.tem('groq')); assert.equal(p.botao('Abrir a página de chaves', p.$('.cmc-estado')).getAttribute('href'), 'https://console.groq.com/keys'); assert(!p.botao('Guardar mesmo assim'));
  srv.usar(''); const f = p.w.fetch; p.w.fetch = async () => new Response(JSON.stringify({ error: { message: 'Insufficient Balance' } }), { status: 402 }); p.colar(p.campoChave(), K.groq); await p.espera(() => p.botao('Guardar mesmo assim')); assert.match(p.texto('.cmc-campo .campo-erro'), /sem crédito/); p.w.fetch = f; p.botao('Guardar mesmo assim').click(); await p.espera(() => p.CA.chaves.tem('groq')); assert.match(p.texto('.cmc-estado'), /Chave guardada/); assert.equal(p.CA.motor.modelo().modelo, 'openai/gpt-oss-120b'); semErro(p);
});
teste('só nesta aba não toca no armazenamento; Gemini começa no modelo de maior cota', async () => {
  const p = await pagina(); p.C.abrir(); p.$$('.cmc-guarda input')[1].click(); assert.match(p.texto('.cmc-guarda'), /Some quando/); p.colar(p.campoChave(), K.gemini); await p.espera(() => p.$('.cmc-regras')); assert(!p.CA.chaves.tem('gemini'), 'guardou antes de confirmar'); p.botao('É o meu caso, continuar').click(); await p.espera(() => p.CA.chaves.tem('gemini'));
  assert.equal(p.CA.chaves.modo('gemini'), 'aba'); for (let i = 0; i < p.w.localStorage.length; i++) assert(!p.w.localStorage.getItem(p.w.localStorage.key(i)).includes(K.gemini)); assert.equal(p.CA.motor.modelo().modelo, 'gemini-3.5-flash-lite'); semErro(p);
});
teste('não tenho chave: caminhos com passos e link; demonstração envia a mensagem que esperava', async () => {
  const p = await pagina(); await p.mandar('oi'); await p.espera(() => p.$('.cmc-dialogo'));
  p.$('.cmc-sem>.cmc-dobra-cab').click(); assert.deepEqual(p.$$('[data-caminho]').map(x => x.dataset.caminho), ['openrouter', 'groq', 'gemini', 'deepseek']);
  for (const x of p.$$('[data-caminho]')) { x.querySelector('button').click(); assert.equal(x.querySelector('a.btn').getAttribute('href'), p.CA.provedores.get(x.dataset.caminho).linkChave); assert(x.querySelectorAll('li').length >= 3); } assert.equal(p.$$('[data-caminho]>.cmc-dobra-cab[aria-expanded=true]').length, 1, 'uma dobra por vez');
  p.botao('Ver a demonstração').click(); await p.espera(() => p.CA.motor.modelo().provId === 'demo'); await p.espera(() => p.CA.conversas.atual().nos[p.CA.conversas.atual().folha].estado === 'ok', 9000); assert(p.texto('.msg--ia .msg-texto').length > 5);
  p.C.abrir(); p.colar(p.campoChave(), K.groq); await p.espera(() => p.CA.motor.modelo().provId === 'groq'); semErro(p);
});
teste('chave de outro provedor na janela de um só; provedor já em uso não perde o modelo', async () => {
  const p = await pagina({ ls: { 'murmelyn:k:groq': K.groq } }); p.CA.motor.definirModelo('groq', 'openai/gpt-oss-20b');
  p.C.abrirChave('openai'); assert.match(p.texto('.cmc-dialogo .dialogo-titulo'), /Conectar OpenAI/); p.colar(p.campoChave(), K.or); assert.match(p.texto('.cmc-estado'), /Esta chave é do OpenRouter/);
  await p.espera(() => p.CA.chaves.tem('openrouter')); assert(!p.CA.chaves.tem('openai')); assert.equal(p.CA.motor.modelo().modelo, 'openai/gpt-oss-20b'); assert.match(p.texto('.cmc-segue'), /continua o mesmo/); semErro(p);
});
teste('Ajustes > Chaves: grupos, busca, testar, remover com volta e selo de acesso', async () => {
  const p = await pagina({ ls: { 'murmelyn:k:groq': K.groq } }); p.C.verChaves('groq'); await p.espera(() => p.$('.cmk-lista'));
  const g = id => p.$(`[data-grupo=${id}]`), l = id => p.$(`.cmk-linha[data-prov=${id}]`); assert(g('conectados').contains(l('groq'))); assert(g('gratis').contains(l('gemini'))); assert(g('pagos').contains(l('openai'))); assert(g('local').contains(l('ollama'))); assert(g('voz').contains(l('elevenlabs')));
  assert.equal(p.$('[data-grupo=gratis] .cmk-linha').dataset.prov, 'openrouter'); assert.match(l('nvidia').textContent, /Pede proxy/); assert.match(l('zai').textContent, /Pode falhar/); assert.match(l('groq').textContent, new RegExp('•••• ' + K.groq.slice(-4))); assert(!p.$('.cmk-lista').innerHTML.includes(K.groq));
  p.botao('Testar', l('groq')).click(); await p.espera(() => /Funcionou, 3 modelos/.test(l('groq').textContent)); assert.match(l('groq').textContent, /Funcionando/);
  p.botao('Remover', l('groq')).click(); await p.espera(() => g('gratis').contains(l('groq'))); assert(!p.CA.chaves.tem('groq')); p.botao('Desfazer').click(); await p.espera(() => g('conectados')?.contains(l('groq'))); assert.equal(p.CA.chaves.get('groq'), K.groq);
  const b = p.$('.cmk-topo .entrada'); p.digitar(b, 'grok'); assert.deepEqual(p.$$('.cmk-linha').map(x => x.dataset.prov), ['openrouter', 'xai'].filter(id => l(id))); p.digitar(b, 'zzzz'); assert.match(p.texto('.cmk-lista'), /Nenhum provedor/); p.digitar(b, '');
  l('qwen').querySelector('button').click(); assert.match(l('qwen').textContent, /Região/); l('ollama').querySelector('button').click(); assert.match(l('ollama').textContent, /OLLAMA_ORIGINS/); assert.equal(p.$$('.cmk-linha>[aria-expanded=true]').length, 1);
  p.botao('Procurar modelos', l('ollama')).click(); await p.espera(() => g('conectados').contains(l('ollama'))); p.botao('Desligar', l('ollama')).click(); await p.espera(() => g('local').contains(l('ollama'))); semErro(p);
});
teste('servidor próprio: valida, testa, guarda cabeçalho secreto fora das preferências, edita e remove', async () => {
  const p = await pagina(); p.C.verChaves(); await p.espera(() => p.$('.cmk-lista')); p.C.abrirServidor(); const d = () => p.$$('dialog').at(-1), ent = r => { const l = p.$$('label', d()).find(x => x.textContent === r); return p.d.getElementById(l.htmlFor); };
  p.botao('Testar e guardar', d()).click(); await p.espera(10); assert.match(d().textContent, /Dê um nome/); p.digitar(ent('Nome'), 'Casa'); p.digitar(ent('Endereço'), srv.url + '/api.exemplo.com/v1'); p.digitar(ent('Chave'), 'chave-da-casa-123456');
  d().querySelector('.cmk-mais>button').click(); p.botao('Adicionar cabeçalho', d()).click(); const [a, b] = p.$$('.cmk-cab .entrada', d()); p.digitar(a, 'X-Token'); p.digitar(b, 'segredo-do-cabecalho');
  p.botao('Testar e guardar', d()).click(); await p.espera(() => p.$('[data-grupo=seus] .cmk-linha')); await p.espera(() => p.$$('dialog').length === 1); const [q] = p.CA.provedores.personalizados(); assert.equal(p.CA.chaves.get(q.id), 'chave-da-casa-123456'); assert.equal(q.cabecalhos['X-Token'], null); assert(!JSON.stringify(p.CA.prefs.todas()).includes('segredo-do')); assert.equal(p.CA.motor.modelo().provId, q.id);
  p.C.abrirChave(q.id); p.digitar(ent('Nome'), 'Casa nova'); p.botao('Testar e guardar', d()).click(); await p.espera(() => p.CA.provedores.get(q.id).nome === 'Casa nova'); await p.espera(() => p.$$('dialog').length === 1); assert.equal(p.CA.chaves.get(q.id), 'chave-da-casa-123456', 'campo vazio mantém a chave'); assert.match(p.CA.chaves.get(q.id + ':cab'), /segredo-do/);
  srv.usar('chave'); p.C.abrirServidor(); p.digitar(ent('Nome'), 'Ruim'); p.digitar(ent('Endereço'), srv.url + '/outro.exemplo.com/v1'); p.digitar(ent('Chave'), 'xxxxxxxxxxxxxxxx'); p.botao('Testar e guardar', d()).click(); await p.espera(() => p.botao('Guardar mesmo assim', d())); d().querySelector('.dialogo-x').click(); await p.espera(() => p.$$('dialog').length === 1); assert.equal(p.CA.provedores.personalizados().length, 1, 'fechar sem guardar desfaz');
  srv.usar(''); await p.espera(60); const l = p.$(`[data-prov="${q.id}"]`); if (l.querySelector('button').getAttribute('aria-expanded') !== 'true') l.querySelector('button').click(); p.botao('Remover', l).click(); await p.espera(() => !p.CA.provedores.get(q.id)); p.botao('Desfazer').click(); await p.espera(() => p.CA.provedores.get(q.id)); assert.equal(p.CA.chaves.get(q.id), 'chave-da-casa-123456'); semErro(p);
});
teste('escolher modelo: atalho, busca, setas, Enter, favorito sem fechar, filtros e raciocínio', async () => {
  const p = await pagina({ ls: { 'murmelyn:k:groq': K.groq, 'murmelyn:k:gemini': K.gemini } }); p.CA.motor.definirModelo('groq', 'openai/gpt-oss-120b'); assert(p.tecla(p.d, 'M', { ctrlKey: true, shiftKey: true }).defaultPrevented);
  await p.espera(() => p.$$('.cms-linha').length > 4); const b = p.$('.cms-busca'); assert.equal(p.d.activeElement, b); assert.match(p.texto('.cms-linha.ativo'), /GPT OSS 120B/); assert.equal(p.$$('.cms-linha[data-modelo="openai/gpt-oss-120b"][data-prov=groq]').length, 1, 'cada modelo aparece uma vez só'); p.tecla(b, 'Enter', { altKey: true }); assert.match(p.texto('.cms-detalhe'), /Nome técnicoopenai\/gpt-oss-120b/); assert.match(p.texto('.cms-detalhe'), /Conferido no site do provedor/); assert.match(p.texto('.cms-detalhe'), /Muito barato/); p.tecla(b, 'Enter', { altKey: true }); assert(!p.$('.cms-detalhe'));
  assert.match(p.texto('.cms-linha.ativo'), /131 mil0,330,71/); assert.match(p.$('.cms-linha.ativo').getAttribute('aria-label'), /Muito barato.*Pensa/); assert(p.$('.cms-linha.ativo .ic-cerebro'));
  p.$('.cms-linha.ativo .cms-estrela').click(); assert(p.$('.cms')); assert.deepEqual(JSON.parse(JSON.stringify(p.CA.prefs.get('favoritos'))), [{ provId: 'groq', modelo: 'openai/gpt-oss-120b' }]); const lado = n => p.$$('.cms-lado').find(x => x.textContent.startsWith(n)); lado('Favoritos').click(); assert.equal(p.$$('.cms-linha').length, 1); lado('Google Gemini').click(); assert(p.$$('.cms-linha').every(x => x.dataset.prov === 'gemini')); assert(!p.$('.cms-titulo')); lado('Todos').click();
  const ordem = n => p.$(`.cms-c[data-ordem=${n}]`), prec = () => p.$$('.cms-linha').map(x => parseFloat(x.querySelectorAll('.cms-n')[1]?.textContent.replace(',', '.'))).filter(x => !isNaN(x)); ordem('entrada').click(); let l = prec(); assert.deepEqual(l, [...l].sort((a, b) => a - b)); ordem('entrada').click(); l = prec(); assert.deepEqual(l, [...l].sort((a, b) => b - a)); ordem('entrada').click(); assert(p.$('.cms-titulo'));
  const filtro = n => p.$$('.cms-filtros .chip').find(x => x.textContent === n); filtro('Cria imagem').click(); assert(p.$$('.cms-linha').length > 0 && p.$$('.cms-linha').every(x => /Cria imagem/.test(x.getAttribute('aria-label')))); filtro('Cria imagem').click();
  p.digitar(b, 'gemini lite'); assert.match(p.texto('.cms-linha.ativo'), /Flash Lite/); p.digitar(b, 'gptoss'); const n = p.$$('.cms-linha').length; assert(n >= 2); const um = b.getAttribute('aria-activedescendant'); p.tecla(b, 'ArrowDown'); const dois = b.getAttribute('aria-activedescendant'); assert.notEqual(um, dois); assert.equal(p.$('.cms-linha.ativo').id, dois); p.tecla(b, 'ArrowUp'); assert.equal(b.getAttribute('aria-activedescendant'), um); p.tecla(b, 'ArrowDown');
  const alvo = p.$('.cms-linha.ativo').dataset.modelo; p.tecla(b, 'Enter'); await p.espera(() => !p.$('.cms')); assert.equal(p.CA.motor.modelo().modelo, alvo); assert.match(p.texto('.cmp-modelo-nome'), /GPT OSS 20B/);
  p.$('.cmp-modelo').click(); await p.espera(() => p.$('.cms-nivel')); const alto = p.$$('.cms-nivel').find(x => x.textContent === 'Alto'); alto.click(); assert.equal(p.CA.conversas.atual().params.raciocinio, 'high'); assert.equal(alto.getAttribute('aria-checked'), 'true'); p.tecla(alto, 'ArrowLeft'); assert.equal(p.CA.conversas.atual().params.raciocinio, 'medium');
  p.$('.cms-x').click(); await p.espera(() => !p.$('.cms')); semErro(p);
});
teste('centenas de modelos: só as linhas à vista existem no DOM; adicionar pelo nome', async () => {
  const lista = Array.from({ length: 700 }, (_, i) => ({ id: 'dono/modelo-' + i, name: 'Modelo ' + i, context_length: 200000, architecture: { input_modalities: ['text'], output_modalities: ['text'] }, supported_parameters: [], pricing: i % 7 ? { prompt: '0.000002', completion: '0.00001' } : {} }));
  const f = async (u, o) => /openrouter\.ai.*\/models/.test(String(u.url || u)) ? new Response(JSON.stringify({ data: lista }), { headers: { 'content-type': 'application/json' } }) : srv.fetch(u, o);
  const p = await pagina({ fetch: f, ls: { 'murmelyn:k:openrouter': K.or } }); p.C.abrirModelos(); await p.espera(() => /70\d/.test(p.texto('.cms-lado'))); assert(p.$$('.cms-linha').length < 34); assert(parseFloat(p.$('.cms-altura').style.height) > 25000);
  const r = p.$('.cms-rol'); r.scrollTop = 20000; r.dispatchEvent(new p.w.Event('scroll')); await p.espera(() => { const y = p.$$('.cms-linha').map(x => +/\((\d+)px/.exec(x.style.transform)[1]); return Math.max(...y) > 20000 && Math.min(...y) > 19000; }); assert(p.$$('.cms-linha').length < 34);
  const b = p.$('.cms-busca'); p.digitar(b, 'modelo 699'); assert.match(p.texto('.cms-linha.ativo'), /Modelo 699/); assert.match(p.$('.cms-linha.ativo').getAttribute('aria-label'), /Preço médio/); p.digitar(b, 'modelo-7'); assert(p.$$('.cms-linha').some(x => /não informado/.test(x.textContent)));
  p.digitar(b, 'nao existe xyz'); assert.match(p.texto('.cms-vazio'), /Nenhum modelo com esse nome/); p.digitar(b, 'dono/secreto'); p.tecla(b, 'Enter'); await p.espera(() => p.$('dialog')); p.botao('Adicionar e usar').click(); await p.espera(() => p.CA.motor.modelo().modelo === 'dono/secreto'); assert((await p.CA.provedores.modelos('openrouter')).some(m => m.id === 'dono/secreto'));
  await p.espera(() => !p.$('dialog')); let veio = null; p.C.abrirModelos(null, { aoEscolher: (...a) => { veio = a; } }); await p.espera(() => p.$('.cms-linha')); assert(!p.$('.cms-nivel')); p.$('.cms-linha').click(); await p.espera(() => veio); assert.equal(veio[0], 'openrouter'); assert.equal(p.CA.motor.modelo().modelo, 'dono/secreto', 'não mexe na conversa'); semErro(p);
});
teste('celular: folha com detalhe por linha; sem nada conectado abre a janela de conectar', async () => {
  const p = await pagina({ toque: true, largura: 390, altura: 844, ls: { 'murmelyn:k:groq': K.groq } }); p.$('.cmp-modelo').click(); await p.espera(() => p.$('dialog .cms-linha')); assert(p.$('.cms--duas')); assert.notEqual(p.d.activeElement, p.$('.cms-busca'));
  p.$('.cms-ver').click(); assert(p.$('.cms-detalhe dl')); p.$('.cms-ver').click(); assert(!p.$('.cms-detalhe')); p.$('.cms-bt-filtro').click(); await p.espera(() => p.$('.menu-item')); assert(p.$$('.menu-item').some(x => /Mais barato/.test(x.textContent))); p.$$('.menu-item').find(x => /Maior contexto/.test(x.textContent)).click(); await p.espera(() => p.$$('dialog').length === 1); p.$$('.cms-linha').at(-1).click(); await p.espera(() => !p.$('dialog')); assert.equal(p.CA.motor.modelo().provId, 'groq');
  const v = await pagina(); v.C.abrirModelos(); assert(v.$('.cmc-dialogo')); semErro(p); semErro(v);
});
teste('chave removida com outra ligada: trocar de modelo responde a mensagem parada', async () => {
  const p = await pagina({ ls: { 'murmelyn:k:groq': K.groq } }); p.CA.motor.definirModelo('openai', 'gpt-6-luna'); await p.mandar('oi'); await p.espera(() => p.$('.cmc-dialogo')); assert.match(p.texto('.dialogo-titulo'), /OpenAI/); p.botao('Usar outro modelo').click(); await p.espera(() => p.$('.cms-linha'));
  p.$('.cms-linha').click(); await p.espera(() => { const c = p.CA.conversas.atual(); return c.nos[c.folha].estado === 'ok' && c.nos[c.folha].provId === 'groq'; }, 5000); assert.equal(p.$$('.msg--ia').length, 1); semErro(p);
});

let falhas = 0; const so = process.argv[2];
for (const [nome, fn] of testes) { if (so && !nome.includes(so)) continue; try { await fn(); console.log('ok   ', nome); } catch (e) { falhas++; console.log('FALHA', nome, '\n', e.stack.split('\n').slice(0, 9).join('\n')); } }
await srv.fechar?.(); process.exit(falhas ? 1 : 0);
