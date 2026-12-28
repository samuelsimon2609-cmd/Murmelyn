import { abrir } from './ambiente.mjs'; import assert from 'assert';
const so = ['js/nucleo.js', 'js/icones.js', 'js/conversas.js'];
const A = await abrir({ so }); const { CA, w, espera, erros } = A; const C = CA.conversas;
const T = t => ({ papel: 'user', partes: [{ tipo: 'texto', texto: t }] }), R = t => ({ papel: 'assistant', partes: [{ tipo: 'texto', texto: t }] });
let ev = []; for (const e of ['conversas', 'conversa:abriu', 'conversa:mudou']) CA.bus.on(e, () => ev.push(e));
// vazia não entra na lista nem no banco
const c = C.nova(); await C.salvarJa(c); assert.equal(C.lista().length, 0); assert.equal((await CA.db.todos('conversas')).length, 0);
// árvore
const u = C.adicionar(c, null, T('Olá, coração da memória')), a1 = C.adicionar(c, u.id, R('um')), a2 = C.adicionar(c, u.id, R('dois')), u2 = C.adicionar(c, a2.id, T('segue'));
assert.deepEqual(C.caminho(c).map(n => n.id), [u.id, a2.id, u2.id]); assert.deepEqual({ ...C.irmaos(c, a2.id), ids: C.irmaos(c, a2.id).ids.length }, { ids: 2, indice: 1 });
C.trocarRamo(c, a2.id, -1); assert.equal(c.folha, a1.id); C.trocarRamo(c, a1.id, 1); assert.equal(c.folha, u2.id, 'volta para o ramo em que estava'); assert.equal(C.trocarRamo(c, a2.id, 1), null);
// tirar e desfazer
const volta = C.tirarNo(c, a2.id); assert.equal(c.folha, a1.id); assert(!c.nos[u2.id]); volta(); assert.equal(c.folha, u2.id); assert.equal(C.irmaos(c, a2.id).indice, 1);
// gravação e anexos grandes fora da conversa
const img = 'A'.repeat(50000); const n3 = C.adicionar(c, u2.id, { papel: 'user', partes: [{ tipo: 'imagem', mime: 'image/png', nome: 'x.png', dados: img }] });
await C.salvarJa(c); let g = await CA.db.get('conversas', c.id); assert(!g.nos[n3.id].partes[0].dados && g.nos[n3.id].partes[0].ref); assert.equal((await CA.db.todos('arquivos')).length, 1); assert(JSON.stringify(g).length < 10000);
// sai, solta, volta e reidrata antes de avisar
const d = C.nova(); C.adicionar(d, null, T('outra conversa')); await espera(() => !c.nos[n3.id].partes[0].dados); let ok; const off = CA.bus.on('conversa:abriu', x => (ok = x.nos[n3.id].partes[0].dados.length)); await C.abrir(c.id); off(); assert.equal(ok, 50000);
assert.equal((await C.completa(c.id)).nos[n3.id].partes[0].dados.length, 50000);
// duplicar, até uma mensagem
const dup = C.duplicar(c.id), ate = C.duplicar(c.id, { ate: a1.id }); assert.equal(Object.keys(dup.nos).length, 5); assert.equal(Object.keys(ate.nos).length, 2); assert(!Object.keys(dup.nos).some(i => c.nos[i])); assert.equal(C.caminho(ate).map(C.textoDe).join('|'), 'Olá, coração da memória|um');
await C.salvarJa(dup); C.apagar(ate.id);
// busca sem acento, todos os ramos
let r = C.buscar('CORACAO memoria'); assert(r.length >= 1 && r[0].trecho.slice(r[0].inicio, r[0].fim) === 'coração'); assert.equal(C.buscar('um').filter(x => x.conv === c && x.no === a1).length, 1); assert.equal(C.buscar('zzz').length, 0);
r = C.buscar('coracao da memoria').find(x => x.conv === c); assert.equal(r.trecho.slice(r.inicio, r.fim), 'coração da memória');
// apagar e desfazer; anexo dividido com a cópia sobrevive
const desfaz = C.apagar(c.id); assert(!C.get(c.id)); assert.notEqual(C.atual().id, c.id); await espera(async () => !(await CA.db.get('conversas', c.id))); await desfaz(); assert(C.get(c.id)); assert(await CA.db.get('conversas', c.id)); assert.equal(C.atual().id, c.id);
// temporária
const t = C.nova({ temporaria: true }); C.adicionar(t, null, { ...T('segredo'), }); C.adicionar(t, null, { papel: 'user', partes: [{ tipo: 'imagem', mime: 'image/png', dados: img }] }); await C.salvarJa(t); assert(!(await CA.db.get('conversas', t.id))); assert(!C.lista().includes(t)); assert.equal(C.buscar('segredo').length, 0); assert.equal((await CA.db.todos('arquivos')).length, 1); await C.abrir(c.id); assert(!C.get(t.id), 'some ao sair');
// rascunho da conversa nova
const v = C.nova(); v.rascunho = 'metade'; C.salvar(v); C.abrir(c.id); assert.equal(C.nova().rascunho, 'metade');
// importar conteúdo hostil
const imp = C.importar(JSON.parse('{"id":"' + c.id + '","titulo":{"a":1},"raizes":["x","zz"],"folha":"nada","nos":{"__proto__":{"papel":"user"},"x":{"papel":"system","pai":"y","filhos":["x"],"partes":[{"tipo":"texto","texto":{"b":1}},{"tipo":"mal"},null]},"y":{"papel":"user","pai":"x","partes":"nada"}}}')); assert.notEqual(imp.id, c.id); assert.equal(Object.keys(imp.nos).length, 2); assert(C.caminho(imp).length >= 1); assert.throws(() => C.importar({}));
// pagehide grava o que estava pendente
c.nos[u.id].favorita = true; C.salvar(c); w.dispatchEvent(new w.Event('pagehide')); await espera(async () => (await CA.db.get('conversas', c.id)).nos[u.id].favorita);
await C.descarregar(); 
// segunda aba sobre o mesmo banco
const B = await abrir({ so, antes: x => { x.indexedDB = w.indexedDB; } }); const D = B.CA.conversas; const cb = D.get(c.id); assert(cb && cb !== c); assert.equal(D.lista().length, C.lista().length);
// cada aba mexe numa coisa sem esperar a outra
const na = C.adicionar(c, c.folha, T('da aba A')), nb = D.adicionar(cb, cb.folha, T('da aba B')); C.renomear(c.id, 'Nome da A'); D.fixar(cb.id, true); cb.nos[a1.id].voto = 1;
await Promise.all([C.salvarJa(c), D.salvarJa(cb)]); await espera(() => c.nos[nb.id] && cb.nos[na.id] && c.fixada && cb.titulo === 'Nome da A' && c.nos[a1.id].voto === 1);
g = await CA.db.get('conversas', c.id); assert(g.nos[na.id] && g.nos[nb.id] && g.fixada && g.titulo === 'Nome da A'); assert.equal(c.folha, na.id, 'cada aba fica no seu ramo'); assert(c.nos[na.id].pai && c.nos[c.nos[na.id].pai].filhos.length === 2);
// queda no meio: a aba C abre depois; a que ainda gera na aba A continua, a órfã vira 'parado'
const viva = C.adicionar(c, na.id, { ...R('meio'), estado: 'gerando' }), orfa = C.adicionar(c, u.id, { ...R('caiu'), estado: 'gerando' }); C.gerandoAqui.add(viva.id); await C.salvarJa(c);
const E = await abrir({ so, antes: x => { x.indexedDB = w.indexedDB; } }); const ce = E.CA.conversas.get(c.id); assert.equal(ce.nos[viva.id].estado, 'gerando'); assert.equal(ce.nos[orfa.id].estado, 'parado'); assert.equal(C.textoDe(ce.nos[orfa.id]), 'caiu');
C.gerandoAqui.delete(viva.id); viva.estado = 'ok'; await C.salvarJa(c); await espera(() => ce.nos[viva.id].estado === 'ok');
D.apagar(dup.id); await espera(() => !C.get(dup.id));
// 400 conversas: lista e busca rápidas
for (let i = 0; i < 400; i++) { const k = C.importar({ titulo: 'c' + i, raizes: ['a'], nos: { a: { papel: 'user', partes: [{ tipo: 'texto', texto: ('maçã número ' + i + ' ').repeat(200) }] } } }); }
let t0 = performance.now(); C.buscar('numero 399'); const t1 = performance.now(); C.buscar('numero 39'); console.log('busca em 400:', (t1 - t0 | 0) + ' ms, de novo', (performance.now() - t1 | 0) + ' ms');
await C.apagarTodas(); assert.equal(C.lista().length, 0); assert.equal((await CA.db.todos('conversas')).length, 0); assert.equal((await CA.db.todos('arquivos')).length, 0);
assert.deepEqual([...erros, ...B.erros, ...E.erros], []); console.log('conversas ok'); process.exit(0);
