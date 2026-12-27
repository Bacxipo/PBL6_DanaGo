'use client';

import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Maximize2, Minimize2 } from 'lucide-react';

// Màu sắc cho các ngày
const DAY_COLORS = ['#006971', '#d97706', '#7c3aed', '#db2777', '#2563eb', '#059669', '#dc2626'];

const DEFAULT_BOUNDS = [[15.25, 107.60], [16.22, 108.55]];

const REGION_BOUNDS = {
    'Đà Nẵng nội thành': [[15.95, 108.08], [16.16, 108.35]],
    'Hội An - Điện Bàn': [[15.80, 108.22], [15.96, 108.42]],
    'Hòa Vang - Bà Nà': [[15.90, 107.88], [16.16, 108.20]],
    'Cù Lao Chàm': [[15.88, 108.45], [16.00, 108.58]],
    'Duy Xuyên - Mỹ Sơn': [[15.72, 108.05], [15.88, 108.35]],
    'Nam Quảng Nam': [[15.40, 108.28], [15.76, 108.65]],
};

export default function AiPlanMap({
    plan = null,
    selectedPlaces = [],
    selectedLodgings = [],
    selectedRegions = [],
    activeDay: controlledActiveDay = null,
    onActiveDayChange = null,
}) {
    const [internalActiveDay, setInternalActiveDay] = useState(null);
    const [isExpanded, setIsExpanded] = useState(false);
    const activeDay = controlledActiveDay !== undefined && controlledActiveDay !== null ? controlledActiveDay : internalActiveDay;

    const handleSelectDay = (day) => {
        setInternalActiveDay(day);
        if (onActiveDayChange) {
            onActiveDayChange(day);
        }
    };
    const mapContainerRef = useRef(null);
    const mapInstanceRef = useRef(null);
    const markersLayerRef = useRef(null);
    const routesLayerRef = useRef(null);

    // Khởi tạo bản đồ Leaflet
    useEffect(() => {
        if (!mapContainerRef.current) return;

        if (!mapInstanceRef.current) {
            // Giới hạn bản đồ trong khu vực Đà Nẵng - Quảng Nam
            const danangQuangNamBounds = L.latLngBounds(DEFAULT_BOUNDS);
            const map = L.map(mapContainerRef.current, {
                center: [16.02, 108.22],
                zoom: 11,
                minZoom: 10,
                maxZoom: 18,
                maxBounds: danangQuangNamBounds,
                maxBoundsViscosity: 1.0,
                zoomControl: true,
            });
            setTimeout(() => map.invalidateSize(), 100);

            // Sử dụng OpenStreetMap tile miễn phí, không yêu cầu API key
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
                maxZoom: 19,
            }).addTo(map);

            const markersLayer = L.layerGroup().addTo(map);
            const routesLayer = L.layerGroup().addTo(map);

            mapInstanceRef.current = map;
            markersLayerRef.current = markersLayer;
            routesLayerRef.current = routesLayer;
        }

        return () => {
            if (mapInstanceRef.current) {
                mapInstanceRef.current.remove();
                mapInstanceRef.current = null;
            }
        };
    }, []);

    // Cập nhật Markers và Routes khi plan, selectedPlaces hoặc selectedLodgings thay đổi
    useEffect(() => {
        const map = mapInstanceRef.current;
        const markersLayer = markersLayerRef.current;
        const routesLayer = routesLayerRef.current;
        if (!map || !markersLayer || !routesLayer) return;

        markersLayer.clearLayers();
        routesLayer.clearLayers();

        const allLatLngs = [];

        // HÀM TẠO ICON MARKER TÙY BIẾN
        const createMarkerIcon = (label, bgHex, iconChar = '') => {
            return L.divIcon({
                className: 'custom-ai-map-marker',
                html: `
                    <div style="background-color: ${bgHex};" class="w-8 h-8 rounded-full border-2 border-white shadow-lg flex items-center justify-center text-white text-xs font-bold transition-transform hover:scale-110 cursor-pointer">
                        ${iconChar || label}
                    </div>
                `,
                iconSize: [32, 32],
                iconAnchor: [16, 16],
                popupAnchor: [0, -16],
            });
        };

        // 1. NẾU ĐÃ CÓ KẾT QUẢ LỊCH TRÌNH TỪ AI (PLAN)
        if (plan && plan.days && plan.days.length > 0) {
            const daysToRender = activeDay
                ? plan.days.filter((d) => d.day === activeDay)
                : plan.days;

            daysToRender.forEach((d) => {
                const dayColor = DAY_COLORS[(d.day - 1) % DAY_COLORS.length];
                const dayPoints = [];

                // Vẽ các điểm dừng trong ngày
                (d.items || []).forEach((item, idx) => {
                    if (typeof item.latitude === 'number' && typeof item.longitude === 'number') {
                        const latLng = [item.latitude, item.longitude];
                        allLatLngs.push(latLng);
                        dayPoints.push(latLng);

                        const isLodgingItem =
                            ['checkin', 'checkout', 'return', 'lodging'].includes(item.type) ||
                            Boolean(item.label && item.label.toLowerCase().includes('khách sạn'));
                        const isDiningItem =
                            !isLodgingItem &&
                            ['breakfast', 'lunch', 'dinner', 'meal', 'food', 'dining', 'cafe'].includes(item.type);

                        let markerColor = '#006971';
                        if (isDiningItem) {
                            markerColor = '#f59e0b';
                        } else if (isLodgingItem) {
                            markerColor = '#7c3aed';
                        }

                        const marker = L.marker(latLng, {
                            icon: createMarkerIcon(idx + 1, markerColor, `${idx + 1}`),
                        });

                            const popupHtml = `
                            <div class="p-1 font-sans text-xs space-y-1 min-w-[180px]">
                                <div class="flex items-center justify-between gap-2 border-b pb-1">
                                    <span style="color: ${dayColor};" class="font-bold uppercase tracking-wider">Ngày ${d.day} • ${item.start || ''}</span>
                                    <span class="px-1.5 py-0.5 rounded text-2xs bg-gray-100 text-gray-700 font-semibold">${item.label || item.type}</span>
                                </div>
                                <div class="font-bold text-gray-900 text-sm leading-tight">${item.name}</div>
                                ${item.district ? `<div class="text-gray-500 text-2xs">📍 ${item.district}, ${item.region || ''}</div>` : ''}
                                ${item.price_excluded ? `<div class="text-orange-600 font-semibold text-2xs">🍽️ ${item.price_text || 'Tùy theo món ăn'}</div>` : item.price_est > 0 ? `<div class="text-amber-600 font-semibold text-2xs">💰 ~${item.price_est.toLocaleString('vi-VN')} đ</div>` : ''}
                            </div>
                        `;

                            marker.bindPopup(popupHtml);
                            markersLayer.addLayer(marker);
                        }
                    });

                // Vẽ polyline nối các chặng trong ngày
                if (dayPoints.length > 1) {
                    const polyline = L.polyline(dayPoints, {
                        color: dayColor,
                        weight: 4,
                        opacity: 0.75,
                        dashArray: '6, 8',
                    });
                    routesLayer.addLayer(polyline);
                }
            });
        } else {
            // 2. KHI CHƯA CÓ LỊCH TRÌNH AI: HIỂN THỊ CÁC ĐỊA ĐIỂM VÀ NƠI NGHỈ NGƯỜI DÙNG ĐÃ CHỌN
            selectedPlaces.forEach((p, idx) => {
                if (typeof p.latitude === 'number' && typeof p.longitude === 'number') {
                    const latLng = [p.latitude, p.longitude];
                    allLatLngs.push(latLng);

                    const marker = L.marker(latLng, {
                        icon: createMarkerIcon(idx + 1, '#006971', '📍'),
                    });

                    marker.bindPopup(`
                        <div class="p-1 font-sans text-xs space-y-1 min-w-[160px]">
                            <div class="text-[#006971] font-bold">Điểm tham quan đã chọn</div>
                            <div class="font-bold text-gray-900 text-sm">${p.name}</div>
                            <div class="text-gray-500 text-2xs">📍 ${p.district || ''}</div>
                        </div>
                    `);
                    markersLayer.addLayer(marker);
                }
            });

            selectedLodgings.forEach((lo) => {
                if (typeof lo.latitude === 'number' && typeof lo.longitude === 'number') {
                    const latLng = [lo.latitude, lo.longitude];
                    allLatLngs.push(latLng);

                    const marker = L.marker(latLng, {
                        icon: createMarkerIcon('', '#7c3aed', '🏨'),
                    });

                    marker.bindPopup(`
                        <div class="p-1 font-sans text-xs space-y-1 min-w-[160px]">
                            <div class="text-purple-600 font-bold">Nơi nghỉ đã chọn</div>
                            <div class="font-bold text-gray-900 text-sm">${lo.name}</div>
                            <div class="text-amber-600 font-semibold text-2xs">💰 ${Number(lo.price_per_night || 0).toLocaleString('vi-VN')} đ/đêm</div>
                        </div>
                    `);
                    markersLayer.addLayer(marker);
                }
            });
        }

        // Giới hạn bản đồ theo khu vực các điểm hoặc khu vực đã chọn
        if (allLatLngs.length > 0) {
            const bounds = L.latLngBounds(allLatLngs);
            const paddedBounds = bounds.pad(0.35);
            // Đảm bảo vùng tối thiểu đủ để thao tác kéo nhẹ quanh điểm
            const minSpan = 0.04;
            const sw = paddedBounds.getSouthWest();
            const ne = paddedBounds.getNorthEast();
            const clampedBounds = L.latLngBounds(
                [Math.min(sw.lat, bounds.getCenter().lat - minSpan), Math.min(sw.lng, bounds.getCenter().lng - minSpan)],
                [Math.max(ne.lat, bounds.getCenter().lat + minSpan), Math.max(ne.lng, bounds.getCenter().lng + minSpan)]
            );
            map.setMaxBounds(clampedBounds);
            map.fitBounds(bounds, { padding: [45, 45], maxZoom: 14 });
        } else {
            const regionBoxes = (selectedRegions || [])
                .map((r) => REGION_BOUNDS[r])
                .filter(Boolean);
            const targetBounds = regionBoxes.length > 0
                ? regionBoxes.reduce((acc, b) => acc.extend(b), L.latLngBounds(regionBoxes[0]))
                : L.latLngBounds(DEFAULT_BOUNDS);
            map.setMaxBounds(targetBounds);
            map.fitBounds(targetBounds, { padding: [20, 20], maxZoom: 12 });
        }
    }, [plan, selectedPlaces, selectedLodgings, selectedRegions, activeDay]);

    useEffect(() => {
        const timer = setTimeout(() => {
            mapInstanceRef.current?.invalidateSize();
        }, 60);
        return () => clearTimeout(timer);
    }, [isExpanded]);

    return (
        <>
        {isExpanded && (
            <div
                className="fixed inset-0 z-[990] bg-black/60 backdrop-blur-xs"
                onClick={() => setIsExpanded(false)}
            />
        )}
        <div
            className={
                isExpanded
                    ? 'fixed inset-3 sm:inset-6 z-[999] rounded-2xl overflow-hidden shadow-2xl border border-gray-200 bg-white'
                    : 'relative w-full h-full min-h-[500px] lg:min-h-full rounded-2xl overflow-hidden shadow-inner border border-gray-200'
            }
        >
            {/* Vùng chứa bản đồ */}
            <div ref={mapContainerRef} className="w-full h-full min-h-[500px]" style={{ zIndex: 1 }} />

            {/* Nút phóng to / thu nhỏ bản đồ */}
            <button
                type="button"
                onClick={() => setIsExpanded((v) => !v)}
                aria-label={isExpanded ? 'Thu nhỏ bản đồ' : 'Phóng to bản đồ'}
                title={isExpanded ? 'Thu nhỏ bản đồ' : 'Phóng to bản đồ'}
                className="absolute top-3 right-3 bg-white/95 hover:bg-white text-slate-700 hover:text-[#006971] px-2.5 py-2 rounded-xl shadow-md border border-gray-200/90 flex items-center gap-1.5 text-xs font-bold transition-colors cursor-pointer"
                style={{ zIndex: 400 }}
            >
                {isExpanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                <span className="hidden sm:inline">{isExpanded ? 'Thu nhỏ' : 'Phóng to'}</span>
            </button>

            {/* Thanh chọn xem theo từng ngày trên bản đồ (hiện khi có lịch trình plan) */}
            {plan && plan.days && plan.days.length > 0 && (
                <div
                    className="absolute top-3 left-1/2 -translate-x-1/2 bg-white/90 backdrop-blur-md px-2 py-1.5 rounded-2xl shadow-lg border border-gray-200/80 flex items-center gap-1 pointer-events-auto"
                    style={{ zIndex: 400 }}
                >
                    <button
                        type="button"
                        onClick={() => handleSelectDay(null)}
                        className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${activeDay === null
                            ? 'bg-[#006971] text-white shadow-2xs'
                            : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                            }`}
                    >
                        Tất cả ngày ({plan.days.length})
                    </button>
                    {plan.days.map((d) => {
                        const isDayActive = activeDay === d.day;
                        const dayColor = DAY_COLORS[(d.day - 1) % DAY_COLORS.length];
                        return (
                            <button
                                key={d.day}
                                type="button"
                                onClick={() => handleSelectDay(d.day)}
                                className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${isDayActive
                                    ? 'bg-white text-gray-900 shadow-2xs ring-2'
                                    : 'text-gray-600 hover:bg-gray-100'
                                    }`}
                                style={isDayActive ? { ringColor: dayColor, color: dayColor } : {}}
                            >
                                <span
                                    className="w-2 h-2 rounded-full inline-block"
                                    style={{ backgroundColor: dayColor }}
                                />
                                <span>Ngày {d.day}</span>
                            </button>
                        );
                    })}
                </div>
            )}

            {/* Chú giải góc dưới bản đồ (Map Legend) */}
            <div className="absolute bottom-3 right-3 bg-white/95 backdrop-blur-md px-3 py-2 rounded-xl shadow-md border border-gray-200 text-2xs font-sans text-gray-700 space-y-1 pointer-events-auto" style={{ zIndex: 400 }}>
                <div className="font-bold text-gray-900 border-b pb-0.5 mb-1">Chú thích bản đồ</div>
                <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#006971]"></span>
                    <span>Điểm tham quan / Trải nghiệm</span>
                </div>
                <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
                    <span>Ẩm thực (Sáng/Trưa/Tối)</span>
                </div>
                <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-purple-600"></span>
                    <span>Nơi nghỉ / Khách sạn / Villa</span>
                </div>
            </div>
        </div>
        </>
    );
}

