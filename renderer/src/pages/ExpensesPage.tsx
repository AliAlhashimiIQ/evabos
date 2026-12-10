import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import {
  X,
  Plus,
  FileDown,
  Trash2,
  TrendingDown,
  Receipt,
  PieChart,
  Search,
  Calendar,
  Layers,
  Inbox,
  ArrowDownRight,
  Filter,
  ChevronDown,
  Check,
} from 'lucide-react';
import './Pages.css';
import './ExpensesPage.css';
import { confirmDialog } from '../utils/confirmDialog';
import { SkeletonTable } from '../components/Skeleton';

type Expense = import('../types/electron').Expense;
type ExpenseInput = import('../types/electron').ExpenseInput;
type ExpenseSummary = import('../types/electron').ExpenseSummary;
type DateRange = import('../types/electron').DateRange;

const toLocalDateString = (d: Date) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const defaultForm: ExpenseInput = {
  branchId: 1,
  expenseDate: toLocalDateString(new Date()),
  amountIQD: 0,
  category: '',
  note: '',
};

const ExpensesPage = (): JSX.Element => {
  const { token, user } = useAuth();
  const { t } = useLanguage();
  const isRTL = document.documentElement.dir === 'rtl';

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [form, setForm] = useState<ExpenseInput>({
    ...defaultForm,
    branchId: user?.branchId || 1,
  });

  const currencySymbol = useMemo(() => {
    return isRTL ? 'د.ع' : 'IQD';
  }, [isRTL]);

  // Core recurring monthly baseline categories
  const coreMonthlyCategories = useMemo(() => {
    return isRTL
      ? [
          'رواتب موظفين',
          'إيجار المحل',
          'فواتير وخدمات',
          'تسويق وإعلانات',
          'صيانة ومستلزمات',
          'مصاريف المحل',
        ]
      : [
          'Salaries',
          'Rent',
          'Utilities',
          'Marketing',
          'Maintenance',
          'Store Expenses',
        ];
  }, [isRTL]);

  // Dynamically calculate the most frequently added and recurring categories from actual expenses
  const frequentCategories = useMemo(() => {
    const frequencyMap: Record<string, number> = {};
    for (const exp of expenses) {
      const cat = (exp.category || '').trim();
      if (cat) {
        frequencyMap[cat] = (frequencyMap[cat] || 0) + 1;
      }
    }

    // Sort by highest frequency of occurrence in the store
    const sortedByUsage = Object.entries(frequencyMap)
      .sort((a, b) => b[1] - a[1])
      .map(([cat]) => cat);

    // Combine top actual used categories with core monthly defaults
    const combined = Array.from(new Set([...sortedByUsage, ...coreMonthlyCategories]))
      .filter((cat) => cat.trim().length > 0)
      .slice(0, 8);

    return combined;
  }, [expenses, coreMonthlyCategories]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [activeQuickFilter, setActiveQuickFilter] = useState<string>('thisWeek');

  const [range, setRange] = useState<DateRange>(() => {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - 6);
    return {
      startDate: toLocalDateString(start),
      endDate: toLocalDateString(end),
    };
  });

  const [summary, setSummary] = useState<ExpenseSummary>({ totalIQD: 0, categories: [] });

  // Extract unique categories across all loaded expenses and presets
  const categories = useMemo(() => {
    const expenseCategories = new Set(expenses.map((exp) => exp.category?.trim()).filter(Boolean));
    const allCategories = new Set([...frequentCategories, ...coreMonthlyCategories, ...Array.from(expenseCategories)]);
    return Array.from(allCategories).sort();
  }, [expenses, frequentCategories, coreMonthlyCategories]);

  const loadExpenses = async () => {
    if (!window.evaApi || !token) return;
    try {
      setLoading(true);
      setError(null);
      const [listResponse, summaryResponse] = await Promise.all([
        window.evaApi.expenses.list(token),
        window.evaApi.expenses.summary(token, range),
      ]);
      setExpenses(listResponse);
      setSummary(summaryResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('failedToLoadExpenses') || 'Failed to load expenses');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      loadExpenses();
    }
  }, [range, token]);

  // Close modal on Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showAddModal) {
        setShowAddModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showAddModal]);

  const [isCategoryOpen, setIsCategoryOpen] = useState(false);
  const categoryBoxRef = useRef<HTMLDivElement>(null);

  // Close category combobox dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (categoryBoxRef.current && !categoryBoxRef.current.contains(e.target as Node)) {
        setIsCategoryOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Filtered category suggestions based on current input text
  const categorySuggestions = useMemo(() => {
    const query = (form.category || '').toLowerCase().trim();
    if (!query) return categories;
    return categories.filter((c) => c.toLowerCase().includes(query));
  }, [categories, form.category]);

  const isExactCategoryMatch = useMemo(() => {
    const query = (form.category || '').trim().toLowerCase();
    return categories.some((c) => c.toLowerCase() === query);
  }, [categories, form.category]);

