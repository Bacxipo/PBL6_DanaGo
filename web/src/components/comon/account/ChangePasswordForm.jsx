'use client';

import { useState } from 'react';
import { changeMyPassword } from '@/lib/identity-api';

const EMPTY_PASSWORDS = { currentPassword: '', newPassword: '', confirmPassword: '' };

export default function ChangePasswordForm({ profile, loading, mustChangePassword = false, onPasswordChanged, onPasswordSet }) {
  const [values, setValues] = useState(EMPTY_PASSWORDS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const isSettingPassword = Boolean(profile && profile.hasPassword === false);
  const isResettingPassword = !isSettingPassword && mustChangePassword;

  function reset() {
    setValues({ ...EMPTY_PASSWORDS });
    setError('');
    setMessage('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving || !profile) return;
    setError('');
    setMessage('');
    const token = sessionStorage.getItem('accessToken');
    if (!token) { setError('Vui lòng đăng nhập để đổi mật khẩu.'); return; }
    if (values.newPassword !== values.confirmPassword) { setError('Xác nhận mật khẩu mới không khớp.'); return; }
    if (!isSettingPassword && !isResettingPassword && values.newPassword === values.currentPassword) { setError('Mật khẩu mới phải khác mật khẩu hiện tại.'); return; }
    if (new TextEncoder().encode(values.newPassword).length > 72) { setError('Mật khẩu mới vượt quá giới hạn 72 byte.'); return; }
    setSaving(true);
    try {
      const payload = isSettingPassword || isResettingPassword
        ? { newPassword: values.newPassword, confirmPassword: values.confirmPassword }
        : values;
      const result = await changeMyPassword(payload, token);
      if (token !== sessionStorage.getItem('accessToken')) return;
      setValues({ ...EMPTY_PASSWORDS });
      setMessage(result.message);
      if (isSettingPassword) onPasswordSet?.();
      if (isResettingPassword) onPasswordChanged?.();
    } catch (cause) {
      if (token === sessionStorage.getItem('accessToken')) setError(cause instanceof Error ? cause.message : 'Không thể đổi mật khẩu.');
    } finally {
      setSaving(false);
    }
  }

  const fields = isSettingPassword || isResettingPassword
    ? [
        ['newPassword', 'Mật khẩu mới', 'new-password'],
        ['confirmPassword', 'Xác nhận mật khẩu mới', 'new-password'],
      ]
    : [
        ['currentPassword', 'Mật khẩu hiện tại', 'current-password'],
        ['newPassword', 'Mật khẩu mới', 'new-password'],
        ['confirmPassword', 'Xác nhận mật khẩu mới', 'new-password'],
      ];

  return (
    <section>
      <h3 className="text-lg font-semibold text-gray-800">{isResettingPassword ? 'Đặt mật khẩu mới' : isSettingPassword ? 'Thiết lập mật khẩu' : 'Thay đổi mật khẩu'}</h3>
      {isResettingPassword && (
        <p className="mt-2 text-sm text-gray-500">
          Mật khẩu tạm thời đã được xác nhận. Hãy đặt mật khẩu mới để tiếp tục sử dụng tài khoản.
        </p>
      )}
      {isSettingPassword && (
        <p className="mt-2 text-sm text-gray-500">
          Tài khoản Google của bạn chưa có mật khẩu riêng. Thiết lập mật khẩu để có thể đăng nhập bằng email và mật khẩu.
        </p>
      )}
      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <fieldset disabled={saving || loading || !profile} className="space-y-4">
          {fields.map(([field, label, autoComplete]) => (
            <label key={field} className="flex flex-col gap-1 text-sm font-medium text-gray-700">
              <span>{label}</span>
              <input
                type="password"
                autoComplete={autoComplete}
                required
                minLength={field === 'currentPassword' ? undefined : 6}
                maxLength={field === 'currentPassword' ? 1024 : 72}
                value={values[field]}
                onChange={(event) => { setValues((previous) => ({ ...previous, [field]: event.target.value })); setError(''); setMessage(''); }}
                className="w-full rounded-xl border border-gray-200 p-2.5 text-sm text-gray-800 outline-none focus:border-[#006971]"
              />
            </label>
          ))}
          <p className="text-xs text-gray-500">Mật khẩu mới phải có ít nhất 6 ký tự.</p>
          <div className="flex justify-end gap-4">
            <button type="button" onClick={reset} className="rounded-xl bg-gray-200 px-5 py-2.5 text-sm font-semibold text-gray-800 disabled:opacity-50">Hủy</button>
            <button type="submit" className="rounded-xl bg-[#006971] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
              {saving ? 'Đang lưu...' : isSettingPassword ? 'Lưu mật khẩu' : 'Đổi mật khẩu'}
            </button>
          </div>
        </fieldset>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {message && <p role="status" className="text-sm text-green-700">{message}</p>}
      </form>
    </section>
  );
}
