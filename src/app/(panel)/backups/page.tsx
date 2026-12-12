"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import {
  CalendarClock,
  CloudUpload,
  Database,
  HardDrive,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
} from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

interface BackupRow {
  id: string
  created_at: string
  size_bytes: number
  size_display: string
  status: string
  trigger: string
  error: string
  artifact_id: string | null
  can_restore: boolean
  service_kind: string
  service: { kind: string; id: string; name: string; detail: string }
  vm: { id: string; name: string; microvm_id: string; ip_address: string; node: string }
  organization: { id: string; name: string }
  owner: { email: string; name: string }
  plan: string
}

interface BackupResponse {
  items: BackupRow[]
  page: number
  page_size: number
  total: number
  stats: {
    artifacts: number
    total_bytes: number
    policies: { active: number; total: number }
    jobs: { running: number; failed_24h: number }
    storage_free_bytes: number | null
    by_kind?: Record<string, { artifacts: number; bytes: number; policies: number }>
  }
}

const STATUS_LABELS: Record<string, string> = {
  queued: "در صف",
  snapshotting: "آماده‌سازی",
  transferring: "انتقال",
  verifying: "بررسی صحت",
  completed: "موفق",
  failed: "ناموفق",
  canceled: "لغو‌شده",
}

const PRODUCT_LABELS: Record<string, string> = {
  flash_vm: "هایوفلش",
  wordpress_site: "وردپرس",
  android_device: "اندروید ابری",
  paas_app: "PaaS",
}

const PRODUCT_ORDER = ["flash_vm", "wordpress_site", "android_device", "paas_app"]

const PRODUCT_STYLES: Record<string, string> = {
  flash_vm: "bg-sky-500/10 text-sky-600",
  wordpress_site: "bg-indigo-500/10 text-indigo-600",
  android_device: "bg-emerald-500/10 text-emerald-600",
  paas_app: "bg-amber-500/10 text-amber-600",
}

const STATUS_STYLES: Record<string, string> = {
  completed: "bg-emerald-500/10 text-emerald-600",
  failed: "bg-destructive/10 text-destructive",
  canceled: "bg-muted text-muted-foreground",
}

interface PlanOption {
  code: string
  name: string
  interval_minutes: number
  retention_count: number
  included_with_paid_plan: boolean
  is_active: boolean
}

interface ScheduleRow {
  vm: {
    id: string
    name: string
    microvm_id: string
    ip_address: string
    status: string
    node: string
  }
  organization: { id: string; name: string }
  owner: { email: string }
  policy: {
    status: string
    plan_code: string
    plan_name: string
    interval_minutes: number
    retention_count: number
    next_run_at: string | null
    paid_until: string | null
  } | null
}

interface ScheduleResponse {
  items: ScheduleRow[]
  plans: PlanOption[]
  page: number
  page_size: number
  total: number
}

const FREQUENCY_LABELS: Record<number, string> = {
  60: "هر ساعت",
  180: "هر ۳ ساعت",
  360: "هر ۶ ساعت",
  720: "هر ۱۲ ساعت",
  1440: "روزانه",
  10080: "هفتگی",
  43200: "ماهانه",
}

