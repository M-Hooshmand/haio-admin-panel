export type BackendRole =
  | "CUSTOMER"
  | "SUPPORT_AGENT"
  | "SUPPORT_MANAGER"
  | "ADMIN"
  | "SUPER_ADMIN"
  | "MANAGER"
  | "OFFICE"
  | "SALES"
  | "FINANCE"
  | "TECHNICAL"

export type PanelRole = "MANAGER" | "OFFICE" | "SALES" | "FINANCE" | "TECHNICAL"

export const PANEL_ROLE_LABELS: Record<PanelRole, string> = {
  MANAGER: "مدیر",
  OFFICE: "کارمند اداری",
  SALES: "کارمند فروش",
  FINANCE: "کارمند مالی",
  TECHNICAL: "بخش فنی",
}

/**
 * Backend is the source of truth for permissions. This mapping only decides
 * which shell/navigation a staff member sees, and will be replaced once the
 * backend exposes the five business roles directly.
 */
export function resolvePanelRole(role?: string | null): PanelRole | null {
  switch (role) {
    case "SUPER_ADMIN":
    case "ADMIN":
    case "MANAGER":
      return "MANAGER"
    case "SUPPORT_MANAGER":
    case "OFFICE":
      return "OFFICE"
    case "SALES":
      return "SALES"
    case "FINANCE":
      return "FINANCE"
    case "SUPPORT_AGENT":
    case "TECHNICAL":
      return "TECHNICAL"
    default:
      return null
  }
}

export interface PanelUser {
  id: number
  username?: string | null
  email?: string | null
  mobile?: string | null
  first_name?: string
  last_name?: string
  display_name?: string
  role?: BackendRole | string
  panel_role?: PanelRole | null
  panel_role_label?: string
  panel_sections?: string[]
  is_active?: boolean
  last_login?: string | null
  created_at?: string
}

export type NavGroup =
  | "dashboard"
  | "support"
  | "products"
  | "finance"
  | "infra"
  | "messaging"

export const NAV_GROUPS: { key: NavGroup; label: string }[] = [
  { key: "dashboard", label: "داشبورد مدیریتی" },
  { key: "support", label: "تیکت و پشتیبانی" },
  { key: "products", label: "محصولات" },
  { key: "finance", label: "مالی و اداری" },
  { key: "infra", label: "زیرساخت" },
  { key: "messaging", label: "پیامک و اعلان‌ها" },
]

export interface NavChild {
  key: string
  href: string
  title: string
}

export interface NavItem {
  key: string
  href: string
  title: string
  description: string
  roles: PanelRole[]
  /** Sidebar section the item is rendered under. */
  group: NavGroup
  /** Sub-pages rendered under the item in the sidebar (e.g. SMS providers). */
  children?: NavChild[]
}

