/**
 * Browser demo backend. Loaded only when the renderer is built/served with
 * VITE_DEMO=1, so the UI can be previewed (and demoed to prospects) without
 * Electron, SQLite or printers. Production builds never include this module.
 */

type Fn = (...args: unknown[]) => unknown;

const DAY = 86_400_000;
const now = Date.now();
const iso = (offsetMs = 0) => new Date(now - offsetMs).toISOString();
const ymd = (offsetDays = 0) => new Date(now - offsetDays * DAY).toISOString().slice(0, 10);

const NAMES = [
  ['قميص قطن كلاسيك', 'قمصان', 'صيفي'],
  ['بنطلون جينز سليم', 'بناطيل', 'شتوي'],
  ['تيشيرت أوفرسايز', 'تيشيرتات', 'صيفي'],
  ['جاكيت جلد', 'جاكيتات', 'شتوي'],
  ['بلوزة صوف', 'بلوزات', 'شتوي'],
  ['فستان سهرة', 'فساتين', 'صيفي'],
  ['حذاء رياضي', 'أحذية', 'كل المواسم'],
  ['شورت كتان', 'بناطيل', 'صيفي'],
  ['معطف طويل', 'جاكيتات', 'شتوي'],
  ['قميص بولو', 'قمصان', 'صيفي'],
  ['عباية كريب', 'عبايات', 'كل المواسم'],
  ['حزام جلد طبيعي', 'إكسسوارات', 'كل المواسم'],
] as const;
const COLORS = ['أسود', 'أبيض', 'كحلي', 'بيج', 'زيتي'];
const SIZES = ['S', 'M', 'L', 'XL'];

const products = NAMES.flatMap(([name, category, season], pi) =>
  COLORS.slice(0, 2 + (pi % 3)).flatMap((color, ci) =>
    SIZES.slice(0, 2 + ((pi + ci) % 3)).map((size, si) => {
      const id = pi * 100 + ci * 10 + si + 1;
      const price = (15 + ((pi * 7 + ci * 3) % 12) * 5) * 1000;
      return {
        id,
        productId: pi + 1,
        name,
        productName: name,
        code: `A${100 + pi}`,
        baseCode: `A${100 + pi}`,
        barcode: `62${String(id).padStart(8, '0')}`,
        category,
        season,
        color,
        size,
        supplierName: pi % 2 ? 'مؤسسة الرافدين' : 'شركة دجلة للألبسة',
        sku: `WSL-${100 + pi}-${ci}${si}`,
        salePriceIQD: price,
        purchaseCostUSD: Math.round((price / 1480) * 0.55 * 100) / 100,
        avgCostUSD: Math.round((price / 1480) * 0.55 * 100) / 100,
        lastPurchaseCostUSD: Math.round((price / 1480) * 0.55 * 100) / 100,
        stockOnHand: (id * 7) % 23 === 0 ? 0 : ((id * 7) % 23) + ((id % 5 === 0) ? 0 : 2),
        isActive: true,
      };
    }),
  ),
);

const customers = [
  'أحمد كاظم', 'زينب علي', 'مصطفى حسن', 'نور الهدى', 'حيدر جبار', 'سارة محمود', 'علي رضا', 'مريم سعد',
].map((name, i) => ({
  id: i + 1,
  name,
  phone: `0770${(1234567 + i * 91357).toString().slice(0, 7)}`,
  notes: i === 2 ? 'يفضل المقاس L' : null,
  totalVisits: 3 + i * 2,
  totalSpentIQD: (120 + i * 85) * 1000,
  lastVisitAt: iso(i * DAY * 2),
  loyaltyPoints: 40 + i * 15,
  discountPercent: i === 1 ? 5 : null,
}));

const saleItemsFor = (saleId: number) => {
  const count = 1 + (saleId % 3);
  return Array.from({ length: count }, (_, k) => {
    const p = products[(saleId * 7 + k * 13) % products.length];
    const qty = 1 + ((saleId + k) % 2);
    return {
      id: saleId * 10 + k,
      saleId,
      variantId: p.id,
      quantity: qty,
      unitPriceIQD: p.salePriceIQD,
      unitCostIQDAtSale: Math.round(p.avgCostUSD * 1480),
      lineTotalIQD: p.salePriceIQD * qty,
      productName: p.name,
      color: p.color,
      size: p.size,
      sku: p.sku,
      originalQuantity: qty,
      alreadyReturnedQuantity: 0,
    };
  });
};

