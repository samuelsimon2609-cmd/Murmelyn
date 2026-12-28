// As 12 funções na mesma página: cada vista, cada ajuste e cada comando abre sem erro, no computador e no celular.
import assert from 'assert'; import { abrir } from './ambiente.mjs';
const falhas = []; let n = 0; const ok = (nome, c) => { n++; if (!c) { falhas.push(nome); console.log('FALHA', nome); } };
for (const [onde, op] of [['computador', { largura: 1366, altura: 768 }], ['celular', { largura: 390, altura: 844, toque: true, escuro: true }]]) {
  const p = await abrir(op), { CA, d, espera, erros } = p; CA.provedores.ligar('demo'); CA.motor.definirModelo('demo', 'demo-rapido'); CA.demo.ritmo = Infinity; let visto = 0;
  const limpo = nome => { ok(`${onde}: ${nome} sem erro ${erros.slice(visto).map(e => e.slice(0, 300)).join(' | ')}`, erros.length === visto); visto = erros.length; };
  const r = await CA.motor.enviar({ texto: 'Crie o site de um restaurante' }); await r.fim; await espera(150); limpo('resposta com página');
  ok(onde + ': cartão da página', d.querySelector('.pv-cartao')); CA.palcoCodigo.abrirUltima(); await espera(120); limpo('painel da prévia'); ok(onde + ': iframe preso', [...d.querySelectorAll('iframe.pv-quadro')].every(f => !/allow-same-origin/.test(f.getAttribute('sandbox')))); CA.casca.palco.fechar(); await espera(30);
  for (const v of CA.vistas.lista()) { if (v.id === 'projeto') continue; CA.casca.mostrarVista(v.id); await espera(60); ok(`${onde}: vista ${v.id} tem conteúdo`, d.querySelector('#vista').textContent.trim().length > 10); limpo('vista ' + v.id); }
  const pr = CA.organizacao; ok(onde + ': organização', pr); CA.casca.mostrarConversa();
  for (const a of CA.ajustes.lista()) { if (a.quando && !a.quando()) continue; CA.casca.abrirAjustes(a.id); await espera(70); limpo('ajuste ' + a.id); const c = d.querySelector('dialog .aj-corpo'); ok(`${onde}: ajuste ${a.id} tem conteúdo`, c && c.textContent.trim().length > 20); }
  d.querySelectorAll('dialog[open]').forEach(x => x.close?.()); await espera(30);
  CA.paleta.abrir(); await espera(80); ok(onde + ': paleta', CA.paleta.aberta()); CA.paleta.fechar(); limpo('paleta');
}
console.log(falhas.length ? `${falhas.length} de ${n} falharam` : `ok: ${n} provas das 12 funções`); process.exit(falhas.length ? 1 : 0);
