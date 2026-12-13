"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import * as THREE from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js"
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js"
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js"
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js"
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js"
import { Loader2, RotateCcw, Eye, EyeOff } from "lucide-react"
import {
  PRODUCTS,
  countWorkers,
  faNum,
  productForIssueProduct,
  productForSection,
  productForTask,
  pulsesPerMinute,
  sectionLabel,
  severityColor,
  type DiagnosticIssue,
  type IssueSeverity,
  type MonitoringUser,
  type ProductDefinition,
  type ProductKey,
  type SystemSnapshot,
  type WorkerMonitorSnapshot,
  type WorkerTask,
} from "@/lib/brain"
import { cn } from "@/lib/utils"

/* ------------------------------------------------------------------ */
/* layout constants                                                    */
/* ------------------------------------------------------------------ */

const DESK_X = [-8.8, -4.4, 0, 4.4, 8.8] as const
const DESK_Z = [-4.3, 1.5] as const
const DESK_PER_ROW = 5
const MAX_CLIENTS = 16
const MAX_CLIENTS_PER_DESK = 3
const CLIENT_SLOT_X = [-0.62, 0, 0.62] as const
const GAPS = [-11.6, -6.6, -2.2, 2.2, 6.6, 10.6] as const
const DOOR = new THREE.Vector3(-13.4, 0, 5.4)
const FRONT_AISLE_Z = 5.1
const BACK_CORRIDOR_Z = -1.1

const RACK_X = 12.4
const RACK_Z = -4.9
const RACK_W = 2.8
const RACK_H = 5.2
const RACK_D = 1.4
const RACK_LEFT = RACK_X - RACK_W / 2
const PORT_Y = [0.95, 1.33, 1.71, 2.09, 2.47, 2.85, 3.23, 3.61, 3.99, 4.37] as const

const GOLD = "#e9b95c"
const CYAN = "#67e8f9"
const FLOOR_NODE_Y = 0.012

const SKIN_TONES = ["#e9c3a0", "#d9a881", "#c78d66", "#f1d0b0", "#b97f58"]
const HAIR_TONES = ["#121a26", "#1f2937", "#382a1f", "#0c1420", "#3a2c20"]
const SHIRT_TONES = ["#5b86b1", "#6d98c2", "#4f7fa6", "#6493bd", "#5782a8", "#7599c0"]
const CLIENT_SHIRTS = ["#33475f", "#3a5069", "#2f4459", "#3d4a5f", "#2f4a55", "#3c4a63"]

/* ------------------------------------------------------------------ */
/* types                                                               */
/* ------------------------------------------------------------------ */

interface HistoryPoint {
  t: number
  online: number
  tasks?: number
}

interface ClientNode {
  user: MonitoringUser
  color: string
  slot: number
}

interface DeskNode {
  def: ProductDefinition
  index: number
  x: number
  z: number
  tasks: WorkerTask[]
  running: number
  clients: ClientNode[]
  hidden: MonitoringUser[]
  issueCount: number
  alert: string | null
}

interface OfficeData {
  desks: DeskNode[]
  onlineCount: number
  system: SystemSnapshot | null
  monitor?: WorkerMonitorSnapshot | null
  activeWorkers: number
  capacity: number
  history: HistoryPoint[]
  brokerDown: boolean
  pulses: number
}

interface TipRow {
  label: string
  value: string
}

interface TipContent {
  title: string
  subtitle?: string
  color: string
  rows: TipRow[]
}

interface TipState extends TipContent {
  x: number
  y: number
}

interface BrainMapProps {
  tasksByProduct: Record<ProductKey, WorkerTask[]>
  online: MonitoringUser[]
  onlineCount: number
  issues: DiagnosticIssue[]
  issuesByProduct: Record<ProductKey, number>
  system: SystemSnapshot | null
  monitor?: WorkerMonitorSnapshot | null
  history?: HistoryPoint[]
  isLoading: boolean
}

/* ------------------------------------------------------------------ */
/* small helpers                                                       */
/* ------------------------------------------------------------------ */

function fa(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return "—"
  return typeof value === "number" ? faNum(value) : value
}

function clientName(user: MonitoringUser): string {
  return user.display_name?.trim() || user.username
}

function colorA(hex: string, alpha: number): string {
  const color = new THREE.Color(hex)
  const r = Math.round(color.r * 255)
  const g = Math.round(color.g * 255)
  const b = Math.round(color.b * 255)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

const FONT_FAMILY = `"Vazirmatn", var(--font-vazir), system-ui, sans-serif`

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
}

function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  return canvas
}

function canvasTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/* ------------------------------------------------------------------ */
/* canvas art                                                          */
/* ------------------------------------------------------------------ */

function drawGlyph(
  ctx: CanvasRenderingContext2D,
  product: ProductKey,
  cx: number,
  cy: number,
  size: number,
  color: string,
): void {
  const s = size / 24
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(s, s)
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = 1.6
  ctx.lineJoin = "round"
  ctx.lineCap = "round"

  switch (product) {
    case "haioflash": {
      ctx.beginPath()
      ctx.moveTo(1, -9)
      ctx.lineTo(-6, 1)
      ctx.lineTo(-1, 1)
      ctx.lineTo(-3, 9)
      ctx.lineTo(6, -2)
      ctx.lineTo(0, -2)
      ctx.closePath()
      ctx.fill()
      break
    }
    case "haiogate": {
      ctx.beginPath()
      ctx.moveTo(0, -9)
      ctx.lineTo(8, -5)
      ctx.lineTo(8, 1)
      ctx.quadraticCurveTo(8, 8, 0, 10)
      ctx.quadraticCurveTo(-8, 8, -8, 1)
      ctx.lineTo(-8, -5)
      ctx.closePath()
      ctx.globalAlpha = 0.18
      ctx.fill()
      ctx.globalAlpha = 1
      ctx.stroke()
      break
    }
    case "paas": {
      ctx.beginPath()
      ctx.moveTo(-8, 3)
      ctx.bezierCurveTo(-13, 3, -13, -3, -7, -3)
      ctx.bezierCurveTo(-6, -8, 2, -9, 4, -4)
      ctx.bezierCurveTo(9, -5, 11, 3, 6, 3)
      ctx.closePath()
      ctx.globalAlpha = 0.18
      ctx.fill()
      ctx.globalAlpha = 1
      ctx.stroke()
      break
    }
    case "billing": {
      ctx.beginPath()
      roundRect(ctx, -10, -7, 20, 14, 2.5)
      ctx.globalAlpha = 0.18
      ctx.fill()
      ctx.globalAlpha = 1
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(-10, -2)
      ctx.lineTo(10, -2)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(5.5, 3, 1.2, 0, Math.PI * 2)
      ctx.fill()
      break
    }
    case "tickets": {
      ctx.beginPath()
      ctx.moveTo(-8, 4)
      ctx.lineTo(-8, -2)
      ctx.arc(0, -2, 8, Math.PI, 0, true)
      ctx.lineTo(8, 4)
      ctx.stroke()
      ctx.beginPath()
      roundRect(ctx, -11, 1, 4.5, 8, 1.5)
      ctx.fill()
      ctx.beginPath()
      roundRect(ctx, 6.5, 1, 4.5, 8, 1.5)
      ctx.fill()
      break
    }
    case "campaigns": {
      ctx.beginPath()
      ctx.moveTo(-8, 1)
      ctx.lineTo(5, -6)
      ctx.lineTo(5, 6)
      ctx.lineTo(-8, -1)
      ctx.closePath()
      ctx.globalAlpha = 0.2
      ctx.fill()
      ctx.globalAlpha = 1
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(-5, 3)
      ctx.lineTo(-4, 8)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(8, 0, 4.4, -Math.PI / 2.4, Math.PI / 2.4)
      ctx.stroke()
      break
    }
    case "devices": {
      ctx.beginPath()
      roundRect(ctx, -5, -9, 10, 18, 2.2)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(0, 5.6, 1.2, 0, Math.PI * 2)
      ctx.fill()
      break
    }
    case "hosting": {
      ctx.beginPath()
      ctx.arc(0, 0, 9, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.ellipse(0, 0, 4, 9, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(-9, 0)
      ctx.lineTo(9, 0)
      ctx.moveTo(-7, -4.2)
      ctx.lineTo(7, -4.2)
      ctx.moveTo(-7, 4.2)
      ctx.lineTo(7, 4.2)
      ctx.stroke()
      break
    }
    case "didban": {
      ctx.beginPath()
      ctx.moveTo(-10, 0)
      ctx.lineTo(-5, -6)
      ctx.lineTo(-2, 1)
      ctx.lineTo(2, -8)
      ctx.lineTo(5, 2)
      ctx.lineTo(8, -3)
      ctx.lineTo(10, 0)
      ctx.stroke()
      break
    }
    default: {
      ctx.beginPath()
      roundRect(ctx, -7, -7, 14, 14, 2.2)
      ctx.stroke()
      ctx.beginPath()
      roundRect(ctx, -2.6, -2.6, 5.2, 5.2, 1)
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(0, -10.5)
      ctx.lineTo(0, -7)
      ctx.moveTo(0, 7)
      ctx.lineTo(0, 10.5)
      ctx.moveTo(-10.5, 0)
      ctx.lineTo(-7, 0)
      ctx.moveTo(7, 0)
      ctx.lineTo(10.5, 0)
      ctx.stroke()
    }
  }

  ctx.restore()
}

function paintScreen(
  canvas: HTMLCanvasElement,
  def: ProductDefinition,
  running: number,
  alert: boolean,
): void {
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  const w = canvas.width
  const h = canvas.height
  ctx.clearRect(0, 0, w, h)

  const bg = ctx.createLinearGradient(0, 0, w, h)
  bg.addColorStop(0, "#081726")
  bg.addColorStop(0.55, "#0a1d31")
  bg.addColorStop(1, "#06111e")
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  ctx.strokeStyle = colorA(def.color, 0.12)
  ctx.lineWidth = 1
  for (let x = 0; x < w; x += 42) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, h)
    ctx.stroke()
  }
  for (let y = 0; y < h; y += 42) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(w, y)
    ctx.stroke()
  }

  drawGlyph(ctx, def.key, w * 0.5, h * 0.4, h * 0.36, def.color)

  ctx.direction = "rtl"
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.font = `600 ${Math.round(h * 0.1)}px ${FONT_FAMILY}`
  ctx.fillStyle = colorA("#dbeafe", 0.9)
  ctx.fillText(def.label, w * 0.5, h * 0.72)

  ctx.font = `500 ${Math.round(h * 0.075)}px ${FONT_FAMILY}`
  ctx.fillStyle = colorA("#7dd3fc", 0.85)
  ctx.fillText(`${fa(running)} اجرای فعال`, w * 0.5, h * 0.84)

  ctx.strokeStyle = alert ? "#fb7185" : colorA(def.color, 0.65)
  ctx.lineWidth = 3
  ctx.strokeRect(1.5, 1.5, w - 3, h - 3)

  if (alert) {
    ctx.fillStyle = colorA("#fb7185", 0.85)
    ctx.beginPath()
    ctx.arc(w - 22, 22, 7, 0, Math.PI * 2)
    ctx.fill()
  }
}

