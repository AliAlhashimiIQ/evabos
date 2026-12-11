import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useNavigate } from 'react-router-dom';
import { RefreshCw, ArrowLeft, ArrowUp, ArrowDown, ShoppingCart, Package, Receipt, Wallet, PackageX } from 'lucide-react';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { SkeletonCard } from '../components/Skeleton';
import { formatEnglishDateTime } from '../utils/dateTime';
import './Pages.css';
import './DashboardPage.css';

type DashboardKPIs = import('../types/electron').DashboardKPIs;
type PeakHourData = import('../types/electron').PeakHourData;
type PeakDayData = import('../types/electron').PeakDayData;
type ShiftSummary = import('../types/electron').CurrentShiftSummary;

type DateRangePreset = 'today' | 'yesterday' | 'last7days' | 'last30days' | 'thisMonth' | 'allTime' | 'custom';
type Range = { startDate: string; endDate: string };

const DAY_MS = 86_400_000;
const FIRST_HOUR = 8;
const LAST_HOUR = 23;

/** Local calendar date as YYYY-MM-DD (noon avoids the UTC shift of toISOString). */
const ymd = (d: Date): string => {
  const x = new Date(d);
  x.setHours(12, 0, 0, 0);
  return x.toISOString().split('T')[0];
};
const shiftDays = (dateStr: string, days: number): string => ymd(new Date(Date.parse(`${dateStr}T12:00:00`) + days * DAY_MS));
const spanDays = (r: Range): number => Math.round((Date.parse(`${r.endDate}T12:00:00`) - Date.parse(`${r.startDate}T12:00:00`)) / DAY_MS) + 1;

const fmt = (n: number) => Math.round(n).toLocaleString('en-IQ');
const signed = (n: number) => (n < 0 ? `−${fmt(Math.abs(n))}` : fmt(n));
const compact = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1_000_000) return `${(n / 1_000_000).toFixed(a >= 10_000_000 ? 0 : 1)}M`;
  if (a >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(Math.round(n));
};
const pctChange = (cur: number, prev: number): number | null => (prev > 0 ? ((cur - prev) / prev) * 100 : null);

/** Cumulative sales per hour across the store's day, from per-hour totals. */
const cumulative = (hours: PeakHourData[], uptoHour = LAST_HOUR): Array<number | null> => {
  const byHour = new Map(hours.map((h) => [h.hour, h.totalSalesIQD]));
  let running = 0;
  for (let h = 0; h < FIRST_HOUR; h++) running += byHour.get(h) ?? 0;
  const out: Array<number | null> = [];
  for (let h = FIRST_HOUR; h <= LAST_HOUR; h++) {
    running += byHour.get(h) ?? 0;
    out.push(h <= uptoHour ? running : null);
  }
  return out;
};

/* ── Change indicator: arrow + percent, never colour alone ── */
const Delta = ({ value, invert = false, suffix }: { value: number | null; invert?: boolean; suffix: string }) => {
  if (value === null || !isFinite(value)) return <span className="Dash-delta is-flat">{suffix}</span>;
  const up = value >= 0;
  const good = invert ? !up : up;
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <span className={`Dash-delta ${Math.abs(value) < 0.5 ? 'is-flat' : good ? 'is-good' : 'is-bad'}`}>
      <Icon size={12} strokeWidth={2.5} aria-hidden />
      <span className="num">{Math.abs(value).toFixed(Math.abs(value) < 10 ? 1 : 0)}%</span>
      <span className="Dash-deltaText">{suffix}</span>
    </span>
  );
};

