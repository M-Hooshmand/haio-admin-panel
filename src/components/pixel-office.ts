"use client"

import {
  faNum,
  type MonitoringUser,
  type ProductDefinition,
  type ProductKey,
  type SystemSnapshot,
  type WorkerMonitorSnapshot,
  type WorkerTask,
} from "@/lib/brain"
import { genderForName, type Gender } from "@/lib/name-gender"

/* ------------------------------------------------------------------ */
/* public view model (the page passes exactly this)                    */
/* ------------------------------------------------------------------ */

export interface ClientNode {
  user: MonitoringUser
  color: string
  slot: number
}

export interface DeskNode {
  def: ProductDefinition
  index: number
  tasks: WorkerTask[]
  running: number
  clients: ClientNode[]
  hidden: MonitoringUser[]
  issueCount: number
  alert: string | null
}

export interface OfficeData {
  desks: DeskNode[]
  onlineCount: number
  system: SystemSnapshot | null
  monitor?: WorkerMonitorSnapshot | null
  activeWorkers: number
  capacity: number
  brokerDown: boolean
}

export interface HoverPayload {
  key: string
  x: number
  y: number
}

export interface OfficeSceneApi {
  update(data: OfficeData): void
  resetView(): void
  dispose(): void
}

/* ------------------------------------------------------------------ */
/* artboard                                                            */
/* ------------------------------------------------------------------ */

const ART_W = 840
const ART_H = 564

const FLOOR_TOP = 200
const FLOOR_BOTTOM = ART_H
const HORIZON = 420

const RACK = { x: 420, feet: 306, w: 96, top: 178 }
const DOOR = { x: 54, y: 544 }
const OUTSIDE = { x: 34, y: 578 }
const LOUNGE = { x: 722, y: 512, w: 112, h: 46 }

interface DeskSpot {
  x: number
  feet: number
  scale: number
}

const ROWS: { feet: number; xs: number[]; scale: number }[] = [
  { feet: 324, xs: [150, 270, 560, 680], scale: 0.9 },
  { feet: 424, xs: [150, 285, 420, 555, 690], scale: 0.97 },
  { feet: 524, xs: [140, 270, 400, 530, 660], scale: 1.04 },
]

const DESK_SPOTS: DeskSpot[] = ROWS.flatMap((row) =>
  row.xs.map((x) => ({ x, feet: row.feet, scale: row.scale })),
)

const DESK_HALF_W = 52
const STAND_OFFSETS = [-24, -8, 8, 24]
const STAND_ROWS = [14, 20, 14, 20]

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

interface PlantSpot {
  x: number
  y: number
  size: number
}

const PLANTS: PlantSpot[] = [
  { x: 78, y: 352, size: 1 },
  { x: 762, y: 356, size: 0.9 },
  { x: 58, y: 470, size: 0.85 },
  { x: 654, y: 206, size: 0.7 },
  { x: 190, y: 206, size: 0.65 },
]

const DESK_OBSTACLES: Rect[] = DESK_SPOTS.map((spot) => ({
  x: spot.x - DESK_HALF_W + 2,
  y: spot.feet - 44,
  w: DESK_HALF_W * 2 - 4,
  h: 46,
}))

const OBSTACLES: Rect[] = [
  ...DESK_OBSTACLES,
  { x: RACK.x - RACK.w / 2, y: RACK.feet - 46, w: RACK.w, h: 48 },
  { x: LOUNGE.x, y: LOUNGE.y, w: LOUNGE.w, h: LOUNGE.h },
  { x: 90, y: 540, w: 76, h: 16 },
  ...PLANTS.map((plant) => ({
    x: plant.x - 11 * plant.size,
    y: plant.y - 12 * plant.size,
    w: 22 * plant.size,
    h: 16 * plant.size,
  })),
]

/* ------------------------------------------------------------------ */
/* tiny helpers                                                        */
/* ------------------------------------------------------------------ */

function hash(text: string): number {
  let value = 2166136261
  for (let i = 0; i < text.length; i += 1) {
    value ^= text.charCodeAt(i)
    value = Math.imul(value, 16777619)
  }
  return Math.abs(value)
}

function pick<T>(list: readonly T[], seed: number): T {
  return list[seed % list.length]
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function ease(t: number): number {
  return Math.pow(clamp(t, 0, 1), 1.45)
}

function offsetRect(rect: Rect, margin: number): Rect {
  return {
    x: rect.x - margin,
    y: rect.y - margin,
    w: rect.w + margin * 2,
    h: rect.h + margin * 2,
  }
}

function inside(rect: Rect, x: number, y: number): boolean {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h
}

/* ------------------------------------------------------------------ */
/* palettes                                                            */
/* ------------------------------------------------------------------ */

const SKIN = ["#f2c9a1", "#e8b98e", "#dca578", "#c68c62", "#f6d6b6"] as const
const MALE_SHIRT = ["#4b7bad", "#5d8fbf", "#3d6d97", "#6b8fae", "#447080", "#587a9c"] as const
const VISITOR_SHIRT = ["#33475f", "#3a5069", "#2f4459", "#3d4a5f", "#2f4a55", "#3c4a63", "#4a4a3f"] as const
const VISITOR_HIJAB = ["#313650", "#4a3546", "#2f4459", "#54413a", "#3d4a5f", "#42374a", "#2b3a3f"] as const
const HIJAB = ["#313650", "#7c3f5c", "#2f6b6b", "#8a5a3c", "#565a8f", "#a05a72", "#4a5568"] as const
const TUNIC = ["#e8dfd1", "#d9e4ea", "#e6d6d0", "#cfdcd6", "#e9e1ef"] as const
const CHADOR = ["#1a1c24", "#20232d", "#25202a", "#1d2429", "#2a2632"] as const
const TROUSERS = ["#2b3a4d", "#334155", "#25313f", "#3b4658"] as const

interface Look {
  skin: string
  hair: string
  shirt: string
  hijab: string
  tunic: string
  trousers: string
  chador: string
  badge: string
}

function makeLook(seedText: string, gender: Gender, kind: "employee" | "visitor", badge: string): Look {
  const seed = hash(seedText)
  return {
    skin: pick(SKIN, seed),
    hair: pick(["#121a26", "#1f2937", "#382a1f", "#0c1420", "#3a2c20"] as const, seed >> 3),
    shirt: kind === "employee" ? pick(MALE_SHIRT, seed >> 2) : pick(VISITOR_SHIRT, seed >> 2),
    hijab: kind === "employee" ? pick(HIJAB, seed >> 4) : pick(VISITOR_HIJAB, seed >> 4),
    tunic: pick(TUNIC, seed >> 5),
    trousers: pick(TROUSERS, seed >> 6),
    chador: pick(CHADOR, seed >> 7),
    badge,
  }
}

/* ------------------------------------------------------------------ */
/* path finding over an 8px screen grid                                */
/* ------------------------------------------------------------------ */

const CELL = 8
const GRID_MIN_X = 64
const GRID_MAX_X = 776
const GRID_MIN_Y = 322
const GRID_MAX_Y = 552
const COLS = Math.floor((GRID_MAX_X - GRID_MIN_X) / CELL)
const ROWS_G = Math.floor((GRID_MAX_Y - GRID_MIN_Y) / CELL)

const WALK_GRID: Uint8Array = new Uint8Array(COLS * ROWS_G)

function buildWalkGrid() {
  WALK_GRID.fill(0)
  const padded = OBSTACLES.map((rect) => offsetRect(rect, 1))
  for (let gy = 0; gy < ROWS_G; gy += 1) {
    for (let gx = 0; gx < COLS; gx += 1) {
      const x = GRID_MIN_X + gx * CELL + CELL / 2
      const y = GRID_MIN_Y + gy * CELL + CELL / 2
      let blocked = x < GRID_MIN_X + 4 || x > GRID_MAX_X - 4
      if (!blocked) {
        for (const rect of padded) {
          if (inside(rect, x, y)) {
            blocked = true
            break
          }
        }
      }
      WALK_GRID[gy * COLS + gx] = blocked ? 1 : 0
    }
  }
}

buildWalkGrid()

function toCell(point: { x: number; y: number }): { gx: number; gy: number } {
  return {
    gx: clamp(Math.floor((point.x - GRID_MIN_X) / CELL), 0, COLS - 1),
    gy: clamp(Math.floor((point.y - GRID_MIN_Y) / CELL), 0, ROWS_G - 1),
  }
}

function cellCenter(gx: number, gy: number): { x: number; y: number } {
  return { x: GRID_MIN_X + gx * CELL + CELL / 2, y: GRID_MIN_Y + gy * CELL + CELL / 2 }
}

function walkable(gx: number, gy: number): boolean {
  if (gx < 0 || gy < 0 || gx >= COLS || gy >= ROWS_G) return false
  return WALK_GRID[gy * COLS + gx] === 0
}

function nearestWalkable(point: { x: number; y: number }): { gx: number; gy: number } {
  const start = toCell(point)
  if (walkable(start.gx, start.gy)) return start
  for (let radius = 1; radius < 14; radius += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue
        const gx = start.gx + dx
        const gy = start.gy + dy
        if (walkable(gx, gy)) return { gx, gy }
      }
    }
  }
  return start
}

