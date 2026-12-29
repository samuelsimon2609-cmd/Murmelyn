// Pedidos falados: só a frase inteira conta, e cada um muda o ajuste certo.
import assert from 'assert'; import { abrir } from './ambiente.mjs';
const { CA, erros } = await abrir({ so: ['js/nucleo.js', 'js/voz/estilos.js'] });
const P = CA.voz.pedidos, E = CA.voz.estilos, tipo = f => P.ler(f)?.tipo || null;
for (const [f, t] of [['Fala mais devagar.', 'lento'], ['mais rápido, por favor', 'rapido'], ['Pode falar um pouco mais alto?', 'alto'], ['abaixa o volume', 'baixo'], ['Repete.', 'repetir'], ['pode repetir o que você disse', 'repetir'],
  ['seja mais breve', 'curta'], ['respostas mais detalhadas', 'detalhada'], ['desliga o microfone', 'mudo'], ['modo professor', 'estilo'], ['ativa o modo entrevista', 'estilo']]) assert.equal(tipo(f), t, f);
for (const f of ['o trem anda mais devagar que o carro?', 'por que o som fica mais alto na água', 'repete a tabuada do sete', 'explica o modo professor', 'me ajuda a falar mais devagar em público', '']) assert.equal(P.ler(f), null, f);
P.fazer({ tipo: 'lento' }); assert.equal(CA.prefs.get('voz.velocidade'), .85); P.fazer({ tipo: 'ritmo-normal' }); assert.equal(CA.prefs.get('voz.velocidade'), 1);
assert.equal(E.instrucao(), ''); P.fazer(P.ler('modo professor')); assert.equal(E.atual().id, 'professor'); assert.match(E.instrucao(), /professor/); E.definir('nada'); assert.equal(E.atual().id, 'natural');
P.fazer({ tipo: 'curta' }); assert.match(E.instrucao(), /duas frases/);
assert.deepEqual(erros, []); console.log('estilos ok');
