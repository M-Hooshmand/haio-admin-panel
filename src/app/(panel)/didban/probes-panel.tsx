"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  AlertTriangle,
  Check,
  Copy,
  Loader2,
  Plus,
  Radar,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

interface ProbeLocation {
  id: string
  slug: string
  name: string
  country_code: string
  provider: string
}

interface ProbeRow {
  id: string
  name: string
  location: ProbeLocation
  public_ip: string | null
  version: string
  capabilities: string[]
  is_enabled: boolean
  is_online: boolean
  last_heartbeat_at: string | null
  created_at: string
}

interface ProbeListResponse {
  count: number
  results: ProbeRow[]
  locations: ProbeLocation[]
}

interface CreatedProbe {
  name: string
  token: string
}

const CAPABILITIES = [
  { key: "ping", label: "پینگ (ICMP)" },
  { key: "http", label: "HTTP" },
  { key: "https", label: "HTTPS + SSL" },
  { key: "ssl", label: "گواهی SSL" },
  { key: "port", label: "پورت TCP" },
  { key: "keyword", label: "کلمهٔ کلیدی" },
]

function relative(iso: string | null | undefined) {
  if (!iso) return "—"
  const then = new Date(iso).getTime()
  const diff = Math.round((Date.now() - then) / 1000)
  if (Number.isNaN(diff)) return "—"
  if (diff < 0) return "لحظه‌ای پیش"
  if (diff < 60) return `${diff.toLocaleString("fa-IR")} ثانیه پیش`
  if (diff < 3600) return `${Math.floor(diff / 60).toLocaleString("fa-IR")} دقیقه پیش`
  if (diff < 86400) return `${Math.floor(diff / 3600).toLocaleString("fa-IR")} ساعت پیش`
  return `${Math.floor(diff / 86400).toLocaleString("fa-IR")} روز پیش`
}

function extractError(err: unknown) {
  const response = (err as { response?: { data?: Record<string, unknown> } })?.response
  const data = response?.data
  if (!data) return "درخواست انجام نشد. اتصال یا دسترسی را بررسی کنید."
  const first = Object.values(data)[0]
  if (Array.isArray(first)) return String(first[0])
  if (typeof first === "string") return first
  return "درخواست انجام نشد. مقادیر فرم را بررسی کنید."
}

