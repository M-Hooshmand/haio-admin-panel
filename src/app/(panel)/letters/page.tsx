"use client"

import "quill/dist/quill.snow.css"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  CheckCircle2,
  Download,
  FileCode2,
  FileText,
  History,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

type Tab = "archive" | "editor" | "logs"

interface LetterRecord {
  id: string
  ref_number: string
  letter_date: string
  subject: string
  body_html: string
  body_text: string
  preview: string
  signature_name: string
  signature_title: string
  minutes_style: boolean
  signatories: string[]
  created_by_name?: string
  updated_by_name?: string
  log_count?: number
  created_at: string
  updated_at: string
}

interface Meta {
  next_number: string
  today_jalali: string
  today_iso: string
  defaults: {
    signature_name: string
    signature_title: string
  }
  company: {
    name: string
    tagline: string
    address: string
    email: string
    site: string
    phone: string
    national_id: string
    registration: string
  }
}

interface LogRow {
  id: number
  action: string
  number: string
  detail: Record<string, unknown>
  ip: string
  created_at: string
  user_name: string
}

interface SheetData {
  refNumber: string
  letterDate: string
  bodyHtml: string
  signatureName: string
  signatureTitle: string
  minutesStyle: boolean
  signatories: string[]
}

const ACTION_LABELS: Record<string, string> = {
  create: "ایجاد نامه",
  update: "ویرایش نامه",
  delete: "حذف نامه",
  print: "چاپ",
  pdf: "دانلود PDF",
  html: "خروجی HTML",
}

const ACTION_STYLES: Record<string, string> = {
  create: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  update: "bg-sky-50 text-sky-700 ring-sky-200",
  delete: "bg-rose-50 text-rose-700 ring-rose-200",
  print: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  pdf: "bg-amber-50 text-amber-700 ring-amber-200",
  html: "bg-slate-100 text-slate-700 ring-slate-200",
}

const TOOLBAR_OPTIONS = [
  [{ header: [1, 2, 3, false] }],
  ["bold", "italic", "underline", "strike"],
  [{ list: "ordered" }, { list: "bullet" }],
  [{ align: [] }, { direction: "rtl" }],
  [{ indent: "-1" }, { indent: "+1" }],
  [{ color: [] }, { background: [] }],
  ["clean"],
]

