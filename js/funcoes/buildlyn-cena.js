/* Murmelyn: a mesa do Buildlyn. Desenha uma peça de js/funcoes/pecas.js numa tela, com câmera macia.

   const c = new CA.BuildlynCena(canvas, { cor, interativo, medidas, girar })
     c.por(solido, { imprimir })     troca a peça; imprimir faz ela nascer camada por camada, com o bico seguindo o contorno
     c.corte(z | null)               mostra a peça cortada na altura z, com o recheio
     c.vista('livre' | 'frente' | 'lado' | 'cima')   c.zoom(f)   c.opcao({ medidas, balancos, camadas, cor, girar })
     await c.foto(largura) -> Blob   c.destruir()

   Um só contexto WebGL serve para todas as telas da página, porque o navegador limita quantos podem existir: cada quadro
   é pintado nele e copiado. O laço só roda enquanto algo se mexe; parada, a peça não gasta bateria.
   Tudo em milímetros. Na peça, z é a altura; no mundo da cena, y é a altura. */
'use strict';
(function (CA) {
  const U = CA.util, lim = (v, a, b) => Math.min(b, Math.max(a, v)), macio = (dt, r) => 1 - Math.exp(-r * dt), VISTAS = { livre: [.72, .5], frente: [0, 0], lado: [Math.PI / 2, 0], cima: [0, 1.5] };
  let R = null, luz = null;
  function pintor(TR) {
    if (R) return R; R = new TR.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.toneMapping = TR.NeutralToneMapping; R.localClippingEnabled = true; R.shadowMap.enabled = true; R.shadowMap.type = 1;
    const pm = new TR.PMREMGenerator(R); luz = pm.fromScene(new TR.RoomEnvironment(), .04).texture; pm.dispose(); return R;
  }
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  function corDe(nome) { const x = corDe.x ||= document.createElement('canvas').getContext('2d', { willReadFrequently: true }); const v = getComputedStyle(document.documentElement).getPropertyValue(nome).trim() || '#888888'; if (/^#[0-9a-f]{6}$/i.test(v)) return rgb(v); if (!x) return [.5, .5, .5]; x.clearRect(0, 0, 1, 1); x.fillStyle = v; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map(n => n / 255); }

  /* quina viva fica viva, curva fica lisa: a normal de cada ponto junta só as faces quase no mesmo plano */
  function normais(pos) {
    const n = pos.length / 9, f = new Float32Array(n * 3), por = new Map(), s = new Float32Array(pos.length), chave = i => Math.round(pos[i] * 500) + ',' + Math.round(pos[i + 1] * 500) + ',' + Math.round(pos[i + 2] * 500), ks = new Array(n * 3);
    for (let t = 0; t < n; t++) { const i = t * 9, ax = pos[i + 3] - pos[i], ay = pos[i + 4] - pos[i + 1], az = pos[i + 5] - pos[i + 2], bx = pos[i + 6] - pos[i], by = pos[i + 7] - pos[i + 1], bz = pos[i + 8] - pos[i + 2]; f[t * 3] = ay * bz - az * by; f[t * 3 + 1] = az * bx - ax * bz; f[t * 3 + 2] = ax * by - ay * bx; for (let k = 0; k < 3; k++) { const c = ks[t * 3 + k] = chave(i + k * 3), l = por.get(c); l ? l.push(t) : por.set(c, [t]); } }
    for (let t = 0; t < n; t++) { const fx = f[t * 3], fy = f[t * 3 + 1], fz = f[t * 3 + 2], m = Math.hypot(fx, fy, fz) || 1; for (let k = 0; k < 3; k++) { let x = 0, y = 0, z = 0; for (const o of por.get(ks[t * 3 + k])) { const ox = f[o * 3], oy = f[o * 3 + 1], oz = f[o * 3 + 2], q = Math.hypot(ox, oy, oz) || 1; if ((fx * ox + fy * oy + fz * oz) / (m * q) > .8) { x += ox; y += oy; z += oz; } } const q = Math.hypot(x, y, z) || 1, i = t * 9 + k * 3; s[i] = x / q; s[i + 1] = y / q; s[i + 2] = z / q; } }
    return s;
  }
  function tubo(TR, r1, r2, h, n = 20) { const p = []; for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, b = (i + 1) / n * 2 * Math.PI, A = [Math.cos(a), Math.sin(a)], B = [Math.cos(b), Math.sin(b)]; p.push(A[0] * r1, A[1] * r1, 0, B[0] * r1, B[1] * r1, 0, B[0] * r2, B[1] * r2, h, A[0] * r1, A[1] * r1, 0, B[0] * r2, B[1] * r2, h, A[0] * r2, A[1] * r2, h, 0, 0, h, A[0] * r2, A[1] * r2, h, B[0] * r2, B[1] * r2, h); } const g = new TR.BufferGeometry(), a = new Float32Array(p); g.setAttribute('position', new TR.BufferAttribute(a, 3)); g.setAttribute('normal', new TR.BufferAttribute(normais(a), 3)); return g; }

  class Cena {
    constructor(tela, { cor = '#4d8a68', interativo = true, medidas = false, girar = false, chao = true, folga = 0 } = {}) {
      Object.assign(this, { tela, x: tela.getContext('2d'), op: { medidas, girar, balancos: false, camadas: true, cor }, yaw: .72, pitch: .5, dist: 1, alvo: { yaw: .72, pitch: .5, dist: 1 }, vy: 0, vp: 0, r: 0, c: [0, 0, 0], z: null, medA: 0, balA: 0, solido: null, imp: null, id: 0, antes: 0, morta: false, comChao: chao, folga });
      this.quadro = this.quadro.bind(this); this.ob = new ResizeObserver(() => this.pedir()); this.ob.observe(tela);
      this.soltas = [CA.bus.on('pref:tema', () => setTimeout(() => { this.tinta(); this.pedir(); }, 60)), CA.bus.on('pref:destaque', () => setTimeout(() => { this.tinta(); this.pedir(); }, 60))];
      if (interativo) this.ligarDedo();
    }
    async preparar() {
      if (this.pronta) return this.pronta;
      return this.pronta = CA.visor.tres().then(TR => {
        this.TR = TR; pintor(TR); const s = this.cena = new TR.Scene(); s.environment = luz; s.environmentIntensity = .62; this.cam = new TR.PerspectiveCamera(30, 1, .1, 5000);
        this.sol = new TR.DirectionalLight(0xffffff, 2.1); this.sol.castShadow = true; this.sol.shadow.mapSize.set(1024, 1024); this.sol.shadow.radius = 7; this.sol.shadow.bias = -.0004; this.contra = new TR.DirectionalLight(0xffffff, .55); s.add(this.sol, this.sol.target, this.contra, new TR.HemisphereLight(0xffffff, 0xb8c4bc, .5));
        this.eixo = new TR.Group(); this.eixo.rotation.x = -Math.PI / 2; s.add(this.eixo);
        /* o renderizador só copia a normal e a constante do plano de corte, então um objeto simples serve */
        this.plano = { normal: new TR.Vector3(0, -1, 0), constant: 1e6 };
        this.u = { uZ: { value: 1e6 }, uCam: { value: new TR.Vector3() }, uTampa: { value: new TR.Vector3() }, uAceso: { value: 0 }, uFaixa: { value: 1 }, uBrilho: { value: new TR.Color() }, uCamadas: { value: 1 }, uPasso: { value: .28 }, uBal: { value: 0 }, uAviso: { value: new TR.Color('#d9822b') }, uMalha: { value: 5 }, uR: { value: 50 }, uC: { value: new TR.Vector2() }, uLinha: { value: new TR.Vector3() }, uSombra: { value: .3 }, uChao: { value: 1 } };
        const comU = (m, chave, v, f) => { m.onBeforeCompile = p => { Object.assign(p.uniforms, this.u); p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vN0;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position; vN0=normal;'); p.fragmentShader = f(p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vN0; ' + v)); }; m.customProgramCacheKey = () => 'buildlyn-' + chave; return m; };
        this.mat = comU(new TR.MeshPhysicalMaterial({ color: this.op.cor, roughness: .58, metalness: 0, clearcoat: .12, clearcoatRoughness: .55, side: TR.DoubleSide, clippingPlanes: [this.plano], clipShadows: true }), 'peca',
          'uniform float uZ,uAceso,uFaixa,uCamadas,uPasso,uBal,uMalha; uniform vec3 uCam,uTampa,uBrilho,uAviso;', t => t
            .replace('#include <color_fragment>', '#include <color_fragment>\n{ float c=vP.z/uPasso, w=fwidth(c); diffuseColor.rgb*=1.-.13*uCamadas*(1.-smoothstep(.22,.7,w))*smoothstep(.5,1.,abs(fract(c)-.5)*2.); }\nif(vN0.z<-.72&&vP.z>.06) diffuseColor.rgb=mix(diffuseColor.rgb,uAviso,uBal*.9);')
            .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=uBrilho*uAceso*exp(-max(0.,uZ-vP.z)/uFaixa);')
            .replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif(!gl_FrontFacing){ vec3 d=vP-uCam; vec2 h=uCam.xy+d.xy*((uZ-uCam.z)/d.z); vec2 q=vec2(h.x+h.y,h.x-h.y)*.7071/uMalha; vec2 g=abs(fract(q-.5)-.5)/max(fwidth(q),vec2(1e-4)); float l=1.-min(min(g.x,g.y)/1.4,1.); gl_FragColor=vec4(mix(uTampa,uTampa*.62,l*.75),1.); }'));
        this.peca = new TR.Mesh(new TR.BufferGeometry(), this.mat); this.peca.castShadow = this.peca.receiveShadow = true; this.peca.visible = false;
        this.arestas = new TR.LineSegments(new TR.BufferGeometry(), new TR.LineBasicMaterial({ color: 0x0b1510, transparent: true, opacity: .3, clippingPlanes: [this.plano] })); this.arestas.visible = false;
        this.contorno = new TR.LineSegments(new TR.BufferGeometry(), new TR.LineBasicMaterial({ transparent: true, opacity: .95, depthTest: false })); this.contorno.visible = false; this.contorno.frustumCulled = false;
        const g = new TR.BufferGeometry(); g.setAttribute('position', new TR.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setAttribute('normal', new TR.BufferAttribute(new Float32Array(18).map((_, i) => i % 3 === 2 ? 1 : 0), 3));
        /* a mesa: quadrados de 10 mm, linha forte a cada 50, somem na distância; e a sombra da peça */
        this.chao = new TR.Mesh(g, comU(new TR.MeshStandardMaterial({ transparent: true, depthWrite: false }), 'mesa', 'uniform vec3 uLinha; uniform vec2 uC; uniform float uR,uSombra,uChao,uEsc; float bl(vec2 p,float k){ vec2 q=p/k, w=fwidth(q); vec2 g=abs(fract(q-.5)-.5)/max(w,vec2(1e-4)); return (1.-min(min(g.x,g.y),1.))*(1.-smoothstep(.18,.5,max(w.x,w.y))); }', t => t
          .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>')
          .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n{ vec2 p=vP.xy*uEsc; float d=length(p-uC)/uR, f=1.-smoothstep(.7,2.7,d); float l=max(bl(p,10.)*.2,bl(p,50.)*.42)*f, s=(1.-getShadowMask())*uSombra*(1.-smoothstep(1.4,2.6,d)); float a=l+s*(1.-l); gl_FragColor=vec4(mix(uLinha,vec3(.03,.06,.045),s/(a+1e-4)),a*uChao); }')));
        this.u.uEsc = { value: 1 }; this.chao.receiveShadow = true; this.chao.frustumCulled = false; this.chao.position.z = -.02; this.chao.visible = this.comChao;
        /* o bico: latão, um cone e um corpo */
        this.bico = new TR.Group(); const lat = new TR.MeshStandardMaterial({ color: 0xc39a55, roughness: .32, metalness: .85 }), aco = new TR.MeshStandardMaterial({ color: 0x9aa19d, roughness: .4, metalness: .7 }); const b1 = new TR.Mesh(tubo(TR, .12, .62, .9), lat), b2 = new TR.Mesh(tubo(TR, .62, .62, .55, 6), lat), b3 = new TR.Mesh(tubo(TR, .4, .4, 2.2), aco); b2.position.z = .9; b3.position.z = 1.45; this.bico.add(b1, b2, b3); this.bico.visible = false;
        this.eixo.add(this.peca, this.arestas, this.contorno, this.chao, this.bico); this.tinta(); return TR;
      });
    }
    tinta() {
      if (!this.cena) return; const ac = corDe('--acento-vivo'), l = corDe('--tinta-2'), esc = document.documentElement.dataset.tema === 'escuro' || (getComputedStyle(document.documentElement).colorScheme || '').includes('dark'); this.u.uLinha.value.set(...l); this.u.uSombra.value = esc ? .62 : .34; this.cena.environmentIntensity = esc ? .5 : .62;
      this.contorno.material.color.setRGB(...ac, this.TR.SRGBColorSpace); this.u.uBrilho.value.setRGB(...ac.map(v => Math.min(1, v * 1.25)), this.TR.SRGBColorSpace); this.mudarCor(this.op.cor); this.letra = { t: corDe('--tinta').map(v => Math.round(v * 255)), f: corDe('--sup').map(v => Math.round(v * 255)), fonte: getComputedStyle(document.body).fontFamily };
    }
    mudarCor(h) { this.op.cor = h; if (!this.mat) return; this.mat.color.set(h); this.u.uTampa.value.set(...rgb(h).map(v => Math.min(1, v * .72 + .3))); const claro = rgb(h).reduce((a, b) => a + b) / 3; this.arestas.material.color.set(claro < .28 ? 0xffffff : 0x0b1510); this.arestas.material.opacity = claro < .28 ? .22 : .3; }

    async por(s, { imprimir = false } = {}) {
      const TR = await this.preparar(); if (this.morta) return; const primeira = !this.solido; this.solido?.soltar?.(); this.solido = s; this.fatias = new Map();
      const g = new TR.BufferGeometry(); g.setAttribute('position', new TR.BufferAttribute(s.pos, 3)); g.setAttribute('normal', new TR.BufferAttribute(normais(s.pos), 3)); this.peca.geometry.dispose(); this.peca.geometry = g; this.peca.visible = true;
      this.arestas.geometry.dispose(); const comAresta = s.pos.length < 9 * 60000; this.arestas.geometry = comAresta ? new TR.EdgesGeometry(g, 32) : new TR.BufferGeometry(); this.arestas.visible = comAresta;
      this.eixo.position.y = -s.min[2]; this.alvoR = Math.hypot(...s.tam) / 2 || 1; this.alvoC = [0, 1, 2].map(i => i < 2 ? s.min[i] + s.tam[i] / 2 : s.tam[2] / 2); if (primeira || imprimir) { this.r = this.alvoR; this.c = this.alvoC.slice(); }
      this.u.uMalha.value = lim(this.alvoR / 9, 2, 9); this.u.uFaixa.value = this.alvoR * .05;
      if (this.z != null) this.corte(Math.min(this.z, s.tam[2]));
      if (imprimir && !CA.amb.calmo) { this.imp = { t: 0, dur: lim(1.5 + s.tam[2] / 90, 1.7, 2.8), camada: -1, pontos: [] }; this.z = null; if (primeira) { this.dist = 1.22; this.yaw = this.alvo.yaw - .7; } } else { this.imp = null; this.bico.visible = false; if (this.z == null) this.semCorte(); }
      this.pedir();
    }
    semCorte() { this.plano.constant = 1e6; this.u.uZ.value = 1e6; this.u.uAceso.value = 0; this.contorno.visible = false; }
    fatia(z) { const k = z.toFixed(2); let l = this.fatias.get(k); if (!l) { l = this.solido.fatia(z + this.solido.min[2]); this.fatias.set(k, l); if (this.fatias.size > 90) this.fatias.delete(this.fatias.keys().next().value); } return l; }
    cortarEm(z, brilho) {
      const s = this.solido, min = s.min[2]; this.plano.constant = z; this.u.uZ.value = z + min; this.u.uAceso.value = brilho; const l = z < s.tam[2] - .01 && s.pos.length < 9 * 90000 ? this.fatia(Math.max(.02, z)) : [], p = []; for (const q of l) for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; p.push(a[0], a[1], z + min, b[0], b[1], z + min); }
      this.contorno.geometry.dispose(); const g = new this.TR.BufferGeometry(); g.setAttribute('position', new this.TR.BufferAttribute(new Float32Array(p), 3)); this.contorno.geometry = g; this.contorno.visible = p.length > 0; return l;
    }
    corte(z) { this.imp = null; if (this.bico) this.bico.visible = false; this.z = z; if (!this.solido || !this.cena) return; if (z == null || z >= this.solido.tam[2] - .01) { this.z = null; this.semCorte(); } else this.cortarEm(z, 0); this.pedir(); }
    vista(v) { const [y, p] = VISTAS[v] || VISTAS.livre; let d = (y - this.alvo.yaw) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; this.alvo = { yaw: this.alvo.yaw + d, pitch: p, dist: 1 }; this.vy = this.vp = 0; if (CA.amb.calmo) { this.yaw = this.alvo.yaw; this.pitch = p; this.dist = 1; } this.pedir(); }
    zoom(f) { this.alvo.dist = lim(this.alvo.dist * f, .35, 2.6); this.pedir(); }
    opcao(o) { if (o.cor) this.mudarCor(o.cor); Object.assign(this.op, o); if (this.u) this.u.uCamadas.value = this.op.camadas ? 1 : 0; this.pedir(); }
    pedir() { if (!this.id && !this.morta && this.cena) { this.antes = performance.now(); this.id = requestAnimationFrame(this.quadro); } }

    quadro(agora) {
      this.id = 0; if (this.morta) return; if (!this.tela.isConnected) { if (this.viu) setTimeout(() => { if (!this.tela.isConnected) this.destruir(); }, 4000); return; } this.viu = true; if (!this.tela.clientWidth || !this.solido) return; const dt = Math.min(.05, Math.max(.001, (agora - this.antes) / 1000)), calmo = CA.amb.calmo, a = this.alvo; this.antes = agora; let mexe = false;
      if (this.op.girar && !this.dedos?.size && !calmo) { a.yaw += dt * .28; mexe = true; }
      if (!this.dedos?.size && (Math.abs(this.vy) > .01 || Math.abs(this.vp) > .01)) { a.yaw += this.vy * dt; a.pitch = lim(a.pitch + this.vp * dt, -1.2, 1.5); const f = Math.exp(-4.2 * dt); this.vy *= f; this.vp *= f; mexe = true; }
      const k = calmo ? 1 : macio(dt, 13), chega = (de, para, q = k) => { const n = de + (para - de) * q; if (Math.abs(para - n) > 1e-3 * Math.max(1, Math.abs(para))) { mexe = true; return n; } return para; };
      this.yaw = chega(this.yaw, a.yaw); this.pitch = chega(this.pitch, a.pitch); this.dist = chega(this.dist, a.dist, calmo ? 1 : macio(dt, 9)); const k2 = calmo ? 1 : macio(dt, 10); this.r = chega(this.r, this.alvoR, k2); this.c = this.c.map((v, i) => chega(v, this.alvoC[i], k2)); this.medA = chega(this.medA, this.op.medidas && !this.imp ? 1 : 0, calmo ? 1 : macio(dt, 11)); this.balA = chega(this.balA, this.op.balancos ? 1 : 0, calmo ? 1 : macio(dt, 11)); this.u.uBal.value = this.balA;
      if (this.imp) { this.imprimirQuadro(dt); mexe = true; }
      else if (this.apaga > 0) { this.apaga = Math.max(0, this.apaga - dt / .55); this.u.uAceso.value = this.apaga * .8; mexe = true; }
      this.pintar(); if (mexe && !document.hidden) this.id = requestAnimationFrame(this.quadro);
    }
    /* sobe devagar no começo, embala e assenta; o bico dá voltas no contorno de cada camada */
    imprimirQuadro(dt) {
      const i = this.imp, s = this.solido, H = s.tam[2]; i.t += dt / i.dur; const t = Math.min(1, i.t), p = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, n = 64, cam = Math.min(n, Math.ceil(p * n)), z = Math.max(H * .004, cam / n * H);
      if (cam !== i.camada) { i.camada = cam; const l = this.cortarEm(z, 1), maior = l.reduce((m, q) => q.length > (m?.length || 0) ? q : m, null); if (maior) { i.pontos = maior; let d = 0; i.metros = maior.map((q, j) => { const o = maior[(j + 1) % maior.length], a = d; d += Math.hypot(o[0] - q[0], o[1] - q[1]); return a; }); i.volta = d; } }
      if (i.pontos.length) { const d = (i.t * i.dur * i.volta * 2.6) % i.volta; let j = 0, b = i.pontos.length; while (b - j > 1) { const m = (j + b) >> 1; i.metros[m] <= d ? (j = m) : (b = m); } const q = i.pontos[j], o = i.pontos[(j + 1) % i.pontos.length], l = Math.hypot(o[0] - q[0], o[1] - q[1]) || 1, f = (d - i.metros[j]) / l; this.bico.visible = true; this.bico.scale.setScalar(this.r * .085); this.bico.position.set(q[0] + (o[0] - q[0]) * f, q[1] + (o[1] - q[1]) * f, z + s.min[2]); }
      if (i.t >= 1) { this.imp = null; this.bico.visible = false; this.semCorte(); this.apaga = 1; this.u.uZ.value = H + s.min[2]; this.contorno.visible = false; this.aoImprimir?.(); }
    }
    enquadrar(l, a) {
      const cam = this.cam, r = this.r * 1.1, c = this.c, m = cam.fov * Math.PI / 360; cam.aspect = l / a; const d = r / Math.sin(Math.min(m, Math.atan(Math.tan(m) * cam.aspect))) * this.dist, cp = Math.cos(this.pitch), V = this.TR.Vector3, al = this.mira ||= new V(); al.set(c[0], c[2], -c[1]);
      cam.position.set(al.x + Math.sin(this.yaw) * cp * d, al.y + Math.sin(this.pitch) * d, al.z + Math.cos(this.yaw) * cp * d); cam.near = Math.max(.1, d - r * 6); cam.far = d + r * 12; cam.updateProjectionMatrix(); cam.lookAt(al); cam.updateMatrixWorld();
      const L = this.sol, sr = r * 1.7; L.position.set(al.x + r * 1.5, al.y + r * 3.2, al.z + r * 1.9); L.target.position.copy(al); L.target.updateMatrixWorld(); const sc = L.shadow.camera; sc.left = sc.bottom = -sr; sc.right = sc.top = sr; sc.near = .1; sc.far = r * 9; sc.updateProjectionMatrix(); L.shadow.normalBias = r * .012; this.contra.position.set(al.x - r * 3, al.y + r, al.z - r * 2.4);
      this.u.uCam.value.set(cam.position.x, -cam.position.z, cam.position.y + (this.solido?.min[2] || 0)); this.u.uR.value = r; this.u.uC.value.set(c[0], c[1]); this.u.uEsc.value = r * 3; this.chao.scale.set(r * 3, r * 3, 1); this.chao.position.z = (this.solido?.min[2] || 0) - .02; this.u.uChao.value = lim((cam.position.y) / (r * .12), 0, 1);
    }
    /* folga: a barra flutua embaixo, então o meio da peça sobe para ela não ficar escondida */
    pintar() {
      const t = this.tela, dpr = Math.min(window.devicePixelRatio || 1, 2), l = Math.round(t.clientWidth * dpr), a = Math.round(t.clientHeight * dpr); if (!l || !a) return; if (t.width !== l || t.height !== a) { t.width = l; t.height = a; }
      this.enquadrar(l, a - this.folga * dpr); if (this.folga) { this.cam.setViewOffset(l, a - this.folga * dpr, 0, 0, l, a); this.cam.updateMatrixWorld(); } R.setSize(l, a, false); R.setClearColor(0, 0); R.render(this.cena, this.cam); this.x.clearRect(0, 0, l, a); this.x.drawImage(R.domElement, 0, 0, l, a, 0, 0, l, a); if (this.medA > .01) this.cotas(l, a, dpr); this.aoPintar?.();
    }
    /* cotas como em desenho técnico: linha afastada da peça, marcas nas pontas e o número no meio, sempre do lado de quem olha */
    cotas(l, a, dpr) {
      const s = this.solido, x = this.x, m = s.min, M = [0, 1, 2].map(i => m[i] + s.tam[i]), fora = this.r * .16, z0 = 0, V = this.TR.Vector3, v = this.pv ||= new V(), P = (px, py, pz) => { v.set(px, pz, -py).project(this.cam); return [(v.x + 1) / 2 * l, (1 - v.y) / 2 * a]; }, sx = Math.sin(this.yaw) > 0 ? 1 : -1, sy = Math.cos(this.yaw) > 0 ? -1 : 1, X = sx > 0 ? M[0] : m[0], Y = sy > 0 ? M[1] : m[1], [t0, t1, t2] = this.letra.t, [f0, f1, f2] = this.letra.f;
      const plano = Math.abs(this.pitch) < .12, deCima = this.pitch > 1.35, frente = plano && Math.abs(Math.sin(this.yaw)) < .3, lado = plano && Math.abs(Math.cos(this.yaw)) < .3, L = []; if (!lado) L.push([[m[0], Y + sy * fora, z0], [M[0], Y + sy * fora, z0], [0, sy, 0], s.tam[0]]); if (!frente) L.push([[X + sx * fora, m[1], z0], [X + sx * fora, M[1], z0], [sx, 0, 0], s.tam[1]]);
      if (!deCima) { const cx = Math.cos(this.yaw) * sx > Math.abs(Math.sin(this.yaw) * sy) ? 1 : -1; const ex = frente ? M[0] : lado ? X : (sy < 0 ? (sx > 0 ? m[0] : M[0]) : (sx > 0 ? m[0] : M[0])), ey = frente ? Y : lado ? m[1] : Y, dx = frente ? 1 : lado ? 0 : (ex === m[0] ? -1 : 1), dy = lado ? -1 : 0; void cx; L.push([[ex + dx * fora, ey + dy * fora, 0], [ex + dx * fora, ey + dy * fora, s.tam[2]], [dx, dy, 0], s.tam[2]]); }
      x.save(); x.globalAlpha = this.medA; x.lineWidth = 1.2 * dpr; x.strokeStyle = `rgba(${t0},${t1},${t2},.62)`; x.font = `500 ${12.5 * dpr}px ${this.letra.fonte}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      for (const [A, B, d, n] of L) { const p = P(...A), q = P(...B), tk = this.r * .045; x.beginPath(); x.moveTo(...p); x.lineTo(...q); for (const e of [A, B]) { x.moveTo(...P(e[0] - d[0] * tk * 2.4, e[1] - d[1] * tk * 2.4, e[2])); x.lineTo(...P(e[0] + d[0] * tk, e[1] + d[1] * tk, e[2])); } x.stroke(); const t = U.num(Math.round(n * 10) / 10) + ' mm', w = x.measureText(t).width + 12 * dpr, h = 20 * dpr, cx = lim((p[0] + q[0]) / 2, w / 2 + 2, l - w / 2 - 2), cy = lim((p[1] + q[1]) / 2, h, a - h); x.fillStyle = `rgba(${f0},${f1},${f2},.94)`; x.beginPath(); x.roundRect ? x.roundRect(cx - w / 2, cy - h / 2, w, h, 5 * dpr) : x.rect(cx - w / 2, cy - h / 2, w, h); x.fill(); x.fillStyle = `rgb(${t0},${t1},${t2})`; x.fillText(t, cx, cy + .5 * dpr); }
      x.restore();
    }
    ligarDedo() {
      const t = this.tela, D = this.dedos = new Map(); let ult = 0, abre = 0;
      const junto = () => { const [p, q] = [...D.values()]; return Math.hypot(p[0] - q[0], p[1] - q[1]); };
      t.addEventListener('pointerdown', e => { D.set(e.pointerId, [e.clientX, e.clientY]); t.setPointerCapture?.(e.pointerId); this.vy = this.vp = 0; ult = e.timeStamp; if (D.size === 2) abre = junto(); this.aoPegar?.(); this.pedir(); });
      t.addEventListener('pointermove', e => { const p = D.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; if (D.size === 2) { const n = junto(); this.zoom(abre / (n || 1)); abre = n; return; } const dt = Math.max(8, e.timeStamp - ult) / 1000; ult = e.timeStamp; this.alvo.yaw -= dx * .0095; this.alvo.pitch = lim(this.alvo.pitch + dy * .0095, -1.2, 1.5); const m = .55; this.vy = this.vy * (1 - m) + -dx * .0095 / dt * m; this.vp = this.vp * (1 - m) + dy * .0095 / dt * m; this.pedir(); });
      const solta = e => { if (!D.delete(e.pointerId)) return; if (e.timeStamp - ult > 90 || CA.amb.calmo) this.vy = this.vp = 0; this.vy = lim(this.vy, -9, 9); this.vp = lim(this.vp, -6, 6); this.pedir(); }; for (const n of ['pointerup', 'pointercancel']) t.addEventListener(n, solta);
      t.addEventListener('dblclick', () => this.vista('livre'));
      t.addEventListener('keydown', e => { const d = { ArrowLeft: [.22, 0], ArrowRight: [-.22, 0], ArrowUp: [0, .16], ArrowDown: [0, -.16] }[e.key]; if (d) { this.alvo.yaw += d[0]; this.alvo.pitch = lim(this.alvo.pitch + d[1], -1.2, 1.5); this.pedir(); } else if (e.key === '+' || e.key === '=') this.zoom(.85); else if (e.key === '-') this.zoom(1.18); else if (e.key === '0') this.vista('livre'); else return; e.preventDefault(); });
    }
    /* o ponto da peça sob a tela (px), em milímetros, com a direção da face. E o caminho de volta, para a marca acompanhar o giro */
    tocar(px, py) {
      const TR = this.TR, l = this.tela.clientWidth, a = this.tela.clientHeight; if (!TR || !this.solido || !l) return null; const rc = this.raio ||= new TR.Raycaster(); rc.setFromCamera(new TR.Vector2(px / l * 2 - 1, 1 - py / a * 2), this.cam); this.peca.updateMatrixWorld(true);
      const h = rc.intersectObject(this.peca, false).find(q => this.z == null || q.point.y <= this.z + .01); if (!h) return null; const p = this.peca.worldToLocal(h.point.clone()), n = h.face?.normal; return { p: [p.x, p.y, p.z], n: n ? [n.x, n.y, n.z] : [0, 0, 1] };
    }
    /* fora da peça: o ponto no plano do meio dela, de frente para a câmera */
    noAr(px, py) { const TR = this.TR, l = this.tela.clientWidth, a = this.tela.clientHeight; if (!TR || !this.solido) return null; const V = TR.Vector3, o = this.cam.position, d = new V(px / l * 2 - 1, 1 - py / a * 2, .5).unproject(this.cam).sub(o).normalize(), n = this.cam.getWorldDirection(new V()), t = this.mira.clone().sub(o).dot(n) / d.dot(n), p = this.peca.worldToLocal(o.clone().addScaledVector(d, t)); return { p: [p.x, p.y, p.z], n: [0, 0, 1], fora: true }; }
    projetar(p) { const v = new this.TR.Vector3(p[0], p[1], p[2]); this.peca.updateMatrixWorld(true); this.peca.localToWorld(v).project(this.cam); return [(v.x + 1) / 2 * this.tela.clientWidth, (1 - v.y) / 2 * this.tela.clientHeight]; }
    roda() { this.tela.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(lim(e.deltaY, -80, 80) * .0022)); }, { passive: false }); }
    async foto(l = 1400, a = 1050) { await this.preparar(); const m = this.medA; this.medA = 0; this.cam.clearViewOffset(); this.enquadrar(l, a); R.setSize(l, a, false); R.render(this.cena, this.cam); this.medA = m; const c = document.createElement('canvas'); c.width = l; c.height = a; c.getContext('2d').drawImage(R.domElement, 0, 0, l, a, 0, 0, l, a); this.pedir(); return new Promise(ok => c.toBlob(ok, 'image/png')); }
    destruir() { if (this.morta) return; this.morta = true; cancelAnimationFrame(this.id); this.ob.disconnect(); this.soltas.forEach(f => f?.()); this.solido?.soltar?.(); this.solido = null; for (const n of [this.peca, this.arestas, this.contorno, this.chao]) { n?.geometry.dispose(); n?.material.dispose(); } }
  }
  Cena.malha = (TR, s, cor) => { const g = new TR.BufferGeometry(); g.setAttribute('position', new TR.BufferAttribute(s.pos.slice(), 3)); g.setAttribute('normal', new TR.BufferAttribute(normais(s.pos), 3)); return new TR.Mesh(g, new TR.MeshStandardMaterial({ color: cor, roughness: .6 })); };
  CA.BuildlynCena = Cena;
})(window.CA);
