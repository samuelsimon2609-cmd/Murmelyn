// Abre o app inteiro em vários idiomas, passa por todas as telas e abas de ajustes e procura português sobrando, marcas {0} e erros.
import fs from 'fs'; import { abrir } from './ambiente.mjs'; let ruins = 0; const ok = (c, m) => { console.log(c ? 'ok ' : 'FALHOU', m); if (!c) ruins++; };
const SO = process.argv[2]?.split(','), en = JSON.parse(fs.readFileSync(new URL('../idiomas/en.json', import.meta.url)));
const PT = /[ãõ]|ção\b|\b(não|você|sua|seu|conversa|conversas|chave|chaves|arquivo|arquivos|ajustes|mensagem|resposta|apagar|escolha|nenhum|nenhuma|mais|uma|seus|suas)\b/i, ES = new Set(['mensaje', 'respuesta']);
const sobras = new Map();
for (const [nav, id, dir] of [[['en-GB', 'en'], 'en', 'ltr'], [['es-AR'], 'es', 'ltr'], [['ar-EG'], 'ar', 'rtl'], [['fr-CA', 'en'], 'fr', 'ltr'], [['zh-TW'], 'zh', 'ltr'], [['ja'], 'ja', 'ltr'], [['de-AT'], 'de', 'ltr'], [['vi', 'ko-KR'], 'ko', 'ltr'], [['sv-SE'], 'en', 'ltr']]) {
  if (SO && !SO.includes(id)) continue;
  const { w, d, CA, erros, espera } = await abrir({ idioma: nav }); await espera(60);
  ok(CA.idioma.id === id && d.documentElement.dir === dir, `${nav[0]} abre em ${id}, ${dir}`);
  const ver = onde => { const it = d.createTreeWalker(d.body, 4), t = []; let n; while ((n = it.nextNode())) { if (/^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA)$/.test(n.parentNode.nodeName) || n.parentNode.closest('[lang]:not(html),.idioma-nome')) continue; t.push(n.nodeValue); } for (const e of d.querySelectorAll('[aria-label],[title],[placeholder]')) for (const a of ['aria-label', 'title', 'placeholder']) if (e.hasAttribute(a)) t.push(e.getAttribute(a)); for (const x of t) { const s = x.trim(); if (s && (/\{\d\}|undefined|\[object/.test(s) || (id !== 'es' ? PT.test(s) : /[ãõ]|ção|\bnão\b|\bvocê\b/i.test(s))) && !/Português/.test(s)) { const k = id + ' ' + s.slice(0, 110); if (!sobras.has(k)) sobras.set(k, onde); } } };
  ver('início');
  for (const v of CA.vistas.lista?.() || []) { try { CA.casca.mostrarVista(v.id); await espera(25); ver('tela ' + v.id); } catch (e) { ok(false, id + ' tela ' + v.id + ' ' + e.message); } }
  for (const a of CA.ajustes.lista()) { try { CA.casca.abrirAjustes(a.id); await espera(25); ver('ajustes ' + a.id); } catch (e) { ok(false, id + ' ajustes ' + a.id + ' ' + e.message); } }
  CA.comandos.lista().forEach(c => { const n = typeof c.nome === 'function' ? c.nome() : c.nome; if (id !== 'es' && PT.test(n || '')) sobras.set(id + ' ' + n, 'comando ' + c.id); });
  ok(!erros.length, `${id} sem erros` + (erros.length ? ': ' + erros.slice(0, 3).join(' | ').slice(0, 500) : '')); w.close();
}
for (const [k, o] of sobras) console.log('  sobra', o, '·', k);
ok(!sobras.size, 'nenhum português sobrando nas telas');
/* demonstração em inglês e em espanhol: o pedido na língua da pessoa acha a resposta certa */
if (!SO) for (const [nav, casos, cumprimento] of [[['en'], [['Make flashcards', '.blv-cartoes, .blv-cartao, .blv'], ['Create a restaurant website', 'pre, .palco-cartao, [class*=cartao]']], /demo/i], [['es'], [['Haz una lista de compras', '.blv-lista']], /demostraci/i]]) {
  const { w, d, CA, erros, espera } = await abrir({ idioma: nav, ls: { 'murmelyn:p:modelo': JSON.stringify({ provId: 'demo', modelo: 'demo-rapido' }) } }); CA.demo.ritmo = 0;
  const pedir = async t => { CA.conversas.nova?.(); const r = await CA.provedores.conversar({ provId: 'demo', modelo: 'demo-rapido', mensagens: [{ papel: 'user', partes: [{ tipo: 'texto', texto: t }] }] }); return r.texto; };
  ok(cumprimento.test(await pedir(nav[0] === 'en' ? 'Hello' : 'Hola')), nav + ' cumprimenta na língua');
  for (const [t, sel] of casos) { const tx = await pedir(t), alvo = d.createElement('div'); d.body.append(alvo); CA.markdown.renderizar(tx, alvo); await espera(20); ok(alvo.querySelector(sel), `${nav}: "${t}"`); }
  ok(/180/.test(await pedir(nav[0] === 'en' ? 'How much is 15 * 12?' : '¿Cuánto es 15 * 12?')), nav + ' faz a conta');
  ok(!erros.length, nav + ' demonstração sem erros ' + erros.slice(0, 2).join(' ').slice(0, 300)); w.close();
}
const falta = [];
for (const id of ['en', 'es']) { const x = JSON.parse(fs.readFileSync(new URL(`../idiomas/${id}.json`, import.meta.url))); for (const k in en) if (!(k in x)) falta.push(id + ' ' + k); }
ok(!falta.length, 'inglês e espanhol completos' + (falta.length ? ': faltam ' + falta.length : ''));
console.log(ruins ? ruins + ' falhas' : 'tudo certo'); process.exit(ruins ? 1 : 0);
