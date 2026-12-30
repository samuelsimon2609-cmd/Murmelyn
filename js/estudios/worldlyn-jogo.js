/* Murmelyn: os mapas do Worldlyn fora do app (CA.mapas): arquivo 3D, pacote, página jogável e o mapa dentro do jogo da pessoa.
   glb(m) -> Blob            um arquivo 3D com chão, água, construções separadas, plantas por região, ponto de início e segredos.
                             As cores vão numa imagem pequena, com um quadradinho por cor, porque nem todo programa lê cor por vértice.
   script(m, chave) -> texto o mapa.js, para jogos web com three.js: leva a descrição do mapa e o construtor do Worldlyn inteiro.
   arquivos(peca, tudo) -> [{ nome, dado }]     pacote(peca) -> Blob zip     jogo(peca) -> [{ nome, dado }] de um jogo que já funciona
   naPasta(peca) -> { dir }  grava na pasta aberta em CA.pastaProjeto, no lugar certo para o tipo de jogo */
'use strict';
(function (CA) {
  const U = CA.util, ui = () => CA.ui, E = CA.estudios, W = CA.worldlyn, P = () => CA.pastaProjeto, FIM = '</' + 'script>', NOMES = () => ({ casa: T('Casa'), torre: T('Torre'), ruina: T('Ruína'), arco: T('Arco'), farol: T('Farol'), moinho: T('Moinho'), ponte: T('Ponte'), ilha_voadora: T('Ilha voadora'), baleia: T('Baleia'), barco: T('Barco'), lampada: T('Lâmpada'), totem: T('Totem'), balao: T('Balão') });
  const nos = s => { const t = U.semAcento(s).replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, ''); return t.charAt(0).toUpperCase() + t.slice(1); }, r2 = v => Math.round(v * 100) / 100, chaveDe = peca => E.nomeArq(peca.titulo || peca.dados.titulo);

  /* ================= arquivo 3D ================= */
  async function glb(m) {
    const TR = await CA.visor.tres(), G = W.gerador(), SOLTAS = NOMES(), grupos = new Map(), n = {};
    const novo = (chave, nome, pai, o, bate) => { const g = { nome, pai, o, bate, m: [new G.Massa(), new G.Massa()] }; grupos.set(chave, g); return g.m; };
    const w = G.erguer(TR, m, { grupo: true, semLuz: true, peca: (tipo, l) => {
      if (SOLTAS[tipo]) { n[tipo] = (n[tipo] || 0) + 1; return novo(tipo + n[tipo], `${nos(SOLTAS[tipo])}_${n[tipo]}`, 'Pecas', l, !/balao|baleia|lampada/.test(tipo)); }
      const q = (l[0] > 0 ? 1 : 0) + (l[2] > 0 ? 2 : 0), k = tipo + '@' + q, x = grupos.get(k); return x ? x.m : novo(k, `${nos(tipo)}_${q + 1}`, 'Plantas_e_detalhes', [0, 0, 0], false); } });
    /* uma cor por triângulo: cada cor vira um ponto da paleta */
    const paleta = new Map(), srgb = v => { v = Math.min(1, Math.max(0, v)); return Math.round((v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055) * 63); }, cor = (c, i) => { const k = srgb(c[i]) << 12 | srgb(c[i + 1]) << 6 | srgb(c[i + 2]); let x = paleta.get(k); if (x === undefined) { x = paleta.size; paleta.set(k, x); } return x; };
    const LARG = 128, geo = (p, c, o = [0, 0, 0]) => { const v = p.length / 3, pos = new Float32Array(p.length), uv = new Float32Array(v * 2); for (let i = 0; i < v; i++) { for (let e = 0; e < 3; e++) pos[i * 3 + e] = p[i * 3 + e] - o[e]; const k = cor(c, Math.floor(i / 3) * 9); uv[i * 2] = (k % LARG + .5) / LARG; uv[i * 2 + 1] = Math.floor(k / LARG); } const g = new TR.BufferGeometry(); g.setAttribute('position', new TR.BufferAttribute(pos, 3)); g.setAttribute('uv', new TR.BufferAttribute(uv, 2)); g.computeVertexNormals(); return g; };
    const pinta = new TR.MeshStandardMaterial({ roughness: .95, metalness: 0 }), brilha = new TR.MeshStandardMaterial({ roughness: .5, metalness: 0, emissive: new TR.Color('#ffffff') }), feitos = []; pinta.name = 'Pintura'; brilha.name = 'Luzes';
    const malha = (nome, p, c, o, mat = pinta) => { const g = geo(p, c, o), x = new TR.Mesh(g, mat); feitos.push(g); x.name = nome; if (o) x.position.set(...o); return x; }, at = (x, k) => x.geometry.attributes[k].array;
    const raiz = new TR.Group(), pais = {}; raiz.name = nos(m.titulo) || 'Mapa'; for (const k of ['Pecas', 'Plantas_e_detalhes', 'Segredos']) { pais[k] = new TR.Group(); pais[k].name = k; }
    raiz.add(malha('Chao-col', at(w.chao, 'position'), at(w.chao, 'color')));
    if (w.mar) { const L = G.LADO * 1.5, g = new TR.BufferGeometry(); g.setAttribute('position', new TR.BufferAttribute(new Float32Array([-L, 0, -L, -L, 0, L, L, 0, -L, L, 0, -L, -L, 0, L, L, 0, L]), 3)); g.computeVertexNormals(); const a = new TR.Mesh(g, new TR.MeshStandardMaterial({ color: new TR.Color(m.agua.cor), transparent: true, opacity: .82, roughness: .22, metalness: .1 })); a.material.name = a.name = 'Agua'; a.position.y = w.rl.agua; feitos.push(g, a.material); raiz.add(a); }
    for (const g of grupos.values()) { const [a, b] = g.m, x = a.p.length ? malha(g.nome + (g.bate ? '-col' : ''), a.p, a.c, g.o) : null; if (b.p.length) { const y = malha(x ? g.nome + '_luz' : g.nome, b.p, b.c, g.o, brilha); if (x) { y.position.set(0, 0, 0); x.add(y); } else pais[g.pai].add(y); } if (x) pais[g.pai].add(x); }
    w.pas.forEach((p, i) => { const x = malha('Pas_do_moinho_' + (i + 1), at(p, 'position'), at(p, 'color')); x.position.copy(p.position); pais.Pecas.add(x); });
    w.seg.forEach((s, i) => { const x = new TR.Group(); x.name = 'Segredo_' + (i + 1); x.position.copy(s.n.position); x.userData = { nome: s.nome, texto: s.texto }; pais.Segredos.add(x); });
    const b = G.berco(w), ini = new TR.Group(); ini.name = 'Inicio'; ini.position.set(b.x, b.y, b.z); ini.rotation.y = b.g; raiz.add(ini, ...Object.values(pais).filter(x => x.children.length));
    /* a altura da paleta só se sabe no fim: agora a linha vira fração */
    let alt = 1; while (alt * LARG < paleta.size) alt *= 2; for (const g of feitos) { const u = g.attributes?.uv; if (u) for (let i = 1; i < u.array.length; i += 2) u.array[i] = (u.array[i] + .5) / alt; }
    const cv = U.el('canvas', { width: LARG, height: alt }), g2 = cv.getContext('2d'), img = g2.createImageData(LARG, alt); for (const [k, i] of paleta) { img.data.set([k >> 12 & 63, k >> 6 & 63, k & 63].map(v => Math.round(v * 255 / 63)), i * 4); img.data[i * 4 + 3] = 255; } for (let i = paleta.size; i < LARG * alt; i++) img.data[i * 4 + 3] = 255; g2.putImageData(img, 0, 0);
    const tx = new TR.Texture(cv); tx.name = 'Paleta'; tx.flipY = false; tx.colorSpace = TR.SRGBColorSpace; tx.magFilter = tx.minFilter = 1003; tx.generateMipmaps = false; tx.needsUpdate = true; pinta.map = brilha.map = brilha.emissiveMap = tx;
    try { return new Blob([await new TR.GLTFExporter().parseAsync(raiz, { binary: true, trs: true })], { type: 'model/gltf-binary' }); } finally { feitos.forEach(x => x.dispose()); tx.dispose(); pinta.dispose(); brilha.dispose(); w.soltar(); }
  }

  /* ================= dados para o código do jogo ================= */
  async function dados(peca) {
    const m = peca.dados, G = W.gerador(), w = G.erguer(await CA.visor.tres(), m, { grupo: true, semLuz: true }), k = G.ceuEm(m.ceu.hora), b = G.berco(w), lugar = o => ({ x: r2(o.x), y: r2(o.y), z: r2(o.z) });
    const r = { id: peca.id, titulo: peca.titulo, unidade: 'metro', cima: 'y', largura: G.LADO, inicio: { ...lugar(b), giroY: r2(b.g) }, agua: w.mar ? { altura: r2(w.rl.agua), cor: m.agua.cor } : null, ceu: { hora: m.ceu.hora, alto: k.alto, horizonte: k.baixo, sol: k.sol, direcaoDoSol: G.solEm(m.ceu.hora).map(r2), neblina: m.ceu.neblina }, clima: m.clima, segredos: w.seg.map(s => ({ nome: s.nome, texto: s.texto, ...lugar(s.n.position) })), colisoes: w.bate.map(([x, z, raio]) => ({ x: r2(x), z: r2(z), raio: r2(raio) })), pecas: w.pecas.map(p => ({ tipo: p.tipo, ...lugar(p), tamanho: r2(p.tamanho) })) };
    const relevo = { comeca: -G.LADO / 2, passo: G.LADO / G.N, porLinha: G.N + 1, alturas: Array.from(w.rl.h, r2) }; w.soltar(); return { r, relevo };
  }
  const porLinha = o => '{\n' + Object.entries(o).map(([k, v]) => `  ${JSON.stringify(k)}: ` + (Array.isArray(v) && v.length && typeof v[0] === 'object' ? '[\n' + v.map(x => '    ' + JSON.stringify(x)).join(',\n') + '\n  ]' : JSON.stringify(v))).join(',\n') + '\n}';

  /* ================= mapa.js: o mapa vivo, para jogos com three.js ================= */
  function script(m, chave) {
    return `/* Mapa "${m.titulo.replace(/\*\//g, '')}", feito no Worldlyn, do Murmelyn. Licença MIT.
   Precisa do three.js. Funciona com <script src> e com import './mapa.js'.

     const mapa = Mapas[${JSON.stringify(chave)}].criar(THREE);
     scene.add(mapa.grupo); scene.fog = mapa.neblina;
     jogador.position.set(mapa.inicio.x, mapa.inicio.y, mapa.inicio.z);
     // a cada quadro:
     mapa.passo(segundosDesdeOComeco, segundosDoQuadro, camera.position);
     jogador.position.y = mapa.altura(jogador.position.x, jogador.position.z);

   criar(THREE, { luz: false }) deixa a luz por conta do jogo.
   mapa.altura(x, z)         altura do chão          mapa.agua            altura da água, ou null
   mapa.livre(x, z, raio)    { x, z } já fora das paredes, troncos e pedras
   mapa.segredos             [{ nome, texto, objeto }]   objeto é a chama que flutua; objeto.visible = false ao achar
   mapa.colisoes             [{ x, z, raio }]        mapa.pecas           [{ tipo, x, y, z, tamanho }]
   mapa.hora(0 a 24)         muda sol e neblina e devolve { alto, baixo, noite }, as cores do céu
   mapa.largura              o mapa vai de -largura/2 a largura/2 em x e z. Uma unidade é um metro.
   mapa.soltar()             libera a memória ao trocar de mapa

   Mude o mapa em DESCRICAO: tipos, quantidades, cores, hora e clima. A mesma semente sempre dá o mesmo lugar. */
(function () {
  'use strict';
  const DESCRICAO = ${JSON.stringify(m, null, 2).replace(/<\/script/gi, '<\\/script').replace(/\n/g, '\n  ')};

  (globalThis.Mapas = globalThis.Mapas || {})[${JSON.stringify(chave)}] = {
    descricao: DESCRICAO,
    criar(THREE, { luz = true } = {}) {
      const G = gerador(), w = G.erguer(THREE, DESCRICAO, { grupo: true, semLuz: !luz }), b = G.berco(w);
      const mapa = {
        grupo: w.cena, neblina: w.neblina, largura: G.LADO, inicio: { x: b.x, y: b.y, z: b.z, giroY: b.g }, agua: w.mar ? w.rl.agua : null,
        segredos: w.seg.map(s => ({ nome: s.nome, texto: s.texto, objeto: s.n })), colisoes: w.bate.map(o => ({ x: o[0], z: o[1], raio: o[2] })), pecas: w.pecas,
        altura: w.rl.alto, passo: w.passo, hora: h => w.hora(h, DESCRICAO.ceu.neblina), soltar: w.soltar,
        livre(x, z, raio = 0.35) {
          for (const o of w.bate) { const dx = x - o[0], dz = z - o[1], d = Math.hypot(dx, dz), r = o[2] + raio; if (d < r && d > 0.001) { x = o[0] + dx / d * r; z = o[1] + dz / d * r; } }
          return { x, z };
        }
      };
      mapa.hora(DESCRICAO.ceu.hora);
      return mapa;
    }
  };

  /* ===== Daqui para baixo é o construtor. Não precisa ler nem mudar para usar o mapa. ===== */
  ${W.gerador.toString()}
})();
`;
  }

  /* ================= um jogo pequeno que já funciona, para continuar com a IA ================= */
  const pagina = (titulo, dentro) => `<!doctype html>
<html lang="${CA.idioma.atual || 'pt-BR'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${U.esc(titulo)}</title>
<style>
  html, body { margin: 0; height: 100%; overflow: hidden; font: 600 16px/1.45 system-ui, sans-serif; color: #fff; }
  body { background: linear-gradient(var(--alto, #3f8fd6), var(--baixo, #cfe6f0) 62%); }
  canvas { position: fixed; inset: 0; width: 100%; height: 100%; touch-action: none; outline: none; }
  .placa { position: fixed; left: 50%; transform: translateX(-50%); max-width: min(88vw, 460px); padding: 12px 18px; border-radius: 14px; background: rgb(12 26 22 / .82); text-align: center; }
  #ajuda { bottom: calc(24px + env(safe-area-inset-bottom)); } #recado { top: 76px; } #recado b { display: block; font-size: 1.15em; }
  #conta { position: fixed; top: calc(16px + env(safe-area-inset-top)); left: 16px; padding: 8px 14px; border-radius: 99px; background: rgb(12 26 22 / .82); }
  #controle, #pular { position: fixed; bottom: calc(28px + env(safe-area-inset-bottom)); border: 2px solid rgb(255 255 255 / .5); background: rgb(12 26 22 / .4); border-radius: 50%; touch-action: none; }
  #controle { left: 24px; width: 116px; height: 116px; } #controle i { position: absolute; inset: 34px; border-radius: 50%; background: rgb(255 255 255 / .85); }
  #pular { right: 28px; width: 76px; height: 76px; color: #fff; font: inherit; } [hidden] { display: none !important; }
</style>
</head>
<body>
<canvas id="tela" tabindex="0" aria-label="${U.esc(titulo)}"></canvas>
<div id="conta" role="status"></div>
<div id="recado" class="placa" role="status" hidden></div>
<div id="ajuda" class="placa"></div>
<div id="controle" aria-hidden="true" hidden><i></i></div>
<button id="pular" type="button" hidden></button>
${dentro}
</body>
</html>
`;
  const codigoJogo = chave => `/* O jogo. Mexa aqui à vontade: velocidade, pulo, câmera, inimigos, pontos.
   O mapa vem pronto de mapa.js e a biblioteca 3D (three.js) de tres.min.js. */
'use strict';
const THREE = globalThis.THREE || TRES;
const TEXTOS = ${JSON.stringify({ teclado: T('W A S D ou setas para andar. Arraste para olhar. Espaço pula.'), toque: T('Arraste para olhar. O controle à esquerda anda.'), pular: T('Pular'), segredos: T('Segredos'), todos: T('Você achou todos os segredos.') }, null, 2)};
const VELOCIDADE = 6.4, CORRIDA = 2, PULO = 7.6, GRAVIDADE = 21, OLHOS = 1.75;

const $ = id => document.getElementById(id), tela = $('tela'), toque = matchMedia('(pointer: coarse)').matches;
const mapa = Mapas[${JSON.stringify(chave)}].criar(THREE);
const cena = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.1, 420);
const desenho = new THREE.WebGLRenderer({ canvas: tela, antialias: true, alpha: true });
desenho.outputColorSpace = THREE.SRGBColorSpace;
cena.add(mapa.grupo); cena.fog = mapa.neblina;

const ceu = mapa.hora(Mapas[${JSON.stringify(chave)}].descricao.ceu.hora);
document.body.style.setProperty('--alto', ceu.alto); document.body.style.setProperty('--baixo', ceu.baixo);

const jogador = { ...mapa.inicio, giro: mapa.inicio.giroY, olhar: 0, queda: 0, noChao: true };
const chao = (x, z) => Math.max(mapa.altura(x, z), mapa.agua === null ? -Infinity : mapa.agua - 0.7);   // na água rasa ainda dá para andar

/* ---------- controles ---------- */
const teclas = new Set(), controle = { x: 0, y: 0 }, SETAS = { arrowup: 'w', arrowdown: 's', arrowleft: 'a', arrowright: 'd' };
const tecla = e => { const k = e.key.toLowerCase(); return SETAS[k] || k; };
addEventListener('keydown', e => { teclas.add(tecla(e)); if (e.key === ' ' || e.key.startsWith('Arrow')) e.preventDefault(); $('ajuda').hidden = true; });
addEventListener('keyup', e => teclas.delete(tecla(e)));
addEventListener('blur', () => teclas.clear());
let dedo = null;
tela.addEventListener('pointerdown', e => { dedo = { id: e.pointerId, x: e.clientX, y: e.clientY }; tela.setPointerCapture(e.pointerId); tela.focus(); });
tela.addEventListener('pointermove', e => {
  if (!dedo || dedo.id !== e.pointerId) return;
  jogador.giro += (e.clientX - dedo.x) * 0.004; jogador.olhar = Math.max(-1.3, Math.min(1.3, jogador.olhar + (e.clientY - dedo.y) * 0.004));
  dedo.x = e.clientX; dedo.y = e.clientY;
});
for (const n of ['pointerup', 'pointercancel']) tela.addEventListener(n, () => { dedo = null; });
if (toque) {
  const c = $('controle'), bola = c.firstElementChild; c.hidden = $('pular').hidden = false;
  const mexe = e => { const r = c.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const d = Math.max(1, Math.hypot(x, y)); controle.x = x / d; controle.y = y / d; bola.style.transform = \`translate(\${controle.x * 32}px, \${controle.y * 32}px)\`; $('ajuda').hidden = true; };
  c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); mexe(e); });
  c.addEventListener('pointermove', e => { if (c.hasPointerCapture(e.pointerId)) mexe(e); });
  for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, () => { controle.x = controle.y = 0; bola.style.transform = ''; });
  $('pular').textContent = TEXTOS.pular;
  $('pular').addEventListener('pointerdown', () => teclas.add(' '));
  for (const n of ['pointerup', 'pointercancel', 'pointerleave']) $('pular').addEventListener(n, () => teclas.delete(' '));
}
$('ajuda').textContent = toque ? TEXTOS.toque : TEXTOS.teclado;
if (toque) $('ajuda').style.bottom = '172px';   // acima dos controles

/* ---------- segredos ---------- */
let achados = 0, relogioRecado = 0;
const contar = () => { $('conta').hidden = !mapa.segredos.length; $('conta').textContent = \`\${TEXTOS.segredos}: \${achados}/\${mapa.segredos.length}\`; };
function procurar() {
  for (const s of mapa.segredos) {
    const p = s.objeto.position;
    if (!s.objeto.visible || Math.hypot(p.x - jogador.x, p.z - jogador.z) > 2.6 || Math.abs(p.y - jogador.y) > 5) continue;
    s.objeto.visible = false; achados++; contar();
    const titulo = document.createElement('b'); titulo.textContent = s.nome;
    $('recado').replaceChildren(titulo, s.texto + (achados === mapa.segredos.length ? ' ' + TEXTOS.todos : '')); $('recado').hidden = false;
    clearTimeout(relogioRecado); relogioRecado = setTimeout(() => { $('recado').hidden = true; }, 8000);
  }
}
contar();

/* ---------- andar ---------- */
function andar(dt) {
  const frente = (teclas.has('w') ? 1 : 0) - (teclas.has('s') ? 1 : 0) - controle.y, lado = (teclas.has('d') ? 1 : 0) - (teclas.has('a') ? 1 : 0) + controle.x;
  const n = Math.max(1, Math.hypot(frente, lado)), v = VELOCIDADE * (teclas.has('shift') ? CORRIDA : 1) / n * dt, s = Math.sin(jogador.giro), c = Math.cos(jogador.giro);
  const p = mapa.livre(jogador.x + (-s * frente + c * lado) * v, jogador.z + (-c * frente - s * lado) * v), limite = mapa.largura / 2 - 9, longe = Math.hypot(p.x, p.z);
  if (longe > limite) { p.x *= limite / longe; p.z *= limite / longe; }
  const passo = Math.hypot(p.x - jogador.x, p.z - jogador.z);
  if (chao(p.x, p.z) - jogador.y <= Math.max(0.35, passo * 6.6)) { jogador.x = p.x; jogador.z = p.z; }   // barranco muito alto segura
  if (teclas.has(' ') && jogador.noChao) { jogador.queda = PULO; jogador.noChao = false; }
  jogador.queda -= GRAVIDADE * dt; jogador.y += jogador.queda * dt;
  const y = chao(jogador.x, jogador.z);
  if (jogador.y <= y || (jogador.noChao && jogador.y - y < 0.5)) { jogador.y = y; jogador.queda = 0; jogador.noChao = true; } else jogador.noChao = false;
}

/* ---------- laço do jogo ---------- */
function medir() { desenho.setPixelRatio(Math.min(devicePixelRatio || 1, toque ? 1.4 : 1.75)); desenho.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 76 : 62; camera.updateProjectionMatrix(); }
addEventListener('resize', medir); medir();
let antes = 0;
function quadro(agora) {
  const dt = Math.min(0.05, (agora - antes) / 1000 || 0.016); antes = agora;
  andar(dt); procurar();
  camera.position.set(jogador.x, jogador.y + OLHOS, jogador.z); camera.rotation.order = 'YXZ'; camera.rotation.set(jogador.olhar, jogador.giro, 0);
  mapa.passo(agora / 1000, dt, camera.position);
  desenho.render(cena, camera);
  requestAnimationFrame(quadro);
}
requestAnimationFrame(quadro);
`;
  /* no arquivo único a biblioteca está guardada como texto; na pasta do projeto, ela é um arquivo ao lado */
  async function tres() { const g = document.getElementById('lib-tres'), t = g ? g.textContent : await fetch('js/lib/tres.min.js').then(r => r.ok ? r.text() : '').catch(() => ''); if (!t) throw new E.Recado(T('Para isso, abra o Murmelyn pelo arquivo único ou por um endereço da web.')); return '/* three.js, licença MIT, https://threejs.org */\n' + t; }
  async function jogo(peca) { const k = chaveDe(peca); return [{ nome: 'index.html', dado: pagina(peca.titulo, ['tres.min.js', `mapas/${k}/mapa.js`, 'jogo.js'].map(s => `<script src="${s}">${FIM}`).join('\n')) }, { nome: 'jogo.js', dado: codigoJogo(k) }, { nome: 'tres.min.js', dado: await tres() }, ...(await arquivos(peca)).map(a => ({ ...a, nome: `mapas/${k}/${a.nome}` }))]; }
  async function umaPagina(peca) { const k = chaveDe(peca), s = t => `<script>${t.replace(/<\/script/gi, '<\\/script')}${FIM}`; return pagina(peca.titulo, [await tres(), script(peca.dados, k), codigoJogo(k)].map(s).join('\n')); }

  /* ================= pacote ================= */
  const leiame = peca => T`MAPA ${peca.titulo}, feito no Worldlyn, do Murmelyn

mapa.glb     o mapa em 3D. Uma unidade é um metro e o eixo Y aponta para cima.
mapa.json    ponto de início, água, céu, segredos, colisões e a posição de cada peça.
relevo.json  a altura do chão em uma grade, para calcular onde os pés pisam.
mapa.js      o mapa pronto para jogos web com three.js. As instruções estão no começo do arquivo.

DENTRO DO MAPA.GLB
Chao-col, Agua, Pecas (casas, torres, barcos, cada um separado), Plantas_e_detalhes, Segredos e Inicio.
Inicio e Segredo_1, Segredo_2 são pontos vazios: marcam lugares.

GODOT      Arraste mapa.glb para o projeto. O final -col no nome cria a colisão sozinho.
UNITY      Instale o pacote glTFast, da própria Unity, e arraste mapa.glb. Ponha Mesh Collider no Chao-col.
UNREAL     Importe mapa.glb pelo Interchange. Ligue a colisão complexa no Chao-col.
BLENDER    Arquivo, Importar, glTF 2.0.
THREE.JS   Use mapa.js, ou abra mapa.glb com o GLTFLoader.

Luz e céu não vão no mapa.glb. As cores e a direção do sol estão em mapa.json.
Você pode usar o mapa no seu jogo, inclusive para vender.
`;
  async function arquivos(peca, { web = true } = {}) { const { r, relevo } = await dados(peca), m = { ...peca.dados, titulo: peca.titulo }; return [{ nome: 'LEIA-ME.txt', dado: leiame(peca) }, { nome: 'mapa.glb', dado: await glb(m) }, { nome: 'mapa.json', dado: porLinha(r) }, { nome: 'relevo.json', dado: JSON.stringify(relevo) }, ...(web ? [{ nome: 'mapa.js', dado: script(m, chaveDe(peca)) }] : [])]; }
  const bytes = async d => new Uint8Array(await new Blob([d]).arrayBuffer());
  async function pacote(peca) { return P().fazerZip(await Promise.all((await arquivos(peca)).map(async a => ({ nome: `${chaveDe(peca)}/${a.nome}`, bytes: await bytes(a.dado) })))); }

  /* ================= dentro do jogo da pessoa ================= */
  async function gravar(l, pre = '') { for (const a of l) { if (typeof a.dado === 'string') await P().escrever(pre + a.nome, a.dado); else await P().colocar(pre + a.nome, a.dado); } }
  /* cada motor de jogo tem a sua pasta de arquivos */
  async function lugarDe(peca) {
    const l = (await P().listar({ denovo: true })).map(x => x.caminho), tem = r => l.find(c => r.test(c)), raizDe = c => c.slice(0, c.lastIndexOf('/') + 1), godot = tem(/(^|\/)project\.godot$/), unity = tem(/^(.*\/)?ProjectSettings\/ProjectVersion\.txt$/), unreal = tem(/\.uproject$/);
    const base = godot ? raizDe(godot) + 'mapas/' : unity ? unity.replace(/ProjectSettings\/.*$/, '') + 'Assets/Mapas/' : unreal ? raizDe(unreal) + 'Mapas/' : tem(/^package\.json$/) && tem(/^public\//) ? 'public/mapas/' : 'mapas/', motor = godot ? 'Godot' : unity ? 'Unity' : unreal ? 'Unreal' : '';
    let k = chaveDe(peca), n = 1; for (;;) { const d = base + (n > 1 ? `${k}-${n}` : k) + '/', j = d + 'mapa.json'; if (!l.includes(j)) return { dir: d, motor }; try { if (JSON.parse(await P().ler(j)).id === peca.id) return { dir: d, motor }; } catch (e) { /* não é um mapa daqui */ } n++; }
  }
  async function naPasta(peca) { const { dir, motor } = await lugarDe(peca); await gravar(await arquivos(peca, { web: !motor }), dir); return { dir, motor }; }

  const falhou = e => { console.warn('[mapas]', e); ui().aviso(e instanceof E.Recado || e instanceof CA.ferramentas.Recado ? e.message : T('Não consegui preparar o mapa. Tente de novo.'), { id: 'mapa', tipo: 'erro' }); };
  const fazendo = async (texto, f, pronto) => { ui().aviso(texto, { id: 'mapa', ms: Infinity }); try { await U.espera(30); const r = await f(); ui().aviso(pronto, { id: 'mapa', tipo: 'ok' }); return r; } catch (e) { falhou(e); return false; } };
  function pedir(t) { CA.codlyn.novo(); CA.compositor.definirTexto(t); CA.compositor.focar(); }
  const textoPor = (peca, r) => T`Coloque o mapa “${peca.titulo}” no meu jogo. Os arquivos já estão em ${r.dir}, e o LEIA-ME.txt de lá explica como usar. Antes de mudar algo, veja como o jogo funciona. Depois carregue o mapa, comece o jogador no ponto de início, faça ele andar no chão do mapa sem atravessar as construções e confira se o resto do jogo continua funcionando.`;
  async function porNoJogo(peca, outra) { if (outra || !P().aberta()) { if (!await P().abrir()) return; } let r; if (await fazendo(T('Levando o mapa para o jogo'), async () => { r = await naPasta(peca); }, T('Mapa na pasta do jogo. Confira o pedido e envie.')) !== false) pedir(textoPor(peca, r)); }
  async function comecarJogo(peca) {
    const u = ui(), k = chaveDe(peca), direto = typeof window.showDirectoryPicker === 'function'; if (P().modo() === 'copia' && P().mudancas().length && !await u.confirmar({ titulo: T('Trocar de projeto?'), texto: T`${P().nome()} está aberta como cópia e tem mudanças que você ainda pode baixar. Começar outro jogo fecha essa cópia.`, sim: T('Começar o jogo') })) return;
    if (direto) { if (!await u.confirmar({ titulo: T('Onde guardar o jogo?'), texto: T('Escolha ou crie uma pasta vazia. O jogo começa nela, já com o mapa e alguém para andar.'), sim: T('Escolher a pasta') })) return; if (!await P().abrir()) return; }
    const ok = await fazendo(T('Montando o jogo'), async () => { const l = await jogo(peca); if (direto) { const cheia = (await P().listar({ denovo: true })).length > 0; await gravar(l, cheia ? k + '/' : ''); return cheia ? k + '/' : ''; } P().usarCopia(l.map(a => Object.defineProperty(new File([a.dado], a.nome.split('/').pop()), 'webkitRelativePath', { value: k + '/' + a.nome }))); return ''; }, T('Jogo montado. Toque na prévia para andar nele.'));
    if (ok !== false) { pedir(T`Este é um jogo novo no mapa “${peca.titulo}”. A página é ${ok}index.html, e o código que dá para mudar está em ${ok}jogo.js. Quero que você acrescente: `); CA.codlyn.previa?.(ok + 'index.html'); }
  }

  const menu = peca => { const n = chaveDe(peca); return [
    { nome: T('Mapa 3D (GLB)'), descricao: T('Abre no Godot, Unity, Unreal e Blender'), icone: 'caixa', fazer: () => fazendo(T('Montando o mapa'), async () => { U.baixar(n + '.glb', await glb({ ...peca.dados, titulo: peca.titulo })); }, T('Mapa salvo')) },
    { nome: T('Pacote para jogos (ZIP)'), descricao: T('O mapa, as colisões, os segredos e o código'), icone: 'camadas', fazer: () => fazendo(T('Montando o pacote'), async () => { U.baixar(n + '.zip', await pacote(peca)); }, T('Pacote salvo')) },
    { nome: T('Jogo pronto numa página (HTML)'), descricao: T('Abre em qualquer navegador e já dá para andar'), icone: 'web', fazer: () => fazendo(T('Montando o jogo'), async () => { U.baixar(n + '.html', await umaPagina(peca), 'text/html;charset=utf-8'); }, T('Jogo salvo')) }]; };
  const menuJogo = peca => { const a = P().aberta(); return [
    a && { nome: T`No jogo da pasta ${P().nome()}`, descricao: T('A IA encaixa o mapa no código'), icone: 'pasta-aberta', fazer: () => porNoJogo(peca) },
    { nome: a ? T('Em outro jogo') : T('No meu jogo'), descricao: T('Escolha a pasta. A IA encaixa o mapa'), icone: 'pasta', fazer: () => porNoJogo(peca, true) },
    { nome: T('Num jogo novo'), descricao: T('Já começa andando no mapa'), icone: 'mais', fazer: () => comecarJogo(peca) }].filter(Boolean); };

  /* na conversa: "ponha o meu mapa no jogo" */
  CA.aoIniciar(() => CA.ferramentas?.registrarCaixa({
    id: 'mapas', nome: T('Mapas do Worldlyn'), apelido: 'mapas', icone: 'globo', descricao: T('Levar um mapa seu para a pasta do jogo aberta'), ligada: () => CA.prefs.get('caixaMapas', true) !== false, ligar: v => CA.prefs.set('caixaMapas', v),
    quando: c => P()?.aberta() && W.loja.lista().length > 0 && CA.assunto(c, /mapa|mundo|worldlyn|cen[aá]rio|\bmaps?\b|world|level/i),
    ferramentas: [{ nome: 'levar_mapa', titulo: T('Levar o mapa para o jogo'), icone: 'globo', perguntar: true, pergunta: T('Posso gravar o mapa na pasta do jogo?'), descricao: 'Grava na pasta aberta um mapa 3D que a pessoa criou no Worldlyn (mapa.glb, mapa.json, relevo.json, mapa.js para three.js e LEIA-ME.txt) e diz onde ficou. Use quando ela pedir para pôr um mapa dela no jogo. Depois encaixe o mapa no código do jogo.', esquema: { type: 'object', properties: { mapa: { type: 'string', description: 'O nome do mapa. Se não souber, mande vazio e receba a lista.' } }, required: ['mapa'] }, resumo: a => a.mapa,
      fazer: async a => { const l = W.loja.lista(), s = U.semAcento(a.mapa || '').toLowerCase().trim(), x = s && (l.find(p => U.semAcento(p.titulo).toLowerCase() === s) || l.find(p => U.semAcento(p.titulo).toLowerCase().includes(s))); if (!x) return { texto: 'Mapas da pessoa: ' + l.slice(0, 30).map(p => p.titulo).join('; ') + '. Chame de novo com um destes nomes.', erro: true }; const r = await naPasta(x); return `O mapa "${x.titulo}" está em ${r.dir}${r.motor ? ` (projeto ${r.motor})` : ''}. Leia ${r.dir}LEIA-ME.txt${r.motor ? '' : ` e o começo de ${r.dir}mapa.js, até a linha que diz que dali para baixo é o construtor`}. Não leia relevo.json inteiro: é só uma lista de alturas.`; } }]
  }), 321);
  CA.mapas = { glb, dados, script, arquivos, pacote, jogo, umaPagina, naPasta, menu, menuJogo };
})(window.CA);
