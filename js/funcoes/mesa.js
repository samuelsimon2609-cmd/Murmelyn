/* Murmelyn: a mesa de trabalho. O que planilhas, quadros e animações têm em comum.
   CA.mesa.loja({prefixo, evento, certo(x)}) -> { pronto(), lista(), get(id), criar(x), salvar(x), tirar(id) -> desfazer }   cada peça mora em kv como '<prefixo>:<id>', então entra na cópia e na troca de aparelho
   CA.mesa.galeria(caixa, {titulo, texto, loja, icone, novo, modelos:[{nome, icone, criar()}], mini(x) -> elemento, abrir(id), importar})   a tela com tudo o que existe
   CA.mesa.pedirIA({sistema, texto, sinal}) -> objeto   pede só um JSON ao modelo em uso e devolve lido
   CA.mesa.historia(ler, por) -> { marca(), desfazer(), refazer(), pode() } */
'use strict';
(function (CA) {
  const U = CA.util, el = U.el, ui = () => CA.ui;
  function loja({ prefixo, evento, certo }) {
    const m = new Map(), re = new RegExp('^' + prefixo + ':'); let lidos = null, canal = null; const avisa = () => CA.bus.emit(evento);
    try { canal = new BroadcastChannel('murmelyn-' + prefixo); canal.unref?.(); canal.onmessage = async e => { const x = certo(await CA.db.get('kv', String(e.data)).catch(() => null)); x ? m.set(x.id, x) : m.delete(String(e.data)); avisa(); }; } catch (e) { /* uma aba só */ }
    const pronto = () => lidos ||= CA.db.todos('kv').then(l => { for (const y of l || []) if (re.test(y?.id)) { const x = certo(y); if (x) m.set(x.id, x); } avisa(); }).catch(() => {});
    const por = x => CA.db.por('kv', x).then(() => { canal?.postMessage(x.id); return true; }).catch(() => { ui().aviso(T('Não consegui guardar. O espaço deste navegador pode ter acabado.'), { tipo: 'erro', id: 'mesa-erro' }); return false; });
    const L = { pronto, lista: () => [...m.values()].sort((a, b) => b.mudado - a.mudado), get: id => m.get(id), salvar(x) { x.mudado = Date.now(); m.set(x.id, x); avisa(); return por(x); }, criar(x) { const y = certo({ ...x, id: prefixo + ':' + U.uid(), criado: Date.now(), mudado: Date.now() }); L.salvar(y); return y; }, tirar(id) { const x = m.get(id); m.delete(id); CA.db.tirar('kv', id).then(() => canal?.postMessage(id)).catch(() => {}); avisa(); return () => { if (x) L.salvar(x); }; } }; return L;
  }
  function galeria(caixa, { titulo, texto, loja: L, icone, novo, modelos = [], mini, abrir, importar, evento }) {
    const grade = el('div'), nomeDe = x => x.titulo || T('Sem título');
    const opcoes = (b, x) => ui().menu(b, [{ nome: T('Abrir'), icone: 'externo', fazer: () => abrir(x.id) }, { nome: T('Mudar o nome'), icone: 'editar', fazer: async () => { const n = await ui().perguntar({ titulo: T('Mudar o nome'), rotulo: T('Nome'), valor: x.titulo }); if (n) { x.titulo = n.slice(0, 120); L.salvar(x); } } }, { nome: T('Duplicar'), icone: 'copiar', fazer: () => L.criar({ ...JSON.parse(JSON.stringify(x)), titulo: nomeDe(x) + ' 2' }) }, { nome: T('Apagar'), icone: 'lixo', perigo: true, fazer: () => { const volta = L.tirar(x.id); ui().aviso(T`${nomeDe(x)} foi apagado`, { acao: { texto: T('Desfazer'), fazer: volta } }); } }]);
    const pintar = () => { const l = L.lista(); grade.replaceChildren(l.length ? el('ul.msa-grade', { role: 'list' }, l.map(x => el('li.msa-item', el('button.msa-abre', { type: 'button', onclick: () => abrir(x.id) }, el('span.msa-capa', { 'aria-hidden': 'true' }, mini(x)), el('strong', nomeDe(x)), el('span', U.dataCurta(x.mudado))), ui().botaoIcone('mais-opcoes', T`Opções de ${nomeDe(x)}`, (e, b) => opcoes(b || e.currentTarget, x), { tam: 'p' })))) : el('p.msa-nada', T('O que você criar fica aqui, neste navegador.'))); };
    caixa.append(el('div.msa', el('header.msa-topo', el('div', el('h1.tv', titulo), el('p', texto)), el('div.msa-bts', importar ? ui().botao({ texto: T('Importar'), icone: 'subir', fazer: importar }) : null, ui().botao({ texto: novo.texto, icone: 'mais', tipo: 'principal', fazer: novo.fazer }))), modelos.length ? el('section', el('h2', T('Começar com um modelo')), el('div.msa-modelos', modelos.map(m => el('button', { type: 'button', onclick: () => m.criar() }, CA.icone(m.icone || icone, 18), el('span', m.nome))))) : null, el('section', el('h2', T('Seus')), grade)));
    pintar(); L.pronto().then(pintar); const s = CA.bus.on(evento, pintar); return () => s?.();
  }
  async function pedirIA({ sistema, texto, sinal, tarefa = 'mesa', maxTokens = 8000 }) {
    const m = CA.motor.modelo(), r = await CA.motor.completar({ provId: m.provId, modelo: m.modelo, tipo: tarefa, sinal, params: { maxTokens }, sistema: sistema + '\nResponda só com o JSON, sem texto em volta.', texto }), j = /\{[\s\S]*\}/.exec(r.texto.replace(/```\w*/g, ''));
    try { return JSON.parse(j[0]); } catch (e) { throw new Error(T('A IA não respondeu no formato certo. Tente de novo ou use outro modelo.')); }
  }
  function historia(ler, por) { const antes = [], depois = []; let ult = JSON.stringify(ler()); return { marca() { const a = JSON.stringify(ler()); if (a === ult) return false; antes.push(ult); if (antes.length > 80) antes.shift(); depois.length = 0; ult = a; return true; }, desfazer() { if (!antes.length) return false; depois.push(ult); ult = antes.pop(); por(JSON.parse(ult)); return true; }, refazer() { if (!depois.length) return false; antes.push(ult); ult = depois.pop(); por(JSON.parse(ult)); return true; }, pode: () => ({ d: !!antes.length, r: !!depois.length }) }; }
  /* ferramenta e formato só vão para a IA quando o assunto aparece: nas outras mensagens não custam nada */
  CA.assunto = (c, re, n = 3) => { c = c?.nos ? c : CA.conversas?.atual?.(); return !!c && CA.conversas.caminho(c).filter(x => x.papel === 'user').slice(-n).some(x => { const t = CA.conversas.textoDe(x); return re.test(t) || re.test(U.semAcento(t)); }); };
  CA.mesa = { loja, galeria, pedirIA, historia };
})(window.CA);
