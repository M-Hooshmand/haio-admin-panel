"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Loader2, Eye, EyeOff } from "lucide-react"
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
  type ProductKey,
  type SystemSnapshot,
  type WorkerMonitorSnapshot,
  type WorkerTask,
} from "@/lib/brain"
import { genderForName, genderLabel } from "@/lib/name-gender"
import {
  buildOfficeScene,
  type ClientNode,
  type DeskNode,
  type HoverPayload,
  type OfficeData,
  type OfficeSceneApi,
} from "@/components/pixel-office"

/* ------------------------------------------------------------------ */
/* layout constants                                                    */
/* ------------------------------------------------------------------ */

const MAX_CLIENTS = 24
const MAX_CLIENTS_PER_DESK = 4
const GOLD = "#e9b95c"

/* ------------------------------------------------------------------ */
/* types                                                               */
/* ------------------------------------------------------------------ */

interface HistoryPoint {
  t: number
  online: number
  tasks?: number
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

function clientGender(user: MonitoringUser) {
  return genderForName(clientName(user) || user.email || "")
}

/* ------------------------------------------------------------------ */
/* tooltip                                                             */
/* ------------------------------------------------------------------ */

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
      const gender = clientGender(user)
      return {
        title: clientName(user),
        subtitle: user.email,
        color: desk.def.color,
        rows: [
          { label: "جنسیت", value: genderLabel(gender) },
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

  if (key.startsWith("ambient:")) {
    const index = Number(key.slice(8))
    return {
      title: index === 1 ? "همکار دفتر" : "پیک اداری",
      subtitle: "کارمند تشریفاتی صحنه · دادهٔ واقعی نیست",
      color: "#94a3b8",
      rows: [
        { label: "نقش", value: "کارمند داخلی" },
        { label: "وضعیت", value: "در حال رفت‌وآمد در دفتر" },
        { label: "توضیح", value: "برای زنده‌بودن صحنه؛ جزو کاربران آنلاین نیست" },
      ],
    }
  }

  return null
}

/* ------------------------------------------------------------------ */
/* HUD mini bar                                                        */
/* ------------------------------------------------------------------ */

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
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{ width: `${Math.max(3, Math.min(100, percent))}%`, backgroundColor: tone }}
        />
      </div>
      <p className="mt-0.5 text-[8.5px] text-slate-600">{hint}</p>
    </div>
  )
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
      brokerDown: monitor?.live?.ok === false,
    }
  }, [issues, issuesByProduct, monitor, online, onlineCount, system, tasksByProduct])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let scene: OfficeSceneApi | null = null
    try {
      scene = buildOfficeScene(host, (payload) => setHover(payload))
      sceneRef.current = scene
      scene.update(data)
    } catch (error) {
      console.error("pixel office scene failed", error)
      setSceneError("مرورگر شما از صحنهٔ پیکسلی پشتیبانی نمی‌کند.")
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
  const totalVisitors = data.desks.reduce((total, desk) => total + desk.clients.length + desk.hidden.length, 0)

  return (
    <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#04070f] text-white shadow-[0_30px_90px_-60px_rgba(0,0,0,0.95)]">
      <div className="relative">
        <div
          ref={hostRef}
          dir="ltr"
          className="relative aspect-[840/564] min-h-[420px] w-full overflow-hidden"
          style={{ background: "linear-gradient(180deg, #cfe9fb 0%, #eef8ff 36%, #f6efe1 36%, #f6efe1 100%)" }}
          onMouseLeave={() => setHover(null)}
        >
          {sceneError ? (
            <div className="absolute inset-0 z-20 flex items-center justify-center px-6 text-center">
              <p className="max-w-sm text-xs leading-6 text-slate-500">{sceneError}</p>
            </div>
          ) : null}

          {/* live hint + HUD toggle */}
          <div className="absolute right-4 top-4 z-30 flex items-center gap-2" dir="rtl">
            {showHud ? (
              <span className="hidden items-center gap-1.5 rounded-md border border-white/20 bg-[#0b2b4a]/85 px-2.5 py-1 text-[9.5px] text-slate-100 shadow-sm backdrop-blur-md md:inline-flex">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-70" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
                </span>
                دفتر زنده · {faNum(totalVisitors)} مراجع حاضر
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => setShowHud((value) => !value)}
              className="pointer-events-auto inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/20 bg-[#0b2b4a]/85 text-slate-100 shadow-sm backdrop-blur-md transition hover:border-white/40 hover:bg-[#123d66]"
              title={showHud ? "پنهان کردن پنل‌ها" : "نمایش پنل‌ها"}
            >
              {showHud ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            </button>
          </div>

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

        {showHud ? (
          <div
            className="flex flex-col gap-2.5 border-t border-white/[0.08] bg-[#050a15] px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between"
            dir="rtl"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[9.5px] text-slate-300">
                <span className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-sm bg-sky-500" /> کاربر آنلاین
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-sm bg-indigo-500" /> کارمند محصول
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-sm bg-emerald-500" /> مسیر داده
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-sm bg-rose-500" /> هشدار
                </span>
              </div>
              <p className="mt-1 text-[8.5px] leading-4 text-slate-500">
                زنان با حجاب و مردان بدون حجاب از روی نام کاربر تشخیص داده می‌شوند؛ هر مراجع جلوی میز بخش خودش می‌ایستد.
              </p>
            </div>
            <div className="flex w-full items-end gap-4 sm:w-[360px] lg:w-[460px]">
              <MonitorBar
                label="سلامت مغز سیستم"
                value={coreHealthy ? "۱۰۰٪" : system ? "۶۰٪" : "—"}
                percent={coreHealthy ? 100 : system ? 60 : 0}
                tone="#34d399"
                hint="دیتابیس و کش"
              />
              <MonitorBar
                label="ظرفیت ورکر"
                value={`${fa(data.activeWorkers)}/${fa(data.capacity)}`}
                percent={workerPercent}
                tone="#38bdf8"
                hint="اجرای هم‌زمان"
              />
              <MonitorBar
                label="سیگنال / دقیقه"
                value={fa(pulsesValue)}
                percent={Math.min(100, pulsesValue / 2)}
                tone="#818cf8"
                hint="چرخهٔ زمان‌بند"
              />
            </div>
          </div>
        ) : null}
      </div>
    </section>
  )
}
