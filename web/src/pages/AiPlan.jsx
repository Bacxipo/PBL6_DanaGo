'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import {
    Hotel,
    ListFilter,
    Map as MapIcon,
    Plus,
    Users,
    X,
    Coins,
    Sparkles,
    MapPin,
    Compass,
    Check,
    AlertCircle,
    Loader2,
    Utensils,
    SlidersHorizontal,
    RotateCcw,
    Calendar,
} from 'lucide-react';

import SelectPlacesModal from '@/components/comon/ai-plan/SelectPlacesModal';
import SelectLodgingModal from '@/components/comon/ai-plan/SelectLodgingModal';
import PlanResultView from '@/components/comon/ai-plan/PlanResultView';

// Tải bản đồ Leaflet động (tránh lỗi SSR trong Next.js)
const AiPlanMap = dynamic(
    () => import('@/components/comon/ai-plan/AiPlanMap'),
    {
        ssr: false,
        loading: () => (
            <div className="w-full h-full min-h-[500px] flex flex-col items-center justify-center bg-slate-100 rounded-2xl border border-gray-200 text-gray-500 space-y-2">
                <Loader2 size={30} className="animate-spin text-[#006971]" />
                <span className="text-xs font-medium">Đang tải bản đồ khu vực...</span>
            </div>
        ),
    }
);

const AI_API_URL = process.env.NEXT_PUBLIC_AI_API_URL || 'http://localhost:8000';

// Các phong cách du lịch tương ứng với model AI
const STYLE_OPTIONS = [
    { id: 'Văn hóa & lịch sử', label: 'Văn hóa & Bản địa', icon: '🏛️' },
    { id: 'Biển & đảo', label: 'Nghỉ dưỡng biển & Đảo', icon: '🌊' },
    { id: 'Ẩm thực', label: 'Ẩm thực địa phương', icon: '🍜' },
    { id: 'Thiên nhiên & khám phá', label: 'Thiên nhiên & Suối thác', icon: '🌲' },
    { id: 'Vui chơi & check-in', label: 'Vui chơi & Check-in', icon: '🎡' },
];

// Danh sách khu vực
const REGION_OPTIONS = [
    { value: '', label: 'Tất cả khu vực', sub: 'AI tự cân đối cung đường' },
    { value: 'Đà Nẵng nội thành', label: 'Đà Nẵng nội thành', sub: 'Sơn Trà, Hải Châu, Ngũ Hành Sơn' },
    { value: 'Hội An - Điện Bàn', label: 'Hội An - Điện Bàn', sub: 'Phố Cổ, Biển An Bàng' },
    { value: 'Hòa Vang - Bà Nà', label: 'Hòa Vang - Bà Nà', sub: 'Bà Nà Hills, Núi Thần Tài' },
    { value: 'Cù Lao Chàm', label: 'Cù Lao Chàm', sub: 'Lặn biển & Khám phá đảo' },
    { value: 'Duy Xuyên - Mỹ Sơn', label: 'Duy Xuyên - Mỹ Sơn', sub: 'Thánh địa Mỹ Sơn' },
    { value: 'Nam Quảng Nam', label: 'Nam Quảng Nam', sub: 'Tam Kỳ, Làng Bích Họa' },
];

// Phân khúc mức giá nơi lưu trú (tính theo giá cả phòng / đêm)
const LODGING_PRICE_TIERS = [
    { id: 'low', label: 'Thấp', sub: '< 500k/đêm', desc: 'Homestay, khách sạn bình dân' },
    { id: 'mid', label: 'Trung bình', sub: '500k - 1.3tr', desc: 'Khách sạn 3-4 sao, boutique' },
    { id: 'high', label: 'Cao', sub: '> 1.3tr/đêm', desc: 'Resort, khách sạn 5 sao, villa' },
];

