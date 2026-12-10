import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Lock, LogOut, Moon, PanelRightClose, PanelRightOpen, Search, Sun, Unlock } from 'lucide-react';
import { PageTransition } from '../components/PageTransition';
import { ShortcutOverlay } from '../components/ShortcutOverlay';
import { CommandPalette, type Command } from '../components/CommandPalette';
import { BrandMark } from '../components/BrandMark';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import { BRAND } from '../brand';
import { NAV_GROUPS, findNavItem, type Role } from './navigation';
import './MainLayout.css';

const COLLAPSE_KEY = 'wasl_sidebar_collapsed';

/** Lives in its own component so the once-a-minute tick never re-renders the page below it. */
const HeaderClock = memo(function HeaderClock(): JSX.Element {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    // Align ticks to the minute boundary, then tick once a minute.
    const timeout = setTimeout(() => {
      setNow(new Date());
      interval = setInterval(() => setNow(new Date()), 60_000);
    }, 60_000 - (Date.now() % 60_000));
    return () => {
      clearTimeout(timeout);
      if (interval) clearInterval(interval);
    };
  }, []);

  return (
    <div className="Layout-clock" title="الوقت الحالي">
      <span className="Layout-clockTime">
        {now.toLocaleTimeString('ar-IQ', { hour: 'numeric', minute: '2-digit', hour12: true })}
      </span>
      <span className="Layout-clockDate">
        {now.toLocaleDateString('ar-IQ', { weekday: 'long', day: 'numeric', month: 'long' })}
      </span>
    </div>
  );
});

const ROLE_LABELS: Record<Role, string> = {
  admin: 'مسؤول النظام',
  manager: 'مدير',
  cashier: 'كاشير',
};

