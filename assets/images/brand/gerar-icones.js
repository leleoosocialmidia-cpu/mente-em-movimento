// Gera os PNG do ícone a partir de icone.svg via Edge headless (Windows). Uso: node assets/images/brand/gerar-icones.js
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = 'C:/Teste1/mente-em-movimento', img = root + '/assets/images';
const tmp = require('os').tmpdir() + '/icones-mm'; fs.mkdirSync(tmp, { recursive: true });
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const src = fs.readFileSync(img + '/brand/icone.svg', 'utf8');
const { PNG } = require(root + '/node_modules/pngjs');

function variant({ bg = true, scale = 1, loop = '#F6F4EF', dot = '#E0A381', size }) {
  let s = src.replace(/<!--[\s\S]*?-->\s*/g, '');
  if (!bg) s = s.replace(/<rect id="fundo"[^>]*\/>/, '');
  s = s.replace('stroke="#F6F4EF"', `stroke="${loop}"`).replace('fill="#E0A381"', `fill="${dot}"`);
  s = s.replace('<g id="simbolo">', `<g id="simbolo" transform="translate(512 512) scale(${scale}) translate(-512 -512)">`);
  return s.replace('width="1024" height="1024"', `width="${size}" height="${size}"`);
}
function render(name, opts, dest) {
  const svgFile = `${tmp}/${name}.svg`; fs.writeFileSync(svgFile, variant(opts));
  const html = `${tmp}/${name}.html`;
  fs.writeFileSync(html, `<html><body style="margin:0;background:transparent"><img src="${name}.svg" style="display:block"></body></html>`);
  const out = `${tmp}/${name}.png`;
  execFileSync(edge, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--default-background-color=00000000',
    `--window-size=${opts.size},${opts.size}`, `--screenshot=${out}`, 'file:///' + html], { stdio: 'ignore' });
  const p = PNG.sync.read(fs.readFileSync(out));
  if (p.width !== opts.size || p.height !== opts.size) throw new Error(`${name}: ${p.width}x${p.height}`);
  fs.copyFileSync(out, dest); console.log(name, p.width + 'x' + p.height);
}
render('icon', { size: 1024 }, img + '/icon.png');
render('favicon', { size: 48, scale: 1.15 }, img + '/favicon.png');
render('splash-icon', { size: 304, bg: false, scale: 1.3, loop: '#2D5B4E', dot: '#8A4527' }, img + '/splash-icon.png');
render('android-icon-foreground', { size: 432, bg: false, scale: 0.78 }, img + '/android-icon-foreground.png');
render('android-icon-monochrome', { size: 432, bg: false, scale: 0.78, loop: '#FFFFFF', dot: '#FFFFFF' }, img + '/android-icon-monochrome.png');
// fundo: só a cor da marca
const bgp = new PNG({ width: 432, height: 432 });
for (let i = 0; i < bgp.data.length; i += 4) bgp.data.set([0x2D, 0x5B, 0x4E, 255], i);
fs.writeFileSync(img + '/android-icon-background.png', PNG.sync.write(bgp)); console.log('android-icon-background 432x432');
// iOS (Icon Composer): só o símbolo, sem fundo; a cor de fundo fica no icon.json
fs.writeFileSync(root + '/assets/expo.icon/Assets/simbolo.svg', variant({ bg: false, size: 1024 }));