interface Node {
  gx: number
  gy: number
  g: number
  f: number
  parent: Node | null
}

function findPath(from: { x: number; y: number }, to: { x: number; y: number }): { x: number; y: number }[] {
  const start = nearestWalkable(from)
  const goal = nearestWalkable(to)
  if (start.gx === goal.gx && start.gy === goal.gy) {
    return [{ ...to }]
  }
  const open: Node[] = [
    {
      ...start,
      g: 0,
      f: Math.hypot(goal.gx - start.gx, goal.gy - start.gy),
      parent: null,
    },
  ]
  const best = new Map<number, number>()
  best.set(start.gy * COLS + start.gx, 0)
  const closed = new Set<number>()

  let found: Node | null = null
  let guard = 0
  while (open.length > 0 && guard < 12000) {
    guard += 1
    let index = 0
    for (let i = 1; i < open.length; i += 1) {
      if (open[i].f < open[index].f) index = i
    }
    const current = open.splice(index, 1)[0]
    const currentKey = current.gy * COLS + current.gx
    if (closed.has(currentKey)) continue
    closed.add(currentKey)
    if (current.gx === goal.gx && current.gy === goal.gy) {
      found = current
      break
    }
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dy === 0) continue
        const gx = current.gx + dx
        const gy = current.gy + dy
        if (!walkable(gx, gy)) continue
        if (dx !== 0 && dy !== 0) {
          if (!walkable(current.gx + dx, current.gy) || !walkable(current.gx, current.gy + dy)) continue
        }
        const cost = dx !== 0 && dy !== 0 ? 1.4142 : 1
        const key = gy * COLS + gx
        if (closed.has(key)) continue
        const g = current.g + cost
        const known = best.get(key)
        if (known !== undefined && known <= g) continue
        best.set(key, g)
        open.push({
          gx,
          gy,
          g,
          f: g + Math.hypot(goal.gx - gx, goal.gy - gy),
          parent: current,
        })
      }
    }
  }

  if (!found) return [{ ...to }]
  const points: { x: number; y: number }[] = []
  let node: Node | null = found
  while (node) {
    points.push(cellCenter(node.gx, node.gy))
    node = node.parent
  }
  points.reverse()
  points.push({ ...to })
  return points
}

/* ------------------------------------------------------------------ */
/* pixel drawing primitives                                            */
/* ------------------------------------------------------------------ */

function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color
  ctx.fillRect(Math.round(x), Math.round(y), Math.ceil(w), Math.ceil(h))
}

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  ctx.fill()
}

type Direction = "front" | "back" | "left" | "right"

interface PersonOptions {
  x: number
  feet: number
  scale: number
  gender: Gender
  kind: "employee" | "visitor"
  look: Look
  direction: Direction
  phase: number
  seated?: boolean
  alpha?: number
}

/**
 * A ~14x30 pixel person. Women get a hijab silhouette (employees a coloured
 * scarf and tunic, visitors a dark chador); men get hair and a shirt. At this
 * size the silhouette is what reads, so the female shape is drawn first.
 */
function drawPerson(ctx: CanvasRenderingContext2D, options: PersonOptions) {
  const { x, feet, scale, gender, kind, look, direction, phase, seated } = options
  const s = scale
  const bounce = seated ? 0 : Math.sin(phase * 2.2) * 0.7
  const y = feet + bounce
  const back = direction === "back"
  const side = direction === "left" || direction === "right"
  const female = gender === "female"
  const alpha = options.alpha ?? 1

  ctx.save()
  ctx.globalAlpha = alpha

  const px = (dx: number, dy: number, w: number, h: number, color: string) => {
    rect(ctx, x + dx * s, y + dy * s, w * s, h * s, color)
  }

  const shadowW = seated ? 8 : 7
  ellipse(ctx, x, y + 1, shadowW * s, 2.2 * s, "rgba(60,42,24,0.20)")

  if (seated) {
    // Torso and head only; the desk and monitor hide the rest.
    if (female) {
      px(-5, -20, 10, 18, look.hijab)
      px(-6, -12, 12, 10, kind === "employee" ? look.tunic : look.chador)
      px(-3, -26, 6, 7, look.skin)
      px(-5, -29, 10, 7, look.hijab)
      if (!back) {
        px(-2, -23, 1, 1, "#31231f")
        px(1, -23, 1, 1, "#31231f")
      }
    } else {
      px(-5, -19, 10, 17, look.shirt)
      px(-3, -26, 6, 8, look.skin)
      px(-4, -28, 8, 5, look.hair)
      px(-4, -25, 1, 3, look.hair)
      px(3, -25, 1, 3, look.hair)
      if (!back) {
        px(-2, -23, 1, 1, "#2b211c")
        px(1, -23, 1, 1, "#2b211c")
      }
    }
    // typing arms at the sides, small rhythm
    const arm = Math.sin(phase * 5) > 0 ? 0 : 1
    px(-6, -11 + arm, 2, 5, look.skin)
    px(4, -11 + (1 - arm), 2, 5, look.skin)
    ctx.restore()
    return
  }

  const stride = side ? Math.sin(phase * 7) * 1.6 : Math.sin(phase * 7) > 0 ? 0.8 : -0.8
  const single = female && kind === "visitor"

  // Legs / lower robe.
  if (single) {
    px(-6, -13, 12, 13, look.chador)
    px(-7, -5, 14, 5, look.chador)
    px(-5, -1, 4, 1.5, "#111218")
    px(1, -1, 4, 1.5, "#111218")
  } else {
    const legL = back ? -1 : stride
    const legR = back ? 1 : -stride
    px(-4 + legL, -8, 3.4, 8, look.trousers)
    px(1 + legR, -8, 3.4, 8, look.trousers)
    px(-4 + legL, -1, 3.4, 1.6, "#20242c")
    px(1 + legR, -1, 3.4, 1.6, "#20242c")
  }

  // Body.
  if (female) {
    px(-6, -20, 12, 12, kind === "employee" ? look.tunic : look.chador)
    px(-7, -10, 14, 4, kind === "employee" ? look.tunic : look.chador)
    if (!single) {
      px(-7, -9, 2, 7, kind === "employee" ? look.tunic : look.chador)
      px(5, -9, 2, 7, kind === "employee" ? look.tunic : look.chador)
    }
  } else {
    px(-5, -20, 10, 13, look.shirt)
    px(-7, -19, 2, 8, look.shirt)
    px(5, -19, 2, 8, look.shirt)
  }

  // Arms & hands.
  if (!single) {
    px(-7, -12, 2, 3, look.skin)
    px(5, -12, 2, 3, look.skin)
  } else {
    px(-7, -15, 2, 5, look.chador)
    px(-7, -10, 2, 2, look.skin)
  }

  // Badge / lanyard: the desk colour, so a visitor belongs to its product.
  if (!back && !single) {
    px(-1, -17, 2, 3, look.badge)
  }

  // Head.
  if (female) {
    px(-5, -30, 10, 12, look.hijab)
    px(-6, -25, 12, 8, look.hijab)
    px(-3, -27, 6, 7, look.skin)
    px(-4, -28, 1, 8, look.hijab)
    px(3, -28, 1, 8, look.hijab)
    px(-3, -30, 6, 1, "rgba(255,255,255,0.14)")
    px(-5, -24, 1, 4, "rgba(255,255,255,0.08)")
    if (!back) {
      px(-2, -26, 1, 1, "#31231f")
      px(1, -26, 1, 1, "#31231f")
    }
  } else {
    px(-4, -28, 9, 9, look.skin)
    px(-5, -30, 11, 5, look.hair)
    px(-5, -26, 1, 6, look.hair)
    px(4, -26, 1, 6, look.hair)
    px(-5, -23, 1, 2, look.hair)
    px(4, -23, 1, 2, look.hair)
    if (!back) {
      px(-2, -25, 1, 1, "#2b211c")
      px(2, -25, 1, 1, "#2b211c")
    }
  }

  ctx.restore()
}

