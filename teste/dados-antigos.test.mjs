// Quem já usava o app até a 1.9, quando os dados ficavam com outro nome no navegador, não pode perder nada.
// Os arquivos de teste/dados-1.8 e teste/dados-1.9 foram feitos com essas versões de verdade.
import assert from 'assert'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url'; import { execFileSync } from 'child_process'; import { abrir } from './ambiente.mjs';
const EU = fileURLToPath(import.meta.url), AQUI = path.dirname(EU), le = (v, n) => fs.readFileSync(path.join(AQUI, 'dados-' + v, n), 'utf8'), [, , caso, qual] = process.argv, fidb = createRequire(EU)('fake-indexeddb');
const V = { '1.8': { chave: 'gsk_chave_de_mentira_18', senha: 'senha-forte-18', projeto: 'horta-em-casa.chatai.json' }, '1.9': { chave: 'gsk_chave_de_mentira_19', senha: 'senha-forte-19', projeto: 'horta-em-casa.murmelyn.json' } };
/* um navegador de mentira que várias abas usam: mesmas preferências, mesmo banco, mesmas travas */
const Guarda = class { constructor(o = {}) { this.m = new Map(Object.entries(o)); this.teto = Infinity; } get length() { return this.m.size; } key(i) { return [...this.m.keys()][i] ?? null; } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { if (this.m.size >= this.teto && !this.m.has(k)) throw new DOMException('cheio', 'QuotaExceededError'); this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } clear() { this.m.clear(); } };
const pede = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function navegador(v) {
  const g = JSON.parse(le(v, 'navegador.json')), n = { ls: new Guarda({ ...g.ls, 'chatai:bemvindo': '1' }), db: new fidb.IDBFactory(), g, presas: new Set() }, q = n.db.open('chatai', g.versao);
  q.onupgradeneeded = () => { for (const [l, x] of Object.entries(g.lojas)) q.result.createObjectStore(l, { keyPath: x.chave }); }; const b = await pede(q), t = b.transaction(Object.keys(g.lojas), 'readwrite'); for (const [l, x] of Object.entries(g.lojas)) for (const i of x.itens) t.objectStore(l).put(i); await new Promise(ok => { t.oncomplete = ok; }); b.close();
  n.locks = { request: async (nome, op, fn) => { if (!fn) { fn = op; op = {}; } if (op.ifAvailable && n.presas.has(nome)) return fn(null); while (n.presas.has(nome)) await new Promise(r => setTimeout(r, 10)); n.presas.add(nome); try { return await fn({ name: nome }); } finally { n.presas.delete(nome); } } };
  return n;
}
const aba = (n, op = {}) => abrir({ ...op, antes: w => { Object.defineProperty(w, 'localStorage', { value: n.ls, configurable: true }); w.indexedDB = n.db; if (!op.semTravas) Object.defineProperty(w.navigator, 'locks', { value: n.locks, configurable: true }); op.mexer?.(w); } });
const banco = async (n, nome, loja) => { const q = n.db.open(nome); q.onupgradeneeded = () => q.transaction.abort(); let b; try { b = await pede(q); } catch (e) { return null; } try { return await pede(b.transaction(loja).objectStore(loja).getAll()); } finally { b.close(); } };
const gravar = async (n, nome, loja, x) => { const b = await pede(n.db.open(nome)); await pede(b.transaction(loja, 'readwrite').objectStore(loja).put(x)); b.close(); };
const temConversa = (l, v) => l.some(c => JSON.stringify(c).includes('Conversa feita na versão ' + v)), limpos = e => e.filter(x => !/mplemented/.test(x));

