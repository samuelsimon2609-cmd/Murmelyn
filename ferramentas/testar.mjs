// Roda todos os testes, alguns ao mesmo tempo, e mostra só o que falhou. Uso: npm test [parte do nome]
import fs from 'fs'; import os from 'os'; import { spawn } from 'child_process';
const pasta = new URL('../teste/', import.meta.url).pathname, filtro = process.argv[2] || '';
const fila = fs.readdirSync(pasta).filter(f => f.endsWith('.test.mjs') && f.includes(filtro)), total = fila.length; let ruins = 0;
const rodar = f => new Promise(ok => { let t = ''; const p = spawn(process.execPath, [pasta + f], { timeout: 170000 }); p.stdout.on('data', d => { t += d; }); p.stderr.on('data', d => { t += d; }); p.on('close', c => { console.log((c === 0 ? 'ok     ' : 'FALHOU ') + f); if (c !== 0) { ruins++; console.log(t.split('\n').slice(-25).join('\n')); } ok(); }); });
await Promise.all(Array.from({ length: Math.max(2, Math.min(4, os.cpus().length)) }, async () => { while (fila.length) await rodar(fila.shift()); }));
console.log(ruins ? `${ruins} de ${total} arquivos falharam` : `${total} arquivos de teste passaram`); process.exit(ruins ? 1 : 0);
