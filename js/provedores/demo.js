/* Provedor de demonstração. Funciona sem internet e sem chave: nenhuma IA responde aqui.
   As respostas são textos prontos escolhidos por palavras-chave, entregues aos poucos com os mesmos
   eventos dos provedores de verdade, para a pessoa ver o app funcionando antes de ter uma chave.

   Família 'demo': { conversar, modelos, gerarImagem, saldo }

   Tarefas internas (params.tarefa) e o formato do texto devolvido:
     titulo       texto puro, 2 a 6 palavras
     plano        JSON {"passos":[{"papel":"...","tarefa":"..."}]}  (3 passos; 4 quando o pedido é de site)
     especialista Markdown curto com o trabalho daquele papel
     juntar       Markdown com a resposta final
     juiz         JSON {"vencedor":0,"notas":[{"indice":0,"nota":8,"motivo":"..."}],"resumo":"..."}
     sugestoes    JSON ["...","...","..."]
     resumo       texto corrido
     memoria      JSON ["..."] (pode vir vazio)
     traduzir     aviso de que a demonstração não traduz, seguido do texto original

   Erros simulados: "/erro chave", "/erro limite"... A lista completa sai com "/erro".

   API pública: CA.demo = { ritmo, cena(pedido, largura, altura) -> canvas, escolher(texto) -> id da resposta }
   ritmo: 1 é o normal, 2 é o dobro da velocidade, Infinity não espera (usado nos testes). */
