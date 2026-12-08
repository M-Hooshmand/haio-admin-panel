"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  AlertTriangle,
  BadgePercent,
  CheckCircle2,
  Eye,
  Loader2,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  Ticket,
  TrendingUp,
  Users,
  Wallet,
  X,
} from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { JalaliDateInput } from "@/components/ui/jalali-date-input"
import { cn } from "@/lib/utils"

/* ─────────────────────────────── types ─────────────────────────────── */

interface CouponRow {
  id: string
  name: string
  slug: string
  description: string
  product: string
  product_label: string
  plan_id: string | null
  plan_name: string | null
  owner_id: number | null
  owner_name: string | null
  owner_customer_name: string | null
  owner_mobile: string | null
  discount_percent: number | null
  commission_percent: number | null
  commission_total: number
  attributed_customers: number
  max_redemptions: number | null
  used_count: number
  remaining_redemptions: number | null
  total_discount: number
  total_sales: number
  last_redeemed_at: string | null
  starts_at: string | null
  ends_at: string | null
  is_active: boolean
  created_at: string
}

interface Summary {
  codes: number
  active: number
  redemptions: number
  discount_total: number
  sales_total: number
}

interface ListResponse {
  summary: Summary
  count: number
  page: number
  page_size: number
  pages: number
  results: CouponRow[]
}

interface OptionProduct {
  value: string
  label: string
}

interface OptionPlan {
  id: string
  name: string
  product: string
  price: number
}

interface OptionsResponse {
  products: OptionProduct[]
  products_with_plans: string[]
  plans: OptionPlan[]
}

interface OwnerResult {
  id: number
  user_id?: number
  name: string
  slug: string
  owner_name: string | null
  owner_mobile: string | null
  owner_email: string | null
}

interface Redemption {
  id: string
  organization_id: number
  organization_name: string
  customer_name: string | null
  customer_mobile: string | null
  customer_email: string | null
  granted_at: string
  status: string
  invoice_id: string | null
  invoice_status: string | null
  invoice_paid_at: string | null
  original_amount: number
  discount_amount: number
  final_amount: number
  product: string | null
  product_label: string
}

interface RedemptionsResponse {
  campaign: {
    id: string
    name: string
    slug: string
    product: string
    product_label: string
    discount_percent: number | null
    max_redemptions: number | null
  }
  results: Redemption[]
}

/* ────────────────────────────── helpers ────────────────────────────── */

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

function formatNumber(value: number | null | undefined): string {
  return (value ?? 0).toLocaleString("fa-IR")
}

function formatMoney(value: number | null | undefined): string {
  return `${(value ?? 0).toLocaleString("fa-IR")} تومان`
}

function formatDateTime(value?: string | null): string {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString("fa-IR", { dateStyle: "short", timeStyle: "short" })
}

function dateOnly(value?: string | null): string | null {
  if (!value) return null
  return value.slice(0, 10)
}

function usageLabel(row: CouponRow): string {
  if (row.max_redemptions === null) return `${formatNumber(row.used_count)} · نامحدود`
  return `${formatNumber(row.used_count)} از ${formatNumber(row.max_redemptions)}`
}

function usagePercent(row: CouponRow): number {
  if (!row.max_redemptions) return 0
  return Math.min(100, Math.round((row.used_count / row.max_redemptions) * 100))
}

function statusTone(row: CouponRow): string {
  if (!row.is_active) return "border-slate-200 bg-slate-50 text-slate-500"
  if (row.remaining_redemptions === 0) return "border-amber-200 bg-amber-50 text-amber-700"
  return "border-emerald-200 bg-emerald-50 text-emerald-700"
}

function statusLabel(row: CouponRow): string {
  if (!row.is_active) return "غیرفعال"
  if (row.remaining_redemptions === 0) return "سقف پر شده"
  return "فعال"
}

const INVOICE_STATUS_LABELS: Record<string, string> = {
  pending: "در انتظار پرداخت",
  paid: "پرداخت‌شده",
  canceled: "لغوشده",
  expired: "منقضی",
  failed: "ناموفق",
}

/* ─────────────────────────────── page ─────────────────────────────── */

