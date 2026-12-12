// Packs dist/flight-sim-radar-pi.tar.gz for a 64-bit Raspberry Pi. Runs on any computer.
const fs = require('node:fs'), zlib = require('node:zlib');
const { program, text, sha } = require('./build-mac.js');

const DIR = 'flight-sim-radar-pi/', OUT = 'dist/flight-sim-radar-pi.tar.gz';
function tar(files) {
  const parts = [];
  for (const [name, body, run] of files) {
    const head = Buffer.alloc(512), put = (s, at) => head.write(s, at, 'latin1'), octal = (n, len) => n.toString(8).padStart(len, '0');
    put(DIR + name, 0); put(octal(run ? 0o755 : 0o644, 7), 100); put(octal(0, 7), 108); put(octal(0, 7), 116); put(octal(body.length, 11), 124);
    put(octal(315532800, 11), 136);                   // dated 1 January 1980, so the same files always make the same package
    put('        0', 148); put('ustar\0' + '00', 257);
    put(octal(head.reduce((a, b) => a + b), 6) + '\0', 148);
    parts.push(head, body, Buffer.alloc((512 - (body.length % 512)) % 512));
  }
  return Buffer.concat([...parts, Buffer.alloc(1024)]);
}

(async () => {
  const files = [['install.sh', text('pi/install.sh'), true], ['READ-ME.txt', text('pi/READ-ME.txt')], ...await program('linux-arm64', { port: 8080 })];
  fs.mkdirSync('dist', { recursive: true });
  fs.writeFileSync(OUT, zlib.gzipSync(tar(files), { level: 9 }));
  console.log(`${OUT}: ${(fs.statSync(OUT).size / 1e6).toFixed(0)} MB\n${sha(fs.readFileSync(OUT))}`);
})();
