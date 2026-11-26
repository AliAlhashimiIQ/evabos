import React, { useState } from 'react';
import {
  SlidersHorizontal,
  X,
  Plus,
  Minus,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Package,
  Boxes,
  FileText,
  Loader2,
  PackageCheck,
} from 'lucide-react';
import { Product } from '../types/electron';
import { useLanguage } from '../contexts/LanguageContext';
import PortalModal from './PortalModal';
import './InventoryAdjustModal.css';

interface InventoryAdjustModalProps {
  variant: Product;
  onClose: () => void;
  onSubmit: (payload: {
    variantId: number;
    deltaQuantity: number;
    reason: string;
    note?: string;
  }) => Promise<void>;
}

type AdjustMode = 'delta' | 'final';

const InventoryAdjustModal = ({
  variant,
  onClose,
  onSubmit,
}: InventoryAdjustModalProps): JSX.Element => {
  const { t, language, isRTL } = useLanguage();
  const isRtl = isRTL ?? language === 'ar';

  const currentStock = Number(variant.stockOnHand) || 0;

  // Adjustment mode: 'delta' (+5 / -2) or 'final' (exact count, e.g. set to 20)
  const [mode, setMode] = useState<AdjustMode>('delta');
  const [inputValue, setInputValue] = useState<string>('');
  const [reason, setReason] = useState<string>('manual_adjustment');
  const [note, setNote] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  // Derive the active delta and projected stock
  const numericInput = inputValue.trim() === '' ? 0 : Number(inputValue);
  const isInputValidNumber = !isNaN(numericInput);

  let deltaQuantity = 0;
  if (isInputValidNumber && inputValue.trim() !== '') {
    if (mode === 'delta') {
      deltaQuantity = numericInput;
    } else {
      deltaQuantity = numericInput - currentStock;
    }
  }

  const projectedStock = currentStock + deltaQuantity;
  const isZeroDelta = deltaQuantity === 0;
  const willBeNegative = projectedStock < 0;

  // Mode switch handlers
  const handleSwitchMode = (newMode: AdjustMode) => {
    if (newMode === mode) return;
    setMode(newMode);
    if (newMode === 'final') {
      setInputValue(String(currentStock + deltaQuantity));
    } else {
      setInputValue(deltaQuantity !== 0 ? (deltaQuantity > 0 ? `+${deltaQuantity}` : String(deltaQuantity)) : '');
    }
  };

  // Quick preset adjusters
  const handleApplyDeltaStep = (step: number) => {
    if (mode === 'delta') {
      const currentVal = isInputValidNumber ? numericInput : 0;
      const nextVal = currentVal + step;
      setInputValue(nextVal > 0 ? `+${nextVal}` : String(nextVal));
    } else {
      const currentTarget = isInputValidNumber ? numericInput : currentStock;
      const nextTarget = Math.max(0, currentTarget + step);
      setInputValue(String(nextTarget));
    }
  };

  const handleInputChange = (raw: string) => {
    setError(null);
    setInputValue(raw);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!isInputValidNumber || isZeroDelta) {
      setError(isRtl ? 'يرجى إدخال كمية تعديل صالحة وغير صفرية' : 'Please enter a valid non-zero adjustment quantity');
      return;
    }

    try {
      setError(null);
      setLoading(true);
      await onSubmit({
        variantId: variant.id,
        deltaQuantity,
        reason,
        note: note.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('failedToAdjustStock') || (isRtl ? 'فشل تعديل المخزون.' : 'Failed to adjust stock.'));
    } finally {
      setLoading(false);
    }
  };

  // Format variant pills cleanly
  const variantAttributes: { label?: string; val: string }[] = [];
  if (variant.sku) variantAttributes.push({ label: 'SKU', val: variant.sku });
  if (variant.color) variantAttributes.push({ label: isRtl ? 'اللون' : 'Color', val: variant.color });
  if (variant.size) variantAttributes.push({ label: isRtl ? 'المقاس' : 'Size', val: variant.size });
  if (variant.category) variantAttributes.push({ val: variant.category });

  // Localized texts guaranteed never to show camelCase keys
  const txt = {
    title: t('adjustStock') || (isRtl ? 'تعديل المخزون' : 'Adjust Stock'),
    currentStock: t('currentStock') || (isRtl ? 'المخزون الحالي' : 'Current Stock'),
    stockAfterAdjustment: t('stockAfterAdjustment') || (isRtl ? 'بعد التعديل' : 'After Adjustment'),
    pieces: t('pieces') || (isRtl ? 'قطعة' : 'pieces'),
    deltaAdjustment: t('deltaAdjustment') || (isRtl ? 'فارق الكمية (+ / -)' : 'Quantity Delta (+ / -)'),
    directCount: t('directCount') || (isRtl ? 'الجرد الفعلي المباشر' : 'Direct Shelf Count'),
    quickAdjust: t('quickAdjust') || (isRtl ? 'تعديل سريع:' : 'Quick:'),
    quantityChange: isRtl ? 'كمية التعديل (مثال: +5 أو -2)' : 'Adjustment Quantity (e.g. +5 or -2)',
    exactShelfCount: isRtl ? 'العدد الفعلي على الرف' : 'Exact Count on Shelf',
    reason: t('reason') || (isRtl ? 'السبب' : 'Reason'),
    manualAdjustment: t('manualAdjustment') || (isRtl ? 'تعديل يدوي' : 'Manual Adjustment'),
    damageLoss: t('damageLoss') || (isRtl ? 'تالف أو مفقود' : 'Damage / Loss'),
    foundStock: t('foundStock') || (isRtl ? 'بضاعة واردة إضافية' : 'Found / Extra Stock'),
    correction: t('correction') || (isRtl ? 'تصحيح جرد مخزني' : 'Inventory Correction'),
    supplierReturn: t('supplierReturn') || (isRtl ? 'إرجاع للمورد' : 'Supplier Return'),
    description: t('description') || (isRtl ? 'الوصف' : 'Description'),
    optionalDetails: t('optionalDetails') || (isRtl ? 'ملاحظات إضافية (اختياري)...' : 'Optional notes...'),
    cancel: t('cancel') || (isRtl ? 'إلغاء' : 'Cancel'),
    applyAdjustment: t('applyAdjustment') || (isRtl ? 'تطبيق التعديل' : 'Apply Adjustment'),
    saving: t('saving') || (isRtl ? 'جاري الحفظ...' : 'Saving...'),
    stockWillBeNegative: t('stockWillBeNegative') || (isRtl ? 'تنبيه: سيصبح المخزون بالسالب بعد حفظ هذا التعديل' : 'Warning: Stock will become negative after saving'),
  };

  return (
    <PortalModal onClose={onClose} className="InventoryAdjustModal-portal">
      <div className="InventoryAdjustModal-card" dir={isRtl ? 'rtl' : 'ltr'}>
        {/* Header */}
        <header className="InventoryAdjustModal-header">
          <div className="InventoryAdjustModal-headerMain">
            <div className="InventoryAdjustModal-iconWrap">
              <SlidersHorizontal size={20} />
            </div>
            <div className="InventoryAdjustModal-titles">
              <h3 className="InventoryAdjustModal-title">{txt.title}</h3>
              <div className="InventoryAdjustModal-productMeta">
                <span className="InventoryAdjustModal-productName">{variant.productName}</span>
                {variantAttributes.length > 0 && (
                  <div className="InventoryAdjustModal-pillList">
                    {variantAttributes.map((attr, idx) => (
                      <span key={idx} className="InventoryAdjustModal-pill">
                        {attr.label ? `${attr.label}: ${attr.val}` : attr.val}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="InventoryAdjustModal-closeBtn"
            onClick={onClose}
            aria-label="إغلاق"
            title="إغلاق"
          >
            <X size={18} />
          </button>
        </header>

        {/* Live Calculation Hero Card */}
        <section className="InventoryAdjustModal-calcHero">
          <div className="InventoryAdjustModal-calcItem">
            <span className="InventoryAdjustModal-calcLabel">
              <Boxes size={13} />
              {txt.currentStock}
            </span>
            <span className="InventoryAdjustModal-calcValue neutral">
              {currentStock}
              <small>{txt.pieces}</small>
            </span>
          </div>

          <div className="InventoryAdjustModal-calcSeparator">
            <div
              className={`InventoryAdjustModal-calcDeltaBadge ${
                deltaQuantity > 0 ? 'positive' : deltaQuantity < 0 ? 'negative' : 'neutral'
              }`}
            >
              {deltaQuantity > 0 ? (
                <>
                  <Plus size={13} />
                  <span>{deltaQuantity}</span>
                </>
              ) : deltaQuantity < 0 ? (
                <>
                  <Minus size={13} />
                  <span>{Math.abs(deltaQuantity)}</span>
                </>
              ) : (
                <span>0</span>
              )}
            </div>
            <ArrowRight size={14} className="InventoryAdjustModal-calcArrow" />
          </div>

          <div
            className={`InventoryAdjustModal-calcItem highlight ${
              willBeNegative ? 'warn' : deltaQuantity !== 0 ? 'active' : ''
            }`}
          >
            <span className="InventoryAdjustModal-calcLabel">
              <Package size={13} />
              {txt.stockAfterAdjustment}
            </span>
            <span
              className={`InventoryAdjustModal-calcValue ${
                willBeNegative ? 'danger' : deltaQuantity !== 0 ? 'accent' : 'neutral'
              }`}
            >
              {isInputValidNumber ? projectedStock : currentStock}
              <small>{txt.pieces}</small>
            </span>
          </div>
        </section>

        {willBeNegative && (
          <div className="InventoryAdjustModal-warnBanner">
            <AlertTriangle size={15} />
            <span>{txt.stockWillBeNegative}</span>
          </div>
        )}

        {error && (
          <div className="InventoryAdjustModal-alert">
            <AlertTriangle size={15} />
            <span>{error}</span>
          </div>
        )}

        {/* Form Body */}
        <form className="InventoryAdjustModal-form" onSubmit={handleSubmit}>
          {/* Mode Switch Tabs */}
          <div className="InventoryAdjustModal-modeTabs">
            <button
              type="button"
              className={`InventoryAdjustModal-modeTab ${mode === 'delta' ? 'active' : ''}`}
              onClick={() => handleSwitchMode('delta')}
            >
              <Plus size={14} />
              <span>{txt.deltaAdjustment}</span>
            </button>
            <button
              type="button"
              className={`InventoryAdjustModal-modeTab ${mode === 'final' ? 'active' : ''}`}
              onClick={() => handleSwitchMode('final')}
            >
              <PackageCheck size={14} />
              <span>{txt.directCount}</span>
            </button>
          </div>

          {/* Stepper Input & Preset Chips */}
          <div className="InventoryAdjustModal-field">
            <label className="InventoryAdjustModal-fieldLabel">
              {mode === 'delta' ? txt.quantityChange : txt.exactShelfCount}
            </label>

            <div className="InventoryAdjustModal-inputRow">
              <button
                type="button"
                className="InventoryAdjustModal-stepBtn minus"
                onClick={() => handleApplyDeltaStep(-1)}
                title="خصم 1"
              >
                <Minus size={16} />
              </button>

              <input
                type="text"
                inputMode="text"
                autoFocus
                className="InventoryAdjustModal-input"
                value={inputValue}
                onChange={(e) => handleInputChange(e.target.value)}
                placeholder={mode === 'delta' ? '+5 أو -2' : String(currentStock)}
                required
              />

              <button
                type="button"
                className="InventoryAdjustModal-stepBtn plus"
                onClick={() => handleApplyDeltaStep(1)}
                title="إضافة 1"
              >
                <Plus size={16} />
              </button>
            </div>

            {/* Quick preset chips */}
            <div className="InventoryAdjustModal-chipsBar">
              <span className="InventoryAdjustModal-chipsHint">{txt.quickAdjust}</span>
              <div className="InventoryAdjustModal-chips">
                <button
                  type="button"
                  className="InventoryAdjustModal-chip add"
                  onClick={() => handleApplyDeltaStep(1)}
                >
                  +1
                </button>
                <button
                  type="button"
                  className="InventoryAdjustModal-chip add"
                  onClick={() => handleApplyDeltaStep(5)}
                >
                  +5
                </button>
                <button
                  type="button"
                  className="InventoryAdjustModal-chip add"
                  onClick={() => handleApplyDeltaStep(10)}
                >
                  +10
                </button>
                <button
                  type="button"
                  className="InventoryAdjustModal-chip add"
                  onClick={() => handleApplyDeltaStep(25)}
                >
                  +25
                </button>
                <span className="InventoryAdjustModal-chipsDivider" />
                <button
                  type="button"
                  className="InventoryAdjustModal-chip sub"
                  onClick={() => handleApplyDeltaStep(-1)}
                >
                  -1
                </button>
                <button
                  type="button"
                  className="InventoryAdjustModal-chip sub"
                  onClick={() => handleApplyDeltaStep(-5)}
                >
                  -5
                </button>
                <button
                  type="button"
                  className="InventoryAdjustModal-chip sub"
                  onClick={() => handleApplyDeltaStep(-10)}
                >
                  -10
                </button>
              </div>
            </div>
          </div>

          {/* Reason Selector */}
          <div className="InventoryAdjustModal-field">
            <label className="InventoryAdjustModal-fieldLabel">
              {txt.reason}
            </label>
            <div className="InventoryAdjustModal-selectWrap">
              <select
                className="InventoryAdjustModal-select"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              >
                <option value="manual_adjustment">{txt.manualAdjustment}</option>
                <option value="damage_loss">{txt.damageLoss}</option>
                <option value="found_stock">{txt.foundStock}</option>
                <option value="correction">{txt.correction}</option>
                <option value="supplier_return">{txt.supplierReturn}</option>
              </select>
            </div>
          </div>

          {/* Description Textarea */}
          <div className="InventoryAdjustModal-field">
            <label className="InventoryAdjustModal-fieldLabel">
              <FileText size={13} />
              {txt.description}
            </label>
            <textarea
              className="InventoryAdjustModal-textarea"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={2}
              placeholder={txt.optionalDetails}
            />
          </div>

          {/* Footer Actions */}
          <div className="InventoryAdjustModal-actions">
            <button
              type="button"
              onClick={onClose}
              className="InventoryAdjustModal-btn secondary"
              disabled={loading}
            >
              {txt.cancel}
            </button>
            <button
              type="submit"
              className="InventoryAdjustModal-btn primary"
              disabled={loading || isZeroDelta || !isInputValidNumber}
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="InventoryAdjustModal-spin" />
                  <span>{txt.saving}</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={16} />
                  <span>{txt.applyAdjustment}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </PortalModal>
  );
};

export default InventoryAdjustModal;
