// What is printed in the book. Every page is drawn on a canvas, 4 wide by 3 high, in units of 1/100 page height.
export const W = 400 / 3, H = 100
const INK = '#111', PAPER = '#f7f2e7', RED = '#ee4a2c', TAU = Math.PI * 2

/* ---- images ---- */
const images = new Map()
export const image = src => images.get(src)?.done
export function load(src) {
  if (!images.has(src)) {
    const im = new Image(), e = { im, done: null }
    e.wait = new Promise(ok => { im.onload = () => { e.done = im; ok(im) }; im.onerror = () => ok(null) })
    images.set(src, e); im.src = src
  }
  return images.get(src).wait
}

/* ---- drawing ---- */
const font = (c, size, weight = 500) => { c.font = `${weight} ${size}px Mont, Helvetica, sans-serif`; c.letterSpacing = size > 8 ? `${-size * .04}px` : '0px' }
const hand = (c, size) => { c.font = `400 ${size}px Hand, cursive`; c.letterSpacing = '0px' }
function wrap(c, text, x, y, width, lead) {
  let line = ''
  for (const w of text.split(' ')) {
    const t = line ? line + ' ' + w : w
    if (line && c.measureText(t).width > width) { c.fillText(line, x, y); y += lead; line = w } else line = t
  }
  c.fillText(line, x, y)
  return y + lead
}

/* ---- chance, but the same every time ---- */
function dice(seed) { let a = seed * 2654435761 | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }

/* ---- paper: one tile of pulp and fibres, used for the colour and for the relief ---- */
const TILE = 512, UNIT = 12 // texels of the tile per page unit
const blank = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
const pulp = (() => {
  const roll = dice(7), sum = new Float32Array(TILE * TILE)
  for (const [n, k] of [[256, .5], [128, .36], [48, .3], [16, .26], [5, .3]]) { // smooth noise that wraps round
    const v = Float32Array.from({ length: n * n }, () => roll() - .5), S = n / TILE, at = []
    for (let i = 0; i < TILE; i++) { const p = i * S, a = Math.floor(p), f = p - a; at.push([a % n, (a + 1) % n, f * f * (3 - 2 * f)]) }
    for (let y = 0; y < TILE; y++) { const [y0, y1, fy] = at[y]; for (let x = 0; x < TILE; x++) { const [x0, x1, fx] = at[x], t = v[y0 * n + x0] * (1 - fx) + v[y0 * n + x1] * fx, u = v[y1 * n + x0] * (1 - fx) + v[y1 * n + x1] * fx; sum[y * TILE + x] += k * (t * (1 - fy) + u * fy) } }
  }
  const cv = blank(TILE, TILE), c = cv.getContext('2d'), d = c.createImageData(TILE, TILE)
  sum.forEach((v, i) => { const g = 128 + v * 120; d.data.set([g, g, g, 255], i * 4) }); c.putImageData(d, 0, 0)
  c.lineCap = 'round'
  for (let i = 0; i < 1100; i++) { // fibres
    const x = roll() * TILE, y = roll() * TILE, a = roll() * TAU, l = 5 + roll() * 20, b = a + (roll() - .5) * 1.6
    c.strokeStyle = roll() < .5 ? `rgba(70,70,70,${.05 + roll() * .13})` : `rgba(225,225,225,${.05 + roll() * .15})`; c.lineWidth = .5 + roll() * .8
    for (const X of [0, TILE, -TILE]) for (const Y of [0, TILE, -TILE]) { c.beginPath(); c.moveTo(x + X, y + Y); c.quadraticCurveTo(x + X + Math.cos(a) * l / 2, y + Y + Math.sin(a) * l / 2, x + X + Math.cos(b) * l, y + Y + Math.sin(b) * l); c.stroke() }
  }
  return cv
})()
function fibre(c, mode, alpha) { // lay the pulp over the whole page
  const k = c.canvas.width / W / UNIT, p = c.createPattern(pulp, 'repeat')
  c.save(); c.setTransform(k, 0, 0, k, 0, 0); c.globalCompositeOperation = mode; c.globalAlpha = alpha; c.fillStyle = p; c.fillRect(0, 0, c.canvas.width / k, c.canvas.height / k); c.restore()
}

