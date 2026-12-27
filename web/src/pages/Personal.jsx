'use client';

import { useEffect, useState } from 'react';
import { User, Calendar, Map, Settings, LogOut, Star } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import SettingInfo from '../components/comon/account/SettingInfo';
import FavoritePlace from '../components/comon/place/FavoritePlace';
import PersonalPage from '../components/comon/account/PersonalPage';
import ItineraryDetail from '../components/comon/itinerary/ItineraryDetail';
import MyReviews from '../components/comon/review/MyReviews';
import AuthRequiredNotice from '../components/comon/auth/AuthRequiredNotice';

export default function Personal() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const [activeButton, setActiveButton] = useState(() => (
        searchParams.get('tab') === 'accountSettings' ? 'accountSettings' : 'personalpage'
    ));
    const [mustChangePassword, setMustChangePassword] = useState(false);
    const [authorized, setAuthorized] = useState(false);
    const [authChecked, setAuthChecked] = useState(false);

    useEffect(() => {
        const checkAuth = () => {
            const token = localStorage.getItem('accessToken');
            if (!token) {
                setAuthorized(false);
                setAuthChecked(true);
                return;
            }
            setAuthorized(true);
            setAuthChecked(true);
            if (localStorage.getItem('passwordResetRequired') === 'true') {
                setMustChangePassword(true);
                setActiveButton('accountSettings');
            }
        };

        const onStorage = (event) => {
            if (event.key === 'accessToken' || event.key === null) checkAuth();
        };

        checkAuth();
        window.addEventListener('auth-changed', checkAuth);
        window.addEventListener('storage', onStorage);
        return () => {
            window.removeEventListener('auth-changed', checkAuth);
            window.removeEventListener('storage', onStorage);
        };
    }, []);

    if (!authChecked) {
        return null;
    }

    if (!authorized) {
        return (
            <AuthRequiredNotice
                title="Vui lòng đăng nhập"
                message="Bạn cần đăng nhập để xem trang cá nhân, lịch trình và cài đặt tài khoản."
            />
        );
    }

    function handlePasswordChanged() {
        localStorage.removeItem('passwordResetRequired');
        setMustChangePassword(false);
        router.replace('/personal?tab=accountSettings');
    }

    const getButtonClass = (key) => {
        const isActive = activeButton === key;
        return `w-full p-3 rounded-xl flex items-center gap-x-3 transition-all duration-200 font-semibold text-sm cursor-pointer ${isActive
                ? 'bg-teal-50 text-[#006971] ring-1 ring-teal-100'
                : 'bg-transparent text-slate-600 hover:bg-teal-50 hover:text-[#006971]'
            }`;
    };

    const handleLogout = () => {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('passwordResetRequired');
        window.dispatchEvent(new Event('auth-changed'));
        router.replace('/login');
    };
    return (
        <section className='dana-content-page w-full flex gap-8 max-w-7xl mx-auto py-8 px-4'>
            {/* Sidebar Menu */}
            <div className='sticky top-24 self-start flex flex-col gap-3 p-4 bg-white rounded-2xl shadow-sm border border-teal-100/70 w-1/4 h-fit max-h-[calc(100dvh-7rem)] overflow-y-auto shrink-0'>
                <button
                    className={getButtonClass('personalpage')}
                    onClick={() => setActiveButton('personalpage')}
                >
                    <User className='w-5 h-5' />
                    <span>Trang cá nhân</span>
                </button>

                <button
                    className={getButtonClass('itinerary')}
                    onClick={() => setActiveButton('itinerary')}
                >
                    <Calendar className='w-5 h-5' />
                    <span>Lịch trình của tôi</span>
                </button>

                <button
                    className={getButtonClass('favoritePlaces')}
                    onClick={() => setActiveButton('favoritePlaces')}
                >
                    <Map className='w-5 h-5' />
                    <span>Địa điểm và sự kiện yêu thích</span>
                </button>

                <button
                    className={getButtonClass('myReviews')}
                    onClick={() => setActiveButton('myReviews')}
                >
                    <Star className='w-5 h-5' />
                    <span>Đánh giá của tôi</span>
                </button>

                <button
                    className={getButtonClass('accountSettings')}
                    onClick={() => setActiveButton('accountSettings')}
                >
                    <Settings className='w-5 h-5' />
                    <span>Cài đặt tài khoản</span>
                </button>
                <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full p-3 rounded-xl flex items-center gap-x-3 font-semibold text-sm cursor-pointer text-red-600 bg-red-50/40 hover:bg-red-100/60 hover:text-red-700 transition-all duration-200"
                >
                    <LogOut className='w-5 h-5 text-red-500' />
                    <span>Đăng xuất</span>
                </button>
            </div>

            {/* Main Content View */}
            <div className='w-3/4 bg-white p-6 rounded-2xl shadow-sm border border-teal-100/70 min-h-[500px]'>
                {activeButton === 'personalpage' && <PersonalPage />}
                {activeButton === 'itinerary' && <ItineraryDetail />}
                {activeButton === 'favoritePlaces' && <FavoritePlace />}
                {activeButton === 'myReviews' && <MyReviews />}
                {activeButton === 'accountSettings' && (
                    <SettingInfo
                        mustChangePassword={mustChangePassword}
                        onPasswordChanged={handlePasswordChanged}
                    />
                )}
            </div>
        </section>
    );
}
