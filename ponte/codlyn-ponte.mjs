#!/usr/bin/env node
// Ponte do Codlyn: deixa o Murmelyn, aberto no navegador, ler, gravar e rodar comandos nesta pasta do seu computador.
//
//   node codlyn-ponte.mjs              usa a pasta em que você está
//   node codlyn-ponte.mjs ../loja      usa outra pasta
//   node codlyn-ponte.mjs --porta 4600
//
// Só atende este computador (127.0.0.1) e só quem mandar a senha que ela mostra ao abrir. A senha muda a cada vez.
// Quem decide se um comando roda é você, no Murmelyn. Feche com Ctrl+C: tudo que ela abriu para junto.
import http from 'node:http'; import path from 'node:path'; import fs from 'node:fs'; import crypto from 'node:crypto'; import { spawn, spawnSync } from 'node:child_process';

const args = process.argv.slice(2), op = { porta: 4519, pasta: '.' };
for (let i = 0; i < args.length; i++) { if (args[i] === '--porta') op.porta = Number(args[++i]); else if (!args[i].startsWith('-')) op.pasta = args[i]; }
const PASTA = path.resolve(op.pasta), WIN = process.platform === 'win32', VERSAO = 1, MAX_CORPO = 256 * 1024, MAX_SAIDA = 400 * 1024, MAX_PROCESSOS = 20;
if (!fs.existsSync(PASTA) || !fs.statSync(PASTA).isDirectory()) { console.error('Essa pasta não existe: ' + PASTA); process.exit(1); }
if (!Number.isInteger(op.porta) || op.porta < 0 || op.porta > 65535) { console.error('A porta precisa ser um número até 65535.'); process.exit(1); }
const SENHA = crypto.randomBytes(18).toString('base64url'), resumo = s => crypto.createHash('sha256').update(String(s)).digest();
const certa = s => crypto.timingSafeEqual(resumo(s), resumo(SENHA));

