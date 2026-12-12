"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  Activity,
  ArrowLeftRight,
  BookOpen,
  Calculator,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  FileSpreadsheet,
  Landmark,
  Loader2,
  Play,
  RefreshCw,
  Scale,
  Search,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  X,
} from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { formatJalaliShort } from "@/lib/jalali"
import { cn, formatDate, formatNumber } from "@/lib/utils"

// ---------------------------------------------------------------------------
// types
// ---------------------------------------------------------------------------

interface Device {
  id: number
  name: string
  host: string
  version: string
  sepidar_version: string
  sql_instance: string
  database_name: string
  is_online: boolean
  is_active?: boolean
  last_seen_at: string | null
  last_sync_at: string | null
  created_at: string
}

interface FiscalYear {
  fiscal_year_id: number
  title: string
  start_date: string
  end_date: string
  status: number
}

interface Overview {
  device: Device | null
  devices?: Device[]
  fiscal_years: FiscalYear[]
  counts: { vouchers: number; voucher_items: number; accounts: number; parties: number }
  totals: { debit: number; credit: number }
  last_sync: string | null
  last_run: { kind: string; rows: number; created_at: string } | null
}

interface VoucherRow {
  id: number
  number: number | null
  daily_number: number | null
  date: string | null
  fiscal_year_id: number | null
  state: number | null
  type: number | null
  description: string | null
  total_debit: number
  total_credit: number
  item_count: number
  is_balanced: boolean
}

interface VoucherItem {
  row: number
  account_ref: number | null
  account_code: string
  account_title: string
  debit: number
  credit: number
  description: string | null
}

interface VoucherDetail extends VoucherRow {
  secondary_number: string
  reference_number: string
  items: VoucherItem[]
}

interface LedgerRow {
  account_ref: number
  code: string
  title: string
  group: string
  debit: number
  credit: number
  balance: number
  balance_abs: number
  side: "debit" | "credit"
  amount?: number
}

interface ProfitLoss {
  revenue: LedgerRow[]
  expense: LedgerRow[]
  total_revenue: number
  total_expense: number
  net: number
}

interface BalanceSheet {
  assets: LedgerRow[]
  liabilities: LedgerRow[]
  equity: LedgerRow[]
  total_assets: number
  total_liabilities: number
  total_equity: number
  net_profit: number
}

interface AccountRow {
  id: number
  code: string
  title: string
  parent: number | null
  type: number | null
  group: string
  is_active: boolean
  has_dl: boolean
}

interface PartyRow {
  id: number
  name: string
  last_name: string
  economic_code: string
  national_id: string
  is_customer: boolean
  is_vendor: boolean
  is_employee: boolean
}

interface JobRow {
  id: number
  device_id: number
  kind: string
  state: string
  result: Record<string, unknown> | null
  error: string | null
  created_at: string
  finished_at: string | null
}

interface Paged<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

type Tab = "overview" | "vouchers" | "ledger" | "sheet" | "pnl" | "accounts" | "parties"

const TABS: { key: Tab; label: string; icon: typeof Activity }[] = [
  { key: "overview", label: "نمای کلی", icon: Activity },
  { key: "vouchers", label: "اسناد حسابداری", icon: FileSpreadsheet },
  { key: "ledger", label: "تراز آزمایشی", icon: Scale },
  { key: "sheet", label: "ترازنامه", icon: Landmark },
  { key: "pnl", label: "سود و زیان", icon: TrendingUp },
  { key: "accounts", label: "کدینگ حساب‌ها", icon: BookOpen },
  { key: "parties", label: "اشخاص", icon: Users },
]

const GROUP_LABELS: Record<string, string> = {
  asset: "دارایی",
  liability: "بدهی",
  equity: "سرمایه",
  revenue: "درآمد",
  expense: "هزینه",
  memo: "انتظامی",
  unknown: "نامشخص",
}

const JOB_LABELS: Record<string, string> = {
  ping: "پینگ",
  sync_full: "همگام‌سازی کامل",
  sync_incremental: "همگام‌سازی تدریجی",
  post_voucher: "ثبت سند",
}

const STATE_LABELS: Record<number, string> = {
  1: "تایید شده",
  2: "بررسی شده",
  3: "قطعی",
  4: "برگشتی",
}