/* ---- pasting. c is the colour of the page; r is its relief: red is height, green is how matt it is ---- */
const cast = (c, col, blur, x, y) => { const k = c.canvas.width / W; c.shadowColor = col; c.shadowBlur = blur * k; c.shadowOffsetX = x * k; c.shadowOffsetY = y * k }
const calm = c => { c.shadowColor = '#0000'; c.shadowBlur = c.shadowOffsetX = c.shadowOffsetY = 0 }
/* something flat glued on: a print, a cut-out label. e = {x,y,w,h,deg,lift} and ink(c) prints it, with 0,0 at its corner */
function paste(c, r, e, ink) {
  const { w, h, deg = 0, lift = 3 } = e
  for (const g of [c, r]) if (g) { g.save(); g.translate(e.x + w / 2, e.y + h / 2); g.rotate(deg * Math.PI / 180); g.translate(-w / 2, -h / 2) }
  // one corner has come loose, so its shadow is wider
  const q = [[0, 0], [w, 0], [w, h], [0, h]], far = q.map(([x, y], i) => i === lift ? [x + (x ? .5 : -.35), y + (y ? 1 : -.1)] : [x, y])
  const path = (g, p) => { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath() }
  c.fillStyle = '#6b6252'; cast(c, '#2a1e0c70', 2.6, .7, 1.1); path(c, far.map(([x, y]) => [x * .99 + w * .005, y * .99 + h * .005])); c.fill()
  c.fillStyle = '#fff'; cast(c, '#1a120699', .5, .16, .24); c.fillRect(0, 0, w, h); calm(c)
  ink(c)
  const [lx, ly] = q[lift], R = Math.min(w, h) * .42, g = c.createLinearGradient(lx, ly, lx + (lx ? -R : R) * .7, ly + (ly ? -R : R) * .7) // the loose corner catches the light
  g.addColorStop(0, '#0000001c'); g.addColorStop(.35, '#ffffff2e'); g.addColorStop(1, '#ffffff00'); c.fillStyle = g; c.fillRect(0, 0, w, h)
  c.fillStyle = '#ffffff8c'; c.fillRect(0, 0, w, .14); c.fillRect(0, 0, .12, h); c.fillStyle = '#0000004d'; c.fillRect(0, h - .16, w, .16); c.fillRect(w - .16, 0, .16, h) // the cut edge
  if (r) {
    r.globalCompositeOperation = 'source-over'; r.fillStyle = 'rgb(168,150,0)'; r.fillRect(0, 0, w, h)
    const b = r.createLinearGradient(lx, ly, lx + (lx ? -R : R), ly + (ly ? -R : R)); b.addColorStop(0, 'rgb(60,0,0)'); b.addColorStop(.5, 'rgb(14,0,0)'); b.addColorStop(1, 'rgb(0,0,0)')
    r.globalCompositeOperation = 'lighter'; r.fillStyle = b; r.fillRect(0, 0, w, h)
  }
  for (const g of [c, r]) if (g) g.restore()
}
/* masking tape: see-through, crinkled, with a saw-toothed cut at both ends */
function tape(c, r, x, y, deg, len, roll) {
  const T = 5.4, n = 7, ends = [[], []]
  for (let i = 0; i <= n * 2; i++) for (const k of [0, 1]) ends[k].push([(k ? len / 2 : -len / 2) + (i % 2 ? .34 : -.34) + (roll() - .5) * .22, -T / 2 + T * i / (n * 2)])
  const path = g => { g.beginPath(); [...ends[1], ...ends[0].reverse()].forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.closePath(); ends[0].reverse() }
  const creases = Array.from({ length: 9 }, () => { const u = (roll() - .5) * len; return [u, u + (roll() - .5) * 2.4, .06 + roll() * .16, roll()] })
  c.save(); c.translate(x, y); c.rotate(deg * Math.PI / 180)
  path(c); c.save(); cast(c, '#2a1e0c59', .55, .12, .2); c.fillStyle = '#efe5c9b8'; c.fill(); c.restore()
  path(c); c.clip()
  c.globalCompositeOperation = 'multiply'; c.fillStyle = '#faf3de'; c.fillRect(-len, -T, 2 * len, 2 * T); c.globalCompositeOperation = 'source-over'
  for (let i = 0; i < 70; i++) { c.fillStyle = roll() < .5 ? '#fff9e81f' : '#8a734019'; c.fillRect((roll() - .5) * len * 1.1, (roll() - .5) * T, 1 + roll() * 6, .07 + roll() * .1) } // paper grain along the roll
  for (const [a, b, w, t] of creases) { c.lineWidth = w; c.strokeStyle = t < .5 ? '#fffbea73' : '#7a643438'; c.beginPath(); c.moveTo(a, -T / 2); c.quadraticCurveTo((a + b) / 2 + t - .5, 0, b, T / 2); c.stroke() }
  c.fillStyle = '#fffbea66'; c.fillRect(-len, -T / 2, 2 * len, .13); c.fillStyle = '#5b481f3d'; c.fillRect(-len, T / 2 - .15, 2 * len, .15); c.restore()
  if (!r) return
  r.save(); r.translate(x, y); r.rotate(deg * Math.PI / 180); path(r); r.clip(); r.globalCompositeOperation = 'lighter'; r.fillStyle = 'rgb(26,30,0)'; r.fillRect(-len, -T, 2 * len, 2 * T)
  for (const [a, b, w, t] of creases) { r.lineWidth = w * 2.2; r.strokeStyle = 'rgb(34,0,0)'; r.beginPath(); r.moveTo(a, -T / 2); r.quadraticCurveTo((a + b) / 2 + t - .5, 0, b, T / 2); r.stroke() }
  r.restore()
}
/* a picture stuck to the page, held in one of a few ways */
function stick(c, r, src, e, crop, seed) {
  const roll = dice(seed), { w, h } = e, small = Math.min(w, h) < 16, rim = roll() < .3 && !small ? 1.3 : 0, way = small ? 3 : Math.floor(roll() * 4), box = { ...e, deg: e.deg ?? (roll() - .5) * 3.2, lift: way === 1 ? 2 : roll() < .5 ? 2 : 3 }
  paste(c, r, box, g => {
    const im = image(src); if (!im) { g.fillStyle = '#e9e5da'; g.fillRect(0, 0, w, h); return }
    if (/pill/.test(src)) g.imageSmoothingEnabled = false
    g.drawImage(im, crop[0] * im.width, crop[1] * im.height, crop[2] * im.width, crop[3] * im.height, rim, rim, w - 2 * rim, h - 2 * rim); g.imageSmoothingEnabled = true
  })
  const a = box.deg * Math.PI / 180, put = (u, v, deg, len) => { const X = (u - .5) * w, Y = (v - .5) * h; tape(c, r, e.x + w / 2 + X * Math.cos(a) - Y * Math.sin(a), e.y + h / 2 + X * Math.sin(a) + Y * Math.cos(a), box.deg + deg + (roll() - .5) * 8, len, roll) }
  const L = Math.min(15, Math.max(9, w * .3))
  if (way === 0) { put(.02, .02, -42, L); put(.98, .02, 42, L) }
  else if (way === 1) put(.5, 0, 0, L * 1.15)
  else if (way === 2) { put(.03, .03, -44, L); put(.97, .97, -44, L) }
  else if (!small) { put(.24, 0, 4, L * .8); put(.78, 0, -3, L * .8) }
}
function cover(src, b) { // the middle of a picture, cut to shape
  const im = image(src), a = im ? im.width / im.height : 1
  return a > b ? [(1 - b / a) / 2, 0, b / a, 1] : [0, (1 - a / b) / 2, 1, a / b]
}
const at = (x, y, len, deg) => [x + len * Math.sin(deg * Math.PI / 180), y + len * Math.cos(deg * Math.PI / 180)]

