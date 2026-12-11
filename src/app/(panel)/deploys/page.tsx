"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  Activity,
  CheckCircle2,
  Clock,
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  Loader2,
  Package,
  RefreshCw,
  Rocket,
  TriangleAlert,
  XCircle,
} from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface DeployJob {
  id: number
  name: string
  short: string
  kind: "build" | "deploy" | "other"
  status: string
  conclusion: string | null
  status_label: string
  bucket: string
  current_step: string
  current_step_status: string
  steps_done: number
  steps_total: number
  duration_seconds: number | null
  runner: string
  html_url: string
}

interface DeployRun {
  id: number
  number: number
  attempt: number
  workflow: string
  title: string
  branch: string
  sha: string
  sha_full: string
  event: string
  actor: string
  status: string
  conclusion: string | null
  bucket: string
  status_label: string
  phase: "queued" | "build" | "deploy" | "done"
  phase_label: string
  started_label: string
  started_ago: string
  updated_label: string
  duration_seconds: number | null
  duration_label: string
  html_url: string
  current_job: string
  current_step: string
  steps_done: number
  steps_total: number
  jobs: DeployJob[]
  deploy_jobs: DeployJob[]
  build_jobs: DeployJob[]
  deployed: boolean
  is_active: boolean
}

interface DeployKpis {
  active: number
  building: number
  deploying: number
  last_success: DeployRun | null
  last_deploy: DeployRun | null
  last_failure: DeployRun | null
  recent_total: number
  recent_success: number
  recent_failed: number
  success_rate: number | null
  avg_duration_label: string
}

interface DeploySnapshot {
  ok: boolean
  error: string
  stale: boolean
  repo: string
  generated_at: string
  generated_label: string
  runs: DeployRun[]
  active: DeployRun[]
  kpis: DeployKpis
}

type FilterKey = "all" | "running" | "success" | "failure" | "cancelled"

const REFRESH_INTERVAL_MS = 10_000

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "همه" },
  { key: "running", label: "در حال اجرا" },
  { key: "success", label: "موفق" },
  { key: "failure", label: "ناموفق" },
  { key: "cancelled", label: "لغو شده" },
]

const PHASE_STYLES: Record<DeployRun["phase"], string> = {
  queued: "border-slate-200 bg-slate-50 text-slate-600",
  build: "border-indigo-200 bg-indigo-50 text-indigo-700",
  deploy: "border-amber-200 bg-amber-50 text-amber-700",
  done: "border-slate-200 bg-slate-50 text-slate-500",
}

const BUCKET_STYLES: Record<string, string> = {
  success: "border-emerald-200 bg-emerald-50 text-emerald-700",
  failure: "border-rose-200 bg-rose-50 text-rose-700",
  cancelled: "border-slate-200 bg-slate-100 text-slate-600",
  skipped: "border-slate-200 bg-slate-100 text-slate-600",
  running: "border-indigo-200 bg-indigo-50 text-indigo-700",
  queued: "border-slate-200 bg-slate-100 text-slate-600",
  other: "border-slate-200 bg-slate-100 text-slate-600",
}

const EVENT_LABELS: Record<string, string> = {
  push: "پوش",
  workflow_dispatch: "اجرای دستی",
  schedule: "زمان‌بندی",
  pull_request: "پول‌ریکوئست",
  repository_dispatch: "دیسپچ",
}

function fa(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return "—"
  return String(value).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)])
}

function formatTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("fa-IR", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(new Date(iso))
  } catch {
    return ""
  }
}

function extractError(error: unknown): string {
  const data = (error as { response?: { data?: unknown } })?.response?.data
  if (typeof data === "string") return data
  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>
    if (typeof record.detail === "string") return record.detail
    for (const value of Object.values(record)) {
      if (typeof value === "string") return value
    }
  }
  const message = (error as { message?: string })?.message
  return message || "خطای نامشخص در دریافت وضعیت دیپلوی‌ها"
}

