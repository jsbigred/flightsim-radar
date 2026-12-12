// Packs dist/Flight Sim Radar for Mac.zip. Runs on any computer: the Node inside is the official one, which Apple already trusts, so nothing here needs signing.
const crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const esbuild = require('esbuild');

process.chdir(__dirname);
// Keep the version the same as in build-exe.js. The sums are for the .tar.gz files, from SHASUMS256.txt at nodejs.org/dist.
const NODE = { version: 'v24.23.0', 'darwin-arm64': 'fceeebf57c1f4f18aa6aa92114e60e3a55fa8a31210fffac52a2886b24a957c6', 'linux-arm64': 'bf65da170e4379961830989f2ae8e56cc537797ff836568da955ea66a267a7fd' };
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
async function getNode(system) {
  const name = `node-${NODE.version}-${system}`, to = `cache/${name}.tar.gz`;
  if (!fs.existsSync(to) || sha(fs.readFileSync(to)) !== NODE[system]) {
    const body = Buffer.from(await (await fetch(`https://nodejs.org/dist/${NODE.version}/${name}.tar.gz`)).arrayBuffer());
    if (sha(body) !== NODE[system]) throw new Error('the Node download does not match its checksum');
    fs.mkdirSync('cache', { recursive: true });
    fs.writeFileSync(to, body);
  }
  const tar = zlib.gunzipSync(fs.readFileSync(to)), take = (want) => {
    for (let at = 0; at < tar.length - 512;) {
      const entry = tar.toString('utf8', at, at + 100).split('\0')[0], size = parseInt(tar.toString('utf8', at + 124, at + 136), 8) || 0;
      if (entry === `${name}/${want}`) return tar.subarray(at + 512, at + 512 + size);
      at += 512 + Math.ceil(size / 512) * 512;
    }
    throw new Error(want + ' is not in the Node download');
  };
  return { node: take('bin/node'), license: take('LICENSE') };
}

// A zip that keeps "this can be run", which zips made on Windows normally lose.
function zip(files) {
  const parts = [], index = [];
  let at = 0;
  for (const [name, body, run] of files) {
    const packed = zlib.deflateRawSync(body, { level: 9 }), n = Buffer.from(name), head = Buffer.alloc(26);
    head.writeUInt16LE(20, 0); head.writeUInt16LE(0x800, 2); head.writeUInt16LE(8, 4); head.writeUInt16LE(0x21, 8);   // dated 1 January 1980, so the same files always make the same zip
    head.writeUInt32LE(zlib.crc32(body), 10); head.writeUInt32LE(packed.length, 14); head.writeUInt32LE(body.length, 18); head.writeUInt16LE(n.length, 22);
    const end = Buffer.alloc(14);
    end.writeUInt32LE(((run ? 0o100755 : 0o100644) << 16) >>> 0, 6); end.writeUInt32LE(at, 10);
    parts.push(Buffer.from('PK\x03\x04'), head, n, packed);
    index.push(Buffer.from('PK\x01\x02'), Buffer.from([20, 3]), head, end, n);
    at += 30 + n.length + packed.length;
  }
  const list = Buffer.concat(index), tail = Buffer.alloc(22);
  tail.write('PK\x05\x06', 'latin1'); tail.writeUInt16LE(files.length, 8); tail.writeUInt16LE(files.length, 10); tail.writeUInt32LE(list.length, 12); tail.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, list, tail]);
}

const text = (f) => Buffer.from(fs.readFileSync(f, 'utf8').replaceAll('\r\n', '\n'));
// What's the same wherever it runs: [name, contents, can be run]
async function program(system, config) {
  const { node, license } = await getNode(system);
  const { outputFiles } = esbuild.buildSync({ entryPoints: ['server.js'], bundle: true, platform: 'node', target: 'node24', write: false });
  return [
    ['program/node', node, true],
    ['program/radar.js', Buffer.from(outputFiles[0].contents)],
    ['program/config.json', Buffer.from(JSON.stringify({ ...config, realPlanesNear: { name: 'Atlanta, GA', lat: 33.6407, lon: -84.4277 } }, null, 2) + '\n')],
    ['program/Node license.txt', license],
    ...['index.html', 'icon.png', 'map.json'].map((f) => ['program/public/' + f, fs.readFileSync(path.join('public', f))]),
  ];
}
module.exports = { program, text, sha };

if (require.main === module) (async () => {
  const DIR = 'Flight Sim Radar for Mac/', ZIP = 'dist/Flight Sim Radar for Mac.zip';
  const files = [['Start Radar.command', text('mac/Start Radar.command'), true], ['READ ME.txt', text('mac/READ-ME.txt')], ...await program('darwin-arm64', { port: 8765, onlyThisComputer: true })];
  fs.mkdirSync('dist', { recursive: true });
  fs.writeFileSync(ZIP, zip(files.map(([name, ...rest]) => [DIR + name, ...rest])));
  console.log(`${ZIP}: ${(fs.statSync(ZIP).size / 1e6).toFixed(0)} MB\n${sha(fs.readFileSync(ZIP))}`);
})();
