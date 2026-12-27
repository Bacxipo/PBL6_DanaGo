'use client';

import Link from 'next/link';
import { Lock, LogIn } from 'lucide-react';

export default function AuthRequiredNotice({
  title = 'Yêu cầu đăng nhập',
  message = 'Vui lòng đăng nhập để truy cập trang này.',
}) {
  return (
    <section className="dana-content-page mx-auto flex min-h-[60vh] max-w-xl items-center justify-center px-4 py-16">
      <div className="w-full rounded-3xl border border-teal-100 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-[#006971]">
          <Lock className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-bold text-[#163438]">{title}</h1>
        <p className="mt-2 text-sm text-slate-600">{message}</p>
        <Link
          href="/login"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#006971] px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#00555c]"
        >
          <LogIn className="h-4 w-4" />
          <span>Đăng nhập</span>
        </Link>
      </div>
    </section>
  );
}