const LETTER_SHEET_CSS = `
@font-face { font-family: 'Vazir'; src: url('/letters/assets/fonts/Vazir-Regular.woff2') format('woff2'); font-weight: 400; font-style: normal; font-display: swap; }
@font-face { font-family: 'Vazir'; src: url('/letters/assets/fonts/Vazir-Medium.woff2') format('woff2'); font-weight: 500; font-style: normal; font-display: swap; }
@font-face { font-family: 'Vazir'; src: url('/letters/assets/fonts/Vazir-Bold.woff2') format('woff2'); font-weight: 700; font-style: normal; font-display: swap; }

@page { size: A4; margin: 0; }

.haio-letter-sheet {
  width: 210mm;
  min-height: 297mm;
  margin: 0 auto;
  background: #fff;
  box-shadow: 0 4px 20px rgba(0,0,0,0.1);
  position: relative;
  font-family: 'Vazir', Tahoma, sans-serif;
  color: #1e293b;
  direction: rtl;
  text-align: right;
  --cyan: #06b6d4;
  --teal: #0891b2;
  --blue: #0284c7;
  --dark: #1e293b;
  --gray: #64748b;
  --border: #e2e8f0;
}
.haio-letter-sheet * { margin: 0; padding: 0; box-sizing: border-box; }
.haio-letter-sheet header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8mm 16mm 6mm; border-bottom: 2px solid #06b6d4; }
.haio-letter-sheet .left-section { display: flex; align-items: center; gap: 10px; }
.haio-letter-sheet .logo-box { width: 25mm; height: 25mm; background: linear-gradient(135deg, #06b6d4, #0891b2); border-radius: 6px; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(6,182,212,0.2); flex-shrink: 0; overflow: hidden; }
.haio-letter-sheet .logo-box img { width: 21mm; height: 21mm; object-fit: contain; }
.haio-letter-sheet .brand { display: flex; flex-direction: column; gap: 2px; align-items: flex-start; }
.haio-letter-sheet .brand h1 { font-size: 16pt; font-weight: 700; color: #1e293b; margin-bottom: 2px; text-align: right; line-height: 1.4; }
.haio-letter-sheet .brand .tagline { font-size: 9pt; color: #64748b; font-weight: 500; }
.haio-letter-sheet .header-info { display: flex; flex-direction: column; align-items: flex-end; gap: 2mm; }
.haio-letter-sheet .header-meta { display: flex; flex-direction: column; gap: 2mm; font-size: 9.5pt; color: #64748b; text-align: left; direction: ltr; }
.haio-letter-sheet main { padding: 10mm 16mm 20mm; min-height: 190mm; }
.haio-letter-sheet .body { font-size: 11pt; line-height: 1.9; color: #1e293b; }
.haio-letter-sheet .body p { margin-bottom: 0.5em; text-indent: 2em; }
.haio-letter-sheet .body p:first-child { text-indent: 0; }
.haio-letter-sheet .body ul, .haio-letter-sheet .body ol { margin-right: 20px; margin-bottom: 0.5em; }
.haio-letter-sheet .body.minutes-style { text-align: justify; }
.haio-letter-sheet .body.minutes-style p { margin-bottom: 1em; text-indent: 0; }
.haio-letter-sheet .body.minutes-style h1, .haio-letter-sheet .body.minutes-style h2, .haio-letter-sheet .body.minutes-style h3 { background: linear-gradient(135deg, #06b6d4, #0891b2); color: white; padding: 6px 12px; border-radius: 4px; margin-top: 1em; margin-bottom: 0.5em; }
.haio-letter-sheet .body strong { font-weight: 700; }
.haio-letter-sheet .body em { font-style: italic; }
.haio-letter-sheet .body h1, .haio-letter-sheet .body h2, .haio-letter-sheet .body h3 { font-weight: 700; margin-top: 0.5em; margin-bottom: 0.5em; }
.haio-letter-sheet .body h1 { font-size: 14pt; }
.haio-letter-sheet .body h2 { font-size: 12pt; }
.haio-letter-sheet .body h3 { font-size: 11pt; }
.haio-letter-sheet .body .ql-align-left { text-align: left; }
.haio-letter-sheet .body .ql-align-center { text-align: center; }
.haio-letter-sheet .body .ql-align-right { text-align: right; }
.haio-letter-sheet .body .ql-align-justify { text-align: justify; }
.haio-letter-sheet .body .ql-indent-1 { padding-right: 3em; }
.haio-letter-sheet .body .ql-indent-2 { padding-right: 6em; }
.haio-letter-sheet .body .ql-indent-3 { padding-right: 9em; }
.haio-letter-sheet .body .ql-indent-4 { padding-right: 12em; }
.haio-letter-sheet .body .ql-indent-5 { padding-right: 15em; }
.haio-letter-sheet .body .ql-indent-6 { padding-right: 18em; }
.haio-letter-sheet .body .ql-indent-7 { padding-right: 21em; }
.haio-letter-sheet .body .ql-indent-8 { padding-right: 24em; }
.haio-letter-sheet .signature { position: absolute; bottom: 25mm; left: 5mm; right: auto; margin: 0; font-size: 11pt; text-align: left; display: flex; flex-direction: column; align-items: flex-start; gap: 4mm; }
.haio-letter-sheet .signature-container { display: flex; direction: ltr; justify-content: flex-start; align-items: flex-end; gap: 6mm; }
.haio-letter-sheet .signature-container .mohr-img { max-width: 30mm; max-height: 30mm; display: block; }
.haio-letter-sheet .signature-container .sign-img { max-width: 40mm; max-height: 25mm; display: block; }
.haio-letter-sheet .signature-text { text-align: left; margin-left: 20px; }
.haio-letter-sheet .signatories-list { position: absolute; bottom: 25mm; left: 16mm; right: 16mm; margin: 0; font-size: 11pt; display: none; }
.haio-letter-sheet .signatories-list.active { display: block; }
.haio-letter-sheet .signatories-list h4 { margin-bottom: 8px; font-weight: 700; }
.haio-letter-sheet .signatories-list ol { margin-right: 20px; line-height: 2; }
.haio-letter-sheet .signatories-list li { margin-bottom: 6px; }
.haio-letter-sheet footer { position: absolute; bottom: 0; left: 0; right: 0; padding: 6mm 16mm; background: linear-gradient(90deg, #06b6d4 0%, #0891b2 50%, #0284c7 100%); color: white; font-size: 9pt; display: flex; flex-direction: column; gap: 3mm; }
.haio-letter-sheet .footer-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.haio-letter-sheet .footer-registration { display: flex; gap: 15px; font-size: 8.5pt; }
.haio-letter-sheet .ltr { direction: ltr; unicode-bidi: embed; }

.haio-letter-stage { background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px; overflow: auto; }
.haio-letter-editor .ql-toolbar.ql-snow { border: 1px solid #e2e8f0; border-radius: 12px 12px 0 0; background: #f8fafc; direction: ltr; text-align: left; }
.haio-letter-editor .ql-container.ql-snow { border: 1px solid #e2e8f0; border-top: 0; border-radius: 0 0 12px 12px; font-family: 'Vazir', Tahoma, sans-serif; font-size: 13px; background: #fff; }
.haio-letter-editor .ql-editor { min-height: 280px; line-height: 1.9; }
.haio-letter-editor .ql-editor.ql-blank::before { font-family: 'Vazir', Tahoma, sans-serif; color: #94a3b8; font-style: normal; }
`

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹"
const EN_DIGITS = "0123456789"

function toEnglishDigits(value: string): string {
  return value.replace(/[۰-۹]/g, (digit) => String(FA_DIGITS.indexOf(digit)))
}

