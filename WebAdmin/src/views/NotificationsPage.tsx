'use client';

import React, { useState } from 'react';
import Header from '@/components/Header';
import { Field, PageHeading, inputClass, selectClass } from '@/components/ui';
import { useAction, useAuth, useToast } from '@/lib/context';
import { notificationApi } from '@/lib/api';
import { Bell, Send, ShieldAlert } from 'lucide-react';

type BroadcastType = 'SYSTEM' | 'PROMOTION' | 'COMMUNITY' | 'ITINERARY_REMINDER';

const TYPE_OPTIONS: Array<{ value: BroadcastType; label: string }> = [
  { value: 'SYSTEM', label: 'Hệ thống' },
  { value: 'PROMOTION', label: 'Khuyến mãi & Sự kiện' },
  { value: 'COMMUNITY', label: 'Cộng đồng' },
  { value: 'ITINERARY_REMINDER', label: 'Nhắc nhở lịch trình' }
];

export default function NotificationsPage() {
  const { user } = useAuth();
  const { run, busy } = useAction();
  const toast = useToast();

  const [type, setType] = useState<BroadcastType>('SYSTEM');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();
    if (!trimmedTitle || !trimmedContent) return;

    const ok = await run(async () => {
      const res = await notificationApi.broadcast({
        type,
        title: trimmedTitle,
        content: trimmedContent
      });
      toast.success(`Đã gửi thông báo tới ${res.count} người dùng.`);
    });

    if (ok) {
      setTitle('');
      setContent('');
      setType('SYSTEM');
    }
  };

  if (user?.role !== 'ADMIN') {
    return (
      <div className="flex-1 flex flex-col">
        <Header title="Gửi Thông Báo" breadcrumb="Thông báo toàn hệ thống" />
        <div className="p-6 md:p-8 max-w-3xl w-full mx-auto">
          <div className="bg-white rounded-2xl border border-amber-200 p-8 text-center">
            <ShieldAlert className="w-10 h-10 mx-auto text-amber-500 mb-3" />
            <p className="text-sm font-bold text-gray-800">Chỉ Quản trị viên (ADMIN) mới có quyền gửi thông báo toàn hệ thống.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Gửi Thông Báo" breadcrumb="Thông báo toàn hệ thống" />

      <div className="p-6 md:p-8 space-y-6 max-w-3xl w-full mx-auto">
        <PageHeading
          title="Gửi Thông Báo Toàn Hệ Thống"
          description="Phát thông báo realtime qua WebSocket tới tất cả tài khoản đang hoạt động (Web & Mobile)"
        />

        <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-[#e2e8f0] shadow-xs p-6 space-y-5">
          <div className="flex items-center gap-3 pb-4 border-b border-[#f1f5f9]">
            <div className="w-10 h-10 rounded-xl bg-[#e6f4f2] text-[#006971] flex items-center justify-center">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-900">Soạn nội dung thông báo</h3>
              <p className="text-xs text-gray-500">Người dùng đang online sẽ nhận ngay; người dùng offline sẽ thấy khi mở lại ứng dụng.</p>
            </div>
          </div>

          <Field label="Loại thông báo" required>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as BroadcastType)}
              className={`${selectClass} w-full py-2.5`}
            >
              {TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Tiêu đề thông báo" required>
            <input
              type="text"
              required
              maxLength={150}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Thông báo bảo trì hệ thống hoặc Lễ hội pháo hoa..."
              className={inputClass}
            />
            <span className="block text-[11px] text-gray-400 mt-1 text-right">{title.length}/150</span>
          </Field>

          <Field label="Nội dung chi tiết" required>
            <textarea
              required
              rows={5}
              maxLength={2000}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Nhập nội dung thông báo gửi đến toàn bộ người dùng..."
              className={inputClass}
            />
            <span className="block text-[11px] text-gray-400 mt-1 text-right">{content.length}/2000</span>
          </Field>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={busy || !title.trim() || !content.trim()}
              className="flex items-center gap-2 px-5 py-2.5 bg-[#006971] hover:bg-[#005258] text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-[#006971]/20 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <Send className="w-4 h-4" />
              {busy ? 'Đang gửi...' : 'Gửi tới tất cả người dùng'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
