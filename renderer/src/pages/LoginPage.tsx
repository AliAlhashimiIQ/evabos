import React, { useState, useEffect } from 'react';
import { Eye, EyeOff, LogIn, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { PasswordChangeModal } from '../components/PasswordChangeModal';
import { BrandMark } from '../components/BrandMark';
import { BRAND } from '../brand';
import './Pages.css';
import './LoginPage.css';

interface PendingLogin {
  token: string;
  username: string;
}

const LoginPage = (): JSX.Element => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [pendingLogin, setPendingLogin] = useState<PendingLogin | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [storeName, setStoreName] = useState<string>('');
  const [today] = useState(() => new Date());
  const { login, user } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  useEffect(() => {
    window.electronAPI?.getSetting?.('receipt_store_name')
      .then((name) => name && setStoreName(name))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (user && !pendingLogin) {
      navigate('/pos', { replace: true });
    }
  }, [user, navigate, pendingLogin]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) {
      setError(t('pleaseEnterUsernameAndPassword') || 'يرجى إدخال اسم المستخدم وكلمة المرور');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Direct API call to check for requiresPasswordChange
      const response = await window.evaApi.auth.login(username, password);
      if (response) {
        if (response.requiresPasswordChange) {
          // User needs to change password - show modal
          setPendingLogin({ token: response.token, username: response.username });
        } else {
          // Normal login flow
          const success = await login(username, password);
          if (success) {
            navigate('/pos', { replace: true });
          } else {
            setError(t('loginFailed') || 'تعذّر تسجيل الدخول، حاول مرة أخرى');
          }
        }
      } else {
        setError(t('invalidCredentials') || 'اسم المستخدم أو كلمة المرور غير صحيحة');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('loginFailed') || 'تعذّر تسجيل الدخول');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordChangeSuccess = async () => {
    // Password changed successfully, complete login
    setPendingLogin(null);
    const success = await login(username, password);
    if (success) {
      navigate('/pos', { replace: true });
    }
  };

  const handleLogout = async () => {
    if (pendingLogin) {
      // Logout the pending session
      try {
        await window.evaApi.auth.logout(pendingLogin.token);
      } catch {
        // Ignore errors
      }
    }
    setPendingLogin(null);
    setUsername('');
    setPassword('');
  };

  return (
    <div className="Page LoginPage">
      {pendingLogin && (
        <PasswordChangeModal
          token={pendingLogin.token}
          username={pendingLogin.username}
          onSuccess={handlePasswordChangeSuccess}
          onLogout={handleLogout}
        />
      )}
      <main className="LoginPage-panel">
        <div className="LoginPage-brand">
          <BrandMark size={36} />
          <div>
            <span className="LoginPage-brandName">{BRAND.nameAr}</span>
            <span className="LoginPage-brandSub">{BRAND.tagline}</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="LoginPage-form" noValidate>
          <div className="LoginPage-heading">
            <h1>{t('signIn') || 'تسجيل الدخول'}</h1>
            <p>أدخل بيانات حسابك لفتح الصندوق.</p>
          </div>

          {error && (
            <div className="LoginPage-error" role="alert">
              {error}
            </div>
          )}

          <div className="LoginPage-field">
            <label htmlFor="username">{t('username')}</label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={t('enterUsername') || 'أدخل اسم المستخدم'}
              autoFocus
              autoComplete="username"
              spellCheck={false}
              disabled={loading}
            />
          </div>

          <div className="LoginPage-field">
            <label htmlFor="password">{t('password')}</label>
            <div className="LoginPage-password">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyUp={(e) => setCapsLock(e.getModifierState('CapsLock'))}
                placeholder={t('enterPassword') || 'أدخل كلمة المرور'}
                autoComplete="current-password"
                disabled={loading}
              />
              <button
                type="button"
                className="LoginPage-reveal"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                title={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {capsLock && <span className="LoginPage-hint">زر Caps Lock مفعّل</span>}
          </div>

          <button type="submit" className="LoginPage-button" disabled={loading || !username || !password}>
            {loading ? <Loader2 size={17} className="spin" /> : <LogIn size={17} />}
            {loading ? t('signingIn') || 'جاري تسجيل الدخول…' : t('signIn') || 'تسجيل الدخول'}
          </button>
        </form>

        <footer className="LoginPage-footer">
          © {today.getFullYear()} {BRAND.name} · {BRAND.nameAr}
        </footer>
      </main>

      <aside className="LoginPage-stage" aria-hidden>
        <div className="LoginPage-slip">
          <div className="LoginPage-slipHead">
            <BrandMark size={28} />
            <strong>{storeName || 'متجرك'}</strong>
            <span className="num">
              {today.toLocaleDateString('en-GB')} · {today.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
          <ul className="LoginPage-slipLines">
            <li><span>البيع بالباركود</span><span className="num">✓</span></li>
            <li><span>المخزون والمقاسات والألوان</span><span className="num">✓</span></li>
            <li><span>الطلبات أونلاين والتوصيل</span><span className="num">✓</span></li>
            <li><span>المرتجعات والاستبدال</span><span className="num">✓</span></li>
            <li><span>الصندوق وتسليم البنك</span><span className="num">✓</span></li>
            <li><span>تقارير الأرباح</span><span className="num">✓</span></li>
          </ul>
          <div className="LoginPage-slipTotal">
            <span>جاهز للبيع</span>
            <strong className="num">100%</strong>
          </div>
          <div className="LoginPage-slipFoot">شكراً لاختياركم {BRAND.nameAr}</div>
        </div>
      </aside>
    </div>
  );
};

export default LoginPage;