const PAGE_SIZE = 25

const money = (value: number | null | undefined) => formatNumber(value ?? 0)

function extractError(error: unknown): string {
  const detail = (error as { response?: { data?: { detail?: string; error?: string } } })?.response?.data
  return detail?.detail || detail?.error || "خطا در دریافت اطلاعات از سرور"
}

// ---------------------------------------------------------------------------
// small building blocks
// ---------------------------------------------------------------------------

function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-2xl border border-slate-200 bg-white p-5", className)}>{children}</div>
  )
}

function Stat({
  label,
  value,
  hint,
  icon: Icon,
  tone = "slate",
}: {
  label: string
  value: string
  hint?: string
  icon: typeof Activity
  tone?: "slate" | "indigo" | "emerald" | "amber"
}) {
  const tones = {
    slate: "bg-slate-100 text-slate-600",
    indigo: "bg-indigo-50 text-indigo-600",
    emerald: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
  }
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-slate-500">{label}</p>
        <span className={cn("rounded-xl p-2", tones[tone])}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-2 text-xl font-semibold text-slate-900">{value}</p>
      {hint ? <p className="mt-1 text-[11px] text-slate-400">{hint}</p> : null}
    </div>
  )
}

function Empty({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-14 text-sm text-slate-400">
      <CircleAlert className="h-6 w-6" />
      {text}
    </div>
  )
}

function Spinner() {
  return (
    <div className="flex items-center justify-center gap-2 py-14 text-sm text-slate-500">
      <Loader2 className="h-4 w-4 animate-spin" />
      در حال بارگذاری…
    </div>
  )
}