/* ------------------------------------------------------------------ */
/* visitors & ambient staff                                            */
/* ------------------------------------------------------------------ */

interface Visitor {
  id: number
  user: MonitoringUser
  gender: Gender
  look: Look
  deskIndex: number
  slot: number
  x: number
  y: number
  path: { x: number; y: number }[]
  mode: "enter" | "walk" | "stand" | "leave"
  face: Direction
  phase: number
  alpha: number
  leaving: boolean
  speed: number
  delay: number
}

interface Runner {
  id: number
  gender: Gender
  look: Look
  path: { x: number; y: number }[]
  target: number
  x: number
  y: number
  phase: number
  face: Direction
}

function deskStand(index: number, slot: number): { x: number; y: number } {
  const spot = DESK_SPOTS[index] ?? DESK_SPOTS[0]
  const offset = STAND_OFFSETS[slot % STAND_OFFSETS.length]
  const depth = STAND_ROWS[slot % STAND_ROWS.length]
  return { x: spot.x + offset * spot.scale, y: spot.feet + depth }
}

/* ------------------------------------------------------------------ */
/* scene                                                               */
/* ------------------------------------------------------------------ */
export function buildOfficeScene(host: HTMLElement, onHover: (payload: HoverPayload | null) => void): OfficeSceneApi {
  const canvas = document.createElement("canvas")
  canvas.width = ART_W
  canvas.height = ART_H
  canvas.style.position = "absolute"
  canvas.style.inset = "0"
  canvas.style.width = "100%"
  canvas.style.height = "100%"
  canvas.style.imageRendering = "pixelated"
  host.appendChild(canvas)

  const context2d = canvas.getContext("2d")
  if (!context2d) throw new Error("2d canvas unavailable")
  const ctx: CanvasRenderingContext2D = context2d
  ctx.imageSmoothingEnabled = false

  const signLayer = document.createElement("div")
  signLayer.style.position = "absolute"
  signLayer.style.inset = "0"
  signLayer.style.pointerEvents = "none"
  signLayer.style.overflow = "hidden"
  signLayer.style.zIndex = "10"
  host.appendChild(signLayer)

  const reduced =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches

  const background = document.createElement("canvas")
  background.width = ART_W
  background.height = ART_H
  const bg = background.getContext("2d")
  if (!bg) throw new Error("2d canvas unavailable")
  bg.imageSmoothingEnabled = false
  paintRoom(bg)

  let view: OfficeData | null = null
  let running = true
  let raf = 0
  let clock = 0
  let lastFrame = 0
  let hoverKey: string | null = null
  let hoverAt = 0
  let mouse: { x: number; y: number } | null = null

  const visitors = new Map<number, Visitor>()
  const signs = new Map<string, HTMLDivElement>()

  const runners: Runner[] = [
    makeRunner(0, ["#5d8fbf", "#2f4a55"]),
    makeRunner(1, ["#7c3f5c", "#33475f"]),
  ]

  function makeRunner(id: number, badges: string[]): Runner {
    const female = id === 1
    const gender: Gender = female ? "female" : "male"
    const look = makeLook(`runner-${id}`, gender, "employee", badges[1])
    return {
      id,
      gender,
      look,
      path: [
        { x: 112, y: 362 },
        { x: 748, y: 362 },
        { x: 748, y: 448 },
        { x: 112, y: 448 },
      ],
      target: 1 + id,
      x: id === 0 ? 112 : 748,
      y: id === 0 ? 362 : 448,
      phase: id * 2.4,
      face: id === 0 ? "right" : "left",
    }
  }

  /* -- signs ------------------------------------------------------- */

  function createSigns(data: OfficeData) {
    for (const desk of data.desks) {
      const key = `desk:${desk.def.key}`
      let chip = signs.get(key)
      if (!chip) {
        chip = document.createElement("div")
        chip.className = "office-chip office-chip-pixel"
        chip.dir = "rtl"
        chip.innerHTML =
          '<span class="office-chip-title"></span><span class="office-chip-stat"></span>'
        signLayer.appendChild(chip)
        signs.set(key, chip)
      }
      const spot = DESK_SPOTS[desk.index] ?? DESK_SPOTS[0]
      chip.style.left = `${(spot.x / ART_W) * 100}%`
      chip.style.top = `${((spot.feet - 76 * spot.scale) / ART_H) * 100}%`
      const title = chip.querySelector<HTMLSpanElement>(".office-chip-title")
      const stat = chip.querySelector<HTMLSpanElement>(".office-chip-stat")
      if (title) title.textContent = desk.def.label
      const online = desk.clients.length + desk.hidden.length
      if (stat) stat.textContent = online > 0 ? `${faNum(online)} آنلاین` : "بدون مراجع"
      chip.classList.toggle("is-alert", Boolean(desk.alert))
      chip.classList.toggle("is-busy", desk.running > 0 || desk.tasks.length > 0)
    }

    let rack = signs.get("rack")
    if (!rack) {
      rack = document.createElement("div")
      rack.className = "office-chip office-chip-pixel office-chip-rack"
      rack.dir = "rtl"
      rack.innerHTML = '<span class="office-chip-title">مغز سیستم</span><span class="office-chip-stat">HAIO CORE</span>'
      signLayer.appendChild(rack)
      signs.set("rack", rack)
    }
    rack.style.left = `${(RACK.x / ART_W) * 100}%`
    rack.style.top = `${((RACK.top - 8) / ART_H) * 100}%`
    rack.classList.toggle("is-alert", Boolean(data.brokerDown))
    const stat = rack.querySelector<HTMLSpanElement>(".office-chip-stat")
    if (stat) stat.textContent = `${faNum(data.activeWorkers)}/${faNum(data.capacity)} ورکر`
  }

  /* -- visitors sync ---------------------------------------------- */

  function wantedSlots(data: OfficeData) {
    const wanted = new Map<number, { deskIndex: number; slot: number; desk: DeskNode; user: MonitoringUser }>()
    for (const desk of data.desks) {
      desk.clients.forEach((client, slot) => {
        wanted.set(client.user.id, { deskIndex: desk.index, slot, desk, user: client.user })
      })
    }
    return wanted
  }

  function sendToStand(visitor: Visitor, data: OfficeData) {
    const desk = data.desks[visitor.deskIndex]
    if (!desk) return
    const target = deskStand(visitor.deskIndex, visitor.slot)
    visitor.path = findPath({ x: visitor.x, y: visitor.y }, target)
    visitor.mode = "walk"
    visitor.leaving = false
    visitor.alpha = 1
  }

  function syncVisitors(data: OfficeData) {
    const wanted = wantedSlots(data)

    for (const visitor of [...visitors.values()]) {
      const next = wanted.get(visitor.id)
      if (!next) {
        if (!visitor.leaving) {
          visitor.leaving = true
          visitor.mode = "leave"
          visitor.path = findPath({ x: visitor.x, y: visitor.y }, DOOR)
          visitor.path.push({ ...OUTSIDE })
        }
        continue
      }
      if (reduced) {
        visitor.deskIndex = next.deskIndex
        visitor.slot = next.slot
        const stand = deskStand(next.deskIndex, next.slot)
        visitor.x = stand.x
        visitor.y = stand.y
        visitor.mode = "stand"
        visitor.face = "back"
        continue
      }
      if (visitor.leaving) {
        visitor.leaving = false
        visitor.alpha = 1
      }
      if (visitor.deskIndex !== next.deskIndex || visitor.slot !== next.slot) {
        visitor.deskIndex = next.deskIndex
        visitor.slot = next.slot
        sendToStand(visitor, data)
      }
    }

    for (const [id, next] of wanted) {
      if (visitors.has(id)) continue
      const gender = genderForName(nameOf(next.user))
      const look = makeLook(`user-${id}-${nameOf(next.user)}`, gender, "visitor", next.desk.def.color)
      const stand = deskStand(next.deskIndex, next.slot)
      const spin = Math.abs(Math.sin(id * 12.9898) * 43758.5453) % 1
      const spin2 = Math.abs(Math.sin(id * 78.233) * 12345.6789) % 1
      const visitor: Visitor = {
        id,
        user: next.user,
        gender,
        look,
        deskIndex: next.deskIndex,
        slot: next.slot,
        x: OUTSIDE.x,
        y: OUTSIDE.y,
        path: [],
        mode: "enter",
        face: "front",
        phase: id * 0.9,
        alpha: 1,
        leaving: false,
        speed: 56 + spin * 28,
        delay: reduced ? 0 : spin2 * 1.6,
      }
      if (reduced) {
        visitor.x = stand.x
        visitor.y = stand.y
        visitor.mode = "stand"
        visitor.face = "back"
      } else {
        visitor.path = findPath({ x: DOOR.x, y: DOOR.y - 4 }, stand)
        visitor.x = OUTSIDE.x
        visitor.y = OUTSIDE.y
        visitor.mode = "enter"
      }
      visitors.set(id, visitor)
    }
  }

  /* -- hover ------------------------------------------------------- */

  function handleMove(event: PointerEvent) {
    const bounds = host.getBoundingClientRect()
    mouse = {
      x: ((event.clientX - bounds.left) / bounds.width) * ART_W,
      y: ((event.clientY - bounds.top) / bounds.height) * ART_H,
    }
    void pickHover(event, bounds)
  }

  function pickHover(event: PointerEvent, bounds: DOMRect) {
    if (!mouse) return
    const hits = currentHits
    let found: string | null = null
    for (let i = hits.length - 1; i >= 0; i -= 1) {
      const hit = hits[i]
      if (inside(hit, mouse.x, mouse.y)) {
        found = hit.key
        break
      }
    }
    const now = performance.now()
    host.style.cursor = found ? "pointer" : "default"
    if (found === hoverKey && now - hoverAt < 90) return
    hoverKey = found
    hoverAt = now
    if (!found) {
      onHover(null)
      return
    }
    onHover({
      key: found,
      x: event.clientX - bounds.left,
      y: event.clientY - bounds.top,
    })
  }

  function handleLeave() {
    mouse = null
    hoverKey = null
    host.style.cursor = "default"
    onHover(null)
  }

  host.addEventListener("pointermove", handleMove)
  host.addEventListener("pointerleave", handleLeave)

  /* -- frame ------------------------------------------------------- */

  let currentHits: (Rect & { key: string })[] = []

  function frame(now: number) {
    if (!running) return
    const dt = lastFrame === 0 ? 0.016 : Math.min(0.05, (now - lastFrame) / 1000)
    lastFrame = now
    if (!reduced) clock += dt

    ctx.clearRect(0, 0, ART_W, ART_H)
    ctx.drawImage(background, 0, 0)

    if (view) {
      drawRack(ctx, clock, Boolean(view.brokerDown))
      drawCables(ctx, view, clock)

      const hits: (Rect & { key: string })[] = []
      if (!reduced) {
        stepVisitors(dt)
        stepRunners(dt)
      }

      const layers: { y: number; draw: () => void }[] = []

      for (const desk of view.desks) {
        const spot = DESK_SPOTS[desk.index]
        if (!spot) continue
        layers.push({
          y: spot.feet,
          draw: () => {
            drawDesk(ctx, desk, spot, clock)
            if (desk.running > 0) drawBusyPulse(ctx, spot, clock)
          },
        })
        hits.push({
          key: `desk:${desk.def.key}`,
          x: spot.x - DESK_HALF_W,
          y: spot.feet - 88 * spot.scale,
          w: DESK_HALF_W * 2,
          h: 92 * spot.scale,
        })
      }

      for (const visitor of visitors.values()) {
        const stand = deskStand(visitor.deskIndex, visitor.slot)
        if (visitor.mode === "stand") {
          visitor.face = "back"
          visitor.x = lerp(visitor.x, stand.x, 0.2)
          visitor.y = lerp(visitor.y, stand.y, 0.2)
        }
        layers.push({
          y: visitor.y + 1,
          draw: () =>
            drawPerson(ctx, {
              x: visitor.x,
              feet: visitor.y,
              scale: 0.98 + (visitor.y - 340) * 0.0007,
              gender: visitor.gender,
              kind: "visitor",
              look: visitor.look,
              direction: visitor.face,
              phase: visitor.phase,
              alpha: visitor.alpha,
            }),
        })
        hits.push({ key: `client:${visitor.id}`, x: visitor.x - 10, y: visitor.y - 32, w: 20, h: 34 })
      }

      for (const runner of runners) {
        layers.push({
          y: runner.y + 1,
          draw: () =>
            drawPerson(ctx, {
              x: runner.x,
              feet: runner.y,
              scale: 1,
              gender: runner.gender,
              kind: "employee",
              look: runner.look,
              direction: runner.face,
              phase: runner.phase,
            }),
        })
        hits.push({ key: `ambient:${runner.id}`, x: runner.x - 10, y: runner.y - 32, w: 20, h: 34 })
      }

      layers.sort((a, b) => a.y - b.y)
      for (const layer of layers) layer.draw()

      hits.push({ key: "rack", x: RACK.x - RACK.w / 2, y: RACK.top, w: RACK.w, h: RACK.feet - RACK.top })
      currentHits = hits

      if (hoverKey) drawHover(ctx, hoverKey)
    }

    raf = requestAnimationFrame(frame)
  }

  function stepVisitors(dt: number) {
    for (const visitor of [...visitors.values()]) {
      if (visitor.delay > 0) {
        visitor.delay -= dt
        continue
      }
      if (visitor.mode === "stand") {
        visitor.phase += dt * 0.6
        visitor.alpha = Math.min(1, visitor.alpha + dt * 2)
        continue
      }
      if (visitor.mode === "enter" && visitor.alpha < 1) {
        visitor.alpha = Math.min(1, visitor.alpha + dt)
      }
      const arrived = followPath(visitor, (visitor.leaving ? 54 : visitor.speed) * dt, (from, to) => {
        const dx = to.x - from.x
        const dy = to.y - from.y
        if (Math.abs(dx) > Math.abs(dy) * 1.2) visitor.face = dx > 0 ? "right" : "left"
        else visitor.face = dy > 0 ? "front" : "back"
      })
      visitor.phase += dt * (arrived ? 0.4 : 4.2)
      if (!arrived) continue
      if (visitor.leaving) {
        visitor.alpha -= dt * 2.4
        if (visitor.alpha <= 0) visitors.delete(visitor.id)
      } else {
        visitor.mode = "stand"
        visitor.face = "back"
      }
    }
  }

  function stepRunners(dt: number) {
    for (const runner of runners) {
      const target = runner.path[runner.target]
      const dx = target.x - runner.x
      const dy = target.y - runner.y
      const distance = Math.hypot(dx, dy)
      if (distance < 2) {
        runner.target = (runner.target + 1) % runner.path.length
        continue
      }
      const step = 24 * dt
      runner.x += (dx / distance) * Math.min(step, distance)
      runner.y += (dy / distance) * Math.min(step, distance)
      if (Math.abs(dx) > Math.abs(dy)) runner.face = dx > 0 ? "right" : "left"
      else runner.face = dy > 0 ? "front" : "back"
      runner.phase += dt * 4.2
    }
  }

  function drawHover(context: CanvasRenderingContext2D, key: string) {
    if (key.startsWith("client:")) {
      const id = Number(key.slice(7))
      const visitor = visitors.get(id)
      if (!visitor) return
      context.save()
      context.strokeStyle = "rgba(255,255,255,0.85)"
      context.lineWidth = 1
      context.strokeRect(Math.round(visitor.x - 9.5) + 0.5, Math.round(visitor.y - 31) + 0.5, 19, 32)
      context.restore()
      return
    }
    if (key.startsWith("desk:")) {
      const product = key.slice(5) as ProductKey
      const index = view?.desks.find((desk) => desk.def.key === product)?.index
      if (index === undefined) return
      const spot = DESK_SPOTS[index]
      if (!spot) return
      context.save()
      context.strokeStyle = "rgba(255,255,255,0.8)"
      context.setLineDash([3, 3])
      context.strokeRect(Math.round(spot.x - DESK_HALF_W) + 0.5, Math.round(spot.feet - 62) + 0.5, DESK_HALF_W * 2, 62)
      context.restore()
    }
    if (key === "rack") {
      context.save()
      context.strokeStyle = "rgba(103,232,249,0.9)"
      context.setLineDash([4, 3])
      context.strokeRect(RACK.x - RACK.w / 2 + 0.5, RACK.top + 0.5, RACK.w, RACK.feet - RACK.top)
      context.restore()
    }
  }

  function update(data: OfficeData) {
    view = data
    createSigns(data)
    syncVisitors(data)
  }

  raf = requestAnimationFrame(frame)

  return {
    update,
    resetView() {
      clock = 0
    },
    dispose() {
      running = false
      cancelAnimationFrame(raf)
      host.removeEventListener("pointermove", handleMove)
      host.removeEventListener("pointerleave", handleLeave)
      host.style.cursor = "default"
      canvas.remove()
      signLayer.remove()
    },
  }
}