export const NAV_ITEMS: NavItem[] = [
  // ── داشبورد مدیریتی ─────────────────────────────────────────────
  {
    key: "dashboard",
    href: "/dashboard",
    title: "داشبورد",
    description: "نمای کلی وضعیت پلتفرم",
    roles: ["MANAGER", "OFFICE", "SALES", "FINANCE", "TECHNICAL"],
    group: "dashboard",
  },
  {
    key: "tasks",
    href: "/tasks",
    title: "تسک‌های تیم",
    description: "تخته کارهای تیم: ساخت، واگذاری و تغییر وضعیت",
    roles: ["MANAGER", "OFFICE", "SALES", "FINANCE", "TECHNICAL"],
    group: "dashboard",
  },
  {
    key: "assistant",
    href: "/assistant",
    title: "دستیار هوشمند",
    description: "اجرای درخواست‌ها با هوش مصنوعی",
    roles: ["MANAGER"],
    group: "dashboard",
  },
  {
    key: "settings",
    href: "/settings",
    title: "تنظیمات",
    description: "تنظیمات پنل و دسترسی‌ها",
    roles: ["MANAGER"],
    group: "dashboard",
  },

  // ── تیکت و پشتیبانی ─────────────────────────────────────────────
  {
    key: "tickets",
    href: "/tickets",
    title: "تیکت‌ها",
    description: "صف پشتیبانی و گفت‌وگو با مشتری",
    roles: ["MANAGER", "OFFICE", "TECHNICAL"],
    group: "support",
  },
  {
    key: "smartdesk",
    href: "/smartdesk",
    title: "انی دسک هوشمند",
    description: "درخواست‌های پشتیبانی هوشمند، گفت‌وگو و پاسخ کارشناس",
    roles: ["MANAGER", "OFFICE", "TECHNICAL"],
    group: "support",
    children: [
      {
        key: "bale-replies",
        href: "/smartdesk/bale-replies",
        title: "جواب کاربران در ربات بله",
      },
    ],
  },
  {
    key: "crm",
    href: "/crm",
    title: "پیگیری مشتریان",
    description: "دسته‌بندی مشتریان، تماس‌های امروز، شرح حال و یادآوری",
    roles: ["MANAGER", "OFFICE", "SALES"],
    group: "support",
  },

  // ── محصولات ────────────────────────────────────────────────────
  {
    key: "subscriptions",
    href: "/subscriptions",
    title: "اشتراک‌ها",
    description: "پلن‌ها و وضعیت اشتراک مشتریان",
    roles: ["MANAGER", "OFFICE", "SALES"],
    group: "products",
  },
  {
    key: "cdn",
    href: "/cdn",
    title: "CDN",
    description: "اشتراک‌ها، دامنه‌ها، درآمد، ترافیک، پلن‌ها و نودهای CDN",
    roles: ["MANAGER", "OFFICE", "SALES", "FINANCE", "TECHNICAL"],
    group: "products",
  },
  {
    key: "dedicated",
    href: "/dedicated",
    title: "سرورهای اختصاصی",
    description: "فروش سرور اختصاصی (برمتال) و فاکتور خودکار دوره بعدی",
    roles: ["MANAGER", "OFFICE", "SALES", "FINANCE"],
    group: "products",
  },
  {
    key: "haioflash",
    href: "/haioflash",
    title: "هایوفلش",
    description: "ماشین‌های ابری و وضعیت نودها",
    roles: ["MANAGER", "TECHNICAL"],
    group: "products",
  },
  {
    key: "backups",
    href: "/backups",
    title: "بکاپ‌ها",
    description: "نسخه‌های بکاپ ابری، صف اجرا، مصرف فضا و بازیابی",
    roles: ["MANAGER", "TECHNICAL"],
    group: "products",
  },
  {
    key: "haiogate",
    href: "/haiogate",
    title: "هایوگیت",
    description: "اکانت‌های تحریم‌شکن",
    roles: ["MANAGER", "TECHNICAL"],
    group: "products",
  },
  {
    key: "coupons",
    href: "/coupons",
    title: "کدهای تخفیف",
    description: "ساخت کد تخفیف هر محصول، سقف مصرف و رصد استفاده",
    roles: ["MANAGER", "SALES", "FINANCE"],
    group: "products",
  },
  {
    key: "wordpress_report",
    href: "/wordpress-report",
    title: "گزارش هاست مدیریت‌شده",
    description: "خرید، وضعیت و دامنهٔ هاست‌های وردپرس + مدیریت پلن‌ها",
    roles: ["MANAGER", "OFFICE", "SALES", "FINANCE", "TECHNICAL"],
    group: "products",
  },
  {
    key: "android_cloud_report",
    href: "/android-cloud-report",
    title: "گزارش سرویس ابری اندروید",
    description: "دستگاه‌های ابری اندروید، دوره و پلن‌ها",
    roles: ["MANAGER", "OFFICE", "SALES", "FINANCE", "TECHNICAL"],
    group: "products",
  },
  {
    key: "desktop_report",
    href: "/desktop-report",
    title: "دسکتاپ مجازی",
    description: "دسکتاپ‌های مجازی فروخته‌شده: مشتری، پلن رایگان یا پولی، دوره و وضعیت",
    roles: ["MANAGER", "OFFICE", "SALES", "FINANCE", "TECHNICAL"],
    group: "products",
  },

  // ── مالی و اداری ───────────────────────────────────────────────
  {
    key: "sepidar",
    href: "/sepidar",
    title: "سپیدار",
    description: "اسناد حسابداری، تراز آزمایشی، ترازنامه و سود و زیان از کیس سپیدار",
    roles: ["MANAGER", "FINANCE", "OFFICE"],
    group: "finance",
  },
  {
    key: "invoices",
    href: "/invoices",
    title: "فاکتورها",
    description: "فاکتورها، پرداخت‌ها و refund",
    roles: ["MANAGER", "FINANCE"],
    group: "finance",
  },
  {
    key: "proforma",
    href: "/proforma",
    title: "صدور پیش‌فاکتور",
    description: "ساخت و خروجی پیش‌فاکتور رسمی",
    roles: ["MANAGER", "FINANCE", "SALES"],
    group: "finance",
  },
  {
    key: "letters",
    href: "/letters",
    title: "نامه‌های اداری",
    description: "تولید نامه روی سربرگ هایو، بایگانی، چاپ و PDF",
    roles: ["MANAGER", "OFFICE"],
    group: "finance",
  },
  {
    key: "users",
    href: "/users",
    title: "کاربران",
    description: "جست‌وجو و مدیریت حساب‌های کاربری",
    roles: ["MANAGER", "OFFICE", "SALES", "FINANCE"],
    group: "finance",
  },
  {
    key: "organizations",
    href: "/organizations",
    title: "سازمان‌ها",
    description: "سازمان‌ها، اعضا و کیف پول",
    roles: ["MANAGER", "OFFICE", "FINANCE"],
    group: "finance",
  },
  {
    key: "reports",
    href: "/reports",
    title: "گزارش‌ها",
    description: "گزارش فروش، مصرف و فعالیت",
    roles: ["MANAGER", "SALES", "FINANCE"],
    group: "finance",
  },
  {
    key: "expenses",
    href: "/expenses",
    title: "هزینه‌های زیرساخت",
    description: "فاکتور تأمین‌کننده‌ها، مبلغ، مهلت پرداخت و یادآوری تمدید در بله",
    roles: ["MANAGER", "FINANCE", "TECHNICAL"],
    group: "finance",
  },

  // ── زیرساخت ────────────────────────────────────────────────────
  {
    key: "brain",
    href: "/brain",
    title: "مغز زیرساخت",
    description: "نمای زندهٔ شبکهٔ عصبی محصولات و ورکرها",
    roles: ["MANAGER", "TECHNICAL"],
    group: "infra",
  },
  {
    key: "deploys",
    href: "/deploys",
    title: "وضعیت دیپلوی‌ها و بیلدها",
    description: "دادهٔ زندهٔ GitHub Actions: چه چیزی در حال بیلد و دیپلوی است",
    roles: ["MANAGER", "TECHNICAL"],
    group: "infra",
  },
  {
    key: "monitoring",
    href: "/monitoring",
    title: "مونیتورینگ کاربران",
    description: "کاربران آنلاین و فعال امروز",
    roles: ["MANAGER", "OFFICE", "TECHNICAL"],
    group: "infra",
  },
  {
    key: "didban",
    href: "/didban",
    title: "دیدبان",
    description: "پایش دسترس‌پذیری، سخت‌افزار و کلاستر همهٔ مشتریان",
    roles: ["MANAGER", "OFFICE", "TECHNICAL"],
    group: "infra",
  },
  {
    key: "alerts",
    href: "/alerts",
    title: "هشدارهای سیستم",
    description: "خطاهای ساعتی لاگ‌ها: ۵۰۲، خطای درگاه، سلری و سرویس‌های خواب‌رفته",
    roles: ["MANAGER", "OFFICE", "TECHNICAL"],
    group: "infra",
  },

  // ── پیامک و اعلان‌ها ────────────────────────────────────────────
  {
    key: "messaging",
    href: "/messaging",
    title: "سامانه‌های پیامکی",
    description: "موجودی، پیامک‌های ارسالی و وضعیت تحویل",
    roles: ["MANAGER", "OFFICE", "TECHNICAL"],
    group: "messaging",
    children: [
      { key: "melipayamak", href: "/messaging/melipayamak", title: "ملی‌پیامک" },
    ],
  },
  {
    key: "notifications",
    href: "/notifications",
    title: "گزارش اعلان‌ها",
    description: "تاریخچه ارسال ایمیل و پیامک برای همه محصولات",
    roles: ["MANAGER", "OFFICE", "TECHNICAL"],
    group: "messaging",
  },
  {
    key: "campaigns",
    href: "/campaigns",
    title: "کمپین‌ها",
    description: "کمپین‌های رشد و پیام‌های گروهی",
    roles: ["MANAGER", "SALES"],
    group: "messaging",
  },
]

export function navItemsForRole(role: PanelRole | null): NavItem[] {
  if (!role) return []
  return NAV_ITEMS.filter((item) => item.roles.includes(role))
}

/** Server-provided sections win; the role mapping is only a fallback. */
export function navItemsForUser(user: PanelUser | null): NavItem[] {
  if (Array.isArray(user?.panel_sections)) {
    const allowed = new Set(user.panel_sections)
    return NAV_ITEMS.filter((item) => allowed.has(item.key))
  }
  return navItemsForRole(resolvePanelRole(user?.panel_role ?? user?.role))
}

export function canAccessUser(user: PanelUser | null, href: string): boolean {
  return navItemsForUser(user).some((item) => item.href === href)
}

export function canAccess(role: PanelRole | null, href: string): boolean {
  if (!role) return false
  const item = NAV_ITEMS.find((entry) => entry.href === href)
  return item ? item.roles.includes(role) : false
}