/* ── Pace chart: running total through the day vs the comparison day ── */
const PaceChart = ({
  current,
  previous,
  labels,
}: {
  current: Array<number | null>;
  previous: Array<number | null>;
  labels: { current: string; previous: string };
}) => {
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = current.length;
  const max = Math.max(1, ...current.map((v) => v ?? 0), ...previous.map((v) => v ?? 0));
  const pad = { top: 12, bottom: 22, left: 8, right: 44 };
  const W = size.w;
  const H = size.h;
  const iw = Math.max(1, W - pad.left - pad.right);
  const ih = Math.max(1, H - pad.top - pad.bottom);
  // RTL: the day reads from right (morning) to left (night)
  const x = (i: number) => pad.left + iw - (i / (n - 1)) * iw;
  const y = (v: number) => pad.top + ih - (v / max) * ih;
  const path = (series: Array<number | null>) =>
    series.reduce((acc, v, i) => (v === null ? acc : `${acc}${acc ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`), '');
  const lastIdx = current.reduce<number>((m, v, i) => (v !== null ? i : m), -1);
  const ticks = [0, 0.5, 1].map((f) => f * max);

  const onMove = (e: React.MouseEvent) => {
    const rect = wrap.current?.getBoundingClientRect();
    if (!rect) return;
    const rel = (pad.left + iw - (e.clientX - rect.left)) / iw;
    setHover(Math.min(n - 1, Math.max(0, Math.round(rel * (n - 1)))));
  };

  return (
    <div className="Dash-pace" ref={wrap} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
      {W > 0 && (
        <svg width={W} height={H} role="img" aria-label={`${labels.current} / ${labels.previous}`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={pad.left + iw} y1={y(t)} y2={y(t)} className="Dash-paceGrid" />
              <text x={pad.left + iw + 6} y={y(t) + 4} className="Dash-paceTick">{compact(t)}</text>
            </g>
          ))}
          {Array.from({ length: n }, (_, i) => i)
            .filter((i) => (FIRST_HOUR + i) % (W < 520 ? 4 : 2) === 0)
            .map((i) => (
              <text key={i} x={x(i)} y={H - 6} textAnchor="middle" className="Dash-paceTick">
                {FIRST_HOUR + i}
              </text>
            ))}
          <path d={path(previous)} className="Dash-paceLine is-prev" />
          <path d={path(current)} className="Dash-paceLine is-cur" pathLength={1} />
          {lastIdx >= 0 && current[lastIdx] !== null && (
            <circle cx={x(lastIdx)} cy={y(current[lastIdx] as number)} r={4.5} className="Dash-paceDot" />
          )}
          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={pad.top + ih} className="Dash-paceCursor" />
              {previous[hover] !== null && <circle cx={x(hover)} cy={y(previous[hover] as number)} r={3.5} className="Dash-paceDot is-prev" />}
              {current[hover] !== null && <circle cx={x(hover)} cy={y(current[hover] as number)} r={3.5} className="Dash-paceDot" />}
            </g>
          )}
        </svg>
      )}
      {hover !== null && W > 0 && (
        <div
          className="Dash-paceTip"
          style={{ left: Math.min(Math.max(x(hover) - 80, 0), W - 160) }}
        >
          <strong className="num">{FIRST_HOUR + hover}:00</strong>
          <span>
            <i className="Dash-key is-cur" /> {labels.current}
            <b className="num">{current[hover] === null ? '—' : fmt(current[hover] as number)}</b>
          </span>
          <span>
            <i className="Dash-key is-prev" /> {labels.previous}
            <b className="num">{previous[hover] === null ? '—' : fmt(previous[hover] as number)}</b>
          </span>
        </div>
      )}
    </div>
  );
};

