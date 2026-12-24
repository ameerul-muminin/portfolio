import * as THREE from './lib/three.module.min.js'
import { W, H, pages, pieces, tabs, stops, last, ready, load, paint, paintTab, spot, TALL, manFront, manRun } from './pages.js'

const $ = id => document.getElementById(id)
const calm = matchMedia('(prefers-reduced-motion: reduce)'), coarse = matchMedia('(pointer: coarse)').matches
const desk = $('desk'), hot = $('hot'), canvas = $('gl')
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k

let gl
try { gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }) } catch { plain() }
if (gl) await start()

function plain() {
  document.body.classList.add('plain')
  const seen = new Set()
  for (const p of pages) for (const h of p.hot) if (h.lift !== undefined && !seen.has(h.lift)) {
    seen.add(h.lift); const im = new Image(); im.loading = 'lazy'; im.src = pieces[h.lift].src; im.alt = h.label; desk.append(im)
  }
  for (const h of pages[pages.length - 2].hot) { const a = document.createElement('a'); a.href = h.href; a.textContent = h.label; desk.append(a) }
}

async function start() {
await ready

/* ================= materials ================= */
gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 50, 2500)
scene.background = new THREE.Color('#cfcecb')
const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy())
const sketch = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c }
const texture = (cv, srgb = true) => { const t = new THREE.CanvasTexture(cv); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t }
const tile = (t, x, y) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(x, y); return t }

const weave = sketch(256, 256, (c, w) => {
  c.fillStyle = '#777'; c.fillRect(0, 0, w, w)
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const v = (x + y) % 2 ? 150 + Math.random() * 90 : 70 + Math.random() * 60
    c.fillStyle = `rgb(${v},${v},${v})`; (x + y) % 2 ? c.fillRect(x * 4, y * 4 + .5, 4, 3) : c.fillRect(x * 4 + .5, y * 4, 3, 4)
  }
})
const cloth = new THREE.MeshStandardMaterial({ color: '#e63f22', roughness: .85, bumpMap: tile(texture(weave, false), 1 / 34, 1 / 34), bumpScale: 2 })
const ink = new THREE.MeshStandardMaterial({ transparent: true, roughness: .9, polygonOffset: true, polygonOffsetFactor: -2, bumpMap: tile(texture(weave, false), W / 34, H / 34), bumpScale: .5 })
const edge = new THREE.MeshStandardMaterial({ roughness: 1, map: tile(texture(sketch(64, 256, (c, w, h) => {
  for (let y = 0; y < h; y++) { const v = 205 + Math.random() * 50 - (y % 5 === 0 ? 60 : 0); c.fillStyle = `rgb(${v},${v},${v * .97})`; c.fillRect(0, y, w, 1) }
})), .02, .16) })

/* ================= pages as textures ================= */
const RES = coarse ? 1200 : 1600, KEEP = coarse ? 10 : 18
const cache = new Map()
function tex(i) {
  let e = cache.get(i)
  if (e) { cache.delete(i); cache.set(i, e); return e }
  const cv = document.createElement('canvas'); cv.width = RES; cv.height = RES * .75
  const rv = document.createElement('canvas'); rv.width = RES / 2; rv.height = RES * .375 // height and gloss of what is glued on
  paint(i, cv, rv); e = { t: texture(cv), r: texture(rv, false), cv, rv }; cache.set(i, e)
  const waits = (pages[i]?.src || []).map(load)
  e.done = !waits.length
  if (waits.length) Promise.all(waits).then(() => { if (cache.get(i) !== e) return; paint(i, cv, rv); e.done = true; e.t.needsUpdate = e.r.needsUpdate = true; wake() })
  return e
}
/* small prints of every page, kept ready so sheets can stream past without waiting */
const small = new Map()
let quick = false
const bare = (() => { const cv = document.createElement('canvas'); cv.width = 400; cv.height = 300; paint(-1, document.createElement('canvas'), cv); return texture(cv, false) })()
function proof(i) {
  let e = small.get(i); if (e) return e
  const cv = document.createElement('canvas'); cv.width = coarse ? 600 : 800; cv.height = cv.width * .75
  paint(i, cv); e = { t: texture(cv), r: bare, done: !pages[i]?.src.length }; small.set(i, e)
  if (!e.done) e.wait = Promise.all(pages[i].src.map(load)).then(() => { paint(i, cv); e.done = e.t.needsUpdate = true; wake() })
  return e
}
function pick(i) {
  if (quick) return cache.get(i)?.done ? tex(i) : proof(i)
  const t = tex(i); return !cache.get(i).done && small.get(i)?.done ? small.get(i) : t
}
let proofing = false
async function proofs() { // one page at a time, nearest first, while nothing moves
  if (proofing || calm.matches) return
  proofing = true
  for (let k = 2; k < pages.length - 1; k++) {
    await new Promise(r => setTimeout(r, 40)); while (busy) await new Promise(r => setTimeout(r, 200))
    const e = proof(k); gl.initTexture(e.t); await e.wait
  }
}
function trim() {
  const used = new Set(); scene.traverse(o => o.material?.map && o.visible && used.add(o.material.map))
  for (const [i, e] of cache) { if (cache.size <= KEEP) break; if (!used.has(e.t)) { e.t.dispose(); e.r.dispose(); e.cv.width = e.rv.width = 0; cache.delete(i) } }
}
let idle = 0
function preload(s) {
  clearTimeout(idle)
  const want = [2 * s + 1, 2 * s + 2, 2 * s - 2, 2 * s - 3].filter(i => i > 0 && i < pages.length)
  for (const i of [2 * s + 3, 2 * s + 4, 2 * s - 4, 2 * s - 5]) pages[i]?.src.forEach(load)
  const next = () => { const i = want.shift(); if (i === undefined) return; if (!busy) { const e = tex(i); gl.initTexture(e.t); gl.initTexture(e.r); trim() } idle = setTimeout(next, 60) }
  idle = setTimeout(next, 120)
}