function nameOf(user: MonitoringUser): string {
  return user.display_name?.trim() || user.username || String(user.id)
}

function followPath(
  entity: { x: number; y: number; path: { x: number; y: number }[] },
  step: number,
  onDirection: (from: { x: number; y: number }, to: { x: number; y: number }) => void,
): boolean {
  while (entity.path.length > 0) {
    const target = entity.path[0]
    const dx = target.x - entity.x
    const dy = target.y - entity.y
    const distance = Math.hypot(dx, dy)
    if (distance <= step) {
      entity.x = target.x
      entity.y = target.y
      entity.path.shift()
      step -= distance
      if (entity.path.length === 0) return true
      continue
    }
    onDirection(entity, target)
    entity.x += (dx / distance) * step
    entity.y += (dy / distance) * step
    return false
  }
  return true
}

/* ------------------------------------------------------------------ */
/* static room                                                         */
/* ------------------------------------------------------------------ */

function paintRoom(bg: CanvasRenderingContext2D) {
  paintSky(bg)
  paintSkyline(bg)
  paintWall(bg)
  paintFloor(bg)
  paintLounge(bg)
  paintQueue(bg)
  paintDoor(bg)
  for (const plant of PLANTS) paintPlant(bg, plant)
}

function paintSky(bg: CanvasRenderingContext2D) {
  const gradient = bg.createLinearGradient(0, 0, 0, FLOOR_TOP)
  gradient.addColorStop(0, "#a9d9f8")
  gradient.addColorStop(0.55, "#cdeafd")
  gradient.addColorStop(1, "#eef9ff")
  bg.fillStyle = gradient
  bg.fillRect(0, 0, ART_W, FLOOR_TOP)

  // A soft sun and a few blocky clouds.
  bg.fillStyle = "rgba(255,255,255,0.55)"
  bg.beginPath()
  bg.arc(654, 74, 34, 0, Math.PI * 2)
  bg.fill()
  bg.fillStyle = "rgba(255,248,214,0.75)"
  bg.beginPath()
  bg.arc(654, 74, 20, 0, Math.PI * 2)
  bg.fill()

  const cloud = (x: number, y: number, s: number) => {
    bg.fillStyle = "rgba(255,255,255,0.9)"
    bg.fillRect(x, y + 6 * s, 46 * s, 9 * s)
    bg.fillRect(x + 8 * s, y, 16 * s, 9 * s)
    bg.fillRect(x + 22 * s, y + 3 * s, 16 * s, 8 * s)
    bg.fillStyle = "rgba(206,235,252,0.7)"
    bg.fillRect(x + 2 * s, y + 13 * s, 42 * s, 3 * s)
  }
  cloud(96, 78, 1)
  cloud(308, 52, 0.7)
  cloud(520, 92, 0.8)
}

