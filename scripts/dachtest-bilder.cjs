// Dachtest: 1-m-Raster über das Satellitenbild legen (zum Ausmessen) und 3D-Ansicht des Modells rendern.
// Aufruf: node scripts/dachtest-bilder.cjs raster | node scripts/dachtest-bilder.cjs 3d [http://localhost:3005]
const fs = require('fs'); const path = require('path'); const { chromium } = require('playwright');
const DIR = path.resolve('dachtest'); const mode = process.argv[2]; const base = process.argv[3] || 'http://localhost:3005';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const d of fs.readdirSync(DIR).filter((x) => /^\d+$/.test(x)).sort()) {
    const dir = path.join(DIR, d);
    if (mode === 'raster' && fs.existsSync(path.join(dir, 'satellit.png'))) {
      const daten = JSON.parse(fs.readFileSync(path.join(dir, 'daten.json')));
      const p = await b.newPage({ viewport: { width: 1280, height: 1280 } });
      const img = 'data:image/png;base64,' + fs.readFileSync(path.join(dir, 'satellit.png')).toString('base64');
      await p.setContent(`<body style=margin:0><canvas id=c width=1280 height=1280></canvas><script>
        const i=new Image(); i.onload=()=>{const c=document.getElementById('c').getContext('2d'); c.drawImage(i,0,0);
        const px=1/${daten.mPerPx}; // Bildpunkte pro Meter
        for(let k=-40;k<=40;k++){const x=640+k*px; c.strokeStyle=k%5?'rgba(255,255,255,.28)':'rgba(255,230,0,.8)'; c.lineWidth=k%5?1:2;
          c.beginPath();c.moveTo(x,0);c.lineTo(x,1280);c.stroke();c.beginPath();c.moveTo(0,x);c.lineTo(1280,x);c.stroke();
          if(k%5===0){c.fillStyle='#ffe600';c.font='bold 20px sans-serif';c.fillText(k+'m',x+3,22);c.fillText(-k+'m',3,x-3);}}
        c.fillStyle='red';c.beginPath();c.arc(640,640,6,0,7);c.fill(); document.title='fertig';}; i.src='${img}';</script>`);
      await p.waitForFunction(() => document.title === 'fertig');
      await p.screenshot({ path: path.join(dir, 'satellit-raster.png') }); await p.close();
    }
    if (mode === '3d' && fs.existsSync(path.join(dir, 'modell.json'))) {
      const bericht = fs.readFileSync(path.join(DIR, 'bericht.md'), 'utf8');
      const m = bericht.split('## ' + d + ' ')[1]?.match(/modell=([A-Za-z0-9_-]+)/);
      if (!m) continue;
      const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
      await p.goto(`${base}/dachplaner?modell=${m[1]}`); await p.waitForSelector('canvas'); await p.waitForTimeout(2500);
      await p.locator('.scene3d').screenshot({ path: path.join(dir, 'modell-3d.png') }); await p.close();
    }
  }
  await b.close();
})();