function StatusChip({ run }: { run: DeployRun }) {
  const bucket = run.is_active ? "running" : run.bucket
  const Icon =
    bucket === "success"
      ? CheckCircle2
      : bucket === "failure"
        ? XCircle
        : bucket === "running"
          ? Loader2
          : Activity
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
        BUCKET_STYLES[bucket] ?? BUCKET_STYLES.other,
      )}
    >
      <Icon className={cn("h-3 w-3", bucket === "running" && "animate-spin")} />
      {run.status_label}
    </span>
  )
}

function JobChip({ job }: { job: DeployJob }) {
  const Icon =
    job.bucket === "success"
      ? CheckCircle2
      : job.bucket === "failure"
        ? XCircle
        : job.status === "in_progress"
          ? Loader2
          : Clock
  return (
    <span
      title={`${job.name} — ${job.status_label}${job.current_step ? ` / ${job.current_step}` : ""}`}
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium",
        BUCKET_STYLES[job.bucket] ?? BUCKET_STYLES.other,
      )}
    >
      <Icon className={cn("h-2.5 w-2.5", job.status === "in_progress" && "animate-spin")} />
      {job.kind === "deploy" ? <Rocket className="h-2.5 w-2.5" /> : null}
      {job.short || job.name}
    </span>
  )
}