const PAYMENTS = ['cash', 'cash', 'card', 'cash', 'mixed'];
const sales = Array.from({ length: 64 }, (_, i) => {
  const id = 1840 - i;
  const items = saleItemsFor(id);
  const subtotal = items.reduce((s, it) => s + it.lineTotalIQD, 0);
  const discount = i % 6 === 0 ? 5000 : 0;
  const total = subtotal - discount;
  const pm = PAYMENTS[i % PAYMENTS.length];
  return {
    id,
    branchId: 1,
    cashierId: 1,
    customerId: i % 4 === 0 ? customers[i % customers.length].id : null,
    customerName: i % 4 === 0 ? customers[i % customers.length].name : null,
    employeeId: 1 + (i % 3),
    employeeName: ['حسين', 'رقية', 'كرار'][i % 3],
    cashierName: 'admin',
    saleDate: iso(i * 3_100_000),
    subtotalIQD: subtotal,
    discountIQD: discount,
    totalIQD: total,
    paymentMethod: pm,
    mixedCashIQD: pm === 'mixed' ? Math.round(total / 2) : null,
    mixedCardIQD: pm === 'mixed' ? total - Math.round(total / 2) : null,
    profitIQD: Math.round(total * 0.38),
    isReturned: i === 5,
    items,
  };
});

const dailySales = Array.from({ length: 30 }, (_, i) => {
  const d = 29 - i;
  const wave = 1 + 0.35 * Math.sin(i / 2.3) + (d % 7 === 4 ? 0.4 : 0);
  const total = Math.round(1_150_000 * wave / 1000) * 1000;
  const orders = Math.round(26 * wave);
  return { date: ymd(d), totalIQD: total, orders, itemsSold: orders + 9, costIQD: Math.round(total * 0.6), avgTicket: Math.round(total / orders) };
});

const onlineOrders = Array.from({ length: 14 }, (_, i) => {
  const items = saleItemsFor(900 + i).map((it) => ({ ...it, orderId: i + 1, stockOnHand: 6 }));
  const subtotal = items.reduce((s, it) => s + it.lineTotalIQD, 0);
  const status = i < 5 ? 'pending' : i === 9 ? 'rejected' : 'confirmed';
  return {
    id: 300 - i,
    branchId: 1,
    cashierId: 1,
    customerName: customers[i % customers.length].name,
    customerPhone: customers[i % customers.length].phone,
    source: ['instagram', 'whatsapp', 'tiktok', 'phone'][i % 4],
    note: i % 3 === 0 ? 'التوصيل إلى الكرادة - بعد الساعة 5' : null,
    status,
    subtotalIQD: subtotal,
    discountIQD: 0,
    totalIQD: subtotal,
    createdAt: iso(i * 7_200_000),
    confirmedAt: status === 'confirmed' ? iso(i * 7_000_000) : null,
    rejectedAt: status === 'rejected' ? iso(i * 7_000_000) : null,
    rejectionReason: status === 'rejected' ? 'الزبون لم يرد على الاتصال' : null,
    saleId: status === 'confirmed' ? 1700 + i : null,
    items,
  };
});

const expenses = [
  ['إيجار', 1_500_000], ['كهرباء ومولدة', 175_000], ['رواتب', 2_400_000], ['تغليف وأكياس', 60_000],
  ['نقل وتوصيل', 85_000], ['ضيافة', 25_000], ['صيانة', 40_000], ['إعلانات إنستغرام', 150_000],
].map(([category, amount], i) => ({
  id: i + 1, branchId: 1, category, amountIQD: amount, expenseDate: iso(i * DAY * 3), note: i === 7 ? 'حملة تخفيضات الشتاء' : null, enteredBy: 1,
}));

