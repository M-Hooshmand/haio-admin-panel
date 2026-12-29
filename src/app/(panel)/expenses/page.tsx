"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Loader2,
  Pencil,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  Trash2,
  Wallet,
  X,
} from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { JalaliDateInput } from "@/components/ui/jalali-date-input"
import { formatJalali } from "@/lib/jalali"
import { cn } from "@/lib/utils"
import { NAV_ITEMS, navItemsForUser } from "@/lib/roles"
import { useAuthStore } from "@/stores/auth-store"

// ---------------------------------------------------------------------------
// types
// ---------------------------------------------------------------------------

interface Option {
  value: string
  label: string
}

interface Meta {
  statuses: Option[]
  cycles: Option[]
  currencies: Option[]
  reminder_days_default: number
  default_currency: string
  default_cycle: string
  default_service: string
}

interface Summary {
  unpaid_total: number
  unpaid_count: number
  overdue_total: number
  overdue_count: number
  due_soon_total: number
  due_soon_count: number
  paid_total: number
  paid_count: number
  monthly_recurring_total: number
  next_due: string | null
  next_due_title: string
  next_due_amount: number
}

interface ExpenseRow {
  id: string
  title: string
  display_name: string
  provider: string
  service: string
  server_name: string
  ip_address: string | null
  region: string
  invoice_number: string
  invoice_date: string | null
  due_date: string
  period_start: string | null
  period_end: string | null
  amount: number
  amount_toman: number
  currency: string
  currency_label: string
  billing_cycle: string
  billing_cycle_display: string
  status: string
  status_display: string
  notes: string
  reminder_days: number
  notified_at: string | null
  days_until_due: number
  is_overdue: boolean
  created_at: string
  updated_at: string
}

interface MonthBucket {
  key: string
  label: string
  start: string
  end: string
  count: number
  paid_count: number
  unpaid_count: number
  canceled_count: number
  paid_total: number
  unpaid_total: number
  canceled_total: number
  total: number
}

interface ListResponse {
  count: number
  pages: number
  page: number
  page_size: number
  counts: Record<string, number>
  summary: Summary
  months: MonthBucket[]
  selected_month: string | null
  services: string[]
  providers: string[]
  results: ExpenseRow[]
}

const EMPTY: ExpenseRow = {
  id: "",
  title: "",
  display_name: "",
  provider: "",
  service: "",
  server_name: "",
  ip_address: null,
  region: "",
  invoice_number: "",
  invoice_date: null,
  due_date: "",
  period_start: null,
  period_end: null,
  amount: 0,
  amount_toman: 0,
  currency: "IRR",
  currency_label: "ریال",
  billing_cycle: "monthly",
  billing_cycle_display: "ماهانه",
  status: "unpaid",
  status_display: "پرداخت نشده",
  notes: "",
  reminder_days: 2,
  notified_at: null,
  days_until_due: 0,
  is_overdue: false,
  created_at: "",
  updated_at: "",
}

const STATUS_STYLE: Record<string, string> = {
  unpaid: "bg-amber-50 text-amber-700 border-amber-200",
  paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
  canceled: "bg-slate-100 text-slate-600 border-slate-200",
}

const PAGE_SIZE = 25

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function extractError(error: unknown): string {
  const data = (error as { response?: { data?: unknown } })?.response?.data
  if (typeof data === "string") return data
  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>
    if (typeof record.detail === "string") return record.detail
    for (const value of Object.values(record)) {
      if (typeof value === "string") return value
      if (Array.isArray(value) && typeof value[0] === "string") return value[0]
    }
  }
  return "خطایی رخ داد. دوباره تلاش کنید."
}

function money(value: number | null | undefined): string {
  return new Intl.NumberFormat("fa-IR").format(Number(value ?? 0))
}

function rial(value: number | null | undefined): string {
  return `${money(value)} ریال`
}

function faDay(iso: string | null | undefined): string {
  return iso ? formatJalali(iso) : "—"
}

