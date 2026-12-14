"use client"

import {
  PRODUCTS,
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

const ART_W = 1260
const ART_H = 846
const WALL_BOTTOM = 306

const RACK = { x: 1122, feet: 566, w: 96, top: 366 }
const DOOR = { x: 122, y: 350 }
const SPAWN = { x: 122, y: 372 }
const LOUNGE = { x: 34, y: 700, w: 220, h: 146 }

const COUNTER_HALF = 68
const COUNTER_TOP = 80
const STAND_OFFSETS = [-45, -27, -9, 9, 27, 45]
const STAND_ROWS = [38, 48, 38, 48, 38, 48]
const PERSON_SCALE = 1.24

interface DeskSpot {
  x: number
  feet: number
}

const COUNTER_ROWS: { feet: number; xs: number[] }[] = [
  { feet: 470, xs: [250, 400, 550, 700, 850] },
  { feet: 610, xs: [325, 470, 615, 760, 905] },
  { feet: 750, xs: [400, 545, 690, 835] },
]

const DESK_SPOTS: DeskSpot[] = COUNTER_ROWS.flatMap((row) => row.xs.map((x) => ({ x, feet: row.feet })))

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
  { x: 196, y: 352, size: 1.05 },
  { x: 392, y: 316, size: 0.72 },
  { x: 964, y: 348, size: 1 },
  { x: 1228, y: 428, size: 1.15 },
  { x: 62, y: 596, size: 1 },
  { x: 934, y: 664, size: 0.9 },
  { x: 246, y: 704, size: 0.95 },
  { x: 1188, y: 638, size: 0.8 },
]

const DESK_OBSTACLES: Rect[] = DESK_SPOTS.map((spot) => ({
  x: spot.x - COUNTER_HALF - 11,
  y: spot.feet - COUNTER_TOP - 10,
  w: (COUNTER_HALF + 11) * 2,
  h: COUNTER_TOP + 16,
}))

const OBSTACLES: Rect[] = [
  ...DESK_OBSTACLES,
  { x: RACK.x - RACK.w / 2 - 8, y: RACK.top - 6, w: RACK.w + 16, h: RACK.feet - RACK.top + 12 },
  { x: LOUNGE.x, y: LOUNGE.y, w: LOUNGE.w, h: LOUNGE.h },
  { x: 876, y: 744, w: 206, h: 86 },
  { x: 262, y: 700, w: 10, h: 96 },
  { x: 84, y: 412, w: 30, h: 46 },
  ...PLANTS.map((plant) => ({
    x: plant.x - 12 * plant.size,
    y: plant.y - 14 * plant.size,
    w: 24 * plant.size,
    h: 18 * plant.size,
  })),
]

/* ------------------------------------------------------------------ */
/* tiny helpers                                                        */
/* ------------------------------------------------------------------ */

function hash(text: string): number {
  let value = 2166136261
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index)
    value = Math.imul(value, 16777619)
  }
  return value >>> 0
}

