import { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import { X, Printer, Eye, Tag, AlertCircle, Loader2, Minus, Plus } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import './BarcodeLabelModal.css';
import NumberInput from './NumberInput';
import PortalModal from './PortalModal';

type Product = import('../types/electron').Product;

interface BarcodeLabelModalProps {
  product: Product;
  isOpen?: boolean;
  onClose: () => void;
}

interface LabelSettings {
  showProductName: boolean;
  showVariant: boolean;
  showSku: boolean;
  showPrice: boolean;
  fontSize: number;
  barcodeHeight: number;
  barcodeWidth: number;
  textAlign: 'left' | 'center' | 'right';
  labelPadding: number;
  customText1: string;
  customText2: string;
  customText3: string;
  fieldOrder: string[];
  showFakeDiscount: boolean;
  fakeDiscountPercent: number;
}

const defaultSettings: LabelSettings = {
  showProductName: true,
  showVariant: true,
  showSku: true,
  showPrice: true,
  fontSize: 6,
  barcodeHeight: 25,
  barcodeWidth: 2,
  textAlign: 'center',
  labelPadding: 1,
  customText1: '',
  customText2: '',
  customText3: '',
  fieldOrder: ['productName', 'variant', 'barcode', 'sku', 'price'],
  showFakeDiscount: false,
  fakeDiscountPercent: 30,
};

const BarcodeLabelModal = ({ product, isOpen = true, onClose }: BarcodeLabelModalProps): JSX.Element | null => {
  const { t } = useLanguage();
  const barcodeCanvasRef = useRef<HTMLCanvasElement>(null);
  const [quantity, setQuantity] = useState<number>(1);
  const [printers, setPrinters] = useState<Array<{ name: string; description: string; isDefault: boolean }>>([]);
  const [printerName, setPrinterName] = useState<string | null>(null);
  const [barcodeReady, setBarcodeReady] = useState<boolean>(false);
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const [settings, setSettings] = useState<LabelSettings>(defaultSettings);
  const [loadingSettings, setLoadingSettings] = useState(true);

  // Load settings from database
  useEffect(() => {
    if (!isOpen) return;
    const loadSettings = async () => {
      try {
        setLoadingSettings(true);
        const saved = await window.electronAPI.getSetting('label_settings');
        if (saved) {
          const parsed = JSON.parse(saved);
          setSettings({ ...defaultSettings, ...parsed });
        }
      } catch (err) {
        console.error('Failed to load label settings:', err);
      } finally {
        setLoadingSettings(false);
      }
    };
    loadSettings();
  }, [isOpen]);

  // Generate barcode on canvas
  useEffect(() => {
    if (!isOpen || !barcodeCanvasRef.current || !product.barcode || loadingSettings) {
      setBarcodeReady(false);
      return;
    }

    try {
      const canvas = barcodeCanvasRef.current;
      canvas.width = 300;
      canvas.height = 100;

      const barcodeText = String(product.barcode).trim();
      if (!barcodeText) {
        setBarcodeReady(false);
        return;
      }

      JsBarcode(canvas, barcodeText, {
        format: 'CODE128',
        width: Math.max(1, settings.barcodeWidth || 2),
        height: Math.max(20, settings.barcodeHeight || 40),
        displayValue: true,
        fontSize: 14,
        margin: 5,
        background: '#ffffff',
        lineColor: '#000000',
      });

      setBarcodeReady(true);
    } catch (error) {
      console.error('Failed to generate barcode with CODE128, trying auto:', error);
      try {
        const canvas = barcodeCanvasRef.current;
        JsBarcode(canvas, String(product.barcode).trim(), {
          format: 'auto',
          width: 2,
          height: 40,
          displayValue: true,
          fontSize: 14,
          margin: 5,
          background: '#ffffff',
          lineColor: '#000000',
        });
        setBarcodeReady(true);
      } catch (fallbackErr) {
        console.error('Failed barcode generation fallback:', fallbackErr);
        setBarcodeReady(false);
      }
    }
  }, [isOpen, product.barcode, settings.barcodeHeight, settings.barcodeWidth, loadingSettings]);

  // Load available printers
  useEffect(() => {
    if (!isOpen) return;
    let mounted = true;
    const loadPrinters = async () => {
      if (!window.evaApi) return;
      try {
        const list = await window.evaApi.printing.getPrinters();
        if (mounted && list && list.length > 0) {
          setPrinters(list);
          const savedPrinter = await window.electronAPI.getSetting('label_printer_name');
          if (savedPrinter && list.some((p: any) => p.name === savedPrinter)) {
            setPrinterName(savedPrinter);
          } else {
            const labelPrinter = list.find((p: any) =>
              /label|barcode|xp-3|xp-2|tsc|zebra|xprinter|hprt|gprinter|postek|godex/i.test(p.name)
            );
            if (labelPrinter) {
              setPrinterName(labelPrinter.name);
              window.electronAPI.setSetting('label_printer_name', labelPrinter.name);
            } else {
              const def = list.find((printer: any) => printer.isDefault);
              setPrinterName(def?.name ?? null);
            }
          }
        }
      } catch (err) {
        console.error('Failed to load printers', err);
      }
    };
    loadPrinters();
    return () => {
      mounted = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  if (!product.barcode) {
    return (
      <PortalModal onClose={onClose}>
        <div className="BarcodeLabelModal-container" dir="rtl">
          <div className="BarcodeLabelModal-header">
            <div className="BarcodeLabelModal-titleGroup">
              <div className="BarcodeLabelModal-headerIcon">
                <Printer size={18} />
              </div>
              <h2>{t('printBarcodeLabel') || 'طباعة ملصق الباركود'}</h2>
            </div>
            <button className="BarcodeLabelModal-close" onClick={onClose} aria-label={t('close')}>
              <X size={18} />
            </button>
          </div>
          <div className="BarcodeLabelModal-body">
            <div className="BarcodeLabelModal-noBarcodeAlert">
              <AlertCircle size={28} />
              <div className="BarcodeLabelModal-noBarcodeText">
                <h4>{t('thisProductNoBarcode') || 'هذا المنتج ليس له باركود'}</h4>
                <p>يرجى تحديد أو إنشاء باركود للمنتج قبل محاولة طباعة الملصقات.</p>
              </div>
            </div>
          </div>
          <div className="BarcodeLabelModal-footer">
            <button className="BarcodeLabelModal-btn secondary" onClick={onClose}>
              {t('close')}
            </button>
          </div>
        </div>
      </PortalModal>
    );
  }

  const dimensions = { width: '48mm', height: '23mm' };

  // Calculate fake discount price if enabled
  const fakeOriginalPrice = settings.showFakeDiscount && product.salePriceIQD
    ? Math.round(product.salePriceIQD * (1 + settings.fakeDiscountPercent / 100) / 5000) * 5000
    : null;

  const generateLabelHtml = (): string => {
    if (!barcodeCanvasRef.current || !barcodeReady) {
      throw new Error('Barcode not ready for printing');
    }

    const barcodeDataUrl = barcodeCanvasRef.current.toDataURL('image/png');

    return `
<!DOCTYPE html>
<html>
  <head>
    <meta charset="UTF-8" />
    <style>
      @page {
        size: ${dimensions.width} ${dimensions.height};
        margin: 0;
      }
      body {
        margin: 0;
        padding: 0;
        width: ${dimensions.width};
        height: ${dimensions.height};
        box-sizing: border-box;
        font-family: Arial, sans-serif;
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: center;
        text-align: center;
      }
      .label-name {
        font-size: ${settings.fontSize}px;
        font-weight: bold;
        color: #000;
        margin-bottom: 2px;
        line-height: 1.2;
        width: 100%;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .label-price-container {
        display: flex;
        flex-direction: row;
        align-items: center;
        justify-content: center;
        gap: 6px;
        margin-bottom: 2px;
      }
      .label-price-original {
        font-size: ${settings.fontSize * 0.9}px;
        font-weight: normal;
        color: #666;
        text-decoration: line-through;
        line-height: 1.2;
      }
      .label-price {
        font-size: ${settings.fontSize * 1.2}px;
        font-weight: 900;
        color: #000;
        line-height: 1.2;
      }
      .label-store {
        font-size: ${settings.fontSize * 0.9}px;
        font-weight: bold;
        text-transform: uppercase;
        margin-bottom: 2px;
        width: 100%;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .label-barcode {
        margin-top: 2px;
        width: 100%;
        display: flex;
        justify-content: center;
        align-items: center;
        flex: 1;
        min-height: 0;
      }
      .label-barcode img {
        max-width: 100%;
        height: 100%;
        max-height: ${settings.barcodeHeight}px;
        object-fit: contain;
      }
    </style>
  </head>
  <body>
    ${settings.showProductName && product.productName ? `<div class="label-name">${product.productName}</div>` : ''}
    ${settings.showPrice && product.salePriceIQD ? `
      <div class="label-price-container">
        ${fakeOriginalPrice ? `<span class="label-price-original">${fakeOriginalPrice.toLocaleString('en-IQ')}</span>` : ''}
        <span class="label-price">${(Number(product.salePriceIQD) || 0).toLocaleString('en-IQ')} د.ع</span>
      </div>
    ` : ''}
    ${settings.showSku && product.sku ? `<div class="label-store">SKU: ${product.sku}</div>` : ''}
    ${settings.customText3 ? `<div class="label-store">${settings.customText3}</div>` : ''}
    <div class="label-barcode">
      <img src="${barcodeDataUrl}" alt="Barcode" />
    </div>
  </body>
</html>
    `;
  };

  const handlePrint = async () => {
    if (!window.evaApi) {
      alert(t('desktopBridgeUnavailable') || 'خدمة الطباعة غير متوفرة');
      return;
    }

    if (!barcodeReady || !barcodeCanvasRef.current) {
      alert(t('barcodeNotReady') || 'الباركود غير جاهز للطباعة بعد');
      return;
    }

    try {
      setIsPrinting(true);
      const labelHtml = generateLabelHtml();
      const numCopies = Math.max(1, quantity);

      await window.evaApi.printing.print({
        html: labelHtml,
        printerName,
        silent: true,
        isLabel: true,
        copies: numCopies,
        pageSize: { width: 50000, height: 25000 },
      });

      onClose();
    } catch (error) {
      console.error('Failed to print label(s):', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      alert(t('failedToGenerateLabel', { error: errorMessage }) || `فشل طباعة الملصق: ${errorMessage}`);
    } finally {
      setIsPrinting(false);
    }
  };

  return (
    <PortalModal onClose={onClose}>
      <div className="BarcodeLabelModal-container" dir="rtl">
        {/* Header */}
        <div className="BarcodeLabelModal-header">
          <div className="BarcodeLabelModal-titleGroup">
            <div className="BarcodeLabelModal-headerIcon">
              <Printer size={18} />
            </div>
            <h2>{t('printBarcodeLabel') || 'طباعة ملصق الباركود'}</h2>
          </div>
          <button className="BarcodeLabelModal-close" onClick={onClose} aria-label={t('close')}>
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="BarcodeLabelModal-body">
          {/* Product Summary Tag */}
          <div className="BarcodeLabelModal-productSummary">
            <div className="BarcodeLabelModal-prodName">
              <Tag size={14} className="BarcodeLabelModal-prodIcon" />
              <span>{product.productName || product.name}</span>
            </div>
            <div className="BarcodeLabelModal-prodPrice">
              {(Number(product.salePriceIQD) || 0).toLocaleString('en-IQ')} IQD
            </div>
          </div>

          {/* Settings Row */}
          <div className="BarcodeLabelModal-settingsGrid">
            {/* Quantity Stepper */}
            <div className="BarcodeLabelModal-field">
              <label>{t('quantity') || 'عدد الملصقات'}</label>
              <div className="BarcodeLabelModal-stepper">
                <button
                  type="button"
                  className="BarcodeLabelModal-stepBtn"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  disabled={quantity <= 1}
                >
                  <Minus size={14} />
                </button>
                <NumberInput
                  className="BarcodeLabelModal-qtyInput"
                  min="1"
                  max="500"
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, Math.min(500, parseInt(e.target.value) || 1)))}
                />
                <button
                  type="button"
                  className="BarcodeLabelModal-stepBtn"
                  onClick={() => setQuantity((q) => Math.min(500, q + 1))}
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>

            {/* Printer Selection */}
            <div className="BarcodeLabelModal-field">
              <label>{t('printer') || 'طابعة الملصقات'}</label>
              <select
                className="BarcodeLabelModal-select"
                value={printerName ?? ''}
                onChange={(e) => {
                  const val = e.target.value || null;
                  setPrinterName(val);
                  if (val) {
                    window.electronAPI.setSetting('label_printer_name', val);
                  }
                }}
              >
                <option value="">{t('systemDefault') || 'الطابعة الافتراضية'}</option>
                {(printers || []).map((printer) => (
                  <option key={printer.name} value={printer.name}>
                    {printer.name} {printer.isDefault ? '(افتراضي)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Live Preview Section */}
          <div className="BarcodeLabelModal-previewSection">
            <div className="BarcodeLabelModal-previewHeader">
              <Eye size={15} />
              <span>{t('preview') || 'معاينة الملصق (50×25 مم)'}</span>
            </div>

            <div className="BarcodeLabelModal-stickerStage">
              {loadingSettings ? (
                <div className="BarcodeLabelModal-loading">
                  <Loader2 size={24} className="spinning" />
                  <span>{t('loadingLabelSettings') || 'جاري تحميل الإعدادات...'}</span>
                </div>
              ) : (
                <div className="BarcodeLabelModal-sticker">
                  {settings.showProductName && product.productName && (
                    <div className="BarcodeLabelModal-stickerTitle">
                      {product.productName}
                    </div>
                  )}

                  {settings.showPrice && product.salePriceIQD && (
                    <div className="BarcodeLabelModal-stickerPriceRow">
                      {settings.showFakeDiscount && fakeOriginalPrice && (
                        <span className="BarcodeLabelModal-stickerOldPrice">
                          {fakeOriginalPrice.toLocaleString('en-IQ')}
                        </span>
                      )}
                      <span className="BarcodeLabelModal-stickerPrice">
                        {(Number(product.salePriceIQD) || 0).toLocaleString('en-IQ')} د.ع
                      </span>
                    </div>
                  )}

                  {settings.showSku && product.sku && (
                    <div className="BarcodeLabelModal-stickerSku">
                      SKU: {product.sku}
                    </div>
                  )}

                  {settings.customText3 && (
                    <div className="BarcodeLabelModal-stickerStore">
                      {settings.customText3}
                    </div>
                  )}

                  <div className="BarcodeLabelModal-stickerBarcodeWrapper">
                    <canvas
                      ref={barcodeCanvasRef}
                      className="BarcodeLabelModal-barcodeCanvas"
                      style={{ display: barcodeReady ? 'block' : 'none' }}
                    />
                    {!barcodeReady && (
                      <div className="BarcodeLabelModal-barcodeLoading">
                        {t('generatingBarcode') || 'جاري إنشاء الباركود...'}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="BarcodeLabelModal-previewFooter">
              <span>{t('size') || 'القياس'}: 48mm × 23mm (50×25)</span>
              <span>{t('quantity') || 'الكمية'}: {quantity}</span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="BarcodeLabelModal-footer">
          <button
            type="button"
            className="BarcodeLabelModal-btn secondary"
            onClick={onClose}
          >
            {t('cancel')}
          </button>
          <button
            type="button"
            className="BarcodeLabelModal-btn primary"
            onClick={handlePrint}
            disabled={!barcodeReady || loadingSettings || isPrinting}
          >
            {isPrinting ? (
              <>
                <Loader2 size={16} className="spinning" />
                <span>{t('printing') || 'جاري الطباعة...'}</span>
              </>
            ) : (
              <>
                <Printer size={16} />
                <span>{t('print') || 'طباعة'} ({quantity})</span>
              </>
            )}
          </button>
        </div>
      </div>
    </PortalModal>
  );
};

export default BarcodeLabelModal;