/* ================= the book, in page units (a page is 100 high) ================= */
const TH = 1.3, OVER = 1.6, LEAVES = last - 2, T = clamp(LEAVES * .24, 4.4, 9), N = 46
let swell = 1 // pressed flat when the book is shut
const count = s => clamp(s - 1, 0, LEAVES)
/* how high the open pages lie, x away from the gutter, when h of paper is under them */
const lie = (x, h) => TH + .1 + h * (1 - Math.exp(-((x / 4.5) ** 1.4))) + swell * Math.min(1.5, h * .4) * Math.exp(-(((x - 13) / 10) ** 2))
const slope = (x, h) => Math.atan((lie(x + .05, h) - lie(Math.max(0, x - .05), h)) / .1)
const U = Array.from({ length: N + 1 }, (_, i) => W * (i / N) ** 1.7)

/* the shape of one sheet: t runs from 0 (lying right) to 1 (lying left); lead bends it */
function curve(t, lead, hR, hL, eps, us = U) {
  const out = []; let x = 0, y = TH + .1 + eps, u = 0, i = 0
  const go = (du, k) => {
    const p = clamp(t + lead * (Math.min(k, W) / W - .5)), a = slope(k, hR) * (1 - p) + (Math.PI - slope(k, hL)) * p
    x += Math.cos(a) * du; y += Math.sin(a) * du
    y = Math.max(y, lie(Math.abs(x), x > 0 ? hR : hL) + eps * Math.min(1, k / 3)); return a
  }
  for (const target of us) {
    const steps = us === U ? 1 : Math.ceil((target - u) / 1.5) || 1, du = (target - u) / steps
    let a = slope(0, hR)
    for (let k = 0; k < steps; k++) a = go(du, u + du * (k + .5))
    u = target; out[i++] = [x, y, a]
  }
  return out
}
function strip(n) {
  const g = new THREE.BufferGeometry(), m = (n + 1) * 2, idx = []
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m * 3), 3).setUsage(THREE.DynamicDrawUsage))
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(m * 3), 3).setUsage(THREE.DynamicDrawUsage))
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(m * 2), 2))
  for (let i = 0; i < n; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3)
  g.setIndex(idx); return g
}
function shape(g, pts, z0, z1) {
  const p = g.attributes.position.array, n = g.attributes.normal.array
  pts.forEach(([x, y, a], i) => {
    p.set([x, y, z0, x, y, z1], i * 6); const nx = -Math.sin(a), ny = Math.cos(a); n.set([nx, ny, 0, nx, ny, 0], i * 6)
  })
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true
}
/* a printed strip of paper: one mesh per side */
function paper(us, u0, u1) {
  const g = strip(us.length - 1), g2 = new THREE.BufferGeometry()
  for (const k of ['position', 'normal']) g2.setAttribute(k, g.attributes[k])
  g2.setIndex(g.index); g2.setAttribute('uv', g.attributes.uv.clone())
  us.forEach((u, i) => { const k = (u - u0) / (u1 - u0); g.attributes.uv.array.set([k, 1, k, 0], i * 4); g2.attributes.uv.array.set([1 - k, 1, 1 - k, 0], i * 4) })
  const mk = (geo, side) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ roughness: 1, side, shadowSide: THREE.DoubleSide })); m.frustumCulled = false; m.receiveShadow = true; return m }
  const front = mk(g, THREE.FrontSide), back = mk(g2, THREE.BackSide), o = new THREE.Group()
  o.add(front, back); scene.add(o)
  return { o, front, back, g }
}
const RELIEF = 1.1
const setPage = (m, e) => { if (m.material.bumpMap !== e.r) { const had = !!m.material.bumpMap; m.material.bumpMap = m.material.roughnessMap = e.r; m.material.bumpScale = RELIEF; if (!had) m.material.needsUpdate = true } setMap(m, e.t) }
const setMap = (m, t) => { if (m.material.map !== t) { const had = !!m.material.map; m.material.map = t; if (m.material.emissive.r) m.material.emissiveMap = t; if (!had) m.material.needsUpdate = true } }

const rest = [paper(U, 0, W), paper(U, 0, W)] // left, right
rest[0].front.visible = false; rest[1].back.visible = false
const flyers = Array.from({ length: 10 }, () => { const f = paper(U, 0, W); f.front.castShadow = true; f.o.visible = false; for (const m of [f.front, f.back]) m.material.emissive.set('#4a443c'); return f }) // light comes through a lifted sheet

/* the block of sheets under each open page: front edge and fore-edge */
edge.shadowSide = THREE.DoubleSide
const blocks = [0, 1].map(right => {
  const g = strip(N + 1), m = new THREE.Mesh(g, edge); if (!right) g.index.array.reverse(); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m
})
function block(m, pts, h) {
  m.visible = h > .02; if (!m.visible) return
  const p = m.geometry.attributes.position.array, n = m.geometry.attributes.normal.array, uv = m.geometry.attributes.uv.array
  pts.forEach(([x, y], i) => { p.set([x, y, H / 2, x, TH, H / 2], i * 6); n.set([0, 0, 1, 0, 0, 1], i * 6); uv.set([x, y, x, TH], i * 4) })
  const [x, y] = pts[N], j = N + 1, s = Math.sign(x)
  p.set([x, y, -H / 2, x, TH, -H / 2], j * 6); n.set([s, 0, 0, s, 0, 0], j * 6); uv.set([H, y, H, TH], j * 4)
  for (const k of ['position', 'normal', 'uv']) m.geometry.attributes[k].needsUpdate = true
}

