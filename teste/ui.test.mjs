// Testa CA.ui em jsdom: teclado dos menus, foco dos diálogos, confirmar, perguntar, avisos, seleção, controles. Uso: node ui.test.mjs
import assert from 'assert/strict';
import { abrir } from './ambiente.mjs';
const SO = ['js/nucleo.js', 'js/icones.js', 'js/ui.js'];
let n = 0; const ok = (nome, c) => { assert.ok(c, nome); n++; }; const igual = (nome, a, b) => { assert.deepEqual(a, b, nome); n++; };
async function cena(op) {
  const a = await abrir({ so: SO, ...op }); const { w, d } = a;
  const tecla = (key, extra = {}, alvo = d.activeElement) => { const e = new w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra }); alvo.dispatchEvent(e); return e; };
  const ponteiro = (tipo, alvo, x = {}) => { const e = new w.MouseEvent(tipo, { bubbles: true, cancelable: true, clientX: x.x || 0, clientY: x.y || 0 }); Object.defineProperty(e, 'pointerId', { value: x.id || 1 }); Object.defineProperty(e, 'pointerType', { value: x.tipo || 'mouse' }); alvo.dispatchEvent(e); return e; };
  const botao = (t, base = d) => [...base.querySelectorAll('button')].find(b => b.textContent.trim() === t || b.getAttribute('aria-label') === t);
  const mais = (t = 'Abrir') => { const b = a.CA.ui.botao({ texto: t }); d.body.append(b); return b; };
  return { ...a, ui: a.CA.ui, tecla, ponteiro, botao, mais, foco: () => d.activeElement?.textContent.trim() };
}
const pausa = ms => new Promise(r => setTimeout(r, ms));