function frequencyLabel(minutes: number): string {
  return FREQUENCY_LABELS[minutes] ?? `هر ${minutes} دقیقه`
}

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "0 B"
  const units = ["B", "KB", "MB", "GB", "TB"]
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / 1024 ** i).toFixed(1)} ${units[i]}`
}

function Stat({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode
  label: string
  value: string
  hint?: string
}) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className="mt-2 text-xl font-semibold">{value}</div>
      {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
    </div>
  )
}

function SchedulePanel() {
  const [data, setData] = useState<ScheduleResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [saving, setSaving] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [choice, setChoice] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.get<ScheduleResponse>("/panel/backups/schedules/", {
        params: { page, search: search || undefined },
      })
      setData(res.data)
      setChoice((prev) => {
        const next = { ...prev }
        for (const item of res.data.items) {
          if (!next[item.vm.id]) {
            next[item.vm.id] = item.policy?.plan_code ?? "m1"
          }
        }
        return next
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در دریافت زمان‌بندی‌ها")
    } finally {
      setLoading(false)
    }
  }, [page, search])

  useEffect(() => {
    void load()
  }, [load])

  async function save(row: ScheduleRow, enabled = true) {
    const code = choice[row.vm.id] ?? row.policy?.plan_code ?? "m1"
    setSaving(row.vm.id)
    setNotice(null)
    try {
      await api.post("/panel/backups/schedules/", {
        vm_id: row.vm.id,
        plan_code: code,
        enabled,
      })
      setNotice(
        enabled
          ? `زمان‌بندی ${row.vm.name} روی «${frequencyLabel(
              data?.plans.find((p) => p.code === code)?.interval_minutes ?? 0,
            )}» ذخیره شد؛ اجرای بعدی تا ۲ دقیقهٔ آینده.`
          : `بکاپ ${row.vm.name} متوقف شد.`,
      )
      void load()
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "ذخیرهٔ زمان‌بندی ناموفق بود")
    } finally {
      setSaving(null)
    }
  }

  const plans = data?.plans ?? []
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1

  return (
    <div className="space-y-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">زمان‌بندی بکاپ هر سرویس</h2>
          <p className="text-xs text-muted-foreground">
            فرکانس هر ماشین را دستی انتخاب کن؛ تغییر بدون فاکتور و بلافاصله اعمال می‌شود.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
        </Button>
      </div>

      <div className="relative">
        <Search className="absolute start-2 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => {
            setPage(1)
            setSearch(e.target.value)
          }}
          placeholder="جست‌وجوی ماشین، سازمان یا ایمیل"
          className="w-64 ps-8"
        />
      </div>

      {notice && (
        <div className="rounded-md border bg-muted/50 px-3 py-2 text-sm">{notice}</div>
      )}
      {error && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-start font-medium">محصول</th>
              <th className="px-3 py-2 text-start font-medium">ماشین</th>
              <th className="px-3 py-2 text-start font-medium">مشتری</th>
              <th className="px-3 py-2 text-start font-medium">زمان‌بندی فعلی</th>
              <th className="px-3 py-2 text-start font-medium">اجرای بعدی</th>
              <th className="px-3 py-2 text-start font-medium">تغییر فرکانس</th>
              <th className="px-3 py-2 text-end font-medium">اقدام</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </td>
              </tr>
            )}
            {!loading && data?.items.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">
                  ماشینی پیدا نشد.
                </td>
              </tr>
            )}
            {!loading &&
              data?.items.map((row) => {
                const paused = row.policy?.status !== "active"
                return (
                  <tr key={row.vm.id} className="border-t">
                    <td className="px-3 py-2">
                      <div className="font-medium">{row.vm.name}</div>
                      <div className="text-xs text-muted-foreground" dir="ltr">
                        {row.vm.microvm_id} · {row.vm.node}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      <div>{row.organization.name}</div>
                      <div className="text-muted-foreground" dir="ltr">
                        {row.owner.email}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {row.policy ? (
                        <>
                          <div>{frequencyLabel(row.policy.interval_minutes)}</div>
                          {paused && (
                            <span className="text-destructive">متوقف</span>
                          )}
                          {row.policy.paid_until && (
                            <div className="text-muted-foreground">
                              پرداختی تا{" "}
                              {new Date(row.policy.paid_until).toLocaleDateString("fa-IR")}
                            </div>
                          )}
                        </>
                      ) : (
                        <span className="text-muted-foreground">بدون سیاست</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">
                      {row.policy?.next_run_at
                        ? new Date(row.policy.next_run_at).toLocaleString("fa-IR")
                        : "—"}
                    </td>
                    <td className="px-3 py-2">
                      <select
                        value={choice[row.vm.id] ?? row.policy?.plan_code ?? "m1"}
                        onChange={(e) =>
                          setChoice((prev) => ({ ...prev, [row.vm.id]: e.target.value }))
                        }
                        className="h-9 rounded-md border bg-background px-2 text-sm"
                      >
                        {plans.map((plan) => (
                          <option key={plan.code} value={plan.code}>
                            {frequencyLabel(plan.interval_minutes)}
                            {plan.is_active ? "" : " (بازنشسته)"}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          disabled={saving === row.vm.id}
                          onClick={() => void save(row, true)}
                        >
                          ذخیره
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={saving === row.vm.id}
                          onClick={() => void save(row, paused)}
                        >
                          {paused ? "فعال‌سازی" : "توقف"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">
          صفحهٔ {page} از {pages} · {data?.total ?? 0} سرویس
        </span>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => p - 1)}
          >
            قبلی
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={page >= pages || loading}
            onClick={() => setPage((p) => p + 1)}
          >
            بعدی
          </Button>
        </div>
      </div>
    </div>
  )
}

export default function BackupsPage() {
  const [data, setData] = useState<BackupResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState("")
  const [serviceKind, setServiceKind] = useState("")
  const [search, setSearch] = useState("")
  const [acting, setActing] = useState<string | null>(null)
  const [restoreRow, setRestoreRow] = useState<BackupRow | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [showSchedule, setShowSchedule] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.get<BackupResponse>("/panel/backups/", {
        params: {
          page,
          status: status || undefined,
          service_kind: serviceKind || undefined,
          search: search || undefined,
        },
      })
      setData(res.data)
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در دریافت فهرست بکاپ‌ها")
    } finally {
      setLoading(false)
    }
  }, [page, status, serviceKind, search])

  useEffect(() => {
    void load()
  }, [load])

  async function runBackup(row: BackupRow) {
    setActing(row.id)
    try {
      await api.post("/panel/backups/run/", { vm_id: row.vm.id })
      setNotice(`بکاپ برای ${row.vm.name} در صف اجرا قرار گرفت.`)
      void load()
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "درخواست بکاپ ناموفق بود")
    } finally {
      setActing(null)
    }
  }

  async function confirmRestore() {
    if (!restoreRow?.artifact_id) return
    setActing(restoreRow.id)
    try {
      await api.post("/panel/backups/restore/", { artifact_id: restoreRow.artifact_id })
      setNotice(`بازیابی ${restoreRow.vm.name} آغاز شد.`)
      setRestoreRow(null)
      void load()
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "بازیابی ناموفق بود")
    } finally {
      setActing(null)
    }
  }

  const stats = data?.stats
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">بکاپ‌های ابری</h1>
          <p className="text-sm text-muted-foreground">
            نسخه‌های ذخیره‌شده روی سرور بکاپ، وضعیت صف و بازیابی ماشین‌ها
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={cn("me-1 h-4 w-4", loading && "animate-spin")} />
          به‌روزرسانی
        </Button>
        <Button
          variant={showSchedule ? "primary" : "outline"}
          size="sm"
          onClick={() => setShowSchedule((v) => !v)}
        >
          <CalendarClock className="me-1 h-4 w-4" />
          تنظیمات زمان‌بندی
        </Button>
        <Link href="/backups/services">
          <Button variant="outline" size="sm">
            <Database className="me-1 h-4 w-4" />
            سرویس‌ها
          </Button>
        </Link>
      </div>

      {showSchedule && <SchedulePanel />}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          icon={<Database className="h-4 w-4" />}
          label="نسخه‌های بکاپ"
          value={String(stats?.artifacts ?? "—")}
          hint={`${stats?.policies.active ?? 0} سرویس فعال از ${stats?.policies.total ?? 0}`}
        />
        <Stat
          icon={<HardDrive className="h-4 w-4" />}
          label="حجم ذخیره‌شده"
          value={formatBytes(stats?.total_bytes ?? 0)}
        />
        <Stat
          icon={<CloudUpload className="h-4 w-4" />}
          label="در حال اجرا"
          value={String(stats?.jobs.running ?? 0)}
          hint={`${stats?.jobs.failed_24h ?? 0} خطا`}
        />
        <Stat
          icon={<Server className="h-4 w-4" />}
          label="فضای آزاد سرور بکاپ"
          value={stats?.storage_free_bytes ? formatBytes(stats.storage_free_bytes) : "—"}
        />
      </div>

      {stats?.by_kind && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {PRODUCT_ORDER.map((kind) => {
            const row = stats.by_kind?.[kind]
            if (!row) return null
            return (
              <span
                key={kind}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1",
                  PRODUCT_STYLES[kind] ?? "bg-muted text-muted-foreground",
                )}
              >
                <span className="font-medium">{PRODUCT_LABELS[kind]}</span>
                <span dir="ltr">{row.artifacts} نسخه · {formatBytes(row.bytes)}</span>
              </span>
            )
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="absolute start-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setPage(1)
              setSearch(e.target.value)
            }}
            placeholder="نام ماشین، سازمان یا ایمیل"
            className="w-64 ps-8"
          />
        </div>
        <select
          value={status}
          onChange={(e) => {
            setPage(1)
            setStatus(e.target.value)
          }}
          className="h-9 rounded-md border bg-background px-3 text-sm"
        >
          <option value="">همهٔ وضعیت‌ها</option>
          <option value="active">در حال اجرا</option>
          <option value="failed">ناموفق</option>
        </select>
        <select
          value={serviceKind}
          onChange={(e) => {
            setPage(1)
            setServiceKind(e.target.value)
          }}
          className="h-9 rounded-md border bg-background px-3 text-sm"
        >
          <option value="">همهٔ محصولات</option>
          {PRODUCT_ORDER.map((kind) => (
            <option key={kind} value={kind}>
              {PRODUCT_LABELS[kind]}
            </option>
          ))}
        </select>
        <span className="text-xs text-muted-foreground">{data?.total ?? 0} نتیجه</span>
      </div>

      {notice && (
        <div className="rounded-md border bg-muted/50 px-3 py-2 text-sm">{notice}</div>
      )}
      {error && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-start font-medium">تاریخ</th>
              <th className="px-3 py-2 text-start font-medium">ماشین</th>
              <th className="px-3 py-2 text-start font-medium">مشتری</th>
              <th className="px-3 py-2 text-start font-medium">حجم</th>
              <th className="px-3 py-2 text-start font-medium">پلن</th>
              <th className="px-3 py-2 text-start font-medium">وضعیت</th>
              <th className="px-3 py-2 text-end font-medium">اقدام</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={8} className="px-3 py-10 text-center text-muted-foreground">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </td>
              </tr>
            )}
            {!loading && data?.items.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-10 text-center text-muted-foreground">
                  بکاپی پیدا نشد.
                </td>
              </tr>
            )}
            {!loading &&
              data?.items.map((row) => (
                <tr key={row.id} className="border-t">
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">
                    {new Date(row.created_at).toLocaleString("fa-IR")}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={cn(
                        "inline-flex rounded-full px-2 py-0.5 text-xs",
                        PRODUCT_STYLES[row.service_kind] ?? "bg-muted text-muted-foreground",
                      )}
                    >
                      {PRODUCT_LABELS[row.service_kind] ?? "سایر"}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <div className="font-medium">{row.vm.name}</div>
                    <div className="text-xs text-muted-foreground" dir="ltr">
                      {row.vm.microvm_id} · {row.vm.ip_address || "—"} · {row.vm.node}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div>{row.organization.name}</div>
                    <div className="text-xs text-muted-foreground" dir="ltr">
                      {row.owner.email}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">{row.size_display}</td>
                  <td className="px-3 py-2 text-xs">{row.plan || "—"}</td>
                  <td className="px-3 py-2">
                    <span
                      className={cn(
                        "inline-flex rounded-full px-2 py-0.5 text-xs",
                        STATUS_STYLES[row.status] ?? "bg-muted text-muted-foreground",
                      )}
                    >
                      {STATUS_LABELS[row.status] ?? row.status}
                    </span>
                    {row.status === "failed" && row.error && (
                      <div
                        className="mt-1 max-w-52 truncate text-[11px] text-destructive"
                        title={row.error}
                      >
                        {row.error}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={acting === row.id || row.service_kind !== "flash_vm"}
                        onClick={() => void runBackup(row)}
                        title={
                          row.service_kind === "flash_vm"
                            ? "بکاپ فوری"
                            : "اجرای فوری فعلاً برای سرورهای هایوفلش فعال است"
                        }
                      >
                        <CloudUpload className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={acting === row.id || !row.can_restore}
                        onClick={() => setRestoreRow(row)}
                        title={
                          row.can_restore
                            ? "بازیابی این نسخه"
                            : "این اجرا نسخه‌ای برای بازیابی ندارد"
                        }
                      >
                        <RotateCcw className="me-1 h-3.5 w-3.5" />
                        بازیابی
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">
          صفحهٔ {page} از {pages}
        </span>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => p - 1)}
          >
            قبلی
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={page >= pages || loading}
            onClick={() => setPage((p) => p + 1)}
          >
            بعدی
          </Button>
        </div>
      </div>

      {restoreRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          onClick={() => setRestoreRow(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border bg-card p-5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 className="text-base font-semibold">بازیابی این بکاپ؟</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              ماشین «{restoreRow.vm.name}» متوقف می‌شود، نسخهٔ{" "}
              {new Date(restoreRow.created_at).toLocaleString("fa-IR")} روی دیسک آن
              بازگردانی و دوباره روشن می‌شود. قبل از بازیابی یک نسخهٔ ایمنی گرفته می‌شود.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRestoreRow(null)}>
                انصراف
              </Button>
              <Button
                variant="destructive"
                disabled={acting !== null}
                onClick={() => void confirmRestore()}
              >
                {acting !== null && <Loader2 className="me-1 h-4 w-4 animate-spin" />}
                بازیابی
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
