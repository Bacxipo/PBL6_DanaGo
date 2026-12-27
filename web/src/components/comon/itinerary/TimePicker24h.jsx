'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Clock, ChevronDown } from 'lucide-react';

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];

export default function TimePicker24h({ value = '08:00', onChange, className = '', compact = false }) {
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef(null);
    const hourListRef = useRef(null);
    const minuteListRef = useRef(null);

    const [currentHour, currentMinute] = (value && value.includes(':') ? value : '08:00').split(':');

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Cuộn tới giờ/phút đang chọn khi mở
    useEffect(() => {
        if (!isOpen) return;
        const scrollActive = (listEl) => {
            const active = listEl?.querySelector('[data-active="true"]');
            active?.scrollIntoView({ block: 'center', behavior: 'instant' });
        };
        scrollActive(hourListRef.current);
        scrollActive(minuteListRef.current);
    }, [isOpen]);

    const handleSelectHour = (h) => {
        if (onChange) onChange(`${h}:${currentMinute || '00'}`);
    };

    const handleSelectMinute = (m) => {
        if (onChange) onChange(`${currentHour || '08'}:${m}`);
    };

    return (
        <div className={`relative inline-block ${className}`} ref={containerRef}>
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className={`inline-flex items-center justify-between gap-1.5 bg-white border border-slate-200 hover:border-[#006971] rounded-xl text-slate-800 font-bold transition-all shadow-2xs cursor-pointer ${
                    compact ? 'px-2 py-1 text-xs min-w-[78px]' : 'px-3 py-2 text-sm min-w-[96px]'
                }`}
            >
                <span className="inline-flex items-center gap-1">
                    <Clock className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-[#006971] shrink-0`} />
                    <span>{currentHour}:{currentMinute}</span>
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>

            {/* Bảng chọn giờ dọc: 1 cột Giờ + 1 cột Phút cuộn dọc */}
            {isOpen && (
                <div className="absolute top-full left-0 mt-1.5 z-50 bg-white rounded-2xl shadow-xl border border-slate-200/90 p-2.5 w-44">
                    <div className="grid grid-cols-2 gap-1.5 text-center pb-1.5 mb-1.5 border-b border-slate-100">
                        <span className="text-[10px] font-bold text-slate-400 uppercase">Giờ</span>
                        <span className="text-[10px] font-bold text-slate-400 uppercase">Phút</span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                        <div
                            ref={hourListRef}
                            className="flex flex-col gap-1 max-h-48 overflow-y-auto pr-1 scrollbar-thin"
                        >
                            {HOURS.map((h) => {
                                const isSelected = h === currentHour;
                                return (
                                    <button
                                        key={h}
                                        type="button"
                                        data-active={isSelected}
                                        onClick={() => handleSelectHour(h)}
                                        className={`w-full py-1.5 rounded-lg text-xs font-bold transition cursor-pointer shrink-0 ${
                                            isSelected
                                                ? 'bg-[#006971] text-white shadow-xs'
                                                : 'text-slate-700 hover:bg-slate-100'
                                        }`}
                                    >
                                        {h}
                                    </button>
                                );
                            })}
                        </div>

                        <div
                            ref={minuteListRef}
                            className="flex flex-col gap-1 max-h-48 overflow-y-auto pr-1 scrollbar-thin"
                        >
                            {MINUTES.map((m) => {
                                const isSelected = m === currentMinute;
                                return (
                                    <button
                                        key={m}
                                        type="button"
                                        data-active={isSelected}
                                        onClick={() => handleSelectMinute(m)}
                                        className={`w-full py-1.5 rounded-lg text-xs font-bold transition cursor-pointer shrink-0 ${
                                            isSelected
                                                ? 'bg-[#006971] text-white shadow-xs'
                                                : 'text-slate-700 hover:bg-slate-100'
                                        }`}
                                    >
                                        {m}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => setIsOpen(false)}
                        className="mt-2 w-full py-1.5 bg-[#006971] hover:bg-[#00555c] text-white text-xs font-bold rounded-xl cursor-pointer transition"
                    >
                        Xong
                    </button>
                </div>
            )}
        </div>
    );
}
