// Marca, saudação, ideias, ícones, manifesto e sw. Uso: node teste/marca.test.mjs
import { abrir } from './ambiente.mjs'; import assert from 'assert'; import fs from 'fs'; import vm from 'vm';
const APP = new URL('../', import.meta.url).pathname, SO = ['js/nucleo.js', 'js/icones.js', 'js/marca.js'];
const casos = []; const caso = (n, f) => casos.push([n, f]);
/* página mínima: só núcleo e marca, com um textarea no lugar do compositor e provedores de mentira */
async function cena(op = {}) {
  let ligados = op.ligados ?? [{ id: 'openai' }];
  const a = await abrir({ so: SO, ...op, antes: w => { w.HTMLElement.prototype.getClientRects ||= () => []; } });
  a.CA.provedores = { conectados: () => ligados }; a.ligar = l => { ligados = l; a.CA.bus.emit('chaves', {}); };
  const caixa = a.CA.util.el('div.inicio', a.CA.util.el('div.inicio-saudacao'), a.CA.util.el('textarea#campo'), a.CA.util.el('div.inicio-ideias'));
  a.d.querySelector('#fio').append(caixa); a.caixa = caixa; a.campo = caixa.querySelector('textarea');
  a.tema = id => caixa.querySelector(`[data-tema="${id}"]`); a.lista = () => caixa.querySelector('.inicio-lista'); a.selecao = () => a.campo.value.slice(a.campo.selectionStart, a.campo.selectionEnd);
  return a;
}
const tecla = (a, alvo, key, mais = {}) => { const e = new a.w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...mais }); alvo.dispatchEvent(e); return e; };
const quando = (h, semana) => { const d = new Date(2027, 0, 3 + semana, h, 30); assert.equal(d.getDay(), semana); return d; };   // 3/1/2027 é domingo