function paintSkyline(bg: CanvasRenderingContext2D) {
  const buildings = [
    { x: 64, w: 46, h: 72 },
    { x: 112, w: 38, h: 96 },
    { x: 152, w: 54, h: 60 },
    { x: 208, w: 34, h: 108 },
    { x: 244, w: 52, h: 78 },
    { x: 298, w: 42, h: 92 },
    { x: 342, w: 64, h: 64 },
    { x: 408, w: 38, h: 104 },
    { x: 448, w: 56, h: 74 },
    { x: 506, w: 36, h: 94 },
    { x: 544, w: 62, h: 66 },
    { x: 608, w: 40, h: 106 },
    { x: 650, w: 54, h: 78 },
    { x: 706, w: 44, h: 96 },
    { x: 752, w: 30, h: 70 },
  ]
  for (const [index, building] of buildings.entries()) {
    const baseY = 196
    const top = baseY - building.h
    const tone = index % 3 === 0 ? "#9cc5e2" : index % 3 === 1 ? "#8ab8d8" : "#a8d0e9"
    bg.fillStyle = tone
    bg.fillRect(building.x, top, building.w, building.h)
    bg.fillStyle = "rgba(255,255,255,0.35)"
    bg.fillRect(building.x, top, building.w, 3)
    bg.fillStyle = "rgba(94,143,177,0.6)"
    bg.fillRect(building.x + building.w - 4, top + 4, 4, building.h - 4)
    // Windows.
    for (let wy = top + 9; wy < baseY - 8; wy += 10) {
      for (let wx = building.x + 6; wx < building.x + building.w - 7; wx += 9) {
        bg.fillStyle = (wx + wy) % 3 === 0 ? "rgba(246,252,255,0.85)" : "rgba(222,242,254,0.55)"
        bg.fillRect(wx, wy, 4, 4)
      }
    }
  }
}