const suppliers = [
  { id: 1, name: 'شركة دجلة للألبسة', contactName: 'أبو علي', phone: '07701112233', email: null, address: 'بغداد - الشورجة', notes: null, isActive: true },
  { id: 2, name: 'مؤسسة الرافدين', contactName: 'سلام', phone: '07809998877', email: 'rafidain@example.com', address: 'أربيل', notes: 'دفع آجل 30 يوم', isActive: true },
  { id: 3, name: 'مصنع النخيل', contactName: null, phone: '07505554433', email: null, address: 'البصرة', notes: null, isActive: true },
];

const users = [
  { id: 1, username: 'admin', role: 'admin', branchId: 1, branchName: 'الفرع الرئيسي', isLocked: false, createdAt: iso(400 * DAY) },
  { id: 2, username: 'manager', role: 'manager', branchId: 1, branchName: 'الفرع الرئيسي', isLocked: false, createdAt: iso(200 * DAY) },
  { id: 3, username: 'cashier1', role: 'cashier', branchId: 1, branchName: 'الفرع الرئيسي', isLocked: false, createdAt: iso(90 * DAY) },
  { id: 4, username: 'cashier2', role: 'cashier', branchId: 2, branchName: 'فرع المنصور', isLocked: true, createdAt: iso(30 * DAY) },
];

const branches = [
  { id: 1, name: 'الفرع الرئيسي', address: 'بغداد - الكرادة داخل', phone: '07700000001', currency: 'IQD', isActive: true },
  { id: 2, name: 'فرع المنصور', address: 'بغداد - شارع 14 رمضان', phone: '07700000002', currency: 'IQD', isActive: true },
];

const employees = ['حسين', 'رقية', 'كرار'].map((name, i) => ({ id: i + 1, name, phone: `0771000000${i}`, isActive: true, createdAt: iso(100 * DAY) }));

const ACTIONS = ['login', 'sale_created', 'product_updated', 'return_created', 'expense_created', 'pos_locked', 'backup_created'];
const activityLogs = Array.from({ length: 40 }, (_, i) => ({
  id: 500 - i,
  userId: 1 + (i % 3),
  username: users[i % 3].username,
  action: ACTIONS[i % ACTIONS.length],
  entity: ['session', 'sale', 'product', 'return', 'expense', 'pos', 'backup'][i % ACTIONS.length],
  entityId: 1800 - i,
  metadata: null,
  createdAt: iso(i * 2_400_000),
}));

const returns = Array.from({ length: 6 }, (_, i) => {
  const items = saleItemsFor(1700 + i).slice(0, 1);
  return {
    id: 40 - i,
    saleId: 1700 + i,
    branchId: 1,
    processedBy: 1,
    processedByName: 'admin',
    customerId: null,
    reason: ['مقاس غير مناسب', 'عيب في الخياطة', 'تغيير لون'][i % 3],
    refundAmountIQD: items[0].lineTotalIQD,
    customerPaidIQD: 0,
    paymentMethod: 'cash',
    type: i % 3 === 2 ? 'exchange' : 'with_receipt',
    createdAt: iso(i * DAY),
    items: items.map((it, k) => ({ ...it, id: k + 1, returnId: 40 - i, amountIQD: it.lineTotalIQD, direction: 'return' })),
  };
});

const todayTotal = sales.slice(0, 18).reduce((s, x) => s + x.totalIQD, 0);

const shiftSummary = {
  branchId: 1,
  branchName: 'الفرع الرئيسي',
  shiftStartTime: iso(8 * 3_600_000),
  currentTime: iso(),
  openingCashIQD: 250_000,
  salesCount: 18,
  cashSalesIQD: Math.round(todayTotal * 0.7),
  cardSalesIQD: Math.round(todayTotal * 0.2),
  mixedSalesIQD: Math.round(todayTotal * 0.1),
  mixedSalesCashIQD: Math.round(todayTotal * 0.05),
  mixedSalesCardIQD: Math.round(todayTotal * 0.05),
  totalSalesIQD: todayTotal,
  returnsCount: 1,
  cashRefundsIQD: 25_000,
  exchangeCashIQD: 0,
  expensesCount: 2,
  expensesIQD: 85_000,
  expectedCashIQD: 250_000 + Math.round(todayTotal * 0.75) - 110_000,
};