function sanitizeRef(ref: string): string {
  return toEnglishDigits(ref || "")
    .replace(/\s+/g, "")
    .replace(/\//g, "-")
    .replace(/\\/g, "-")
}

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

function loadVendorQuill(mod: any) {
  return mod?.default ?? mod
}

async function generatePdfFromElement(element: HTMLElement, filename: string) {
  const mod = await import("html2pdf.js")
  const html2pdf = loadVendorQuill(mod)
  if (typeof document !== "undefined" && "fonts" in document) {
    try {
      await (document as any).fonts.ready
    } catch {
      // ignore font loading failures
    }
  }
  const opt = {
    margin: 0,
    filename,
    image: { type: "jpeg", quality: 0.98 },
    html2canvas: {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      letterRendering: true,
      logging: false,
      foreignObjectRendering: false,
    },
    jsPDF: { unit: "mm", format: "a4", orientation: "portrait", compress: true },
  }
  await html2pdf().set(opt).from(element).save()
}

function LetterSheet({
  data,
  sheetRef,
}: {
  data: SheetData
  sheetRef?: React.RefObject<HTMLDivElement | null>
}) {
  const visibleSignatories = data.signatories.map((item) => item.trim()).filter(Boolean)
  return (
    <div className="haio-letter-sheet" ref={sheetRef} id="haio-letter-sheet">
      <header>
        <div className="left-section">
          <div className="logo-box">
            <img src="/letters/assets/logo.svg" alt="لوگو هایو" />
          </div>
          <div className="brand">
            <h1>Haio | هایو</h1>
            <div className="tagline">ابر هوشمند هایو</div>
          </div>
        </div>
        <div className="header-info">
          <div className="header-meta">
            <div>
              تاریخ: <span>{data.letterDate || "__/__/____"}</span>
            </div>
            <div>
              شماره نامه: <span>{data.refNumber || "______"}</span>
            </div>
          </div>
        </div>
      </header>

      <main>
        <div
          className={cn("body", data.minutesStyle && "minutes-style")}
          dangerouslySetInnerHTML={{
            __html: data.bodyHtml?.trim()
              ? data.bodyHtml
              : "<p>متن نامه شما اینجا نمایش داده می‌شود...</p>",
          }}
        />
      </main>

      {data.minutesStyle ? (
        <div className="signatories-list active">
          <h4>امضاکنندگان:</h4>
          <ol>
            {(visibleSignatories.length
              ? visibleSignatories
              : [`${data.signatureName || "علی ذوقی"} - ${data.signatureTitle || "مدیرعامل"}`]
            ).map((sig, index) => (
              <li key={`${sig}-${index}`}>{sig}</li>
            ))}
          </ol>
        </div>
      ) : (
        <div className="signature">
          <div className="signature-container">
            <img src="/letters/assets/sign.png" alt="امضا" className="sign-img" />
            <img src="/letters/assets/mohr.jpg" alt="مهر" className="mohr-img" />
          </div>
          <div className="signature-text">
            <span>{data.signatureName || "نام امضاکننده"}</span>
            <br />
            <span>{data.signatureTitle || "سمت"}</span>
          </div>
        </div>
      )}

      <footer>
        <div className="footer-row">
          <div>
            شهرجدید پرند، فاز ۱، خیابان علامه مطهری، ساختمان‌های بنیاد، بلوک ۲۲، واحد ۵
          </div>
          <div className="ltr">info@haio.ir • haio.ir • 02156218439</div>
        </div>
        <div className="footer-row">
          <div className="footer-registration">
            <span>
              شناسه ملی: <span className="ltr">۱۴۰۰۸۷۸۰۳۲۹</span>
            </span>
            <span>
              شماره ثبت: <span className="ltr">۳۴۳۹</span>
            </span>
          </div>
          <div />
        </div>
      </footer>
    </div>
  )
}

export default function LettersPage() {
  const [tab, setTab] = useState<Tab>("editor")
  const [meta, setMeta] = useState<Meta | null>(null)

  const [letters, setLetters] = useState<LetterRecord[]>([])
  const [count, setCount] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [loadingList, setLoadingList] = useState(false)

  const [editing, setEditing] = useState<LetterRecord | null>(null)
  const [refNumber, setRefNumber] = useState("")
  const [letterDate, setLetterDate] = useState("")
  const [subject, setSubject] = useState("")
  const [signatureName, setSignatureName] = useState("علی ذوقی")
  const [signatureTitle, setSignatureTitle] = useState("مدیرعامل")
  const [minutesStyle, setMinutesStyle] = useState(false)
  const [signatories, setSignatories] = useState<string[]>(["علی ذوقی - مدیرعامل"])
  const [bodyHtml, setBodyHtml] = useState("")
  const [bodyText, setBodyText] = useState("")
  const [refStatus, setRefStatus] = useState<{
    checking: boolean
    available: boolean | null
  }>({ checking: false, available: null })

  const [saving, setSaving] = useState(false)
  const [pdfBusy, setPdfBusy] = useState(false)
  const [pdfListId, setPdfListId] = useState<string | null>(null)
  const [htmlBusy, setHtmlBusy] = useState(false)
  const [printingId, setPrintingId] = useState<string | null>(null)
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null)

  const [logs, setLogs] = useState<LogRow[]>([])
  const [loadingLogs, setLoadingLogs] = useState(false)

  const editorContainerRef = useRef<HTMLDivElement | null>(null)
  const quillRef = useRef<any>(null)
  const [quillReady, setQuillReady] = useState(false)
  const initialHtmlRef = useRef("")
  const previewRef = useRef<HTMLDivElement | null>(null)
  const pdfStageRef = useRef<HTMLDivElement | null>(null)
  const [pdfTarget, setPdfTarget] = useState<LetterRecord | null>(null)
  const pdfRunningRef = useRef(false)

  const sheetData: SheetData = useMemo(
    () => ({
      refNumber,
      letterDate,
      bodyHtml,
      signatureName,
      signatureTitle,
      minutesStyle,
      signatories,
    }),
    [refNumber, letterDate, bodyHtml, signatureName, signatureTitle, minutesStyle, signatories],
  )

  // ── data loading ────────────────────────────────────────────────
  const loadMeta = useCallback(async () => {
    try {
      const { data } = await api.get<Meta>("/panel/letters/meta/")
      setMeta(data)
      setSignatureName((current) => current || data.defaults.signature_name)
      setSignatureTitle((current) => current || data.defaults.signature_title)
      setRefNumber((current) => current || data.next_number)
      setLetterDate((current) => current || data.today_jalali)
    } catch (error) {
      setMessage({ kind: "error", text: extractError(error) })
    }
  }, [])

  const loadList = useCallback(async () => {
    setLoadingList(true)
    try {
      const { data } = await api.get<{ count: number; results: LetterRecord[] }>(
        "/panel/letters/",
        { params: { page, page_size: 20, search: search.trim() || undefined } },
      )
      setLetters(data.results)
      setCount(data.count)
    } catch (error) {
      setMessage({ kind: "error", text: extractError(error) })
    } finally {
      setLoadingList(false)
    }
  }, [page, search])

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true)
    try {
      const { data } = await api.get<{ results: LogRow[] }>("/panel/letters/logs/", {
        params: { limit: 300 },
      })
      setLogs(data.results)
    } catch (error) {
      setMessage({ kind: "error", text: extractError(error) })
    } finally {
      setLoadingLogs(false)
    }
  }, [])

  useEffect(() => {
    void loadMeta()
  }, [loadMeta])

  useEffect(() => {
    if (tab === "archive") void loadList()
  }, [tab, loadList])

  useEffect(() => {
    if (tab === "logs") void loadLogs()
  }, [tab, loadLogs])

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(null), 6000)
    return () => clearTimeout(timer)
  }, [message])

  // ── Quill lifecycle ─────────────────────────────────────────────
  useEffect(() => {
    if (tab !== "editor") return
    let cancelled = false
    let instance: any = null
    async function init() {
      try {
        const mod = await import("quill")
        const Quill = loadVendorQuill(mod)
        if (cancelled || !editorContainerRef.current) return
        instance = new Quill(editorContainerRef.current, {
          theme: "snow",
          placeholder: "متن نامه را اینجا بنویسید…",
          modules: { toolbar: TOOLBAR_OPTIONS },
          direction: "rtl",
        })
        instance.root.innerHTML = initialHtmlRef.current || ""
        instance.on("text-change", () => {
          if (!instance) return
          setBodyHtml(instance.root.innerHTML)
          setBodyText(instance.getText())
        })
        quillRef.current = instance
        setQuillReady(true)
      } catch (error) {
        setMessage({ kind: "error", text: extractError(error) })
      }
    }
    void init()
    return () => {
      cancelled = true
      quillRef.current = null
      setQuillReady(false)
    }
  }, [tab])

  // ── ref number availability check ───────────────────────────────
  useEffect(() => {
    if (tab !== "editor") return
    const value = refNumber.trim()
    if (!value) {
      setRefStatus({ checking: false, available: null })
      return
    }
    setRefStatus({ checking: true, available: null })
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get<{ available: boolean }>(
          "/panel/letters/check-number/",
          { params: { ref: value, exclude: editing?.id || undefined } },
        )
        setRefStatus({ checking: false, available: data.available })
      } catch {
        setRefStatus({ checking: false, available: null })
      }
    }, 450)
    return () => clearTimeout(timer)
  }, [refNumber, editing?.id, tab])

  // ── helpers ─────────────────────────────────────────────────────
  function setEditorHtml(html: string, plain = "") {
    initialHtmlRef.current = html
    setBodyHtml(html)
    setBodyText(plain)
    if (quillRef.current) {
      quillRef.current.root.innerHTML = html
      setBodyText(quillRef.current.getText())
    }
  }

  function resetForm() {
    setEditing(null)
    setRefNumber(meta?.next_number ?? "")
    setLetterDate(meta?.today_jalali ?? "")
    setSubject("")
    setSignatureName(meta?.defaults.signature_name ?? "علی ذوقی")
    setSignatureTitle(meta?.defaults.signature_title ?? "مدیرعامل")
    setMinutesStyle(false)
    setSignatories(["علی ذوقی - مدیرعامل"])
    setEditorHtml("")
    setRefStatus({ checking: false, available: null })
    setMessage(null)
  }

  function startCreate() {
    resetForm()
    setTab("editor")
    void loadMeta()
  }

  function startEdit(letter: LetterRecord) {
    setEditing(letter)
    setRefNumber(letter.ref_number)
    setLetterDate(letter.letter_date)
    setSubject(letter.subject || "")
    setSignatureName(letter.signature_name || "")
    setSignatureTitle(letter.signature_title || "")
    setMinutesStyle(letter.minutes_style)
    setSignatories(
      letter.minutes_style && letter.signatories?.length
        ? letter.signatories
        : ["علی ذوقی - مدیرعامل"],
    )
    initialHtmlRef.current = letter.body_html || ""
    setBodyHtml(letter.body_html || "")
    setBodyText(letter.body_text || "")
    setRefStatus({ checking: false, available: null })
    setMessage(null)
    setTab("editor")
  }

  function addSignatory() {
    setSignatories((current) => [...current, ""])
  }

  function updateSignatory(index: number, value: string) {
    setSignatories((current) => current.map((item, i) => (i === index ? value : item)))
  }

  function removeSignatory(index: number) {
    setSignatories((current) =>
      current.length <= 1 ? current : current.filter((_, i) => i !== index),
    )
  }

  function currentPayload() {
    return {
      ref_number: refNumber.trim(),
      letter_date: letterDate.trim(),
      subject: subject.trim(),
      body_html: bodyHtml,
      body_text: bodyText.trim(),
      signature_name: signatureName.trim(),
      signature_title: signatureTitle.trim(),
      minutes_style: minutesStyle,
      signatories: minutesStyle
        ? signatories.map((item) => item.trim()).filter(Boolean)
        : [],
    }
  }

  async function save() {
    if (!bodyText.trim() && !bodyHtml.replace(/<[^>]*>/g, "").trim()) {
      setMessage({ kind: "error", text: "متن نامه را وارد کنید." })
      return
    }
    if (!refNumber.trim()) {
      setMessage({ kind: "error", text: "شماره نامه را وارد کنید." })
      return
    }
    setSaving(true)
    setMessage(null)
    const payload = currentPayload()
    try {
      if (editing) {
        const { data } = await api.patch<LetterRecord>(
          `/panel/letters/${editing.id}/`,
          payload,
        )
        setEditing(data)
        setMessage({ kind: "ok", text: "تغییرات نامه ذخیره شد." })
      } else {
        const { data } = await api.post<LetterRecord>("/panel/letters/", payload)
        setEditing(data)
        setRefNumber(data.ref_number)
        setMessage({ kind: "ok", text: "نامه در بایگانی ذخیره شد." })
        void loadMeta()
      }
      setRefStatus({ checking: false, available: true })
    } catch (error) {
      setMessage({ kind: "error", text: extractError(error) })
    } finally {
      setSaving(false)
    }
  }

  async function deleteLetter(letter: LetterRecord) {
    if (!window.confirm(`نامه ${letter.ref_number} حذف شود؟`)) return
    try {
      await api.post(`/panel/letters/${letter.id}/delete/`)
      setMessage({ kind: "ok", text: "نامه حذف شد." })
      if (editing?.id === letter.id) resetForm()
      if (tab === "archive") await loadList()
      else if (tab === "editor") setTab("archive")
    } catch (error) {
      setMessage({ kind: "error", text: extractError(error) })
    }
  }

  async function logEvent(letterId: string, action: "print" | "pdf" | "html", detail = {}) {
    try {
      await api.post(`/panel/letters/${letterId}/event/`, { action, detail })
    } catch {
      // exporting already succeeded; logging failure must not block the user
    }
  }

  function openClientPrintWindow(data: SheetData | LetterRecord) {
    const doc = data as Partial<LetterRecord>
    const payload: SheetData = {
      refNumber: doc.ref_number ?? (data as SheetData).refNumber ?? "",
      letterDate: doc.letter_date ?? (data as SheetData).letterDate ?? "",
      bodyHtml: doc.body_html ?? (data as SheetData).bodyHtml ?? "",
      signatureName: doc.signature_name ?? (data as SheetData).signatureName ?? "",
      signatureTitle: doc.signature_title ?? (data as SheetData).signatureTitle ?? "",
      minutesStyle: doc.minutes_style ?? (data as SheetData).minutesStyle ?? false,
      signatories: doc.signatories ?? (data as SheetData).signatories ?? [],
    }
    const win = window.open("", "_blank", "width=900,height=1200")
    if (!win) {
      setMessage({ kind: "error", text: "مرورگر پنجره چاپ را مسدود کرد." })
      return
    }
    const signatories = payload.signatories.map((s) => s.trim()).filter(Boolean)
    const signatureBlock = payload.minutesStyle
      ? `<div class="signatories-list active"><h4>امضاکنندگان:</h4><ol>${
          (signatories.length
            ? signatories
            : [`${payload.signatureName || "علی ذوقی"} - ${payload.signatureTitle || "مدیرعامل"}`]
          )
            .map((s) => `<li>${escapeHtml(s)}</li>`)
            .join("")
        }</ol></div>`
      : `<div class="signature"><div class="signature-container"><img src="/letters/assets/sign.png" alt="امضا" class="sign-img"><img src="/letters/assets/mohr.jpg" alt="مهر" class="mohr-img"></div><div class="signature-text"><span>${escapeHtml(
          payload.signatureName || "نام امضاکننده",
        )}</span><br><span>${escapeHtml(payload.signatureTitle || "سمت")}</span></div></div>`
    const html = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(sanitizeRef(payload.refNumber) || "نامه هایو")} - نامه هایو</title>
