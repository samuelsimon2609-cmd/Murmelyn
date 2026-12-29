// Junta tudo em arquivo-unico/murmelyn.html e em saida/murmelyn.zip. Uso: npm run montar
import fs from 'fs'; import path from 'path'; import { execSync } from 'child_process';
const APP = new URL('../', import.meta.url).pathname.slice(0, -1), S = APP + '/saida'; fs.mkdirSync(S, { recursive: true }); fs.mkdirSync(APP + '/arquivo-unico', { recursive: true });
const ler = p => fs.readFileSync(path.join(APP, p), 'utf8'), b64 = p => fs.readFileSync(path.join(APP, p)).toString('base64');
fs.writeFileSync(APP + '/js/funcoes/codlyn-ponte.js', '/* Gerado de ponte/codlyn-ponte.mjs por npm run montar. Não editar. */\nwindow.CA.codlynPonte = ' + JSON.stringify(ler('ponte/codlyn-ponte.mjs')) + ';\n');
let h = ler('index.html'); const faltam = [];
h = h.replace(/<link rel="stylesheet" href="([^"]+)">\n?/g, (m, f) => { if (!fs.existsSync(path.join(APP, f))) { faltam.push(f); return ''; } const c = ler(f).replace(/url\(\.\.\/fontes\/([\w-]+\.woff2)\)/g, (_, n) => `url(data:font/woff2;base64,${b64('fontes/' + n)})`); return `<style data-de="${f}">\n${c}\n</style>\n`; });
h = h.replace(/<link rel="apple-touch-icon"[^>]*>\n?/, '');
h = h.replace(/<link rel="icon"[^>]*>/, () => fs.existsSync(APP + '/icone.svg') ? `<link rel="icon" href="data:image/svg+xml;base64,${b64('icone.svg')}" type="image/svg+xml">` : '').replace(/<link rel="manifest"[^>]*>\n?/, '');
h = h.replace(/(<script src="js\/nucleo\.js"><\/script>)/, (m) => '<script type="text/plain" id="lib-tres">' + ler('js/lib/tres.min.js') + '</script>\n' + m);
h = h.replace(/(<script src="js\/nucleo\.js"><\/script>)/, (m) => '<script type="text/plain" id="lib-manifold">' + ler('js/lib/manifold.min.js') + '</script>\n' + m);
h = h.replace(/<script src="([^"]+)"><\/script>/g, (m, f) => { if (!fs.existsSync(path.join(APP, f))) { faltam.push(f); return ''; } const c = ler(f).replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--').replace(/\/\/# sourceMappingURL=.*$/gm, ''); return `<script data-de="${f}">\n${c}\n</script>`; });
// as licenças pedem que o aviso acompanhe cada cópia, então vão dentro do arquivo único
const LIC = APP + '/licencas', avisos = ['LEIA.txt', ...fs.readdirSync(LIC).filter(f => f !== 'LEIA.txt').sort()].map(f => `===== ${f} =====\n${fs.readFileSync(path.join(LIC, f), 'utf8').trim()}`).join('\n\n').replace(/<\/script/gi, '<\\/script');
if (!h.includes('</body>')) throw new Error('sem fim de body'); { const i = h.lastIndexOf('</body>'); h = h.slice(0, i) + `<script type="text/plain" id="licencas">\n${avisos}\n</script>\n` + h.slice(i); }
fs.writeFileSync(S + '/murmelyn.html', h); fs.copyFileSync(S + '/murmelyn.html', APP + '/arquivo-unico/murmelyn.html');
// confere cada script como ficou dentro do HTML
const tmp = S + '/confere'; fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp); let ruins = 0;
for (const [i, m] of [...h.matchAll(/<script data-de="([^"]+)">\n([\s\S]*?)\n<\/script>/g)].entries()) { const a = `${tmp}/${i}.js`; fs.writeFileSync(a, m[2]); try { execSync(`node --check ${a}`, { stdio: 'pipe' }); } catch (e) { ruins++; console.log('ERRO', m[1], String(e.stderr).slice(0, 400)); } }
fs.rmSync(tmp, { recursive: true });
// pasta e zip
const P = S + '/murmelyn'; fs.rmSync(P, { recursive: true, force: true }); fs.mkdirSync(P); for (const n of ['index.html', 'css', 'js', 'fontes', 'icones-app', 'icone.svg', 'manifesto.webmanifest', 'sw.js', 'licencas', 'ponte', 'LICENSE', 'TERMOS.md', 'PRIVACIDADE.md', 'THIRD-PARTY-NOTICES.md', 'LEIA-ME.txt', 'DESIGN.md']) fs.cpSync(path.join(APP, n), path.join(P, n), { recursive: true });
fs.rmSync(S + '/murmelyn.zip', { force: true });
execSync(`python3 -c "import shutil;shutil.make_archive('${S}/murmelyn','zip','${S}','murmelyn')"`);
console.log('scripts com erro:', ruins, '| zip:', (fs.statSync(S + '/murmelyn.zip').size / 1024 | 0) + ' KB');
console.log('único:', (fs.statSync(S + '/murmelyn.html').size / 1024 | 0) + ' KB', 'faltam:', faltam.join(' ') || 'nada');