const bankSummary = {
  branchId: 1,
  periodStart: ymd(6),
  periodEnd: ymd(0),
  cashSalesIQD: 6_850_000,
  mixedSalesCashIQD: 420_000,
  totalCashSalesIQD: 7_270_000,
  cardSalesIQD: 1_940_000,
  cashRefundsIQD: 135_000,
  cashExpensesIQD: 610_000,
  netSystemCashIQD: 6_525_000,
  grossSalesIQD: 9_210_000,
  totalRefundsIQD: 135_000,
  netSalesIQD: 9_075_000,
  allTimeNetSystemCashIQD: 6_525_000,
  salesCount: 212,
  expensesCount: 9,
  returnsCount: 4,
  lastDepositDate: iso(7 * DAY),
  lastSaleId: 1840,
  lastReturnId: 40,
  lastExpenseId: 8,
};

const bankDeposits = Array.from({ length: 5 }, (_, i) => ({
  id: 20 - i,
  branchId: 1,
  branchName: 'الفرع الرئيسي',
  periodStart: ymd(7 * (i + 1) + 6),
  periodEnd: ymd(7 * (i + 1)),
  depositDate: iso(7 * (i + 1) * DAY),
  createdAt: iso(7 * (i + 1) * DAY),
  netSystemCashIQD: 6_400_000 + i * 150_000,
  expectedCashIQD: 6_400_000 + i * 150_000,
  amountHandedIQD: 6_400_000 + i * 150_000 - (i === 2 ? 25_000 : 0),
  differenceIQD: i === 2 ? -25_000 : 0,
  remainingInSafeIQD: i === 2 ? 25_000 : 0,
  entryType: 'deposit',
  salariesIQD: i === 0 ? 2_400_000 : 0,
  grossSalesIQD: 8_900_000,
  netSalesIQD: 8_750_000,
  cashSalesIQD: 6_700_000,
  cardSalesIQD: 1_850_000,
  cashRefundsIQD: 120_000,
  cashExpensesIQD: 480_000,
  bankName: 'مصرف الرافدين',
  collectorName: 'محمد عبد الله',
  collectorPhone: '07712345678',
  receiptRef: `DEP-${2400 + i}`,
  notes: null,
  createdBy: 1,
  createdByName: 'admin',
}));

const advancedReports = {
  dailySales,
  bestSellingItems: products.slice(0, 8).map((p, i) => ({ name: `${p.name} - ${p.color}`, quantity: 60 - i * 6, amountIQD: (60 - i * 6) * p.salePriceIQD })),
  salesBySize: SIZES.map((s, i) => ({ name: s, quantity: [120, 210, 180, 75][i], amountIQD: [120, 210, 180, 75][i] * 32_000 })),
  salesByColor: COLORS.map((c, i) => ({ name: c, quantity: [190, 140, 120, 80, 55][i], amountIQD: [190, 140, 120, 80, 55][i] * 31_000 })),
  topCustomers: customers.slice(0, 5).map((c) => ({ name: c.name, quantity: c.totalVisits, amountIQD: c.totalSpentIQD })),
  profitAnalysis: { revenueIQD: 34_850_000, costIQD: 20_910_000, expensesIQD: 4_435_000, netProfitIQD: 9_505_000, profitMarginPercent: 27.3 },
  inventoryValue: 41_200_000,
  totalInventoryValueIncludingSoldIQD: 62_100_000,
  totalItemsInStock: products.reduce((s, p) => s + p.stockOnHand, 0),
  totalItemsSold: 885,
  returnsSummary: { totalIQD: 410_000, count: 11 },
  inventoryBySupplier: suppliers.map((s, i) => ({ supplierName: s.name, totalQuantity: 400 - i * 90, totalValueUSD: 9800 - i * 2100, soldQuantity: 300 - i * 70, totalSoldValueUSD: 7200 - i * 1500 })),
  lowStock: products.filter((p) => p.stockOnHand <= 3).slice(0, 10).map((p) => ({ sku: p.sku, productName: p.name, color: p.color, size: p.size, quantity: p.stockOnHand })),
  expensesVsSales: dailySales.map((d, i) => ({ date: d.date, salesIQD: d.totalIQD, expensesIQD: i % 5 === 0 ? 250_000 : 60_000 })),
  activityLogs: activityLogs.slice(0, 10),
};