function paintBoard(canvas: HTMLCanvasElement, history: HistoryPoint[]): void {
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  const w = canvas.width
  const h = canvas.height
  ctx.clearRect(0, 0, w, h)

  const bg = ctx.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, "#071523")
  bg.addColorStop(1, "#050d18")
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = colorA(GOLD, 0.5)
  ctx.lineWidth = 3
  ctx.strokeRect(2, 2, w - 4, h - 4)

  ctx.direction = "ltr"
  ctx.textAlign = "left"
  ctx.textBaseline = "middle"
  ctx.font = `600 ${Math.round(h * 0.075)}px ui-monospace, monospace`
  ctx.fillStyle = colorA(GOLD, 0.8)
  ctx.fillText("OPS · LIVE", w * 0.05, h * 0.11)

  ctx.font = `500 ${Math.round(h * 0.055)}px ${FONT_FAMILY}`
  ctx.fillStyle = colorA("#cbd5e1", 0.65)
  ctx.textAlign = "right"
  ctx.fillText("کاربران آنلاین", w * 0.95, h * 0.11)

  ctx.strokeStyle = colorA("#94a3b8", 0.14)
  ctx.lineWidth = 1
  for (let i = 0; i < 4; i += 1) {
    const y = h * 0.26 + i * h * 0.17
    ctx.beginPath()
    ctx.moveTo(w * 0.05, y)
    ctx.lineTo(w * 0.95, y)
    ctx.stroke()
  }

  const values = history.length > 1 ? history.map((point) => point.online) : [0, 0]
  const max = Math.max(4, ...values)
  const top = h * 0.24
  const bottom = h * 0.9
  const left = w * 0.06
  const right = w * 0.94
  ctx.beginPath()
  values.forEach((value, index) => {
    const x = left + (index / Math.max(1, values.length - 1)) * (right - left)
    const y = bottom - (value / max) * (bottom - top)
    if (index === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
  ctx.strokeStyle = CYAN
  ctx.lineWidth = 4
  ctx.lineJoin = "round"
  ctx.stroke()

  ctx.lineTo(right, bottom)
  ctx.lineTo(left, bottom)
  ctx.closePath()
  const fill = ctx.createLinearGradient(0, top, 0, bottom)
  fill.addColorStop(0, colorA(CYAN, 0.28))
  fill.addColorStop(1, colorA(CYAN, 0))
  ctx.fillStyle = fill
  ctx.fill()
}

function paintSkyline(canvas: HTMLCanvasElement, seed: number): void {
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  const w = canvas.width
  const h = canvas.height
  const sky = ctx.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, "#050b16")
  sky.addColorStop(0.55, "#0a1626")
  sky.addColorStop(1, "#0e1d31")
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)

  let state = seed || 1
  const random = (): number => {
    state = (state * 16807) % 2147483647
    return state / 2147483647
  }

  for (let i = 0; i < 130; i += 1) {
    const x = random() * w
    const y = random() * h * 0.6
    ctx.fillStyle = colorA("#dbeafe", 0.15 + random() * 0.45)
    ctx.fillRect(x, y, 1.6, 1.6)
  }

  let x = -10
  while (x < w + 20) {
    const bw = 24 + random() * 52
    const bh = h * (0.22 + random() * 0.62)
    const by = h - bh
    ctx.fillStyle = "#0a1a2b"
    ctx.fillRect(x, by, bw, bh)
    ctx.fillStyle = colorA("#081422", 0.9)
    ctx.fillRect(x + 2, by + 4, bw - 4, bh - 4)

    const cols = Math.max(2, Math.floor(bw / 11))
    const rows = Math.max(3, Math.floor(bh / 14))
    for (let c = 0; c < cols; c += 1) {
      for (let r = 0; r < rows; r += 1) {
        if (random() > 0.55) continue
        const lit = random() > 0.35
        ctx.fillStyle = lit ? colorA("#f7c977", 0.25 + random() * 0.55) : colorA("#7dd3fc", 0.12 + random() * 0.2)
        ctx.fillRect(x + 4 + c * (bw / cols), by + 6 + r * (bh / rows), 3.2, 4.2)
      }
    }
    x += bw + 6 + random() * 10
  }
}

function paintPlaque(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  const w = canvas.width
  const h = canvas.height
  ctx.clearRect(0, 0, w, h)

  const bg = ctx.createLinearGradient(0, 0, w, h)
  bg.addColorStop(0, "#101a2d")
  bg.addColorStop(0.5, "#0a1626")
  bg.addColorStop(1, "#081120")
  ctx.fillStyle = bg
  roundRect(ctx, 4, 4, w - 8, h - 8, 22)
  ctx.fill()
  ctx.strokeStyle = colorA(GOLD, 0.85)
  ctx.lineWidth = 4
  ctx.stroke()

  ctx.direction = "rtl"
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.font = `700 ${Math.round(h * 0.28)}px ${FONT_FAMILY}`
  ctx.shadowColor = colorA(GOLD, 0.7)
  ctx.shadowBlur = 18
  ctx.fillStyle = "#fdf3dd"
  ctx.fillText("مغز سیستم", w * 0.5, h * 0.36)
  ctx.shadowBlur = 0

  ctx.font = `600 ${Math.round(h * 0.1)}px ui-monospace, monospace`
  ctx.fillStyle = colorA(GOLD, 0.75)
  ctx.fillText("H A I O   C O R E", w * 0.5, h * 0.6)

  const leds: Array<[string, string]> = [
    ["DB", "#34d399"],
    ["CACHE", "#38bdf8"],
    ["WRK", "#a78bfa"],
  ]
  leds.forEach(([label, color], index) => {
    const cx = w * 0.3 + index * w * 0.2
    ctx.beginPath()
    ctx.arc(cx - 24, h * 0.8, 4.5, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
    ctx.font = `500 ${Math.round(h * 0.07)}px ui-monospace, monospace`
    ctx.fillStyle = colorA("#cbd5e1", 0.75)
    ctx.textAlign = "left"
    ctx.fillText(label, cx - 14, h * 0.8)
    ctx.textAlign = "center"
  })
}

function paintRoomSign(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  const w = canvas.width
  const h = canvas.height
  ctx.clearRect(0, 0, w, h)
  ctx.direction = "rtl"
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.font = `600 ${Math.round(h * 0.34)}px ${FONT_FAMILY}`
  ctx.fillStyle = colorA("#e2e8f0", 0.85)
  ctx.fillText("اتاق عملیات هایو", w * 0.5, h * 0.36)
  ctx.font = `500 ${Math.round(h * 0.16)}px ui-monospace, monospace`
  ctx.fillStyle = colorA(GOLD, 0.8)
  ctx.fillText("H A I O   O P S   R O O M", w * 0.5, h * 0.74)
}

/* ------------------------------------------------------------------ */
/* three helpers                                                       */
/* ------------------------------------------------------------------ */

interface SolidOptions {
  roughness?: number
  metalness?: number
  emissive?: THREE.ColorRepresentation
  emissiveIntensity?: number
  transparent?: boolean
  opacity?: number
  flatShading?: boolean
}

class SceneKit {
  private geoCache = new Map<string, THREE.BufferGeometry>()
  private matCache = new Map<string, THREE.MeshStandardMaterial>()
  private glow: THREE.Texture | null = null

  geo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
    const cached = this.geoCache.get(key)
    if (cached) return cached
    const geometry = make()
    this.geoCache.set(key, geometry)
    return geometry
  }

  box(w: number, h: number, d: number): THREE.BoxGeometry {
    return this.geo(`b|${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d)) as THREE.BoxGeometry
  }

  sphere(r: number, seg = 20): THREE.SphereGeometry {
    return this.geo(`s|${r}|${seg}`, () => new THREE.SphereGeometry(r, seg, Math.max(10, Math.round(seg * 0.7)))) as THREE.SphereGeometry
  }

  capsule(r: number, len: number): THREE.CapsuleGeometry {
    return this.geo(`c|${r}|${len}`, () => new THREE.CapsuleGeometry(r, len, 6, 14)) as THREE.CapsuleGeometry
  }

  cylinder(rt: number, rb: number, h: number, seg = 18): THREE.CylinderGeometry {
    return this.geo(`cy|${rt}|${rb}|${h}|${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)) as THREE.CylinderGeometry
  }

  plane(w: number, h: number): THREE.PlaneGeometry {
    return this.geo(`p|${w}|${h}`, () => new THREE.PlaneGeometry(w, h)) as THREE.PlaneGeometry
  }

  torus(radius: number, tube: number): THREE.TorusGeometry {
    return this.geo(`t|${radius}|${tube}`, () => new THREE.TorusGeometry(radius, tube, 8, 24)) as THREE.TorusGeometry
  }

  ring(inner: number, outer: number): THREE.RingGeometry {
    return this.geo(`r|${inner}|${outer}`, () => new THREE.RingGeometry(inner, outer, 64)) as THREE.RingGeometry
  }

  solid(color: THREE.ColorRepresentation, options: SolidOptions = {}): THREE.MeshStandardMaterial {
    const key = `m|${String(color)}|${options.roughness ?? 0.72}|${options.metalness ?? 0.08}|${String(options.emissive ?? "none")}|${options.emissiveIntensity ?? 1}|${options.opacity ?? 1}|${options.transparent ? 1 : 0}|${options.flatShading ? 1 : 0}`
    const cached = this.matCache.get(key)
    if (cached) return cached
    const material = new THREE.MeshStandardMaterial({
      color,
      roughness: options.roughness ?? 0.72,
      metalness: options.metalness ?? 0.08,
      emissive: options.emissive ?? 0x000000,
      emissiveIntensity: options.emissiveIntensity ?? 1,
      transparent: options.transparent ?? false,
      opacity: options.opacity ?? 1,
      flatShading: options.flatShading ?? false,
    })
    this.matCache.set(key, material)
    return material
  }

  basic(
    color: THREE.ColorRepresentation,
    options: { opacity?: number; additive?: boolean; map?: THREE.Texture } = {},
  ): THREE.MeshBasicMaterial {
    const params: THREE.MeshBasicMaterialParameters = {
      color,
      transparent: options.opacity !== undefined || options.additive === true || Boolean(options.map),
      opacity: options.opacity ?? 1,
      blending: options.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: !options.additive && options.opacity === undefined,
      side: THREE.DoubleSide,
    }
    if (options.map) params.map = options.map
    return new THREE.MeshBasicMaterial(params)
  }

  textured(
    map: THREE.Texture,
    options: { emissiveIntensity?: number; roughness?: number; metalness?: number } = {},
  ): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({
      map,
      emissive: 0xffffff,
      emissiveMap: map,
      emissiveIntensity: options.emissiveIntensity ?? 0.55,
      roughness: options.roughness ?? 0.6,
      metalness: options.metalness ?? 0.05,
    })
  }

  glowTexture(): THREE.Texture {
    if (this.glow) return this.glow
    const canvas = makeCanvas(128, 128)
    const ctx = canvas.getContext("2d")
    if (ctx) {
      const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
      gradient.addColorStop(0, "rgba(255,255,255,1)")
      gradient.addColorStop(0.25, "rgba(255,255,255,0.55)")
      gradient.addColorStop(0.6, "rgba(255,255,255,0.14)")
      gradient.addColorStop(1, "rgba(255,255,255,0)")
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, 128, 128)
    }
    this.glow = canvasTexture(canvas)
    return this.glow
  }

  glowSprite(color: string, size: number, opacity: number): THREE.Sprite {
    const material = new THREE.SpriteMaterial({
      map: this.glowTexture(),
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const sprite = new THREE.Sprite(material)
    sprite.scale.set(size, size, 1)
    return sprite
  }
}

function place(
  mesh: THREE.Object3D,
  position: [number, number, number],
  rotation?: [number, number, number],
  scale?: [number, number, number],
): THREE.Object3D {
  mesh.position.set(position[0], position[1], position[2])
  if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2])
  if (scale) mesh.scale.set(scale[0], scale[1], scale[2])
  return mesh
}

function edges(
  geometry: THREE.BufferGeometry,
  color: THREE.ColorRepresentation,
  opacity: number,
  threshold = 28,
): THREE.LineSegments {
  const lineGeometry = new THREE.EdgesGeometry(geometry, threshold)
  const material = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
  })
  return new THREE.LineSegments(lineGeometry, material)
}