const processos = new Map(); let conta = 0;
function matar(p) {
  if (p.fim !== null || !p.filho.pid) return;
  if (WIN) { spawnSync('taskkill', ['/pid', String(p.filho.pid), '/T', '/F'], { windowsHide: true }); return; }
  const grupo = sinal => { try { process.kill(-p.filho.pid, sinal); } catch { /* já saiu */ } };
  grupo('SIGTERM'); setTimeout(() => { if (p.fim === null) grupo('SIGKILL'); }, 2000).unref();
}
function rodar(comando) {
  const env = { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1', PAGER: 'cat', GIT_PAGER: 'cat', GIT_TERMINAL_PROMPT: '0' };
  const filho = spawn(comando, { cwd: PASTA, shell: true, detached: !WIN, windowsHide: true, env, stdio: ['ignore', 'pipe', 'pipe'] });
  const p = { id: 'p' + ++conta, comando, filho, saida: '', cortou: 0, fim: null, inicio: Date.now(), ouvintes: new Set() };
  const entra = t => { p.saida += t; if (p.saida.length > MAX_SAIDA) { p.cortou += p.saida.length - MAX_SAIDA; p.saida = p.saida.slice(-MAX_SAIDA); } for (const f of p.ouvintes) f({ tipo: 'saida', texto: t }); };
  for (const s of [filho.stdout, filho.stderr]) { s.setEncoding('utf8'); s.on('data', entra); }
  const acabou = codigo => { if (p.fim !== null) return; p.fim = codigo; for (const f of p.ouvintes) f({ tipo: 'fim', codigo }); p.ouvintes.clear(); };
  filho.on('error', e => { entra(String(e.message) + '\n'); acabou(127); }); filho.on('close', (c, s) => acabou(c ?? (s ? 128 : 1)));
  processos.set(p.id, p); for (const [id, x] of processos) if (processos.size > MAX_PROCESSOS && x.fim !== null) processos.delete(id);
  return p;
}
/* Arquivos: nada fora da pasta, nem por atalho (link) que aponte para outro lugar. */
const RAIZ = fs.realpathSync(PASTA), MAX_ARQUIVO = 8 * 1024 * 1024;
function dentro(c) {
  const p = path.resolve(RAIZ, String(c || '.')), ok = x => x === RAIZ || x.startsWith(RAIZ + path.sep); if (!ok(p) || String(c).includes('\0')) throw new Error('fora');
  let existe = p; while (!fs.existsSync(existe) && existe !== RAIZ) existe = path.dirname(existe); if (!ok(fs.realpathSync(existe))) throw new Error('fora');
  try { if (fs.lstatSync(p).isSymbolicLink() && !fs.existsSync(p)) throw new Error('fora'); } catch (e) { if (e.message === 'fora') throw e; }      // link quebrado: gravar nele criaria algo lá fora
  return p;
}
const resumoDe = p => ({ id: p.id, comando: p.comando, rodando: p.fim === null, codigo: p.fim, ms: Date.now() - p.inicio });

function corpo(req, max = MAX_CORPO) {
  return new Promise((ok, no) => { let t = ''; req.setEncoding('utf8'); req.on('data', d => { t += d; if (t.length > max) { no(new Error('grande')); req.destroy(); } }); req.on('end', () => { try { ok(t ? JSON.parse(t) : {}); } catch { no(new Error('json')); } }); req.on('error', no); });
}
const servidor = http.createServer(async (req, res) => {
  const cab = { 'Access-Control-Allow-Origin': req.headers.origin || '*', Vary: 'Origin', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  const json = (status, o) => { res.writeHead(status, { ...cab, 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(o)); };
  // um site com nome próprio apontando para 127.0.0.1 não passa daqui
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host || '')) return json(403, { erro: 'endereco' });
  if (req.method === 'OPTIONS') { res.writeHead(204, { ...cab, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Private-Network': 'true', 'Access-Control-Max-Age': '600' }); return res.end(); }
  if (!certa((/^Bearer (.+)$/.exec(req.headers.authorization || '') || [])[1] || '')) return json(401, { erro: 'senha' });
  try {
    const rota = req.method + ' ' + new URL(req.url, 'http://x').pathname;
    if (rota === 'GET /ola') return json(200, { ponte: 'codlyn', versao: VERSAO, pasta: path.basename(PASTA), arquivos: fs.readdirSync(PASTA).slice(0, 200), sistema: process.platform, node: process.version });
    if (rota === 'GET /processos') return json(200, { processos: [...processos.values()].map(resumoDe) });
    if (rota === 'POST /pasta') { const l = fs.readdirSync(dentro((await corpo(req)).caminho), { withFileTypes: true }).filter(d => d.isDirectory() || d.isFile()); return json(200, { itens: l.slice(0, 5000).map(d => [d.name, d.isDirectory() ? 1 : 0]) }); }
    if (rota === 'POST /ler') { const p = dentro((await corpo(req)).caminho), s = fs.existsSync(p) && fs.statSync(p); if (!s || !s.isFile()) return json(404, { erro: 'nao-existe' }); if (s.size > MAX_ARQUIVO) return json(413, { erro: 'grande', tamanho: s.size }); res.writeHead(200, { ...cab, 'Content-Type': 'application/octet-stream' }); return res.end(fs.readFileSync(p)); }
    if (rota === 'POST /gravar') { const b = await corpo(req, MAX_ARQUIVO * 2), p = dentro(b.caminho); if (typeof b.texto !== 'string' || p === RAIZ) return json(400, { erro: 'texto' }); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, b.texto); return json(200, { ok: true }); }
    if (rota === 'POST /apagar') { const p = dentro((await corpo(req)).caminho); if (!fs.existsSync(p) || !fs.statSync(p).isFile()) return json(404, { erro: 'nao-existe' }); fs.unlinkSync(p); return json(200, { ok: true }); }
    if (rota === 'POST /ver') { const p = processos.get((await corpo(req)).id); return p ? json(200, { ...resumoDe(p), saida: p.saida, cortou: p.cortou }) : json(404, { erro: 'processo' }); }
    if (rota === 'POST /parar') { const p = processos.get((await corpo(req)).id); if (!p) return json(404, { erro: 'processo' }); matar(p); return json(200, { ok: true }); }
    if (rota === 'POST /rodar') {
      const b = await corpo(req), comando = String(b.comando || '').trim(); if (!comando || comando.includes('\0')) return json(400, { erro: 'comando' });
      if ([...processos.values()].filter(p => p.fim === null).length >= MAX_PROCESSOS) return json(429, { erro: 'cheio' });
      const p = rodar(comando), prazo = Math.min(Math.max(Number(b.prazo) || 120000, 1000), 30 * 60000); console.log('› ' + comando);
      res.writeHead(200, { ...cab, 'Content-Type': 'application/x-ndjson; charset=utf-8' });
      const mandar = o => { if (!res.writableEnded) res.write(JSON.stringify(o) + '\n'); }; mandar({ tipo: 'inicio', id: p.id });
      let t = 0; const ouvir = o => { mandar(o); if (o.tipo === 'fim') { clearTimeout(t); res.end(); } }; p.ouvintes.add(ouvir); if (p.fim !== null) return ouvir({ tipo: 'fim', codigo: p.fim });
      // em segundo plano: manda o começo da saída e solta; o processo continua até alguém parar
      t = setTimeout(() => { if (b.fundo) { p.ouvintes.delete(ouvir); mandar({ tipo: 'fundo', id: p.id }); res.end(); } else { mandar({ tipo: 'prazo' }); matar(p); } }, b.fundo ? 2500 : prazo);
      res.on('close', () => { clearTimeout(t); p.ouvintes.delete(ouvir); if (!b.fundo) matar(p); }); return;
    }
    json(404, { erro: 'rota' });
  } catch (e) { if (!res.headersSent) json(400, { erro: e.message }); else res.end(); }
});
servidor.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `A porta ${op.porta} já está em uso. Feche a outra ponte ou use --porta 4600.` : e.message); process.exit(1); });
servidor.listen(op.porta, '127.0.0.1', () => {
  const porta = servidor.address().port;
  console.log(`\nPonte do Codlyn ligada\n  Pasta:  ${PASTA}\n  Código: ${porta}-${SENHA}\n\nCole o código no Murmelyn, em Codlyn, Terminal. Não passe esse código para ninguém.\nPara desligar: Ctrl+C\n`);
});
let saindo = false; const sair = () => { if (saindo) return; saindo = true; for (const p of processos.values()) matar(p); servidor.close(); setTimeout(() => process.exit(0), 2300); if (![...processos.values()].some(p => p.fim === null)) process.exit(0); };
process.on('SIGINT', sair); process.on('SIGTERM', sair); process.on('SIGHUP', sair);