/* ---- the stickyman, traced from the posters. 391 tall, feet on 0,0 ---- */
export const TALL = 391
const deg = a => a * Math.PI / 180
function limb(c, x1, y1, r1, x2, y2, r2, gap) { // a tapered, round-ended limb. gap draws a hairline round it
  const a = Math.atan2(y2 - y1, x2 - x1), s = Math.acos(Math.max(-1, Math.min(1, (r1 - r2) / (Math.hypot(x2 - x1, y2 - y1) || 1))))
  c.beginPath(); c.arc(x1, y1, r1, a + s, a - s + TAU); c.arc(x2, y2, r2, a - s, a + s); c.closePath()
  if (gap) { c.save(); if (gap === true) c.globalCompositeOperation = 'destination-out'; else c.strokeStyle = gap; c.lineWidth = 11; c.stroke(); c.restore() }
  c.fill()
}
const dot = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill() }
/* seen from the front. arm: degrees up from hanging; open: feet apart; up: feet pulled in */
export function manFront(c, { arm = 0, open = 0, up = 0, squash = 0 } = {}) {
  c.save(); c.scale(1 + squash * .45, 1 - squash); c.fillStyle = INK
  c.beginPath(); c.moveTo(-63, -258); c.quadraticCurveTo(-64, -291, -34, -291); c.lineTo(34, -291); c.quadraticCurveTo(64, -291, 63, -258); c.quadraticCurveTo(58, -200, 68, -100); c.lineTo(38, -76); c.lineTo(0, -80); c.lineTo(-38, -76); c.lineTo(-68, -100); c.quadraticCurveTo(-58, -200, -63, -258); c.closePath(); c.fill()
  for (const k of [-1, 1]) {
    limb(c, k * 35, -104, 34, k * (43 + open), -26 - up, 26)
    const a = deg(23 + arm); limb(c, k * 48, -264, 25, k * (48 + 114 * Math.sin(a)), -264 + 114 * Math.cos(a), 12)
  }
  dot(c, 0, -335, 57); c.restore()
}
/* running, seen from the side. p goes from 0 to 1 over one stride; thigh and knee are for the near leg, starting as the heel lands */
const THIGH = [38, 20, -4, -27, -34, -6, 36, 54], KNEE = [14, 34, 20, 12, 52, 104, 108, 58]
const key = (list, p) => { p = (p % 1 + 1) % 1 * 8; const i = Math.floor(p), f = p - i, a = list[i], b = list[(i + 1) % 8]; return a + (b - a) * f * f * (3 - 2 * f) }
export function manRun(c, p, gap = true) {
  const lean = deg(13), hip = [-14, -132], neck = [hip[0] + 122 * Math.sin(lean), hip[1] - 122 * Math.cos(lean)]
  const legs = [p, p + .5].map(q => { const t = deg(key(THIGH, q)), k = t - deg(key(KNEE, q)), n = [hip[0] + 66 * Math.sin(t), hip[1] + 66 * Math.cos(t)]; return [n, [n[0] + 64 * Math.sin(k), n[1] + 64 * Math.cos(k)]] })
  const fly = 20 * Math.max(0, Math.cos(4 * Math.PI * (p - .44)))
  const arm = (q, g) => { const t = deg(4 - 54 * Math.cos(TAU * q)), f = t + deg(88), e = [neck[0] - 4 + 60 * Math.sin(t), neck[1] + 8 + 60 * Math.cos(t)]; limb(c, neck[0] - 4, neck[1] + 8, 24, ...e, 18, g); limb(c, ...e, 18, e[0] + 56 * Math.sin(f), e[1] + 56 * Math.cos(f), 12) }
  c.save(); c.translate(0, -Math.max(...legs.map(l => l[1][1])) - 22 - fly); c.fillStyle = INK
  arm(p + .5)
  const leg = ([k, f], g) => { limb(c, ...hip, 34, ...k, 27, g); limb(c, ...k, 27, ...f, 21) }
  leg(legs[1]); leg(legs[0], gap)
  limb(c, hip[0], hip[1] - 6, 42, ...neck, 45)
  dot(c, neck[0] + 20, neck[1] - 84, 57); arm(p, gap); c.restore()
}
function runner(c, n, x, y, size, bg) { c.save(); c.translate(x + size / 2, y + size); c.scale(size / TALL, size / TALL); manRun(c, n / 8, bg); c.restore() }