function meshOf(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  options: { cast?: boolean; receive?: boolean } = {},
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material)
  if (options.cast) mesh.castShadow = true
  if (options.receive) mesh.receiveShadow = true
  return mesh
}

/* ------------------------------------------------------------------ */
/* figures                                                             */
/* ------------------------------------------------------------------ */

interface FigureParts {
  root: THREE.Group
  legs: [THREE.Object3D, THREE.Object3D]
  arms: [THREE.Object3D, THREE.Object3D]
  head: THREE.Object3D
}

function buildStandingFigure(
  kit: SceneKit,
  options: {
    shirt: string
    skin: string
    hair: string
    accent: string
    scale?: number
  },
): FigureParts {
  const root = new THREE.Group()
  const skinMaterial = kit.solid(options.skin, { roughness: 0.82 })
  const shirtMaterial = kit.solid(options.shirt, { roughness: 0.7 })
  const hairMaterial = kit.solid(options.hair, { roughness: 0.88 })
  const pantsMaterial = kit.solid("#1b2739", { roughness: 0.85 })
  const shoeMaterial = kit.solid("#0c1420", { roughness: 0.6, metalness: 0.2 })

  const legGeometry = kit.capsule(0.072, 0.44)
  const legs: [THREE.Object3D, THREE.Object3D] = [new THREE.Group(), new THREE.Group()]
  legs.forEach((leg, index) => {
    leg.position.set(index === 0 ? -0.095 : 0.095, 0.64, 0)
    const limb = meshOf(legGeometry, pantsMaterial, { cast: true })
    leg.add(place(limb, [0, -0.31, 0]))
    const shoe = meshOf(kit.box(0.13, 0.07, 0.26), shoeMaterial, { cast: true })
    leg.add(place(shoe, [0, -0.62, 0.04]))
    root.add(leg)
  })

  const torso = meshOf(kit.capsule(0.165, 0.26), shirtMaterial, { cast: true })
  root.add(place(torso, [0, 0.95, 0]))

  const collar = meshOf(kit.box(0.13, 0.035, 0.03), kit.solid("#e8f1fb", { roughness: 0.5 }))
  root.add(place(collar, [0, 1.12, 0.15]))

  const lanyard = meshOf(kit.box(0.035, 0.26, 0.012), kit.solid(options.accent, { emissive: options.accent, emissiveIntensity: 1.4 }))
  root.add(place(lanyard, [0, 0.98, 0.175]))

  const badge = meshOf(kit.box(0.09, 0.07, 0.016), kit.solid("#dbe7f5", { roughness: 0.55 }))
  root.add(place(badge, [0, 0.85, 0.18]))

  const armGeometry = kit.capsule(0.05, 0.26)
  const arms: [THREE.Object3D, THREE.Object3D] = [new THREE.Group(), new THREE.Group()]
  arms.forEach((arm, index) => {
    arm.position.set(index === 0 ? -0.21 : 0.21, 1.1, 0)
    arm.rotation.z = index === 0 ? 0.16 : -0.16
    const limb = meshOf(armGeometry, shirtMaterial, { cast: true })
    arm.add(place(limb, [0, -0.2, 0]))
    const hand = meshOf(kit.sphere(0.052, 12), skinMaterial)
    arm.add(place(hand, [0, -0.36, 0]))
    root.add(arm)
  })

  const head = new THREE.Group()
  head.position.set(0, 1.34, 0)
  const skull = meshOf(kit.sphere(0.135, 22), skinMaterial, { cast: true })
  head.add(skull)
  const hairCap = meshOf(
    kit.geo(`hair|${options.hair}`, () => new THREE.SphereGeometry(0.142, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56)),
    hairMaterial,
  )
  head.add(place(hairCap, [0, 0.008, -0.006]))
  head.rotation.y = 0
  root.add(head)

  root.scale.setScalar(options.scale ?? 1)
  return { root, legs, arms, head }
}

function buildEmployee(
  kit: SceneKit,
  index: number,
  def: ProductDefinition,
): FigureParts & { typingPhase: number } {
  const skin = SKIN_TONES[index % SKIN_TONES.length]
  const hair = HAIR_TONES[index % HAIR_TONES.length]
  const shirt = SHIRT_TONES[index % SHIRT_TONES.length]
  const parts = buildStandingFigure(kit, {
    shirt,
    skin,
    hair,
    accent: def.color,
    scale: 1.1,
  })

  const root = parts.root
  // pull the figure down onto the chair seat
  root.position.y = -0.14
  parts.legs[0].rotation.x = 1.42
  parts.legs[1].rotation.x = 1.42
  parts.legs[0].position.z = 0.02
  parts.legs[1].position.z = 0.02
  parts.arms.forEach((arm, armIndex) => {
    arm.rotation.x = -1.02
    arm.rotation.z = armIndex === 0 ? 0.2 : -0.2
  })
  parts.head.rotation.x = 0.12

  return { ...parts, typingPhase: (index % 7) * 0.9 }
}

/* ------------------------------------------------------------------ */
/* office scene                                                        */
/* ------------------------------------------------------------------ */

interface OfficeSceneApi {
  update: (data: OfficeData) => void
  resetView: () => void
  dispose: () => void
}

interface HoverPayload {
  key: string
  x: number
  y: number
}

interface Walker {
  key: string
  user: MonitoringUser
  deskKey: ProductKey
  slot: number
  group: THREE.Group
  parts: FigureParts
  route: THREE.Vector3[]
  home: THREE.Vector3
  step: number
  progress: number
  state: "arrive" | "stand" | "leave" | "wait"
  timer: number
  phase: number
  speed: number
  baseYaw: number
}

interface LabelSlot<V> {
  signature: string
  paint: (value: V) => void
}

interface DeskHandle {
  def: ProductDefinition
  group: THREE.Group
  plate: LabelSlot<{ tasks: number; clients: number }>
  screen: LabelSlot<{ running: number; alert: boolean }>
  beacon: THREE.Mesh
  beaconMaterial: THREE.MeshStandardMaterial
  chip: HTMLElement
  chipStat: HTMLElement
  employee: FigureParts & { typingPhase: number }
  busy: boolean
}

function deskRoute(deskX: number, deskZ: number, slot: number): { home: THREE.Vector3; route: THREE.Vector3[] } {
  const home = new THREE.Vector3(deskX + CLIENT_SLOT_X[slot], 0, deskZ + 1.55)
  if (deskZ > 0) {
    return {
      home,
      route: [DOOR.clone(), new THREE.Vector3(-9.6, 0, FRONT_AISLE_Z), new THREE.Vector3(home.x, 0, FRONT_AISLE_Z), home.clone()],
    }
  }
  const gap = GAPS.reduce((best, current) => (Math.abs(current - deskX) < Math.abs(best - deskX) ? current : best), GAPS[0])
  return {
    home,
    route: [
      DOOR.clone(),
      new THREE.Vector3(-9.6, 0, FRONT_AISLE_Z),
      new THREE.Vector3(gap, 0, FRONT_AISLE_Z),
      new THREE.Vector3(gap, 0, BACK_CORRIDOR_Z),
      new THREE.Vector3(home.x, 0, BACK_CORRIDOR_Z),
      home.clone(),
    ],
  }
}

