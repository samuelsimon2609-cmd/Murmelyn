/* Murmelyn: o que a busca geral (Ctrl K) também encontra: documentos, páginas criadas, arquivos, papéis de trabalho, tabelas, agenda e memória.
   Procura no nome e no texto de dentro. Quando a palavra está no texto, o resultado mostra o pedaço em que ela aparece.
   CA.achados = { fontes, preparar() } */
'use strict';
(function (CA) {
  const LIMITE = 40000, plano = t => String(t || '').replace(/```[\s\S]*?```/g, ' ').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[#*_`>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, LIMITE);
  const curto = t => plano(t).slice(0, 110), dia = q => q ? CA.util.dataCurta(q) : '';
  let guardados = [];
  const ICONES = { documento: 'arquivo', imagem: 'imagem', arquivo: 'arquivo', pagina: 'arquivo-codigo' };
  const seguro = f => { try { return f() || []; } catch (e) { return []; } };
  const fontes = [
    { id: 'guardado', grupo: T('Documentos e arquivos'), max: 5, peso: 3, itens: () => guardados.map(x => ({ tipo: 'guardado', id: x.id, nome: x.nome, desc: x.resumo, corpo: x.corpo, icone: x.icone || ICONES[x.tipo] || 'arquivo', nota: dia(x.quando), quando: x.quando, termos: 'documento arquivo pagina biblioteca', fazer: () => x.abrir() })) },
    { id: 'trabalho', grupo: T('Trabalho'), max: 4, peso: 3, itens: () => seguro(() => CA.trabalho.lista()).map(p => ({ tipo: 'trabalho', id: p.id, nome: p.titulo || CA.trabalho.TIPOS[p.tipo].nome, desc: [CA.trabalho.TIPOS[p.tipo].nome + ' ' + p.numero, p.cliente?.nome, CA.trabalho.nomeEstado(p)].filter(Boolean).join(', '), corpo: plano([p.cliente?.nome, ...(p.itens || []).map(i => i.nome), p.texto, p.condicoes].join(' ')), icone: 'maleta', nota: dia(p.mudado), quando: p.mudado, termos: 'proposta contrato cobranca recibo cliente ' + (p.numero || ''), fazer: () => CA.trabalho.abrir(p.id) })) },
    { id: 'tabela', grupo: T('Tabelas'), max: 3, peso: 2, itens: () => seguro(() => CA.lote.lista()).map(t => ({ tipo: 'tabela', id: t.id, nome: t.titulo || T('Tabela em lote'), desc: CA.util.num(t.linhas.length) + ' ' + (t.linhas.length === 1 ? T('linha') : T('linhas')), corpo: plano([...t.linhas.map(l => l.nome), ...Object.values(t.celulas || {}).map(c => c.texto)].join(' ')), icone: 'planilha', nota: dia(t.mudado), quando: t.mudado, termos: 'tabela lote planilha', fazer: () => CA.lote.abrir(t.id) })) },
    { id: 'lembrete', grupo: T('Agenda'), max: 3, peso: 2, itens: () => seguro(() => CA.agenda.lista()).filter(x => x.ligada).map(x => ({ tipo: 'lembrete', id: x.id, nome: x.titulo || curto(x.pedido) || T('Lembrete'), desc: new Date(x.quando).toLocaleString(CA.idioma.local, { dateStyle: 'medium', timeStyle: 'short' }), corpo: plano(x.pedido), icone: 'agenda', termos: 'agenda lembrete', fazer: () => CA.casca.mostrarVista('agenda') })) },
    { id: 'memoria', grupo: T('Memória'), max: 3, peso: 1, itens: () => seguro(() => CA.memoria.lista()).map(m => ({ tipo: 'memoria', id: m.id, nome: curto(m.texto), icone: 'memoria', termos: 'memoria lembra', fazer: () => CA.memoria.abrir ? CA.memoria.abrir() : CA.casca.abrirAjustes('memoria') })) }
  ];
  async function preparar() {
    await Promise.all([CA.documentos, CA.trabalho, CA.lote, CA.agenda].map(async x => { try { await x?.pronto?.(); } catch (e) { /* sem banco: fica o que já estava na tela */ } }));
    try { guardados = (await CA.documentos?.juntar?.() || []).slice(0, 600).map(x => ({ ...x, corpo: x.d ? plano(x.d.texto) : '' })); } catch (e) { guardados = []; }
  }
  CA.achados = { fontes, preparar };
  for (const f of fontes) CA.paleta?.fontes.registrar(f);
})(window.CA);