const onlineAnalytics = {
  summary: {
    totalOrders: 186, confirmedOrders: 151, pendingOrders: 12, rejectedOrders: 23, confirmationRate: 81.2, rejectionRate: 12.4,
    totalRevenueIQD: 7_340_000, pendingRevenueIQD: 560_000, rejectedLostRevenueIQD: 910_000, totalDiscountIQD: 120_000,
    avgOrderValueIQD: 48_600, totalItemsSold: 244, uniqueCustomersCount: 133,
  },
  bySource: ['instagram', 'whatsapp', 'tiktok', 'phone'].map((source, i) => ({
    source, totalOrders: [92, 51, 30, 13][i], confirmedOrders: [76, 44, 22, 9][i], pendingOrders: [6, 3, 2, 1][i], rejectedOrders: [10, 4, 6, 3][i],
    revenueIQD: [3_700_000, 2_100_000, 1_100_000, 440_000][i], avgTicketIQD: [48_000, 47_000, 50_000, 49_000][i], percentageOfRevenue: [50, 29, 15, 6][i], confirmationRate: [82, 86, 73, 69][i],
  })),
  byStatus: [
    { status: 'confirmed', count: 151, totalIQD: 7_340_000, percentage: 81.2 },
    { status: 'pending', count: 12, totalIQD: 560_000, percentage: 6.4 },
    { status: 'rejected', count: 23, totalIQD: 910_000, percentage: 12.4 },
  ],
  dailyTrend: dailySales.slice(-14).map((d) => ({ date: d.date, totalOrders: Math.round(d.orders / 3), confirmedOrders: Math.round(d.orders / 4), pendingOrders: 1, rejectedOrders: 1, revenueIQD: Math.round(d.totalIQD / 4), itemsSold: Math.round(d.orders / 2) })),
  topProducts: products.slice(0, 6).map((p, i) => ({ variantId: p.id, productName: p.name, sku: p.sku, color: p.color, size: p.size, quantitySold: 30 - i * 4, totalRevenueIQD: (30 - i * 4) * p.salePriceIQD, ordersCount: 25 - i * 3 })),
  topCustomers: customers.slice(0, 5).map((c, i) => ({ customerName: c.name, customerPhone: c.phone, ordersCount: 9 - i, totalSpentIQD: (9 - i) * 52_000, lastOrderDate: iso(i * DAY), favoriteSource: 'instagram' })),
  rejectionReasons: [
    { reason: 'الزبون لم يرد على الاتصال', count: 11, lostValueIQD: 430_000 },
    { reason: 'المقاس غير متوفر', count: 7, lostValueIQD: 290_000 },
    { reason: 'إلغاء من الزبون', count: 5, lostValueIQD: 190_000 },
  ],
  hourlyTrend: Array.from({ length: 14 }, (_, i) => ({ hour: 10 + i, orders: [3, 5, 6, 8, 7, 9, 12, 15, 18, 22, 19, 14, 8, 4][i], revenueIQD: [3, 5, 6, 8, 7, 9, 12, 15, 18, 22, 19, 14, 8, 4][i] * 48_000 })),
};

const settingsStore: Record<string, string> = {
  legal_accepted_v1: 'true',
  storeName: 'متجر الأناقة',
  receipt_store_name: 'متجر الأناقة',
  storeAddress: 'بغداد - الكرادة داخل',
  storePhone: '07700000001',
};

const ok = <T,>(value: T) => () => Promise.resolve(value);

