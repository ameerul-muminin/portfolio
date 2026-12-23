{
const $ = id => document.getElementById(id)
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const book = $('book'), air = $('air'), halves = [$('left'), $('right')]
const COLORS = ['#f2bccb', '#a9cbd6', '#b3e6ae', '#c592c4', '#f4d35e']

/* ---- the little man: one frame per right-hand page, so flipping makes him run ---- */
const pt = (x, y, len, deg) => [x + len * Math.sin(deg * Math.PI / 180), y + len * Math.cos(deg * Math.PI / 180)]
function runner(n) {
  const limb = (x, y, a, b, l1, l2, w) => {
    const k = pt(x, y, l1, a), e = pt(...k, l2, b)
    return `<path d="M${x} ${y}L${k}L${e}" stroke-width="${w}"/>`
  }
  const f = n / 6 * 2 * Math.PI, dy = -4 * Math.abs(Math.sin(f))
  const leg = q => limb(48, 64 + dy, 42 * Math.sin(q), 42 * Math.sin(q) - 12 - 62 * Math.max(0, Math.cos(q)), 16, 16, 11)
  const arm = q => limb(53, 40 + dy, 46 * Math.sin(q), 46 * Math.sin(q) + 65, 13, 12, 8)
  return `<svg class="man" viewBox="0 0 100 104" aria-hidden="true"><path d="M44 98L104 82L62 98Z" fill="#0003"/>
<g fill="none" stroke="#111" stroke-linecap="round" stroke-linejoin="round">${leg(f)}${leg(f + Math.PI)}${arm(f + Math.PI)}${arm(f)}
<path d="M52 ${42 + dy}L48 ${62 + dy}" stroke-width="21"/></g><circle cx="57" cy="${17 + dy}" r="13" fill="#111"/></svg>`
}
const standing = `<svg viewBox="0 0 100 150" aria-hidden="true"><defs><linearGradient id="sh" x1="0" x2="1"><stop stop-color="#0009"/><stop offset="1" stop-color="#0000"/></linearGradient></defs>
<path d="M34 146L190 92L190 104L64 147Z" fill="url(#sh)"/><circle cx="50" cy="21" r="20"/>
<path d="M29 40C19 44 14 62 14 78C14 86 23 86 25 79L30 60L28 138C28 149 43 149 45 139L50 112L55 139C57 149 72 149 72 138L70 60L75 79C77 86 86 86 86 78C86 62 81 44 71 40C58 45 42 45 29 40Z"/></svg>`

/* ---- pages ---- */
const pages = [], pieces = [], starts = []
const add = (html, cls = '', sec = null) => pages.push({ html, cls, sec })
const piece = o => pieces.push(o) - 1
const cap = t => t ? `<p class="cap hand">${esc(t)}</p>` : ''
const img = (src, alt) => `<img src="${esc(src)}" alt="${esc(alt || '')}" draggable="false" decoding="sync">`
const toLeft = sec => { if (pages.length % 2 === 0) add('', '', sec) }

function single(p, sec) {
  add(`<button class="plate" data-lift="${piece(p)}">${img(p.src, p.title || sec)}</button>${cap(p.title)}`, '', sec)
}
function spread(p, sec) {
  toLeft(sec)
  const i = piece(p), r = p.w / p.h, fit = r < 1.36 || r > 1.65 ? ' fit' : ''
  for (const side of [0, 1]) add(`<button class="bleed${fit}" data-lift="${i}" data-wide ${side ? 'tabindex="-1" aria-hidden="true"' : ''}>${img(p.src, p.title || sec)}</button>`, 'full', sec)
}
/* Tall pieces share an opening; a wide one waits until the opening is complete. */
function layout(list, sec) {
  const wide = []
  for (const p of list) {
    if (p.w / p.h > 1.2) wide.push(p); else single(p, sec)
    if (pages.length % 2) while (wide.length) spread(wide.shift(), sec)
  }
  while (wide.length) spread(wide.shift(), sec)
}

add(`<h1>${esc(CONTENT.name)}</h1>${standing}<p>${esc(CONTENT.line)}</p>`, 'cloth cover')
add('', 'cloth')
add('', 'title')
for (const [key, name] of Object.entries(CONTENT.sections)) {
  toLeft()
  starts.push({ name, slug: name.toLowerCase(), at: pages.length })
  if (key === 'code') {
    for (const p of CONTENT.projects) add(`<button class="taped" data-lift="${piece({ src: p.img, title: p.name })}">${img(p.img, p.name)}</button><h2>${esc(p.name)}</h2><p>${esc(p.text)}</p><a href="${esc(p.url)}" target="_blank" rel="noopener">See the code</a>`, 'proj', name)
    continue
  }
  const list = WORK[key] || []
  if (!list.length) for (let i = 0; i < 2; i++) add(`<div class="mount"><i></i><i></i><i></i><i></i><span class="hand">${i ? 'and here' : `${esc(name.toLowerCase())} go here`}</span></div>`, '', name)
  if (key === '3-photos' && list.length > 3) for (let i = 0; i < list.length; i += 20)
    add(`<div class="sheet">${list.slice(i, i + 20).map(p => `<button data-lift="${piece(p)}">${img(p.src, p.title || 'Photograph')}</button>`).join('')}</div>`, '', name)
  layout(list, name)
}
toLeft()
add(`<button class="taped" data-lift="${piece({ src: 'images/alif.jpg', title: CONTENT.name })}">${img('images/alif.jpg', CONTENT.name)}</button>${CONTENT.about.map(t => `<p>${esc(t)}</p>`).join('')}`, 'proj me', 'About')
add(`<h2>Say hello</h2><ul>${CONTENT.links.map(([t, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a></li>`).join('')}</ul>`, 'cloth ends', 'About')
add('', 'cloth')
pages[2].html = `<h2>${esc(CONTENT.line)}</h2><ol>${starts.map(s => `<li><button data-go="${s.at}"><span>${s.name}</span><span>${s.at}</span></button></li>`).join('')}<li><button data-go="${pages.length - 3}"><span>About</span><span>${pages.length - 3}</span></button></li></ol><p class="hand">flip me</p>`

const last = pages.length / 2
const pageHTML = i => {
  const p = pages[i]
  if (!p) return ''
  const right = i % 2 === 0, bare = /cloth/.test(p.cls)
  return `<div class="page ${right ? 'R' : 'L'} ${p.cls}">${p.html}${bare || p.cls === 'full' ? '' : `<span class="num">${i}</span>`}${right && i ? runner(i / 2) : ''}</div>`
}

/* ---- state: s = sheets turned; side = which page a narrow screen looks at ---- */
let s = 0, side = 1, one = false, P = 400, busy = false
const stops = [...starts, { name: 'About', slug: 'about', at: pages.length - 3 }]
const tabs = starts.map((t, i) => {
  const b = document.createElement('button')
  b.textContent = t.name; b.style.setProperty('--i', i); b.style.setProperty('--c', COLORS[i % 5])
  b.onclick = e => { e.stopPropagation(); goPage(t.at) }
  return b
})
$('tabs').append(...tabs)
const index = document.createElement('nav')
index.id = 'index'; index.setAttribute('aria-label', 'Sections')
index.append(...starts.map((t, i) => {
  const b = document.createElement('button')
  b.textContent = t.name; b.style.setProperty('--c', COLORS[i % 5]); b.onclick = () => goPage(t.at)
  return b
}))
document.body.prepend(index)

const put = (h, i) => { if (h.dataset.i !== String(i)) { h.dataset.i = i; h.innerHTML = pageHTML(i) } }
function place() {
  if (one) { if (s === 0) side = 1; if (s === last) side = 0 }
  const x = one ? (side ? -P / 2 : P / 2) : s === 0 ? -P / 2 : s === last ? P / 2 : 0
  book.style.transform = `translateX(${x}px)`
}
function settle() {
  put(halves[0], 2 * s - 1); put(halves[1], 2 * s); air.replaceChildren(); air.className = ''
  $('bl').style.visibility = s ? '' : 'hidden'; $('br').style.visibility = s < last ? '' : 'hidden'
  $('bl').style.setProperty('--e', Math.round(s / last * 6) + 'px'); $('br').style.setProperty('--e', Math.round((1 - s / last) * 6) + 'px')
  place()
  const sec = pages[Math.min(2 * s + (s === last ? -1 : 0), pages.length - 1)]?.sec || pages[2 * s - 1]?.sec
  $('where').textContent = s === 0 ? 'Open the book' : s === last ? 'The end' : sec || 'Contents'
  $('prev').disabled = s === 0; $('next').disabled = s === last
  tabs.forEach((b, i) => {
    b.className = 2 * s - 1 >= starts[i].at ? 'behind' : 'ahead'
    const on = starts[i].name === sec
    for (const n of [b, index.children[i]]) on ? n.setAttribute('aria-current', 'true') : n.removeAttribute('aria-current')
  })
  const stop = stops.find(t => t.name === sec)
  try { history.replaceState(null, '', stop ? '#' + stop.slug : location.pathname + location.search) } catch {}
  for (let i = 2 * s - 5; i < 2 * s + 6; i++) for (const m of (pages[i]?.html || '').matchAll(/<img src="([^"]+)"/g)) new Image().src = m[1].replace(/&#(\d+);/g, (_, c) => String.fromCharCode(c))
}

/* ---- a sheet of paper: nested strips, each bent a little more than the last ---- */
function sheet(from, to) {
  const fwd = to > from, lo = Math.min(from, to), hi = Math.max(from, to)
  const F = pageHTML(2 * lo), B = pageHTML(2 * hi - 1)
  const hard = lo === 0 || hi === last, N = hard ? 1 : 8, w = P / N
  air.innerHTML = '<div class="cast l"></div><div class="cast r"></div>'
  const strips = []
  let host = air
  for (let i = 0; i < N; i++) {
    const d = document.createElement('div')
    d.className = 'strip' + (hard ? ' hard' : '')
    d.style.cssText = `left:${i ? w : P}px;width:${w}px`
    d.innerHTML = `<div class="face">${F}<div class="shade"></div></div><div class="face b">${B}<div class="shade"></div></div>`
    const [f, b] = d.children
    f.firstChild.style.left = -i * w + 'px'; b.firstChild.style.left = -(P - (i + 1) * w) + 'px'
    if (N > 1) { f.style.right = i < N - 1 ? '-.6px' : 0; b.style.left = i < N - 1 ? '-.6px' : 0 }
    host.append(d); host = d
    strips.push({ d, a: f.lastChild, b: b.lastChild })
  }
  const [cl, cr] = air.children
  const draw = t => {
    const curl = hard ? 0 : 75 * Math.sin(Math.PI * t), base = -180 * t
    let prev = 0
    strips.forEach((q, i) => {
      const k = N > 1 ? i / (N - 1) - .5 : 0
      const a = Math.max(-180, Math.min(0, base - (fwd ? 1 : -1) * k * curl))
      q.d.style.transform = `rotateY(${a - prev}deg)`; prev = a
      const lean = Math.sin(-a * Math.PI / 180)
      q.a.style.opacity = lean * .2; q.b.style.opacity = lean * .28
    })
    cr.style.opacity = t < .5 ? Math.sin(Math.PI * t) * .55 : (1 - t) * .8
    cl.style.opacity = t > .5 ? Math.sin(Math.PI * t) * .55 : t * .5
  }
  draw(fwd ? 0 : 1)
  if (fwd) { put(halves[1], 2 * to); if (to === last) $('br').style.visibility = 'hidden' }
  else { put(halves[0], 2 * to - 1); if (to === 0) $('bl').style.visibility = 'hidden' }
  return draw
}
const run = (draw, a, b, ms, ease) => new Promise(done => {
  const t0 = performance.now()
  const step = now => {
    const k = Math.min(1, Math.max(0, (now - t0) / ms))
    draw(a + (b - a) * ease(k)); k < 1 ? requestAnimationFrame(step) : done()
  }
  requestAnimationFrame(step)
})
const soft = k => k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2, out = k => 1 - (1 - k) ** 3, even = k => k

async function go(to, look) {
  to = Math.max(0, Math.min(last, to))
  if (busy) return
  if (look !== undefined) side = look
  if (to === s) return place()
  if (calm.matches) { s = to; return settle() }
  busy = true
  const dir = Math.sign(to - s), n = Math.min(6, Math.abs(to - s)), from = s
  for (let i = 1; i <= n; i++) {
    const nxt = i === n ? to : from + dir * Math.max(i, Math.round(Math.abs(to - from) * i / n))
    const draw = sheet(s, nxt), old = s
    s = nxt; place()
    await run(draw, dir > 0 ? 0 : 1, dir > 0 ? 1 : 0, n === 1 ? (old === 0 || nxt === last || nxt === 0 ? 900 : 750) : i === n ? 420 : 150, n === 1 ? soft : i === n ? out : even)
    settle()
  }
  busy = false
}
const goPage = i => go(Math.ceil(i / 2), i % 2 ? 0 : 1)
const next = () => { if (busy) return; if (one && side === 0 && s < last) { side = 1; place() } else if (s < last) go(s + 1, 0) }
const prev = () => { if (busy) return; if (one && side === 1 && s > 0) { side = 0; place() } else if (s > 0) go(s - 1, 1) }
$('next').onclick = next; $('prev').onclick = prev

/* ---- drag a page ---- */
let g = null, dragged = false
book.addEventListener('pointerdown', e => {
  dragged = false
  if (busy || e.button || !e.isPrimary || e.target.closest('#tabs')) return
  g = { x: e.clientX, id: e.pointerId, t: performance.now() }
})
addEventListener('pointermove', e => {
  if (!g || e.pointerId !== g.id) return
  const dx = e.clientX - g.x
  if (!g.on) {
    if (Math.abs(dx) < 8) return
    g.on = dragged = true; g.fwd = dx < 0
    book.setPointerCapture(g.id); book.classList.add('drag')
    const to = s + (g.fwd ? 1 : -1)
    if (to < 0 || to > last || calm.matches || (one && side === (g.fwd ? 0 : 1))) g.pan = true
    else { busy = true; g.to = to; g.draw = sheet(s, to) }
  }
  g.dx = dx
  if (!g.pan) {
    const X = (g.fwd ? P : -P) + dx * (one ? 2 : 1.25)
    g.v = Math.acos(Math.max(-1, Math.min(1, X / P))) / Math.PI
    g.draw(g.v)
  }
})
async function drop(e) {
  if (!g || e.pointerId !== g.id) return
  const d = g; g = null
  if (!d.on) return
  book.classList.remove('drag')
  if (d.pan) { if (d.dx < -30) next(); else if (d.dx > 30) prev(); return }
  const done = d.fwd ? d.v : 1 - d.v, quick = performance.now() - d.t < 280 && Math.abs(d.dx) > 30
  const ok = e.type !== 'pointercancel' && (done > .33 || quick)
  if (ok) { s = d.to; side = d.fwd ? 0 : 1; place() }
  await run(d.draw, d.v, ok === d.fwd ? 1 : 0, 420, out)
  settle(); busy = false
}
addEventListener('pointerup', drop); addEventListener('pointercancel', drop)
book.addEventListener('click', e => {
  if (dragged) { e.preventDefault(); e.stopPropagation(); return }
  if (busy) return
  const l = e.target.closest('[data-lift]'), j = e.target.closest('[data-go]')
  if (l) return lift(l)
  if (j) return goPage(+j.dataset.go)
  if (e.target.closest('a,button')) return
  e.clientX > book.getBoundingClientRect().left + P ? next() : prev()
}, true)
book.addEventListener('dragstart', e => e.preventDefault())

/* ---- lift a piece off the page, hold for the loupe ---- */
const box = $('lift'), print = $('print'), loupe = $('loupe')
let held = null
const others = [$('desk'), $('bar'), index]
async function lift(el) {
  const p = pieces[el.dataset.lift]
  print.src = p.src; print.alt = p.title || ''
  try { await print.decode() } catch {}
  if (held) return
  const im = el.querySelector('img').getBoundingClientRect(), k = print.naturalWidth / print.naturalHeight || 1
  const W = innerWidth - 40, H = innerHeight - 100, w = Math.min(W, H * k), h = w / k
  const x = (innerWidth - w) / 2, y = (innerHeight - 40 - h) / 2
  print.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;transition:none`
  const sc = Math.min(im.width / w, im.height / h)
  const back = `translate(${im.left + (im.width - w * sc) / 2 - x}px,${im.top + (im.height - h * sc) / 2 - y}px) scale(${sc})`
  print.style.transform = back
  $('note').textContent = 'Press and hold for the loupe'
  box.hidden = false; held = { el, back }
  others.forEach(o => o.inert = true)
  print.offsetWidth; print.style.transition = ''; print.style.transform = 'none'; box.classList.add('up'); $('back').focus({ preventScroll: true })
}
function lower() {
  if (!held || held.off) return
  held.off = true; loupe.style.display = 'none'
  print.style.transform = held.back; box.classList.remove('up')
  setTimeout(() => { box.hidden = true; others.forEach(o => o.inert = false); held.el.focus({ preventScroll: true }); held = null }, calm.matches ? 0 : 420)
}
let hold = 0, looked = false
const look = e => {
  const r = print.getBoundingClientRect(), z = Math.max(2, Math.min(4, print.naturalWidth / r.width))
  const x = e.clientX - r.left, y = e.clientY - r.top
  loupe.style.cssText = `display:block;left:${e.clientX}px;top:${e.clientY - (e.pointerType === 'touch' ? 110 : 0)}px;background-image:url("${print.src}");background-size:${r.width * z}px ${r.height * z}px;background-position:${111 - x * z}px ${111 - y * z}px`
}
print.addEventListener('pointerdown', e => { looked = false; print.setPointerCapture(e.pointerId); hold = setTimeout(() => { looked = true; look(e) }, 160) })
print.addEventListener('pointermove', e => { if (looked && e.buttons) look(e) })
for (const n of ['pointerup', 'pointercancel']) print.addEventListener(n, () => { clearTimeout(hold); loupe.style.display = 'none' })
print.addEventListener('contextmenu', e => e.preventDefault())
box.addEventListener('click', e => { if (e.target === print && looked) { looked = false; return } lower() })

addEventListener('keydown', e => {
  if (held) { if (e.key === 'Escape') lower(); return }
  if (e.key === 'ArrowRight' || e.key === 'PageDown') next()
  else if (e.key === 'ArrowLeft' || e.key === 'PageUp') prev()
  else if (e.key === 'Home') go(0, 1)
  else if (e.key === 'End') go(last, 0)
})

function size() {
  const W = innerWidth, H = innerHeight
  one = W / H < 1
  document.body.classList.toggle('single', one)
  const p = one ? Math.min(W - 36, (H - 146) * .75) : Math.min((W - 130) / 2, (H - 124) * .75)
  P = Math.max(160, Math.floor(p / 8) * 8)
  const st = document.documentElement.style
  st.setProperty('--p', P + 'px'); st.setProperty('--h', Math.round(P / .75) + 'px'); st.setProperty('--u', P / 100 + 'px')
  place()
}
addEventListener('resize', () => { size(); if (held) lower() })
const hash = () => { const t = stops.find(t => '#' + t.slug === location.hash); if (t) { s = Math.ceil(t.at / 2); side = 0; settle() } }
addEventListener('hashchange', () => { if (!busy) hash() })
size(); hash(); settle()
}