caso('símbolo e logotipo', async () => {
  const { CA } = await cena(); const s = CA.marca.simbolo(20);
  assert.equal(s.getAttribute('width'), '20'); assert.equal(s.getAttribute('aria-hidden'), 'true'); assert.ok(s.querySelector('path').getAttribute('d').length > 60);
  assert.equal(CA.marca.logotipo().textContent, 'Murmelyn'); assert.equal(CA.marca.logotipo(40).style.fontSize, '40px');
  CA.Gota = class {}; CA.Gota.caminho = () => 'M0 0Z'; assert.equal(CA.marca.simbolo().querySelector('path').getAttribute('d'), 'M0 0Z');
  CA.Gota.caminho = () => { throw new Error('x'); }; assert.equal(CA.marca.simbolo().querySelector('path').getAttribute('d'), CA.marca.CAMINHO);
});
caso('saudações: quantidade, texto limpo, hora e dia certos', async () => {
  const { CA } = await cena(); const S = CA.marca.saudacoes; assert.ok(S.length >= 40, 'são ' + S.length); assert.equal(new Set(S.map(s => s.id)).size, S.length); assert.equal(new Set(S.map(s => s.modelo)).size, S.length);
  for (const s of S) { assert.ok(!/[—–;!?·.,]$|[—–;!·]/.test(s.modelo), s.modelo); assert.ok(s.modelo.length < 72, s.modelo); }
  for (let semana = 0; semana < 7; semana++) for (let h = 0; h < 24; h++) for (const con of [true, false]) for (let i = 0; i < 25; i++) {
    const { texto } = CA.marca.saudacao({ data: quando(h, semana), nome: 'Ana', conectada: con });
    assert.ok(!/[{}]/.test(texto), texto);
    if (/Bom dia/.test(texto)) assert.ok(h >= 5 && h < 12, texto + h); if (/Boa tarde/.test(texto)) assert.ok(h >= 12 && h < 18, texto + h); if (/Boa noite/.test(texto)) assert.ok(h >= 18, texto + h);
    if (/Domingo/.test(texto)) assert.equal(semana, 0); if (/Sexta/.test(texto)) assert.equal(semana, 5); if (/Segunda-feira|Semana nova/.test(texto)) assert.equal(semana, 1);
    if (!con) assert.ok(/IA|chave|responde/.test(texto), texto);
  }
  assert.ok(!/, *\.|^,|  /.test(CA.marca.saudacao({ nome: '' }).texto));
});
caso('saudação não repete até passar por todas, nem na virada', async () => {
  const { CA } = await cena(); const op = { data: quando(9, 2), nome: '', conectada: true };
  const servem = CA.marca.saudacoes.filter(s => !s.semIA && (!s.quando || s.quando({ hora: 9, semana: 2 }))).length; assert.ok(servem >= 15);
  let ultima; for (let volta = 0; volta < 4; volta++) { const v = []; for (let i = 0; i < servem; i++) { const s = CA.marca.saudacao(op); assert.notEqual(s.id, ultima); ultima = s.id; v.push(s.id); } assert.equal(new Set(v).size, servem, 'volta ' + volta); }
  CA.ls.gravar('marca:saudacoes', '{quebrado'); assert.ok(CA.marca.saudacao(op).texto);
});
caso('tela inicial: título, nome perigoso, convite para conectar', async () => {
  const a = await cena({ ligados: [{ id: 'demo', familia: 'demo' }] }); const { CA, caixa } = a; CA.prefs.set('nome', '<img src=x onerror=alert(1)>');
  let pediu = 0; CA.bus.on('conectar', () => pediu++);
  const sair = CA.marca.telaInicial(caixa); assert.equal(caixa.querySelectorAll('h1').length, 1); assert.equal(caixa.querySelector('img'), null); assert.ok(caixa.querySelector('.inicio-gota svg'));
  assert.ok(caixa.querySelector('.inicio-nota')); caixa.querySelector('.inicio-conectar').click(); assert.equal(pediu, 1);
  a.ligar([{ id: 'openai' }]); assert.equal(caixa.querySelector('.inicio-nota'), null);
  CA.prefs.set('nome', 'Ana'); assert.ok(!caixa.querySelector('h1').textContent.includes('<img'));
  sair(); assert.equal(caixa.querySelector('h1'), null); assert.equal(caixa.querySelector('.inicio-tema'), null); CA.prefs.set('nome', 'Outro'); assert.equal(caixa.querySelector('h1'), null, 'ouvinte ficou preso');
});
caso('tela inicial cria os vãos, remonta e destrói a gota viva', async () => {
  const { CA, d } = await cena(); let vivas = 0;
  CA.Gota = class { constructor(c, o) { vivas++; assert.equal(o.estado, 'parada'); c.append(d.createElement('canvas')); } destruir() { vivas--; } };
  const caixa = CA.util.el('div'); d.body.append(caixa); CA.marca.telaInicial(caixa); const sair = CA.marca.telaInicial(caixa);
  assert.equal(vivas, 1); assert.equal(caixa.querySelectorAll('h1').length, 1); assert.ok(caixa.firstChild.matches('.inicio-saudacao')); assert.ok(caixa.lastChild.matches('.inicio-ideias'));
  sair(); sair(); assert.equal(vivas, 0);
  CA.Gota = class { constructor() { throw new Error('sem canvas'); } }; CA.marca.telaInicial(caixa); assert.ok(caixa.querySelector('.inicio-gota svg'));
});
caso('ideias: 4 a 5 por tema, texto específico e limpo', async () => {
  const { CA } = await cena(); assert.ok(CA.marca.ideias.length >= 5);
  for (const t of CA.marca.ideias) { assert.ok(t.itens.length >= 4 && t.itens.length <= 5, t.id); for (const i of t.itens) {
    assert.ok(i.nome.length <= 48, i.nome); if (i.dia != null) continue; assert.ok(i.texto.length > 90, i.nome); assert.ok(!/[—–;!]/.test(i.nome + i.texto), i.nome); assert.ok(/\[[^\]]+\]/.test(i.texto), 'sem lacuna: ' + i.nome);
    assert.equal((i.texto.match(/\[/g) || []).length, (i.texto.match(/\]/g) || []).length); } }
});
caso('abrir, trocar e fechar tema', async () => {
  const a = await cena(); a.CA.marca.telaInicial(a.caixa); assert.equal(a.lista().hidden, true);
  a.tema('criar').click(); assert.equal(a.lista().hidden, false); assert.equal(a.lista().children.length, 5); assert.equal(a.tema('criar').getAttribute('aria-expanded'), 'true');
  a.tema('escrever').click(); assert.equal(a.tema('criar').getAttribute('aria-expanded'), 'false'); assert.match(a.lista().textContent, /currículo/);
  a.tema('escrever').click(); assert.equal(a.lista().hidden, true);
});
caso('teclado: setas andam, Esc fecha e devolve o foco', async () => {
  const a = await cena(), { d } = a; a.CA.marca.telaInicial(a.caixa); a.tema('escrever').focus();
  tecla(a, d.activeElement, 'ArrowRight'); assert.equal(d.activeElement, a.tema('aprender')); assert.equal(a.tema('aprender').tabIndex, 0); assert.equal(a.tema('escrever').tabIndex, -1);
  d.activeElement.click(); tecla(a, d.activeElement, 'ArrowDown'); assert.equal(d.activeElement, a.lista().children[0]);
  tecla(a, d.activeElement, 'ArrowDown'); assert.equal(d.activeElement, a.lista().children[1]); tecla(a, d.activeElement, 'Escape'); assert.equal(d.activeElement, a.tema('aprender')); assert.equal(a.lista().hidden, true);
});
caso('escolher enche o campo, seleciona a lacuna e Tab vai para a próxima', async () => {
  const a = await cena(); a.CA.marca.telaInicial(a.caixa); a.tema('aprender').click(); a.lista().children[4].click(); await a.espera(20);
  assert.equal(a.campo.value, a.CA.marca.ideias[2].itens[4].texto); assert.equal(a.selecao(), '[matéria]'); assert.equal(a.d.activeElement, a.campo); assert.equal(a.lista().hidden, true);
  const dica = a.caixa.querySelector('.inicio-lacuna'); assert.equal(dica.hidden, false);
  let e = tecla(a, a.campo, 'Tab'); assert.ok(e.defaultPrevented); assert.equal(a.selecao(), '[data]');
  e = tecla(a, a.campo, 'Tab', { shiftKey: true }); assert.ok(!e.defaultPrevented); dica.click(); assert.equal(a.selecao(), '[quantos minutos]');
  tecla(a, a.campo, 'Escape'); e = tecla(a, a.campo, 'Tab'); assert.ok(!e.defaultPrevented, 'Esc devia soltar o Tab');
});
caso('com movimento: digita aos poucos, e mexer no campo termina na hora', async () => {
  const a = await cena({ calmo: false }); const t = a.CA.marca.ideias[2].itens[3].texto; let p = a.CA.marca.usarIdeia(t);
  await a.espera(80); assert.ok(a.campo.value.length > 0 && a.campo.value.length < t.length, 'meio: ' + a.campo.value.length);
  a.campo.dispatchEvent(new a.w.Event('pointerdown')); await p; assert.equal(a.campo.value, t);
  a.campo.value = ''; p = a.CA.marca.usarIdeia('curto'); await p; assert.equal(a.campo.value, 'curto'); assert.equal(a.campo.selectionStart, 5);
});
caso('texto que já estava no campo pode voltar', async () => {
  const a = await cena(); let av; a.CA.ui = { aviso: (t, o) => { av = o; } }; a.campo.value = 'meu rascunho'; await a.CA.marca.usarIdeia('ideia [x1]'); assert.equal(a.campo.value, 'ideia [x1]');
  av.acao.fazer(); assert.equal(a.campo.value, 'meu rascunho'); av = null; a.campo.value = ''; await a.CA.marca.usarIdeia('um'); await a.CA.marca.usarIdeia('dois'); assert.equal(av, null);
});
caso('voz: botão de falar só aparece quando a voz existe', async () => {
  const a = await cena(); a.CA.marca.telaInicial(a.caixa); a.tema('voz').click(); assert.ok(!a.caixa.querySelector('.inicio-ideia--voz'));
  let ligou = 0; a.CA.voz = { conversa: { iniciar: () => ligou++ } }; a.tema('voz').click(); a.tema('voz').click(); a.caixa.querySelector('.inicio-ideia--voz').click(); assert.equal(ligou, 1);
});
caso('sw só registra em https ou localhost e fora do arquivo único', async () => {
  const tentar = async (url, unico) => { let n = 0, enviado; const reg = { active: { postMessage: m => { enviado = m; } } };
    const a = await abrir({ so: SO, url, antes: w => { Object.defineProperty(w.navigator, 'serviceWorker', { value: { register: async () => { n++; return reg; }, ready: Promise.resolve(reg) }, configurable: true }); w.performance.getEntriesByType = () => [{ name: 'https://api.openai.com/v1/models' }, { name: w.location.origin + '/js/nucleo.js' }]; if (unico) { const s = w.document.createElement('script'); s.dataset.de = 'js/nucleo.js'; s.type = 'text/plain'; w.document.body.append(s); } } });
    a.w.dispatchEvent(new a.w.Event('load')); await a.espera(20); return { n, enviado }; };
  const r = await tentar('https://teste.local/'); assert.equal(r.n, 1); assert.ok(r.enviado.urls.includes('https://teste.local/js/nucleo.js')); assert.ok(!r.enviado.urls.some(u => /openai/.test(u)));
  assert.equal((await tentar('http://localhost:8080/')).n, 1); assert.equal((await tentar('http://exemplo.com/')).n, 0); assert.equal((await tentar('file:///C:/chat/index.html')).n, 0); assert.equal((await tentar('https://teste.local/', true)).n, 0);
});
caso('sw: guarda a página, ignora API e responde sem rede', async () => {
  const lojas = new Map(), ouve = {}; let rede = true; const pedidos = [];
  const loja = n => { if (!lojas.has(n)) lojas.set(n, new Map()); const m = lojas.get(n); return { match: async u => m.get(String(u))?.clone(), put: async (u, r) => void m.set(String(u), r) }; };
  const resp = t => { const r = new Response(t); Object.defineProperty(r, 'type', { value: 'basic' }); r.clone = () => resp(t); return r; };
  const self = { location: 'https://a.br/chat/sw.js', addEventListener: (n, f) => { ouve[n] = f; }, skipWaiting() {}, clients: { claim() {} } };
  vm.runInNewContext(fs.readFileSync(APP + 'sw.js', 'utf8'), { self, URL, Set, Promise, console, caches: { open: async n => loja(n), keys: async () => [...lojas.keys()], delete: async n => lojas.delete(n) }, fetch: async q => { const u = typeof q === 'string' ? q : q.url; pedidos.push(u); if (!rede) throw new TypeError('sem rede'); return resp('novo ' + u); } });
  const rodar = async (n, e) => { const w = []; let r; ouve[n]({ waitUntil: p => w.push(p), respondWith: p => { r = p; }, ...e }); const v = r && await r; await Promise.all(w); return v; };
  const ped = (url, o = {}) => ({ request: { url, method: 'GET', destination: 'script', mode: 'no-cors', headers: new Headers(), ...o } });
  lojas.set('chatai-0.9', new Map()); lojas.set('outro-site', new Map());
  await rodar('install', {}); await rodar('activate', {}); assert.ok(!lojas.has('chatai-0.9')); assert.ok(lojas.has('outro-site'));
  await rodar('message', { data: { tipo: 'guardar', urls: ['https://a.br/chat/js/motor.js', 'https://api.x.ai/v1/a.js', 'https://a.br/outro/x.js'] } });
  const m = lojas.get('murmelyn-1.10.0'); assert.ok(m.has('https://a.br/chat/js/motor.js')); assert.ok(![...m.keys()].some(u => /x\.ai|outro/.test(u)));
  for (const q of [ped('https://api.openai.com/v1/chat', { method: 'POST', destination: '' }), ped('https://api.openai.com/v1/models', { destination: '' }), ped('https://a.br/chat/v1/models', { destination: '' }), ped('https://a.br/chat/a.js', { headers: new Headers({ authorization: 'Bearer x' }) })]) assert.equal(await rodar('fetch', q), undefined);
  rede = false; assert.match(await (await rodar('fetch', ped('https://a.br/chat/js/motor.js'))).text(), /motor/); assert.match(await (await rodar('fetch', ped('https://a.br/chat/?x=1', { destination: 'document', mode: 'navigate' }))).text(), /chat/);
  await assert.rejects(rodar('fetch', ped('https://a.br/chat/js/nunca.js')));
});
caso('manifesto e ícones existem no tamanho certo', async () => {
  const m = JSON.parse(fs.readFileSync(APP + 'manifesto.webmanifest', 'utf8'));
  for (const i of m.icons) { const b = fs.readFileSync(APP + i.src); if (i.type === 'image/png') assert.equal(b.readUInt32BE(16) + 'x' + b.readUInt32BE(20), i.sizes); }
  assert.equal(fs.readFileSync(APP + 'icones-app/apple-touch-180.png').readUInt32BE(16), 180);
  const d = /const CAMINHO = '([^']+)'/.exec(fs.readFileSync(APP + 'js/marca.js', 'utf8'))[1]; assert.ok(fs.readFileSync(APP + 'icone.svg', 'utf8').includes(d), 'rode lab/marca-figuras.mjs');
});
caso('css só usa variáveis de cor', async () => { const c = fs.readFileSync(APP + 'css/marca.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/#000/g, ''); assert.ok(!/#[\da-f]{3,8}\b|rgb|hsl/i.test(c)); });

let ruins = 0; for (const [n, f] of casos) { try { await f(); console.log('ok  ', n); } catch (e) { ruins++; console.log('RUIM', n, '\n', e.stack); } }
console.log(casos.length - ruins + ' de ' + casos.length); process.exit(ruins ? 1 : 0);