export function ProbesPanel() {
  const [probes, setProbes] = useState<ProbeRow[]>([])
  const [locations, setLocations] = useState<ProbeLocation[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [addOpen, setAddOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState("")
  const [locationId, setLocationId] = useState("")
  const [publicIp, setPublicIp] = useState("")
  const [capabilities, setCapabilities] = useState<string[]>(["ping", "https"])
  const [isEnabled, setIsEnabled] = useState(true)
  const [created, setCreated] = useState<CreatedProbe | null>(null)
  const [copied, setCopied] = useState(false)
  const [deleting, setDeleting] = useState<ProbeRow | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const { data } = await api.get<ProbeListResponse>("/staff/didban/probes/")
      setProbes(data.results)
      setLocations(data.locations)
      if (!locationId && data.locations.length > 0) setLocationId(data.locations[0].id)
    } catch {
      setError("دریافت فهرست پروب‌ها انجام نشد. دسترسی یا اتصال به سرور را بررسی کنید.")
    } finally {
      setLoading(false)
    }
  }, [locationId])

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const online = useMemo(() => probes.filter((probe) => probe.is_online).length, [probes])

  const toggleCapability = (key: string) => {
    setCapabilities((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    )
  }

  const resetForm = () => {
    setName("")
    setPublicIp("")
    setCapabilities(["ping", "https"])
    setIsEnabled(true)
  }

  const openAdd = () => {
    resetForm()
    if (!locationId && locations.length > 0) setLocationId(locations[0].id)
    setAddOpen(true)
  }

  const submit = async () => {
    if (!name.trim() || !locationId) {
      setError("نام پروب و مکان الزامی است.")
      return
    }
    setSaving(true)
    setError("")
    try {
      const { data } = await api.post<{ probe: ProbeRow; token: string }>(
        "/staff/didban/probes/",
        {
          name: name.trim(),
          location: locationId,
          public_ip: publicIp.trim() || null,
          capabilities,
          is_enabled: isEnabled,
        },
      )
      setAddOpen(false)
      setCreated({ name: data.probe.name, token: data.token })
      resetForm()
      await load()
    } catch (err) {
      setError(extractError(err))
    } finally {
      setSaving(false)
    }
  }

  const copyToken = async () => {
    if (!created) return
    try {
      await navigator.clipboard.writeText(created.token)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleting) return
    setDeleteBusy(true)
    setError("")
    try {
      await api.delete(`/staff/didban/probes/${deleting.id}/`)
      setDeleting(null)
      await load()
    } catch (err) {
      setError(extractError(err))
    } finally {
      setDeleteBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <Radar className="h-4 w-4 text-sky-500" />
          <span>
            {probes.length.toLocaleString("fa-IR")} پروب ثبت‌شده ·{" "}
            {online.toLocaleString("fa-IR")} آنلاین
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            <span className="ms-2">به‌روزرسانی</span>
          </Button>
          <Button size="sm" onClick={openAdd}>
            <Plus className="h-4 w-4" />
            <span className="ms-1">پروب جدید</span>
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th className="p-2 text-start">پروب</th>
              <th className="p-2 text-start">مکان</th>
              <th className="p-2 text-start">IP عمومی</th>
              <th className="p-2 text-start">قابلیت‌ها</th>
              <th className="p-2 text-start">نسخه</th>
              <th className="p-2 text-start">آخرین heartbeat</th>
              <th className="p-2 text-start">وضعیت</th>
              <th className="p-2 text-start">عملیات</th>
            </tr>
          </thead>
          <tbody>
            {probes.map((probe) => (
              <tr key={probe.id} className="border-t">
                <td className="p-2 font-medium">{probe.name}</td>
                <td className="p-2">
                  <span title={probe.location.provider || probe.location.slug}>
                    {probe.location.name}
                  </span>
                  <span className="ms-1 text-xs text-muted-foreground">({probe.location.slug})</span>
                </td>
                <td className="p-2 font-mono text-xs">{probe.public_ip || "—"}</td>
                <td className="p-2">
                  <div className="flex flex-wrap gap-1">
                    {probe.capabilities.length === 0 ? (
                      <span className="text-xs text-muted-foreground">—</span>
                    ) : (
                      probe.capabilities.map((cap) => (
                        <span
                          key={cap}
                          className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground"
                        >
                          {cap}
                        </span>
                      ))
                    )}
                  </div>
                </td>
                <td className="p-2 font-mono text-xs">{probe.version || "—"}</td>
                <td className="p-2 text-xs">{relative(probe.last_heartbeat_at)}</td>
                <td className="p-2">
                  {!probe.is_enabled ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-500/10 px-2 py-0.5 text-xs text-slate-600 ring-1 ring-inset ring-slate-500/20 dark:text-slate-400">
                      <WifiOff className="h-3 w-3" />
                      غیرفعال
                    </span>
                  ) : probe.is_online ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-600 ring-1 ring-inset ring-emerald-500/20 dark:text-emerald-400">
                      <Wifi className="h-3 w-3" />
                      آنلاین
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2 py-0.5 text-xs text-rose-600 ring-1 ring-inset ring-rose-500/20 dark:text-rose-400">
                      <WifiOff className="h-3 w-3" />
                      آفلاین
                    </span>
                  )}
                </td>
                <td className="p-2">
                  <button
                    type="button"
                    onClick={() => setDeleting(probe)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-rose-600 transition hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    حذف
                  </button>
                </td>
              </tr>
            ))}
            {probes.length === 0 && !loading && (
              <tr>
                <td colSpan={8} className="p-6 text-center text-sm text-muted-foreground">
                  هنوز پروبی ثبت نشده است. با «پروب جدید» اولین ایجنت را اضافه کنید.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {addOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-sm"
          onClick={() => !saving && setAddOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border bg-card p-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold">
                  <Radar className="h-4 w-4 text-sky-500" />
                  ثبت پروب جدید
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  توکن دسترسی فقط یک‌بار پس از ساخت نمایش داده می‌شود.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !saving && setAddOpen(false)}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="block text-xs font-medium">
                نام پروب
                <Input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="مثلاً ir-shiraz-2"
                  className="mt-1 h-9"
                  autoFocus
                />
              </label>

              <label className="block text-xs font-medium">
                مکان / ریجن
                <select
                  value={locationId}
                  onChange={(event) => setLocationId(event.target.value)}
                  className="mt-1 h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-indigo-400"
                >
                  {locations.length === 0 && <option value="">مکانی ثبت نشده است</option>}
                  {locations.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name} ({location.slug}) · {location.country_code}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-medium">
                IP عمومی (اختیاری)
                <Input
                  value={publicIp}
                  onChange={(event) => setPublicIp(event.target.value)}
                  placeholder="203.0.113.10"
                  className="mt-1 h-9 font-mono"
                  dir="ltr"
                />
              </label>

              <div className="text-xs font-medium">
                قابلیت‌ها
                <div className="mt-1 grid grid-cols-2 gap-1.5">
                  {CAPABILITIES.map((capability) => (
                    <label
                      key={capability.key}
                      className={cn(
                        "flex cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5 text-xs transition",
                        capabilities.includes(capability.key)
                          ? "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                          : "border-border text-muted-foreground hover:bg-muted",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={capabilities.includes(capability.key)}
                        onChange={() => toggleCapability(capability.key)}
                        className="h-3.5 w-3.5"
                      />
                      {capability.label}
                    </label>
                  ))}
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={isEnabled}
                  onChange={(event) => setIsEnabled(event.target.checked)}
                  className="h-4 w-4"
                />
                پروب فعال باشد
              </label>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setAddOpen(false)} disabled={saving}>
                انصراف
              </Button>
              <Button size="sm" onClick={() => void submit()} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                <span className="ms-1">ساخت پروب</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {created && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-sm"
          onClick={() => setCreated(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border bg-card p-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-start gap-2">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
              <div>
                <h2 className="text-base font-semibold">توکن پروب «{created.name}»</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  این توکن فقط همین یک‌بار نمایش داده می‌شود. آن را در محیط
                  <span className="mx-1 font-mono" dir="ltr">
                    DIDBAN_PROBE_TOKEN
                  </span>
                  سرویس پروب قرار دهید.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-lg border bg-muted/40 p-2">
              <code className="flex-1 break-all text-xs" dir="ltr">
                {created.token}
              </code>
              <Button variant="outline" size="sm" onClick={() => void copyToken()}>
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                <span className="ms-1">{copied ? "کپی شد" : "کپی"}</span>
              </Button>
            </div>

            <div className="mt-4 flex justify-end">
              <Button size="sm" onClick={() => setCreated(null)}>
                متوجه شدم
              </Button>
            </div>
          </div>
        </div>
      )}

      {deleting && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-sm"
          onClick={() => !deleteBusy && setDeleting(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border bg-card p-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" />
              <div>
                <h2 className="text-base font-semibold">حذف پروب «{deleting.name}»؟</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  توکن این پروب باطل می‌شود و دیگر در فهرست دیده نمی‌شود. تاریخچهٔ
                  چک‌ها برای گزارش آپتایم حفظ می‌شود، اما این ریجن از محاسبهٔ وضعیت
                  مانیتورها خارج می‌شود.
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setDeleting(null)} disabled={deleteBusy}>
                انصراف
              </Button>
              <Button variant="destructive" size="sm" onClick={() => void confirmDelete()} disabled={deleteBusy}>
                {deleteBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                <span className="ms-1">حذف قطعی</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
