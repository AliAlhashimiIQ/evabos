import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { X, Printer, Building2 } from 'lucide-react';
import type { BankDepositRecord } from '../types/electron';
import { tafqeetIQD } from '../utils/tafqeet';
import './BankDepositReceiptModal.css';

interface BankDepositReceiptModalProps {
  visible: boolean;
  onClose: () => void;
  deposit: BankDepositRecord | null;
  autoPrint?: boolean;
}

type CopyKind = 'store' | 'collector';

const parseDate = (dateStr?: string): Date | null => {
  if (!dateStr) return null;
  let normalized = dateStr.trim();
  if (normalized.includes(' ') && !normalized.includes('T')) {
    normalized = normalized.replace(' ', 'T') + (normalized.endsWith('Z') ? '' : 'Z');
  }
  const d = new Date(normalized);
  return isNaN(d.getTime()) ? null : d;
};

const pad = (n: number) => String(n).padStart(2, '0');

const formatDate = (dateStr?: string): string => {
  const d = parseDate(dateStr);
  if (!d) return '—';
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
};

const formatDateTime = (dateStr?: string): string => {
  const d = parseDate(dateStr);
  if (!d) return '—';
  const h = d.getHours();
  const h12 = h % 12 || 12;
  return `${formatDate(dateStr)}  ${pad(h12)}:${pad(d.getMinutes())} ${h < 12 ? 'ص' : 'م'}`;
};

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const money = (n: number) => `${Math.round(n || 0).toLocaleString('en-US')} د.ع`;

const RECEIPT_CSS = `
  @page { size: 72mm auto; margin: 0; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { background: #fff; }
  body {
    font-family: Tahoma, 'Segoe UI', Arial, sans-serif;
    width: 72mm;
    padding: 2mm 3mm 0;
    font-size: 13px;
    line-height: 1.45;
    color: #000;
    font-weight: 700;
    direction: rtl;
  }
  @media screen {
    body { margin: 0 auto; padding-top: 4mm; }
  }
  .copy { width: 100%; }
  .copy + .copy { margin-top: 6mm; }
  .center { text-align: center; }
  .copy-label {
    border: 2px solid #000;
    text-align: center;
    font-size: 12px;
    font-weight: 900;
    padding: 1mm 0;
    margin-bottom: 2mm;
  }
  .store { font-size: 20px; font-weight: 900; text-align: center; }
  .title { font-size: 14px; font-weight: 900; text-align: center; margin-top: 1mm; }
  .voucher { font-size: 13px; font-weight: 900; text-align: center; margin: 1mm 0 2mm; }
  .sep { border-top: 1.5px dashed #000; margin: 2mm 0; }
  .sep-solid { border-top: 2px solid #000; margin: 2mm 0; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  td { padding: 0.6mm 0; vertical-align: top; font-size: 12.5px; word-wrap: break-word; }
  td.k { width: 42%; text-align: right; font-weight: 700; }
  td.v { width: 58%; text-align: left; font-weight: 900; }
  .sec { font-size: 12px; font-weight: 900; margin-bottom: 1mm; text-decoration: underline; }
  .total-box {
    border: 2px solid #000;
    padding: 2mm;
    margin: 2mm 0;
    text-align: center;
  }
  .total-box .lbl { font-size: 12px; font-weight: 800; }
  .total-box .amt { font-size: 22px; font-weight: 900; letter-spacing: 0.5px; }
  .words { font-size: 11.5px; font-weight: 800; text-align: center; margin-top: 1mm; }
  .status { font-size: 11.5px; text-align: center; margin: 1mm 0; }
  .notes { font-size: 11.5px; border: 1px dashed #000; padding: 1.5mm; margin: 2mm 0; word-wrap: break-word; }
  .sigs { width: 100%; margin-top: 4mm; }
  .sigs td { width: 50%; text-align: center; font-size: 11px; padding: 0 1.5mm; }
  .sig-space { height: 12mm; border-bottom: 1.5px solid #000; margin-bottom: 1mm; }
  .footer { font-size: 10.5px; text-align: center; margin-top: 3mm; }
  .feed { height: 25mm; }
`;