export default function AiPlanPage() {
    const router = useRouter();

    const todayStr = new Date().toISOString().split('T')[0];
    const defaultEndStr = (() => {
        const d = new Date();
        d.setDate(d.getDate() + 2);
        return d.toISOString().split('T')[0];
    })();

    const [startDate, setStartDate] = useState(todayStr);
    const [endDate, setEndDate] = useState(defaultEndStr);
    const [numDays, setNumDays] = useState(3);

    useEffect(() => {
        if (!startDate || !endDate) return;
        const start = new Date(startDate);
        const end = new Date(endDate);
        const diffTime = Math.max(0, end - start);
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24)) + 1;
        setNumDays(Math.min(Math.max(1, diffDays), 7));
    }, [startDate, endDate]);

    const [budget, setBudget] = useState(4200000);
    const [selectedInterests, setSelectedInterests] = useState(['Văn hóa & lịch sử']);
    const [selectedRegions, setSelectedRegions] = useState([]);

    const [selectedPlaces, setSelectedPlaces] = useState([]);
    const [isPlacesModalOpen, setIsPlacesModalOpen] = useState(false);

    const [selectedLodgings, setSelectedLodgings] = useState([]);
    const [isLodgingModalOpen, setIsLodgingModalOpen] = useState(false);

    const [includeMeals, setIncludeMeals] = useState(true);
    const [includeLodging, setIncludeLodging] = useState(true);
    const [guestsPerRoom, setGuestsPerRoom] = useState(2);
    const [lodgingPriceTier, setLodgingPriceTier] = useState('mid');
    const [placesPerDay, setPlacesPerDay] = useState(3);

    const [loadingPlan, setLoadingPlan] = useState(false);
    const [error, setError] = useState(null);
    const [plan, setPlan] = useState(null);
    const [isEditingForm, setIsEditingForm] = useState(true);
    const [activeDay, setActiveDay] = useState(null);
    const [mobileResultView, setMobileResultView] = useState('timeline'); // 'timeline' | 'map'

    const toggleInterest = (id) => {
        setSelectedInterests((prev) => {
            const isCurrentlySelected = prev.includes(id);
            if (isCurrentlySelected) {
                return prev.length > 1 ? prev.filter((i) => i !== id) : prev;
            }
            if (id === 'Ẩm thực') setIncludeMeals(true);
            return [...prev, id];
        });
    };

    const handleToggleIncludeMeals = (checked) => {
        if (!checked && selectedInterests.includes('Ẩm thực')) {
            setSelectedInterests((prev) =>
                prev.length > 1 ? prev.filter((i) => i !== 'Ẩm thực') : ['Văn hóa & lịch sử']
            );
        }
        setIncludeMeals(checked);
    };

    const toggleRegion = (val) => {
        if (!val) {
            setSelectedRegions([]);
            return;
        }
        setSelectedRegions((prev) =>
            prev.includes(val) ? prev.filter((r) => r !== val) : [...prev, val]
        );
    };

    const handleResetAll = () => {
        setStartDate(todayStr);
        setEndDate(defaultEndStr);
        setBudget(4200000);
        setSelectedInterests(['Văn hóa & lịch sử']);
        setSelectedRegions([]);
        setSelectedPlaces([]);
        setSelectedLodgings([]);
        setIncludeMeals(true);
        setIncludeLodging(true);
        setGuestsPerRoom(2);
        setLodgingPriceTier('mid');
        setPlacesPerDay(3);
        setPlan(null);
        setActiveDay(null);
        setIsEditingForm(true);
        setError(null);
    };

    const handleGeneratePlan = async (e) => {
        if (e && e.preventDefault) e.preventDefault();
        const token = localStorage.getItem('accessToken');
        if (!token) {
            router.push('/login');
            return;
        }
        setLoadingPlan(true);
        setError(null);

        try {
            const nights = Math.max(0, numDays - 1);
            const lodgingIds =
                includeLodging && selectedLodgings.length > 0
                    ? Array(nights).fill(selectedLodgings[0].id)
                    : [];

            const payload = {
                num_days: numDays,
                budget_pp: budget,
                interests: selectedInterests,
                region: selectedRegions.length > 0 ? selectedRegions.join(',') : null,
                regions: selectedRegions,
                selected_ids: selectedPlaces.map((p) => p.id),
                lodging_ids: lodgingIds,
                include_meals: includeMeals,
                include_lodging: includeLodging,
                guests_per_room: Number(guestsPerRoom) || 2,
                lodging_price_tier: lodgingPriceTier,
                places_per_day: Number(placesPerDay) || 3,
            };

            const res = await fetch(`${AI_API_URL}/plan`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                let msg = errData.detail || `Lỗi từ AI Planner (Mã lỗi ${res.status})`;
                if (Array.isArray(msg)) msg = msg.map((m) => m.msg || JSON.stringify(m)).join(', ');
                throw new Error(msg);
            }

            const data = await res.json();
            setPlan(data);
            setActiveDay(null);
            setIsEditingForm(false);
            setMobileResultView('timeline');
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (err) {
            console.error('Lỗi tạo lịch trình:', err);
            setError(
                err.message.includes('Failed to fetch')
                    ? 'Không thể kết nối tới AI Service (cổng 8000). Vui lòng đảm bảo server AI đang chạy.'
                    : err.message
            );
        } finally {
            setLoadingPlan(false);
        }
    };

    const nightsCount = Math.max(0, numDays - 1);
    const showingForm = !plan || isEditingForm;

    return (
        <div className="w-full min-h-[calc(100vh-70px)] bg-[#f4f7f8] py-5 px-4 sm:px-6">
            {showingForm ? (
                /* ================= CHẾ ĐỘ THIẾT LẬP LỊCH TRÌNH (FULL WIDTH, KHÔNG HIỆN BẢN ĐỒ CHIẾM CHỖ) ================= */
                <div className="max-w-5xl mx-auto space-y-5">
                    {/* Header Banner */}
                    <div className="rounded-2xl bg-gradient-to-br from-[#004e54] via-[#006971] to-[#00897b] text-white p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-100">
                                <Sparkles size={14} className="text-amber-300 fill-amber-300" />
                                <span>DanaGo AI Trip Planner</span>
                            </div>
                            <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                                Thiết kế lịch trình Đà Nẵng theo ý bạn
                            </h1>
                            <p className="text-xs sm:text-sm text-teal-50/90">
                                Chọn thời gian, ngân sách, phong cách và khu vực — AI sẽ tự động tối ưu cung đường và hiển thị bản đồ chi tiết theo từng ngày.
                            </p>
                        </div>
                        {plan && (
                            <button
                                type="button"
                                onClick={() => setIsEditingForm(false)}
                                className="shrink-0 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold transition-colors cursor-pointer"
                            >
                                Quay lại lịch trình đã tạo
                            </button>
                        )}
                    </div>

                    {/* Grid 2 cột rộng rãi, dễ nhìn dễ chọn */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                        {/* 1. THỜI GIAN & NHỊP ĐỘ */}
                        <section className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
                            <div className="flex items-center justify-between gap-2">
                                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                                    <Calendar size={18} className="text-[#006971]" />
                                    <span>Thời gian & Nhịp độ</span>
                                </h2>
                                <span className="px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-xs font-extrabold text-[#006971]">
                                    {numDays} Ngày {nightsCount > 0 ? `${nightsCount} Đêm` : ''}
                                </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-500 mb-1">Ngày bắt đầu</label>
                                    <input
                                        type="date"
                                        value={startDate}
                                        min={todayStr}
                                        onChange={(e) => setStartDate(e.target.value)}
                                        className="w-full px-3.5 py-2.5 bg-slate-50/60 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:border-[#006971] focus:ring-2 focus:ring-[#006971]/15"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-500 mb-1">Ngày kết thúc (tối đa 7 ngày)</label>
                                    <input
                                        type="date"
                                        value={endDate}
                                        min={startDate || todayStr}
                                        onChange={(e) => setEndDate(e.target.value)}
                                        className="w-full px-3.5 py-2.5 bg-slate-50/60 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:border-[#006971] focus:ring-2 focus:ring-[#006971]/15"
                                    />
                                </div>
                            </div>

                            <div className="space-y-2 pt-1">
                                <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                                    <Compass size={14} className="text-[#006971]" />
                                    Số điểm tham quan mỗi ngày
                                </span>
                                <div className="grid grid-cols-2 gap-2.5">
                                    {[
                                        { count: 2, title: '2 điểm / ngày', desc: 'Thong thả, dư dả thời gian' },
                                        { count: 3, title: '3 điểm / ngày', desc: 'Khám phá nhiều (Sáng - Chiều - Tối)' },
                                    ].map((opt) => {
                                        const active = placesPerDay === opt.count;
                                        return (
                                            <button
                                                key={opt.count}
                                                type="button"
                                                onClick={() => setPlacesPerDay(opt.count)}
                                                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                                    active
                                                        ? 'bg-[#006971] border-[#006971] text-white shadow-xs'
                                                        : 'bg-white border-slate-200 text-slate-700 hover:border-[#006971]/60 hover:bg-teal-50/40'
                                                }`}
                                            >
                                                <div className="text-sm font-bold leading-tight">{opt.title}</div>
                                                <div className={`text-xs mt-0.5 ${active ? 'text-teal-100' : 'text-slate-400'}`}>
                                                    {opt.desc}
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </section>

                        {/* 2. NGÂN SÁCH */}
                        <section className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex flex-col justify-between space-y-4">
                            <div className="flex items-center justify-between gap-2">
                                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                                    <Coins size={18} className="text-[#006971]" />
                                    <span>Ngân sách / người</span>
                                </h2>
                                <span className="text-lg font-black text-[#006971]">
                                    {budget.toLocaleString('vi-VN')} đ
                                </span>
                            </div>

                            <div className="space-y-3">
                                <input
                                    type="range"
                                    min="1000000"
                                    max="15000000"
                                    step="200000"
                                    value={budget}
                                    onChange={(e) => {
                                        const val = Number(e.target.value);
                                        setBudget(val);
                                        if (val <= 2500000) setLodgingPriceTier('low');
                                        else if (val <= 5000000) setLodgingPriceTier('mid');
                                        else setLodgingPriceTier('high');
                                    }}
                                    className="w-full h-2.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#006971]"
                                />
                                <div className="flex justify-between text-xs text-slate-400 font-medium">
                                    <span>1 triệu</span>
                                    <span>8 triệu</span>
                                    <span>15 triệu</span>
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-2.5">
                                {[
                                    { label: 'Tiết kiệm', sub: '2.000.000 đ', val: 2000000, tier: 'low', active: budget <= 2500000 },
                                    { label: 'Tiêu chuẩn', sub: '4.200.000 đ', val: 4200000, tier: 'mid', active: budget > 2500000 && budget <= 5000000 },
                                    { label: 'Cao cấp', sub: '9.000.000 đ', val: 9000000, tier: 'high', active: budget > 5000000 },
                                ].map((preset) => (
                                    <button
                                        key={preset.label}
                                        type="button"
                                        onClick={() => {
                                            setBudget(preset.val);
                                            setLodgingPriceTier(preset.tier);
                                        }}
                                        className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                                            preset.active
                                                ? 'bg-teal-50 border-[#006971] text-[#006971] shadow-2xs'
                                                : 'bg-white border-slate-200 text-slate-600 hover:border-[#006971]/50'
                                        }`}
                                    >
                                        <div className="text-xs font-bold">{preset.label}</div>
                                        <div className="text-[11px] text-slate-500 mt-0.5">{preset.sub}</div>
                                    </button>
                                ))}
                            </div>
                        </section>

                        {/* 3. PHONG CÁCH DU LỊCH (HIỂN THỊ TRỰC TIẾP, KHÔNG ẨN DROPDOWN) */}
                        <section className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-3">
                            <div className="flex items-center justify-between gap-2">
                                <h2 className="text-base font-bold text-slate-900">Phong cách du lịch</h2>
                                <span className="text-xs font-bold text-[#006971]">
                                    Đã chọn {selectedInterests.length}
                                </span>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {STYLE_OPTIONS.map((style) => {
                                    const isSelected = selectedInterests.includes(style.id);
                                    return (
                                        <button
                                            key={style.id}
                                            type="button"
                                            onClick={() => toggleInterest(style.id)}
                                            className={`px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                                                isSelected
                                                    ? 'border-[#006971] bg-teal-50 text-[#006971] shadow-2xs'
                                                    : 'border-slate-200 bg-white text-slate-700 hover:border-[#006971]/50 hover:bg-slate-50'
                                            }`}
                                        >
                                            <span>{style.icon}</span>
                                            <span>{style.label}</span>
                                            {isSelected && <Check size={14} strokeWidth={3} />}
                                        </button>
                                    );
                                })}
                            </div>
                        </section>

                        {/* 4. KHU VỰC TRỌNG TÂM (HIỂN THỊ TRỰC TIẾP, KHÔNG ẨN DROPDOWN) */}
                        <section className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-3">
                            <div className="flex items-center justify-between gap-2">
                                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                                    <MapPin size={18} className="text-[#006971]" />
                                    <span>Khu vực trọng tâm</span>
                                </h2>
                                {selectedRegions.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setSelectedRegions([])}
                                        className="text-xs font-bold text-[#006971] hover:underline cursor-pointer"
                                    >
                                        Chọn tất cả
                                    </button>
                                )}
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {REGION_OPTIONS.map((opt) => {
                                    const isAll = opt.value === '';
                                    const isSelected = isAll
                                        ? selectedRegions.length === 0
                                        : selectedRegions.includes(opt.value);
                                    return (
                                        <button
                                            key={opt.value || 'ALL'}
                                            type="button"
                                            onClick={() => toggleRegion(opt.value)}
                                            title={opt.sub}
                                            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                                                isSelected
                                                    ? 'border-[#006971] bg-[#006971] text-white shadow-2xs'
                                                    : 'border-slate-200 bg-white text-slate-700 hover:border-[#006971]/50 hover:bg-slate-50'
                                            }`}
                                        >
                                            <span>{opt.label}</span>
                                            {isSelected && <Check size={13} strokeWidth={3} />}
                                        </button>
                                    );
                                })}
                            </div>
                        </section>

                        {/* 5. ĐIỂM THAM QUAN & ĂN UỐNG */}
                        <section className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
                            <div className="space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                    <h2 className="text-base font-bold text-slate-900">
                                        Điểm tham quan ưu tiên ({selectedPlaces.length})
                                    </h2>
                                    <button
                                        type="button"
                                        onClick={() => setIsPlacesModalOpen(true)}
                                        className="px-3 py-1.5 rounded-lg bg-teal-50 text-[#006971] hover:bg-teal-100 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                    >
                                        <Plus size={14} /> Chọn điểm
                                    </button>
                                </div>

                                {selectedPlaces.length === 0 ? (
                                    <button
                                        type="button"
                                        onClick={() => setIsPlacesModalOpen(true)}
                                        className="w-full p-3.5 border border-dashed border-slate-300 rounded-xl text-center text-xs text-slate-500 hover:border-[#006971] hover:text-[#006971] hover:bg-teal-50/30 transition-all cursor-pointer"
                                    >
                                        Để AI tự đề xuất, hoặc bấm vào đây để chọn trước điểm bạn thích
                                    </button>
                                ) : (
                                    <div className="flex flex-wrap gap-2">
                                        {selectedPlaces.map((p) => (
                                            <span
                                                key={p.id}
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-teal-50 border border-teal-200 text-[#006971]"
                                            >
                                                <span>{p.name}</span>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setSelectedPlaces(selectedPlaces.filter((item) => item.id !== p.id))
                                                    }
                                                    className="hover:text-red-500 cursor-pointer"
                                                    aria-label={`Bỏ chọn ${p.name}`}
                                                >
                                                    <X size={13} />
                                                </button>
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="pt-3 border-t border-slate-100 space-y-2">
                                <label className="flex items-start gap-2.5 cursor-pointer text-sm font-semibold text-slate-800 select-none">
                                    <input
                                        type="checkbox"
                                        checked={includeMeals}
                                        onChange={(e) => handleToggleIncludeMeals(e.target.checked)}
                                        className="mt-0.5 w-4 h-4 rounded text-[#006971] focus:ring-[#006971] accent-[#006971] cursor-pointer"
                                    />
                                    <span>Gợi ý quán ăn / cà phê vào các bữa (Sáng, Trưa, Tối)</span>
                                </label>
                                <p className="text-xs text-slate-500 pl-6.5 flex items-center gap-1.5">
                                    <Utensils size={13} className="text-amber-600 shrink-0" />
                                    {includeMeals
                                        ? 'AI xếp quán đặc trưng theo khu vực (chi phí ăn uống tùy món, không trừ vào ngân sách).'
                                        : 'Tự túc ăn uống: vẫn giữ khung giờ ăn nhưng không gắn quán cụ thể.'}
                                </p>
                            </div>
                        </section>

                        {/* 6. NƠI LƯU TRÚ */}
                        <section className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-3.5">
                            <div className="flex items-center justify-between gap-2">
                                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                                    <Hotel size={18} className="text-purple-600" />
                                    <span>Nơi lưu trú</span>
                                </h2>
                                {includeLodging && (
                                    <button
                                        type="button"
                                        onClick={() => setIsLodgingModalOpen(true)}
                                        className="px-3 py-1.5 rounded-lg bg-purple-50 text-purple-700 hover:bg-purple-100 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                    >
                                        <Plus size={14} /> {selectedLodgings.length > 0 ? 'Đổi nơi ở' : 'Chọn nơi ở'}
                                    </button>
                                )}
                            </div>

                            <label className="flex items-start gap-2.5 cursor-pointer text-sm font-semibold text-slate-800 select-none">
                                <input
                                    type="checkbox"
                                    checked={includeLodging}
                                    onChange={(e) => setIncludeLodging(e.target.checked)}
                                    className="mt-0.5 w-4 h-4 rounded text-[#006971] focus:ring-[#006971] accent-[#006971] cursor-pointer"
                                />
                                <span>Bao gồm nơi lưu trú trong lịch trình & ngân sách</span>
                            </label>

                            {includeLodging ? (
                                <div className="space-y-3">
                                    <div className="grid grid-cols-3 gap-2">
                                        {LODGING_PRICE_TIERS.map((tier) => {
                                            const active = lodgingPriceTier === tier.id;
                                            return (
                                                <button
                                                    key={tier.id}
                                                    type="button"
                                                    onClick={() => setLodgingPriceTier(tier.id)}
                                                    className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                                                        active
                                                            ? 'bg-purple-600 border-purple-600 text-white shadow-2xs'
                                                            : 'bg-white border-purple-200/80 text-slate-700 hover:border-purple-400 hover:bg-purple-50/40'
                                                    }`}
                                                >
                                                    <div className="text-xs font-bold">{tier.label}</div>
                                                    <div className={`text-[11px] mt-0.5 ${active ? 'text-purple-100' : 'text-slate-400'}`}>
                                                        {tier.sub}
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>

                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-purple-50/50 rounded-xl border border-purple-100 text-xs">
                                        <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                                            <Users size={14} className="text-purple-600" />
                                            Hình thức phòng:
                                        </span>
                                        <select
                                            value={guestsPerRoom}
                                            onChange={(e) => setGuestsPerRoom(Number(e.target.value))}
                                            className="px-3 py-1.5 bg-white border border-purple-200 rounded-lg text-xs font-bold text-purple-900 focus:outline-none focus:ring-2 focus:ring-purple-400 cursor-pointer"
                                        >
                                            <option value={1}>1 người (Phòng riêng/Đơn)</option>
                                            <option value={2}>2 người / phòng (Cặp đôi/Bạn bè)</option>
                                            <option value={3}>3 người / phòng</option>
                                            <option value={4}>4 người / phòng (Gia đình/Nhóm)</option>
                                        </select>
                                    </div>

                                    {selectedLodgings.length > 0 && (
                                        <div className="p-2.5 rounded-xl border border-purple-200 bg-purple-50/50 flex items-center justify-between text-xs">
                                            <div className="flex items-center gap-2 truncate">
                                                <Hotel size={14} className="text-purple-600 shrink-0" />
                                                <span className="font-bold text-purple-900 truncate">
                                                    {selectedLodgings[0].name}
                                                </span>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setSelectedLodgings([])}
                                                className="text-purple-500 hover:text-red-600 shrink-0 cursor-pointer"
                                                aria-label="Bỏ chọn nơi ở"
                                            >
                                                <X size={14} />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3">
                                    Tự túc nơi ở: Lịch trình không tính chi phí phòng nghỉ vào ngân sách (0đ).
                                </p>
                            )}
                        </section>
                    </div>

                    {error && (
                        <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs sm:text-sm text-red-700 flex items-start gap-2">
                            <AlertCircle size={17} className="text-red-500 shrink-0 mt-0.5" />
                            <div>{error}</div>
                        </div>
                    )}

                    {/* Thanh nút hành động chính */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
                        <button
                            type="button"
                            onClick={handleResetAll}
                            className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                            <RotateCcw size={14} />
                            Đặt lại mặc định
                        </button>

                        <button
                            type="button"
                            onClick={handleGeneratePlan}
                            disabled={loadingPlan}
                            className="w-full sm:w-auto sm:min-w-[260px] py-3 px-6 rounded-xl bg-[#006971] hover:bg-[#005259] active:scale-[0.99] text-white font-bold text-sm shadow-sm transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                            {loadingPlan ? (
                                <>
                                    <Loader2 size={18} className="animate-spin text-amber-300" />
                                    <span>AI Đang Tối Ưu Lịch Trình...</span>
                                </>
                            ) : (
                                <>
                                    <Sparkles size={18} className="text-amber-300 fill-amber-300" />
                                    <span>TẠO LỊCH TRÌNH AI</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            ) : (
                /* ================= CHẾ ĐỘ XEM KẾT QUẢ LỊCH TRÌNH (TOÀN MÀN HÌNH, CUỘN TỰ NHIÊN + BẢN ĐỒ STICKY) ================= */
                <div className="max-w-7xl mx-auto space-y-5">
                    {/* Thanh tóm tắt thông số & nút chỉnh sửa */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-50 text-[#006971] font-bold">
                                <Calendar size={14} />
                                {numDays} Ngày {nightsCount > 0 ? `${nightsCount} Đêm` : ''}
                            </span>
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 font-semibold">
                                <Coins size={14} className="text-[#006971]" />
                                {budget.toLocaleString('vi-VN')} đ/người
                            </span>
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 font-semibold">
                                <MapPin size={14} className="text-[#006971]" />
                                {selectedRegions.length > 0 ? selectedRegions.join(', ') : 'Tất cả khu vực'}
                            </span>
                        </div>

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setIsEditingForm(true)}
                                className="px-3.5 py-2 rounded-xl border border-slate-200 hover:border-[#006971] hover:bg-teal-50/40 text-slate-700 hover:text-[#006971] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                                <SlidersHorizontal size={14} />
                                Chỉnh sửa thông số
                            </button>
                            <button
                                type="button"
                                onClick={handleGeneratePlan}
                                disabled={loadingPlan}
                                className="px-3.5 py-2 rounded-xl bg-[#006971] hover:bg-[#005259] text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                            >
                                {loadingPlan ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} className="text-amber-300" />}
                                Tạo lại
                            </button>
                        </div>
                    </div>

                    {/* Chuyển đổi Lịch trình / Bản đồ trên màn hình nhỏ */}
                    <div className="flex lg:hidden items-center gap-1 p-1 bg-white rounded-xl border border-slate-200 w-fit">
                        <button
                            type="button"
                            onClick={() => setMobileResultView('timeline')}
                            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                                mobileResultView === 'timeline'
                                    ? 'bg-[#006971] text-white'
                                    : 'text-slate-600'
                            }`}
                        >
                            <ListFilter size={14} />
                            Lịch trình theo ngày
                        </button>
                        <button
                            type="button"
                            onClick={() => setMobileResultView('map')}
                            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                                mobileResultView === 'map'
                                    ? 'bg-[#006971] text-white'
                                    : 'text-slate-600'
                            }`}
                        >
                            <MapIcon size={14} />
                            Bản đồ khu vực
                        </button>
                    </div>

                    {/* Bố cục kết quả: Lịch trình cuộn tự nhiên bên trái (7/12) + Bản đồ sticky bên phải (5/12) */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                        <div className={`lg:col-span-7 ${mobileResultView === 'map' ? 'hidden lg:block' : 'block'}`}>
                            <PlanResultView
                                plan={plan}
                                startDateStr={startDate}
                                endDateStr={endDate}
                                onReset={() => setIsEditingForm(true)}
                                includeMeals={includeMeals}
                                includeLodging={includeLodging}
                                activeDay={activeDay}
                                onActiveDayChange={setActiveDay}
                            />
                        </div>

                        <div
                            className={`lg:col-span-5 lg:sticky lg:top-20 h-[520px] lg:h-[calc(100vh-110px)] ${
                                mobileResultView === 'timeline' ? 'hidden lg:block' : 'block'
                            }`}
                        >
                            <AiPlanMap
                                plan={plan}
                                selectedPlaces={selectedPlaces}
                                selectedLodgings={selectedLodgings}
                                selectedRegions={selectedRegions}
                                activeDay={activeDay}
                                onActiveDayChange={setActiveDay}
                            />
                        </div>
                    </div>
                </div>
            )}

            {/* MODALS */}
            <SelectPlacesModal
                isOpen={isPlacesModalOpen}
                onClose={() => setIsPlacesModalOpen(false)}
                selectedPlaces={selectedPlaces}
                onConfirmSelection={(places) => setSelectedPlaces(places)}
            />

            <SelectLodgingModal
                isOpen={isLodgingModalOpen}
                onClose={() => setIsLodgingModalOpen(false)}
                currentRegion={selectedRegions.join(',')}
                budgetPp={budget}
                selectedLodgings={selectedLodgings}
                onConfirmSelection={(lodgings) => setSelectedLodgings(lodgings)}
            />
        </div>
    );
}