(function (CA) {
  'use strict';
  const U = CA.util;
  const ID = 'demo';

  /* ---------- modelos ---------- */
  const ZERO = { entrada: 0, cache: 0, saida: 0 };
  const base = { ctx: 32000, saidaMax: 8000, preco: ZERO, ve: true, pdf: true, pensa: false, niveis: [], busca: true, imagem: false, gratis: true, novo: false, recomendado: false, tipo: 'chat' };
  const MODELOS = [
    { ...base, id: 'demo-rapido', nome: T('Rápido'), resumo: T('Resposta pronta, sem espera'), recomendado: true },
    { ...base, id: 'demo-pensador', nome: T('Pensador'), resumo: T('Mostra o raciocínio antes de responder'), pensa: true, niveis: ['low', 'medium', 'high'] },
    { ...base, id: 'demo-artista', nome: T('Artista'), resumo: T('Desenha uma cena simples no seu navegador'), busca: false, imagem: true, tipo: 'imagem' }
  ];

  const erroIA = (codigo, mensagem, extra) => {
    const dados = { provId: ID, ...(extra || {}) };
    if (CA.ErroIA) return new CA.ErroIA(codigo, mensagem, dados);
    return Object.assign(new Error(mensagem), { codigo, mensagem }, dados);
  };
  const cancelado = () => erroIA('cancelado', 'Você parou a resposta.');

  /* ---------- páginas completas para a prévia ----------
     Todas têm --cor no CSS e o nome em <meta name="application-name">, para os pedidos
     "deixa azul" e "troca o nome para X" funcionarem de verdade. */
  const PG_RESTAURANTE = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="application-name" content="Panela Cheia">
<title>Panela Cheia</title>
<style>
  :root {
    --cor: #b3261e;
    --tinta: #2b1b16;
    --apagado: #6d5950;
    --linha: #e5dbd2;
    --placa: Bahnschrift, "DIN Alternate", "Roboto Condensed", "Arial Narrow", sans-serif;
  }
  * { box-sizing: border-box; margin: 0; }
  body { font: 17px/1.55 "Segoe UI", system-ui, -apple-system, Roboto, sans-serif; color: var(--tinta); background: #fff; }
  h1, h2, .prato, .preco { font-family: var(--placa); font-stretch: semi-condensed; line-height: 1.05; }
  a { color: inherit; }
  :focus-visible { outline: 3px solid var(--tinta); outline-offset: 3px; }

  .abertura { display: grid; grid-template-columns: 1fr 1.15fr; min-height: min(620px, 92vh); }
  .placa { background: var(--cor); color: #fff; padding: 48px clamp(20px, 5vw, 72px); display: flex; flex-direction: column; justify-content: center; gap: 20px; }
  .placa h1 { font-size: clamp(3.2rem, 8.5vw, 6.6rem); font-weight: 700; overflow-wrap: anywhere; }
  .placa p { max-width: 30ch; font-size: 1.2rem; }
  .situacao { font-weight: 600; }
  .toalha {
    --quadro: color-mix(in srgb, var(--cor) 52%, transparent);
    display: grid; place-items: center; overflow: hidden; background-color: #fff;
    background-image: linear-gradient(90deg, var(--quadro) 50%, transparent 50%), linear-gradient(var(--quadro) 50%, transparent 50%);
    background-size: 56px 56px;
  }
  .toalha svg { width: min(88%, 520px); filter: drop-shadow(0 14px 14px rgb(43 27 22 / .28)); }

  .botao { display: inline-block; border: 0; border-radius: 6px; padding: 15px 24px; font: inherit; font-size: 1.05rem; font-weight: 600; line-height: 1.2; text-decoration: none; cursor: pointer; transition: transform .15s; }
  .botao:active { transform: scale(.97); }
  .placa .botao { background: #fff; color: var(--tinta); align-self: flex-start; }

  section { max-width: 1020px; margin: auto; padding: 72px 20px 0; }
  h2 { font-size: clamp(2rem, 4.5vw, 3rem); margin-bottom: 8px; }
  .semana { border: 0; padding: 0; margin-top: 28px; border-top: 2px solid var(--tinta); }
  .dia { display: grid; grid-template-columns: 7.5rem 1fr auto; gap: 4px 20px; align-items: baseline; padding: 18px 14px; border-bottom: 1px solid var(--linha); cursor: pointer; }
  .dia input { position: absolute; opacity: 0; }
  .dia:hover { background: #faf6f2; }
  .dia:has(:checked) { background: var(--cor); color: #fff; }
  .dia:has(:focus-visible) { outline: 3px solid var(--tinta); outline-offset: 2px; }
  .prato { font-size: 1.55rem; }
  .preco { font-size: 1.4rem; }
  .dia small { grid-column: 2; font-size: 1rem; color: var(--apagado); }
  .dia:has(:checked) small { color: #fff; }
  .pedir { margin-top: 24px; }
  .pedir .botao { background: var(--tinta); color: #fff; }

  .local { display: grid; grid-template-columns: 1fr 1.2fr; gap: 40px; align-items: center; padding-bottom: 72px; }
  dl { display: grid; gap: 16px; margin-top: 20px; }
  dt { font-weight: 700; }
  dd { color: var(--apagado); }
  .local svg { width: 100%; border-radius: 6px; display: block; }
  footer { background: var(--tinta); color: #fff; padding: 28px 20px; text-align: center; font-size: .95rem; }

  @media (max-width: 760px) {
    .abertura { grid-template-columns: 1fr; }
    .toalha { order: -1; height: 330px; background-size: 44px 44px; }
    .toalha svg { width: 300px; }
    .placa { padding: 36px 20px 44px; }
    .dia { grid-template-columns: 1fr auto; padding: 16px 12px; }
    .dia .quando { grid-column: 1 / -1; font-size: .95rem; }
    .dia small { grid-column: 1 / -1; }
    .local { grid-template-columns: 1fr; }
    .botao { width: 100%; text-align: center; }
  }
  @media (prefers-reduced-motion: reduce) { .botao { transition: none; } }
</style>
</head>
<body>
<main>
  <div class="abertura">
    <div class="placa">
      <h1>Panela Cheia</h1>
      <p>Almoço caseiro, feito na hora e servido até a panela esvaziar.</p>
      <p class="situacao" id="situacao">Segunda a sábado, das 11h às 14h</p>
      <a class="botao" href="#cardapio">Ver o cardápio da semana</a>
    </div>
    <div class="toalha">
      <svg viewBox="0 0 420 360" role="img" aria-label="Prato feito com arroz, feijão, couve, ovo frito e tomate, visto de cima">
        <g fill="none" stroke="#9aa0a3" stroke-width="7" stroke-linecap="round">
          <path d="M36 150v150M22 70v44c0 22 28 22 28 0V70M36 70v56"/>
          <path d="M384 190v110"/>
        </g>
        <path d="M380 62c18 10 22 90 8 132h-8z" fill="#b4babd"/>
        <circle cx="210" cy="180" r="148" fill="#fff"/>
        <circle cx="210" cy="180" r="146" fill="none" stroke="#e3ded7" stroke-width="3"/>
        <circle cx="210" cy="180" r="114" fill="#f7f4ef" stroke="#e8e2da" stroke-width="2"/>
        <path d="M118 150c4-44 60-72 104-60 24 7 22 40 8 62-14 24-34 44-68 40-28-3-46-18-44-42z" fill="#fffdf6" stroke="#e4dcc9" stroke-width="2"/>
        <g stroke="#ddd3bb" stroke-width="3.4" stroke-linecap="round"><path d="M142 138l7-4M160 116l7 3M182 104l8-2M204 116l5 6M150 160l8 2M174 142l7-4M196 146l6 5M170 172l8-2M214 100l6 3M188 126l6 4M162 146l3 6M202 134l7-2"/></g>
        <path d="M120 206c22-16 62-4 82 14 22 20 14 54-14 58-40 6-86-46-68-72z" fill="#5b2f22"/>
        <g fill="#7d4634"><ellipse cx="146" cy="222" rx="10" ry="6.5" transform="rotate(24 146 222)"/><ellipse cx="168" cy="216" rx="10" ry="6.5" transform="rotate(-18 168 216)"/><ellipse cx="164" cy="240" rx="10" ry="6.5" transform="rotate(40 164 240)"/><ellipse cx="188" cy="236" rx="10" ry="6.5" transform="rotate(8 188 236)"/><ellipse cx="184" cy="260" rx="10" ry="6.5" transform="rotate(-26 184 260)"/><ellipse cx="140" cy="204" rx="8" ry="5" transform="rotate(-10 140 204)"/></g>
        <path d="M238 96c30-6 66 18 74 50 4 20-20 22-38 16-26-8-54-58-36-66z" fill="#2f6b34"/>
        <g fill="none" stroke="#5c9a4c" stroke-width="4" stroke-linecap="round"><path d="M248 106c18 4 34 18 46 40M262 102c20 8 34 24 40 42M246 118c10 16 22 28 38 36"/></g>
        <path d="M222 190c8-26 44-30 66-18 26 14 32 44 14 64-20 22-46 14-64 8-24-8-24-32-16-54z" fill="#fff" stroke="#ebe4d8" stroke-width="2"/>
        <circle cx="262" cy="206" r="22" fill="#f2a61d"/>
        <path d="M250 196c4-6 10-8 16-7" fill="none" stroke="#fbd583" stroke-width="5" stroke-linecap="round"/>
        <g><circle cx="228" cy="266" r="19" fill="#c9301f"/><circle cx="228" cy="266" r="13" fill="#e4604a"/><path d="M228 254v24M217 260l22 12M239 260l-22 12" stroke="#c9301f" stroke-width="3"/><circle cx="260" cy="262" r="17" fill="#c9301f"/><circle cx="260" cy="262" r="11.5" fill="#e4604a"/><path d="M260 252v20M250 257l20 10M270 257l-20 10" stroke="#c9301f" stroke-width="3"/></g>
      </svg>
    </div>
  </div>

  <section id="cardapio">
    <h2>O que tem na panela</h2>
    <p>Todo prato vem com arroz, feijão e salada. Escolha o dia para fazer o pedido.</p>
    <form id="pedido">
      <fieldset class="semana" id="semana" aria-label="Escolha o dia"></fieldset>
      <p class="pedir"><button class="botao" id="enviar">Pedir pelo WhatsApp</button></p>
    </form>
  </section>

  <section class="local">
    <div>
      <h2>Como chegar</h2>
      <dl>
        <div><dt>Endereço</dt><dd>Rua das Laranjeiras, 120, em frente à praça</dd></div>
        <div><dt>Horário</dt><dd>Segunda a sábado, das 11h às 14h</dd></div>
        <div><dt>Entrega</dt><dd>No centro, sem taxa. Pedidos até as 13h.</dd></div>
        <div><dt>Pagamento</dt><dd>Pix, cartão e dinheiro</dd></div>
      </dl>
    </div>
    <svg viewBox="0 0 480 320" role="img" aria-label="Mapa simples: o restaurante fica na Rua das Laranjeiras, em frente à praça">
      <path fill="#ece5dc" d="M0 0h480v320H0z"/>
      <path d="M0 214h480M150 0v320M348 0v320M0 78h480" stroke="#fff" stroke-width="26"/>
      <path d="M170 98h158v96H170z" fill="#a9c79a"/>
      <g fill="#6f9c62"><circle cx="198" cy="124" r="13"/><circle cx="236" cy="168" r="15"/><circle cx="296" cy="122" r="16"/><circle cx="300" cy="172" r="11"/></g>
      <path d="M240 250c-19-23-29-35-29-49a29 29 0 0 1 58 0c0 14-10 26-29 49z" fill="var(--cor)"/><circle cx="240" cy="200" r="11" fill="#fff"/>
      <g font-family="Segoe UI, sans-serif" font-size="13" fill="#6d5950"><text x="14" y="219">Rua das Laranjeiras</text><text x="212" y="148" fill="#33502b">Praça central</text></g>
    </svg>
  </section>
</main>
<footer>Panela Cheia. Nome, telefone, preços e endereço são de exemplo.</footer>

<script>
  // Troque pelo número com código do país e DDD, só dígitos.
  var WHATSAPP = '5500000000000';
  var CARDAPIO = [
    { dia: 'Segunda', prato: 'Carreteiro de charque', com: 'Charque dessalgado de um dia para o outro e cheiro-verde', preco: 26 },
    { dia: 'Terça', prato: 'Frango com polenta', com: 'Coxa e sobrecoxa ao molho, polenta mole', preco: 25 },
    { dia: 'Quarta', prato: 'Feijoada', com: 'Couve refogada, farofa e laranja', preco: 32 },
    { dia: 'Quinta', prato: 'Vaca atolada', com: 'Costela cozida com mandioca', preco: 30 },
    { dia: 'Sexta', prato: 'Peixe frito', com: 'Pirão e vinagrete', preco: 29 },
    { dia: 'Sábado', prato: 'Costela na panela', com: 'Seis horas no fogo baixo, com batata', preco: 34 }
  ];
  var agora = new Date(), hoje = agora.getDay() - 1, hora = agora.getHours();
  var lista = document.getElementById('semana'), aviso = document.getElementById('situacao');

  function cria(tag, classe, texto) {
    var e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto) e.textContent = texto;
    return e;
  }
  CARDAPIO.forEach(function (item, i) {
    var linha = cria('label', 'dia'), marca = cria('input');
    marca.type = 'radio'; marca.name = 'dia'; marca.value = i;
    marca.checked = i === (hoje < 0 ? 0 : hoje);
    linha.append(marca,
      cria('span', 'quando', item.dia + (i === hoje ? ', hoje' : '')),
      cria('span', 'prato', item.prato),
      cria('span', 'preco', 'R$ ' + item.preco),
      cria('small', '', item.com));
    lista.append(linha);
  });

  if (hoje >= 0 && hora >= 11 && hora < 14) aviso.textContent = 'Aberto agora, até as 14h';
  else if (hoje >= 0 && hora < 11) aviso.textContent = 'Abre hoje às 11h';
  else aviso.textContent = hoje === 5 || hoje < 0 ? 'Abre segunda às 11h' : 'Abre amanhã às 11h';

  document.getElementById('pedido').addEventListener('submit', function (e) {
    e.preventDefault();
    var item = CARDAPIO[new FormData(e.target).get('dia')];
    var texto = 'Oi! Quero um ' + item.prato.toLowerCase() + ' de ' + item.dia.toLowerCase() + '. Ainda tem?';
    window.open('https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(texto), '_blank', 'noopener');
  });
<\/script>
</body>
</html>`;

  const PG_JOGO = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="application-name" content="Corre, Caramelo">
<title>Corre, Caramelo</title>
<style>
  :root { --cor: #c2452d; }
  * { box-sizing: border-box; margin: 0; }
  html, body { height: 100%; overflow: hidden; touch-action: none; user-select: none; }
  body { font: 600 17px/1.4 "Trebuchet MS", "Segoe UI", system-ui, sans-serif; color: #2c2320; background: #a9dbe3; }
  canvas { position: fixed; inset: 0; width: 100%; height: 100%; display: block; }
  #placar { position: fixed; top: 14px; left: 18px; font-size: 1.5rem; font-variant-numeric: tabular-nums; }
  #recorde { position: fixed; top: 19px; right: 18px; font-variant-numeric: tabular-nums; }
  #cartaz { position: fixed; inset: 0; display: grid; place-content: center; justify-items: center; gap: 12px; text-align: center; padding: 20px 20px 24vh; }
  #cartaz[hidden] { display: none; }
  h1 { font-size: clamp(2.3rem, 9vw, 4.4rem); line-height: 1; }
  #cartaz p { max-width: 30ch; }
  button { margin-top: 6px; border: 0; border-radius: 999px; padding: 14px 34px; font: inherit; font-size: 1.15rem; color: #fff; background: var(--cor); cursor: pointer; }
  button:focus-visible { outline: 3px solid #2c2320; outline-offset: 3px; }
</style>
</head>
<body>
<canvas id="tela" aria-hidden="true"></canvas>
<div id="placar">0 m</div>
<div id="recorde"></div>
<div id="cartaz">
  <h1 id="titulo">Corre, Caramelo</h1>
  <p id="texto">Toque na tela ou aperte espaço para pular. Segure para pular mais alto. Cada osso vale 10 metros.</p>
  <button id="jogar">Jogar</button>
</div>
<script>
  var tela = document.getElementById('tela'), c = tela.getContext('2d');
  var elPlacar = document.getElementById('placar'), elRecorde = document.getElementById('recorde');
  var cartaz = document.getElementById('cartaz'), titulo = document.getElementById('titulo');
  var texto = document.getElementById('texto'), botao = document.getElementById('jogar');
  var COR = getComputedStyle(document.documentElement).getPropertyValue('--cor').trim();
  var FACHADAS = [COR, '#e9b44c', '#5f9ea0', '#f0e3cf', '#8fb37a', '#d98f6c'];

  var larg, alt, escala, chao;
  function ajustar() {
    var d = Math.min(window.devicePixelRatio || 1, 2);
    escala = Math.min(innerWidth / 400, innerHeight / 430);
    larg = innerWidth / escala; alt = innerHeight / escala; chao = alt * 0.8;
    tela.width = innerWidth * d; tela.height = innerHeight * d;
    c.setTransform(escala * d, 0, 0, escala * d, 0, 0);
  }

  var recorde = 0;
  try { recorde = +localStorage.getItem('caramelo') || 0; } catch (e) { /* sem armazenamento */ }

  var estado = 'inicio', cao, coisas, distancia, extra, veloc, proximo, passo, pedido = -1, segurando = false, terra = [], fimEm = 0;
  function comecar() {
    cao = { x: 64, y: 0, v: 0 };          // y é a altura acima do chão
    coisas = []; terra = []; distancia = 0; extra = 0; veloc = 270; proximo = 520; passo = 0; pedido = -1;
    estado = 'correndo'; cartaz.hidden = true; mostrarPlacar();
  }
  function pontos() { return Math.floor(distancia / 30) + extra; }
  function mostrarPlacar() {
    elPlacar.textContent = pontos() + ' m';
    elRecorde.textContent = recorde ? 'Recorde ' + recorde + ' m' : '';
  }
  function terminar() {
    estado = 'fim'; fimEm = performance.now();
    var novo = pontos() > recorde;
    if (novo) { recorde = pontos(); try { localStorage.setItem('caramelo', recorde); } catch (e) { /* idem */ } }
    som(140, 0.25, 'sawtooth'); mostrarPlacar();
    titulo.textContent = novo ? 'Recorde: ' + recorde + ' m' : pontos() + ' metros';
    texto.textContent = novo ? 'Seu melhor passeio até agora.' : 'O Caramelo tropeçou. Seu recorde é ' + recorde + ' m.';
    botao.textContent = 'Correr de novo'; cartaz.hidden = false;
    try { botao.focus({ preventScroll: true }); } catch (e) { botao.focus(); }
  }

  var audio;
  function som(freq, dur, tipo) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      var o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
      o.type = tipo || 'triangle'; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 1.6, t + dur);
      g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur);
    } catch (e) { /* sem som */ }
  }

  function apertar() { segurando = true; if (estado === 'correndo') pedido = 0.12; }
  function soltar() { segurando = false; }
  addEventListener('pointerdown', function (e) { if (e.target !== botao) apertar(); });
  addEventListener('pointerup', soltar);
  addEventListener('pointercancel', soltar);
  addEventListener('keydown', function (e) {
    if (e.code !== 'Space' && e.code !== 'ArrowUp' && e.code !== 'Enter') return;
    e.preventDefault(); if (e.repeat) return;
    if (estado === 'correndo') apertar();
    else if (estado === 'inicio' || performance.now() - fimEm > 450) comecar();
  });
  addEventListener('keyup', soltar);
  botao.addEventListener('click', comecar);
  addEventListener('resize', ajustar);

  function atualizar(dt) {
    veloc = Math.min(640, veloc + dt * 7);
    distancia += veloc * dt; passo += dt * veloc / 26;
    if (pedido > 0) {
      pedido -= dt;
      if (cao.y === 0) { cao.v = 730; pedido = -1; som(330, 0.12); for (var i = 0; i < 6; i++) terra.push({ x: cao.x + 10, y: 0, vx: -60 - Math.random() * 90, vy: 40 + Math.random() * 90, t: 0.4 }); }
    }
    if (cao.y > 0 || cao.v > 0) {
      if (!segurando && cao.v > 330) cao.v = 330;       // soltou cedo: pulo baixo
      cao.v -= 2050 * dt; cao.y += cao.v * dt;
      if (cao.y <= 0) { cao.y = 0; cao.v = 0; }
    }
    proximo -= veloc * dt;
    if (proximo <= 0) {
      var tipos = [{ t: 'cone', l: 26, a: 34 }, { t: 'caixa', l: 40, a: 34 }, { t: 'hidrante', l: 24, a: 46 }];
      var o = tipos[Math.floor(Math.random() * tipos.length)];
      coisas.push({ t: o.t, x: larg + 40, l: o.l, a: o.a, y: 0 });
      var folga = veloc * (0.95 + Math.random() * 0.9);
      if (Math.random() < 0.55) coisas.push({ t: 'osso', x: larg + 40 + folga / 2, l: 26, a: 14, y: Math.random() < 0.5 ? 30 : 92 });
      proximo = folga;
    }
    for (var k = coisas.length - 1; k >= 0; k--) {
      var s = coisas[k]; s.x -= veloc * dt;
      if (s.x < -60) { coisas.splice(k, 1); continue; }
      // caixa de batida um pouco menor que o desenho, para o quase não contar
      var bate = s.x < cao.x + 58 && s.x + s.l > cao.x + 12 && s.y < cao.y + 44 && s.y + s.a > cao.y + 6;
      if (!bate) continue;
      if (s.t === 'osso') { extra += 10; coisas.splice(k, 1); som(660, 0.14); }
      else return terminar();
    }
    terra = terra.filter(function (p) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 400 * dt; return p.t > 0; });
    mostrarPlacar();
  }

  function caixa(x, y, l, a, r) { c.beginPath(); c.roundRect ? c.roundRect(x, y, l, a, r) : c.rect(x, y, l, a); c.fill(); }
  function bola(x, y, r) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }

  function fundo() {
    c.fillStyle = '#a9dbe3'; c.fillRect(0, 0, larg, alt);
    c.fillStyle = '#fbe6a2'; bola(larg * 0.76, chao * 0.3, 30);
    c.fillStyle = '#8ec3a7';
    for (var i = -1; i < larg / 220 + 2; i++) { var m = i * 220 - (distancia * 0.08) % 220; c.beginPath(); c.ellipse(m + 110, chao, 170, 118, 0, Math.PI, 0); c.fill(); }
    var bloco = 118, corre = (distancia || 0) * 0.35, primeira = Math.floor(corre / bloco);
    for (var n = primeira; n < primeira + larg / bloco + 2; n++) {
      var x = n * bloco - corre, h = 62 + (n * 37 % 5) * 9;
      c.fillStyle = FACHADAS[n * 7 % FACHADAS.length]; c.fillRect(x, chao - h, bloco - 6, h);
      c.fillStyle = '#7d4b3a'; c.beginPath(); c.moveTo(x - 6, chao - h); c.lineTo(x + bloco / 2 - 3, chao - h - 26); c.lineTo(x + bloco, chao - h); c.fill();
      c.fillStyle = 'rgba(44,35,32,.72)'; c.fillRect(x + 18, chao - 40, 22, 40);
      c.fillStyle = '#fdf6e3'; c.fillRect(x + 60, chao - 42, 30, 22);
      c.fillStyle = 'rgba(44,35,32,.5)'; c.fillRect(x + 74, chao - 42, 2, 22);
    }
    c.fillStyle = '#cfc6b8'; c.fillRect(0, chao, larg, 16);
    c.fillStyle = '#5b5654'; c.fillRect(0, chao + 16, larg, alt);
    c.fillStyle = '#e9e2d2';
    for (var f = -((distancia || 0) % 90); f < larg; f += 90) c.fillRect(f, chao + 16 + (alt - chao) * 0.42, 46, 4);
  }

  function desenharCoisa(s) {
    var b = chao + 6 - s.y;
    if (s.t === 'osso') {
      c.fillStyle = '#fffaf0'; caixa(s.x + 5, b - 10, 16, 7, 3);
      bola(s.x + 5, b - 11, 5); bola(s.x + 5, b - 3, 5); bola(s.x + 21, b - 11, 5); bola(s.x + 21, b - 3, 5);
    } else if (s.t === 'cone') {
      c.fillStyle = '#e8641b'; caixa(s.x - 3, b - 6, 32, 6, 2);
      c.beginPath(); c.moveTo(s.x + 3, b - 6); c.lineTo(s.x + 11, b - 36); c.lineTo(s.x + 15, b - 36); c.lineTo(s.x + 23, b - 6); c.fill();
      c.fillStyle = '#fff'; c.fillRect(s.x + 7, b - 22, 12, 7);
    } else if (s.t === 'caixa') {
      c.fillStyle = '#b98a56'; c.fillRect(s.x, b - 34, 40, 34);
      c.fillStyle = '#d6ab78'; c.fillRect(s.x, b - 34, 40, 8); c.fillRect(s.x + 16, b - 34, 8, 18);
    } else {
      c.fillStyle = '#b9271f'; caixa(s.x + 3, b - 36, 18, 36, 3); caixa(s.x, b - 6, 24, 6, 2); caixa(s.x - 2, b - 28, 28, 9, 4);
      c.beginPath(); c.arc(s.x + 12, b - 36, 9, Math.PI, 0); c.fill(); c.fillRect(s.x + 9, b - 50, 6, 6);
    }
  }

  function desenharCao() {
    var x = cao.x, b = chao + 8 - cao.y, ar = cao.y > 0, bal = ar ? 0 : Math.sin(passo * 2) * 1.5;
    c.fillStyle = 'rgba(44,35,32,.18)'; c.beginPath(); c.ellipse(x + 34, chao + 9, Math.max(12, 32 - cao.y * 0.12), 4, 0, 0, 7); c.fill();
    c.save(); c.translate(x, b + bal); c.rotate(ar ? -cao.v / 4200 : 0);
    c.lineCap = 'round'; c.lineWidth = 7;
    [[14, 0], [20, 2.2], [44, 1.1], [50, 3.3]].forEach(function (p, i) {
      var a = ar ? (i < 2 ? -0.9 : 0.9) : Math.sin(passo + p[1]) * 0.75;
      c.strokeStyle = i % 2 ? '#c4853a' : '#a96f2c';
      c.beginPath(); c.moveTo(p[0], -20); c.lineTo(p[0] + Math.sin(a) * 18, -20 + Math.cos(a) * 18); c.stroke();
    });
    c.strokeStyle = '#c4853a'; c.lineWidth = 6; c.beginPath(); c.moveTo(8, -32); c.quadraticCurveTo(-8, -38, -8 + Math.sin(passo * 1.4) * 4, -54); c.stroke();
    c.fillStyle = '#d2944a'; caixa(4, -40, 56, 23, 11);
    c.fillStyle = '#eac690'; caixa(22, -25, 32, 8, 4);
    c.fillStyle = COR; caixa(51, -44, 7, 17, 3);
    c.fillStyle = '#d2944a'; bola(64, -48, 13); caixa(66, -49, 22, 12, 6);
    c.fillStyle = '#2c2320'; bola(87, -46, 3.6); bola(68, -52, 2.2);
    c.fillStyle = '#a96f2c'; c.beginPath(); c.ellipse(56, -48, 5, 11, ar ? 0.9 : 0.35 + Math.sin(passo * 2) * 0.15, 0, 7); c.fill();
    c.restore();
  }

  function desenhar() {
    fundo();
    if (coisas) coisas.forEach(desenharCoisa);
    if (!cao) cao = { x: 64, y: 0, v: 0 };
    c.fillStyle = '#cfc6b8'; terra.forEach(function (p) { bola(p.x, chao + 6 - p.y, 3); });
    desenharCao();
  }

  var antes = 0;
  function quadro(t) {
    var dt = Math.min(0.034, (t - antes) / 1000 || 0); antes = t;
    if (estado === 'correndo') atualizar(dt);
    desenhar(); requestAnimationFrame(quadro);
  }
  distancia = 0; passo = 0; ajustar(); mostrarPlacar(); requestAnimationFrame(quadro);
<\/script>
</body>
</html>`;

  const PG_POMODORO = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="application-name" content="Tomate">
<title>Tomate</title>
<style>
  :root { --cor: #c8371f; --fase: var(--cor); --tinta: #23291f; --apagado: #5d6657; }
  body[data-fase="pausa"], body[data-fase="descanso"] { --fase: #4b7a2f; }
  * { box-sizing: border-box; margin: 0; }
  body { min-height: 100vh; min-height: 100dvh; display: grid; place-items: center; padding: 20px; font: 17px/1.45 "Segoe UI", system-ui, sans-serif; color: var(--tinta); background: #eef1e8; }
  main { width: min(100%, 380px); display: grid; gap: 20px; justify-items: center; }
  input { width: 100%; border: 0; border-bottom: 2px solid #c3cabb; background: none; padding: 10px 4px; font: inherit; font-size: 1.15rem; text-align: center; color: inherit; }
  input::placeholder { color: var(--apagado); }
  input:focus { outline: 0; border-color: var(--fase); }
  .fases { display: flex; gap: 6px; }
  .fases button { border: 0; background: none; padding: 9px 14px; border-radius: 8px; font: inherit; color: var(--apagado); cursor: pointer; }
  .fases button[aria-pressed="true"] { background: #dbe1d1; color: var(--tinta); font-weight: 600; }
  .tomate { position: relative; width: min(74vw, 300px, 46vh); }
  .tomate svg { display: block; width: 100%; overflow: visible; }
  .casca { fill: color-mix(in srgb, var(--fase) 62%, #1c140f); transition: fill .4s; }
  .suco { fill: var(--fase); transition: fill .4s; }
  .tempo { position: absolute; inset: 14% 0 0; display: grid; place-items: center; color: #fff; font-size: clamp(3rem, 17vw, 4.4rem); font-weight: 300; font-variant-numeric: tabular-nums; letter-spacing: -.02em; }
  .acoes { display: flex; gap: 10px; }
  .acoes button { border: 0; border-radius: 10px; min-height: 50px; padding: 0 26px; font: inherit; font-weight: 600; cursor: pointer; transition: transform .15s; }
  .acoes button:active { transform: scale(.96); }
  #ligar { background: var(--tinta); color: #fff; min-width: 142px; }
  #zerar { background: #dbe1d1; color: var(--tinta); }
  button:focus-visible { outline: 3px solid var(--fase); outline-offset: 2px; }
  .feitos { min-height: 3.2rem; text-align: center; color: var(--apagado); }
  @media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
</style>
</head>
<body data-fase="foco">
<main>
  <input id="tarefa" aria-label="Tarefa" placeholder="No que você vai trabalhar?" maxlength="60">
  <div class="fases" role="group" aria-label="Duração">
    <button data-fase="foco" aria-pressed="true">Foco</button>
    <button data-fase="pausa" aria-pressed="false">Pausa</button>
    <button data-fase="descanso" aria-pressed="false">Descanso</button>
  </div>
  <div class="tomate">
    <svg viewBox="0 0 300 300" aria-hidden="true">
      <defs><clipPath id="forma"><path d="M150 62c30-22 78-16 104 14 34 40 30 112-6 156-26 32-62 46-98 46s-72-14-98-46C16 188 12 116 46 76c26-30 74-36 104-14z"/></clipPath></defs>
      <g clip-path="url(#forma)"><path class="casca" d="M0 0h300v300H0z"/><rect class="suco" id="suco" x="0" y="50" width="300" height="250"/></g>
      <path d="M150 66c-6-18-4-34 8-50l12 8c-8 10-10 20-8 34 20-12 42-12 62 2-18 2-30 8-40 18 12 6 20 14 24 28-18-10-32-14-46-14-6 14-16 24-34 30 6-14 6-24 2-32-16-4-32-2-50 8 6-14 16-24 30-28-8-8-18-14-34-18 26-8 52-4 74 14z" fill="#3c6b2a"/>
    </svg>
    <div class="tempo" id="tempo" role="timer">25:00</div>
  </div>
  <div class="acoes"><button id="ligar">Começar</button><button id="zerar">Zerar</button></div>
  <p class="feitos" id="feitos" aria-live="polite"></p>
</main>
<script>
  var MINUTOS = { foco: 25, pausa: 5, descanso: 15 };
  var NOMES = { foco: 'Foco', pausa: 'Pausa', descanso: 'Descanso' };
  var fase = 'foco', resta = MINUTOS.foco * 60000, fim = 0, relogio = null, audio = null;
  var pega = function (id) { return document.getElementById(id); };
  var hoje = new Date().toDateString(), feitos = 0;
  try { var g = JSON.parse(localStorage.getItem('tomate') || '{}'); if (g.dia === hoje) feitos = g.n; } catch (e) { /* sem armazenamento */ }

  function mostrar() {
    var s = Math.ceil(resta / 1000), t = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    pega('tempo').textContent = t;
    var parte = resta / (MINUTOS[fase] * 60000);
    pega('suco').setAttribute('y', 50 + (1 - parte) * 230);      // o tomate esvazia com o tempo
    document.title = relogio ? t + ' ' + (pega('tarefa').value || NOMES[fase]) : 'Tomate';
  }
  function contar() {
    pega('feitos').textContent = feitos ? (feitos === 1 ? '1 tomate hoje' : feitos + ' tomates hoje') + ', ' + feitos * 25 + ' minutos de foco' : 'O primeiro tomate do dia aparece aqui';
  }
  function parar() { clearInterval(relogio); relogio = null; pega('ligar').textContent = resta < MINUTOS[fase] * 60000 && resta > 0 ? 'Continuar' : 'Começar'; }
  function trocar(nova) {
    fase = nova; resta = MINUTOS[fase] * 60000; document.body.dataset.fase = fase; parar();
    document.querySelectorAll('.fases button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.fase === fase); });
    mostrar();
  }
  function tocar() {
    if (!audio) return;
    [0, 0.22, 0.44].forEach(function (d, i) {
      var o = audio.createOscillator(), v = audio.createGain(), t = audio.currentTime + d;
      o.frequency.value = [523, 659, 784][i]; v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(0.2, t + 0.02); v.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o.connect(v).connect(audio.destination); o.start(t); o.stop(t + 0.5);
    });
  }
  function bater() {
    resta = Math.max(0, fim - Date.now());                       // pela hora real, então não atrasa em segundo plano
    if (resta > 0) return mostrar();
    tocar();
    if (fase === 'foco') {
      feitos++; contar();
      try { localStorage.setItem('tomate', JSON.stringify({ dia: hoje, n: feitos })); } catch (e) { /* idem */ }
      trocar(feitos % 4 === 0 ? 'descanso' : 'pausa');
    } else trocar('foco');
  }
  pega('ligar').onclick = function () {
    if (relogio) { resta = Math.max(0, fim - Date.now()); parar(); return mostrar(); }
    try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) { /* sem som */ }
    fim = Date.now() + resta; relogio = setInterval(bater, 250); pega('ligar').textContent = 'Pausar'; mostrar();
  };
  pega('zerar').onclick = function () { trocar(fase); };
  document.querySelectorAll('.fases button').forEach(function (b) { b.onclick = function () { trocar(b.dataset.fase); }; });
  mostrar(); contar();
<\/script>
</body>
</html>`;

  const PG_FORMULARIO = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="application-name" content="Marcenaria Pinhal">
<title>Marcenaria Pinhal, pedido de orçamento</title>
<style>
  :root { --cor: #1f6b45; }
  * { box-sizing: border-box; margin: 0; }
  body { font: 17px/1.5 "Segoe UI", system-ui, sans-serif; color: #20261f; background: #f1f3ee; padding: 32px 18px; }
  form { max-width: 460px; margin: auto; display: grid; gap: 18px; }
  h1 { font-size: 1.8rem; line-height: 1.15; font-weight: 600; }
  label { display: grid; gap: 6px; font-weight: 600; }
  input, select, textarea { width: 100%; font: inherit; font-weight: 400; color: inherit; background: #fff; border: 1.5px solid #8b9587; border-radius: 8px; padding: 12px; }
  textarea { min-height: 96px; resize: vertical; }
  :focus-visible { outline: 3px solid var(--cor); outline-offset: 2px; }
  .falta { color: #a4271c; font-weight: 400; }
  [aria-invalid="true"] { border-color: #a4271c; }
  button { min-height: 52px; border: 0; border-radius: 8px; background: var(--cor); color: #fff; font: inherit; font-weight: 600; cursor: pointer; }
</style>
</head>
<body>
<form id="pedido" novalidate>
  <h1>Peça um orçamento para a Marcenaria Pinhal</h1>
  <label>Seu nome <input name="nome" autocomplete="name" required></label>
  <label>O que você precisa
    <select name="servico" required>
      <option value="">Escolha</option><option>Armário de cozinha</option><option>Guarda-roupa</option><option>Conserto de móvel</option>
    </select>
  </label>
  <label>Observação <textarea name="obs" placeholder="Medidas, cor, prazo"></textarea></label>
  <button>Continuar no WhatsApp</button>
</form>
<script>
  // Troque pelo seu número: código do país, DDD e telefone, só dígitos.
  var WHATSAPP = '5500000000000';
  var form = document.getElementById('pedido');

  form.addEventListener('submit', function (evento) {
    evento.preventDefault();
    var primeiro = null;
    form.querySelectorAll('[required]').forEach(function (campo) {
      var vazio = !campo.value.trim(), aviso = campo.parentNode.querySelector('.falta');
      campo.setAttribute('aria-invalid', vazio);
      if (aviso) aviso.remove();
      if (!vazio) return;
      aviso = document.createElement('span');
      aviso.className = 'falta';
      aviso.textContent = campo.name === 'nome' ? 'Escreva o seu nome' : 'Escolha uma opção';
      campo.after(aviso);
      primeiro = primeiro || campo;
    });
    if (primeiro) return primeiro.focus();

    var d = new FormData(form);
    var texto = 'Oi, sou ' + d.get('nome') + '. Quero um orçamento de ' + d.get('servico').toLowerCase() + '.';
    if (d.get('obs')) texto += ' ' + d.get('obs');
    window.open('https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(texto), '_blank', 'noopener');
  });
<\/script>
</body>
</html>`;

  const cerca = (lingua, codigo) => '```' + lingua + '\n' + codigo + '\n```';
  const limpo = (t, max = 60) => String(t || '').replace(/[`*_#<>[\]|\\$~]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
  const maiuscula = t => t ? t[0].toUpperCase() + t.slice(1) : t;
  let vez = Math.floor(Math.random() * 60);
  const variar = lista => lista[vez++ % lista.length];

  /* ---------- textos longos ---------- */
  const GUIA = `# Antes de fazer o site de um negócio pequeno

O dono da loja pede "um site bonito". O cliente dele quer saber se está aberto, quanto custa e como chega lá. Quase todo site de comércio local que não funciona erra nessa segunda parte.

## Comece pela pergunta do telefone

Peça para o dono contar o que as pessoas mais perguntam quando ligam. Anote do jeito que ele falar. Em uma padaria costuma sair algo assim:

- Vocês abrem domingo?
- Fazem bolo de aniversário? Com quantos dias de antecedência?
- Entregam no bairro tal?

Essa lista é a primeira tela do site. Se a pessoa precisa rolar a página para descobrir o horário de domingo, ela vai ligar do mesmo jeito.

## Fotos que ajudam

Foto de banco de imagem entrega na hora que o lugar não é aquele. Uma foto de celular feita às nove da manhã, perto da janela, resolve melhor. Peça três: a fachada, para a pessoa reconhecer da rua; o balcão ou o salão; e o produto que mais sai.

> A foto da fachada é a menos glamourosa das três e a que mais ajuda quem nunca foi lá.

## O que escrever

Escreva como o dono atende. Se ele diz "a gente faz sob encomenda", o site também diz. Troque adjetivo por fato sempre que der:

| Em vez de | Escreva |
|---|---|
| Atendimento de qualidade | Respondemos no WhatsApp das 8h às 18h |
| Os melhores preços da região | Marmita a partir de 18 reais |
| Tradição e excelência | Na mesma esquina desde 1994 |

## O celular vem primeiro

Monte a página pensando na tela pequena e só depois abra espaço no computador. O botão de contato precisa caber no polegar, e o número de telefone tem de abrir a chamada quando alguém toca nele. Teste na rua, com o sol batendo na tela: cinza claro sobre branco some.

## Depois de publicar

Combine quem atualiza o quê. Horário de feriado e preço são as informações que envelhecem mais rápido, e um site com o cardápio do ano passado faz o cliente desconfiar do resto. Se o dono não vai mexer, deixe combinado um valor mensal para você mexer por ele.

Por último, pesquise o nome do negócio no Google e confira se o endereço, o telefone e o horário do mapa batem com os do site. Muita gente vai ver o mapa antes de ver a página.`;

  const CRONICA = `# A padaria sem luz

Faltou luz às cinco e vinte da manhã, na hora em que o seu Arlindo ia pôr a segunda fornada. O forno era a gás, então continuou quente. A masseira parou no meio de uma volta, com o braço enfiado em vinte quilos de massa.

Ele ficou olhando aquilo no escuro. Depois chamou a Neusa.

Os dois terminaram de sovar na mão, com a lanterna do celular dela apoiada no pote de fermento. A Neusa tinha aprendido com a mãe, numa cozinha onde também não havia luz, e sovava em silêncio, com o peso do corpo. O seu Arlindo sovava conversando. Contou do temporal de 1983, que levou o telhado da igreja, e de um cunhado que jurava ter visto o sino passar voando.

Às seis e dez chegou a primeira freguesa, a professora Lúcia, que pega o ônibus das seis e meia. Encontrou a porta aberta e uma vela acesa no balcão, ao lado da balança desligada.

"Tem pão?"

"Tem. Só não sei quanto pesa."

Ela escolheu quatro com a mão, embrulhados em papel, e quis pagar com o cartão. A maquininha estava apagada. O seu Arlindo pegou o caderno que ficava embaixo do caixa, soprou o pó da capa e abriu numa página em que a última anotação era de 2011. Escreveu "Lúcia, 4".

Até as oito da manhã o caderno já tinha uma folha inteira. As pessoas entravam, estranhavam a vela, baixavam a voz como se estivessem numa missa e acabavam ficando. O rapaz da farmácia, que sempre pedia olhando para o telefone, comentou que o pão estava diferente. A Neusa disse que era a mão. Ele olhou para a mão dela, depois para o pão, e levou mais dois.

A luz voltou às oito e quarenta. A geladeira deu um tranco, a masseira terminou sozinha a volta que devia desde cedo e o rádio entrou no meio de uma propaganda de colchão. Todo mundo riu, e em cinco minutos a padaria estava vazia de novo.

O seu Arlindo apagou a vela com os dedos. Ia guardar o caderno embaixo do caixa, mas parou, abriu a gaveta de cima e deixou ali, à mão.

No dia seguinte a professora Lúcia pagou os quatro pães. Ele riscou o nome dela com uma linha reta, e ela pediu para ver a folha.`;

  const CORTADA = `Para trocar o domínio de um site sem perder visita, a ordem importa mais do que a pressa.

1. Registre o domínio novo e publique nele uma cópia do site.
2. Confira a cópia inteira no celular, clicando em cada link.
3. Configure o endereço antigo para levar a pessoa à mesma página no novo, com redirecionamento permanente (código 301).
4. Avise o Google pelo Search Console, na opção de mudança de endereço.
5. Mantenha o domínio antigo registrado por pelo menos um ano, porque ainda haverá link velho em cartão, adesivo e mensagem.

Faça a troca em um dia fraco de movimento. Se algo quebrar, menos gente vê.`;
  const CORTE = CORTADA.indexOf('4. Avise') + 22;

  /* ---------- cena desenhada no canvas ---------- */
  function sorteio(semente) { let a = 0; for (const c of semente) a = (a * 31 + c.charCodeAt(0)) | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  const CEUS = {
    manha: { alto: '#bfe0e2', baixo: '#fbe7c6', sol: '#fff3c9', terra: ['#a9c7a4', '#7fa97c', '#557f58', '#355a3e'], agua: ['#8cc4c6', '#4f97a0'], luz: 0 },
    tarde: { alto: '#e98a5b', baixo: '#f8d08f', sol: '#fff0bd', terra: ['#c9805a', '#9b5b4c', '#663d42', '#3d2834'], agua: ['#e0946a', '#7b4c58'], luz: .5 },
    noite: { alto: '#141d38', baixo: '#3e4a72', sol: '#f3eed9', terra: ['#35426a', '#28345a', '#1b2544', '#10172d'], agua: ['#3a4871', '#1a2443'], luz: 1 }
  };
  const TEMAS = [
    ['espaco', /espaco|planeta|foguete|galaxia|estrela|astronauta|universo/, 'espaço'],
    ['cafe', /cafe|xicara|caneca|\bcha\b/, 'café'],
    ['mar', /mar\b|praia|barco|oceano|onda|ilha|navio|peixe|lago/, 'mar'],
    ['cidade', /cidade|predio|rua|urbano|gato|gata|telhado|noite|lua|futurist/, 'cidade'],
    ['campo', /./, 'campo']
  ];
  const temaDe = pedido => TEMAS.find(t => t[1].test(U.semAcento(pedido) || '.')) || TEMAS[4];

  function cena(pedido, L = 1024, A = 1024) {
    const n = U.semAcento(pedido), tema = temaDe(pedido)[0], r = sorteio(n + tema);
    const hora = /noite|lua|estrela|escur/.test(n) ? 'noite' : /tarde|por do sol|entardecer|laranja/.test(n) ? 'tarde' : /manha|dia\b|amanhecer|claro|sol\b/.test(n) ? 'manha' : tema === 'cidade' || tema === 'espaco' ? 'noite' : r() < .5 ? 'tarde' : 'manha';
    const P = CEUS[hora], tela = document.createElement('canvas'); tela.width = L; tela.height = A;
    const c = tela.getContext('2d'); if (!c) throw erroIA('formato', 'Este navegador não deixou desenhar a imagem.');
    const u = Math.min(L, A) / 1000;
    const bola = (x, y, raio, cor) => { c.fillStyle = cor; c.beginPath(); c.arc(x, y, raio, 0, Math.PI * 2); c.fill(); };
    const forma = (cor, pontos) => { c.fillStyle = cor; c.beginPath(); pontos.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill(); };
    const ceu = (alto, baixo, ate) => { const g = c.createLinearGradient(0, 0, 0, ate); g.addColorStop(0, alto); g.addColorStop(1, baixo); c.fillStyle = g; c.fillRect(0, 0, L, A); };
    const estrelas = (q, ate) => { for (let i = 0; i < q; i++) { c.globalAlpha = .3 + r() * .7; bola(r() * L, r() * ate, (1 + r() * 2) * u, '#f6f1df'); } c.globalAlpha = 1; };
    /* morro: soma de duas ondas com fase sorteada; devolve a altura para plantar coisas em cima */
    const morro = (y, amp, cor) => { const f1 = r() * 6, f2 = r() * 6, k = 1.2 + r(), alt = x => y - (Math.sin(x / L * Math.PI * k + f1) * amp + Math.sin(x / L * Math.PI * k * 2.3 + f2) * amp * .35); c.fillStyle = cor; c.beginPath(); c.moveTo(0, A); for (let x = 0; x <= L + 8; x += 8) c.lineTo(x, alt(x)); c.lineTo(L, A); c.fill(); return alt; };
    /* araucária: tronco reto e copa em taça */
    const araucaria = (x, y, t, cor) => { c.strokeStyle = cor; c.lineCap = 'round'; c.lineWidth = t * .05; c.beginPath(); c.moveTo(x, y + t * .05); c.lineTo(x, y - t * .9); c.stroke(); [[.92, .5], [.8, .4], [.68, .27]].forEach(([h, l]) => { c.lineWidth = t * .035; c.beginPath(); c.moveTo(x - t * l, y - t * (h + .1)); c.quadraticCurveTo(x, y - t * (h - .1), x + t * l, y - t * (h + .1)); c.stroke(); for (let i = -4; i <= 4; i++) bola(x + i / 4 * t * l, y - t * (h + .015 + Math.abs(i / 4) ** 2 * .1), t * (.075 - Math.abs(i) * .006), cor); }); };

    if (tema === 'campo') {
      ceu(P.alto, P.baixo, A * .7); if (P.luz === 1) estrelas(90, A * .5);
      bola(L * (.62 + r() * .2), A * (.24 + r() * .08), 74 * u, P.sol);
      morro(A * .56, 60 * u, P.terra[0]); const m2 = morro(A * .66, 48 * u, P.terra[1]);
      for (let i = 0; i < 6; i++) { const x = L * (.04 + i * .19 + r() * .08); araucaria(x, m2(x), (95 + r() * 45) * u, P.terra[2]); }
      const m3 = morro(A * .78, 38 * u, P.terra[2]), hx = L * (.28 + r() * .16), hy = m3(hx) + 14 * u;
      const parede = P.luz === 1 ? '#8c87a0' : '#fbf1de', telha = P.luz === 1 ? '#5a3c4d' : '#a5432c';
      c.fillStyle = parede; c.fillRect(hx - 82 * u, hy - 92 * u, 164 * u, 100 * u);
      forma(telha, [[hx - 106 * u, hy - 86 * u], [hx - 58 * u, hy - 152 * u], [hx + 58 * u, hy - 152 * u], [hx + 106 * u, hy - 86 * u]]);
      c.fillStyle = telha; c.fillRect(hx + 28 * u, hy - 186 * u, 22 * u, 50 * u);
      c.fillStyle = P.luz ? '#ffd27a' : '#6d8d92'; c.fillRect(hx - 60 * u, hy - 66 * u, 38 * u, 36 * u); c.fillRect(hx + 26 * u, hy - 66 * u, 38 * u, 36 * u);
      c.fillStyle = '#5b3527'; c.fillRect(hx - 14 * u, hy - 68 * u, 30 * u, 76 * u);
      for (let i = 0; i < 6; i++) { c.globalAlpha = .55 - i * .08; bola(hx + (39 + Math.sin(i * 1.1) * 10 + i * 9) * u, hy - (204 + i * 34) * u, (11 + i * 5) * u, '#fff'); } c.globalAlpha = 1;
      const m4 = morro(A * .9, 26 * u, P.terra[3]); araucaria(L * .84, m4(L * .84), 330 * u, P.terra[3]);
      c.strokeStyle = P.terra[3]; c.lineWidth = 7 * u; for (let x = -10; x < L * .62; x += 84 * u) { c.beginPath(); c.moveTo(x, m4(x) + 8 * u); c.lineTo(x, m4(x) - 56 * u); c.stroke(); }
      c.lineWidth = 3.5 * u; for (const d of [22, 44]) { c.beginPath(); for (let x = -10; x < L * .62; x += 84 * u) c.lineTo(x, m4(x) - d * u); c.stroke(); }
      if (P.luz < 1) { c.strokeStyle = P.terra[3]; c.lineWidth = 4 * u; for (let i = 0; i < 5; i++) { const x = L * (.12 + i * .055 + r() * .03), y = A * (.17 + r() * .1), s = (13 + r() * 8) * u; c.beginPath(); c.moveTo(x - s, y - s * .5); c.quadraticCurveTo(x - s * .3, y - s * .7, x, y); c.quadraticCurveTo(x + s * .3, y - s * .7, x + s, y - s * .5); c.stroke(); } }
    } else if (tema === 'mar') {
      const h = A * .55; ceu(P.alto, P.baixo, h); if (P.luz === 1) estrelas(110, h * .8);
      const sx = L * (.3 + r() * .35), sy = h - 92 * u; bola(sx, sy, 100 * u, P.sol);
      const g = c.createLinearGradient(0, h, 0, A); g.addColorStop(0, P.agua[0]); g.addColorStop(1, P.agua[1]); c.fillStyle = g; c.fillRect(0, h, L, A - h);
      forma(P.terra[1], [[L * .74, h], [L * .81, h - 62 * u], [L * .87, h - 40 * u], [L * .93, h - 96 * u], [L, h - 58 * u], [L, h]]);
      c.fillStyle = P.sol; for (let i = 0; i < 15; i++) { const w = (190 - i * 8) * u * (.45 + r() * .7); c.globalAlpha = .75 - i * .04; c.beginPath(); c.ellipse(sx + (r() - .5) * 60 * u, h + (12 + i * 17) * u, w / 2, 4 * u, 0, 0, 7); c.fill(); } c.globalAlpha = 1;
      const bx = sx + (sx < L / 2 ? 210 : -210) * u, by = h + 118 * u;
      forma(P.terra[3], [[bx - 96 * u, by], [bx + 104 * u, by], [bx + 68 * u, by + 42 * u], [bx - 70 * u, by + 42 * u]]);
      c.fillStyle = P.terra[3]; c.fillRect(bx - 3 * u, by - 208 * u, 7 * u, 210 * u);
      c.fillStyle = '#fdf5e4'; c.beginPath(); c.moveTo(bx + 10 * u, by - 200 * u); c.quadraticCurveTo(bx + 96 * u, by - 110 * u, bx + 88 * u, by - 16 * u); c.lineTo(bx + 10 * u, by - 16 * u); c.fill();
      c.fillStyle = '#c84f33'; c.beginPath(); c.moveTo(bx - 9 * u, by - 178 * u); c.quadraticCurveTo(bx - 66 * u, by - 90 * u, bx - 74 * u, by - 16 * u); c.lineTo(bx - 9 * u, by - 16 * u); c.fill();
      c.globalAlpha = .28; c.fillStyle = P.terra[3]; c.beginPath(); c.ellipse(bx, by + 50 * u, 92 * u, 8 * u, 0, 0, 7); c.fill(); c.globalAlpha = 1;
      c.strokeStyle = '#fff'; c.lineCap = 'round'; c.lineWidth = 4 * u; for (let i = 0; i < 16; i++) { c.globalAlpha = .18 + r() * .25; const x = r() * L, y = h + (90 + r() * 210) * u; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 24 * u, y - 10 * u, x + 50 * u, y); c.stroke(); } c.globalAlpha = 1;
      morro(A * .885, 18 * u, P.luz === 1 ? '#a9aec4' : '#fff6e2'); morro(A * .91, 18 * u, P.luz === 1 ? '#6b6780' : '#ecd0a0');
    } else if (tema === 'cidade') {
      const chao = A * .8; ceu(P.alto, P.baixo, chao); if (P.luz === 1) estrelas(120, A * .5);
      const lx = L * (.6 + r() * .14), ly = A * .27; bola(lx, ly, 104 * u, P.sol); if (P.luz === 1) { c.globalAlpha = .12; bola(lx - 34 * u, ly - 18 * u, 22 * u, '#7d7a8c'); bola(lx + 30 * u, ly + 32 * u, 15 * u, '#7d7a8c'); bola(lx + 24 * u, ly - 42 * u, 11 * u, '#7d7a8c'); c.globalAlpha = 1; }
      [[P.terra[0], 120, 300, 0], [P.terra[1], 100, 210, .55]].forEach(([cor, min, mais, acesas]) => {
        for (let x = -20 * u; x < L;) {
          const w = (70 + r() * 80) * u, h = (min + r() * mais) * u + A * .1, topo = chao - h; c.fillStyle = cor; c.fillRect(x, topo, w, h);
          if (r() < .35) c.fillRect(x + w / 2 - 2 * u, topo - 44 * u, 4 * u, 46 * u); else if (r() < .5) c.fillRect(x + w * .2, topo - 16 * u, w * .4, 18 * u);
          if (acesas) for (let yy = topo + 18 * u; yy < chao - 20 * u; yy += 30 * u) for (let xx = x + 13 * u; xx < x + w - 16 * u; xx += 24 * u) if (r() < acesas) { c.fillStyle = r() < .8 ? '#ffcf74' : '#fbe9bf'; c.globalAlpha = .55 + r() * .45; c.fillRect(xx, yy, 10 * u, 15 * u); c.globalAlpha = 1; }
          x += w + r() * 10 * u;
        }
      });
      /* telhado com um gato olhando a lua */
      c.fillStyle = P.terra[1]; c.fillRect(0, chao - 2 * u, L, A);
      const t = A * .84; forma(P.terra[3], [[0, A], [0, t + 60 * u], [L * .3, t], [L * .78, t], [L, t + 74 * u], [L, A]]);
      c.strokeStyle = P.terra[2]; c.lineWidth = 4 * u; for (let y = t + 22 * u; y < A; y += 26 * u) for (let x = (y / 26 / u | 0) % 2 * 24 * u + L * .3 - (y - t) * 2; x < L * .78 + (y - t) * 1.5; x += 48 * u) { c.beginPath(); c.arc(x, y, 24 * u, .15, Math.PI - .15); c.stroke(); }
      const gx = L * .44, gy = t + 3 * u, preto = '#0b0f1e';
      c.fillStyle = preto; c.beginPath(); c.moveTo(gx - 40 * u, gy); c.bezierCurveTo(gx - 54 * u, gy - 62 * u, gx - 26 * u, gy - 92 * u, gx - 14 * u, gy - 112 * u); c.lineTo(gx + 22 * u, gy - 112 * u); c.bezierCurveTo(gx + 30 * u, gy - 74 * u, gx + 40 * u, gy - 46 * u, gx + 36 * u, gy); c.fill();
      bola(gx + 5 * u, gy - 130 * u, 32 * u, preto); forma(preto, [[gx - 27 * u, gy - 138 * u], [gx - 25 * u, gy - 184 * u], [gx + 2 * u, gy - 158 * u]]); forma(preto, [[gx + 9 * u, gy - 158 * u], [gx + 34 * u, gy - 184 * u], [gx + 37 * u, gy - 138 * u]]);
      c.strokeStyle = preto; c.lineWidth = 14 * u; c.lineCap = 'round'; c.beginPath(); c.moveTo(gx - 28 * u, gy - 8 * u); c.bezierCurveTo(gx - 92 * u, gy + 8 * u, gx - 116 * u, gy + 44 * u, gx - 88 * u, gy + 72 * u); c.stroke();
    } else if (tema === 'espaco') {
      ceu('#0d1230', '#2b2350', A); estrelas(230, A);
      const px = L * (.6 + r() * .08), py = A * .44, R = 190 * u, cor = ['#d9714a', '#d8a24a', '#5fa4a3'][r() * 3 | 0];
      const anel = (de, ate) => { c.save(); c.translate(px, py); c.rotate(-.32); [[1.72, 26, '#e7d3a8'], [1.5, 12, '#a98f78']].forEach(([k, w, x]) => { c.strokeStyle = x; c.lineWidth = w * u; c.beginPath(); c.ellipse(0, 0, R * k, R * k * .26, 0, de, ate); c.stroke(); }); c.restore(); };
      anel(Math.PI, Math.PI * 2); bola(px, py, R, cor);
      c.save(); c.beginPath(); c.arc(px, py, R, 0, 7); c.clip(); c.translate(px, py); c.rotate(-.32); c.globalAlpha = .22; c.fillStyle = '#fff'; [[-.62, .1], [-.3, .16], [.12, .08], [.4, .2]].forEach(([y, h]) => c.fillRect(-R, y * R, R * 2, h * R)); c.rotate(.32); c.globalAlpha = .34; c.fillStyle = '#0d1230'; c.beginPath(); c.rect(-R * 2, -R * 2, R * 4, R * 4); c.moveTo(-R * .42 + R * 1.12, -R * .3); c.arc(-R * .42, -R * .3, R * 1.12, 0, Math.PI * 2, true); c.fill('evenodd'); c.restore(); anel(0, Math.PI);
      const fx = L * .24, fy = A * .66; c.save(); c.translate(fx, fy); c.rotate(.62);
      forma('#f6b04a', [[-20 * u, 78 * u], [0, 176 * u], [20 * u, 78 * u]]); forma('#fff1c4', [[-10 * u, 78 * u], [0, 130 * u], [10 * u, 78 * u]]);
      forma('#c84f33', [[-34 * u, 20 * u], [-70 * u, 84 * u], [-28 * u, 72 * u]]); forma('#c84f33', [[34 * u, 20 * u], [70 * u, 84 * u], [28 * u, 72 * u]]);
      c.fillStyle = '#f4efe2'; c.beginPath(); c.moveTo(0, -128 * u); c.bezierCurveTo(54 * u, -70 * u, 46 * u, 30 * u, 28 * u, 80 * u); c.lineTo(-28 * u, 80 * u); c.bezierCurveTo(-46 * u, 30 * u, -54 * u, -70 * u, 0, -128 * u); c.fill();
      bola(0, -30 * u, 21 * u, '#c84f33'); bola(0, -30 * u, 14 * u, '#7fc0c4'); c.restore();
      bola(L * .2, A * .2, 34 * u, '#b9b6c8'); bola(L * .2 - 9 * u, A * .2 - 6 * u, 8 * u, '#9693a8'); bola(L * .2 + 12 * u, A * .2 + 9 * u, 5 * u, '#9693a8');
    } else {
      /* café na janela */
      c.fillStyle = P.luz === 1 ? '#54424a' : '#e4cfa9'; c.fillRect(0, 0, L, A);
      const jx = L * .5 - 300 * u, jy = A * .5 - 420 * u, jl = 600 * u, ja = 520 * u; c.save(); c.beginPath(); c.rect(jx, jy, jl, ja); c.clip();
      const g = c.createLinearGradient(0, jy, 0, jy + ja); g.addColorStop(0, P.alto); g.addColorStop(1, P.baixo); c.fillStyle = g; c.fillRect(jx, jy, jl, ja); bola(jx + jl * .74, jy + ja * .32, 48 * u, P.sol);
      const onda = (y, a, cor) => { const f = r() * 6; c.fillStyle = cor; c.beginPath(); c.moveTo(jx, jy + ja); for (let x = 0; x <= jl; x += 8) c.lineTo(jx + x, jy + ja * y - Math.sin(x / jl * 5 + f) * a * u); c.lineTo(jx + jl, jy + ja); c.fill(); };
      onda(.66, 34, P.terra[0]); onda(.8, 24, P.terra[1]); araucaria(jx + jl * .16, jy + ja * .84, 190 * u, P.terra[2]); araucaria(jx + jl * .86, jy + ja * .86, 140 * u, P.terra[2]); onda(.93, 14, P.terra[2]); c.restore();
      c.strokeStyle = '#6e4027'; c.lineWidth = 26 * u; c.strokeRect(jx, jy, jl, ja); c.lineWidth = 12 * u; c.beginPath(); c.moveTo(jx + jl / 2, jy); c.lineTo(jx + jl / 2, jy + ja); c.stroke();
      const my = A * .5 + 330 * u; c.fillStyle = '#8a5433'; c.fillRect(0, my, L, A); c.fillStyle = '#a56a42'; c.fillRect(0, my, L, 22 * u);
      const x = L * .5, y = my + 34 * u; c.globalAlpha = .25; c.fillStyle = '#2c1710'; c.beginPath(); c.ellipse(x + 12 * u, y, 150 * u, 20 * u, 0, 0, 7); c.fill(); c.globalAlpha = 1;
      /* asa, corpo, brilho e o café */
      c.strokeStyle = '#3f8f6b'; c.lineWidth = 30 * u; c.beginPath(); c.ellipse(x + 132 * u, y - 178 * u, 62 * u, 78 * u, 0, -1.7, 1.7); c.stroke();
      c.fillStyle = '#3f8f6b'; c.beginPath(); c.moveTo(x - 132 * u, y - 318 * u); c.lineTo(x + 132 * u, y - 318 * u); c.lineTo(x + 124 * u, y - 60 * u); c.quadraticCurveTo(x + 118 * u, y, x + 60 * u, y); c.lineTo(x - 60 * u, y); c.quadraticCurveTo(x - 118 * u, y, x - 124 * u, y - 60 * u); c.fill();
      c.globalAlpha = .3; c.strokeStyle = '#fff'; c.lineCap = 'round'; c.lineWidth = 15 * u; c.beginPath(); c.moveTo(x - 100 * u, y - 256 * u); c.lineTo(x - 94 * u, y - 80 * u); c.stroke(); c.globalAlpha = 1;
      c.fillStyle = '#6fb393'; c.beginPath(); c.ellipse(x, y - 318 * u, 132 * u, 30 * u, 0, 0, 7); c.fill(); c.fillStyle = '#4a2817'; c.beginPath(); c.ellipse(x, y - 314 * u, 116 * u, 21 * u, 0, 0, 7); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = 11 * u; c.globalAlpha = .45; [[-60, 0], [-22, 26]].forEach(([dx, dy]) => { c.beginPath(); c.moveTo(x + dx * u, y - (396 + dy) * u); c.bezierCurveTo(x + (dx - 34) * u, y - (440 + dy) * u, x + (dx + 34) * u, y - (470 + dy) * u, x + dx * u, y - (520 + dy) * u); c.stroke(); }); c.globalAlpha = 1;
    }
    return tela;
  }
  const medidas = t => { t = String(t || ''); const px = /(\d{3,4})\s*[x×]\s*(\d{3,4})/.exec(t), pr = /^(\d{1,2}):(\d{1,2})$/.exec(t); if (px) return [Math.min(2048, +px[1]), Math.min(2048, +px[2])]; if (pr) { const k = pr[1] / pr[2]; return k >= 1 ? [Math.round(1024 * Math.min(k, 2)), 1024] : [1024, Math.round(1024 / Math.max(k, .5))]; } return [1024, 1024]; };
  function desenhar(pedido, tamanho) {
    const [l, a] = medidas(tamanho), url = cena(pedido, l, a).toDataURL('image/png'), m = /^data:([^;]+);base64,(.+)$/.exec(url);
    if (!m) throw erroIA('formato', 'Este navegador não deixou desenhar a imagem.');
    return { mime: m[1], dados: m[2] };
  }

  /* ---------- respostas ----------
     Cada resposta: { id, titulo, quando(t, ctx), pensar:[...], texto(ctx), fala, busca?, imagem? }
     t é o pedido sem acento e em minúsculas. A primeira que combinar vence. */
  const CRIAR = /\b(crie|cria|criar|faca|faz|fazer|monte|monta|montar|gere|gera|gerar|quero|preciso|construa|desenvolva|programe|me de)\b/;
  const CORES = { azul: '#1f4e8c', verde: '#1f6b45', roxo: '#5b3a8c', roxa: '#5b3a8c', preto: '#2a2622', preta: '#2a2622', laranja: '#b34a0c', rosa: '#a82a5e', marrom: '#6b4024', vinho: '#7a1f35', vermelho: '#b3261e', vermelha: '#b3261e', amarelo: '#8a6100', amarela: '#8a6100', cinza: '#4d5359', turquesa: '#0f6b6d' };
  const RE_COR = new RegExp('\\b(' + Object.keys(CORES).join('|') + ')\\b');
  const PAGINA = /```html\n([\s\S]+?)\n```/;
  const COMO_LIGAR = 'abra os ajustes, escolha um provedor e cole a sua chave de API';

  const FALHAS = {
    chave: 'A chave de API não foi aceita. Confira se ela foi copiada inteira ou crie outra no site do provedor.',
    saldo: 'O crédito desta conta acabou. Coloque saldo no site do provedor ou troque de modelo.',
    permissao: 'Esta chave não tem permissão para usar o modelo escolhido. Troque de modelo ou libere o acesso no site do provedor.',
    modelo: 'Este modelo não existe mais ou saiu do ar. Escolha outro na lista.',
    contexto: 'A conversa ficou maior do que o modelo consegue ler. Comece uma conversa nova ou use um modelo com mais contexto.',
    limite: 'Muitos pedidos em pouco tempo. Espere 12 segundos e tente de novo.',
    servidor: 'O provedor está com problema agora. Tente de novo em alguns minutos.',
    rede: 'Não consegui falar com o provedor. Confira a internet e os bloqueadores do navegador.',
    offline: 'Você está sem internet. Conecte e tente de novo.',
    filtro: 'O provedor recusou este pedido pelas regras de segurança dele. Escreva de outro jeito.',
    formato: 'O provedor mandou uma resposta que não deu para ler. Tente de novo.',
    desconhecido: 'Algo deu errado e o provedor não disse o quê. Tente de novo.'
  };
  const STATUS = { chave: 401, saldo: 402, permissao: 403, modelo: 404, contexto: 400, limite: 429, servidor: 503, filtro: 400, formato: 200, desconhecido: 500 };

  const materia = ctx => {
    const m = /(?:prova de|estudar para (?:a |o )?|estudar|estudos? (?:de|para|sobre)|aprender)\s+([^.,;:\n]{3,60})/i.exec(ctx.texto);
    const s = m ? limpo(m[1].replace(/\s+(?:no dia|em \d|e consigo|e tenho|com|para a prova|at[eé]|na semana)\b.*$/i, ''), 40) : '';
    return /^(uma prova|prova|mim|isso|isto|estudo)?$/i.test(s) ? '' : s;
  };

  const RESPOSTAS = [
    /* --- controles da demonstração --- */
    { id: 'erro', titulo: 'Teste de erros', quando: t => /^\/erro\b/.test(t), texto: () => 'Escreva `/erro` e um destes nomes para ver como o app se comporta quando algo falha:\n\n| Comando | O que simula |\n|---|---|\n| `/erro chave` | Chave recusada |\n| `/erro saldo` | Crédito esgotado |\n| `/erro permissao` | Chave sem acesso ao modelo |\n| `/erro modelo` | Modelo que saiu do ar |\n| `/erro contexto` | Conversa longa demais |\n| `/erro limite` | Pedidos demais, com tempo de espera |\n| `/erro servidor` | Provedor fora do ar |\n| `/erro rede` | Conexão bloqueada |\n| `/erro offline` | Sem internet |\n| `/erro filtro` | Pedido recusado |\n| `/erro formato` | Resposta ilegível |\n| `/erro meio` | Queda no meio da resposta |\n| `/erro tamanho` | Resposta cortada no limite |\n| `/erro lento` | Oito segundos até a primeira palavra |' },
    { id: 'continuar', titulo: 'Continuação', quando: (t, x) => /^(continue|continua|continuar|segue|siga|prossiga)\b|^sua resposta foi cortada/.test(t) || (x.ultimoPapel === 'assistant' && x.anterior && CORTADA.startsWith(x.anterior.trim())), texto: x => x.anterior && CORTADA.startsWith(x.anterior.trim()) && x.anterior.trim() !== CORTADA ? CORTADA.slice(x.anterior.trimEnd().length) : 'A resposta anterior já estava completa. Para ver uma resposta cortada e o botão de continuar, escreva `/erro tamanho`.' },
    { id: 'ajuste', titulo: 'Ajuste na página', pensar: ['A página da resposta anterior guarda a cor principal em uma variável e o nome em um lugar só.', 'Basta trocar esses valores e devolver o arquivo inteiro.'],
      quando: (t, x) => PAGINA.test(x.anterior) && t.length < 160 && (RE_COR.test(t) || /\bnome\b.*\b(para|pra|por|de|e)\b/.test(t)), texto: ajustar, fala: 'Troquei. A versão nova está na tela.' },
    { id: 'precisaLer', titulo: 'Texto para revisar', quando: (t, x) => !x.artista && !x.anexos.length && (/^(corrija|corrige|revise|revisa|melhore|resuma|resume|traduza|traduz|reescreva)\b/.test(t) || /(este codigo devia|ache a causa|codigo do meu jogo|foto de uma questao|cole (o texto|a redacao|o html))/.test(t)),
      texto: () => variar(['Para fazer isso, uma IA precisaria ler o que você escreveu, e aqui na demonstração ninguém lê. Com uma chave de API, o mesmo pedido funciona: ' + COMO_LIGAR + '.', 'Esse pedido depende do seu texto, e a demonstração só tem respostas prontas. Ele fica guardado nesta conversa: conecte um provedor, troque o modelo e mande refazer.']), fala: 'Isso depende de ler o seu texto, e a demonstração só tem respostas prontas. Conecte uma chave de API para eu poder ajudar de verdade.' },
    { id: 'imagem', titulo: 'Imagem', imagem: true, quando: (t, x) => x.artista || /^\/?(imagem|desenhe|desenha|ilustre|pinte)\b/.test(t) || /\b(desenhe|desenha|ilustre)\b/.test(t) || /\b(crie|cria|criar|faca|faz|fazer|gere|gera|gerar|quero|monte)\s+(uma?|a|o)\s+(\w+\s+)?(imagem|ilustracao|desenho|foto|figura|papel de parede)\b/.test(t),
      texto: x => (x.comImagem ? 'A demonstração não edita a imagem que você mandou. ' : '') + `Desenhei a cena de ${temaDe(x.texto)[2]}. Quem fez o desenho foi o seu navegador, porque a demonstração tem cinco cenas prontas: campo, mar, cidade, espaço e café. Peça "de manhã", "no fim da tarde" ou "à noite" para mudar a luz.`, fala: 'Desenhei uma cena e coloquei na conversa.' },
    { id: 'anexo', titulo: 'Arquivo enviado', quando: (t, x) => x.anexos.length > 0, texto: sobreAnexos, fala: 'Recebi o arquivo, mas a demonstração não consegue ler o conteúdo dele.' },

    { id: 'preco', titulo: 'Preço de um site', quando: t => /quanto cobrar|(definir|calcular) o preco|preco d[eoa] (um |meu )?site/.test(t), pensar: ['Partir das horas, somar o custo e deixar uma folga para ajuste.', 'Exemplo com 20 horas a R$ 45.'],
      texto: () => 'Um exemplo com 20 horas de trabalho a R$ 45 a hora:\n\n| Parte da conta | Cálculo | Valor |\n|---|---|---:|\n| Horas de trabalho | 20 × R$ 45 | R$ 900 |\n| Folga para ajustes | 15% | R$ 135 |\n| Domínio no primeiro ano | custo | R$ 50 |\n| **Total** | | **R$ 1.085** |\n\nDá para oferecer R$ 1.100 e ainda ter duas saídas:\n\n- Versão menor, por R$ 650: uma tela, com horário, mapa e WhatsApp.\n- Versão completa, por R$ 1.700: cardápio que o dono edita e página de fotos.\n\nPara manutenção, uma hora e meia por mês daria perto de R$ 70. Deixe escrito o que entra nesse valor, por exemplo duas trocas de preço ou de foto.' },
    { id: 'grafico', titulo: 'Gráfico', quando: t => /\bgraficos?\b/.test(t), texto: () => 'Um exemplo com números inventados. Passe o dedo ou o mouse nas barras, troque o tipo no topo ou baixe em imagem e em Excel.\n\n' + cerca('grafico', 'tipo: barras\ntitulo: Vendas por canal\nunidade: R$\nMês; Loja; Site\nJan; 12000; 5400\nFev; 9800; 6100\nMar; 13400; 8800\nAbr; 12800; 10200\nMai; 15100; 12900') },
    { id: 'diagrama', titulo: 'Diagrama', quando: t => /\b(diagrama|fluxograma|mapa mental|passo a passo desenhado)\b/.test(t), texto: (x = {}) => 'Um exemplo. Toque em Ampliar para andar por ele.\n\n' + cerca('diagrama', 'flowchart TD\nA[Abrir o app] --> B{Já tem uma chave?}\nB -->|sim| C[Colar nos ajustes]\nB -->|não| D[Criar uma grátis]\nD --> C\nC --> E([Conversar])') },
    { id: 'slides', titulo: 'Apresentação', quando: t => /\b(slides?|apresentacao|powerpoint)\b/.test(t), texto: () => 'Uma apresentação curta de exemplo. Toque em Apresentar para ver em tela cheia, ou baixe em PowerPoint.\n\n' + cerca('slides', '# Padaria da esquina\nO plano para o próximo ano\n---\n## O que já funciona\n- Pão quente às 6h, todo dia\n- Clientes que voltam toda semana\n- Encomendas no sábado\nNota: contar a história do primeiro cliente\n---\n## O que muda\n### Hoje\n- Pedido só no balcão\n- Fila de manhã\n### Depois\n- Pedido pelo celular\n- Retirada na hora marcada\n---\n## Primeiro passo\n> Testar os pedidos pelo celular durante um mês.') },
    /* --- páginas com prévia --- */
    { id: 'pomodoro', titulo: 'Timer pomodoro', quando: t => /\b(pomodoro|cronometro|timer|temporizador)\b/.test(t), pensar: ['Um timer de foco com 25, 5 e 15 minutos.', 'Contar pelo relógio do computador, porque o navegador atrasa os temporizadores quando a aba fica escondida.', 'O desenho pode ser o próprio tomate: ele esvazia enquanto o tempo passa.'],
      texto: () => 'Este é um timer pomodoro em um arquivo só. O tomate esvazia enquanto o tempo passa, e a cada quatro rodadas de foco ele sugere um descanso maior.\n\n' + cerca('html', PG_POMODORO) + '\n\nOs minutos ficam na linha `MINUTOS`, no começo do script. A contagem do dia é guardada no navegador.' },
    { id: 'formulario', titulo: 'Formulário para o WhatsApp', quando: t => /\bformulario\b/.test(t), pensar: ['Formulário curto que abre o WhatsApp com a mensagem montada.', 'Quando faltar um campo, avisar ao lado dele e levar o cursor até lá.'],
      texto: () => 'O formulário abaixo junta as respostas e abre o WhatsApp com a mensagem pronta. Se faltar um campo, o aviso aparece embaixo dele.\n\n' + cerca('html', PG_FORMULARIO) + '\n\nTroque o número em `WHATSAPP` e os serviços na lista `select`. Para acrescentar um campo obrigatório, copie um `label` inteiro e deixe o `required`.' },
    { id: 'jogo', titulo: 'Jogo do Caramelo', quando: t => /\b(jogo|joguinho|game)\b/.test(t) && (CRIAR.test(t) || /\b(canvas|html|navegador)\b/.test(t)), pensar: ['Um jogo de um botão só funciona no teclado e no toque.', 'Pulo com altura variável: segurar pula mais alto. Isso dá controle sem precisar de outro botão.', 'A caixa de batida deve ser menor que o desenho, para o jogador não perder por um triz.', 'Velocidade sobe aos poucos e para em um limite em que ainda dá para reagir.'],
      texto: () => 'O jogo pronto aqui é o "Corre, Caramelo": um vira-lata correndo pela rua, com cone, caixa e hidrante no caminho. Pule com espaço ou tocando na tela.\n\n' + cerca('html', PG_JOGO) + '\n\nTrês valores para mexer sem quebrar nada:\n\n- `veloc = 270` é a velocidade inicial. Com 200 ele começa bem calmo.\n- `cao.v = 730` é a força do pulo.\n- `extra += 10` é quanto vale cada osso.' },
    { id: 'site', titulo: 'Site do restaurante', quando: t => /\b(site|pagina|landing|website)\b/.test(t) && (CRIAR.test(t) && /\b(crie|cria|criar|faca|faz|fazer|monte|gere|quero|preciso)\s+(d?[aoe]s?\s+|uma?\s+)*(pequeno\s+|novo\s+|proprio\s+)?(site|pagina|landing|website)\b/.test(t) || /restaurante|lancheria|lanchonete|pizzaria|cardapio/.test(t)) || /\bcardapio\b/.test(t), pensar: ['Quem abre o site de um restaurante quer saber o que tem hoje, quanto custa e se está aberto.', 'O cardápio vem logo depois da abertura, com o dia de hoje já marcado.', 'O botão monta a mensagem do WhatsApp com o prato escolhido.', 'Toalha xadrez e um prato feito visto de cima, desenhados em CSS e SVG. Assim não depende de foto.'],
      texto: x => (/restaurante|lancheria|lanchonete|pizzaria|cardapio|comida|marmita/.test(x.t) ? 'Este é o site de um restaurante de almoço, em um arquivo só. Ele marca o prato do dia, avisa se a casa está aberta e monta o pedido no WhatsApp.' : 'A demonstração só tem um site pronto, o de um restaurante, então ele serve de amostra. Com uma IA conectada, a página sai do jeito que você descreveu.') + '\n\n' + cerca('html', PG_RESTAURANTE) + '\n\nO cardápio e o número do WhatsApp ficam no começo do script. Peça "deixa verde" ou "troca o nome para Cantina da Vila" e veja a página mudar.' },

    /* --- trabalho com clientes --- */
    { id: 'avaliacao', titulo: 'Resposta a uma avaliação', quando: t => /avaliacao/.test(t) && /(google|cliente|ruim|negativa|resposta)/.test(t), pensar: ['Quem vai ler a resposta é o próximo cliente, tanto quanto quem reclamou.', 'Reconhecer o problema, contar o que mudou e chamar para conversar fora dali.'],
      texto: () => 'Usei como exemplo uma reclamação de demora na entrega:\n\n' + cerca('texto', 'Oi, Marcos. Você tem razão: seu pedido saiu com 50 minutos de atraso e ninguém avisou. Desde essa semana temos mais uma pessoa na entrega às sextas. Me chama no (00) 0000-0000 que eu quero resolver o seu caso. Ana, da cozinha.') + '\n\nAssinar com o nome de alguém ajuda bastante. Deixe para o telefone qualquer conversa sobre dinheiro de volta, porque tudo que está na avaliação fica público.' },
    { id: 'proposta', titulo: 'Proposta de site', quando: t => /\b(proposta|orcamento)\b/.test(t), pensar: ['Uma página que o dono do comércio entenda sem ajuda.', 'Dizer o que fica de fora evita a maior parte das discussões depois.'],
      texto: () => '# Proposta: site da Ferragem Avenida\n\nUm site de uma página, feito primeiro para o celular, com os setores da loja, horário, mapa e botão de WhatsApp.\n\n| Item | Valor |\n|---|---:|\n| Página com até cinco seções | R$ 900 |\n| Fotos tratadas (até 12) | R$ 150 |\n| Endereço próprio no primeiro ano | R$ 50 |\n| **Total** | **R$ 1.100** |\n\n**Prazo:** 12 dias úteis, contados a partir do dia em que o material chegar.\n\n**Pagamento:** R$ 550 na aprovação e R$ 550 na entrega.\n\n## O que eu preciso de você\n\n- [ ] Logotipo no maior tamanho que tiver\n- [ ] Doze fotos: fachada, balcão e os produtos que mais saem\n- [ ] Horário normal e de feriado\n\n## O que fica de fora\n\nLoja com pagamento no site, textos em outro idioma e cadastro de produtos depois da entrega. Tudo isso dá para combinar à parte.\n\nA proposta inclui duas rodadas de ajuste. Os valores são de exemplo.' },
    { id: 'cronograma', titulo: 'Cronograma do site', quando: t => /cronograma|publicar (um|o|meu) site|colocar (um|o|meu) site no ar/.test(t), pensar: ['Separar o que depende do cliente, porque é aí que o prazo costuma escapar.'], texto: () => LISTA_SITE },
    { id: 'semana', titulo: 'Organização da semana', quando: t => /(organize|organiza|monte|planeje|encaixar).*\bsemana\b/.test(t), pensar: ['Entregas perto da data primeiro. Uma noite livre e uma tarde sem compromisso para imprevisto.'],
      texto: () => 'Uma semana de exemplo, com aula de manhã e duas entregas:\n\n| | Tarde | Noite |\n|---|---|---|\n| Segunda | Site da ferragem: textos e fotos | Revisar a aula (40 min) |\n| Terça | Site da ferragem: celular | Exercícios (1 h) |\n| Quarta | Ajustes do cardápio da pizzaria | Livre |\n| Quinta | Site da ferragem: revisão e envio | Exercícios (1 h) |\n| Sexta | Folga para imprevisto | Projeto pessoal |\n\nSe faltar tempo, corte primeiro o projeto pessoal de sexta e depois passe os ajustes da pizzaria para a semana seguinte, avisando o cliente na terça.' },
    { id: 'clientes', titulo: 'Clientes na cidade', quando: t => /(conseguir|fechar|achar|arrumar).*(clientes|sites)/.test(t), pensar: ['Em cidade pequena a indicação pesa mais do que anúncio.'],
      texto: () => 'Um plano de quatro semanas para uma cidade em que todo mundo se conhece:\n\n1. **Lista.** Anote 20 comércios que você já usa. Marque quem não tem site e quem tem o horário errado no Google.\n2. **Amostra.** Faça uma página de exemplo para três deles, com o nome e a fachada de cada um. Ver a própria loja na tela rende mais conversa do que qualquer apresentação.\n3. **Visita.** Vá no horário parado, mostre no seu celular e pergunte o que os clientes mais perguntam por telefone. Combine de voltar em dois dias com o preço.\n4. **Indicação.** Quem fechou conhece outros donos. Peça um nome e pergunte se pode dizer que foi ele que indicou.\n\nCom uma página de amostra por noite, a primeira semana já termina com material para mostrar.' },
    { id: 'whatsapp', titulo: 'Mensagem no WhatsApp', quando: t => /whats|zap\b|mensagem (para|pro|pra)|cobr(ar|anca)|cliente/.test(t), pensar: ['Mensagem curta, com o assunto na primeira linha.', 'No fim, uma pergunta que a pessoa consiga responder em cinco segundos.'],
      texto: x => /cobr|atras|pagamento|pix|venceu/.test(x.t)
        ? 'Primeira cobrança:\n\n' + cerca('texto', 'Oi, Carla! Passando para lembrar do pagamento do site, que venceu no dia 10.\nO valor é R$ 550 e a chave Pix é o meu e-mail: nome@example.com.\nSe já pagou, me manda o comprovante que eu dou baixa aqui.') + '\n\nSegunda, se não vier resposta em quatro dias:\n\n' + cerca('texto', 'Oi, Carla. O pagamento do site (R$ 550) ainda não caiu aqui.\nConsegue acertar até sexta? Se ficou apertado, dá para dividir em duas vezes.\nPix: nome@example.com') + '\n\nA segunda oferece uma saída e uma data. Isso costuma destravar a conversa sem ninguém precisar se explicar.'
        : cerca('texto', 'Oi, seu Jorge! Aqui é o André, moro perto da praça e faço sites.\nVi que muita gente pergunta no Facebook se a ferragem abre sábado à tarde.\nCom uma página simples no Google, essa resposta já aparece na busca, junto com o mapa e o botão para te chamar.\nPosso passar aí amanhã e te mostrar uma no celular?') + '\n\nTroque os nomes e a segunda linha. Ela precisa ser algo que você reparou de verdade naquele negócio, senão a mensagem parece enviada para a lista inteira.', fala: 'Uma ideia curta: oi, seu Jorge, faço sites e vi que muita gente pergunta se a loja abre sábado. Posso passar aí amanhã e mostrar uma página no celular?' },

    /* --- estudo --- */
    { id: 'formula', titulo: 'Função do segundo grau', quando: t => !/juros/.test(t) && (/formula|equacao|bhaskara|segundo grau|parabola|\bfuncao d/.test(t) || (/matematica/.test(t) && !/plano|roteiro|prova|estudar/.test(t))), pensar: ['Usar uma pizzaria: preço maior, menos pizzas vendidas.', 'Lucro = (preço menos custo) vezes quantidade. A quantidade é 120 menos 2 vezes o preço e o custo é 20.', 'L(x) = (x - 20)(120 - 2x) = -2x² + 160x - 2400. Raízes em 20 e 60, vértice em 40.', 'Conferindo: (40 - 20) vezes (120 - 80) = 20 vezes 40 = 800.'],
      texto: () => String.raw`# Qual preço dá mais lucro na pizzaria

Uma pizzaria gasta 20 reais para fazer cada pizza. Vendendo a $x$ reais, ela sabe que saem $q = 120 - 2x$ pizzas por semana: quanto mais cara, menos vende.

O lucro é o que sobra em cada pizza, vezes a quantidade:

$$L(x) = (x - 20)(120 - 2x) = -2x^2 + 160x - 2400$$

O número na frente do $x^2$ é negativo, então a curva sobe, chega ao topo e desce.

## Onde o lucro é zero

$$x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a} = \frac{-160 \pm \sqrt{25600 - 19200}}{-4} = \frac{-160 \pm 80}{-4}$$

Isso dá $x = 20$ e $x = 60$. A 20 reais ela vende sem ganhar nada. A 60 ninguém compra.

## Onde o lucro é maior

O topo fica no meio das duas raízes:

$$x_v = -\frac{b}{2a} = \frac{160}{4} = 40 \qquad L(40) = 800$$

| Preço | Pizzas | Lucro |
|---:|---:|---:|
| 30 | 60 | 600 |
| 40 | 40 | 800 |
| 50 | 20 | 600 |

A 40 reais sai menos pizza do que a 30, e mesmo assim sobram 200 reais a mais por semana.

Agora uma para você: se o custo de cada pizza subir para 30, qual passa a ser o melhor preço?`, fala: 'Na função do segundo grau, o ponto mais alto fica bem no meio das duas raízes. Se o lucro zera em vinte e em sessenta reais, o melhor preço é quarenta.' },
    { id: 'estudo', titulo: 'Plano de estudo', quando: t => /plano de estudo|roteiro de estudo|\bestud(ar|o|os)\b|tenho prova|\benem\b|vestibular/.test(t), pensar: ['Uma hora por dia, quatro semanas.', 'Exercício logo no começo mostra o que falta aprender. A revisão volta ao erro alguns dias depois.', 'Sábado para simulado e domingo livre.'],
      texto: x => { const m = materia(x); return `# Plano de estudo${m ? ': ' + m : ''}\n\nQuatro semanas, uma hora por dia, domingo livre.\n\n| Semana | Foco | No fim da semana você consegue |\n|---|---|---|\n| 1 | Base do assunto | Explicar os conceitos com as suas palavras |\n| 2 | Exercícios fáceis e médios | Acertar 7 em cada 10 |\n| 3 | Questões de prova | Resolver no tempo da prova |\n| 4 | Revisão do que você errou | Fazer um simulado inteiro sem travar |\n\n## Como usar cada hora\n\n1. Dez minutos refazendo, sem olhar, o que você errou ontem.\n2. Vinte e cinco minutos de assunto novo, anotando só o que não sabia.\n3. Vinte minutos de exercício.\n4. Cinco minutos escrevendo o que ficou confuso. É por aí que começa o dia seguinte.\n\n## Primeira semana\n\n- [ ] Fazer dez questões antes de estudar, só para medir\n- [ ] Listar os assuntos que caíram e você não reconheceu\n- [ ] Ler e resumir dois deles em meia página\n- [ ] Refazer as dez questões no sábado e comparar\n\nSe perder um dia, siga do ponto em que parou. Dobrar a carga no dia seguinte costuma derrubar a semana toda.`; }, fala: 'Comece com uma hora por dia. Dez minutos revendo o erro de ontem, vinte e cinco de assunto novo e o resto de exercício. Deixe o domingo livre.' },
    { id: 'juros', titulo: 'Juros compostos', quando: t => /juros/.test(t), pensar: ['Juro sobre juro: multiplicar por (1 + i) a cada mês.', '1.000 a 1% ao mês: 1.126,83 em 12 meses e 1.430,77 em 36.'],
      texto: () => String.raw`Nos juros compostos, cada mês rende em cima do que já rendeu:

$$M = C\,(1 + i)^n$$

$C$ é o valor inicial, $i$ é a taxa do mês e $n$ é o número de meses. Com 1.000 reais a 1% ao mês:

| Meses | Total |
|---:|---:|
| 12 | 1.126,83 |
| 24 | 1.269,73 |
| 36 | 1.430,77 |

Com juros simples, seriam 1.360 reais no fim dos 36 meses. Os 70,77 de diferença são os juros sobre os juros.` },
    { id: 'javascript', titulo: 'JavaScript para quem não programa', quando: t => /javascript|\bjs\b|linha por linha|aprender a programar|explique? (o |um |este |esse )?codigo/.test(t), pensar: ['Quem já sabe HTML e CSS conhece as peças da página. Falta mostrar que o JavaScript reage a um acontecimento.', 'Exemplo que a pessoa já viu mil vezes: o menu do celular.'],
      texto: () => 'O HTML diz o que existe na página e o CSS diz como aquilo aparece. O JavaScript cuida do que acontece depois, como um menu que abre quando alguém toca no botão.\n\n' + cerca('js', "const botao = document.querySelector('#abrir');\nconst menu = document.querySelector('#menu');\n\nbotao.addEventListener('click', function () {\n  menu.classList.toggle('aberto');\n});") + '\n\nLinha por linha:\n\n1. `document.querySelector(\'#abrir\')` procura na página a peça com `id="abrir"`, usando o mesmo seletor do CSS. O `const botao` dá um apelido para ela.\n2. A segunda linha faz o mesmo com o menu.\n3. `addEventListener(\'click\', ...)` deixa um recado no botão: "quando clicarem em você, faça isto". O que está entre as chaves espera o clique.\n4. `classList.toggle(\'aberto\')` põe a classe `aberto` no menu. Se ela já estiver lá, tira.\n\nQuem mostra o menu continua sendo o CSS:\n\n' + cerca('css', '#menu { display: none; }\n#menu.aberto { display: block; }') + '\n\nPara treinar, troque `click` por `mouseenter` e veja o que muda. Depois tente fazer um segundo botão que só fecha o menu, usando `classList.remove`.', fala: 'Pense no JavaScript como um recado deixado num botão: quando alguém clicar, faça isto. O HTML põe o botão na página, o CSS cuida da aparência e o JavaScript cuida da reação.' },

    /* --- formatos --- */
    { id: 'formatos', titulo: 'Tudo que cabe em uma resposta', quando: t => /markdown|formatac|formatos/.test(t) || /mostr\w* (tudo|o que)/.test(t), texto: () => TUDO },
    { id: 'conto', titulo: 'A padaria sem luz', quando: t => /\b(historia|conto|cronica)\b/.test(t), pensar: ['Um lugar pequeno e um acontecimento comum.', 'Terminar em um gesto, sem explicar.'], texto: () => CRONICA, fala: 'Faltou luz na padaria às cinco e vinte da manhã. O seu Arlindo sovou a massa na mão, anotou as vendas num caderno velho e, quando a luz voltou, deixou o caderno por perto.' },
    { id: 'longo', titulo: 'Site para negócio pequeno', quando: t => /texto (longo|grande|completo)|\b(artigo|redacao|guia|post)\b/.test(t), pensar: ['Um guia curto para quem faz site de comércio local.', 'Partir das perguntas que o cliente do lugar faz por telefone.', 'Trocar conselho geral por exemplo que dê para copiar.'], texto: () => GUIA },
    { id: 'tabela', titulo: 'Três jeitos de publicar um site', quando: t => /\btabela\b|\bcompar(e|ar|a|acao|ativo)\b|diferenca entre/.test(t), pensar: ['Três opções e quatro critérios que mudam a escolha.'],
      texto: () => 'Três jeitos de deixar um site no ar, para o caso de um comércio pequeno:\n\n| | Arquivo HTML em hospedagem grátis | WordPress | Construtor pronto |\n|---|---|---|---|\n| Custo mensal | Zero, fora o domínio | Hospedagem paga | Assinatura |\n| Quem atualiza | Quem sabe HTML | O dono, com um painel | O dono, arrastando blocos |\n| Manutenção | Quase nenhuma | Atualizar tema e plugins | Fica com a empresa |\n| Trocar de lugar | Fácil, é só copiar o arquivo | Dá trabalho | Costuma exigir refazer |\n| Combina com | Página de contato e cardápio | Notícias e muitas páginas | Quem quer mexer sozinho |\n\nPara um restaurante ou uma oficina, o arquivo HTML resolve. Se o dono pretende publicar algo toda semana, vá de WordPress.' },
    { id: 'lista', titulo: 'Lista para publicar um site', quando: t => /\b(lista|checklist|tarefas|afazeres|passo a passo)\b/.test(t), texto: () => LISTA_SITE },
    { id: 'ligacao', titulo: 'Treino de ligação', quando: t => /treinar.*(ligacao|venda)|objec/.test(t), texto: () => '"Alô? Site? Rapaz, aqui todo mundo já conhece o mercado. Meu pai abriu isso em 1987 e nunca precisou de internet."\n\nEsta é só a primeira fala, para você sentir o clima. O resto do treino precisa de uma IA conectada, que escute a sua resposta.', fala: 'Alô? Site? Rapaz, aqui todo mundo já conhece o mercado. Meu pai abriu isso em oitenta e sete e nunca precisou de internet.' },

    /* --- conversa --- */
    { id: 'conta', titulo: 'Conta', quando: t => calcular(t) != null, texto: x => { const c = calcular(x.t); return `${c.conta} = **${c.valor}**\n\nEssa conta o próprio navegador fez.`; }, falar: x => 'Dá ' + calcular(x.t).valor + '.' },
    { id: 'hora', titulo: 'Data e hora', quando: t => /\b(que horas|horas sao|que dia (e|sera)|data de hoje|dia da semana)\b/.test(t), texto: () => agora(), falar: () => agora() },
    { id: 'busca', titulo: 'Pesquisa na web', busca: true, quando: (t, x) => x.busca || /\b(pesquis\w+|busque|busca na web|procure na internet|noticias?|fontes)\b/.test(t), pensar: ['O pedido precisa de informação da web.', 'Abrir algumas páginas, comparar o que dizem e citar cada uma.'],
      texto: x => { const f = fontesDe(); return `Esta pesquisa é um exemplo: nenhuma página foi aberta, e os endereços abaixo são fictícios. Com uma IA conectada e a busca ligada, a resposta chega assim, com um link ao lado de cada informação.\n\nA primeira fonte traria o resumo do assunto [1](${f[0].url}). A segunda daria os números e a data em que foram medidos [2](${f[1].url}). Se a terceira discordasse, a resposta mostraria as duas versões [3](${f[2].url}).\n\nToque em um número para ver de onde veio cada parte.`; }, fala: 'A busca aqui é só um exemplo, porque a demonstração não abre páginas da internet. Com uma chave conectada, eu pesquisaria e diria de onde veio cada informação.' },
    { id: 'conectar', titulo: 'Conectar uma chave', quando: t => /\b(chave|api|conectar|provedor|gratis|gratuita?|de graca|pagar|custa)\b/.test(t), texto: () => 'Para falar com uma IA de verdade:\n\n1. Crie uma conta no site de um provedor. O Google Gemini e o OpenRouter têm uso gratuito com limite por dia.\n2. Gere uma chave de API por lá. Ela é um código comprido, parecido com uma senha.\n3. Aqui no app, ' + COMO_LIGAR + '.\n\nA chave fica guardada neste navegador e vai direto para o provedor que você escolheu. Se quiser se proteger de gasto alto, defina um limite mensal na conta do provedor.', fala: 'Crie uma conta no Google Gemini ou no OpenRouter, que têm uso gratuito, gere uma chave e cole nos ajustes do app.' },
    { id: 'quem', titulo: 'O que é a demonstração', quando: t => /quem e voce|o que (voce )?(faz|sabe|consegue)|como (isso |voce )?funciona|\bajuda\b|voce e (uma )?(ia|real|robo|o chat)/.test(t), texto: () => APRESENTA, fala: 'Isto é a demonstração do Murmelyn. As respostas já estavam escritas, e nenhuma inteligência artificial está ouvindo. Com uma chave de API, a conversa passa a ser de verdade.' },
    { id: 'obrigado', titulo: 'Agradecimento', quando: t => /^(muito )?(obrigad\w*|valeu|brigad\w*|show|legal|massa|perfeito|otimo|gostei)\b/.test(t) && t.length < 60, texto: () => variar(['Por nada. Se quiser ver outra coisa, peça um jogo, uma tabela ou o texto de uma mensagem.', 'Disponha. Quando quiser, conecte uma chave e faça uma pergunta sua.']), fala: 'Por nada. Quando quiser conversar com uma IA de verdade, é só conectar uma chave.' },
    { id: 'oi', titulo: 'Primeira conversa', quando: t => /^(oi+|ola|opa|e ai|eae|bom dia|boa tarde|boa noite|hey|hello|alo|tudo bem|teste|testando)\b/.test(t) && t.length < 60, texto: x => `${/^bom dia/.test(x.t) ? 'Bom dia' : /^boa tarde/.test(x.t) ? 'Boa tarde' : /^boa noite/.test(x.t) ? 'Boa noite' : 'Oi'}${x.nome ? ', ' + x.nome : ''}! ${APRESENTA}`, fala: 'Oi! Estou ouvindo você, mas aqui é só a demonstração, com respostas prontas. Pergunte as horas ou peça uma conta para testar.' }
  ];

  const APRESENTA = 'Aqui é a demonstração: as respostas já estavam escritas e nenhuma IA leu a sua mensagem.\n\nEstes pedidos mostram bem o que o app faz:\n\n- "Crie o site de um restaurante", que abre na prévia\n- "Faça um jogo em HTML", para jogar ali mesmo\n- "Desenhe um barco no mar à noite"\n- "Monte um plano de estudo para história"\n- "/erro limite", para ver um aviso de erro\n\nPara conversar de verdade, ' + COMO_LIGAR + '.';

  const LISTA_SITE = '# Do primeiro contato ao site no ar\n\n## Com o cliente\n\n- [x] Conversar sobre o que os clientes dele mais perguntam\n- [ ] Receber logotipo, fotos e horário\n- [ ] Confirmar por escrito o telefone e o endereço\n\n## Fazendo o site\n\n- [ ] Montar a página para celular\n  - [ ] Horário e botão de WhatsApp na primeira tela\n  - [ ] Telefone que abre a chamada com um toque\n- [ ] Adaptar para o computador\n- [ ] Reduzir as fotos para menos de 200 KB cada\n\n## Antes de entregar\n\n- [ ] Testar em um celular antigo, na internet móvel\n- [ ] Clicar em todos os links\n- [ ] Escrever título e descrição para o Google\n- [ ] Mostrar ao cliente e anotar os ajustes\n\n## Depois de publicar\n\n- [ ] Apontar o domínio e conferir o cadeado do endereço\n- [ ] Corrigir horário e site no perfil do Google\n- [ ] Combinar quem atualiza preço e feriado\n\nOs itens do cliente são os que mais atrasam. Peça tudo no primeiro dia, em uma mensagem só.';

  const TUDO = String.raw`# Tudo que cabe em uma resposta

Um parágrafo pode ter **negrito**, *itálico*, ~~riscado~~, ${'`código no meio da frase`'} e [link](https://example.com).

## Listas

- Item simples
- Item com outros dentro
  - Este fica recuado
  - E este também

1. Primeiro
2. Segundo

- [x] Tarefa feita
- [ ] Tarefa aberta

## Citação

> Texto citado, como um trecho de e-mail ou de livro.

## Tabela

| Produto | Quantidade | Preço |
|---|---:|---:|
| Pão francês | 10 | 8,50 |
| Café | 2 | 11,00 |

## Fórmula

$$A = \pi r^2$$

## Código

${cerca('css', '.botao {\n  padding: 12px 20px;\n  border-radius: 8px;\n}')}

${cerca('python', 'precos = [8.5, 11.0]\nprint(sum(precos))')}

---

Depois da linha, a conversa segue normal.`;

  const GERAIS = [
    'Isto é a demonstração, com respostas prontas, então não tenho o que dizer sobre esse assunto. Para receber uma resposta de verdade, ' + COMO_LIGAR + '.',
    'Nenhuma IA leu a sua pergunta: aqui só existem respostas prontas. Com uma chave de API, você faz a mesma pergunta e ela é respondida. O Google Gemini e o OpenRouter têm uso gratuito.',
    'A demonstração não sabe responder a isso. Se quiser ver o app trabalhando, peça um site de restaurante, um jogo ou uma tabela; para o resto, ' + COMO_LIGAR + '.',
    'Essa resposta depende de uma IA de verdade, e ainda não há uma conectada. ' + maiuscula(COMO_LIGAR) + '.'
  ];
  const GERAIS_FALA = [
    'Eu ouvi você, mas aqui é só a demonstração e não sei responder a isso. Conecte uma chave de API nos ajustes para conversar de verdade.',
    'Essa eu não sei. A demonstração só tem falas prontas. Com uma chave conectada, a conversa fica livre.',
    'Ainda não há uma IA conectada para responder. Enquanto isso, posso dizer as horas ou fazer uma conta.'
  ];

  /* ---------- respostas que dependem do que a pessoa mandou ---------- */
  function agora() { const d = new Date(); return 'Hoje é ' + d.toLocaleDateString(CA.idioma.local, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ', e agora são ' + d.toLocaleTimeString(CA.idioma.local, { hour: '2-digit', minute: '2-digit' }) + '.'; }

  /* Conta simples lida do texto: "quanto é 12 vezes 8", "15% de 200", "(3+4)*2". Sem eval. */
  function calcular(t) {
    let s = ' ' + String(t || '').replace(/[?!=]/g, ' ').replace(/\b(quanto (e|da|sao)|calcul[ea]r?|resultado de|me diz|a conta)\b/g, ' ').replace(/(\d)\.(?=\d{3}(\D|$))/g, '$1').replace(/(\d),(\d)/g, '$1.$2')
      .replace(/(\d+(?:\.\d+)?)\s*(?:%|por cento)\s+de\s+/g, '$1/100*').replace(/\b(vezes|multiplicado por)\b/g, '*').replace(/\b(dividido por|sobre)\b/g, '/').replace(/\bmais\b/g, '+').replace(/\bmenos\b/g, '-').replace(/(\d)\s*[x×]\s*(\d)/g, '$1*$2').replace(/÷/g, '/');
    s = s.replace(/\s+/g, ''); if (s.length > 80 || !/^[\d.+\-*/()]+$/.test(s) || !/\d[+\-*/]+\(?-?\d/.test(s) || /\d+\/\d+\/\d+|^\d+-\d+$/.test(s) && !/quanto|menos/.test(t)) return null;
    let i = 0; const num = () => { if (s[i] === '-') { i++; return -num(); } if (s[i] === '(') { i++; const v = soma(); if (s[i++] !== ')') throw 0; return v; } const m = /^\d+(\.\d+)?/.exec(s.slice(i)); if (!m) throw 0; i += m[0].length; return +m[0]; };
    const prod = () => { let v = num(); while (s[i] === '*' || s[i] === '/') { const o = s[i++], b = num(); v = o === '*' ? v * b : v / b; } return v; };
    const soma = () => { let v = prod(); while (s[i] === '+' || s[i] === '-') { const o = s[i++], b = prod(); v = o === '+' ? v + b : v - b; } return v; };
    try { const v = soma(); if (i < s.length || !isFinite(v) || /^\d+-\d+-\d+$/.test(s)) return null; return { valor: v.toLocaleString(CA.idioma.local, { maximumFractionDigits: 6 }), conta: s.replace(/\/100\*/g, '% de ').replace(/\*/g, ' × ').replace(/\//g, ' ÷ ').replace(/([\d)])([+-])/g, '$1 $2 ').replace(/\./g, ',') }; } catch (e) { return null; }
  }

  function ajustar(ctx) {
    let pg = PAGINA.exec(ctx.anterior)[1]; const fez = [];
    const cor = RE_COR.exec(ctx.t);
    if (cor) { pg = pg.replace(/--cor:\s*#[0-9a-f]{3,8}/i, '--cor: ' + CORES[cor[1]]); fez.push('a cor principal agora é ' + cor[1]); }
    const velho = /<meta name="application-name" content="([^"]+)"/.exec(pg), novo = /\bnome\b.*?\b(?:para|pra|por|é|de|:)\s+["“']?([^"”'\n]+?)["”']?\s*(?:[.!]|,|\be (?:deix|troc|mud|coloc|p[oõ]e|bot)[\s\S]*)?\s*$/i.exec(ctx.texto);
    if (velho && novo) { const n = limpo(novo[1], 40).replace(/&/g, 'e').replace(/["']/g, ''); if (n) { pg = pg.split(velho[1]).join(n); fez.push('o nome passou a ser ' + n); } }
    if (!fez.length) return 'Aqui a demonstração só consegue trocar a cor principal e o nome da página. Tente "deixa azul" ou "troca o nome para Cantina da Vila".';
    return `Pronto: ${fez.join(' e ')}. O resto da página ficou igual.\n\n` + cerca('html', pg);
  }

  function sobreAnexos(ctx) {
    const linhas = ctx.anexos.map(p => {
      const nome = '**' + (limpo(p.nome, 50) || (p.tipo === 'imagem' ? 'Imagem' : p.tipo === 'audio' ? 'Áudio' : 'Arquivo')) + '**';
      if (p.tipo === 'imagem') return `- ${nome}: imagem${p.largura ? ` de ${p.largura} por ${p.altura} pixels` : ''}`;
      if (p.texto) { const w = p.texto.trim().split(/\s+/).filter(Boolean).length; return `- ${nome}: ${U.num(w)} ${w === 1 ? 'palavra' : 'palavras'} em ${U.num(p.texto.split('\n').length)} ${p.texto.includes('\n') ? 'linhas' : 'linha'}`; }
      return `- ${nome}${p.tamanho ? ': ' + U.tamanho(p.tamanho) : ''}`;
    });
    return `Chegou aqui:\n\n${linhas.join('\n')}\n\nA demonstração vê o tamanho e o tipo, mas não entende o conteúdo. Para uma IA ler ${ctx.anexos.length > 1 ? 'esses arquivos' : 'esse arquivo'}, ${COMO_LIGAR}. Depois mande refazer esta resposta com o modelo novo.`;
  }

  function fontesDe() {
    return [
      { titulo: 'Fonte de exemplo: jornal', url: 'https://example.com/noticia', trecho: 'Trecho de exemplo. Aqui apareceria a frase da página que sustenta a resposta.' },
      { titulo: 'Fonte de exemplo: órgão público', url: 'https://example.org/dados', trecho: 'Trecho de exemplo com números e a data da medição.' },
      { titulo: 'Fonte de exemplo: blog técnico', url: 'https://example.net/artigo', trecho: 'Trecho de exemplo com uma opinião diferente.' }
    ];
  }

  /* ---------- entender o pedido ---------- */
  const textoDe = m => (m && m.partes || []).filter(p => p.tipo === 'texto' || (p.tipo === 'audio' && p.texto)).map(p => p.texto).join('\n').replace(/^\[Mensagem enviada em [^\]\n]*\]\s*/, '').trim(); // o motor marca a hora de mensagens espaçadas
  function contexto(ped) {
    const ms = ped.mensagens || [], params = ped.params || {};
    const iu = ms.map(m => m.papel).lastIndexOf('user'), ult = ms[iu] || { partes: [] };
    const antes = [...ms.slice(0, iu < 0 ? 0 : iu)].reverse().find(m => m.papel === 'assistant');
    const fim = ms[ms.length - 1], ultimoPapel = fim ? fim.papel : 'user';
    const texto = textoDe(ult), anexos = (ult.partes || []).filter(p => ['imagem', 'arquivo'].includes(p.tipo) || (p.tipo === 'audio' && !p.texto));
    return {
      texto, t: U.semAcento(texto).trim(), params, anexos, comImagem: anexos.some(p => p.tipo === 'imagem'), ultimoPapel,
      anterior: textoDe(ultimoPapel === 'assistant' ? fim : antes), nome: limpo(CA.prefs && CA.prefs.get('nome'), 30),
      artista: idModelo(ped.modelo) === 'demo-artista', busca: !!params.busca
    };
  }
  const idModelo = m => typeof m === 'object' && m ? m.id : String(m || 'demo-rapido');
  /* fora do português, as respostas prontas vêm de demo-mundo.js */
  const MUNDO = () => CA.demoMundo;
  const escolher = ctx => (MUNDO()?.RESPOSTAS || RESPOSTAS).find(r => r.quando(ctx.t, ctx)) || null, gerais = () => MUNDO()?.GERAIS || GERAIS;

  /* ---------- ritmo ---------- */
  function dormir(ms, sinal) {
    if (sinal && sinal.aborted) return Promise.reject(cancelado());
    const r = demo.ritmo; ms = r === Infinity ? 0 : ms / (r || 1);
    return new Promise((ok, no) => {
      const para = () => { clearTimeout(t); no(cancelado()); };
      const t = setTimeout(() => { if (sinal) sinal.removeEventListener('abort', para); ok(); }, ms);
      if (sinal) sinal.addEventListener('abort', para, { once: true });
    });
  }
  const relogio = () => (window.performance && performance.now ? performance.now() : Date.now());

  /* Entrega o texto aos poucos pelo tempo decorrido (e não por número de voltas), para não travar
     quando o navegador atrasa os temporizadores de uma aba escondida. Código sai mais rápido que prosa. */
  async function fluir(texto, porSegundo, sinal, emitir) {
    if (demo.ritmo === Infinity) {
      for (const p of texto.match(/[\s\S]{1,400}(?![\uDC00-\uDFFF])/g) || []) { if (sinal && sinal.aborted) throw cancelado(); emitir(p); await null; }
      return;
    }
    let i = 0, antes = relogio(), credito = 0;
    while (i < texto.length) {
      await dormir(28, sinal);
      const agora = relogio(), codigo = (texto.slice(0, i).match(/^```/gm) || []).length % 2 === 1; // cerca ímpar: dentro do bloco
      credito += (agora - antes) / 1000 * porSegundo * (codigo ? 5 : 1) * (demo.ritmo || 1); antes = agora;
      let n = Math.floor(credito); if (n < 1) continue;
      let j = Math.min(texto.length, i + n); while (j < texto.length && !/\s/.test(texto[j - 1])) j++;
      credito = Math.max(-60, credito - (j - i)); emitir(texto.slice(i, j)); i = j;
    }
  }

  const fichas = s => Math.ceil(String(s || '').length / 3.6);
  function contar(ped, texto, pensamento) {
    const entrada = (ped.mensagens || []).reduce((n, m) => n + 4 + (m.partes || []).reduce((k, p) => k + fichas(p.texto) + (p.tipo === 'imagem' ? 260 : 0), 0), fichas(ped.sistema));
    const raciocinio = fichas(pensamento);
    return { entrada, cache: 0, saida: fichas(texto) + raciocinio, raciocinio, custo: 0 };
  }

  const NADA = /^(nenhum|none|off|desligado|nao|false|minimal|minimo|0)$/;
  function pensar(resp, ctx, modelo) {
    if (modelo !== 'demo-pensador' || ctx.params.voz) return '';
    const nivel = U.semAcento(ctx.params.raciocinio === false ? 'off' : ctx.params.raciocinio || 'auto'); if (NADA.test(nivel)) return '';
    const passos = [T`Procurar nas respostas prontas algo que combine com "${limpo(ctx.texto, 48)}".`];
    if (resp) passos.push(...(resp.pensar || [T`Achei uma que serve: ${resp.titulo.toLowerCase()}.`])); else passos.push(T('Não há resposta pronta para esse assunto. O certo é dizer isso e mostrar como conectar uma IA.'));
    const q = /^(low|baixo|leve|pouco)/.test(nivel) ? 2 : /^(high|alto|max|xhigh|muito)/.test(nivel) ? 99 : 3;
    const saiu = passos.slice(0, q); if (q === 99) saiu.push(T('Reler o pedido antes de responder e tirar o que não ajuda.'));
    return saiu.join('\n\n');
  }

  /* ---------- tarefas internas do app (formatos no topo do arquivo) ---------- */
  const ROTULO = /(?:^|\n|[.!?]\s)\s*(?:\**)(?:pessoa|usu[aá]rio|user|voc[eê]|mensagem|pergunta|pedido|objetivo|tarefa)(?:\**)\s*:\s*(?:\**)\s*([\s\S]+?)(?=\n\s*(?:\**)(?:assistente|assistant|ia|resposta|pap[eé]l|contexto|equipe|usu[aá]rio|pessoa|instru[cç][oõ]es)(?:\**)\s*:|\n\n|$)/i;
  function pedidoOriginal(ped) {
    const users = (ped.mensagens || []).filter(m => m.papel === 'user').map(textoDe).filter(Boolean), tudo = users.join('\n\n');
    const m = ROTULO.exec(tudo); if (m) return m[1].trim();
    if (users.length > 1) return users[0];
    const semOrdem = tudo.split(/\n+/).filter(l => l.trim() && !/^(crie|gere|escreva|responda|devolva|d[eê]|resuma|extraia|sugira|divida|avalie|compare|junte|traduza)\b.*(t[ií]tulo|json|resumo|plano|respostas|sugest|mem[oó]ria|frase|idioma|:$)/i.test(l.trim()));
    return (semOrdem[0] || tudo).trim();
  }
  const ctxDe = texto => ({ texto, t: U.semAcento(texto).trim(), params: {}, anexos: [], anterior: '', ultimoPapel: 'user', nome: '', artista: false, busca: false });

  const SEGUINTES = {
    site: ['Deixa verde', 'Troca o nome para Cantina da Vila', 'Faça um formulário para o WhatsApp'],
    jogo: ['Deixa a cor principal azul', 'Troca o nome para Corre, Pipoca', 'Faça um timer pomodoro'],
    pomodoro: ['Deixa o tomate roxo', 'Monte um plano de estudo', 'Faça um jogo em HTML'],
    ajuste: ['Deixa azul', 'Deixa verde', 'Faça uma lista para publicar o site'],
    imagem: ['Desenhe um barco no mar à noite', 'Desenhe um sítio no fim da tarde', 'Desenhe um foguete no espaço'],
    estudo: ['Explique a função do segundo grau', 'Como funcionam os juros compostos?', 'Faça um timer pomodoro'],
    formula: ['Como funcionam os juros compostos?', 'Quanto é 15% de 200?', 'Monte um plano de estudo para matemática'],
    whatsapp: ['Monte a proposta do site', 'Quanto cobrar por um site?', 'Responda a uma avaliação ruim no Google'],
    javascript: ['Faça um formulário para o WhatsApp', 'Faça um jogo em HTML', 'Monte um plano de estudo para JavaScript'],
    proposta: ['Quanto cobrar por um site?', 'Monte o cronograma do site', 'Escreva a mensagem para o cliente']
  };
  const ORDEM_TITULO = /\b(por favor|para mim|voc[eê] pode|pode me|quero que|gostaria de|preciso de|preciso|quero|me d[aáeê])(?=\s|$)/gi;

  const TAREFAS = {
    titulo(ped) {
      const o = pedidoOriginal(ped), r = escolher(ctxDe(o)); if (r && !['conta', 'busca', 'precisaLer'].includes(r.id)) return r.titulo;
      const p = limpo(o.replace(ORDEM_TITULO, ''), 200).replace(/[?!.,;:"“”]+/g, ' ').split(/\s+/).filter(Boolean).slice(0, 6);
      while (p.length > 2 && /^(de|da|do|das|dos|e|o|a|os|as|um|uma|para|com|em|no|na|que|por|minha|meu|sua|seu|ao|qual)$/i.test(p[p.length - 1])) p.pop();
      return maiuscula(p.join(' ')) || 'Conversa nova';
    },
    plano(ped) {
      const o = limpo(pedidoOriginal(ped), 160), t = U.semAcento(o);
      const passos = /site|pagina|landing|app\b|loja/.test(t)
        ? [['Pesquisa', 'Levantar o que o público deste pedido precisa encontrar primeiro: ' + o], ['Redação', 'Escrever os títulos, os textos e a chamada de cada seção'], ['Design', 'Definir cores, letras e a ordem das seções no celular e no computador'], ['Código', 'Montar o HTML com os textos e o design combinados']]
        : /estud|prova|aprend|enem/.test(t)
          ? [['Professor', 'Listar os assuntos de que o pedido depende, do mais básico ao mais difícil: ' + o], ['Organização', 'Distribuir os assuntos em semanas, com tempo para revisar'], ['Exercícios', 'Criar três questões por assunto, com gabarito']]
          : [['Pesquisa', 'Separar os fatos necessários para responder: ' + o], ['Redação', 'Escrever a primeira versão da resposta'], ['Revisão', 'Procurar erro, repetição e trecho confuso']];
      return JSON.stringify({ passos: passos.map(([papel, tarefa]) => ({ papel, tarefa })) });
    },
    especialista(ped) {
      const tudo = U.semAcento((ped.sistema || '') + '\n' + (ped.mensagens || []).map(textoDe).join('\n'));
      const papel = (/papel\s*:\s*\**\s*([^\n]+)/.exec(tudo) || [, tudo.slice(0, 400)])[1];
      if (/pesquis/.test(papel)) return 'Três pontos que a resposta precisa cobrir:\n\n- Quem vai ler e em que situação (quase sempre no celular, com pressa).\n- A informação que a pessoa procura primeiro. No caso de um comércio: horário, preço e endereço.\n- O que pode estar desatualizado e precisa ser confirmado antes de publicar.\n\nTexto de exemplo da demonstração.';
      if (/reda[cç]|escri|texto|copy/.test(papel)) return '**Abertura:** Almoço caseiro, feito na hora e servido até a panela esvaziar.\n\n**Botão:** Ver o cardápio da semana\n\n**Fechamento:** Pedidos até as 13h pelo WhatsApp.\n\nTexto de exemplo da demonstração.';
      if (/design|visual|cor/.test(papel)) return '- Uma cor forte, usada na abertura e no dia escolhido.\n- Título grande e estreito, no jeito de placa de rua. Corpo em 17 px.\n- No celular, a imagem vem primeiro e o botão ocupa a largura toda.\n\nTexto de exemplo da demonstração.';
      if (/codigo|program|desenvolv|html/.test(papel)) return 'Estrutura da página:\n\n' + cerca('html', '<main>\n  <header>Nome, horário e botão</header>\n  <section id="cardapio">Pratos da semana</section>\n  <section id="local">Mapa e entrega</section>\n</main>') + '\n\nTexto de exemplo da demonstração.';
      if (/revis|critic|qualidade/.test(papel)) return '- O horário aparece em dois lugares. Deixar só um evita que fiquem diferentes.\n- Falta dizer se a entrega tem taxa.\n- A segunda frase da abertura pode sair.\n\nTexto de exemplo da demonstração.';
      return 'A parte deste especialista ficou pronta, com o assunto dividido em três blocos: o que a pessoa precisa saber, o que fazer primeiro e o que conferir no fim.\n\nTexto de exemplo da demonstração.';
    },
    juntar(ped) {
      const o = pedidoOriginal(ped), x = ctxDe(o), r = escolher(x);
      if (r && !r.imagem && !['erro', 'continuar', 'ajuste', 'anexo'].includes(r.id)) return r.texto(x);
      return 'A equipe terminou. Cada especialista entregou a sua parte e esta seria a resposta com tudo junto.\n\nComo nenhuma IA está conectada, os textos dos especialistas são exemplos. Para ver a equipe trabalhar no seu pedido, ' + COMO_LIGAR + '.';
    },
    juiz(ped) {
      const tudo = (ped.mensagens || []).map(textoDe).join('\n\n');
      // separa por linhas como "Resposta 1:", "## Resposta A", "[Modelo B]"
      const cortes = [...tudo.matchAll(/^[#*[\s<]*(?:resposta|op[cç][aã]o|candidat[oa]|modelo)\s*(?:\d+|[A-Z])\b[^\n]*$/gim)];
      const blocos = cortes.length > 1 ? cortes.map((m, i) => tudo.slice(m.index + m[0].length, cortes[i + 1] ? cortes[i + 1].index : undefined)) : ['', ''];
      const notas = blocos.map((b, indice) => {
        const palavras = b.trim().split(/\s+/).filter(Boolean).length, extras = [/^\s*[-*\d]+[.)]?\s+\S/m.test(b) && 'lista', /^\|.+\|/m.test(b) && 'tabela', /```/.test(b) && 'código', /^#+\s/m.test(b) && 'títulos'].filter(Boolean);
        return { indice, nota: Math.min(9, 5 + Math.min(2, Math.floor(palavras / 80)) + extras.length), motivo: palavras ? `${U.num(palavras)} palavras${extras.length ? ', com ' + extras.join(' e ') : ''}` : 'Sem texto para comparar' };
      });
      const vencedor = notas.reduce((a, n) => n.nota > notas[a].nota ? n.indice : a, 0);
      return JSON.stringify({ vencedor, notas, resumo: 'A demonstração compara só o tamanho e a organização das respostas. Para julgar o conteúdo, conecte uma IA.' });
    },
    sugestoes(ped) {
      const o = [...(ped.mensagens || [])].reverse().find(m => m.papel === 'user'), r = escolher(ctxDe(ROTULO.test(textoDe(o)) ? pedidoOriginal(ped) : textoDe(o)));
      return JSON.stringify((r && SEGUINTES[r.id]) || ['Crie o site de um restaurante', 'Desenhe uma praia de manhã', 'Explique JavaScript para quem sabe HTML']);
    },
    resumo(ped) {
      const n = (ped.mensagens || []).length, o = limpo(pedidoOriginal(ped), 90);
      return `A conversa começou com este pedido: "${o || 'sem texto'}". ${n > 2 ? `Ao todo são ${n} mensagens. ` : ''}As respostas vieram da demonstração, então não há conclusão nem combinado para levar adiante.`;
    },
    memoria(ped) {
      const t = (ped.mensagens || []).filter(m => m.papel === 'user').map(textoDe).join('\n'), saiu = [];
      const achar = (re, frase) => { const m = re.exec(t); if (m) saiu.push(frase(limpo(m[1], 60))); };
      achar(/\b(?:me chamo|meu nome [eé]|pode me chamar de)\s+([\p{L}]+(?:\s+\p{Lu}[\p{L}]+)?)/iu, x => 'Se chama ' + maiuscula(x));
      achar(/\b(?:moro em|sou de)\s+(\p{Lu}[\p{L}]+(?:\s+(?:d[eao]s?\s+)?\p{Lu}[\p{L}]+)*)/u, x => 'Mora em ' + x);
      achar(/\b(?:trabalho com|trabalho como)\s+([^.,;\n]+)/i, x => 'Trabalha com ' + x);
      achar(/\b(?:prefiro|gosto de)\s+([^.,;\n]+)/i, x => 'Prefere ' + x);
      return JSON.stringify(saiu);
    },
    traduzir: ped => 'A demonstração não traduz. Abaixo está o texto original.\n\n' + pedidoOriginal(ped)
  };

  /* ---------- família ---------- */
  async function falhar(t, sinal, emitir) {
    const m = /^\/erro\s+([a-z]+)/.exec(t); if (!m) return null;
    const tipo = m[1] === 'permissoes' ? 'permissao' : m[1] === 'credito' ? 'saldo' : m[1] === 'internet' ? 'offline' : m[1];
    if (tipo === 'cancelado') throw cancelado();
    if (FALHAS[tipo]) { await dormir(450, sinal); throw erroIA(tipo, FALHAS[tipo], { status: ['rede', 'offline'].includes(tipo) ? 0 : STATUS[tipo], esperar: tipo === 'limite' ? 12 : undefined, detalhe: 'Erro simulado pela demonstração com /erro ' + tipo }); }
    if (tipo === 'meio') { await fluir('Esta resposta vai parar de repente, como acontece quando a conexão cai no meio do caminho. O texto que já chegou continua', 260, sinal, d => emitir({ tipo: 'texto', delta: d })); throw erroIA('rede', 'A conexão caiu no meio da resposta. O que chegou está guardado; peça para continuar ou refaça.', { detalhe: 'Erro simulado pela demonstração com /erro meio' }); }
    if (tipo === 'tamanho') return { texto: CORTADA.slice(0, CORTE), fim: 'tamanho' };
    if (tipo === 'lento') { await dormir(8000, sinal); return { texto: 'Pronto. A primeira palavra levou oito segundos de propósito, para você ver a tela de espera.', fim: 'ok' }; }
    return null;
  }

  /* Com ferramentas ligadas, a demonstração faz um uso de verdade para a pessoa ver o caminho inteiro sem chave. */
  async function usarDemo(ped, params, t, texto, sinal, falar) {
    const l = params.ferramentas || [], achar = re => l.find(f => re.test(f.nome)); if (!l.length || !ped.usarFerramentas) return null;
    const ver = async (nome, args, antes) => { await dormir(350, sinal); await fluir(antes, 340, sinal, falar); const s = await ped.usarFerramentas([{ id: U.uid('d'), nome, args }]); return s && s[0]; };
    const mexe = achar(/^ajustes__mudar$/), m = [], pede = /^(por favor |pode )?(mud|troc|coloc|deix|po[en]|bot|aument|diminu|deslig|lig|us)\w* /.test(t) && !/\b(site|pagina|codigo|html|texto)\b/.test(t);
    if (mexe && pede) {
      const v = id => CA.controle.ajustes[id], p = (ajuste, valor) => m.push({ ajuste, valor: String(valor) }), cor = /\b(mata|barro|erva|vinho|mar)\b/.exec(t), tema = /\b(escuro|claro)\b/.exec(t);
      if (tema) p('tema', tema[1]); if (cor) p('destaque', cor[1]); if (/\bletras?\b/.test(t)) p('tamanho_letra', v('tamanho_letra').ler() + (/diminu|menor/.test(t) ? -10 : 10)); if (/\b(som|sons)\b/.test(t)) p('sons', /deslig|sem /.test(t) ? 'desligado' : 'ligado'); if (/\banimac/.test(t)) p('animacoes', /menos|pouc|deslig/.test(t) ? 'pouco' : 'completo');
    }
    if (m.length) { const a = 'Vou mudar isso no app.', s = await ver(mexe.nome, { mudancas: m }, a); if (!s) return a; const b = s.erro ? 'Não mudei. ' + s.texto : 'Pronto. Se não gostar, toque em **Desfazer** no cartão acima. Com um modelo de verdade, você pode pedir qualquer outro ajuste do app.'; await fluir(b, 340, sinal, falar); return a + '\n\n' + b; }
    const listar = achar(/listar_arquivos$/), js = achar(/rodar_javascript$/), conta = /quant\w+ e ((?:\d[\d.,]*|[-+*/x()\s])+)/.exec(t) || /calcul\w+ ((?:\d[\d.,]*|[-+*/x()\s])+)/.exec(t);
    if (listar && /\b(pasta|arquivos|projeto)\b/.test(t)) {
      const a = 'Vou olhar o que há na pasta.', s = await ver(listar.nome, {}, a); if (!s) return a; const n = s.erro ? 0 : s.texto.split('\n').filter(x => /\S/.test(x)).length;
      const b = s.erro ? 'Não consegui ver a pasta. ' + s.texto : `A pasta foi lida e tem ${n} ${n === 1 ? 'linha' : 'linhas'} de lista. Com um modelo de verdade, eu abriria os arquivos e proporia as mudanças, uma por uma, para você permitir.`; await fluir(b, 340, sinal, falar); return a + '\n\n' + b;
    }
    if (js && (conta || /\b(ferramentas?|mcp|rod(e|ar) (um |o )?(codigo|javascript))\b/.test(t))) {
      const e = conta && conta[1].replace(/x/g, '*').replace(/\.(?=\d{3}\b)/g, '').replace(/,/g, '.').trim(), codigo = e && /\d/.test(e) ? `return ${e}` : "const precos = [32.9, 18.5, 7.25];\nconst total = precos.reduce((a, b) => a + b, 0);\nconsole.log('Itens:', precos.length);\nreturn total.toFixed(2)";
      const a = 'Vou conferir rodando o código aqui mesmo, no seu navegador.', s = await ver(js.nome, { codigo }, a); if (!s) return a;
      const v = /Retorno:\n([\s\S]*?)(\n\n|$)/.exec(s.texto), b = s.erro ? 'O código não rodou: ' + s.texto : `O resultado é **${(v ? v[1] : s.texto).trim()}**.\n\nA conta foi feita de verdade no seu navegador. Toque no cartão acima para ver o código e o que voltou.`; await fluir(b, 340, sinal, falar); return a + '\n\n' + b;
    }
    return null;
  }

  async function conversar(ped) {
    ped = ped || {}; const params = ped.params || {}, sinal = ped.sinal, modelo = idModelo(ped.modelo);
    const emitir = ev => { if (ped.aoEvento) ped.aoEvento(ev); };
    const falar = d => emitir({ tipo: 'texto', delta: d }), encerrar = (texto, pensamento, fontes, fim) => { const uso = contar(ped, texto, pensamento); emitir({ tipo: 'uso', uso }); return { texto, pensamento, fontes, uso, fim }; };
    if (sinal && sinal.aborted) throw cancelado();

    if (params.tarefa) {
      const de = MUNDO()?.TAREFAS[params.tarefa], pt = TAREFAS[params.tarefa], f = de ? p => { const o = pedidoOriginal(p), x = ctxDe(o); return de({ o, x, r: escolher(x), n: (p.mensagens || []).length }); } : pt, ctx = contexto(ped), r = f ? null : escolher(ctx);
      const texto = f ? f(ped) : r ? r.texto(ctx) : variar(gerais());
      await dormir(220, sinal);
      if (/^(especialista|juntar)$/.test(params.tarefa)) await fluir(texto, 420, sinal, falar); else falar(texto);
      return encerrar(texto, '', [], 'ok');
    }

    const ctx = contexto(ped), simulado = await falhar(ctx.t, sinal, emitir);
    const ritmo = modelo === 'demo-pensador' ? 230 : 340;
    if (simulado) { await dormir(300, sinal); await fluir(simulado.texto, ritmo, sinal, falar); return encerrar(simulado.texto, '', [], simulado.fim); }

    const feito = await usarDemo(ped, params, ctx.t, ctx.texto, sinal, falar); if (feito != null) return encerrar(feito, '', [], 'ok');
    const r = escolher(ctx);
    await dormir(params.voz ? 200 : modelo === 'demo-pensador' ? 600 : 380, sinal);
    const pensamento = pensar(r, ctx, modelo);
    if (pensamento) { await fluir(pensamento, 150, sinal, d => emitir({ tipo: 'pensamento', delta: d })); await dormir(250, sinal); }

    let fontes = [];
    if (r && r.busca && !params.voz) {
      const consulta = limpo(ctx.texto.replace(/^(pesquis\w+|busque|procure)\s+(na (web|internet)\s+)?(sobre\s+|por\s+)?/i, ''), 60) || 'assunto de exemplo';
      emitir({ tipo: 'busca', consulta }); await dormir(700, sinal);
      for (const f of fontes = fontesDe()) { emitir({ tipo: 'fonte', ...f }); await dormir(220, sinal); }
    }
    if (r && r.imagem) {
      await dormir(500, sinal);
      const img = desenhar(r.desenho ? r.desenho(ctx) : ctx.texto || 'campo', params.tamanho); if (sinal && sinal.aborted) throw cancelado();
      emitir({ tipo: 'imagem', ...img });
    }
    const texto = params.voz ? (r ? (r.falar ? r.falar(ctx) : r.fala) || T('Isso aparece melhor por escrito. Saia da voz, repita o pedido por texto e eu mostro na tela.') : variar(MUNDO()?.GERAIS_FALA || GERAIS_FALA)) : r ? r.texto(ctx) : variar(gerais());
    const max = +params.maxTokens > 0 ? Math.floor(params.maxTokens * 3.6) : Infinity, corta = texto.length > max;
    const saida = corta ? texto.slice(0, max) : texto;
    await fluir(saida, params.voz ? 420 : ritmo, sinal, falar);
    return encerrar(saida, pensamento, fontes, corta ? 'tamanho' : 'ok');
  }

  async function gerarImagem(ped) {
    ped = ped || {}; await dormir(1100, ped.sinal);
    const falha = /^\/erro\s+([a-z]+)/.exec(U.semAcento(ped.texto)); if (falha && FALHAS[falha[1]]) throw erroIA(falha[1], FALHAS[falha[1]], { status: STATUS[falha[1]] || 0 });
    const m = MUNDO()?.RESPOSTAS[0]; return [desenhar(m ? m.desenho({ t: U.semAcento(ped.texto || '') }) : ped.texto, ped.tamanho)];
  }

  const demo = CA.demo = { ritmo: 1, cena, calcular, escolher: t => (escolher(ctxDe(t)) || { id: 'geral' }).id };

  if (!CA.provedores || !CA.provedores.familia) return; // sem o registro não há onde encaixar
  CA.provedores.familia('demo', {
    conversar, gerarImagem,
    modelos: async () => MODELOS.map(m => ({ ...m })),
    saldo: async () => null
  });
  CA.provedores.registrar({
    id: ID, nome: T('Demonstração'), artigo: 'a', ordem: 900, familia: 'demo', base: '', linkChave: '', prefixos: [], cors: 'local', gratis: true,
    notaGratis: T('Funciona sem chave e sem internet.'), resumo: T('Respostas prontas para você ver o app funcionando. Nenhuma IA responde aqui.'),
    recursos: { imagem: true, pdf: true, busca: true, raciocinio: true, gerarImagem: true, tts: false, stt: false, tempoReal: false, saldo: false },
    modelosReserva: MODELOS, semChave: true
  });
})(window.CA);
