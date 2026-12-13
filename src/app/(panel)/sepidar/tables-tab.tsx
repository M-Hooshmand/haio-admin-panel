"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Database, Loader2, RefreshCw, Search, Table2 } from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn, formatNumber } from "@/lib/utils"

type TableInfo = {
  schema: string
  table: string
  full_name: string
  row_count: number
  synced_at: string | null
}

type RecordRow = {
  key: string
  data: Record<string, string | number | boolean | null>
  synced_at: string
}

const PAGE_SIZE = 50

function extractError(error: unknown): string {
  const detail = (error as { response?: { data?: { detail?: string; error?: string } } })?.response
    ?.data
  return detail?.detail || detail?.error || "خطا در دریافت اطلاعات از سرور"
}

function cell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "—"
  if (typeof value === "boolean") return value ? "بله" : "خیر"
  return String(value)
}

export function SepidarTablesTab() {
  const [tables, setTables] = useState<TableInfo[]>([])
  const [summary, setSummary] = useState({ count: 0, with_rows: 0, empty: 0, total_records: 0 })
  const [loadingTables, setLoadingTables] = useState(true)
  const [tableQuery, setTableQuery] = useState("")
  const [selected, setSelected] = useState<TableInfo | null>(null)
  const [onlyFilled, setOnlyFilled] = useState(true)

  const [rows, setRows] = useState<RecordRow[]>([])
  const [rowCount, setRowCount] = useState(0)
  const [page, setPage] = useState(1)
  const [rowQuery, setRowQuery] = useState("")
  const [loadingRows, setLoadingRows] = useState(false)
  const [error, setError] = useState("")

  const loadTables = useCallback(async () => {
    setLoadingTables(true)
    setError("")
    try {
      const { data } = await api.get("/staff/sepidar/tables/")
      setTables(data.tables ?? [])
      setSummary({
        count: data.count ?? 0,
        with_rows: data.with_rows ?? 0,
        empty: data.empty ?? 0,
        total_records: data.total_records ?? 0,
      })
    } catch (err) {
      setError(extractError(err))
    } finally {
      setLoadingTables(false)
    }
  }, [])

  useEffect(() => {
    void loadTables()
  }, [loadTables])

  const loadRows = useCallback(async () => {
    if (!selected) return
    setLoadingRows(true)
    setError("")
    try {
      const { data } = await api.get("/staff/sepidar/tables/rows/", {
        params: {
          schema: selected.schema,
          table: selected.table,
          page,
          page_size: PAGE_SIZE,
          q: rowQuery || undefined,
        },
      })
      setRows(data.results ?? [])
      setRowCount(data.count ?? 0)
    } catch (err) {
      setError(extractError(err))
      setRows([])
      setRowCount(0)
    } finally {
      setLoadingRows(false)
    }
  }, [selected, page, rowQuery])

  useEffect(() => {
    void loadRows()
  }, [loadRows])

  const visible = useMemo(() => {
    const query = tableQuery.trim().toLowerCase()
    return tables.filter((item) => {
      if (onlyFilled && item.row_count <= 0) return false
      if (!query) return true
      return item.full_name.toLowerCase().includes(query)
    })
  }, [tables, tableQuery, onlyFilled])

  const columns = useMemo(() => {
    const seen: string[] = []
    for (const row of rows) {
      for (const key of Object.keys(row.data ?? {})) {
        if (!seen.includes(key)) seen.push(key)
      }
    }
    return seen
  }, [rows])

  const pages = Math.max(1, Math.ceil(rowCount / PAGE_SIZE))

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">کل جدول‌های سپیدار</div>
          <div className="mt-1 text-xl font-semibold text-slate-800">{formatNumber(summary.count)}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">دارای داده</div>
          <div className="mt-1 text-xl font-semibold text-emerald-600">{formatNumber(summary.with_rows)}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">خالی (ماژول استفاده نشده)</div>
          <div className="mt-1 text-xl font-semibold text-slate-400">{formatNumber(summary.empty)}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">کل ردیف‌های منتقل‌شده</div>
          <div className="mt-1 text-xl font-semibold text-indigo-600">
            {formatNumber(summary.total_records)}
          </div>
        </div>
      </div>

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      <div className="grid gap-3 lg:grid-cols-[320px_1fr]">
        <div className="rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center gap-2 border-b border-slate-100 p-3">
            <div className="relative flex-1">
              <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={tableQuery}
                onChange={(event) => setTableQuery(event.target.value)}
                placeholder="جست‌وجوی جدول"
                className="h-9 pr-9"
              />
            </div>
            <Button variant="ghost" size="sm" onClick={() => void loadTables()}>
              {loadingTables ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            </Button>
          </div>
          <label className="flex cursor-pointer items-center gap-2 border-b border-slate-100 px-3 py-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={onlyFilled}
              onChange={(event) => setOnlyFilled(event.target.checked)}
              className="h-3.5 w-3.5 accent-indigo-600"
            />
            فقط جدول‌های دارای داده
          </label>
          <div className="max-h-[560px] overflow-y-auto">
            {loadingTables ? (
              <div className="flex items-center justify-center py-10 text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : visible.length ? (
              visible.map((item) => (
                <button
                  key={item.full_name}
                  type="button"
                  onClick={() => {
                    setSelected(item)
                    setPage(1)
                    setRowQuery("")
                  }}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 border-b border-slate-50 px-3 py-2 text-right text-xs hover:bg-slate-50",
                    selected?.full_name === item.full_name && "bg-indigo-50 hover:bg-indigo-50",
                  )}
                >
                  <span className="flex items-center gap-1.5 truncate font-mono text-[11px] text-slate-700">
                    <Table2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    {item.full_name}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-[10px]",
                      item.row_count > 0 ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-400",
                    )}
                  >
                    {formatNumber(item.row_count)}
                  </span>
                </button>
              ))
            ) : (
              <div className="px-4 py-10 text-center text-xs text-slate-400">جدولی پیدا نشد</div>
            )}
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
            <Database className="h-4 w-4 text-slate-400" />
            <span className="font-mono text-xs text-slate-700">
              {selected ? selected.full_name : "یک جدول را انتخاب کنید"}
            </span>
            {selected ? (
              <span className="text-[11px] text-slate-400">
                {formatNumber(selected.row_count)} ردیف در سپیدار
              </span>
            ) : null}
            <div className="relative ms-auto w-56">
              <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={rowQuery}
                onChange={(event) => {
                  setRowQuery(event.target.value)
                  setPage(1)
                }}
                placeholder="جست‌وجو در ردیف‌ها"
                className="h-9 pr-9"
                disabled={!selected}
              />
            </div>
          </div>

          {!selected ? (
            <div className="px-4 py-16 text-center text-xs text-slate-400">
              از فهرست سمت راست یک جدول انتخاب کنید تا ردیف‌های خام آن نمایش داده شود.
            </div>
          ) : loadingRows ? (
            <div className="flex items-center justify-center py-16 text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : rows.length ? (
            <div className="max-h-[560px] overflow-auto">
              <table className="w-full text-right text-[11px]">
                <thead className="sticky top-0 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="whitespace-nowrap px-3 py-2 font-medium">کلید</th>
                    {columns.map((column) => (
                      <th key={column} className="whitespace-nowrap px-3 py-2 font-medium">
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.key} className="border-t border-slate-100">
                      <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[10px] text-slate-400">
                        {row.key}
                      </td>
                      {columns.map((column) => (
                        <td
                          key={column}
                          className="max-w-64 truncate whitespace-nowrap px-3 py-1.5 text-slate-700"
                          title={cell(row.data?.[column])}
                        >
                          {cell(row.data?.[column])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="px-4 py-16 text-center text-xs text-slate-400">
              ردیفی برای نمایش نیست (این جدول در سپیدار خالی است).
            </div>
          )}

          {selected && rowCount > 0 ? (
            <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2 text-xs text-slate-500">
              <span>{formatNumber(rowCount)} ردیف</span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                >
                  قبلی
                </Button>
                <span>
                  صفحه {formatNumber(page)} از {formatNumber(pages)}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= pages}
                  onClick={() => setPage((value) => value + 1)}
                >
                  بعدی
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
