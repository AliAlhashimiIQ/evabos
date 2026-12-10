import {
  LayoutDashboard,
  ShoppingCart,
  Receipt,
  Package,
  Truck,
  ShoppingBag,
  Users,
  RotateCcw,
  Wallet,
  Landmark,
  BarChart3,
  UserCog,
  Store,
  History,
  Database,
  Settings,
  Globe,
  type LucideIcon,
} from 'lucide-react';

export type Role = 'admin' | 'manager' | 'cashier';

export interface NavItem {
  to: string;
  labelKey: string;
  fallback: string;
  /** What the page is for, shown under the title in the header. */
  hint: string;
  icon: LucideIcon;
  roles: Role[];
  /** Extra words people type in the command palette. */
  keywords?: string;
  shortcut?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

const ALL: Role[] = ['admin', 'manager', 'cashier'];
const MGMT: Role[] = ['admin', 'manager'];

export const NAV_GROUPS: NavGroup[] = [
  {
    label: '',
    items: [
      { to: '/dashboard', labelKey: 'dashboard', fallback: 'لوحة التحكم', hint: 'أداء المتجر اليوم', icon: LayoutDashboard, roles: MGMT, keywords: 'dashboard home overview الرئيسية' },
    ],
  },
  {
    label: 'البيع',
    items: [
      { to: '/pos', labelKey: 'pointOfSale', fallback: 'نقطة البيع', hint: 'امسح، احسب، واطبع الوصل', icon: ShoppingCart, roles: ALL, keywords: 'pos cashier sell كاشير بيع', shortcut: 'F1' },
      { to: '/online-orders', labelKey: 'onlineOrders', fallback: 'الطلبات أونلاين', hint: 'طلبات إنستغرام وواتساب والتوصيل', icon: Globe, roles: ALL, keywords: 'online orders instagram whatsapp delivery توصيل' },
      { to: '/returns', labelKey: 'returns', fallback: 'المرتجعات', hint: 'إرجاع واستبدال القطع', icon: RotateCcw, roles: ALL, keywords: 'returns exchange استبدال ارجاع' },
      { to: '/sales', labelKey: 'sales', fallback: 'سجل المبيعات', hint: 'كل الفواتير وتفاصيلها', icon: Receipt, roles: MGMT, keywords: 'sales invoices history فواتير' },
    ],
  },
  {
    label: 'المخزون',
    items: [
      { to: '/products', labelKey: 'products', fallback: 'المنتجات', hint: 'الأصناف والأسعار والكميات', icon: Package, roles: ALL, keywords: 'products inventory stock barcode مخزون باركود', shortcut: 'F2' },
      { to: '/suppliers', labelKey: 'suppliers', fallback: 'الموردون', hint: 'بيانات الموردين وجهات الاتصال', icon: Truck, roles: MGMT, keywords: 'suppliers vendors' },
      { to: '/purchase-orders', labelKey: 'purchasing', fallback: 'المشتريات', hint: 'أوامر الشراء واستلام البضاعة', icon: ShoppingBag, roles: MGMT, keywords: 'purchase orders buying شراء' },
    ],
  },
  {
    label: 'المال',
    items: [
      { to: '/expenses', labelKey: 'expenses', fallback: 'المصاريف', hint: 'المصروفات اليومية والتشغيلية', icon: Wallet, roles: MGMT, keywords: 'expenses costs مصروفات' },
      { to: '/bank-deposits', labelKey: 'bankDeposits', fallback: 'تسليم البنك', hint: 'مطابقة النقد وتسليمه', icon: Landmark, roles: MGMT, keywords: 'bank deposit cash بنك نقد' },
      { to: '/reports', labelKey: 'reports', fallback: 'التقارير', hint: 'الأرباح والمبيعات والمخزون', icon: BarChart3, roles: MGMT, keywords: 'reports analytics profit ارباح', shortcut: 'F4' },
    ],
  },
  {
    label: 'الأشخاص',
    items: [
      { to: '/customers', labelKey: 'customers', fallback: 'العملاء', hint: 'الزبائن والنقاط والديون', icon: Users, roles: ALL, keywords: 'customers clients زبائن', shortcut: 'F3' },
      { to: '/users', labelKey: 'users', fallback: 'المستخدمون', hint: 'الحسابات والصلاحيات والموظفون', icon: UserCog, roles: MGMT, keywords: 'users staff employees موظفين' },
    ],
  },
  {
    label: 'النظام',
    items: [
      { to: '/branches', labelKey: 'branches', fallback: 'الفروع', hint: 'الفروع والمستودعات', icon: Store, roles: MGMT, keywords: 'branches stores' },
      { to: '/activity-logs', labelKey: 'activityLogs', fallback: 'سجل النشاط', hint: 'من فعل ماذا ومتى', icon: History, roles: MGMT, keywords: 'activity logs audit تدقيق' },
      { to: '/backup', labelKey: 'backup', fallback: 'النسخ الاحتياطي', hint: 'حماية البيانات واستعادتها', icon: Database, roles: MGMT, keywords: 'backup restore نسخ' },
      { to: '/settings', labelKey: 'settings', fallback: 'الإعدادات', hint: 'الطابعات والوصل والعملة والمظهر', icon: Settings, roles: MGMT, keywords: 'settings printer receipt preferences طابعة' },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

export function findNavItem(pathname: string): NavItem | undefined {
  return ALL_NAV_ITEMS.find((item) => pathname === item.to || pathname.startsWith(`${item.to}/`));
}
