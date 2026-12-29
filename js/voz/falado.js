/* Murmelyn: o jeito de falar. O texto da legenda fica como foi escrito; só o que vai para a voz é reescrito,
   para que "14h30", "25 °C" ou "3 x 4" não saiam como letras soltas.
     CA.voz.falado(texto, idioma) -> texto pronto para o leitor */
'use strict';
(function (CA) {
  const V = CA.voz = CA.voz || {};
  const hora = (h, m, L) => {
    const hh = +h, mm = +(m || 0);
    return hh + (hh === 1 ? L.hora : L.horas) + (mm ? L.e + mm : '');
  };
  /* A ordem importa: o que é mais específico vem primeiro. */
  const LINGUAS = {
    pt: {
      hora: ' hora', horas: ' horas', e: ' e ',
      trocas: [
        [/(\d)\s*°\s*C\b/g, '$1 graus Celsius'], [/(\d)\s*°\s*F\b/g, '$1 graus Fahrenheit'], [/(\d)\s*°(?![\p{L}\d])/gu, '$1 graus'],
        [/(\d)\s*km\/h\b/gi, '$1 quilômetros por hora'], [/(\d)\s*m\/s²/g, '$1 metros por segundo ao quadrado'], [/(\d)\s*m\/s\b/g, '$1 metros por segundo'],
        [/(\d)\s*km²/g, '$1 quilômetros quadrados'], [/(\d)\s*m²/g, '$1 metros quadrados'], [/(\d)\s*m³/g, '$1 metros cúbicos'], [/(\d)\s*cm²/g, '$1 centímetros quadrados'],
        [/(\d)\s*km\b/g, '$1 quilômetros'], [/(\d)\s*cm\b/g, '$1 centímetros'], [/(\d)\s*mm\b/g, '$1 milímetros'], [/(\d)\s*kg\b/g, '$1 quilos'], [/(\d)\s*mg\b/g, '$1 miligramas'], [/(\d)\s*ml\b/gi, '$1 mililitros'],
        [/(\d)\s*GB\b/g, '$1 gigabytes'], [/(\d)\s*MB\b/g, '$1 megabytes'], [/(\d)\s*ms\b/g, '$1 milissegundos'],
        [/(\d)\s*²(?!\p{L})/gu, '$1 ao quadrado'], [/(\d)\s*³(?!\p{L})/gu, '$1 ao cubo'], [/√\s*(\d+)/g, 'raiz quadrada de $1'],
        [/(\d)\s*[×✕]\s*(?=\d)/g, '$1 vezes '], [/(\d)\s+x\s+(?=\d)/g, '$1 vezes '], [/(\d)\s*÷\s*(?=\d)/g, '$1 dividido por '],
        [/(?<=[\p{L}\d)])\s+\+\s+(?=\d)/gu, ' mais '], [/(\d)\+(?=\d)/g, '$1 mais '], [/(\d)\s+[-−]\s+(?=\d+\s*=)/g, '$1 menos '], [/\s*≠\s*/g, ' diferente de '], [/\s*≥\s*/g, ' maior ou igual a '], [/\s*≤\s*/g, ' menor ou igual a '],
        [/\s*[≈~]\s*(?=\d|R\$)/g, ' cerca de '], [/(?<=[\d\p{L})])\s*=\s*(?=[\d\p{L}(-])/gu, ' igual a '],
        [/(\d)\s*[–—]\s*(?=\d)/g, '$1 a '], [/\b1\/2\b|½/g, 'meio'], [/¼/g, 'um quarto'], [/¾/g, 'três quartos'],
        [/\bvs\.?(?!\p{L})/giu, 'contra'], [/\betc\.(?=\s+\p{Ll}|\s*[,;)])/gu, 'etcétera'], [/\betc\./gi, 'etcétera.'], [/\bp\.\s?ex\.|\bex\.:/gi, 'por exemplo'],
        [/\bn[º°]\s*/gi, 'número '], [/\baprox\./gi, 'aproximadamente'], [/\bvocê\(s\)/gi, 'vocês']
      ]
    },
    en: { hora: " o'clock", horas: " o'clock", e: ' and ', trocas: [[/(\d)\s*°\s*C\b/g, '$1 degrees Celsius'], [/(\d)\s*km\/h\b/gi, '$1 kilometers per hour'], [/(\d)\s*[×✕]\s*(?=\d)/g, '$1 times '], [/\bvs\.?(?!\p{L})/giu, 'versus'], [/\s*≈\s*/g, ' about ']] },
    es: { hora: ' hora', horas: ' horas', e: ' y ', trocas: [[/(\d)\s*°\s*C\b/g, '$1 grados Celsius'], [/(\d)\s*km\/h\b/gi, '$1 kilómetros por hora'], [/(\d)\s*[×✕]\s*(?=\d)/g, '$1 por '], [/\bvs\.?(?!\p{L})/giu, 'contra'], [/\s*≈\s*/g, ' cerca de ']] }
  };
  V.falado = function (texto, idioma) {
    const curto = String(idioma || 'pt').slice(0, 2).toLowerCase(), L = LINGUAS[curto];
    let t = String(texto || ''); if (!L) return t;
    if (curto === 'pt') t = t.replace(/\b([01]?\d|2[0-3])h([0-5]\d)?(?![\p{L}\d])/gu, (_, h, m) => hora(h, m, L));
    for (const [de, para] of L.trocas) t = t.replace(de, para);
    return t;
  };
})(window.CA);