function Pager({
  page,
  pages,
  count,
  onPage,
}: {
  page: number
  pages: number
  count: number
  onPage: (page: number) => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
      <span>
        {formatNumber(count)} ردیف — صفحه {formatNumber(page)} از {formatNumber(Math.max(pages, 1))}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPage(page - 1)}
          disabled={page <= 1}
          className="flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 disabled:opacity-40"
        >
          <ChevronRight className="h-3.5 w-3.5" />
          قبلی
        </button>
        <button
          type="button"
          onClick={() => onPage(page + 1)}
          disabled={page >= pages}
          className="flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 disabled:opacity-40"
        >
          بعدی
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// page
// ---------------------------------------------------------------------------

export default function SepidarPage() {
  const [tab, setTab] = useState<Tab>("overview")
  const [overview, setOverview] = useState<Overview | null>(null)
  const [devices, setDevices] = useState<Device[]>([])
  const [deviceId, setDeviceId] = useState<number | null>(null)
  const [fiscalYear, setFiscalYear] = useState<string>("")
  const [jobs, setJobs] = useState<JobRow[]>([])
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  const [loading, setLoading] = useState(false)

  // vouchers
  const [vouchers, setVouchers] = useState<VoucherRow[]>([])
  const [voucherCount, setVoucherCount] = useState(0)
  const [voucherPage, setVoucherPage] = useState(1)
  const [search, setSearch] = useState("")
  const [searchInput, setSearchInput] = useState("")
  const [detail, setDetail] = useState<VoucherDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  // reports
  const [ledger, setLedger] = useState<{ rows: LedgerRow[]; total_debit: number; total_credit: number } | null>(null)
  const [sheet, setSheet] = useState<BalanceSheet | null>(null)
  const [pnl, setPnl] = useState<ProfitLoss | null>(null)

  // master data
  const [accounts, setAccounts] = useState<AccountRow[]>([])
  const [accountCount, setAccountCount] = useState(0)
  const [accountPage, setAccountPage] = useState(1)
  const [parties, setParties] = useState<PartyRow[]>([])
  const [partyCount, setPartyCount] = useState(0)
  const [partyPage, setPartyPage] = useState(1)
  const [masterSearch, setMasterSearch] = useState("")
  const [masterQuery, setMasterQuery] = useState("")

  const query = useCallback(
    (extra: Record<string, string | number> = {}) => {
      const params: Record<string, string | number> = { ...extra }
      if (deviceId) params.device = deviceId
      return params
    },
    [deviceId],
  )

  const loadOverview = useCallback(async () => {
    try {
      const { data } = await api.get<Overview>("/staff/sepidar/overview/", { params: query() })
      setOverview(data)
      if (data.device) setDeviceId((current) => current ?? data.device!.id)
      if (data.devices?.length) setDevices(data.devices)
      setError("")
    } catch (err) {
      setError(extractError(err))
    }
  }, [query])

  const loadJobs = useCallback(async () => {
    try {
      const { data } = await api.get<{ results: JobRow[] }>("/staff/sepidar/jobs/", { params: query() })
      setJobs(data.results)
    } catch {
      // the queue is informational only
    }
  }, [query])

  useEffect(() => {
    void loadOverview()
    void loadJobs()
  }, [loadOverview, loadJobs])

  useEffect(() => {
    if (tab !== "vouchers") return
    let alive = true
    setLoading(true)
    api
      .get<Paged<VoucherRow>>("/staff/sepidar/vouchers/", {
        params: query({ page: voucherPage, page_size: PAGE_SIZE, q: search, fiscal_year: fiscalYear }),
      })
      .then(({ data }) => {
        if (!alive) return
        setVouchers(data.results)
        setVoucherCount(data.count)
      })
      .catch((err) => alive && setError(extractError(err)))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [tab, voucherPage, search, fiscalYear, query])

  useEffect(() => {
    if (tab !== "ledger" && tab !== "sheet" && tab !== "pnl") return
    let alive = true
    setLoading(true)
    const params = query(fiscalYear ? { fiscal_year: fiscalYear } : {})
    const call =
      tab === "ledger"
        ? api.get("/staff/sepidar/reports/trial-balance/", { params }).then(({ data }) => setLedger(data))
        : tab === "sheet"
          ? api.get("/staff/sepidar/reports/balance-sheet/", { params }).then(({ data }) => setSheet(data))
          : api.get("/staff/sepidar/reports/profit-loss/", { params }).then(({ data }) => setPnl(data))
    call
      .catch((err) => alive && setError(extractError(err)))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [tab, fiscalYear, query])

  useEffect(() => {
    if (tab !== "accounts" && tab !== "parties") return
    let alive = true
    setLoading(true)
    const path = tab === "accounts" ? "/staff/sepidar/accounts/" : "/staff/sepidar/parties/"
    const page = tab === "accounts" ? accountPage : partyPage
    api
      .get<Paged<AccountRow | PartyRow>>(path, { params: query({ page, page_size: PAGE_SIZE, q: masterQuery }) })
      .then(({ data }) => {
        if (!alive) return
        if (tab === "accounts") {
          setAccounts(data.results as AccountRow[])
          setAccountCount(data.count)
        } else {
          setParties(data.results as PartyRow[])
          setPartyCount(data.count)
        }
      })
      .catch((err) => alive && setError(extractError(err)))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [tab, accountPage, partyPage, masterQuery, query])

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim())
      setVoucherPage(1)
    }, 350)
    return () => clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    const timer = setTimeout(() => {
      setMasterQuery(masterSearch.trim())
      setAccountPage(1)
      setPartyPage(1)
    }, 350)
    return () => clearTimeout(timer)
  }, [masterSearch])

  const runJob = async (kind: string) => {
    setBusy(true)
    try {
      await api.post("/staff/sepidar/jobs/", { kind, device: deviceId })
      await loadJobs()
      setError("")
    } catch (err) {
      setError(extractError(err))
    } finally {
      setBusy(false)
    }
  }

  const openVoucher = async (id: number) => {
    setDetailLoading(true)
    try {
      const { data } = await api.get<VoucherDetail>(`/staff/sepidar/vouchers/${id}/`, { params: query() })
      setDetail(data)
    } catch (err) {
      setError(extractError(err))
    } finally {
      setDetailLoading(false)
    }
  }

  const device = overview?.device ?? null
  const fiscalYears = overview?.fiscal_years ?? []
  const voucherPages = Math.ceil(voucherCount / PAGE_SIZE)
  const accountPages = Math.ceil(accountCount / PAGE_SIZE)
  const partyPages = Math.ceil(partyCount / PAGE_SIZE)

  const activeYears = useMemo(() => fiscalYears.filter((fy) => fy.status === 1), [fiscalYears])

  return (
    <div className="space-y-5">
      {/* header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-slate-900">
            <Calculator className="h-5 w-5 text-indigo-500" />
            سپیدار
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            اطلاعات مالی کیس حسابداری، همگام‌شده روی پنل — خواندن بدون دست‌زدن به سپیدار
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {devices.length > 1 ? (
            <select
              value={deviceId ?? ""}
              onChange={(event) => setDeviceId(Number(event.target.value) || null)}
              className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm"
            >
              {devices.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          ) : null}
          {fiscalYears.length ? (
            <select
              value={fiscalYear}
              onChange={(event) => setFiscalYear(event.target.value)}
              className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm"
            >
              <option value="">سال مالی جاری</option>
              {fiscalYears.map((fy) => (
                <option key={fy.fiscal_year_id} value={fy.fiscal_year_id}>
                  سال مالی {fy.title}
                </option>
              ))}
            </select>
          ) : null}
          <Button variant="outline" size="sm" onClick={() => void loadOverview()} disabled={busy}>
            <RefreshCw className={cn("h-4 w-4", busy && "animate-spin")} />
            به‌روزرسانی
          </Button>
          <Button size="sm" onClick={() => void runJob("sync_full")} disabled={busy || !device?.is_online}>
            <Play className="h-4 w-4" />
            همگام‌سازی کامل
          </Button>
        </div>
      </div>

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>
      ) : null}

      {/* tabs */}
      <div className="flex flex-wrap gap-1 rounded-2xl border border-slate-200 bg-white p-1.5">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={cn(
              "flex items-center gap-2 rounded-xl px-3 py-2 text-sm transition-colors",
              tab === key
                ? "bg-indigo-600 text-white"
                : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-500">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        تمام مبالغ به <strong className="font-semibold text-slate-700">ریال</strong> و کامل (بدون گرد کردن و بدون
        کسر ارقام) نمایش داده می‌شود؛ منبع اعداد: دیتابیس سپیدار (واحد پایه: ریال).
      </div>

      {/* ---------------------------------------------------------------- */}
      {tab === "overview" ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="اسناد حسابداری"
              value={money(overview?.counts.vouchers)}
              hint={`${money(overview?.counts.voucher_items)} ردیف سند`}
              icon={FileSpreadsheet}
              tone="indigo"
            />
            <Stat
              label="جمع بدهکار"
              value={money(overview?.totals.debit)}
              hint="ریال"
              icon={TrendingUp}
              tone="emerald"
            />
            <Stat
              label="جمع بستانکار"
              value={money(overview?.totals.credit)}
              hint="ریال"
              icon={TrendingDown}
              tone="amber"
            />
            <Stat
              label="حساب‌ها / اشخاص"
              value={`${money(overview?.counts.accounts)} / ${money(overview?.counts.parties)}`}
              hint="کدینگ و طرف‌حساب"
              icon={Users}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-800">دستگاه ایجنت</h2>
                <span
                  className={cn(
                    "flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px]",
                    device?.is_online
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-slate-100 text-slate-500",
                  )}
                >
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      device?.is_online ? "bg-emerald-500" : "bg-slate-400",
                    )}
                  />
                  {device?.is_online ? "آنلاین" : "آفلاین"}
                </span>
              </div>
              {device ? (
                <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-slate-400">نام</dt>
                    <dd className="text-slate-800">{device.name}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-400">میزبان</dt>
                    <dd className="text-slate-800">{device.host || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-400">نسخهٔ ایجنت / سپیدار</dt>
                    <dd className="text-slate-800">
                      {device.version || "—"} / {device.sepidar_version || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-400">دیتابیس</dt>
                    <dd className="text-slate-800" dir="ltr">
                      {device.sql_instance || "—"} · {device.database_name || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-400">آخرین ارتباط</dt>
                    <dd className="text-slate-800">{formatDate(device.last_seen_at)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-400">آخرین همگام‌سازی</dt>
                    <dd className="text-slate-800">{formatDate(device.last_sync_at)}</dd>
                  </div>
                </dl>
              ) : (
                <Empty text="هنوز دستگاهی به پنل وصل نشده است" />
              )}
            </Card>

            <Card>
              <h2 className="text-sm font-semibold text-slate-800">سال‌های مالی</h2>
              <div className="mt-3 space-y-2">
                {activeYears.length ? (
                  activeYears.map((fy) => (
                    <div
                      key={fy.fiscal_year_id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-sm"
                    >
                      <span className="text-slate-800">سال مالی {fy.title}</span>
                      <span className="text-[11px] text-slate-400">
                        {formatJalaliShort(fy.start_date)} تا {formatJalaliShort(fy.end_date)}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-sm text-slate-400">سال مالی ثبت نشده</p>
                )}
              </div>
              <div className="mt-4 space-y-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => void runJob("sync_incremental")}
                  disabled={busy || !device?.is_online}
                >
                  <ArrowLeftRight className="h-4 w-4" />
                  همگام‌سازی ۲۴ ساعت گذشته
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full"
                  onClick={() => void runJob("ping")}
                  disabled={busy}
                >
                  <Activity className="h-4 w-4" />
                  تست اتصال ایجنت
                </Button>
              </div>
            </Card>
          </div>

          <Card className="p-0">
            <div className="flex items-center justify-between px-5 py-3">
              <h2 className="text-sm font-semibold text-slate-800">صف دستورها</h2>
              <button
                type="button"
                onClick={() => void loadJobs()}
                className="text-xs text-indigo-600 hover:text-indigo-700"
              >
                بروزرسانی
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-2 font-medium">#</th>
                    <th className="px-4 py-2 font-medium">دستور</th>
                    <th className="px-4 py-2 font-medium">وضعیت</th>
                    <th className="px-4 py-2 font-medium">نتیجه</th>
                    <th className="px-4 py-2 font-medium">زمان</th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.length ? (
                    jobs.slice(0, 12).map((job) => (
                      <tr key={job.id} className="border-t border-slate-100">
                        <td className="px-4 py-2 text-slate-400">{job.id}</td>
                        <td className="px-4 py-2 text-slate-700">{JOB_LABELS[job.kind] ?? job.kind}</td>
                        <td className="px-4 py-2">
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[11px]",
                              job.state === "done"
                                ? "bg-emerald-50 text-emerald-700"
                                : job.state === "failed"
                                  ? "bg-rose-50 text-rose-700"
                                  : job.state === "sent"
                                    ? "bg-amber-50 text-amber-700"
                                    : "bg-slate-100 text-slate-600",
                            )}
                          >
                            {job.state === "done"
                              ? "انجام شد"
                              : job.state === "failed"
                                ? "خطا"
                                : job.state === "sent"
                                  ? "در حال اجرا"
                                  : job.state === "cancelled"
                                    ? "لغو شده"
                                    : "در صف"}
                          </span>
                        </td>
                        <td className="max-w-72 truncate px-4 py-2 text-xs text-slate-500">
                          {job.error || (job.result ? JSON.stringify(job.result) : "—")}
                        </td>
                        <td className="px-4 py-2 text-xs text-slate-400">{formatDate(job.created_at)}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-400">
                        دستوری ثبت نشده است
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      ) : null}

      {/* ---------------------------------------------------------------- */}
      {tab === "vouchers" ? (
        <Card className="p-0">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
            <div className="relative flex-1 min-w-56">
              <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="جست‌وجو در شماره سند، شرح یا شمارهٔ مرجع"
                className="h-10 pr-9"
              />
            </div>
            <span className="text-xs text-slate-500">{formatNumber(voucherCount)} سند</span>
          </div>

          {loading ? (
            <Spinner />
          ) : vouchers.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">شماره</th>
                    <th className="px-3 py-2 font-medium">تاریخ</th>
                    <th className="px-3 py-2 font-medium">شرح</th>
                    <th className="px-3 py-2 font-medium">بدهکار (ریال)</th>
                    <th className="px-3 py-2 font-medium">بستانکار (ریال)</th>
                    <th className="px-3 py-2 font-medium">ردیف</th>
                    <th className="px-3 py-2 font-medium">وضعیت</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {vouchers.map((voucher) => (
                    <tr key={voucher.id} className="border-t border-slate-100 hover:bg-slate-50/60">
                      <td className="px-3 py-2 font-medium text-slate-800">{money(voucher.number)}</td>
                      <td className="px-3 py-2 text-slate-600">{formatJalaliShort(voucher.date)}</td>
                      <td className="max-w-64 truncate px-3 py-2 text-slate-600">
                        {voucher.description || "—"}
                      </td>
                      <td className="px-3 py-2 text-slate-700">{money(voucher.total_debit)}</td>
                      <td className="px-3 py-2 text-slate-700">{money(voucher.total_credit)}</td>
                      <td className="px-3 py-2 text-slate-500">{money(voucher.item_count)}</td>
                      <td className="px-3 py-2">
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[11px]",
                            voucher.is_balanced
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-700",
                          )}
                        >
                          {voucher.is_balanced ? "متوازن" : "نامتوازن"}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-left">
                        <button
                          type="button"
                          onClick={() => void openVoucher(voucher.id)}
                          className="text-xs text-indigo-600 hover:text-indigo-700"
                        >
                          جزئیات
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty text="سندی با این شرایط پیدا نشد" />
          )}

          {vouchers.length ? (
            <Pager
              page={voucherPage}
              pages={voucherPages}
              count={voucherCount}
              onPage={setVoucherPage}
            />
          ) : null}
        </Card>
      ) : null}

      {/* ---------------------------------------------------------------- */}
      {tab === "ledger" ? (
        <Card className="p-0">
          <div className="flex items-center justify-between px-5 py-3">
            <h2 className="text-sm font-semibold text-slate-800">تراز آزمایشی</h2>
            <span className="text-xs text-slate-500">
              جمع بدهکار {money(ledger?.total_debit)} ریال · جمع بستانکار {money(ledger?.total_credit)} ریال
            </span>
          </div>
          {loading ? (
            <Spinner />
          ) : ledger?.rows.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-2 font-medium">کد</th>
                    <th className="px-4 py-2 font-medium">عنوان حساب</th>
                    <th className="px-4 py-2 font-medium">گروه</th>
                    <th className="px-4 py-2 font-medium">بدهکار (ریال)</th>
                    <th className="px-4 py-2 font-medium">بستانکار (ریال)</th>
                    <th className="px-4 py-2 font-medium">مانده (ریال)</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.rows.map((row) => (
                    <tr key={row.account_ref} className="border-t border-slate-100">
                      <td className="px-4 py-2 font-mono text-xs text-slate-500">{row.code || "—"}</td>
                      <td className="px-4 py-2 text-slate-800">{row.title}</td>
                      <td className="px-4 py-2 text-xs text-slate-500">{GROUP_LABELS[row.group] ?? row.group}</td>
                      <td className="px-4 py-2 text-slate-700">{row.debit ? money(row.debit) : "—"}</td>
                      <td className="px-4 py-2 text-slate-700">{row.credit ? money(row.credit) : "—"}</td>
                      <td className="px-4 py-2 font-medium text-slate-900">
                        {money(row.balance_abs)}{" "}
                        <span className="text-[11px] font-normal text-slate-400">
                          {row.side === "debit" ? "بدهکار" : "بستانکار"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty text="برای این سال مالی گردشی ثبت نشده است" />
          )}
        </Card>
      ) : null}

      {/* ---------------------------------------------------------------- */}
      {tab === "sheet" ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="جمع دارایی‌ها" value={money(sheet?.total_assets)} hint="ریال" icon={Wallet} tone="indigo" />
            <Stat label="جمع بدهی‌ها" value={money(sheet?.total_liabilities)} hint="ریال" icon={Landmark} tone="amber" />
            <Stat
              label="سرمایه + سود"
              value={money((sheet?.total_equity ?? 0) + (sheet?.net_profit ?? 0))}
              hint={`سود دوره: ${money(sheet?.net_profit)} ریال`}
              icon={Scale}
              tone="emerald"
            />
          </div>
          {loading ? (
            <Card>
              <Spinner />
            </Card>
          ) : (
            <div className="grid gap-4 lg:grid-cols-3">
              {(
                [
                  { title: "دارایی‌ها", rows: sheet?.assets ?? [], total: sheet?.total_assets ?? 0 },
                  { title: "بدهی‌ها", rows: sheet?.liabilities ?? [], total: sheet?.total_liabilities ?? 0 },
                  { title: "سرمایه", rows: sheet?.equity ?? [], total: sheet?.total_equity ?? 0 },
                ] satisfies { title: string; rows: LedgerRow[]; total: number }[]
              ).map((section) => (
                <Card key={section.title} className="p-0">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <h3 className="text-sm font-semibold text-slate-800">{section.title}</h3>
                    <span className="text-xs text-slate-500">{money(section.total)}</span>
                  </div>
                  <ul className="divide-y divide-slate-100">
                    {section.rows.length ? (
                      section.rows.map((row) => (
                        <li key={row.account_ref} className="flex items-center justify-between px-4 py-2 text-sm">
                          <span className="truncate text-slate-700">{row.title}</span>
                          <span className="shrink-0 text-slate-900">{money(row.amount ?? 0)}</span>
                        </li>
                      ))
                    ) : (
                      <li className="px-4 py-8 text-center text-xs text-slate-400">موردی ثبت نشده</li>
                    )}
                  </ul>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* ---------------------------------------------------------------- */}
      {tab === "pnl" ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="جمع درآمد" value={money(pnl?.total_revenue)} hint="ریال" icon={TrendingUp} tone="emerald" />
            <Stat label="جمع هزینه" value={money(pnl?.total_expense)} hint="ریال" icon={TrendingDown} tone="amber" />
            <Stat
              label="سود / زیان دوره"
              value={money(pnl?.net)}
              hint={(pnl?.net ?? 0) >= 0 ? "سود (ریال)" : "زیان (ریال)"}
              icon={Calculator}
              tone="indigo"
            />
          </div>
          {loading ? (
            <Card>
              <Spinner />
            </Card>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {(
                [
                  { title: "درآمدها", rows: pnl?.revenue ?? [], total: pnl?.total_revenue ?? 0 },
                  { title: "هزینه‌ها", rows: pnl?.expense ?? [], total: pnl?.total_expense ?? 0 },
                ] satisfies { title: string; rows: LedgerRow[]; total: number }[]
              ).map((section) => (
                <Card key={section.title} className="p-0">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <h3 className="text-sm font-semibold text-slate-800">{section.title}</h3>
                    <span className="text-xs text-slate-500">{money(section.total)}</span>
                  </div>
                  <table className="w-full text-right text-sm">
                    <tbody>
                      {section.rows.length ? (
                        section.rows.map((row) => (
                          <tr key={row.account_ref} className="border-b border-slate-50 last:border-0">
                            <td className="px-4 py-2 font-mono text-xs text-slate-400">{row.code}</td>
                            <td className="px-2 py-2 text-slate-700">{row.title}</td>
                            <td className="px-4 py-2 text-left text-slate-900">{money(row.amount ?? 0)}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td className="px-4 py-8 text-center text-xs text-slate-400">موردی ثبت نشده</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* ---------------------------------------------------------------- */}
      {tab === "accounts" ? (
        <Card className="p-0">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
            <div className="relative flex-1 min-w-56">
              <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={masterSearch}
                onChange={(event) => setMasterSearch(event.target.value)}
                placeholder="جست‌وجو در کد یا عنوان حساب"
                className="h-10 pr-9"
              />
            </div>
            <span className="text-xs text-slate-500">{formatNumber(accountCount)} حساب</span>
          </div>
          {loading ? (
            <Spinner />
          ) : accounts.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-2 font-medium">کد</th>
                    <th className="px-4 py-2 font-medium">عنوان</th>
                    <th className="px-4 py-2 font-medium">گروه</th>
                    <th className="px-4 py-2 font-medium">تفصیلی</th>
                    <th className="px-4 py-2 font-medium">وضعیت</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((account) => (
                    <tr key={account.id} className="border-t border-slate-100">
                      <td className="px-4 py-2 font-mono text-xs text-slate-500">{account.code}</td>
                      <td className="px-4 py-2 text-slate-800">{account.title}</td>
                      <td className="px-4 py-2 text-xs text-slate-500">
                        {GROUP_LABELS[account.group] ?? account.group}
                      </td>
                      <td className="px-4 py-2 text-xs text-slate-500">{account.has_dl ? "دارد" : "—"}</td>
                      <td className="px-4 py-2">
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[11px]",
                            account.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500",
                          )}
                        >
                          {account.is_active ? "فعال" : "غیرفعال"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty text="حسابی پیدا نشد" />
          )}
          {accounts.length ? (
            <Pager page={accountPage} pages={accountPages} count={accountCount} onPage={setAccountPage} />
          ) : null}
        </Card>
      ) : null}

      {/* ---------------------------------------------------------------- */}
      {tab === "parties" ? (
        <Card className="p-0">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
            <div className="relative flex-1 min-w-56">
              <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={masterSearch}
                onChange={(event) => setMasterSearch(event.target.value)}
                placeholder="جست‌وجو در نام یا کد اقتصادی"
                className="h-10 pr-9"
              />
            </div>
            <span className="text-xs text-slate-500">{formatNumber(partyCount)} شخص</span>
          </div>
          {loading ? (
            <Spinner />
          ) : parties.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-2 font-medium">نام</th>
                    <th className="px-4 py-2 font-medium">نام خانوادگی</th>
                    <th className="px-4 py-2 font-medium">کد اقتصادی</th>
                    <th className="px-4 py-2 font-medium">شناسه ملی</th>
                    <th className="px-4 py-2 font-medium">نقش</th>
                  </tr>
                </thead>
                <tbody>
                  {parties.map((party) => (
                    <tr key={party.id} className="border-t border-slate-100">
                      <td className="px-4 py-2 text-slate-800">{party.name || "—"}</td>
                      <td className="px-4 py-2 text-slate-700">{party.last_name || "—"}</td>
                      <td className="px-4 py-2 font-mono text-xs text-slate-500">{party.economic_code || "—"}</td>
                      <td className="px-4 py-2 font-mono text-xs text-slate-500">{party.national_id || "—"}</td>
                      <td className="px-4 py-2 text-xs text-slate-500">
                        {[
                          party.is_customer ? "مشتری" : "",
                          party.is_vendor ? "فروشنده" : "",
                          party.is_employee ? "کارمند" : "",
                        ]
                          .filter(Boolean)
                          .join(" · ") || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty text="شخصی پیدا نشد" />
          )}
          {parties.length ? (
            <Pager page={partyPage} pages={partyPages} count={partyCount} onPage={setPartyPage} />
          ) : null}
        </Card>
      ) : null}

      {/* voucher drawer */}
      {detail || detailLoading ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 backdrop-blur-sm">
          <div className="mt-10 w-full max-w-4xl rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  سند شمارهٔ {money(detail?.number)}
                  {detail ? (
                    <span className="mr-2 text-xs font-normal text-slate-500">
                      {formatJalaliShort(detail.date)} · {STATE_LABELS[detail.state ?? 0] ?? "—"}
                    </span>
                  ) : null}
                </h2>
                {detail?.description ? (
                  <p className="mt-1 text-xs text-slate-500">{detail.description}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {detailLoading && !detail ? (
              <Spinner />
            ) : detail ? (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-500">
                      <tr>
                        <th className="px-4 py-2 font-medium">#</th>
                        <th className="px-4 py-2 font-medium">کد</th>
                        <th className="px-4 py-2 font-medium">حساب</th>
                        <th className="px-4 py-2 font-medium">شرح</th>
                        <th className="px-4 py-2 font-medium">بدهکار (ریال)</th>
                        <th className="px-4 py-2 font-medium">بستانکار (ریال)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.items.map((item) => (
                        <tr key={item.row} className="border-t border-slate-100">
                          <td className="px-4 py-2 text-slate-400">{item.row}</td>
                          <td className="px-4 py-2 font-mono text-xs text-slate-500">{item.account_code || "—"}</td>
                          <td className="px-4 py-2 text-slate-800">{item.account_title || "—"}</td>
                          <td className="max-w-64 truncate px-4 py-2 text-xs text-slate-500">
                            {item.description || "—"}
                          </td>
                          <td className="px-4 py-2 text-slate-700">{item.debit ? money(item.debit) : "—"}</td>
                          <td className="px-4 py-2 text-slate-700">{item.credit ? money(item.credit) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-slate-50 text-xs">
                      <tr>
                        <td colSpan={4} className="px-4 py-2 text-slate-500">
                          جمع
                        </td>
                        <td className="px-4 py-2 font-medium text-slate-900">{money(detail.total_debit)}</td>
                        <td className="px-4 py-2 font-medium text-slate-900">{money(detail.total_credit)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
                  <span>
                    شمارهٔ روزانه {money(detail.daily_number)} · مرجع {detail.reference_number || "—"}
                  </span>
                  <span>{money(detail.item_count)} ردیف</span>
                </div>
              </>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