// Date-aware demo figures, so period comparisons on the dashboard differ like real data would.
type DemoRange = { startDate: string; endDate: string };
const localYmd = (offsetDays = 0) => {
  const d = new Date(now - offsetDays * DAY);
  d.setHours(12, 0, 0, 0);
  return d.toISOString().slice(0, 10);
};
const HOURLY = [4, 6, 9, 11, 8, 10, 14, 18, 22, 25, 20, 12, 5]; // 10:00 to 22:00
const dayFactor = (ymdStr: string) => {
  let h = 7;
  for (const c of ymdStr) h = (h * 31 + c.charCodeAt(0)) % 9973;
  return 0.7 + (h % 60) / 100;
};
const eachDay = (r: DemoRange) => {
  const out: string[] = [];
  const end = Date.parse(r.endDate);
  for (let t = Date.parse(r.startDate); t <= end && out.length < 400; t += DAY) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
};
const demoHours = (r: DemoRange) => {
  const today = localYmd(0);
  const nowHour = new Date(now).getHours();
  const days = eachDay(r);
  return HOURLY.map((n, i) => {
    const hour = 10 + i;
    let count = 0;
    for (const d of days) {
      if (d > today || (d === today && hour > nowHour)) continue;
      count += n * dayFactor(d + hour) * 0.9;
    }
    const saleCount = Math.round(count / 3);
    return { hour, saleCount, totalSalesIQD: saleCount * 138_000 };
  });
};
const demoTotals = (r: DemoRange) => {
  const hours = demoHours(r);
  const count = hours.reduce((a, h) => a + h.saleCount, 0);
  const total = Math.round(hours.reduce((a, h) => a + h.totalSalesIQD, 0) * 0.97);
  const days = eachDay(r).filter((d) => d <= localYmd(0)).length || 1;
  return {
    todaySales: { count, totalItemsSold: Math.round(count * 1.6), totalIQD: total, profitIQD: Math.round(total * 0.38), avgTicket: count ? Math.round(total / count) : 0 },
    todayExpenses: Math.round(85_000 * days * dayFactor(r.startDate)),
  };
};