/* ---- the pages. Each is { sec, src, bg, draw(c), hot: [{x,y,w,h,label, lift|go|href}] } ---- */
export const pages = [], pieces = [], tabs = []
const add = p => pages.push({ hot: [], src: [], bg: PAPER, draw() {}, ...p }) - 1
const piece = p => pieces.push(p) - 1
const isLeft = () => pages.length % 2 === 1


/* ---- a page of the journal. Items are cut into rows and columns by chance, many times over, and the best page is kept ---- */
const HEAD = 9.5, NOTE = 8.5, CORNER = { x: W - 19, y: 78 } // the stickyman lives in the lower right corner
function arrange(items, right, seed) {
  const roll = dice(seed), X = right ? 10 : 6, Y = 6, bw = W - 16, bh = right ? 87 : 86
  const split = a => {
    if (a.length === 1) return { r: a[0].r, it: a[0] }
    const n = 1 + Math.floor(roll() * (a.length - 1)), p = split(a.slice(0, n)), q = split(a.slice(n)), row = roll() < .5
    return { row, p, q, r: row ? p.r + q.r : 1 / (1 / p.r + 1 / q.r) }
  }
  const lay = (t, x, y, w, h, out) => {
    if (t.it) return out.push({ it: t.it, x, y, w, h })
    if (t.row) { const k = w * t.p.r / t.r; lay(t.p, x, y, k, h, out); lay(t.q, x + k, y, w - k, h, out) }
    else { const k = w / t.p.r; lay(t.p, x, y, w, k, out); lay(t.q, x, y + k, w, h - k, out) }
  }
  let best = null, top = -1e9
  for (let i = 0; i < 4000; i++) {
    const order = [...items]; for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(roll() * (k + 1)); [order[k], order[j]] = [order[j], order[k]] }
    const t = split(order), w = Math.min(bw, bh * t.r), h = w / t.r, out = []; lay(t, X + (bw - w) * (right ? .35 : .5), Y + (bh - h) / 2, w, h, out)
    const pics = out.filter(o => !o.it.ideal).map(o => o.w * o.h), big = Math.max(...pics), low = Math.min(...pics)
    let v = pics.reduce((a, b) => a + b, 0) / (bw * bh) * 6 - Math.max(0, .23 - low / big) * 30
    for (const o of out) {
      if (o.it.ideal) v -= Math.abs(Math.log(o.h / o.it.ideal)) * 1.2 + (o.it.head ? (o.x + o.y * 1.5) / 160 : 0)
      if (right) v -= Math.max(0, o.x + o.w - 1.4 - CORNER.x) * Math.max(0, o.y + o.h - 1.4 - CORNER.y) / 14
    }
    if (v > top) { top = v; best = out }
  }
  return best.map(o => { // loosen it: a gap all round, keeping the shape of each picture
    const g = o.it.ideal ? .8 : 1.5, k = Math.min((o.w - 2 * g) / o.w, (o.h - 2 * g) / o.h), w = o.w * k, h = o.h * k
    return { it: o.it, x: o.x + (o.w - w) / 2 + (roll() - .5) * 1.2, y: o.y + (o.h - h) / 2 + (roll() - .5) * 1.2, w, h }
  })
}
/* a word cut out of paper, for the start of a section; and a note in pencil, for the name of a group */
const label = t => ({ head: true, ideal: HEAD, r: t.length * .66 + .9, ink(c, r, o, seed) {
  const k = Math.min(1, 11 / o.h), e = { x: o.x + o.w * (1 - k) / 2, y: o.y + o.h * (1 - k) / 2, w: o.w * k, h: o.h * k }
  paste(c, r, { ...e, deg: (dice(seed)() - .5) * 3, lift: 2 }, g => { g.fillStyle = '#fffdf8'; g.fillRect(0, 0, e.w, e.h); fit(g, t, e, 800) })
} })
const note = t => ({ ideal: NOTE, r: t.length * .37 + .3, ink(c, r, e, seed) {
  c.save(); c.translate(e.x + e.w / 2, e.y + e.h / 2); c.rotate((dice(seed)() - .6) * .07); const size = Math.min(8.4, e.h * .95); hand(c, size); const k = Math.min(1, e.w / c.measureText(t).width); c.scale(k, k); c.textAlign = 'center'; c.fillStyle = '#2b2a28'; c.fillText(t, 0, size * .28); c.restore()
} })
function fit(g, t, e, weight) { g.fillStyle = INK; font(g, e.h * .82, weight); g.letterSpacing = `${-e.h * .03}px`; const k = Math.min(1, (e.w - e.h * .4) / g.measureText(t).width); g.save(); g.translate(e.w / 2, e.h * .5); g.scale(k, k); g.textAlign = 'center'; g.fillText(t, 0, e.h * .29); g.restore() }