{ // menu no computador
  const { ui, d, tecla, ponteiro, mais, foco, erros } = await cena();
  const feitos = []; const anc = mais(); anc.focus();
  const itens = [{ titulo: 'Conversa' }, { nome: 'Renomear', atalho: 'mod+r', fazer: () => feitos.push('r') }, { nome: 'Fixar', desligado: true }, { nome: 'Exportar', sub: [{ nome: 'Markdown', fazer: () => feitos.push('md') }, { nome: 'PDF' }] }, '-', { nome: 'Água' }, { nome: 'Apagar', perigo: true, fazer: () => feitos.push('a') }];
  let m = ui.menu(anc, itens);
  ok('papel de menu', m.el.querySelector('[role=menu]')); igual('começa no primeiro', foco().startsWith('Renomear'), true); igual('âncora avisa que abriu', anc.getAttribute('aria-expanded'), 'true');
  tecla('ArrowDown'); igual('pula desligado', foco(), 'Exportar'); tecla('End'); igual('End', foco(), 'Apagar'); tecla('ArrowDown'); ok('dá a volta', foco().startsWith('Renomear')); tecla('ArrowUp'); igual('volta ao fim', foco(), 'Apagar'); tecla('Home'); ok('Home', foco().startsWith('Renomear'));
  tecla('a'); igual('letra acha com acento', foco(), 'Água'); tecla('a'); igual('mesma letra anda', foco(), 'Apagar'); await pausa(650); tecla('e'); tecla('x'); igual('duas letras', foco(), 'Exportar');
  await pausa(650); tecla('ArrowRight'); igual('submenu abre com foco', foco(), 'Markdown'); tecla('ArrowLeft'); igual('esquerda volta ao pai', foco(), 'Exportar'); igual('um menu só', d.querySelectorAll('.menu').length, 1);
  tecla('Enter'); tecla('Escape'); igual('Esc fecha só o submenu', [d.querySelectorAll('.menu').length, foco()], [1, 'Exportar']); tecla('Escape'); igual('Esc fecha tudo', d.querySelectorAll('.menu').length, 0); ok('foco volta à âncora', d.activeElement === anc); igual('expanded falso', anc.getAttribute('aria-expanded'), 'false');
  ui.menu(anc, itens); tecla('ArrowDown'); tecla('Enter'); tecla('Enter'); igual('escolhe no submenu', feitos, ['md']); igual('fecha tudo ao escolher', d.querySelectorAll('.menu').length, 0);
  ui.menu(anc, itens); igual('segundo clique fecha', [ui.menu(anc, itens), d.querySelectorAll('.menu').length], [null, 0]);
  ui.menu(anc, itens); ponteiro('pointerdown', d.body); igual('clique fora fecha', d.querySelectorAll('.menu').length, 0);
  ui.menu(anc, itens); tecla('Tab'); igual('Tab fecha', d.querySelectorAll('.menu').length, 0);
  let liga = false; m = ui.menu(anc, () => [{ nome: 'Som', marcado: liga, manter: true, fazer: () => { liga = !liga; } }]); tecla('Enter'); await pausa(5); igual('manter redesenha a marca', [m.el.querySelector('.menu-item').getAttribute('aria-checked'), d.querySelectorAll('.menu').length], ['true', 1]); ok('foco fica no item', d.activeElement.classList.contains('menu-item')); m.fechar();
  m = ui.menuContexto({ preventDefault() {}, clientX: 40, clientY: 50 }, itens); ok('menu num ponto', m.el.style.left === '40px'); m.fechar();
  igual('nada sobrou', erros, []);
}
{ // dialogo
  const { ui, d, w, tecla, ponteiro, botao, mais } = await cena();
  const anc = mais(); anc.focus(); let fechou = 0;
  const campo = ui.campo({ rotulo: 'Nome' }); let x = ui.dialogo({ titulo: 'Título', descricao: 'Texto', corpo: campo, acoes: [{ texto: 'Voltar' }, { texto: 'Salvar', tipo: 'principal', fazer: () => false }], aoFechar: () => fechou++ });
  ok('título ligado', d.getElementById(x.el.getAttribute('aria-labelledby')).textContent === 'Título'); ok('foco no campo', d.activeElement === campo.entrada);
  botao('Salvar').focus(); tecla('Tab'); igual('Tab dá a volta', d.activeElement.getAttribute('aria-label'), 'Fechar'); tecla('Tab', { shiftKey: true }); igual('Shift+Tab também', d.activeElement.textContent, 'Salvar');
  botao('Salvar').click(); await pausa(5); ok('false mantém aberto', d.querySelector('dialog'));
  const sel = ui.selecao({ rotulo: 'Cor', opcoes: [{ valor: 1, nome: 'Azul' }, { valor: 2, nome: 'Verde' }], valor: 1 }); x.corpo.append(sel); sel.entrada.click(); ok('menu nasce dentro do diálogo', x.el.querySelector('.menu')); tecla('Escape'); igual('Esc fecha o menu e deixa o diálogo', [!!x.el.querySelector('.menu'), !!d.querySelector('dialog'), d.activeElement === sel.entrada], [false, true, true]);
  ui.aviso('Oi'); ok('aviso vai para dentro do modal', x.el.querySelector('#avisos .aviso'));
  tecla('Escape'); await pausa(5); igual('Esc fecha e devolve o foco', [d.querySelector('dialog'), d.activeElement === anc, fechou], [null, true, 1]); ok('avisos voltam para casa', d.getElementById('avisos').parentNode === d.body && d.querySelector('#avisos .aviso'));
  x = ui.dialogo({ titulo: 'A' }); ponteiro('pointerdown', x.el); x.el.click(); await pausa(5); ok('clique no fundo fecha', !d.querySelector('dialog'));
  x = ui.dialogo({ titulo: 'A' }); ponteiro('pointerdown', x.corpo); x.el.click(); await pausa(5); ok('arrastar de dentro para fora não fecha', d.querySelector('dialog')); x.fechar(); await pausa(5);
  x = ui.dialogo({ titulo: 'Preso', fechavel: false, corpo: 'x' }); tecla('Escape'); await pausa(5); ok('não fechável', d.querySelector('dialog')); x.fechar(); await pausa(5);
  let solta; x = ui.dialogo({ titulo: 'Demora', acoes: [{ texto: 'Ir', fazer: () => new Promise(r => { solta = r; }) }] }); const ir = botao('Ir'); ir.click(); ir.click(); await pausa(170); igual('ocupado', [ir.getAttribute('aria-busy'), !!d.querySelector('dialog')], ['true', true]); solta(); await pausa(5); ok('fecha depois da promessa', !d.querySelector('dialog'));
  const c = new w.Event('cancel', { cancelable: true }); x = ui.dialogo({ titulo: 'Voltar' }); x.el.dispatchEvent(c); await pausa(5); ok('evento cancel (voltar do Android)', c.defaultPrevented && !d.querySelector('dialog'));
}
{ // confirmar e perguntar
  const { ui, d, tecla, botao } = await cena();
  let p = ui.confirmar({ titulo: 'Apagar conversa?', texto: 'Some deste navegador.', sim: 'Apagar', perigo: true }); igual('perigo começa no Cancelar', d.activeElement.textContent, 'Cancelar'); igual('alertdialog', d.querySelector('dialog').getAttribute('role'), 'alertdialog'); botao('Apagar').click(); igual('sim', await p, true);
  p = ui.confirmar({ titulo: 'Seguir?' }); igual('foco no sim', d.activeElement.textContent, 'Confirmar'); tecla('Escape'); igual('Esc é não', await p, false);
  p = ui.confirmar({ titulo: 'Seguir?' }); botao('Cancelar').click(); igual('cancelar', await p, false);
  p = ui.perguntar({ titulo: 'Renomear', rotulo: 'Nome', valor: 'Antigo' }); const i = d.querySelector('dialog input'); igual('valor inicial', [i.value, d.activeElement === i], ['Antigo', true]); i.value = '  '; tecla('Enter'); await pausa(5); igual('vazio mostra erro', [i.getAttribute('aria-invalid'), d.querySelector('.campo-erro').hidden], ['true', false]); i.value = ' Novo '; tecla('Enter'); igual('Enter salva aparado', await p, 'Novo');
  p = ui.perguntar({ titulo: 'Renomear' }); tecla('Escape'); igual('desistir é null', await p, null);
  p = ui.perguntar({ titulo: 'Nome', validar: v => v === 'x' ? 'Já existe.' : '' }); d.activeElement.value = 'x'; botao('Salvar').click(); await pausa(5); ok('validar segura', d.querySelector('.campo-erro').textContent === 'Já existe.'); d.activeElement.value = 'y'; botao('Salvar').click(); igual('validar solta', await p, 'y');
}
{ // avisos
  const { ui, d, ponteiro, botao, CA } = await cena(); let desfez = 0; const qtd = () => d.querySelectorAll('.aviso').length;
  ui.aviso('Conversa apagada', { acao: { texto: 'Desfazer', fazer: () => desfez++ }, ms: 1000 }); botao('Desfazer').click(); await pausa(5); igual('desfazer', [desfez, qtd()], [1, 0]);
  const a = ui.aviso('Um', { ms: 60 }); a.pausar(); await pausa(100); igual('pausado fica', qtd(), 1); ui.aviso('Um', { ms: 60 }); igual('repetido não empilha', qtd(), 1); a.fechar(); await pausa(5);
  const b = ui.aviso('Some só', { ms: 950 }); ponteiro('pointerenter', b.el); await pausa(1000); igual('mouse em cima segura', qtd(), 1); ponteiro('pointerleave', b.el); await pausa(980); igual('some depois', qtd(), 0);
  for (const t of ['1', '2', '3', '4', '5']) ui.aviso(t); await pausa(5); igual('no máximo 3, novo em cima', [...d.querySelectorAll('.aviso-texto')].map(x => x.textContent), ['5', '4', '3']);
  ui.aviso('Falhou', { tipo: 'erro' }); await pausa(80); igual('erro é urgente', d.querySelector('[role=alert]').textContent, 'Falhou'); ui.aviso('<b>x</b>'); ok('texto nunca vira HTML', !d.querySelector('.aviso b')); void CA;
}
{ // controles
  const { ui, d, w, tecla, botao, ponteiro } = await cena(); const mud = []; const soltar = n => { d.body.append(n); return n; };
  const nomes = ['Azul', 'Verde', 'Vermelho', 'Índigo', 'Rosa', 'Preto', 'Branco', 'Cinza', 'Ouro', 'Prata'];
  const s = soltar(ui.selecao({ rotulo: 'Cor', opcoes: nomes.map((n, i) => ({ valor: i, nome: n, grupo: i < 5 ? 'Cores' : 'Outras' })), valor: 1, aoMudar: v => mud.push(v) }));
  s.entrada.focus(); tecla('ArrowDown'); const busca = d.querySelector('.menu-busca'); ok('lista longa tem busca com foco', d.activeElement === busca); ok('atual selecionado', d.getElementById(busca.getAttribute('aria-activedescendant')).textContent === 'Verde');
  busca.value = 'indi'; busca.dispatchEvent(new w.Event('input', { bubbles: true })); igual('busca sem acento', [...d.querySelectorAll('.menu-item')].filter(x => !x.hidden).map(x => x.textContent), ['Índigo']); igual('título sem itens some', [...d.querySelectorAll('.menu-titulo')].map(x => x.hidden), [false, true]);
  busca.value = 'zzz'; busca.dispatchEvent(new w.Event('input', { bubbles: true })); ok('nada encontrado', !d.querySelector('.menu-nada').hidden); busca.value = 'rosa'; busca.dispatchEvent(new w.Event('input', { bubbles: true })); tecla('Enter'); igual('escolheu', [s.valor, mud, s.entrada.textContent, d.activeElement === s.entrada], [4, [4], 'Rosa', true]); s.valor = 0; igual('gravar não avisa', [s.entrada.textContent, mud.length], ['Azul', 1]);
  const c = soltar(ui.selecao({ rotulo: 'Tema', opcoes: [{ valor: 'a', nome: 'Claro' }, { valor: 'b', nome: 'Escuro' }], valor: 'b' })); c.entrada.click(); igual('listbox', [d.querySelector('[role=listbox]') !== null, d.activeElement.getAttribute('aria-selected')], [true, 'true']); tecla('c'); tecla('Enter'); igual('por letra', c.valor, 'a');
  let sw; const i = soltar(ui.interruptor({ rotulo: 'Sons', descricao: 'Toques curtos', valor: false, aoMudar: v => { sw = v; } })); i.entrada.click(); igual('interruptor', [sw, i.valor, i.entrada.getAttribute('role')], [true, true, 'switch']); i.valor = false; igual('gravar', [i.valor, sw], [false, true]);
  let es; const e = soltar(ui.escolha({ rotulo: 'Tema', opcoes: [{ valor: 'auto', nome: 'Automático' }, { valor: 'claro', nome: 'Claro' }], valor: 'auto', aoMudar: v => { es = v; } })); e.querySelectorAll('input')[1].click(); igual('escolha', [es, e.valor, e.querySelector('.escolha').style.getPropertyValue('--i')], ['claro', 'claro', '1']);
  let dz; const z = soltar(ui.deslizante({ rotulo: 'Volume', min: 0, max: 100, valor: 50, formato: v => v + '%', aoMudar: v => { dz = v; } })); z.entrada.value = 80; z.entrada.dispatchEvent(new w.Event('input')); igual('deslizante', [dz, z.querySelector('output').textContent, z.entrada.style.getPropertyValue('--p')], [80, '80%', '0.8000']);
  let nu; const n1 = soltar(ui.numero({ rotulo: 'Limite', valor: 1000, min: 0, max: 5000, passo: 500, aoMudar: v => { nu = v; } })); n1.entrada.focus(); tecla('ArrowUp'); igual('número sobe', [nu, n1.entrada.value], [1500, '1500']); n1.entrada.value = '2.000'; n1.entrada.dispatchEvent(new w.Event('change')); igual('milhar com ponto', nu, 2000); n1.entrada.value = 'abc'; n1.entrada.dispatchEvent(new w.Event('change')); igual('lixo volta', n1.entrada.value, '2000'); n1.entrada.value = '99999'; n1.entrada.dispatchEvent(new w.Event('change')); igual('limite', nu, 5000);
  const n2 = soltar(ui.numero({ rotulo: 'Temp', valor: 1, max: 2, passo: .1, aoMudar: v => { nu = v; } })); n2.entrada.value = '0,7'; n2.entrada.dispatchEvent(new w.Event('change')); igual('vírgula', [nu, n2.entrada.value], [.7, '0,7']);
  const pw = soltar(ui.campo({ rotulo: 'Chave', tipo: 'password', valor: 'sk' })); botao('Mostrar', pw).click(); igual('mostrar segredo', pw.entrada.type, 'text'); pw.erro('Chave recusada.'); ok('erro descrito', pw.entrada.getAttribute('aria-describedby').endsWith('e')); pw.erro(''); igual('erro some', pw.entrada.getAttribute('aria-invalid'), null);
  let saiu = 0, ab; const abas = soltar(ui.abas([{ id: 'a', nome: 'Um', montar: k => { k.textContent = 'um'; return () => saiu++; } }, { id: 'b', nome: 'Dois', montar: k => { k.textContent = 'dois'; } }], { aoMudar: v => { ab = v; } })); abas.querySelector('[role=tab]').focus(); tecla('ArrowRight'); igual('abas', [ab, saiu, abas.querySelector('[role=tabpanel]').textContent, d.activeElement.textContent], ['b', 1, 'dois', 'Dois']); tecla('Home'); igual('Home nas abas', abas.valor, 'a');
  const bi = soltar(ui.botaoIcone('copiar', 'Copiar')); ponteiro('pointerover', bi); await pausa(520); igual('dica', d.querySelector('.dica')?.textContent, 'Copiar'); ponteiro('pointerdown', bi); ok('dica some no clique', !d.querySelector('.dica')); ponteiro('pointerout', bi); await pausa(320); ponteiro('pointerover', bi, { tipo: 'touch' }); await pausa(520); ok('sem dica no toque', !d.querySelector('.dica'));
  let vezes = 0; const bt = soltar(ui.botao({ texto: 'Testar', fazer: () => { vezes++; return pausa(200).then(() => { throw new Error('Failed'); }); } })); const erroAntes = w.console.error; w.console.error = () => {}; bt.click(); bt.click(); await pausa(160); igual('carregando', [bt.getAttribute('aria-busy'), vezes], ['true', 1]); await pausa(80); igual('erro vira aviso em português', [bt.getAttribute('aria-busy'), d.querySelector('.aviso-texto').textContent], [null, 'Não deu certo. Tente de novo.']); w.console.error = erroAntes;
  const pop = ui.popover(bt, () => ui.campo({ rotulo: 'X' }), { titulo: 'Filtro' }); ok('popover', d.querySelector('.popover[role=dialog]')); tecla('Escape'); ok('popover fecha e devolve', !d.querySelector('.popover') && d.activeElement === bt); void pop;
  for (const x of [ui.vazio({ icone: 'conversas', titulo: 'Nada', texto: 'x', acao: { texto: 'Criar' } }), ui.esqueleto(4), ui.progresso({ valor: 40 }), ui.progresso(), ui.chip({ texto: 'a', aoTirar() {} }), ui.chip({ texto: 'a', fazer() {}, aoTirar() {} }), ui.selo('Novo', 'ok'), ui.lista([{ nome: 'a', fazer() {}, fim: ui.selo('x') }]), ui.ajuste({ nome: 'a', descricao: 'b', controle: ui.selo('c') }), ui.grupo({ titulo: 'g', filhos: [] }), ui.tabela({ colunas: [{ id: 'a', nome: 'A', num: true }], linhas: [{ a: 0 }] }), ui.teclas('mod+shift+k'), ui.caixa({ rotulo: 'x', valor: true })]) ok('peça', soltar(x).isConnected);
}
{ // celular: menu vira folha, submenu troca a folha, arrastar fecha
  const { ui, d, w, ponteiro, botao, mais, tecla } = await cena({ largura: 390, altura: 844, toque: true });
  const anc = mais(); let fez = 0; const m = ui.menu(anc, [{ nome: 'Exportar', sub: [{ nome: 'PDF', fazer: () => fez++ }] }, { nome: 'Apagar' }], { titulo: 'Conversa' });
  ok('menu é diálogo', d.querySelector('dialog.dialogo--menu') && !d.querySelector('.menu')); botao('Exportar').click(); ok('entra no submenu', botao('PDF') && !botao('Apagar')); d.querySelector('.menu-volta').click(); ok('volta', botao('Apagar')); botao('Exportar').click(); botao('PDF').click(); await pausa(5); igual('faz depois de fechar', [fez, d.querySelector('dialog')], [1, null]); void m;
  const x = ui.dialogo({ titulo: 'Folha' }), topo = x.el.querySelector('.dialogo-topo'); ponteiro('pointerdown', topo, { y: 100 }); ponteiro('pointermove', topo, { y: 140 }); ponteiro('pointermove', topo, { y: 400, id: 2 }); igual('segundo dedo não interfere', x.el.style.transform, 'translateY(40px)'); ponteiro('pointercancel', topo); await pausa(5); igual('cancelado volta', [x.el.style.transform, !!d.querySelector('dialog')], ['', true]);
  ponteiro('pointerdown', topo, { y: 100 }); ponteiro('pointermove', topo, { y: 300 }); ponteiro('pointerup', topo, { y: 300 }); await pausa(5); ok('puxar fecha', !d.querySelector('dialog')); void w; void tecla;
}
{ // com animação ligada a saída termina sozinha
  const { ui, d } = await cena({ calmo: false }); const x = ui.dialogo({ titulo: 'A' }); x.fechar(); ok('ainda saindo', d.querySelector('dialog.saindo')); await pausa(330); ok('saiu', !d.querySelector('dialog'));
}
{ // âncora perto do fim da tela vira para cima
  const { ui, d } = await cena(); const cx = d.createElement('div'); Object.defineProperty(cx, 'offsetWidth', { value: 200 }); Object.defineProperty(cx, 'offsetHeight', { value: 300 });
  const r = (x, y) => ({ x, y, w: 40, h: 36 }); igual('vira', ui.colocar(cx, r(100, 700)), 'cima'); igual('acima', [cx.style.top, cx.dataset.canto], ['394px', 'be']); ui.colocar(cx, r(1320, 100)); igual('não sai pela direita', cx.style.left, 1366 - 200 - 8 + 'px'); ok('sem bico quando desloca', !cx.dataset.canto); ui.colocar(cx, r(1300, 100), { alinhar: 'fim' }); igual('fim', [cx.style.left, cx.dataset.canto], ['1140px', 'cd']);
}
console.log(`ok: ${n} verificações`); process.exit(0);