const handlers: Record<string, Record<string, Fn>> = {
  auth: {
    login: (username) => Promise.resolve({ token: 'demo-token', userId: 1, username: String(username || 'admin'), role: 'admin', branchId: 1, requiresPasswordChange: false }),
    logout: ok(true),
    getCurrentUser: ok({ userId: 1, username: 'admin', name: 'مدير المتجر', role: 'admin', branchId: 1 }),
    getPosLockStatus: ok({ locked: false, lockedBy: null }),
    lockPos: ok({ locked: true, lockedBy: 1 }),
    unlockPos: ok({ locked: false, lockedBy: null }),
    getActivityLogs: ok(activityLogs),
    changePassword: ok({ success: true }),
  },
  products: {
    list: (_t, params) => {
      const p = (params || {}) as { search?: string; limit?: number; cursor?: number };
      const q = (p.search || '').trim();
      const filtered = q ? products.filter((x) => x.name.includes(q) || x.sku.includes(q) || (x.barcode || '').includes(q)) : products;
      const start = p.cursor || 0;
      const limit = p.limit || filtered.length;
      const page = filtered.slice(start, start + limit);
      const next = start + limit < filtered.length ? start + limit : null;
      return Promise.resolve({ products: page, items: page, nextCursor: next, hasMore: next !== null, total: filtered.length });
    },
    getSeasons: ok(['صيفي', 'شتوي', 'كل المواسم']),
  },
  sales: {
    listByDateRange: ok({ sales }),
    getDetail: (_t, id) => Promise.resolve(sales.find((s) => s.id === Number(id)) || sales[0]),
    create: (_t, data) => Promise.resolve({ ...(data as object), id: 1841, items: [] }),
  },
  exchangeRates: { getCurrent: ok({ currentRate: { id: 1, rate: 1480, effectiveDate: ymd(3), note: null } }) },
  suppliers: { list: ok(suppliers) },
  purchaseOrders: {
    list: ok(suppliers.map((s, i) => ({
      id: 12 - i, supplierId: s.id, branchId: 1, status: ['ordered', 'received', 'draft'][i], reference: `PO-${2025 + i}`, orderedAt: iso((i + 1) * 5 * DAY),
      receivedAt: i === 1 ? iso(i * DAY) : null, subtotalUSD: 2400 - i * 600, shippingUSD: 120, taxesUSD: 0, notes: null, supplierName: s.name, branchName: 'الفرع الرئيسي',
      items: products.slice(i * 3, i * 3 + 3).map((p, k) => ({ id: k + 1, purchaseOrderId: 12 - i, variantId: p.id, quantity: 20 + k * 5, costUSD: p.purchaseCostUSD, costIQD: Math.round(p.purchaseCostUSD * 1480) })),
    }))),
  },
  customers: {
    list: ok(customers),
    history: (_t, id) => Promise.resolve(sales.filter((_, i) => i % 7 === Number(id) % 7).slice(0, 4).map((s) => ({ saleId: s.id, saleDate: s.saleDate, totalIQD: s.totalIQD, paymentMethod: s.paymentMethod, items: s.items }))),
  },
  returns: {
    list: ok(returns),
    get: (_t, id) => Promise.resolve(returns.find((r) => r.id === Number(id)) || returns[0]),
    saleInfo: (_t, id) => Promise.resolve(sales.find((s) => s.id === Number(id)) || sales[0]),
  },
  employees: {
    list: ok(employees),
    salesReport: ok(employees.map((e, i) => ({ employeeId: e.id, employeeName: e.name, salesCount: 80 - i * 15, totalRevenueIQD: (80 - i * 15) * 52_000, itemsSold: 120 - i * 20, avgSaleIQD: 52_000 }))),
    detailedSalesReport: ok([]),
  },
  expenses: {
    list: ok(expenses),
    summary: ok({ totalIQD: expenses.reduce((s, e) => s + Number(e.amountIQD), 0), categories: expenses.map((e) => ({ category: e.category, amountIQD: e.amountIQD })) }),
  },
  reports: {
    advanced: ok(advancedReports),
    peakHours: (_t: unknown, range: unknown) => Promise.resolve(demoHours(range as DemoRange)),
    peakDays: ok(['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'].map((dayName, i) => ({ dayOfWeek: (i + 6) % 7, dayName, saleCount: [40, 32, 28, 30, 35, 52, 61][i], totalSalesIQD: [40, 32, 28, 30, 35, 52, 61][i] * 50_000 }))),
    leastProfitableItems: ok(products.slice(10, 16).map((p, i) => ({ productName: p.name, sku: p.sku, color: p.color, size: p.size, totalSold: 4 + i, revenueIQD: (4 + i) * p.salePriceIQD, costIQD: (4 + i) * p.salePriceIQD * 0.9, profitIQD: (4 + i) * p.salePriceIQD * 0.1, marginPercent: 10 - i }))),
    leastProfitableSuppliers: ok(suppliers.map((s, i) => ({ supplierName: s.name, totalSold: 100 - i * 20, revenueIQD: 4_000_000, costIQD: 3_000_000, profitIQD: 1_000_000, marginPercent: 25 - i * 4 }))),
    inventoryAging: ok(products.slice(20, 30).map((p, i) => ({ productName: p.name, sku: p.sku, color: p.color, size: p.size, currentStock: p.stockOnHand, costUSD: p.avgCostUSD, totalValueUSD: p.avgCostUSD * p.stockOnHand, daysInStock: 40 + i * 12, lastSoldAt: i % 3 ? iso(i * 9 * DAY) : null }))),
    expensesByCategory: ok(expenses.map((e) => ({ category: e.category, totalIQD: e.amountIQD, count: 1 }))),
    salesBySeason: ok([
      { season: 'شتوي', quantity: 420, revenueIQD: 16_800_000, profitIQD: 6_300_000, itemCount: 18 },
      { season: 'صيفي', quantity: 310, revenueIQD: 11_200_000, profitIQD: 4_100_000, itemCount: 22 },
      { season: 'كل المواسم', quantity: 155, revenueIQD: 6_850_000, profitIQD: 2_450_000, itemCount: 9 },
    ]),
    onlineOrders: ok(onlineAnalytics),
  },
  onlineOrders: { list: ok(onlineOrders) },
  printing: {
    getPrinters: ok([{ name: 'XP-80C Receipt', description: 'Thermal 80mm', status: 0, isDefault: true }, { name: 'Zebra GK420t', description: 'Labels', status: 0, isDefault: false }]),
    print: ok(true),
    kickDrawer: ok(true),
  },
  shifts: { getCurrentSummary: ok(shiftSummary), list: ok([]) },
  bankDeposits: {
    getSummary: ok(bankSummary),
    list: ok(bankDeposits),
    getById: (_t, id) => Promise.resolve(bankDeposits.find((d) => d.id === Number(id)) || null),
  },
  backup: {
    list: ok(Array.from({ length: 5 }, (_, i) => ({ filename: `backup-${ymd(i)}.db`, filepath: `C:/Backups/backup-${ymd(i)}.db`, size: 8_400_000 - i * 120_000, createdAt: iso(i * DAY) }))),
    getDir: ok('C:\\Users\\Store\\Documents\\Wasl\\Backups'),
    create: ok({ filename: `backup-${ymd(0)}.db`, filepath: '', size: 8_400_000, createdAt: iso() }),
  },
  users: { list: ok(users) },
  branches: { list: ok(branches) },
  dashboard: {
    getKPIs: (_t: unknown, _b: unknown, range: unknown) => Promise.resolve({
      ...demoTotals((range as DemoRange | undefined) ?? { startDate: localYmd(0), endDate: localYmd(0) }),
      lowStockCount: advancedReports.lowStock.length,
      recentSales: sales.slice(0, 8),
      lowStockItems: advancedReports.lowStock,
      topSellingItems: products.slice(0, 5).map((p, i) => ({ productName: p.name, color: p.color, size: p.size, sku: p.sku, totalQty: 9 - i, revenueIQD: (9 - i) * p.salePriceIQD })),
      monthSales: { totalIQD: 34_850_000, count: 702 },
      dailySales,
    }),
  },
  licensing: {
    validate: ok({ valid: true }),
    getMachineId: ok('DEMO-MACHINE-0001'),
    activate: ok({ success: true }),
  },
  email: {
    getSettings: ok({ smtpHost: 'smtp.gmail.com', smtpPort: 587, smtpUser: '', smtpPassword: '', emailRecipient: '', emailEnabled: false, sendTime: '23:00' }),
  },
  telegram: {
    getSettings: ok({ botToken: '', chatId: '', enabled: false, notifyOnSale: false, notifyOnClose: true }),
    isUnlocked: ok(true),
  },
  companion: {
    getInfo: ok({ url: 'https://192.168.1.20:5443', qrDataUrl: '', ip: '192.168.1.20', port: 5443, active: true }),
  },
};

