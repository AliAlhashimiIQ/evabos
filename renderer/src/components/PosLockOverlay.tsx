import React, { useState, useRef, useEffect } from 'react';
import { Lock, Unlock, KeyRound, Eye, EyeOff, ShieldAlert, Loader2, LogOut } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import './PosLockOverlay.css';

export function PosLockOverlay(): JSX.Element | null {
  const { posLocked, unlockPos, user, logout } = useAuth();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (posLocked) {
      setPassword('');
      setError(null);
      // Auto-focus password input after animation
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [posLocked]);

  if (!posLocked) {
    return null;
  }

  const handleUnlock = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (!password.trim()) {
      setError('يرجى إدخال كلمة المرور لفك القفل');
      inputRef.current?.focus();
      return;
    }

    setUnlocking(true);
    setError(null);
    try {
      await unlockPos(password.trim());
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'كلمة المرور غير صحيحة');
      inputRef.current?.focus();
      inputRef.current?.select();
    } finally {
      setUnlocking(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (err) {
      console.error('Failed to logout from lock screen:', err);
    }
  };

  const getRoleLabel = (role?: string) => {
    if (role === 'admin') return 'مسؤول النظام';
    if (role === 'manager') return 'مدير المتجر';
    return 'كاشير';
  };

  return (
    <div className="PosLockOverlay" dir="rtl">
      {/* Background overlay (clicking outside does NOT unlock) */}
      <div className="PosLockOverlay-backdrop" />

      <div className="PosLockOverlay-card">
        {/* Animated Security Emblem */}
        <div className="PosLockOverlay-emblemWrap">
          <div className="PosLockOverlay-emblemPulse" />
          <div className="PosLockOverlay-emblem">
            <Lock size={30} strokeWidth={2.4} />
          </div>
        </div>

        {/* Title & Explanatory Copy */}
        <div className="PosLockOverlay-header">
          <h2 className="PosLockOverlay-title">نقطة البيع مقفلة</h2>
          <p className="PosLockOverlay-subtitle">
            تم تفعيل قفل الشاشة لحماية العمليات. يرجى إدخال كلمة المرور لاستئناف البيع.
          </p>
        </div>

        {/* Current Operator Identity Card */}
        {user && (
          <div className="PosLockOverlay-userCard">
            <div className="PosLockOverlay-userAvatar">
              {(user.username?.[0] || 'U').toUpperCase()}
            </div>
            <div className="PosLockOverlay-userInfo">
              <span className="PosLockOverlay-userName">{user.username}</span>
              <span className="PosLockOverlay-userRoleBadge">
                {getRoleLabel(user.role)}
              </span>
            </div>
            <div className="PosLockOverlay-userStatusDot" title="جلسة مسجلة ونشطة" />
          </div>
        )}

        {/* Password Form */}
        <form className="PosLockOverlay-form" onSubmit={handleUnlock}>
          <div className="PosLockOverlay-inputWrapper">
            <KeyRound size={17} className="PosLockOverlay-inputIcon" />
            <input
              ref={inputRef}
              type={showPassword ? 'text' : 'password'}
              className="PosLockOverlay-input"
              value={password}
              onChange={(e) => {
                setError(null);
                setPassword(e.target.value);
              }}
              placeholder="أدخل كلمة المرور لفك القفل..."
              disabled={unlocking}
              autoComplete="current-password"
            />
            <button
              type="button"
              className="PosLockOverlay-eyeBtn"
              onClick={() => setShowPassword(!showPassword)}
              tabIndex={-1}
              aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>

          {error && (
            <div className="PosLockOverlay-error">
              <ShieldAlert size={16} />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={unlocking || !password.trim()}
            className="PosLockOverlay-button"
          >
            {unlocking ? (
              <>
                <Loader2 size={18} className="PosLockOverlay-spinner" />
                <span>جاري التحقق من كلمة المرور...</span>
              </>
            ) : (
              <>
                <Unlock size={18} />
                <span>إلغاء قفل نقطة البيع</span>
              </>
            )}
          </button>

          <span className="PosLockOverlay-hint">
            يمكن فك القفل بكلمة مرور الحساب أو كلمة مرور مسؤول النظام (Admin)
          </span>

          <button
            type="button"
            className="PosLockOverlay-logoutBtn"
            onClick={handleLogout}
            disabled={unlocking}
          >
            <LogOut size={15} />
            <span>تسجيل الخروج والتبديل لحساب آخر</span>
          </button>
        </form>
      </div>
    </div>
  );
}
