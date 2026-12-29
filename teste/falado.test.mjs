// O que vai para a voz: horas, medidas e contas saem como se fala.
import assert from 'assert'; import { abrir } from './ambiente.mjs';
const { CA, erros } = await abrir({ so: ['js/nucleo.js', 'js/voz/falado.js'] });
const f = (t, l = 'pt-BR') => CA.voz.falado(t, l);
for (const [de, para] of [
  ['A reunião é às 14h30.', 'A reunião é às 14 horas e 30.'], ['Abre às 1h.', 'Abre às 1 hora.'], ['Hoje faz 25 °C.', 'Hoje faz 25 graus Celsius.'],
  ['Vá a 80 km/h.', 'Vá a 80 quilômetros por hora.'], ['São 40 m² no total.', 'São 40 metros quadrados no total.'], ['3 x 4 = 12', '3 vezes 4 igual a 12'],
  ['5² + 2 = 27', '5 ao quadrado mais 2 igual a 27'], ['Demora 10–15 minutos.', 'Demora 10 a 15 minutos.'], ['Gatos vs. cães, etc.', 'Gatos contra cães, etcétera.'],
  ['O 2x fica igual.', 'O 2x fica igual.'], ['Pesa 3 kg e tem 2 GB.', 'Pesa 3 quilos e tem 2 gigabytes.'], ['Custa ~R$ 10.', 'Custa cerca de R$ 10.'], ['O nº 5.', 'O número 5.']
]) assert.equal(f(de), para, de);
assert.equal(f('It is 20 °C', 'en-US'), 'It is 20 degrees Celsius');
assert.equal(f('25 °C', 'ja-JP'), '25 °C');
assert.deepEqual(erros, []); console.log('falado ok');
