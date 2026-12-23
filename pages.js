// What is printed in the book. Every page is drawn on a canvas, 4 wide by 3 high, in units of 1/100 page height.
export const W = 400 / 3, H = 100
export const COLORS = ['#f4d35e', '#f2bccb', '#a9cbd6', '#b3e6ae', '#c592c4']
const INK = '#111', PAPER = '#fcfbf7', RED = '#ee4a2c', TAU = Math.PI * 2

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
function shadow(c, on) {
  const k = c.getTransform().a
  c.shadowColor = on ? '#0006' : '#0000'; c.shadowBlur = on ? k * .9 : 0; c.shadowOffsetX = on ? k * .25 : 0; c.shadowOffsetY = on ? k * .4 : 0
}
function print(c, src, x, y, w, h, crop = [0, 0, 1, 1]) {
  shadow(c, true); c.fillStyle = '#e9e8e4'; c.fillRect(x, y, w, h); shadow(c, false)
  const im = image(src)
  if (im) c.drawImage(im, crop[0] * im.width, crop[1] * im.height, crop[2] * im.width, crop[3] * im.height, x, y, w, h)
}
function tape(c, x, y, deg) {
  c.save(); c.translate(x, y); c.rotate(deg * Math.PI / 180); c.fillStyle = '#efe3a8d0'; c.fillRect(-8, -2.6, 16, 5.2); c.restore()
}
function cover(src, b) { // the middle of a picture, cut to shape
  const im = image(src), a = im ? im.width / im.height : 1
  return a > b ? [(1 - b / a) / 2, 0, b / a, 1] : [0, (1 - a / b) / 2, 1, a / b]
}
const at = (x, y, len, deg) => [x + len * Math.sin(deg * Math.PI / 180), y + len * Math.cos(deg * Math.PI / 180)]
/* the little man: 12 steps make a full stride, one step per sheet, so flipping makes him run */
function runner(c, n, x, y, size) {
  c.save(); c.translate(x, y); c.scale(size / 104, size / 104)
  c.lineCap = c.lineJoin = 'round'; c.strokeStyle = c.fillStyle = INK
  const f = n / 12 * TAU, dy = -4 * Math.abs(Math.sin(f))
  const limb = (X, Y, a, b, l1, l2, w) => { const k = at(X, Y, l1, a), e = at(...k, l2, b); c.lineWidth = w; c.beginPath(); c.moveTo(X, Y); c.lineTo(...k); c.lineTo(...e); c.stroke() }
  for (const q of [f, f + Math.PI]) limb(48, 64 + dy, 42 * Math.sin(q), 42 * Math.sin(q) - 12 - 62 * Math.max(0, Math.cos(q)), 16, 16, 11)
  for (const q of [f + Math.PI, f]) limb(53, 40 + dy, 46 * Math.sin(q), 46 * Math.sin(q) + 65, 13, 12, 8)
  c.lineWidth = 21; c.beginPath(); c.moveTo(52, 42 + dy); c.lineTo(48, 62 + dy); c.stroke()
  c.beginPath(); c.arc(57, 17 + dy, 13, 0, TAU); c.fill(); c.restore()
}
const BODY = 'M29 40C19 44 14 62 14 78C14 86 23 86 25 79L30 60L28 138C28 149 43 149 45 139L50 112L55 139C57 149 72 149 72 138L70 60L75 79C77 86 86 86 86 78C86 62 81 44 71 40C58 45 42 45 29 40Z'
function standing(c, x, y, size) {
  c.save(); c.translate(x, y); c.scale(size / 148, size / 148)
  const g = c.createLinearGradient(34, 146, 125, 176); g.addColorStop(0, '#0009'); g.addColorStop(1, '#0000')
  c.fillStyle = g; c.fill(new Path2D('M34 146L64 147L214 196L196 206Z'))
  c.fillStyle = INK; c.beginPath(); c.arc(50, 21, 20, 0, TAU); c.fill(); c.fill(new Path2D(BODY)); c.restore()
}

