// Aperta cada botão de cada tela e de cada aba dos ajustes. Botão que não faz nada, ou que dá erro, aparece aqui.
import { abrir } from './ambiente.mjs';
const p = await abrir({ largura: 1366, altura: 768 }), { CA, d, espera, erros } = p, J = d.defaultView, falhas = [];
CA.provedores.ligar('demo'); CA.demo.ritmo = Infinity; await CA.conversas.nova(); const r = await CA.motor.enviar({ texto: 'oi' }); await r?.fim; await espera(120);
const NAO = /apagar|limpar tudo|recarregar|instalar|sair|come[cç]ar do zero|tirar tudo|baixar|exportar/i; let efeitos = 0; const conta = () => { efeitos++; };
for (const k of ['open']) J[k] = () => { conta(); return null; }; J.print = conta; try { Object.defineProperty(J.navigator, 'clipboard', { value: { writeText: async () => conta(), write: async () => conta(), readText: async () => { conta(); return ''; } }, configurable: true }); } catch (e) {}
J.URL.createObjectURL = () => { conta(); return 'blob:x'; }; const cliqueInput = J.HTMLInputElement.prototype.click; J.HTMLInputElement.prototype.click = function () { if (this.type === 'file') { conta(); return; } return cliqueInput.call(this); };
new J.MutationObserver(conta).observe(d.documentElement, { subtree: true, childList: true, attributes: true, characterData: true }); const e0 = CA.bus.emit; CA.bus.emit = function (...a) { conta(); return e0.apply(this, a); }; const f0 = J.fetch; J.fetch = (...a) => { conta(); return f0(...a); };
const nomeDe = b => (b.getAttribute('aria-label') || b.textContent || b.dataset.dica || '?').trim().replace(/\s+/g, ' ').slice(0, 60);
const fecharTudo = () => { for (const x of d.querySelectorAll('dialog[open]')) { try { x.close(); } catch (e) {} x.remove(); } d.querySelectorAll('.menu,.popover').forEach(x => x.remove()); };
let total = 0;
async function varrer(onde, abrir) {
  await abrir(); await espera(40); const raiz = () => (/^ajustes/.test(onde) ? d.querySelector('dialog[open] .aj-corpo') || d.querySelector('dialog[open]') : d.querySelector('#vista')); const n = raiz()?.querySelectorAll('button:not(:disabled)').length || 0;
  for (let i = 0; i < Math.min(n, 60); i++) {
    fecharTudo(); await abrir(); await espera(15); const b = raiz()?.querySelectorAll('button:not(:disabled)')[i]; if (!b) continue; const nome = nomeDe(b); if (NAO.test(nome) || b.closest('[hidden]') || b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-selected') === 'true' || b.getAttribute('aria-checked') === 'true') continue;
    await espera(5); efeitos = 0; const ne = erros.length; try { b.click(); } catch (e) { erros.push(e.stack); } await espera(25); total++; if (erros.length > ne) falhas.push(`${onde}: "${nome}" deu erro: ${String(erros.at(-1)).slice(0, 220)}`); else if (!efeitos) falhas.push(`${onde}: "${nome}" não faz nada`);
  }
  fecharTudo();
}
const so = process.argv[2]; const vs = CA.vistas.lista().map(v => v.id).filter(x => !so || x === so), aj = CA.ajustes.lista().map(a => a.id).filter(x => !so || x === so);
for (const v of vs) await varrer('tela ' + v, () => CA.casca.mostrarVista(v)); CA.casca.mostrarConversa();
if (!so || so === 'trabalho') { const W = CA.trabalho, L = CA.lote; for (const aba of ['marca', 'tabelas']) await varrer('trabalho ' + aba, () => CA.casca.mostrarVista('trabalho', { aba }));
  for (const tipo of Object.keys(W.TIPOS)) for (const estado of Object.keys(W.TIPOS[tipo].estados)) { if (estado === 'recusado') continue; const p = W.criar({ tipo, titulo: 'Peça', cliente: { nome: 'Ana' }, texto: 'oi', itens: [{ nome: 'x', qtd: 1, valor: 2 }] }); await varrer(`papel ${tipo} ${estado}`, () => { p.estado = estado; CA.casca.mostrarVista('papel', { id: p.id }); }); }
  const t = L.criar({ titulo: 'T' }); await varrer('tabela vazia', () => L.abrir(t.id)); await L.porTextos(t, [{ nome: 'a', texto: 'texto um' }]); t.celulas[`${t.linhas[0].id}|${t.colunas[0].id}`] = { texto: 'r', trecho: 'texto um', estado: 'ok', conferido: true }; await varrer('tabela', () => L.abrir(t.id)); }
for (const a of aj) await varrer('ajustes ' + a, () => CA.casca.abrirAjustes(a));
console.log(falhas.length ? falhas.join('\n') + `\n${falhas.length} de ${total} botões com problema` : `ok: ${total} botões respondem`); process.exit(falhas.length ? 1 : 0);