function paintWall(bg: CanvasRenderingContext2D) {
  // Glass wall: panes, mullions, top and bottom frames.
  const top = 64
  const bottom = 198
  bg.fillStyle = "rgba(190,229,249,0.22)"
  bg.fillRect(64, top + 8, 712, bottom - top - 8)

  bg.fillStyle = "rgba(255,255,255,0.18)"
  for (let x = 64; x < 780; x += 24) {
    bg.fillRect(x, top + 8, 2, bottom - top - 8)
  }
  bg.fillStyle = "rgba(255,255,255,0.1)"
  bg.beginPath()
  bg.moveTo(120, top + 8)
  bg.lineTo(190, top + 8)
  bg.lineTo(118, bottom)
  bg.lineTo(70, bottom)
  bg.closePath()
  bg.fill()

  // Frames.
  bg.fillStyle = "#e8f3fb"
  bg.fillRect(58, top, 724, 9)
  bg.fillRect(58, bottom - 9, 724, 9)
  bg.fillStyle = "#b8ccd9"
  bg.fillRect(58, top + 9, 724, 2)
  bg.fillRect(58, bottom - 11, 724, 2)

  for (let x = 58; x <= 782; x += 96) {
    bg.fillStyle = "#dbeaf4"
    bg.fillRect(x, top, 5, bottom - top)
    bg.fillStyle = "#c4d8e5"
    bg.fillRect(x + 5, top, 1, bottom - top)
  }

  // Transom bar.
  bg.fillStyle = "#e2eff8"
  bg.fillRect(58, 108, 724, 4)

  // Wall banner.
  bg.fillStyle = "#0d2b4a"
  bg.fillRect(300, 84, 240, 44)
  bg.fillStyle = "#123a63"
  bg.fillRect(302, 86, 236, 40)
  bg.fillStyle = "#67e8f9"
  // pixel cloud
  bg.fillRect(318, 100, 22, 8)
  bg.fillRect(322, 96, 12, 6)
  bg.fillRect(330, 98, 8, 4)
  bg.fillStyle = "#ffffff"
  bg.font = "bold 15px 'Segoe UI', system-ui, sans-serif"
  bg.textBaseline = "middle"
  bg.fillText("HAIOCLOUD", 352, 106)
  bg.fillStyle = "#9fb9d1"
  bg.font = "9px 'Segoe UI', system-ui, sans-serif"
  bg.direction = "rtl"
  bg.fillText("مغز زیرساخت · دفتر زنده", 352, 122)
  bg.direction = "ltr"

  // LED strip along the wall base.
  for (let x = 66; x < 778; x += 12) {
    const on = x % 24 === 0
    bg.fillStyle = on ? "rgba(103,232,249,0.9)" : "rgba(233,185,92,0.65)"
    bg.fillRect(x, bottom - 6, 5, 2)
  }

  // Baseboard.
  bg.fillStyle = "#dfe8ef"
  bg.fillRect(48, 198, 744, 8)
  bg.fillStyle = "#c3d3de"
  bg.fillRect(48, 204, 744, 3)
}

function paintFloor(bg: CanvasRenderingContext2D) {
  const rows = 13
  const cols = 8

  const rowY = (index: number) => FLOOR_TOP + (FLOOR_BOTTOM - FLOOR_TOP) * ease(index / rows)
  const halfWidth = (y: number) => {
    const t = (y - FLOOR_TOP) / (FLOOR_BOTTOM - FLOOR_TOP)
    return 246 + 186 * ease(t)
  }
  const columnX = (j: number, y: number) => HORIZON - halfWidth(y) + (j / cols) * halfWidth(y) * 2

  // Base.
  bg.fillStyle = "#efe5d5"
  bg.fillRect(0, FLOOR_TOP, ART_W, FLOOR_BOTTOM - FLOOR_TOP)

  for (let i = 0; i < rows; i += 1) {
    const y0 = rowY(i)
    const y1 = rowY(i + 1)
    for (let j = 0; j < cols; j += 1) {
      const even = (i + j) % 2 === 0
      bg.fillStyle = even ? "#f8f1e4" : "#eee2cf"
      bg.beginPath()
      bg.moveTo(columnX(j, y0), y0)
      bg.lineTo(columnX(j + 1, y0), y0)
      bg.lineTo(columnX(j + 1, y1), y1)
      bg.lineTo(columnX(j, y1), y1)
      bg.closePath()
      bg.fill()
    }

    bg.strokeStyle = "rgba(203,185,159,0.55)"
    bg.lineWidth = 1
    bg.beginPath()
    bg.moveTo(columnX(0, y1), y1)
    bg.lineTo(columnX(cols, y1), y1)
    bg.stroke()
  }

  // Vertical tile lines.
  bg.strokeStyle = "rgba(203,185,159,0.45)"
  bg.lineWidth = 1
  for (let j = 0; j <= cols; j += 1) {
    bg.beginPath()
    for (let i = 0; i <= rows; i += 1) {
      const y = rowY(i)
      const x = columnX(j, y)
      if (i === 0) bg.moveTo(x, y)
      else bg.lineTo(x, y)
    }
    bg.stroke()
  }

  // Soft cool reflections from the rack and the glass wall.
  const glow = bg.createRadialGradient(RACK.x, 360, 10, RACK.x, 360, 250)
  glow.addColorStop(0, "rgba(96,196,255,0.24)")
  glow.addColorStop(1, "rgba(96,196,255,0)")
  bg.fillStyle = glow
  bg.fillRect(150, 240, 560, 300)

  const daylight = bg.createLinearGradient(0, FLOOR_TOP, 0, 360)
  daylight.addColorStop(0, "rgba(255,255,255,0.5)")
  daylight.addColorStop(1, "rgba(255,255,255,0)")
  bg.fillStyle = daylight
  bg.fillRect(0, FLOOR_TOP, ART_W, 180)
}

