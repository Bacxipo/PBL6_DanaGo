'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Image from 'next/image';
import {
    Utensils,
    Coffee,
    Search,
    MapPin,
    Star,
    Clock,
    RotateCcw,
    SlidersHorizontal,
    X,
    ChevronLeft,
    ChevronRight,
    Soup,
} from 'lucide-react';
import { getDinings } from '@/lib/dining-api';

const DINING_TYPES = [
    { value: 'ALL', label: 'Tất cả loại hình' },
    { value: 'quan_an', label: 'Quán ăn địa phương' },
    { value: 'nha_hang', label: 'Nhà hàng' },
    { value: 'ca_phe', label: 'Cà phê & Tiệm trà' },
];

const DINING_TYPE_LABELS = {
    quan_an: 'Quán ăn địa phương',
    nha_hang: 'Nhà hàng',
    ca_phe: 'Cà phê & Tiệm trà',
};

const REGIONS = [
    { value: 'ALL', label: 'Tất cả khu vực' },
    { value: 'Đà Nẵng nội thành', label: 'Đà Nẵng nội thành (Hải Châu, Sơn Trà, Ngũ Hành Sơn...)' },
    { value: 'Hội An - Điện Bàn', label: 'Hội An - Điện Bàn' },
    { value: 'Hòa Vang - Bà Nà', label: 'Hòa Vang - Bà Nà' },
    { value: 'Cù Lao Chàm', label: 'Cù Lao Chàm' },
    { value: 'Duy Xuyên - Mỹ Sơn', label: 'Duy Xuyên - Mỹ Sơn' },
    { value: 'Nam Quảng Nam', label: 'Nam Quảng Nam' },
    { value: 'Tây Bắc Quảng Nam', label: 'Tây Bắc Quảng Nam' },
    { value: 'Tây Nam Quảng Nam', label: 'Tây Nam Quảng Nam' },
];

const TIME_SLOTS = [
    { value: 'ALL', label: 'Mọi khung giờ' },
    { value: 'breakfast', label: 'Ăn sáng (≤ 08:00)' },
    { value: 'lunch_dinner', label: 'Trưa & Tối' },
    { value: 'late_night', label: 'Mở khuya (≥ 22:00)' },
];

const FALLBACK_IMAGES = [
    'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=900&q=80',
];

const ITEMS_PER_PAGE = 9;
const MAX_PRICE_CEILING = 1000000;

function hmToMinutes(hm, fallback = 420) {
    if (!hm || typeof hm !== 'string') return fallback;
    const parts = hm.split(':');
    if (parts.length < 2) return fallback;
    const h = Number(parts[0]);
    const m = Number(parts[1]);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return fallback;
    return h * 60 + m;
}

function formatPriceRange(item) {
    const pMin = Number(item.priceMin || 0);
    const pMax = Number(item.priceMax || 0);
    if (pMin > 0 && pMax > 0 && pMax > pMin) {
        return `${pMin.toLocaleString('vi-VN')} - ${pMax.toLocaleString('vi-VN')} đ`;
    }
    if (pMin > 0) {
        return `Từ ${pMin.toLocaleString('vi-VN')} đ`;
    }
    if (pMax > 0) {
        return `Đến ${pMax.toLocaleString('vi-VN')} đ`;
    }
    return 'Tùy theo món';
}