/* ---- the pages. Each is { sec, src, bg, draw(c), hot: [{x,y,w,h,label, lift|go|href}] } ---- */
export const pages = [], pieces = [], tabs = []
const add = p => pages.push({ hot: [], src: [], bg: PAPER, draw() {}, ...p }) - 1
const piece = p => pieces.push(p) - 1
const isLeft = () => pages.length % 2 === 1

function one(p, sec) {
  const r = p.w / p.h, left = isLeft(), lift = piece(p), label = p.title || sec
  if (r < .4) { // a long web page, cut into columns
    let best = 0, n = 2
    for (const k of [2, 3, 4]) { const w = Math.min((W - 18 - (k - 1) * 3) / k, 84 * k * r); if (w > best + 2) { best = w; n = k } }
    const w = best, h = w / r / n, total = n * w + (n - 1) * 3, x = Math.max(9, (W - total) / 2 - 8)
    return add({ sec, src: [p.src], hot: [{ x, y: 7, w: total, h, lift, label }], draw(c) {
      for (let i = 0; i < n; i++) print(c, p.src, x + i * (w + 3), 7, w, h, [0, i / n, 1, 1 / n])
      caption(c, p.title, h < 74 ? x : x + total + 4, h < 74 ? h + 14 : 12, h < 74 ? 90 : W - x - total - 8)
    } })
  }
  if (r > 1.2) {
    const w = Math.min(W - 18, 75 * r), h = w / r, x = (W - w) / 2, y = 8 + (75 - h) / 2
    return add({ sec, src: [p.src], hot: [{ x, y, w, h, lift, label }], draw(c) { print(c, p.src, x, y, w, h); caption(c, p.title, x + 3, y + h + 7.5, 90) } })
  }
  const h = r > .9 ? 82 : 86, w = h * r, x = r > .9 ? (left ? 9 : 13) : (left ? W - w - 26 : 26), y = 7
  add({ sec, src: [p.src], hot: [{ x, y, w, h, lift, label }], draw(c) {
    print(c, p.src, x, y, w, h)
    if (r <= .9 && left) { c.textAlign = 'right'; caption(c, p.title, x - 4, 12, x - 10); c.textAlign = 'left' }
    else caption(c, p.title, x + w + 4, 12, W - x - w - 8)
  } })
}
function grid(p, sec) { // a folder of pictures: all of them, small, on one page
  const all = p.sheet.slice(0, 48), n = all.length, r = all.reduce((t, q) => t + q.w / q.h, 0) / n, G = 2.4, right = !isLeft()
  let cols = 1, w = 0
  for (let k = 1; k <= n; k++) { const rows = Math.ceil(n / k), v = Math.min((W - 18 - (k - 1) * G) / k, (76 - (rows - 1) * G) / rows * r); if (v > w) { w = v; cols = k } }
  const h = w / r, x0 = right ? 10 : W - 10 - cols * w - (cols - 1) * G
  const cell = i => ({ x: x0 + (i % cols) * (w + G), y: 7 + Math.floor(i / cols) * (h + G), w, h })
  add({ sec, src: all.map(q => q.src), hot: all.map((q, i) => ({ ...cell(i), lift: piece(q), label: q.title || `${p.title}, ${i + 1}` })), draw(c) {
    all.forEach((q, i) => { const e = cell(i); print(c, q.src, e.x, e.y, w, h, cover(q.src, r)) }); caption(c, p.title, x0 + 2, 93, 90)
  } })
}
function caption(c, t, x, y, w) { if (t) { c.fillStyle = INK; hand(c, 7.6); wrap(c, t, x, y, w, 6.6) } }
function across(p, sec) { // runs over both pages
  const lift = piece(p), r = p.w / p.h, full = r > 2.5 && r < 2.85
  const w = full ? 2 * W : 2 * W - 18, h = full ? H : w / r, x = full ? 0 : 9, y = (H - h) / 2
  for (const k of [0, 1]) add({ sec, src: [p.src], bare: full, hot: [{ x: k ? 0 : x, y, w: W - (full ? 0 : 9), h, lift, label: p.title || sec, dup: !!k }],
    draw(c) { const im = image(p.src); if (!im) return
      if (full) { const s = Math.max(w / im.width, h / im.height), iw = im.width * s, ih = im.height * s; c.drawImage(im, (w - iw) / 2 - k * W, (h - ih) / 2, iw, ih) }
      else c.drawImage(im, x - k * W, y, w, h) } })
}
/* A piece that needs both pages waits until the next opening. */
function layout(list, sec) {
  const wide = []
  for (const p of list) {
    if (p.sheet) grid(p, sec); else if (p.w / p.h > 2) wide.push(p); else one(p, sec)
    while (wide.length && isLeft()) across(wide.shift(), sec)
  }
  while (wide.length) { if (!isLeft()) add({ sec }); across(wide.shift(), sec) }
}

