import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Landmark,
  Plus,
  History,
  Printer,
  Calendar,
  DollarSign,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  Search,
  CheckCircle,
  AlertCircle,
  FileText,
  Clock,
  User,
  Download,
  Info,
  Receipt,
  Layers,
  Inbox,
  X,
  Pencil,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type { BankDepositRecord, BankDepositInput, BankReconciliationSummary } from '../types/electron';
import { BankDepositReceiptModal } from '../components/BankDepositReceiptModal';
import { confirmDialog } from '../components/ConfirmDialog';
import { tafqeetIQD } from '../utils/tafqeet';
import './Pages.css';
import './BankDepositsPage.css';

type SummaryPeriodPreset = 'sinceLast' | 'today' | 'yesterday' | 'thisMonth' | 'allTime' | 'custom';

const formatDateTime = (dateStr?: string): string => {
  if (!dateStr) return '—';
  let normalized = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    const [y, m, d] = normalized.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('ar-IQ', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }
  if (normalized.includes(' ') && !normalized.includes('T')) {
    normalized = normalized.replace(' ', 'T') + (normalized.endsWith('Z') ? '' : 'Z');
  }
  const d = new Date(normalized);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleString('ar-IQ', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

const formatDateOnly = (d: Date): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const BankDepositsPage: React.FC = () => {
  const { token, user } = useAuth();
  const summaryBranchId = user?.branchId ?? undefined;
  const writeBranchId = user?.branchId || 1;

  // Tabs
  const [activeTab, setActiveTab] = useState<'create' | 'history'>('create');

  // Create Form State
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [summary, setSummary] = useState<BankReconciliationSummary | null>(null);
  const [periodPreset, setPeriodPreset] = useState<SummaryPeriodPreset>('sinceLast');
  const [customStart, setCustomStart] = useState(() => formatDateOnly(new Date()));
  const [customEnd, setCustomEnd] = useState(() => formatDateOnly(new Date()));

  const [amountHandedStr, setAmountHandedStr] = useState('');
  const [amountTouched, setAmountTouched] = useState(false);
  const [salariesStr, setSalariesStr] = useState('');
  const [bankName, setBankName] = useState('');
  const [collectorName, setCollectorName] = useState('');
  const [collectorPhone, setCollectorPhone] = useState('');
  const [receiptRef, setReceiptRef] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // History State
  const [historyList, setHistoryList] = useState<BankDepositRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyStartDate, setHistoryStartDate] = useState('');
  const [historyEndDate, setHistoryEndDate] = useState('');
  const [historySearch, setHistorySearch] = useState('');

  // Modals
  const [receiptModalDeposit, setReceiptModalDeposit] = useState<BankDepositRecord | null>(null);
  const [detailModalDeposit, setDetailModalDeposit] = useState<BankDepositRecord | null>(null);

  // Standalone Bank Salary Payout Modal
  const [showSalaryModal, setShowSalaryModal] = useState(false);
  const [salaryForm, setSalaryForm] = useState({
    amount: '',
    bankName: '',
    recipientLabel: 'رواتب الموظفين',
    date: formatDateOnly(new Date()),
    receiptRef: '',
    notes: '',
  });
  const [salarySaving, setSalarySaving] = useState(false);
  const [salaryError, setSalaryError] = useState<string | null>(null);

  // Edit Modal
  const [editDeposit, setEditDeposit] = useState<BankDepositRecord | null>(null);
  const [editForm, setEditForm] = useState({
    amount: '',
    salaries: '',
    bankName: '',
    collectorName: '',
    collectorPhone: '',
    receiptRef: '',
    notes: '',
  });
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const openEdit = (dep: BankDepositRecord) => {
    setEditDeposit(dep);
    setEditError(null);
    setEditForm({
      amount: String(dep.amountHandedIQD ?? ''),
      salaries: dep.salariesIQD ? String(dep.salariesIQD) : '',
      bankName: dep.bankName || '',
      collectorName: dep.collectorName || '',
      collectorPhone: dep.collectorPhone || '',
      receiptRef: dep.receiptRef || '',
      notes: dep.notes || '',
    });
  };

  const resolvePresetRange = useCallback(
    (preset: SummaryPeriodPreset): { start?: string; end?: string } => {
      const today = new Date();
      today.setHours(12, 0, 0, 0);
      switch (preset) {
        case 'sinceLast':
          return { start: undefined, end: undefined };
        case 'today': {
          const s = formatDateOnly(today);
          return { start: s, end: s };
        }
        case 'yesterday': {
          const y = new Date(today);
          y.setDate(y.getDate() - 1);
          const s = formatDateOnly(y);
          return { start: s, end: s };
        }
        case 'thisMonth': {
          const first = new Date(today.getFullYear(), today.getMonth(), 1, 12, 0, 0, 0);
          return { start: formatDateOnly(first), end: formatDateOnly(today) };
        }
        case 'allTime':
          return { start: '2020-01-01', end: formatDateOnly(today) };
        case 'custom':
          return {
            start: customStart || undefined,
            end: customEnd || undefined,
          };
      }
    },
    [customStart, customEnd],
  );

  // Load summary for reconciliation
  const fetchSummary = useCallback(async () => {
    if (!token || !window.evaApi?.bankDeposits) return;
    setLoadingSummary(true);
    setFormError(null);
    try {
      const { start, end } = resolvePresetRange(periodPreset);
      const data = await window.evaApi.bankDeposits.getSummary(
        token,
        summaryBranchId,
        start,
        end,
      );
      setSummary(data);
      if (!amountTouched) {
        const sal = Math.max(0, parseFloat(salariesStr) || 0);
        setAmountHandedStr(String(Math.max(0, (data.netSystemCashIQD || 0) - sal)));
      }
    } catch (err: any) {
      console.error('Failed to load reconciliation summary:', err);
      setFormError(err.message || 'فشل تحميل بيانات التطابق');
    } finally {
      setLoadingSummary(false);
    }
  }, [token, summaryBranchId, periodPreset, resolvePresetRange, amountTouched, salariesStr]);

  // Load history list
  const fetchHistory = useCallback(async () => {
    if (!token || !window.evaApi?.bankDeposits) return;
    setLoadingHistory(true);
    try {
      const list = await window.evaApi.bankDeposits.list(
        token,
        summaryBranchId,
        historyStartDate ? `${historyStartDate}T00:00:00.000Z` : undefined,
        historyEndDate ? `${historyEndDate}T23:59:59.999Z` : undefined,
      );
      setHistoryList(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error('Failed to load deposit history:', err);
    } finally {
      setLoadingHistory(false);
    }
  }, [token, summaryBranchId, historyStartDate, historyEndDate]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const handleSelectPeriodPreset = (next: SummaryPeriodPreset) => {
    setPeriodPreset(next);
    setAmountTouched(false);
  };

  // Amount numbers calculation
  const amountHanded = Math.max(0, parseFloat(amountHandedStr) || 0);
  const salariesDeducted = Math.max(0, parseFloat(salariesStr) || 0);
  const netSystemCash = summary?.netSystemCashIQD || 0;
  const expectedAfterSalaries = Math.max(0, netSystemCash - salariesDeducted);
  const remainingInSafe = netSystemCash - salariesDeducted - amountHanded;

  const netSalesDisplay = summary ? (summary.netSalesIQD ?? summary.totalCashSalesIQD ?? 0) : 0;
  const cardSalesDisplay = summary?.cardSalesIQD || 0;
  const totalRefundsDisplay = summary?.totalRefundsIQD ?? summary?.cashRefundsIQD ?? 0;
  const deductionsCardTotal = (summary?.cashExpensesIQD || 0) + cardSalesDisplay;

  // Handle Quick Fill
  const handleFillExactSystemAmount = () => {
    if (summary) {
      setAmountTouched(false);
      setAmountHandedStr(String(Math.max(0, (summary.netSystemCashIQD || 0) - salariesDeducted)));
    }
  };

  // Open standalone salary modal
  const openSalaryPayoutModal = () => {
    const lastBank = historyList.find((h) => h.bankName)?.bankName || bankName || '';
    setSalaryError(null);
    setSalaryForm({
      amount: '',
      bankName: lastBank,
      recipientLabel: 'رواتب الموظفين',
      date: formatDateOnly(new Date()),
      receiptRef: '',
      notes: '',
    });
    setShowSalaryModal(true);
  };

  const handleSaveSalaryPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !window.evaApi?.bankDeposits) return;
    const amt = parseFloat(salaryForm.amount) || 0;
    if (amt <= 0) return setSalaryError('يرجى إدخال مبلغ الرواتب الموزعة');
    if (!salaryForm.bankName.trim()) return setSalaryError('يرجى إدخال اسم البنك / الجهة');

    setSalarySaving(true);
    setSalaryError(null);
    try {
      const nowIso = new Date().toISOString();
      const chosenDateIso = salaryForm.date
        ? new Date(`${salaryForm.date}T12:00:00`).toISOString()
        : nowIso;
      const created = await window.evaApi.bankDeposits.create(token, {
        branchId: writeBranchId,
        entryType: 'salary_payout',
        depositDate: chosenDateIso,
        periodStart: chosenDateIso,
        periodEnd: chosenDateIso,
        systemSalesCashIQD: 0,
        systemExpensesIQD: 0,
        systemRefundsIQD: 0,
        netSystemCashIQD: 0,
        amountHandedIQD: 0,
        remainingInSafeIQD: 0,
        salariesIQD: amt,
        bankName: salaryForm.bankName.trim(),
        collectorName: salaryForm.recipientLabel.trim() || 'رواتب الموظفين',
        receiptRef: salaryForm.receiptRef.trim() || undefined,
        notes: salaryForm.notes.trim() || undefined,
      });
      setShowSalaryModal(false);
      setHistoryList((prev) => [created, ...prev]);
      setActiveTab('history');
    } catch (err: any) {
      setSalaryError(err?.message || 'فشل حفظ صرف الرواتب');
    } finally {
      setSalarySaving(false);
    }
  };

  // Submit Handler (Deposit)
  const handleSubmitDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !window.evaApi?.bankDeposits || !summary) return;

    if (amountHanded <= 0 && salariesDeducted <= 0) {
      setFormError('يرجى إدخال مبلغ صحيح وموجب للتسليم');
      return;
    }
    if (!bankName.trim()) {
      setFormError('يرجى إدخال اسم الجهة المحصلة / المستلمة');
      return;
    }
    if (!collectorName.trim()) {
      setFormError('يرجى إدخال اسم المحصل المستلم');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setFormSuccess(null);

    try {
      const payload: BankDepositInput = {
        branchId: writeBranchId,
        entryType: 'deposit',
        periodStart: summary.periodStart,
        periodEnd: summary.periodEnd,
        systemSalesCashIQD: netSalesDisplay,
        systemExpensesIQD: summary.cashExpensesIQD,
        systemRefundsIQD: totalRefundsDisplay,
        netSystemCashIQD: summary.netSystemCashIQD,
        amountHandedIQD: amountHanded,
        remainingInSafeIQD: remainingInSafe,
        salariesIQD: salariesDeducted,
        bankName: bankName.trim(),
        collectorName: collectorName.trim(),
        collectorPhone: collectorPhone.trim() || undefined,
        receiptRef: receiptRef.trim() || undefined,
        notes: notes.trim() || undefined,
        lastSaleId: summary.lastSaleId,
        lastReturnId: summary.lastReturnId,
        lastExpenseId: summary.lastExpenseId,
      };

      const created = await window.evaApi.bankDeposits.create(token, payload);
      setFormSuccess(`تم حفظ عملية تسليم النقدية بنجاح (#DEP-${created.id})`);

      // Reset form
      setAmountHandedStr('');
      setAmountTouched(false);
      setSalariesStr('');
      setBankName('');
      setCollectorName('');
      setCollectorPhone('');
      setReceiptRef('');
      setNotes('');

      setReceiptModalDeposit(created);
      fetchSummary();
      fetchHistory();
    } catch (err: any) {
      console.error('Failed to create deposit:', err);
      setFormError(err.message || 'حدث خطأ أثناء حفظ عملية التسليم');
    } finally {
      setSubmitting(false);
    }
  };

  // Save Edit
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !editDeposit) return;
    const isSalaryEntry = editDeposit.entryType === 'salary_payout';
    const amount = isSalaryEntry ? 0 : (parseFloat(editForm.amount) || 0);
    const salaries = Math.max(0, parseFloat(editForm.salaries) || 0);

    if (isSalaryEntry && salaries <= 0) return setEditError('يرجى إدخال مبلغ الرواتب');
    if (!isSalaryEntry && amount <= 0 && salaries <= 0) return setEditError('يرجى إدخال مبلغ صحيح');
    if (!editForm.bankName.trim()) return setEditError('يرجى إدخال اسم الجهة / البنك');
    if (!editForm.collectorName.trim()) return setEditError('يرجى إدخال اسم المحصل / البيان');

    setEditSaving(true);
    setEditError(null);
    try {
      const updated = await window.evaApi.bankDeposits.update(token, editDeposit.id, {
        amountHandedIQD: amount,
        salariesIQD: salaries,
        bankName: editForm.bankName,
        collectorName: editForm.collectorName,
        collectorPhone: editForm.collectorPhone,
        receiptRef: editForm.receiptRef,
        notes: editForm.notes,
      });
      setHistoryList((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      setEditDeposit(null);
      fetchSummary();
    } catch (err: any) {
      setEditError(err?.message || 'فشل حفظ التعديل');
    } finally {
      setEditSaving(false);
    }
  };

  const handleDelete = async (dep: BankDepositRecord) => {
    if (!token) return;
    const isSal = dep.entryType === 'salary_payout';
    const code = `${isSal ? 'SAL' : 'DEP'}-${String(dep.id).padStart(4, '0')}`;
    const amt = isSal ? (dep.salariesIQD || 0) : dep.amountHandedIQD;
    const ok = await confirmDialog({
      title: isSal ? 'حذف سند صرف الرواتب' : 'حذف سند التسليم',
      message: `هل أنت متأكد من حذف السند #${code} بمبلغ ${amt.toLocaleString('en-IQ')} د.ع؟ لا يمكن التراجع عن هذا الإجراء.`,
      confirmText: 'حذف',
      cancelText: 'إلغاء',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await window.evaApi.bankDeposits.delete(token, dep.id);
      setHistoryList((prev) => prev.filter((d) => d.id !== dep.id));
      if (detailModalDeposit?.id === dep.id) setDetailModalDeposit(null);
      fetchSummary();
    } catch (err: any) {
      console.error('Failed to delete deposit:', err);
      await confirmDialog({ title: 'خطأ', message: err?.message || 'فشل حذف السند', confirmText: 'حسناً' });
    }
  };

  const filteredHistory = useMemo(() => {
    let list = historyList;
    if (historySearch.trim()) {
      const q = historySearch.toLowerCase().trim();
      list = list.filter((item) => {
        const idMatch = String(item.id).includes(q);
        const bankMatch = (item.bankName || '').toLowerCase().includes(q);
        const collectorMatch = (item.collectorName || '').toLowerCase().includes(q);
        const notesMatch = (item.notes || '').toLowerCase().includes(q);
        const refMatch = (item.receiptRef || '').toLowerCase().includes(q);
        return idMatch || bankMatch || collectorMatch || notesMatch || refMatch;
      });
    }
    return list;
  }, [historyList, historySearch]);

  // Overall bank balance (for Salary Modal preview) & Live Safe Balance
  const { allTimeBankNet, liveSafeBalance } = useMemo(() => {
    let bankNet = 0;
    let totalTakenFromSafe = 0;
    for (const item of historyList) {
      const isSal = item.entryType === 'salary_payout';
      const sal = item.salariesIQD || 0;
      if (isSal) {
        bankNet -= sal;
      } else {
        const handed = item.amountHandedIQD || 0;
        bankNet += handed - sal;
        totalTakenFromSafe += handed + sal;
      }
    }
    const allTimeCash = summary?.allTimeNetSystemCashIQD;
    const safeBal =
      allTimeCash !== undefined
        ? Math.max(0, allTimeCash - totalTakenFromSafe)
        : historyList.reduce((acc, item) => acc + (item.entryType === 'salary_payout' ? 0 : (item.remainingInSafeIQD || 0)), 0);
    return { allTimeBankNet: bankNet, liveSafeBalance: safeBal };
  }, [historyList, summary?.allTimeNetSystemCashIQD]);

  const historyMetrics = useMemo(() => {
    let grossHanded = 0;
    let totalSalaries = 0;
    let depositsCount = 0;
    let salaryPayoutsCount = 0;
    let totalSafe = 0;

    for (const item of filteredHistory) {
      const isSal = item.entryType === 'salary_payout';
      const sal = item.salariesIQD || 0;
      totalSalaries += sal;
      if (isSal) {
        salaryPayoutsCount += 1;
      } else {
        depositsCount += 1;
        grossHanded += item.amountHandedIQD || 0;
        totalSafe += item.remainingInSafeIQD || 0;
      }
    }

    const netBankTotal = grossHanded - totalSalaries;
    const avgHanded = depositsCount > 0 ? Math.round(grossHanded / depositsCount) : 0;
    return {
      grossHanded,
      totalSalaries,
      netBankTotal,
      count: filteredHistory.length,
      depositsCount,
      salaryPayoutsCount,
      avgHanded,
      totalSafe,
    };
  }, [filteredHistory]);

  // History Quick Filter Buttons
  const setQuickDateFilter = (filterType: 'today' | 'last7' | 'thisMonth' | 'all') => {
    const now = new Date();
    if (filterType === 'today') {
      const todayStr = formatDateOnly(now);
      setHistoryStartDate(todayStr);
      setHistoryEndDate(todayStr);
    } else if (filterType === 'last7') {
      const past7 = new Date();
      past7.setDate(now.getDate() - 7);
      setHistoryStartDate(formatDateOnly(past7));
      setHistoryEndDate(formatDateOnly(now));
    } else if (filterType === 'thisMonth') {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
      setHistoryStartDate(formatDateOnly(firstDay));
      setHistoryEndDate(formatDateOnly(now));
    } else {
      setHistoryStartDate('');
      setHistoryEndDate('');
    }
  };

  // Export to CSV
  const handleExportCSV = () => {
    if (filteredHistory.length === 0) return;
    const headers = [
      'رقم السند',
      'نوع العملية',
      'تاريخ العملية',
      'بداية الفترة',
      'نهاية الفترة',
      'الجهة / البنك',
      'المحصل / البيان',
      'هاتف المحصل',
      'صافي المبيعات',
      'المصاريف',
      'صافي السستم',
      'المبلغ المسلم للبنك',
      'الرواتب الموزعة (خصم)',
      'المتبقي بالقاصة',
      'المسؤول',
      'ملاحظات',
    ];

    const rows = filteredHistory.map((item) => {
      const isSal = item.entryType === 'salary_payout';
      return [
        `${isSal ? 'SAL' : 'DEP'}-${item.id}`,
        isSal ? 'صرف رواتب من البنك' : 'تسليم نقدية للبنك',
        item.depositDate,
        item.periodStart,
        item.periodEnd,
        `"${item.bankName}"`,
        `"${item.collectorName}"`,
        `"${item.collectorPhone || ''}"`,
        item.systemSalesCashIQD,
        item.systemExpensesIQD,
        item.netSystemCashIQD,
        item.amountHandedIQD,
        item.salariesIQD || 0,
        item.remainingInSafeIQD,
        `"${item.cashierName || ''}"`,
        `"${item.notes || ''}"`,
      ];
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `cash_settlements_${formatDateOnly(new Date())}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const periodLabel = useMemo(() => {
    switch (periodPreset) {
      case 'sinceLast':
        return summary?.lastDepositDate ? 'من آخر تسليم — الآن' : 'من بداية النظام — الآن';
      case 'today':
        return 'اليوم (مطابق للوحة التحكم)';
      case 'yesterday':
        return 'أمس (مطابق للوحة التحكم)';
      case 'thisMonth':
        return 'هذا الشهر (مطابق للوحة التحكم)';
      case 'allTime':
        return 'كل الوقت (مطابق للوحة التحكم)';
      case 'custom':
        return `${customStart || '—'} → ${customEnd || '—'}`;
    }
  }, [periodPreset, summary?.lastDepositDate, customStart, customEnd]);

  return (
    <div className="Page Page--transparent CashSettlementPage">
      {/* 1. Header */}
      <div className="CSPage-header">
        <div className="CSPage-titleBlock">
          <div className="CSPage-titleRow">
            <h1>تسليم النقدية للمحصل</h1>
            <span className="CSPage-countBadge">
              <Receipt size={13} />
              {historyList.length} سند
            </span>
          </div>
          <p>تطابق مبيعات ومصاريف المتجر، تسليم الأموال للمحصل، وتسجيل الرواتب الموزعة من البنك</p>
        </div>

        <div className="CSPage-headerActions">
          <button
            type="button"
            className="CSPage-salaryBtn"
            onClick={openSalaryPayoutModal}
            title="تسجيل رواتب وزعها البنك لخصمها من إجمالي المبلغ المسلّم للبنك"
          >
            <Users size={16} />
            <span>خصم رواتب من البنك</span>
          </button>

          {activeTab === 'history' && (
            <button
              className="CSPage-exportBtn"
              onClick={handleExportCSV}
              disabled={filteredHistory.length === 0}
              title="تصدير إلى Excel"
            >
              <Download size={16} />
              <span>تصدير Excel</span>
            </button>
          )}
          <div className="CSPage-tabControls">
            <button
              type="button"
              className={`CSPage-tabBtn ${activeTab === 'create' ? 'active' : ''}`}
              onClick={() => setActiveTab('create')}
            >
              <Plus size={16} />
              <span>تسليم جديد</span>
            </button>
            <button
              type="button"
              className={`CSPage-tabBtn ${activeTab === 'history' ? 'active' : ''}`}
              onClick={() => setActiveTab('history')}
            >
              <History size={16} />
              <span>سجل العمليات</span>
              {historyList.length > 0 && <span className="CSPage-countPill">{historyList.length}</span>}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="CSPage-content">
        {activeTab === 'create' ? (
          /* TAB 1: CREATE SETTLEMENT */
          <>
            {/* Bento Summary Cards */}
            {summary && (
              <section className="CSPage-bentoGrid">
                <div className="CSPage-bentoCard">
                  <div className="CSPage-bentoTop">
                    <div className="CSPage-bentoLabel">
                      <div className="CSPage-bentoIcon CSPage-bentoIcon--sales">
                        <TrendingUp size={18} />
                      </div>
                      <span className="CSPage-bentoTitle">صافي المبيعات (نفس لوحة التحكم)</span>
                    </div>
                    <span className="CSPage-bentoBadge">{summary.salesCount} فاتورة</span>
                  </div>
                  <div className="CSPage-bentoValue">
                    <span className="CSPage-bentoMainNumber CSPage-bentoMainNumber--green">
                      +{netSalesDisplay.toLocaleString('en-IQ')} د.ع
                    </span>
                  </div>
                  <div className="CSPage-bentoFooter">
                    {totalRefundsDisplay > 0 ? (
                      <>
                        <span>بعد خصم المرتجعات:</span>
                        <strong>-{totalRefundsDisplay.toLocaleString('en-IQ')} د.ع</strong>
                      </>
                    ) : (
                      <>
                        <span>الفترة:</span>
                        <strong>{periodLabel}</strong>
                      </>
                    )}
                    {cardSalesDisplay > 0 && (
                      <>
                        <span style={{ margin: '0 4px' }}>|</span>
                        <span>منها بطاقة:</span>
                        <strong>{cardSalesDisplay.toLocaleString('en-IQ')}</strong>
                      </>
                    )}
                  </div>
                </div>

                <div className="CSPage-bentoCard">
                  <div className="CSPage-bentoTop">
                    <div className="CSPage-bentoLabel">
                      <div className="CSPage-bentoIcon CSPage-bentoIcon--expenses">
                        <TrendingDown size={18} />
                      </div>
                      <span className="CSPage-bentoTitle">
                        {cardSalesDisplay > 0 ? 'المصاريف + مبيعات البطاقة' : 'المصاريف المخصومة'}
                      </span>
                    </div>
                    <span className="CSPage-bentoBadge">{summary.expensesCount} مصروف</span>
                  </div>
                  <div className="CSPage-bentoValue">
                    <span className="CSPage-bentoMainNumber CSPage-bentoMainNumber--red">
                      -{deductionsCardTotal.toLocaleString('en-IQ')} د.ع
                    </span>
                  </div>
                  <div className="CSPage-bentoFooter">
                    <span>مصاريف:</span>
                    <strong>{summary.cashExpensesIQD.toLocaleString('en-IQ')}</strong>
                    {cardSalesDisplay > 0 ? (
                      <>
                        <span style={{ margin: '0 4px' }}>|</span>
                        <span>بطاقة:</span>
                        <strong>{cardSalesDisplay.toLocaleString('en-IQ')}</strong>
                      </>
                    ) : (
                      <>
                        <span style={{ margin: '0 4px' }}>|</span>
                        <span>مرتجعات الفترة ({summary.returnsCount}):</span>
                        <strong>{totalRefundsDisplay.toLocaleString('en-IQ')} (مخصومة من المبيعات)</strong>
                      </>
                    )}
                  </div>
                </div>

                <div className="CSPage-bentoCard CSPage-bentoCard--highlight">
                  <div className="CSPage-bentoTop">
                    <div className="CSPage-bentoLabel">
                      <div className="CSPage-bentoIcon CSPage-bentoIcon--net">
                        <DollarSign size={18} />
                      </div>
                      <span className="CSPage-bentoTitle">صافي النقدية بالسستم</span>
                    </div>
                    <span className="CSPage-bentoBadge CSPage-bentoBadge--accent">رقم السستم</span>
                  </div>
                  <div className="CSPage-bentoValue">
                    <span className="CSPage-bentoMainNumber">
                      {summary.netSystemCashIQD.toLocaleString('en-IQ')} د.ع
                    </span>
                  </div>
                  <div className="CSPage-bentoFooter">
                    <span>صافي المبيعات بعد خصم المصاريف{cardSalesDisplay > 0 ? ' ومبيعات البطاقة' : ''}</span>
                  </div>
                </div>
              </section>
            )}

            {/* Period Presets & Custom Range */}
            <section className="CSPage-filterDeck">
              <div className="CSPage-filterRow">
                <div className="CSPage-segmentedSwitch" style={{ paddingBottom: 0, borderBottom: 'none' }}>
                  <button
                    type="button"
                    className={`CSPage-segmentBtn ${periodPreset === 'sinceLast' ? 'active' : ''}`}
                    onClick={() => handleSelectPeriodPreset('sinceLast')}
                  >
                    من آخر تسليم
                  </button>
                  <button
                    type="button"
                    className={`CSPage-segmentBtn ${periodPreset === 'today' ? 'active' : ''}`}
                    onClick={() => handleSelectPeriodPreset('today')}
                  >
                    اليوم
                  </button>
                  <button
                    type="button"
                    className={`CSPage-segmentBtn ${periodPreset === 'yesterday' ? 'active' : ''}`}
                    onClick={() => handleSelectPeriodPreset('yesterday')}
                  >
                    أمس
                  </button>
                  <button
                    type="button"
                    className={`CSPage-segmentBtn ${periodPreset === 'thisMonth' ? 'active' : ''}`}
                    onClick={() => handleSelectPeriodPreset('thisMonth')}
                  >
                    هذا الشهر
                  </button>
                  <button
                    type="button"
                    className={`CSPage-segmentBtn ${periodPreset === 'allTime' ? 'active' : ''}`}
                    onClick={() => handleSelectPeriodPreset('allTime')}
                  >
                    كل الوقت
                  </button>
                  <button
                    type="button"
                    className={`CSPage-segmentBtn ${periodPreset === 'custom' ? 'active' : ''}`}
                    onClick={() => handleSelectPeriodPreset('custom')}
                  >
                    فترة مخصصة
                  </button>
                </div>

                <button
                  type="button"
                  className="CSPage-refreshBtn"
                  onClick={fetchSummary}
                  disabled={loadingSummary}
                >
                  <RefreshCw size={14} className={loadingSummary ? 'spin' : ''} />
                  <span>تحديث الأرقام</span>
                </button>
              </div>

              {periodPreset === 'custom' && (
                <div className="CSPage-dateInputs">
                  <div className="CSPage-dateField">
                    <label>من:</label>
                    <input
                      type="date"
                      value={customStart}
                      onChange={(e) => {
                        setAmountTouched(false);
                        setCustomStart(e.target.value);
                      }}
                      className="CSPage-dateInput"
                    />
                  </div>
                  <span className="CSPage-dateSep">—</span>
                  <div className="CSPage-dateField">
                    <label>إلى:</label>
                    <input
                      type="date"
                      value={customEnd}
                      onChange={(e) => {
                        setAmountTouched(false);
                        setCustomEnd(e.target.value);
                      }}
                      className="CSPage-dateInput"
                    />
                  </div>
                </div>
              )}

              {summary && (
                <div className="CSPage-periodInfo">
                  <div className="CSPage-periodItem">
                    <Calendar size={14} />
                    <span>بداية الفترة:</span>
                    <strong>
                      {periodPreset === 'sinceLast'
                        ? summary.lastDepositDate
                          ? `من آخر تسليم (${formatDateTime(summary.periodStart)})`
                          : 'من بداية عمل النظام'
                        : formatDateTime(summary.periodStart)}
                    </strong>
                  </div>
                  <div className="CSPage-periodItem">
                    <Clock size={14} />
                    <span>نهاية الفترة:</span>
                    <strong>
                      {periodPreset === 'sinceLast'
                        ? `حتى اللحظة الحالية (${formatDateTime(summary.periodEnd)})`
                        : formatDateTime(summary.periodEnd)}
                    </strong>
                  </div>
                </div>
              )}
            </section>

            {/* Handover Form */}
            <section className="CSPage-formCard">
              <header className="CSPage-formHeader">
                <div className="CSPage-formTitleGroup">
                  <h3>
                    <User size={18} />
                    <span>بيانات التسليم والمحصل المستلم</span>
                  </h3>
                </div>
                <button
                  type="button"
                  className="CSPage-fillBtn"
                  onClick={handleFillExactSystemAmount}
                  title="تسليم كامل صافي السستم (بعد خصم أي رواتب مدخلة)"
                >
                  ⚡ تعيين نفس رقم السستم
                </button>
              </header>

              <form onSubmit={handleSubmitDeposit} className="CSPage-form">
                {formError && (
                  <div className="CSPage-alert CSPage-alert--error">
                    <AlertCircle size={16} />
                    <span>{formError}</span>
                  </div>
                )}

                {formSuccess && (
                  <div className="CSPage-alert CSPage-alert--success">
                    <CheckCircle size={16} />
                    <span>{formSuccess}</span>
                  </div>
                )}

                {/* Handed Amount Primary Input */}
                <div className="CSPage-amountBox">
                  <span className="CSPage-amountLabel">المبلغ الصافي المسلَّم للمحصل / البنك (IQD) *</span>
                  <div className="CSPage-amountInputRow">
                    <input
                      id="amountHandedInput"
                      type="number"
                      min="0"
                      step="any"
                      required
                      placeholder="أدخل المبلغ المسلّم (مثلاً: 4000000)"
                      value={amountHandedStr}
                      onChange={(e) => {
                        setAmountTouched(true);
                        setAmountHandedStr(e.target.value);
                      }}
                      className="CSPage-amountField"
                    />
                    <span className="CSPage-currencyUnit">د.ع</span>
                  </div>
                  {amountHanded > 0 && (
                    <div className="CSPage-tafqeetPreview">{tafqeetIQD(amountHanded)}</div>
                  )}
                </div>

                {/* Optional Inline Salaries Deducted */}
                <div className="CSPage-fieldGroup">
                  <label className="CSPage-fieldLabel">
                    رواتب وزعها البنك من هذه الدفعة — تخصم من المبلغ المسلّم (اختياري)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="0 — اتركه فارغاً إذا لم يتم توزيع رواتب ضمن هذه الدفعة"
                    value={salariesStr}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setSalariesStr(nextVal);
                      if (!amountTouched && summary) {
                        const sal = Math.max(0, parseFloat(nextVal) || 0);
                        setAmountHandedStr(String(Math.max(0, (summary.netSystemCashIQD || 0) - sal)));
                      }
                    }}
                    className="CSPage-input"
                  />
                  {salariesDeducted > 0 && (
                    <div className="CSPage-tafqeetPreview">
                      رواتب مخصومة: {salariesDeducted.toLocaleString('en-IQ')} د.ع • الصافي المتوقع للبنك:{' '}
                      {expectedAfterSalaries.toLocaleString('en-IQ')} د.ع
                    </div>
                  )}
                </div>

                {/* Variance Live Pill */}
                {(amountHanded > 0 || salariesDeducted > 0) && summary && (
                  <div
                    className={`CSPage-diffBanner ${
                      remainingInSafe === 0 ? 'balanced' : remainingInSafe > 0 ? 'safe-left' : 'shortage'
                    }`}
                  >
                    {remainingInSafe === 0 ? (
                      <div className="diff-content">
                        <CheckCircle size={16} />
                        <span>
                          المبلغ مطابق تماماً لرقم السستم
                          {salariesDeducted > 0
                            ? ` (مسلّم: ${amountHanded.toLocaleString('en-IQ')} + رواتب: ${salariesDeducted.toLocaleString('en-IQ')})`
                            : ' — تم تسليم كامل الصافي'}
                        </span>
                      </div>
                    ) : remainingInSafe > 0 ? (
                      <div className="diff-content">
                        <Info size={16} />
                        <span>
                          تم إبقاء مبلغ <strong>{remainingInSafe.toLocaleString('en-IQ')} د.ع</strong> بالقاصة كرصيد مدور
                        </span>
                      </div>
                    ) : (
                      <div className="diff-content">
                        <AlertCircle size={16} />
                        <span>
                          المبلغ المسلم أكبر من صافي السستم بفارق{' '}
                          <strong>{Math.abs(remainingInSafe).toLocaleString('en-IQ')} د.ع</strong>
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Collector Entity Name */}
                <div className="CSPage-fieldGroup">
                  <label className="CSPage-fieldLabel">اسم الجهة المحصلة *</label>
                  <input
                    type="text"
                    required
                    placeholder="اكتب اسم الجهة المحصلة هنا..."
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="CSPage-input"
                  />
                </div>

                {/* Collector Info */}
                <div className="CSPage-twoCols">
                  <div className="CSPage-fieldGroup">
                    <label className="CSPage-fieldLabel">اسم المحصل المستلم *</label>
                    <input
                      type="text"
                      required
                      placeholder="اسم المحصل كاملاً"
                      value={collectorName}
                      onChange={(e) => setCollectorName(e.target.value)}
                      className="CSPage-input"
                    />
                  </div>

                  <div className="CSPage-fieldGroup">
                    <label className="CSPage-fieldLabel">رقم هاتف المحصل (اختياري)</label>
                    <input
                      type="tel"
                      placeholder="07XXXXXXXXX"
                      value={collectorPhone}
                      onChange={(e) => setCollectorPhone(e.target.value)}
                      className="CSPage-input"
                    />
                  </div>
                </div>

                {/* Receipt Ref & Responsible */}
                <div className="CSPage-twoCols">
                  <div className="CSPage-fieldGroup">
                    <label className="CSPage-fieldLabel">رقم الوصل الدفتري (اختياري)</label>
                    <input
                      type="text"
                      placeholder="رقم إيصال أو السند الورقي"
                      value={receiptRef}
                      onChange={(e) => setReceiptRef(e.target.value)}
                      className="CSPage-input"
                    />
                  </div>

                  <div className="CSPage-fieldGroup">
                    <label className="CSPage-fieldLabel">المسؤول القائم بالتسليم</label>
                    <input
                      type="text"
                      disabled
                      value={user?.username || 'الإدارة'}
                      className="CSPage-input CSPage-input--disabled"
                    />
                  </div>
                </div>

                <div className="CSPage-fieldGroup">
                  <label className="CSPage-fieldLabel">ملاحظات التسليم والتسوية</label>
                  <textarea
                    rows={2}
                    placeholder="أي ملاحظات تخص هذه الدفعة أو سبب إبقاء مبلغ في القاصة..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="CSPage-textarea"
                  />
                </div>

                {/* Submit button */}
                <button
                  type="submit"
                  className="CSPage-submitBtn"
                  disabled={submitting || loadingSummary || (amountHanded <= 0 && salariesDeducted <= 0)}
                >
                  <Printer size={18} />
                  <span>
                    {submitting
                      ? 'جاري الحفظ والتسوية...'
                      : 'تأكيد التسليم وحفظ السند وطباعة الإيصال (نسختين)'}
                  </span>
                </button>
              </form>
            </section>
          </>
        ) : (
          /* TAB 2: HISTORY & LOGS */
          <>
            {/* Bento Metrics */}
            <section className="CSPage-bentoGrid">
              <div className="CSPage-bentoCard CSPage-bentoCard--highlight">
                <div className="CSPage-bentoTop">
                  <div className="CSPage-bentoLabel">
                    <div className="CSPage-bentoIcon CSPage-bentoIcon--net">
                      <Landmark size={18} />
                    </div>
                    <span className="CSPage-bentoTitle">صافي المسلَّم للبنك (بعد الرواتب)</span>
                  </div>
                  <span className="CSPage-bentoBadge">{historyMetrics.depositsCount} دفعة</span>
                </div>
                <div className="CSPage-bentoValue">
                  <span className="CSPage-bentoMainNumber">
                    {historyMetrics.netBankTotal.toLocaleString('en-IQ')} <small>د.ع</small>
                  </span>
                </div>
                <div className="CSPage-bentoFooter">
                  <span>إجمالي المسلّم:</span>
                  <strong>{historyMetrics.grossHanded.toLocaleString('en-IQ')}</strong>
                  {historyMetrics.totalSalaries > 0 && (
                    <>
                      <span style={{ margin: '0 4px' }}>|</span>
                      <span>رواتب مخصومة:</span>
                      <strong style={{ color: '#e11d48' }}>
                        -{historyMetrics.totalSalaries.toLocaleString('en-IQ')}
                      </strong>
                    </>
                  )}
                </div>
              </div>

              <div className="CSPage-bentoCard">
                <div className="CSPage-bentoTop">
                  <div className="CSPage-bentoLabel">
                    <div className="CSPage-bentoIcon CSPage-bentoIcon--expenses">
                      <Users size={18} />
                    </div>
                    <span className="CSPage-bentoTitle">الرواتب الموزعة من البنك</span>
                  </div>
                  <span className="CSPage-bentoBadge">{historyMetrics.salaryPayoutsCount} عملية</span>
                </div>
                <div className="CSPage-bentoValue">
                  <span
                    className={`CSPage-bentoMainNumber ${
                      historyMetrics.totalSalaries > 0 ? 'CSPage-bentoMainNumber--red' : ''
                    }`}
                  >
                    {historyMetrics.totalSalaries > 0 ? '-' : ''}
                    {historyMetrics.totalSalaries.toLocaleString('en-IQ')} <small>د.ع</small>
                  </span>
                </div>
                <div className="CSPage-bentoFooter">
                  <span>تخصم تلقائياً من إجمالي الرصيد المسلّم للبنك</span>
                </div>
              </div>

              <div className="CSPage-bentoCard">
                <div className="CSPage-bentoTop">
                  <div className="CSPage-bentoLabel">
                    <div className="CSPage-bentoIcon CSPage-bentoIcon--sales">
                      <FileText size={18} />
                    </div>
                    <span className="CSPage-bentoTitle">الرصيد المتبقي بالقاصة حالياً</span>
                  </div>
                </div>
                <div className="CSPage-bentoValue">
                  <span className="CSPage-bentoMainNumber">
                    {liveSafeBalance.toLocaleString('en-IQ')} <small>د.ع</small>
                  </span>
                </div>
                <div className="CSPage-bentoFooter">
                  <span>إجمالي نقدية المحل الغير مسلّمة للبنك</span>
                </div>
              </div>
            </section>

            {/* Filter Deck */}
            <section className="CSPage-filterDeck">
              <div className="CSPage-segmentedSwitch">
                <button type="button" className="CSPage-segmentBtn" onClick={() => setQuickDateFilter('today')}>
                  اليوم
                </button>
                <button type="button" className="CSPage-segmentBtn" onClick={() => setQuickDateFilter('last7')}>
                  آخر 7 أيام
                </button>
                <button type="button" className="CSPage-segmentBtn" onClick={() => setQuickDateFilter('thisMonth')}>
                  هذا الشهر
                </button>
                <button type="button" className="CSPage-segmentBtn" onClick={() => setQuickDateFilter('all')}>
                  كل الفترات
                </button>
              </div>

              <div className="CSPage-filterRow">
                <div className="CSPage-searchBox">
                  <Search size={16} className="CSPage-searchIcon" />
                  <input
                    type="text"
                    className="CSPage-searchInput"
                    placeholder="بحث باسم الجهة المحصلة، المحصل، رقم السند، الملاحظات..."
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                  />
                  {historySearch && (
                    <button type="button" className="CSPage-searchClear" onClick={() => setHistorySearch('')}>
                      <X size={14} />
                    </button>
                  )}
                </div>

                <div className="CSPage-dateInputs">
                  <div className="CSPage-dateField">
                    <label>من:</label>
                    <input
                      type="date"
                      value={historyStartDate}
                      onChange={(e) => setHistoryStartDate(e.target.value)}
                      className="CSPage-dateInput"
                    />
                  </div>
                  <span className="CSPage-dateSep">—</span>
                  <div className="CSPage-dateField">
                    <label>إلى:</label>
                    <input
                      type="date"
                      value={historyEndDate}
                      onChange={(e) => setHistoryEndDate(e.target.value)}
                      className="CSPage-dateInput"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Table Card */}
            <section className="CSPage-tableCard">
              <header className="CSPage-tableHeader">
                <div className="CSPage-tableTitleGroup">
                  <h3>
                    <Layers size={18} />
                    <span>سجل سندات تسليم النقدية والرواتب</span>
                  </h3>
                  <span className="CSPage-countBadge">{filteredHistory.length} سند</span>
                </div>
                <div className="CSPage-tableTotalPill">
                  الصافي لدى البنك: {historyMetrics.netBankTotal.toLocaleString('en-IQ')} د.ع
                </div>
              </header>

              {loadingHistory ? (
                <div className="CSPage-emptyState">جاري تحميل سجل التسليمات...</div>
              ) : filteredHistory.length === 0 ? (
                <div className="CSPage-emptyState">
                  <div className="CSPage-emptyIconWrap">
                    <Inbox size={28} />
                  </div>
                  <h4>لا توجد سندات تسليم مسجلة</h4>
                  <p>عندما تقوم بتسليم مبالغ للمحصل أو تسجيل رواتب موزعة من البنك ستظهر جميع السندات هنا.</p>
                </div>
              ) : (
                <div className="CSPage-tableWrap">
                  <table className="CSPage-table">
                    <thead>
                      <tr>
                        <th>رقم السند</th>
                        <th>التاريخ</th>
                        <th>الجهة / البنك</th>
                        <th>المحصل / البيان</th>
                        <th>صافي السستم</th>
                        <th>المبلغ / الرواتب</th>
                        <th>الحالة / القاصة</th>
                        <th>المسؤول</th>
                        <th style={{ textAlign: 'center' }}>الإجراءات</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredHistory.map((item) => {
                        const isSal = item.entryType === 'salary_payout';
                        const isExact = item.remainingInSafeIQD === 0;
                        const inlineSal = !isSal ? (item.salariesIQD || 0) : 0;

                        return (
                          <tr key={item.id} className={isSal ? 'CSPage-rowSalary' : ''}>
                            <td>
                              <span className={`CSPage-badgeId ${isSal ? 'CSPage-badgeId--salary' : ''}`}>
                                #{isSal ? 'SAL' : 'DEP'}-{String(item.id).padStart(4, '0')}
                              </span>
                            </td>
                            <td>
                              <div className="CSPage-dateMain">{formatDateTime(item.depositDate)}</div>
                              {!isSal && (
                                <div className="CSPage-dateSub">عن فترة: من {formatDateTime(item.periodStart)}</div>
                              )}
                            </td>
                            <td>
                              <strong>{item.bankName}</strong>
                              {item.receiptRef && <div className="CSPage-dateSub">وصل: {item.receiptRef}</div>}
                            </td>
                            <td>
                              <div>{item.collectorName}</div>
                              {item.collectorPhone && <div className="CSPage-dateSub">{item.collectorPhone}</div>}
                            </td>
                            <td className="CSPage-numCell">
                              {isSal ? '—' : `${item.netSystemCashIQD.toLocaleString('en-IQ')} د.ع`}
                            </td>
                            <td className="CSPage-numCell CSPage-numCell--handed">
                              {isSal ? (
                                <span style={{ color: '#e11d48', fontWeight: 800 }}>
                                  -{(item.salariesIQD || 0).toLocaleString('en-IQ')} د.ع
                                </span>
                              ) : (
                                <>
                                  <div>{item.amountHandedIQD.toLocaleString('en-IQ')} د.ع</div>
                                  {inlineSal > 0 && (
                                    <div className="CSPage-dateSub" style={{ color: '#e11d48', fontWeight: 700 }}>
                                      رواتب مخصومة: -{inlineSal.toLocaleString('en-IQ')} د.ع
                                    </div>
                                  )}
                                </>
                              )}
                            </td>
                            <td>
                              {isSal ? (
                                <span className="CSPage-statusPill CSPage-statusPill--shortage">
                                  صرف رواتب من البنك
                                </span>
                              ) : isExact ? (
                                <span className="CSPage-statusPill CSPage-statusPill--balanced">مطابق (0)</span>
                              ) : item.remainingInSafeIQD > 0 ? (
                                <span className="CSPage-statusPill CSPage-statusPill--surplus">
                                  +{item.remainingInSafeIQD.toLocaleString('en-IQ')} د.ع
                                </span>
                              ) : (
                                <span className="CSPage-statusPill CSPage-statusPill--shortage">
                                  {item.remainingInSafeIQD.toLocaleString('en-IQ')} د.ع
                                </span>
                              )}
                            </td>
                            <td>{item.cashierName || 'الإدارة'}</td>
                            <td style={{ textAlign: 'center' }}>
                              <div className="CSPage-actionButtons">
                                <button
                                  type="button"
                                  className="CSPage-btnPrint"
                                  onClick={() => setReceiptModalDeposit(item)}
                                  title="طباعة الإيصال (نسختين)"
                                >
                                  <Printer size={14} />
                                  <span>طباعة</span>
                                </button>
                                <button
                                  type="button"
                                  className="CSPage-btnDetail"
                                  onClick={() => setDetailModalDeposit(item)}
                                  title="عرض التفاصيل"
                                >
                                  <FileText size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="CSPage-btnDetail"
                                  onClick={() => openEdit(item)}
                                  title="تعديل السند"
                                >
                                  <Pencil size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="CSPage-btnDetail CSPage-btnDelete"
                                  onClick={() => handleDelete(item)}
                                  title="حذف السند"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {/* Standalone Bank Salary Payout Modal */}
      {showSalaryModal && (
        <div
          className="CSPage-detailOverlay"
          onClick={(e) => e.target === e.currentTarget && !salarySaving && setShowSalaryModal(false)}
        >
          <form className="CSPage-detailCard" onSubmit={handleSaveSalaryPayout}>
            <div className="CSPage-detailHeader">
              <h3>صرف / توزيع رواتب من رصيد البنك</h3>
              <button type="button" onClick={() => setShowSalaryModal(false)} disabled={salarySaving}>
                <X size={18} />
              </button>
            </div>
            <div className="CSPage-detailBody">
              {salaryError && (
                <div className="CSPage-alert CSPage-alert--error">
                  <AlertCircle size={16} />
                  <span>{salaryError}</span>
                </div>
              )}
              <div className="CSPage-detailRow">
                <span>صافي الرصيد الحالي لدى البنك:</span>
                <strong>{allTimeBankNet.toLocaleString('en-IQ')} د.ع</strong>
              </div>
              {(parseFloat(salaryForm.amount) || 0) > 0 && (
                <div className="CSPage-detailRow">
                  <span>الرصيد لدى البنك بعد خصم الرواتب:</span>
                  <strong style={{ color: '#0d9488' }}>
                    {(allTimeBankNet - (parseFloat(salaryForm.amount) || 0)).toLocaleString('en-IQ')} د.ع
                  </strong>
                </div>
              )}
              <div className="CSPage-fieldGroup">
                <label className="CSPage-fieldLabel">مبلغ الرواتب الموزعة من البنك (IQD) *</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  placeholder="مثلاً: 3000000"
                  className="CSPage-input"
                  value={salaryForm.amount}
                  onChange={(e) => setSalaryForm((f) => ({ ...f, amount: e.target.value }))}
                />
                {(parseFloat(salaryForm.amount) || 0) > 0 && (
                  <div className="CSPage-tafqeetPreview">{tafqeetIQD(parseFloat(salaryForm.amount) || 0)}</div>
                )}
              </div>
              <div className="CSPage-twoCols">
                <div className="CSPage-fieldGroup">
                  <label className="CSPage-fieldLabel">اسم البنك / الجهة *</label>
                  <input
                    type="text"
                    required
                    placeholder="اسم البنك أو الجهة..."
                    className="CSPage-input"
                    value={salaryForm.bankName}
                    onChange={(e) => setSalaryForm((f) => ({ ...f, bankName: e.target.value }))}
                  />
                </div>
                <div className="CSPage-fieldGroup">
                  <label className="CSPage-fieldLabel">تاريخ الصرف</label>
                  <input
                    type="date"
                    className="CSPage-input"
                    value={salaryForm.date}
                    onChange={(e) => setSalaryForm((f) => ({ ...f, date: e.target.value }))}
                  />
                </div>
              </div>
              <div className="CSPage-twoCols">
                <div className="CSPage-fieldGroup">
                  <label className="CSPage-fieldLabel">البيان / المستلم</label>
                  <input
                    type="text"
                    placeholder="رواتب الموظفين"
                    className="CSPage-input"
                    value={salaryForm.recipientLabel}
                    onChange={(e) => setSalaryForm((f) => ({ ...f, recipientLabel: e.target.value }))}
                  />
                </div>
                <div className="CSPage-fieldGroup">
                  <label className="CSPage-fieldLabel">رقم الإشعار / المرجع (اختياري)</label>
                  <input
                    type="text"
                    placeholder="رقم مرجع الصرف"
                    className="CSPage-input"
                    value={salaryForm.receiptRef}
                    onChange={(e) => setSalaryForm((f) => ({ ...f, receiptRef: e.target.value }))}
                  />
                </div>
              </div>
              <div className="CSPage-fieldGroup">
                <label className="CSPage-fieldLabel">ملاحظات (اختياري)</label>
                <textarea
                  rows={2}
                  placeholder="مثلاً: توزيع رواتب موظفي المتجر لشهر كانون الأول..."
                  className="CSPage-textarea"
                  value={salaryForm.notes}
                  onChange={(e) => setSalaryForm((f) => ({ ...f, notes: e.target.value }))}
                />
              </div>
            </div>
            <div className="CSPage-detailFooter">
              <button type="submit" className="CSPage-btnPrintBig" disabled={salarySaving}>
                <CheckCircle size={16} />
                <span>{salarySaving ? 'جاري الحفظ...' : 'تأكيد خصم الرواتب من رصيد البنك'}</span>
              </button>
              <button
                type="button"
                className="CSPage-btnClose"
                onClick={() => setShowSalaryModal(false)}
                disabled={salarySaving}
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Detail Modal */}
      {detailModalDeposit && (
        <div
          className="CSPage-detailOverlay"
          onClick={(e) => e.target === e.currentTarget && setDetailModalDeposit(null)}
        >
          <div className="CSPage-detailCard">
            <div className="CSPage-detailHeader">
              <h3>
                {detailModalDeposit.entryType === 'salary_payout'
                  ? `تفاصيل سند صرف رواتب #SAL-${String(detailModalDeposit.id).padStart(4, '0')}`
                  : `تفاصيل سند التسليم #DEP-${String(detailModalDeposit.id).padStart(4, '0')}`}
              </h3>
              <button type="button" onClick={() => setDetailModalDeposit(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="CSPage-detailBody">
              <div className="CSPage-detailRow">
                <span>التاريخ:</span>
                <strong>{formatDateTime(detailModalDeposit.depositDate)}</strong>
              </div>
              {detailModalDeposit.entryType !== 'salary_payout' && (
                <div className="CSPage-detailRow">
                  <span>الفترة المحسوبة:</span>
                  <strong>
                    من {formatDateTime(detailModalDeposit.periodStart)} إلى{' '}
                    {formatDateTime(detailModalDeposit.periodEnd)}
                  </strong>
                </div>
              )}
              <div className="CSPage-detailRow">
                <span>الجهة / البنك:</span>
                <strong>{detailModalDeposit.bankName}</strong>
              </div>
              <div className="CSPage-detailRow">
                <span>{detailModalDeposit.entryType === 'salary_payout' ? 'البيان:' : 'المحصل المستلم:'}</span>
                <strong>
                  {detailModalDeposit.collectorName}
                  {detailModalDeposit.collectorPhone ? ` (${detailModalDeposit.collectorPhone})` : ''}
                </strong>
              </div>

              {detailModalDeposit.entryType === 'salary_payout' ? (
                <>
                  <div className="CSPage-detailRow CSPage-detailRow--total">
                    <span>مبلغ الرواتب الموزعة (مخصوم من البنك):</span>
                    <strong className="red">
                      -{(detailModalDeposit.salariesIQD || 0).toLocaleString('en-IQ')} د.ع
                    </strong>
                  </div>
                  <div className="CSPage-detailTafqeet">
                    {tafqeetIQD(detailModalDeposit.salariesIQD || 0)}
                  </div>
                </>
              ) : (
                <>
                  <div className="CSPage-detailRow">
                    <span>صافي المبيعات:</span>
                    <strong className="green">
                      +{detailModalDeposit.systemSalesCashIQD.toLocaleString('en-IQ')} د.ع
                    </strong>
                  </div>
                  <div className="CSPage-detailRow">
                    <span>المصاريف المخصومة:</span>
                    <strong className="red">
                      -{detailModalDeposit.systemExpensesIQD.toLocaleString('en-IQ')} د.ع
                    </strong>
                  </div>
                  <div className="CSPage-detailRow">
                    <span>صافي نقدية السستم:</span>
                    <strong>{detailModalDeposit.netSystemCashIQD.toLocaleString('en-IQ')} د.ع</strong>
                  </div>
                  {(detailModalDeposit.salariesIQD || 0) > 0 && (
                    <div className="CSPage-detailRow">
                      <span>رواتب موزعة مخصومة:</span>
                      <strong className="red">
                        -{(detailModalDeposit.salariesIQD || 0).toLocaleString('en-IQ')} د.ع
                      </strong>
                    </div>
                  )}
                  <div className="CSPage-detailRow CSPage-detailRow--total">
                    <span>المبلغ المسلَّم للمحصل:</span>
                    <strong className="handed">
                      {detailModalDeposit.amountHandedIQD.toLocaleString('en-IQ')} د.ع
                    </strong>
                  </div>
                  <div className="CSPage-detailTafqeet">{tafqeetIQD(detailModalDeposit.amountHandedIQD)}</div>
                  <div className="CSPage-detailRow">
                    <span>المتبقي في القاصة / الفارق:</span>
                    <strong>{detailModalDeposit.remainingInSafeIQD.toLocaleString('en-IQ')} د.ع</strong>
                  </div>
                </>
              )}

              {detailModalDeposit.notes && (
                <div className="CSPage-detailNotes">
                  <span>الملاحظات:</span>
                  <p>{detailModalDeposit.notes}</p>
                </div>
              )}
            </div>
            <div className="CSPage-detailFooter">
              <button
                type="button"
                className="CSPage-btnPrintBig"
                onClick={() => {
                  setReceiptModalDeposit(detailModalDeposit);
                  setDetailModalDeposit(null);
                }}
              >
                <Printer size={16} />
                <span>طباعة هذا السند (نسختين)</span>
              </button>
              <button type="button" className="CSPage-btnClose" onClick={() => setDetailModalDeposit(null)}>
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editDeposit && (
        <div
          className="CSPage-detailOverlay"
          onClick={(e) => e.target === e.currentTarget && !editSaving && setEditDeposit(null)}
        >
          <form className="CSPage-detailCard" onSubmit={handleSaveEdit}>
            <div className="CSPage-detailHeader">
              <h3>
                {editDeposit.entryType === 'salary_payout'
                  ? `تعديل سند صرف رواتب #SAL-${String(editDeposit.id).padStart(4, '0')}`
                  : `تعديل سند التسليم #DEP-${String(editDeposit.id).padStart(4, '0')}`}
              </h3>
              <button type="button" onClick={() => setEditDeposit(null)} disabled={editSaving}>
                <X size={18} />
              </button>
            </div>
            <div className="CSPage-detailBody">
              {editError && (
                <div className="CSPage-alert CSPage-alert--error">
                  <AlertCircle size={16} />
                  <span>{editError}</span>
                </div>
              )}

              {editDeposit.entryType === 'salary_payout' ? (
                <div className="CSPage-fieldGroup">
                  <label className="CSPage-fieldLabel">مبلغ الرواتب الموزعة (IQD) *</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className="CSPage-input"
                    value={editForm.salaries}
                    onChange={(e) => setEditForm((f) => ({ ...f, salaries: e.target.value }))}
                  />
                  {(parseFloat(editForm.salaries) || 0) > 0 && (
                    <div className="CSPage-tafqeetPreview">{tafqeetIQD(parseFloat(editForm.salaries) || 0)}</div>
                  )}
                </div>
              ) : (
                <>
                  <div className="CSPage-detailRow">
                    <span>صافي نقدية السستم:</span>
                    <strong>{editDeposit.netSystemCashIQD.toLocaleString('en-IQ')} د.ع</strong>
                  </div>
                  <div className="CSPage-fieldGroup">
                    <label className="CSPage-fieldLabel">المبلغ المسلَّم (IQD) *</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="CSPage-input"
                      value={editForm.amount}
                      onChange={(e) => setEditForm((f) => ({ ...f, amount: e.target.value }))}
                    />
                    {(parseFloat(editForm.amount) || 0) > 0 && (
                      <div className="CSPage-tafqeetPreview">{tafqeetIQD(parseFloat(editForm.amount) || 0)}</div>
                    )}
                  </div>
                  <div className="CSPage-fieldGroup">
                    <label className="CSPage-fieldLabel">رواتب موزعة مخصومة (IQD)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="CSPage-input"
                      value={editForm.salaries}
                      onChange={(e) => setEditForm((f) => ({ ...f, salaries: e.target.value }))}
                    />
                  </div>
                </>
              )}

              <div className="CSPage-fieldGroup">
                <label className="CSPage-fieldLabel">اسم الجهة / البنك *</label>
                <input
                  type="text"
                  className="CSPage-input"
                  value={editForm.bankName}
                  onChange={(e) => setEditForm((f) => ({ ...f, bankName: e.target.value }))}
                />
              </div>
              <div className="CSPage-twoCols">
                <div className="CSPage-fieldGroup">
                  <label className="CSPage-fieldLabel">
                    {editDeposit.entryType === 'salary_payout' ? 'البيان / المستلم *' : 'اسم المحصل *'}
                  </label>
                  <input
                    type="text"
                    className="CSPage-input"
                    value={editForm.collectorName}
                    onChange={(e) => setEditForm((f) => ({ ...f, collectorName: e.target.value }))}
                  />
                </div>
                {editDeposit.entryType !== 'salary_payout' && (
                  <div className="CSPage-fieldGroup">
                    <label className="CSPage-fieldLabel">هاتف المحصل</label>
                    <input
                      type="tel"
                      className="CSPage-input"
                      value={editForm.collectorPhone}
                      onChange={(e) => setEditForm((f) => ({ ...f, collectorPhone: e.target.value }))}
                    />
                  </div>
                )}
              </div>
              <div className="CSPage-fieldGroup">
                <label className="CSPage-fieldLabel">رقم الوصل / المرجع</label>
                <input
                  type="text"
                  className="CSPage-input"
                  value={editForm.receiptRef}
                  onChange={(e) => setEditForm((f) => ({ ...f, receiptRef: e.target.value }))}
                />
              </div>
              <div className="CSPage-fieldGroup">
                <label className="CSPage-fieldLabel">ملاحظات</label>
                <textarea
                  rows={2}
                  className="CSPage-textarea"
                  value={editForm.notes}
                  onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
                />
              </div>
            </div>
            <div className="CSPage-detailFooter">
              <button type="submit" className="CSPage-btnPrintBig" disabled={editSaving}>
                <CheckCircle size={16} />
                <span>{editSaving ? 'جاري الحفظ...' : 'حفظ التعديل'}</span>
              </button>
              <button
                type="button"
                className="CSPage-btnClose"
                onClick={() => setEditDeposit(null)}
                disabled={editSaving}
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Dual Receipt Print Modal */}
      <BankDepositReceiptModal
        visible={!!receiptModalDeposit}
        onClose={() => setReceiptModalDeposit(null)}
        deposit={receiptModalDeposit}
        autoPrint={false}
      />
    </div>
  );
};

export default BankDepositsPage;