function ActiveCard({ run }: { run: DeployRun }) {
  const pct =
    run.steps_total > 0 ? Math.round((run.steps_done / run.steps_total) * 100) : null
  return (
    <div className="rounded-2xl border border-indigo-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold",
              PHASE_STYLES[run.phase],
            )}
          >
            {run.phase === "deploy" ? (
              <Rocket className="h-3 w-3" />
            ) : run.phase === "build" ? (
              <Package className="h-3 w-3" />
            ) : (
              <Clock className="h-3 w-3" />
            )}
            {run.phase_label}
          </span>
          <span className="text-sm font-bold text-slate-800">#{fa(run.number)}</span>
          <span className="text-[11px] text-slate-400">{run.workflow}</span>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <Clock className="h-3 w-3" />
          {run.duration_label}
        </div>
      </div>

      <p className="mt-2 line-clamp-2 text-sm font-medium text-slate-700" title={run.title}>
        {run.title || "بدون پیام کامیت"}
      </p>

      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1">
          <GitBranch className="h-3 w-3" />
          {run.branch}
        </span>
        <span className="inline-flex items-center gap-1 font-mono" dir="ltr">
          <GitCommitHorizontal className="h-3 w-3" />
          {run.sha}
        </span>
        <span>{EVENT_LABELS[run.event] ?? run.event}</span>
        <span>{run.actor}</span>
      </div>

      {run.current_job ? (
        <div className="mt-3 rounded-xl bg-slate-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-medium text-slate-700">{run.current_job}</span>
            <span className="text-slate-500">
              {run.current_step || "در انتظار مرحله بعد"}
              {pct !== null ? ` — ${fa(pct)}٪` : ""}
            </span>
          </div>
          {pct !== null ? (
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className={cn(
                  "h-full rounded-full transition-all",
                  run.phase === "deploy" ? "bg-amber-500" : "bg-indigo-500",
                )}
                style={{ width: `${pct}%` }}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="mt-3 flex items-center justify-between">
        <div className="flex flex-wrap gap-1">
          {run.jobs.slice(0, 6).map((job) => (
            <JobChip key={job.id} job={job} />
          ))}
        </div>
        <a
          href={run.html_url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-800"
        >
          لاگ زنده
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  )
}

function KpiCard({
  label,
  value,
  hint,
  tone,
  icon,
}: {
  label: string
  value: string
  hint?: string
  tone: "emerald" | "indigo" | "amber" | "slate" | "rose"
  icon: React.ReactNode
}) {
  const tones: Record<string, string> = {
    emerald: "border-emerald-200 bg-emerald-50 text-emerald-900",
    indigo: "border-indigo-200 bg-indigo-50 text-indigo-900",
    amber: "border-amber-200 bg-amber-50 text-amber-900",
    slate: "border-slate-200 bg-white text-slate-900",
    rose: "border-rose-200 bg-rose-50 text-rose-900",
  }
  return (
    <div className={cn("rounded-2xl border p-4", tones[tone])}>
      <div className="flex items-center gap-1.5 text-xs font-medium opacity-80">
        {icon}
        {label}
      </div>
      <p className="mt-1 text-2xl font-bold">{value}</p>
      {hint ? <p className="mt-1 truncate text-[11px] opacity-70">{hint}</p> : null}
    </div>
  )
}

export default function DeploysPage() {
  const [snapshot, setSnapshot] = useState<DeploySnapshot | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [error, setError] = useState("")
  const [auto, setAuto] = useState(true)
  const [filter, setFilter] = useState<FilterKey>("all")

  const load = useCallback(async (manual = false) => {
    if (manual) setIsRefreshing(true)
    try {
      const response = await api.get<DeploySnapshot>("/staff/deploys/", {
        params: manual ? { refresh: 1 } : undefined,
      })
      setSnapshot(response.data)
      setError(response.data?.ok === false && response.data?.error ? response.data.error : "")
    } catch (caught) {
      setError(extractError(caught))
    } finally {
      setIsLoading(false)
      setIsRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!auto) return
    const timer = setInterval(() => void load(), REFRESH_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [auto, load])

  const runs = useMemo(() => {
    const all = snapshot?.runs ?? []
    if (filter === "all") return all
    if (filter === "running") return all.filter((run) => run.is_active)
    return all.filter((run) => !run.is_active && run.bucket === filter)
  }, [snapshot, filter])

  const kpis = snapshot?.kpis
  const active = snapshot?.active ?? []

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between md:p-5">
        <div>
          <p className="flex items-center gap-2 text-sm font-bold text-slate-800">
            <Rocket className="h-4 w-4 text-indigo-600" />
            وضعیت دیپلوی‌ها و بیلدها
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            دادهٔ زندهٔ GitHub Actions روی مخزن{" "}
            <span className="font-mono" dir="ltr">
              {snapshot?.repo ?? "haioco/ai-paas"}
            </span>
            {snapshot?.generated_label ? ` — ${snapshot.generated_label}` : ""}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAuto((value) => !value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors",
              auto
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-slate-200 bg-white text-slate-500",
            )}
          >
            <Activity className={cn("h-3.5 w-3.5", auto && "animate-pulse")} />
            {auto
              ? `به‌روزرسانی خودکار (${REFRESH_INTERVAL_MS / 1000} ثانیه)`
              : "به‌روزرسانی خودکار خاموش"}
          </button>
          <Button
            variant="outline"
            size="sm"
            className="gap-2"
            onClick={() => void load(true)}
            disabled={isRefreshing}
          >
            <RefreshCw className={cn("h-4 w-4", isRefreshing && "animate-spin")} />
            بروزرسانی
          </Button>
        </div>
      </div>

      {error ? (
        <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">
              {snapshot?.stale
                ? "ارتباط با GitHub برقرار نشد؛ آخرین وضعیت ذخیره‌شده نمایش داده می‌شود."
                : "دریافت وضعیت از GitHub ناموفق بود."}
            </p>
            <p className="mt-1 text-[11px] opacity-80">{error}</p>
          </div>
        </div>
      ) : null}

      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="در حال اجرا"
          value={fa(kpis?.active ?? 0)}
          hint={`${fa(kpis?.building ?? 0)} بیلد / ${fa(kpis?.deploying ?? 0)} دیپلوی`}
          tone={(kpis?.active ?? 0) > 0 ? "indigo" : "slate"}
          icon={<Loader2 className="h-3.5 w-3.5" />}
        />
        <KpiCard
          label="نرخ موفقیت ۲۴ ساعت"
          value={kpis?.success_rate === null || kpis?.success_rate === undefined ? "—" : `${fa(kpis.success_rate)}٪`}
          hint={`${fa(kpis?.recent_success ?? 0)} موفق از ${fa(kpis?.recent_total ?? 0)} اجرا`}
          tone="emerald"
          icon={<CheckCircle2 className="h-3.5 w-3.5" />}
        />
        <KpiCard
          label="آخرین دیپلوی موفق"
          value={kpis?.last_deploy ? `#${fa(kpis.last_deploy.number)}` : "—"}
          hint={kpis?.last_deploy ? `${kpis.last_deploy.started_ago} — ${kpis.last_deploy.sha}` : "هنوز دیپلویی ثبت نشده"}
          tone="amber"
          icon={<Rocket className="h-3.5 w-3.5" />}
        />
        <KpiCard
          label="میانگین زمان اجرا"
          value={kpis?.avg_duration_label ?? "—"}
          hint={
            kpis?.last_failure
              ? `آخرین خطا: #${fa(kpis.last_failure.number)} — ${kpis.last_failure.started_ago}`
              : "بدون خطای اخیر"
          }
          tone={kpis?.last_failure ? "rose" : "slate"}
          icon={<Clock className="h-3.5 w-3.5" />}
        />
      </div>

      {isLoading ? (
        <div className="flex min-h-40 items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-col items-center gap-2 text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            <p className="text-xs">در حال دریافت وضعیت از GitHub...</p>
          </div>
        </div>
      ) : (
        <>
          {/* Active runs */}
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-600">
              <Activity className="h-3.5 w-3.5 text-indigo-600" />
              همین حالا
              {active.length ? (
                <span className="rounded-full bg-indigo-100 px-1.5 text-[10px] font-bold text-indigo-700">
                  {fa(active.length)}
                </span>
              ) : null}
            </p>
            {active.length ? (
              <div className="grid gap-3 lg:grid-cols-2">
                {active.map((run) => (
                  <ActiveCard key={run.id} run={run} />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
                هیچ بیلد یا دیپلویی در حال اجرا نیست.
              </div>
            )}
          </div>

          {/* History */}
          <div className="rounded-2xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4">
              <p className="text-xs font-bold text-slate-600">تاریخچهٔ اجراها</p>
              <div className="flex flex-wrap gap-1">
                {FILTERS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setFilter(item.key)}
                    className={cn(
                      "rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors",
                      filter === item.key
                        ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                        : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {runs.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">موردی برای نمایش نیست.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {runs.map((run) => (
                  <div
                    key={run.id}
                    className={cn(
                      "flex flex-col gap-2 p-3.5 transition-colors hover:bg-slate-50/70 md:flex-row md:items-center",
                      run.is_active && "bg-indigo-50/30",
                    )}
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusChip run={run} />
                        <span
                          className={cn(
                            "rounded-full border px-1.5 py-0.5 text-[10px]",
                            PHASE_STYLES[run.phase],
                          )}
                        >
                          {run.phase_label}
                        </span>
                        <span className="text-[11px] font-bold text-slate-700">
                          #{fa(run.number)}
                        </span>
                        <span className="text-[11px] text-slate-400">{run.workflow}</span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                          {EVENT_LABELS[run.event] ?? run.event}
                        </span>
                      </div>
                      <p className="truncate text-xs text-slate-700" title={run.title}>
                        <span className="font-mono text-[10px] text-slate-400" dir="ltr">
                          {run.sha}
                        </span>{" "}
                        {run.title || "بدون پیام کامیت"}
                      </p>
                      {run.is_active && run.current_job ? (
                        <p className="truncate text-[11px] text-indigo-700">
                          {run.current_job}
                          {run.current_step ? ` — ${run.current_step}` : ""}
                        </p>
                      ) : null}
                      <div className="flex flex-wrap gap-1">
                        {run.jobs.slice(0, 8).map((job) => (
                          <JobChip key={job.id} job={job} />
                        ))}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-3 text-[11px] text-slate-500 md:flex-col md:items-end md:gap-1">
                      <span className="inline-flex items-center gap-1">
                        <GitBranch className="h-3 w-3" />
                        {run.branch}
                      </span>
                      <span title={run.started_label}>{run.started_ago}</span>
                      <span className="font-medium text-slate-600">{run.duration_label}</span>
                      <a
                        href={run.html_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:text-indigo-800"
                      >
                        لاگ
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
        <CheckCircle2 className="h-3.5 w-3.5" />
        منبع داده: GitHub Actions API — هر {REFRESH_INTERVAL_MS / 1000} ثانیه به‌روزرسانی می‌شود.
      </p>
    </div>
  )
}
