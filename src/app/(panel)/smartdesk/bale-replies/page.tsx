"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  Bot,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Download,
  FileText,
  Image as ImageIcon,
  Inbox,
  Loader2,
  Megaphone,
  Mic,
  Paperclip,
  Phone,
  RefreshCw,
  Search,
  User,
} from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { formatJalali } from "@/lib/jalali"

interface BaleReply {
  id: number
  update_id: number
  message_id: number
  chat_id: number
  bale_user_id: number
  username: string
  first_name: string
  last_name: string
  display_name: string
  kind: string
  kind_display: string
  text: string
  file_id: string
  reply_to_message_id: number | null
  mobile: string
  campaign: number | null
  campaign_name: string
  user: number | null
  user_name: string
  handled: boolean
  handled_by_name: string
  handled_at: string | null
  received_at: string
  created_at: string
}

interface Page<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

const PAGE_SIZE = 20

const HANDLED_FILTERS = [
  { value: "", label: "همه" },
  { value: "false", label: "رسیدگی‌نشده" },
  { value: "true", label: "رسیدگی‌شده" },
]

const KIND_STYLES: Record<string, string> = {
  text: "border-slate-200 bg-slate-50 text-slate-600",
  voice: "border-violet-200 bg-violet-50 text-violet-700",
  audio: "border-violet-200 bg-violet-50 text-violet-700",
  photo: "border-sky-200 bg-sky-50 text-sky-700",
  document: "border-amber-200 bg-amber-50 text-amber-700",
  video: "border-rose-200 bg-rose-50 text-rose-700",
  sticker: "border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700",
  contact: "border-emerald-200 bg-emerald-50 text-emerald-700",
  location: "border-emerald-200 bg-emerald-50 text-emerald-700",
}

const AUDIO_KINDS = new Set(["voice", "audio"])

function formatStamp(value?: string | null): string {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return `${formatJalali(value)} · ${date.toLocaleTimeString("fa-IR", {
    hour: "2-digit",
    minute: "2-digit",
  })}`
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
  return "خطایی رخ داد. دوباره تلاش کنید."
}

function kindIcon(kind: string) {
  if (AUDIO_KINDS.has(kind)) return <Mic className="h-3.5 w-3.5" />
  if (kind === "photo") return <ImageIcon className="h-3.5 w-3.5" />
  if (kind === "document") return <FileText className="h-3.5 w-3.5" />
  if (kind !== "text") return <Paperclip className="h-3.5 w-3.5" />
  return null
}

function previewText(row: BaleReply): string {
  if (row.text) return row.text
  if (AUDIO_KINDS.has(row.kind)) return "پیام صوتی"
  return `پیام ${row.kind_display}`
}

function Avatar({ row }: { row: BaleReply }) {
  const initial = (row.display_name || "؟").trim().slice(0, 1)
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 text-sm font-bold text-white">
      {initial}
    </span>
  )
}

