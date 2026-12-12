"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ArrowLeft, ChevronDown, ChevronLeft, Search } from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

interface ArtifactRow {
  id: string
  created_at: string
  size_bytes: number
  verified: boolean
  engine: string
}

interface ServiceRow {
  id: string
  service_kind: string
  name: string
  detail: string
  organization: { id: string; name: string } | null
  owner_email: string
  plan: { code: string; name: string; interval_minutes: number; retention_count: number } | null
  policy_status: string
  next_run_at: string | null
  backup_count: number
  backups_7d: number
  last_backup_at: string | null
  last_backup_bytes: number
  backups: ArtifactRow[]
  active_job: { id: string; status: string; progress_pct: number } | null
  href: string | null
}

interface ServicesResponse {
  items: ServiceRow[]
  counts: Record<string, number>
  total: number
  page: number
  page_size: number
}

const PRODUCT_LABELS: Record<string, string> = {
  flash_vm: "هایوفلش",
  wordpress_site: "وردپرس",
  android_device: "اندروید ابری",
  paas_app: "PaaS",
}

const PRODUCT_STYLES: Record<string, string> = {
  flash_vm: "bg-sky-500/10 text-sky-600",
  wordpress_site: "bg-indigo-500/10 text-indigo-600",
  android_device: "bg-emerald-500/10 text-emerald-600",
  paas_app: "bg-amber-500/10 text-amber-600",
}

const INTERVAL_LABELS: Record<number, string> = {
  60: "هر ساعت",
  180: "هر ۳ ساعت",
  360: "هر ۶ ساعت",
  720: "هر ۱۲ ساعت",
  1440: "روزانه",
  10080: "هفتگی",
  43200: "ماهانه",
}

function formatBytes(bytes: number | null | undefined): string {
  let size = Number(bytes ?? 0)
  if (!size) return "0 B"
  const units = ["B", "KB", "MB", "GB", "TB"]
  let unit = 0
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024
    unit += 1
  }
  return `${size.toFixed(1)} ${units[unit]}`
}

function formatDate(value: string | null): string {
  if (!value) return "—"
  try {
    return new Intl.DateTimeFormat("fa-IR", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(value))
  } catch {
    return value
  }
}

function intervalLabel(minutes: number | undefined): string {
  if (!minutes) return "—"
  return INTERVAL_LABELS[minutes] ?? `${Math.round(minutes / 1440)} روزه`
}

