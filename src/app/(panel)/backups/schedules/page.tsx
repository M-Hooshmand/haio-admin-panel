"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ArrowRight, Loader2, RefreshCw, Search } from "lucide-react"

import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

type PlanOption = {
  code: string
  name: string
  interval_minutes: number
  is_active: boolean
  included_with_paid_plan: boolean
}

type PolicyInfo = {
  id: string
  status: string
  plan_code: string
  interval_minutes: number
  next_run_at: string | null
  paid_until: string | null
  mode: string
}

type ServiceInfo = {
  kind: string
  id: string
  name: string
  detail: string
  status: string
  node: string
  ip_address: string
}

type ScheduleRow = {
  service: ServiceInfo
  organization: { id: string; name: string }
  owner: { email: string }
  policy: PolicyInfo | null
}

type ScheduleResponse = {
  items: ScheduleRow[]
  plans: PlanOption[]
  counts: Record<string, number>
  service_kind: string
  page: number
  page_size: number
  total: number
}

const KINDS: { key: string; label: string }[] = [
  { key: "flash_vm", label: "سرورهای هایوفلش" },
  { key: "wordpress_site", label: "هاست وردپرس" },
  { key: "android_device", label: "اندروید ابری" },
  { key: "paas_app", label: "سرویس‌های PaaS" },
]

const FREQUENCY_LABELS: Record<number, string> = {
  60: "هر ساعت",
  180: "هر ۳ ساعت",
  360: "هر ۶ ساعت",
  720: "هر ۱۲ ساعت",
  1440: "روزانه",
  10080: "هفتگی",
  43200: "ماهانه",
}

const MODES: { key: string; label: string; hint: string }[] = [
  { key: "incremental", label: "افزایشی", hint: "فقط تغییرات" },
  { key: "full", label: "کامل", hint: "کل سرویس" },
]

function frequencyLabel(minutes: number | null | undefined): string {
  if (!minutes) return "—"
  return FREQUENCY_LABELS[minutes] ?? `هر ${minutes} دقیقه`
}

function modeLabel(mode: string | undefined): string {
  return MODES.find((m) => m.key === mode)?.label ?? "افزایشی"
}

