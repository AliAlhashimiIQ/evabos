import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import {
  Search,
  Loader2,
  ScanLine,
  Trash2,
  RotateCcw,
  X,
  CheckCircle2,
  XCircle,
  DollarSign,
  Banknote,
  Plus,
  Minus,
  Smartphone,
  ChevronDown,
} from 'lucide-react';
import './Pages.css';
import './PosPage.css';
import { useBarcodeScanner } from '../hooks/useBarcodeScanner';
import { useShortcutKeys } from '../hooks/useShortcutKeys';
import PrintingModal from '../components/PrintingModal';
import NumberInput from '../components/NumberInput';
import CalculatorInput from '../components/CalculatorInput';
import CompanionQrModal from '../components/CompanionQrModal';
import { confirmDialog } from '../utils/confirmDialog';
import { playScanSuccessSound, playScanErrorSound } from '../utils/audio';

type Product = import('../types/electron').Product;
type Customer = import('../types/electron').Customer;
type Sale = import('../types/electron').Sale;
type SaleInput = import('../types/electron').SaleInput;
type Employee = import('../types/electron').Employee;
type ShiftClosingRecord = import('../types/electron').ShiftClosingRecord;
import { ShiftCloseModal } from '../components/ShiftCloseModal';

interface CartItem {
  product: Product;
  quantity: number;
  overridePrice?: number; // price chosen on the mobile companion (e.g. discounted multiplier price)
}

const PROFILE_COUNT = 4;

const getQuickCashAmounts = (due: number): number[] => {
  if (!Number.isFinite(due) || due <= 0) return [];
  const candidates = new Set<number>();

  if (due < 500) {
    for (const step of [5, 10, 25, 50]) {
      const next = Math.ceil((due + 0.001) / step) * step;
      if (next > due) candidates.add(next);
    }
    for (const bill of [5, 10, 20, 25, 50, 100, 200, 500]) {
      if (bill > due) candidates.add(bill);
    }
  } else {
    const steps = due < 5000 ? [1000, 5000, 10000, 25000] : [5000, 10000, 25000, 50000];
    for (const step of steps) {
      const next = Math.ceil((due + 1) / step) * step;
      if (next > due) candidates.add(next);
    }
    for (const bill of [5000, 10000, 25000, 50000, 100000]) {
      if (bill > due) candidates.add(bill);
    }
    const next25k = Math.ceil((due + 1) / 25000) * 25000;
    const next50k = Math.ceil((due + 1) / 50000) * 50000;
    candidates.add(next25k + 25000);
    candidates.add(next50k + 50000);
    candidates.add(next50k + 100000);
  }

  return Array.from(candidates)
    .filter((v) => v > due)
    .sort((a, b) => a - b)
    .slice(0, 4);
};

interface PosProfile {
  cart: CartItem[];
  selectedCustomerId: number | '';
  selectedEmployeeId: number | '';
  discountMode: 'amount' | 'percent' | 'finalPrice';
  discountValue: number;
  isManualDiscount: boolean; // New flag to track manual entry
  paymentMethod: 'cash' | 'card' | 'mixed';
  mixedCashIQD?: number;
  mixedCardIQD?: number;
  tenderedIQD: number; // Cash tendered by customer for change calculation
  success: string | null;
  error: string | null;
  isSubmitting: boolean;
}

const createProfile = (): PosProfile => ({
  cart: [],
  selectedCustomerId: '',
  selectedEmployeeId: '',
  discountMode: 'finalPrice',
  discountValue: 0,
  isManualDiscount: false, // Initialize as false
  paymentMethod: 'cash',
  mixedCashIQD: 0,
  mixedCardIQD: 0,
  tenderedIQD: 0,
  success: null,
  error: null,
  isSubmitting: false,
});