<style>
${LETTER_SHEET_CSS}
html, body { margin: 0; padding: 0; background: #f8fafc; }
body { padding: 20px 0; }
@media print {
  html, body { background: #fff; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .haio-letter-sheet { margin: 0; box-shadow: none; }
}
</style>
</head>
<body>
<div class="haio-letter-sheet">
  <header>
    <div class="left-section">
      <div class="logo-box"><img src="/letters/assets/logo.svg" alt="لوگو هایو"></div>
      <div class="brand"><h1>Haio | هایو</h1><div class="tagline">ابر هوشمند هایو</div></div>
    </div>
    <div class="header-info"><div class="header-meta">
      <div>تاریخ: <span>${escapeHtml(payload.letterDate || "__/__/____")}</span></div>
      <div>شماره نامه: <span>${escapeHtml(payload.refNumber || "______")}</span></div>
    </div></div>
  </header>
  <main>
    <div class="body${payload.minutesStyle ? " minutes-style" : ""}">${
      payload.bodyHtml?.trim() ? payload.bodyHtml : "<p>متن نامه شما اینجا نمایش داده می‌شود...</p>"
    }</div>
  </main>
  ${signatureBlock}
  <footer>
    <div class="footer-row">
      <div>شهرجدید پرند، فاز ۱، خیابان علامه مطهری، ساختمان‌های بنیاد، بلوک ۲۲، واحد ۵</div>
      <div class="ltr">info@haio.ir • haio.ir • 02156218439</div>
    </div>
    <div class="footer-row">
      <div class="footer-registration">
        <span>شناسه ملی: <span class="ltr">۱۴۰۰۸۷۸۰۳۲۹</span></span>
        <span>شماره ثبت: <span class="ltr">۳۴۳۹</span></span>
      </div>
      <div></div>
    </div>
  </footer>
</div>
<script>
  window.addEventListener('load', function () {
    setTimeout(function () { window.print(); }, 400);
  });
</script>
</body>
</html>`
    win.document.open()
    win.document.write(html)
    win.document.close()
  }

  function escapeHtml(value: string): string {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;")
  }

  async function printLetter(letter?: LetterRecord) {
    const target = letter ?? editing
    if (!target) {
      if (!previewRef.current) return
      openClientPrintWindow(sheetData)
      setMessage({
        kind: "ok",
        text: "پنجره چاپ باز شد. برای ثبت در لاگ، نامه را ابتدا ذخیره کنید.",
      })
      return
    }
    setPrintingId(target.id)
    try {
      const response = await api.get(`/panel/letters/${target.id}/print/`, {
        responseType: "blob",
      })
      const url = URL.createObjectURL(response.data as Blob)
      const win = window.open(url, "_blank")
      if (!win) {
        setMessage({ kind: "error", text: "مرورگر پنجره چاپ را مسدود کرد." })
      }
      setTimeout(() => URL.revokeObjectURL(url), 120_000)
      if (tab === "logs") void loadLogs()
    } catch (error) {
      setMessage({ kind: "error", text: extractError(error) })
    } finally {
      setPrintingId(null)
    }
  }

  async function downloadPdfFromEditor() {
    if (!previewRef.current) return
    if (!sanitizeRef(refNumber)) {
      setMessage({ kind: "error", text: "شماره نامه را وارد کنید." })
      return
    }
    setPdfBusy(true)
    setMessage(null)
    const filename = `${sanitizeRef(refNumber)}.pdf`
    try {
      await generatePdfFromElement(previewRef.current, filename)
      if (editing) {
        await logEvent(editing.id, "pdf", { filename })
        setMessage({ kind: "ok", text: `PDF با نام ${filename} دانلود شد.` })
      } else {
        setMessage({
          kind: "ok",
          text: `PDF با نام ${filename} دانلود شد. برای ثبت در لاگ، نامه را ذخیره کنید.`,
        })
      }
    } catch (error) {
      console.error("PDF generation failed", error)
      setMessage({
        kind: "error",
        text: "خطا در تولید PDF. از دکمه چاپ و گزینه «چاپ» استفاده کنید.",
      })
    } finally {
      setPdfBusy(false)
    }
  }

  async function downloadPdfFromList(letter: LetterRecord) {
    setPdfListId(letter.id)
    setMessage(null)
    try {
      const { data } = await api.get<LetterRecord>(`/panel/letters/${letter.id}/`)
      setPdfTarget(data)
    } catch (error) {
      setMessage({ kind: "error", text: extractError(error) })
      setPdfListId(null)
    }
  }

  useEffect(() => {
    if (!pdfTarget || pdfRunningRef.current) return
    const target = pdfTarget
    let cancelled = false
    pdfRunningRef.current = true
    const timer = setTimeout(async () => {
      try {
        if (cancelled || !pdfStageRef.current) return
        const filename = `${sanitizeRef(target.ref_number) || target.id}.pdf`
        await generatePdfFromElement(pdfStageRef.current, filename)
        await logEvent(target.id, "pdf", { filename })
        if (!cancelled) {
          setMessage({ kind: "ok", text: `PDF با نام ${filename} دانلود شد.` })
        }
      } catch (error) {
        console.error("PDF generation failed", error)
        if (!cancelled) {
          setMessage({
            kind: "error",
            text: "خطا در تولید PDF. از دکمه چاپ و گزینه «چاپ» استفاده کنید.",
          })
        }
      } finally {
        pdfRunningRef.current = false
        if (!cancelled) {
          setPdfTarget(null)
          setPdfListId(null)
        }
      }
    }, 150)
    return () => {
      cancelled = true
      clearTimeout(timer)
      pdfRunningRef.current = false
    }
  }, [pdfTarget])

  async function downloadHtml(letter?: LetterRecord) {
    const target = letter ?? editing
    if (!target) {
      setMessage({
        kind: "error",
        text: "برای دریافت خروجی HTML، ابتدا نامه را ذخیره کنید.",
      })
      return
    }
    setHtmlBusy(true)
    try {
      const response = await api.get(`/panel/letters/${target.id}/export/`, {
        responseType: "blob",
      })
      const url = URL.createObjectURL(response.data as Blob)
      const link = document.createElement("a")
      link.href = url
      link.download = `${sanitizeRef(target.ref_number) || target.id}.html`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 30_000)
      setMessage({ kind: "ok", text: "خروجی HTML دانلود شد." })
    } catch (error) {
      setMessage({ kind: "error", text: extractError(error) })
    } finally {
      setHtmlBusy(false)
    }
  }

  const pages = Math.max(1, Math.ceil(count / 20))

  return (
    <div className="space-y-5">
      <style dangerouslySetInnerHTML={{ __html: LETTER_SHEET_CSS }} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">نامه‌های اداری</h1>
          <p className="text-sm text-slate-500">
            تولید نامه روی سربرگ هایو، بایگانی سروری، چاپ و دانلود PDF
          </p>
        </div>
        <Button onClick={startCreate}>
          <Plus className="h-4 w-4" />
          نامه جدید
        </Button>
      </div>

      {message && (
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
      )}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["archive", "بایگانی نامه‌ها", Layers],
            ["editor", editing ? "ویرایش نامه" : "تولید نامه", FileText],
            ["logs", "لاگ اقدامات", History],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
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

      {tab === "archive" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3">
            <div className="relative min-w-[240px] flex-1">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value)
                  setPage(1)
                }}
                placeholder="جست‌وجو بر اساس شماره نامه، موضوع، متن یا امضاکننده"
                className="pr-9"
              />
            </div>
            <Button variant="outline" onClick={() => void loadList()}>
              <RefreshCw className={cn("h-4 w-4", loadingList && "animate-spin")} />
              به‌روزرسانی
            </Button>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">شماره نامه</th>
                  <th className="px-4 py-3 font-medium">تاریخ</th>
                  <th className="px-4 py-3 font-medium">موضوع / متن</th>
                  <th className="px-4 py-3 font-medium">امضاکننده</th>
                  <th className="px-4 py-3 font-medium">قالب</th>
                  <th className="px-4 py-3 font-medium">ثبت‌کننده</th>
                  <th className="px-4 py-3 font-medium"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {letters.map((letter) => (
                  <tr key={letter.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                      {letter.ref_number}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{letter.letter_date}</td>
                    <td className="max-w-[320px] px-4 py-3">
                      <div className="font-semibold text-slate-800">
                        {letter.subject || "بدون موضوع"}
                      </div>
                      <div className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                        {letter.preview || letter.body_text || "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {letter.minutes_style
                        ? `${letter.signatories?.length || 0} امضاکننده`
                        : `${letter.signature_name} — ${letter.signature_title}`}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1",
                          letter.minutes_style
                            ? "bg-violet-50 text-violet-700 ring-violet-200"
                            : "bg-slate-100 text-slate-600 ring-slate-200",
                        )}
                      >
                        {letter.minutes_style ? "صورتجلسه" : "نامه"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {letter.created_by_name || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => void printLetter(letter)}
                          disabled={printingId === letter.id}
                          className="rounded-lg p-2 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600"
                          title="چاپ"
                        >
                          {printingId === letter.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Printer className="h-4 w-4" />
                          )}
                        </button>
                        <button
                          onClick={() => void downloadPdfFromList(letter)}
                          disabled={pdfListId === letter.id}
                          className="rounded-lg p-2 text-slate-500 hover:bg-amber-50 hover:text-amber-600"
                          title="دانلود PDF"
                        >
                          {pdfListId === letter.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Download className="h-4 w-4" />
                          )}
                        </button>
                        <button
                          onClick={() => startEdit(letter)}
                          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                          title="ویرایش"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => void downloadHtml(letter)}
                          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                          title="خروجی HTML"
                        >
                          <FileCode2 className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => void deleteLetter(letter)}
                          className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                          title="حذف"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!letters.length && !loadingList && (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-sm text-slate-400">
                      هنوز نامه‌ای در بایگانی ذخیره نشده است.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-sm text-slate-500">
            <span>
              {count.toLocaleString("fa-IR")} نامه — صفحه {page} از {pages.toLocaleString("fa-IR")}
            </span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                قبلی
              </Button>
              <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
                بعدی
              </Button>
            </div>
          </div>
        </div>
      )}

      {tab === "editor" && (
        <div className="grid gap-4 xl:grid-cols-[minmax(340px,390px)_minmax(0,1fr)]">
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-800">
                  {editing ? `ویرایش نامه ${editing.ref_number}` : "تولید نامه جدید"}
                </h2>
                {editing && (
                  <button
                    onClick={() => deleteLetter(editing)}
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="حذف نامه"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="space-y-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-500">شماره نامه</label>
                  <Input
                    value={refNumber}
                    onChange={(event) => setRefNumber(event.target.value)}
                    placeholder="۱/۰۷/۱۴۰۴"
                    dir="ltr"
                  />
                  {refStatus.checking ? (
                    <p className="mt-1 text-[11px] text-slate-400">در حال بررسی شماره…</p>
                  ) : refStatus.available === true ? (
                    <p className="mt-1 text-[11px] text-emerald-600">شماره در دسترس است.</p>
                  ) : refStatus.available === false ? (
                    <p className="mt-1 text-[11px] text-rose-600">این شماره قبلاً استفاده شده است.</p>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-400">فرمت: شماره ترتیبی / ماه / سال</p>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-500">تاریخ (شمسی)</label>
                    <Input
                      value={letterDate}
                      onChange={(event) => setLetterDate(event.target.value)}
                      placeholder="۱۴ / ۰۷ / ۱۴۰۴"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-500">
                      موضوع (اختیاری — فقط برای بایگانی و جست‌وجو)
                    </label>
                    <Input
                      value={subject}
                      onChange={(event) => setSubject(event.target.value)}
                      placeholder="مثلاً: پاسخ به استعلام، معرفی نامه، صورتجلسه…"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-500">نام امضاکننده</label>
                    <Input
                      value={signatureName}
                      onChange={(event) => setSignatureName(event.target.value)}
                      placeholder="علی ذوقی"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-500">سمت امضاکننده</label>
                    <Input
                      value={signatureTitle}
                      onChange={(event) => setSignatureTitle(event.target.value)}
                      placeholder="مدیرعامل"
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 p-3">
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={minutesStyle}
                      onChange={(event) => {
                        const checked = event.target.checked
                        setMinutesStyle(checked)
                        if (checked && !signatories.some((s) => s.trim())) {
                          setSignatories([
                            `${signatureName || "علی ذوقی"} - ${signatureTitle || "مدیرعامل"}`,
                          ])
                        }
                      }}
                      className="h-4 w-4 accent-indigo-600"
                    />
                    فرمت صورتجلسه (برای امضاهای متعدد)
                  </label>
                  <p className="mt-1 text-[11px] text-slate-500">
                    در این حالت عناوین هایلایت شده و فهرست امضاکنندگان نمایش داده می‌شود.
                  </p>
                  {minutesStyle && (
                    <div className="mt-3 space-y-2">
                      {signatories.map((sig, index) => (
                        <div key={index} className="flex items-center gap-1.5">
                          <Input
                            value={sig}
                            onChange={(event) => updateSignatory(index, event.target.value)}
                            placeholder="نام - سمت"
                            className="h-10"
                          />
                          <button
                            type="button"
                            onClick={() => removeSignatory(index)}
                            disabled={signatories.length <= 1}
                            className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
                            title="حذف امضاکننده"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                      <Button type="button" variant="outline" size="sm" onClick={addSignatory}>
                        <Plus className="h-4 w-4" />
                        افزودن امضاکننده
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="mb-2 flex items-center justify-between">
                <label className="text-sm font-bold text-slate-800">متن نامه</label>
                <span className="text-[11px] text-slate-400">ویرایشگر متن غنی RTL</span>
              </div>
              <div className="haio-letter-editor">
                <div ref={editorContainerRef} />
              </div>
              {!quillReady && (
                <div className="mt-2 flex items-center gap-2 text-xs text-slate-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  در حال بارگذاری ویرایشگر…
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="grid grid-cols-2 gap-2">
                <Button onClick={() => void save()} disabled={saving} className="col-span-2">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  {editing ? "ذخیره تغییرات" : "ذخیره نامه در بایگانی"}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void downloadPdfFromEditor()}
                  disabled={pdfBusy}
                >
                  {pdfBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  دانلود PDF
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void printLetter()}
                  disabled={Boolean(editing) && printingId === editing?.id}
                >
                  {editing && printingId === editing.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Printer className="h-4 w-4" />
                  )}
                  چاپ
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void downloadHtml()}
                  disabled={htmlBusy || !editing}
                  title={!editing ? "ابتدا نامه را ذخیره کنید" : "دریافت فایل HTML مستقل"}
                >
                  {htmlBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileCode2 className="h-4 w-4" />}
                  خروجی HTML
                </Button>
                <Button variant="outline" onClick={startCreate}>
                  <Plus className="h-4 w-4" />
                  نامه جدید
                </Button>
              </div>
              <p className="mt-2 text-[11px] leading-5 text-slate-400">
                نام فایل PDF بر اساس شماره نامه ساخته می‌شود (مثلاً{" "}
                <span dir="ltr">{sanitizeRef(refNumber) || "1-07-1404"}.pdf</span>).
              </p>
            </div>
          </div>

          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-800">پیش‌نمایش سربرگ A4</h2>
              <span className="text-xs text-slate-400">
                {editing ? "نامه ذخیره‌شده" : "نامه ذخیره‌نشده"}
              </span>
            </div>
            <div className="haio-letter-stage">
              <LetterSheet data={sheetData} sheetRef={previewRef} />
            </div>
          </div>
        </div>
      )}

      {tab === "logs" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <h2 className="text-sm font-bold text-slate-800">لاگ اقدامات نامه‌ها</h2>
              <p className="mt-0.5 text-xs text-slate-400">
                ثبت سروری ایجاد، ویرایش، حذف، چاپ، دانلود PDF و خروجی HTML
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => void loadLogs()}>
              <RefreshCw className={cn("h-4 w-4", loadingLogs && "animate-spin")} />
              به‌روزرسانی
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">زمان</th>
                  <th className="px-4 py-3 font-medium">کاربر</th>
                  <th className="px-4 py-3 font-medium">عملیات</th>
                  <th className="px-4 py-3 font-medium">شماره نامه</th>
                  <th className="px-4 py-3 font-medium">جزئیات</th>
                  <th className="px-4 py-3 font-medium">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((row) => {
                  const detailText =
                    typeof row.detail?.filename === "string"
                      ? row.detail.filename
                      : typeof row.detail?.subject === "string" && row.detail.subject
                        ? row.detail.subject
                        : Object.keys(row.detail || {}).length
                          ? JSON.stringify(row.detail)
                          : "—"
                  return (
                    <tr key={row.id}>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {new Date(row.created_at).toLocaleString("fa-IR")}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{row.user_name || "—"}</td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-1 text-xs font-semibold ring-1",
                            ACTION_STYLES[row.action] || "bg-slate-100 text-slate-600 ring-slate-200",
                          )}
                        >
                          {ACTION_LABELS[row.action] || row.action}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">
                        {row.number || "—"}
                      </td>
                      <td className="max-w-[280px] truncate px-4 py-3 text-xs text-slate-500" dir="auto">
                        {detailText}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-400" dir="ltr">
                        {row.ip || "—"}
                      </td>
                    </tr>
                  )
                })}
                {!logs.length && !loadingLogs && (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-sm text-slate-400">
                      لاگی ثبت نشده است.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {pdfTarget && (
        <div
          aria-hidden="true"
          style={{
            position: "fixed",
            left: "-10000px",
            top: 0,
            width: "210mm",
            pointerEvents: "none",
            opacity: 0,
          }}
        >
          <LetterSheet
            sheetRef={pdfStageRef}
            data={{
              refNumber: pdfTarget.ref_number,
              letterDate: pdfTarget.letter_date,
              bodyHtml: pdfTarget.body_html,
              signatureName: pdfTarget.signature_name,
              signatureTitle: pdfTarget.signature_title,
              minutesStyle: pdfTarget.minutes_style,
              signatories: pdfTarget.signatories || [],
            }}
          />
        </div>
      )}
    </div>
  )
}