function collage(list, extra, sec) {
  const right = !isLeft(), seed = pages.length * 97 + list.length
  const pics = list.map(p => { const r = p.w / p.h, tall = r < .45 && r < .39; return { p, r: tall ? .56 : r, crop: tall ? [0, 0, 1, r / .56] : [0, 0, 1, 1], id: piece(p) } }) // of a long web page, the top; lift it for the rest
  const out = arrange([...extra, ...pics], right, seed)
  add({ sec, src: list.map(p => p.src), hot: out.filter(o => o.it.p).map(o => ({ x: o.x, y: o.y, w: o.w, h: o.h, lift: o.it.id, label: o.it.p.title || sec })), draw(c, r) {
    out.forEach((o, i) => o.it.p ? stick(c, r, o.it.p.src, o, o.it.crop, seed + i * 13) : o.it.ink(c, r, o, seed + i))
  } })
}
function grid(list, extra, sec) { // drafts: all of them, small, on one page
  const all = list.slice(0, 48), n = all.length, r = all.reduce((t, q) => t + q.w / q.h, 0) / n, G = 1.6, right = !isLeft(), room = right ? 74 : 78, seed = pages.length * 97
  let cols = 1, w = 0
  for (let k = 1; k <= n; k++) { const rows = Math.ceil(n / k), v = Math.min((W - 17 - (k - 1) * G) / k, (room - (rows - 1) * G) / rows * r); if (v > w) { w = v; cols = k } }
  const h = w / r, x0 = right ? 10 : 7, cell = i => ({ x: x0 + (i % cols) * (w + G), y: 6 + Math.floor(i / cols) * (h + G), w, h })
  add({ sec, src: all.map(q => q.src), hot: all.map((q, i) => ({ ...cell(i), lift: piece(q), label: q.title && !/^\d*$/.test(q.title) ? q.title : `Draft ${i + 1}` })), draw(c, r2) {
    all.forEach((q, i) => stick(c, r2, q.src, cell(i), cover(q.src, r), seed + i * 13))
    let x = x0; for (const [i, t] of extra.entries()) { const H = t.ideal, e = { x, y: 98 - 6 - H, w: H * t.r, h: H }; t.ink(c, r2, e, seed + i); x += e.w + 4 }
  } })
}
/* every folder is a group; groups are kept together and share pages of three or four */
function journal(list, sec, extra = []) {
  const loose = list.filter(p => !p.sheet), n = Math.ceil(loose.length / 3.5)
  for (let i = 0; i < n; i++) { collage(loose.slice(Math.round(i * loose.length / n), Math.round((i + 1) * loose.length / n)), extra, sec); extra = [] }
  for (const g of list.filter(p => p.sheet?.length)) { const with_ = [...extra, note(g.title.toLowerCase())]; extra = []; /draft/i.test(g.title) ? grid(g.sheet, with_, sec) : journal(g.sheet, sec, with_) }
}