function pick<T>(list: readonly T[], seed: number): T {
  return list[Math.abs(seed) % list.length]
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function inside(rect: Rect, x: number, y: number): boolean {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h
}

function hexToRgb(hex: string): [number, number, number] {
  if (!hex) return [0, 0, 0]
  if (hex.startsWith("rgb")) {
    const parts = hex.match(/\d+/g)
    if (parts && parts.length >= 3) {
      return [Number(parts[0]), Number(parts[1]), Number(parts[2])]
    }
  }
  const clean = hex.replace("#", "")
  const value = Number.parseInt(
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean,
    16,
  )
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

function alpha(color: string, opacity: number): string {
  if (!color) return `rgba(0, 0, 0, ${opacity})`
  if (color.startsWith("rgb")) {
    return color.replace(/^rgba?\(/, "rgba(").replace(/\)$/, `, ${opacity})`)
  }
  const [r, g, b] = hexToRgb(color)
  return `rgba(${r}, ${g}, ${b}, ${opacity})`
}

function mix(hex: string, target: string, amount: number): string {
  const a = hexToRgb(hex)
  const b = hexToRgb(target)
  const channel = (index: number) => Math.round(lerp(a[index], b[index], amount))
  return `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`
}

function lighten(hex: string, amount = 0.18): string {
  return mix(hex, "#ffffff", amount)
}

function darken(hex: string, amount = 0.18): string {
  return mix(hex, "#000000", amount)
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  ctx.fill()
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  fill?: string,
  stroke?: string,
  lineWidth = 1,
) {
  const r = Math.min(radius, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill()
  }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = lineWidth
    ctx.stroke()
  }
}

/* ------------------------------------------------------------------ */
/* palettes                                                            */
/* ------------------------------------------------------------------ */

const SKIN = ["#f7d3b0", "#edbb93", "#dca47a", "#c98d66", "#f2c39d"] as const
const SKIN_SHADE = ["#e3b28c", "#d8a27a", "#c78e66", "#b27a55", "#dda983"] as const
const MALE_HAIR = ["#2a1f17", "#3a2a1c", "#1d1915", "#4a3322", "#2b2f38", "#51402c"] as const
const HOODIE = ["#c0392b", "#2f6db3", "#3f7d4e", "#d8dbe0", "#e0a63a", "#6b4fa8", "#2f8a8a", "#8a4b3a"] as const
const HOODIE_DARK = ["#94291f", "#24568c", "#2f633c", "#b3b8c1", "#b5822a", "#523a85", "#246b6b", "#6b3729"] as const
const JEANS = ["#2d4059", "#354a63", "#26374d", "#3b4d66", "#2a3b52"] as const
const SHOES = ["#1b1f27", "#2a2e38", "#392f26", "#232734"] as const
const HIJAB = ["#23212d", "#3c2a3f", "#254a55", "#5a4433", "#43314f", "#2a3a50", "#6b2f45", "#394a3a"] as const
const HIJAB_LIGHT = ["#3a3648", "#553b59", "#356672", "#765a44", "#5b4669", "#3d5169", "#874058", "#4d6150"] as const
const COAT = ["#2e3a4f", "#4a3b32", "#3d4a3f", "#4b3550", "#2f4459", "#5a4a3a", "#3b3f4a", "#3f4f58"] as const
const TROUSERS = ["#2b3a4d", "#334155", "#25313f", "#3b4658", "#2e3440"] as const
const UNIFORM = ["#3c6194", "#446b9f", "#365682", "#4a72a6"] as const
const BAG = ["#3a2b22", "#2c3542", "#4a3b52", "#31424b"] as const

interface Look {
  skin: string
  skinShade: string
  hair: string
  shirt: string
  shirtDark: string
  trousers: string
  shoes: string
  hijab: string
  hijabLight: string
  coat: string
  accent: string
  bag: string | null
}

function makeLook(seedText: string, gender: Gender, kind: "employee" | "visitor", accent: string): Look {
  const seed = hash(seedText)
  const skinIndex = seed % SKIN.length
  const bag = kind === "visitor" && (seed >> 7) % 3 === 0 ? pick(BAG, seed >> 3) : null

  if (kind === "employee") {
    const shirt = pick(UNIFORM, seed >> 2)
    return {
      skin: SKIN[skinIndex],
      skinShade: SKIN_SHADE[skinIndex],
      hair: pick(MALE_HAIR, seed >> 4),
      shirt,
      shirtDark: darken(shirt, 0.18),
      trousers: pick(TROUSERS, seed >> 5),
      shoes: pick(SHOES, seed >> 6),
      hijab:
        gender === "female"
          ? pick(["#2f6f7a", "#6b3f6a", "#41527f", "#7a4a3c"], seed >> 8)
          : pick(HIJAB, seed >> 8),
      hijabLight:
        gender === "female"
          ? pick(["#43899a", "#8a5688", "#546ba0", "#96604e"], seed >> 9)
          : pick(HIJAB_LIGHT, seed >> 9),
      coat: pick(COAT, seed >> 10),
      accent,
      bag: null,
    }
  }

  const shirtIndex = Math.abs(seed >> 2) % HOODIE.length
  return {
    skin: SKIN[skinIndex],
    skinShade: SKIN_SHADE[skinIndex],
    hair: pick(MALE_HAIR, seed >> 4),
    shirt: HOODIE[shirtIndex],
    shirtDark: HOODIE_DARK[shirtIndex],
    trousers: pick(JEANS, seed >> 5),
    shoes: pick(SHOES, seed >> 6),
    hijab: pick(HIJAB, seed >> 7),
    hijabLight: pick(HIJAB_LIGHT, seed >> 8),
    coat: pick(COAT, seed >> 9),
    accent,
    bag,
  }
}

const EMPLOYEE_LOOKS: Look[] = PRODUCTS.map((product, index) =>
  makeLook(`employee-${product.key}`, index % 3 === 1 ? "female" : "male", "employee", product.color),
)

/* ------------------------------------------------------------------ */
/* pathfinding (8px grid, 8 directions, corner-safe A*)                */
/* ------------------------------------------------------------------ */

const CELL = 12
const GRID_MIN_X = 104
const GRID_MAX_X = 1216
const GRID_MIN_Y = 332
const GRID_MAX_Y = 812
const COLS = Math.floor((GRID_MAX_X - GRID_MIN_X) / CELL)
const ROWS_G = Math.floor((GRID_MAX_Y - GRID_MIN_Y) / CELL)

const WALK_GRID = new Uint8Array(COLS * ROWS_G)

function buildWalkGrid() {
  for (let gy = 0; gy < ROWS_G; gy += 1) {
    for (let gx = 0; gx < COLS; gx += 1) {
      const x = GRID_MIN_X + gx * CELL + CELL / 2
      const y = GRID_MIN_Y + gy * CELL + CELL / 2
      let blocked = false
      for (const rect of OBSTACLES) {
        if (x > rect.x - 4 && x < rect.x + rect.w + 4 && y > rect.y - 4 && y < rect.y + rect.h + 4) {
          blocked = true
          break
        }
      }
      WALK_GRID[gy * COLS + gx] = blocked ? 0 : 1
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
  return WALK_GRID[gy * COLS + gx] === 1
}

function nearestWalkable(point: { x: number; y: number }): { gx: number; gy: number } {
  const start = toCell(point)
  if (walkable(start.gx, start.gy)) return start
  for (let radius = 1; radius < 14; radius += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue
        if (walkable(start.gx + dx, start.gy + dy)) return { gx: start.gx + dx, gy: start.gy + dy }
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
}

function findPath(from: { x: number; y: number }, to: { x: number; y: number }): { x: number; y: number }[] {
  const start = nearestWalkable(from)
  const goal = nearestWalkable(to)
  if (start.gx === goal.gx && start.gy === goal.gy) return [{ x: to.x, y: to.y }]

  const total = COLS * ROWS_G
  const gScore = new Float32Array(total).fill(Number.POSITIVE_INFINITY)
  const fScore = new Float32Array(total).fill(Number.POSITIVE_INFINITY)
  const cameFrom = new Int32Array(total).fill(-1)
  const closed = new Uint8Array(total)
  const open: Node[] = []

  const heuristic = (gx: number, gy: number) => {
    const dx = Math.abs(gx - goal.gx)
    const dy = Math.abs(gy - goal.gy)
    return Math.max(dx, dy) + 0.414 * Math.min(dx, dy)
  }

  const startIndex = start.gy * COLS + start.gx
  gScore[startIndex] = 0
  fScore[startIndex] = heuristic(start.gx, start.gy)
  open.push({ gx: start.gx, gy: start.gy, g: 0, f: fScore[startIndex] })

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const

  while (open.length > 0) {
    let best = 0
    for (let index = 1; index < open.length; index += 1) {
      if (open[index].f < open[best].f) best = index
    }
    const current = open.splice(best, 1)[0]
    const currentIndex = current.gy * COLS + current.gx
    if (closed[currentIndex]) continue
    closed[currentIndex] = 1

    if (current.gx === goal.gx && current.gy === goal.gy) {
      const cells: { x: number; y: number }[] = []
      let walk = currentIndex
      while (walk !== -1) {
        const gy = Math.floor(walk / COLS)
        const gx = walk % COLS
        cells.push(cellCenter(gx, gy))
        walk = cameFrom[walk]
      }
      cells.reverse()
      cells[cells.length - 1] = { x: to.x, y: to.y }
      return cells
    }

    for (const [dx, dy] of dirs) {
      const gx = current.gx + dx
      const gy = current.gy + dy
      if (!walkable(gx, gy)) continue
      if (dx !== 0 && dy !== 0) {
        if (!walkable(current.gx + dx, current.gy) || !walkable(current.gx, current.gy + dy)) continue
      }
      const index = gy * COLS + gx
      if (closed[index]) continue
      const step = dx !== 0 && dy !== 0 ? 1.414 : 1
      const tentative = current.g + step
      if (tentative < gScore[index]) {
        gScore[index] = tentative
        cameFrom[index] = currentIndex
        fScore[index] = tentative + heuristic(gx, gy)
        open.push({ gx, gy, g: tentative, f: fScore[index] })
      }
    }
  }

  return [{ x: to.x, y: to.y }]
}

function deskStand(index: number, slot: number): { x: number; y: number } {
  const spot = DESK_SPOTS[index] ?? DESK_SPOTS[0]
  const offset = STAND_OFFSETS[slot % STAND_OFFSETS.length]
  const depth = STAND_ROWS[slot % STAND_ROWS.length]
  return { x: spot.x + offset, y: spot.feet + depth }
}

/* ------------------------------------------------------------------ */
/* characters                                                          */
/* ------------------------------------------------------------------ */

type Direction = "front" | "back" | "left" | "right"

function drawHeadFront(ctx: CanvasRenderingContext2D, cx: number, top: number, gender: Gender, look: Look) {
  if (gender === "female") {
    // headscarf shell + face opening
    px(ctx, cx - 7, top, 14, 12, look.hijab)
    px(ctx, cx - 7, top, 14, 1, look.hijabLight)
    px(ctx, cx - 4, top, 7, 1, lighten(look.hijabLight, 0.2))
    px(ctx, cx - 6, top + 1, 1, 10, lighten(look.hijab, 0.12))
    px(ctx, cx + 5, top + 1, 1, 10, darken(look.hijab, 0.15))
    px(ctx, cx - 4, top + 2, 8, 8, look.skin)
    px(ctx, cx - 4, top + 8, 8, 2, look.skinShade)
    px(ctx, cx - 5, top + 4, 1, 6, look.hijab)
    px(ctx, cx + 4, top + 4, 1, 6, look.hijab)
    // face
    px(ctx, cx - 3, top + 4, 2, 1, "#443122")
    px(ctx, cx + 1, top + 4, 2, 1, "#443122")
    px(ctx, cx - 3, top + 5, 2, 2, "#26201b")
    px(ctx, cx + 1, top + 5, 2, 2, "#26201b")
    px(ctx, cx, top + 7, 1, 1, look.skinShade)
    px(ctx, cx - 1, top + 9, 2, 1, "#9c6050")
    return
  }

  // short hair, ears, face
  px(ctx, cx - 6, top + 5, 1, 2, look.skin)
  px(ctx, cx + 5, top + 5, 1, 2, look.skin)
  px(ctx, cx - 5, top + 1, 10, 10, look.skin)
  px(ctx, cx - 5, top + 9, 10, 2, look.skinShade)
  px(ctx, cx - 6, top, 12, 5, look.hair)
  px(ctx, cx - 6, top + 3, 1, 3, look.hair)
  px(ctx, cx + 5, top + 3, 1, 3, look.hair)
  px(ctx, cx - 4, top + 4, 3, 1, look.hair)
  px(ctx, cx + 1, top + 4, 3, 1, look.hair)
  px(ctx, cx - 4, top, 4, 1, lighten(look.hair, 0.22))
  px(ctx, cx - 3, top + 5, 2, 1, darken(look.hair, 0.1))
  px(ctx, cx + 1, top + 5, 2, 1, darken(look.hair, 0.1))
  px(ctx, cx - 3, top + 6, 2, 2, "#26201b")
  px(ctx, cx + 1, top + 6, 2, 2, "#26201b")
  px(ctx, cx, top + 8, 1, 1, look.skinShade)
  px(ctx, cx - 1, top + 10, 3, 1, "#9c6050")
}

function drawPerson(
  ctx: CanvasRenderingContext2D,
  options: {
    x: number
    feet: number
    gender: Gender
    kind: "employee" | "visitor"
    look: Look
    direction: Direction
    phase: number
    walking: boolean
    alpha?: number
    scale?: number
  },
) {
  const { x, feet, gender, kind, look, direction, phase, walking } = options
  const profile = direction === "left" || direction === "right"
  const back = direction === "back"

  ctx.save()
  ctx.translate(Math.round(x), Math.round(feet))
  ctx.globalAlpha = options.alpha ?? 1
  ctx.scale(options.scale ?? PERSON_SCALE, options.scale ?? PERSON_SCALE)

  ellipse(ctx, 0, 1, 12, 4, "rgba(14, 25, 44, 0.28)")

  const stride = walking ? Math.sin(phase * 2.4) : 0
  const bob = walking ? (Math.abs(stride) > 0.55 ? 1 : 0) : Math.sin(phase * 0.9) > 0.7 ? 1 : 0
  ctx.translate(0, -bob)

  if (kind === "visitor" && look.bag) {
    px(ctx, 7, -30, 5, 12, look.bag)
    px(ctx, 7, -30, 5, 1, lighten(look.bag, 0.2))
    px(ctx, 9, -34, 3, 1, darken(look.bag, 0.2))
  }

  if (profile) {
    const s = direction === "right" ? 1 : -1
    // legs in stride
    px(ctx, -2 + stride * 3 * s, -14, 5, 12, look.trousers)
    px(ctx, -3 - stride * 3 * s, -13, 5, 11, darken(look.trousers, 0.16))
    px(ctx, -4 + stride * 3 * s, -3, 7, 3, look.shoes)
    px(ctx, -4 - stride * 3 * s, -2, 7, 3, darken(look.shoes, 0.14))

    // torso
    px(ctx, -6, -35, 12, 21, gender === "female" ? look.coat : look.shirt)
    px(ctx, -6, -35, 12, 2, darken(gender === "female" ? look.coat : look.shirt, 0.16))
    if (gender === "female") {
      px(ctx, -7, -34, 2, 13, look.coat)
      px(ctx, -6, -16, 12, 2, darken(look.coat, 0.2))
      px(ctx, -6, -27, 12, 1, darken(look.coat, 0.25))
    } else {
      px(ctx, -6, -24, 12, 1, alpha(look.shirtDark, 0.65))
      px(ctx, -8, -34, 3, 13, look.shirtDark)
      px(ctx, -8, -22, 3, 3, look.skin)
    }

    // arm swing
    const swing = walking ? Math.round(stride * 2) : 0
    px(ctx, s > 0 ? 4 : -9, -33 - swing, 3, 12, gender === "female" ? look.coat : look.shirtDark)
    px(ctx, s > 0 ? 4 : -9, -21 - swing, 3, 3, look.skin)

    // neck + head in profile
    px(ctx, -2, -37, 4, 2, look.skinShade)
    if (gender === "female") {
      px(ctx, -7, -50, 13, 13, look.hijab)
      px(ctx, -7, -50, 13, 1, look.hijabLight)
      px(ctx, -2 + s * 2, -47, 6, 8, look.skin)
      px(ctx, -2 + s * 2, -46, 6, 2, look.hijab)
      px(ctx, -3 + s * 3, -43, 2, 2, "#26201b")
      px(ctx, -1 + s * 3, -41, 2, 1, look.skinShade)
      px(ctx, -2 + s * 3, -38, 2, 1, "#9c6050")
      px(ctx, -8, -38, 15, 6, look.hijab)
      px(ctx, -8, -38, 15, 1, look.hijabLight)
    } else {
      px(ctx, -6, -49, 12, 12, look.skin)
      px(ctx, -6, -49, 12, 4, look.hair)
      px(ctx, -6 - s, -46, 2, 5, look.hair)
      px(ctx, -2 + s * 4, -46, 2, 2, "#26201b")
      px(ctx, 2 + s * 4, -44, 2, 2, look.skin)
      px(ctx, -1 + s * 4, -42, 2, 1, "#9c6050")
    }
    ctx.restore()
    return
  }

  const dir = back ? 1 : 1

  if (gender === "female") {
    // legs / loose trousers
    px(ctx, -7, -14, 5, 11, look.trousers)
    px(ctx, 2, -14, 5, 11, look.trousers)
    px(ctx, -7, -14, 5, 1, darken(look.trousers, 0.18))
    px(ctx, 2, -14, 5, 1, darken(look.trousers, 0.18))
    px(ctx, -7, -3, 6, 3, look.shoes)
    px(ctx, 1, -3, 6, 3, look.shoes)
    px(ctx, -7, -3, 6, 1, lighten(look.shoes, 0.2))

    // long coat
    px(ctx, -9, -35, 18, 22, look.coat)
    px(ctx, -9, -35, 18, 2, darken(look.coat, 0.14))
    px(ctx, 6, -33, 3, 19, darken(look.coat, 0.12))
    px(ctx, -9, -15, 18, 2, darken(look.coat, 0.22))
    px(ctx, -1, -34, 1, 18, alpha(darken(look.coat, 0.3), 0.55))
    px(ctx, -9, -27, 18, 2, darken(look.coat, 0.28))
    // sleeves
    px(ctx, -11, -34, 2, 14, darken(look.coat, 0.1))
    px(ctx, 9, -34, 2, 14, darken(look.coat, 0.1))
    px(ctx, -11, -21, 2, 3, look.skin)
    px(ctx, 9, -21, 2, 3, look.skin)

    // scarf drape over shoulders
    px(ctx, -8, -38, 16, dir === 1 && back ? 10 : 9, look.hijab)
    px(ctx, -8, -38, 16, 1, look.hijabLight)

    drawHeadFront(ctx, 0, -49, "female", look)
    if (back) {
      px(ctx, -4, -46, 8, 7, look.hijab)
      px(ctx, -4, -46, 8, 1, look.hijabLight)
    }
    px(ctx, -8, -37, 2, 8, darken(look.coat, 0.2))
    px(ctx, 6, -37, 2, 8, darken(look.coat, 0.2))
    ctx.restore()
    return
  }

  // male front / back
  const legLift = walking ? (stride > 0.35 ? 2 : 0) : 0
  const legLift2 = walking ? (stride < -0.35 ? 2 : 0) : 0
  px(ctx, -7, -17 + legLift, 5, 14 - legLift, look.trousers)
  px(ctx, 2, -17 + legLift2, 5, 14 - legLift2, look.trousers)
  px(ctx, -7, -17 + legLift, 5, 1, darken(look.trousers, 0.2))
  px(ctx, 2, -17 + legLift2, 5, 1, darken(look.trousers, 0.2))
  px(ctx, -8, -3 + legLift, 7, 3, look.shoes)
  px(ctx, 1, -3 + legLift2, 7, 3, look.shoes)
  px(ctx, -8, -3 + legLift, 7, 1, lighten(look.shoes, 0.22))

  // hoodie
  px(ctx, -8, -36, 16, 20, look.shirt)
  px(ctx, -8, -36, 16, 2, look.shirtDark)
  px(ctx, 6, -34, 2, 16, alpha(look.shirtDark, 0.55))
  px(ctx, -8, -19, 16, 2, darken(look.shirt, 0.12))
  px(ctx, -5, -25, 10, 1, alpha(look.shirtDark, 0.5))
  px(ctx, -2, -35, 1, 5, "#eef4fb")
  px(ctx, 2, -35, 1, 5, "#eef4fb")
  px(ctx, -1, -27, 3, 2, look.shirtDark)

  // arms
  const armSwing = walking ? Math.round(stride * 2) : 0
  px(ctx, -10, -34 + armSwing, 3, 12, look.shirtDark)
  px(ctx, 7, -34 - armSwing, 3, 12, look.shirtDark)
  px(ctx, -10, -22 + armSwing, 3, 3, look.skin)
  px(ctx, 7, -22 - armSwing, 3, 3, look.skin)

  // neck + head
  px(ctx, -2, -37, 4, 2, look.skinShade)
  drawHeadFront(ctx, 0, -48, "male", look)
  if (back) {
    px(ctx, -5, -47, 10, 9, look.hair)
    px(ctx, -6, -46, 12, 4, look.hair)
    px(ctx, -4, -47, 4, 1, lighten(look.hair, 0.18))
    px(ctx, -6, -37, 12, 6, look.shirtDark)
  } else {
    // hood resting behind neck
    px(ctx, -8, -37, 3, 4, look.shirtDark)
    px(ctx, 6, -37, 3, 4, look.shirtDark)
  }

  ctx.restore()
}

function drawSeatedEmployee(ctx: CanvasRenderingContext2D, desk: DeskNode, spot: DeskSpot, time: number) {
  const look = EMPLOYEE_LOOKS[desk.index] ?? EMPLOYEE_LOOKS[0]
  const gender = desk.index % 3 === 1 ? "female" : "male"
  const typing = desk.running > 0 || desk.tasks.length > 0
  const bob = typing ? (Math.sin(time * 5.2 + desk.index * 1.3) > 0 ? 1 : 0) : Math.sin(time * 1.1 + desk.index) > 0.6 ? 1 : 0

  ctx.save()
  ctx.translate(Math.round(spot.x), spot.feet)
  ctx.scale(1.22, 1.22)

  // chair back peeking above the counter
  px(ctx, -11, -70 + bob, 22, 24, "#2a3a52")
  px(ctx, -11, -70 + bob, 22, 2, "#38506f")
  px(ctx, -11, -70 + bob, 2, 24, "#213048")
  px(ctx, 9, -70 + bob, 2, 24, "#1d2b41")

  // torso in the uniform (tapered shoulders)
  px(ctx, -11, -86 + bob, 22, 8, look.shirt)
  px(ctx, -9, -78 + bob, 18, 30, look.shirt)
  px(ctx, -11, -86 + bob, 22, 1, lighten(look.shirt, 0.24))
  px(ctx, -11, -86 + bob, 2, 10, darken(look.shirt, 0.18))
  px(ctx, 9, -86 + bob, 2, 10, darken(look.shirt, 0.24))
  px(ctx, -9, -78 + bob, 1, 30, darken(look.shirt, 0.1))
  px(ctx, 8, -78 + bob, 1, 30, darken(look.shirt, 0.16))
  // collar + lanyard + H badge
  px(ctx, -4, -86 + bob, 8, 3, "#eef6ff")
  px(ctx, -3, -84 + bob, 6, 1, darken(look.shirt, 0.35))
  px(ctx, 2, -82 + bob, 1, 15, "#e8f2ff")
  px(ctx, -1, -82 + bob, 1, 15, "#e8f2ff")
  px(ctx, 1, -76 + bob, 5, 5, "#eaf4ff")
  px(ctx, 1, -76 + bob, 5, 1, "#7fb3d9")
  // forearms on the desk
  px(ctx, -13, -64 + bob, 3, 12, darken(look.shirt, 0.1))
  px(ctx, 10, -64 + bob, 3, 12, darken(look.shirt, 0.1))
  px(ctx, -13, -53 + bob, 3, 3, look.skin)
  px(ctx, 10, -53 + bob, 3, 3, look.skin)

  // neck + head
  px(ctx, -2, -92 + bob, 4, 5, look.skinShade)
  px(ctx, -6, -104 + bob, 12, 14, look.skin)
  px(ctx, -6, -93 + bob, 12, 3, look.skinShade)
  px(ctx, -7, -98 + bob, 1, 4, look.skin)
  px(ctx, 6, -98 + bob, 1, 4, look.skin)

  if (gender === "female") {
    px(ctx, -8, -107 + bob, 16, 18, look.hijab)
    px(ctx, -8, -107 + bob, 16, 1, look.hijabLight)
    px(ctx, -8, -107 + bob, 1, 16, lighten(look.hijab, 0.08))
    px(ctx, -4, -102 + bob, 8, 10, look.skin)
    px(ctx, -4, -94 + bob, 8, 2, look.skinShade)
    px(ctx, -5, -102 + bob, 1, 8, darken(look.hijab, 0.1))
    px(ctx, 4, -102 + bob, 1, 8, darken(look.hijab, 0.1))
    px(ctx, -3, -98 + bob, 2, 2, "#2a2118")
    px(ctx, 1, -98 + bob, 2, 2, "#2a2118")
    px(ctx, 0, -96 + bob, 1, 1, look.skinShade)
    px(ctx, -2, -93 + bob, 4, 1, "#9c6050")
    px(ctx, -8, -90 + bob, 16, 4, look.hijab)
    px(ctx, -8, -90 + bob, 16, 1, look.hijabLight)
  } else {
    px(ctx, -7, -107 + bob, 14, 4, look.hair)
    px(ctx, -7, -103 + bob, 14, 2, look.hair)
    px(ctx, -7, -101 + bob, 1, 4, look.hair)
    px(ctx, 6, -101 + bob, 1, 4, look.hair)
    px(ctx, -5, -103 + bob, 4, 1, "#4a3626")
    px(ctx, -4, -99 + bob, 2, 2, "#2a2118")
    px(ctx, 2, -99 + bob, 2, 2, "#2a2118")
    px(ctx, 0, -96 + bob, 1, 1, look.skinShade)
    px(ctx, -2, -93 + bob, 4, 1, "#9c6050")
  }

  ctx.restore()
}

/* ------------------------------------------------------------------ */
/* product sign glyphs                                                 */
/* ------------------------------------------------------------------ */

function drawGlyph(ctx: CanvasRenderingContext2D, key: ProductKey, x: number, y: number, color: string) {
  ctx.save()
  ctx.fillStyle = color
  switch (key) {
    case "haioflash":
      px(ctx, x + 4, y, 3, 4, color)
      px(ctx, x + 2, y + 4, 4, 3, color)
      px(ctx, x + 1, y + 5, 4, 2, color)
      px(ctx, x + 3, y + 7, 2, 3, color)
      break
    case "haiogate":
      px(ctx, x + 1, y + 1, 8, 5, color)
      px(ctx, x + 2, y + 6, 6, 2, color)
      px(ctx, x + 3, y + 8, 4, 1, color)
      px(ctx, x + 4, y + 3, 2, 2, "#0a1c33")
      break
    case "paas":
      px(ctx, x + 2, y + 1, 6, 2, color)
      px(ctx, x + 1, y + 3, 8, 4, color)
      px(ctx, x + 2, y + 7, 6, 2, color)
      px(ctx, x + 3, y + 3, 2, 2, "#0a1c33")
      break
    case "billing":
      px(ctx, x + 1, y + 2, 8, 6, color)
      px(ctx, x + 1, y + 4, 8, 1, "#0a1c33")
      px(ctx, x + 6, y + 6, 2, 1, "#0a1c33")
      break
    case "tickets":
      px(ctx, x + 1, y + 2, 8, 6, color)
      px(ctx, x + 3, y + 1, 4, 1, "#0a1c33")
      px(ctx, x + 3, y + 8, 4, 1, "#0a1c33")
      px(ctx, x + 4, y + 4, 2, 2, "#0a1c33")
      break
    case "campaigns":
      px(ctx, x + 1, y + 4, 4, 3, color)
      px(ctx, x + 4, y + 2, 3, 6, color)
      px(ctx, x + 7, y + 1, 2, 8, color)
      px(ctx, x + 2, y + 7, 2, 2, color)
      break
    case "devices":
      px(ctx, x + 1, y + 1, 8, 6, color)
      px(ctx, x + 4, y + 7, 2, 1, color)
      px(ctx, x + 2, y + 8, 6, 1, color)
      px(ctx, x + 3, y + 3, 4, 2, "#0a1c33")
      break
    case "hosting":
      px(ctx, x + 1, y + 2, 8, 6, color)
      px(ctx, x + 4, y + 2, 2, 6, "#0a1c33")
      px(ctx, x + 2, y + 4, 6, 2, "#0a1c33")
      px(ctx, x + 2, y + 1, 6, 1, color)
      break
    case "didban":
      px(ctx, x + 1, y + 3, 8, 1, color)
      px(ctx, x + 2, y + 4, 6, 2, color)
      px(ctx, x + 3, y + 6, 4, 1, color)
      px(ctx, x + 4, y + 4, 2, 2, "#0a1c33")
      break
    case "platform":
      px(ctx, x + 2, y + 1, 6, 8, color)
      px(ctx, x + 4, y + 3, 2, 4, "#0a1c33")
      px(ctx, x + 1, y + 3, 1, 3, color)
      px(ctx, x + 8, y + 3, 1, 3, color)
      break
    case "wordpress":
      px(ctx, x + 1, y + 2, 8, 6, color)
      px(ctx, x + 2, y + 3, 2, 3, "#0a1c33")
      px(ctx, x + 5, y + 3, 2, 3, "#0a1c33")
      px(ctx, x + 4, y + 5, 2, 1, "#0a1c33")
      break
    case "android":
      px(ctx, x + 2, y + 2, 6, 5, color)
      px(ctx, x + 2, y + 1, 1, 2, color)
      px(ctx, x + 7, y + 1, 1, 2, color)
      px(ctx, x + 3, y + 4, 1, 1, "#0a1c33")
      px(ctx, x + 6, y + 4, 1, 1, "#0a1c33")
      px(ctx, x + 4, y + 8, 2, 1, color)
      break
    case "anydesk":
      px(ctx, x + 2, y + 3, 6, 4, color)
      px(ctx, x + 1, y + 4, 1, 3, color)
      px(ctx, x + 8, y + 4, 1, 3, color)
      px(ctx, x + 3, y + 6, 4, 1, "#0a1c33")
      px(ctx, x + 4, y + 1, 2, 2, color)
      break
    default:
      px(ctx, x + 1, y + 4, 2, 4, color)
      px(ctx, x + 4, y + 2, 2, 6, color)
      px(ctx, x + 7, y + 1, 2, 7, color)
      break
  }
  ctx.restore()
}

const ENGLISH: Record<ProductKey, string> = {
  haioflash: "Haio Flash",
  haiogate: "HaioGate",
  paas: "Cloud PaaS",
  billing: "Billing",
  tickets: "Support",
  campaigns: "Growth",
  devices: "Cloud Desktop",
  hosting: "Hosting & CDN",
  didban: "Monitoring",
  platform: "Core Platform",
  wordpress: "WordPress",
  android: "Android Cloud",
  anydesk: "Remote Support",
  dashboard: "Dashboard",
}

/* ------------------------------------------------------------------ */
/* static room art                                                     */
/* ------------------------------------------------------------------ */

function paintWall(ctx: CanvasRenderingContext2D, font: string) {
  const grad = ctx.createLinearGradient(0, 0, 0, WALL_BOTTOM)
  grad.addColorStop(0, "#0c1626")
  grad.addColorStop(0.55, "#152238")
  grad.addColorStop(1, "#1b2b45")
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, ART_W, WALL_BOTTOM)

  for (let x = 0; x < ART_W; x += 126) {
    px(ctx, x, 0, 1, WALL_BOTTOM, "rgba(125, 170, 226, 0.07)")
    px(ctx, x + 3, 0, 1, WALL_BOTTOM, "rgba(2, 8, 16, 0.28)")
    px(ctx, x + 4, 0, 20, WALL_BOTTOM, "rgba(255, 255, 255, 0.012)")
  }

  px(ctx, 0, 0, ART_W, 10, "#070e1a")
  px(ctx, 0, 10, ART_W, 2, "#2b3d5e")
  px(ctx, 0, 288, ART_W, 18, "#0a1220")
  px(ctx, 0, 288, ART_W, 2, "#2a3c5a")
  px(ctx, 0, 294, ART_W, 1, "rgba(56, 189, 248, 0.45)")

  // hanging linear lights
  for (const x of [148, 448, 748, 1048]) {
    px(ctx, x, 3, 124, 5, "#060c16")
    px(ctx, x + 5, 8, 114, 2, "#fff3d4")
    const glow = ctx.createRadialGradient(x + 62, 12, 2, x + 62, 12, 150)
    glow.addColorStop(0, "rgba(255, 236, 200, 0.16)")
    glow.addColorStop(1, "rgba(255, 236, 200, 0)")
    ctx.fillStyle = glow
    ctx.fillRect(x - 88, 8, 300, 220)
  }

  // soft wall spotlights above the counters
  for (const x of [250, 470, 690, 910, 1120]) {
    const spot = ctx.createRadialGradient(x, 120, 10, x, 150, 180)
    spot.addColorStop(0, "rgba(120, 190, 255, 0.10)")
    spot.addColorStop(1, "rgba(120, 190, 255, 0)")
    ctx.fillStyle = spot
    ctx.fillRect(x - 190, 20, 380, 280)
  }

  // entrance sign
  roundRect(ctx, 40, 62, 168, 38, 4, "#0b1a30", "rgba(125, 211, 252, 0.55)", 1)
  ctx.save()
  ctx.direction = "rtl"
  ctx.font = `700 12px ${font}`
  ctx.fillStyle = "#dff3ff"
  ctx.textAlign = "center"
  ctx.fillText("ورود کاربران آنلاین", 128, 87)
  ctx.restore()
  // arrow
  px(ctx, 46, 76, 9, 2, "#38bdf8")
  px(ctx, 52, 72, 2, 2, "#38bdf8")
  px(ctx, 52, 80, 2, 2, "#38bdf8")
  px(ctx, 46, 76, 1, 2, "#38bdf8")

  // left poster (cloud services)
  roundRect(ctx, 224, 72, 108, 132, 5, "#0c1a2e", "rgba(125, 211, 252, 0.4)", 1)
  px(ctx, 232, 80, 92, 1, "rgba(125, 211, 252, 0.22)")
  // tiny cloud
  px(ctx, 252, 96, 26, 10, "#38bdf8")
  px(ctx, 258, 90, 12, 8, "#7dd3fc")
  px(ctx, 268, 93, 10, 6, "#38bdf8")
  px(ctx, 256, 88, 8, 4, "#bae6fd")
  ctx.save()
  ctx.direction = "rtl"
  ctx.textAlign = "center"
  ctx.font = `700 9.5px ${font}`
  ctx.fillStyle = "#e8f6ff"
  ctx.fillText("سرویس ابری هوشمند", 278, 124)
  ctx.font = `500 8px ${font}`
  ctx.fillStyle = "#9fc7e8"
  ctx.fillText("اتصال به اینترنت", 278, 142)
  ctx.fillText("بین‌الملل", 278, 155)
  ctx.restore()
  // chevrons
  px(ctx, 282, 172, 10, 2, "rgba(125, 211, 252, 0.6)")
  px(ctx, 288, 168, 2, 10, "rgba(125, 211, 252, 0.6)")

  // glass entrance doors
  px(ctx, 44, 112, 152, 194, "#1d2c45")
  px(ctx, 48, 116, 144, 186, "#0a1526")
  const glass = ctx.createLinearGradient(48, 116, 190, 300)
  glass.addColorStop(0, "rgba(191, 226, 255, 0.6)")
  glass.addColorStop(0.5, "rgba(110, 168, 204, 0.34)")
  glass.addColorStop(1, "rgba(158, 210, 240, 0.5)")
  ctx.fillStyle = glass
  ctx.fillRect(50, 118, 140, 182)
  px(ctx, 118, 118, 3, 182, "#0b1628")
  px(ctx, 50, 116, 140, 2, "rgba(255, 255, 255, 0.25)")
  px(ctx, 84, 150, 8, 84, "rgba(255, 255, 255, 0.13)")
  px(ctx, 150, 134, 6, 92, "rgba(255, 255, 255, 0.10)")
  px(ctx, 100, 206, 3, 12, "#c8d8e8")
  px(ctx, 152, 206, 3, 12, "#c8d8e8")

  // contact shadow under the door
  ellipse(ctx, 120, 304, 70, 8, "rgba(6, 12, 24, 0.35)")
  // light spill on the floor
  const spill = ctx.createLinearGradient(0, WALL_BOTTOM, 0, WALL_BOTTOM + 74)
  spill.addColorStop(0, "rgba(214, 238, 255, 0.55)")
  spill.addColorStop(1, "rgba(214, 238, 255, 0)")
  ctx.fillStyle = spill
  ctx.fillRect(52, WALL_BOTTOM, 136, 74)

  // bookshelf
  roundRect(ctx, 406, 178, 100, 128, 3, "#2a2118", "#171009", 2)
  px(ctx, 412, 184, 88, 3, "#1b140d")
  for (const shelfY of [184, 216, 248, 280]) {
    px(ctx, 412, shelfY + 28, 88, 3, "#1b140d")
  }
  const bookColors = ["#c96f4a", "#5d8fbf", "#8a7b4f", "#b04f63", "#4f8a6f", "#d8b26a"]
  for (let shelf = 0; shelf < 3; shelf += 1) {
    let bx = 416
    for (let i = 0; i < 9; i += 1) {
      const w = 5 + ((shelf * 7 + i * 3) % 4)
      if (bx + w > 496) break
      px(ctx, bx, 194 + shelf * 32, w, 22, bookColors[(shelf + i) % bookColors.length])
      px(ctx, bx, 194 + shelf * 32, w, 2, "rgba(255, 255, 255, 0.18)")
      bx += w + 2
    }
  }
  // plant on the shelf
  px(ctx, 482, 174, 12, 8, "#3f5b3c")
  px(ctx, 480, 180, 16, 5, "#b0705a")

  // wall clock
  ellipse(ctx, 562, 104, 21, 21, "#e8f1fa")
  ellipse(ctx, 562, 104, 19, 19, "#f7fbff")
  ellipse(ctx, 562, 104, 19, 19, "rgba(56, 189, 248, 0.22)")
  ellipse(ctx, 562, 104, 17, 17, "#ffffff")
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2
    px(ctx, 562 + Math.round(Math.sin(angle) * 14), 104 - Math.round(Math.cos(angle) * 14), 1, 2, "#64748b")
  }
  px(ctx, 562, 104, 1, 8, "#0f172a")
  px(ctx, 562, 104, 6, 1, "#0f172a")
  px(ctx, 562, 104, 2, 2, "#38bdf8")

  // support board
  roundRect(ctx, 338, 86, 58, 82, 4, "#0b1a2e", "rgba(74, 222, 128, 0.45)", 1)
  px(ctx, 344, 92, 46, 1, "rgba(74, 222, 128, 0.35)")
  // headset
  px(ctx, 352, 104, 18, 2, "#e2f7e9")
  px(ctx, 350, 106, 3, 10, "#e2f7e9")
  px(ctx, 369, 106, 3, 10, "#e2f7e9")
  px(ctx, 352, 116, 8, 3, "#e2f7e9")
  px(ctx, 364, 112, 4, 7, "#4ade80")
  ctx.save()
  ctx.direction = "rtl"
  ctx.textAlign = "center"
  ctx.font = `700 8.5px ${font}`
  ctx.fillStyle = "#d9fbe6"
  ctx.fillText("پشتیبانی", 367, 138)
  ctx.font = `700 9px ${font}`
  ctx.fillStyle = "#4ade80"
  ctx.fillText("۲۴ / ۷", 367, 154)
  ctx.restore()

  // wall monitor next to the logo (uptime panel)
  roundRect(ctx, 918, 92, 58, 74, 4, "#0a1828", "#2c4462", 1.5)
  px(ctx, 922, 96, 50, 2, "#14283e")
  px(ctx, 936, 106, 20, 9, "#38bdf8")
  px(ctx, 931, 109, 10, 6, "#38bdf8")
  px(ctx, 951, 109, 10, 6, "#7dd3fc")
  px(ctx, 936, 106, 20, 2, "#7dd3fc")
  for (let i = 0; i < 6; i += 1) {
    const h = 4 + ((i * 7 + 5) % 13)
    px(ctx, 926 + i * 8, 142 - h, 5, h, i % 2 === 0 ? "#38bdf8" : "#2f7fae")
  }
  px(ctx, 923, 144, 48, 1, "rgba(125, 211, 252, 0.4)")
  px(ctx, 923, 150, 30, 2, "#1d3b58")

  // low credenza under the logo
  px(ctx, 706, 264, 168, 40, "#122236")
  px(ctx, 706, 264, 168, 3, "#2c4462")
  px(ctx, 706, 264, 3, 40, "#1c3149")
  px(ctx, 871, 264, 3, 40, "#0d1a2b")
  px(ctx, 706, 300, 168, 4, "rgba(4, 10, 20, 0.35)")
  for (let i = 0; i < 4; i += 1) {
    px(ctx, 716 + i * 40, 274, 30, 20, "#1b2f47")
    px(ctx, 716 + i * 40, 274, 30, 1, "#2a4666")
    px(ctx, 725 + i * 40, 283, 12, 2, "#7fb3d9")
  }
  // award + plant on top
  px(ctx, 748, 250, 10, 14, "#c9a15e")
  px(ctx, 750, 246, 6, 5, "#f7e7ad")
  px(ctx, 744, 262, 18, 3, "#8a6a3f")
  px(ctx, 812, 246, 10, 16, "#b0705a")
  px(ctx, 810, 236, 6, 12, "#3f7d4e")
  px(ctx, 818, 234, 6, 14, "#4d9460")
  px(ctx, 810, 240, 4, 6, "#356b44")
}

function paintFloor(ctx: CanvasRenderingContext2D) {
  const grad = ctx.createLinearGradient(0, WALL_BOTTOM, 0, ART_H)
  grad.addColorStop(0, "#e7f0f8")
  grad.addColorStop(0.4, "#d7e4f0")
  grad.addColorStop(1, "#b7c9dc")
  ctx.fillStyle = grad
  ctx.fillRect(0, WALL_BOTTOM, ART_W, ART_H - WALL_BOTTOM)

  // perspective tile seams
  for (const y of [340, 388, 444, 510, 586, 672, 768]) {
    px(ctx, 0, y, ART_W, 1, "rgba(78, 104, 136, 0.16)")
  }
  for (let i = -6; i <= 6; i += 1) {
    const xTop = 630 + i * 104
    const xBottom = 630 + i * 166
    ctx.strokeStyle = "rgba(78, 104, 136, 0.14)"
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(xTop, WALL_BOTTOM)
    ctx.lineTo(xBottom, ART_H)
    ctx.stroke()
  }

  // glossy sheen
  const sheen = ctx.createLinearGradient(0, 306, ART_W, ART_H)
  sheen.addColorStop(0, "rgba(255, 255, 255, 0.18)")
  sheen.addColorStop(0.45, "rgba(255, 255, 255, 0.02)")
  sheen.addColorStop(1, "rgba(255, 255, 255, 0.12)")
  ctx.fillStyle = sheen
  ctx.fillRect(0, WALL_BOTTOM, ART_W, ART_H - WALL_BOTTOM)

  // neon reflections from the wall
  for (const [x, w, color] of [
    [640, 260, "#38bdf8"],
    [1000, 250, "#22d3ee"],
    [122, 150, "#bfe3ff"],
  ] as const) {
    const refl = ctx.createLinearGradient(0, WALL_BOTTOM, 0, WALL_BOTTOM + 200)
    refl.addColorStop(0, alpha(color, 0.22))
    refl.addColorStop(1, alpha(color, 0))
    ctx.fillStyle = refl
    ctx.fillRect(x - w / 2, WALL_BOTTOM, w, 200)
  }

  // faint H tiles
  ctx.save()
  ctx.font = "700 26px monospace"
  ctx.fillStyle = "rgba(70, 100, 135, 0.06)"
  ctx.textAlign = "center"
  for (const [x, y] of [
    [180, 620],
    [1030, 760],
    [560, 800],
  ]) {
    ctx.fillText("H", x, y)
  }
  ctx.restore()

  // warm pools under the ceiling lights
  for (const x of [210, 510, 810, 1110]) {
    ellipse(ctx, x, 520, 230, 92, "rgba(255, 242, 214, 0.10)")
    ellipse(ctx, x, 520, 150, 58, "rgba(255, 244, 222, 0.08)")
  }

  // baseboard with a faint cyan line
  px(ctx, 0, 300, 44, 6, "#0b1a2c")
  px(ctx, 196, 300, ART_W - 196, 6, "#0b1a2c")
  px(ctx, 0, 300, 44, 1, "rgba(125, 211, 252, 0.18)")
  px(ctx, 196, 300, ART_W - 196, 1, "rgba(125, 211, 252, 0.18)")
  px(ctx, 0, 305, 44, 1, "rgba(125, 211, 252, 0.4)")
  px(ctx, 196, 305, ART_W - 196, 1, "rgba(125, 211, 252, 0.4)")

  // door mat
  roundRect(ctx, 62, 306, 118, 26, 3, "rgba(38, 56, 84, 0.35)")
  px(ctx, 74, 312, 94, 1, "rgba(190, 225, 255, 0.35)")
}

function paintLogo(ctx: CanvasRenderingContext2D, font: string) {
  ctx.save()
  ctx.shadowColor = "rgba(56, 189, 248, 0.75)"
  ctx.shadowBlur = 30

  // pixel cloud
  roundRect(ctx, 640, 106, 34, 26, 6, "#38bdf8")
  roundRect(ctx, 660, 92, 44, 40, 10, "#38bdf8")
  roundRect(ctx, 692, 104, 36, 28, 8, "#38bdf8")
  roundRect(ctx, 650, 120, 78, 20, 6, "#2563eb")
  px(ctx, 660, 96, 26, 6, "#7dd3fc")
  px(ctx, 690, 108, 22, 4, "#7dd3fc")
  px(ctx, 648, 124, 60, 3, "#1d4ed8")
  ctx.shadowBlur = 0
  px(ctx, 668, 116, 10, 3, "#0a1c33")
  px(ctx, 684, 116, 14, 3, "#0a1c33")
  ctx.restore()

  ctx.save()
  ctx.shadowColor = "rgba(34, 211, 238, 0.6)"
  ctx.shadowBlur = 22
  ctx.font = `800 62px ${font}`
  ctx.fillStyle = "#eaf7ff"
  ctx.textAlign = "left"
  ctx.fillText("Haio", 744, 142)
  ctx.restore()

  ctx.save()
  ctx.font = `600 13px ${font}`
  ctx.fillStyle = "#7dd3fc"
  ctx.textAlign = "left"
  ctx.fillText("Smart Cloud Services", 748, 163)
  ctx.restore()

  // small tagline under the logo
  ctx.save()
  ctx.direction = "rtl"
  ctx.font = `500 10px ${font}`
  ctx.fillStyle = "rgba(190, 220, 245, 0.55)"
  ctx.textAlign = "left"
  ctx.fillText("دفتر زندهٔ زیرساخت‌های هایوکلود", 748, 184)
  ctx.restore()
}

function paintScreenHousing(ctx: CanvasRenderingContext2D) {
  // outer glow + frame
  ctx.save()
  ctx.shadowColor = "rgba(34, 211, 238, 0.45)"
  ctx.shadowBlur = 24
  roundRect(ctx, 992, 48, 252, 256, 6, "#081120", "rgba(56, 189, 248, 0.6)", 2)
  ctx.restore()

  roundRect(ctx, 998, 54, 240, 244, 4, "#071426", "rgba(125, 211, 252, 0.25)", 1)
  px(ctx, 1002, 58, 232, 20, "rgba(56, 189, 248, 0.08)")
  px(ctx, 1002, 78, 232, 1, "rgba(125, 211, 252, 0.28)")

  // screen stand shadow / wall mount
  px(ctx, 1110, 304, 16, 4, "#0a1524")
  ellipse(ctx, 1118, 308, 26, 4, "rgba(6, 12, 24, 0.4)")
}

function paintLounge(ctx: CanvasRenderingContext2D) {
  // rug
  roundRect(ctx, 28, 694, 234, 150, 10, "#c3b394")
  roundRect(ctx, 34, 700, 222, 138, 8, "#ddcfb2")
  px(ctx, 42, 708, 206, 122, "#e8dcc2")
  px(ctx, 42, 708, 206, 2, "#f2e8d2")
  for (let y = 716; y < 828; y += 10) {
    px(ctx, 46, y, 198, 1, "rgba(160, 140, 105, 0.16)")
  }
  for (let x = 54; x < 244; x += 22) {
    px(ctx, x, 712, 1, 114, "rgba(160, 140, 105, 0.10)")
  }

  // two sofas facing each other
  const sofaH = (x: number, y: number, w: number, h: number, flip = false) => {
    ellipse(ctx, x + w / 2, y + h + 3, w / 2 + 6, 7, "rgba(12, 22, 38, 0.18)")
    px(ctx, x + 6, y + h - 3, 4, 6, "#7a5733")
    px(ctx, x + w - 10, y + h - 3, 4, 6, "#7a5733")
    roundRect(ctx, x, y, w, h, 6, "#5b7fa8")
    if (!flip) {
      roundRect(ctx, x + 3, y + 2, w - 6, 14, 5, "#7699bd", "#4a6d92", 1)
      roundRect(ctx, x + 3, y + 15, w - 6, h - 20, 5, "#668ab0")
    } else {
      roundRect(ctx, x + 3, y + h - 16, w - 6, 14, 5, "#7699bd", "#4a6d92", 1)
      roundRect(ctx, x + 3, y + 5, w - 6, h - 20, 5, "#668ab0")
    }
    roundRect(ctx, x - 2, y + 10, 10, h - 10, 4, "#7fa3c6", "#4a6d92", 1)
    roundRect(ctx, x + w - 8, y + 10, 10, h - 10, 4, "#7fa3c6", "#4a6d92", 1)
    const cy = flip ? y + 9 : y + 18
    px(ctx, x + 12, cy, 34, 16, "#a9c7e2")
    px(ctx, x + 12, cy, 34, 2, "#d9e8f5")
    px(ctx, x + 52, cy, 34, 16, "#a9c7e2")
    px(ctx, x + 52, cy, 34, 2, "#d9e8f5")
    px(ctx, x + 13, cy + 4, 7, 10, "#7fb3d9")
    px(ctx, x + 13, cy + 4, 7, 2, "#a8cce8")
    px(ctx, x + 78, cy + 4, 7, 10, "#e8b06a")
    px(ctx, x + 78, cy + 4, 7, 2, "#f2cb98")
  }
  sofaH(50, 706, 108, 46)
  sofaH(148, 792, 104, 46, true)

  // coffee table between the sofas
  ellipse(ctx, 116, 792, 42, 6, "rgba(12, 22, 38, 0.18)")
  roundRect(ctx, 84, 762, 64, 26, 3, "#9a6a40", "#6d4526", 1)
  px(ctx, 86, 764, 60, 4, "#c08a52")
  px(ctx, 88, 768, 56, 1, "rgba(255, 255, 255, 0.18)")
  px(ctx, 87, 786, 4, 6, "#6d4526")
  px(ctx, 141, 786, 4, 6, "#6d4526")
  px(ctx, 92, 770, 16, 5, "#3f6f8f")
  px(ctx, 92, 770, 16, 1, "#6fa0bd")
  px(ctx, 112, 769, 4, 4, "#f2f6fa")
  px(ctx, 118, 769, 4, 4, "#f2f6fa")
  px(ctx, 128, 768, 6, 8, "#e8e2d4")
  px(ctx, 130, 762, 2, 6, "#4d9460")
  px(ctx, 129, 760, 4, 3, "#67b77a")

  // floor lamp at the left edge of the rug
  px(ctx, 34, 722, 2, 88, "#8a6a3f")
  px(ctx, 28, 808, 14, 4, "#6d4526")
  px(ctx, 24, 706, 22, 16, "#f2dfae")
  px(ctx, 26, 704, 18, 4, "#f7eac4")
  px(ctx, 26, 720, 18, 2, "rgba(255, 238, 190, 0.8)")
  ellipse(ctx, 35, 730, 15, 5, "rgba(255, 226, 160, 0.18)")

  // plant by the rug
  px(ctx, 236, 806, 12, 14, "#b0705a")
  px(ctx, 234, 796, 8, 10, "#3f7d4e")
  px(ctx, 242, 794, 8, 12, "#4d9460")
  px(ctx, 238, 790, 6, 6, "#67b77a")
}

function paintPlant(ctx: CanvasRenderingContext2D, plant: PlantSpot) {
  const s = plant.size
  const x = plant.x
  const y = plant.y
  ellipse(ctx, x, y + 2, 18 * s, 5 * s, "rgba(12, 22, 38, 0.2)")

  // pot
  roundRect(ctx, x - 12 * s, y - 16 * s, 24 * s, 18 * s, 3 * s, "#b0705a")
  px(ctx, x - 13 * s, y - 18 * s, 26 * s, 4 * s, "#c98a70")
  px(ctx, x - 12 * s, y - 4 * s, 24 * s, 2 * s, "#8d5541")

  // stems + leaves
  px(ctx, x - 1, y - 44 * s, 2, 28 * s, "#3f5b3c")
  const leaves: [number, number, number, number, string][] = [
    [-16, -52, 18, 9, "#3f7d4e"],
    [1, -58, 17, 9, "#4d9460"],
    [-8, -45, 16, 8, "#356b44"],
    [6, -48, 15, 8, "#468a58"],
    [-18, -40, 14, 7, "#2f5f3c"],
    [8, -62, 12, 7, "#57a36b"],
  ]
  for (const [dx, dy, w, h, color] of leaves) {
    px(ctx, x + dx * s, y + dy * s, w * s, h * s, color)
    px(ctx, x + dx * s, y + dy * s, w * s, 2, lighten(color, 0.22))
    px(ctx, x + dx * s, y + dy * s + h * s - 1, 1, 1, darken(color, 0.2))
  }
}

function paintCooler(ctx: CanvasRenderingContext2D) {
  const x = 96
  const y = 456
  ellipse(ctx, x, y + 2, 16, 5, "rgba(12, 22, 38, 0.2)")
  roundRect(ctx, x - 12, y - 34, 24, 36, 3, "#c8d4e0")
  px(ctx, x - 12, y - 34, 24, 3, "#e3ebf3")
  px(ctx, x - 10, y - 22, 20, 12, "#9fb3c7")
  px(ctx, x - 8, y - 20, 6, 8, "#d7e3ef")
  px(ctx, x + 1, y - 20, 6, 8, "#d7e3ef")
  // bottle
  roundRect(ctx, x - 8, y - 50, 16, 18, 4, "rgba(96, 178, 242, 0.85)")
  px(ctx, x - 5, y - 54, 10, 6, "#5aa6e0")
  px(ctx, x - 6, y - 46, 3, 8, "rgba(255, 255, 255, 0.35)")
}

function paintStanchions(ctx: CanvasRenderingContext2D) {
  for (const [x, y] of [
    [268, 700],
    [268, 796],
  ]) {
    ellipse(ctx, x, y + 1, 8, 3, "rgba(12, 22, 38, 0.25)")
    px(ctx, x - 1, y - 34, 2, 34, "#7c8798")
    px(ctx, x - 2, y - 37, 4, 4, "#aeb9c8")
    px(ctx, x - 5, y - 2, 10, 3, "#5b6472")
  }
  // velvet rope
  ctx.strokeStyle = "#2f5fb3"
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(268, 668)
  ctx.quadraticCurveTo(292, 700, 268, 766)
  ctx.stroke()
  ctx.strokeStyle = "rgba(125, 190, 255, 0.6)"
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(268, 666)
  ctx.quadraticCurveTo(291, 698, 268, 762)
  ctx.stroke()
}

function paintBench(ctx: CanvasRenderingContext2D) {
  // waiting corner rug
  roundRect(ctx, 876, 744, 172, 86, 8, "#cbbda0")
  roundRect(ctx, 882, 750, 160, 74, 6, "#e6dbc2")
  px(ctx, 888, 756, 148, 62, "#efe5ce")
  for (let x = 896; x < 1030; x += 14) {
    px(ctx, x, 760, 1, 54, "rgba(160, 140, 105, 0.14)")
  }

  // wooden bench with a tall back
  ellipse(ctx, 952, 812, 82, 8, "rgba(12, 22, 38, 0.18)")
  px(ctx, 900, 780, 5, 16, "#6d4526")
  px(ctx, 1000, 780, 5, 16, "#6d4526")
  roundRect(ctx, 894, 750, 118, 18, 4, "#9a6a40", "#6d4526", 1)
  px(ctx, 898, 753, 110, 10, "#b9803f")
  px(ctx, 898, 753, 110, 2, "#d29a58")
  roundRect(ctx, 894, 768, 118, 14, 3, "#a97439", "#6d4526", 1)
  px(ctx, 898, 771, 36, 8, "#c08a52")
  px(ctx, 936, 771, 36, 8, "#c08a52")
  px(ctx, 974, 771, 34, 8, "#c08a52")
  px(ctx, 894, 780, 6, 12, "#6d4526")
  px(ctx, 1006, 780, 6, 12, "#6d4526")
  px(ctx, 900, 790, 106, 3, "rgba(60, 40, 20, 0.35)")

  // cushions
  px(ctx, 912, 758, 28, 9, "#7fb3d9")
  px(ctx, 912, 758, 28, 2, "#a8cce8")
  px(ctx, 962, 758, 28, 9, "#c9d6e3")
  px(ctx, 962, 758, 28, 2, "#e8f1f8")

  // small side table + magazine
  ellipse(ctx, 1038, 802, 22, 5, "rgba(12, 22, 38, 0.16)")
  roundRect(ctx, 1018, 782, 40, 20, 3, "#9a6a40", "#6d4526", 1)
  px(ctx, 1020, 784, 36, 3, "#c08a52")
  px(ctx, 1024, 788, 12, 8, "#e2e8f0")
  px(ctx, 1024, 788, 12, 1, "#f7fbff")
  px(ctx, 1022, 802, 4, 6, "#6d4526")
  px(ctx, 1050, 802, 4, 6, "#6d4526")

  // potted plant
  px(ctx, 1068, 774, 14, 18, "#b0705a")
  px(ctx, 1066, 758, 8, 18, "#3f7d4e")
  px(ctx, 1076, 754, 8, 22, "#4d9460")
  px(ctx, 1070, 750, 8, 12, "#67b77a")

  // little "انتظار" floor sign
  px(ctx, 872, 764, 14, 22, "#0b1a2e")
  px(ctx, 874, 766, 10, 2, "#7dd3fc")
  px(ctx, 874, 771, 10, 2, "rgba(125, 211, 252, 0.6)")
  px(ctx, 874, 776, 7, 2, "rgba(125, 211, 252, 0.4)")
}

function paintRoom(ctx: CanvasRenderingContext2D, font: string) {
  paintWall(ctx, font)
  paintFloor(ctx)
  paintLogo(ctx, font)
  paintScreenHousing(ctx)
  paintLounge(ctx)
  paintBench(ctx)
  for (const plant of PLANTS) paintPlant(ctx, plant)
  paintCooler(ctx)
  paintStanchions(ctx)
}

/* ------------------------------------------------------------------ */
/* dynamic art                                                         */
/* ------------------------------------------------------------------ */

function drawCounter(
  ctx: CanvasRenderingContext2D,
  desk: DeskNode,
  spot: DeskSpot,
  time: number,
  font: string,
) {
  const { x, feet } = spot
  const top = feet - COUNTER_TOP
  const color = desk.def.color
  const alert = desk.alert
  const live = desk.running > 0 || desk.tasks.length > 0
  const online = desk.clients.length + desk.hidden.length

  ellipse(ctx, x, feet + 4, 84, 14, "rgba(14, 26, 45, 0.3)")

  const reflection = ctx.createLinearGradient(0, feet + 2, 0, feet + 26)
  reflection.addColorStop(0, alpha(alert ?? color, 0.16))
  reflection.addColorStop(1, alpha(alert ?? color, 0))
  ctx.fillStyle = reflection
  ctx.fillRect(x - 66, feet + 2, 132, 26)

  drawSeatedEmployee(ctx, desk, spot, time)

  // counter front
  const wood = ctx.createLinearGradient(0, top, 0, feet)
  wood.addColorStop(0, "#b97c3c")
  wood.addColorStop(0.55, "#9a6129")
  wood.addColorStop(1, "#75481c")
  ctx.fillStyle = wood
  ctx.fillRect(x - COUNTER_HALF, top, COUNTER_HALF * 2, COUNTER_TOP)
  for (let i = 1; i < 4; i += 1) {
    px(ctx, x - COUNTER_HALF + i * 34, top + 10, 1, COUNTER_TOP - 10, "rgba(70, 40, 12, 0.35)")
  }
  px(ctx, x - COUNTER_HALF, feet - 7, COUNTER_HALF * 2, 7, "#5e3914")
  px(ctx, x - COUNTER_HALF, feet - 7, COUNTER_HALF * 2, 1, "rgba(0, 0, 0, 0.25)")
  // drawer seams under the sign board so the tall front does not read as a plain block
  for (const gy of [top + 42, top + 58]) {
    px(ctx, x - COUNTER_HALF + 9, gy, COUNTER_HALF * 2 - 18, 1, "rgba(70, 40, 12, 0.32)")
    px(ctx, x - COUNTER_HALF + 9, gy + 1, COUNTER_HALF * 2 - 18, 1, "rgba(255, 224, 178, 0.10)")
  }
  px(ctx, x - 8, top + 46, 16, 2, "#c99a5e")
  px(ctx, x - 8, top + 62, 16, 2, "#c99a5e")

  // counter top slab
  px(ctx, x - COUNTER_HALF - 5, top, COUNTER_HALF * 2 + 10, 9, "#d9b077")
  px(ctx, x - COUNTER_HALF - 5, top, COUNTER_HALF * 2 + 10, 3, "#ecc894")
  px(ctx, x - COUNTER_HALF - 5, top + 8, COUNTER_HALF * 2 + 10, 2, "#a37340")

  // backlit sign
  const signW = 124
  const signH = 30
  const sx = x - signW / 2
  const sy = top + 7
  ctx.save()
  ctx.shadowColor = alpha(alert ?? color, alert ? 0.8 : 0.45)
  ctx.shadowBlur = alert ? 18 : 12
  roundRect(ctx, sx, sy, signW, signH, 3, "#071a2e", alpha(alert ?? color, 0.9), 1.5)
  ctx.restore()
  px(ctx, sx + 3, sy + 2, signW - 6, 1, alpha(color, 0.45))
  px(ctx, sx + 2, sy + signH - 3, signW - 4, 1, "rgba(0, 0, 0, 0.35)")

  drawGlyph(ctx, desk.def.key, sx + 9, sy + 9, alert ?? color)

  ctx.save()
  ctx.direction = "rtl"
  ctx.textAlign = "center"
  ctx.font = `700 12px ${font}`
  ctx.fillStyle = "#f2fbff"
  ctx.fillText(desk.def.label, sx + 70, sy + 14, 88)
  ctx.font = `600 6.5px ${font}`
  ctx.fillStyle = alpha(alert ?? color, 0.95)
  ctx.fillText(ENGLISH[desk.def.key] ?? "", sx + 70, sy + 25, 90)
  ctx.restore()

  // online badge
  if (online > 0) {
    roundRect(ctx, sx + signW - 18, sy - 14, 17, 12, 6, alert ?? color)
    ctx.save()
    ctx.font = `700 7.5px ${font}`
    ctx.fillStyle = "#04101f"
    ctx.textAlign = "center"
    ctx.fillText(faNum(online), sx + signW - 9.5, sy - 4.5)
    ctx.restore()
  }

  // live activity tick on the top edge
  if (live) {
    const width = 10 + (Math.sin(time * 3 + desk.index) * 0.5 + 0.5) * 26
    px(ctx, sx + 3, sy + 2, width, 1, alpha(color, 0.9))
  } else if (alert) {
    const pulse = 0.4 + (Math.sin(time * 5) * 0.5 + 0.5) * 0.6
    px(ctx, sx + 3, sy + 2, signW - 6, 1, alpha("#fb7185", pulse))
  }

  // monitor, set to the left of the employee
  const mx = x - 34
  px(ctx, x - 5, top - 8, 6, 8, "#22304a")
  px(ctx, x - 16, top - 3, 24, 3, "#1c2940")
  roundRect(ctx, mx, top - 30, 34, 23, 2, "#2c3c58", "#1b283d", 1)
  px(ctx, mx + 2, top - 28, 30, 18, "#334663")
  px(ctx, mx + 2, top - 28, 30, 1, "rgba(255, 255, 255, 0.10)")
  ctx.save()
  ctx.font = `800 9px ${font}`
  ctx.fillStyle = alpha(color, 0.85)
  ctx.textAlign = "center"
  ctx.fillText("H", mx + 17, top - 13)
  ctx.restore()
  px(ctx, mx + 4, top - 9, 26, 1, alpha(live ? "#4ade80" : "#3f5573", live ? 0.9 : 0.5))

  // mug + papers
  px(ctx, x + 40, top - 9, 7, 8, "#e8eef5")
  px(ctx, x + 47, top - 7, 2, 4, "#e8eef5")
  px(ctx, x + 39, top - 3, 9, 1, "#c3ceda")
  px(ctx, x + 23, top - 4, 13, 4, "#e6edf4")
  px(ctx, x + 23, top - 4, 13, 1, "#f7fbfe")

  // small plant on the counter
  px(ctx, x - 51, top - 10, 9, 10, "#b0705a")
  px(ctx, x - 53, top - 16, 6, 7, "#3f7d4e")
  px(ctx, x - 47, top - 18, 6, 8, "#4d9460")
  px(ctx, x - 51, top - 16, 3, 4, "#356b44")
}

function drawRack(ctx: CanvasRenderingContext2D, data: OfficeData, time: number, font: string) {
  const { x, feet, w, top } = RACK
  const alert = data.brokerDown
  const accent = alert ? "#fb7185" : "#38bdf8"

  ellipse(ctx, x, feet + 4, 64, 13, "rgba(8, 17, 30, 0.36)")
  const glow = ctx.createLinearGradient(0, feet, 0, feet + 34)
  glow.addColorStop(0, alpha(accent, 0.22))
  glow.addColorStop(1, alpha(accent, 0))
  ctx.fillStyle = glow
  ctx.fillRect(x - 56, feet, 112, 34)

  roundRect(ctx, x - w / 2, top, w, feet - top, 4, "#0b1729", "#24405f", 2)
  px(ctx, x - w / 2 + 3, top + 3, w - 6, 3, "#162b45")
  px(ctx, x - w / 2 + 3, top + 52, w - 6, 1, alpha(accent, 0.3))
  // neon side rails + top edge
  px(ctx, x - w / 2 + 1, top + 6, 2, feet - top - 12, alpha(accent, 0.35))
  px(ctx, x + w / 2 - 3, top + 6, 2, feet - top - 12, alpha(accent, 0.35))
  px(ctx, x - w / 2 + 2, top + 1, w - 4, 2, alpha(accent, 0.55))

  // top emblem
  ctx.save()
  ctx.shadowColor = alpha(accent, 0.7)
  ctx.shadowBlur = 10
  px(ctx, x - 13, top + 8, 26, 8, accent)
  px(ctx, x - 8, top + 5, 14, 5, lighten(accent, 0.2))
  ctx.restore()
  roundRect(ctx, x - 43, top + 20, 86, 26, 2, "#071426", alpha(accent, 0.5), 1)
  ctx.save()
  ctx.direction = "rtl"
  ctx.textAlign = "center"
  ctx.font = `700 10px ${font}`
  ctx.fillStyle = "#e9f7ff"
  ctx.fillText("مغز زیرساخت", x, top + 32)
  ctx.font = `600 6.5px ${font}`
  ctx.fillStyle = alpha(accent, 0.95)
  ctx.fillText(`${faNum(data.activeWorkers)}/${faNum(data.capacity)} WORKERS`, x, top + 42)
  ctx.restore()

  // server units
  for (let row = 0; row < 6; row += 1) {
    const y = top + 58 + row * 22
    px(ctx, x - w / 2 + 7, y, w - 14, 18, "#12233a")
    px(ctx, x - w / 2 + 7, y, w - 14, 1, "#223d5d")
    // vents
    for (let v = 0; v < 8; v += 1) {
      px(ctx, x - w / 2 + 14 + v * 5, y + 4, 3, 1, "rgba(120, 155, 195, 0.22)")
      px(ctx, x - w / 2 + 14 + v * 5, y + 7, 3, 1, "rgba(120, 155, 195, 0.16)")
    }
    // LEDs
    const blink = Math.sin(time * 4 + row * 1.7) > 0
    px(ctx, x + w / 2 - 16, y + 5, 3, 2, blink ? "#4ade80" : "#1d5a3b")
    px(ctx, x + w / 2 - 11, y + 5, 3, 2, Math.sin(time * 3 + row) > 0.3 ? accent : "#173a5c")
    px(ctx, x + w / 2 - 6, y + 5, 2, 2, Math.sin(time * 5 + row * 2) > -0.3 ? "#fbbf24" : "#5b4413")
  }

  // vent grille at the base
  for (let v = 0; v < 10; v += 1) {
    px(ctx, x - w / 2 + 9 + v * 7, feet - 12, 4, 1, "rgba(120, 155, 195, 0.18)")
  }
}

function drawCables(ctx: CanvasRenderingContext2D, data: OfficeData, time: number) {
  const feederX = 1046
  const rows = new Map<number, { desk: DeskNode; spot: DeskSpot }[]>()
  for (const desk of data.desks) {
    const spot = DESK_SPOTS[desk.index]
    if (!spot) continue
    const busY = spot.feet + 10
    const list = rows.get(busY) ?? []
    list.push({ desk, spot })
    rows.set(busY, list)
  }
  const busYs = [...rows.keys()].sort((a, b) => a - b)
  if (busYs.length === 0) return

  const poly = (points: [number, number][], color: string, width: number) => {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    points.forEach(([x, y], index) => {
      if (index === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.stroke()
  }

  // a recessed dark cable duct with a thin glowing core, readable on the light floor
  const channel = (points: [number, number][], core: string) => {
    poly(points, "rgba(8, 21, 36, 0.45)", 9)
    poly(points, "#1b496e", 5)
    poly(points, "#0a2138", 3.2)
    poly(points, "rgba(125, 233, 255, 0.28)", 3)
    poly(points, core, 2)
  }

  const glow = (x: number, y: number, radius: number, strength: number) => {
    const halo = ctx.createRadialGradient(x, y, 0, x, y, radius)
    halo.addColorStop(0, `rgba(125, 233, 255, ${strength})`)
    halo.addColorStop(1, "rgba(56, 189, 248, 0)")
    ctx.fillStyle = halo
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }

  ctx.save()
  ctx.lineJoin = "round"
  ctx.lineCap = "round"

  const secondBus = busYs[Math.min(1, busYs.length - 1)]
  const lastBus = busYs[busYs.length - 1]

  // trunk out of the rack, up the right aisle and down the spine between rows
  channel(
    [
      [RACK.x - 20, RACK.feet - 2],
      [feederX, RACK.feet - 2],
      [feederX, busYs[0]],
    ],
    "rgba(159, 240, 255, 0.9)",
  )
  for (const offset of [-3, 3]) {
    poly(
      [
        [RACK.x - 20, RACK.feet - 2 + offset],
        [feederX, RACK.feet - 2 + offset],
      ],
      "rgba(125, 233, 255, 0.35)",
      1,
    )
  }
  if (lastBus > secondBus) {
    channel(
      [
        [feederX, busYs[0]],
        [feederX, secondBus],
      ],
      "rgba(159, 240, 255, 0.75)",
    )
  }

  busYs.forEach((busY, rowIndex) => {
    const entries = rows.get(busY) ?? []
    if (entries.length === 0) return
    const minX = Math.min(...entries.map((entry) => entry.spot.x)) - 54
    const maxX = Math.max(...entries.map((entry) => entry.spot.x))

    if (busY >= 700) {
      // the bottom row routes around the waiting lounge instead of crossing it
      const cornerX = maxX + 28
      channel(
        [
          [feederX, secondBus],
          [feederX, busY - 56],
          [cornerX, busY - 56],
          [cornerX, busY],
          [minX, busY],
        ],
        "rgba(159, 240, 255, 0.85)",
      )
    } else {
      channel(
        [
          [feederX, busY],
          [minX, busY],
        ],
        "rgba(159, 240, 255, 0.85)",
      )
    }

    // cable clips and the per-counter drop stub
    for (let x = minX + 22; x < feederX; x += 56) {
      px(ctx, x, busY - 1, 3, 2, "rgba(7, 19, 33, 0.6)")
    }
    for (const entry of entries) {
      const x = entry.spot.x
      const stubColor = alpha(entry.desk.def.color, 0.9)
      poly(
        [
          [x, busY],
          [x, entry.spot.feet + 1],
        ],
        "rgba(8, 21, 36, 0.45)",
        5,
      )
      poly(
        [
          [x, busY],
          [x, entry.spot.feet + 1],
        ],
        stubColor,
        1.6,
      )
      px(ctx, x - 3, busY - 3, 6, 6, "#0a1e33")
      px(ctx, x - 1, busY - 1, 2, 2, stubColor)
    }

    // moving packets along this row's bus
    for (let i = 0; i < 2; i += 1) {
      const progress = (time * 0.07 + rowIndex * 0.27 + i * 0.5) % 1
      const dotX = lerp(feederX, minX, progress)
      glow(dotX, busY, 10, 0.45)
      px(ctx, dotX - 2, busY - 2, 4, 4, "#f2feff")
    }

    roundRect(ctx, feederX - 4, busY - 4, 8, 8, 1, "#0a1e33", "rgba(159, 240, 255, 0.55)", 1)
    px(ctx, feederX - 1.5, busY - 1.5, 3, 3, "rgba(159, 240, 255, 0.95)")
  })

  // packets climbing the spine
  for (let i = 0; i < 2; i += 1) {
    const progress = (time * 0.09 + i * 0.5) % 1
    const y = lerp(busYs[0], secondBus, progress)
    glow(feederX, y, 9, 0.4)
    px(ctx, feederX - 1.5, y - 2, 3, 5, "#eafcff")
  }

  ctx.restore()
}

function drawScreen(ctx: CanvasRenderingContext2D, data: OfficeData, time: number, font: string) {
  const x = 1000
  const y = 58
  const w = 236
  const h = 236

  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()

  const bgGrad = ctx.createLinearGradient(0, y, 0, y + h)
  bgGrad.addColorStop(0, "#081a30")
  bgGrad.addColorStop(1, "#061225")
  ctx.fillStyle = bgGrad
  ctx.fillRect(x, y, w, h)

  // header
  const dot = Math.sin(time * 2.5) > -0.2
  ellipse(ctx, x + 16, y + 18, 4, 4, dot ? "#4ade80" : "#1c6b45")
  ctx.save()
  ctx.direction = "rtl"
  ctx.textAlign = "right"
  ctx.font = `700 12px ${font}`
  ctx.fillStyle = "#e8f6ff"
  ctx.fillText("کاربران آنلاین", x + w - 12, y + 23)
  ctx.restore()
  ctx.save()
  ctx.font = `700 8px ${font}`
  ctx.fillStyle = "#38bdf8"
  ctx.textAlign = "left"
  ctx.fillText(`${faNum(data.onlineCount)} ONLINE`, x + 26, y + 22)
  ctx.restore()
  px(ctx, x + 10, y + 34, w - 20, 1, "rgba(125, 211, 252, 0.22)")

  // users
  const rows: { user: MonitoringUser; desk: DeskNode }[] = []
  for (const desk of data.desks) {
    for (const client of desk.clients) rows.push({ user: client.user, desk })
  }
  const visible = rows.slice(0, 5)

  if (visible.length === 0) {
    ctx.save()
    ctx.direction = "rtl"
    ctx.textAlign = "center"
    ctx.font = `500 9px ${font}`
    ctx.fillStyle = "rgba(190, 220, 245, 0.55)"
    ctx.fillText("در انتظار ورود کاربران…", x + w / 2, y + 92)
    ctx.restore()
  }

  visible.forEach((row, index) => {
    const rowY = y + 44 + index * 35
    ellipse(ctx, x + 16, rowY + 12, 8, 8, alpha(row.desk.def.color, 0.28))
    ellipse(ctx, x + 16, rowY + 12, 5, 5, row.desk.def.color)
    ctx.save()
    ctx.direction = "rtl"
    ctx.textAlign = "right"
    ctx.font = `600 9.5px ${font}`
    ctx.fillStyle = "#eef8ff"
    const name = row.user.display_name?.trim() || row.user.username
    ctx.fillText(name, x + w - 12, rowY + 10, 128)
    ctx.font = `500 7px ${font}`
    ctx.fillStyle = "rgba(145, 185, 220, 0.9)"
    ctx.fillText(row.desk.def.label, x + w - 12, rowY + 21)
    ctx.restore()
    const online = row.user.is_online
    ellipse(ctx, x + 14, rowY + 25, 2, 2, online ? "#4ade80" : "#64748b")
    ctx.save()
    ctx.font = `500 6.5px ${font}`
    ctx.fillStyle = online ? "#86efac" : "#94a3b8"
    ctx.textAlign = "left"
    ctx.fillText(online ? "در حال خدمت" : "آفلاین", x + 20, rowY + 27)
    ctx.restore()
    if (index < visible.length - 1) {
      px(ctx, x + 10, rowY + 31, w - 20, 1, "rgba(125, 211, 252, 0.07)")
    }
  })

  if (rows.length > visible.length) {
    ctx.save()
    ctx.direction = "rtl"
    ctx.textAlign = "center"
    ctx.font = `600 7.5px ${font}`
    ctx.fillStyle = "rgba(125, 211, 252, 0.75)"
    ctx.fillText(`+ ${faNum(rows.length - visible.length)} کاربر دیگر در سالن`, x + w / 2, y + h - 12)
    ctx.restore()
  }

  // scanlines
  for (let line = 0; line < h; line += 4) {
    px(ctx, x, y + line, w, 1, "rgba(3, 10, 20, 0.18)")
  }
  ctx.restore()

  // frame highlight
  px(ctx, x, y, w, 1, "rgba(125, 211, 252, 0.35)")
}

/* ------------------------------------------------------------------ */
/* scene                                                               */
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
  mode: "walk" | "stand" | "leave"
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

function nameOf(user: MonitoringUser): string {
  return user.display_name?.trim() || user.username || String(user.id)
}

function followPath(
  entity: { x: number; y: number; path: { x: number; y: number }[] },
  step: number,
  onDirection: (from: { x: number; y: number }, to: { x: number; y: number }) => void,
): boolean {
  let remaining = step
  while (entity.path.length > 0 && remaining > 0) {
    const target = entity.path[0]
    const dx = target.x - entity.x
    const dy = target.y - entity.y
    const distance = Math.hypot(dx, dy)
    if (distance <= remaining) {
      entity.x = target.x
      entity.y = target.y
      entity.path.shift()
      remaining -= distance
    } else {
      entity.x += (dx / distance) * remaining
      entity.y += (dy / distance) * remaining
      if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) onDirection(entity, target)
      remaining = 0
    }
  }
  return entity.path.length === 0
}

export function buildOfficeScene(host: HTMLElement, onHover: (payload: HoverPayload | null) => void): OfficeSceneApi {
  const canvas = document.createElement("canvas")
  canvas.width = ART_W
  canvas.height = ART_H
  canvas.style.position = "absolute"
  canvas.style.inset = "0"
  canvas.style.width = "100%"
  canvas.style.height = "100%"
  host.appendChild(canvas)

  const context2d = canvas.getContext("2d")
  if (!context2d) throw new Error("2d canvas unavailable")
  const ctx: CanvasRenderingContext2D = context2d

  const font = getComputedStyle(host).fontFamily || "Vazirmatn, sans-serif"

  const reduced =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches

  const background = document.createElement("canvas")
  background.width = ART_W
  background.height = ART_H
  const bg = background.getContext("2d")
  if (!bg) throw new Error("2d canvas unavailable")
  paintRoom(bg, font)

  let view: OfficeData | null = null
  let running = true
  let raf = 0
  let clock = 0
  let lastFrame = 0
  let hoverKey: string | null = null
  let hoverAt = 0
  let mouse: { x: number; y: number } | null = null
  let currentHits: (Rect & { key: string })[] = []

  const visitors = new Map<number, Visitor>()

  const runners: Runner[] = [
    {
      id: 0,
      gender: "male",
      look: makeLook("runner-0", "male", "employee", "#38bdf8"),
      path: [
        { x: 260, y: 528 },
        { x: 1000, y: 528 },
        { x: 1000, y: 676 },
        { x: 260, y: 676 },
      ],
      target: 1,
      x: 260,
      y: 528,
      phase: 0,
      face: "right",
    },
    {
      id: 1,
      gender: "female",
      look: makeLook("runner-1", "female", "employee", "#f472b6"),
      path: [
        { x: 1040, y: 676 },
        { x: 300, y: 676 },
        { x: 300, y: 528 },
        { x: 1040, y: 528 },
      ],
      target: 1,
      x: 1040,
      y: 676,
      phase: 2.4,
      face: "left",
    },
  ]

  function wantedSlots(data: OfficeData) {
    const wanted = new Map<number, { deskIndex: number; slot: number; desk: DeskNode; user: MonitoringUser }>()
    for (const desk of data.desks) {
      desk.clients.forEach((client, slot) => {
        wanted.set(client.user.id, { deskIndex: desk.index, slot, desk, user: client.user })
      })
    }
    return wanted
  }

  function sendToStand(visitor: Visitor) {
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
        visitor.alpha = 1
        continue
      }
      if (visitor.leaving) {
        visitor.leaving = false
        visitor.alpha = 1
      }
      if (visitor.deskIndex !== next.deskIndex || visitor.slot !== next.slot) {
        visitor.deskIndex = next.deskIndex
        visitor.slot = next.slot
        sendToStand(visitor)
      }
    }

    for (const [id, next] of wanted) {
      if (visitors.has(id)) continue
      const gender = genderForName(nameOf(next.user))
      const look = makeLook(`user-${id}-${nameOf(next.user)}`, gender, "visitor", next.desk.def.color)
      const stand = deskStand(next.deskIndex, next.slot)
      const spin = Math.abs(Math.sin(id * 12.9898) * 43758.5453) % 1
      const spin2 = Math.abs(Math.sin(id * 78.233) * 12345.6789) % 1
      const spawnX = SPAWN.x + (spin2 - 0.5) * 42
      const spawnY = SPAWN.y + (spin - 0.5) * 16
      const visitor: Visitor = {
        id,
        user: next.user,
        gender,
        look,
        deskIndex: next.deskIndex,
        slot: next.slot,
        x: spawnX,
        y: spawnY,
        path: [],
        mode: "walk",
        face: "front",
        phase: id * 0.9,
        alpha: reduced ? 1 : 0,
        leaving: false,
        speed: 62 + spin * 30,
        delay: reduced ? 0 : spin2 * 3.6,
      }
      if (reduced) {
        visitor.x = stand.x
        visitor.y = stand.y
        visitor.mode = "stand"
        visitor.face = "back"
      } else {
        visitor.path = findPath({ x: spawnX, y: spawnY }, stand)
      }
      visitors.set(id, visitor)
    }
  }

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

  function frame(now: number) {
    if (!running) return
    const dt = lastFrame === 0 ? 0.016 : Math.min(0.05, (now - lastFrame) / 1000)
    lastFrame = now
    if (!reduced) clock += dt

    ctx.clearRect(0, 0, ART_W, ART_H)
    ctx.drawImage(background, 0, 0)

    if (view) {
      drawScreen(ctx, view, reduced ? 0 : clock, font)
      drawCables(ctx, view, reduced ? 0 : clock)

      if (!reduced) {
        stepVisitors(dt)
        stepRunners(dt)
      }

      const hits: (Rect & { key: string })[] = []
      const layers: { y: number; draw: () => void }[] = []

      for (const desk of view.desks) {
        const spot = DESK_SPOTS[desk.index]
        if (!spot) continue
        layers.push({ y: spot.feet, draw: () => drawCounter(ctx, desk, spot, clock, font) })
        hits.push({
          key: `desk:${desk.def.key}`,
          x: spot.x - COUNTER_HALF - 4,
          y: spot.feet - 96,
          w: (COUNTER_HALF + 4) * 2,
          h: 100,
        })
      }

      for (const visitor of visitors.values()) {
        if (visitor.mode === "stand") {
          const stand = deskStand(visitor.deskIndex, visitor.slot)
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
              gender: visitor.gender,
              kind: "visitor",
              look: visitor.look,
              direction: visitor.face,
              phase: visitor.phase,
              walking: visitor.mode !== "stand",
              alpha: visitor.alpha,
            }),
        })
        hits.push({
          key: `client:${visitor.id}`,
          x: visitor.x - 16,
          y: visitor.y - 60,
          w: 32,
          h: 64,
        })
      }

      for (const runner of runners) {
        layers.push({
          y: runner.y + 1,
          draw: () =>
            drawPerson(ctx, {
              x: runner.x,
              feet: runner.y,
              gender: runner.gender,
              kind: "employee",
              look: runner.look,
              direction: runner.face,
              phase: runner.phase,
              walking: true,
            }),
        })
        hits.push({ key: `ambient:${runner.id}`, x: runner.x - 16, y: runner.y - 60, w: 32, h: 64 })
      }

      layers.push({ y: RACK.feet, draw: () => drawRack(ctx, view as OfficeData, clock, font) })
      hits.push({
        key: "rack",
        x: RACK.x - RACK.w / 2 - 4,
        y: RACK.top - 4,
        w: RACK.w + 8,
        h: RACK.feet - RACK.top + 8,
      })

      layers.sort((a, b) => a.y - b.y)
      for (const layer of layers) layer.draw()

      // gentle floor vignette: focuses the eye on the hall and separates it from the wall
      const vignette = ctx.createRadialGradient(630, 600, 240, 630, 600, 720)
      vignette.addColorStop(0, "rgba(6, 15, 28, 0)")
      vignette.addColorStop(0.72, "rgba(6, 15, 28, 0.05)")
      vignette.addColorStop(1, "rgba(6, 15, 28, 0.2)")
      ctx.fillStyle = vignette
      ctx.fillRect(0, WALL_BOTTOM, ART_W, ART_H - WALL_BOTTOM)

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
        visitor.phase += dt * 0.7
        visitor.alpha = Math.min(1, visitor.alpha + dt * 2)
        continue
      }
      if (visitor.alpha < 1) visitor.alpha = Math.min(1, visitor.alpha + dt * 2)
      const arrived = followPath(visitor, (visitor.leaving ? 56 : visitor.speed) * dt, (from, to) => {
        const dx = to.x - from.x
        const dy = to.y - from.y
        if (Math.abs(dx) > Math.abs(dy) * 1.1) visitor.face = dx > 0 ? "right" : "left"
        else visitor.face = dy > 0 ? "front" : "back"
      })
      visitor.phase += dt * (arrived ? 0.5 : 5)
      if (!arrived) continue
      if (visitor.leaving) {
        visitor.alpha -= dt * 1.8
        if (visitor.alpha <= 0) visitors.delete(visitor.id)
      } else {
        visitor.mode = "stand"
        visitor.face = "back"
      }
    }

    // keep walking visitors from merging into one another
    const walkers = [...visitors.values()].filter(
      (item) => item.mode === "walk" && item.delay <= 0 && item.alpha > 0.2,
    )
    for (let i = 0; i < walkers.length; i += 1) {
      for (let j = i + 1; j < walkers.length; j += 1) {
        const a = walkers[i]
        const b = walkers[j]
        const dx = b.x - a.x
        const dy = b.y - a.y
        if (Math.abs(dy) > 9 || Math.abs(dx) > 13) continue
        const dir = dx === 0 ? (i < j ? 1 : -1) : Math.sign(dx)
        const nudge = Math.min(2.4, (13 - Math.abs(dx)) * 0.35)
        a.x = Math.max(112, Math.min(1208, a.x - dir * nudge))
        b.x = Math.max(112, Math.min(1208, b.x + dir * nudge))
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
      const step = 26 * dt
      runner.x += (dx / distance) * Math.min(step, distance)
      runner.y += (dy / distance) * Math.min(step, distance)
      if (Math.abs(dx) > Math.abs(dy)) runner.face = dx > 0 ? "right" : "left"
      else runner.face = dy > 0 ? "front" : "back"
      runner.phase += dt * 5
    }
  }

  function drawHover(context: CanvasRenderingContext2D, key: string) {
    if (key.startsWith("client:")) {
      const id = Number(key.slice(7))
      const visitor = visitors.get(id)
      if (!visitor) return
      context.save()
      context.strokeStyle = "rgba(255, 255, 255, 0.85)"
      context.lineWidth = 1
      context.strokeRect(Math.round(visitor.x - 14) + 0.5, Math.round(visitor.y - 56) + 0.5, 28, 58)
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
      context.strokeStyle = "rgba(125, 211, 252, 0.9)"
      context.setLineDash([4, 3])
      context.strokeRect(
        Math.round(spot.x - COUNTER_HALF - 4) + 0.5,
        Math.round(spot.feet - 94) + 0.5,
        (COUNTER_HALF + 4) * 2,
        96,
      )
      context.restore()
      return
    }
    if (key === "rack") {
      context.save()
      context.strokeStyle = "rgba(103, 232, 249, 0.9)"
      context.setLineDash([4, 3])
      context.strokeRect(RACK.x - RACK.w / 2 - 3.5, RACK.top - 3.5, RACK.w + 7, RACK.feet - RACK.top + 7)
      context.restore()
    }
  }

  function update(data: OfficeData) {
    view = data
    syncVisitors(data)
    // repaint right away so the hall is never shown stale or empty
    cancelAnimationFrame(raf)
    frame(performance.now())
  }

  // paint one frame immediately so the hall is visible before the rAF loop starts
  frame(0)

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
    },
  }
}
