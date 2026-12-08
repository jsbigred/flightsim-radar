// Packs everything into dist/Flight Sim Radar.zip: one exe (Node built in) and the setup guide.
const { execFileSync } = require('node:child_process'), crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path');
const esbuild = require('esbuild');

process.chdir(__dirname);

// The Node inside the exe, which is what its security updates depend on. To update: newest v24 at nodejs.org/dist, sha256 of win-x64/node.exe from its SHASUMS256.txt.
const NODE = { version: 'v24.23.0', sha256: '1a86b01b32f129527aaf4226c334a8f75a0d318fd021c9f05112f3b8bac08c25' };
async function getNode() {
  const to = `cache/node-${NODE.version}.exe`, ok = (b) => crypto.createHash('sha256').update(b).digest('hex') === NODE.sha256;
  if (!fs.existsSync(to) || !ok(fs.readFileSync(to))) {
    const body = Buffer.from(await (await fetch(`https://nodejs.org/dist/${NODE.version}/win-x64/node.exe`)).arrayBuffer());
    if (!ok(body)) throw new Error('the Node download does not match its checksum');
    fs.mkdirSync('cache', { recursive: true });
    fs.writeFileSync(to, body);
  }
  return path.resolve(to);
}

// Node's own exe, with our icon and name. Done before the program goes in, which also invalidates Node's signature.
async function brand(node, to) {
  const { NtExecutable, NtExecutableResource, Data, Resource } = await import('resedit');
  const exe = NtExecutable.from(fs.readFileSync(node), { ignoreCert: true }), res = NtExecutableResource.from(exe);
  const [group] = Resource.IconGroupEntry.fromEntries(res.entries), [info] = Resource.VersionInfo.fromEntries(res.entries);
  Resource.IconGroupEntry.replaceIconsForResource(res.entries, group.id, group.lang, Data.IconFile.from(fs.readFileSync('icon.ico')).icons.map((i) => i.data));
  for (const lang of info.getAllLanguagesForStringValues()) info.setStringValues(lang, { FileDescription: 'Flight Sim Radar', ProductName: 'Flight Sim Radar', InternalName: 'Flight Sim Radar', OriginalFilename: 'Flight Sim Radar.exe' });
  info.outputToResourceEntries(res.entries);
  res.outputResource(exe);
  fs.writeFileSync(to, Buffer.from(exe.generate()));
}

(async () => {
const DIR = 'dist/Flight Sim Radar', EXE = path.join(DIR, 'Flight Sim Radar.exe'), ZIP = 'dist/Flight Sim Radar.zip';
const node = await getNode();
fs.rmSync('dist', { recursive: true, force: true });
fs.mkdirSync(DIR, { recursive: true });
esbuild.buildSync({ entryPoints: ['server.js'], bundle: true, platform: 'node', target: 'node24', outfile: 'dist/bundle.js' });
fs.writeFileSync('dist/sea.json', JSON.stringify({ main: 'dist/bundle.js', output: 'dist/sea.blob', disableExperimentalSEAWarning: true,
  // The program can't start other programs or load add-ons, and settings on the PC (NODE_OPTIONS) can't slip code into it.
  execArgv: ['--permission', '--allow-fs-read=*', '--allow-fs-write=*'], execArgvExtension: 'none',
  assets: Object.fromEntries(['index.html', 'icon.png', 'map.json'].map((f) => [f, 'public/' + f])) }));
execFileSync(node, ['--experimental-sea-config', 'dist/sea.json'], { stdio: 'inherit' });
await brand(node, EXE);
execFileSync(process.execPath, [require.resolve('postject/dist/cli.js'), EXE, 'NODE_SEA_BLOB', 'dist/sea.blob', '--sentinel-fuse', 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2'], { stdio: 'inherit' });
for (const f of ['SETUP.txt', 'Put on Desktop.bat']) fs.copyFileSync(f, path.join(DIR, f));
execFileSync('powershell', ['-NoProfile', '-Command', `Compress-Archive -Path '${DIR}' -DestinationPath '${ZIP}' -Force`]);
const sum = crypto.createHash('sha256').update(fs.readFileSync(ZIP)).digest('hex');
fs.writeFileSync('dist/SHA256.txt', `${sum}  Flight.Sim.Radar.zip
${crypto.createHash('sha256').update(fs.readFileSync(EXE)).digest('hex')}  Flight Sim Radar.exe (inside the zip)
`);
console.log(`${ZIP}: ${(fs.statSync(ZIP).size / 1e6).toFixed(0)} MB`);
})();