function namespace(name: string): Record<string, Fn> {
  const known = handlers[name] || {};
  return new Proxy(known, {
    get(target, prop: string) {
      if (prop in target) return target[prop];
      // Unknown read calls: list-ish names get an empty array, everything else succeeds.
      if (/^(list|get[A-Z].*s)$/.test(prop)) return ok([]);
      return ok(true);
    },
  });
}

export function installDemoApi(): void {
  const evaApi = new Proxy({} as Record<string, unknown>, {
    get: (_t, prop: string) => namespace(prop),
  });

  const electronAPI = {
    platform: 'win32',
    getSetting: (key: unknown) => Promise.resolve(settingsStore[String(key)] ?? null),
    setSetting: (key: unknown, value: unknown) => {
      settingsStore[String(key)] = String(value);
      return Promise.resolve(true);
    },
    getAllSettings: () => Promise.resolve(Object.entries(settingsStore).map(([key, value]) => ({ key, value }))),
    getLegalDocument: ok('—'),
    getAppVersion: ok('7.0.0'),
    checkForUpdates: ok(null),
    onUpdateStatus: () => () => undefined,
    onDownloadProgress: () => () => undefined,
    quitAndInstall: ok(undefined),
    relaunch: () => { window.location.reload(); return Promise.resolve(); },
    resetFocus: ok(undefined),
    openExternal: (url: unknown) => { window.open(String(url), '_blank', 'noopener'); return Promise.resolve(true); },
    companion: {
      getInfo: handlers.companion.getInfo,
      lookup: ok(null),
      onBarcodeScanned: () => () => undefined,
    },
  };

  Object.assign(window, { evaApi, electronAPI });
}