/* cloth boards */
function slab(w, h, th, r) {
  const s = new THREE.Shape(), b = .28, x = -w / 2 + b, y = -h / 2 + b, X = w / 2 - b, Y = h / 2 - b
  s.moveTo(x + r, y); s.lineTo(X - r, y); s.quadraticCurveTo(X, y, X, y + r); s.lineTo(X, Y - r); s.quadraticCurveTo(X, Y, X - r, Y); s.lineTo(x + r, Y); s.quadraticCurveTo(x, Y, x, Y - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y)
  const g = new THREE.ExtrudeGeometry(s, { depth: th - 2 * b, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 5 })
  g.translate(0, 0, -(th - 2 * b) / 2); g.rotateX(-Math.PI / 2)
  const m = new THREE.Mesh(g, cloth); m.castShadow = m.receiveShadow = true; return m
}
function sheetOn(y, up, flip) { // a flat printed area on a board
  const g = new THREE.BufferGeometry(), x0 = .4, x1 = W + .4, z = H / 2, u = flip ? [1, 0] : [0, 1]
  g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, -z, x1, y, -z, x0, y, z, x1, y, z], 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, up, 0, 0, up, 0, 0, up, 0, 0, up, 0], 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute([u[0], 1, u[1], 1, u[0], 0, u[1], 0], 2))
  g.setIndex(up > 0 ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 1, 3, 2]); return g
}
function board(y0, inner, outer) {
  const o = new THREE.Group(), b = slab(W + OVER + .2, H + 2 * OVER, TH, .7), up = y0 ? 1 : -1
  b.position.set((W + OVER + .2) / 2, y0 ? -TH / 2 : TH / 2, 0); o.add(b)
  const lining = new THREE.Mesh(sheetOn(up * .03, up, up < 0), new THREE.MeshStandardMaterial({ map: tex(inner).t, roughness: .9, bumpMap: tex(inner).r, bumpScale: RELIEF })); lining.receiveShadow = true; o.add(lining)
  const art = new THREE.Mesh(sheetOn(-up * (TH + .03), -up, up > 0), ink.clone()); art.material.map = tex(outer).t; art.receiveShadow = true; o.add(art)
  scene.add(o); return { o, lining, art }
}
const front = board(0, 1, 0), backB = board(1, pages.length - 2, pages.length - 1)
const spineL = T + 2 * TH, spine = slab(spineL, H + 2 * OVER, TH, .5); scene.add(spine)

/* index tabs, glued to the first sheet of each section */
const TU = [W - 3, W + 1, W + 3, W + 7]
const flags = tabs.map((t, i) => {
  const f = paper(TU, W - 1.6, W + 7), face = m => { const cv = sketch(270, 408, () => {}); paintTab(t, cv, m); return texture(cv) }
  setMap(f.front, face(false)); setMap(f.back, face(true)); f.front.castShadow = true
  return { ...f, leaf: Math.floor(t.at / 2), z: -H / 2 + 6 + i * 16 }
})
const outer = document.createElement('nav'); outer.setAttribute('aria-label', 'Sections'); outer.id = 'tabs'