export default function DiningPage() {
    const [dinings, setDinings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // Bộ lọc cột trái
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedType, setSelectedType] = useState('ALL');
    const [selectedRegion, setSelectedRegion] = useState('ALL');
    const [selectedDistrict, setSelectedDistrict] = useState('ALL');
    const [selectedTimeSlot, setSelectedTimeSlot] = useState('ALL');
    const [maxPrice, setMaxPrice] = useState(MAX_PRICE_CEILING);
    const [draftMaxPrice, setDraftMaxPrice] = useState(MAX_PRICE_CEILING);
    const [sortBy, setSortBy] = useState('rating'); // 'rating' | 'price_asc' | 'price_desc'
    const [currentPage, setCurrentPage] = useState(1);

    // Modal xem chi tiết
    const [activeDining, setActiveDining] = useState(null);
    const [activeImgIdx, setActiveImgIdx] = useState(0);

    // Debounce thanh kéo giá để mượt, không giật layout
    useEffect(() => {
        const timer = setTimeout(() => {
            setMaxPrice(draftMaxPrice);
            setCurrentPage(1);
        }, 120);
        return () => clearTimeout(timer);
    }, [draftMaxPrice]);

    const fetchInitialData = async () => {
        setLoading(true);
        setError(null);
        try {
            const items = await getDinings({ status: 'APPROVED' });
            setDinings(items || []);
        } catch (err) {
            setError(err.message || 'Không thể tải danh sách ẩm thực.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchInitialData();
    }, []);

    useEffect(() => {
        if (loading || dinings.length === 0 || typeof window === 'undefined') return;
        const openById = (targetId) => {
            if (!targetId) return;
            const found = dinings.find((d) => String(d.id) === String(targetId));
            if (found) {
                setActiveDining(found);
                setActiveImgIdx(0);
            }
        };

        openById(new URLSearchParams(window.location.search).get('id'));

        const onOpenDetail = (event) => {
            if (event.detail?.type === 'dining') {
                openById(event.detail.id);
            }
        };
        window.addEventListener('danago-open-detail', onOpenDetail);
        return () => window.removeEventListener('danago-open-detail', onOpenDetail);
    }, [loading, dinings]);

    const availableDistricts = useMemo(() => {
        const set = new Set();
        dinings.forEach((d) => {
            if (d.district) set.add(d.district);
        });
        return Array.from(set).sort();
    }, [dinings]);

    const handleResetFilters = () => {
        setSearchTerm('');
        setSelectedType('ALL');
        setSelectedRegion('ALL');
        setSelectedDistrict('ALL');
        setSelectedTimeSlot('ALL');
        setMaxPrice(MAX_PRICE_CEILING);
        setDraftMaxPrice(MAX_PRICE_CEILING);
        setSortBy('rating');
        setCurrentPage(1);
    };

    const filteredDinings = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return dinings
            .filter((item) => {
                if (selectedType !== 'ALL' && item.type !== selectedType) return false;
                if (selectedRegion !== 'ALL' && item.region !== selectedRegion) return false;
                if (selectedDistrict !== 'ALL' && item.district !== selectedDistrict) return false;

                if (maxPrice < MAX_PRICE_CEILING) {
                    const refPrice = Number(item.priceMin || item.priceMax || 0);
                    if (refPrice > maxPrice) return false;
                }

                if (selectedTimeSlot !== 'ALL') {
                    const openMin = hmToMinutes(item.openTime, 420);
                    const closeMin = hmToMinutes(item.closeTime, 1320);
                    if (selectedTimeSlot === 'breakfast' && openMin > 480) return false;
                    if (selectedTimeSlot === 'late_night' && closeMin < 1320) return false;
                    if (selectedTimeSlot === 'lunch_dinner' && closeMin < 720) return false;
                }

                if (q) {
                    const matchName = (item.name || '').toLowerCase().includes(q);
                    const matchDishes = (item.dishes || '').toLowerCase().includes(q);
                    const matchAddr = (item.address || '').toLowerCase().includes(q);
                    const matchDesc = (item.description || '').toLowerCase().includes(q);
                    const matchDist = (item.district || '').toLowerCase().includes(q);
                    if (!matchName && !matchDishes && !matchAddr && !matchDesc && !matchDist) {
                        return false;
                    }
                }

                return true;
            })
            .sort((a, b) => {
                const priceA = Number(a.priceMin || a.priceMax || 0);
                const priceB = Number(b.priceMin || b.priceMax || 0);
                if (sortBy === 'price_asc') return priceA - priceB;
                if (sortBy === 'price_desc') return priceB - priceA;
                return (b.avgRating || 0) - (a.avgRating || 0);
            });
    }, [
        dinings,
        searchTerm,
        selectedType,
        selectedRegion,
        selectedDistrict,
        selectedTimeSlot,
        maxPrice,
        sortBy,
    ]);

    const totalPages = Math.max(1, Math.ceil(filteredDinings.length / ITEMS_PER_PAGE));
    const paginatedDinings = filteredDinings.slice(
        (currentPage - 1) * ITEMS_PER_PAGE,
        currentPage * ITEMS_PER_PAGE
    );

    const getCoverImage = (item) => {
        if (item.images && item.images.length > 0 && item.images[0]?.imageUrl) {
            return item.images[0].imageUrl;
        }
        return FALLBACK_IMAGES[item.id % FALLBACK_IMAGES.length];
    };

    const getTypeLabel = (type) => DINING_TYPE_LABELS[type] || type;

    return (
        <div className="min-h-screen bg-[#f4f7f8] pb-16">
            {/* Banner Header */}
            <div className="bg-gradient-to-r from-[#004e54] via-[#006971] to-[#00897b] text-white py-10 px-4 sm:px-6">
                <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-2">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-amber-300 text-xs font-bold tracking-wide">
                            <Utensils size={14} /> Ẩm Thực Đà Nẵng & Quảng Nam
                        </span>
                        <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                            Khám Phá Quán Ăn Đặc Sản, Nhà Hàng & Quán Cà Phê
                        </h1>
                        <p className="text-sm text-teal-100 max-w-2xl">
                            Thưởng thức trọn vẹn hương vị xứ Quảng từ mì Quảng, bánh tráng thịt heo, hải sản tươi sống đến những quán cà phê view đẹp.
                        </p>
                    </div>
                    <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl px-5 py-3.5 text-right shrink-0">
                        <div className="text-2xl font-black text-amber-300">{filteredDinings.length}</div>
                        <div className="text-xs text-teal-50 font-semibold">Địa điểm ẩm thực</div>
                    </div>
                </div>
            </div>

            {/* Nội dung chính: Cột trái Bộ lọc - Cột phải Danh sách quán */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 flex flex-col lg:flex-row gap-6 items-start">
                {/* ================= CỘT TRÁI: BỘ LỌC CHI TIẾT ================= */}
                <aside className="w-full lg:w-[320px] shrink-0 bg-white rounded-2xl border border-teal-100/70 shadow-sm p-6 space-y-6 lg:sticky lg:top-24">
                    <div className="flex items-center justify-between border-b border-gray-100 pb-4">
                        <h2 className="text-base font-bold text-gray-800 flex items-center gap-2">
                            <SlidersHorizontal size={16} className="text-[#006971]" />
                            Bộ Lọc Ẩm Thực
                        </h2>
                        <button
                            type="button"
                            onClick={handleResetFilters}
                            className="text-xs font-semibold text-[#006971] hover:underline flex items-center gap-1 cursor-pointer"
                        >
                            <RotateCcw size={12} /> Đặt lại
                        </button>
                    </div>

                    {/* 1. Tìm kiếm tên quán / món ăn */}
                    <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-2">
                            Tên quán / Món ăn đặc trưng
                        </label>
                        <div className="relative">
                            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => {
                                    setSearchTerm(e.target.value);
                                    setCurrentPage(1);
                                }}
                                placeholder="VD: Mì Quảng, Hải sản, Cao lầu..."
                                className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700 focus:outline-none focus:border-[#006971] focus:ring-2 focus:ring-[#006971]/15"
                            />
                        </div>
                    </div>

                    {/* 2. Loại hình ẩm thực */}
                    <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-2">
                            Loại Hình Ẩm Thực
                        </label>
                        <div className="grid grid-cols-2 gap-1.5">
                            {DINING_TYPES.map((opt) => {
                                const active = selectedType === opt.value;
                                return (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() => {
                                            setSelectedType(opt.value);
                                            setCurrentPage(1);
                                        }}
                                        className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                                            active
                                                ? 'bg-[#006971] border-[#006971] text-white shadow-sm'
                                                : 'bg-white border-slate-200 text-slate-700 hover:border-[#006971]/50 hover:bg-teal-50/50'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* 3. Khu vực & Quận huyện */}
                    <div className="space-y-3">
                        <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-2">
                                Khu Vực Trọng Tâm
                            </label>
                            <select
                                value={selectedRegion}
                                onChange={(e) => {
                                    setSelectedRegion(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-700 focus:outline-none focus:border-[#006971] focus:ring-2 focus:ring-[#006971]/15 cursor-pointer"
                            >
                                {REGIONS.map((r) => (
                                    <option key={r.value} value={r.value}>
                                        {r.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-2">
                                Quận / Huyện Cụ Thể
                            </label>
                            <select
                                value={selectedDistrict}
                                onChange={(e) => {
                                    setSelectedDistrict(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#006971]/30 cursor-pointer"
                            >
                                <option value="ALL">Tất cả quận/huyện</option>
                                {availableDistricts.map((d) => (
                                    <option key={d} value={d}>
                                        {d}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* 4. Mức giá dự kiến / người */}
                    <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                            <label className="text-sm font-semibold text-slate-700 shrink-0">
                                Mức Giá / Người
                            </label>
                            <span className="text-xs font-extrabold text-[#006971] tabular-nums whitespace-nowrap text-right min-w-[115px]">
                                {draftMaxPrice >= MAX_PRICE_CEILING
                                    ? 'Không giới hạn'
                                    : `<= ${draftMaxPrice.toLocaleString('vi-VN')} đ`}
                            </span>
                        </div>
                        <input
                            type="range"
                            min="30000"
                            max={MAX_PRICE_CEILING}
                            step="10000"
                            value={draftMaxPrice}
                            onChange={(e) => setDraftMaxPrice(Number(e.target.value))}
                            className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-[#006971]"
                        />
                        <div className="flex justify-between text-2xs text-gray-400 font-semibold mt-1">
                            <span>30k</span>
                            <span>150k</span>
                            <span>500k</span>
                            <span>1 triệu+</span>
                        </div>
                    </div>

                    {/* 5. Khung giờ phục vụ */}
                    <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-2">
                            Khung Giờ Phục Vụ
                        </label>
                        <div className="grid grid-cols-2 gap-1.5">
                            {TIME_SLOTS.map((slot) => {
                                const active = selectedTimeSlot === slot.value;
                                return (
                                    <button
                                        key={slot.value}
                                        type="button"
                                        onClick={() => {
                                            setSelectedTimeSlot(slot.value);
                                            setCurrentPage(1);
                                        }}
                                        className={`px-2.5 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                                            active
                                                ? 'bg-teal-50 border-[#006971] text-[#006971]'
                                                : 'bg-white border-slate-200 text-slate-600 hover:border-[#006971]/40'
                                        }`}
                                    >
                                        {slot.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </aside>

                {/* ================= CỘT PHẢI: DANH SÁCH QUÁN ĂN / CÀ PHÊ ================= */}
                <main className="flex-1 min-w-0 w-full min-h-[760px] space-y-5">
                    {/* Thanh sắp xếp */}
                    <div className="bg-white rounded-2xl border border-gray-200/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                        <div className="text-xs font-semibold text-gray-600">
                            Hiển thị <strong className="text-gray-900">{filteredDinings.length}</strong> địa điểm ẩm thực
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-xs text-gray-500 font-medium">Sắp xếp theo:</span>
                            <select
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value)}
                                className="px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:outline-none cursor-pointer"
                            >
                                <option value="rating">Đánh giá cao nhất</option>
                                <option value="price_asc">Giá thấp đến cao</option>
                                <option value="price_desc">Giá cao đến thấp</option>
                            </select>
                        </div>
                    </div>

                    {loading ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                            {[1, 2, 3, 4, 5, 6].map((n) => (
                                <div key={n} className="bg-white rounded-3xl border border-gray-100 p-4 space-y-3 animate-pulse">
                                    <div className="h-44 bg-gray-200 rounded-2xl" />
                                    <div className="h-4 bg-gray-200 rounded w-3/4" />
                                    <div className="h-3 bg-gray-100 rounded w-1/2" />
                                    <div className="h-8 bg-gray-100 rounded-xl" />
                                </div>
                            ))}
                        </div>
                    ) : error ? (
                        <div className="bg-red-50 border border-red-200 rounded-2xl p-6 text-center text-red-700 space-y-3">
                            <p className="font-bold text-sm">{error}</p>
                            <button
                                onClick={fetchInitialData}
                                className="px-4 py-2 bg-[#006971] text-white rounded-xl text-xs font-bold cursor-pointer"
                            >
                                Thử lại
                            </button>
                        </div>
                    ) : filteredDinings.length === 0 ? (
                        <div className="bg-white rounded-3xl border border-gray-200/80 p-12 text-center space-y-3">
                            <Utensils size={40} className="mx-auto text-gray-300" />
                            <h3 className="text-base font-bold text-gray-800">Không tìm thấy quán ăn / cà phê phù hợp</h3>
                            <p className="text-xs text-gray-500">
                                Hãy thử đổi từ khóa món ăn, khu vực hoặc nới rộng khoảng giá.
                            </p>
                            <button
                                onClick={handleResetFilters}
                                className="px-4 py-2 bg-[#006971] text-white rounded-xl text-xs font-bold cursor-pointer"
                            >
                                Xóa bộ lọc
                            </button>
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                                {paginatedDinings.map((item) => {
                                    const cover = getCoverImage(item);
                                    const dishesList = item.dishes
                                        ? item.dishes.split(',').map((s) => s.trim()).filter(Boolean)
                                        : [];

                                    return (
                                        <div
                                            key={item.id}
                                            onClick={() => {
                                                setActiveDining(item);
                                                setActiveImgIdx(0);
                                            }}
                                            className="group bg-white rounded-3xl border border-gray-200/80 overflow-hidden shadow-xs hover:shadow-lg transition-all duration-200 flex flex-col justify-between cursor-pointer"
                                        >
                                            <div>
                                                <div className="relative h-48 overflow-hidden bg-gray-100">
                                                    <Image
                                                        src={cover}
                                                        alt={item.name}
                                                        fill
                                                        unoptimized
                                                        sizes="(max-width: 768px) 100vw, 33vw"
                                                        className="object-cover group-hover:scale-105 transition-transform duration-300"
                                                    />
                                                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-2xs font-extrabold bg-black/65 text-white backdrop-blur-xs flex items-center gap-1">
                                                        {item.type === 'ca_phe' ? <Coffee size={11} /> : <Utensils size={11} />}
                                                        {getTypeLabel(item.type)}
                                                    </span>
                                                    <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full text-xs font-extrabold bg-white/95 text-amber-600 shadow-xs flex items-center gap-1">
                                                        <Star size={12} className="fill-amber-400 text-amber-400" />
                                                        {Number(item.avgRating || 4.4).toFixed(1)}
                                                    </span>
                                                </div>

                                                <div className="p-4 space-y-2.5">
                                                    <h3 className="font-extrabold text-gray-900 text-sm line-clamp-1 group-hover:text-[#006971] transition-colors">
                                                        {item.name}
                                                    </h3>

                                                    <div className="flex items-center justify-between gap-2 text-xs text-gray-500">
                                                        <span className="flex items-center gap-1 truncate">
                                                            <MapPin size={13} className="text-[#006971] shrink-0" />
                                                            <span className="truncate">{item.address || item.district}</span>
                                                        </span>
                                                        <span className="flex items-center gap-1 font-semibold text-gray-600 shrink-0">
                                                            <Clock size={12} className="text-amber-600" />
                                                            {item.openTime}–{item.closeTime}
                                                        </span>
                                                    </div>

                                                    {item.description && (
                                                        <p className="text-xs text-gray-500 line-clamp-2 leading-relaxed">
                                                            {item.description}
                                                        </p>
                                                    )}

                                                    {dishesList.length > 0 && (
                                                        <div className="flex flex-wrap gap-1 pt-1">
                                                            {dishesList.slice(0, 3).map((dish, idx) => (
                                                                <span
                                                                    key={idx}
                                                                    className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200/60 text-[10px] font-semibold truncate max-w-[180px]"
                                                                >
                                                                    🍽️ {dish}
                                                                </span>
                                                            ))}
                                                            {dishesList.length > 3 && (
                                                                <span className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 text-[10px] font-semibold">
                                                                    +{dishesList.length - 3}
                                                                </span>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="px-4 py-3 bg-gray-50/70 border-t border-gray-100 flex items-center justify-between">
                                                <div>
                                                    <div className="text-sm font-black text-[#006971]">
                                                        {formatPriceRange(item)}
                                                    </div>
                                                    <div className="text-[10px] text-gray-400">
                                                        Mức giá trung bình / người
                                                    </div>
                                                </div>
                                                <span className="text-xs font-bold text-[#006971] group-hover:translate-x-0.5 transition-transform">
                                                    Xem chi tiết →
                                                </span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Phân trang */}
                            {totalPages > 1 && (
                                <div className="flex items-center justify-center gap-2 pt-4">
                                    <button
                                        type="button"
                                        disabled={currentPage === 1}
                                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                        className="p-2 rounded-xl border border-gray-200 bg-white disabled:opacity-40 cursor-pointer"
                                    >
                                        <ChevronLeft size={16} />
                                    </button>
                                    <span className="text-xs font-bold text-gray-700 px-3">
                                        Trang {currentPage} / {totalPages}
                                    </span>
                                    <button
                                        type="button"
                                        disabled={currentPage === totalPages}
                                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                        className="p-2 rounded-xl border border-gray-200 bg-white disabled:opacity-40 cursor-pointer"
                                    >
                                        <ChevronRight size={16} />
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </main>
            </div>

            {/* Modal chi tiết địa điểm ẩm thực */}
            {activeDining && (
                <div
                    onClick={() => setActiveDining(null)}
                    className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-gray-100"
                    >
                        <div className="relative h-64 sm:h-72 bg-gray-100">
                            <Image
                                src={
                                    activeDining.images && activeDining.images[activeImgIdx]
                                        ? activeDining.images[activeImgIdx].imageUrl
                                        : getCoverImage(activeDining)
                                }
                                alt={activeDining.name}
                                fill
                                unoptimized
                                sizes="(max-width: 640px) 100vw, 672px"
                                className="object-cover"
                            />
                            <button
                                onClick={() => setActiveDining(null)}
                                className="absolute top-4 right-4 p-2 rounded-full bg-black/60 text-white hover:bg-black cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                            <span className="absolute bottom-4 left-4 px-3 py-1 rounded-full bg-black/70 text-white text-xs font-bold flex items-center gap-1.5">
                                {activeDining.type === 'ca_phe' ? <Coffee size={13} /> : <Utensils size={13} />}
                                {getTypeLabel(activeDining.type)}
                            </span>
                        </div>

                        {activeDining.images && activeDining.images.length > 1 && (
                            <div className="flex gap-2 px-6 pt-3 overflow-x-auto">
                                {activeDining.images.map((img, idx) => (
                                    <Image
                                        key={img.id || idx}
                                        src={img.imageUrl}
                                        alt=""
                                        width={64}
                                        height={64}
                                        unoptimized
                                        onClick={() => setActiveImgIdx(idx)}
                                        className={`w-16 h-16 rounded-xl object-cover cursor-pointer border-2 ${
                                            activeImgIdx === idx ? 'border-[#006971]' : 'border-transparent opacity-70'
                                        }`}
                                    />
                                ))}
                            </div>
                        )}

                        <div className="p-6 space-y-4">
                            <div className="flex items-start justify-between gap-4">
                                <div>
                                    <h2 className="text-xl font-black text-gray-900">{activeDining.name}</h2>
                                    <p className="text-xs text-gray-500 flex items-center gap-1 mt-1">
                                        <MapPin size={14} className="text-[#006971] shrink-0" />
                                        {activeDining.address || `${activeDining.district} • ${activeDining.region || ''}`}
                                    </p>
                                </div>
                                <div className="text-right shrink-0">
                                    <div className="text-lg font-black text-[#006971]">
                                        {formatPriceRange(activeDining)}
                                    </div>
                                    <div className="text-xs text-gray-500">
                                        Khoảng giá / người
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-3 p-3.5 bg-gray-50 rounded-2xl text-xs">
                                <div>
                                    <span className="text-gray-400 block">Giờ mở cửa</span>
                                    <strong className="text-gray-800">
                                        {activeDining.openTime} – {activeDining.closeTime}
                                    </strong>
                                </div>
                                <div>
                                    <span className="text-gray-400 block">Khu vực</span>
                                    <strong className="text-gray-800">{activeDining.district}</strong>
                                </div>
                                <div>
                                    <span className="text-gray-400 block">Đánh giá</span>
                                    <strong className="text-amber-600 flex items-center gap-1">
                                        <Star size={13} className="fill-amber-400 text-amber-400" />
                                        {Number(activeDining.avgRating || 4.4).toFixed(1)} / 5.0
                                    </strong>
                                </div>
                            </div>

                            {activeDining.dishes && (
                                <div>
                                    <h4 className="text-xs font-extrabold uppercase text-gray-400 mb-2 flex items-center gap-1">
                                        <Soup size={14} className="text-amber-600" /> Món Nổi Bật Nên Thử
                                    </h4>
                                    <div className="flex flex-wrap gap-2">
                                        {activeDining.dishes
                                            .split(',')
                                            .map((s) => s.trim())
                                            .filter(Boolean)
                                            .map((dish, i) => (
                                                <span
                                                    key={i}
                                                    className="px-3 py-1 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-900 text-xs font-bold"
                                                >
                                                    🍽️ {dish}
                                                </span>
                                            ))}
                                    </div>
                                </div>
                            )}

                            {activeDining.description && (
                                <div>
                                    <h4 className="text-xs font-extrabold uppercase text-gray-400 mb-1">Giới thiệu không gian & hương vị</h4>
                                    <p className="text-sm text-gray-700 leading-relaxed">{activeDining.description}</p>
                                </div>
                            )}

                            <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-end gap-3">
                                <a
                                    href={
                                        activeDining.addressUrl ||
                                        `https://www.google.com/maps?q=${activeDining.latitude},${activeDining.longitude}`
                                    }
                                    target="_blank"
                                    rel="noreferrer"
                                    className="px-4 py-2.5 rounded-xl bg-[#006971] text-white text-xs font-bold flex items-center gap-1.5 hover:bg-[#005258]"
                                >
                                    <MapPin size={14} /> Xem chỉ đường trên Google Maps
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
