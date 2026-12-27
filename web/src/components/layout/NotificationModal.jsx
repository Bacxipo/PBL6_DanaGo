'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck, X } from 'lucide-react';
import {
  getMyNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '@/lib/notification-api';

function hrefFor(item) {
  const reference = (item.referenceType || '').toUpperCase();
  const type = `${item.type || ''} ${reference}`.toUpperCase();
  if (!item.referenceId) return null;
  if (reference === 'EVENT' || type.includes('PROMO') || type.includes('EVENT')) {
    return `/events/${item.referenceId}`;
  }
  if (reference === 'USER') return `/personal/${item.referenceId}`;
  if (reference === 'POST') return `/personal?postId=${item.referenceId}`;
  if (reference === 'DESTINATION') return `/explore/place/${item.referenceId}`;
  if (reference === 'ITINERARY' || type.includes('ITINERARY')) return '/itinerary';
  return null;
}

export default function NotificationModal({
  isOpen,
  onClose,
  notifications = [],
  onNotificationsChange,
}) {
  const [filter, setFilter] = useState('ALL');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const token = localStorage.getItem('accessToken');
    if (!token) return;

    setLoading(true);
    setError('');
    getMyNotifications(token)
      .then((data) => {
        if (active) onNotificationsChange?.(data);
      })
      .catch((cause) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : 'Không thể tải thông báo.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      active = false;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose, onNotificationsChange]);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.isRead).length,
    [notifications],
  );

  const visible = useMemo(
    () => (filter === 'UNREAD' ? notifications.filter((item) => !item.isRead) : notifications),
    [notifications, filter],
  );

  if (!isOpen) return null;

  const handleRead = async (item) => {
    if (!item.isRead) {
      const token = localStorage.getItem('accessToken');
      if (token) {
        try {
          await markNotificationAsRead(item.id, token);
          onNotificationsChange?.(
            notifications.map((value) =>
              value.id === item.id ? { ...value, isRead: true } : value,
            ),
          );
        } catch {
          // keep current state
        }
      }
    }
    onClose();
  };

  const handleReadAll = async () => {
    const token = localStorage.getItem('accessToken');
    if (!token || unreadCount === 0) return;
    try {
      await markAllNotificationsAsRead(token);
      onNotificationsChange?.(notifications.map((item) => ({ ...item, isRead: true })));
    } catch {
      // keep current state
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[90]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className="fixed right-4 top-16 z-[100] flex max-h-[75vh] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xl sm:absolute sm:right-0 sm:top-full sm:mt-3 sm:w-96"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="false"
        aria-label="Thông báo"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-[#006971]">
              <Bell size={16} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#163438]">Thông báo</h2>
              <p className="text-[11px] text-slate-500">
                {unreadCount > 0 ? `${unreadCount} chưa đọc` : 'Đã đọc tất cả'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleReadAll}
              disabled={unreadCount === 0}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-teal-100 px-2.5 py-1 text-[11px] font-semibold text-[#006971] transition hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <CheckCheck size={13} />
              <span>Đọc tất cả</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng thông báo"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="flex gap-1.5 border-b border-slate-100 px-4 py-2">
          {[
            ['ALL', 'Tất cả'],
            ['UNREAD', 'Chưa đọc'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                filter === key
                  ? 'bg-[#006971] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto p-3">
          {loading && notifications.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">Đang tải thông báo...</p>
          ) : error && notifications.length === 0 ? (
            <p role="alert" className="py-6 text-center text-xs text-red-600">
              {error}
            </p>
          ) : visible.length === 0 ? (
            <div className="rounded-xl border border-dashed border-teal-200 bg-teal-50/40 py-8 text-center text-slate-500">
              <Bell className="mx-auto mb-1.5 h-5 w-5 text-slate-400" />
              <p className="text-xs">Không có thông báo nào.</p>
            </div>
          ) : (
            visible.map((item) => {
              const href = hrefFor(item);
              const card = (
                <div
                  className={`flex gap-2.5 rounded-xl border p-2.5 transition ${
                    item.isRead
                      ? 'border-slate-200/80 bg-white hover:bg-slate-50'
                      : 'border-teal-200 bg-teal-50/60 hover:bg-teal-50'
                  }`}
                >
                  <Bell className="mt-0.5 shrink-0 text-[#006971]" size={15} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#163438]">
                      {item.title || 'Thông báo'}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-600">
                      {item.content}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-400">
                      {new Date(item.createdAt).toLocaleString('vi-VN')}
                    </p>
                  </div>
                  {!item.isRead && (
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#006971]" />
                  )}
                </div>
              );

              return (
                <div key={item.id} onClick={() => handleRead(item)}>
                  {href ? <Link href={href}>{card}</Link> : card}
                </div>
              );
            })
          )}
        </div>

        <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 text-center">
          <Link
            href="/notifications"
            onClick={onClose}
            className="text-xs font-semibold text-[#006971] hover:underline"
          >
            Xem tất cả thông báo →
          </Link>
        </div>
      </div>
    </>
  );
}
