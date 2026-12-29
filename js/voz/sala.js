/* Murmelyn: o que a tela de voz ganha em volta da gota. tela.js monta e chama; aqui ficam
   as ondas na água, o jeito da conversa, os começos prontos e a transcrição.
     CA.voz.sala.montar(Tl)   pintar(estado, info)   quadro(nivel 0..1)   falas() -> [{quem, texto}]   texto()   abrirTranscricao() */
'use strict';
(function (CA) {
  const V = CA.voz = CA.voz || {}, U = CA.util, el = U.el, bus = CA.bus, C = () => V.conversa;
  let Tl = null, bEstilo, nomeEstilo, comecos, bTexto, tela, cor = '', ondas = [], ultima = 0, antes = 0, suave = 0;

  /* ---------- o que foi dito nesta conversa ---------- */
  let falas = [], nova = true;
  function anotar(quem, texto, id) {
    texto = String(texto || '').trim(); if (!texto) return;
    const u = id != null ? falas.find(f => f.id === id) : null; if (u) u.texto = texto; else falas.push({ quem, texto, id }); aparecer();
  }
  /* frases seguidas da IA viram um parágrafo só */
  const juntas = () => falas.reduce((r, f) => { const u = r[r.length - 1]; if (u && u.quem === f.quem && f.quem === 'ia') u.texto += ' ' + f.texto; else r.push({ quem: f.quem, texto: f.texto }); return r; }, []);
  const nomeDe = q => (q === 'ia' ? 'Murmelyn' : String(CA.prefs.get('nome') || '').trim() || T('Você'));
  const comoTexto = () => juntas().map(f => nomeDe(f.quem) + ': ' + f.texto).join('\n\n');
  function abrirTranscricao() {
    const l = juntas(); if (!l.length) return void CA.ui.aviso(T('Ainda não há nada para mostrar. Fale alguma coisa primeiro.'));
    CA.ui.dialogo({
      titulo: T('Transcrição'), largura: 'm', classe: 'voz-transcricao',
      corpo: el('div.voz-trans', l.map(f => el('div.voz-trans-fala', { dataset: { quem: f.quem } }, el('b', { texto: nomeDe(f.quem) }), el('p', { texto: f.texto })))),
      acoes: [
        { texto: T('Baixar .txt'), manter: true, fazer: () => { U.baixar('conversa-por-voz.txt', comoTexto()); return false; } },
        { texto: T('Copiar'), tipo: 'principal', fazer: () => { U.copiar(comoTexto()).then(() => CA.ui.aviso(T('Transcrição copiada.'))); } }
      ]
    });
  }

  /* ---------- jeito da conversa ---------- */
  function escolherEstilo() {
    const E = V.estilos, agora = E.atual().id, tam = CA.prefs.get('voz.tamanho');
    const itens = [{ titulo: T('Estilo') }, ...E.lista().map(e => ({ nome: e.nome, descricao: e.descricao, marcado: e.id === agora, fazer: () => trocar(() => E.definir(e.id), T`Modo ${e.nome} ligado.`) })),
      { titulo: T('Tamanho das respostas') }, ...[['curta', T('Curtas')], ['normal', T('Normais')], ['detalhada', T('Detalhadas')]].map(([id, nome]) => ({ nome, marcado: id === tam, fazer: () => trocar(() => CA.prefs.set('voz.tamanho', id)) }))];
    CA.ui.menu(bEstilo, itens, { rotulo: T('Jeito da conversa'), alinhar: 'centro' });
  }
  function trocar(fn, recado) {
    fn(); rotular();
    if (C().ligada() && C().info().modo === 'tempo-real') C().reabrir();      // a instrução do tempo real só entra na abertura
    else if (recado) CA.ui.anunciar?.(recado);
  }
  const rotular = () => { if (nomeEstilo) nomeEstilo.textContent = V.estilos.atual().nome; };

  /* ---------- começos prontos ---------- */
  const COMECOS = [
    ['natural', T('Explique um assunto'), T('Quero entender um assunto. Me pergunte qual é.')],
    ['prova', T('Me faça perguntas'), T('Quero estudar para uma prova. Me pergunte qual é a matéria.')],
    ['idiomas', T('Praticar inglês'), T('Vamos conversar em inglês para eu praticar.')],
    ['entrevista', T('Treinar entrevista'), T('Quero treinar uma entrevista. Me pergunte para quê.')]
  ];
  function aparecer() {
    if (!comecos || !C()) return; const s = C().estado();
    comecos.hidden = falas.some(f => f.quem === 'pessoa' || f.quem === 'ia') || !/^(ouvindo|mudo)$/.test(s) || !Tl.form.hidden;
    bTexto.hidden = !falas.length;
  }

  /* ---------- ondas: a gota caiu na água, e a voz faz os anéis ---------- */
  function quadro(n) {
    if (!Tl || CA.amb.calmo) return; if (!tela) { tela = el('canvas.voz-ondas', { 'aria-hidden': 'true' }); Tl.gota.prepend(tela); cor = ''; } const agora = performance.now(), dt = Math.min(64, agora - antes || 16); antes = agora;
    suave += (n - suave) * (n > suave ? .5 : .08);
    if (suave > .08 && agora - ultima > 520 - 340 * Math.min(1, suave)) { ondas.push({ t: 0, f: Math.min(1, suave * 1.3) }); ultima = agora; }
    const L = tela.clientWidth; if (!L) return; const k = Math.min(window.devicePixelRatio || 1, 2), x = tela.getContext && tela.getContext('2d'); if (!x) return;
    if (tela.width !== Math.round(L * k)) { tela.width = tela.height = Math.round(L * k); cor = ''; }
    if (!cor) cor = getComputedStyle(tela).color;
    x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, L, L); x.strokeStyle = cor;
    ondas = ondas.filter(o => (o.t += dt / 1500) < 1);
    for (const o of ondas) { const p = 1 - (1 - o.t) ** 2.4; x.globalAlpha = (1 - o.t) ** 1.6 * .42 * o.f; x.lineWidth = 1 + 2.2 * o.f * (1 - o.t); x.beginPath(); x.arc(L / 2, L / 2, L * (.25 + .235 * p), 0, Math.PI * 2); x.stroke(); }
    x.globalAlpha = 1;
  }

  function montar(t) {
    Tl = t;
    nomeEstilo = el('span'); bEstilo = el('button.voz-estilo', { type: 'button', 'aria-haspopup': 'menu', onclick: escolherEstilo }, CA.icone('formatura', 16), nomeEstilo, CA.icone('seta-baixo', 14));
    bEstilo.title = T('Jeito da conversa');
    Tl.estado.after(bEstilo);
    bTexto = CA.ui.botaoIcone('nota', T('Transcrição'), abrirTranscricao, { tam: 'g', lado: 'baixo' }); bTexto.hidden = true; Tl.min.before(bTexto);
    comecos = el('div.voz-comecos', { hidden: true, role: 'group', 'aria-label': T('Sugestões para começar') }, COMECOS.map(([id, nome, pedido]) => el('button.voz-comeco', { type: 'button', texto: nome, onclick: async () => { V.estilos.definir(id); rotular(); comecos.hidden = true; if (C().info().modo === 'tempo-real') await C().reabrir(); C().digitar(pedido); } })));
    Tl.form.before(comecos); rotular();
  }
  function pintar(s) { if (!Tl) return; rotular(); bEstilo.hidden = s === 'erro' || s === 'conectando'; if (s !== 'ouvindo') cor = ''; aparecer(); }

  bus.on('voz:estado', e => {
    if (e.estado === 'conectando' && nova) { falas = []; ondas = []; nova = false; }
    if (e.estado !== 'desligada') return; nova = true; ondas = []; tela?.remove(); tela = null;
    if (falas.some(f => f.quem === 'pessoa') && falas.some(f => f.quem === 'ia')) {
      const s = Math.round((e.ms || 0) / 1000);
      CA.ui?.aviso?.(T`Conversa por voz de ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} encerrada.`, { id: 'voz-fim', ms: 9000, acao: { texto: T('Ver transcrição'), fazer: abrirTranscricao } });
    }
  });
  bus.on('voz:pessoa', e => { if (e.final) anotar('pessoa', e.texto); });
  bus.on('voz:ia', e => anotar('ia', e.texto, e.id));
  bus.on('pref:voz.estilo', rotular);

  V.sala = { montar, pintar, quadro, falas: juntas, texto: comoTexto, abrirTranscricao };
})(window.CA);
