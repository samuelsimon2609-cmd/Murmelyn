// Confere os projetos de comunidade/projetos e escreve comunidade/indice.json e o que vai dentro do app.
// Uso: node comunidade/juntar.mjs [pasta do app]
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const AQUI = path.dirname(fileURLToPath(import.meta.url)), DIR = path.join(AQUI, 'projetos'), APP = process.argv[2] || (fs.existsSync(path.join(AQUI, '../app/js')) ? path.join(AQUI, '../app') : path.join(AQUI, '..'));
const CHAVE = /(sk-[\w-]{16,}|AIza[\w-]{30,}|gsk_\w{20,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|PRIVATE KEY)/, ESCONDIDA = /[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]|[\u{e0000}-\u{e007f}]/u;
const erros = [], projetos = [], ids = new Set();
for (const f of fs.readdirSync(DIR).filter(f => f.endsWith('.json')).sort()) {
  const ruim = t => erros.push(`${f}: ${t}`), bruto = fs.readFileSync(path.join(DIR, f), 'utf8'); let p; try { p = JSON.parse(bruto); } catch (e) { ruim('o JSON não abre: ' + e.message); continue; }
  if (p.tipo !== 'murmelyn-projeto' || p.versao !== 1) ruim('tipo precisa ser "murmelyn-projeto" e versao, 1'); if (!/^[a-z0-9-]{3,60}$/.test(p.id || '')) ruim('id: só letras minúsculas, números e hífen'); if (ids.has(p.id)) ruim('id repetido'); ids.add(p.id);
  if (f !== p.id + '.murmelyn.json') ruim(`o nome do arquivo precisa ser ${p.id}.murmelyn.json`); for (const c of ['nome', 'resumo', 'licenca']) if (typeof p[c] !== 'string' || !p[c].trim()) ruim('falta ' + c); if (!/^[a-z]{2,3}$/.test(p.idioma || '')) ruim('idioma: código como pt, en ou es');
  if (bruto.length > 400000) ruim('passa de 400 KB'); if (CHAVE.test(bruto)) ruim('parece ter uma chave de acesso'); if (ESCONDIDA.test(bruto)) ruim('tem letra invisível'); if (!(p.instrucoes || p.assistentes?.length || p.prompts?.length || p.habilidades?.length || p.arquivos?.length)) ruim('está vazio'); projetos.push(p);
}
if (erros.length) { console.error(erros.join('\n')); process.exit(1); }
fs.writeFileSync(path.join(AQUI, 'indice.json'), JSON.stringify({ tipo: 'murmelyn-galeria', versao: 1, projetos }, null, 1) + '\n');
if (fs.existsSync(path.join(APP, 'js'))) fs.writeFileSync(path.join(APP, 'js', 'comunidade-inicial.js'), `/* Gerado por comunidade/juntar.mjs a partir de comunidade/projetos. Não edite aqui. */\nwindow.CA = window.CA || {};\nCA.comunidadeInicial = ${JSON.stringify(projetos)};\n`);
console.log(`${projetos.length} projetos conferidos`);