const MainLayout = (): JSX.Element => {
  const { user, logout, posLocked, lockPos, unlockPos, hasRole } = useAuth();
  const { t } = useLanguage();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [appVersion, setAppVersion] = useState<string>('');
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    window.electronAPI?.getAppVersion?.().then((v) => v && setAppVersion(v)).catch(() => undefined);
  }, []);

  const role = (user?.role ?? 'cashier') as Role;
  const label = useCallback((key: string, fallback: string) => t(key) || fallback, [t]);

  const groups = useMemo(
    () =>
      NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((item) => item.roles.includes(role)) })).filter(
        (g) => g.items.length > 0,
      ),
    [role],
  );

  const current = findNavItem(location.pathname);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1');
      return !c;
    });
  };

  const toggleTheme = useCallback(() => setTheme(theme === 'dark' ? 'light' : 'dark'), [theme, setTheme]);

  const handleLockToggle = useCallback(async () => {
    if (posLocked) await unlockPos();
    else await lockPos();
  }, [posLocked, lockPos, unlockPos]);

  const handleLogout = useCallback(async () => {
    await logout();
    navigate('/login');
  }, [logout, navigate]);

  const commands = useMemo<Command[]>(() => {
    const pages: Command[] = groups.flatMap((g) =>
      g.items.map((item) => ({
        id: item.to,
        label: label(item.labelKey, item.fallback),
        hint: item.hint,
        icon: item.icon,
        keywords: item.keywords,
        shortcut: item.shortcut,
        group: 'الصفحات',
        run: () => navigate(item.to),
      })),
    );
    const actions: Command[] = [
      { id: 'theme', label: theme === 'dark' ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن', icon: theme === 'dark' ? Sun : Moon, keywords: 'theme dark light مظهر', group: 'أوامر', run: toggleTheme },
      ...(hasRole(['admin', 'manager'])
        ? [{ id: 'lock', label: posLocked ? 'فتح قفل نقطة البيع' : 'قفل نقطة البيع', icon: posLocked ? Unlock : Lock, keywords: 'lock قفل', group: 'أوامر', run: () => void handleLockToggle() }]
        : []),
      { id: 'logout', label: 'تسجيل الخروج', icon: LogOut, keywords: 'logout sign out خروج', group: 'أوامر', run: () => void handleLogout() },
    ];
    return [...pages, ...actions];
  }, [groups, label, navigate, theme, toggleTheme, hasRole, posLocked, handleLockToggle, handleLogout]);

  // Global keys: Ctrl+K opens the palette; F1–F4 jump between the busiest pages from anywhere.
  useEffect(() => {
    const allowed = new Set(groups.flatMap((g) => g.items.map((i) => i.to)));
    const fkeys: Record<string, string> = { F1: '/pos', F2: '/products', F3: '/customers', F4: '/reports' };
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
        return;
      }
      const dest = fkeys[e.key];
      if (dest && !e.repeat && !e.ctrlKey && !e.altKey && allowed.has(dest) && location.pathname !== '/pos') {
        e.preventDefault();
        navigate(dest);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [groups, navigate, location.pathname]);

  const initial = (user?.username?.[0] || 'U').toUpperCase();
  const isManager = hasRole(['admin', 'manager']);

  return (
    <div className={`Layout${collapsed ? ' is-collapsed' : ''}`}>
      <aside className="Layout-sidebar" aria-label="القائمة الرئيسية">
        <div className="Layout-brand">
          <BrandMark size={30} className="Layout-brandMark" />
          <div className="Layout-brandText">
            <span className="Layout-brandName">{BRAND.nameAr}</span>
            <span className="Layout-brandSub">
              {BRAND.name}
              {appVersion && <span className="Layout-version">v{appVersion}</span>}
            </span>
          </div>
          <button
            type="button"
            className="Layout-iconBtn Layout-collapseBtn"
            onClick={toggleCollapsed}
            title={collapsed ? 'توسيع القائمة' : 'طي القائمة'}
            aria-label={collapsed ? 'توسيع القائمة' : 'طي القائمة'}
          >
            {collapsed ? <PanelRightOpen size={17} /> : <PanelRightClose size={17} />}
          </button>
        </div>

        <nav className="Layout-nav">
          {groups.map((group) => (
            <div className="Layout-navGroup" key={group.label || 'top'}>
              {group.label && <div className="Layout-navGroupLabel">{group.label}</div>}
              {group.items.map((item) => {
                const text = label(item.labelKey, item.fallback);
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) => `Layout-navLink${isActive ? ' active' : ''}`}
                    title={collapsed ? text : undefined}
                  >
                    <item.icon size={18} className="Layout-navIcon" aria-hidden />
                    <span className="Layout-navLabel">{text}</span>
                    {item.shortcut && <kbd className="Layout-navKey">{item.shortcut}</kbd>}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="Layout-sidebarFooter">
          <div className="Layout-user">
            <div className="Layout-avatar" aria-hidden>
              {initial}
            </div>
            <div className="Layout-userMeta">
              <span className="Layout-userName">{user?.username ?? '—'}</span>
              <span className="Layout-userRole">{t(`${role}Role`) || ROLE_LABELS[role]}</span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="Layout-iconBtn Layout-logout"
              title={t('logout') || 'تسجيل الخروج'}
              aria-label={t('logout') || 'تسجيل الخروج'}
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <div className="Layout-main">
        <header className="Layout-header">
          <div className="Layout-title">
            <h1>{current ? label(current.labelKey, current.fallback) : t('appName') || BRAND.nameAr}</h1>
            <span>{current?.hint ?? BRAND.tagline}</span>
          </div>

          <button type="button" className="Layout-search" onClick={() => setPaletteOpen(true)}>
            <Search size={15} aria-hidden />
            <span>انتقل إلى صفحة أو أمر</span>
            <kbd>Ctrl K</kbd>
          </button>

          <div className="Layout-headerEnd">
            <HeaderClock />
            <button
              type="button"
              onClick={toggleTheme}
              className="Layout-iconBtn"
              title={theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'}
              aria-label={theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'}
            >
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            {isManager && (
              <button
                type="button"
                onClick={handleLockToggle}
                className={`Layout-lock${posLocked ? ' is-locked' : ''}`}
                title={posLocked ? t('unlockPOS') || 'فتح القفل' : t('lockPOS') || 'قفل نقطة البيع'}
              >
                {posLocked ? <Lock size={15} /> : <Unlock size={15} />}
                <span>{posLocked ? t('locked') || 'مقفل' : t('lockPOS') || 'قفل'}</span>
              </button>
            )}
          </div>
        </header>

        <main className="Layout-content">
          <PageTransition>
            <Outlet />
          </PageTransition>
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} commands={commands} />
      <ShortcutOverlay />
    </div>
  );
};

export default MainLayout;