function paintLounge(bg: CanvasRenderingContext2D) {
  const { x, y, w } = LOUNGE
  // Rug.
  bg.fillStyle = "rgba(93,143,177,0.22)"
  bg.fillRect(x - 6, y + 10, w + 12, 38)
  bg.fillStyle = "rgba(255,255,255,0.45)"
  bg.fillRect(x - 2, y + 14, w + 4, 2)

  // Sofa.
  bg.fillStyle = "#8fb6cf"
  bg.fillRect(x + 4, y + 4, w - 8, 26)
  bg.fillStyle = "#a9cbe0"
  bg.fillRect(x + 8, y + 0, w - 16, 10)
  bg.fillStyle = "#6f9ab8"
  bg.fillRect(x + 4, y + 26, w - 8, 8)
  bg.fillStyle = "#e7f4fc"
  bg.fillRect(x + 10, y + 8, 24, 14)
  bg.fillRect(x + 40, y + 8, 24, 14)
  bg.fillRect(x + 70, y + 8, 24, 14)
  bg.fillStyle = "#cfe4f1"
  bg.fillRect(x + 10, y + 18, 24, 3)
  bg.fillRect(x + 40, y + 18, 24, 3)
  bg.fillRect(x + 70, y + 18, 24, 3)
  bg.fillStyle = "#5c86a3"
  bg.fillRect(x + 2, y + 30, 6, 8)
  bg.fillRect(x + w - 8, y + 30, 6, 8)
  // Low table.
  bg.fillStyle = "#c9a878"
  bg.fillRect(x + 30, y + 40, 44, 7)
  bg.fillStyle = "#b08e60"
  bg.fillRect(x + 36, y + 47, 4, 6)
  bg.fillRect(x + 64, y + 47, 4, 6)
}

function paintQueue(bg: CanvasRenderingContext2D) {
  const y = 546
  bg.fillStyle = "#7c8b98"
  bg.fillRect(92, y, 3, 14)
  bg.fillRect(156, y, 3, 14)
  bg.fillStyle = "#a9b7c2"
  bg.fillRect(90, y + 13, 8, 3)
  bg.fillRect(153, y + 13, 8, 3)
  bg.fillStyle = "#c0392b"
  bg.fillRect(95, y + 3, 61, 3)
  bg.fillStyle = "#e05a4a"
  bg.fillRect(95, y + 3, 61, 1)
}

function paintDoor(bg: CanvasRenderingContext2D) {
  const x = DOOR.x
  const y = DOOR.y
  bg.fillStyle = "rgba(21,54,88,0.18)"
  bg.fillRect(x - 30, y, 60, 8)
  bg.fillStyle = "#0f2c4b"
  bg.fillRect(x - 16, y - 34, 32, 34)
  bg.fillStyle = "#164066"
  bg.fillRect(x - 13, y - 31, 26, 31)
  bg.fillStyle = "#67e8f9"
  bg.fillRect(x - 10, y - 27, 20, 2)
  bg.fillStyle = "#e9b95c"
  bg.fillRect(x + 8, y - 16, 2, 2)
  bg.fillStyle = "#9fb9d1"
  bg.font = "7px 'Segoe UI', system-ui, sans-serif"
  bg.direction = "rtl"
  bg.textAlign = "center"
  bg.fillText("ورود", x, y + 20)
  bg.direction = "ltr"
  bg.textAlign = "start"
}

function paintPlant(bg: CanvasRenderingContext2D, plant: PlantSpot) {
  const { x, y, size: s } = plant
  ellipse(bg, x, y + 1, 11 * s, 3 * s, "rgba(60,42,24,0.16)")
  bg.fillStyle = "#a86f48"
  bg.fillRect(x - 7 * s, y - 9 * s, 14 * s, 10 * s)
  bg.fillStyle = "#c98b5f"
  bg.fillRect(x - 8 * s, y - 10 * s, 16 * s, 3 * s)
  bg.fillStyle = "#2f7d4f"
  bg.fillRect(x - 2 * s, y - 22 * s, 4 * s, 12 * s)
  bg.fillStyle = "#3f9a63"
  bg.fillRect(x - 8 * s, y - 20 * s, 8 * s, 5 * s)
  bg.fillRect(x, y - 24 * s, 9 * s, 5 * s)
  bg.fillRect(x - 6 * s, y - 26 * s, 6 * s, 5 * s)
  bg.fillRect(x + 2 * s, y - 18 * s, 7 * s, 4 * s)
  bg.fillStyle = "#58b57a"
  bg.fillRect(x - 7 * s, y - 21 * s, 4 * s, 2 * s)
  bg.fillRect(x + 3 * s, y - 25 * s, 4 * s, 2 * s)
}

/* ------------------------------------------------------------------ */
/* dynamic props                                                       */
/* ------------------------------------------------------------------ */

function drawDesk(ctx: CanvasRenderingContext2D, desk: DeskNode, spot: DeskSpot, time: number) {
  const { x, feet } = spot
  const s = spot.scale

  // Shadow.
  ellipse(ctx, x, feet + 1, 58 * s, 7 * s, "rgba(60,42,24,0.16)")

  // Chair back behind the employee.
  rect(ctx, x - 18 * s, feet - 62 * s, 36 * s, 30 * s, "#3c5065")
  rect(ctx, x - 15 * s, feet - 59 * s, 30 * s, 24 * s, "#526a80")
  rect(ctx, x - 3 * s, feet - 32 * s, 6 * s, 10 * s, "#2e3f50")

  // Seated employee: deterministic woman/man from the product label is wrong,
  // these are product employees, so alternate gender with the desk index.
  const employeeGender: Gender = desk.index % 3 === 1 ? "female" : "male"
  const look = makeLook(`employee-${desk.def.key}`, employeeGender, "employee", desk.def.color)
  drawPerson(ctx, {
    x,
    feet: feet - 36 * s,
    scale: s * 1.08,
    gender: employeeGender,
    kind: "employee",
    look,
    direction: "back",
    phase: time + desk.index * 0.7,
    seated: true,
  })
  // Legs.
  rect(ctx, x - 45 * s, feet - 24 * s, 3 * s, 16 * s, "#8a6a44")
  rect(ctx, x + 42 * s, feet - 24 * s, 3 * s, 16 * s, "#8a6a44")

  // Desk body.
  rect(ctx, x - 50 * s, feet - 34 * s, 100 * s, 10 * s, "#c9a878")
  rect(ctx, x - 50 * s, feet - 25 * s, 100 * s, 12 * s, "#b4915f")
  rect(ctx, x - 50 * s, feet - 25 * s, 100 * s, 2 * s, "#d8b98d")
  // Handle + drawer.
  rect(ctx, x - 10 * s, feet - 21 * s, 20 * s, 4 * s, "#a17f51")
  rect(ctx, x - 3 * s, feet - 20.5 * s, 6 * s, 1.5 * s, "#7c603c")

  // Desk top.
  rect(ctx, x - 52 * s, feet - 39 * s, 104 * s, 6 * s, "#f1dcba")
  rect(ctx, x - 52 * s, feet - 39 * s, 104 * s, 2 * s, "#fdf0d8")
  rect(ctx, x - 52 * s, feet - 33 * s, 104 * s, 2 * s, "#d9bf96")

  // Monitor.
  rect(ctx, x - 15 * s, feet - 47 * s, 30 * s, 13 * s, "#223247")
  rect(ctx, x - 13 * s, feet - 45 * s, 26 * s, 9 * s, "#101b29")
  rect(ctx, x - 6 * s, feet - 35 * s, 12 * s, 2 * s, "#3c5065")
  rect(ctx, x - 2 * s, feet - 36 * s, 4 * s, 2 * s, "#3c5065")
  // Screen content: glowing code/log lines in the desk colour.
  const screen = desk.alert ? "#fb7185" : desk.def.color
  const lines = desk.running > 0 ? 4 : 3
  for (let i = 0; i < lines; i += 1) {
    const width = (9 + ((desk.index + i) % 3) * 3) * s
    ctx.globalAlpha = 0.35 + 0.35 * Math.abs(Math.sin(time * 1.6 + i + desk.index))
    rect(ctx, x - 10 * s, feet - 43 * s + i * 2.2 * s, width, 1.2 * s, screen)
    ctx.globalAlpha = 1
  }
  // Cursor blink.
  if (Math.sin(time * 5 + desk.index) > 0) {
    rect(ctx, x - 10 * s + 11 * s, feet - 38 * s, 2 * s, 2 * s, "#e2f7ff")
  }

  // Keyboard, mug, papers.
  rect(ctx, x - 11 * s, feet - 36 * s, 22 * s, 3 * s, "#d8dde3")
  rect(ctx, x - 11 * s, feet - 36 * s, 22 * s, 1 * s, "#f3f6f9")
  rect(ctx, x + 27 * s, feet - 41 * s, 4 * s, 4 * s, "#e9b95c")
  rect(ctx, x + 27.5 * s, feet - 42 * s, 3 * s, 1.5 * s, "#f7dcab")
  rect(ctx, x - 33 * s, feet - 40 * s, 9 * s, 6 * s, "#f7f1e4")
  rect(ctx, x - 33 * s, feet - 39 * s, 9 * s, 1 * s, "#cfc2ad")

  // Product accent strip on the desk front.
  rect(ctx, x - 44 * s, feet - 23 * s, 88 * s, 2 * s, desk.def.color)
}