export const BankDepositReceiptModal: React.FC<BankDepositReceiptModalProps> = ({
  visible,
  onClose,
  deposit,
  autoPrint = false,
}) => {
  const [printers, setPrinters] = useState<Array<{ name: string; isDefault: boolean }>>([]);
  const [selectedPrinter, setSelectedPrinter] = useState<string | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [printError, setPrintError] = useState<string | null>(null);
  const [copyCount, setCopyCount] = useState<1 | 2>(2);
  const [previewCopy, setPreviewCopy] = useState<CopyKind>('store');
  const [storeName, setStoreName] = useState<string>('متجر سَنَد');

  useEffect(() => {
    if (!visible) return;
    let mounted = true;
    setPrintError(null);
    (async () => {
      try {
        if (window.evaApi?.printing?.getPrinters) {
          const list = await window.evaApi.printing.getPrinters();
          if (mounted && Array.isArray(list)) {
            setPrinters(list);
            const saved = await window.electronAPI?.getSetting?.('receipt_printer_name');
            if (saved && list.some((p) => p.name === saved)) {
              setSelectedPrinter(saved);
            } else {
              setSelectedPrinter(list.find((p) => p.isDefault)?.name ?? null);
            }
          }
        }
        const savedStore = await window.electronAPI?.getSetting?.('receipt_store_name');
        if (savedStore && mounted) setStoreName(savedStore);
      } catch (err) {
        console.error('Failed to load printers:', err);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [visible]);

  const buildCopy = useCallback(
    (kind: CopyKind, dep: BankDepositRecord): string => {
      const row = (k: string, v: string) => `<tr><td class="k">${k}</td><td class="v">${v}</td></tr>`;
      const isStore = kind === 'store';
      const isSalaryPayout = dep.entryType === 'salary_payout';
      const salaries = Number(dep.salariesIQD || 0);

      if (isSalaryPayout) {
        return `
      <div class="copy">
        <div class="copy-label">${isStore ? 'نسخة المتجر' : 'نسخة الجهة الصارفة'}</div>
        <div class="store">${escapeHtml(storeName)}</div>
        <div class="title">سند صرف وتوزيع رواتب من البنك</div>
        <div class="voucher">رقم السند: SAL-${String(dep.id).padStart(4, '0')}</div>

        <table>
          ${row('التاريخ:', formatDateTime(dep.depositDate))}
          ${row('الجهة / البنك:', escapeHtml(dep.bankName))}
          ${row('البيان / المستلم:', escapeHtml(dep.collectorName))}
          ${dep.receiptRef ? row('رقم المرجع:', escapeHtml(dep.receiptRef)) : ''}
          ${row('المسؤول:', escapeHtml(dep.cashierName || 'الإدارة'))}
        </table>

        <div class="total-box">
          <div class="lbl">مبلغ الرواتب الموزعة (مخصوم من رصيد البنك)</div>
          <div class="amt">${money(salaries)}</div>
          <div class="words">${escapeHtml(tafqeetIQD(salaries))}</div>
        </div>

        ${dep.notes ? `<div class="notes">ملاحظات: ${escapeHtml(dep.notes)}</div>` : ''}

        <table class="sigs">
          <tr>
            <td><div class="sig-space"></div>توقيع المستلم / البنك<br/>${escapeHtml(dep.collectorName)}</td>
            <td><div class="sig-space"></div>توقيع الإدارة<br/>${escapeHtml(dep.cashierName || 'الإدارة')}</td>
          </tr>
        </table>

        <div class="footer">طُبع في ${formatDateTime(new Date().toISOString())}</div>
      </div>`;
      }

      const diff = dep.remainingInSafeIQD;
      const status =
        diff > 0
          ? `متبقي بالقاصة: ${money(diff)}`
          : diff < 0
          ? `زيادة عن السستم: ${money(Math.abs(diff))}`
          : 'مطابق للسستم';

      return `
      <div class="copy">
        <div class="copy-label">${isStore ? 'نسخة المتجر' : 'نسخة المحصل'}</div>
        <div class="store">${escapeHtml(storeName)}</div>
        <div class="title">سند تسليم نقدية</div>
        <div class="voucher">رقم السند: DEP-${String(dep.id).padStart(4, '0')}</div>

        <table>
          ${row('التاريخ:', formatDateTime(dep.depositDate))}
          ${row('الفترة من:', formatDate(dep.periodStart))}
          ${row('الفترة إلى:', formatDate(dep.periodEnd))}
        </table>

        <div class="sep"></div>
        <div class="sec">بيانات الاستلام</div>
        <table>
          ${row('الجهة المحصلة:', escapeHtml(dep.bankName))}
          ${row('اسم المحصل:', escapeHtml(dep.collectorName))}
          ${dep.collectorPhone ? row('الهاتف:', escapeHtml(dep.collectorPhone)) : ''}
          ${dep.receiptRef ? row('رقم الوصل:', escapeHtml(dep.receiptRef)) : ''}
          ${row('المسلِّم:', escapeHtml(dep.cashierName || 'الإدارة'))}
        </table>

        ${
          isStore
            ? `
        <div class="sep"></div>
        <div class="sec">الحساب</div>
        <table>
          ${row('صافي المبيعات:', money(dep.systemSalesCashIQD))}
          ${dep.systemExpensesIQD > 0 ? row('المصاريف:', '- ' + money(dep.systemExpensesIQD)) : ''}
          ${row('صافي السستم:', money(dep.netSystemCashIQD))}
          ${salaries > 0 ? row('رواتب موزعة:', '- ' + money(salaries)) : ''}
        </table>`
            : ''
        }

        <div class="total-box">
          <div class="lbl">${isStore ? 'المبلغ المسلَّم' : 'المبلغ المستلم نقداً'}</div>
          <div class="amt">${money(dep.amountHandedIQD)}</div>
          <div class="words">${escapeHtml(tafqeetIQD(dep.amountHandedIQD))}</div>
        </div>

        ${isStore ? `<div class="status">${status}</div>` : ''}
        ${dep.notes ? `<div class="notes">ملاحظات: ${escapeHtml(dep.notes)}</div>` : ''}

        <table class="sigs">
          <tr>
            <td><div class="sig-space"></div>توقيع المستلم<br/>${escapeHtml(dep.collectorName)}</td>
            <td><div class="sig-space"></div>توقيع المسلِّم<br/>${escapeHtml(dep.cashierName || 'الإدارة')}</td>
          </tr>
        </table>

        <div class="footer">طُبع في ${formatDateTime(new Date().toISOString())}</div>
      </div>`;
    },
    [storeName],
  );

  const buildDocument = useCallback(
    (copies: CopyKind[], dep: BankDepositRecord, withFeed = true): string => `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head><meta charset="UTF-8" /><title>DEP-${dep.id}</title><style>${RECEIPT_CSS}</style></head>
<body>
  ${copies.map((c) => buildCopy(c, dep)).join('<div class="sep-solid"></div>')}
  ${withFeed ? '<div class="feed"></div><div class="center">.</div>' : ''}
</body>
</html>`,
    [buildCopy],
  );

  const previewHtml = useMemo(
    () => (deposit ? buildDocument([previewCopy], deposit, false) : ''),
    [deposit, previewCopy, buildDocument],
  );

  const handlePrint = useCallback(async () => {
    if (!deposit || isPrinting || !window.evaApi?.printing?.print) return;
    setIsPrinting(true);
    setPrintError(null);
    const kinds: CopyKind[] = copyCount === 2 ? ['store', 'collector'] : ['store'];
    try {
      if (selectedPrinter) {
        // One job per copy so the printer cuts between them
        for (const kind of kinds) {
          await window.evaApi.printing.print({
            html: buildDocument([kind], deposit),
            printerName: selectedPrinter,
            silent: true,
            copies: 1,
          });
        }
      } else {
        await window.evaApi.printing.print({
          html: buildDocument(kinds, deposit),
          printerName: null,
          silent: false,
          copies: 1,
        });
      }
    } catch (err: any) {
      console.error('Print failed:', err);
      setPrintError(err?.message || 'فشلت الطباعة');
    } finally {
      setIsPrinting(false);
    }
  }, [deposit, isPrinting, selectedPrinter, copyCount, buildDocument]);

  useEffect(() => {
    if (visible && autoPrint && deposit) {
      const timer = setTimeout(handlePrint, 500);
      return () => clearTimeout(timer);
    }
  }, [visible, autoPrint, deposit]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!visible || !deposit) return null;

  return (
    <div className="BankDepositModal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="BankDepositModal-container">
        <div className="BankDepositModal-header">
          <div className="BankDepositModal-titleWrap">
            <Building2 className="BankDepositModal-icon" size={22} />
            <div>
              <h3>طباعة سند تسليم النقدية</h3>
              <p>
                سند رقم DEP-{String(deposit.id).padStart(4, '0')} • {formatDateTime(deposit.depositDate)}
              </p>
            </div>
          </div>
          <button className="BankDepositModal-closeBtn" onClick={onClose} title="إغلاق">
            <X size={18} />
          </button>
        </div>

        <div className="BankDepositModal-toolbar">
          <div className="BankDepositModal-printerSelectWrap">
            <Printer size={16} />
            <select
              value={selectedPrinter || ''}
              onChange={(e) => setSelectedPrinter(e.target.value || null)}
              className="BankDepositModal-printerSelect"
            >
              <option value="">اختيار الطابعة عند الطباعة</option>
              {printers.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name} {p.isDefault ? '(الافتراضية)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="BankDepositModal-segment" role="group" aria-label="عدد النسخ">
            <button type="button" className={copyCount === 1 ? 'active' : ''} onClick={() => setCopyCount(1)}>
              نسخة واحدة
            </button>
            <button type="button" className={copyCount === 2 ? 'active' : ''} onClick={() => setCopyCount(2)}>
              نسختين
            </button>
          </div>
        </div>

        <div className="BankDepositModal-previewArea">
          {copyCount === 2 && (
            <div className="BankDepositModal-segment BankDepositModal-previewTabs">
              <button
                type="button"
                className={previewCopy === 'store' ? 'active' : ''}
                onClick={() => setPreviewCopy('store')}
              >
                نسخة المتجر
              </button>
              <button
                type="button"
                className={previewCopy === 'collector' ? 'active' : ''}
                onClick={() => setPreviewCopy('collector')}
              >
                نسخة المحصل
              </button>
            </div>
          )}
          <iframe
            title="معاينة السند"
            className="BankDepositModal-previewFrame"
            srcDoc={copyCount === 1 && deposit ? buildDocument(['store'], deposit, false) : previewHtml}
            onLoad={(e) => {
              const frame = e.currentTarget;
              const h = frame.contentDocument?.body?.scrollHeight;
              if (h) frame.style.height = `${h + 24}px`;
            }}
          />
        </div>

        {printError && <div className="BankDepositModal-error">{printError}</div>}

        <div className="BankDepositModal-footer">
          <button type="button" className="BankDepositModal-btnCancel" onClick={onClose} disabled={isPrinting}>
            إغلاق
          </button>
          <button type="button" className="BankDepositModal-btnPrint" onClick={handlePrint} disabled={isPrinting}>
            <Printer size={16} />
            <span>{isPrinting ? 'جاري الطباعة...' : copyCount === 2 ? 'طباعة نسختين' : 'طباعة'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
