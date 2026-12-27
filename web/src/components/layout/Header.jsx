'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { Sparkles } from 'lucide-react';
import UserAvatar from '@/components/comon/ui/UserAvatar';
import { getMyProfile } from '@/lib/identity-api';
import { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, Bell, Menu, X } from 'lucide-react';
import { getMyNotifications } from '@/lib/notification-api';
import { connectNotificationSocket } from '@/lib/notification-socket';
import NotificationModal from './NotificationModal';

export default function Header() {
    const [profile, setProfile] = useState(null);
    const [isLoggedIn, setIsLoggedIn] = useState(false);
    const [authReady, setAuthReady] = useState(false);
    const [activeToken, setActiveToken] = useState(null);
    const [notifications, setNotifications] = useState([]);
    const [unreadNotifications, setUnreadNotifications] = useState(0);
    const [notificationModalOpen, setNotificationModalOpen] = useState(false);
    const [realtimeToast, setRealtimeToast] = useState(null);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    const pathname = usePathname();

    useEffect(() => {
        let active = true;
        let generation = 0;
        const syncAuth = async () => {
            const request = ++generation;
            const token = localStorage.getItem('accessToken');
            setIsLoggedIn(Boolean(token));
            setActiveToken(token || null);
            setAuthReady(true);
            setProfile(null);
            if (!token) {
                setNotifications([]);
                setUnreadNotifications(0);
                setNotificationModalOpen(false);
                setRealtimeToast(null);
                return;
            }
            try {
                const [userResult, notificationsResult] = await Promise.allSettled([
                    getMyProfile(token),
                    getMyNotifications(token),
                ]);
                if (userResult.status === 'fulfilled' &&
                    active &&
                    request === generation &&
                    token === localStorage.getItem('accessToken')
                )
                    setProfile(userResult.value);
                if (notificationsResult.status === 'fulfilled' && active && token === localStorage.getItem('accessToken')) {
                    setNotifications(notificationsResult.value);
                    setUnreadNotifications(notificationsResult.value.filter((item) => !item.isRead).length);
                }
            } catch {
                if (active && request === generation) setProfile(null);
            }
        };

        syncAuth();

        const onStorage = (event) => {
            if (event.key === 'accessToken' || event.key === null) syncAuth();
        };

        window.addEventListener('auth-changed', syncAuth);
        window.addEventListener('storage', onStorage);

        return () => {
            active = false;
            window.removeEventListener('auth-changed', syncAuth);
            window.removeEventListener('storage', onStorage);
        };
    }, [pathname]);

    useEffect(() => {
        if (!activeToken) return;
        const socket = connectNotificationSocket(activeToken);
        let toastTimer = null;

        socket.on('connect_error', (err) => {
            console.warn('[NotificationSocket] connect_error:', err?.message || err);
        });

        socket.on('notification:new', (incoming) => {
            if (!incoming || !incoming.id) return;
            setNotifications((prev) => {
                const next = prev.some((item) => item.id === incoming.id)
                    ? prev
                    : [incoming, ...prev];
                setUnreadNotifications(next.filter((item) => !item.isRead).length);
                return next;
            });
            setRealtimeToast(incoming);
            if (toastTimer) clearTimeout(toastTimer);
            toastTimer = setTimeout(() => setRealtimeToast(null), 4500);
            window.dispatchEvent(new CustomEvent('notification:new', { detail: incoming }));
        });

        return () => {
            if (toastTimer) clearTimeout(toastTimer);
            socket.disconnect();
        };
    }, [activeToken]);

    useEffect(() => {
        setMobileMenuOpen(false);
    }, [pathname]);

    const handleNotificationsChange = useCallback((nextNotifications) => {
        setNotifications(nextNotifications);
        setUnreadNotifications(nextNotifications.filter((item) => !item.isRead).length);
    }, []);

    const handleCloseNotificationModal = useCallback(() => {
        setNotificationModalOpen(false);
    }, []);

    const getLinkClass = (path) => {
        const isActive =
            pathname === path || (path !== '/' && pathname?.startsWith(path));
        return isActive
            ? 'whitespace-nowrap rounded-full bg-teal-50 px-4 py-2 text-sm font-semibold text-[#006971]'
            : 'whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium text-slate-500 transition-colors hover:bg-slate-50 hover:text-[#006971]';
    };

    return (
        <>
        <header className="sticky top-0 z-50 w-full border-b border-slate-200/70 bg-white/95 backdrop-blur-xl">
            <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 sm:py-4">
                <div className="flex items-center justify-between gap-3">
                <Link
                    href="/"
                    className="flex shrink-0 items-center gap-2.5 text-2xl font-extrabold tracking-tight text-[#006971]"
                >
                    <Image src="/danago_logo_mark.svg" alt="DanaGo" width={36} height={36} unoptimized className="h-8 w-8 object-contain sm:h-9 sm:w-9" />
                    <span><span className="text-[#006971]">Dana</span><span className="text-[#ed9b50]">Go</span></span>
                </Link>
                <nav
                    aria-label="Điều hướng chính"
                    className="hidden items-center gap-1 lg:flex"
                >
                    <Link href="/" className={getLinkClass('/')}>
                        Trang chủ
                    </Link>
                    <Link href="/explore" className={getLinkClass('/explore')}>
                        Khám phá
                    </Link>
                    <Link href="/dining" className={getLinkClass('/dining')}>
                        Ẩm thực
                    </Link>
                    <Link href="/lodging" className={getLinkClass('/lodging')}>
                        Nơi lưu trú
                    </Link>
                    {authReady && isLoggedIn && (
                        <Link
                            href="/itinerary"
                            className={getLinkClass('/itinerary')}
                        >
                            Lịch trình
                        </Link>
                    )}
                    <Link
                        href="/community"
                        className={getLinkClass('/community')}
                    >
                        Cộng đồng
                    </Link>
                    {authReady && isLoggedIn && (
                        <Link
                            href="/ai-plan"
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition-all ${
                                pathname === '/ai-plan'
                                    ? 'bg-[#006971] text-white shadow-xs'
                                    : 'bg-[#e6f4f5] text-[#006971] hover:bg-[#d4eff1]'
                            }`}
                        >
                            <Sparkles size={13} className="text-amber-500 fill-amber-400" />
                            <span>AI Plan</span>
                        </Link>
                    )}
                </nav>
                <div className="relative flex items-center justify-end gap-2">
                    <div className="hidden min-w-24 items-center justify-end gap-3 lg:flex">
                    {authReady &&
                        (isLoggedIn ? (
                            <>
                            <Link
                                href="/personal"
                                aria-label="Trang cá nhân"
                                className="flex items-center text-gray-600 hover:text-[#006971] transition-colors"
                            >
                                <UserAvatar user={profile} size={32} />
                            </Link>
                            <button
                                type="button"
                                onClick={() => setNotificationModalOpen((open) => !open)}
                                aria-label="Thông báo"
                                aria-expanded={notificationModalOpen}
                                className="relative cursor-pointer text-gray-600 transition-colors hover:text-[#006971]"
                            >
                                <Bell size={21} />
                                {unreadNotifications > 0 && <span className="absolute -right-2 -top-2 min-w-4 rounded-full bg-red-500 px-1 text-center text-[10px] font-bold leading-4 text-white">{unreadNotifications > 99 ? '99+' : unreadNotifications}</span>}
                            </button>
                            </>
                        ) : (
                            <Link
                                href="/login"
                                className="inline-flex items-center gap-2 rounded-full bg-[#006971] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#005258]"
                            >
                                Đăng nhập{' '}
                                <ArrowUpRight size={15} aria-hidden="true" />
                            </Link>
                        ))}
                    </div>
                    <button
                        type="button"
                        aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
                        aria-expanded={mobileMenuOpen}
                        onClick={() => setMobileMenuOpen((open) => !open)}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:border-[#006971] hover:bg-teal-50 hover:text-[#006971] lg:hidden"
                    >
                        {mobileMenuOpen ? <X size={21} /> : <Menu size={21} />}
                    </button>
                    <NotificationModal
                        isOpen={notificationModalOpen}
                        onClose={handleCloseNotificationModal}
                        notifications={notifications}
                        onNotificationsChange={handleNotificationsChange}
                    />
                </div>
                </div>

                {mobileMenuOpen && (
                    <div className="mt-3 border-t border-slate-100 pt-3 lg:hidden">
                        <nav aria-label="Điều hướng di động" className="grid gap-1">
                            <Link href="/" onClick={() => setMobileMenuOpen(false)} className={getLinkClass('/')}>Trang chủ</Link>
                            <Link href="/explore" onClick={() => setMobileMenuOpen(false)} className={getLinkClass('/explore')}>Khám phá</Link>
                            <Link href="/dining" onClick={() => setMobileMenuOpen(false)} className={getLinkClass('/dining')}>Ẩm thực</Link>
                            <Link href="/lodging" onClick={() => setMobileMenuOpen(false)} className={getLinkClass('/lodging')}>Nơi lưu trú</Link>
                            {authReady && isLoggedIn && <Link href="/itinerary" onClick={() => setMobileMenuOpen(false)} className={getLinkClass('/itinerary')}>Lịch trình</Link>}
                            <Link href="/community" onClick={() => setMobileMenuOpen(false)} className={getLinkClass('/community')}>Cộng đồng</Link>
                            {authReady && isLoggedIn && <Link href="/ai-plan" onClick={() => setMobileMenuOpen(false)} className={getLinkClass('/ai-plan')}>✨ AI Plan</Link>}
                        </nav>

                        {authReady && (
                            <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3">
                                {isLoggedIn ? (
                                    <>
                                        <Link href="/personal" onClick={() => setMobileMenuOpen(false)} className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                                            <UserAvatar user={profile} size={30} />
                                            <span className="truncate">Trang cá nhân</span>
                                        </Link>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setMobileMenuOpen(false);
                                                setNotificationModalOpen(true);
                                            }}
                                            aria-label="Thông báo"
                                            className="relative cursor-pointer rounded-xl p-2 text-slate-600 hover:bg-slate-50 hover:text-[#006971]"
                                        >
                                            <Bell size={20} />
                                            {unreadNotifications > 0 && <span className="absolute right-0 top-0 min-w-4 rounded-full bg-red-500 px-1 text-center text-[10px] font-bold leading-4 text-white">{unreadNotifications > 99 ? '99+' : unreadNotifications}</span>}
                                        </button>
                                    </>
                                ) : (
                                    <Link href="/login" onClick={() => setMobileMenuOpen(false)} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#006971] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#005258]">
                                        Đăng nhập <ArrowUpRight size={15} aria-hidden="true" />
                                    </Link>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </header>
        {realtimeToast && (
            <div
                role="status"
                onClick={() => {
                    setRealtimeToast(null);
                    setNotificationModalOpen(true);
                }}
                className="fixed right-4 top-20 z-[95] flex max-w-sm cursor-pointer items-start gap-3 rounded-2xl border border-teal-200 bg-white p-3.5 shadow-xl transition hover:border-[#006971]"
            >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-[#006971]">
                    <Bell size={16} />
                </div>
                <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-[#163438]">
                        {realtimeToast.title || 'Thông báo mới'}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
                        {realtimeToast.content}
                    </p>
                </div>
                <button
                    type="button"
                    aria-label="Đóng thông báo nhanh"
                    onClick={(e) => {
                        e.stopPropagation();
                        setRealtimeToast(null);
                    }}
                    className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                    <X size={14} />
                </button>
            </div>
        )}
        </>
    );
}
