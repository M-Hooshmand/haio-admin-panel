"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Inbox,
  Loader2,
  MessageSquare,
  MonitorSmartphone,
  RefreshCw,
  Search,
  Send,
  Server,
  User,
  XCircle,
} from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { formatJalali } from "@/lib/jalali"
import { useAuthStore } from "@/stores/auth-store"

interface SmartDeskRow {
  id: number
  code: string
  state: string
  state_display: string
  user: number
  user_name: string
  user_email: string
  user_mobile: string
  ticket: string | null
  ticket_subject: string
  note: string
  os: string
  host: string
  created_at: string
  connected_at: string | null
  ended_at: string | null
  wait_until: number
  messages_count: number
  has_staff_reply: boolean
}

interface SmartDeskMessage {
  id: number
  side: "staff" | "customer"
  kind: "reply" | "report"
  body: string
  author_name: string
  created_at: string
}

interface SmartDeskDetail extends SmartDeskRow {
  messages: SmartDeskMessage[]
}

interface Page<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

const PAGE_SIZE = 20

const STATE_STYLES: Record<string, string> = {
  waiting: "border-amber-200 bg-amber-50 text-amber-700",
  connected: "border-sky-200 bg-sky-50 text-sky-700",
  done: "border-emerald-200 bg-emerald-50 text-emerald-700",
  expired: "border-slate-200 bg-slate-100 text-slate-500",
  cancelled: "border-rose-200 bg-rose-50 text-rose-700",
}

const STATE_FILTERS = [
  { value: "", label: "همه" },
  { value: "waiting", label: "در انتظار" },
  { value: "connected", label: "متصل" },
  { value: "done", label: "انجام شد" },
  { value: "expired", label: "منقضی" },
  { value: "cancelled", label: "لغو" },
]

const ENDED_STATES = new Set(["done", "cancelled", "expired"])

const OS_LABELS: Record<string, string> = {
  windows: "ویندوز",
  mac: "مک",
  macos: "مک",
  linux: "لینوکس",
}

function extractError(error: unknown): string {
  const status = (error as { response?: { status?: number } })?.response?.status
  if (status === 403) return "برای این عملیات دسترسی مدیر لازم است."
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

function formatStamp(value?: string | null): string {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return `${formatJalali(value)} · ${date.toLocaleTimeString("fa-IR", {
    hour: "2-digit",
    minute: "2-digit",
  })}`
}

function StateBadge({ state, label }: { state: string; label?: string }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-lg border px-2 py-0.5 text-[11px]",
        STATE_STYLES[state] ?? "border-slate-200 bg-slate-50 text-slate-600",
      )}
    >
      {label ?? state}
    </span>
  )
}

type NoticeTone = "success" | "error"

