import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { abrir } from './ambiente.mjs';
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), le = f => fs.readFileSync(path.join(R, f), 'utf8');
const T = []; const t = (n, f) => T.push([n, f]);
t('sobre: mostra privacidade, marcas e licenças', async () => {
  const { CA, d } = await abrir(), c = d.createElement('div'), a = CA.ajustes.get('sobre');
  assert.ok(a); a.montar(c); assert.match(c.textContent, /independente/); assert.match(c.textContent, /outro país/); assert.match(c.textContent, /MIT/);
});
t('licenças: toda peça listada tem o texto junto', () => {
  const n = le('THIRD-PARTY-NOTICES.md'); for (const m of n.matchAll(/\]\((licencas\/[\w-]+\.txt)\)/g)) assert.ok(le(m[1]).length > 300, m[1]);
  for (const f of fs.readdirSync(path.join(R, 'fontes'))) assert.ok(!/source/i.test(f), f);
  assert.ok(!/gsap/i.test(le('index.html') + le('README.md') + le('README.en.md') + le('licencas/LEIA.txt'))); assert.match(le('licencas/fonte-leitura-serif.txt'), /Reserved Font Name/);
});
let ruim = 0; for (const [n, f] of T) { try { await f(); console.log('ok', n); } catch (e) { ruim++; console.log('FALHA', n, e.message); } } process.exit(ruim ? 1 : 0);