const PosPage = (): JSX.Element => {
  const { token, user } = useAuth();
  const { t } = useLanguage();
  const [products, setProducts] = useState<Product[]>([]);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [, setHasMore] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [profiles, setProfiles] = useState<PosProfile[]>(() => {
    try {
      const saved = localStorage.getItem('pos_profiles');
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.error('Failed to load profiles from localStorage', e);
    }
    return Array.from({ length: PROFILE_COUNT }, createProfile);
  });
  const [activeProfileIndex, setActiveProfileIndex] = useState(() => {
    try {
      const saved = localStorage.getItem('pos_active_profile_index');
      if (saved) {
        return parseInt(saved, 10);
      }
    } catch (e) {
      console.error('Failed to load active profile index', e);
    }
    return 0;
  });

  // Persist profiles to localStorage whenever they change
  useEffect(() => {
    try {
      // Don't persist transient states like success, error, or isSubmitting
      const profilesToSave = profiles.map(p => ({
        ...p,
        success: null,
        error: null,
        isSubmitting: false
      }));
      localStorage.setItem('pos_profiles', JSON.stringify(profilesToSave));
    } catch (e) {
      console.error('Failed to save profiles to localStorage', e);
    }
  }, [profiles]);

  // Persist active profile index
  useEffect(() => {
    try {
      localStorage.setItem('pos_active_profile_index', activeProfileIndex.toString());
    } catch (e) {
      console.error('Failed to save active profile index', e);
    }
  }, [activeProfileIndex]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [customerSearchTerm, setCustomerSearchTerm] = useState('');
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);
  const [printSale, setPrintSale] = useState<Sale | null>(null);
  const [preferredPrinter, setPreferredPrinter] = useState<string | null>(null);
  const [showShiftCloseModal, setShowShiftCloseModal] = useState(false);
  const [printZReport, setPrintZReport] = useState<ShiftClosingRecord | null>(null);
  const [, setLoading] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [scannerMessage, setScannerMessage] = useState<string | null>(null);
  const [exchangeRate, setExchangeRate] = useState<number>(1500);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const lastKickTimeRef = useRef<number>(0);
  const handleKickDrawer = useCallback(async () => {
    const now = Date.now();
    if (now - lastKickTimeRef.current < 1200) return;
    lastKickTimeRef.current = now;

    if (window.evaApi?.printing?.kickDrawer) {
      try {
        await window.evaApi.printing.kickDrawer(preferredPrinter);
        setScannerMessage(t('drawerOpened') || 'تم إرسال نبضة فتح درج الكاش (F9)');
        setTimeout(() => setScannerMessage(null), 2500);
      } catch (err) {
        console.error('Failed to kick drawer:', err);
      }
    }
  }, [preferredPrinter, t]);

  const updateProfileAtIndex = useCallback(
    (index: number, updater: (profile: PosProfile) => PosProfile) => {
      setProfiles((prev) => prev.map((profile, idx) => (idx === index ? updater(profile) : profile)));
    },
    [],
  );

  const updateCurrentProfile = useCallback(
    (updater: (profile: PosProfile) => PosProfile) => {
      updateProfileAtIndex(activeProfileIndex, updater);
    },
    [activeProfileIndex, updateProfileAtIndex],
  );

  const currentProfile = profiles[activeProfileIndex] ?? createProfile();
  const {
    cart,
    selectedCustomerId,
    selectedEmployeeId = '',
    discountMode,
    discountValue,
    isManualDiscount: _isManualDiscount,
    paymentMethod,
    mixedCashIQD = 0,
    mixedCardIQD = 0,
    tenderedIQD = 0,
    success: profileSuccess,
    error: profileError,
    isSubmitting,
  } = currentProfile;

  const loadProducts = useCallback(async (reset = false) => {
    if (!window.evaApi || !token) {
      return;
    }
    try {
      const cursor = reset ? 0 : (nextCursor ?? 0);
      const productResponse = await window.evaApi.products.list(token, { limit: 100, cursor });

      // Handle both paginated and legacy responses
      const newProducts: Product[] = productResponse.products || productResponse.items || [];
      const cursor_next = productResponse.nextCursor ?? null;
      const more = productResponse.hasMore ?? false;

      if (reset) {
        setProducts(newProducts);
      } else {
        // Deduplicate: newer fetched data always wins over stale cached data
        setProducts(prev => {
          const map = new Map(prev.map((p) => [p.id, p]));
          newProducts.forEach((p) => map.set(p.id, p));
          return Array.from(map.values());
        });
      }

      setNextCursor(cursor_next);
      setHasMore(more);

      // Update products in all cart profiles to reflect new stock levels
      setProfiles((prevProfiles) =>
        prevProfiles.map((profile) => ({
          ...profile,
          cart: profile.cart.map((item) => {
            const updatedProduct = newProducts.find((p: Product) => p.id === item.product.id);
            return updatedProduct ? { ...item, product: updatedProduct } : item;
          }),
        })),
      );
    } catch (err) {
      console.error('Failed to refresh products:', err);
    }
  }, [token, nextCursor]);



  useEffect(() => {
    const loadData = async () => {
      if (!window.evaApi || !token) {
        setGlobalError(t('desktopBridgeUnavailable'));
        return;
      }
      try {
        setLoading(true);
        setGlobalError(null);

        // Load first 100 products with pagination
        const productResponse = await window.evaApi.products.list(token, { limit: 100, cursor: 0 });
        const newProducts = productResponse.products || productResponse.items || [];
        setProducts(newProducts);
        setNextCursor(productResponse.nextCursor ?? null);
        setHasMore(productResponse.hasMore ?? false);

        // Load customers, exchange rate, and employees
        const [customerResponse, rateResponse, employeeResponse] = await Promise.all([
          window.evaApi.customers.list(token),
          window.evaApi.exchangeRates.getCurrent(),
          window.evaApi.employees.list(token, false), // only active
        ]);

        setCustomers(customerResponse);
        setEmployees(employeeResponse || []);
        if (rateResponse.currentRate) {
          setExchangeRate(rateResponse.currentRate.rate);
        }
      } catch (err) {
        setGlobalError(err instanceof Error ? err.message : t('failedToLoadData'));
      } finally {
        setLoading(false);
      }
    };

    if (token) {
      loadData();
    }
  }, [token]);

  // Periodic Inventory Refresh (every 30 seconds)
  // This prevents stale cart data if another cashier sells an item
  useEffect(() => {
    if (!token || !window.evaApi) return;
    
    const pollInventory = async () => {
      try {
        // Fetch enough products to cover what's currently loaded
        const limit = Math.max(100, products.length);
        const productResponse = await window.evaApi.products.list(token, { limit, cursor: 0 });
        const freshProducts = productResponse.products || productResponse.items || [];
        
        // Update product list without resetting pagination
        setProducts(prev => {
          const merged = [...prev];
          freshProducts.forEach((fp: Product) => {
            const idx = merged.findIndex((p: Product) => p.id === fp.id);
            if (idx !== -1) merged[idx] = fp;
          });
          return merged;
        });

        // Update cart items to reflect new stock levels
        setProfiles((prevProfiles) =>
          prevProfiles.map((profile) => ({
            ...profile,
            cart: profile.cart.map((item) => {
              const updatedProduct = freshProducts.find((p: Product) => p.id === item.product.id);
              // Only update if stock changed
              if (updatedProduct && updatedProduct.stockOnHand !== item.product.stockOnHand) {
                return { ...item, product: updatedProduct };
              }
              return item;
            }),
          })),
        );
      } catch (err) {
        console.error('Failed to poll inventory:', err);
      }
    };

    const interval = setInterval(pollInventory, 30000); // 30s
    return () => clearInterval(interval);
  }, [token]); // products.length intentionally omitted — including it resets the timer on every scan



  const subtotalIQD = useMemo(
    () =>
      cart.reduce((acc, item) => {
        const unitPrice = item.overridePrice ?? item.product.salePriceIQD;
        return acc + unitPrice * item.quantity;
      }, 0),
    [cart],
  );

  // Auto-update discountValue to subtotal when in finalPrice mode and cart changes
  useEffect(() => {
    if (discountMode === 'finalPrice') {
      updateCurrentProfile((profile) => {
        // If user hasn't manually set a price, keep it in sync with subtotal
        if (!profile.isManualDiscount) {
          return {
            ...profile,
            discountValue: subtotalIQD,
          };
        }
        return profile;
      });
    }
  }, [subtotalIQD, discountMode, updateCurrentProfile]);

  const discountIQD = useMemo(
    () => {
      if (discountMode === 'amount') {
        return Math.min(discountValue, subtotalIQD);
      } else if (discountMode === 'percent') {
        return Math.min((subtotalIQD * discountValue) / 100, subtotalIQD);
      } else if (discountMode === 'finalPrice') {
        // Final price mode: discount = subtotal - finalPrice
        const finalPrice = Math.max(0, Math.min(discountValue, subtotalIQD));
        return Math.max(0, subtotalIQD - finalPrice);
      }
      return 0;
    },
    [discountMode, discountValue, subtotalIQD],
  );

  const totalIQD = useMemo(() => Math.max(subtotalIQD - discountIQD, 0), [subtotalIQD, discountIQD]);

  // Auto-sync mixed payment splits when totalIQD changes or method is set to mixed
  useEffect(() => {
    if (paymentMethod === 'mixed') {
      updateCurrentProfile((profile) => {
        const cash = profile.mixedCashIQD;
        const card = profile.mixedCardIQD;
        if (cash === undefined || card === undefined || Math.abs((cash + card) - totalIQD) > 0.01) {
          const clampedCash = Math.min(Math.max(0, cash ?? Math.round(totalIQD / 2)), totalIQD);
          const clampedCard = Math.max(0, totalIQD - clampedCash);
          return {
            ...profile,
            mixedCashIQD: clampedCash,
            mixedCardIQD: clampedCard,
          };
        }
        return profile;
      });
    }
  }, [totalIQD, paymentMethod, updateCurrentProfile]);

  useEffect(() => {
    if (cart.length === 0 && tenderedIQD > 0) {
      updateCurrentProfile((profile) => ({ ...profile, tenderedIQD: 0 }));
    }
  }, [cart.length, tenderedIQD, updateCurrentProfile]);

  const totalCostIQD = useMemo(() => {
    // Use avgCostUSD (weighted average) to match what createSale records as unitCostIQDAtSale
    return cart.reduce(
      (acc, item) => acc + item.product.avgCostUSD * exchangeRate * item.quantity,
      0,
    );
  }, [cart, exchangeRate]);

  const profitIQD = useMemo(() => {
    return totalIQD - totalCostIQD;
  }, [totalCostIQD, totalIQD]);

  const profitPercent = useMemo(() => {
    if (totalIQD > 0) {
      return ((profitIQD / totalIQD) * 100).toFixed(1);
    }
    return totalCostIQD > 0 ? '-100.0' : '0.0';
  }, [profitIQD, totalIQD, totalCostIQD]);

  const profitMultiplier = useMemo(() => {
    return totalCostIQD > 0 ? (totalIQD / totalCostIQD).toFixed(2) : '0.00';
  }, [totalCostIQD, totalIQD]);



  const [isCompanionModalOpen, setIsCompanionModalOpen] = useState(false);
  const [isTenderOpen, setIsTenderOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('pos_tender_open') !== 'false';
    } catch {
      return true;
    }
  });

  const toggleTenderOpen = useCallback(() => {
    setIsTenderOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('pos_tender_open', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const addToCart = useCallback(
    (product: Product, overridePrice?: number) => {
      // Check if product is out of stock
      if (product.stockOnHand <= 0) {
        playScanErrorSound();
        updateCurrentProfile((profile) => ({
          ...profile,
          error: `"${product.productName}" ${t('outOfStock')}`,
          success: null,
        }));
        return;
      }

      updateCurrentProfile((profile) => {
        const existing = profile.cart.find((item) => item.product.id === product.id);

        if (existing) {
          // Check if adding one more would exceed available stock
          const newQuantity = existing.quantity + 1;
          if (newQuantity > product.stockOnHand) {
            playScanErrorSound();
            return {
              ...profile,
              error: t('onlyXAvailable', { count: String(product.stockOnHand), item: product.stockOnHand === 1 ? t('item') : t('items'), name: product.productName }),
              success: null,
            };
          }

          const nextCart = profile.cart.map((item) =>
            item.product.id === product.id
              ? { ...item, quantity: newQuantity, overridePrice: overridePrice ?? item.overridePrice }
              : item,
          );
          return { ...profile, cart: nextCart, error: null, success: null };
        } else {
          // Adding new item to cart
          const nextCart = [...profile.cart, { product, quantity: 1, overridePrice }];
          return { ...profile, cart: nextCart, error: null, success: null };
        }
      });
    },
    [updateCurrentProfile, t],
  );

  const removeLastItem = useCallback(() => {
    updateCurrentProfile((profile) => ({
      ...profile,
      cart: profile.cart.slice(0, -1),
      error: null,
      success: null,
    }));
  }, [updateCurrentProfile]);

  const updateQuantity = (productId: number, delta: number) => {
    updateCurrentProfile((profile) => {
      const cartItem = profile.cart.find((item) => item.product.id === productId);
      if (!cartItem) {
        return profile;
      }

      const newQuantity = cartItem.quantity + delta;

      // Check if trying to increase beyond available stock
      if (delta > 0 && newQuantity > cartItem.product.stockOnHand) {
        return {
          ...profile,
          error: t('onlyXAvailable', { count: String(cartItem.product.stockOnHand), item: cartItem.product.stockOnHand === 1 ? t('item') : t('items'), name: cartItem.product.productName }),
          success: null,
        };
      }

      // Check if product is out of stock and trying to add
      if (delta > 0 && cartItem.product.stockOnHand <= 0) {
        return {
          ...profile,
          error: `"${cartItem.product.productName}" ${t('outOfStockCannotAdd')}`,
          success: null,
        };
      }

      const updatedCart = profile.cart
        .map((item) =>
          item.product.id === productId ? { ...item, quantity: Math.max(newQuantity, 1) } : item,
        )
        .filter((item) => item.quantity > 0);

      return {
        ...profile,
        cart: updatedCart,
        error: null,
        success: null,
      };
    });
  };

  const removeItem = (productId: number) => {
    updateCurrentProfile((profile) => ({
      ...profile,
      cart: profile.cart.filter((item) => item.product.id !== productId),
      error: null,
      success: null,
    }));
  };

  const handleCompleteSale = useCallback(
    async (profileIndex = activeProfileIndex) => {
      const targetProfile = profiles[profileIndex];
      if (!targetProfile || targetProfile.isSubmitting) {
        return;
      }

      // Immediately lock submission to prevent rapid double-clicks
      updateProfileAtIndex(profileIndex, (profile) => ({
        ...profile,
        isSubmitting: true,
        error: null,
        success: null,
      }));

      const {
        cart: targetCart,
        selectedCustomerId: targetCustomerId,
        paymentMethod: targetPaymentMethod,
        discountMode: targetDiscountMode,
        discountValue: targetDiscountValue,
      } = targetProfile;

      if (!window.evaApi) {
        setGlobalError(t('desktopBridgeUnavailable'));
        updateProfileAtIndex(profileIndex, (profile) => ({ ...profile, isSubmitting: false }));
        return;
      }
      if (!token) {
        setGlobalError(t('authTokenMissing') || 'جلسة العمل منتهية أو غير صالحة. يرجى تسجيل الدخول مجدداً.');
        updateProfileAtIndex(profileIndex, (profile) => ({ ...profile, isSubmitting: false }));
        return;
      }
      if (targetCart.length === 0) {
        updateProfileAtIndex(profileIndex, (profile) => ({
          ...profile,
          error: t('addAtLeastOne'),
          success: null,
          isSubmitting: false,
        }));
        return;
      }
      const requireEmployee = localStorage.getItem('requireEmployeeCheckout') === 'true';
      if (requireEmployee && !targetProfile.selectedEmployeeId) {
        updateProfileAtIndex(profileIndex, (profile) => ({
          ...profile,
          error: t('pleaseSelectEmployee'),
          success: null,
          isSubmitting: false,
        }));
        return;
      }

      // ── Fresh Stock Validation ──────────────────────────────────────────────
      // Build a stock map from in-memory products. Newer data wins (map was deduped on insert).
      const stockMap = new Map<number, number>(products.map((p) => [p.id, p.stockOnHand]));

      // Find items that appear to have zero/missing stock in memory — these need a fresh DB check
      // to avoid false "out of stock" errors caused by stale cached data.
      const staleItems = targetCart.filter((item) => {
        const stock = stockMap.get(item.product.id);
        return stock === undefined || stock <= 0;
      });

      if (staleItems.length > 0) {
        try {
          // Fetch fresh stock for each potentially-stale item from the DB
          await Promise.all(
            staleItems.map(async (cartItem) => {
              const searchTerm = cartItem.product.sku || cartItem.product.barcode || cartItem.product.productName;
              const res = await window.evaApi!.products.list(token, { search: searchTerm, limit: 10 });
              const freshList: Product[] = res.products || res.items || [];
              const fresh = freshList.find((p) => p.id === cartItem.product.id);
              if (fresh) {
                stockMap.set(fresh.id, fresh.stockOnHand);
                // Also update React state so UI reflects fresh data
                setProducts((prev) => prev.map((p) => (p.id === fresh.id ? fresh : p)));
              } else {
                // Not found even after DB search — use cart item's own cached stockOnHand as
                // a last-resort fallback (it was valid when the item was added to cart)
                if (!stockMap.has(cartItem.product.id)) {
                  stockMap.set(cartItem.product.id, cartItem.product.stockOnHand);
                }
              }
            })
          );
        } catch (refreshErr) {
          // If DB refresh fails, fall back to cart item's own cached data
          console.warn('[POS] Stock refresh failed, using cached data:', refreshErr);
          staleItems.forEach((item) => {
            if (!stockMap.has(item.product.id)) {
              stockMap.set(item.product.id, item.product.stockOnHand);
            }
          });
        }
      }

      const outOfStockItems: Array<{ item: CartItem; currentStock: number }> = [];
      const overStockItems: Array<{ item: CartItem; currentStock: number }> = [];

      for (const cartItem of targetCart) {
        // Use the fresh stock map; fall back to cart item's own cached stockOnHand
        const currentStock = stockMap.get(cartItem.product.id) ?? cartItem.product.stockOnHand;

        if (currentStock <= 0) {
          outOfStockItems.push({ item: cartItem, currentStock });
        } else if (cartItem.quantity > currentStock) {
          overStockItems.push({ item: cartItem, currentStock });
        }
      }

      if (outOfStockItems.length > 0) {
        const itemNames = outOfStockItems.map(({ item }) => item.product.productName).join(', ');
        updateProfileAtIndex(profileIndex, (profile) => ({
          ...profile,
          error: t('cannotCompleteOutOfStock', { items: itemNames }),
          success: null,
          isSubmitting: false,
        }));
        return;
      }

      if (overStockItems.length > 0) {
        const itemDetails = overStockItems
          .map(({ item, currentStock }) => `"${item.product.productName}" (only ${currentStock} available, ${item.quantity} requested)`)
          .join(', ');
        updateProfileAtIndex(profileIndex, (profile) => ({
          ...profile,
          error: t('cannotCompleteQuantity', { details: itemDetails }),
          success: null,
          isSubmitting: false,
        }));
        return;
      }

      const subtotal = targetCart.reduce((acc, item) => {
        const unitPrice = item.overridePrice ?? item.product.salePriceIQD;
        return acc + unitPrice * item.quantity;
      }, 0);
      const discount =
        targetDiscountMode === 'amount'
          ? Math.min(targetDiscountValue, subtotal)
          : targetDiscountMode === 'percent'
            ? Math.min((subtotal * targetDiscountValue) / 100, subtotal)
            : targetDiscountMode === 'finalPrice'
              ? Math.max(0, subtotal - Math.max(0, Math.min(targetDiscountValue, subtotal)))
              : 0;
      const total = Math.max(subtotal - discount, 0);



      // NaN/Infinity guard — block sale if financial values are corrupt
      if (!isFinite(subtotal) || !isFinite(discount) || !isFinite(total) || total < 0) {
        updateProfileAtIndex(profileIndex, (profile) => ({
          ...profile,
          error: t('invalidCalculation') || 'خطأ في الحسابات: يرجى التحقق من الأسعار ونسبة الخصم.',
          success: null,
          isSubmitting: false,
        }));
        return;
      }

      try {
        const isMixed = targetPaymentMethod === 'mixed';
        let mixedCash: number | undefined;
        let mixedCard: number | undefined;
        if (isMixed) {
          const rawCash = targetProfile.mixedCashIQD ?? total;
          mixedCash = Math.min(Math.max(0, rawCash), total);
          mixedCard = Math.max(0, total - mixedCash);
        }

        const sale: SaleInput = {
          branchId: user?.branchId ?? 1,
          cashierId: user?.userId ?? 1,
          customerId: targetCustomerId ? Number(targetCustomerId) : null,
          employeeId: targetProfile.selectedEmployeeId ? Number(targetProfile.selectedEmployeeId) : null,
          saleDate: new Date().toISOString(),
          subtotalIQD: subtotal,
          discountIQD: discount,
          totalIQD: total,
          paymentMethod: targetPaymentMethod,
          mixedCashIQD: mixedCash,
          mixedCardIQD: mixedCard,
          items: targetCart.map((item) => {
            const unitPrice = item.overridePrice ?? item.product.salePriceIQD;
            return {
              variantId: item.product.id,
              quantity: item.quantity,
              unitPriceIQD: unitPrice,
              unitCostIQDAtSale: (item.product.avgCostUSD || item.product.purchaseCostUSD || 0) * exchangeRate,
              lineTotalIQD: unitPrice * item.quantity,
            };
          }),
        };

        const created = await window.evaApi.sales.create(token, sale);
        setPrintSale(created);

        // Auto kick cash drawer for cash or mixed transactions if enabled
        const autoKick = localStorage.getItem('auto_drawer_kick') !== 'false';
        if (autoKick && (targetPaymentMethod === 'cash' || targetPaymentMethod === 'mixed')) {
          window.evaApi?.printing?.kickDrawer?.(preferredPrinter).catch((err: any) => {
            console.warn('Auto drawer kick warning:', err);
          });
        }

        // Reset products to a fresh first page (correct stock after sale)
        await loadProducts(true);

        // Re-add products from OTHER profiles' carts that may not be in the fresh top-100
        // (e.g. older products loaded via barcode scan)
        const otherCartProducts = profiles
          .filter((_, idx) => idx !== profileIndex)
          .flatMap((p) => p.cart.map((item) => item.product));

        if (otherCartProducts.length > 0) {
          setProducts((freshList) => {
            const freshIds = new Set(freshList.map((p) => p.id));
            const missing = otherCartProducts.filter((p) => !freshIds.has(p.id));
            return missing.length > 0 ? [...freshList, ...missing] : freshList;
          });
        }

        const cashDueAtSale = isMixed ? (mixedCash ?? 0) : (targetPaymentMethod === 'cash' ? total : 0);
        const tenderedAtSale = targetProfile.tenderedIQD || 0;
        const changeAtSale = cashDueAtSale > 0 && tenderedAtSale > cashDueAtSale
          ? tenderedAtSale - cashDueAtSale
          : 0;
        const completionMsg = changeAtSale > 0
          ? `${t('saleCompleted')} — ${t('changeDue')}: ${changeAtSale.toLocaleString('en-IQ')} IQD`
          : t('saleCompleted');

        updateProfileAtIndex(profileIndex, (profile) => ({
          ...profile,
          cart: [],
          discountValue: 0,
          isManualDiscount: false, // Reset manual flag
          paymentMethod: 'cash',
          mixedCashIQD: 0,
          mixedCardIQD: 0,
          tenderedIQD: 0,
          selectedCustomerId: '',
          selectedEmployeeId: '',
          success: completionMsg,
          error: null,
          isSubmitting: false,
        }));
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : t('failedToCompleteSale');
        updateProfileAtIndex(profileIndex, (profile) => ({
          ...profile,
          error: errorMessage,
          success: null,
          isSubmitting: false,
        }));
        setGlobalError(errorMessage);
      }
    },
    [activeProfileIndex, exchangeRate, profiles, products, token, updateProfileAtIndex, user, loadProducts],
  );

  const isScanningRef = useRef(false);

  const handleScan = useCallback(
    async (value: string, overridePrice?: number) => {
      // Clear search term in case anything got typed
      setSearchTerm('');
      if (searchInputRef.current) {
        searchInputRef.current.value = '';
      }

      if (!window.evaApi || !token) return;

      // Prevent double scanning (debounce)
      if (isScanningRef.current) return;

      // Lock scanning
      isScanningRef.current = true;

      const trimmedVal = (value || '').trim();
      const candidates = new Set<string>();
      candidates.add(trimmedVal);
      const stripped = trimmedVal.replace(/^0+/, '');
      if (stripped) {
        candidates.add(stripped);
        candidates.add('0' + stripped);
        candidates.add('00' + stripped);
        candidates.add('000' + stripped);
      }
      if (trimmedVal.startsWith('0')) {
        const s1 = trimmedVal.substring(1);
        if (s1) candidates.add(s1);
      } else {
        candidates.add('0' + trimmedVal);
      }
      if (trimmedVal.length === 12) {
        candidates.add('0' + trimmedVal);
      } else if (trimmedVal.length === 13 && trimmedVal.startsWith('0')) {
        candidates.add(trimmedVal.substring(1));
      }
      const candidateList = Array.from(candidates).filter(Boolean);

      const findInList = (list: Product[]): Product | undefined => {
        for (const c of candidateList) {
          const match = list.find((p) => p.barcode === c || p.sku === c);
          if (match) return match;
        }
        for (const c of candidateList) {
          const cLower = c.toLowerCase();
          const match = list.find(
            (p) => p.barcode?.toLowerCase() === cLower || p.sku.toLowerCase() === cLower,
          );
          if (match) return match;
        }
        return undefined;
      };

      // 1. Check in-memory products
      let variant = findInList(products);

      // 2. If not found in memory, query the database
      if (!variant) {
        try {
          const searchTerms = [trimmedVal];
          if (stripped && stripped !== trimmedVal) searchTerms.push(stripped);
          else searchTerms.push('0' + trimmedVal);

          for (const term of searchTerms) {
            const response = await window.evaApi.products.list(token, { search: term, limit: 10 });
            const items = response.products || response.items || [];
            variant = findInList(items);
            if (variant) break;
          }

          if (variant) {
            const matched = variant;
            setProducts((prev) => {
              if (prev.some((p) => p.id === matched.id)) return prev;
              return [...prev, matched];
            });
          }
        } catch (err) {
          console.error('Failed to query scanned product from database:', err);
        }
      }

      if (variant) {
        // Check stock before adding
        if (variant.stockOnHand <= 0) {
          playScanErrorSound();
          setScannerMessage(`"${variant.productName}" ${t('outOfStock')}`);
        } else {
          playScanSuccessSound();
          addToCart(variant, overridePrice);
          if (overridePrice != null && overridePrice > 0) {
            setScannerMessage(`${t('added')} ${variant.productName} (${overridePrice.toLocaleString('en-IQ')} IQD)`);
          } else {
            setScannerMessage(`${t('added')} ${variant.productName}`);
          }
        }
      } else {
        playScanErrorSound();
        setScannerMessage(`${t('noMatchFor')} ${value}`);
      }

      // Errors stay visible longer (2 s) so cashiers can read them; success clears fast (600 ms)
      const clearDelay = variant && variant.stockOnHand > 0 ? 600 : 2000;
      setTimeout(() => {
        setScannerMessage(null);
        setSearchTerm('');
        if (searchInputRef.current) {
          searchInputRef.current.value = '';
        }
        // Release lock after delay
        isScanningRef.current = false;
      }, clearDelay);
    },
    [products, addToCart, setSearchTerm, token, t],
  );

  const isModalOpen = Boolean(showShiftCloseModal || printSale || printZReport || isCompanionModalOpen);

  useBarcodeScanner({ onScan: handleScan, enabled: !isModalOpen });

  // ─── Listen for Real-Time Scans from Mobile Companion Scanner ─────────────
  useEffect(() => {
    if (!window.electronAPI?.companion?.onBarcodeScanned) return;
    const unsubscribe = window.electronAPI.companion.onBarcodeScanned(({ barcode, overridePrice }) => {
      if (barcode && !isModalOpen) {
        handleScan(barcode, overridePrice);
      }
    });
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [handleScan, isModalOpen]);

  const shortcutMap = useMemo(
    () => ({
      F1: () => navigate('/pos'),
      F2: () => navigate('/products'),
      F3: () => navigate('/customers'),
      F4: () => navigate('/reports'),
      F9: handleKickDrawer,
      F10: () => setShowShiftCloseModal(true),
      'Control+Enter': () => {
        if (!isSubmitting && cart.length > 0) {
          handleCompleteSale();
        }
      },
      Delete: removeLastItem,
      'Alt+1': () => setActiveProfileIndex(0),
      'Alt+2': () => setActiveProfileIndex(1),
      'Alt+3': () => setActiveProfileIndex(2),
      'Alt+4': () => setActiveProfileIndex(3),
    }),
    [navigate, handleCompleteSale, handleKickDrawer, setShowShiftCloseModal, isSubmitting, removeLastItem, cart.length],
  );

  useShortcutKeys(shortcutMap, !isModalOpen);

  // Read once on mount (avoids repeated localStorage reads on every render)
  const [requireEmployeeCheckout] = useState(() => localStorage.getItem('requireEmployeeCheckout') === 'true');

  return (
    <div className="Pos">
      <div className="Pos-layout">

        {/* ── LEFT: Cart Panel ─────────────────────── */}
        <section className="Pos-left">

          {/* Search Bar */}
          <div className="Pos-search">
            <Search size={18} className="Pos-searchIcon" />
            <input
              type="text"
              placeholder={t('scanBarcode')}
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  const currentValue = searchInputRef.current?.value || searchTerm;
                  const trimmedValue = currentValue.trim();
                  if (trimmedValue.length === 0) return;
                  if (trimmedValue.length >= 3) {
                    setSearchTerm('');
                    if (searchInputRef.current) searchInputRef.current.value = '';
                    handleScan(trimmedValue);
                  } else {
                    setScannerMessage(t('pleaseEnterBarcode'));
                    setTimeout(() => setScannerMessage(null), 2000);
                  }
                }
              }}
              ref={searchInputRef}
              autoComplete="off"
              data-barcode-input="true"
            />
            <button
              className="Pos-searchButton"
              onClick={() => {
                const currentValue = searchInputRef.current?.value || searchTerm;
                if (currentValue.trim().length >= 3) {
                  handleScan(currentValue.trim());
                } else {
                  setScannerMessage(t('pleaseEnterBarcode'));
                  setTimeout(() => setScannerMessage(null), 2000);
                }
              }}
              title={t('scan')}
            >
              {t('scan')}
            </button>
            <button
              type="button"
              onClick={() => setIsCompanionModalOpen(true)}
              className="Pos-companionButton"
              title="ربط كاميرا الهاتف كماسح باركود وفاحص أسعار عبر الواي فاي"
            >
              <Smartphone size={15} /> <span>ماسح الهاتف</span>
            </button>
          </div>

          {scannerMessage && <div className="Pos-scannerMessage">{scannerMessage}</div>}

          {/* Profile Tabs */}
          <div className="Pos-profileTabs">
            <div className="Pos-profileTabs-label">
              <strong>{t('posTabs')}</strong>
              <span>{t('holdUpToCustomers', { count: String(PROFILE_COUNT) })}</span>
            </div>
            <div className="Pos-profileTabs-buttons">
              {profiles.map((profile, index) => (
                <button
                  key={index}
                  type="button"
                  className={`Pos-profileTab ${index === activeProfileIndex ? 'active' : ''} ${profile.cart.length > 0 ? 'filled' : ''}`}
                  onClick={() => setActiveProfileIndex(index)}
                  title={
                    profile.cart.length > 0
                      ? `${profile.cart.length} ${profile.cart.length === 1 ? t('item') : t('items')} ${t('inCart')}`
                      : t('emptyTab')
                  }
                >
                  <span>{t('tab')} {index + 1}</span>
                  {profile.cart.length > 0 ? (
                    <small>{profile.cart.length} {profile.cart.length === 1 ? t('item') : t('items')}</small>
                  ) : (
                    <small>{t('empty')}</small>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Alerts */}
          {globalError && <div className="Pos-alert Pos-alert--error"><XCircle size={16} /> {globalError}</div>}
          {profileError && <div className="Pos-alert Pos-alert--error"><XCircle size={16} /> {profileError}</div>}
          {profileSuccess && <div className="Pos-alert Pos-alert--success"><CheckCircle2 size={16} /> {profileSuccess}</div>}

          {/* Cart Header */}
          <div className="Pos-cartHeader">
            <div className="Pos-cartHeaderTitle">
              <span className="Pos-cartTitle">{t('cart')}</span>
              {cart.length > 0 && (
                <span className="Pos-cartBadge">{cart.length}</span>
              )}
            </div>
            <div className="Pos-cartHeaderActions">
              {cart.length > 0 && (
                <button
                  className="Pos-clearButton"
                  onClick={async () => {
                    if (await confirmDialog(t('clearAllItems'))) {
                      updateCurrentProfile((profile) => ({
                        ...profile,
                        cart: [],
                        discountValue: 0,
                        isManualDiscount: false,
                        tenderedIQD: 0,
                        success: null,
                        error: null,
                      }));
                    }
                  }}
                  title={t('clearCart')}
                >
                  <Trash2 size={14} /> {t('clear')}
                </button>
              )}
              <button className="Pos-returnsButton" onClick={() => navigate('/returns')} title={t('processReturns')}>
                <RotateCcw size={14} /> {t('returns')}
              </button>
            </div>
          </div>

          {/* Cart Table */}
          <div className="Pos-cartTableWrapper">
            {cart.length === 0 ? (
              <div className="Pos-empty">
                <ScanLine size={36} strokeWidth={1.5} />
                <p className="Pos-emptyTitle">{t('noItemsInCart')}</p>
                <p className="Pos-emptyHint">امسح باركود القطعة أو اكتب رمزها ثم اضغط Enter</p>
                <dl className="Pos-emptyKeys">
                  <div><dt><kbd>Ctrl</kbd><kbd>Enter</kbd></dt><dd>{t('completeSale')}</dd></div>
                  <div><dt><kbd>F9</kbd></dt><dd>{t('kickDrawerShortcut') || 'فتح درج النقد'}</dd></div>
                  <div><dt><kbd>F10</kbd></dt><dd>{t('closeShiftShortcut') || 'إغلاق الصندوق'}</dd></div>
                  <div><dt><kbd>Alt</kbd><kbd>1–4</kbd></dt><dd>{t('posTabs')}</dd></div>
                </dl>
              </div>
            ) : (
              <table className="Pos-cartTable">
                <thead>
                  <tr>
                    <th>{t('itemHeader')}</th>
                    <th>{t('qty')}</th>
                    <th>{t('unitPrice')}</th>
                    <th>{t('lineTotal')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {cart.map((item) => (
                    <tr key={item.product.id}>
                      <td>
                        <div className="Pos-cartItem">
                          <span className="Pos-cartItemName">{item.product.productName}</span>
                          {(item.product.color || item.product.size) && (
                            <span className="Pos-cartItemVariant">
                              {[item.product.color, item.product.size].filter(Boolean).join(' / ')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="Pos-qtyControls">
                          <button onClick={() => updateQuantity(item.product.id, -1)}><Minus size={12} /></button>
                          <span key={item.quantity} className="w-tick">{Number.isInteger(item.quantity) ? item.quantity : Number(item.quantity.toFixed(2))}</span>
                          <button onClick={() => updateQuantity(item.product.id, 1)}><Plus size={12} /></button>
                        </div>
                      </td>
                      <td className="Pos-priceCell">
                        {item.overridePrice != null ? (
                          <span>
                            <span className="Pos-oldPrice">
                              {item.product.salePriceIQD.toLocaleString('en-IQ')}
                            </span>
                            <span className="Pos-newPrice">
                              {item.overridePrice.toLocaleString('en-IQ')}
                            </span>
                          </span>
                        ) : (
                          item.product.salePriceIQD.toLocaleString('en-IQ')
                        )}
                      </td>
                      <td className="Pos-lineTotal">
                        <span key={(item.overridePrice ?? item.product.salePriceIQD) * item.quantity} className="w-tick">
                          {((item.overridePrice ?? item.product.salePriceIQD) * item.quantity).toLocaleString('en-IQ')}
                        </span>
                      </td>
                      <td>
                        <button className="Pos-deleteButton" onClick={() => removeItem(item.product.id)} title={t('removeItem')}>
                          <X size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

        </section>

        {/* ── RIGHT: Checkout Sidebar ───────────────── */}
        <aside className="Pos-sidebar">

          {/* Customer */}
          <div className="Pos-field">
            <label className="Pos-fieldLabel">{t('customer')}</label>
            <div className="Pos-customerSearch">
              <input
                type="text"
                placeholder={t('searchCustomer') || 'Search by name or phone...'}
                value={customerSearchTerm}
                onChange={(e) => {
                  setCustomerSearchTerm(e.target.value);
                  setShowCustomerDropdown(true);
                }}
                onFocus={() => setShowCustomerDropdown(true)}
                onBlur={() => setTimeout(() => setShowCustomerDropdown(false), 200)}
              />
              {selectedCustomerId && (
                <button
                  type="button"
                  className="Pos-clearCustomer"
                  onClick={() => {
                    updateCurrentProfile((profile) => ({
                      ...profile,
                      selectedCustomerId: '',
                    }));
                    setCustomerSearchTerm('');
                  }}
                  title={t('clear')}
                >
                  <X size={12} />
                </button>
              )}
              {showCustomerDropdown && (
                <div className="Pos-customerDropdown">
                  <div
                    className={`Pos-customerOption ${selectedCustomerId === '' ? 'selected' : ''}`}
                    onMouseDown={() => {
                      updateCurrentProfile((profile) => ({
                        ...profile,
                        selectedCustomerId: '',
                      }));
                      setCustomerSearchTerm('');
                      setShowCustomerDropdown(false);
                    }}
                  >
                    {t('walkIn')}
                  </div>
                  {customers
                    .filter((c) => {
                      const search = customerSearchTerm.toLowerCase();
                      return (
                        c.name.toLowerCase().includes(search) ||
                        (c.phone && c.phone.includes(search))
                      );
                    })
                    .slice(0, 10)
                    .map((customer) => (
                      <div
                        key={customer.id}
                        className={`Pos-customerOption ${selectedCustomerId === customer.id ? 'selected' : ''}`}
                        onMouseDown={() => {
                          const custDiscount = customer.discountPercent && customer.discountPercent > 0 ? customer.discountPercent : 0;
                          updateCurrentProfile((profile) => ({
                            ...profile,
                            selectedCustomerId: customer.id,
                            ...(custDiscount > 0 && !profile.isManualDiscount ? {
                              discountMode: 'percent',
                              discountValue: custDiscount,
                              isManualDiscount: false, // Keep false so discount dynamically tracks running cart total
                            } : {}),
                          }));
                          setCustomerSearchTerm(customer.name);
                          setShowCustomerDropdown(false);
                        }}
                      >
                        <span className="Pos-customerName">{customer.name}</span>
                        {customer.phone && <span className="Pos-customerPhone">{customer.phone}</span>}
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>

          {/* Employee + Payment row */}
          <div className="Pos-fieldRow">
            <div className={`Pos-field ${requireEmployeeCheckout && !selectedEmployeeId && profileError === t('pleaseSelectEmployee') ? 'Pos-field--error' : ''}`}>
              <label className="Pos-fieldLabel">
                {t('employee')} {requireEmployeeCheckout && !selectedEmployeeId && profileError === t('pleaseSelectEmployee') && '*'}
              </label>
              <select
                value={selectedEmployeeId}
                onChange={(event) =>
                  updateCurrentProfile((profile) => ({
                    ...profile,
                    selectedEmployeeId: event.target.value ? Number(event.target.value) : '',
                    error: profile.error === t('pleaseSelectEmployee') ? null : profile.error,
                  }))
                }
              >
                <option value="">{t('selectEmployee')}</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>{emp.name}</option>
                ))}
              </select>
            </div>
            <div className="Pos-field">
              <label className="Pos-fieldLabel">{t('paymentMethod')}</label>
              <select
                value={paymentMethod}
                onChange={(event) => {
                  const newMethod = event.target.value as 'cash' | 'card' | 'mixed';
                  updateCurrentProfile((profile) => ({
                    ...profile,
                    paymentMethod: newMethod,
                    ...(newMethod === 'card' ? { tenderedIQD: 0 } : {}),
                    ...(newMethod === 'mixed' && (!profile.mixedCashIQD && !profile.mixedCardIQD) ? {
                      mixedCashIQD: Math.round(totalIQD / 2),
                      mixedCardIQD: totalIQD - Math.round(totalIQD / 2),
                    } : {}),
                  }));
                }}
              >
                <option value="cash">{t('cash')}</option>
                <option value="card">{t('card')}</option>
                <option value="mixed">{t('mixed')}</option>
              </select>
            </div>
          </div>

          {/* Mixed Payment Split Fields */}
          {paymentMethod === 'mixed' && (
            <div className="Pos-fieldRow Pos-mixedRow">
              <div className="Pos-field">
                <label className="Pos-fieldLabel">
                  {document.documentElement.dir === 'rtl' ? 'المبلغ نقداً (كاش)' : 'Cash Amount'}
                </label>
                <CalculatorInput
                  min={0}
                  max={totalIQD}
                  value={mixedCashIQD || 0}
                  placeholder={Math.round(totalIQD / 2).toLocaleString('en-IQ')}
                  onChange={(val) => {
                    const clampedCash = Math.min(Math.max(0, val), totalIQD);
                    updateCurrentProfile((p) => ({
                      ...p,
                      mixedCashIQD: clampedCash,
                      mixedCardIQD: Math.max(0, totalIQD - clampedCash),
                    }));
                  }}
                  className="Pos-mixedInput"
                />
              </div>
              <div className="Pos-field">
                <label className="Pos-fieldLabel">
                  {document.documentElement.dir === 'rtl' ? 'المبلغ بالبطاقة (كي كارد)' : 'Card Amount'}
                </label>
                <CalculatorInput
                  min={0}
                  max={totalIQD}
                  value={mixedCardIQD || 0}
                  placeholder={(totalIQD - Math.round(totalIQD / 2)).toLocaleString('en-IQ')}
                  onChange={(val) => {
                    const clampedCard = Math.min(Math.max(0, val), totalIQD);
                    updateCurrentProfile((p) => ({
                      ...p,
                      mixedCardIQD: clampedCard,
                      mixedCashIQD: Math.max(0, totalIQD - clampedCard),
                    }));
                  }}
                  className="Pos-mixedInput"
                />
              </div>
            </div>
          )}

          {/* Discount */}
          <div className="Pos-field">
            <label className="Pos-fieldLabel">{t('discount')}</label>
            <div className="Pos-discountModes">
              <button
                type="button"
                className={discountMode === 'finalPrice' ? 'active' : ''}
                onClick={() =>
                  updateCurrentProfile((profile) => ({
                    ...profile,
                    discountMode: 'finalPrice',
                    discountValue: subtotalIQD,
                    isManualDiscount: false,
                  }))
                }
              >
                <DollarSign size={13} /> {t('finalPrice') || 'Final'}
              </button>
              <button
                type="button"
                className={discountMode === 'percent' ? 'active' : ''}
                onClick={() =>
                  updateCurrentProfile((profile) => ({
                    ...profile,
                    discountMode: 'percent',
                    discountValue: 0,
                    isManualDiscount: false,
                  }))
                }
              >
                % {t('percent')}
              </button>
              <button
                type="button"
                className={discountMode === 'amount' ? 'active' : ''}
                onClick={() =>
                  updateCurrentProfile((profile) => ({
                    ...profile,
                    discountMode: 'amount',
                    discountValue: 0,
                    isManualDiscount: false,
                  }))
                }
              >
                <Banknote size={13} /> {t('amount')}
              </button>
            </div>
            <div className="Pos-discountInput">
              {discountMode === 'finalPrice' ? (
                <CalculatorInput
                  min={0}
                  max={subtotalIQD}
                  value={discountValue}
                  onChange={(value) =>
                    updateCurrentProfile((profile) => ({
                      ...profile,
                      discountValue: value,
                      isManualDiscount: true,
                    }))
                  }
                  placeholder={t('enterFinalPrice') || 'e.g. 40+50+45'}
                />
              ) : discountMode === 'amount' ? (
                <CalculatorInput
                  min={0}
                  max={subtotalIQD}
                  value={discountValue}
                  onChange={(value) =>
                    updateCurrentProfile((profile) => ({
                      ...profile,
                      discountValue: value,
                      isManualDiscount: true,
                    }))
                  }
                  placeholder={t('amount') || '0'}
                />
              ) : (
                <NumberInput
                  min="0"
                  max={100}
                  value={discountValue}
                  onChange={(event) =>
                    updateCurrentProfile((profile) => ({
                      ...profile,
                      discountValue: Number(event.target.value) || 0,
                      isManualDiscount: true,
                    }))
                  }
                  placeholder="0-100"
                />
              )}
              {discountValue > 0 && (
                <button
                  className="Pos-clearDiscount"
                  onClick={() =>
                    updateCurrentProfile((profile) => ({
                      ...profile,
                      discountValue: profile.discountMode === 'finalPrice' ? subtotalIQD : 0,
                      isManualDiscount: false,
                    }))
                  }
                  title={t('clearDiscount')}
                >
                  <X size={12} />
                </button>
              )}
            </div>


          </div>

          {/* Summary, set as the receipt slip */}
          <div className="Pos-summary Pos-receipt">
            <div className="Pos-summaryRow">
              <span>{t('subtotal')}</span>
              <span className="num">{subtotalIQD.toLocaleString('en-IQ')}</span>
            </div>
            {discountIQD > 0 && (
              <div className="Pos-summaryRow Pos-discountRow">
                <span>
                  {t('discount')} (
                  {discountMode === 'percent'
                    ? `${discountValue}%`
                    : discountMode === 'finalPrice'
                      ? `${subtotalIQD > 0 ? ((discountIQD / subtotalIQD) * 100).toFixed(1) : 0}%`
                      : t('amount')}
                  )
                </span>
                <span className="num">−{discountIQD.toLocaleString('en-IQ')}</span>
              </div>
            )}
            <div className="Pos-summaryTotal">
              <span>{t('total')}</span>
              <strong className="num">
                <span key={totalIQD} className="w-tick">{totalIQD.toLocaleString('en-IQ')}</span> <small>IQD</small>
              </strong>
            </div>
            {user?.role === 'admin' && (
              <>
                <div className={`Pos-summaryRow Pos-profitRow${profitIQD < 0 ? ' is-loss' : ''}`}>
                  <span>
                    <DollarSign size={13} /> {profitIQD < 0 ? (t('estimatedLoss') || 'الخسارة المقدرة') : t('estimatedProfit')}
                  </span>
                  <span className="num">
                    {profitIQD < 0 ? `-${Math.abs(profitIQD).toLocaleString('en-IQ')} IQD` : `${profitIQD.toLocaleString('en-IQ')} IQD`}
                  </span>
                </div>
                <div className={`Pos-summaryRow Pos-marginRow${profitIQD < 0 ? ' is-loss' : ''}`}>
                  <span>{t('profitStats') || 'Margin / Multiplier'}</span>
                  <strong className="num">
                    {profitPercent}% ({profitMultiplier}x)
                  </strong>
                </div>
              </>
            )}
          </div>



          {/* Cash Received & Change Calculator (Collapsible Dropdown) */}
          {paymentMethod !== 'card' && (() => {
            const cashDue = paymentMethod === 'cash' ? totalIQD : mixedCashIQD;
            const hasCashDue = cashDue > 0;
            const quickBills = hasCashDue ? getQuickCashAmounts(cashDue) : [5000, 10000, 25000, 50000];
            const change = tenderedIQD - cashDue;
            const changeState = change > 0 ? 'due' : change === 0 ? 'exact' : 'short';

            return (
              <div
                className={`Pos-tenderCard ${isTenderOpen ? 'is-open' : ''} ${
                  !hasCashDue
                    ? 'Pos-tenderCard--idle'
                    : tenderedIQD > 0
                      ? `Pos-tenderCard--${changeState}`
                      : ''
                }`}
              >
                <button
                  type="button"
                  className="Pos-tenderToggle"
                  onClick={toggleTenderOpen}
                  aria-expanded={isTenderOpen}
                >
                  <span className="Pos-tenderTitle">
                    <Banknote size={14} />
                    <span>{t('tenderedAmount')}</span>
                  </span>
                  <span className="Pos-tenderToggleRight">
                    {!isTenderOpen && hasCashDue && tenderedIQD > 0 && (
                      <span className={`Pos-tenderMiniBadge ${changeState}`}>
                        {changeState === 'due'
                          ? `${t('changeDue')}: ${change.toLocaleString('en-IQ')}`
                          : changeState === 'exact'
                            ? t('paidInFull')
                            : `-${Math.abs(change).toLocaleString('en-IQ')}`}
                      </span>
                    )}
                    <ChevronDown
                      size={15}
                      className={`Pos-tenderChevron ${isTenderOpen ? 'rotated' : ''}`}
                    />
                  </span>
                </button>

                <div className={`Pos-tenderCollapse ${isTenderOpen ? 'open' : ''}`}>
                  <div className="Pos-tenderBody">
                    <div className="Pos-tenderInputWrap">
                      <CalculatorInput
                        min={0}
                        value={hasCashDue ? tenderedIQD : 0}
                        emptyOnZero
                        disabled={!hasCashDue}
                        placeholder={t('enterTenderedAmount')}
                        onChange={(val) =>
                          updateCurrentProfile((p) => ({ ...p, tenderedIQD: Math.max(0, val) }))
                        }
                        className="Pos-tenderInput"
                      />
                      {hasCashDue && tenderedIQD > 0 && (
                        <button
                          type="button"
                          className="Pos-tenderClear"
                          onClick={() => updateCurrentProfile((p) => ({ ...p, tenderedIQD: 0 }))}
                          title={t('clear')}
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>

                    {quickBills.length > 0 && (
                      <div className="Pos-tenderPresets">
                        {quickBills.map((bill) => {
                          const isActive = hasCashDue && tenderedIQD === bill;
                          return (
                            <button
                              key={bill}
                              type="button"
                              disabled={!hasCashDue}
                              className={`Pos-presetBtn ${isActive ? 'active' : ''}`}
                              onClick={() =>
                                updateCurrentProfile((p) => ({
                                  ...p,
                                  tenderedIQD: isActive ? 0 : bill,
                                }))
                              }
                            >
                              {bill.toLocaleString('en-IQ')}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {hasCashDue && tenderedIQD > 0 && (
                      <div className={`Pos-changeBox ${changeState}`}>
                        <span className="Pos-changeBoxLabel">
                          {changeState === 'due'
                            ? t('changeDue')
                            : changeState === 'exact'
                              ? t('paidInFull')
                              : t('remainingToPay')}
                        </span>
                        <strong className="Pos-changeBoxAmount">
                          {Math.abs(change).toLocaleString('en-IQ')} IQD
                        </strong>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Complete Button */}
          <button
            className="Pos-completeButton"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!isSubmitting && cart.length > 0) {
                handleCompleteSale();
              }
            }}
            disabled={isSubmitting || cart.length === 0}
            title={cart.length === 0 ? t('addItemsFirst') : t('completeSaleEnter')}
          >
            {isSubmitting ? (
              <>
                <Loader2 size={18} className="spin" /> {t('processing')}
              </>
            ) : (
              <>
                <span className="Pos-completeLabel">{t('completeSale')}</span>
                <span className="Pos-completeAmount num">{totalIQD.toLocaleString('en-IQ')} IQD</span>
                <span className="Pos-completeKeys" aria-hidden><kbd>Ctrl</kbd><kbd>Enter</kbd></span>
              </>
            )}
          </button>

        </aside>
      </div>

      <PrintingModal
        visible={!!printSale}
        sale={printSale ?? undefined}
        printerName={preferredPrinter}
        onPrinterChange={setPreferredPrinter}
        onClose={() => setPrintSale(null)}
        autoPrint={true}
      />

      <PrintingModal
        visible={!!printZReport}
        zReportData={printZReport}
        printerName={preferredPrinter}
        onPrinterChange={setPreferredPrinter}
        onClose={() => setPrintZReport(null)}
        autoPrint={false}
      />

      <ShiftCloseModal
        visible={showShiftCloseModal}
        onClose={() => setShowShiftCloseModal(false)}
        branchId={user?.branchId || undefined}
        onShiftClosed={(closingRecord) => {
          setPrintZReport(closingRecord);
        }}
      />

      <CompanionQrModal
        isOpen={isCompanionModalOpen}
        onClose={() => setIsCompanionModalOpen(false)}
      />
    </div>
  );
};

export default PosPage;