function drawBusyPulse(ctx: CanvasRenderingContext2D, spot: DeskSpot, time: number) {
  const pulse = (Math.sin(time * 2 + spot.x * 0.02) + 1) / 2
  ctx.save()
  ctx.globalAlpha = 0.12 + pulse * 0.1
  rect(ctx, spot.x - 52 * spot.scale, spot.feet - 39 * spot.scale, 104 * spot.scale, 39 * spot.scale, "#67e8f9")
  ctx.restore()
}

function drawRack(ctx: CanvasRenderingContext2D, time: number, alert: boolean) {
  const { x, feet, w, top } = RACK
  const left = x - w / 2
  const height = feet - top

  // Glow.
  const glow = ctx.createRadialGradient(x, feet, 8, x, feet - 20, 120)
  glow.addColorStop(0, alert ? "rgba(251,113,133,0.4)" : "rgba(56,189,248,0.35)")
  glow.addColorStop(1, "rgba(56,189,248,0)")
  ctx.fillStyle = glow
  ctx.fillRect(x - 130, feet - 150, 260, 190)

  // shadow + base.
  ellipse(ctx, x, feet + 2, 58, 8, "rgba(30,50,70,0.22)")
  rect(ctx, left - 6, feet - 8, w + 12, 8, "#16324f")
  rect(ctx, left - 6, feet - 8, w + 12, 2, "#2b4f70")

  // Cabinet.
  rect(ctx, left, top, w, height - 6, "#123a5e")
  rect(ctx, left + 3, top + 3, w - 6, height - 12, "#1b4f7d")
  rect(ctx, left, top, 7, height - 6, "#0d2c49")
  rect(ctx, left + w - 7, top, 7, height - 6, "#0a223a")
  rect(ctx, left + 4, top + 4, w - 8, 2, "#3f7fab")

  // Glass front.
  ctx.fillStyle = "rgba(120,215,255,0.12)"
  ctx.fillRect(left + 10, top + 12, w - 20, height - 40)
  ctx.strokeStyle = "rgba(160,235,255,0.25)"
  ctx.lineWidth = 1
  ctx.strokeRect(left + 10.5, top + 12.5, w - 21, height - 41)

  // Server units.
  const units = 3
  for (let i = 0; i < units; i += 1) {
    const uy = top + 20 + i * 26
    rect(ctx, left + 12, uy, w - 24, 18, "#0f3355")
    rect(ctx, left + 12, uy, w - 24, 1, "#2f6997")
    for (let led = 0; led < 5; led += 1) {
      const on = (Math.floor(time * 2.4) + i * 2 + led) % 4 !== 0
      rect(
        ctx,
        left + 17 + led * 6,
        uy + 6,
        3,
        2,
        on ? (alert ? "#fb7185" : led % 2 === 0 ? "#67e8f9" : "#4ade80") : "#1d4b70",
      )
    }
    rect(ctx, left + w - 22, uy + 5, 6, 8, "#0a223a")
    rect(ctx, left + w - 21, uy + 6, 4, 1, "#67e8f9")
  }

  // Cloud emblem.
  const cx = x
  const cy = top + 8
  rect(ctx, cx - 22, cy + 10, 44, 12, "#dff7ff")
  rect(ctx, cx - 14, cy + 4, 20, 10, "#dff7ff")
  rect(ctx, cx + 6, cy + 7, 16, 8, "#dff7ff")
  rect(ctx, cx - 22, cy + 10, 44, 3, "#9fe3ff")
  rect(ctx, cx - 14, cy + 4, 20, 3, "#9fe3ff")
  rect(ctx, cx + 6, cy + 7, 16, 3, "#9fe3ff")

  // Top beacon.
  const beacon = Math.sin(time * 3) > 0
  rect(ctx, x - 2, top - 8, 4, 8, "#2b5c85")
  ctx.fillStyle = alert ? (beacon ? "#fb7185" : "#7f1d2e") : beacon ? "#67e8f9" : "#1d6f8f"
  ctx.fillRect(x - 4, top - 12, 8, 4)
}

function drawCables(ctx: CanvasRenderingContext2D, data: OfficeData, time: number) {
  const from = { x: RACK.x, y: RACK.feet - 6 }
  for (const desk of data.desks) {
    const spot = DESK_SPOTS[desk.index]
    if (!spot) continue
    const to = { x: spot.x, y: spot.feet - 6 }
    const control = {
      x: (from.x + to.x) / 2 + (desk.index % 2 === 0 ? 26 : -26),
      y: Math.max(from.y, to.y) + 16 + Math.abs(from.x - to.x) * 0.06,
    }

    ctx.save()
    ctx.strokeStyle = `${desk.def.color}44`
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    ctx.quadraticCurveTo(control.x, control.y, to.x, to.y)
    ctx.stroke()
    ctx.restore()

    const dots = desk.running > 0 ? 3 : 1
    for (let i = 0; i < dots; i += 1) {
      const speed = 0.12 + (desk.index % 4) * 0.02
      const t = (time * speed + i * 0.34 + desk.index * 0.08) % 1
      const s = 1 - t
      const x = s * s * from.x + 2 * s * t * control.x + t * t * to.x
      const y = s * s * from.y + 2 * s * t * control.y + t * t * to.y
      const reverse = i % 2 === 1
      const px = reverse ? lerp(to.x, from.x, t) : x
      const py = reverse ? lerp(to.y, from.y, t) : y
      ctx.fillStyle = desk.def.color
      ctx.globalAlpha = 0.35 + 0.5 * Math.sin(t * Math.PI)
      ctx.fillRect(Math.round(px), Math.round(py), 2, 2)
      ctx.globalAlpha = 1
    }
  }
}