const { name, line, about, links, sections, projects } = CONTENT
add({ cover: true, draw(c) {
  c.fillStyle = INK; font(c, 58, 800); c.fillText(name, 5, 62)
  standing(c, 5 + c.measureText(name).width + 3, 62 - 43.6, 44)
  font(c, 3.6, 600); c.fillText(line, 7, 92)
} })
add({ bg: RED, bare: true, draw(c) { for (let y = 0; y < 6; y++) for (let x = 0; x < 9; x++) runner(c, x + y * 9, 6 + x * 14 + (y % 2) * 2, 4 + y * 15.8, 12) } })
const contents = add({})
for (const [key, title] of Object.entries(sections)) {
  const list = key === 'code' ? projects : WORK[key] || []
  if (!list.length) continue
  const col = COLORS[tabs.length % COLORS.length]
  const n = add({ sec: title, bg: col, draw(c) {
    c.fillStyle = INK; font(c, 10, 800)
    const s = Math.min(46, 10 * (W - 16) / c.measureText(title).width); font(c, s, 800); c.fillText(title, 7, 84)
  }, plain: true })
  tabs.push({ title, slug: title.toLowerCase(), at: n, col })
  if (key === 'code') for (const p of projects) {
    const lift = piece({ src: p.img, title: p.name })
    add({ sec: title, src: [p.img], hot: [{ x: 9, y: 9, w: 115, h: 54, lift, label: p.name }, { x: 62, y: 87.5, w: 28, h: 7, href: p.url, label: `See the code of ${p.name}` }], draw(c) {
      c.save(); c.translate(66, 37); c.rotate(projects.indexOf(p) % 2 ? .006 : -.006); c.translate(-66, -37)
      if (/pill/.test(p.img)) c.imageSmoothingEnabled = false
      print(c, p.img, 9, 9, 115, 54, cover(p.img, 115 / 54)); c.imageSmoothingEnabled = true
      tape(c, 11, 10, -35); tape(c, 122, 10, 35); c.restore()
      c.fillStyle = INK; font(c, 10, 800)
      const widest = Math.max(...p.name.split(' ').map(t => c.measureText(t).width)); font(c, Math.min(10, 10 * 48 / widest), 800); wrap(c, p.name, 9, 76, 50, 9.6)
      font(c, 3.4); wrap(c, p.text, 62, 72, 55, 4.8)
      font(c, 3.4, 700); c.fillText('See the code', 62, 92); c.fillRect(62, 93, c.measureText('See the code').width, .35)
    } })
  }
  else {
    if (key === '3-photos' && list.length > 6) for (let i = 0; i < list.length; i += 24) contact(list.slice(i, i + 24), title)
    layout(list, title)
  }
}
function contact(list, sec) {
  const cell = i => ({ x: 7 + (i % 6) * 20, y: 9 + Math.floor(i / 6) * 19, w: 18, h: 13.5 })
  add({ sec, src: list.map(p => p.src), hot: list.map((p, i) => ({ ...cell(i), lift: piece(p), label: p.title || 'Photograph' })), draw(c) {
    c.fillStyle = '#0c0c0c'; c.fillRect(5, 5, 122, 79)
    list.forEach((p, i) => {
      const { x, y, w, h } = cell(i), im = image(p.src)
      c.fillStyle = '#777'; for (let k = 0; k < 9; k++) for (const Y of [y - 2, y + h + .8]) c.fillRect(x + k * 2 + .4, Y, 1.1, 1.1)
      if (im) { const s = Math.max(w / im.width, h / im.height), sw = w / s, sh = h / s; c.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, x, y, w, h) }
    })
  } })
}
/* About sits on the last left-hand page, facing the inside of the back cover. */
if (!isLeft()) add({})
const aboutAt = add({ sec: 'About', src: ['images/alif.jpg'], hot: [{ x: 9, y: 11, w: 54, h: 72, lift: piece({ src: 'images/alif.jpg', title: name }), label: name }], draw(c) {
  print(c, 'images/alif.jpg', 9, 11, 54, 72, cover('images/alif.jpg', .75))
  tape(c, 11, 12, -35); tape(c, 61, 12, 35)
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
const rowY = i => 82 - (stops.length - i) * 10
Object.assign(pages[contents], {
  hot: stops.map((s, i) => ({ x: 66, y: rowY(i), w: 58, h: 10, go: s.at, label: s.title })),
  draw(c) {
    c.fillStyle = INK; font(c, 13, 800); let y = 19
    for (const w of line.split(', ')) { c.fillText(w[0].toUpperCase() + w.slice(1), 8, y); y += 13 }
    stops.forEach((s, i) => { c.fillRect(66, rowY(i), 58, .4); font(c, 4.8, 600); c.fillText(s.title, 66, rowY(i) + 6.8); c.textAlign = 'right'; c.fillText(s.at, 124, rowY(i) + 6.8); c.textAlign = 'left' })
    hand(c, 7.6); wrap(c, 'hold an edge and flip', 8, 79, 36, 6.6)
  },
})

const grain = new Image(); grain.src = 'images/grain.png'
export const ready = Promise.all([document.fonts.load('800 20px Mont'), document.fonts.load('500 20px Mont'), document.fonts.load('400 20px Hand'), grain.decode().catch(() => {})])

export function paint(i, cv) {
  const p = pages[i], c = cv.getContext('2d'), k = cv.width / W, right = i % 2 === 0
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height)
  if (!p) return
  c.imageSmoothingQuality = 'high'
  if (!p.cover) {
    c.fillStyle = p.bg; c.fillRect(0, 0, cv.width, cv.height)
    if (grain.naturalWidth) { c.fillStyle = c.createPattern(grain, 'repeat'); c.fillRect(0, 0, cv.width, cv.height) }
  }
  c.setTransform(k, 0, 0, k, 0, 0); c.textAlign = 'left'
  p.draw(c)
  if (!p.cover && i > 1 && i < pages.length - 2) { // the page darkens as it dips into the spine
    const g = c.createLinearGradient(right ? 0 : W, 0, right ? 11 : W - 11, 0); g.addColorStop(0, '#0007'); g.addColorStop(.25, '#0002'); g.addColorStop(1, '#0000')
    c.fillStyle = g; c.fillRect(0, 0, W, H)
  }
  if (p.cover || p.bare) return
  c.fillStyle = INK
  if (!p.plain && i > 2) { font(c, 2.8, 600); c.textAlign = right ? 'right' : 'left'; c.fillText(i, right ? W - 16 : 5, 95.5); c.textAlign = 'left' }
  if (right && !p.noman && i < pages.length - 2) runner(c, i / 2, W - 14, 84, 13)
}
/* a coloured index tab, 10.6 wide by 17 high, lettered near its outer edge */
export function paintTab(t, cv, mirror) {
  const c = cv.getContext('2d'), k = cv.height / 17
  c.setTransform(k, 0, 0, k, 0, 0); c.fillStyle = t.col; c.fillRect(0, 0, 11, 17)
  c.translate(mirror ? 2.9 : 7.7, 8.5); c.rotate(Math.PI / 2); c.fillStyle = INK; font(c, 3.3, 700); c.textAlign = 'center'; c.fillText(t.title, 0, 1.1)
}