export default function BackupServicesPage() {
  const [data, setData] = useState<ServicesResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [search, setSearch] = useState("")
  const [kind, setKind] = useState("")
  const [page, setPage] = useState(1)
  const [expanded, setExpanded] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const response = await api.get<ServicesResponse>("/panel/backups/services/", {
        params: { search: search || undefined, service_kind: kind || undefined, page },
      })
      setData(response.data)
    } catch {
      setError("دریافت فهرست سرویس‌ها ناموفق بود.")
    } finally {
      setLoading(false)
    }
  }, [search, kind, page])

  useEffect(() => {
    void load()
  }, [load])

  const pages = useMemo(
    () => (data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1),
    [data],
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">سرویس‌های بکاپ</h1>
          <p className="text-sm text-muted-foreground">
            هر سرویس چند نسخه دارد، آخرین بکاپ چه زمانی بوده و بکاپ بعدی کِی گرفته می‌شود
          </p>
        </div>
        <Link href="/backups">
          <Button variant="outline" size="sm">
            <ArrowLeft className="me-1 h-4 w-4" />
            بازگشت به اجراها
          </Button>
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="absolute start-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => {
              setPage(1)
              setSearch(event.target.value)
            }}
            placeholder="نام سرویس، مشتری یا ایمیل"
            className="w-64 ps-8"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {[{ key: "", label: "همهٔ محصولات" }, ...Object.entries(PRODUCT_LABELS).map(([key, label]) => ({ key, label }))].map(
            (tab) => (
              <button
                key={tab.key || "all"}
                onClick={() => {
                  setPage(1)
                  setKind(tab.key)
                }}
                className={cn(
                  "rounded-md border px-3 py-1.5 text-sm",
                  kind === tab.key
                    ? "border-indigo-500 bg-indigo-50 font-medium text-indigo-700"
                    : "bg-white text-slate-600 hover:bg-slate-50",
                )}
              >
                {tab.label}
                {tab.key ? (
                  <span className="ms-1 text-xs text-slate-400">
                    {data?.counts[tab.key] ?? 0}
                  </span>
                ) : null}
              </button>
            ),
          )}
        </div>
        <span className="text-xs text-muted-foreground">{data?.total ?? 0} سرویس</span>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-start">سرویس</th>
              <th className="px-3 py-2 text-start">محصول</th>
              <th className="px-3 py-2 text-start">مشتری</th>
              <th className="px-3 py-2 text-start">پلن</th>
              <th className="px-3 py-2 text-start">نسخه‌ها</th>
              <th className="px-3 py-2 text-start">آخرین بکاپ</th>
              <th className="px-3 py-2 text-start">بکاپ بعدی</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {(data?.items ?? []).map((row) => {
              const open = expanded === row.id
              return (
                <>
                  <tr key={row.id} className="border-t align-top">
                    <td className="px-3 py-2">
                      <div className="font-medium">{row.name}</div>
                      <div className="text-xs text-muted-foreground" dir="ltr">
                        {row.detail || "—"}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2 py-0.5 text-xs",
                          PRODUCT_STYLES[row.service_kind] ?? "bg-muted",
                        )}
                      >
                        {PRODUCT_LABELS[row.service_kind] ?? row.service_kind}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <div>{row.organization?.name ?? "—"}</div>
                      <div className="text-xs text-muted-foreground" dir="ltr">
                        {row.owner_email}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div>{row.plan?.name ?? "—"}</div>
                      <div className="text-xs text-muted-foreground">
                        {intervalLabel(row.plan?.interval_minutes)} · {row.plan?.retention_count ?? 1} نسخه
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div>
                        {row.backup_count} نسخه
                        <span className="text-xs text-muted-foreground"> · {row.backups_7d} در ۷ روز</span>
                      </div>
                      {row.active_job && (
                        <div className="mt-1 text-xs text-sky-600">
                          در حال اجرا · {row.active_job.progress_pct}%
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <div>{formatDate(row.last_backup_at)}</div>
                      <div className="text-xs text-muted-foreground">{formatBytes(row.last_backup_bytes)}</div>
                    </td>
                    <td className="px-3 py-2">
                      {row.next_run_at ? formatDate(row.next_run_at) : "بدون زمان‌بندی"}
                    </td>
                    <td className="px-3 py-2">
                      <button
                        onClick={() => setExpanded(open ? null : row.id)}
                        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                      >
                        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
                        نسخه‌ها
                      </button>
                    </td>
                  </tr>
                  {open && (
                    <tr key={`${row.id}-detail`} className="border-t bg-muted/20">
                      <td colSpan={8} className="px-6 py-3">
                        {row.backups.length === 0 ? (
                          <p className="text-xs text-muted-foreground">هنوز نسخه‌ای ثبت نشده است.</p>
                        ) : (
                          <ul className="space-y-1 text-xs">
                            {row.backups.map((artifact) => (
                              <li key={artifact.id} className="flex flex-wrap items-center gap-3">
                                <span>{formatDate(artifact.created_at)}</span>
                                <span className="text-muted-foreground">{formatBytes(artifact.size_bytes)}</span>
                                <span dir="ltr" className="text-muted-foreground">
                                  {artifact.engine}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                    </tr>
                  )}
                </>
              )
            })}
          </tbody>
        </table>
        {!loading && (data?.items.length ?? 0) === 0 && (
          <p className="p-6 text-center text-sm text-muted-foreground">سرویسی پیدا نشد.</p>
        )}
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            قبلی
          </Button>
          <span>
            {page} / {pages}
          </span>
          <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
            بعدی
          </Button>
        </div>
      )}
    </div>
  )
}