const DashboardPage = (): JSX.Element => {
  const { token, user } = useAuth();
  const { t, language } = useLanguage();
  const navigate = useNavigate();
  const L = (ar: string, en: string) => (language === 'ar' ? ar : en);

  const [kpis, setKpis] = useState<DashboardKPIs | null>(null);
  const [prevKpis, setPrevKpis] = useState<DashboardKPIs | null>(null);
  const [hours, setHours] = useState<PeakHourData[]>([]);
  const [prevHours, setPrevHours] = useState<PeakHourData[]>([]);
  const [days, setDays] = useState<PeakDayData[]>([]);
  const [shift, setShift] = useState<ShiftSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [datePreset, setDatePreset] = useState<DateRangePreset>('today');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [rhythm, setRhythm] = useState<'hours' | 'days'>('hours');

  const today = ymd(new Date());

  const range = useMemo<Range>(() => {
    switch (datePreset) {
      case 'yesterday':
        return { startDate: shiftDays(today, -1), endDate: shiftDays(today, -1) };
      case 'last7days':
        return { startDate: shiftDays(today, -6), endDate: today };
      case 'last30days':
        return { startDate: shiftDays(today, -29), endDate: today };
      case 'thisMonth':
        return { startDate: `${today.slice(0, 8)}01`, endDate: today };
      case 'allTime':
        return { startDate: '2020-01-01', endDate: today };
      case 'custom':
        return customStartDate && customEndDate ? { startDate: customStartDate, endDate: customEndDate } : { startDate: today, endDate: today };
      default:
        return { startDate: today, endDate: today };
    }
  }, [datePreset, customStartDate, customEndDate, today]);

  /** The period this one is judged against: the same length, immediately before it. */
  const prevRange = useMemo<Range | null>(() => {
    if (datePreset === 'allTime') return null;
    if (datePreset === 'thisMonth') {
      const start = new Date(Date.parse(`${range.startDate}T12:00:00`));
      start.setMonth(start.getMonth() - 1);
      const startStr = ymd(start);
      return { startDate: startStr, endDate: shiftDays(startStr, spanDays(range) - 1) };
    }
    const len = spanDays(range);
    return { startDate: shiftDays(range.startDate, -len), endDate: shiftDays(range.startDate, -1) };
  }, [datePreset, range]);

  const singleDay = range.startDate === range.endDate;
  const isToday = singleDay && range.endDate === today;

  const load = useCallback(
    async (isRefresh = false) => {
      if (!window.evaApi || !token) {
        setError(t('desktopBridgeUnavailable') || 'Desktop bridge unavailable.');
        setLoading(false);
        return;
      }
      try {
        if (!isRefresh) setLoading(true);
        const branchId = user?.branchId ?? undefined;
        const api = window.evaApi;
        const hourParams = (r: Range) => ({ startDate: r.startDate, endDate: r.endDate, branchId });
        const [cur, prev, curHours, prvHours, curDays, drawer] = await Promise.allSettled([
          api.dashboard.getKPIs(token, branchId, range),
          prevRange ? api.dashboard.getKPIs(token, branchId, prevRange) : Promise.resolve(null),
          api.reports.peakHours(token, hourParams(range)),
          singleDay && prevRange ? api.reports.peakHours(token, hourParams(prevRange)) : Promise.resolve([]),
          singleDay ? Promise.resolve([]) : api.reports.peakDays(token, hourParams(range)),
          api.shifts.getCurrentSummary(token, branchId),
        ]);
        if (cur.status === 'rejected') throw cur.reason;
        setKpis(cur.value);
        setPrevKpis(prev.status === 'fulfilled' ? prev.value : null);
        setHours(curHours.status === 'fulfilled' ? curHours.value || [] : []);
        setPrevHours(prvHours.status === 'fulfilled' ? prvHours.value || [] : []);
        setDays(curDays.status === 'fulfilled' ? curDays.value || [] : []);
        setShift(drawer.status === 'fulfilled' ? drawer.value : null);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : t('failedToLoadData'));
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [token, user?.branchId, range, prevRange, singleDay],
  );

  useEffect(() => {
    if (token) load();
  }, [token, load]);

  useEffect(() => {
    if (singleDay) setRhythm('hours');
  }, [singleDay]);

  const PRESETS: Array<{ id: DateRangePreset; label: string }> = [
    { id: 'today', label: t('today') },
    { id: 'yesterday', label: t('yesterday') },
    { id: 'last7days', label: t('last7days') },
    { id: 'last30days', label: t('last30days') },
    { id: 'thisMonth', label: t('thisMonth') },
    { id: 'allTime', label: t('allTime') },
    { id: 'custom', label: t('customRange') },
  ];
  const PAYMENT_LABELS: Record<string, string> = { cash: t('cash') || 'نقدي', card: t('card') || 'بطاقة', mixed: t('mixed') || 'مختلط' };

  /* ── Derived figures ── */
  const sales = kpis?.todaySales;
  const prevSales = prevKpis?.todaySales;
  const netProfit = kpis ? kpis.todaySales.profitIQD - kpis.todayExpenses : 0;
  const prevNet = prevKpis ? prevKpis.todaySales.profitIQD - prevKpis.todayExpenses : 0;
  const margin = sales && sales.totalIQD > 0 ? (sales.profitIQD / sales.totalIQD) * 100 : 0;

  const nowHour = new Date().getHours();
  const curCum = useMemo(() => cumulative(hours, isToday ? nowHour : LAST_HOUR), [hours, isToday, nowHour]);
  const prevCum = useMemo(() => cumulative(prevHours), [prevHours]);
  // Fair comparison for an unfinished day: what the previous day had sold by this same hour
  const prevSameTime = useMemo(() => {
    if (!isToday) return null;
    const idx = Math.min(Math.max(nowHour - FIRST_HOUR, 0), prevCum.length - 1);
    return nowHour < FIRST_HOUR ? 0 : prevCum[idx] ?? 0;
  }, [isToday, nowHour, prevCum]);
  const curSoFar = hours.reduce((a, h) => a + (isToday && h.hour > nowHour ? 0 : h.totalSalesIQD), 0);

  const leadChange = isToday
    ? pctChange(curSoFar, prevSameTime ?? 0)
    : prevSales
      ? pctChange(sales?.totalIQD ?? 0, prevSales.totalIQD)
      : null;

  const prevName = isToday
    ? L('أمس', 'yesterday')
    : datePreset === 'yesterday'
      ? L('أول أمس', 'the day before')
      : L('الفترة السابقة', 'previous period');
  const leadSuffix = isToday ? L('عن أمس لنفس الساعة', 'vs. yesterday at this hour') : L(`عن ${prevName}`, `vs. ${prevName}`);
  const figSuffix = L(`عن ${prevName}`, `vs. ${prevName}`);

  const leadLabel =
    datePreset === 'today'
      ? t('todaySales')
      : datePreset === 'yesterday'
        ? L('مبيعات أمس', "Yesterday's sales")
        : L('صافي المبيعات للفترة', 'Net sales for the period');

  const rangeNote = singleDay ? range.startDate : `${range.startDate} — ${range.endDate}`;

  const hourBars = hours.filter((h) => h.hour >= FIRST_HOUR && h.hour <= LAST_HOUR);
  const maxHour = Math.max(...hourBars.map((h) => h.saleCount), 1);
  const peakHour = hourBars.reduce<PeakHourData | null>((m, h) => (!m || h.saleCount > m.saleCount ? h : m), null);
  const maxDay = Math.max(...days.map((d) => d.saleCount), 1);
  const peakDay = days.reduce<PeakDayData | null>((m, d) => (!m || d.saleCount > m.saleCount ? d : m), null);

  const restock = kpis?.lowStockItems ?? [];
  const lowCount = kpis?.lowStockCount ?? 0;

  const shiftCash = shift ? shift.cashSalesIQD + (shift.mixedSalesCashIQD ?? 0) : 0;
  const shiftCard = shift ? shift.cardSalesIQD + (shift.mixedSalesCardIQD ?? 0) : 0;
  const shiftOut = shift ? shift.cashRefundsIQD + shift.exchangeCashIQD + shift.expensesIQD : 0;
  const shiftStart = shift?.shiftStartTime
    ? new Date(shift.shiftStartTime).toLocaleTimeString(language === 'ar' ? 'ar-IQ' : 'en-US', { hour: 'numeric', minute: '2-digit' })
    : null;

  return (
    <div className="Page DashboardPage">
      {/* ── Period ── */}
      <div className="Dash-toolbar">
        <div className="Dash-segment" role="tablist" aria-label={L('الفترة', 'Period')}>
          {PRESETS.map((p) => (
            <button key={p.id} role="tab" aria-selected={datePreset === p.id} className={datePreset === p.id ? 'active' : ''} onClick={() => setDatePreset(p.id)}>
              {p.label}
            </button>
          ))}
        </div>
        {datePreset === 'custom' && (
          <div className="Dash-range">
            <input type="date" value={customStartDate} onChange={(e) => setCustomStartDate(e.target.value)} aria-label={L('من', 'From')} />
            <span>{t('to')}</span>
            <input type="date" value={customEndDate} onChange={(e) => setCustomEndDate(e.target.value)} aria-label={L('إلى', 'To')} />
          </div>
        )}
        <div className="Dash-toolbarEnd">
          <button className="Dash-iconBtn" onClick={() => load(true)} disabled={loading} title={t('refresh')} aria-label={t('refresh')}>
            <RefreshCw size={16} className={loading ? 'spin' : ''} />
          </button>
          <button className="Dash-primary" onClick={() => navigate('/pos')}>
            <ShoppingCart size={16} /> {t('newSale')} <kbd>F1</kbd>
          </button>
        </div>
      </div>

      {error && <div className="Dash-error">{error}</div>}

      {/* ── The day's statement: lead figure, pace, ruled figures ── */}
      {loading && !kpis ? (
        <div className="Dash-statement">
          <SkeletonCard />
        </div>
      ) : kpis && sales ? (
        <section className="Dash-statement" aria-label={L('ملخص الفترة', 'Period summary')}>
          <div className="Dash-hero">
            <div className="Dash-lead">
              <span className="Dash-label">
                {leadLabel} <span className="Dash-range-note num">{rangeNote}</span>
              </span>
              <div className="Dash-leadValue num">
                <AnimatedNumber value={sales.totalIQD} />
                <small>IQD</small>
              </div>
              {prevRange && <Delta value={leadChange} suffix={leadSuffix} />}
              <dl className="Dash-leadFacts">
                <div>
                  <dt>{t('sales')}</dt>
                  <dd className="num">{sales.count}</dd>
                </div>
                <div>
                  <dt>{L('قطع مباعة', 'Items sold')}</dt>
                  <dd className="num">{sales.totalItemsSold}</dd>
                </div>
                <div>
                  <dt>{t('avgTicket')}</dt>
                  <dd className="num">{fmt(sales.avgTicket)}</dd>
                </div>
              </dl>
            </div>

            {singleDay && prevRange ? (
              <div className="Dash-heroChart">
                <div className="Dash-heroChartHead">
                  <span>{L('المبيعات التراكمية خلال اليوم', 'Running total through the day')}</span>
                  <span className="Dash-legend">
                    <span><i className="Dash-key is-cur" /> {isToday ? L('اليوم', 'Today') : L('هذا اليوم', 'This day')}</span>
                    <span><i className="Dash-key is-prev" /> {prevName}</span>
                  </span>
                </div>
                <PaceChart
                  current={curCum}
                  previous={prevCum}
                  labels={{ current: isToday ? L('اليوم', 'Today') : L('هذا اليوم', 'This day'), previous: prevName }}
                />
              </div>
            ) : (
              <div className="Dash-heroChart">
                <div className="Dash-heroChartHead">
                  <span>{prevRange ? L(`مقارنة مع ${prevName}`, `Compared with the ${prevName}`) : L('منذ البداية', 'Since the start')}</span>
                  {prevRange && (
                    <span className="Dash-legend">
                      <span><i className="Dash-key is-cur" /> {L('هذه الفترة', 'This period')}</span>
                      <span><i className="Dash-key is-prev" /> {prevName}</span>
                    </span>
                  )}
                </div>
                <div className="Dash-compare">
                  {[
                    { label: L('صافي المبيعات', 'Net sales'), cur: sales.totalIQD, prev: prevSales?.totalIQD ?? 0 },
                    { label: t('totalProfit'), cur: sales.profitIQD, prev: prevSales?.profitIQD ?? 0 },
                    { label: t('expenses'), cur: kpis.todayExpenses, prev: prevKpis?.todayExpenses ?? 0 },
                  ].map((row) => {
                    const top = Math.max(row.cur, row.prev, 1);
                    return (
                      <div className="Dash-compareRow" key={row.label}>
                        <span className="Dash-compareLabel">{row.label}</span>
                        <div className="Dash-compareBars">
                          <div className="Dash-compareBar is-cur" style={{ width: `${Math.max((row.cur / top) * 100, 1)}%` }} />
                          {prevRange && <div className="Dash-compareBar is-prev" style={{ width: `${Math.max((row.prev / top) * 100, 1)}%` }} />}
                        </div>
                        <span className="Dash-compareVal num">
                          {compact(row.cur)}
                          {prevRange && <small>{compact(row.prev)}</small>}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <dl className="Dash-figures">
            <div>
              <dt>{t('totalProfit')}</dt>
              <dd className={`num ${sales.profitIQD < 0 ? 'neg' : 'pos'}`}>{signed(sales.profitIQD)}</dd>
              <span className="Dash-sub">
                {t('margin')} <span className="num">{margin.toFixed(1)}%</span>
              </span>
              {prevSales && !isToday && <Delta value={pctChange(sales.profitIQD, prevSales.profitIQD)} suffix={figSuffix} />}
              {prevSales && isToday && <span className="Dash-sub">{L('أمس كاملاً', 'All of yesterday')} <span className="num">{fmt(prevSales.profitIQD)}</span></span>}
            </div>
            <div>
              <dt>{t('netProfit')}</dt>
              <dd className={`num ${netProfit < 0 ? 'neg' : 'pos'}`}>{signed(netProfit)}</dd>
              <span className="Dash-sub">{t('afterExpenses')}</span>
              {prevKpis && !isToday && <Delta value={prevNet > 0 ? pctChange(netProfit, prevNet) : null} suffix={figSuffix} />}
              {prevKpis && isToday && <span className="Dash-sub">{L('أمس كاملاً', 'All of yesterday')} <span className="num">{signed(prevNet)}</span></span>}
            </div>
            <div>
              <dt>{t('expenses')}</dt>
              <dd className="num">{fmt(kpis.todayExpenses)}</dd>
              <button className="Dash-subLink" onClick={() => navigate('/expenses')}>
                {t('viewDetails')} <ArrowLeft size={12} />
              </button>
              {prevKpis && !isToday && <Delta value={pctChange(kpis.todayExpenses, prevKpis.todayExpenses)} invert suffix={figSuffix} />}
            </div>
          </dl>
        </section>
      ) : null}

      {/* ── Now: drawer, restock, best sellers ── */}
      {kpis && (
        <div className="Dash-grid">
          <section className="Dash-panel Dash-span4 Dash-drawer">
            <header className="Dash-panelHead">
              <h2>
                <Wallet size={16} aria-hidden /> {L('الصندوق الآن', 'Cash drawer now')}
              </h2>
              {shiftStart && <span className="Dash-panelNote">{L('منذ', 'Since')} <span className="num">{shiftStart}</span></span>}
            </header>
            {shift ? (
              <>
                <div className="Dash-drawerValue">
                  <span className="Dash-label">{L('النقد المتوقع في الدرج', 'Expected cash in drawer')}</span>
                  <strong className="num">
                    {fmt(shift.expectedCashIQD)} <small>IQD</small>
                  </strong>
                </div>
                <dl className="Dash-ledger">
                  <div>
                    <dt>{L('رصيد الافتتاح', 'Opening cash')}</dt>
                    <dd className="num">{fmt(shift.openingCashIQD)}</dd>
                  </div>
                  <div>
                    <dt>{L('مبيعات نقدية', 'Cash sales')}</dt>
                    <dd className="num is-in">+{fmt(shiftCash)}</dd>
                  </div>
                  <div>
                    <dt>{L('مرتجعات ومصروفات', 'Refunds & expenses')}</dt>
                    <dd className="num is-out">−{fmt(shiftOut)}</dd>
                  </div>
                  <div className="is-aside">
                    <dt>{L('بطاقة (خارج الدرج)', 'Card (not in drawer)')}</dt>
                    <dd className="num">{fmt(shiftCard)}</dd>
                  </div>
                </dl>
                <button className="Dash-link Dash-panelFoot" onClick={() => navigate('/pos')}>
                  {L('إغلاق الوردية من نقطة البيع', 'Close the shift from the POS')} <kbd>F10</kbd>
                </button>
              </>
            ) : (
              <div className="Dash-empty">
                <Wallet size={26} strokeWidth={1.5} />
                <p>{L('لا توجد وردية مفتوحة', 'No open shift')}</p>
              </div>
            )}
          </section>

          <section className="Dash-panel Dash-span4">
            <header className="Dash-panelHead">
              <h2>
                <PackageX size={16} aria-hidden /> {L('يحتاج إعادة طلب', 'Needs restocking')}
              </h2>
              {lowCount > 0 && <span className="Dash-count num">{lowCount}</span>}
            </header>
            {restock.length === 0 ? (
              <div className="Dash-empty">
                <Package size={26} strokeWidth={1.5} />
                <p>{L('المخزون جيد — لا شيء تحت الحد الأدنى', 'Stock is fine — nothing below its minimum')}</p>
              </div>
            ) : (
              <>
                <ul className="Dash-restock">
                  {restock.slice(0, 5).map((item) => (
                    <li key={item.sku}>
                      <div>
                        <span className="Dash-rankName">{item.productName}</span>
                        <small>
                          {[item.color, item.size].filter(Boolean).join(' / ')} · <span className="num">{item.sku}</span>
                        </small>
                      </div>
                      <span className={`Dash-qty ${item.quantity <= 0 ? 'is-out' : 'is-low'}`}>
                        {item.quantity <= 0 ? L('نفد', 'Out') : <><span className="num">{item.quantity}</span> {L('متبقي', 'left')}</>}
                      </span>
                    </li>
                  ))}
                </ul>
                <button className="Dash-link Dash-panelFoot" onClick={() => navigate('/products')}>
                  {lowCount > 5 ? L(`عرض كل الـ ${lowCount}`, `See all ${lowCount}`) : L('فتح المنتجات', 'Open products')} <ArrowLeft size={13} />
                </button>
              </>
            )}
          </section>

          <section className="Dash-panel Dash-span4">
            <header className="Dash-panelHead">
              <h2>{t('topSelling')}</h2>
              <span className="Dash-panelNote">{L('بالقطع', 'By units')}</span>
            </header>
            {!kpis.topSellingItems || kpis.topSellingItems.length === 0 ? (
              <div className="Dash-empty">
                <Package size={26} strokeWidth={1.5} />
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
                        <span className="Dash-rankMeta num">{fmt(item.revenueIQD)} IQD</span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          {/* ── Rhythm + recent sales ── */}
          <section className="Dash-panel Dash-span7">
            <header className="Dash-panelHead">
              <h2>{rhythm === 'hours' ? t('peakHours') : t('peakDays')}</h2>
              <div className="Dash-panelTools">
                {rhythm === 'hours' && peakHour && peakHour.saleCount > 0 && (
                  <span className="Dash-panelNote">
                    {t('peakHour')} <strong className="num">{peakHour.hour}:00</strong>
                  </span>
                )}
                {rhythm === 'days' && peakDay && peakDay.saleCount > 0 && (
                  <span className="Dash-panelNote">
                    {L('أقوى يوم', 'Best day')} <strong>{peakDay.dayName}</strong>
                  </span>
                )}
                {!singleDay && (
                  <div className="Dash-mini" role="tablist" aria-label={L('العرض', 'View')}>
                    <button role="tab" aria-selected={rhythm === 'hours'} className={rhythm === 'hours' ? 'active' : ''} onClick={() => setRhythm('hours')}>
                      {L('ساعات', 'Hours')}
                    </button>
                    <button role="tab" aria-selected={rhythm === 'days'} className={rhythm === 'days' ? 'active' : ''} onClick={() => setRhythm('days')}>
                      {L('أيام', 'Days')}
                    </button>
                  </div>
                )}
              </div>
            </header>
            {rhythm === 'hours' ? (
              hourBars.some((h) => h.saleCount > 0) ? (
                <div className="Dash-bars">
                  {hourBars.map((h) => (
                    <div key={h.hour} className="Dash-barCol" title={`${h.hour}:00 — ${h.saleCount} ${t('sales')} · ${fmt(h.totalSalesIQD)} IQD`}>
                      <span className="Dash-barVal num">{h.saleCount || ''}</span>
                      <div className={`Dash-bar${h === peakHour ? ' is-peak' : ''}`} style={{ height: `${Math.max((h.saleCount / maxHour) * 100, 2)}%` }} />
                      <span className="num">{h.hour}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="Dash-empty">
                  <Receipt size={26} strokeWidth={1.5} />
                  <p>{t('noSalesToday')}</p>
                </div>
              )
            ) : (
              <div className="Dash-bars">
                {days.map((d) => (
                  <div key={d.dayOfWeek} className="Dash-barCol" title={`${d.dayName} — ${d.saleCount} ${t('sales')} · ${fmt(d.totalSalesIQD)} IQD`}>
                    <span className="Dash-barVal num">{d.saleCount || ''}</span>
                    <div className={`Dash-bar${d === peakDay ? ' is-peak' : ''}`} style={{ height: `${Math.max((d.saleCount / maxDay) * 100, 2)}%` }} />
                    <span>{d.dayName}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="Dash-panel Dash-span5">
            <header className="Dash-panelHead">
              <h2>{t('recentSales')}</h2>
              <button onClick={() => navigate('/sales')} className="Dash-link">
                {t('viewAll')} <ArrowLeft size={13} />
              </button>
            </header>
            {kpis.recentSales.length === 0 ? (
              <div className="Dash-empty">
                <Receipt size={26} strokeWidth={1.5} />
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
                        <span className="Dash-muted Dash-when num">{formatEnglishDateTime(sale.saleDate)}</span>
                      </td>
                      <td className="num Dash-amount">{fmt(sale.totalIQD)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export default DashboardPage;