export default function BackupSchedulesPage() {
  const [kind, setKind] = useState("flash_vm")
  const [data, setData] = useState<ScheduleResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [saving, setSaving] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [choice, setChoice] = useState<Record<string, string>>({})
  const [modeChoice, setModeChoice] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.get<ScheduleResponse>("/panel/backups/schedules/", {
        params: { page, search: search || undefined, service_kind: kind },
      })
      setData(res.data)
      setChoice((prev) => {
        const next = { ...prev }
        for (const item of res.data.items) {
          if (!next[item.service.id]) {
            next[item.service.id] = item.policy?.plan_code ?? "m1"
          }
        }
        return next
      })
      setModeChoice((prev) => {
        const next = { ...prev }
        for (const item of res.data.items) {
          if (!next[item.service.id]) {
            next[item.service.id] = item.policy?.mode ?? "incremental"
          }
        }
        return next
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در دریافت زمان‌بندی‌ها")
    } finally {
      setLoading(false)
    }
  }, [page, search, kind])

  useEffect(() => {
    void load()
  }, [load])

  async function save(row: ScheduleRow, enabled = true) {
    const code = choice[row.service.id] ?? row.policy?.plan_code ?? "m1"
    const mode = modeChoice[row.service.id] ?? row.policy?.mode ?? "incremental"
    setSaving(row.service.id)
    setNotice(null)
    try {
      await api.post("/panel/backups/schedules/", {
        service_kind: row.service.kind,
        service_id: row.service.id,
        plan_code: code,
        mode,
        enabled,
      })
      setNotice(
        enabled
          ? `«${row.service.name}» روی «${frequencyLabel(
              data?.plans.find((p) => p.code === code)?.interval_minutes ?? 0,
            )}» و حالت «${modeLabel(mode)}» ذخیره شد؛ اجرای بعدی تا ۲ دقیقهٔ آینده.`
          : `بکاپ «${row.service.name}» متوقف شد.`,
      )
      void load()
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "ذخیرهٔ زمان‌بندی ناموفق بود")
    } finally {
      setSaving(null)
    }
  }

  const plans = data?.plans ?? []
  const counts = data?.counts ?? {}
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1
  const currentKindLabel = useMemo(
    () => KINDS.find((k) => k.key === kind)?.label ?? "",
    [kind],
  )

  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold">تنظیمات زمان‌بندی بکاپ</h1>
          <p className="text-xs text-muted-foreground">
            برای هر سرویس، فرکانس و نوع نسخه (افزایشی یا کامل) را دستی تعیین کن؛ تغییر
            بدون فاکتور و بلافاصله اعمال می‌شود.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/backups"
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 hover:bg-slate-50"
          >
            <ArrowRight className="h-4 w-4" />
            اجراها
          </Link>
          <Link
            href="/backups/services"
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 hover:bg-slate-50"
          >
            سرویس‌ها
          </Link>
          <Button variant="ghost" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {KINDS.map((item) => (
          <button
            key={item.key}
            onClick={() => {
              setKind(item.key)
              setPage(1)
            }}
            className={cn(
              "rounded-md border px-3 py-1.5 text-sm",
              kind === item.key
                ? "border-primary bg-primary/10 font-medium text-primary"
                : "bg-background text-muted-foreground hover:bg-muted",
            )}
          >
            {item.label}
            <span className="ms-2 text-xs text-muted-foreground">
              {counts[item.key] ?? 0}
            </span>
          </button>
        ))}
      </div>

      <div className="relative">
        <Search className="absolute start-2 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => {
            setPage(1)
            setSearch(e.target.value)
          }}
          placeholder={`جست‌وجو در ${currentKindLabel}`}
          className="w-72 ps-8"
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

      <div className="rounded-lg border bg-card">
        <div className="border-b px-4 py-3 text-sm font-semibold">سرویس‌ها</div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-start font-medium">سرویس</th>
                  <th className="px-3 py-2 text-start font-medium">مشتری</th>
                  <th className="px-3 py-2 text-start font-medium">زمان‌بندی فعلی</th>
                  <th className="px-3 py-2 text-start font-medium">اجرای بعدی</th>
                  <th className="px-3 py-2 text-start font-medium">فرکانس</th>
                  <th className="px-3 py-2 text-start font-medium">نوع نسخه</th>
                  <th className="px-3 py-2 text-end font-medium">اقدام</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-muted-foreground">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                    </td>
                  </tr>
                )}
                {!loading && data?.items.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-muted-foreground">
                      سرویسی پیدا نشد.
                    </td>
                  </tr>
                )}
                {!loading &&
                  data?.items.map((row) => {
                    const paused = row.policy?.status !== "active"
                    return (
                      <tr key={row.service.id} className="border-t">
                        <td className="px-3 py-2">
                          <div className="font-medium">{row.service.name}</div>
                          <div className="text-xs text-muted-foreground" dir="ltr">
                            {row.service.detail}
                            {row.service.node ? ` · ${row.service.node}` : ""}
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
                              <div>
                                {frequencyLabel(row.policy.interval_minutes)} ·{" "}
                                {modeLabel(row.policy.mode)}
                              </div>
                              {paused && <span className="text-destructive">متوقف</span>}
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
                            value={choice[row.service.id] ?? row.policy?.plan_code ?? "m1"}
                            onChange={(e) =>
                              setChoice((prev) => ({
                                ...prev,
                                [row.service.id]: e.target.value,
                              }))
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
                          <select
                            value={
                              modeChoice[row.service.id] ??
                              row.policy?.mode ??
                              "incremental"
                            }
                            onChange={(e) =>
                              setModeChoice((prev) => ({
                                ...prev,
                                [row.service.id]: e.target.value,
                              }))
                            }
                            className="h-9 rounded-md border bg-background px-2 text-sm"
                          >
                            {MODES.map((mode) => (
                              <option key={mode.key} value={mode.key}>
                                {mode.label} ({mode.hint})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              size="sm"
                              disabled={saving === row.service.id}
                              onClick={() => void save(row, true)}
                            >
                              ذخیره
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={saving === row.service.id}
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
