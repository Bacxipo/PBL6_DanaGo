'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Mail } from 'lucide-react';
import imgForget from '@/assets/images/forget.jpg';
import { useState } from 'react';
import { requestPasswordReset } from '@/lib/identity-api';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSubmitting) return;
    setError('');
    setMessage('');
    setIsSubmitting(true);
    try {
      const result = await requestPasswordReset(email.trim());
      setMessage(result.message);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thể gửi mật khẩu tạm thời.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="dana-form-page min-h-[calc(100vh-140px)] flex items-center justify-center p-4 py-10 bg-[#f7fafa]">
      <div className="w-full max-w-5xl bg-white rounded-3xl shadow-[0_16px_60px_-24px_rgba(0,105,113,0.25)] flex flex-col md:flex-row overflow-hidden border border-teal-100/70">
        
        {/* Cột trái: Ảnh Chùa Linh Ứng */}
        <div className="relative w-full md:w-1/2 min-h-[350px] md:min-h-[500px] hidden md:block">
          <Image src={imgForget} alt="Quên mật khẩu" fill priority className="object-cover"  sizes="(max-width: 768px) 100vw, 50vw" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#073d46]/85 via-black/20 to-transparent" />
          <h3 className="absolute bottom-8 left-8 text-white text-2xl font-bold leading-snug">
            Quên mật khẩu
          </h3>
        </div>

        {/* Cột phải: Form nhập email */}
        <div className="w-full md:w-1/2 p-8 md:p-12 flex flex-col justify-center">
          <div className="text-center mb-8">
            <h2 className="text-2xl font-bold text-[#163438]">Quên mật khẩu</h2>
            <p className="text-xs text-gray-500 mt-2 max-w-xs mx-auto">
              Nhập email để nhận mật khẩu tạm thời có hiệu lực trong 15 phút
            </p>
          </div>

          <form className="space-y-6" onSubmit={handleSubmit}>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5 ml-1">Email</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="Nhập địa chỉ email"
                  className="w-full pl-11 pr-4 py-3 border border-slate-200 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-[#006971]"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-[#006971] hover:bg-[#00555a] text-white font-semibold py-3 rounded-full text-sm transition-colors shadow-md"
            >
              {isSubmitting ? 'Đang gửi...' : 'Gửi mật khẩu tạm thời'}
            </button>
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            {message && <p role="status" className="text-sm text-green-700">{message}</p>}
          </form>

          <div className="text-right mt-4">
            <Link href="/login" className="text-xs text-[#006971] font-bold hover:underline">
              Quay lại đăng nhập
            </Link>
          </div>
        </div>

      </div>
    </div>
  );
}