const getExpenseDateStr = (dateVal?: string): string => {
  if (!dateVal) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
    return dateVal;
  }
  try {
    const d = new Date(dateVal);
    if (!isNaN(d.getTime())) {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }
  } catch {}
  return dateVal.slice(0, 10);
};

const formatDisplayDate = (dateVal: string): string => {
  if (!dateVal) return '—';
  const clean = getExpenseDateStr(dateVal);
  return clean ? clean.replace(/-/g, '/') : dateVal.slice(0, 10).replace(/-/g, '/');
};

  // Filtered expenses based on date range, category, and live text search
  const filteredExpenses = useMemo(() => {
    return expenses.filter((expense) => {
      // 1. Date range filter
      if (activeQuickFilter !== 'allTime') {
        const expDate = getExpenseDateStr(expense.expenseDate);
        if (range.startDate && expDate < range.startDate) {
          return false;
        }
        if (range.endDate && expDate > range.endDate) {
          return false;
        }
      }

      // 2. Category filter
      if (filterCategory !== 'all' && expense.category !== filterCategory) {
        return false;
      }

      // 3. Text search
      if (!searchQuery.trim()) return true;
      const query = searchQuery.toLowerCase().trim();
      const cat = (expense.category || '').toLowerCase();
      const note = (expense.note || '').toLowerCase();
      const amount = expense.amountIQD.toString();
      return cat.includes(query) || note.includes(query) || amount.includes(query);
    });
  }, [expenses, range.startDate, range.endDate, activeQuickFilter, filterCategory, searchQuery]);

  // Recalculate totals dynamically for filtered set
  const filteredTotalIQD = useMemo(() => {
    return filteredExpenses.reduce((sum, exp) => sum + exp.amountIQD, 0);
  }, [filteredExpenses]);

  // Average per operation
  const averagePerOp = useMemo(() => {
    if (filteredExpenses.length === 0) return 0;
    return Math.round(filteredTotalIQD / filteredExpenses.length);
  }, [filteredExpenses, filteredTotalIQD]);

  // Top spending category
  const topCategory = useMemo(() => {
    if (filteredExpenses.length === 0) return null;
    const catMap: Record<string, number> = {};
    for (const exp of filteredExpenses) {
      const cat = exp.category || (isRTL ? 'أخرى' : 'Other');
      catMap[cat] = (catMap[cat] || 0) + exp.amountIQD;
    }
    const sorted = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
    if (sorted.length === 0) return null;
    return { category: sorted[0][0], amountIQD: sorted[0][1] };
  }, [filteredExpenses, isRTL]);

  // Percentage of top category from total spending
  const topCategoryPercent = useMemo(() => {
    if (!topCategory || filteredTotalIQD === 0) return 0;
    return Math.min(100, Math.round((topCategory.amountIQD / filteredTotalIQD) * 100));
  }, [topCategory, filteredTotalIQD]);

  const handleQuickFilter = (filterType: 'today' | 'yesterday' | 'thisWeek' | 'thisMonth' | 'lastMonth' | 'allTime') => {
    const now = new Date();
    let start = new Date();
    let end = new Date();

    switch (filterType) {
      case 'today':
        start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        break;
      case 'yesterday':
        start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
        end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
        break;
      case 'thisWeek':
        start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
        end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        break;
      case 'thisMonth':
        start = new Date(now.getFullYear(), now.getMonth(), 1);
        end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        break;
      case 'lastMonth': {
        const firstOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const lastDayOfPrevMonth = new Date(firstOfThisMonth.getFullYear(), firstOfThisMonth.getMonth(), 0);
        const firstDayOfPrevMonth = new Date(lastDayOfPrevMonth.getFullYear(), lastDayOfPrevMonth.getMonth(), 1);
        start = firstDayOfPrevMonth;
        end = lastDayOfPrevMonth;
        break;
      }
      case 'allTime':
        start = new Date(2020, 0, 1);
        end = new Date(2035, 11, 31);
        break;
    }

    setActiveQuickFilter(filterType);
    setRange({
      startDate: toLocalDateString(start),
      endDate: toLocalDateString(end),
    });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!window.evaApi || !token) return;
    try {
      setSubmitting(true);
      await window.evaApi.expenses.create(token, {
        ...form,
        branchId: user?.branchId || form.branchId || 1,
        expenseDate: new Date(form.expenseDate ?? new Date().toISOString()).toISOString(),
      });
      setForm({
        ...defaultForm,
        branchId: user?.branchId || 1,
        expenseDate: toLocalDateString(new Date()),
      });
      setShowAddModal(false);
      await loadExpenses();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('failedToSaveExpense') || 'Failed to save expense');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (expenseId: number) => {
    if (!window.evaApi || !token) return;
    const ok = await confirmDialog({
      message: isRTL ? 'هل أنت متأكد من حذف هذا السند المصروفي نهائياً؟' : 'Are you sure you want to delete this expense voucher?',
      variant: 'danger',
      confirmText: isRTL ? 'حذف السند' : 'Delete',
    });
    if (!ok) return;
    try {
      await window.evaApi.expenses.delete(token, expenseId);
      await loadExpenses();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('failedToDeleteExpense') || 'Failed to delete expense');
    }
  };

  const exportToCSV = () => {
    const headers = isRTL
      ? ['التاريخ', 'الفئة', 'المبلغ (د.ع)', 'الملاحظات']
      : ['Date', 'Category', 'Amount (IQD)', 'Notes'];
    const rows = filteredExpenses.map((expense) => [
      new Date(expense.expenseDate).toLocaleDateString(),
      expense.category,
      expense.amountIQD.toString(),
      expense.note ?? '',
    ]);
    const csvContent = '\uFEFF' + [headers, ...rows].map((row) => row.map((cell) => `"${cell}"`).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sanad_expenses_${range.startDate}_${range.endDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="Page Page--transparent ExpensesPage">
      {/* 1. Header with Title & Action Center */}
      <div className="ExpensesPage-header">
        <div className="ExpensesPage-titleBlock">
          <div className="ExpensesPage-titleRow">
            <h1>{isRTL ? 'سجل المصروفات والنفقات' : 'Expenses & Operational Outflows'}</h1>
            <span className="ExpensesPage-countBadge">
              <Receipt size={13} />
              {filteredExpenses.length} {isRTL ? 'سند' : 'vouchers'}
            </span>
          </div>
          <p>
            {isRTL
              ? 'تتبع النفقات التشغيلية والرواتب لضبط الأرباح الصافية ومطابقة الخزينة بدقة.'
              : 'Track operational outflows and overhead costs to measure true net profitability.'}
          </p>
        </div>

        <div className="ExpensesPage-headerActions">
          <button className="ExpensesPage-exportBtn" onClick={exportToCSV} title={isRTL ? 'تصدير إلى Excel' : 'Export to CSV'}>
            <FileDown size={16} />
            <span>{isRTL ? 'تصدير Excel' : 'Export Excel'}</span>
          </button>
          <button className="ExpensesPage-addBtn" onClick={() => setShowAddModal(true)}>
            <Plus size={18} />
            <span>{isRTL ? 'تسجيل سند صرف' : 'New Expense'}</span>
          </button>
        </div>
      </div>

      {error && <div className="ExpensesPage-alert">{error}</div>}

      {/* 2. Bento Financial Overview Cards */}
      <section className="ExpensesPage-bentoGrid">
        {/* Card 1: Total Spent */}
        <div className="ExpensesPage-bentoCard">
          <div className="ExpensesPage-bentoTop">
            <div className="ExpensesPage-bentoLabel">
              <div className="ExpensesPage-bentoIcon ExpensesPage-bentoIcon--spent">
                <TrendingDown size={18} />
              </div>
              <span className="ExpensesPage-bentoTitle">
                {isRTL ? 'إجمالي المنصرفات' : 'Total Expenses'}
              </span>
            </div>
            <span className="ExpensesPage-bentoBadge">
              {activeQuickFilter === 'today'
                ? isRTL ? 'اليوم' : 'Today'
                : activeQuickFilter === 'yesterday'
                ? isRTL ? 'أمس' : 'Yesterday'
                : activeQuickFilter === 'thisWeek'
                ? isRTL ? 'آخر 7 أيام' : 'Last 7 Days'
                : activeQuickFilter === 'thisMonth'
                ? isRTL ? 'هذا الشهر' : 'This Month'
                : activeQuickFilter === 'lastMonth'
                ? isRTL ? 'الشهر الماضي' : 'Last Month'
                : isRTL ? 'كل الفترات' : 'All Time'}
            </span>
          </div>

          <div className="ExpensesPage-bentoValue">
            <span className="ExpensesPage-bentoMainNumber ExpensesPage-bentoMainNumber--outflow">
              {filteredTotalIQD.toLocaleString('en-IQ')} {currencySymbol}
            </span>
          </div>

          <div className="ExpensesPage-bentoFooter">
            <span>{isRTL ? 'نطاق الفترة:' : 'Period:'}</span>
            <strong>{range.startDate} — {range.endDate}</strong>
          </div>
        </div>

        {/* Card 2: Operations Count & Average */}
        <div className="ExpensesPage-bentoCard">
          <div className="ExpensesPage-bentoTop">
            <div className="ExpensesPage-bentoLabel">
              <div className="ExpensesPage-bentoIcon ExpensesPage-bentoIcon--count">
                <Receipt size={18} />
              </div>
              <span className="ExpensesPage-bentoTitle">
                {isRTL ? 'حركة العمليات' : 'Vouchers Activity'}
              </span>
            </div>
            <span className="ExpensesPage-bentoBadge">
              {filteredExpenses.length} {isRTL ? 'حركة' : 'ops'}
            </span>
          </div>

          <div className="ExpensesPage-bentoValue">
            <span className="ExpensesPage-bentoMainNumber">
              {filteredExpenses.length} <small style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-secondary)' }}>{isRTL ? 'سند صرف' : 'vouchers'}</small>
            </span>
          </div>

          <div className="ExpensesPage-bentoFooter">
            <span>{isRTL ? 'معدل السند:' : 'Average per voucher:'}</span>
            <strong>{averagePerOp.toLocaleString('en-IQ')} {currencySymbol}</strong>
          </div>
        </div>

        {/* Card 3: Top Expense Category with Progress */}
        <div className="ExpensesPage-bentoCard">
          <div className="ExpensesPage-bentoTop">
            <div className="ExpensesPage-bentoLabel">
              <div className="ExpensesPage-bentoIcon ExpensesPage-bentoIcon--top">
                <PieChart size={18} />
              </div>
              <span className="ExpensesPage-bentoTitle">
                {isRTL ? 'أعلى فئة نفقات' : 'Top Outflow Category'}
              </span>
            </div>
            {topCategory && (
              <span className="ExpensesPage-bentoBadge" style={{ color: 'var(--accent-primary)' }}>
                {topCategoryPercent}%
              </span>
            )}
          </div>

          {topCategory ? (
            <div className="ExpensesPage-topCategoryBar">
              <div className="ExpensesPage-topCategoryRow">
                <strong style={{ fontSize: '1.05rem', color: 'var(--text-primary)' }}>
                  {topCategory.category}
                </strong>
                <span style={{ fontWeight: 700, color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
                  {topCategory.amountIQD.toLocaleString('en-IQ')} {currencySymbol}
                </span>
              </div>
              <div className="ExpensesPage-topCategoryTrack">
                <div
                  className="ExpensesPage-topCategoryFill"
                  style={{ width: `${topCategoryPercent}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="ExpensesPage-bentoValue">
              <span className="ExpensesPage-bentoMainNumber" style={{ color: 'var(--text-secondary)' }}>—</span>
            </div>
          )}

          <div className="ExpensesPage-bentoFooter">
            {topCategory ? (
              <span>
                {isRTL ? 'تستحوذ على ' : 'Accounts for '}
                <strong>{topCategoryPercent}%</strong>
                {isRTL ? ' من إجمالي المصروفات' : ' of total expenses'}
              </span>
            ) : (
              <span>{isRTL ? 'لا توجد بيانات مسجلة في هذا النطاق' : 'No expenses recorded in range'}</span>
            )}
          </div>
        </div>
      </section>

      {/* 3. Unified Control & Filter Deck */}
      <section className="ExpensesPage-filterDeck">
        {/* Time Segmented Switcher */}
        <div className="ExpensesPage-segmentedSwitch">
          <button
            type="button"
            className={`ExpensesPage-segmentBtn ${activeQuickFilter === 'today' ? 'active' : ''}`}
            onClick={() => handleQuickFilter('today')}
          >
            {isRTL ? 'اليوم' : 'Today'}
          </button>
          <button
            type="button"
            className={`ExpensesPage-segmentBtn ${activeQuickFilter === 'yesterday' ? 'active' : ''}`}
            onClick={() => handleQuickFilter('yesterday')}
          >
            {isRTL ? 'أمس' : 'Yesterday'}
          </button>
          <button
            type="button"
            className={`ExpensesPage-segmentBtn ${activeQuickFilter === 'thisWeek' ? 'active' : ''}`}
            onClick={() => handleQuickFilter('thisWeek')}
          >
            {isRTL ? 'آخر 7 أيام' : 'Last 7 Days'}
          </button>
          <button
            type="button"
            className={`ExpensesPage-segmentBtn ${activeQuickFilter === 'thisMonth' ? 'active' : ''}`}
            onClick={() => handleQuickFilter('thisMonth')}
          >
            {isRTL ? 'هذا الشهر' : 'This Month'}
          </button>
          <button
            type="button"
            className={`ExpensesPage-segmentBtn ${activeQuickFilter === 'lastMonth' ? 'active' : ''}`}
            onClick={() => handleQuickFilter('lastMonth')}
          >
            {isRTL ? 'الشهر الماضي' : 'Last Month'}
          </button>
          <button
            type="button"
            className={`ExpensesPage-segmentBtn ${activeQuickFilter === 'allTime' ? 'active' : ''}`}
            onClick={() => handleQuickFilter('allTime')}
          >
            {isRTL ? 'كل الفترات' : 'All Time'}
          </button>
        </div>

        {/* Search, Category Dropdown, Date Range */}
        <div className="ExpensesPage-filterRow">
          {/* Live Search */}
          <div className="ExpensesPage-searchBox">
            <Search size={16} className="ExpensesPage-searchIcon" />
            <input
              type="text"
              className="ExpensesPage-searchInput"
              placeholder={isRTL ? 'بحث في البيان، الفئة، أو الملاحظات...' : 'Search by category, notes, or amount...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="ExpensesPage-searchClear"
                onClick={() => setSearchQuery('')}
                title={isRTL ? 'مسح البحث' : 'Clear search'}
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Category Filter */}
          <div className="ExpensesPage-categoryFilterWrap">
            <label className="ExpensesPage-fieldLabel">{isRTL ? 'تصنيف الفئة' : 'Category'}</label>
            <select
              className="ExpensesPage-select"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
            >
              <option value="all">{isRTL ? 'جميع الفئات' : 'All Categories'}</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Date Range Pair */}
          <div className="ExpensesPage-dateRangeWrap">
            <label className="ExpensesPage-fieldLabel">{isRTL ? 'نطاق التاريخ' : 'Date Interval'}</label>
            <div className="ExpensesPage-dateInputs">
              <input
                type="date"
                className="ExpensesPage-dateInput"
                value={range.startDate}
                onChange={(e) => {
                  setActiveQuickFilter('custom');
                  setRange((prev) => ({ ...prev, startDate: e.target.value }));
                }}
              />
              <span className="ExpensesPage-dateSep">—</span>
              <input
                type="date"
                className="ExpensesPage-dateInput"
                value={range.endDate}
                onChange={(e) => {
                  setActiveQuickFilter('custom');
                  setRange((prev) => ({ ...prev, endDate: e.target.value }));
                }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 4. Expenses Ledger Table */}
      <section className="ExpensesPage-tableCard">
        <header className="ExpensesPage-tableHeader">
          <div className="ExpensesPage-tableTitleGroup">
            <h3>
              <Layers size={18} color="var(--accent-primary, #0d9488)" />
              <span>{isRTL ? 'سجل سندات الصرف' : 'Expense Vouchers Ledger'}</span>
            </h3>
            <span className="ExpensesPage-countBadge">
              {filteredExpenses.length} {isRTL ? 'سند' : 'entries'}
            </span>
          </div>
          <div className="ExpensesPage-tableTotalPill">
            {isRTL ? 'المجموع: ' : 'Sum: '}
            {filteredTotalIQD.toLocaleString('en-IQ')} {currencySymbol}
          </div>
        </header>

        {loading ? (
          <SkeletonTable rows={5} cols={5} />
        ) : filteredExpenses.length === 0 ? (
          <div className="ExpensesPage-emptyState">
            <div className="ExpensesPage-emptyIconWrap">
              <Inbox size={28} />
            </div>
            <h4>{isRTL ? 'لا توجد مصروفات مسجلة' : 'No Expense Vouchers Found'}</h4>
            <p>
              {searchQuery || filterCategory !== 'all'
                ? isRTL
                  ? 'لم يتم العثور على أي نتائج مطابقة لمعايير البحث المحددة.'
                  : 'No entries match your search criteria. Try adjusting your filters.'
                : isRTL
                ? 'لم يتم تسجيل أي سند صرف في هذه الفترة. يمكنك إضافة سند جديد الآن.'
                : 'No expenses have been recorded for this period yet.'}
            </p>
            <button className="ExpensesPage-addBtn" onClick={() => setShowAddModal(true)}>
              <Plus size={16} />
              <span>{isRTL ? 'تسجيل أول مصروف' : 'Create First Voucher'}</span>
            </button>
          </div>
        ) : (
          <div className="ExpensesPage-tableWrap">
            <table className="ExpensesPage-table">
              <thead>
                <tr>
                  <th style={{ width: '16%' }}>{isRTL ? 'تاريخ السند' : 'Date'}</th>
                  <th style={{ width: '22%' }}>{isRTL ? 'الفئة والتصنيف' : 'Category'}</th>
                  <th style={{ width: '38%' }}>{isRTL ? 'البيان والملاحظات' : 'Notes / Description'}</th>
                  <th style={{ width: '16%' }}>{isRTL ? 'المبلغ الصافي' : 'Amount'}</th>
                  <th style={{ width: '8%', textAlign: 'center' }}>{isRTL ? 'إجراء' : 'Action'}</th>
                </tr>
              </thead>
              <tbody>
                {filteredExpenses.map((expense) => {
                  const formattedDate = formatDisplayDate(expense.expenseDate);

                  return (
                    <tr key={expense.id}>
                      <td>
                        <div className="ExpensesPage-dateCell">
                          <Calendar size={15} className="ExpensesPage-dateIcon" />
                          <span>{formattedDate}</span>
                        </div>
                      </td>
                      <td>
                        <span className="ExpensesPage-categoryBadge">
                          {expense.category || (isRTL ? 'عام' : 'General')}
                        </span>
                      </td>
                      <td className="ExpensesPage-noteCell" title={expense.note ?? ''}>
                        {expense.note && expense.note.trim() ? expense.note : '—'}
                      </td>
                      <td className="ExpensesPage-amountCell">
                        − {expense.amountIQD.toLocaleString('en-IQ')} {currencySymbol}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          className="ExpensesPage-deleteBtn"
                          onClick={() => handleDelete(expense.id)}
                          title={isRTL ? 'حذف السند' : 'Delete voucher'}
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 5. Sleek Modal Dialog - Add Expense Voucher */}
      {showAddModal && (
        <div className="ExpensesModal-overlay" onClick={() => setShowAddModal(false)}>
          <div className="ExpensesModal-container" onClick={(e) => e.stopPropagation()}>
            <div className="ExpensesModal-header">
              <div className="ExpensesModal-titleGroup">
                <div className="ExpensesModal-iconBadge">
                  <Receipt size={18} />
                </div>
                <div>
                  <h3>{isRTL ? 'تسجيل سند صرف جديد' : 'New Expense Voucher'}</h3>
                  <p>{isRTL ? 'توثيق حركة النفقات وخصمها من تقرير الأرباح' : 'Record an operational expense voucher'}</p>
                </div>
              </div>
              <button
                type="button"
                className="ExpensesModal-closeBtn"
                onClick={() => setShowAddModal(false)}
                title={isRTL ? 'إغلاق' : 'Close'}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="ExpensesModal-form">
              {/* Hero Amount Input with Thousands Separator */}
              <div className="ExpensesModal-amountBox">
                <span className="ExpensesModal-amountLabel">
                  {isRTL ? 'مبلغ السند المطلوب صرفه' : 'Voucher Amount'}
                </span>
                <div className="ExpensesModal-amountInputRow">
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9,]*"
                    className="ExpensesModal-amountField"
                    value={form.amountIQD === 0 ? '' : form.amountIQD.toLocaleString('en-US')}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/\D/g, '');
                      const val = raw === '' ? 0 : parseInt(raw, 10);
                      setForm((prev) => ({ ...prev, amountIQD: val }));
                    }}
                    placeholder="0"
                    required
                    autoFocus
                  />
                  <span className="ExpensesModal-currencyUnit">{currencySymbol}</span>
                </div>
              </div>

              {/* Frequently Used & Monthly Recurring Categories */}
              <div className="ExpensesModal-quickCategories">
                <span className="ExpensesPage-fieldLabel">
                  {isRTL ? 'الفئات الأكثر تكراراً وطلباً شهرياً' : 'Most Frequent & Monthly Categories'}
                </span>
                <div className="ExpensesModal-chipsWrap">
                  {frequentCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`ExpensesModal-chip ${form.category === cat ? 'active' : ''}`}
                      onClick={() => {
                        setForm((prev) => ({ ...prev, category: cat }));
                        setIsCategoryOpen(false);
                      }}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Category Combobox & Date */}
              <div className="ExpensesModal-gridRow">
                <div className="ExpensesModal-field" ref={categoryBoxRef}>
                  <label className="ExpensesPage-fieldLabel">{isRTL ? 'الفئة والتصنيف' : 'Category'}</label>
                  <div className="ExpensesModal-combobox">
                    <div className="ExpensesModal-comboboxInputWrap">
                      <input
                        type="text"
                        className="ExpensesModal-comboboxInput"
                        value={form.category}
                        onChange={(e) => {
                          setForm((prev) => ({ ...prev, category: e.target.value }));
                          setIsCategoryOpen(true);
                        }}
                        onFocus={() => setIsCategoryOpen(true)}
                        placeholder={isRTL ? 'اكتب اسم الفئة أو اختر من القائمة' : 'Type or select category'}
                        required
                      />
                      <button
                        type="button"
                        className="ExpensesModal-comboboxToggle"
                        onClick={() => setIsCategoryOpen((prev) => !prev)}
                        tabIndex={-1}
                      >
                        <ChevronDown
                          size={15}
                          style={{
                            transform: isCategoryOpen ? 'rotate(180deg)' : 'none',
                            transition: 'transform 0.15s ease',
                          }}
                        />
                      </button>
                    </div>

                    {isCategoryOpen && (
                      <div className="ExpensesModal-dropdownMenu">
                        {categorySuggestions.map((cat) => {
                          const isSelected = form.category.trim() === cat.trim();
                          return (
                            <button
                              key={cat}
                              type="button"
                              className={`ExpensesModal-dropdownItem ${isSelected ? 'selected' : ''}`}
                              onClick={() => {
                                setForm((prev) => ({ ...prev, category: cat }));
                                setIsCategoryOpen(false);
                              }}
                            >
                              <span>{cat}</span>
                              {isSelected && <Check size={14} />}
                            </button>
                          );
                        })}

                        {form.category.trim() && !isExactCategoryMatch && (
                          <button
                            type="button"
                            className="ExpensesModal-dropdownItem ExpensesModal-newItem"
                            onClick={() => setIsCategoryOpen(false)}
                          >
                            <span>
                              + {isRTL ? `اعتماد فئة جديدة: "${form.category.trim()}"` : `Use new category: "${form.category.trim()}"`}
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="ExpensesModal-field">
                  <label className="ExpensesPage-fieldLabel">{isRTL ? 'تاريخ الصرف' : 'Expense Date'}</label>
                  <input
                    type="date"
                    className="ExpensesModal-input"
                    value={form.expenseDate?.slice(0, 10) ?? ''}
                    onChange={(e) => setForm((prev) => ({ ...prev, expenseDate: e.target.value }))}
                    required
                  />
                </div>
              </div>

              {/* Note / Description */}
              <div className="ExpensesModal-field">
                <label className="ExpensesPage-fieldLabel">{isRTL ? 'البيان والملاحظات التفصيلية' : 'Notes / Description'}</label>
                <textarea
                  rows={2}
                  className="ExpensesModal-textarea"
                  value={form.note ?? ''}
                  onChange={(e) => setForm((prev) => ({ ...prev, note: e.target.value }))}
                  placeholder={isRTL ? 'اسم المستلم، سبب الصرف، أو رقم الفاتورة الورقية...' : 'Receiver name, invoice number, or details...'}
                />
              </div>

              {/* Actions */}
              <div className="ExpensesModal-actions">
                <button
                  type="button"
                  className="ExpensesModal-cancelBtn"
                  onClick={() => setShowAddModal(false)}
                >
                  {isRTL ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="ExpensesModal-submitBtn"
                  disabled={submitting || form.amountIQD <= 0 || !form.category.trim()}
                >
                  <Plus size={16} />
                  <span>{submitting ? (isRTL ? 'جاري الحفظ...' : 'Saving...') : isRTL ? 'حفظ واعتماد السند' : 'Confirm Voucher'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ExpensesPage;