export default function SmartDeskPage() {
  const role = useAuthStore((state) => state.role)

  const [rows, setRows] = useState<SmartDeskRow[]>([])
  const [count, setCount] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const [searchInput, setSearchInput] = useState("")
  const [search, setSearch] = useState("")
  const [stateFilter, setStateFilter] = useState("")

  const [selectedId, setSelectedId] = useState<number | null>(null)

  const [notice, setNotice] = useState<{ tone: NoticeTone; text: string } | null>(null)

  const notify = useCallback((tone: NoticeTone, text: string) => {
    setNotice({ tone, text })
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 4500)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 400)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const fetchRows = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const params: Record<string, string | number> = { page, page_size: PAGE_SIZE }
      if (search) params.q = search
      if (stateFilter) params.state = stateFilter
      const { data } = await api.get<Page<SmartDeskRow>>("/staff/supportagent/", { params })
      setRows(data.results)
      setCount(data.count)
    } catch (err) {
      setError(extractError(err))
    } finally {
      setLoading(false)
    }
  }, [page, search, stateFilter])

  useEffect(() => {
    void fetchRows()
  }, [fetchRows])

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <MonitorSmartphone className="h-4 w-4" />
          <span>
            {loading && !rows.length
              ? "در حال دریافت درخواست‌ها…"
              : `${count.toLocaleString("fa-IR")} درخواست پشتیبانی هوشمند`}
          </span>
        </div>
        <Button variant="outline" size="sm" onClick={() => void fetchRows()} disabled={loading}>
          <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
          بروزرسانی
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3">
        {STATE_FILTERS.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => {
              setStateFilter(item.value)
              setPage(1)
            }}
            className={cn(
              "rounded-xl px-3 py-2 text-xs transition-colors",
              stateFilter === item.value
                ? "bg-indigo-50 font-medium text-indigo-700"
                : "text-slate-600 hover:bg-slate-50",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white lg:col-start-2 lg:row-start-1">
          <div className="border-b border-slate-100 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="جستجو در کد، ایمیل، موبایل یا توضیح…"
                className="pr-9"
              />
            </div>
          </div>

          <div className="max-h-[calc(100vh-19rem)] divide-y divide-slate-100 overflow-y-auto">
            {loading && rows.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-16 text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin" />
                <span className="text-xs">در حال دریافت درخواست‌ها…</span>
              </div>
            ) : null}

            {!loading && rows.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-16 text-slate-400">
                <Inbox className="h-6 w-6" />
                <span className="text-xs">درخواستی با این فیلترها پیدا نشد.</span>
              </div>
            ) : null}

            {rows.map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => setSelectedId(row.id)}
                className={cn(
                  "block w-full px-4 py-3 text-right transition-colors hover:bg-slate-50",
                  selectedId === row.id && "bg-indigo-50/60",
                )}
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-slate-700" dir="ltr">
                    {row.code}
                  </span>
                  <StateBadge state={row.state} label={row.state_display} />
                  {row.has_staff_reply ? (
                    <span
                      className="ms-auto inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700"
                      title="کارشناس پاسخ داده است"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      پاسخ داده شد
                    </span>
                  ) : null}
                </div>

                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-slate-800">
                    {row.user_name || "—"}
                  </span>
                  <span className="shrink-0 text-[10px] text-slate-400">
                    {formatJalali(row.created_at)}
                  </span>
                </div>

                <div className="mt-0.5 truncate text-[11px] text-slate-400">
                  {row.user_email || row.user_mobile || "—"}
                </div>

                {row.ticket_subject ? (
                  <div className="mt-1 truncate text-[11px] text-slate-500">
                    تیکت: {row.ticket_subject}
                  </div>
                ) : null}

                {row.messages_count > 0 ? (
                  <div className="mt-1.5 flex items-center gap-1 text-[10px] text-slate-400">
                    <MessageSquare className="h-3 w-3" />
                    {row.messages_count.toLocaleString("fa-IR")} پیام
                  </div>
                ) : null}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2 text-xs text-slate-500">
            <span>
              صفحه {page.toLocaleString("fa-IR")} از {pages.toLocaleString("fa-IR")}
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1 || loading}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                <ChevronRight className="h-4 w-4" />
                قبلی
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= pages || loading}
                onClick={() => setPage((current) => current + 1)}
              >
                بعدی
                <ChevronLeft className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

        <div className="lg:col-start-1 lg:row-start-1">
          {selectedId ? (
            <RequestDetail
              key={selectedId}
              requestId={selectedId}
              canClose={role === "MANAGER"}
              onChanged={() => void fetchRows()}
              notify={notify}
            />
          ) : (
            <div className="flex h-full min-h-[320px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-slate-400">
              <MonitorSmartphone className="h-8 w-8" />
              <p className="text-sm">یک درخواست را از فهرست انتخاب کنید.</p>
              <p className="text-[11px]">
                گفت‌وگو، اطلاعات دستگاه و زمان‌های نشست اینجا نمایش داده می‌شود.
              </p>
            </div>
          )}
        </div>
      </div>

      {notice ? (
        <div
          className={cn(
            "fixed bottom-5 left-5 z-50 flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm shadow-lg",
            notice.tone === "success"
              ? "bg-emerald-600 text-white"
              : "bg-rose-600 text-white",
          )}
        >
          {notice.tone === "success" ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <XCircle className="h-4 w-4" />
          )}
          {notice.text}
        </div>
      ) : null}
    </div>
  )
}

