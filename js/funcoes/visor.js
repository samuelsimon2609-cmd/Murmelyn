/* Murmelyn: visor de arquivos ao lado da conversa (CA.visor).
   Modelo 3D, imagem, PDF, vídeo, áudio, fonte, documento e código abrem no painel da direita, sem sair da conversa.
   Página, SVG, Markdown, tabela e JSON vão para a prévia que já existe (CA.palcoCodigo).

   CA.visor
     abrir({nome, mime, blob | texto, companhia:[File]})   companhia: .mtl, .bin e texturas que o modelo usa
     abrirParte(parte)       anexo de uma mensagem          escolher()   pede o arquivo e abre, sem mandar para a IA
     e3d(nome)               é um formato 3D que este visor abre?
     resumo3d(File) -> parte para a mensagem, com medidas e contagem em texto
     tres() -> Promise<biblioteca>   three.js, carregada só quando precisa

   O modelo é lido dentro da página. Endereço de fora citado no arquivo não é buscado: só valem os arquivos que a pessoa abriu junto. */
'use strict';
(function (CA) {
  const U = CA.util, el = U.el, ui = () => CA.ui, plural = (n, a, b) => `${U.num(n)} ${n === 1 ? a : b}`;
  const TIPO3D = /\.(glb|gltf|stl|obj|ply|fbx|3mf)$/i, IMG = /\.(png|jpe?g|gif|webp|avif|bmp|ico|svg)$/i, VID = /\.(mp4|webm|mov|m4v|ogv)$/i, AUD = /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus)$/i, FON = /\.(woff2?|ttf|otf)$/i;
  const e3d = n => TIPO3D.test(String(n || '')), ext = n => (/\.([a-z0-9]+)$/i.exec(n || '') || [])[1]?.toLowerCase() || '', base = n => String(n || '').replace(/\\/g, '/').split('/').pop().toLowerCase();
  const TEXTUAL = /\.(txt|log|html?|css|scss|less|m?[jt]sx?|cjs|json5?|md|csv|tsv|xml|ya?ml|toml|ini|py|rb|php|java|kt|swift|c|h|cc|cpp|hpp|cs|go|rs|lua|luau|sh|bat|ps1|sql|vue|svelte|glsl|frag|vert|gd|mtl|gitignore|env\.example)$/i;

  /* ---------- three.js: no arquivo único ela vem guardada como texto e só é lida quando alguém abre um modelo ---------- */
  let lendo = null;
  function tres() {
    if (window.TRES) return Promise.resolve(window.TRES); if (lendo) return lendo;
    lendo = new Promise((ok, no) => { const g = document.getElementById('lib-tres'), s = document.createElement('script'), fim = () => window.TRES ? ok(window.TRES) : no(new Error('three')); if (g) { s.textContent = g.textContent + '\n;window.TRES=TRES;'; document.head.append(s); fim(); } else { s.src = 'js/lib/tres.min.js'; s.onload = fim; s.onerror = () => no(new Error('three')); document.head.append(s); } });
    lendo.catch(() => { lendo = null; }); return lendo;
  }

  /* ---------- ler o modelo ---------- */
  class Aviso extends Error {}      // recado pronto para a pessoa
  async function carregarModelo(TR, { nome, blob, companhia = [] }) {
    const e = ext(nome), bytes = await blob.arrayBuffer(), urls = [], g = new TR.LoadingManager(), junto = new Map(companhia.map(f => [base(f.name), f])), faltou = new Set();
    const NADA = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
    g.setURLModifier(u => { if (/^(data|blob):/.test(u)) return u; let n = base(u.split(/[?#]/)[0]); try { n = decodeURIComponent(n); } catch (x) { /* nome cru */ } const f = junto.get(n); if (!f) { if (n) faltou.add(n); return /\.bin$/.test(n) ? 'data:application/octet-stream;base64,' : NADA; } const b = URL.createObjectURL(f); urls.push(b); return b; });
    let obj, clipes = [], unidade = '';
    if (e === 'glb' || e === 'gltf') { const l = new TR.GLTFLoader(g); l.setMeshoptDecoder(TR.MeshoptDecoder); let r; try { r = await l.parseAsync(e === 'glb' ? bytes : new TextDecoder().decode(bytes), ''); } catch (x) { throw new Aviso(/draco/i.test(x.message) ? T('Este GLB foi comprimido com Draco, que este visor ainda não abre. Exporte sem compressão.') : /KTX2|basis/i.test(x.message) ? T('As texturas deste modelo estão em KTX2, que este visor ainda não abre.') : faltou.size ? T`Faltou abrir junto: ${[...faltou].join(', ')}.` : T('Não consegui ler este modelo. O arquivo pode estar incompleto.')); } obj = r.scene || r.scenes[0]; clipes = r.animations || []; unidade = 'm'; }
    else if (e === 'fbx') { obj = new TR.FBXLoader(g).parse(bytes, ''); clipes = obj.animations || []; unidade = 'cm'; }
    else if (e === '3mf') { obj = new TR.ThreeMFLoader(g).parse(bytes); unidade = 'mm'; }
    else if (e === 'obj') { const l = new TR.OBJLoader(g), t = new TextDecoder().decode(bytes), m = /^mtllib\s+(.+)$/m.exec(t), f = m && junto.get(base(m[1].trim())) || companhia.find(x => /\.mtl$/i.test(x.name)); if (f) { const mt = new TR.MTLLoader(g).parse(await f.text(), ''); mt.preload(); l.setMaterials(mt); } else if (m) faltou.add(base(m[1].trim())); obj = l.parse(t); }
    else {
      const geo = e === 'stl' ? new TR.STLLoader().parse(bytes) : new TR.PLYLoader().parse(bytes); if (!geo.getAttribute('position')?.count) throw new Aviso(T('Este arquivo não tem nenhuma forma dentro.')); if (!geo.getAttribute('normal')) geo.computeVertexNormals(); const cor = !!geo.getAttribute('color'), nuvem = e === 'ply' && !geo.index && !/element face [1-9]/.test(new TextDecoder().decode(bytes.slice(0, 2000)));
      obj = nuvem ? new TR.Points(geo, new TR.PointsMaterial({ size: .01, sizeAttenuation: true, vertexColors: cor, color: cor ? 0xffffff : 0x3f8f6b })) : new TR.Mesh(geo, new TR.MeshStandardMaterial({ color: cor ? 0xffffff : 0xcfcabf, vertexColors: cor, roughness: .62, metalness: .04, side: TR.DoubleSide })); unidade = e === 'stl' ? 'mm' : '';
    }
    let vert = 0, tri = 0, malhas = 0; const mats = new Set(); obj.traverse(o => { if (!o.geometry) return; const p = o.geometry.getAttribute('position'); if (!p) return; vert += p.count; if (o.isMesh) { malhas++; tri += (o.geometry.index ? o.geometry.index.count : p.count) / 3; for (const m of [].concat(o.material)) if (m) mats.add(m); } });
    if (!vert) throw new Aviso(T('Este arquivo não tem nenhuma forma dentro.')); obj.updateMatrixWorld(true); const cx = new TR.Box3().setFromObject(obj), t = cx.getSize(new TR.Vector3());
    return { obj, clipes, deitado: /^(stl|3mf)$/.test(e), dados: { formato: e.toUpperCase(), vert, tri: Math.round(tri), malhas, materiais: mats.size, nomes: [...mats].map(m => m.name).filter(Boolean).slice(0, 12), tam: [t.x, t.y, t.z], unidade, clipes: clipes.map(c => c.name || T('Animação')), faltou: [...faltou] }, soltar: () => { urls.forEach(u => URL.revokeObjectURL(u)); } };
  }
  const medida = v => v >= 100 ? U.num(Math.round(v)) : v >= 1 ? v.toFixed(1).replace('.', ',') : v.toPrecision(2).replace('.', ',');
  const tamanhoDe = d => d.tam.map(medida).join(' × ') + (d.unidade ? ' ' + d.unidade : '');
  function textoDe(nome, d) { return [`[Modelo 3D "${nome}"]`, T`Formato: ${d.formato}`, T`Tamanho da caixa em volta (x, y, z): ${tamanhoDe(d)}${d.unidade ? '' : T(', sem unidade no arquivo')}`, T`Triângulos: ${d.tri}. Vértices: ${d.vert}. Peças: ${d.malhas}. Materiais: ${d.materiais}${d.nomes.length ? ` (${d.nomes.join(', ')})` : ''}.`, d.clipes.length ? T`Animações: ${d.clipes.join(', ')}.` : T('Sem animação.'), 'Você recebe estas medidas, não a forma. Se precisar ver a peça, peça uma foto do modelo pelo botão Perguntar do visor.'].join('\n'); }
  async function resumo3d(f, companhia) {
    let texto = `[Modelo 3D "${f.name}", ${U.tamanho(f.size)}. Não deu para ler as medidas.]`; try { const TR = await tres(), m = await carregarModelo(TR, { nome: f.name, blob: f, companhia }); texto = textoDe(f.name, m.dados); soltarObj(m.obj); m.soltar(); } catch (e) { console.warn('[3d]', e.message); }
    return { tipo: 'arquivo', mime: 'model/' + ext(f.name), nome: f.name, tamanho: f.size, texto, ...(f.size <= 60 * 1048576 ? { dados: await U.base64(f) } : {}) };
  }
  function soltarObj(o) { o?.traverse?.(n => { n.geometry?.dispose?.(); for (const m of [].concat(n.material || [])) { for (const k in m) if (m[k]?.isTexture) m[k].dispose(); m.dispose?.(); } }); }

  /* cena, luz e enquadramento, sem depender da tela: usada também nos testes */
  function montarCena(TR, m, { aspecto = 1.4 } = {}) {
    const cena = new TR.Scene(), eixo = new TR.Group(), luzCeu = new TR.HemisphereLight(0xffffff, 0x8d8778, 1.1), sol = new TR.DirectionalLight(0xffffff, 2.1), contra = new TR.DirectionalLight(0xfff1e6, .7); eixo.add(m.obj); if (m.deitado) eixo.rotation.x = -Math.PI / 2; eixo.updateMatrixWorld(true);
    const cx = new TR.Box3().setFromObject(eixo), c = cx.getCenter(new TR.Vector3()), r = Math.max(cx.getBoundingSphere(new TR.Sphere()).radius, 1e-6); eixo.position.sub(c); const k = 1 / r; const mundo = new TR.Group(); mundo.scale.setScalar(k); mundo.add(eixo); cena.add(mundo, luzCeu, sol, contra); sol.position.set(2.4, 3.2, 2.6); contra.position.set(-3, 1.2, -2.4);
    const chao = (cx.min.y - c.y) * k, grade = new TR.GridHelper(4, 20, 0x8a867a, 0x8a867a); grade.position.y = chao - .002; grade.material.transparent = true; grade.material.opacity = .28; cena.add(grade);
    const cam = new TR.PerspectiveCamera(38, aspecto, .01, 100), dist = () => 1.12 / Math.sin(Math.min(cam.fov * Math.PI / 360, Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect)));
    if (m.obj.isPoints) m.obj.material.size = .012 / k;
    const VISTAS = { livre: [.72, .46, 1], frente: [0, 0, 1], lado: [1, 0, 0], cima: [0, 1, .0001], tras: [0, 0, -1] }, ver = (v = 'livre') => { const [x, y, z] = VISTAS[v]; cam.position.set(x, y, z).normalize().multiplyScalar(dist()); cam.lookAt(0, 0, 0); }; cam.updateProjectionMatrix(); ver(); return { cena, cam, grade, ver, mundo, luzes: [luzCeu, sol, contra] };
  }

  /* ---------- painel do modelo ---------- */
  function painel3d(caixa, barra, arq) {
    const palco = el('div.vz-3d', { tabindex: 0, role: 'img', 'aria-label': T('Modelo 3D ') + arq.nome + T('. Arraste para girar.') }), espera = el('div.vz-espera', ui().girando(28), el('span', T('Abrindo o modelo'))), info = el('div.vz-info'), fer = el('div.vz-fer'), raiz = el('div.vz', palco, espera, info, fer); caixa.append(raiz); let morto = false, limpar = () => {};
    const falha = t => { espera.remove(); raiz.append(ui().vazio({ icone: 'alerta', titulo: T('Não abriu'), texto: t })); };
    (async () => {
      let TR, m; try { TR = await tres(); } catch (e) { return falha(T('O visor 3D não carregou. Confira se a pasta js/lib veio junto com a página.')); } if (morto) return;
      await new Promise(r => setTimeout(r, 30)); try { m = await carregarModelo(TR, arq); } catch (e) { console.warn('[3d]', e); return falha(e instanceof Aviso ? e.message : T('Não consegui ler este modelo. O arquivo pode estar incompleto ou em outra versão do formato.')); } if (morto) { soltarObj(m.obj); return; }
      let R; try { R = new TR.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); } catch (e) { return falha(T('Este navegador está sem WebGL. Ligue a aceleração de vídeo nas configurações dele.')); }
      R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); R.toneMapping = TR.NeutralToneMapping; R.toneMappingExposure = 1.05; palco.append(R.domElement); espera.remove();
      const s = montarCena(TR, m), ctl = new TR.OrbitControls(s.cam, R.domElement); ctl.enableDamping = !CA.amb.calmo; ctl.dampingFactor = .08; ctl.minDistance = .3; ctl.maxDistance = 30;
      if (!/^(stl|3mf|ply)$/i.test(m.dados.formato)) { const pm = new TR.PMREMGenerator(R); s.cena.environment = pm.fromScene(new TR.RoomEnvironment(), .04).texture; pm.dispose(); s.luzes[0].intensity = .35; s.luzes[1].intensity = 1.2; }
      let sujo = true, id = 0, gira = false, mistura = null, tocando = null, arame = null, relogio = new TR.Clock(); const pedir = () => { sujo = true; }; ctl.addEventListener('change', pedir);
      /* só pinta quando algo mudou: parado, o modelo não gasta bateria */
      const quadro = () => { if (morto) return; id = requestAnimationFrame(quadro); if (document.hidden) return; const d = Math.min(relogio.getDelta(), .1); ctl.autoRotate = gira; if (ctl.update() || gira) sujo = true; if (mistura && tocando && !tocando.paused) { mistura.update(d); sujo = true; } if (sujo) { sujo = false; R.render(s.cena, s.cam); } };
      const medir = () => { const l = palco.clientWidth, a = palco.clientHeight; if (!l || !a) return; R.setSize(l, a, false); s.cam.aspect = l / a; s.cam.updateProjectionMatrix(); sujo = true; }, ob = new ResizeObserver(medir); ob.observe(palco); medir(); s.ver(); quadro();
      const ver = v => { s.ver(v); ctl.target.set(0, 0, 0); ctl.update(); pedir(); };
      function comArame(v) { if (v && !arame) { arame = new TR.Group(); m.obj.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) { const w = new TR.LineSegments(new TR.WireframeGeometry(o.geometry), new TR.LineBasicMaterial({ color: 0x3f8f6b, transparent: true, opacity: .55 })); w.matrixAutoUpdate = false; w.matrix.copy(o.matrixWorld); arame.add(w); } }); const inv = new TR.Matrix4().copy(s.mundo.matrixWorld).invert(); arame.applyMatrix4(inv); s.mundo.add(arame); } if (arame) arame.visible = v; pedir(); }
      const foto = async () => { R.render(s.cena, s.cam); return new Promise(ok => R.domElement.toBlob(ok, 'image/png')); }, d = m.dados;
      info.replaceChildren(el('strong', tamanhoDe(d)), el('span', d.tri ? plural(d.tri, T('triângulo'), T('triângulos')) : plural(d.vert, T('ponto'), T('pontos'))), d.malhas > 1 ? el('span', plural(d.malhas, T('peça'), T('peças'))) : '', d.faltou.length ? el('button.vz-falta', { type: 'button', onclick: () => ui().aviso(T('Abra o modelo junto com: ') + d.faltou.slice(0, 6).join(', ')) }, plural(d.faltou.length, T('arquivo faltando'), T('arquivos faltando'))) : '');
      const marca = (b, f) => { let v = false; b.addEventListener('click', () => { v = !v; b.setAttribute('aria-pressed', String(v)); f(v); }); return b; }, B = (i, t, f) => ui().botaoIcone(i, t, f || (() => {}));
      fer.append(ui().botao({ texto: T('Frente'), tam: 'p', tipo: 'quieto', fazer: () => ver('frente') }), ui().botao({ texto: T('Lado'), tam: 'p', tipo: 'quieto', fazer: () => ver('lado') }), ui().botao({ texto: T('Cima'), tam: 'p', tipo: 'quieto', fazer: () => ver('cima') }), B('alvo', T('Enquadrar'), () => ver('livre')), el('span.vz-risco'), marca(B('sincronizar', T('Girar sozinho')), v => { gira = v; pedir(); }), marca(B('camadas', T('Mostrar a malha')), comArame), marca(B('grade', T('Esconder o chão')), v => { s.grade.visible = !v; pedir(); }));
      if (m.clipes.length) { mistura = new TR.AnimationMixer(m.obj); const b = B('pausar', T('Pausar a animação'), () => { tocando.paused = !tocando.paused; b.replaceChildren(CA.icone(tocando.paused ? 'tocar' : 'pausar', 18)); }), tocar = i => { tocando?.stop(); tocando = mistura.clipAction(m.clipes[i]); tocando.play(); }; tocar(0); fer.append(el('span.vz-risco'), b); if (m.clipes.length > 1) fer.append(ui().selecao({ rotulo: T('Animação'), rotuloOculto: true, opcoes: m.clipes.map((c, i) => ({ valor: String(i), nome: c.name || T('Animação ') + (i + 1) })), valor: '0', aoMudar: v => tocar(+v) })); }
      const raio = new TR.Raycaster(), marcarAqui = () => { const L = () => [palco.clientWidth, palco.clientHeight], mundo = p => { const [l, a] = L(), v = p.clone().project(s.cam); return [(v.x + 1) / 2 * l, (1 - v.y) / 2 * a]; }, r = CA.marcar.ligar(palco, { girar: true, lugar: T('Ex.: o que é esta parte?'), aoSair: () => ctl.removeEventListener('change', acompanha), fixar: (x, y) => { const [l, a] = L(); raio.setFromCamera(new TR.Vector2(x / l * 2 - 1, 1 - y / a * 2), s.cam); return raio.intersectObject(m.obj, true)[0]?.point || null; }, onde: mundo, foto: async () => { R.render(s.cena, s.cam); const c = document.createElement('canvas'); c.width = R.domElement.width; c.height = R.domElement.height; c.getContext('2d').drawImage(R.domElement, 0, 0); return c; },
        explicar: async l => l.map(q => { const a = q.ancoras.filter(Boolean).map(p => m.obj.worldToLocal(p.clone())), n = v => +v.toFixed(2), f = k => `${n(Math.min(...a.map(p => p[k])))} a ${n(Math.max(...a.map(p => p[k])))}`; return q.tipo === 'ponto' ? `no modelo ${arq.nome}, em x ${n(a[0].x)}, y ${n(a[0].y)}, z ${n(a[0].z)}, nas unidades do arquivo.` : `no modelo ${arq.nome}, x de ${f('x')}, y de ${f('y')}, z de ${f('z')}, nas unidades do arquivo.`; }) }); const acompanha = () => r.repintar(); ctl.addEventListener('change', acompanha); };
      barra.prepend(ui().botao({ texto: T('Marcar'), icone: 'alvo', tam: 'p', fazer: marcarAqui }), ui().botao({ texto: T('Perguntar'), icone: 'conversa', tam: 'p', fazer: async () => { const b = await foto(), n = arq.nome.replace(/\.[^.]+$/, ''); if (CA.casca && !document.querySelector('#fio:not([hidden])')) CA.casca.mostrarConversa(); CA.compositor.adicionarParte({ tipo: 'arquivo', mime: 'text/plain', nome: n + ' (medidas).txt', texto: textoDe(arq.nome, d).split('\n').slice(0, -1).join('\n'), tamanho: 300 }); await CA.anexos.adicionar([new File([b], n + '.png', { type: 'image/png' })], 'visor'); if (CA.amb.celular) CA.casca.palco.fechar(); CA.compositor.focar(); } }));
      arq.extras = [{ nome: T('Salvar foto do modelo'), icone: 'camera', fazer: async () => U.baixar(arq.nome.replace(/\.[^.]+$/, '') + '.png', await foto()) }, m.dados.formato !== 'STL' && d.tri && { nome: T('Baixar em STL, para imprimir'), icone: 'baixar', fazer: () => { const v = new TR.STLExporter().parse(m.obj, { binary: true }); U.baixar(arq.nome.replace(/\.[^.]+$/, '') + '.stl', new Blob([v], { type: 'model/stl' })); } }, m.dados.formato !== 'GLB' && { nome: T('Baixar em GLB, para jogo e site'), icone: 'baixar', fazer: async () => { const v = await new TR.GLTFExporter().parseAsync(m.obj, { binary: true, animations: m.clipes }); U.baixar(arq.nome.replace(/\.[^.]+$/, '') + '.glb', new Blob([v], { type: 'model/gltf-binary' })); } }].filter(Boolean);
      palco.addEventListener('keydown', e => { const p = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, -.15], ArrowDown: [0, .15] }[e.key]; if (p) { e.preventDefault(); const v = s.cam.position, r = v.length(), a = Math.atan2(v.x, v.z) + p[0], b = Math.min(1.5, Math.max(-1.5, Math.asin(v.y / r) - p[1])); v.set(Math.sin(a) * Math.cos(b) * r, Math.sin(b) * r, Math.cos(a) * Math.cos(b) * r); ctl.update(); pedir(); } else if (e.key === '+' || e.key === '=') { s.cam.position.multiplyScalar(.88); pedir(); } else if (e.key === '-') { s.cam.position.multiplyScalar(1.14); pedir(); } else if (e.key === '0') ver('livre'); });
      if (!CA.amb.calmo) { const alvo = s.cam.position.clone(), t0 = performance.now(), entra = t => { if (morto) return; const k = Math.min(1, (t - t0) / 620), v = 1 - Math.pow(1 - k, 3); s.cam.position.copy(alvo).multiplyScalar(1.5 - .5 * v); pedir(); if (k < 1) requestAnimationFrame(entra); }; requestAnimationFrame(entra); }
      limpar = () => { cancelAnimationFrame(id); ob.disconnect(); ctl.dispose(); soltarObj(m.obj); m.soltar(); R.dispose(); R.forceContextLoss?.(); };
    })();
    return () => { morto = true; limpar(); };
  }

  /* ---------- os outros tipos ---------- */
  function painelImagem(caixa, barra, arq) {
    const u = URL.createObjectURL(arq.blob), im = el('img', { src: u, alt: arq.nome, draggable: 'false' }), area = el('div.vz-img', { tabindex: 0, role: 'group', 'aria-label': arq.nome }, im), pct = el('button.vz-pct', { type: 'button', 'aria-label': T('Voltar ao tamanho da tela'), onclick: () => por(1, 0, 0) }, '100%'), info = el('div.vz-info'); let z = 1, x = 0, y = 0; const dedos = new Map(); let d0 = 0, z0 = 1;
    const por = (nz, nx = x, ny = y) => { z = Math.min(12, Math.max(1, nz)); x = z === 1 ? 0 : nx; y = z === 1 ? 0 : ny; im.style.transform = `translate(${x}px,${y}px) scale(${z})`; pct.textContent = Math.round(z * 100) + '%'; area.classList.toggle('perto', z > 1); }, em = (f, cx, cy) => { const r = area.getBoundingClientRect(), a = cx - r.left - r.width / 2, b = cy - r.top - r.height / 2, n = Math.min(12, Math.max(1, z * f)), k = n / z; por(n, a - (a - x) * k, b - (b - y) * k); };
    area.addEventListener('wheel', e => { e.preventDefault(); im.classList.remove('macio'); em(Math.exp(-e.deltaY * .0022), e.clientX, e.clientY); }, { passive: false }); area.addEventListener('dblclick', e => { im.classList.add('macio'); z > 1 ? por(1) : em(2.5, e.clientX, e.clientY); });
    area.addEventListener('pointerdown', e => { area.setPointerCapture?.(e.pointerId); dedos.set(e.pointerId, e); im.classList.remove('macio'); if (dedos.size === 2) { const [a, b] = [...dedos.values()]; d0 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); z0 = z; } });
    area.addEventListener('pointermove', e => { const a = dedos.get(e.pointerId); if (!a) return; dedos.set(e.pointerId, e); if (dedos.size === 1 && z > 1) por(z, x + e.clientX - a.clientX, y + e.clientY - a.clientY); else if (dedos.size === 2 && d0) { const [p, q] = [...dedos.values()], d = Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY); em(z0 * d / d0 / z, (p.clientX + q.clientX) / 2, (p.clientY + q.clientY) / 2); } }); for (const n of ['pointerup', 'pointercancel']) area.addEventListener(n, e => dedos.delete(e.pointerId));
    im.addEventListener('load', () => info.replaceChildren(el('strong', `${im.naturalWidth} × ${im.naturalHeight}`), el('span', U.tamanho(arq.blob.size)))); const B = (i, t, f) => ui().botaoIcone(i, t, f), macio = f => () => { im.classList.add('macio'); por(z * f); }; caixa.append(el('div.vz', area, info, el('div.vz-fer', B('menos', T('Diminuir'), macio(1 / 1.4)), pct, B('mais', T('Aumentar'), macio(1.4))))); return () => URL.revokeObjectURL(u);
  }
  function painelMidia(caixa, barra, arq, tipo) { const u = URL.createObjectURL(arq.blob); caixa.append(el('div.vz.vz-midia', tipo === 'video' ? el('video', { src: u, controls: true, playsInline: true }) : el('div.vz-som', CA.icone('musica', 40), el('strong', arq.nome), el('audio', { src: u, controls: true })), arq.texto ? el('div.vz-texto', arq.texto) : null)); return () => URL.revokeObjectURL(u); }
  function painelPdf(caixa, barra, arq) {
    const u = URL.createObjectURL(new Blob([arq.blob], { type: 'application/pdf' })), da = navigator.pdfViewerEnabled !== false && !CA.amb.celular, corpo = el('div.vz-corpo'), folha = () => corpo.replaceChildren(el('iframe.vz-pdf', { src: u, title: arq.nome })), texto = () => corpo.replaceChildren(el('div.vz-texto', { tabindex: 0 }, arq.texto || T('Este PDF não tem texto para mostrar.')));
    caixa.append(el('div.vz.vz-doc', arq.texto && da ? el('div.vz-abas', ui().escolha({ rotulo: T('Ver'), rotuloOculto: true, tam: 'p', opcoes: [{ valor: 'p', nome: T('Páginas') }, { valor: 't', nome: T('Texto lido') }], valor: 'p', aoMudar: v => v === 'p' ? folha() : texto() })) : null, corpo)); da ? folha() : corpo.replaceChildren(el('div.vz-aviso', el('span', T('Este navegador não mostra PDF dentro da página.')), ui().botao({ texto: T('Abrir o PDF'), tam: 'p', fazer: () => { window.open(u, '_blank', 'noopener'); } })), el('div.vz-texto', arq.texto || '')); return () => setTimeout(() => URL.revokeObjectURL(u), 60000);
  }
  function painelFonte(caixa, barra, arq) {
    const nome = 'visor-' + U.uid('f'), alvo = el('div.vz-fonte', { style: { fontFamily: `"${nome}"` } }, el('p', { style: { fontSize: '64px' } }, T('Aa Çç Ãã 123')), ...[40, 28, 20, 16].map(t => el('p', { contenteditable: 'true', spellcheck: 'false', style: { fontSize: t + 'px' } }, T('Pão quente sai às 6 da manhã')))); caixa.append(el('div.vz.vz-doc', alvo)); let f; arq.blob.arrayBuffer().then(b => { f = new FontFace(nome, b); return f.load(); }).then(() => document.fonts.add(f), () => alvo.replaceChildren(ui().vazio({ titulo: T('Não abriu'), texto: T('Este arquivo de fonte está com problema.') }))); return () => { if (f) document.fonts.delete(f); };
  }
  function comLinhas(t, lang) { const code = el('code.hljs'), H = window.hljs; if (H && t.length < 150000 && H.getLanguage(lang)) code.innerHTML = H.highlight(t, { language: lang, ignoreIllegals: true }).value; else code.textContent = t.slice(0, 2e6); return el('div.pj-codigo', { tabindex: 0 }, el('pre.pj-linhas', { 'aria-hidden': 'true' }, Array.from({ length: Math.min(t.split('\n').length, 30000) }, (_, i) => i + 1).join('\n')), el('pre', code)); }
  function painelTexto(caixa, barra, arq, doc) { caixa.append(el('div.vz.vz-doc', doc ? el('p.vz-aviso', T('Aqui aparece só o texto. Para ver o desenho da página, baixe o arquivo.')) : null, doc ? el('div.vz-texto', { tabindex: 0 }, arq.texto) : comLinhas(arq.texto, ext(arq.nome)))); barra.prepend(ui().botaoIcone('copiar', T('Copiar'), (e, b) => ui().copiar(arq.texto, b))); }

  async function abrir(arq) {
    arq = { companhia: [], ...arq }; const n = arq.nome || 'arquivo', m = arq.mime || arq.blob?.type || ''; if (!arq.blob && arq.texto != null && !arq.doc) arq.blob = new Blob([arq.texto], { type: 'text/plain' });
    const que = e3d(n) || /^model\//.test(m) ? '3d' : /pdf/i.test(m) || /\.pdf$/i.test(n) ? 'pdf' : /^image\//.test(m) || IMG.test(n) ? 'imagem' : /^video\//.test(m) || VID.test(n) ? 'video' : /^audio\//.test(m) || AUD.test(n) ? 'audio' : FON.test(n) ? 'fonte' : 'texto';
    if (que === 'texto') {
      if (arq.texto == null && arq.blob) { if (arq.blob.size > 8e6) return ui().aviso(T('Este arquivo é grande demais para mostrar como texto.')); const t = await arq.blob.text(); if (t.slice(0, 4000).includes('\0')) return ui().aviso(T`Ainda não sei mostrar ${n}. Dá para baixar e abrir no programa dele.`, { acao: { texto: T('Baixar'), fazer: () => U.baixar(n, arq.blob) } }); arq.texto = t; }
      const l = ext(n), t = !arq.doc && CA.palcoCodigo?.tipoDe?.(l, arq.texto); if (t && t !== 'js') { CA.palcoCodigo.abrirCodigo(arq.texto, l, { nome: n }); return true; }
    }
    CA.casca.palco.abrir({ id: 'visor', titulo: n, montar(caixa, barra) {
      const cheia = ui().botaoIcone('crescer', T('Tela cheia'), () => { const a = caixa.firstElementChild; if (document.fullscreenElement) return document.exitFullscreen(); if (!a?.requestFullscreen) return ui().aviso(T('Este navegador não abre em tela cheia. Use o botão de aumentar o painel.')); a.requestFullscreen().catch(() => ui().aviso(T('O navegador não deixou abrir em tela cheia.'))); });
      const mais = ui().botaoIcone('mais-opcoes', T('Mais opções'), () => { ui().menu(mais, [{ nome: T('Baixar o arquivo'), icone: 'baixar', fazer: () => U.baixar(n, arq.blob || arq.texto) }, ...(arq.extras || []), { nome: T('Abrir outro arquivo'), icone: 'pasta-aberta', fazer: escolher }], { alinhar: 'fim' }); }); barra.append(cheia, mais);
      return { '3d': painel3d, pdf: painelPdf, imagem: painelImagem, video: (a, b, c) => painelMidia(a, b, c, 'video'), audio: (a, b, c) => painelMidia(a, b, c, 'audio'), fonte: painelFonte, texto: (a, b, c) => painelTexto(a, b, c, arq.doc) }[que](caixa, barra, arq);
    } }); return true;
  }
  const deParte = p => { const t = atob(p.dados), r = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) r[i] = t.charCodeAt(i); return new Blob([r], { type: p.mime || 'application/octet-stream' }); };
  async function abrirParte(p) {
    if (!p.dados && !p.texto) await CA.conversas?.hidratar?.([p]); else if (!p.dados && p.ref) await CA.conversas?.hidratar?.([p]); const blob = p.dados ? deParte(p) : null, n = p.nome || (p.tipo === 'imagem' ? T('Imagem.png') : p.tipo === 'audio' ? T('Áudio') : T('Arquivo')); if (e3d(n) && !blob) return ui().aviso(T('Este modelo era grande demais para guardar na conversa. Abra o arquivo de novo pelo botão de mais.'));
    return abrir({ nome: n, mime: p.mime, blob, texto: p.tipo === 'imagem' || e3d(n) ? undefined : p.texto, doc: !TEXTUAL.test(n) && !/pdf|^audio|^image|^video|^model/.test(p.mime || '') && p.texto != null && !/^text\/(html|css|csv|markdown|javascript)/.test(p.mime || '') });
  }
  async function escolher() { const fs = await U.escolherArquivo({ varios: true }); if (fs?.length) abrirArquivos(fs); }
  function abrirArquivos(fs) { fs = [...fs]; const f = fs.find(x => e3d(x.name)) || fs[0]; return abrir({ nome: f.name, mime: f.type, blob: f, companhia: fs.filter(x => x !== f) }); }

  CA.ferramentasCompositor.registrar({ id: 'abrir-ao-lado', nome: T('Abrir ao lado, sem enviar'), icone: 'palco', descricao: T('3D, PDF, vídeo, fonte, código'), ordem: 11, fazer: escolher });
  CA.comandos.registrar({ id: 'abrir-arquivo', nome: T('Abrir um arquivo ao lado'), icone: 'palco', grupo: T('Arquivos'), termos: '3d modelo stl glb obj pdf visualizar', fazer: escolher });
  CA.blocosCodigo.registrar({ id: 'ver-3d', nome: T('Ver em 3D'), icone: 'caixa', principal: true, ordem: 9, quando: (l, c) => /^(obj|stl|ply|gltf)$/.test(l) || (l === 'json' && /"asset"\s*:\s*\{[^}]*"version"/.test(c.slice(0, 4000))), fazer: (c, l) => abrir({ nome: 'modelo.' + (l === 'json' ? 'gltf' : l), blob: new Blob([c]), companhia: [] }) });
  CA.aoIniciar(function visor() { const antes = CA.anexos?.ver; if (!antes) return; CA.anexos.ver = (p, o = {}) => { if (!p || p.lendo || o.extras || o.lista || (p.tipo === 'imagem' && window.innerWidth < 1000)) return antes(p, o); return abrirParte(p); }; }, 90);
  CA.visor = { abrir, abrirParte, abrirArquivos, escolher, e3d, resumo3d, tres, comLinhas, _: { carregarModelo, montarCena, textoDe } };
})(window.CA);
