"use client"

import { useMemo, useRef, useState } from "react"
import { Loader2 } from "lucide-react"
import {
  PRODUCTS,
  PRODUCT_BY_KEY,
  countWorkers,
  productForIssueProduct,
  productForSection,
  productForTask,
  sectionLabel,
  severityColor,
  faNum,
  pulsesPerMinute,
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

const VIEW_W = 1400
const VIEW_H = 940
const FLOOR_Y = 168
const RACK = { left: 1162, right: 1338, top: 178, bottom: 818 }
const RACK_PLATE = { x: 1174, y: 190, w: 152, h: 74 }
const ROW_BASE = [470, 800] as const
const ROW_SCALE = [0.9, 1] as const
const DESK_COLUMNS = [150, 345, 540, 735, 930] as const
const DESK_PER_ROW = 5
const MAX_CLIENTS = 16
const MAX_CLIENTS_PER_DESK = 3
const CLIENT_SLOTS = [-76, -50, -24] as const
const CLIENT_FEET_Y = 30

const SKIN_TONES = ["#e8b892", "#d9a07c", "#c98b64", "#f0c9a6", "#b97a52"]
const HAIR_TONES = ["#0f172a", "#1f2937", "#3b2a1c", "#101827", "#4a2f1d"]
const SHIRT_TONES = ["#26405f", "#2f4a63", "#274257", "#35405a", "#22414a", "#2c3b55"]
const CLIENT_SHIRTS = ["#3b4d66", "#405572", "#334a62", "#4a5568", "#33505c", "#44506b"]

const PORT_Y = [310, 352, 394, 436, 478, 550, 592, 634, 676, 718]

interface Point {
  x: number
  y: number
}

interface OfficeClient {
  user: MonitoringUser
  productKey: ProductKey
  color: string
  x: number
  feetY: number
  delay: number
  shirt: string
  skin: string
  hair: string
}

interface WorkstationNode {
  def: ProductDefinition
  index: number
  row: number
  col: number
  x: number
  baseY: number
  scale: number
  tasks: WorkerTask[]
  clients: OfficeClient[]
  hiddenClients: MonitoringUser[]
  issueCount: number
  alertColor: string | null
  running: number
  portY: number
  cableStart: Point
  cableIn: string
  cableOut: string
}

interface TipRow {
  label: string
  value: string
}

interface TipContent {
  color: string
  title: string
  subtitle?: string
  rows: TipRow[]
}

interface TipState extends TipContent {
  x: number
  y: number
}

interface HistoryPoint {
  t: number
  online: number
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

function clientName(user: MonitoringUser): string {
  return user.display_name?.trim() || user.username || user.email || "کاربر"
}

function fa(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—"
  if (typeof value === "number") return faNum(value)
  return value
}

function cableGeometry(deskX: number, baseY: number, scale: number, index: number, portY: number) {
  const start: Point = { x: deskX + 70 * scale, y: baseY - 70 * scale }
  const dropX = deskX + 96 * scale
  const floorY = baseY + 10 + (index % 5) * 3
  const cornerX = 1072 + index * 6
  const endX = RACK.left - 12
  const cubic = `C ${(cornerX + 34).toFixed(1)} ${floorY.toFixed(1)}, ${(endX - 56).toFixed(1)} ${portY.toFixed(1)}, ${endX.toFixed(1)} ${portY.toFixed(1)}`
  const cableIn = `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} L ${dropX.toFixed(1)} ${start.y.toFixed(1)} L ${dropX.toFixed(1)} ${floorY.toFixed(1)} L ${cornerX.toFixed(1)} ${floorY.toFixed(1)} ${cubic}`
  const cableOut = `M ${endX.toFixed(1)} ${portY.toFixed(1)} C ${(endX - 56).toFixed(1)} ${portY.toFixed(1)}, ${(cornerX + 34).toFixed(1)} ${floorY.toFixed(1)}, ${cornerX.toFixed(1)} ${floorY.toFixed(1)} L ${dropX.toFixed(1)} ${floorY.toFixed(1)} L ${dropX.toFixed(1)} ${start.y.toFixed(1)} L ${start.x.toFixed(1)} ${start.y.toFixed(1)}`
  return { start, cableIn, cableOut }
}

function Particle({
  path,
  dur,
  begin,
  color,
  size = 2.4,
  opacity = 1,
}: {
  path: string
  dur: number
  begin: number
  color: string
  size?: number
  opacity?: number
}) {
  return (
    <circle r={size} fill={color} opacity={opacity} filter="url(#brain-glow)">
      <animateMotion
        dur={`${dur}s`}
        begin={`${begin}s`}
        repeatCount="indefinite"
        path={path}
      />
    </circle>
  )
}

function Sparkline({ values, color }: { values: number[]; color: string }) {
  const width = 228
  const height = 48
  if (values.length < 2) {
    return (
      <div className="flex h-12 items-center justify-center text-[10px] text-slate-600">
        در انتظار داده‌های زنده…
      </div>
    )
  }
  const max = Math.max(...values, 1)
  const min = Math.min(...values, 0)
  const span = max - min || 1
  const points = values.map((value, index) => {
    const x = (index / (values.length - 1)) * width
    const y = height - 4 - ((value - min) / span) * (height - 12)
    return [x, y] as const
  })
  const line = points.map(([x, y], i) => `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`).join(" ")
  const area = `${line} L ${width} ${height} L 0 ${height} Z`
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-12 w-full" preserveAspectRatio="none">
      <defs>
        <linearGradient id={`spark-${color.replace("#", "")}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.35} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#spark-${color.replace("#", "")})`} />
      <path d={line} fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" />
      <circle cx={points[points.length - 1][0]} cy={points[points.length - 1][1]} r={2.4} fill={color} />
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
    <div className="min-w-[118px] flex-1">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[10px] text-slate-500">{label}</span>
        <span className="text-[11px] font-bold tabular-nums text-slate-200">{value}</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${Math.max(3, Math.min(100, percent))}%`, backgroundColor: tone, boxShadow: `0 0 9px ${tone}` }}
        />
      </div>
      <p className="mt-1 text-[9px] text-slate-600">{hint}</p>
    </div>
  )
}

function ProductGlyph({ product, color }: { product: ProductKey; color: string }) {
  const line = {
    stroke: color,
    strokeWidth: 1.5,
    fill: "none",
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  }
  const tint = `${color}26`

  switch (product) {
    case "haioflash":
      return <path d="M 1 -9 L -6 1 L -1 1 L -3 9 L 6 -2 L 0 -2 Z" fill={color} opacity={0.92} />
    case "haiogate":
      return <path d="M 0 -9 L 8 -5 L 8 1 C 8 6 4 9 0 10 C -4 9 -8 6 -8 1 L -8 -5 Z" {...line} fill={tint} />
    case "paas":
      return <path d="M -8 3 C -13 3 -13 -3 -7 -3 C -6 -8 2 -9 4 -4 C 9 -5 11 3 6 3 Z" {...line} fill={tint} />
    case "billing":
      return (
        <g>
          <rect x={-9} y={-6} width={18} height={12} rx={2} {...line} />
          <path d="M -9 -2 L 9 -2" {...line} />
          <circle cx={5} cy={3} r={1.1} fill={color} />
        </g>
      )
    case "tickets":
      return (
        <g>
          <path d="M -8 4 L -8 -2 A 8 8 0 0 1 8 -2 L 8 4" {...line} />
          <rect x={-10} y={1} width={4} height={7} rx={1.5} fill={color} />
          <rect x={6} y={1} width={4} height={7} rx={1.5} fill={color} />
        </g>
      )
    case "campaigns":
      return (
        <g>
          <path d="M -8 1 L 5 -6 L 5 6 L -8 -1 Z" {...line} fill={tint} />
          <path d="M -5 3 L -4 8" {...line} />
          <path d="M 8 -3 A 4 4 0 0 1 8 3" {...line} />
        </g>
      )
    case "devices":
      return (
        <g>
          <rect x={-5} y={-9} width={10} height={18} rx={2} {...line} />
          <circle cx={0} cy={5.5} r={1.1} fill={color} />
        </g>
      )
    case "hosting":
      return (
        <g>
          <circle cx={0} cy={0} r={9} {...line} />
          <ellipse cx={0} cy={0} rx={4} ry={9} {...line} />
          <path d="M -9 0 L 9 0 M -7 -4 L 7 -4 M -7 4 L 7 4" {...line} />
        </g>
      )
    case "didban":
      return <path d="M -10 0 L -5 -6 L -2 1 L 2 -8 L 5 2 L 8 -3 L 10 0" {...line} />
    default:
      return (
        <g>
          <rect x={-7} y={-7} width={14} height={14} rx={2} {...line} />
          <rect x={-2.5} y={-2.5} width={5} height={5} rx={1} fill={color} />
          <path d="M 0 -10 L 0 -7 M 0 7 L 0 10 M -10 0 L -7 0 M 7 0 L 10 0" {...line} />
        </g>
      )
  }
}

function Employee({ index, busy }: { index: number; busy: boolean }) {
  const skin = SKIN_TONES[index % SKIN_TONES.length]
  const hair = HAIR_TONES[index % HAIR_TONES.length]
  const shirt = SHIRT_TONES[index % SHIRT_TONES.length]
  const hairStyle = index % 4
  const glasses = index % 3 === 0

  return (
    <g transform="translate(-30 -52)">
      {/* chair back */}
      <rect x={-22} y={-40} width={44} height={40} rx={9} fill="#0a1728" stroke="#1d3049" strokeWidth={0.9} />
      <rect x={-19} y={-37} width={38} height={34} rx={7} fill="#0c1b2e" />
      {/* torso */}
      <path d="M -22 -2 C -22 -22 -14 -31 0 -31 C 14 -31 22 -22 22 -2 Z" fill={shirt} stroke="#0b1626" strokeWidth={0.8} />
      <path d="M -6 -29 L 0 -21 L 6 -29" fill="none" stroke="#cbd5e1" strokeOpacity={0.45} strokeWidth={1.1} />
      {/* lanyard + product badge */}
      <path d="M -4 -28 L 2 -15" stroke="#cbd5e1" strokeOpacity={0.4} strokeWidth={0.9} />
      <rect x={-0.5} y={-17.5} width={5} height={6.5} rx={1} fill="#0b1626" stroke="#cbd5e1" strokeOpacity={0.35} strokeWidth={0.5} />
      {/* neck + head */}
      <rect x={-4.2} y={-39} width={8.4} height={8} rx={2} fill={skin} />
      <g>
        <circle cx={0} cy={-50} r={12.5} fill={skin} />
        {hairStyle === 0 ? (
          <path d="M -12.3 -51 A 12.3 12.3 0 0 1 12.3 -51 Q 7 -57.5 0 -57.5 Q -7 -57.5 -12.3 -51 Z" fill={hair} />
        ) : null}
        {hairStyle === 1 ? (
          <g>
            <path d="M -12.3 -51 A 12.3 12.3 0 0 1 12.3 -51 Q 7 -57.5 0 -57.5 Q -7 -57.5 -12.3 -51 Z" fill={hair} />
            <circle cx={0} cy={-65} r={4} fill={hair} />
          </g>
        ) : null}
        {hairStyle === 2 ? (
          <g>
            <path d="M -12.3 -51 A 12.3 12.3 0 0 1 12.3 -51 Q 7 -57 0 -57 Q -7 -57 -12.3 -51 Z" fill={hair} />
            <rect x={-13.4} y={-53} width={3.4} height={14} rx={1.7} fill={hair} />
            <rect x={10} y={-53} width={3.4} height={14} rx={1.7} fill={hair} />
          </g>
        ) : null}
        {hairStyle === 3 ? (
          <path d="M -8 -43 Q 0 -35.5 8 -43 Q 4 -40.5 0 -40 Q -4 -40.5 -8 -43 Z" fill={hair} opacity={0.95} />
        ) : null}
        {/* face */}
        <circle cx={-4.6} cy={-50.4} r={0.95} fill="#0b1220" />
        <circle cx={4.6} cy={-50.4} r={0.95} fill="#0b1220" />
        <path d="M -3 -45.4 Q 0 -42.8 3 -45.4" fill="none" stroke="#0b1220" strokeWidth={0.8} strokeLinecap="round" />
        {glasses ? (
          <g fill="none" stroke="#cbd5e1" strokeOpacity={0.55} strokeWidth={0.7}>
            <circle cx={-4.6} cy={-50.4} r={2.7} />
            <circle cx={4.6} cy={-50.4} r={2.7} />
            <path d="M -1.9 -50.4 L 1.9 -50.4" />
          </g>
        ) : null}
        {/* head bob */}
        <animateTransform
          attributeName="transform"
          type="translate"
          values="0 0;0 -1.1;0 0"
          dur={`${5.4 + (index % 4) * 0.7}s`}
          begin={`${(index % 5) * 0.35}s`}
          repeatCount="indefinite"
        />
      </g>
      {/* arms towards the keyboard */}
      <path d="M -17 -23 C -25 -16 -26 -6 -18 1" fill="none" stroke={shirt} strokeWidth={5.4} strokeLinecap="round" />
      <path d="M 17 -23 C 22 -17 19 -6 11 1" fill="none" stroke={shirt} strokeWidth={5.4} strokeLinecap="round" />
      <circle cx={-18} cy={1.5} r={2.9} fill={skin} />
      <circle cx={11} cy={1.5} r={2.9} fill={skin} />
      {/* typing bob */}
      <g>
        <circle cx={-18} cy={1.5} r={2.9} fill={skin} opacity={busy ? 1 : 0.001} />
        <animateTransform
          attributeName="transform"
          type="translate"
          values="0 0;0 -1;0 0"
          dur="1.7s"
          begin={`${(index % 3) * 0.25}s`}
          repeatCount="indefinite"
        />
      </g>
    </g>
  )
}

function ClientFigure({
  client,
  onTip,
  onLeave,
}: {
  client: OfficeClient
  onTip: (event: React.MouseEvent, content: TipContent) => void
  onLeave: () => void
}) {
  return (
    <g transform={`translate(${client.x} ${client.feetY})`}>
      <ellipse cx={0} cy={1} rx={11} ry={3.4} fill="#000" opacity={0.38} />
      <g className="office-client" style={{ animationDelay: `${client.delay}s` }}>
        {/* legs */}
        <rect x={-6.5} y={-17} width={5.4} height={17} rx={2} fill="#0f1c2f" />
        <rect x={1.1} y={-17} width={5.4} height={17} rx={2} fill="#0f1c2f" />
        <rect x={-8} y={-2.5} width={7} height={3.4} rx={1.7} fill="#0a1422" />
        <rect x={1} y={-2.5} width={7} height={3.4} rx={1.7} fill="#0a1422" />
        {/* torso (seen from the back) */}
        <path d="M -11 -18 C -12.4 -28 -11 -37 -6 -41 L 6 -41 C 11 -37 12.4 -28 11 -18 Z" fill={client.shirt} stroke="#0b1626" strokeWidth={0.6} />
        <path d="M -1.4 -40 L -1.4 -31" stroke={client.color} strokeOpacity={0.85} strokeWidth={1.6} strokeLinecap="round" />
        {/* neck + head, hair facing the desk */}
        <rect x={-2.6} y={-45} width={5.2} height={6} rx={1.6} fill={client.skin} />
        <circle cx={0} cy={-51} r={8.2} fill={client.hair} />
        <path d="M -7.4 -53 A 8.2 8.2 0 0 1 7.4 -53 Q 0 -49 -7.4 -53 Z" fill={client.skin} opacity={0.9} />
        <circle cx={7} cy={-58} r={2} fill="#34d399" className="office-led" />
      </g>
      <rect
        x={-14}
        y={-62}
        width={28}
        height={65}
        fill="transparent"
        onMouseMove={(event) =>
          onTip(event, {
            color: client.color,
            title: clientName(client.user),
            subtitle: `${PRODUCT_BY_KEY[client.productKey].label} · ${client.user.last_seen_label}`,
            rows: [
              { label: "نقش", value: client.user.role || "—" },
              { label: "بخش", value: sectionLabel(client.user.current_section) },
              { label: "مسیر", value: client.user.current_path ?? "—" },
              { label: "مسیر داده", value: "ارباب‌رجوع ← میز کارمند ← کابل ← مغز سیستم" },
            ],
          })
        }
        onMouseLeave={onLeave}
      />
    </g>
  )
}

function Workstation({
  node,
  brokerDown,
  onTip,
  onLeave,
}: {
  node: WorkstationNode
  brokerDown: boolean
  onTip: (event: React.MouseEvent, content: TipContent) => void
  onLeave: () => void
}) {
  const { def } = node
  const busy = node.running > 0
  const statusColor = brokerDown ? "#fbbf24" : busy ? "#34d399" : "#38bdf8"
  const labelSize = def.label.length > 12 ? 9.6 : def.label.length > 9 ? 10.4 : 11.4
  const rest = Math.max(0, node.tasks.length - 8)

  return (
    <g transform={`translate(${node.x} ${node.baseY}) scale(${node.scale})`}>
      <ellipse cx={0} cy={3} rx={95} ry={8} fill="#000" opacity={0.42} />

      {/* desk */}
      <path d="M -92 -38 L 92 -38 L 88 0 L -88 0 Z" fill="url(#brain-desk-front)" stroke="#1e2f48" strokeWidth={0.9} />
      <path d="M -84 -52 L 84 -52 L 92 -38 L -92 -38 Z" fill="url(#brain-desk-top)" stroke="#2a3d5c" strokeWidth={0.9} />
      <line x1={-92} y1={-38.4} x2={92} y2={-38.4} stroke={def.color} strokeOpacity={0.5} strokeWidth={1.1} />

      {/* nameplate */}
      <g>
        <rect x={2} y={-34} width={84} height={26} rx={3} fill="#061020" stroke={def.color} strokeOpacity={0.32} strokeWidth={0.8} />
        <rect x={2} y={-34} width={84} height={1.2} fill={def.color} opacity={0.55} />
        <text x={44} y={-24} textAnchor="middle" fontSize={labelSize} fontWeight={700} fill="#e6edf7">
          {def.label}
        </text>
        <text x={44} y={-14.4} textAnchor="middle" fontSize={7} fill="#8fa3bd">
          {`${faNum(node.tasks.length)} وظیفه · ${faNum(node.clients.length + node.hiddenClients.length)} آنلاین`}
        </text>
        <circle cx={79} cy={-29} r={1.8} fill={statusColor} className="office-led" />
        <circle cx={79} cy={-29} r={3.4} fill={statusColor} opacity={0.18} />
      </g>

      {/* task dashes */}
      <g>
        {node.tasks.slice(0, 8).map((task, i) => (
          <rect
            key={task.id}
            x={8 + i * 9.3}
            y={-5.2}
            width={7.4}
            height={2.4}
            rx={1.2}
            fill={def.color}
            opacity={task.scheduleSeconds <= 120 ? 0.75 : 0.26}
          />
        ))}
        {rest > 0 ? (
          <text x={80} y={-3} textAnchor="middle" fontSize={5.5} fill="#64748b">
            {`+${faNum(rest)}`}
          </text>
        ) : null}
      </g>

      {/* worker */}
      <Employee index={node.index} busy={busy} />

      {/* keyboard + hands sit on the desktop */}
      <rect x={-66} y={-48.5} width={56} height={7.5} rx={1.6} fill="#0a1422" stroke="#22344d" strokeWidth={0.7} transform="rotate(-1.5 -38 -45)" />
      {[0, 1, 2, 3, 4, 5].map((row) =>
        [0, 1, 2, 3].map((col) => (
          <rect
            key={`key-${row}-${col}`}
            x={-63 + col * 12}
            y={-47 + row * 1.4}
            width={9}
            height={1}
            rx={0.5}
            fill="#41546d"
            opacity={0.55}
          />
        )),
      )}

      {/* monitor, screen facing us */}
      <g>
        <ellipse cx={42} cy={-52} rx={11} ry={2.4} fill="#0a1422" />
        <rect x={39.4} y={-58} width={5.2} height={6.2} fill="#152740" />
        <ellipse cx={42} cy={-78} rx={36} ry={26} fill={def.color} opacity={0.2} filter="url(#core-blur)" />
        <rect x={14} y={-96} width={56} height={38} rx={2.6} fill="#050d18" stroke="#22344d" strokeWidth={1} />
        <rect x={17} y={-93} width={50} height={32} rx={1.6} fill="url(#brain-screen)" />
        <rect x={17} y={-93} width={50} height={32} rx={1.6} fill={def.color} opacity={0.08} />
        <g transform="translate(42 -79)">
          <ProductGlyph product={def.key} color={def.color} />
        </g>
        <rect x={21} y={-67.5} width={11} height={1.6} rx={0.8} fill="#bae6fd" opacity={0.55} />
        <rect x={34} y={-67.5} width={6} height={1.6} rx={0.8} fill="#7dd3fc" opacity={0.4} />
        <rect x={42} y={-67.5} width={15} height={1.6} rx={0.8} fill={def.color} opacity={0.55} />
        <circle cx={63} cy={-60.5} r={1.3} fill={statusColor} className="office-led" />
        <path d="M 20 -91 L 36 -91" stroke="#e2e8f0" strokeOpacity={0.1} strokeWidth={2} strokeLinecap="round" />
      </g>

      {/* cable jack on the monitor */}
      <circle cx={70} cy={-70} r={2} fill={def.color} opacity={0.9} />

      {/* alert beacon */}
      {node.alertColor ? (
        <g>
          <circle cx={66} cy={-99} r={5} fill={node.alertColor} opacity={0.18} className="office-pulse" />
          <circle cx={66} cy={-99} r={2.2} fill={node.alertColor} className="office-led" />
        </g>
      ) : null}

      {/* props */}
      {node.index % 2 === 0 ? (
        <g>
          <rect x={-84} y={-58} width={9} height={9} rx={2} fill="#0f2237" stroke="#2a3d5c" strokeWidth={0.7} />
          <path d="M -75 -54 Q -71 -54 -71 -50.5" fill="none" stroke="#2a3d5c" strokeWidth={1.4} />
          <path d="M -81.5 -58 Q -84 -62 -81 -63" fill="none" stroke="#64748b" strokeWidth={0.8} opacity={0.6} />
        </g>
      ) : (
        <g>
          <path d="M -84 -52 L -80 -64 L -76 -52 Z" fill="#1c6b52" opacity={0.7} />
          <path d="M -80 -64 Q -86 -68 -84 -73" fill="none" stroke="#22c55e" strokeOpacity={0.45} strokeWidth={1.2} />
          <path d="M -80 -64 Q -74 -68 -74 -72" fill="none" stroke="#22c55e" strokeOpacity={0.35} strokeWidth={1.2} />
          <rect x={-85} y={-56} width={10} height={6} rx={1.4} fill="#0e2237" stroke="#2a3d5c" strokeWidth={0.6} />
        </g>
      )}

      {/* desk hover surface */}
      <rect
        x={-92}
        y={-130}
        width={184}
        height={132}
        fill="transparent"
        onMouseMove={(event) =>
          onTip(event, {
            color: def.color,
            title: def.label,
            subtitle: `${def.hint} · ${node.tasks.length} ورکر`,
            rows: [
              { label: "کارمند", value: `مسئول ${def.label}` },
              { label: "وظایف زمان‌بند", value: fa(node.tasks.length) },
              { label: "ورکر فعال", value: fa(node.running) },
              { label: "ارباب‌رجوع آنلاین", value: fa(node.clients.length + node.hiddenClients.length) },
              { label: "رخداد ۲۴ ساعت", value: fa(node.issueCount) },
              { label: "وظایف", value: node.tasks.slice(0, 3).map((task) => task.label).join("، ") || "—" },
              { label: "وضعیت", value: brokerDown ? "بروکر بی‌پاسخ" : busy ? "در حال پردازش" : "آماده" },
            ],
          })
        }
        onMouseLeave={onLeave}
      />

      {/* per-task hit areas */}
      {node.tasks.slice(0, 8).map((task, i) => (
        <rect
          key={`task-hit-${task.id}`}
          x={7 + i * 9.3}
          y={-7.4}
          width={9}
          height={6}
          fill="transparent"
          onMouseMove={(event) => {
            event.stopPropagation()
            onTip(event, {
              color: def.color,
              title: task.label,
              subtitle: `${def.label} · ${task.scheduleLabel}`,
              rows: [
                { label: "وظیفه", value: task.task },
                { label: "دوره", value: task.scheduleLabel },
                { label: "اجرا برای", value: "مشتریان این محصول" },
                { label: "وضعیت", value: "در چرخهٔ زمان‌بند" },
              ],
            })
          }}
          onMouseLeave={onLeave}
        />
      ))}

      {/* clients standing in front of the desk */}
      {node.clients.map((client) => (
        <ClientFigure key={client.user.id} client={client} onTip={onTip} onLeave={onLeave} />
      ))}
      {node.hiddenClients.length > 0 ? (
        <g transform={`translate(-2 ${CLIENT_FEET_Y})`}>
          <rect x={-14} y={-30} width={28} height={14} rx={7} fill="#071120" stroke={def.color} strokeOpacity={0.4} strokeWidth={0.8} />
          <text x={0} y={-20} textAnchor="middle" fontSize={7.4} fill="#cbd5e1">
            {`+${faNum(node.hiddenClients.length)} نفر`}
          </text>
          <rect
            x={-15}
            y={-32}
            width={30}
            height={18}
            fill="transparent"
            onMouseMove={(event) =>
              onTip(event, {
                color: def.color,
                title: `ارباب‌رجوع‌های ${def.label}`,
                subtitle: `${node.hiddenClients.length} کاربر دیگر آنلاین`,
                rows: node.hiddenClients.map((user) => ({
                  label: clientName(user),
                  value: sectionLabel(user.current_section),
                })),
              })
            }
            onMouseLeave={onLeave}
          />
        </g>
      ) : null}
    </g>
  )
}

function CoreRack({
  ports,
  system,
  monitor,
  volumes,
  activeWorkers,
  capacity,
  running,
  onTip,
  onLeave,
}: {
  ports: Array<{ key: ProductKey; y: number; color: string }>
  system: SystemSnapshot | null
  monitor?: WorkerMonitorSnapshot | null
  volumes?: Record<string, number | string>
  activeWorkers: number
  capacity: number
  running: number
  onTip: (event: React.MouseEvent, content: TipContent) => void
  onLeave: () => void
}) {
  const width = RACK.right - RACK.left
  const units = Array.from({ length: 11 }, (_, i) => 274 + i * 47)

  return (
    <g>
      <ellipse cx={(RACK.left + RACK.right) / 2} cy={RACK.bottom + 16} rx={150} ry={26} fill="#4338ca" opacity={0.16} filter="url(#core-blur)" />
      <ellipse cx={(RACK.left + RACK.right) / 2} cy={RACK.bottom + 8} rx={124} ry={12} fill="#000" opacity={0.5} />

      <g onMouseMove={(event) =>
        onTip(event, {
          color: "#818cf8",
          title: "مغز سیستم",
          subtitle: "رک سرورهای هستهٔ زیرساخت هایو",
          rows: [
            { label: "دیتابیس", value: system?.database?.ok ? "سالم" : system ? "خطا" : "—" },
            { label: "کش", value: system?.cache?.ok ? "سالم" : system ? "خطا" : "—" },
            { label: "ورکرهای فعال", value: `${fa(activeWorkers)} / ${fa(capacity)}` },
            { label: "اجرای در جریان", value: fa(running) },
            { label: "ماشین‌های فلش", value: fa(volumes?.haioflash_vms) },
            { label: "نودهای فعال", value: fa(volumes?.haioflash_nodes_up) },
            { label: "اکانت‌های گیت", value: fa(volumes?.haiogate_accounts) },
            { label: "تیکت‌ها", value: fa(volumes?.tickets) },
            { label: "پیوند داده", value: `${fa(ports.length)} کابل فعال` },
          ],
        })
      }
      onMouseLeave={onLeave}
      className="cursor-help">
        {/* aura */}
        <rect x={RACK.left - 18} y={RACK.top - 18} width={width + 36} height={RACK.bottom - RACK.top + 36} rx={18} fill="#4338ca" opacity={0.12} filter="url(#core-blur)" />

        {/* cabinet */}
        <rect x={RACK.left} y={RACK.top} width={width} height={RACK.bottom - RACK.top} rx={10} fill="#060f1c" stroke="#2a3f5e" strokeWidth={1.2} />
        <rect x={RACK.left + 6} y={RACK.top + 6} width={width - 12} height={RACK.bottom - RACK.top - 12} rx={7} fill="#08131f" stroke="#1b2c44" strokeWidth={0.8} />
        <line x1={RACK.left + 14} y1={RACK.top - 6} x2={RACK.right - 14} y2={RACK.top - 6} stroke="#38bdf8" strokeOpacity={0.25} strokeWidth={1} />
        <line x1={RACK.left + 14} y1={RACK.bottom + 6} x2={RACK.right - 14} y2={RACK.bottom + 6} stroke="#38bdf8" strokeOpacity={0.18} strokeWidth={1} />

        {/* plaque */}
        <rect x={RACK_PLATE.x} y={RACK_PLATE.y} width={RACK_PLATE.w} height={RACK_PLATE.h} rx={5} fill="url(#brain-plaque)" stroke="#67e8f9" strokeOpacity={0.35} strokeWidth={1} />
        <text x={RACK_PLATE.x + RACK_PLATE.w / 2} y={218} textAnchor="middle" fontSize={20} fontWeight={800} fill="#e0f2fe" filter="url(#soft-glow)">
          مغز سیستم
        </text>
        <text x={RACK_PLATE.x + RACK_PLATE.w / 2} y={234} textAnchor="middle" fontSize={7.4} letterSpacing={2.6} fill="#67e8f9" opacity={0.85}>
          HAIO CORE
        </text>
        {/* status row */}
        <g fontSize={6.6} fontFamily="monospace">
          <circle cx={1192} cy={249} r={1.9} fill={system?.database?.ok ? "#34d399" : "#fbbf24"} className="office-led" />
          <text x={1197} y={251.5} fill="#93a7c1">DB</text>
          <circle cx={1222} cy={249} r={1.9} fill={system?.cache?.ok ? "#34d399" : "#fbbf24"} className="office-led" />
          <text x={1227} y={251.5} fill="#93a7c1">CACHE</text>
          <circle cx={1276} cy={249} r={1.9} fill={monitor?.live?.ok === false ? "#fb7185" : "#38bdf8"} className="office-led" />
          <text x={1281} y={251.5} fill="#93a7c1">WRK</text>
        </g>

        {/* servers */}
        {units.map((y, i) => (
          <g key={`unit-${i}`}>
            <rect x={1174} y={y} width={152} height={40} rx={3} fill="#0a1626" stroke="#17283e" strokeWidth={0.8} />
            <rect x={1178} y={y + 4} width={9} height={32} rx={2} fill="#0c1c2f" stroke="#1b2e46" strokeWidth={0.5} />
            <circle cx={1183} cy={y + 11} r={1.6} fill="#22c55e" className="office-led" style={{ animationDelay: `${((i * 3) % 7) * 0.33}s` }} />
            <circle cx={1183} cy={y + 20} r={1.6} fill="#38bdf8" className="office-led" style={{ animationDelay: `${((i * 5 + 2) % 9) * 0.27}s` }} />
            <circle cx={1183} cy={y + 29} r={1.6} fill="#f59e0b" className="office-led" style={{ animationDelay: `${((i * 7 + 4) % 8) * 0.31}s` }} />
            <g stroke="#122539" strokeWidth={1.1}>
              {[0, 1, 2, 3, 4, 5, 6, 7].map((v) => (
                <line key={`vent-${v}`} x1={1194 + v * 8} y1={y + 9} x2={1194 + v * 8} y2={y + 31} />
              ))}
            </g>
            <rect x={1194} y={y + 4} width={64} height={2.6} rx={1.3} fill="#1d3a57" />
            <rect x={1194} y={y + 4} width={26 + (i % 5) * 8} height={2.6} rx={1.3} fill="#38bdf8" opacity={0.5} />
            <g stroke="#1b2e46" strokeWidth={0.8} fill="none">
              <circle cx={1310} cy={y + 20} r={9} />
              <path d="M 1310 11 A 9 9 0 0 1 1310 29" />
              <path d="M 1301 20 L 1319 20" />
              <path d="M 1310 20 L 1306 14" />
            </g>
            <rect x={1298} y={y + 32} width={24} height={3} rx={1.5} fill="#0f2237" />
          </g>
        ))}

        {/* data ports */}
        {ports.map((port) => (
          <g key={`port-${port.key}`}>
            <rect x={RACK.left - 20} y={port.y - 6} width={22} height={12} rx={2} fill="#07101d" stroke={port.color} strokeOpacity={0.45} strokeWidth={0.9} />
            <circle cx={RACK.left - 8} cy={port.y} r={1.8} fill={port.color} className="office-led" />
            <line x1={RACK.left - 20} y1={port.y} x2={RACK.left - 2} y2={port.y} stroke={port.color} strokeOpacity={0.18} strokeWidth={0.6} />
          </g>
        ))}
        <text x={(RACK.left + RACK.right) / 2} y={RACK.bottom - 12} textAnchor="middle" fontSize={6.4} letterSpacing={1.4} fill="#41546d" fontFamily="monospace">
          RACK-01 · HAIO
        </text>
      </g>
    </g>
  )
}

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
  const containerRef = useRef<HTMLDivElement>(null)
  const [tip, setTip] = useState<TipState | null>(null)

  const layout = useMemo(() => {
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

    const products: WorkstationNode[] = PRODUCTS.map((def, index) => {
      const row = Math.floor(index / DESK_PER_ROW)
      const col = index % DESK_PER_ROW
      const x = DESK_COLUMNS[col]
      const baseY = ROW_BASE[row]
      const scale = ROW_SCALE[row]
      const tasks = [...(tasksByProduct[def.key] ?? [])]
      const users = onlineByProduct.get(def.key) ?? []
      const shown = users.slice(0, MAX_CLIENTS_PER_DESK)
      const clients: OfficeClient[] = shown.map((user, slot) => ({
        user,
        productKey: def.key,
        color: def.color,
        x: CLIENT_SLOTS[slot],
        feetY: CLIENT_FEET_Y,
        delay: ((user.id + slot * 3) % 11) * 0.42,
        shirt: CLIENT_SHIRTS[(user.id + slot) % CLIENT_SHIRTS.length],
        skin: SKIN_TONES[(user.id + slot) % SKIN_TONES.length],
        hair: HAIR_TONES[(user.id + slot) % HAIR_TONES.length],
      }))
      const portY = PORT_Y[index]
      const cable = cableGeometry(x, baseY, scale, index, portY)
      const worst = worstByProduct.get(def.key)
      const issueCount = issuesByProduct[def.key] ?? 0
      return {
        def,
        index,
        row,
        col,
        x,
        baseY,
        scale,
        tasks,
        clients,
        hiddenClients: users.slice(MAX_CLIENTS_PER_DESK),
        issueCount,
        alertColor: worst ? severityColor(worst) : issueCount > 0 ? "#fb7185" : null,
        running: runningByProduct.get(def.key) ?? 0,
        portY,
        cableStart: cable.start,
        cableIn: cable.cableIn,
        cableOut: cable.cableOut,
      }
    })

    const volumes =
      system?.volumes && !("error" in system.volumes) ? system.volumes : undefined
    const activeWorkers =
      monitor?.live?.workers?.reduce((total, worker) => total + worker.active, 0) ?? 0
    const capacity =
      monitor?.live?.workers?.reduce((total, worker) => total + (worker.concurrency ?? 0), 0) ??
      countWorkers(tasksByProduct)

    return { products, volumes, activeWorkers, capacity }
  }, [issues, issuesByProduct, monitor, online, system, tasksByProduct])

  const showTip = (event: React.MouseEvent, content: TipContent) => {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    setTip({
      ...content,
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    })
  }

  const hideTip = () => setTip(null)

  const historyValues = history.map((point) => point.online)
  const coreHealthy = Boolean(system?.database?.ok && system?.cache?.ok)
  const workerPercent = layout.capacity > 0 ? (layout.activeWorkers / layout.capacity) * 100 : 0
  const pulses = pulsesPerMinute(tasksByProduct)
  const brokerDown = monitor?.live?.ok === false
  const liveWorkers = monitor?.live?.workers ?? []

  return (
    <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#04070f] text-white shadow-[0_30px_90px_-60px_rgba(0,0,0,0.95)]">
      <div className="relative">
        <div
          ref={containerRef}
          dir="ltr"
          className="relative min-w-[980px] overflow-hidden"
          style={{ aspectRatio: `${VIEW_W} / ${VIEW_H}` }}
          onMouseLeave={hideTip}
        >
          {/* office ambience */}
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_78%_48%,rgba(49,46,129,0.28),transparent_46%),radial-gradient(circle_at_16%_8%,rgba(14,165,233,0.12),transparent_34%),radial-gradient(circle_at_50%_100%,rgba(30,64,175,0.16),transparent_52%)]" />
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,rgba(2,6,23,0.22)_0%,transparent_34%,rgba(2,6,23,0.62)_100%)]" />

          <svg
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            className="absolute inset-0 h-full w-full"
            preserveAspectRatio="xMidYMid meet"
            aria-label="نمای زندهٔ دفتر کار زیرساخت: میز کارمندهای محصول و رک مغز سیستم"
          >
            <defs>
              <linearGradient id="brain-wall" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#071021" />
                <stop offset="100%" stopColor="#0a1628" />
              </linearGradient>
              <linearGradient id="brain-floor" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0b1728" />
                <stop offset="55%" stopColor="#08111f" />
                <stop offset="100%" stopColor="#050912" />
              </linearGradient>
              <linearGradient id="brain-desk-front" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#122443" />
                <stop offset="100%" stopColor="#091423" />
              </linearGradient>
              <linearGradient id="brain-desk-top" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1e3252" />
                <stop offset="100%" stopColor="#142640" />
              </linearGradient>
              <linearGradient id="brain-screen" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#0a1e35" />
                <stop offset="55%" stopColor="#0b2239" />
                <stop offset="100%" stopColor="#0a1526" />
              </linearGradient>
              <linearGradient id="brain-plaque" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#1e1b4b" />
                <stop offset="55%" stopColor="#0b2540" />
                <stop offset="100%" stopColor="#082135" />
              </linearGradient>
              <radialGradient id="brain-lamp">
                <stop offset="0%" stopColor="#fbbf24" stopOpacity={0.1} />
                <stop offset="100%" stopColor="#fbbf24" stopOpacity={0} />
              </radialGradient>
              <radialGradient id="brain-floor-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#1d4ed8" stopOpacity={0.14} />
                <stop offset="100%" stopColor="#020617" stopOpacity={0} />
              </radialGradient>
              <filter id="brain-glow" x="-120%" y="-120%" width="340%" height="340%">
                <feGaussianBlur stdDeviation="3" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <filter id="core-blur" x="-60%" y="-60%" width="220%" height="220%">
                <feGaussianBlur stdDeviation="14" />
              </filter>
              <filter id="soft-glow" x="-120%" y="-120%" width="340%" height="340%">
                <feGaussianBlur stdDeviation="1.8" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* wall */}
            <rect x={0} y={0} width={VIEW_W} height={FLOOR_Y} fill="url(#brain-wall)" />
            <rect x={0} y={FLOOR_Y - 8} width={VIEW_W} height={8} fill="#0a1524" />
            <line x1={0} y1={FLOOR_Y} x2={VIEW_W} y2={FLOOR_Y} stroke="#1d2e46" strokeOpacity={0.7} strokeWidth={1} />

            {/* windows */}
            {[64, 362].map((x, wi) => (
              <g key={`window-${wi}`}>
                <rect x={x} y={26} width={262} height={120} rx={7} fill="#071426" stroke="#1e3149" strokeWidth={1.4} />
                <rect x={x + 5} y={31} width={252} height={110} rx={4} fill="#0a1c33" />
                <line x1={x + 131} y1={31} x2={x + 131} y2={141} stroke="#1e3149" strokeWidth={1.2} />
                <line x1={x + 5} y1={86} x2={x + 257} y2={86} stroke="#1e3149" strokeWidth={0.8} />
                {Array.from({ length: 26 }).map((_, s) => {
                  const sx = x + 12 + ((s * 53 + wi * 31) % 236)
                  const sy = 38 + ((s * 29) % 58)
                  return <circle key={`star-${wi}-${s}`} cx={sx} cy={sy} r={s % 9 === 0 ? 1.1 : 0.5} fill="#c7d2fe" opacity={0.18 + (s % 5) * 0.06} />
                })}
                {Array.from({ length: 11 }).map((_, b) => {
                  const bw = 16 + ((b * 13 + wi * 7) % 22)
                  const bh = 22 + ((b * 37 + wi * 17) % 58)
                  const bx = x + 8 + b * 22
                  return (
                    <g key={`building-${wi}-${b}`}>
                      <rect x={bx} y={141 - bh} width={bw} height={bh} fill="#0c2136" stroke="#123049" strokeWidth={0.4} />
                      {Array.from({ length: Math.min(10, Math.floor(bh / 9)) }).map((_, w) => (
                        <rect
                          key={`lit-${w}`}
                          x={bx + 3 + (w % 3) * 5}
                          y={141 - bh + 4 + Math.floor(w / 3) * 8}
                          width={2.2}
                          height={2.8}
                          fill={(w + b) % 4 === 0 ? "#7dd3fc" : "#fbbf24"}
                          opacity={0.22 + ((w + b) % 3) * 0.16}
                        />
                      ))}
                    </g>
                  )
                })}
              </g>
            ))}

            {/* wall clock */}
            <g>
              <circle cx={700} cy={88} r={24} fill="#071426" stroke="#2a3f5e" strokeWidth={1.6} />
              <circle cx={700} cy={88} r={20} fill="#0a1728" />
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((t) => {
                const a = (t / 12) * Math.PI * 2
                return <line key={`tick-${t}`} x1={700 + Math.cos(a) * 17} y1={88 + Math.sin(a) * 17} x2={700 + Math.cos(a) * 19.5} y2={88 + Math.sin(a) * 19.5} stroke="#334a67" strokeWidth={0.9} />
              })}
              <line x1={700} y1={88} x2={700 + 11} y2={88 - 6} stroke="#7dd3fc" strokeWidth={1.7} strokeLinecap="round" />
              <line x1={700} y1={88} x2={700 - 3} y2={88 - 15} stroke="#94a3b8" strokeWidth={1.2} strokeLinecap="round" />
              <circle cx={700} cy={88} r={1.7} fill="#7dd3fc" />
            </g>

            {/* wall ops board */}
            <g>
              <rect x={744} y={34} width={222} height={108} rx={6} fill="#071322" stroke="#1e3149" strokeWidth={1.2} />
              <rect x={749} y={39} width={212} height={98} rx={3} fill="#08182a" />
              <text x={758} y={53} fontSize={6.4} letterSpacing={1.6} fill="#475e7c" fontFamily="monospace">OPS · LIVE</text>
              <path d="M 756 116 L 776 100 L 796 108 L 816 84 L 836 95 L 856 72 L 876 82 L 896 60 L 916 70 L 936 52 L 956 62" fill="none" stroke="#38bdf8" strokeOpacity={0.55} strokeWidth={1.3} />
              <path d="M 756 124 L 776 118 L 796 121 L 816 112 L 836 116 L 856 108 L 876 112 L 896 104 L 916 108 L 936 100 L 956 104" fill="none" stroke="#34d399" strokeOpacity={0.32} strokeWidth={1} />
              <g fill="#1b3149">
                {[0, 1, 2, 3, 4, 5].map((bar) => (
                  <rect key={`bar-${bar}`} x={758 + bar * 34} y={128} width={26} height={4} rx={2} />
                ))}
              </g>
              <g fill="#38bdf8" opacity={0.55}>
                {[0, 1, 2, 3, 4, 5].map((bar) => (
                  <rect key={`barfill-${bar}`} x={758 + bar * 34} y={128} width={9 + (bar % 3) * 6} height={4} rx={2} />
                ))}
              </g>
            </g>

            {/* wall sign */}
            <text x={1060} y={78} textAnchor="middle" fontSize={13} fontWeight={600} fill="#64748b" opacity={0.5}>
              اتاق عملیات هایو
            </text>
            <text x={1060} y={98} textAnchor="middle" fontSize={7} letterSpacing={2.2} fill="#475e7c" opacity={0.7} fontFamily="monospace">
              HAIO OPS ROOM
            </text>

            {/* floor */}
            <rect x={0} y={FLOOR_Y} width={VIEW_W} height={VIEW_H - FLOOR_Y} fill="url(#brain-floor)" />
            <ellipse cx={700} cy={620} rx={660} ry={200} fill="url(#brain-floor-glow)" />
            {/* floor perspective grid */}
            <g stroke="#1e293b" strokeWidth={1}>
              {Array.from({ length: 12 }).map((_, i) => (
                <line key={`vgrid-${i}`} x1={700} y1={FLOOR_Y} x2={-320 + i * 190} y2={VIEW_H} strokeOpacity={0.16} />
              ))}
              {Array.from({ length: 9 }).map((_, i) => {
                const y = FLOOR_Y + Math.pow(i / 8, 1.9) * (VIEW_H - FLOOR_Y - 12)
                return <line key={`hgrid-${i}`} x1={0} y1={y} x2={VIEW_W} y2={y} strokeOpacity={0.1} />
              })}
            </g>
            {/* pendant light spills */}
            <ellipse cx={260} cy={470} rx={210} ry={70} fill="url(#brain-lamp)" />
            <ellipse cx={700} cy={470} rx={210} ry={70} fill="url(#brain-lamp)" />
            <ellipse cx={260} cy={820} rx={230} ry={80} fill="url(#brain-lamp)" />
            <ellipse cx={700} cy={820} rx={230} ry={80} fill="url(#brain-lamp)" />

            {/* office props */}
            <g>
              <rect x={52} y={418} width={1004} height={492} rx={26} fill="#0a1526" opacity={0.5} stroke="#16263c" strokeWidth={1} />
              <rect x={62} y={428} width={984} height={472} rx={20} fill="none" stroke="#1b2e46" strokeOpacity={0.45} strokeDasharray="2 9" />

              {/* floor plant */}
              <g transform="translate(92 668)">
                <ellipse cx={0} cy={2} rx={26} ry={6} fill="#000" opacity={0.35} />
                <path d="M -16 0 L 16 0 L 12 -30 L -12 -30 Z" fill="#0d1d30" stroke="#2a3f5e" strokeWidth={0.9} />
                <path d="M 0 -29 L 0 -60" stroke="#1f6b52" strokeWidth={2.2} />
                <path d="M 0 -40 Q -22 -48 -28 -74 Q -6 -70 0 -40 Z" fill="#1c6b52" opacity={0.8} />
                <path d="M 0 -46 Q 20 -56 26 -82 Q 4 -74 0 -46 Z" fill="#23805f" opacity={0.75} />
                <path d="M 0 -54 Q -14 -66 -10 -86 Q 4 -74 0 -54 Z" fill="#2a9d74" opacity={0.65} />
                <path d="M 0 -58 Q 12 -74 8 -92 Q -2 -74 0 -58 Z" fill="#1f8a66" opacity={0.55} />
              </g>

              {/* glass board */}
              <g transform="translate(360 682)">
                <ellipse cx={0} cy={2} rx={78} ry={7} fill="#000" opacity={0.32} />
                <line x1={-56} y1={-4} x2={-52} y2={4} stroke="#41546d" strokeWidth={2} />
                <line x1={56} y1={-4} x2={52} y2={4} stroke="#41546d" strokeWidth={2} />
                <rect x={-76} y={-88} width={152} height={86} rx={4} fill="#0b1a2b" stroke="#2a3f5e" strokeWidth={1.2} />
                <rect x={-70} y={-82} width={140} height={74} rx={2} fill="#0c2033" stroke="#1f3a55" strokeWidth={0.6} />
                <path d="M -56 -26 L -34 -42 L -14 -32 L 8 -54 L 30 -44 L 52 -66" fill="none" stroke="#67e8f9" strokeOpacity={0.6} strokeWidth={1.4} />
                <circle cx={52} cy={-66} r={2.4} fill="#67e8f9" />
                <path d="M -56 -58 L -30 -58" stroke="#e2e8f0" strokeOpacity={0.25} strokeWidth={1.6} strokeLinecap="round" />
                <path d="M -56 -50 L -40 -50" stroke="#38bdf8" strokeOpacity={0.32} strokeWidth={1.2} strokeLinecap="round" />
                <rect x={-58} y={-40} width={34} height={9} rx={2} fill="#102a44" stroke="#38bdf8" strokeOpacity={0.25} strokeWidth={0.6} />
                <rect x={-64} y={-4} width={128} height={4} rx={2} fill="#101f33" />
                <rect x={-40} y={0} width={10} height={2} rx={1} fill="#64748b" />
              </g>

              {/* water cooler */}
              <g transform="translate(1042 702)">
                <ellipse cx={0} cy={2} rx={20} ry={5} fill="#000" opacity={0.35} />
                <path d="M -8 -60 L -8 -74 Q 0 -82 8 -74 L 8 -60 Z" fill="#1d4ed8" opacity={0.24} stroke="#38bdf8" strokeOpacity={0.4} strokeWidth={0.8} />
                <rect x={-14} y={-60} width={28} height={60} rx={4} fill="#0c1b2d" stroke="#2a3f5e" strokeWidth={0.9} />
                <rect x={-10} y={-55} width={20} height={5} rx={1.5} fill="#071322" />
                <rect x={-6} y={-42} width={5} height={6} rx={1} fill="#38bdf8" opacity={0.85} />
                <rect x={1} y={-42} width={5} height={6} rx={1} fill="#fb7185" opacity={0.7} />
                <rect x={-10} y={-20} width={20} height={12} rx={2} fill="#081726" stroke="#1b2e46" strokeWidth={0.5} />
              </g>
            </g>

            {/* cables: desks to the core rack */}
            {layout.products.map((node) => (
              <g key={`cable-${node.def.key}`}>
                <path d={node.cableIn} fill="none" stroke="#050d19" strokeWidth={5.2} strokeLinecap="round" strokeLinejoin="round" opacity={0.9} />
                <path d={node.cableIn} fill="none" stroke={node.def.color} strokeOpacity={0.5} strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" />
                <path d={node.cableIn} fill="none" stroke="#e0f2fe" strokeOpacity={0.14} strokeWidth={0.5} strokeDasharray="1 9" />
                <Particle path={node.cableIn} dur={6.2 + node.index * 0.34} begin={node.index * 0.42} color={node.def.color} size={2.4} />
                <Particle path={node.cableOut} dur={7.4 + node.index * 0.28} begin={node.index * 0.36 + 1.1} color="#34d399" size={1.9} opacity={0.85} />
                {node.alertColor ? (
                  <Particle path={node.cableIn} dur={2.6 + node.index * 0.12} begin={node.index * 0.3 + 0.7} color={node.alertColor} size={3.1} />
                ) : null}
                <circle cx={node.cableStart.x} cy={node.cableStart.y} r={2.4} fill={node.def.color} opacity={0.85} />
              </g>
            ))}

            {/* desks */}
            {layout.products.map((node) => (
              <Workstation
                key={`desk-${node.def.key}`}
                node={node}
                brokerDown={brokerDown}
                onTip={showTip}
                onLeave={hideTip}
              />
            ))}

            {/* the core rack */}
            <CoreRack
              ports={layout.products.map((node) => ({ key: node.def.key, y: node.portY, color: node.def.color }))}
              system={system}
              monitor={monitor}
              volumes={layout.volumes}
              activeWorkers={layout.activeWorkers}
              capacity={layout.capacity}
              running={monitor?.counts?.running ?? 0}
              onTip={showTip}
              onLeave={hideTip}
            />
          </svg>

          {/* system overview */}
          <div className="pointer-events-none absolute left-4 top-4 z-30 hidden w-[232px] rounded-lg border border-white/[0.12] bg-[#070d18]/95 p-3 backdrop-blur-md sm:block" dir="rtl">
            <div className="flex items-center justify-between">
              <p className="text-[11.5px] font-semibold text-slate-100">نمای کلی دفتر</p>
              <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-slate-600">sys</span>
            </div>
            <div className="mt-1 border-b border-white/[0.06] pb-2">
              <Sparkline values={historyValues} color="#38bdf8" />
            </div>
            <div className="mt-2 space-y-1.5">
              {[
                { label: "ارباب‌رجوع آنلاین", value: fa(onlineCount), tone: "text-emerald-300" },
                { label: "ورکر فعال", value: `${fa(layout.activeWorkers)} / ${fa(layout.capacity)}`, tone: "text-sky-300" },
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

          {/* legend */}
          <div className="pointer-events-none absolute bottom-4 left-4 z-30 hidden flex-col gap-1 rounded-lg border border-white/[0.08] bg-[#050a15]/88 px-2.5 py-1.5 text-[9.5px] text-slate-300 backdrop-blur-md sm:flex" dir="rtl">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1"><span className="h-1 w-1 rounded-full bg-sky-400" /> ارباب‌رجوع آنلاین</span>
              <span className="flex items-center gap-1"><span className="h-1 w-1 rounded-full bg-indigo-400" /> کارمند محصول</span>
              <span className="flex items-center gap-1"><span className="h-1 w-1 rounded-full bg-emerald-400" /> پاسخ مغز سیستم</span>
              <span className="flex items-center gap-1"><span className="h-1 w-1 rounded-full bg-rose-500" /> هشدار</span>
            </div>
            <p className="text-[9px] text-slate-400">
              مسیر داده: میز کارمند ← کابل ← مغز سیستم ← بازگشت پاسخ
            </p>
          </div>

          {/* bottom dock */}
          <div className="pointer-events-none absolute bottom-4 left-1/2 z-30 hidden w-[470px] -translate-x-1/2 items-end gap-4 rounded-lg border border-white/[0.08] bg-[#050a15]/88 px-4 py-2.5 backdrop-blur-md lg:flex" dir="rtl">
            <MonitorBar label="سلامت مغز سیستم" value={coreHealthy ? "۱۰۰٪" : system ? "۶۰٪" : "—"} percent={coreHealthy ? 100 : system ? 60 : 0} tone="#34d399" hint="دیتابیس و کش" />
            <MonitorBar label="ظرفیت ورکر" value={`${fa(layout.activeWorkers)}/${fa(layout.capacity)}`} percent={workerPercent} tone="#38bdf8" hint="اجرای هم‌زمان" />
            <MonitorBar label="سیگنال / دقیقه" value={fa(pulses)} percent={Math.min(100, pulses / 2)} tone="#818cf8" hint="چرخهٔ زمان‌بند" />
          </div>

          {tip ? (
            <div
              className="pointer-events-none absolute z-50 w-72 max-w-[calc(100vw-2rem)] rounded-lg border bg-[#060c18]/97 p-3 text-right shadow-2xl backdrop-blur-xl"
              style={{
                left: `clamp(160px, ${((tip.x / VIEW_W) * 100).toFixed(3)}%, calc(100% - 160px))`,
                top: `${((tip.y / VIEW_H) * 100).toFixed(3)}%`,
                transform: tip.y < 160 ? "translate(-50%, 8px)" : "translate(-50%, calc(-100% - 14px))",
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
