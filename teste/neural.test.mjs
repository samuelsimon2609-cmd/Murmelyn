// Voz realista: não aparece como pronta sem baixar, e o acabamento do som respeita tom, pausa e silêncio das pontas.
import assert from 'assert'; import { abrir } from './ambiente.mjs';
const { CA, erros } = await abrir(), N = CA.voz.neural, L = CA.voz.leitores; const seg = b => b.length / 2 / 1000;
assert.equal(N.situacao(), 'nada'); assert(!N.boa()); assert(!L.disponiveis().some(l => l.id === 'neural'));
const onda = new Float32Array(3000); for (let i = 1000; i < 2000; i++) onda[i] = Math.sin(i / 3) * .5;      // um segundo de som com um de silêncio em cada ponta
const normal = N._.acabar(onda, 1000, 1, 'Oi.'), agudo = N._.acabar(onda, 1000, 1.2, 'Oi.'), meio = N._.acabar(onda, 1000, 1, 'Oi'); assert(Math.abs(seg(normal) - 1.335) < .02, seg(normal)); assert(seg(agudo) < seg(normal)); assert(seg(meio) < seg(normal)); assert.equal(N._.acabar(new Float32Array(100), 1000, 1, 'a').length % 2, 0);
assert(N._.ARQUIVOS.every(a => a[0].startsWith('https://') || /^(onnx|voice_styles)\//.test(a[0]))); assert(/@\d+\.\d+\.\d+\//.test(N._.ARQUIVOS[0][0]), 'versão fixa'); new Function('(' + N._.OPERARIO.toString() + ')');
assert.deepEqual(erros, []); console.log('voz realista ok'); process.exit(0);