/* ================= desk and light ================= */
const top = sketch(1024, 1024, (c, w) => {
  c.fillStyle = '#d6d4cf'; c.fillRect(0, 0, w, w)
  for (let i = 0; i < 260; i++) { // soft, worn patches, drawn wrapping round so the tile has no seam
    const x = Math.random() * w, y = Math.random() * w, r = 40 + Math.random() * 150, a = Math.random() * .035
    for (const dx of [-w, 0, w]) for (const dy of [-w, 0, w]) { const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); g.addColorStop(0, i % 2 ? `rgba(255,255,255,${a})` : `rgba(90,80,70,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w) }
  }
  const d = c.getImageData(0, 0, w, w), a = d.data
  for (let i = 0; i < a.length; i += 4) { const n = (Math.random() - .5) * 11; a[i] += n; a[i + 1] += n; a[i + 2] += n }
  c.putImageData(d, 0, 0)
})
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshStandardMaterial({ map: tile(texture(top), 5, 5), roughness: .95 }))
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground)
/* soft contact shadow under the book */
const soot = texture(sketch(256, 128, (c, w, h) => { c.filter = 'blur(7px)'; c.fillStyle = '#000'; c.fillRect(22, 22, w - 44, h - 44) }))
const contact = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: soot, transparent: true, opacity: .42, depthWrite: false }))
contact.rotation.x = -Math.PI / 2; contact.position.y = .05; scene.add(contact)

scene.add(new THREE.HemisphereLight('#f4f7ff', '#d8cfc4', 1.55))
const sun = new THREE.SpotLight('#fff3e2', 2.1, 0, .36, .6, 0)
sun.position.set(-260, 520, -230); sun.target.position.set(0, 0, 0)
sun.castShadow = true; sun.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048); sun.shadow.radius = 5; sun.shadow.normalBias = .35; sun.shadow.bias = -.0004
sun.shadow.camera.near = 300; sun.shadow.camera.far = 1000
sun.map = texture(sketch(512, 512, (c, w) => { // light through a window
  c.fillStyle = '#c9c9c9'; c.fillRect(0, 0, w, w); c.filter = 'blur(9px)'; c.translate(w / 2, w / 2); c.rotate(.5); c.fillStyle = '#fff'
  for (let y = -3; y < 3; y++) for (let x = -2; x < 2; x++) c.fillRect(x * 128 + 7, y * 100 + 6, 114, 88)
}))
scene.add(sun, sun.target)

/* ================= state: s = leaves turned; side = which page a narrow screen looks at ================= */
let s = 0, side = 1, single = false, busy = false, flights = [], ratio = 1
const lerpAng = f => f * f * (3 - 2 * f)
function pose() {
  const lo = flights.length ? flights[0].lo : s, hi = flights.length ? flights.at(-1).hi : s
  let turned = count(lo), f = lo > 0 ? 1 : 0, b = hi === last && !flights.length ? 1 : 0
  for (const x of flights) { if (x.kind === 'front') f = x.t; else if (x.kind === 'back') b = x.t; else turned += x.t * (x.hi - x.lo) }
  swell = f * f * (1 - b) * (1 - b)
  const hL = turned / LEAVES * T, hR = T - hL
  const L = curve(1, 0, hR, hL, 0), R = curve(0, 0, hR, hL, 0)
  const l = Math.min(lo, last - 1), r = Math.max(hi, 1)
  rest[0].o.visible = l > 1; if (l > 1) { shape(rest[0].g, L, -H / 2, H / 2); setPage(rest[0].back, pick(2 * l - 1)) }
  rest[1].o.visible = r < last - 1; if (r < last - 1) { shape(rest[1].g, R, -H / 2, H / 2); setPage(rest[1].front, pick(2 * r)) }
  block(blocks[0], L, hL); block(blocks[1], R, hR)

  let k = 0
  const fl = flights.filter(x => x.kind === 'paper')
  for (const x of fl) {
    const o = flyers[k]; x.eps = mix(fl.length - k, k + 1, x.t) * .06
    x.lead = (x.fwd ? 1 : -1) * .62 * Math.sin(Math.PI * x.t) * (1.15 - (x.fwd ? x.t : 1 - x.t) * .9)
    o.o.visible = true; shape(o.g, curve(x.t, x.lead, hR, hL, x.eps), -H / 2, H / 2)
    setPage(o.front, pick(2 * x.lo)); setPage(o.back, pick(2 * x.hi - 1)); k++
  }
  for (; k < flyers.length; k++) flyers[k].o.visible = false
  flags.forEach(g => {
    const x = fl.find(x => x.lo <= g.leaf && g.leaf < x.hi)
    const depth = (g.leaf - 1) / LEAVES
    const t = x ? x.t : g.leaf < lo ? 1 : 0
    const pts = x ? curve(t, x.lead, hR, hL, x.eps, TU) : t ? curve(1, 0, hR, Math.max(0, depth * T), .1, TU) : curve(0, 0, Math.max(0, (1 - depth) * T - .1), hL, .02, TU)
    shape(g.g, pts, g.z, g.z + 13); g.pts = pts
  })
  const cover = (o, k) => { o.o.position.y = mix(TH + T + .3, TH, k) }
  cover(front, lerpAng(f)); front.o.rotation.z = Math.PI * f
  cover(backB, 1 - lerpAng(b)); backB.o.rotation.z = Math.PI * b
  const q = f < 1 ? 1 - f : b, sg = f < 1 ? -1 : 1
  spine.visible = q > 0 // under the pages when the book lies open
  spine.rotation.z = Math.PI / 2 * q; spine.position.set(sg * TH * .42 * q, mix(TH * .45, spineL / 2, lerpAng(q)), 0)
  const x0 = f < 1 ? mix(0, -W, f) : -W, x1 = b > 0 ? mix(W, 0, b) : W
  contact.scale.set(((x1 - x0) + 16) * 1.12, (H + 14) * 1.25, 1); contact.position.x = (x0 + x1) / 2 + 2; contact.position.z = 2
}

/* ================= the stickyman =================
   He is the i on the cover. Opening the book throws him in the air; he lands inside, runs to the corner and lives there.
   A turning sheet makes him hop, a flip makes him run. */
const CELL = 640, FOOT = 560 // his canvas, in the units of the tracing
const man = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = coarse ? 384 : 512
  const t = texture(cv), geo = new THREE.PlaneGeometry(CELL / TALL, CELL / TALL); geo.translate(0, (FOOT - CELL / 2) / TALL, 0); geo.rotateX(-Math.PI / 2)
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .95, depthTest: false, depthWrite: false }))
  m.renderOrder = 9; m.castShadow = true; m.frustumCulled = false; m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: t, alphaTest: .5 })
  scene.add(m); return { cv, t, m, pose: '', stride: 0, x: 0, z: 0, mode: 'home', t0: 0, was: 0 }
})()
function dress(id, f) { // draw a pose, unless he is already in it
  if (man.pose === id) return
  man.pose = id; const c = man.cv.getContext('2d'), k = man.cv.width / CELL
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, man.cv.width, man.cv.height); c.setTransform(k, 0, 0, k, CELL / 2 * k, FOOT * k); f(c); man.t.needsUpdate = true
}
const stand = (o = {}) => dress('f' + Object.values(o).map(v => v.toFixed(2)), c => manFront(c, o)), stride = p => dress('r' + (p % 1).toFixed(3), c => manRun(c, p))
const HOME = { x: W - 10, z: H / 2 - 5.5, size: 15 }, COVER = { x: spot.x + .4, z: spot.y - H / 2, size: spot.size }, LAND = { x: 24, z: HOME.z }
const CROUCH = 230, AIR = 900, SQUASH = 170, DASH = 1050
function put(x, y, z, size, turn = 0) { const m = man.m; m.visible = size > 0; m.position.set(x, y, z); m.rotation.z = turn; m.scale.setScalar(size) }
/* where he is now; returns whether he is still moving */
function act(now) {
  const dt = Math.min(60, now - man.was); man.was = now
  const lo = flights.length ? flights[0].lo : s, hi = flights.length ? flights.at(-1).hi : s, cover = flights.find(x => x.kind === 'front'), back = flights.find(x => x.kind === 'back'), sheets = flights.filter(x => x.kind === 'paper')
  const ground = x => lie(x, T - count(s) / LEAVES * T) + .35
  if (man.mode === 'leap' && (s !== 1 || sheets.length || thumb)) man.mode = 'home'
  const t = now - man.t0
  if (man.mode === 'leap' && t >= CROUCH) {
    const a = Math.PI * (cover ? cover.t : 1), u = clamp((t - CROUCH) / AIR)
    if (u < 1) {
      const from = COVER.x + .4, x = mix(from, LAND.x, u * u * (3 - 2 * u)), z = mix(COVER.z, LAND.z, u), top_ = TH + T + 1
      const lid = Math.cos(a) > 0 && x < W * Math.cos(a) ? x * Math.tan(a) + top_ + 3 : 0 // the cover pushes him up
      const y = Math.max(mix(top_, ground(LAND.x), u) + 4 * 118 * u * (1 - u), lid)
      const fly = Math.sin(Math.PI * clamp(u * 1.1)); stand({ arm: 128 * fly, open: 26 * fly, up: 34 * Math.sin(Math.PI * u) }); put(x, y, z, mix(COVER.size, HOME.size, u * u), 0)
      return true
    }
    const q = t - CROUCH - AIR
    if (q < SQUASH) { stand({ arm: 40 * (1 - q / SQUASH), squash: .3 * Math.sin(Math.PI * q / SQUASH) }); put(LAND.x, ground(LAND.x), LAND.z, HOME.size); return true }
    const v = clamp((q - SQUASH) / DASH)
    if (v < 1) { const x = mix(LAND.x, HOME.x, v * (2 - v) * .4 + v * .6); man.stride += dt / 430; stride(man.stride); put(x, ground(x), HOME.z, HOME.size); return true }
    man.mode = 'rest'; man.t0 = now
  }
  if ((cover && !(sheets.length && cover.t > .5)) || (s === 0 && !flights.length)) { // stuck to the front cover
    const a = Math.PI * (cover ? cover.t : 0), y = TH + .12, sq = man.mode === 'leap' ? Math.sin(Math.PI * clamp(t / CROUCH)) : 0
    stand({ squash: .2 * sq }); const h = front.o.position.y
    put(COVER.x * Math.cos(a) - y * Math.sin(a), h + COVER.x * Math.sin(a) + y * Math.cos(a), COVER.z, COVER.size, a); return man.mode === 'leap'
  }
  if (back || (s === last && !flights.length)) { // shut in with the back cover
    const a = Math.PI * (back ? back.t : 1); stand(); put(HOME.x * Math.cos(a) - .4 * Math.sin(a), backB.o.position.y + HOME.x * Math.sin(a) + .4 * Math.cos(a), HOME.z, back || s !== last ? HOME.size : 0, a); return false
  }
  if (sheets.length) {
    if (quick) { man.stride += dt / 400; man.mode = 'run'; stride(man.stride); put(HOME.x, ground(HOME.x) + 3, HOME.z, HOME.size); return true }
    const x = sheets[0], u = clamp((x.fwd ? x.t : 1 - x.t) * 1.25), v = x.fwd ? u : clamp(((1 - x.t) - .15) / .85), f = Math.sin(Math.PI * v) // over the sheet
    stand({ arm: 118 * f, open: 16 * f, up: 26 * f, squash: 0 }); put(HOME.x, ground(HOME.x) + 40 * f, HOME.z, HOME.size); man.mode = 'hop'; return false
  }
  if (man.mode === 'run' || man.mode === 'hop') { man.mode = 'rest'; man.t0 = now }
  const r = man.mode === 'rest' ? (now - man.t0) / 260 : 1
  stand(r < 1 && !calm.matches ? { squash: .16 * Math.sin(Math.PI * r) } : {}); put(HOME.x, ground(HOME.x), HOME.z, HOME.size)
  if (r >= 1) man.mode = 'home'
  return r < 1
}
function leap(wait) { if (!calm.matches) { man.mode = 'leap'; man.t0 = performance.now() - (wait ? 0 : CROUCH); wake() } }

/* ---- camera ---- */
const aim = { x: W / 2, d: 600 }, eye = { x: W / 2, d: 600, px: 0, py: 0 }, want = { px: 0, py: 0 }
const TILT = .27
function look(e) {
  const a = TILT + e.py * .035, b = e.px * .045
  cam.position.set(e.x + Math.sin(b) * e.d, Math.cos(a) * Math.cos(b) * e.d, Math.sin(a) * e.d + 3)
  cam.up.set(0, 0, -1); cam.lookAt(e.x, 0, 3); cam.updateMatrixWorld()
}
const v3 = new THREE.Vector3(), project = (x, y, z) => { v3.set(x, y, z).project(cam); return [(v3.x + 1) / 2 * innerWidth, (1 - v3.y) / 2 * innerHeight] }
function frame() {
  const Wd = innerWidth, Hd = innerHeight, half = single ? W / 2 + 3 : W + 9
  let a = 200, b = 2400
  for (let i = 0; i < 24; i++) { // step back until the book fits
    const d = (a + b) / 2; look({ x: 0, d, px: 0, py: 0 })
    const [x] = project(half, T, H / 2), [, y0] = project(0, T, -H / 2 - 3), [, y1] = project(0, 0, H / 2 + 3)
    x > Wd - 8 || y0 < (single ? 62 : 22) || y1 > Hd - 62 ? a = d : b = d
  }
  aim.d = b; place()
}
function place() {
  if (single) { if (s === 0) side = 1; if (s === last) side = 0 }
  aim.x = s === 0 ? W / 2 : s === last ? -W / 2 : single ? (side ? W / 2 : -W / 2) : 0
  if (calm.matches) { eye.x = aim.x; eye.d = aim.d }
  wake()
}

/* ---- real buttons and links over the printed ones ---- */
let areas = []
const sideNow = i => i % 2 ? 0 : 1
function areasFor(i) {
  if (i === 0 || i < 0 || i >= pages.length) return
  const left = i % 2 === 1, flat = i === 1 || i === pages.length - 2
  for (const h of pages[i].hot) {
    let e
    if (h.href) { e = document.createElement('a'); e.href = h.href; if (!h.href.startsWith('mailto')) e.target = '_blank'; e.rel = 'noopener' }
    else { e = document.createElement('button'); if (h.go !== undefined) e.onclick = () => goPage(h.go); else { e.className = 'piece'; e.dataset.lift = h.lift } }
    e.setAttribute('aria-label', h.label); e.draggable = false
    if (h.dup) { e.tabIndex = -1; e.setAttribute('aria-hidden', 'true') }
    const hs = (left ? count(s) : LEAVES - count(s)) / LEAVES * T
    const X = u => left ? -(W - u) : u, Y = u => flat ? TH : lie(Math.abs(X(u)), hs)
    areas.push({ e, c: [[X(h.x), Y(h.x), h.y - H / 2], [X(h.x + h.w), Y(h.x + h.w), h.y - H / 2], [X(h.x), Y(h.x), h.y + h.h - H / 2], [X(h.x + h.w), Y(h.x + h.w), h.y + h.h - H / 2]] })
    hot.append(e)
  }
}
const tabButtons = tabs.map((t, i) => { const b = document.createElement('button'); b.setAttribute('aria-label', t.title); b.onclick = () => goPage(t.at); outer.append(b); return b })
const bar = $('index')
bar.append(...tabs.map(t => { const b = document.createElement('button'); b.textContent = t.title; b.onclick = () => goPage(t.at); return b }))
function lay() {
  const box = (e, cs) => {
    const q = cs.map(c => project(...c)), xs = q.map(p => p[0]), ys = q.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys)
    e.style.cssText = `left:${x}px;top:${y}px;width:${Math.max(...xs) - x}px;height:${Math.max(...ys) - y}px`
  }
  for (const a of areas) box(a.e, a.c)
  flags.forEach((g, i) => { const [a, b] = [g.pts[1], g.pts[3]]; box(tabButtons[i], [[a[0], a[1], g.z], [b[0], b[1], g.z + 13]]); tabButtons[i].style.position = 'absolute' })
}

function settle() {
  flights = []; areas = []; const focused = hot.contains(document.activeElement) && !outer.contains(document.activeElement)
  hot.replaceChildren(outer); outer.hidden = single
  if (s < last) areasFor(2 * s); if (s > 0) areasFor(2 * s - 1)
  if (focused) $('next').focus({ preventScroll: true })
  const sec = pages[Math.min(2 * s, pages.length - 1)]?.sec || pages[2 * s - 1]?.sec
  $('where').textContent = s === 0 ? 'Open the book' : s === last ? 'The end' : sec || 'Contents'
  $('prev').disabled = s === 0; $('next').disabled = s === last
  tabs.forEach((t, i) => { for (const n of [tabButtons[i], bar.children[i]]) t.title === sec ? n.setAttribute('aria-current', 'true') : n.removeAttribute('aria-current') })
  const stop = s > 0 && s < last && stops.find(t => t.title === sec)
  try { history.replaceState(null, '', stop ? '#' + stop.slug : location.pathname + location.search) } catch {}
  place(); trim(); preload(s); if (s) proofs()
}

/* ---- turning ---- */
function leaf(from, to) { // the one flight between two neighbouring openings
  const lo = Math.min(from, to), fwd = to > from
  return { kind: lo === 0 ? 'front' : lo === last - 1 ? 'back' : 'paper', lo, hi: lo + 1, fwd, t: fwd ? 0 : 1 }
}
const soft = k => k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2, out = k => 1 - (1 - k) ** 3, spring = k => 1 - (1 - k) ** 1.7 // a sheet let go by a thumb jumps
const run = (ms, f) => new Promise(done => { const t0 = performance.now(); const step = now => { const t = Math.max(0, now - t0); f(t); wake(); t < ms ? requestAnimationFrame(step) : done() }; requestAnimationFrame(step) })
/* One loop sends every sheet, one leaf at a time. It runs until the goal is reached, or for as long as a thumb holds the book. */
let thumb = 0, goal = 0, flowing = false
const room = d => d > 0 ? s < last - 1 : s > 1 // a held flip stops before it shuts the book
async function flow(slow) {
  busy = flowing = true; clearTimeout(idle); hot.replaceChildren(); areas = []
  flights = []; quick = !slow
  let due = 0, sent = 0, dir = 0
  const order = [], far = Math.abs(goal - s)
  await new Promise(done => {
    const step = now => {
      if (thumb && !room(thumb) && s !== 0 && s !== last) thumb = 0
      if (thumb) { if (!flights.length || thumb === dir) goal = s + thumb } // a thumb that changes its mind waits for the sheets in the air
      const d = Math.sign(goal - s)
      if (thumb || far > 1 || sent) quick = true
      if (d && now >= due && (d === dir || !flights.length) && order.filter(x => x.kind === 'paper').length < flyers.length) {
        dir = d
        const lo = d > 0 ? s : s - 1, kind = lo === 0 ? 'front' : lo === last - 1 ? 'back' : 'paper', one = kind === 'paper' && !quick
        const x = { kind, lo, hi: lo + 1, fwd: d > 0, t: d > 0 ? 0 : 1, p: 0, t0: now, ms: kind !== 'paper' ? 1000 : one ? 850 : 560, ease: kind !== 'paper' || one ? soft : spring }
        if (kind === 'front' && d > 0 && goal === 1 && !thumb) { x.t0 += CROUCH - 60; leap(true) }
        order.push(x); d > 0 ? flights.push(x) : flights.unshift(x)
        const gap = kind !== 'paper' ? 420 : thumb ? Math.max(92, 190 - sent * 16) : clamp(1500 / far, 60, 120)
        due = now + gap; sent++; s += d
        place()
      }
      if (thumb) goal = s
      let ahead = 9
      for (const x of order) { // no sheet overtakes the one before it
        x.p = Math.min(x.ease(clamp((now - x.t0) / x.ms)), ahead >= 1 ? 1 : Math.max(0, ahead - .03)); ahead = x.p; x.t = x.fwd ? x.p : 1 - x.p
      }
      while (order.length > 1 && order[0].p >= 1) { const x = order.shift(); flights.splice(flights.indexOf(x), 1) }
      wake()
      if (order.length === 1 && order[0].p >= 1) { order.length = 0; if (goal === s && !thumb) return done(); flights = [] }
      requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  })
  settle(); busy = flowing = quick = false; wake()
}
async function go(to, sd) {
  to = clamp(to, 0, last)
  if (busy) return
  if (sd !== undefined) side = sd
  if (to === s) return place()
  if (calm.matches) { s = to; return settle() }
  busy = true
  // have the first and last pictures ready, but never wait long
  await Promise.race([Promise.all([2 * to, 2 * to - 1].flatMap(i => pages[i]?.src || []).map(load)), new Promise(r => setTimeout(r, 400))])
  if (!flowing) { goal = clamp(to + extra, 0, last); extra = 0; flow(Math.abs(goal - s) === 1) }
}
const goPage = i => go(Math.ceil(i / 2), sideNow(i))
let extra = 0 // clicks that come while a sheet is still in the air send another one after it
const more = d => { if (flowing) goal = clamp(goal + d, 0, last); else if (!g) extra += d }
const next = () => { if (busy) return more(1); if (single && side === 0 && s < last) { side = 1; place() } else if (s < last) go(s + 1, s ? 0 : 1) }
const prev = () => { if (busy) return more(-1); if (single && side === 1 && s > 0) { side = 0; place() } else if (s > 0) go(s - 1, 1) }

/* ---- hold to flip: on a page, on an arrow, or with an arrow key ---- */
function press(d) { // returns whether the book started to flip
  if (calm.matches || held || g?.on || !(room(d) || (d > 0 ? s === 0 : s === last))) return false
  thumb = d; if (single) side = 1
  if (!busy) flow(false)
  return true
}
const release = () => { thumb = 0 }
for (const [id, d, f] of [['next', 1, next], ['prev', -1, prev]]) {
  let wait = 0, ran = false
  $(id).addEventListener('pointerdown', e => { ran = false; clearTimeout(wait); if (!e.button) wait = setTimeout(() => { ran = press(d) }, 260) })
  for (const n of ['pointerup', 'pointercancel', 'pointerleave']) $(id).addEventListener(n, () => { clearTimeout(wait); if (ran) release() })
  $(id).onclick = () => { if (ran) ran = false; else f() }
  $(id).addEventListener('contextmenu', e => e.preventDefault())
}
addEventListener('keyup', e => { if (/^(Arrow(Left|Right)|Page(Up|Down))$/.test(e.key)) release() })
addEventListener('blur', release)

/* ---- drag a page ---- */
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -TH), hit = new THREE.Vector3()
function worldX(e) { ray.setFromCamera({ x: e.clientX / innerWidth * 2 - 1, y: 1 - e.clientY / innerHeight * 2 }, cam); return ray.ray.intersectPlane(plane, hit) ? hit.x : 0 }
let g = null, dragged = false
let wait = 0
const ahead = e => s === 0 || s < last && (single ? e.clientX > innerWidth * .33 : worldX(e) > 0) // which way a click or a hold goes
desk.addEventListener('pointerdown', e => {
  dragged = false; clearTimeout(wait); if (e.button || !e.isPrimary) return
  const d = ahead(e) ? 1 : -1
  const id = wait = setTimeout(() => requestAnimationFrame(() => setTimeout(() => { // a slow machine may still have a drag to report
    if (wait === id && press(d)) { g = null; dragged = true; desk.setPointerCapture(e.pointerId) }
  })), 260)
  if (!busy) g = { x: e.clientX, w: worldX(e), id: e.pointerId, t: performance.now() }
})
addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse' && !calm.matches) { want.px = e.clientX / innerWidth * 2 - 1; want.py = e.clientY / innerHeight * 2 - 1; wake() }
  if (!g || e.pointerId !== g.id) return
  const dx = e.clientX - g.x
  if (!g.on) {
    if (Math.abs(dx) < 8) return
    clearTimeout(wait); wait = 0; g.on = dragged = true; g.fwd = dx < 0; desk.setPointerCapture(g.id); desk.classList.add('drag')
    const to = s + (g.fwd ? 1 : -1)
    if (to < 0 || to > last || calm.matches || (single && side === (g.fwd ? 0 : 1))) g.pan = true
    else { busy = true; clearTimeout(idle); g.to = to; flights = [leaf(s, to)]; g.f = flights[0]; hot.replaceChildren(); areas = [] }
  }
  g.dx = dx
  if (!g.pan) {
    const X = (g.fwd ? W : -W) + (worldX(e) - g.w) * (single ? 2 : 1.2)
    g.f.t = Math.acos(clamp(X / W, -1, 1)) / Math.PI; wake()
  }
})
async function drop(e) {
  clearTimeout(wait); wait = 0; release(); setTimeout(() => { dragged = false })
  if (!g || e.pointerId !== g.id) return
  const d = g; g = null
  if (!d.on) return
  desk.classList.remove('drag')
  if (d.pan) { if (d.dx < -30) next(); else if (d.dx > 30) prev(); return }
  const done = d.fwd ? d.f.t : 1 - d.f.t, quick = performance.now() - d.t < 280 && Math.abs(d.dx) > 30
  const ok = e.type !== 'pointercancel' && (done > .33 || quick), from = d.f.t, to = ok === d.fwd ? 1 : 0
  if (ok && d.f.kind === 'front' && d.fwd) leap(false)
  if (ok) { s = d.to; side = d.fwd && s > 1 ? 0 : 1; place() }
  await run(340, t => { d.f.t = mix(from, to, out(clamp(t / 340))) })
  settle(); busy = false
  if (thumb) flow(false)
  else if (extra) { const n = extra; extra = 0; go(s + n) }
}
addEventListener('pointerup', drop); addEventListener('pointercancel', drop)
desk.addEventListener('click', e => {
  if (dragged) { dragged = false; e.preventDefault(); e.stopPropagation(); return }
  if (busy) return ahead(e) ? next() : prev()
  const l = e.target.closest('[data-lift]')
  if (l) return lift(l)
  if (e.target.closest('a,button')) return
  ahead(e) ? next() : prev()
}, true)
desk.addEventListener('contextmenu', e => { if (thumb || e.pointerType === 'touch') e.preventDefault() })
desk.addEventListener('dragstart', e => e.preventDefault())

/* ---- lift a piece off the page, hold for the loupe ---- */
const box = $('lift'), print = $('print'), loupe = $('loupe'), others = [desk, $('bar'), bar]
let held = null
async function lift(el) {
  const p = pieces[el.dataset.lift]
  print.src = p.src; print.alt = p.title || ''
  try { await print.decode() } catch {}
  if (held) return
  const im = el.getBoundingClientRect(), k = print.naturalWidth / print.naturalHeight || 1
  const w = Math.min(innerWidth - 40, (innerHeight - 100) * k), h = w / k, x = (innerWidth - w) / 2, y = (innerHeight - 40 - h) / 2
  print.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;transition:none`
  const sc = Math.min(im.width / w, im.height / h), back = `translate(${im.left + (im.width - w * sc) / 2 - x}px,${im.top + (im.height - h * sc) / 2 - y}px) scale(${sc})`
  print.style.transform = back
  $('note').textContent = 'Press and hold for the loupe'
  box.hidden = false; held = { el, back }; others.forEach(o => o.inert = true)
  print.offsetWidth; print.style.transition = ''; print.style.transform = 'none'; box.classList.add('up'); $('back').focus({ preventScroll: true })
}
function lower() {
  if (!held || held.off) return
  held.off = true; loupe.style.display = 'none'; print.style.transform = held.back; box.classList.remove('up')
  setTimeout(() => { box.hidden = true; others.forEach(o => o.inert = false); held.el.focus({ preventScroll: true }); held = null }, calm.matches ? 0 : 420)
}
let hold = 0, looked = false
const peer = e => {
  const r = print.getBoundingClientRect(), z = clamp(print.naturalWidth / r.width, 2, 7), x = e.clientX - r.left, y = e.clientY - r.top
  loupe.style.cssText = `display:block;left:${e.clientX}px;top:${e.clientY - (e.pointerType === 'touch' ? 110 : 0)}px;background-image:url("${print.src}");background-size:${r.width * z}px ${r.height * z}px;background-position:${111 - x * z}px ${111 - y * z}px`
}
print.addEventListener('pointerdown', e => { looked = false; print.setPointerCapture(e.pointerId); hold = setTimeout(() => { looked = true; peer(e) }, 160) })
print.addEventListener('pointermove', e => { if (looked && e.buttons) peer(e) })
for (const n of ['pointerup', 'pointercancel']) print.addEventListener(n, () => { clearTimeout(hold); loupe.style.display = 'none' })
print.addEventListener('contextmenu', e => e.preventDefault())
box.addEventListener('click', e => { if (e.target === print && looked) { looked = false; return } lower() })

addEventListener('keydown', e => {
  if (held) { if (e.key === 'Escape') lower(); return }
  const d = e.key === 'ArrowRight' || e.key === 'PageDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'PageUp' ? -1 : 0
  if (d) { if (!e.repeat) d > 0 ? next() : prev(); else if (calm.matches) d > 0 ? next() : prev(); else if (!thumb) press(d) }
  else if (e.key === 'Home') go(0, 1)
  else if (e.key === 'End') go(last, 0)
})

/* ---- draw only when something moves ---- */
let ticking = false, before = 0
function wake() { if (!ticking) { ticking = true; before = performance.now(); requestAnimationFrame(tick) } }
function tick(now) {
  const k = 1 - Math.exp(-Math.min(60, now - before) / 130); before = now
  let moving = false
  for (const [n, to] of [['x', aim.x], ['d', aim.d], ['px', want.px], ['py', want.py]]) {
    if (Math.abs(to - eye[n]) > (n[0] === 'p' ? .002 : .03)) { eye[n] += (to - eye[n]) * k; moving = true } else eye[n] = to
  }
  if (act(now)) moving = true
  look(eye); pose(); gl.render(scene, cam); if (!flights.length) lay()
  ticking = false; if (moving) { ticking = true; requestAnimationFrame(tick) }
}
function size() {
  single = innerWidth / innerHeight < 1; document.body.classList.toggle('single', single); outer.hidden = single
  gl.setPixelRatio(Math.min(2, devicePixelRatio)); gl.setSize(innerWidth, innerHeight, false)
  cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); frame()
}
addEventListener('resize', () => { size(); eye.d = aim.d; if (held) lower() })
const hash = () => { const t = stops.find(t => '#' + t.slug === location.hash); if (t) { s = Math.ceil(t.at / 2); side = sideNow(t.at); settle() } }
addEventListener('hashchange', () => { if (!busy) hash() })
size(); hash(); settle(); eye.x = aim.x; eye.d = aim.d
}