function Attachment({ row }: { row: BaleReply }) {
  const [url, setUrl] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const autoLoad = AUDIO_KINDS.has(row.kind) || row.kind === "photo"

  const load = useCallback(async () => {
    if (!row.file_id || url) return
    setLoading(true)
    setError("")
    try {
      const { data } = await api.get<Blob>(`/staff/bale-replies/${row.id}/file/`, {
        responseType: "blob",
      })
      setUrl(URL.createObjectURL(data))
    } catch (err) {
      setError(extractError(err))
    } finally {
      setLoading(false)
    }
  }, [row.file_id, row.id, url])

  useEffect(() => {
    if (autoLoad) void load()
  }, [autoLoad, load])

  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )

  if (!row.file_id) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-slate-400">
        این پیام پیوست ندارد.
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
      {!autoLoad && !url ? (
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          دریافت {row.kind_display}
        </Button>
      ) : null}

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          در حال دریافت فایل از بله…
        </div>
      ) : null}

      {error ? <p className="text-xs text-rose-600">{error}</p> : null}

      {url && AUDIO_KINDS.has(row.kind) ? (
        <div className="space-y-2">
          <audio controls src={url} className="w-full" />
          <a
            href={url}
            download={`bale-reply-${row.id}.ogg`}
            className="inline-flex items-center gap-1 text-[11px] text-indigo-600 hover:underline"
          >
            <Download className="h-3 w-3" />
            دانلود فایل صوتی
          </a>
        </div>
      ) : null}

      {url && row.kind === "photo" ? (
        <a href={url} target="_blank" rel="noreferrer">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt={`پیوست ${row.display_name}`}
            className="max-h-72 rounded-lg border border-slate-200 object-contain"
          />
        </a>
      ) : null}

      {url && row.kind === "video" ? (
        <video controls src={url} className="max-h-72 w-full rounded-lg" />
      ) : null}

      {url && !AUDIO_KINDS.has(row.kind) && row.kind !== "photo" && row.kind !== "video" ? (
        <a
          href={url}
          download={`bale-reply-${row.id}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:underline"
        >
          <Download className="h-3.5 w-3.5" />
          دانلود {row.kind_display}
        </a>
      ) : null}
    </div>
  )
}

export default function BaleRepliesPage() {
  const [rows, setRows] = useState<BaleReply[]>([])
  const [count, setCount] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const [searchInput, setSearchInput] = useState("")
  const [search, setSearch] = useState("")
  const [handledFilter, setHandledFilter] = useState("")

  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null)

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 4000)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 400)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const fetchRows = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true)
      setError("")
      try {
        const params: Record<string, string | number> = { page, page_size: PAGE_SIZE }
        if (search) params.q = search
        if (handledFilter) params.handled = handledFilter
        const { data } = await api.get<Page<BaleReply>>("/staff/bale-replies/", { params })
        setRows(data.results)
        setCount(data.count)
      } catch (err) {
        setError(extractError(err))
        if (silent) {
          setNotice({ tone: "error", text: extractError(err) })
        }
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [page, search, handledFilter],
  )

  useEffect(() => {
    void fetchRows()
  }, [fetchRows])

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!saving) void fetchRows(true)
    }, 30000)
    return () => window.clearInterval(timer)
  }, [fetchRows, saving])

  const selected = useMemo(
    () => rows.find((row) => row.id === selectedId) ?? null,
    [rows, selectedId],
  )
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE))

  const toggleHandled = async (row: BaleReply, handled: boolean) => {
    setSaving(true)
    try {
      const { data } = await api.post<BaleReply>(`/staff/bale-replies/${row.id}/handled/`, {
        handled,
      })
      setRows((current) => current.map((item) => (item.id === row.id ? data : item)))
      setNotice({
        tone: "success",
        text: handled ? "به‌عنوان رسیدگی‌شده علامت خورد." : "به حالت رسیدگی‌نشده برگشت.",
      })
    } catch (err) {
      setNotice({ tone: "error", text: extractError(err) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Bot className="h-4 w-4 text-indigo-600" />
          <span>
            {loading && !rows.length
              ? "در حال دریافت جواب‌های ربات بله…"
              : `${count.toLocaleString("fa-IR")} پیام از کاربران ربات بله`}
          </span>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void fetchRows()}
          disabled={loading}
        >
          <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
          بروزرسانی
        </Button>
      </div>

      {notice ? (
        <div
          className={cn(
            "rounded-xl border px-4 py-2.5 text-sm",
            notice.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-rose-200 bg-rose-50 text-rose-700",
          )}
        >
          {notice.text}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3">
        {HANDLED_FILTERS.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => {
              setHandledFilter(item.value)
              setPage(1)
            }}
            className={cn(
              "rounded-xl px-3 py-2 text-xs transition-colors",
              handledFilter === item.value
                ? "bg-indigo-50 font-medium text-indigo-700"
                : "text-slate-600 hover:bg-slate-50",
            )}
          >
            {item.label}
          </button>
        ))}
        <span className="ms-auto text-[11px] text-slate-400">
          به‌روزرسانی خودکار هر ۳۰ ثانیه
        </span>
      </div>

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        {/* Newest inbound replies list */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white lg:col-start-2 lg:row-start-1">
          <div className="border-b border-slate-100 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="جستجو در متن، نام، یوزرنیم، شماره یا کمپین…"
                className="pr-9"
              />
            </div>
          </div>

          <div className="max-h-[calc(100vh-19rem)] divide-y divide-slate-100 overflow-y-auto">
            {loading && rows.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-16 text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin" />
                <span className="text-xs">در حال دریافت پیام‌ها…</span>
              </div>
            ) : null}

            {!loading && rows.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-16 text-slate-400">
                <Inbox className="h-6 w-6" />
                <span className="text-xs">پیامی با این فیلترها پیدا نشد.</span>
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
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-lg border px-1.5 py-0.5 text-[10px]",
                      KIND_STYLES[row.kind] ?? "border-slate-200 bg-slate-50 text-slate-600",
                    )}
                  >
                    {kindIcon(row.kind)}
                    {row.kind_display}
                  </span>
                  {row.handled ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700">
                      <CheckCircle2 className="h-3 w-3" />
                      رسیدگی‌شده
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-700">
                      <Circle className="h-2.5 w-2.5" />
                      جدید
                    </span>
                  )}
                  <span className="ms-auto shrink-0 text-[10px] text-slate-400">
                    {formatStamp(row.received_at)}
                  </span>
                </div>

                <div className="mt-2 flex items-center gap-2">
                  <Avatar row={row} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">
                      {row.display_name}
                    </p>
                    <p className="truncate text-[11px] text-slate-400" dir="ltr">
                      {row.username ? `@${row.username}` : `chat ${row.chat_id}`}
                    </p>
                  </div>
                </div>

                <p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-600">
                  {previewText(row)}
                </p>

                {row.mobile || row.campaign_name ? (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                    {row.mobile ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5">
                        <Phone className="h-3 w-3" />
                        <span dir="ltr">{row.mobile}</span>
                      </span>
                    ) : null}
                    {row.campaign_name ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-1.5 py-0.5 text-indigo-700">
                        <Megaphone className="h-3 w-3" />
                        {row.campaign_name}
                      </span>
                    ) : null}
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

        {/* Selected message detail */}
        <div className="lg:col-start-1 lg:row-start-1">
          {selected ? (
            <div className="flex max-h-[calc(100vh-11rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-4">
                <div className="flex items-center gap-3">
                  <Avatar row={selected} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {selected.display_name}
                    </p>
                    <p className="truncate text-xs text-slate-400" dir="ltr">
                      {selected.username ? `@${selected.username}` : `chat ${selected.chat_id}`}
                    </p>
                  </div>
                </div>
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px]",
                    KIND_STYLES[selected.kind] ?? "border-slate-200 bg-slate-50 text-slate-600",
                  )}
                >
                  {kindIcon(selected.kind)}
                  {selected.kind_display}
                </span>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-4">
                <div className="rounded-2xl rounded-tr-md bg-slate-50 p-4">
                  <p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-800">
                    {selected.text || previewText(selected)}
                  </p>
                </div>

                {selected.file_id ? <Attachment key={selected.id} row={selected} /> : null}

                <div className="grid gap-2 rounded-xl border border-slate-100 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-slate-500">
                      <Clock className="h-3.5 w-3.5" />
                      زمان دریافت
                    </span>
                    <span className="text-slate-700">{formatStamp(selected.received_at)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-slate-500">
                      <Bot className="h-3.5 w-3.5" />
                      شناسه چت بله
                    </span>
                    <span className="font-mono text-slate-700" dir="ltr">
                      {selected.chat_id}
                    </span>
                  </div>
                  {selected.mobile ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-slate-500">
                        <Phone className="h-3.5 w-3.5" />
                        موبایل
                      </span>
                      <span className="text-slate-700" dir="ltr">
                        {selected.mobile}
                      </span>
                    </div>
                  ) : null}
                  {selected.user_name ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-slate-500">
                        <User className="h-3.5 w-3.5" />
                        کاربر هایو
                      </span>
                      <span className="text-slate-700">{selected.user_name}</span>
                    </div>
                  ) : null}
                  {selected.campaign_name ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-slate-500">
                        <Megaphone className="h-3.5 w-3.5" />
                        کمپین
                      </span>
                      <span className="text-slate-700">{selected.campaign_name}</span>
                    </div>
                  ) : null}
                  {selected.handled ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-emerald-600">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        رسیدگی‌شده
                      </span>
                      <span className="text-slate-600">
                        {selected.handled_by_name || "—"}
                        {selected.handled_at ? ` · ${formatStamp(selected.handled_at)}` : ""}
                      </span>
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-slate-100 p-3">
                <span className="text-[11px] text-slate-400">
                  پیام‌های خصوصی ارسالی به ربات @haiocloudbot
                </span>
                <Button
                  size="sm"
                  variant={selected.handled ? "outline" : "primary"}
                  disabled={saving}
                  onClick={() => void toggleHandled(selected, !selected.handled)}
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : selected.handled ? (
                    <Circle className="h-4 w-4" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  {selected.handled ? "برگشت به رسیدگی‌نشده" : "علامت رسیدگی‌شده"}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex min-h-[320px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-200 bg-white text-slate-400">
              <Inbox className="h-7 w-7" />
              <p className="text-xs">برای دیدن متن کامل، یک پیام را از فهرست انتخاب کنید.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
