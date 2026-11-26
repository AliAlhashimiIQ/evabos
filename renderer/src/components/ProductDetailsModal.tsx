import { useState, useEffect } from 'react';
import {
  X,
  Tag,
  Package,
  Layers,
  DollarSign,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  TrendingUp,
  Boxes,
  Calendar,
  Truck,
  Hash,
} from 'lucide-react';
import BarcodeLabelModal from './BarcodeLabelModal';
import './ProductDetailsModal.css';
import PortalModal from './PortalModal';
import { useLanguage } from '../contexts/LanguageContext';

type Product = import('../types/electron').Product;

interface ProductDetailsModalProps {
  product: Product;
  onClose: () => void;
}

const ProductDetailsModal = ({ product, onClose }: ProductDetailsModalProps): JSX.Element => {
  const { t } = useLanguage();
  const [showLabelModal, setShowLabelModal] = useState(false);
  const [exchangeRate, setExchangeRate] = useState<number>(1500);
  const [profitMargin, setProfitMargin] = useState<string>('—');
  const [profitAmountIQD, setProfitAmountIQD] = useState<string>('—');
  const [copiedKey, setCopiedKey] = useState<'sku' | 'barcode' | null>(null);

  useEffect(() => {
    const loadRate = async () => {
      if (!window.evaApi) return;
      try {
        const rateResponse = await window.evaApi.exchangeRates.getCurrent();
        const rate = rateResponse.currentRate?.rate || 1500;
        setExchangeRate(rate);

        if (product.avgCostUSD > 0) {
          const margin = (
            ((product.salePriceIQD / rate - product.avgCostUSD) / product.avgCostUSD) *
            100
          ).toFixed(1);
          setProfitMargin(`${margin}%`);
          const profit = product.salePriceIQD - product.avgCostUSD * rate;
          setProfitAmountIQD(
            profit.toLocaleString('en-IQ', { maximumFractionDigits: 0 }) + ' IQD'
          );
        }
      } catch {
        // Keep default
      }
    };
    loadRate();
  }, [product]);

  const handleCopy = (text: string | null | undefined, key: 'sku' | 'barcode') => {
    if (!text || text === '—') return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1500);
  };

  const productName = product.productName || product.name || t('unnamedProduct') || 'منتج';
  const categoryName = product.category?.trim() || t('uncategorized') || 'غير مصنف';
  const seasonName = product.season?.trim() || t('notSpecified') || 'غير محدد';
  const supplierName = product.supplierName?.trim() || t('notSpecified') || 'غير محدد';
  const colorName = product.color?.trim();
  const sizeName = product.size?.trim();

  // Stock status logic
  const isOutOfStock = product.stockOnHand <= 0;
  const isLowStock = product.stockOnHand > 0 && product.stockOnHand <= 5;

  return (
    <PortalModal onClose={onClose}>
      <div className="ProductDetailsModal-content" dir="rtl">
        {/* Header */}
        <div className="ProductDetailsModal-header">
          <div className="ProductDetailsModal-titleGroup">
            <div className="ProductDetailsModal-iconWrapper">
              <Package size={20} />
            </div>
            <h2>{t('productDetails')}</h2>
          </div>
          <button
            className="ProductDetailsModal-close"
            onClick={onClose}
            aria-label={t('close')}
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="ProductDetailsModal-body">
          {/* 1. Hero Identity Card */}
          <div className="ProductDetailsModal-hero">
            <div className="ProductDetailsModal-heroMain">
              <div className="ProductDetailsModal-heroTitleWrapper">
                <h3 className="ProductDetailsModal-heroTitle">{productName}</h3>
                <span
                  className={`ProductDetailsModal-statusBadge ${
                    product.isActive ? 'active' : 'inactive'
                  }`}
                >
                  {product.isActive ? (
                    <>
                      <CheckCircle2 size={13} />
                      <span>{t('active') || 'نشط'}</span>
                    </>
                  ) : (
                    <>
                      <AlertCircle size={13} />
                      <span>{t('inactive') || 'معطل'}</span>
                    </>
                  )}
                </span>
              </div>
            </div>

            {/* Quick Metadata Chips */}
            <div className="ProductDetailsModal-heroChips">
              <div className="ProductDetailsModal-chip">
                <Tag size={13} className="ProductDetailsModal-chipIcon" />
                <span className="ProductDetailsModal-chipLabel">{t('category')}:</span>
                <span className="ProductDetailsModal-chipValue">{categoryName}</span>
              </div>

              <div className="ProductDetailsModal-chip">
                <Calendar size={13} className="ProductDetailsModal-chipIcon" />
                <span className="ProductDetailsModal-chipLabel">{t('season')}:</span>
                <span className="ProductDetailsModal-chipValue" dir="auto">
                  {seasonName}
                </span>
              </div>

              <div className="ProductDetailsModal-chip">
                <Truck size={13} className="ProductDetailsModal-chipIcon" />
                <span className="ProductDetailsModal-chipLabel">{t('supplier')}:</span>
                <span className="ProductDetailsModal-chipValue" dir="auto">
                  {supplierName}
                </span>
              </div>
            </div>
          </div>

          {/* 2. Variant & Codes Section */}
          <div className="ProductDetailsModal-section">
            <div className="ProductDetailsModal-sectionHeader">
              <Layers size={16} className="ProductDetailsModal-sectionIcon" />
              <span>{t('variantInformation')}</span>
            </div>

            <div className="ProductDetailsModal-specGrid">
              {/* SKU */}
              <div className="ProductDetailsModal-specCard">
                <div className="ProductDetailsModal-specTop">
                  <span className="ProductDetailsModal-specLabel">
                    <Hash size={13} />
                    <span>{t('sku')}</span>
                  </span>
                  {product.sku && (
                    <button
                      type="button"
                      className="ProductDetailsModal-copyBtn"
                      onClick={() => handleCopy(product.sku, 'sku')}
                      title={t('copy')}
                    >
                      {copiedKey === 'sku' ? (
                        <>
                          <Check size={12} className="copied" />
                          <span className="copied-text">{t('copied')}</span>
                        </>
                      ) : (
                        <Copy size={12} />
                      )}
                    </button>
                  )}
                </div>
                <div className="ProductDetailsModal-specValue mono" dir="ltr">
                  {product.sku || '—'}
                </div>
              </div>

              {/* Barcode */}
              <div className="ProductDetailsModal-specCard">
                <div className="ProductDetailsModal-specTop">
                  <span className="ProductDetailsModal-specLabel">
                    <Tag size={13} />
                    <span>{t('barcodeEAN')}</span>
                  </span>
                  {product.barcode && (
                    <button
                      type="button"
                      className="ProductDetailsModal-copyBtn"
                      onClick={() => handleCopy(product.barcode, 'barcode')}
                      title={t('copy')}
                    >
                      {copiedKey === 'barcode' ? (
                        <>
                          <Check size={12} className="copied" />
                          <span className="copied-text">{t('copied')}</span>
                        </>
                      ) : (
                        <Copy size={12} />
                      )}
                    </button>
                  )}
                </div>
                <div
                  className={`ProductDetailsModal-specValue mono ${
                    !product.barcode ? 'is-empty' : ''
                  }`}
                  dir="ltr"
                >
                  {product.barcode || t('notAssigned')}
                </div>
              </div>

              {/* Color */}
              <div className="ProductDetailsModal-specCard">
                <div className="ProductDetailsModal-specTop">
                  <span className="ProductDetailsModal-specLabel">{t('color')}</span>
                </div>
                <div
                  className={`ProductDetailsModal-specValue ${
                    !colorName ? 'is-empty' : ''
                  }`}
                >
                  {colorName ? (
                    <span className="ProductDetailsModal-pill">{colorName}</span>
                  ) : (
                    '—'
                  )}
                </div>
              </div>

              {/* Size */}
              <div className="ProductDetailsModal-specCard">
                <div className="ProductDetailsModal-specTop">
                  <span className="ProductDetailsModal-specLabel">{t('size')}</span>
                </div>
                <div
                  className={`ProductDetailsModal-specValue ${
                    !sizeName ? 'is-empty' : ''
                  }`}
                >
                  {sizeName ? (
                    <span className="ProductDetailsModal-pill">{sizeName}</span>
                  ) : (
                    '—'
                  )}
                </div>
              </div>
            </div>

            {/* Inventory Status Bar */}
            <div
              className={`ProductDetailsModal-inventoryCard ${
                isOutOfStock ? 'out' : isLowStock ? 'low' : 'available'
              }`}
            >
              <div className="ProductDetailsModal-invLeft">
                <div className="ProductDetailsModal-invIcon">
                  <Boxes size={18} />
                </div>
                <div className="ProductDetailsModal-invMeta">
                  <span className="ProductDetailsModal-invLabel">
                    {t('stockOnHand')}
                  </span>
                  <span className="ProductDetailsModal-invCount">
                    {product.stockOnHand.toLocaleString('en-IQ')}{' '}
                    <small>{t('items') || 'قطعة'}</small>
                  </span>
                </div>
              </div>

              <div className="ProductDetailsModal-invBadge">
                {isOutOfStock ? (
                  <span className="ProductDetailsModal-stockTag out">
                    <AlertCircle size={13} />
                    <span>{t('stockOutOfStock')}</span>
                  </span>
                ) : isLowStock ? (
                  <span className="ProductDetailsModal-stockTag low">
                    <AlertCircle size={13} />
                    <span>{t('stockLowStock')}</span>
                  </span>
                ) : (
                  <span className="ProductDetailsModal-stockTag available">
                    <CheckCircle2 size={13} />
                    <span>{t('stockInStock')}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 3. Pricing & Financial Margins */}
          <div className="ProductDetailsModal-section">
            <div className="ProductDetailsModal-sectionHeader">
              <DollarSign size={16} className="ProductDetailsModal-sectionIcon" />
              <span>{t('pricingAndCosts')}</span>
            </div>

            <div className="ProductDetailsModal-financialGrid">
              {/* Selling Price */}
              <div className="ProductDetailsModal-finCard highlight">
                <span className="ProductDetailsModal-finLabel">
                  {t('sellingPriceIQD')}
                </span>
                <div className="ProductDetailsModal-finValue primary">
                  {product.salePriceIQD.toLocaleString('en-IQ')}
                  <span className="ProductDetailsModal-finCurrency">IQD</span>
                </div>
                <span className="ProductDetailsModal-finSub">
                  {t('price') || 'سعر البيع المعتمد'}
                </span>
              </div>

              {/* Cost USD */}
              <div className="ProductDetailsModal-finCard">
                <span className="ProductDetailsModal-finLabel">
                  {t('avgCostUSDTitle')}
                </span>
                <div className="ProductDetailsModal-finValue">
                  ${product.avgCostUSD.toFixed(2)}
                  <span className="ProductDetailsModal-finCurrency">USD</span>
                </div>
                <span className="ProductDetailsModal-finSub">
                  ≈{' '}
                  {(product.avgCostUSD * exchangeRate).toLocaleString('en-IQ', {
                    maximumFractionDigits: 0,
                  })}{' '}
                  IQD
                </span>
              </div>

              {/* Markup % */}
              <div className="ProductDetailsModal-finCard">
                <span className="ProductDetailsModal-finLabel">{t('markup')}</span>
                <div className="ProductDetailsModal-finValue success">
                  <TrendingUp size={15} />
                  <span>{profitMargin}</span>
                </div>
                <span className="ProductDetailsModal-finSub">
                  {t('multiplier') || 'نسبة الربح'}
                </span>
              </div>

              {/* Profit Amount IQD */}
              <div className="ProductDetailsModal-finCard">
                <span className="ProductDetailsModal-finLabel">
                  {t('estimatedProfitIQD')}
                </span>
                <div className="ProductDetailsModal-finValue success">
                  {profitAmountIQD}
                </div>
                <span className="ProductDetailsModal-finSub">
                  {t('profitUSD') ? 'لكل قطعة مباعة' : 'صافي ربح الصنف'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="ProductDetailsModal-footer">
          <button
            type="button"
            className="ProductDetailsModal-btn"
            onClick={onClose}
          >
            {t('close')}
          </button>
          {product.barcode && (
            <button
              type="button"
              className="ProductDetailsModal-btn primary"
              onClick={() => setShowLabelModal(true)}
            >
              <Tag size={15} />
              <span>{t('printLabel')}</span>
            </button>
          )}
        </div>

        {showLabelModal && (
          <BarcodeLabelModal
            product={product}
            onClose={() => setShowLabelModal(false)}
          />
        )}
      </div>
    </PortalModal>
  );
};

export default ProductDetailsModal;
