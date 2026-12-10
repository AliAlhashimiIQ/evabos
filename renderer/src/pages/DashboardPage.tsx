import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useNavigate } from 'react-router-dom';
import {
  RefreshCw,
  AlertTriangle,
  ArrowLeft,
  ShoppingCart,
  Package,
  BarChart3,
  Database,
  Receipt,
} from 'lucide-react';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { SkeletonCard } from '../components/Skeleton';
import { formatEnglishDateTime } from '../utils/dateTime';
import './Pages.css';
import './DashboardPage.css';

type DashboardKPIs = import('../types/electron').DashboardKPIs;
type PeakHourData = import('../types/electron').PeakHourData;
type PeakDayData = import('../types/electron').PeakDayData;

type DateRangePreset = 'today' | 'yesterday' | 'last7days' | 'last30days' | 'thisMonth' | 'lastMonth' | 'allTime' | 'custom';


const DashboardPage = (): JSX.Element => {
  const { token, user } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [kpis, setKpis] = useState<DashboardKPIs | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [datePreset, setDatePreset] = useState<DateRangePreset>('today');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [peakHoursData, setPeakHoursData] = useState<PeakHourData[]>([]);
  const [peakDaysData, setPeakDaysData] = useState<PeakDayData[]>([]);

  const formatDate = (date: Date): string => {
    return date.toISOString().split('T')[0];
  };

  const getDateRange = (preset: DateRangePreset): { startDate: string; endDate: string } => {
    const today = new Date();
    today.setHours(12, 0, 0, 0);

    switch (preset) {
      case 'today':
        return { startDate: formatDate(today), endDate: formatDate(today) };
      case 'yesterday': {
        const y = new Date(today);
        y.setDate(y.getDate() - 1);
        return { startDate: formatDate(y), endDate: formatDate(y) };
      }
      case 'last7days': {
        const s = new Date(today);
        s.setDate(s.getDate() - 6);
        return { startDate: formatDate(s), endDate: formatDate(today) };
      }
      case 'last30days': {
        const s = new Date(today);
        s.setDate(s.getDate() - 29);
        return { startDate: formatDate(s), endDate: formatDate(today) };
      }
      case 'thisMonth': {
        const first = new Date(today.getFullYear(), today.getMonth(), 1);
        first.setHours(12, 0, 0, 0);
        return { startDate: formatDate(first), endDate: formatDate(today) };
      }
      case 'lastMonth': {
        const first = new Date(today.getFullYear(), today.getMonth() - 1, 1);
        first.setHours(12, 0, 0, 0);
        const last = new Date(today.getFullYear(), today.getMonth(), 0);
        last.setHours(12, 0, 0, 0);
        return { startDate: formatDate(first), endDate: formatDate(last) };
      }
      case 'allTime':
        return { startDate: '2020-01-01', endDate: formatDate(today) };
      case 'custom':
        if (customStartDate && customEndDate) {
          return { startDate: customStartDate, endDate: customEndDate };
        }
        return { startDate: formatDate(today), endDate: formatDate(today) };
      default:
        return { startDate: formatDate(today), endDate: formatDate(today) };
    }
  };

  const loadKPIs = useCallback(
    async (isRefresh = false) => {
      if (!window.evaApi || !token) {
        setError(t('desktopBridgeUnavailable') || 'Desktop bridge unavailable.');
        setLoading(false);
        return;
      }

      try {
        if (!isRefresh) setLoading(true);
        const branchId = user?.branchId ?? undefined;
        const dateRange = getDateRange(datePreset);

        const [data, peakHours, peakDays] = await Promise.all([
          window.evaApi.dashboard.getKPIs(token, branchId, dateRange),
          window.evaApi.reports.peakHours(token, {
            startDate: dateRange.startDate,
            endDate: dateRange.endDate,
            branchId,
          }),
          window.evaApi.reports.peakDays(token, {
            startDate: dateRange.startDate,
            endDate: dateRange.endDate,
            branchId,
          }),
        ]);

        setKpis(data);
        setPeakHoursData(peakHours || []);
        setPeakDaysData(peakDays || []);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : t('failedToLoadData'));
      } finally {
        setLoading(false);
      }
    },
    [token, user?.branchId, datePreset, customStartDate, customEndDate]
  );

  useEffect(() => {
    if (token) {
      loadKPIs();
    }
  }, [token, datePreset, customStartDate, customEndDate]);

  // Net Profit & Profit Margin
  const netProfit = kpis ? kpis.todaySales.profitIQD - kpis.todayExpenses : 0;
  const profitMargin =
    kpis && kpis.todaySales.totalIQD > 0
      ? ((kpis.todaySales.profitIQD / kpis.todaySales.totalIQD) * 100).toFixed(1)
      : '0.0';

  const PRESETS: Array<{ id: typeof datePreset; label: string }> = [
    { id: 'today', label: t('today') },
    { id: 'yesterday', label: t('yesterday') },
    { id: 'last7days', label: t('last7days') },
    { id: 'last30days', label: t('last30days') },
    { id: 'thisMonth', label: t('thisMonth') },
    { id: 'allTime', label: t('allTime') },
    { id: 'custom', label: t('customRange') },
  ];

  const fmt = (n: number) => Math.round(n).toLocaleString('en-IQ');
  const signed = (n: number) => (n < 0 ? `−${fmt(Math.abs(n))}` : fmt(n));
  const PAYMENT_LABELS: Record<string, string> = { cash: t('cash') || 'نقدي', card: t('card') || 'بطاقة', mixed: t('mixed') || 'مختلط' };

  const hours = peakHoursData.filter((h) => h.hour >= 8 && h.hour <= 23);
  const maxHour = Math.max(...hours.map((h) => h.saleCount), 1);
  const peakHour = hours.reduce((m, h) => (h.saleCount > m.saleCount ? h : m), hours[0] || { hour: 0, saleCount: 0, totalSalesIQD: 0 });
  const maxDay = Math.max(...peakDaysData.map((d) => d.saleCount), 1);
  const peakDay = peakDaysData.reduce((m, d) => (d.saleCount > m.saleCount ? d : m), peakDaysData[0] || { dayName: '—', saleCount: 0 });

  return (
    <div className="Page DashboardPage">
      <div className="Dash-toolbar">
        <p className="Dash-greeting">
          {t('welcomeBack')}، <strong>{user?.username}</strong>
        </p>
        <div className="Dash-toolbarEnd">
          <div className="Dash-segment" role="tablist" aria-label="الفترة">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                role="tab"
                aria-selected={datePreset === p.id}
                className={datePreset === p.id ? 'active' : ''}
                onClick={() => setDatePreset(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
          {datePreset === 'custom' && (
            <div className="Dash-range">
              <input type="date" value={customStartDate} onChange={(e) => setCustomStartDate(e.target.value)} />
              <span>{t('to')}</span>
              <input type="date" value={customEndDate} onChange={(e) => setCustomEndDate(e.target.value)} />
            </div>
          )}
          <button className="Dash-iconBtn" onClick={() => loadKPIs(true)} disabled={loading} title={t('refresh')} aria-label={t('refresh')}>
            <RefreshCw size={16} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {error && <div className="Dash-error">{error}</div>}

      {loading && !kpis ? (
        <div className="Dash-statement">
          <SkeletonCard />
        </div>
      ) : kpis ? (
        <section className="Dash-statement" aria-label="ملخص الفترة">
          <div className="Dash-lead">
            <span className="Dash-label">{datePreset === 'today' ? t('todaySales') : t('totalRevenue')}</span>
            <div className="Dash-leadValue num">
              <AnimatedNumber value={kpis.todaySales.totalIQD} />
              <small>IQD</small>
            </div>
            <span className="Dash-leadMeta">
              <span className="num">{kpis.todaySales.count}</span> {t('sales')} ·{' '}
              <span className="num">{kpis.todaySales.totalItemsSold}</span> {t('productsSold')}
            </span>
          </div>

          <dl className="Dash-figures">
            <div>
              <dt>{t('totalProfit')}</dt>
              <dd className={`num ${kpis.todaySales.profitIQD < 0 ? 'neg' : 'pos'}`}>{signed(kpis.todaySales.profitIQD)}</dd>
              <span className="Dash-sub">{t('margin')} <span className="num">{profitMargin}%</span></span>
            </div>
            <div>
              <dt>{t('netProfit')}</dt>
              <dd className={`num ${netProfit < 0 ? 'neg' : 'pos'}`}>{signed(netProfit)}</dd>
              <span className="Dash-sub">{t('afterExpenses')}</span>
            </div>
            <div>
              <dt>{t('expenses')}</dt>
              <dd className="num">{fmt(kpis.todayExpenses)}</dd>
              <button className="Dash-subLink" onClick={() => navigate('/expenses')}>
                {t('viewDetails')} <ArrowLeft size={12} />
              </button>
            </div>
            <div>
              <dt>{t('avgTicket')}</dt>
              <dd className="num">{fmt(kpis.todaySales.avgTicket)}</dd>
              <span className="Dash-sub">
                ~<span className="num">{Math.round(kpis.todaySales.totalItemsSold / (kpis.todaySales.count || 1))}</span> {t('items')} / {t('sale')}
              </span>
            </div>
          </dl>
        </section>
      ) : null}

      {kpis && kpis.lowStockCount > 0 && (
        <button className="Dash-alert" onClick={() => navigate('/reports')}>
          <AlertTriangle size={16} />
          <span>
            <strong className="num">{kpis.lowStockCount}</strong> {t('items')} {t('needAttention')} — {t('lowStock')}
          </span>
          <span className="Dash-alertAction">
            {t('viewReports')} <ArrowLeft size={13} />
          </span>
        </button>
      )}

      <div className="Dash-grid">
        <section className="Dash-panel Dash-span7">
          <header className="Dash-panelHead">
            <h2>{t('peakHours')}</h2>
            {peakHour && peakHour.saleCount > 0 && (
              <span className="Dash-panelNote">
                {t('peakHour')} <strong className="num">{peakHour.hour}:00</strong>
              </span>
            )}
          </header>
          <div className="Dash-bars">
            {hours.map((h) => (
              <div key={h.hour} className="Dash-barCol" title={`${h.hour}:00 — ${h.saleCount} ${t('sales')} · ${fmt(h.totalSalesIQD)} IQD`}>
                <div className={`Dash-bar${h === peakHour && h.saleCount > 0 ? ' is-peak' : ''}`} style={{ height: `${Math.max((h.saleCount / maxHour) * 100, 3)}%` }} />
                <span className="num">{h.hour}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="Dash-panel Dash-span5">
          <header className="Dash-panelHead">
            <h2>{t('peakDays')}</h2>
            {peakDay && peakDay.saleCount > 0 && (
              <span className="Dash-panelNote">
                <strong>{peakDay.dayName}</strong>
              </span>
            )}
          </header>
          <div className="Dash-bars">
            {peakDaysData.map((d) => (
              <div key={d.dayOfWeek} className="Dash-barCol" title={`${d.dayName} — ${d.saleCount} ${t('sales')} · ${fmt(d.totalSalesIQD)} IQD`}>
                <div className={`Dash-bar${d === peakDay && d.saleCount > 0 ? ' is-peak' : ''}`} style={{ height: `${Math.max((d.saleCount / maxDay) * 100, 3)}%` }} />
                <span>{d.dayName}</span>
              </div>
            ))}
          </div>
        </section>

        {kpis && (
          <section className="Dash-panel Dash-span7">
            <header className="Dash-panelHead">
              <h2>{t('recentSales')}</h2>
              <button onClick={() => navigate('/sales')} className="Dash-link">
                {t('viewAll')} <ArrowLeft size={13} />
              </button>
            </header>
            {kpis.recentSales.length === 0 ? (
              <div className="Dash-empty">
                <Receipt size={28} strokeWidth={1.5} />
                <p>{t('noSalesToday')}</p>
                <button onClick={() => navigate('/pos')} className="Dash-primary">
                  <ShoppingCart size={15} /> {t('startSelling')}
                </button>
              </div>
            ) : (
              <table className="Dash-table">
                <tbody>
                  {kpis.recentSales.slice(0, 6).map((sale) => (
                    <tr key={sale.id} onClick={() => navigate(`/sales/${sale.id}`)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && navigate(`/sales/${sale.id}`)}>
                      <td className="num Dash-id">#{sale.id}</td>
                      <td>
                        <span className="Dash-muted">
                          {sale.items?.length || 1} {t('items')} · {PAYMENT_LABELS[sale.paymentMethod || 'cash'] ?? sale.paymentMethod}
                        </span>
                      </td>
                      <td className="Dash-muted num">{formatEnglishDateTime(sale.saleDate)}</td>
                      <td className="num Dash-amount">{fmt(sale.totalIQD)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}

        {kpis && (
          <section className="Dash-panel Dash-span5">
            <header className="Dash-panelHead">
              <h2>{t('topSelling')}</h2>
              <button onClick={() => navigate('/reports')} className="Dash-link">
                {t('viewReports')} <ArrowLeft size={13} />
              </button>
            </header>
            {!kpis.topSellingItems || kpis.topSellingItems.length === 0 ? (
              <div className="Dash-empty">
                <Package size={28} strokeWidth={1.5} />
                <p>{t('noSalesYet')}</p>
              </div>
            ) : (
              <ol className="Dash-rank">
                {kpis.topSellingItems.slice(0, 5).map((item, idx) => {
                  const maxQty = kpis.topSellingItems[0]?.totalQty || 1;
                  return (
                    <li key={`${item.sku}-${idx}`}>
                      <span className="Dash-rankNo num">{idx + 1}</span>
                      <div className="Dash-rankBody">
                        <div className="Dash-rankLine">
                          <span className="Dash-rankName">
                            {item.productName}
                            {(item.color || item.size) && <small> · {[item.color, item.size].filter(Boolean).join(' / ')}</small>}
                          </span>
                          <span className="num">{item.totalQty}</span>
                        </div>
                        <div className="Dash-track">
                          <div style={{ width: `${Math.round((item.totalQty / maxQty) * 100)}%` }} />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        )}
      </div>

      <nav className="Dash-quick" aria-label={t('quickActions')}>
        <button onClick={() => navigate('/pos')} className="Dash-primary">
          <ShoppingCart size={16} /> {t('newSale')}
        </button>
        <button onClick={() => navigate('/products')}>
          <Package size={16} /> {t('addProduct')}
        </button>
        <button onClick={() => navigate('/reports')}>
          <BarChart3 size={16} /> {t('viewReports')}
        </button>
        <button onClick={() => navigate('/backup')}>
          <Database size={16} /> {t('backupData')}
        </button>
      </nav>
    </div>
  );
};

export default DashboardPage;
