import React, { useEffect, useState } from 'react';
import NumberInput from './NumberInput';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import {
  Package,
  Layers,
  Coins,
  FileText,
  Calculator,
  TrendingUp,
  Sparkles,
  Plus,
  Loader2,
} from 'lucide-react';
import Combobox from './Combobox';
import './ProductForm.css';

type Supplier = import('../types/electron').Supplier;
type ProductInput = import('../types/electron').ProductInput;

interface ProductFormProps {
  onSubmit: (payload: ProductInput & { initialStock?: number }) => Promise<void> | void;
  onCancel: () => void;
  loading?: boolean;
  existingSeasons?: string[];
}

interface FormState extends Omit<ProductInput, 'salePriceIQD' | 'purchaseCostUSD'> {
  salePriceIQD: number | string;
  purchaseCostUSD: number | string;
}

const initialState: FormState = {
  name: '',
  code: '',
  barcode: '',
  category: '',
  season: '',
  description: '',
  color: '',
  size: '',
  salePriceIQD: '',
  purchaseCostUSD: '',
  supplierId: undefined,
};

const ProductForm = ({
  onSubmit,
  onCancel,
  loading,
  existingSeasons = [],
}: ProductFormProps): JSX.Element => {
  const { token } = useAuth();
  const { t } = useLanguage();
  const [formState, setFormState] = useState<FormState>(initialState);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [exchangeRate, setExchangeRate] = useState<number>(1470);
  const [initialStockStr, setInitialStockStr] = useState('');
  const [supplierSearch, setSupplierSearch] = useState('');

  useEffect(() => {
    if (formState.supplierId) {
      const name = suppliers.find((s) => s.id === formState.supplierId)?.name ?? '';
      setSupplierSearch(name);
    } else {
      setSupplierSearch('');
    }
  }, [formState.supplierId, suppliers]);

  const handleChange =
    (field: keyof FormState) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const value = event.target.value;
      setFormState((prev) => ({
        ...prev,
        [field]: field === 'supplierId' ? (value ? Number(value) : undefined) : value,
      }));
    };

  useEffect(() => {
    const loadSuppliers = async () => {
      if (!window.evaApi || !token) return;
      try {
        const response = await window.evaApi.suppliers.list(token);
        setSuppliers(response);
      } catch (err) {
        console.error('Failed to load suppliers', err);
      }
    };

    const loadExchangeRate = async () => {
      if (!window.evaApi || !token) return;
      try {
        const response = await window.evaApi.exchangeRates.getCurrent();
        if (response.currentRate) {
          setExchangeRate(response.currentRate.rate);
        }
      } catch (err) {
        console.error('Failed to load exchange rate', err);
      }
    };

    if (token) {
      loadSuppliers();
      loadExchangeRate();
    }
  }, [token]);

  // Real-time Profit Calculation
  const calculateProfitMargin = (): {
    margin: number;
    profitIQD: number;
    profitUSD: number;
    multiplier: number;
  } | null => {
    const purchaseCostUSD = Number(formState.purchaseCostUSD);
    const salePriceIQD = Number(formState.salePriceIQD);

    if (!purchaseCostUSD || purchaseCostUSD <= 0 || !salePriceIQD || salePriceIQD <= 0) {
      return null;
    }

    const costIQD = purchaseCostUSD * exchangeRate;
    const profitIQD = salePriceIQD - costIQD;
    const profitUSD = profitIQD / exchangeRate;
    const margin = (profitIQD / costIQD) * 100;
    const multiplier = salePriceIQD / costIQD;

    return { margin, profitIQD, profitUSD, multiplier };
  };

  const profitInfo = calculateProfitMargin();

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!formState.name.trim()) {
      setFormError(t('nameRequired') || 'اسم المنتج مطلوب');
      return;
    }

    const salePriceIQD = Number(formState.salePriceIQD);
    const purchaseCostUSD = Number(formState.purchaseCostUSD);

    if (!Number.isFinite(salePriceIQD) || salePriceIQD <= 0) {
      setFormError(t('pricePositive') || 'يجب تحديد سعر بيع صحيح أكبر من صفر');
      return;
    }

    try {
      setFormError(null);
      const selectedSupplier = suppliers.find((s) => s.name === supplierSearch);
      const payload: ProductInput & { initialStock?: number } = {
        ...formState,
        supplierId: selectedSupplier ? selectedSupplier.id : undefined,
        salePriceIQD,
        purchaseCostUSD: Number.isFinite(purchaseCostUSD) ? purchaseCostUSD : 0,
        initialStock: Number(initialStockStr) || 0,
      };

      await onSubmit(payload);
      setFormState(initialState);
      setSupplierSearch('');
      setInitialStockStr('');
    } catch (error) {
      setFormError(error instanceof Error ? error.message : t('failedToCreateProduct'));
    }
  };

  const costUSDNumber = Number(formState.purchaseCostUSD);
  const costIQDEquivalent =
    costUSDNumber > 0 ? (costUSDNumber * exchangeRate).toLocaleString('en-IQ', { maximumFractionDigits: 0 }) : null;

  return (
    <form className="ProductForm" onSubmit={handleSubmit} dir="rtl">
      {formError && <div className="ProductForm-alert">{formError}</div>}

      <div className="ProductForm-scrollArea">
        {/* 1. Basic Product Information */}
        <div className="ProductForm-section">
          <div className="ProductForm-sectionHeader">
            <Package size={16} className="ProductForm-sectionIcon" />
            <span>{t('basicInfo')}</span>
          </div>

          <div className="ProductForm-grid">
            {/* Product Name */}
            <div className="ProductForm-field">
              <label>
                {t('productName')}
                <span className="required">*</span>
              </label>
              <input
                type="text"
                className="ProductForm-input"
                value={formState.name}
                onChange={handleChange('name')}
                placeholder="اسم المنتج أو الموديل..."
                required
                autoFocus
              />
            </div>

            {/* Category */}
            <div className="ProductForm-field">
              <label>{t('category')}</label>
              <input
                type="text"
                className="ProductForm-input"
                value={formState.category ?? ''}
                onChange={handleChange('category')}
                placeholder="أطقم، فساتين، بنطلون..."
              />
            </div>

            {/* Season */}
            <div className="ProductForm-field">
              <label>{t('season')}</label>
              <Combobox
                value={formState.season ?? ''}
                onChange={(value) => setFormState((prev) => ({ ...prev, season: value }))}
                options={existingSeasons}
                placeholder="صيف 2026، شتاء 2026..."
              />
            </div>

            {/* Supplier */}
            <div className="ProductForm-field">
              <label>{t('supplier')}</label>
              <Combobox
                value={supplierSearch}
                onChange={(val) => setSupplierSearch(val)}
                options={suppliers.map((s) => s.name)}
                placeholder={t('selectSupplier') || 'اختر مورد أو اكتب اسمه'}
              />
            </div>
          </div>
        </div>

        {/* 2. Variant & Codes Specifications */}
        <div className="ProductForm-section">
          <div className="ProductForm-sectionHeader">
            <Layers size={16} className="ProductForm-sectionIcon" />
            <span>{t('variantInformation')}</span>
          </div>

          <div className="ProductForm-grid">
            {/* SKU */}
            <div className="ProductForm-field">
              <label>
                {t('sku')}
                <span className="ProductForm-fieldHint">({t('autoGenerated') || 'تلقائي'})</span>
              </label>
              <input
                type="text"
                className="ProductForm-input mono"
                value={formState.code ?? ''}
                onChange={handleChange('code')}
                placeholder="تلقائي (مثل: EVA-22XX)"
                dir="ltr"
              />
            </div>

            {/* Barcode */}
            <div className="ProductForm-field">
              <label>
                {t('barcodeEAN')}
                <span className="ProductForm-fieldHint">({t('autoGenerated') || 'تلقائي'})</span>
              </label>
              <input
                type="text"
                className="ProductForm-input mono"
                value={formState.barcode ?? ''}
                onChange={handleChange('barcode')}
                placeholder="امسح الباركود أو اتركه للتوليد"
                dir="ltr"
              />
            </div>

            {/* Color */}
            <div className="ProductForm-field">
              <label>{t('color')}</label>
              <input
                type="text"
                className="ProductForm-input"
                value={formState.color ?? ''}
                onChange={handleChange('color')}
                placeholder="أسود، أزرق، بيج..."
              />
            </div>

            {/* Size */}
            <div className="ProductForm-field">
              <label>{t('size')}</label>
              <input
                type="text"
                className="ProductForm-input"
                value={formState.size ?? ''}
                onChange={handleChange('size')}
                placeholder="S, M, L, XL, 42..."
              />
            </div>
          </div>
        </div>

        {/* 3. Pricing, Stock & Live Profit Margin */}
        <div className="ProductForm-section">
          <div className="ProductForm-sectionHeader">
            <Coins size={16} className="ProductForm-sectionIcon" />
            <span>{t('pricingAndCosts') || 'التسعير والمخزون'}</span>
          </div>

          <div className="ProductForm-pricingGrid">
            {/* Selling Price */}
            <div className="ProductForm-field">
              <label>
                {t('sellingPriceIQD')}
                <span className="required">*</span>
              </label>
              <div className="ProductForm-inputWithBadge">
                <NumberInput
                  className="ProductForm-input primary-highlight"
                  min="0"
                  step="250"
                  value={formState.salePriceIQD}
                  onChange={handleChange('salePriceIQD')}
                  placeholder="0"
                  required
                />
                <span className="ProductForm-badge">IQD</span>
              </div>
            </div>

            {/* Cost USD */}
            <div className="ProductForm-field">
              <label>
                {t('costUSD') || 'التكلفة (USD)'}
                {costIQDEquivalent && (
                  <span className="ProductForm-costConvert">≈ {costIQDEquivalent} IQD</span>
                )}
              </label>
              <div className="ProductForm-inputWithBadge">
                <NumberInput
                  className="ProductForm-input"
                  min="0"
                  step="0.01"
                  value={formState.purchaseCostUSD}
                  onChange={handleChange('purchaseCostUSD')}
                  placeholder="0.00"
                />
                <span className="ProductForm-badge">USD</span>
              </div>
            </div>

            {/* Initial Stock */}
            <div className="ProductForm-field">
              <label>{t('initialStock')}</label>
              <div className="ProductForm-inputWithBadge">
                <NumberInput
                  className="ProductForm-input"
                  min="0"
                  value={initialStockStr}
                  onChange={(e) => setInitialStockStr(e.target.value)}
                  placeholder="0"
                />
                <span className="ProductForm-badge">{t('items') || 'قطعة'}</span>
              </div>
            </div>
          </div>

          {/* Live Profit Margin Bar */}
          {profitInfo ? (
            <div className="ProductForm-profitBar">
              <div className="ProductForm-profitHeader">
                <Calculator size={14} className="ProductForm-profitIcon" />
                <span>{t('profitMarginCalculator')}</span>
              </div>
              <div className="ProductForm-profitMetrics">
                <div className="ProductForm-metric">
                  <span className="ProductForm-metricLabel">{t('markup')}</span>
                  <span
                    className={`ProductForm-metricValue ${
                      profitInfo.margin >= 0 ? 'positive' : 'negative'
                    }`}
                  >
                    <TrendingUp size={13} />
                    <span>{profitInfo.margin.toFixed(1)}%</span>
                  </span>
                </div>

                <div className="ProductForm-metric">
                  <span className="ProductForm-metricLabel">{t('profitAmount') || 'صافي الربح'}</span>
                  <span
                    className={`ProductForm-metricValue ${
                      profitInfo.profitIQD >= 0 ? 'positive' : 'negative'
                    }`}
                  >
                    {profitInfo.profitIQD.toLocaleString('en-IQ')} IQD
                    <small>(${profitInfo.profitUSD.toFixed(2)})</small>
                  </span>
                </div>

                <div className="ProductForm-metric">
                  <span className="ProductForm-metricLabel">{t('multiplier')}</span>
                  <span className="ProductForm-metricValue">{profitInfo.multiplier.toFixed(2)}x</span>
                </div>

                <div className="ProductForm-metric">
                  <span className="ProductForm-metricLabel">سعر الصرف المعتمد</span>
                  <span className="ProductForm-metricValue muted">1$ = {exchangeRate} IQD</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="ProductForm-profitHint">
              <Sparkles size={14} />
              <span>أدخل سعر البيع وتكلفة الشراء لاحتساب هامش وصافي الربح والمضاعف تلقائياً.</span>
            </div>
          )}
        </div>

        {/* 4. Optional Description */}
        <div className="ProductForm-section">
          <div className="ProductForm-sectionHeader">
            <FileText size={16} className="ProductForm-sectionIcon" />
            <span>{t('description')}</span>
            <span className="ProductForm-fieldHint">({t('optional') || 'اختياري'})</span>
          </div>
          <div className="ProductForm-field full-width">
            <input
              type="text"
              className="ProductForm-input"
              value={formState.description ?? ''}
              onChange={handleChange('description')}
              placeholder={t('optionalDetails') || 'ملاحظات إضافية حول القماش أو الموديل...'}
            />
          </div>
        </div>
      </div>

      {/* Sticky Actions Footer */}
      <div className="ProductForm-actions">
        <button
          type="button"
          onClick={onCancel}
          className="ProductForm-btn secondary"
          disabled={loading}
        >
          {t('cancel')}
        </button>
        <button
          type="submit"
          className="ProductForm-btn primary"
          disabled={loading}
        >
          {loading ? (
            <>
              <Loader2 size={16} className="spinning" />
              <span>{t('saving')}</span>
            </>
          ) : (
            <>
              <Plus size={16} />
              <span>{t('saveProduct')}</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
};

export default ProductForm;
