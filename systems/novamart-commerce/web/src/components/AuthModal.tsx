import { useState } from 'react';
import {
  DEMO_ACCOUNTS,
  hashPasswordDeterministic,
  validateRegistration,
} from '../engine/accountAndDisputeEngine';
import { formatMoney } from '../engine/marketplaceEngine';
import type { AccountRole, Currency, Lang, UserAccount } from '../engine/types';
import { IconClose } from './StudioIcons';

interface AuthModalProps {
  readonly open: boolean;
  readonly lang: Lang;
  readonly currency: Currency;
  readonly accounts: readonly UserAccount[];
  readonly promptReason?: string | null;
  readonly onClose: () => void;
  readonly onLoginSuccess: (account: UserAccount) => void;
  readonly onRegisterSuccess: (account: UserAccount) => void;
}

export function AuthModal({
  open,
  lang,
  currency,
  accounts,
  promptReason,
  onClose,
  onLoginSuccess,
  onRegisterSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('buyer@novamart.vn');
  const [password, setPassword] = useState('NovaMart@2026');
  const [fullName, setFullName] = useState('');
  const [phoneVn, setPhoneVn] = useState('');
  const [regRole, setRegRole] = useState<AccountRole>('buyer');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const norm = email.trim().toLowerCase();
    const found = accounts.find((a) => a.email.toLowerCase() === norm);
    if (!found) {
      setError(lang === 'vi' ? 'Không tìm thấy tài khoản với email này.' : 'Account not found.');
      return;
    }
    const candidateHash = hashPasswordDeterministic(password, norm);
    if (found.passwordHash !== candidateHash) {
      setError(lang === 'vi' ? 'Mật khẩu không chính xác.' : 'Incorrect password.');
      return;
    }
    onLoginSuccess(found);
    onClose();
  };

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = validateRegistration({
      fullName,
      email,
      phoneVn,
      password,
      existingEmails: new Set(accounts.map((a) => a.email.toLowerCase())),
      role: regRole,
    });
    if (!res.valid || !res.account) {
      setError(res.error ?? 'Thông tin đăng ký chưa hợp lệ.');
      return;
    }
    onRegisterSuccess(res.account);
    onClose();
  };

  return (
    <div className="nm-modal-backdrop" role="dialog" aria-modal="true" aria-label="Account Authentication">
      <div className="nm-auth-modal">
        <div className="nm-drawer-head">
          <div>
            <h3>
              {mode === 'login'
                ? lang === 'vi'
                  ? 'Đăng Nhập Tài Khoản NovaMart'
                  : 'Sign In to NovaMart'
                : lang === 'vi'
                  ? 'Đăng Ký Tài Khoản Mới'
                  : 'Create NovaMart Account'}
            </h3>
            <p className="nm-muted-xs">
              {promptReason ??
                (lang === 'vi'
                  ? 'Hỗ trợ đầy đủ Chế độ Người Mua, Kênh Người Bán & Trọng Tài Tranh Chấp'
                  : 'Full Buyer Mode, Multi-Vendor Seller Mode & Escrow Arbitration')}
            </p>
          </div>
          <button type="button" className="nm-icon-close" onClick={onClose} aria-label="Close"><IconClose /></button>
        </div>

        <div className="nm-auth-body">
          <div className="nm-auth-tabs">
            <button
              type="button"
              className={`nm-auth-tab ${mode === 'login' ? 'active' : ''}`}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
            >
              {lang === 'vi' ? 'Đăng Nhập' : 'Sign In'}
            </button>
            <button
              type="button"
              className={`nm-auth-tab ${mode === 'register' ? 'active' : ''}`}
              onClick={() => {
                setMode('register');
                setEmail('');
                setPassword('');
                setError(null);
              }}
            >
              {lang === 'vi' ? 'Đăng Ký Mới' : 'Register'}
            </button>
          </div>

          {error && <div className="nm-error-banner">{error}</div>}

          {mode === 'login' ? (
            <form onSubmit={handleLogin} className="nm-auth-form">
              <div className="nm-field-group">
                <label>Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="nm-input"
                  required
                  placeholder="buyer@novamart.vn"
                />
              </div>
              <div className="nm-field-group">
                <label>{lang === 'vi' ? 'Mật khẩu' : 'Password'}</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="nm-input"
                  required
                  placeholder="••••••••"
                />
              </div>
              <button type="submit" className="nm-btn-primary">
                {lang === 'vi' ? 'Đăng Nhập An Toàn (SHA-256)' : 'Sign In Securely'}
              </button>

              <div className="nm-demo-box">
                <div className="nm-demo-title">
                  {lang === 'vi' ? 'Hoặc chọn nhanh 1 trong 3 vai trò thực chiến:' : 'Or quick sign-in across 3 marketplace roles:'}
                </div>
                <div className="nm-demo-cards">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      className="nm-demo-card"
                      onClick={() => {
                        onLoginSuccess(acc);
                        onClose();
                      }}
                    >
                      <div className="nm-demo-card-top">
                        <span className={`nm-role-pill role-${acc.role}`}>
                          {acc.role === 'buyer'
                            ? 'NGƯỜI MUA'
                            : acc.role === 'seller'
                              ? 'NGƯỜI BÁN'
                              : 'TRỌNG TÀI'}
                        </span>
                        <strong>{acc.fullName}</strong>
                      </div>
                      <div className="nm-muted-xs">
                        {acc.email} · Ví {formatMoney(acc.novaPayBalanceVnd, currency)}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="nm-auth-form">
              <div className="nm-field-group">
                <label>{lang === 'vi' ? 'Họ và tên *' : 'Full Name *'}</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="nm-input"
                  placeholder="Nguyễn Văn An"
                  required
                />
              </div>
              <div className="nm-two-col">
                <div className="nm-field-group">
                  <label>Email *</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="nm-input"
                    placeholder="an.nguyen@gmail.com"
                    required
                  />
                </div>
                <div className="nm-field-group">
                  <label>{lang === 'vi' ? 'Số điện thoại VN *' : 'VN Phone *'}</label>
                  <input
                    type="tel"
                    value={phoneVn}
                    onChange={(e) => setPhoneVn(e.target.value)}
                    className="nm-input"
                    placeholder="0912345678"
                    required
                  />
                </div>
              </div>
              <div className="nm-two-col">
                <div className="nm-field-group">
                  <label>{lang === 'vi' ? 'Mật khẩu (≥ 6 ký tự) *' : 'Password (≥ 6 chars) *'}</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="nm-input"
                    placeholder="••••••••"
                    required
                  />
                </div>
                <div className="nm-field-group">
                  <label>{lang === 'vi' ? 'Loại tài khoản' : 'Account Role'}</label>
                  <select
                    value={regRole}
                    onChange={(e) => setRegRole(e.target.value as AccountRole)}
                    className="nm-input"
                  >
                    <option value="buyer">{lang === 'vi' ? 'Người Mua Hàng (Tặng 6M Ví Demo)' : 'Buyer Account'}</option>
                    <option value="seller">{lang === 'vi' ? 'Chủ Gian Hàng (Kênh Người Bán)' : 'Seller Account'}</option>
                  </select>
                </div>
              </div>
              <button type="submit" className="nm-btn-primary">
                {lang === 'vi' ? 'Tạo Tài Khoản & Đăng Nhập Ngay' : 'Create Account & Sign In'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
