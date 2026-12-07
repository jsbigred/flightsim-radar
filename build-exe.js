// Packs everything into dist/Flight Sim Radar.zip: one exe (Node built in) and the setup guide.
const { execFileSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path');
const esbuild = require('esbuild');

process.chdir(__dirname);
const DIR = 'dist/Flight Sim Radar', EXE = path.join(DIR, 'Flight Sim Radar.exe'), ZIP = 'dist/Flight Sim Radar.zip';
fs.rmSync('dist', { recursive: true, force: true });
fs.mkdirSync(DIR, { recursive: true });
esbuild.buildSync({ entryPoints: ['server.js'], bundle: true, platform: 'node', target: 'node24', outfile: 'dist/bundle.js' });
fs.writeFileSync('dist/sea.json', JSON.stringify({ main: 'dist/bundle.js', output: 'dist/sea.blob', disableExperimentalSEAWarning: true,
  assets: Object.fromEntries(['index.html', 'icon.png', 'map.json'].map((f) => [f, 'public/' + f])) }));
execFileSync(process.execPath, ['--experimental-sea-config', 'dist/sea.json'], { stdio: 'inherit' });
fs.copyFileSync(process.execPath, EXE);
execFileSync(process.execPath, [require.resolve('postject/dist/cli.js'), EXE, 'NODE_SEA_BLOB', 'dist/sea.blob', '--sentinel-fuse', 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2'], { stdio: 'inherit' });
fs.copyFileSync('SETUP.txt', path.join(DIR, 'SETUP.txt'));
execFileSync('powershell', ['-NoProfile', '-Command', `Compress-Archive -Path '${DIR}' -DestinationPath '${ZIP}' -Force`]);
console.log(`${ZIP}: ${(fs.statSync(ZIP).size / 1e6).toFixed(0)} MB`);
