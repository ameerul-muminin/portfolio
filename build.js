// Lists every picture in work/ so the book can lay it out. Run: node build.js
const fs = require('fs'), path = require('path')
function size(b) {
  if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)]
  if (b.toString('latin1', 0, 3) === 'GIF') return [b.readUInt16LE(6), b.readUInt16LE(8)]
  if (b.toString('latin1', 8, 12) === 'WEBP') {
    const k = b.toString('latin1', 12, 16)
    if (k === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1]
    if (k === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1] }
    return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]
  }
  for (let i = 2; i < b.length - 9; ) {
    if (b[i] !== 0xff) { i++; continue }
    const m = b[i + 1]
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]
    i += m === 0xff ? 1 : 2 + b.readUInt16BE(i + 2)
  }
  throw new Error('not a png, jpg, webp or gif')
}
const url = f => encodeURI(f).replace(/#/g, '%23').replace(/\?/g, '%3F')
const name = f => path.parse(f).name.replace(/^\d+[\s._-]*/, '')
const list = dir => fs.readdirSync(dir).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).flatMap(f => {
  const at = path.posix.join(dir, f)
  if (fs.statSync(at).isDirectory()) return [{ title: f.replace(/^\d+[\s._-]*/, ''), sheet: list(at) }]
  if (!/\.(png|jpe?g|webp|gif)$/i.test(f)) return []
  const [w, h] = size(fs.readFileSync(at))
  return [{ src: url(at), title: name(f), w, h }]
})
const out = {}
for (const dir of fs.readdirSync('work').sort()) {
  if (dir === 'code' || !fs.statSync('work/' + dir).isDirectory()) continue
  out[dir] = list('work/' + dir)
  console.log(dir, out[dir].length)
}
fs.writeFileSync('work.js', '// Made by build.js. Do not edit.\nconst WORK = ' + JSON.stringify(out, null, 1) + '\n')