function RequestDetail({
  requestId,
  canClose,
  onChanged,
  notify,
}: {
  requestId: number
  canClose: boolean
  onChanged: () => void
  notify: (tone: NoticeTone, text: string) => void
}) {
  const [row, setRow] = useState<SmartDeskDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [reply, setReply] = useState("")
  const [sending, setSending] = useState(false)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const threadRef = useRef<HTMLDivElement | null>(null)
  const tempId = useRef(-1)

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true)
      try {
        const { data } = await api.get<SmartDeskDetail>(`/staff/supportagent/${requestId}/`)
        setRow(data)
      } catch (err) {
        // A failed background poll must not interrupt the agent with a toast
        // every 15 s — only the first, user-initiated load reports errors.
        if (!silent) {
          setRow(null)
          notify("error", extractError(err))
        }
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [requestId, notify],
  )

  useEffect(() => {
    void load()
    const timer = window.setInterval(() => {
      void load(true)
    }, 15000)
    return () => window.clearInterval(timer)
  }, [load])

  const messageCount = row?.messages.length ?? 0

  useEffect(() => {
    if (threadRef.current) threadRef.current.scrollTop = threadRef.current.scrollHeight
  }, [messageCount])

  const copyCode = async () => {
    if (!row) return
    try {
      await navigator.clipboard.writeText(row.code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      notify("error", "کپی کد نشست انجام نشد.")
    }
  }

  const submitReply = async (event: React.FormEvent) => {
    event.preventDefault()
    const body = reply.trim()
    if (!body || !row) return

    const optimistic: SmartDeskMessage = {
      id: tempId.current--,
      side: "staff",
      kind: "reply",
      body,
      author_name: "کارشناس",
      created_at: new Date().toISOString(),
    }

    setSending(true)
    setReply("")
    setRow((current) =>
      current
        ? {
            ...current,
            messages: [...current.messages, optimistic],
            messages_count: current.messages_count + 1,
          }
        : current,
    )

    try {
      const { data } = await api.post<SmartDeskMessage>(
        `/staff/supportagent/${requestId}/messages/`,
        { body },
      )
      setRow((current) =>
        current
          ? {
              ...current,
              messages: current.messages.map((message) =>
                message.id === optimistic.id ? data : message,
              ),
              has_staff_reply: true,
            }
          : current,
      )
      notify("success", "پاسخ برای مشتری ثبت شد.")
      onChanged()
      void load(true)
    } catch (err) {
      setRow((current) =>
        current
          ? {
              ...current,
              messages: current.messages.filter((message) => message.id !== optimistic.id),
              messages_count: Math.max(0, current.messages_count - 1),
            }
          : current,
      )
      setReply(body)
      notify("error", extractError(err))
    } finally {
      setSending(false)
    }
  }

  const closeRequest = async () => {
    setBusy(true)
    try {
      const { data } = await api.post<SmartDeskDetail>(
        `/staff/supportagent/${requestId}/state/`,
        { state: "done" },
      )
      setRow(data)
      notify("success", "درخواست بسته شد.")
      onChanged()
    } catch (err) {
      notify("error", extractError(err))
    } finally {
      setBusy(false)
    }
  }

  if (loading && !row) {
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-400">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    )
  }

  if (!row) {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white text-slate-400">
        <XCircle className="h-6 w-6" />
        <p className="text-xs">دریافت جزئیات درخواست ناموفق بود.</p>
      </div>
    )
  }

  const ended = ENDED_STATES.has(row.state)

  return (
    <div className="flex max-h-[calc(100vh-11rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void copyCode()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2 py-1 font-mono text-xs text-slate-700 transition-colors hover:bg-slate-200"
              dir="ltr"
              title="کپی کد نشست"
            >
              {row.code}
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-slate-400" />
              )}
            </button>
            <StateBadge state={row.state} label={row.state_display} />
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <User className="h-3.5 w-3.5 text-slate-400" />
              {row.user_name || "—"}
            </span>
            <span className="text-slate-400">{row.user_email || row.user_mobile || ""}</span>
          </div>
          {row.ticket_subject ? (
            <div className="mt-1 text-[11px] text-slate-400">تیکت: {row.ticket_subject}</div>
          ) : null}
        </div>

        {canClose && !ended ? (
          <Button variant="outline" size="sm" onClick={() => void closeRequest()} disabled={busy}>
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            بستن درخواست
          </Button>
        ) : null}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4 scrollbar-thin">
        <div className="rounded-xl border-s-4 border-indigo-300 bg-slate-50 p-3">
          <div className="mb-1 text-[11px] text-slate-400">توضیح مشتری</div>
          <p className="whitespace-pre-wrap text-sm leading-7 text-slate-700">
            {row.note || "مشتری توضیحی ننوشته است."}
          </p>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2">
            <Server className="h-4 w-4 text-slate-400" />
            <div className="min-w-0">
              <div className="text-[10px] text-slate-400">دستگاه</div>
              <div className="truncate font-mono text-xs text-slate-700" dir="ltr">
                {row.host || "—"}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2">
            <MonitorSmartphone className="h-4 w-4 text-slate-400" />
            <div>
              <div className="text-[10px] text-slate-400">سیستم‌عامل</div>
              <div className="text-xs text-slate-700">
                {OS_LABELS[row.os] ?? row.os ?? "—"}
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-2 rounded-xl bg-slate-50/70 p-3 text-[11px] text-slate-500 sm:grid-cols-3">
          <div>
            <div className="flex items-center gap-1 text-slate-400">
              <Clock className="h-3 w-3" />
              درخواست
            </div>
            <div className="mt-1">{formatStamp(row.created_at)}</div>
          </div>
          <div>
            <div className="flex items-center gap-1 text-slate-400">
              <Clock className="h-3 w-3" />
              اتصال
            </div>
            <div className="mt-1">{formatStamp(row.connected_at)}</div>
          </div>
          <div>
            <div className="flex items-center gap-1 text-slate-400">
              <Clock className="h-3 w-3" />
              پایان
            </div>
            <div className="mt-1">{formatStamp(row.ended_at)}</div>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-3">
          <div className="mb-2 flex items-center gap-1 text-[11px] text-slate-400">
            <MessageSquare className="h-3.5 w-3.5" />
            گفت‌وگو
          </div>

          {row.messages.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-[11px] text-slate-400">
              هنوز پیامی در این درخواست ثبت نشده است.
            </div>
          ) : null}

          <div ref={threadRef} className="max-h-80 space-y-2 overflow-y-auto scrollbar-thin">
            {row.messages.map((message) =>
              message.kind === "report" ? (
                <div
                  key={message.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                >
                  <div className="mb-1 flex items-center gap-1 text-[10px] font-medium text-slate-500">
                    <Inbox className="h-3 w-3" />
                    گزارش خودکار
                    <span className="font-normal text-slate-400">
                      {formatStamp(message.created_at)}
                    </span>
                  </div>
                  <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-6 text-slate-600">
                    {message.body}
                  </pre>
                </div>
              ) : (
                <div
                  key={message.id}
                  className={cn(
                    "flex",
                    message.side === "staff" ? "justify-start" : "justify-end",
                  )}
                >
                  <div
                    className={cn(
                      "max-w-[85%] rounded-2xl px-3 py-2",
                      message.side === "staff"
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 text-slate-700",
                    )}
                  >
                    <div
                      className={cn(
                        "mb-1 flex items-center gap-1.5 text-[10px]",
                        message.side === "staff" ? "text-indigo-100" : "text-slate-400",
                      )}
                    >
                      <span className="font-medium">
                        {message.side === "staff" ? "کارشناس" : "مشتری"}
                      </span>
                      <span>{message.author_name}</span>
                      <span>{formatStamp(message.created_at)}</span>
                    </div>
                    <p className="whitespace-pre-wrap text-sm leading-6">{message.body}</p>
                  </div>
                </div>
              ),
            )}
          </div>
        </div>
      </div>

      <div className="border-t border-slate-100 p-4">
        {!canClose && !ended ? (
          <p className="mb-2 text-[11px] text-amber-600">
            بستن درخواست فقط توسط مدیر امکان‌پذیر است.
          </p>
        ) : null}
        <form onSubmit={submitReply} className="space-y-2">
          <textarea
            value={reply}
            onChange={(event) => setReply(event.target.value)}
            placeholder="پاسخ خود را برای مشتری بنویسید…"
            rows={3}
            maxLength={4000}
            className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-100"
          />
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>پاسخ در گفت‌وگوی مشتری ثبت و نمایش داده می‌شود.</span>
            <Button type="submit" size="sm" disabled={sending || !reply.trim()}>
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              ارسال پاسخ
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