const CASOS = {
  'o mesmo navegador abre com conversas, chave e ajustes': async v => {
    const n = await navegador(v), { CA, d, w, erros, espera } = await aba(n); await espera(400);
    assert.equal(CA.base, 'murmelyn'); assert.ok(temConversa(await CA.db.todos('conversas'), v), 'conversa sumiu'); assert.ok(CA.conversas.lista().length); assert.equal(CA.chaves.get('groq'), V[v].chave); assert.equal(CA.prefs.get('tema'), 'escuro'); assert.match(d.title, /Murmelyn/);
    for (const [l, x] of Object.entries(n.g.lojas)) { const novos = await banco(n, 'murmelyn', l), velhos = await banco(n, 'chatai', l); assert.equal(velhos.length, x.itens.length, 'mexeu no antigo: ' + l); for (const i of x.itens) assert.ok(novos.some(y => y.id === i.id), l + ' sem ' + i.id); }
    for (const [k, x] of Object.entries(n.g.ls)) assert.equal(n.ls.getItem(k), x, 'mudou no antigo: ' + k); assert.equal(limpos(erros).length, 0, erros[0]);
    CA.prefs.set('tema', 'claro'); assert.equal(n.ls.getItem('murmelyn:p:tema'), '"claro"'); assert.equal(n.ls.getItem('chatai:p:tema'), '"escuro"'); w.close();
    const b = await aba(n); assert.equal(b.CA.prefs.get('tema'), 'claro'); assert.ok(temConversa(await b.CA.db.todos('conversas'), v));
  },
  'cópia, conversa, assistente, projeto e código antigos abrem': async v => {
    const { CA, d } = await abrir(), J = d.defaultView, arq = (n, nome) => new J.File([le(v, n)], nome); CA.dados.recarregarPagina = () => {};
    await CA.dados.aplicar(await CA.dados.ler(arq('copia.json', 'copia.json')), { modo: 'juntar', senha: '' }); assert.ok(temConversa(await CA.db.todos('conversas'), v)); assert.equal(CA.prefs.get('tema'), 'escuro'); assert.equal(CA.chaves.get('groq'), '');
    await assert.rejects(CA.dados.aplicar(await CA.dados.ler(arq('copia-com-senha.json', 'c.json')), { modo: 'juntar', senha: 'errada-errada' }));
    await CA.dados.aplicar(await CA.dados.ler(arq('copia-com-senha.json', 'c.json')), { modo: 'juntar', senha: V[v].senha }); assert.equal(CA.chaves.get('groq'), V[v].chave);
    const p = await CA.dados.ler(arq('conversa.json', 'conversa.json')); assert.equal(p.tipo, 'conversa'); assert.ok(temConversa(p.lojas.conversas, v));
    const r = CA.comunidade.ler(le(v, V[v].projeto)); assert.ok(r.ok, r.erro); const cod = le(v, 'codigo.txt').trim(); for (const t of [cod, 'https://a.br/#projeto=' + cod]) { const c = await CA.comunidade.abrirCodigo(t); assert.ok(c.ok, c.erro); }
    const a = CA.assistentes.ler(le(v, 'assistente.json')); assert.ok(a.ok, a.erro);
  },
  'o cofre fechado antes da mudança abre com a mesma senha': async v => {
    const n = await navegador(v), sal = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), t = s => new TextEncoder().encode(s), b64 = x => Buffer.from(x).toString('base64');
    const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: 100000 }, await crypto.subtle.importKey('raw', t('minha-senha-boa'), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: t('chat-ai-cofre') }, k, t('{"openai":"sk-de-mentira"}')); n.ls.setItem('chatai:cofre', JSON.stringify({ v: 1, sal: b64(sal), voltas: 100000, ids: ['openai'], iv: b64(iv), dados: b64(new Uint8Array(c)) }));
    const { CA } = await aba(n); assert.ok(CA.dados.cofre.existe()); await CA.dados.cofre.destravar('minha-senha-boa'); assert.equal(CA.chaves.get('openai'), 'sk-de-mentira');
  },
  'duas abas abrindo juntas': async v => {
    for (const semTravas of [false, true]) { const n = await navegador(v), [a, b] = await Promise.all([aba(n, { semTravas }), aba(n, { semTravas })]); for (const x of [a, b]) { assert.equal(x.CA.base, 'murmelyn'); assert.equal((await x.CA.db.todos('conversas')).length, n.g.lojas.conversas.itens.length); assert.equal(x.CA.chaves.get('groq'), V[v].chave); } }
  },
  'cópia interrompida: a aba fechou no meio': async v => {
    const n = await navegador(v); n.ls.setItem('murmelyn:andando', '1000'); n.ls.setItem('murmelyn:p:tema', '"claro"'); const q = n.db.open('murmelyn', 1); q.onupgradeneeded = () => { for (const l of Object.keys(n.g.lojas)) q.result.createObjectStore(l, { keyPath: 'id' }); }; (await pede(q)).close(); await gravar(n, 'murmelyn', 'conversas', { id: 'pela-metade' });
    const { CA } = await aba(n); assert.equal(CA.base, 'murmelyn'); assert.equal(CA.prefs.get('tema'), 'escuro'); const l = await CA.db.todos('conversas'); assert.ok(temConversa(l, v)); assert.ok(!l.some(x => x.id === 'pela-metade'));
  },
  'faltou espaço: segue nos dados antigos e consegue depois': async v => {
    const n = await navegador(v), P = fidb.IDBObjectStore.prototype, por = P.put; P.put = function (x) { if (this.transaction.db.name === 'murmelyn' && this.name === 'conversas') throw new DOMException('cheio', 'QuotaExceededError'); return por.call(this, x); };
    const a = await aba(n); assert.equal(a.CA.base, 'chatai'); assert.ok(temConversa(await a.CA.db.todos('conversas'), v)); assert.equal(a.CA.chaves.get('groq'), V[v].chave); assert.equal((await banco(n, 'murmelyn', 'conversas')).length, 0); a.CA.prefs.set('tema', 'claro'); await a.CA.db.por('kv', { id: 'nota', t: 'escrita no meio' }); assert.equal(n.ls.getItem('chatai:p:tema'), '"claro"');
    P.put = por; const b = await aba(n); assert.equal(b.CA.base, 'chatai', 'tenta de novo só depois de uma hora'); n.ls.setItem('murmelyn:falhou', 'q1000');
    const c = await aba(n); assert.equal(c.CA.base, 'murmelyn'); assert.equal(c.CA.prefs.get('tema'), 'claro'); assert.equal((await c.CA.db.get('kv', 'nota')).t, 'escrita no meio'); assert.ok(temConversa(await c.CA.db.todos('conversas'), v));
  },
  'preferências sem espaço: nada fica pela metade': async v => {
    const n = await navegador(v); n.ls.teto = n.ls.length + 3; const a = await aba(n); assert.equal(a.CA.base, 'chatai'); assert.equal(a.CA.chaves.get('groq'), V[v].chave); n.ls.teto = Infinity; n.ls.removeItem('murmelyn:falhou'); const b = await aba(n); assert.equal(b.CA.base, 'murmelyn'); assert.equal(b.CA.chaves.get('groq'), V[v].chave);
  },
  'aba antiga que ficou aberta: o que ela gravou depois também vem': async v => {
    const n = await navegador(v), { CA } = await aba(n), c = n.g.lojas.conversas.itens[0], depois = Date.now() + 5000; await gravar(n, 'chatai', 'conversas', { ...c, id: 'tardia', titulo: 'Escrita na aba antiga', mudada: depois });
    await gravar(n, 'chatai', 'conversas', { ...c, titulo: 'Mudou na antiga', mudada: depois }); await CA.db.por('conversas', { ...c, titulo: 'Mudou na nova', mudada: depois }); await CA.mudanca.recolher();
    const t = (await CA.db.todos('conversas')).map(x => x.titulo); for (const x of ['Escrita na aba antiga', 'Mudou na antiga', 'Mudou na nova']) assert.ok(t.includes(x), x); assert.equal(await CA.mudanca.recolher(), 0); assert.equal((await CA.db.todos('conversas')).length, 3);
  },
  'apagar é apagar: some também do lugar antigo': async v => {
    const n = await navegador(v), { CA, espera } = await aba(n), id = n.g.lojas.conversas.itens[0].id; CA.chaves.tirar('groq'); assert.equal(n.ls.getItem('chatai:k:groq'), null); await CA.db.tirar('conversas', id); await espera(200); assert.ok(!(await banco(n, 'chatai', 'conversas')).some(x => x.id === id));
    await CA.dados.apagarTudo(); await espera(200); assert.ok(!Object.keys(n.g.lojas).length || !(await banco(n, 'chatai', 'kv').catch(() => null))?.length); assert.ok(![...n.ls.m.keys()].some(k => k.startsWith('chatai:')));
    const b = await aba(n); assert.equal(b.CA.base, 'murmelyn'); assert.ok(!temConversa(await b.CA.db.todos('conversas'), v)); assert.equal(b.CA.chaves.get('groq'), '');
  },
  'quem chega agora só vê os nomes novos': async () => {
    const { CA, w } = await abrir(); CA.provedores.ligar('demo'); assert.equal(CA.base, 'murmelyn'); assert.ok(!(await w.indexedDB.databases()).some(x => /chatai/.test(x.name))); for (let i = 0; i < w.localStorage.length; i++) assert.match(w.localStorage.key(i), /^murmelyn:/);
    const c = await CA.dados.criarCopia({ anexos: true, senhaChaves: 'uma-senha-boa' }), o = JSON.parse(await new Promise(ok => { const r = new w.FileReader(); r.onload = () => ok(r.result); r.readAsText(c.blob); })); assert.match(c.nome, /^murmelyn-copia-/); assert.equal(o.formato, 'murmelyn-copia'); assert.doesNotMatch(JSON.stringify(o), /chat-?ai/);
    const p = CA.comunidade.ler(le('1.9', V['1.9'].projeto)); assert.match(await CA.comunidade.codigo(p.pacote || p.p), /^murmelyn1\./); assert.ok(fs.readdirSync(path.join(AQUI, '../comunidade/projetos')).every(f => f.endsWith('.murmelyn.json')));
  }
};
if (caso) { await CASOS[caso](qual); process.exit(0); }
let ruim = 0; for (const n of Object.keys(CASOS)) for (const v of CASOS[n].length ? Object.keys(V) : ['']) { const t = v ? `${n} (${v})` : n; try { execFileSync('node', [EU, n, v], { stdio: 'pipe', timeout: 90000 }); console.log('ok   ', t); } catch (e) { ruim++; console.log('FALHA', t, '\n', String(e.stderr).split('\n').slice(0, 14).join('\n')); } }
process.exit(ruim ? 1 : 0);
