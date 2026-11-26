import React, { useState, useEffect } from 'react';
import { Store, MapPin, Phone, DollarSign, Edit3, X, Plus, CheckCircle2, XCircle, Building2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import './BranchesPage.css';

type Branch = import('../types/electron').Branch;
type BranchInput = import('../types/electron').BranchInput;
type BranchUpdateInput = import('../types/electron').BranchUpdateInput;

const BranchesPage = (): JSX.Element => {
  const { token } = useAuth();
  const { t } = useLanguage();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [formData, setFormData] = useState<Partial<BranchInput & { id?: number; isActive?: boolean }>>({
    name: '',
    address: '',
    phone: '',
    currency: 'IQD',
  });

  useEffect(() => {
    loadBranches();
  }, [token]);

  const loadBranches = async () => {
    if (!window.evaApi || !token) {
      setError(t('desktopBridgeUnavailable') || 'جسر الاتصال بسطح المكتب غير متوفر.');
      return;
    }

    try {
      setLoading(true);
      const data = await window.evaApi.branches.list(token);
      setBranches(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : (t('failedToLoadBranches') || 'فشل في تحميل الفروع.'));
    } finally {
      setLoading(false);
    }
  };

  const handleOpenModal = (branch?: Branch) => {
    if (branch) {
      setEditingBranch(branch);
      setFormData({
        id: branch.id,
        name: branch.name,
        address: branch.address || '',
        phone: branch.phone || '',
        currency: branch.currency,
        isActive: branch.isActive,
      });
    } else {
      setEditingBranch(null);
      setFormData({
        name: '',
        address: '',
        phone: '',
        currency: 'IQD',
      });
    }
    setShowModal(true);
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setEditingBranch(null);
    setFormData({
      name: '',
      address: '',
      phone: '',
      currency: 'IQD',
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!window.evaApi || !token) return;

    try {
      setLoading(true);
      if (editingBranch) {
        const updateData: BranchUpdateInput = {
          id: editingBranch.id,
          name: formData.name!,
          address: formData.address,
          phone: formData.phone,
          currency: formData.currency,
          isActive: formData.isActive,
        };
        await window.evaApi.branches.update(token, updateData);
      } else {
        if (!formData.name) {
          alert(t('branchNameRequired') || 'اسم الفرع مطلوب.');
          return;
        }
        const createData: BranchInput = {
          name: formData.name,
          address: formData.address,
          phone: formData.phone,
          currency: formData.currency,
        };
        await window.evaApi.branches.create(token, createData);
      }
      await loadBranches();
      handleCloseModal();
    } catch (err) {
      alert(err instanceof Error ? err.message : (t('failedToSaveBranch') || 'فشل في حفظ بيانات الفرع.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="BranchesPage" dir="rtl">
      {/* ── Page Header ── */}
      <div className="BranchesPage-header">
        <div className="BranchesPage-headerTitle">
          <div className="BranchesPage-iconBadge">
            <Store size={22} />
          </div>
          <div>
            <h1>{t('branches') || 'الفروع والمستودعات'}</h1>
            <p>إدارة نقاط البيع والمستودعات المتعددة وعملات التداول</p>
          </div>
        </div>
        <button className="BranchesPage-addButton" onClick={() => handleOpenModal()}>
          <Plus size={17} />
          <span>{t('addBranch') || 'إضافة فرع جديد'}</span>
        </button>
      </div>

      {error && <div className="BranchesPage-error">{error}</div>}

      {/* ── Table Card Container ── */}
      <div className="BranchesPage-tableCard">
        <table className="BranchesPage-table">
          <thead>
            <tr>
              <th>{t('name') || 'اسم الفرع'}</th>
              <th>{t('address') || 'العنوان'}</th>
              <th>{t('phone') || 'رقم الهاتف'}</th>
              <th>{t('currency') || 'العملة'}</th>
              <th>{t('status') || 'الحالة'}</th>
              <th className="BranchesPage-thActions">{t('actions') || 'الإجراءات'}</th>
            </tr>
          </thead>
          <tbody>
            {branches.map((branch) => (
              <tr key={branch.id}>
                <td>
                  <div className="BranchesPage-branchNameCell">
                    <div className="BranchesPage-branchIcon">
                      <Building2 size={16} />
                    </div>
                    <span className="BranchesPage-branchName">{branch.name}</span>
                  </div>
                </td>
                <td>
                  <div className="BranchesPage-metaCell">
                    {branch.address ? (
                      <>
                        <MapPin size={14} className="BranchesPage-metaIcon" />
                        <span>{branch.address}</span>
                      </>
                    ) : (
                      <span className="BranchesPage-muted">-</span>
                    )}
                  </div>
                </td>
                <td>
                  <div className="BranchesPage-metaCell">
                    {branch.phone ? (
                      <>
                        <Phone size={14} className="BranchesPage-metaIcon" />
                        <span dir="ltr">{branch.phone}</span>
                      </>
                    ) : (
                      <span className="BranchesPage-muted">-</span>
                    )}
                  </div>
                </td>
                <td>
                  <span className="BranchesPage-currencyTag">
                    <DollarSign size={13} />
                    <span>{branch.currency}</span>
                  </span>
                </td>
                <td>
                  {branch.isActive ? (
                    <span className="BranchesPage-statusBadge active">
                      <CheckCircle2 size={13} />
                      <span>{t('active') || 'نشط'}</span>
                    </span>
                  ) : (
                    <span className="BranchesPage-statusBadge inactive">
                      <XCircle size={13} />
                      <span>{t('inactive') || 'غير نشط'}</span>
                    </span>
                  )}
                </td>
                <td className="BranchesPage-tdActions">
                  <button className="BranchesPage-editBtn" onClick={() => handleOpenModal(branch)}>
                    <Edit3 size={14} />
                    <span>{t('edit') || 'تعديل'}</span>
                  </button>
                </td>
              </tr>
            ))}
            {branches.length === 0 && !loading && (
              <tr>
                <td colSpan={6} className="BranchesPage-emptyCell">
                  لا توجد فروع مسجلة حتى الآن.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* ── Modern Modal Dialog ── */}
      {showModal && (
        <div className="BranchesPage-modalOverlay" onClick={handleCloseModal}>
          <div className="BranchesPage-modalCard" onClick={(e) => e.stopPropagation()}>
            <div className="BranchesPage-modalHeader">
              <div>
                <h2>{editingBranch ? (t('editBranch') || 'تعديل بيانات الفرع') : (t('addBranch') || 'إضافة فرع جديد')}</h2>
                <p>أدخل تفاصيل الفرع وموقع العمل والعملة المعتمدة</p>
              </div>
              <button className="BranchesPage-modalClose" onClick={handleCloseModal} aria-label="إغلاق" title="إغلاق">
                <X size={18} />
              </button>
            </div>
            <form className="BranchesPage-form" onSubmit={handleSubmit}>
              <div className="BranchesPage-formGroup">
                <label>{t('branchName') || 'اسم الفرع'} *</label>
                <input
                  type="text"
                  placeholder="مثال: الفرع الرئيسي، مستودع أربيل..."
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                />
              </div>

              <div className="BranchesPage-formGroup">
                <label>{t('address') || 'العنوان'}</label>
                <input
                  type="text"
                  placeholder="المدينة، الشارع، أو الحي..."
                  value={formData.address ?? ''}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                />
              </div>

              <div className="BranchesPage-formGroup">
                <label>{t('phone') || 'رقم الهاتف'}</label>
                <input
                  type="text"
                  placeholder="0770..."
                  value={formData.phone ?? ''}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  dir="ltr"
                />
              </div>

              <div className="BranchesPage-formGroup">
                <label>{t('currency') || 'العملة الرئيسية'}</label>
                <select
                  value={formData.currency}
                  onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                >
                  <option value="IQD">دينار عراقي (IQD)</option>
                  <option value="USD">دولار أمريكي (USD)</option>
                </select>
              </div>

              {editingBranch && (
                <div className="BranchesPage-checkboxGroup">
                  <label>
                    <input
                      type="checkbox"
                      checked={formData.isActive ?? true}
                      onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                    />
                    <span>{t('active') || 'الفرع نشط ومتاح في النظام'}</span>
                  </label>
                </div>
              )}

              <div className="BranchesPage-formActions">
                <button type="button" className="BranchesPage-btnCancel" onClick={handleCloseModal}>
                  {t('cancel') || 'إلغاء'}
                </button>
                <button type="submit" className="BranchesPage-btnSave" disabled={loading}>
                  {loading ? (t('saving') || 'جاري الحفظ...') : editingBranch ? (t('update') || 'حفظ التعديلات') : (t('create') || 'إنشاء الفرع')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default BranchesPage;
