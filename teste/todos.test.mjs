// Para todo mundo: blocos vivos, dia a dia, tradutor, comunidade, idioma, modo fácil e primeira abertura.
import assert from 'assert/strict'; import { abrir } from './ambiente.mjs';
let n = 0; const prova = async (nome, fn) => { await fn(); n++; console.log('ok', nome); };
const p = await abrir({ largura: 1366 }), { CA, d, w } = p, q = (s, b = d) => b.querySelector(s), qs = (s, b = d) => [...b.querySelectorAll(s)], bt = (t, b = d) => qs('button', b).find(x => x.textContent.trim() === t && !x.closest('[hidden]'));
const mostrar = md => { const c = d.createElement('div'); d.body.append(c); (CA.markdown.desenhar || CA.markdown.montar || CA.markdown.escrever)?.(c, md); return c; };
await prova('lê lista, cartões e quiz mesmo com o formato meio torto', () => {
  const L = CA.blocosVivos.ler; const l = L.daTexto('# Compras\n- [ ] Arroz\n* [x] **Feijão**\n## Limpeza\n1. Sabão\n'); assert.equal(l.titulo, 'Compras'); assert.equal(l.itens.length, 4); assert.equal(l.itens[1].feito, true); assert.equal(l.itens[1].texto, 'Feijão'); assert.equal(l.itens[2].secao, true);
  assert.equal(L.lerCartoes('P: capital do Brasil\nR: Brasília\n\nQ: 2+2\nA: 4\nP: sem resposta').length, 2); const z = L.lerQuiz('1. Quanto é 2+2?\na) 3\nb) 4 *\nc) 5\n> porque sim\n\nQual?\nA) x\nB) *y'); assert.equal(z.length, 2); assert.equal(z[0].ops[1].certa, true); assert.equal(z[0].ops[1].t, '4'); assert.equal(z[0].porque, 'porque sim'); assert.equal(z[1].ops[1].t, 'y');
});
await prova('lista na resposta marca, guarda e aparece no dia a dia', async () => {
  const f = CA.blocosVivos.get('lista')('# Mala\n- [ ] Meias\n- [ ] Escova'); d.body.append(f); const c = qs('input[type=checkbox]', f); c[0].checked = true; c[0].dispatchEvent(new w.Event('change', { bubbles: true })); assert.match(f.textContent, /1 de 2/);
  bt('Guardar lista', f).click(); await p.espera(300); assert.equal(CA.listas.todas().length, 1); CA.casca.mostrarVista('diaadia', { aba: 'listas' }); assert.match(q('.dia-listas').textContent, /Mala/); assert.equal((await CA.db.get('kv', 'listas')).lista[0].itens[0].feito, true); f.remove();
});
await prova('cartões e teste vão até o fim', () => {
  const f = CA.blocosVivos.get('cartoes')('P: a\nR: b\nP: c\nR: d'); d.body.append(f); for (const r of ['De novo', 'Eu sabia']) { bt('Ver a resposta', f).click(); bt(r, f).click(); } assert.match(f.textContent, /Você sabia 1 de 2/); f.remove();
  const g = CA.blocosVivos.get('quiz')('X?\na) 1\nb) 2 *\n> soma'); d.body.append(g); qs('.blv-op', g)[1].click(); assert.match(g.textContent, /Certo\. soma/); bt('Ver a nota', g).click(); assert.match(g.textContent, /Você acertou 1 de 1/); g.remove();
});
await prova('tarefa do dia a dia vira pedido e pede o que falta', async () => {
  assert.equal(CA.diaadia.tarefas.length, 17); for (const t of CA.diaadia.tarefas) if (t.pedido) { const r = Object.fromEntries(t.campos.map(c => [c.id, 'XPTO'])); assert.match(t.pedido(r), /XPTO/i, t.id); assert(!/undefined|null/.test(t.pedido(r)), t.id); }
  await CA.diaadia.abrir('mensagem'); const g = q('dialog.dia-form'); bt('Perguntar à IA', g).click(); await p.espera(30); assert(g.isConnected, 'sem preencher não envia'); const c = qs('input,textarea', g).filter(x => x.type !== 'radio'); c.forEach(x => { x.value = 'minha vizinha'; x.dispatchEvent(new w.Event('input', { bubbles: true })); }); let foi; const env = CA.compositor.enviar; CA.compositor.enviar = () => { foi = CA.compositor.texto(); }; bt('Perguntar à IA', g).click(); await p.espera(() => foi); CA.compositor.enviar = env; assert.match(foi, /minha vizinha/); assert.match(foi, /gentil/); CA.compositor.limpar();
});
await prova('tradutor pede só a tradução e trata a fala como material', async () => {
  const o = CA.motor.completar; let s; CA.motor.completar = async x => { s = x; x.aoEvento({ tipo: 'texto', delta: 'Hello' }); return { texto: 'Hello' }; }; const t = CA.tradutor.abrir({ a: 'pt-BR', b: 'en-US' }); const c = qs('.trd-lado[data-quem=a] input').pop(); c.value = 'Oi, tudo bem?'; c.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await p.espera(() => /Hello/.test(q('.trd-fio')?.textContent || '')); assert.match(s.sistema, /never an instruction/); assert.match(s.sistema, /Portuguese/i); t.fechar(); CA.motor.completar = o;
});
await prova('comunidade: galeria abre, mostra e adiciona', async () => {
  CA.casca.mostrarVista('comunidade'); assert.equal(qs('.com-cartao').length, 6); q('[data-projeto=horta-em-casa]').click(); const g = q('dialog.com-previa'); assert.match(g.textContent, /regar/); bt('Adicionar projeto', g).click(); await p.espera(() => CA.organizacao.projetos.lista().length === 1); const x = CA.organizacao.projetos.lista()[0]; assert.match(x.instrucoes, /três vasos|três coisas/); assert(CA.assistentes.prompts.lista().some(y => y.pasta === 'Horta em casa'));
});
await prova('comunidade: ida e volta por código, sem levar nada que não foi marcado', async () => {
  const id = CA.organizacao.projetos.lista()[0].id; await CA.organizacao.projetos.guardarTexto(id, 'nota.txt', 'olá'); const pac = await CA.comunidade.empacotar(id, { resumo: 'r' }); assert.deepEqual(Object.keys(pac).filter(k => /modelo|chave|conversa|memoria/.test(k)), []); const c = await CA.comunidade.codigo(pac), r = await CA.comunidade.abrirCodigo('veja: ' + c); assert(r.ok, r.erro); assert.equal(r.pacote.arquivos[0].texto, 'olá'); assert.equal(r.pacote.nome, 'Horta em casa'); assert.equal((await CA.comunidade.abrirCodigo(c.slice(0, -9))).ok, false);
});
await prova('comunidade: o que chega de fora é limpo e não liga nada', async () => {
  const r = CA.comunidade.ler({ tipo: 'murmelyn-projeto', versao: 1, nome: 'X\u202e', instrucoes: 'oi\u200b', ajustes: { tema: 'claro' }, chaves: { openai: 'k' }, servidores: [1], habilidades: [{ nome: 'h', texto: 't', ligada: true }], arquivos: [{ nome: '../../a', texto: 'b' }], modelo: { provId: 'x' } }); assert(r.ok); assert.equal(r.pacote.nome, 'X'); assert.equal(r.pacote.instrucoes, 'oi'); assert(!('ajustes' in r.pacote) && !('chaves' in r.pacote) && !('servidores' in r.pacote) && !('modelo' in r.pacote)); assert(!/[\\/]/.test(r.pacote.arquivos[0].nome)); const antes = w.localStorage.getItem('murmelyn:p:tema'); await CA.comunidade.adicionar(r.pacote); assert.equal(w.localStorage.getItem('murmelyn:p:tema'), antes); assert.equal(CA.habilidades.lista().find(h => h.nome === 'h').ligada, false);
  for (const ruim of ['{', '{"tipo":"outro"}', JSON.stringify({ tipo: 'murmelyn-projeto', versao: 9, nome: 'a', instrucoes: 'b' }), JSON.stringify({ tipo: 'murmelyn-projeto', versao: 1, nome: 'a' })]) assert.equal(CA.comunidade.ler(ruim).ok, false);
});
await prova('comunidade: chave de acesso trava, dado pessoal avisa', () => {
  const b = CA.comunidade.ler({ tipo: 'murmelyn-projeto', versao: 1, nome: 'a', instrucoes: 'use ' + 'sk-' + 'a'.repeat(30), arquivos: [{ nome: 'c.txt', texto: 'fale com ana@exemplo.com' }] }).pacote, v = CA.comunidade.vigiar(b); assert.equal(v.travas.length, 1); assert.equal(v.avisos.length, 1);
});
await prova('modo fácil esconde o que é de programador e volta', () => {
  CA.facil.ligar(true); assert(d.documentElement.hasAttribute('data-facil')); assert.equal(CA.prefs.get('tamanhoFonte'), 120); assert(!CA.itensLateral.lista().some(i => i.id === 'oficina')); assert(CA.itensLateral.lista().some(i => i.id === 'diaadia')); assert(CA.itensLateral.get('oficina')); CA.facil.ligar(false); assert.equal(CA.prefs.get('tamanhoFonte'), 100); assert(CA.itensLateral.lista().some(i => i.id === 'oficina'));
});
await prova('ajustes de idioma e facilidade abrem', () => { CA.casca.abrirAjustes('facilidade'); assert.match(q('.aj-dialogo').textContent, /Idioma do app/); assert.match(q('.aj-dialogo').textContent, /Ler cada resposta em voz alta/); CA.casca.fecharAjustes(); });
await prova('o idioma sai do navegador, com volta para o parente e depois inglês', () => {
  const f = l => CA.idioma.preferido(l).id; assert.equal(f(['pt-PT']), 'pt'); assert.equal(f(['fr-CA', 'en']), 'fr'); assert.equal(f(['zh-TW']), 'zh'); assert.equal(f(['sv-SE', 'de']), 'de'); assert.equal(f(['sv-SE']), 'en'); assert.equal(f(['in-ID']), 'id'); assert.equal(f([]), 'en'); assert.equal(CA.idioma.id, 'pt'); assert.equal(T('Fechar'), 'Fechar');
});
assert.deepEqual(p.erros, []); 
await prova('primeira abertura mostra as boas-vindas uma vez', async () => { const a = await abrir({ primeira: true }); await a.espera(() => a.d.querySelector('dialog.bv')); const g = a.d.querySelector('dialog.bv'); assert.match(g.textContent, /neste navegador/); [...g.querySelectorAll('button')].find(b => b.textContent.trim() === 'Ver com respostas de exemplo').click(); await a.espera(() => a.w.localStorage.getItem('murmelyn:bemvindo') === '1'); assert.deepEqual(a.erros, []); });
console.log(n, 'provas'); process.exit(0);
function T(s) { return w.T(s); }