const { name, line, about, links, sections, projects } = CONTENT
/* the name on the cover. The stickyman stands in for the i; book.js puts him there */
export const spot = { x: 0, y: 63, size: 45 }
add({ cover: true, draw(c) {
  const [a, b] = name.split('i'); c.fillStyle = INK; font(c, 60, 800)
  const w = c.measureText(a).width, gap = spot.size * .56, all = w + gap + c.measureText(b).width, x = (W - all) / 2
  c.fillText(a, x, spot.y); c.fillText(b, x + w + gap, spot.y); spot.x = x + w + gap / 2 - .6
  font(c, 3.6, 600); c.fillText(line, x + 2, 92)
} })
add({ bg: RED, bare: true, draw(c) { for (let y = 0; y < 6; y++) for (let x = 0; x < 9; x++) runner(c, x + y * 9, 6 + x * 14 + (y % 2) * 2, 4 + y * 15.8, 12, RED) } })
const contents = add({})
for (const [key, title] of Object.entries(sections)) {
  const list = key === 'code' ? projects : WORK[key] || []
  if (!list.length) continue
  const n = pages.length
  if (key === 'code') for (let i = 0; i < list.length; i += 2) code(list.slice(i, i + 2), title, !i)
  else journal(list, title, [label(title)])
  tabs.push({ title, slug: title.toLowerCase(), at: n })
}
function code(two, sec, first) {
  const seed = pages.length * 97, x = isLeft() ? 7 : 11, y = i => 9 + i * 45, w = 62, h = 37, tx = x + w + 6
  add({ sec, src: two.map(p => p.img), hot: two.flatMap((p, i) => [{ x, y: y(i), w, h, lift: piece({ src: p.img, title: p.name }), label: p.name }, { x: tx - 1, y: y(i) + h - 6, w: 27, h: 7, href: p.url, label: `See the code of ${p.name}` }]), draw(c, r) {
    two.forEach((p, i) => {
      stick(c, r, p.img, { x, y: y(i), w, h }, cover(p.img, w / h), seed + i * 13)
      c.fillStyle = INK; font(c, 5.8, 800); c.fillText(p.name, tx, y(i) + 6)
      font(c, 2.95); wrap(c, p.text, tx, y(i) + 11.6, 41, 4.1)
      font(c, 3.1, 700); c.fillText('See the code', tx, y(i) + h - 1.6); c.fillRect(tx, y(i) + h - .8, c.measureText('See the code').width, .3)
    })
    if (first) { const t = label(sec); t.ink(c, r, { x: 4, y: 2.5, w: 8.5 * t.r, h: 8.5 }, seed) }
  } })
}
/* About sits on the last left-hand page, facing the inside of the back cover. */
if (!isLeft()) add({})
const aboutAt = add({ sec: 'About', src: ['images/alif.jpg'], hot: [{ x: 9, y: 11, w: 54, h: 72, lift: piece({ src: 'images/alif.jpg', title: name }), label: name }], draw(c, r) {
  stick(c, r, 'images/alif.jpg', { x: 9, y: 11, w: 54, h: 72, deg: -1.4 }, cover('images/alif.jpg', .75), 4)
  c.fillStyle = INK; let y = 16; font(c, 4.5)
  for (const t of about) y = wrap(c, t, 72, y, 50, 6.6) + 4
} })
const linkY = i => 56 + i * 7
add({ sec: 'About', bg: RED, plain: true, hot: links.map(([t, u], i) => ({ x: 8, y: linkY(i) - 5, w: 76, h: 6.8, href: u, label: t })), draw(c) {
  c.fillStyle = INK; font(c, 21, 800); c.fillText('Say hello', 7, 26)
  links.forEach(([t], i) => { font(c, 4.4, 700); c.fillText(t, 8, linkY(i)); c.fillRect(8, linkY(i) + .9, c.measureText(t).width, .35) })
} })
add({ cover: true })
export const last = pages.length / 2
export const stops = [...tabs, { title: 'About', slug: 'about', at: aboutAt }]
const rowY = i => 77 - (stops.length - i) * 10
Object.assign(pages[contents], {
  hot: stops.map((s, i) => ({ x: 66, y: rowY(i), w: 58, h: 10, go: s.at, label: s.title })),
  draw(c) {
    c.fillStyle = INK; font(c, 13, 800); let y = 19
    for (const w of line.split(', ')) { c.fillText(w[0].toUpperCase() + w.slice(1), 8, y); y += 13 }
    stops.forEach((s, i) => { c.fillRect(66, rowY(i), 58, .4); font(c, 4.8, 600); c.fillText(s.title, 66, rowY(i) + 6.8); c.textAlign = 'right'; c.fillText(s.at, 124, rowY(i) + 6.8); c.textAlign = 'left' })
    hand(c, 7.6); wrap(c, 'hold the page down and watch him run', 8, 73, 40, 6.6)
  },
})