function dueBadge(row: ExpenseRow): { label: string; className: string } | null {
  if (row.status === "paid") return null
  if (row.status === "canceled") return null
  if (row.days_until_due < 0) {
    return {
      label: `${money(Math.abs(row.days_until_due))} روز گذشته`,
      className: "bg-rose-50 text-rose-700 border-rose-200",
    }
  }
  if (row.days_until_due === 0) {
    return { label: "امروز آخرین مهلت", className: "bg-rose-50 text-rose-700 border-rose-200" }
  }
  if (row.days_until_due <= 7) {
    return {
      label: `${money(row.days_until_due)} روز مانده`,
      className: "bg-amber-50 text-amber-700 border-amber-200",
    }
  }
  return {
    label: `${money(row.days_until_due)} روز مانده`,
    className: "bg-slate-50 text-slate-600 border-slate-200",
  }
}

// ---------------------------------------------------------------------------
// page
// ---------------------------------------------------------------------------

export default function ExpensesPage() {
  const { user, isLoading: authLoading } = useAuthStore()
  const [tab, setTab] = useState<"list" | "months" | "form">("list")
  const [meta, setMeta] = useState<Meta | null>(null)

  const [rows, setRows] = useState<ExpenseRow[]>([])
  const [summary, setSummary] = useState<Summary | null>(null)
  const [months, setMonths] = useState<MonthBucket[]>([])
  const [services, setServices] = useState<string[]>([])
  const [providers, setProviders] = useState<string[]>([])
  const [count, setCount] = useState(0)
  const [pages, setPages] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null)
  const [searchInput, setSearchInput] = useState("")
  const [search, setSearch] = useState("")
  const [monthFilter, setMonthFilter] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [serviceFilter, setServiceFilter] = useState("")
  const [providerFilter, setProviderFilter] = useState("")

  const [editing, setEditing] = useState<ExpenseRow | null>(null)
  const [form, setForm] = useState<ExpenseRow>({ ...EMPTY })
  const [amountText, setAmountText] = useState("")
  const [amountUnit, setAmountUnit] = useState<"rial" | "toman">("rial")
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const requestId = useRef(0)

  const setField = <K extends keyof ExpenseRow>(key: K, value: ExpenseRow[K]) =>
    setForm((current) => ({ ...current, [key]: value }))

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 400)
    return () => clearTimeout(timer)
  }, [searchInput])

  const fetchMeta = useCallback(async () => {
    try {
      const { data } = await api.get<Meta>("/panel/expenses/meta/")
      setMeta(data)
    } catch {
      // the table works without the option lists
    }
  }, [])

  const fetchRows = useCallback(async () => {
    const current = ++requestId.current
    setLoading(true)
    setError("")
    try {
      const params: Record<string, string | number> = { page, page_size: PAGE_SIZE }
      if (monthFilter) params.month = monthFilter
      if (search) params.search = search
      if (statusFilter) params.status = statusFilter
      if (serviceFilter) params.service = serviceFilter
      if (providerFilter) params.provider = providerFilter
      const { data } = await api.get<ListResponse>("/panel/expenses/", { params })
      if (current !== requestId.current) return
      setRows(data.results)
      setSummary(data.summary)
      setMonths(data.months ?? [])
      setServices(data.services)
      setProviders(data.providers)
      setCount(data.count)
      setPages(data.pages)
    } catch (err) {
      if (current !== requestId.current) return
      setError(extractError(err))
    } finally {
      if (current === requestId.current) setLoading(false)
    }
  }, [page, monthFilter, search, statusFilter, serviceFilter, providerFilter])

  useEffect(() => {
    void fetchMeta()
  }, [fetchMeta])

  useEffect(() => {
    void fetchRows()
  }, [fetchRows])

  const openNew = () => {
    const base = {
      ...EMPTY,
      service: meta?.default_service ?? "CDN",
      billing_cycle: meta?.default_cycle ?? "monthly",
      reminder_days: meta?.reminder_days_default ?? 2,
    }
    setEditing(null)
    setForm(base)
    setAmountText("")
    setAmountUnit("rial")
    setTab("form")
  }

  const openEdit = (row: ExpenseRow) => {
    setEditing(row)
    setForm({ ...row })
    setAmountText(String(row.amount ?? 0))
    setAmountUnit("rial")
    setTab("form")
  }

  const save = async () => {
    setSaving(true)
    setMessage(null)
    const parsed = Number(amountText.replace(/[^\d]/g, ""))
    const amount = Number.isFinite(parsed) ? (amountUnit === "toman" ? parsed * 10 : parsed) : 0
    const payload = {
      title: form.title.trim(),
      provider: form.provider.trim(),
      service: form.service.trim(),
      server_name: form.server_name.trim(),
      ip_address: form.ip_address?.trim() || null,
      region: form.region.trim(),
      invoice_number: form.invoice_number.trim(),
      invoice_date: form.invoice_date,
      due_date: form.due_date,
      period_start: form.period_start,
      period_end: form.period_end,
      amount,
      currency: "IRR",
      billing_cycle: form.billing_cycle,
      status: form.status,
      notes: form.notes,
      reminder_days: form.reminder_days,
    }
    try {
      if (editing) {
        const { data } = await api.patch<ExpenseRow & { next_cycle_created: boolean }>(
          `/panel/expenses/${editing.id}/`,
          payload,
        )
        setMessage({
          kind: "ok",
          text: data.next_cycle_created
            ? "هزینه ذخیره شد و فاکتور دورهٔ بعد خودکار ساخته شد."
            : "هزینه ذخیره شد.",
        })
      } else {
        const { data } = await api.post<ExpenseRow & { next_cycle_created: boolean }>(
          "/panel/expenses/",
          payload,
        )
        setMessage({
          kind: "ok",
          text: data.next_cycle_created
            ? "هزینه ثبت شد و فاکتور دورهٔ بعد خودکار ساخته شد."
            : "هزینه ثبت شد.",
        })
      }
      setTab("list")
      await fetchRows()
    } catch (err) {
      setMessage({ kind: "error", text: extractError(err) })
    } finally {
      setSaving(false)
    }
  }

  const markPaid = async (row: ExpenseRow) => {
    setDeletingId(row.id)
    setMessage(null)
    try {
      const { data } = await api.patch<ExpenseRow & { next_cycle_created: boolean }>(
        `/panel/expenses/${row.id}/`,
        { status: "paid" },
      )
      setMessage({
        kind: "ok",
        text: data.next_cycle_created
          ? "پرداخت ثبت شد و فاکتور دورهٔ بعد خودکار ساخته شد."
          : "پرداخت ثبت شد.",
      })
      await fetchRows()
    } catch (err) {
      setMessage({ kind: "error", text: extractError(err) })
    } finally {
      setDeletingId(null)
    }
  }

  const remove = async (row: ExpenseRow) => {
    if (!window.confirm(`حذف «${row.display_name}»؟ این کار برگشت‌پذیر نیست.`)) return
    setDeletingId(row.id)
    setMessage(null)
    try {
      await api.delete(`/panel/expenses/${row.id}/`)
      setMessage({ kind: "ok", text: "هزینه حذف شد." })
      await fetchRows()
    } catch (err) {
      setMessage({ kind: "error", text: extractError(err) })
    } finally {
      setDeletingId(null)
    }
  }

  const sectionItem = NAV_ITEMS.find((item) => item.key === "expenses")
  const allowed = navItemsForUser(user).some((item) => item.key === "expenses")

  const amountPreview =
    amountUnit === "toman"
      ? rial(Number(amountText.replace(/[^\d]/g, "") || 0) * 10)
      : ""

  if (authLoading) {
    return (
      <div className="flex min-h-40 items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-col items-center gap-2 text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          <p className="text-xs">در حال بررسی دسترسی…</p>
        </div>
      </div>
    )
  }

  if (!allowed) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-amber-500" />
        <h2 className="mt-3 text-sm font-bold text-amber-900">دسترسی محدود</h2>
        <p className="mt-2 text-sm text-amber-800">این بخش برای نقش شما در دسترس نیست.</p>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm leading-6 text-slate-500">
          {sectionItem?.description} — فاکتورهایی که هایو به تأمین‌کننده‌ها پرداخت می‌کند
          (مثل سرورهای CDN پارس وی‌دی‌اس و سرور بکاپ فراسو). مبلغ، تاریخ صدور و مهلت پرداخت
          اینجا ثبت می‌شود و دو روز قبل از سررسید، یادآوری به گروه بله هایو می‌رود. هزینه‌های
          ماهانه دورهٔ بعد را خودکار می‌سازند و خلاصهٔ پرداخت‌شده / پرداخت‌نشدهٔ هر ماه به‌همراه
          فهرست ماه بعد در گروه بله اعلام می‌شود.
        </p>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void fetchRows()} disabled={loading}>
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            بروزرسانی
          </Button>
          <Button size="sm" onClick={openNew}>
            <Plus className="h-4 w-4" />
            هزینهٔ جدید
          </Button>
        </div>
      </div>

      {message ? (
        <div
          className={cn(
            "rounded-xl px-4 py-3 text-sm font-medium ring-1",
            message.kind === "ok"
              ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
              : "bg-rose-50 text-rose-700 ring-rose-200",
          )}
        >
          {message.text}
        </div>
      ) : null}

      {summary && tab === "list" ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Wallet className="h-4 w-4 text-indigo-500" />
              پرداخت‌نشده
            </div>
            <div className="mt-2 text-lg font-bold text-slate-900" dir="rtl">
              {rial(summary.unpaid_total)}
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              {money(summary.unpaid_count)} فاکتور
            </div>
          </div>
          <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
            <div className="flex items-center gap-2 text-xs text-rose-600">
              <CircleAlert className="h-4 w-4" />
              گذشته از مهلت
            </div>
            <div className="mt-2 text-lg font-bold text-rose-700" dir="rtl">
              {rial(summary.overdue_total)}
            </div>
            <div className="mt-1 text-[11px] text-rose-500">
              {money(summary.overdue_count)} فاکتور
            </div>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
            <div className="flex items-center gap-2 text-xs text-amber-700">
              <CalendarClock className="h-4 w-4" />
              سررسید ۷ روز آینده
            </div>
            <div className="mt-2 text-lg font-bold text-amber-800" dir="rtl">
              {rial(summary.due_soon_total)}
            </div>
            <div className="mt-1 text-[11px] text-amber-600">
              {money(summary.due_soon_count)} فاکتور
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <ReceiptText className="h-4 w-4 text-emerald-500" />
              هزینهٔ ماهانهٔ جاری
            </div>
            <div className="mt-2 text-lg font-bold text-slate-900" dir="rtl">
              {rial(summary.monthly_recurring_total)}
            </div>
            <div className="mt-1 truncate text-[11px] text-slate-400">
              {summary.next_due
                ? `نزدیک‌ترین سررسید: ${faDay(summary.next_due)}`
                : "سررسید پیش‌رویی نیست"}
            </div>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["list", "فهرست هزینه‌ها", ReceiptText],
            ["months", "گزارش ماهانه", CalendarDays],
            ["form", editing ? "ویرایش هزینه" : "ثبت هزینهٔ جدید", Plus],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            onClick={() => (key === "form" ? openNew() : setTab(key))}
            className={cn(
              "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition",
              tab === key
                ? "bg-indigo-600 text-white shadow-sm"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50",
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {tab === "months" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-800">گزارش دوره‌ای ماهانه</h2>
                <p className="mt-1 text-xs text-slate-500">
                  هر ماه بر اساس مهلت پرداخت فاکتورها؛ برای دیدن جزئیات یک ماه، روی آن کلیک کنید.
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => void fetchRows()} disabled={loading}>
                <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
                بروزرسانی
              </Button>
            </div>
          </div>

          {error ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              {error}
            </div>
          ) : null}

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-right text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">ماه (جلالی)</th>
                    <th className="px-4 py-3 font-medium">بازهٔ سررسید</th>
                    <th className="px-4 py-3 font-medium">پرداخت شده</th>
                    <th className="px-4 py-3 font-medium">پرداخت نشده</th>
                    <th className="px-4 py-3 font-medium">لغو شده</th>
                    <th className="px-4 py-3 font-medium">مجموع</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {months.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-16 text-center text-slate-400">
                        {loading ? "در حال دریافت گزارش ماهانه…" : "هزینه‌ای ثبت نشده است."}
                      </td>
                    </tr>
                  ) : null}
                  {months.map((month) => (
                    <tr
                      key={month.key}
                      onClick={() => {
                        setMonthFilter(month.key)
                        setPage(1)
                        setTab("list")
                      }}
                      className="cursor-pointer transition-colors hover:bg-indigo-50/50"
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">{month.label}</div>
                        <div className="mt-0.5 text-[10px] text-slate-400" dir="ltr">
                          {month.key}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500" dir="ltr">
                        {faDay(month.start)} → {faDay(month.end)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-xs font-semibold text-emerald-700">
                          {money(month.paid_count)} فاکتور
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500" dir="ltr">
                          {rial(month.paid_total)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-xs font-semibold text-amber-700">
                          {money(month.unpaid_count)} فاکتور
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500" dir="ltr">
                          {rial(month.unpaid_total)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {money(month.canceled_count)} فاکتور
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-slate-800" dir="ltr">
                        {rial(month.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === "list" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3">
            <select
              value={monthFilter}
              onChange={(event) => {
                setMonthFilter(event.target.value)
                setPage(1)
              }}
              className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm"
            >
              <option value="">همه ماه‌ها</option>
              {months.map((month) => (
                <option key={month.key} value={month.key}>
                  {month.label} ({money(month.paid_count)} پرداخت شده / {money(month.unpaid_count)} پرداخت نشده)
                </option>
              ))}
            </select>
            <div className="relative min-w-[240px] flex-1">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="جست‌وجو: عنوان، تأمین‌کننده، سرور، شماره فاکتور یا آی‌پی"
                className="pr-9"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value)
                setPage(1)
              }}
              className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm"
            >
              <option value="">همه وضعیت‌ها</option>
              {(meta?.statuses ?? []).map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            <select
              value={serviceFilter}
              onChange={(event) => {
                setServiceFilter(event.target.value)
                setPage(1)
              }}
              className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm"
            >
              <option value="">همه سرویس‌ها</option>
              {services.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <select
              value={providerFilter}
              onChange={(event) => {
                setProviderFilter(event.target.value)
                setPage(1)
              }}
              className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm"
            >
              <option value="">همه تأمین‌کننده‌ها</option>
              {providers.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          {error ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              {error}
            </div>
          ) : null}

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1250px] text-right text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">وضعیت</th>
                    <th className="px-4 py-3 font-medium">هزینه / سرور</th>
                    <th className="px-4 py-3 font-medium">تأمین‌کننده / سرویس</th>
                    <th className="px-4 py-3 font-medium">شماره فاکتور</th>
                    <th className="px-4 py-3 font-medium">تاریخ صدور</th>
                    <th className="px-4 py-3 font-medium">مهلت پرداخت</th>
                    <th className="px-4 py-3 font-medium">مبلغ</th>
                    <th className="px-4 py-3 font-medium">دوره</th>
                    <th className="px-4 py-3 font-medium"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading && rows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-16 text-center text-slate-400">
                        <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />
                        در حال دریافت هزینه‌ها…
                      </td>
                    </tr>
                  ) : null}

                  {!loading && rows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-16 text-center text-slate-400">
                        هزینه‌ای با این فیلترها پیدا نشد.
                      </td>
                    </tr>
                  ) : null}

                  {rows.map((row) => {
                    const badge = dueBadge(row)
                    return (
                      <tr key={row.id} className="transition-colors hover:bg-slate-50/80">
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              "inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px]",
                              STATUS_STYLE[row.status] ?? "bg-slate-50 text-slate-600 border-slate-200",
                            )}
                          >
                            {row.status_display}
                          </span>
                          {badge ? (
                            <div
                              className={cn(
                                "mt-1 inline-flex rounded-lg border px-2 py-0.5 text-[10px]",
                                badge.className,
                              )}
                            >
                              {badge.label}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-800">{row.display_name}</div>
                          {row.server_name ? (
                            <div className="mt-0.5 font-mono text-[10px] text-slate-400" dir="ltr">
                              {row.server_name}
                            </div>
                          ) : null}
                          <div className="mt-0.5 flex flex-wrap gap-x-3 text-[11px] text-slate-500">
                            {row.region ? <span>{row.region}</span> : null}
                            {row.ip_address ? (
                              <span className="font-mono" dir="ltr">
                                {row.ip_address}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-xs font-medium text-slate-700">
                            {row.provider || "—"}
                          </div>
                          <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-slate-500">
                            <Server className="h-3 w-3" />
                            {row.service || "—"}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-600" dir="ltr">
                          {row.invoice_number || "—"}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600" dir="ltr">
                          {faDay(row.invoice_date)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-xs font-medium text-slate-700" dir="ltr">
                            {faDay(row.due_date)}
                          </div>
                          {row.notified_at ? (
                            <div className="mt-0.5 text-[10px] text-emerald-600">
                              یادآوری بله ارسال شد
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-xs font-semibold text-slate-900" dir="ltr">
                            {money(row.amount)}
                          </div>
                          <div className="text-[10px] text-slate-400">{row.currency_label}</div>
                          {row.currency === "IRR" ? (
                            <div className="text-[10px] text-slate-400" dir="ltr">
                              ≈ {money(row.amount_toman)} تومان
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-[11px] text-slate-700">{row.billing_cycle_display}</div>
                          <div className="mt-0.5 text-[10px] text-slate-400" dir="ltr">
                            {faDay(row.period_start)} → {faDay(row.period_end)}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            {row.status !== "paid" ? (
                              <button
                                onClick={() => void markPaid(row)}
                                disabled={deletingId === row.id}
                                title="ثبت پرداخت"
                                className="rounded-lg p-2 text-emerald-600 transition hover:bg-emerald-50 disabled:opacity-40"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                              </button>
                            ) : null}
                            <button
                              onClick={() => openEdit(row)}
                              title="ویرایش"
                              className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => void remove(row)}
                              disabled={deletingId === row.id}
                              title="حذف"
                              className="rounded-lg p-2 text-rose-500 transition hover:bg-rose-50 disabled:opacity-40"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              {money(count)} هزینه — صفحهٔ {money(page)} از {money(Math.max(pages, 1))}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1 || loading}
              >
                <ChevronRight className="h-4 w-4" />
                قبلی
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((current) => Math.min(Math.max(pages, 1), current + 1))}
                disabled={page >= Math.max(pages, 1) || loading}
              >
                بعدی
                <ChevronLeft className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {tab === "form" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800">
              {editing ? "ویرایش هزینه" : "ثبت هزینهٔ جدید"}
            </h2>
            <button
              onClick={() => setTab("list")}
              className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">عنوان هزینه *</span>
              <Input
                value={form.title}
                onChange={(event) => setField("title", event.target.value)}
                placeholder="مثلاً NL VPS Apex — CDN"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">تأمین‌کننده</span>
              <Input
                value={form.provider}
                onChange={(event) => setField("provider", event.target.value)}
                placeholder="پارس وی دی اس / فراسو"
                list="expense-providers"
              />
              <datalist id="expense-providers">
                {providers.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">سرویس</span>
              <Input
                value={form.service}
                onChange={(event) => setField("service", event.target.value)}
                placeholder="CDN / بکاپ"
                list="expense-services"
              />
              <datalist id="expense-services">
                {services.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">نام سرور / هاست</span>
              <Input
                value={form.server_name}
                onChange={(event) => setField("server_name", event.target.value)}
                placeholder="NL-VPS-FGB-Apex - fastcreate-1f242v"
                dir="ltr"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">آی‌پی</span>
              <Input
                value={form.ip_address ?? ""}
                onChange={(event) => setField("ip_address", event.target.value)}
                placeholder="141.11.250.232"
                dir="ltr"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">منطقه</span>
              <Input
                value={form.region}
                onChange={(event) => setField("region", event.target.value)}
                placeholder="هلند / ترکیه / ایران"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">شماره فاکتور</span>
              <Input
                value={form.invoice_number}
                onChange={(event) => setField("invoice_number", event.target.value)}
                placeholder="19485326"
                dir="ltr"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">تاریخ صدور فاکتور</span>
              <JalaliDateInput
                value={form.invoice_date}
                onChange={(iso) => setField("invoice_date", iso)}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">مهلت پرداخت *</span>
              <JalaliDateInput
                value={form.due_date || null}
                onChange={(iso) => setField("due_date", iso ?? "")}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">شروع دوره</span>
              <JalaliDateInput
                value={form.period_start}
                onChange={(iso) => setField("period_start", iso)}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">پایان دوره</span>
              <JalaliDateInput
                value={form.period_end}
                onChange={(iso) => setField("period_end", iso)}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">تکرار پرداخت</span>
              <select
                value={form.billing_cycle}
                onChange={(event) => setField("billing_cycle", event.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
              >
                {(meta?.cycles ?? []).map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">مبلغ *</span>
              <div className="flex gap-2">
                <Input
                  value={amountText}
                  onChange={(event) => setAmountText(event.target.value)}
                  placeholder="16,698,000"
                  dir="ltr"
                  inputMode="numeric"
                />
                <div className="flex shrink-0 overflow-hidden rounded-xl border border-slate-200">
                  {(
                    [
                      ["rial", "ریال"],
                      ["toman", "تومان"],
                    ] as const
                  ).map(([unit, label]) => (
                    <button
                      key={unit}
                      type="button"
                      onClick={() => setAmountUnit(unit)}
                      className={cn(
                        "px-3 text-xs font-medium transition",
                        amountUnit === unit
                          ? "bg-indigo-600 text-white"
                          : "bg-white text-slate-500 hover:bg-slate-50",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <span className="block text-[10px] text-slate-400">
                {amountUnit === "toman"
                  ? `معادل ذخیره‌شده: ${amountPreview}`
                  : "مبلغ به ریال ذخیره می‌شود."}
              </span>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">وضعیت</span>
              <select
                value={form.status}
                onChange={(event) => setField("status", event.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
              >
                {(meta?.statuses ?? []).map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
              {form.status === "paid" && form.billing_cycle !== "once" ? (
                <span className="block text-[10px] text-emerald-600">
                  با ذخیره، فاکتور دورهٔ بعد خودکار ساخته می‌شود.
                </span>
              ) : null}
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">
                یادآوری چند روز قبل از سررسید
              </span>
              <Input
                value={String(form.reminder_days ?? 2)}
                onChange={(event) =>
                  setField("reminder_days", Number(event.target.value.replace(/[^\d]/g, "")) || 0)
                }
                dir="ltr"
                inputMode="numeric"
              />
            </label>

            <label className="space-y-1 md:col-span-2 xl:col-span-3">
              <span className="text-xs font-medium text-slate-600">یادداشت</span>
              <textarea
                value={form.notes}
                onChange={(event) => setField("notes", event.target.value)}
                rows={3}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                placeholder="توضیحات، لینک پنل تأمین‌کننده، نام حساب بانکی و …"
              />
            </label>
          </div>

          <div className="mt-5 flex items-center justify-end gap-2">
            <Button variant="outline" onClick={() => setTab("list")} disabled={saving}>
              انصراف
            </Button>
            <Button onClick={() => void save()} disabled={saving || !form.title.trim() || !form.due_date}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {editing ? "ذخیرهٔ تغییرات" : "ثبت هزینه"}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