function buildOfficeScene(host: HTMLDivElement, onHover: (payload: HoverPayload | null) => void): OfficeSceneApi {
  const kit = new SceneKit()
  const scene = new THREE.Scene()
  scene.background = new THREE.Color("#04070e")
  scene.fog = new THREE.Fog("#04070e", 55, 110)

  const width = Math.max(1, host.clientWidth)
  const height = Math.max(1, host.clientHeight)
  const aspect = width / height

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200)
  const target = new THREE.Vector3(1.2, 1.95, -0.1)

  const viewHeight = Math.max(19, 27.5 / Math.max(1, aspect))
  const halfH = viewHeight / 2
  const halfW = halfH * aspect
  camera.left = -halfW
  camera.right = halfW
  camera.top = halfH
  camera.bottom = -halfH
  camera.position.set(target.x + 26, target.y + 23, target.z + 31)
  camera.lookAt(target)
  camera.updateProjectionMatrix()

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(width, height)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.22
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.domElement.style.display = "block"
  renderer.domElement.style.width = "100%"
  renderer.domElement.style.height = "100%"
  renderer.domElement.style.cursor = "default"
  host.appendChild(renderer.domElement)

  const labelRenderer = new CSS2DRenderer()
  labelRenderer.setSize(width, height)
  labelRenderer.domElement.style.position = "absolute"
  labelRenderer.domElement.style.inset = "0"
  labelRenderer.domElement.style.pointerEvents = "none"
  labelRenderer.domElement.style.overflow = "hidden"
  host.appendChild(labelRenderer.domElement)

  const composer = new EffectComposer(renderer)
  composer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  composer.setSize(width, height)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0.38, 0.55, 0.68)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.target.copy(target)
  controls.enableDamping = true
  controls.dampingFactor = 0.075
  controls.enablePan = false
  controls.minZoom = 0.75
  controls.maxZoom = 1.8
  controls.minPolarAngle = 0.82
  controls.maxPolarAngle = 1.18
  controls.minAzimuthAngle = -0.42
  controls.maxAzimuthAngle = 0.42
  controls.update()

  const reducedMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches

  /* -------- lights -------- */
  scene.add(new THREE.HemisphereLight(0x2c4261, 0x05070c, 1.1))

  const keyLight = new THREE.DirectionalLight(0xcfe0ff, 1.7)
  keyLight.position.set(9, 18, 13)
  keyLight.castShadow = true
  keyLight.shadow.mapSize.set(2048, 2048)
  keyLight.shadow.camera.left = -20
  keyLight.shadow.camera.right = 20
  keyLight.shadow.camera.top = 18
  keyLight.shadow.camera.bottom = -14
  keyLight.shadow.camera.near = 2
  keyLight.shadow.camera.far = 60
  keyLight.shadow.bias = -0.0006
  scene.add(keyLight)

  const rimLight = new THREE.DirectionalLight(0x5b7bd6, 0.6)
  rimLight.position.set(-14, 10, -10)
  scene.add(rimLight)

  const warm = new THREE.PointLight(0xffc77a, 45, 20, 2)
  warm.position.set(-4, 5.4, 1.2)
  scene.add(warm)

  const coreGlow = new THREE.PointLight(0x38bdf8, 55, 16, 2)
  coreGlow.position.set(RACK_LEFT - 0.6, 3.4, RACK_Z + 0.9)
  scene.add(coreGlow)

  /* -------- floor -------- */
  const floorMaterial = kit.solid("#0a1320", { roughness: 0.62, metalness: 0.4 })
  const floor = meshOf(kit.plane(90, 90), floorMaterial, { receive: true })
  floor.rotation.x = -Math.PI / 2
  floor.position.y = 0
  scene.add(floor)

  const gridGeometry = new THREE.BufferGeometry()
  const gridPoints: number[] = []
  for (let x = -15; x <= 15; x += 1.9) {
    gridPoints.push(x, FLOOR_NODE_Y, -8.3, x, FLOOR_NODE_Y, 9.3)
  }
  for (let z = -8; z <= 9; z += 1.9) {
    gridPoints.push(-15.3, FLOOR_NODE_Y, z, 15.3, FLOOR_NODE_Y, z)
  }
  gridGeometry.setAttribute("position", new THREE.Float32BufferAttribute(gridPoints, 3))
  const grid = new THREE.LineSegments(
    gridGeometry,
    new THREE.LineBasicMaterial({ color: GOLD, transparent: true, opacity: 0.07, depthWrite: false }),
  )
  scene.add(grid)

  // glowing room border
  const borderPoints = [-15.4, -8.4, 15.4, -8.4, 15.4, 9.4, -15.4, 9.4]
  const borderGeometry = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(borderPoints[0], FLOOR_NODE_Y + 0.004, borderPoints[1]),
    new THREE.Vector3(borderPoints[2], FLOOR_NODE_Y + 0.004, borderPoints[3]),
    new THREE.Vector3(borderPoints[4], FLOOR_NODE_Y + 0.004, borderPoints[5]),
    new THREE.Vector3(borderPoints[6], FLOOR_NODE_Y + 0.004, borderPoints[7]),
  ])
  const borderLine = new THREE.LineLoop(
    borderGeometry,
    new THREE.LineBasicMaterial({ color: GOLD, transparent: true, opacity: 0.5 }),
  )
  scene.add(borderLine)

  // aisle glow strips
  ;[-1.2, 5.15].forEach((z) => {
    const strip = meshOf(kit.plane(30, 0.05), kit.basic(GOLD, { opacity: 0.16, additive: true }))
    strip.rotation.x = -Math.PI / 2
    strip.position.set(0, FLOOR_NODE_Y + 0.002, z)
    scene.add(strip)
  })

  /* -------- room shell: glass window walls -------- */
  const roomGroup = new THREE.Group()
  scene.add(roomGroup)

  const skylineBack = canvasTexture((() => {
    const canvas = makeCanvas(1024, 512)
    paintSkyline(canvas, 7)
    return canvas
  })())
  const skylineLeft = canvasTexture((() => {
    const canvas = makeCanvas(1024, 512)
    paintSkyline(canvas, 21)
    return canvas
  })())
  const frameMaterial = kit.solid("#182739", { roughness: 0.45, metalness: 0.55 })

  function buildWindowWall(
    position: [number, number, number],
    rotationY: number,
    length: number,
    paneCount: number,
    texture: THREE.Texture,
  ): void {
    const wall = new THREE.Group()
    wall.position.set(position[0], position[1], position[2])
    wall.rotation.y = rotationY
    const paneWidth = length / paneCount
    for (let i = 0; i < paneCount; i += 1) {
      const pane = meshOf(kit.plane(paneWidth - 0.14, 5.4), kit.textured(texture, { emissiveIntensity: 0.3, roughness: 0.4 }))
      pane.position.set(-length / 2 + paneWidth * (i + 0.5), 3.15, 0)
      wall.add(pane)
    }
    // mullions
    for (let i = 0; i <= paneCount; i += 1) {
      const post = meshOf(kit.box(0.1, 6.2, 0.16), frameMaterial)
      post.position.set(-length / 2 + paneWidth * i, 3.15, 0.02)
      wall.add(post)
      const edge = edges(kit.box(0.1, 6.2, 0.16), GOLD, 0.32)
      edge.position.copy(post.position)
      wall.add(edge)
    }
    const sill = meshOf(kit.box(length, 0.16, 0.24), frameMaterial)
    sill.position.set(0, 0.15, 0)
    wall.add(sill)
    const sillEdge = edges(kit.box(length, 0.16, 0.24), GOLD, 0.26)
    sillEdge.position.copy(sill.position)
    wall.add(sillEdge)
    const header = meshOf(kit.box(length, 0.16, 0.24), frameMaterial)
    header.position.set(0, 6.1, 0)
    wall.add(header)
    const headerEdge = edges(kit.box(length, 0.16, 0.24), GOLD, 0.26)
    headerEdge.position.copy(header.position)
    wall.add(headerEdge)
    roomGroup.add(wall)
  }

  buildWindowWall([0, 0, -8.4], 0, 31, 4, skylineBack)
  buildWindowWall([-15.4, 0, 0.6], Math.PI / 2, 17.4, 3, skylineLeft)

  // dark wall band above the windows
  const topBand = meshOf(kit.box(31, 1.1, 0.3), kit.solid("#060c16", { roughness: 0.9 }))
  topBand.position.set(0, 6.7, -8.45)
  roomGroup.add(topBand)

  // room sign + clock + board
  const signTexture = canvasTexture((() => {
    const canvas = makeCanvas(1024, 256)
    paintRoomSign(canvas)
    return canvas
  })())
  const sign = meshOf(kit.plane(6.2, 1.55), kit.textured(signTexture, { emissiveIntensity: 1.1 }))
  sign.position.set(2.2, 6.55, -8.28)
  roomGroup.add(sign)

  // ops board with history
  const boardCanvas = makeCanvas(768, 384)
  const boardTexture = canvasTexture(boardCanvas)
  paintBoard(boardCanvas, [])
  const board = meshOf(kit.plane(4.6, 2.3), kit.textured(boardTexture, { emissiveIntensity: 0.9 }))
  board.position.set(6.9, 4.05, -8.24)
  roomGroup.add(board)
  const boardFrame = edges(kit.box(4.74, 2.44, 0.06), GOLD, 0.7)
  boardFrame.position.set(6.9, 4.05, -8.26)
  roomGroup.add(boardFrame)

  // wall clock
  const clockFace = meshOf(kit.cylinder(0.46, 0.46, 0.06, 40), kit.solid("#0c1828", { roughness: 0.4, metalness: 0.5 }))
  clockFace.rotation.x = Math.PI / 2
  clockFace.position.set(-0.2, 6.55, -8.26)
  roomGroup.add(clockFace)
  const clockRing = edges(kit.cylinder(0.46, 0.46, 0.06, 40), GOLD, 0.8)
  clockRing.rotation.x = Math.PI / 2
  clockRing.position.copy(clockFace.position)
  roomGroup.add(clockRing)

  const handMaterial = kit.solid(GOLD, { emissive: GOLD, emissiveIntensity: 1.6 })
  const hourHand = meshOf(kit.box(0.055, 0.24, 0.02), handMaterial)
  hourHand.position.set(-0.2, 6.62, -8.2)
  roomGroup.add(hourHand)
  const minuteHand = meshOf(kit.box(0.035, 0.36, 0.02), handMaterial)
  minuteHand.position.set(-0.2, 6.68, -8.19)
  roomGroup.add(minuteHand)

  // pendant lamps
  const lampMaterial = kit.solid("#1a2637", { roughness: 0.5, metalness: 0.5 })
  ;[-8.8, -4.4, 0, 4.4, 8.8].forEach((x, index) => {
    const row = index < 5 ? -2.6 : -2.6
    const rod = meshOf(kit.cylinder(0.02, 0.02, 2.2, 8), lampMaterial)
    rod.position.set(x, 5.65, row)
    roomGroup.add(rod)
    const shade = meshOf(kit.cylinder(0.3, 0.12, 0.24, 20), kit.solid("#0e1a2a", { roughness: 0.5, metalness: 0.6 }))
    shade.position.set(x, 4.62, row)
    roomGroup.add(shade)
    const bulb = kit.glowSprite("#ffd9a0", 1.5, 0.28)
    bulb.position.set(x, 4.46, row)
    roomGroup.add(bulb)
  })

  /* -------- desks -------- */
  const deskHandles: DeskHandle[] = []
  const deskByName = new Map<ProductKey, DeskHandle>()

  function buildDesk(def: ProductDefinition, index: number): DeskHandle {
    const row = Math.floor(index / DESK_PER_ROW)
    const col = index % DESK_PER_ROW
    const x = DESK_X[col]
    const z = DESK_Z[row]

    const group = new THREE.Group()
    group.position.set(x, 0, z)
    scene.add(group)

    const frame = kit.solid("#101b2c", { roughness: 0.55, metalness: 0.3 })

    // floor pad
    const pad = edges(kit.box(3.5, 0.01, 2.15), GOLD, 0.3)
    pad.position.y = 0.015
    group.add(pad)
    const padFill = meshOf(kit.plane(3.5, 2.15), kit.basic(def.color, { opacity: 0.045, additive: true }))
    padFill.rotation.x = -Math.PI / 2
    padFill.position.y = 0.011
    group.add(padFill)

    // desk body
    const top = meshOf(kit.box(2.7, 0.09, 1.25), kit.solid("#1d2f4d", { roughness: 0.5, metalness: 0.3 }), { cast: true, receive: true })
    top.position.y = 0.8
    group.add(top)
    const topEdge = edges(kit.box(2.7, 0.09, 1.25), def.color, 0.75)
    topEdge.position.copy(top.position)
    group.add(topEdge)

    const panel = meshOf(kit.box(2.7, 0.76, 0.08), frame, { cast: true })
    panel.position.set(0, 0.4, 0.6)
    group.add(panel)
    const panelEdge = edges(kit.box(2.7, 0.76, 0.08), GOLD, 0.42)
    panelEdge.position.copy(panel.position)
    group.add(panelEdge)

    ;[-1.29, 1.29].forEach((side) => {
      const leg = meshOf(kit.box(0.09, 0.76, 1.16), frame, { cast: true })
      leg.position.set(side, 0.4, 0)
      group.add(leg)
    })

    // accent strip on the front panel
    const strip = meshOf(kit.box(2.54, 0.035, 0.02), kit.basic(def.color))
    strip.position.set(0, 0.73, 0.645)
    group.add(strip)

    // monitor
    const monitorBase = meshOf(kit.cylinder(0.22, 0.26, 0.035, 22), frame)
    monitorBase.position.set(-0.42, 0.865, -0.28)
    group.add(monitorBase)
    const neck = meshOf(kit.box(0.07, 0.3, 0.07), frame)
    neck.position.set(-0.42, 1.02, -0.3)
    group.add(neck)

    const monitor = meshOf(kit.box(0.98, 0.58, 0.06), kit.solid("#0b1626", { roughness: 0.45, metalness: 0.4 }), { cast: true })
    monitor.position.set(-0.42, 1.33, -0.3)
    group.add(monitor)
    const monitorEdge = edges(kit.box(0.98, 0.58, 0.06), def.color, 0.55)
    monitorEdge.position.copy(monitor.position)
    group.add(monitorEdge)

    const screenCanvas = makeCanvas(512, 312)
    const screenTexture = canvasTexture(screenCanvas)
    const screenMaterial = kit.textured(screenTexture, { emissiveIntensity: 0.75 })
    const screen = meshOf(kit.plane(0.88, 0.48), screenMaterial)
    screen.position.set(-0.42, 1.33, -0.263)
    group.add(screen)

    const screenGlow = kit.glowSprite(def.color, 1.7, 0.17)
    screenGlow.position.set(-0.42, 1.36, -0.16)
    group.add(screenGlow)

    // keyboard + mouse + mug
    const keyboard = meshOf(kit.box(0.66, 0.03, 0.22), kit.solid("#0c1624", { roughness: 0.6, metalness: 0.2 }))
    keyboard.position.set(0.02, 0.865, 0.18)
    group.add(keyboard)
    const mouse = meshOf(kit.sphere(0.06, 12), kit.solid("#0c1624", { roughness: 0.6, metalness: 0.2 }))
    mouse.scale.set(1, 0.55, 1.35)
    mouse.position.set(0.45, 0.87, 0.16)
    group.add(mouse)

    const mug = meshOf(kit.cylinder(0.055, 0.045, 0.11, 14), kit.solid("#dbe7f5", { roughness: 0.4 }))
    mug.position.set(1.06, 0.9, 0.36)
    group.add(mug)

    if (index % 2 === 0) {
      const pot = meshOf(kit.cylinder(0.09, 0.07, 0.14, 12), kit.solid("#16202e", { roughness: 0.7 }))
      pot.position.set(-1.05, 0.9, 0.42)
      group.add(pot)
      const leaves = meshOf(kit.sphere(0.13, 12), kit.solid("#1f7a5c", { roughness: 0.85 }))
      leaves.scale.set(0.9, 1.15, 0.9)
      leaves.position.set(-1.05, 1.03, 0.42)
      group.add(leaves)
    }

    // chair
    const chair = new THREE.Group()
    chair.position.set(0.62, 0, -0.95)
    const seat = meshOf(kit.box(0.62, 0.08, 0.58), kit.solid("#101a29", { roughness: 0.7 }), { cast: true })
    seat.position.y = 0.48
    chair.add(seat)
    const back = meshOf(kit.box(0.62, 0.72, 0.08), kit.solid("#101a29", { roughness: 0.7 }), { cast: true })
    back.position.set(0, 0.88, -0.3)
    back.rotation.x = -0.09
    chair.add(back)
    const backEdge = edges(kit.box(0.62, 0.72, 0.08), GOLD, 0.28)
    backEdge.position.copy(back.position)
    backEdge.rotation.copy(back.rotation)
    chair.add(backEdge)
    const post = meshOf(kit.cylinder(0.045, 0.045, 0.36, 10), frame)
    post.position.y = 0.26
    chair.add(post)
    const base = meshOf(kit.cylinder(0.16, 0.24, 0.05, 18), frame)
    base.position.y = 0.07
    chair.add(base)
    group.add(chair)

    const employee = buildEmployee(kit, index, def)
    employee.root.position.set(0.62, -0.12, -0.95)
    group.add(employee.root)

    // alert beacon on the monitor corner
    const beaconMaterial = kit.solid("#fb7185", { emissive: "#fb7185", emissiveIntensity: 3.2 })
    const beacon = meshOf(kit.sphere(0.065, 14), beaconMaterial)
    beacon.position.set(0.02, 1.66, -0.24)
    beacon.visible = false
    group.add(beacon)
    const beaconGlow = kit.glowSprite("#fb7185", 1.1, 0.55)
    beaconGlow.position.copy(beacon.position)
    group.add(beaconGlow)

    // interaction
    group.userData.key = `desk:${def.key}`

    // html chip label
    const chip = document.createElement("div")
    chip.className = "office-chip"
    const chipTitle = document.createElement("span")
    chipTitle.className = "office-chip-title"
    chipTitle.textContent = def.label
    const chipRole = document.createElement("span")
    chipRole.className = "office-chip-role"
    chipRole.textContent = def.role
    const chipStat = document.createElement("span")
    chipStat.className = "office-chip-stat"
    chip.append(chipTitle, chipRole, chipStat)
    const chipObject = new CSS2DObject(chip)
    chipObject.position.set(0, 1.62, 0.72)
    group.add(chipObject)

    // screen painting
    const paint = (running: number, alert: boolean) => paintScreen(screenCanvas, def, running, alert)
    paint(0, false)
    screenTexture.needsUpdate = true

    const handle: DeskHandle = {
      def,
      group,
      plate: {
        signature: "",
        paint: ({ tasks, clients }) => {
          chipStat.textContent = `${fa(tasks)} وظیفه · ${fa(clients)} آنلاین`
        },
      },
      screen: {
        signature: "",
        paint: ({ running, alert }) => {
          paint(running, alert)
          screenTexture.needsUpdate = true
        },
      },
      beacon: beacon as THREE.Mesh,
      beaconMaterial,
      chip,
      chipStat,
      employee,
      busy: false,
    }

    deskHandles.push(handle)
    deskByName.set(def.key, handle)
    return handle
  }

  PRODUCTS.forEach((def, index) => buildDesk(def, index))

  /* -------- core rack -------- */
  const rackGroup = new THREE.Group()
  rackGroup.position.set(RACK_X, 0, RACK_Z)
  rackGroup.userData.key = "rack"
  scene.add(rackGroup)

  const rackPad = edges(kit.box(RACK_W + 0.7, 0.01, RACK_D + 0.7), GOLD, 0.4)
  rackPad.position.y = 0.014
  rackGroup.add(rackPad)

  const rackBody = meshOf(
    kit.box(RACK_W, RACK_H, RACK_D),
    kit.solid("#0b1524", { roughness: 0.45, metalness: 0.55 }),
    { cast: true, receive: true },
  )
  rackBody.position.y = RACK_H / 2
  rackGroup.add(rackBody)
  const rackEdge = edges(kit.box(RACK_W, RACK_H, RACK_D), GOLD, 0.75)
  rackEdge.position.copy(rackBody.position)
  rackGroup.add(rackEdge)

  // plinth
  const plinth = meshOf(kit.box(RACK_W + 0.16, 0.14, RACK_D + 0.16), kit.solid("#070f1b", { roughness: 0.6, metalness: 0.4 }))
  plinth.position.y = 0.07
  rackGroup.add(plinth)

  // front glass + server units
  const glass = meshOf(kit.box(RACK_W - 0.14, RACK_H - 0.2, 0.04), kit.solid("#071120", { roughness: 0.25, metalness: 0.6, transparent: true, opacity: 0.92 }))
  glass.position.set(0, RACK_H / 2, RACK_D / 2 + 0.01)
  rackGroup.add(glass)

  const unitMaterials: THREE.MeshStandardMaterial[] = []
  const ledSprites: THREE.Sprite[] = []
  for (let i = 0; i < 11; i += 1) {
    const unit = meshOf(
      kit.box(RACK_W - 0.34, 0.26, 0.05),
      kit.solid("#0e1c2e", { roughness: 0.5, metalness: 0.45 }),
    )
    unit.position.set(0, 0.72 + i * 0.36, RACK_D / 2 + 0.04)
    rackGroup.add(unit)
    const unitEdge = edges(kit.box(RACK_W - 0.34, 0.26, 0.05), CYAN, 0.22)
    unitEdge.position.copy(unit.position)
    rackGroup.add(unitEdge)

    // vent slots
    for (let v = 0; v < 4; v += 1) {
      const vent = meshOf(kit.box(RACK_W - 0.9, 0.015, 0.01), kit.basic("#0a1526"))
      vent.position.set(-0.25, 0.72 + i * 0.36, RACK_D / 2 + 0.068)
      vent.position.y += (v - 1.5) * 0.045
      rackGroup.add(vent)
    }

    const ledMaterial = kit.solid(i % 3 === 0 ? "#34d399" : i % 3 === 1 ? "#38bdf8" : "#a78bfa", {
      emissive: i % 3 === 0 ? "#34d399" : i % 3 === 1 ? "#38bdf8" : "#a78bfa",
      emissiveIntensity: 1.5,
    })
    unitMaterials.push(ledMaterial)
    const led = meshOf(kit.box(0.05, 0.05, 0.02), ledMaterial)
    led.position.set(RACK_W / 2 - 0.32, 0.72 + i * 0.36, RACK_D / 2 + 0.075)
    rackGroup.add(led)

    const glow = kit.glowSprite("#38bdf8", 0.55, 0.4)
    glow.position.set(RACK_W / 2 - 0.32, 0.72 + i * 0.36, RACK_D / 2 + 0.09)
    rackGroup.add(glow)
    ledSprites.push(glow)
  }

  // cable ports on the left face
  PORT_Y.forEach((portY, index) => {
    const port = meshOf(kit.box(0.1, 0.1, 0.14), kit.solid("#16283f", { roughness: 0.4, metalness: 0.6 }))
    port.position.set(-RACK_W / 2, portY, 0.22)
    rackGroup.add(port)
    const dot = meshOf(kit.sphere(0.04, 10), kit.solid(PRODUCTS[index].color, { emissive: PRODUCTS[index].color, emissiveIntensity: 2.4 }))
    dot.position.set(-RACK_W / 2 - 0.06, portY, 0.22)
    rackGroup.add(dot)
  })

  // plaque
  const plaqueCanvas = makeCanvas(768, 336)
  paintPlaque(plaqueCanvas)
  const plaqueTexture = canvasTexture(plaqueCanvas)
  const plaque = meshOf(kit.plane(2.5, 1.1), kit.textured(plaqueTexture, { emissiveIntensity: 0.42 }))
  plaque.position.set(0, 4.78, RACK_D / 2 + 0.08)
  rackGroup.add(plaque)
  const plaqueEdge = edges(kit.box(2.6, 1.2, 0.04), GOLD, 0.55)
  plaqueEdge.position.set(0, 4.78, RACK_D / 2 + 0.05)
  rackGroup.add(plaqueEdge)

  const chip = document.createElement("div")
  chip.className = "office-chip office-chip-rack"
  chip.textContent = "مغز سیستم"
  const rackChip = new CSS2DObject(chip)
  rackChip.position.set(0, RACK_H + 1.15, 0)
  rackGroup.add(rackChip)

  /* -------- cables + particles -------- */
  interface Flow {
    mesh: THREE.Mesh
    curve: THREE.CatmullRomCurve3
    offset: number
    speed: number
    alert: boolean
  }
  const flows: Flow[] = []

  PRODUCTS.forEach((def, index) => {
    const row = Math.floor(index / DESK_PER_ROW)
    const col = index % DESK_PER_ROW
    const x = DESK_X[col]
    const z = DESK_Z[row]
    const portY = PORT_Y[index]
    const under = z - 0.78

    const points = [
      new THREE.Vector3(x + 0.52, 1.05, z - 0.36),
      new THREE.Vector3(x + 0.62, 0.55, z - 0.56),
      new THREE.Vector3(x + 0.72, 0.06, under),
      new THREE.Vector3(x + 1.0, 0.05, under),
      new THREE.Vector3(10.1, 0.05, under),
      new THREE.Vector3(10.4, 0.05, under),
      new THREE.Vector3(10.42, 0.05, RACK_Z + 0.22),
      new THREE.Vector3(10.44, portY * 0.5, RACK_Z + 0.22),
      new THREE.Vector3(10.46, portY, RACK_Z + 0.22),
      new THREE.Vector3(RACK_LEFT - 0.02, portY, RACK_Z + 0.22),
    ]
    const curve = new THREE.CatmullRomCurve3(points, false, "catmullrom", 0.15)
    const tube = meshOf(
      new THREE.TubeGeometry(curve, 90, 0.016, 6, false),
      kit.solid("#0a1524", { roughness: 0.6, metalness: 0.3 }),
    )
    scene.add(tube)

    const glowTube = meshOf(
      new THREE.TubeGeometry(curve, 90, 0.024, 6, false),
      kit.solid(def.color, { emissive: def.color, emissiveIntensity: 0.65, transparent: true, opacity: 0.32 }),
    )
    scene.add(glowTube)

    for (let p = 0; p < 2; p += 1) {
      const dot = meshOf(kit.sphere(0.045, 10), kit.solid(p === 0 ? def.color : "#34d399", {
        emissive: p === 0 ? def.color : "#34d399",
        emissiveIntensity: 3,
      }))
      scene.add(dot)
      flows.push({
        mesh: dot as THREE.Mesh,
        curve,
        offset: index * 0.11 + p * 0.55,
        speed: (p === 0 ? 0.055 : 0.042) + index * 0.002,
        alert: p === 1,
      })
    }
  })

  /* -------- floor props: plants, cooler, whiteboard -------- */
  function plant(x: number, z: number, scale = 1): void {
    const group = new THREE.Group()
    group.position.set(x, 0, z)
    group.scale.setScalar(scale)
    const pot = meshOf(kit.cylinder(0.28, 0.2, 0.55, 16), kit.solid("#0e1a29", { roughness: 0.65, metalness: 0.3 }))
    pot.position.y = 0.28
    group.add(pot)
    const soil = meshOf(kit.cylinder(0.25, 0.25, 0.03, 16), kit.solid("#0a1420"))
    soil.position.y = 0.56
    group.add(soil)
    const bushColors = ["#1c6b52", "#22805f", "#175742"]
    for (let i = 0; i < 5; i += 1) {
      const angle = (i / 5) * Math.PI * 2
      const blob = meshOf(kit.sphere(0.33, 12), kit.solid(bushColors[i % bushColors.length], { roughness: 0.88, flatShading: true }))
      blob.scale.set(1, 0.9 + (i % 2) * 0.35, 1)
      blob.position.set(Math.cos(angle) * 0.22, 0.98 + (i % 3) * 0.22, Math.sin(angle) * 0.22)
      group.add(blob)
    }
    const crown = meshOf(kit.sphere(0.3, 12), kit.solid("#256e54", { roughness: 0.9, flatShading: true }))
    crown.position.y = 1.42
    group.add(crown)
    scene.add(group)
  }
  plant(-13.4, -1.4, 1.15)
  plant(10.9, 3.4, 0.95)
  plant(-2.2, 7.6, 0.8)

  const whiteboard = new THREE.Group()
  whiteboard.position.set(-4.6, 0, 7.6)
  whiteboard.rotation.y = -0.22
  const wbFrame = meshOf(kit.box(2.3, 1.5, 0.08), kit.solid("#101b2c", { roughness: 0.5, metalness: 0.3 }))
  wbFrame.position.y = 1.55
  whiteboard.add(wbFrame)
  const wbFrameEdge = edges(kit.box(2.3, 1.5, 0.08), GOLD, 0.45)
  wbFrameEdge.position.copy(wbFrame.position)
  whiteboard.add(wbFrameEdge)
  const wbSurface = meshOf(kit.plane(2.12, 1.32), kit.solid("#0d2233", { roughness: 0.25, metalness: 0.5 }))
  wbSurface.position.set(0, 1.55, 0.05)
  whiteboard.add(wbSurface)
  ;[-0.9, 0.9].forEach((offset) => {
    const leg = meshOf(kit.box(0.06, 0.85, 0.06), kit.solid("#182739", { roughness: 0.5, metalness: 0.5 }))
    leg.position.set(offset, 0.42, 0)
    whiteboard.add(leg)
  })

  // waiting lounge
  const lounge = new THREE.Group()
  lounge.position.set(8.2, 0, 6.4)
  lounge.rotation.y = -0.3
  const sofaBase = meshOf(kit.box(2.3, 0.36, 0.9), kit.solid("#152238", { roughness: 0.7, metalness: 0.15 }), { cast: true })
  sofaBase.position.y = 0.34
  lounge.add(sofaBase)
  const sofaEdge = edges(kit.box(2.3, 0.36, 0.9), GOLD, 0.28)
  sofaEdge.position.copy(sofaBase.position)
  lounge.add(sofaEdge)
  const sofaBack = meshOf(kit.box(2.3, 0.58, 0.16), kit.solid("#1a2a42", { roughness: 0.72 }), { cast: true })
  sofaBack.position.set(0, 0.66, -0.36)
  sofaBack.rotation.x = -0.1
  lounge.add(sofaBack)
  ;[-0.98, 0.98].forEach((side) => {
    const arm = meshOf(kit.box(0.16, 0.42, 0.86), kit.solid("#1a2a42", { roughness: 0.72 }))
    arm.position.set(side, 0.55, 0)
    lounge.add(arm)
  })
  ;[-0.62, 0, 0.62].forEach((x, index) => {
    const cushion = meshOf(kit.box(0.52, 0.12, 0.62), kit.solid(index === 1 ? "#24405a" : "#1f3650", { roughness: 0.8 }))
    cushion.position.set(x, 0.56, 0.06)
    lounge.add(cushion)
  })
  const tableTop = meshOf(kit.cylinder(0.52, 0.52, 0.05, 26), kit.solid("#1b2c44", { roughness: 0.4, metalness: 0.35 }))
  tableTop.position.set(0, 0.42, 1.35)
  lounge.add(tableTop)
  const tableEdge = edges(kit.cylinder(0.52, 0.52, 0.05, 26), GOLD, 0.4)
  tableEdge.position.copy(tableTop.position)
  lounge.add(tableEdge)
  const tableLeg = meshOf(kit.cylinder(0.05, 0.05, 0.42, 12), kit.solid("#16283f", { roughness: 0.5, metalness: 0.5 }))
  tableLeg.position.set(0, 0.21, 1.35)
  lounge.add(tableLeg)
  scene.add(lounge)

  scene.add(whiteboard)

  /* -------- walkers -------- */
  let walkers: Walker[] = []
  let walkersSignature = ""

  function createWalker(client: ClientNode, def: ProductDefinition, deskZ: number, deskX: number, index: number): Walker {
    const shirt = CLIENT_SHIRTS[(client.user.id + client.slot) % CLIENT_SHIRTS.length]
    const skin = SKIN_TONES[(client.user.id + client.slot) % SKIN_TONES.length]
    const hair = HAIR_TONES[(client.user.id + client.slot) % HAIR_TONES.length]
    const parts = buildStandingFigure(kit, {
      shirt,
      skin,
      hair,
      accent: def.color,
      scale: 0.94 + ((client.user.id % 5) * 0.012),
    })
    const { home, route } = deskRoute(deskX, deskZ, client.slot)
    const group = parts.root
    group.userData.key = `client:${client.user.id}`

    const startStanding = index % 2 === 0
    const walker: Walker = {
      key: `${client.user.id}`,
      user: client.user,
      deskKey: def.key,
      slot: client.slot,
      group,
      parts,
      route,
      home,
      step: startStanding ? route.length - 1 : 0,
      progress: 0,
      state: startStanding ? "stand" : "arrive",
      timer: startStanding ? 4 + (index % 7) * 2.2 : 0,
      phase: (index * 1.37) % (Math.PI * 2),
      speed: 0.95 + (index % 4) * 0.12,
      baseYaw: Math.PI,
    }

    if (startStanding) {
      group.position.copy(home)
      group.rotation.y = Math.PI
    } else {
      const progress = ((index * 0.37) % 1) * (route.length - 1)
      walker.step = Math.floor(progress)
      walker.progress = progress - walker.step
      const from = route[walker.step]
      const to = route[Math.min(route.length - 1, walker.step + 1)]
      group.position.lerpVectors(from, to, walker.progress)
      group.rotation.y = Math.atan2(to.x - from.x, to.z - from.z)
    }

    scene.add(group)
    return walker
  }

  function setWalkers(data: OfficeData): void {
    const desired: Array<{ node: ClientNode; desk: DeskNode }> = []
    for (const desk of data.desks) {
      for (const client of desk.clients) desired.push({ node: client, desk })
    }
    const signature = desired.map(({ node, desk }) => `${node.user.id}:${desk.def.key}:${node.slot}`).join("|")
    if (signature === walkersSignature) return
    walkersSignature = signature

    const existing = new Map(walkers.map((walker) => [walker.key, walker]))
    const next: Walker[] = []
    desired.forEach(({ node, desk }, index) => {
      const key = `${node.user.id}`
      const current = existing.get(key)
      if (current && current.deskKey === desk.def.key && current.slot === node.slot) {
        next.push(current)
        existing.delete(key)
        return
      }
      if (current) {
        scene.remove(current.group)
        existing.delete(key)
      }
      next.push(createWalker(node, desk.def, desk.z, desk.x, index))
    })
    existing.forEach((walker) => scene.remove(walker.group))
    walkers = next
    interactive.length = 0
    interactive.push(...deskHandles.map((desk) => desk.group), rackGroup, ...walkers.map((walker) => walker.group))
  }

  function updateWalker(walker: Walker, delta: number, time: number): void {
    const legs = walker.parts.legs
    const arms = walker.parts.arms
    const group = walker.group

    if (walker.state === "arrive" || walker.state === "leave") {
      const forward = walker.state === "arrive"
      const from = walker.route[walker.step]
      const next = walker.route[walker.step + (forward ? 1 : -1)]
      if (!from || !next) {
        walker.state = forward ? "stand" : "wait"
        walker.timer = forward ? 9 + (walker.user.id % 9) : 2 + (walker.user.id % 4)
        return
      }

      const distance = Math.max(0.001, from.distanceTo(next))
      walker.progress = Math.min(1, walker.progress + (walker.speed * delta) / distance)
      group.position.lerpVectors(from, next, walker.progress)
      group.position.y = Math.abs(Math.sin(time * 6.5 + walker.phase)) * 0.03
      group.rotation.y = Math.atan2(next.x - from.x, next.z - from.z)

      const swing = Math.sin(time * 7.6 + walker.phase) * 0.5
      legs[0].rotation.x = swing
      legs[1].rotation.x = -swing
      arms[0].rotation.x = -swing * 0.65
      arms[1].rotation.x = swing * 0.65
      group.rotation.z = Math.sin(time * 7.6 + walker.phase) * 0.012

      if (walker.progress >= 1) {
        walker.step += forward ? 1 : -1
        walker.progress = 0

        if (forward && walker.step >= walker.route.length - 1) {
          walker.state = "stand"
          walker.timer = 10 + (walker.user.id % 8)
          group.position.copy(walker.home)
          group.position.y = 0
          group.rotation.set(0, Math.PI, 0)
          legs.forEach((leg) => { leg.rotation.x = 0 })
          arms.forEach((arm) => { arm.rotation.x = 0 })
        } else if (!forward && walker.step <= 0) {
          walker.state = "wait"
          walker.timer = 3 + (walker.user.id % 5)
          group.position.copy(walker.route[0])
          group.position.y = 0
          group.rotation.set(0, 0, 0)
          legs.forEach((leg) => { leg.rotation.x = 0 })
          arms.forEach((arm) => { arm.rotation.x = 0 })
        }
      }
      return
    }

    if (walker.state === "stand") {
      walker.timer -= delta
      group.rotation.y = Math.PI + Math.sin(time * 0.8 + walker.phase) * 0.08
      group.position.y = Math.abs(Math.sin(time * 1.05 + walker.phase)) * 0.008
      legs.forEach((leg) => { leg.rotation.x *= 0.9 })
      arms.forEach((arm) => { arm.rotation.x *= 0.9 })
      if (walker.timer <= 0) {
        walker.state = "leave"
        walker.step = walker.route.length - 1
        walker.progress = 0
      }
      return
    }

    walker.timer -= delta
    if (walker.timer <= 0) {
      walker.state = "arrive"
      walker.step = 0
      walker.progress = 0
      group.position.copy(walker.route[0])
      group.rotation.set(0, 0, 0)
    }
  }

  /* -------- hover picking -------- */
  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  const interactive: THREE.Object3D[] = [...deskHandles.map((desk) => desk.group), rackGroup]
  let hoverKey: string | null = null
  let hoverPoint = { x: 0, y: 0 }

  function findKey(object: THREE.Object3D | null): string | null {
    let current: THREE.Object3D | null = object
    while (current) {
      if (typeof current.userData.key === "string") return current.userData.key
      current = current.parent
    }
    return null
  }

  function updatePointer(event: PointerEvent): void {
    const rect = renderer.domElement.getBoundingClientRect()
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
    hoverPoint = { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  let pendingMove: { x: number; y: number } | null = null

  function handlePointerMove(event: PointerEvent): void {
    pendingMove = { x: event.clientX, y: event.clientY }
  }

  function handlePointerLeave(): void {
    pendingMove = null
    hoverKey = null
    renderer.domElement.style.cursor = "default"
    onHover(null)
  }

  renderer.domElement.addEventListener("pointermove", handlePointerMove)
  renderer.domElement.addEventListener("pointerleave", handlePointerLeave)

  function pick(): void {
    if (!pendingMove) return
    const event = { clientX: pendingMove.x, clientY: pendingMove.y } as PointerEvent
    updatePointer(event)
    raycaster.setFromCamera(pointer, camera)
    const hits = raycaster.intersectObjects(interactive, true)
    let key: string | null = null
    for (const hit of hits) {
      key = findKey(hit.object)
      if (key) break
    }
    if (key !== hoverKey) {
      hoverKey = key
      renderer.domElement.style.cursor = key ? "pointer" : "default"
      onHover(key ? { key, x: hoverPoint.x, y: hoverPoint.y } : null)
    } else if (key) {
      onHover({ key, x: hoverPoint.x, y: hoverPoint.y })
    }
    pendingMove = null
  }

  /* -------- animate -------- */
  const clock = new THREE.Clock()
  let raf = 0
  let disposed = false

  function frame(): void {
    if (disposed) return
    raf = requestAnimationFrame(frame)
    const delta = Math.min(0.05, clock.getDelta())
    const time = clock.elapsedTime

    controls.update()
    pick()

    clockAnimation(time)

    for (const desk of deskHandles) {
      const phase = desk.employee.typingPhase
      const speed = desk.busy ? 9 : 3.2
      const swing = Math.sin(time * speed + phase) * (desk.busy ? 0.16 : 0.06)
      desk.employee.arms[0].rotation.x = -1.02 + swing
      desk.employee.arms[1].rotation.x = -1.02 - swing
      desk.employee.head.position.y = 0.02 * Math.sin(time * 1.4 + phase)
      desk.employee.head.rotation.x = 0.12 + 0.02 * Math.sin(time * 0.9 + phase)
    }

    for (const walker of walkers) updateWalker(walker, reducedMotion ? 0 : delta, time)

    for (const flow of flows) {
      const t = ((time * flow.speed + flow.offset) % 1 + 1) % 1
      const point = flow.curve.getPointAt(t)
      flow.mesh.position.copy(point)
      const material = flow.mesh.material as THREE.MeshStandardMaterial
      material.emissiveIntensity = 2 + Math.sin(time * 6 + flow.offset * 9) * 0.9
    }

    unitMaterials.forEach((material, index) => {
      material.emissiveIntensity = 1.8 + Math.sin(time * 2.4 + index * 0.7) * 0.9
    })
    ledSprites.forEach((sprite, index) => {
      const material = sprite.material as THREE.SpriteMaterial
      material.opacity = 0.24 + Math.max(0, Math.sin(time * 2.2 + index * 0.9)) * 0.35
    })
    deskHandles.forEach((desk, index) => {
      if (desk.beacon.visible) {
        const pulse = 0.7 + Math.abs(Math.sin(time * 4 + index)) * 0.8
        desk.beacon.scale.setScalar(pulse)
        desk.beaconMaterial.emissiveIntensity = 2 + pulse * 2
      }
    })

    composer.render()
    labelRenderer.render(scene, camera)
  }

  function clockAnimation(time: number): void {
    const date = new Date()
    const minutes = date.getMinutes() + date.getSeconds() / 60
    const hours = (date.getHours() % 12) + minutes / 60
    minuteHand.rotation.z = -(minutes / 60) * Math.PI * 2
    hourHand.rotation.z = -(hours / 12) * Math.PI * 2
    void time
  }

  /* -------- resize -------- */
  function resize(): void {
    const widthNow = Math.max(1, host.clientWidth)
    const heightNow = Math.max(1, host.clientHeight)
    const aspectNow = widthNow / heightNow
    const view = Math.max(19, 27.5 / Math.max(1, aspectNow))
    camera.left = -view * aspectNow / 2
    camera.right = view * aspectNow / 2
    camera.top = view / 2
    camera.bottom = -view / 2
    camera.updateProjectionMatrix()
    renderer.setSize(widthNow, heightNow)
    labelRenderer.setSize(widthNow, heightNow)
    composer.setSize(widthNow, heightNow)
    bloom.setSize(widthNow, heightNow)
  }

  const observer = new ResizeObserver(resize)
  observer.observe(host)

  /* -------- api -------- */
  function update(data: OfficeData): void {
    const byKey = new Map(data.desks.map((desk) => [desk.def.key, desk]))
    for (const desk of deskHandles) {
      const node = byKey.get(desk.def.key)
      if (!node) continue
      const plateSig = `${node.tasks.length}|${node.clients.length}`
      if (desk.plate.signature !== plateSig) {
        desk.plate.signature = plateSig
        desk.plate.paint({ tasks: node.tasks.length, clients: node.clients.length })
      }
      const screenSig = `${node.running}|${node.alert ? "1" : "0"}`
      if (desk.screen.signature !== screenSig) {
        desk.screen.signature = screenSig
        desk.screen.paint({ running: node.running, alert: Boolean(node.alert) })
      }
      desk.busy = node.running > 0
      desk.beacon.visible = Boolean(node.alert)
      desk.beaconMaterial.color.set(node.alert ?? "#fb7185")
      desk.beaconMaterial.emissive.set(node.alert ?? "#fb7185")
      desk.chip.classList.toggle("is-alert", Boolean(node.alert))
      desk.chip.classList.toggle("is-busy", node.running > 0)
    }

    const boardSig = data.history.map((point) => point.online).join(",")
    if (boardCanvasSignature !== boardSig) {
      boardCanvasSignature = boardSig
      paintBoard(boardCanvas, data.history)
      boardTexture.needsUpdate = true
    }

    setWalkers(data)
  }

  let boardCanvasSignature = ""

  function resetView(): void {
    camera.position.set(target.x + 26, target.y + 23, target.z + 31)
    controls.target.copy(target)
    camera.zoom = 1
    camera.updateProjectionMatrix()
    controls.update()
  }

  function dispose(): void {
    disposed = true
    cancelAnimationFrame(raf)
    observer.disconnect()
    renderer.domElement.removeEventListener("pointermove", handlePointerMove)
    renderer.domElement.removeEventListener("pointerleave", handlePointerLeave)
    controls.dispose()
    composer.dispose()
    labelRenderer.domElement.remove()
    renderer.domElement.remove()
    scene.traverse((object) => {
      const mesh = object as THREE.Mesh
      if (mesh.geometry) mesh.geometry.dispose()
      const material = (mesh as THREE.Mesh).material
      if (Array.isArray(material)) material.forEach((entry) => entry.dispose())
      else if (material) material.dispose()
    })
    renderer.dispose()
  }

  resize()
  frame()

  return { update, resetView, dispose }
}

/* ------------------------------------------------------------------ */
/* html overlays                                                       */
/* ------------------------------------------------------------------ */

function Sparkline({ values, color }: { values: number[]; color: string }) {
  const width = 206
  const height = 34
  const series = values.length > 1 ? values : [0, 0]
  const max = Math.max(1, ...series)
  const points = series
    .map((value, index) => {
      const x = (index / (series.length - 1)) * width
      const y = height - (value / max) * (height - 4) - 2
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(" ")

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-[34px] w-full" preserveAspectRatio="none">
      <polyline points={points} fill="none" stroke={color} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />
      <polyline points={`0,${height} ${points} ${width},${height}`} fill={color} opacity={0.1} />
    </svg>
  )
}

function MonitorBar({
  label,
  value,
  percent,
  tone,
  hint,
}: {
  label: string
  value: string
  percent: number
  tone: string
  hint: string
}) {
  return (
    <div className="min-w-0 flex-1">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[10px] text-slate-400">{label}</span>
        <span className="font-mono text-[10px] tabular-nums text-slate-200">{value}</span>
      </div>
      <div className="mt-1 h-[3px] w-full overflow-hidden rounded-full bg-white/[0.07]">
        <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.max(3, Math.min(100, percent))}%`, backgroundColor: tone }} />
      </div>
      <p className="mt-0.5 text-[8.5px] text-slate-600">{hint}</p>
    </div>
  )
}

function buildTip(key: string, data: OfficeData): TipContent | null {
  if (key === "rack") {
    const dbOk = Boolean(data.system?.database?.ok)
    const cacheOk = Boolean(data.system?.cache?.ok)
    return {
      title: "مغز سیستم",
      subtitle: "رک مرکزی · HAIO CORE",
      color: GOLD,
      rows: [
        { label: "دیتابیس", value: dbOk ? "سالم" : "خطا" },
        { label: "کش", value: cacheOk ? "سالم" : "خطا" },
        { label: "ورکرها", value: `${fa(data.activeWorkers)} / ${fa(data.capacity)}` },
        { label: "اجرای در جریان", value: fa(data.monitor?.counts?.running ?? 0) },
        { label: "خطای ۲۴ ساعت", value: fa(data.system?.issues_24h ?? 0) },
        { label: "کابل‌های متصل", value: fa(data.desks.length) },
      ],
    }
  }

  if (key.startsWith("desk:")) {
    const deskKey = key.slice(5) as ProductKey
    const desk = data.desks.find((entry) => entry.def.key === deskKey)
    if (!desk) return null
    const online = desk.clients.length + desk.hidden.length
    return {
      title: `میز ${desk.def.label}`,
      subtitle: desk.def.role,
      color: desk.alert ?? desk.def.color,
      rows: [
        { label: "کارمند", value: `مسئول ${desk.def.label}` },
        { label: "وظایف زمان‌بند", value: fa(desk.tasks.length) },
        { label: "اجرای در جریان", value: fa(desk.running) },
        { label: "ارباب‌رجوع آنلاین", value: fa(online) },
        { label: "خطای ۲۴ ساعت", value: fa(desk.issueCount) },
        ...(desk.tasks.length > 0
          ? [{ label: "وظیفهٔ اول", value: desk.tasks[0].label }]
          : [{ label: "وظیفه", value: "بدون وظیفهٔ زمان‌بند" }]),
        { label: "وضعیت", value: data.brokerDown ? "بروکر قطع است" : desk.alert ? "هشدار دارد" : "در حال کار" },
      ],
    }
  }

  if (key.startsWith("client:")) {
    const id = Number(key.slice(7))
    for (const desk of data.desks) {
      const client = desk.clients.find((entry) => entry.user.id === id)
      if (!client) continue
      const user = client.user
      return {
        title: clientName(user),
        subtitle: user.email,
        color: desk.def.color,
        rows: [
          { label: "محصول", value: desk.def.label },
          { label: "بخش", value: sectionLabel(user.current_section) },
          { label: "نقش", value: user.role || "کاربر" },
          { label: "آخرین بازدید", value: user.last_seen_label },
          { label: "مسیر", value: user.current_path || "/" },
          { label: "وضعیت", value: user.is_online ? "آنلاین" : "آفلاین" },
        ],
      }
    }
  }

  return null
}

/* ------------------------------------------------------------------ */
/* component                                                           */
/* ------------------------------------------------------------------ */

export function BrainMap({
  tasksByProduct,
  online,
  onlineCount,
  issues,
  issuesByProduct,
  system,
  monitor,
  history = [],
  isLoading,
}: BrainMapProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const sceneRef = useRef<OfficeSceneApi | null>(null)
  const [hover, setHover] = useState<HoverPayload | null>(null)
  const [sceneError, setSceneError] = useState<string | null>(null)
  const [showHud, setShowHud] = useState(true)

  const data = useMemo<OfficeData>(() => {
    const runningByProduct = new Map<ProductKey, number>()
    const seenTaskIds = new Set<string>()
    for (const run of monitor?.recent ?? []) {
      if (run.status !== "running") continue
      if (run.task_id) seenTaskIds.add(run.task_id)
      const key = productForIssueProduct(run.product)
      runningByProduct.set(key, (runningByProduct.get(key) ?? 0) + 1)
    }
    for (const task of monitor?.live?.tasks ?? []) {
      if (task.state !== "active") continue
      if (task.task_id && seenTaskIds.has(task.task_id)) continue
      const key = productForTask(task.name)
      runningByProduct.set(key, (runningByProduct.get(key) ?? 0) + 1)
    }

    const severityRank: Record<IssueSeverity, number> = { warning: 1, error: 2, critical: 3 }
    const worstByProduct = new Map<ProductKey, IssueSeverity>()
    for (const issue of issues) {
      const key = productForIssueProduct(issue.product)
      const current = worstByProduct.get(key)
      if (!current || severityRank[issue.severity] > severityRank[current]) {
        worstByProduct.set(key, issue.severity)
      }
    }

    const onlineByProduct = new Map<ProductKey, MonitoringUser[]>()
    for (const user of online.slice(0, MAX_CLIENTS)) {
      const key = productForSection(user.current_section)
      const list = onlineByProduct.get(key) ?? []
      list.push(user)
      onlineByProduct.set(key, list)
    }

    const desks: DeskNode[] = PRODUCTS.map((def, index) => {
      const row = Math.floor(index / DESK_PER_ROW)
      const col = index % DESK_PER_ROW
      const tasks = [...(tasksByProduct[def.key] ?? [])]
      const users = onlineByProduct.get(def.key) ?? []
      const shown = users.slice(0, MAX_CLIENTS_PER_DESK)
      const clients: ClientNode[] = shown.map((user, slot) => ({
        user,
        color: def.color,
        slot,
      }))
      const worst = worstByProduct.get(def.key)
      return {
        def,
        index,
        x: DESK_X[col],
        z: DESK_Z[row],
        tasks,
        running: runningByProduct.get(def.key) ?? 0,
        clients,
        hidden: users.slice(MAX_CLIENTS_PER_DESK),
        issueCount: issuesByProduct[def.key] ?? 0,
        alert: worst ? severityColor(worst) : issuesByProduct[def.key] > 0 ? "#fb7185" : null,
      }
    })

    const activeWorkers = monitor?.live?.workers?.reduce((total, worker) => total + worker.active, 0) ?? 0
    const capacity =
      monitor?.live?.workers?.reduce((total, worker) => total + (worker.concurrency ?? 0), 0) ??
      countWorkers(tasksByProduct)

    return {
      desks,
      onlineCount,
      system,
      monitor,
      activeWorkers,
      capacity,
      history,
      brokerDown: monitor?.live?.ok === false,
      pulses: 0,
    }
  }, [history, issues, issuesByProduct, monitor, online, onlineCount, system, tasksByProduct])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const viewport = host
    let scene: OfficeSceneApi | null = null
    try {
      scene = buildOfficeScene(viewport, (payload) => setHover(payload))
      sceneRef.current = scene
      scene.update(data)
    } catch (error) {
      console.error("office scene failed", error)
      setSceneError("مرورگر شما از صحنهٔ سه‌بعدی پشتیبانی نمی‌کند.")
    }

    return () => {
      sceneRef.current = null
      scene?.dispose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    sceneRef.current?.update(data)
  }, [data])

  const tip = useMemo<TipState | null>(() => {
    if (!hover) return null
    const content = buildTip(hover.key, data)
    if (!content) return null
    return { ...content, x: hover.x, y: hover.y }
  }, [hover, data])

  const coreHealthy = Boolean(system?.database?.ok && system?.cache?.ok)
  const workerPercent = data.capacity > 0 ? (data.activeWorkers / data.capacity) * 100 : 0
  const pulsesValue = pulsesPerMinute(tasksByProduct)
  const liveWorkers = monitor?.live?.workers ?? []

  return (
    <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#04070f] text-white shadow-[0_30px_90px_-60px_rgba(0,0,0,0.95)]">
      <div className="relative">
        <div
          ref={hostRef}
          dir="ltr"
          className="relative aspect-[1400/940] min-h-[440px] w-full overflow-hidden"
          style={{ background: "radial-gradient(circle at 70% 40%, rgba(60,60,140,0.22), transparent 55%), #04070e" }}
          onMouseLeave={() => setHover(null)}
        >
          {sceneError ? (
            <div className="absolute inset-0 z-20 flex items-center justify-center px-6 text-center">
              <p className="max-w-sm text-xs leading-6 text-slate-400">{sceneError}</p>
            </div>
          ) : null}

          {/* system overview */}
          {showHud ? (
          <div className="pointer-events-none absolute left-4 top-4 z-30 hidden w-[232px] rounded-lg border border-white/[0.12] bg-[#070d18]/95 p-3 backdrop-blur-md sm:block" dir="rtl">
            <div className="flex items-center justify-between">
              <p className="text-[11.5px] font-semibold text-slate-100">نمای کلی دفتر</p>
              <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-slate-600">sys</span>
            </div>
            <div className="mt-1 border-b border-white/[0.06] pb-2">
              <Sparkline values={history.map((point) => point.online)} color="#38bdf8" />
            </div>
            <div className="mt-2 space-y-1.5">
              {[
                { label: "ارباب‌رجوع آنلاین", value: fa(onlineCount), tone: "text-emerald-300" },
                { label: "ورکر فعال", value: `${fa(data.activeWorkers)} / ${fa(data.capacity)}`, tone: "text-sky-300" },
                { label: "اجرای در جریان", value: fa(monitor?.counts?.running ?? 0), tone: "text-indigo-300" },
                { label: "خطای ۲۴ ساعت", value: fa(system?.issues_24h ?? 0), tone: "text-rose-300" },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between text-[10.5px]">
                  <span className="text-slate-500">{row.label}</span>
                  <span className={cn("font-mono text-[11px] font-medium tabular-nums", row.tone)}>{row.value}</span>
                </div>
              ))}
            </div>
            <div className="mt-2 border-t border-white/[0.06] pt-2">
              <div className="flex items-center justify-between">
                <p className="text-[9.5px] text-slate-500">بار ورکرها</p>
                <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-slate-600">
                  {monitor?.live?.ok ? "live" : "n/a"}
                </span>
              </div>
              <div className="mt-1.5 space-y-1.5">
                {liveWorkers.slice(0, 3).map((worker) => {
                  const concurrency = worker.concurrency ?? 1
                  const percent = Math.min(100, (worker.active / Math.max(concurrency, 1)) * 100)
                  return (
                    <div key={worker.hostname}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-[8.5px] text-slate-400" dir="ltr">
                          {worker.hostname.split("@").pop()}
                        </span>
                        <span className="shrink-0 font-mono text-[8.5px] tabular-nums text-slate-500">
                          {worker.active}/{concurrency}
                        </span>
                      </div>
                      <div className="mt-1 h-[2px] w-full overflow-hidden rounded-full bg-white/[0.06]">
                        <div className="h-full rounded-full bg-sky-400/70" style={{ width: `${Math.max(3, percent)}%` }} />
                      </div>
                    </div>
                  )
                })}
                {liveWorkers.length === 0 ? (
                  <p className="py-0.5 text-center text-[9px] text-slate-600">ورکری گزارش نشده است.</p>
                ) : null}
              </div>
            </div>
          </div>
          ) : null}

          {/* 3d hint + reset */}
          <div className="absolute right-4 top-4 z-30 flex items-center gap-2" dir="rtl">
            {showHud ? (
            <span className="hidden rounded-md border border-white/10 bg-[#070d18]/85 px-2.5 py-1 text-[9.5px] text-slate-400 backdrop-blur-md md:inline-flex">
              برای چرخش بکشید · اسکرول = زوم
            </span>
            ) : null}
            <button
              type="button"
              onClick={() => sceneRef.current?.resetView()}
              className="pointer-events-auto inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-[#070d18]/85 text-slate-400 backdrop-blur-md transition hover:border-white/25 hover:text-slate-100"
              title="بازگرداندن نما"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowHud((value) => !value)}
              className="pointer-events-auto inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-[#070d18]/85 text-slate-400 backdrop-blur-md transition hover:border-white/25 hover:text-slate-100"
              title={showHud ? "پنهان کردن پنل‌ها" : "نمایش پنل‌ها"}
            >
              {showHud ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            </button>
          </div>

          {/* legend */}
          {showHud ? (
          <div className="pointer-events-none absolute bottom-4 left-4 z-30 hidden flex-col gap-1 rounded-lg border border-white/[0.08] bg-[#050a15]/88 px-2.5 py-1.5 text-[9.5px] text-slate-300 backdrop-blur-md sm:flex" dir="rtl">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1"><span className="h-1 w-1 rounded-full bg-sky-400" /> ارباب‌رجوع آنلاین</span>
              <span className="flex items-center gap-1"><span className="h-1 w-1 rounded-full bg-indigo-400" /> کارمند محصول</span>
              <span className="flex items-center gap-1"><span className="h-1 w-1 rounded-full bg-emerald-400" /> پاسخ مغز سیستم</span>
              <span className="flex items-center gap-1"><span className="h-1 w-1 rounded-full bg-rose-500" /> هشدار</span>
            </div>
            <p className="text-[9px] text-slate-400">مسیر داده: میز کارمند ← کابل ← مغز سیستم ← بازگشت پاسخ</p>
          </div>
          ) : null}

          {/* bottom dock */}
          {showHud ? (
          <div className="pointer-events-none absolute bottom-4 left-1/2 z-30 hidden w-[470px] -translate-x-1/2 items-end gap-4 rounded-lg border border-white/[0.08] bg-[#050a15]/88 px-4 py-2.5 backdrop-blur-md lg:flex" dir="rtl">
            <MonitorBar label="سلامت مغز سیستم" value={coreHealthy ? "۱۰۰٪" : system ? "۶۰٪" : "—"} percent={coreHealthy ? 100 : system ? 60 : 0} tone="#34d399" hint="دیتابیس و کش" />
            <MonitorBar label="ظرفیت ورکر" value={`${fa(data.activeWorkers)}/${fa(data.capacity)}`} percent={workerPercent} tone="#38bdf8" hint="اجرای هم‌زمان" />
            <MonitorBar label="سیگنال / دقیقه" value={fa(pulsesValue)} percent={Math.min(100, pulsesValue / 2)} tone="#818cf8" hint="چرخهٔ زمان‌بند" />
          </div>
          ) : null}

          {tip ? (
            <div
              className="pointer-events-none absolute z-50 w-72 max-w-[calc(100vw-2rem)] rounded-lg border bg-[#060c18]/97 p-3 text-right shadow-2xl backdrop-blur-xl"
              style={{
                left: `clamp(150px, ${tip.x}px, calc(100% - 150px))`,
                top: `${tip.y}px`,
                transform: tip.y < 170 ? "translate(-50%, 10px)" : "translate(-50%, calc(-100% - 14px))",
                borderColor: `${tip.color}44`,
                boxShadow: "0 24px 60px rgba(0,0,0,.7)",
              }}
              dir="rtl"
            >
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: tip.color }} />
                <p className="truncate text-xs font-bold text-slate-100">{tip.title}</p>
              </div>
              {tip.subtitle ? <p className="mt-0.5 truncate text-[10px] text-slate-400">{tip.subtitle}</p> : null}
              <div className="mt-2 space-y-1 border-t border-white/10 pt-2">
                {tip.rows.map((row, index) => (
                  <div key={`${row.label}-${index}`} className="flex items-start justify-between gap-3">
                    <span className="shrink-0 text-[10px] text-slate-500">{row.label}</span>
                    <span className="break-words text-left text-[10px] leading-4 text-slate-200">{row.value}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {isLoading ? (
            <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#04070f]/70 backdrop-blur-sm">
              <div className="flex flex-col items-center gap-2 text-slate-400">
                <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
                <p className="text-xs">در حال اتصال به مغز سیستم…</p>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  )
}