export const ready = Promise.all([document.fonts.load('800 20px Mont'), document.fonts.load('500 20px Mont'), document.fonts.load('400 20px Hand')])

/* cv gets the colours, rv (if given) the relief */
export function paint(i, cv, rv) {
  const p = pages[i], c = cv.getContext('2d'), k = cv.width / W, right = i % 2 === 0, r = rv?.getContext('2d')
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height)
  if (r) { r.setTransform(1, 0, 0, 1, 0, 0); r.globalCompositeOperation = 'source-over'; r.fillStyle = 'rgb(96,250,0)'; r.fillRect(0, 0, rv.width, rv.height); const m = rv.width / W; r.setTransform(m, 0, 0, m, 0, 0) }
  if (!p) return
  c.imageSmoothingQuality = 'high'
  if (!p.cover) {
    c.fillStyle = p.bg; c.fillRect(0, 0, cv.width, cv.height); fibre(c, 'soft-light', p.bg === PAPER ? 1 : .35); fibre(c, 'multiply', p.bg === PAPER ? .1 : .04)
    if (r) { fibre(r, 'overlay', 1); r.globalCompositeOperation = 'source-over'; }
  }
  c.setTransform(k, 0, 0, k, 0, 0); c.textAlign = 'left'
  if (!p.cover && p.bg === PAPER) { // handled edges turn yellow
    const g = c.createLinearGradient(right ? W : 0, 0, right ? W - 16 : 16, 0); g.addColorStop(0, '#a07a3a24'); g.addColorStop(1, '#a07a3a00'); c.fillStyle = g; c.fillRect(0, 0, W, H)
    const b = c.createLinearGradient(0, H, 0, H - 14); b.addColorStop(0, '#a07a3a1c'); b.addColorStop(1, '#a07a3a00'); c.fillStyle = b; c.fillRect(0, 0, W, H)
  }
  p.draw(c, r)
  if (!p.cover && i > 1 && i < pages.length - 2) { // the page darkens as it dips into the spine
    const g = c.createLinearGradient(right ? 0 : W, 0, right ? 11 : W - 11, 0); g.addColorStop(0, '#0007'); g.addColorStop(.25, '#0002'); g.addColorStop(1, '#0000')
    c.fillStyle = g; c.fillRect(0, 0, W, H)
  }
  if (p.cover || p.bare || p.plain || i < 3) return
  c.fillStyle = INK; font(c, 2.6, 600); c.textAlign = right ? 'right' : 'left'; c.fillText(i, right ? W - 21 : 4.5, 97); c.textAlign = 'left'
}
/* a paper index tab, 8.6 wide by 13 high, lettered near its outer edge */
export function paintTab(t, cv, mirror) {
  const c = cv.getContext('2d'), k = cv.height / 13
  c.setTransform(k, 0, 0, k, 0, 0); c.fillStyle = PAPER; c.fillRect(0, 0, 9, 13)
  c.translate(mirror ? 1.9 : 6.7, 6.5); c.rotate(Math.PI / 2); c.fillStyle = INK; font(c, 2.9, 600); c.textAlign = 'center'; c.fillText(t.title, 0, 1.1)
}