export default function CouponsPage() {
  const [data, setData] = useState<ListResponse | null>(null)
  const [options, setOptions] = useState<OptionsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")

  const [searchInput, setSearchInput] = useState("")
  const [search, setSearch] = useState("")
  const [product, setProduct] = useState("")
  const [state, setState] = useState("")
  const [page, setPage] = useState(1)

  const [editor, setEditor] = useState<{ coupon: CouponRow | null } | null>(null)
  const [redemptionsOf, setRedemptionsOf] = useState<CouponRow | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 350)
    return () => clearTimeout(timer)
  }, [searchInput])

  const load = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const params: Record<string, string | number> = { page }
      if (search) params.search = search
      if (product) params.product = product
      if (state) params.state = state
      const { data: payload } = await api.get<ListResponse>("/panel/coupons/", { params })
      setData(payload)
    } catch (err) {
      setError(extractError(err))
    } finally {
      setLoading(false)
    }
  }, [page, product, search, state])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    api
      .get<OptionsResponse>("/panel/coupons/options/")
      .then(({ data: payload }) => setOptions(payload))
      .catch(() => undefined)
  }, [])

  const summary = data?.summary
  const rows = data?.results ?? []

  const toggleActive = async (row: CouponRow) => {
    setBusyId(row.id)
    setError("")
    try {
      await api.patch(`/panel/coupons/${row.id}/`, { is_active: !row.is_active })
      setNotice(`کد «${row.slug}» ${row.is_active ? "غیرفعال" : "فعال"} شد.`)
      await load()
    } catch (err) {
      setError(extractError(err))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6">
      {/* header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <BadgePercent className="h-4 w-4 text-indigo-600" />
          <span>
            {summary
              ? `${formatNumber(summary.codes)} کد · ${formatNumber(
                  summary.redemptions,
                )} استفاده · ${formatMoney(summary.discount_total)} تخفیف`
              : "در حال دریافت کدهای تخفیف…"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            بروزرسانی
          </Button>
          <Button size="sm" onClick={() => setEditor({ coupon: null })}>
            <Plus className="h-4 w-4" />
            کد تخفیف جدید
          </Button>
        </div>
      </div>

      {notice ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            {notice}
          </span>
          <button onClick={() => setNotice("")} className="rounded p-1 hover:bg-white/60">
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {/* summary cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <SummaryCard
          title="کدهای تخفیف"
          value={summary ? formatNumber(summary.codes) : "—"}
          hint={summary ? `${formatNumber(summary.active)} کد فعال` : "در حال بارگذاری"}
          icon={Ticket}
          tone="text-indigo-600 bg-indigo-50"
        />
        <SummaryCard
          title="استفاده از کدها"
          value={summary ? formatNumber(summary.redemptions) : "—"}
          hint="تعداد مصرف موفق (بدون ابطال)"
          icon={Users}
          tone="text-emerald-600 bg-emerald-50"
        />
        <SummaryCard
          title="تخفیف اعمال‌شده"
          value={summary ? formatMoney(summary.discount_total) : "—"}
          hint="مجموع تخفیف روی فاکتورها"
          icon={BadgePercent}
          tone="text-amber-600 bg-amber-50"
        />
        <SummaryCard
          title="فروش با کد"
          value={summary ? formatMoney(summary.sales_total) : "—"}
          hint="مبلغ نهایی فاکتورهای تخفیف‌دار"
          icon={Wallet}
          tone="text-sky-600 bg-sky-50"
        />
        <SummaryCard
          title="میانگین تخفیف"
          value={
            summary && summary.redemptions
              ? formatMoney(Math.round(summary.discount_total / summary.redemptions))
              : "—"
          }
          hint="به ازای هر استفاده"
          icon={TrendingUp}
          tone="text-violet-600 bg-violet-50"
        />
      </div>

      {/* filters */}
      <div className="grid gap-2 rounded-2xl border border-slate-200 bg-white p-3 md:grid-cols-[1fr_190px_170px]">
        <div className="relative">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="جستجو در کد، نام یا حساب معرف…"
            className="pr-9"
          />
        </div>
        <select
          value={product}
          onChange={(event) => {
            setProduct(event.target.value)
            setPage(1)
          }}
          className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-indigo-100"
        >
          <option value="">همه محصولات</option>
          {(options?.products ?? []).map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <select
          value={state}
          onChange={(event) => {
            setState(event.target.value)
            setPage(1)
          }}
          className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-indigo-100"
        >
          <option value="">همه وضعیت‌ها</option>
          <option value="active">فعال</option>
          <option value="inactive">غیرفعال</option>
          <option value="exhausted">سقف پر شده</option>
        </select>
      </div>

      {/* table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <BadgePercent className="h-4 w-4 text-indigo-600" />
              کدهای تخفیف محصولات
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              هر کد فقط روی محصول انتخاب‌شده کار می‌کند؛ سقف مصرف همان‌جا تعیین می‌شود و
              گزارش هر مصرف در ستون «استفاده» قابل مشاهده است.
            </p>
          </div>
          <span className="rounded-lg bg-slate-50 px-2.5 py-1 text-[11px] text-slate-500">
            {formatNumber(data?.count ?? rows.length)} کد
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1180px] text-right text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">کد / نام</th>
                <th className="px-4 py-3 font-medium">محصول</th>
                <th className="px-4 py-3 font-medium">حساب معرف</th>
                <th className="px-4 py-3 font-medium">تخفیف</th>
                <th className="px-4 py-3 font-medium">استفاده</th>
                <th className="px-4 py-3 font-medium">تخفیف کل</th>
                <th className="px-4 py-3 font-medium">آخرین استفاده</th>
                <th className="px-4 py-3 font-medium">وضعیت</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-16 text-center text-slate-400">
                    <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />
                    در حال دریافت کدهای تخفیف…
                  </td>
                </tr>
              ) : null}

              {!loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-16 text-center text-slate-400">
                    کدی با این فیلترها پیدا نشد. «کد تخفیف جدید» را بزنید.
                  </td>
                </tr>
              ) : null}

              {rows.map((row) => (
                <tr key={row.id} className="transition-colors hover:bg-slate-50/80">
                  <td className="max-w-[260px] px-4 py-3">
                    <p className="font-mono text-xs font-bold text-indigo-700" dir="ltr">
                      {row.slug}
                    </p>
                    <p className="mt-1 truncate font-medium text-slate-800">{row.name}</p>
                    {row.starts_at || row.ends_at ? (
                      <p className="mt-1 text-[10px] text-slate-400">
                        {row.starts_at ? `از ${formatDateTime(row.starts_at)}` : "بدون شروع"}
                        {" · "}
                        {row.ends_at ? `تا ${formatDateTime(row.ends_at)}` : "بدون پایان"}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] text-indigo-600">
                      {row.product_label}
                    </span>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {row.plan_name ? `فقط پلن ${row.plan_name}` : "همه پلن‌های محصول"}
                    </p>
                  </td>
                  <td className="max-w-[210px] px-4 py-3">
                    {row.owner_id ? (
                      <>
                        <p className="truncate text-xs font-medium text-slate-700">
                          {row.owner_customer_name || row.owner_name || "—"}
                          {row.owner_mobile ? ` · ${row.owner_mobile}` : ""}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-400">
                          کیف پول: {row.owner_name || "—"}
                        </p>
                      </>
                    ) : (
                      <span className="text-[11px] text-slate-400">بدون مالک (کد عمومی)</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-base font-bold text-slate-900">
                      {row.discount_percent ?? 0}٪
                    </p>
                    {row.commission_percent ? (
                      <p className="mt-0.5 text-[11px] text-emerald-600">
                        کمیسیون {row.commission_percent}٪
                        {row.commission_total > 0
                          ? ` · ${row.commission_total.toLocaleString("fa-IR")}`
                          : ""}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div dir="ltr" className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={cn(
                            "h-full rounded-full",
                            row.remaining_redemptions === 0
                              ? "bg-amber-500"
                              : "bg-emerald-500",
                          )}
                          style={{ width: `${usagePercent(row)}%` }}
                        />
                      </div>
                      <span className="text-xs font-medium text-slate-600">
                        {usageLabel(row)}
                      </span>
                    </div>
                    <button
                      onClick={() => setRedemptionsOf(row)}
                      className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-indigo-600 hover:text-indigo-700"
                    >
                      <Eye className="h-3 w-3" />
                      مشاهده مصرف‌ها
                    </button>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-medium text-emerald-700">{formatMoney(row.total_discount)}</p>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      فروش {formatMoney(row.total_sales)}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                    {formatDateTime(row.last_redeemed_at)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        "rounded-lg border px-2 py-1 text-[11px]",
                        statusTone(row),
                      )}
                    >
                      {statusLabel(row)}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button
                        title="ویرایش"
                        onClick={() => setEditor({ coupon: row })}
                        className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        title={row.is_active ? "غیرفعال‌کردن" : "فعال‌کردن"}
                        onClick={() => toggleActive(row)}
                        disabled={busyId === row.id}
                        className={cn(
                          "rounded-lg p-2 hover:bg-slate-100",
                          row.is_active
                            ? "text-rose-500 hover:text-rose-600"
                            : "text-emerald-600",
                        )}
                      >
                        {busyId === row.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Power className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {data && data.pages > 1 ? (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
            <span>
              صفحه {formatNumber(data.page)} از {formatNumber(data.pages)}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
              >
                قبلی
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.pages}
                onClick={() => setPage((value) => value + 1)}
              >
                بعدی
              </Button>
            </div>
          </div>
        ) : null}
      </section>

      {editor ? (
        <CouponEditor
          coupon={editor.coupon}
          options={options}
          onClose={() => setEditor(null)}
          onSaved={(message) => {
            setEditor(null)
            setNotice(message)
            load()
          }}
        />
      ) : null}

      {redemptionsOf ? (
        <RedemptionsDrawer coupon={redemptionsOf} onClose={() => setRedemptionsOf(null)} />
      ) : null}
    </div>
  )
}

/* ───────────────────────────── components ───────────────────────────── */

function SummaryCard({
  title,
  value,
  hint,
  icon: Icon,
  tone,
}: {
  title: string
  value: string
  hint: string
  icon: React.ComponentType<{ className?: string }>
  tone: string
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">{title}</p>
        <span className={cn("flex h-8 w-8 items-center justify-center rounded-xl", tone)}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-3 text-xl font-bold text-slate-900">{value}</p>
      <p className="mt-1 truncate text-[11px] text-slate-400" title={hint}>
        {hint}
      </p>
    </div>
  )
}

function CouponEditor({
  coupon,
  options,
  onClose,
  onSaved,
}: {
  coupon: CouponRow | null
  options: OptionsResponse | null
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const [name, setName] = useState(coupon?.name ?? "")
  const [slug, setSlug] = useState(coupon?.slug ?? "")
  const [product, setProduct] = useState(coupon?.product ?? "paas")
  const [planId, setPlanId] = useState(coupon?.plan_id ?? "")
  const [owner, setOwner] = useState<OwnerResult | null>(
    coupon?.owner_id
      ? {
          id: coupon.owner_id,
          name: coupon.owner_name ?? "",
          slug: "",
          owner_name: coupon.owner_customer_name,
          owner_mobile: coupon.owner_mobile,
          owner_email: null,
        }
      : null,
  )
  const [discountPercent, setDiscountPercent] = useState(
    String(coupon?.discount_percent ?? 20),
  )
  const [commissionPercent, setCommissionPercent] = useState(
    coupon?.commission_percent === null || coupon?.commission_percent === undefined
      ? ""
      : String(coupon.commission_percent),
  )
  const [maxRedemptions, setMaxRedemptions] = useState(
    coupon?.max_redemptions === null || coupon?.max_redemptions === undefined
      ? ""
      : String(coupon.max_redemptions),
  )
  const [startsAt, setStartsAt] = useState<string | null>(dateOnly(coupon?.starts_at))
  const [endsAt, setEndsAt] = useState<string | null>(dateOnly(coupon?.ends_at))
  const [isActive, setIsActive] = useState(coupon?.is_active ?? true)
  const [description, setDescription] = useState(coupon?.description ?? "")

  const [ownerSearch, setOwnerSearch] = useState("")
  const [ownerResults, setOwnerResults] = useState<OwnerResult[]>([])
  const [ownerOpen, setOwnerOpen] = useState(false)

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  const supportsPlan = (options?.products_with_plans ?? []).includes(product)
  const productPlans = useMemo(
    () => (options?.plans ?? []).filter((plan) => plan.product === product),
    [options, product],
  )

  useEffect(() => {
    if (!ownerOpen) return
    const timer = setTimeout(() => {
      api
        .get<{ results: OwnerResult[] }>("/panel/coupons/owners/", {
          params: { search: ownerSearch.trim() },
        })
        .then(({ data }) => setOwnerResults(data.results))
        .catch(() => setOwnerResults([]))
    }, 300)
    return () => clearTimeout(timer)
  }, [ownerOpen, ownerSearch])

  const submit = async () => {
    setError("")
    if (Number(commissionPercent || 0) > 0 && !owner) {
      setError("برای پرداخت کمیسیون، حساب معرف را انتخاب کنید.")
      return
    }
    setSaving(true)
    const payload: Record<string, unknown> = {
      name: name.trim(),
      slug: slug.trim().toLowerCase(),
      description: description.trim(),
      product,
      plan: supportsPlan && planId ? planId : null,
      owner: owner?.id ?? null,
      discount_percent: Number(discountPercent),
      commission_percent:
        commissionPercent === "" ? null : Number(commissionPercent),
      max_redemptions: maxRedemptions === "" ? null : Number(maxRedemptions),
      starts_at: startsAt ? `${startsAt}T00:00:00` : null,
      ends_at: endsAt ? `${endsAt}T23:59:59` : null,
      is_active: isActive,
    }
    try {
      if (coupon) {
        await api.patch(`/panel/coupons/${coupon.id}/`, payload)
        onSaved(`کد «${payload.slug}» به‌روزرسانی شد.`)
      } else {
        await api.post("/panel/coupons/", payload)
        onSaved(`کد «${payload.slug}» ساخته شد.`)
      }
    } catch (err) {
      setError(extractError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex justify-start bg-slate-900/30 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-slate-100 p-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <BadgePercent className="h-4 w-4 text-indigo-600" />
              {coupon ? "ویرایش کد تخفیف" : "کد تخفیف جدید"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              کد به یک محصول محدود می‌شود؛ سقف مصرف و مالک گزارش را همین‌جا تعیین کنید.
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        {error ? (
          <div className="bg-rose-50 px-4 py-2 text-xs text-rose-700">{error}</div>
        ) : null}

        <div className="flex-1 space-y-4 overflow-y-auto p-4 scrollbar-thin">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="نام کمپین / کد">
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="مثلاً تخفیف دانشجویی آموزشگاه"
              />
            </Field>
            <Field label="کد قابل واردکردن (انگلیسی)">
              <Input
                value={slug}
                onChange={(event) =>
                  setSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))
                }
                placeholder="edu-gate-20"
                dir="ltr"
                className="text-left font-mono"
              />
            </Field>
          </div>

          <Field label="محصول">
            <select
              value={product}
              onChange={(event) => {
                setProduct(event.target.value)
                setPlanId("")
              }}
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-indigo-100"
            >
              {(options?.products ?? []).map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-slate-400">
              کد فقط روی همین محصول و همهٔ پلن‌هایش اعمال می‌شود.
            </p>
          </Field>

          <Field label="محدود به یک پلن (اختیاری)">
            <select
              value={planId}
              onChange={(event) => setPlanId(event.target.value)}
              disabled={!supportsPlan}
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-400"
            >
              <option value="">همه پلن‌های محصول</option>
              {productPlans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name} — {plan.price.toLocaleString("fa-IR")} تومان
                </option>
              ))}
            </select>
            {!supportsPlan ? (
              <p className="mt-1 text-[11px] text-slate-400">
                این محصول پلن اشتراکی ندارد؛ کد روی همهٔ خریدها اعمال می‌شود.
              </p>
            ) : null}
          </Field>

          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="درصد تخفیف خریدار">
              <Input
                value={discountPercent}
                onChange={(event) =>
                  setDiscountPercent(event.target.value.replace(/[^\d]/g, "").slice(0, 3))
                }
                inputMode="numeric"
                dir="ltr"
                className="text-left"
                placeholder="20"
              />
            </Field>
            <Field label="درصد کمیسیون معرف">
              <Input
                value={commissionPercent}
                onChange={(event) =>
                  setCommissionPercent(event.target.value.replace(/[^\d]/g, "").slice(0, 3))
                }
                inputMode="numeric"
                dir="ltr"
                className="text-left"
                placeholder="خالی = بدون کمیسیون"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                از مبلغ هر خرید بعدی همین محصول به کیف پول معرف واریز می‌شود.
              </p>
            </Field>
            <Field label="سقف تعداد استفاده">
              <Input
                value={maxRedemptions}
                onChange={(event) =>
                  setMaxRedemptions(event.target.value.replace(/[^\d]/g, "").slice(0, 6))
                }
                inputMode="numeric"
                dir="ltr"
                className="text-left"
                placeholder="خالی = نامحدود"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                مثلاً ۱۰ یعنی فقط ۱۰ دانشجو می‌توانند از کد استفاده کنند.
              </p>
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="شروع اعتبار (اختیاری)">
              <JalaliDateInput value={startsAt} onChange={setStartsAt} />
            </Field>
            <Field label="پایان اعتبار (اختیاری)">
              <JalaliDateInput value={endsAt} onChange={setEndsAt} />
            </Field>
          </div>

          <Field label="حساب معرف (دریافت‌کننده کمیسیون)">
            {owner ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-indigo-900">
                    {owner.owner_name || owner.name}
                    {owner.owner_mobile ? ` · ${owner.owner_mobile}` : ""}
                  </p>
                  <p className="truncate text-[11px] text-indigo-600">
                    کیف پول: {owner.name || "—"}
                  </p>
                </div>
                <button
                  onClick={() => setOwner(null)}
                  className="rounded-lg p-1.5 text-indigo-400 hover:bg-white/70 hover:text-indigo-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="relative">
                <Input
                  value={ownerSearch}
                  onChange={(event) => {
                    setOwnerSearch(event.target.value)
                    setOwnerOpen(true)
                  }}
                  onFocus={() => setOwnerOpen(true)}
                  placeholder="جستجوی نام حساب، موبایل یا ایمیل…"
                />
                {ownerOpen ? (
                  <div className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                    {ownerResults.length === 0 ? (
                      <p className="px-3 py-3 text-xs text-slate-400">نتیجه‌ای پیدا نشد.</p>
                    ) : null}
                    {ownerResults.map((item) => (
                      <button
                        key={item.id}
                        onClick={() => {
                          setOwner(item)
                          setOwnerOpen(false)
                          setOwnerSearch("")
                        }}
                        className="block w-full border-b border-slate-50 px-3 py-2 text-right last:border-0 hover:bg-slate-50"
                      >
                        <p className="text-xs font-medium text-slate-800">
                          {item.owner_name || "—"}
                          {item.owner_mobile ? ` · ${item.owner_mobile}` : ""}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          کیف پول: {item.name || "—"}
                        </p>
                      </button>
                    ))}
                  </div>
                ) : null}
                {ownerOpen ? (
                  <button
                    className="fixed inset-0 -z-10 cursor-default"
                    onClick={() => setOwnerOpen(false)}
                    tabIndex={-1}
                  />
                ) : null}
              </div>
            )}
            <p className="mt-1 text-[11px] text-slate-400">
              با نام، موبایل یا ایمیل حساب جستجو کنید. کمیسیون هر خرید به کیف پول همین حساب
              اضافه می‌شود و خودش گزارش مصرف کد را در پنل مشتری می‌بیند. اگر کد فقط تخفیف
              است، خالی بگذارید.
            </p>
          </Field>

          <Field label="توضیح داخلی (اختیاری)">
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={2}
              className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-100"
              placeholder="یادداشت برای تیم، به مشتری نمایش داده نمی‌شود."
            />
          </Field>

          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
              className="h-4 w-4 accent-indigo-600"
            />
            <span className="text-sm text-slate-700">کد همین حالا فعال باشد</span>
          </label>

          {!coupon && discountPercent === "" ? (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              درصد تخفیف را وارد کنید؛ کد بدون درصد ساخته نمی‌شود.
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-100 p-4">
          <p className="text-[11px] text-slate-400">
            {coupon ? `در حال ویرایش ${coupon.slug}` : "کد پس از ذخیره در پنل مشتری قابل استفاده است."}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={onClose} disabled={saving}>
              انصراف
            </Button>
            <Button
              size="sm"
              onClick={submit}
              disabled={saving || !name.trim() || !slug.trim() || !discountPercent}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              {coupon ? "ذخیره تغییرات" : "ساخت کد"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1 block text-[11px] font-medium text-slate-500">{label}</label>
      {children}
    </div>
  )
}

function RedemptionsDrawer({ coupon, onClose }: { coupon: CouponRow; onClose: () => void }) {
  const [data, setData] = useState<RedemptionsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    setLoading(true)
    api
      .get<RedemptionsResponse>(`/panel/coupons/${coupon.id}/redemptions/`)
      .then(({ data: payload }) => setData(payload))
      .catch((err) => setError(extractError(err)))
      .finally(() => setLoading(false))
  }, [coupon.id])

  return (
    <div
      className="fixed inset-0 z-40 flex justify-start bg-slate-900/30 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-4xl flex-col bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-slate-100 p-4">
          <div>
            <div className="mb-1 flex items-center gap-2 text-[11px] text-slate-400">
              <span className="font-mono" dir="ltr">
                {coupon.slug}
              </span>
              <span>· {coupon.product_label}</span>
            </div>
            <h2 className="text-base font-bold text-slate-900">مصرف‌کنندگان کد</h2>
            <p className="mt-1 text-xs text-slate-500">
              {formatNumber(coupon.used_count)} استفاده
              {coupon.max_redemptions !== null
                ? ` از سقف ${formatNumber(coupon.max_redemptions)}`
                : " · بدون سقف"}
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        {error ? <div className="bg-rose-50 px-4 py-2 text-xs text-rose-700">{error}</div> : null}

        <div className="flex-1 overflow-y-auto p-4 scrollbar-thin">
          {loading ? (
            <div className="flex justify-center py-16 text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : null}

          {!loading && data && data.results.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-10 text-center text-sm text-slate-400">
              هنوز کسی از این کد استفاده نکرده است.
            </div>
          ) : null}

          {data && data.results.length > 0 ? (
            <div className="overflow-hidden rounded-2xl border border-slate-200">
              <table className="w-full min-w-[760px] text-right text-xs">
                <thead className="bg-slate-50 text-[11px] text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5 font-medium">مشتری</th>
                    <th className="px-3 py-2.5 font-medium">محصول</th>
                    <th className="px-3 py-2.5 font-medium">فاکتور</th>
                    <th className="px-3 py-2.5 font-medium">قبل</th>
                    <th className="px-3 py-2.5 font-medium">تخفیف</th>
                    <th className="px-3 py-2.5 font-medium">پرداخت</th>
                    <th className="px-3 py-2.5 font-medium">تاریخ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.results.map((row) => (
                    <tr key={row.id}>
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-slate-800">{row.customer_name || "—"}</p>
                        <p className="mt-0.5 text-[10px] text-slate-400" dir="ltr">
                          {row.customer_mobile || "—"}
                        </p>
                        <p className="mt-0.5 truncate text-[10px] text-slate-400">
                          {row.organization_name}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] text-indigo-600">
                          {row.product_label}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-mono text-[10px] text-slate-500" dir="ltr">
                          {row.invoice_id ? `${row.invoice_id.slice(0, 8)}…` : "—"}
                        </p>
                        <p className="mt-0.5 text-[10px] text-slate-400">
                          {row.invoice_status
                            ? INVOICE_STATUS_LABELS[row.invoice_status] ?? row.invoice_status
                            : "—"}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-slate-500">{formatMoney(row.original_amount)}</td>
                      <td className="px-3 py-2.5 font-medium text-amber-700">
                        {formatMoney(row.discount_amount)}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-emerald-700">
                        {formatMoney(row.final_amount)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-[11px] text-slate-500">
                        {formatDateTime(row.granted_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
