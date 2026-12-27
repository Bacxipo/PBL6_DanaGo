'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import {
    Bot,
    Send,
    X,
    Sparkles,
    Plus,
    History,
    Trash2,
    MapPin,
    Utensils,
    Hotel,
    Star,
    Clock,
    Save,
    CheckCircle2,
    Loader2,
    Maximize2,
    Minimize2,
    Wrench,
} from 'lucide-react';
import {
    sendAiChatMessage,
    getAiChatSessions,
    getAiChatSessionDetail,
    deleteAiChatSession,
} from '@/lib/chat-api';
import {
    saveItineraryFull,
    getCurrentUserId,
    getItinerariesStorageKey,
} from '@/lib/itinerary-api';

const QUICK_PROMPTS = [
    '🍜 Quán mì Quảng ngon ở Hải Châu dưới 60k',
    '🏨 Khách sạn gần biển Mỹ Khê cho 2 người',
    '🏖️ Bãi biển đẹp miễn phí vé ở Đà Nẵng',
    '🗓️ Lập lịch trình đi Đà Nẵng - Hội An 3 ngày ngân sách 3 triệu',
];

const TOOL_LABELS = {
    search_places: 'Tìm điểm tham quan',
    search_dining: 'Tìm quán ăn & cà phê',
    search_lodging: 'Tìm nơi lưu trú',
    plan_trip: 'Lập lịch trình tối ưu',
    get_user_profile: 'Đọc sở thích cá nhân',
};

function renderFormattedText(text) {
    if (!text) return null;
    const lines = String(text).split('\n');
    return lines.map((line, idx) => {
        const trimmed = line.trim();
        if (trimmed === '') return <div key={idx} className="h-1.5" />;

        const isBullet = trimmed.startsWith('- ') || trimmed.startsWith('• ');
        const displayLine = isBullet ? trimmed.slice(2) : line;
        const parts = displayLine.split(/(\*\*.*?\*\*|\*[^*]+\*)/g);

        const content = parts.map((part, i) => {
            if (part.startsWith('**') && part.endsWith('**')) {
                return (
                    <strong key={i} className="font-bold text-slate-900">
                        {part.slice(2, -2)}
                    </strong>
                );
            }
            if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
                return (
                    <em key={i} className="italic text-[#006971] font-medium">
                        {part.slice(1, -1)}
                    </em>
                );
            }
            return <span key={i}>{part}</span>;
        });

        if (isBullet) {
            return (
                <div key={idx} className="flex items-start gap-2 pl-1 py-0.5 leading-relaxed">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#006971] shrink-0" />
                    <div className="flex-1">{content}</div>
                </div>
            );
        }

        return (
            <div key={idx} className="leading-relaxed">
                {content}
            </div>
        );
    });
}

export default function AiChatWidget() {
    const router = useRouter();
    const pathname = usePathname();
    const [isLoggedIn, setIsLoggedIn] = useState(false);
    const [open, setOpen] = useState(false);
    const [hidden, setHidden] = useState(false);
    const [expanded, setExpanded] = useState(false);
    const [showHistory, setShowHistory] = useState(false);

    const [sessions, setSessions] = useState([]);
    const [activeSessionId, setActiveSessionId] = useState(null);
    const [messages, setMessages] = useState([
        {
            id: 'welcome',
            sender: 'assistant',
            message:
                'Xin chào! Mình là **Trợ lý Du lịch DanaGO** — chuyên tư vấn khám phá **Đà Nẵng & Quảng Nam**.\nBạn muốn tìm điểm tham quan, quán ăn đặc sản, khách sạn hay lập lịch trình trọn gói theo ngân sách?',
            cards: [],
            plan: null,
            toolTraces: [],
        },
    ]);
    const [input, setInput] = useState('');
    const [sending, setSending] = useState(false);
    const [savingPlanMsgId, setSavingPlanMsgId] = useState(null);
    const [savedPlanMsgIds, setSavedPlanMsgIds] = useState({});

    const bottomRef = useRef(null);

    // Chỉ cho phép người dùng đã đăng nhập sử dụng Trợ lý AI
    useEffect(() => {
        const syncAuth = () => {
            const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
            const authed = Boolean(token);
            setIsLoggedIn(authed);
            if (!authed) {
                setOpen(false);
                setShowHistory(false);
                setActiveSessionId(null);
                setSessions([]);
            }
        };
        syncAuth();
        window.addEventListener('auth-changed', syncAuth);
        window.addEventListener('storage', syncAuth);
        return () => {
            window.removeEventListener('auth-changed', syncAuth);
            window.removeEventListener('storage', syncAuth);
        };
    }, [pathname]);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            setHidden(localStorage.getItem('danago_ai_chat_hidden') === '1');
        }
    }, []);

    const toggleHidden = (nextHidden) => {
        setHidden(nextHidden);
        if (nextHidden) setOpen(false);
        if (typeof window !== 'undefined') {
            if (nextHidden) localStorage.setItem('danago_ai_chat_hidden', '1');
            else localStorage.removeItem('danago_ai_chat_hidden');
        }
    };

    useEffect(() => {
        if (open) {
            bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
    }, [messages, open, sending]);

    const loadSessions = async () => {
        try {
            const list = await getAiChatSessions();
            setSessions(Array.isArray(list) ? list : []);
        } catch {
            setSessions([]);
        }
    };

    useEffect(() => {
        if (open) {
            loadSessions();
        }
    }, [open]);

    const handleNewChat = () => {
        setActiveSessionId(null);
        setShowHistory(false);
        setMessages([
            {
                id: 'welcome',
                sender: 'assistant',
                message:
                    'Mình sẵn sàng cho cuộc trò chuyện mới! Bạn muốn đi chơi, ăn gì hay lên kế hoạch mấy ngày tại Đà Nẵng - Quảng Nam?',
                cards: [],
                plan: null,
                toolTraces: [],
            },
        ]);
    };

    const handleSelectSession = async (sessionId) => {
        try {
            const detail = await getAiChatSessionDetail(sessionId);
            setActiveSessionId(detail.id);
            const mapped = (detail.messages || []).map((m) => ({
                id: m.id,
                sender: m.sender,
                message: m.message,
                cards: [],
                plan: null,
                toolTraces: [],
            }));
            setMessages(mapped.length > 0 ? mapped : []);
            setShowHistory(false);
        } catch {
            // ignore
        }
    };

    const handleDeleteSession = async (sessionId, e) => {
        e.stopPropagation();
        try {
            await deleteAiChatSession(sessionId);
            setSessions((prev) => prev.filter((s) => s.id !== sessionId));
            if (activeSessionId === sessionId) {
                handleNewChat();
            }
        } catch {
            // ignore
        }
    };

    const handleSend = async (customText) => {
        const text = (customText ?? input).trim();
        if (!text || sending || !isLoggedIn) return;

        const userMsg = {
            id: `u-${Date.now()}`,
            sender: 'user',
            message: text,
        };

        setMessages((prev) => [...prev, userMsg]);
        if (!customText) setInput('');
        setSending(true);

        try {
            const res = await sendAiChatMessage({
                message: text,
                sessionId: activeSessionId,
            });

            if (res.sessionId && res.sessionId !== activeSessionId) {
                setActiveSessionId(res.sessionId);
                loadSessions();
            }

            const botMsg = {
                id: res.reply?.id || `a-${Date.now()}`,
                sender: 'assistant',
                message: res.reply?.message || 'Dạ, mời bạn xem gợi ý bên dưới nhé!',
                cards: Array.isArray(res.cards) ? res.cards : [],
                plan: res.plan || null,
                toolTraces: Array.isArray(res.toolTraces) ? res.toolTraces : [],
            };
            setMessages((prev) => [...prev, botMsg]);
        } catch (err) {
            setMessages((prev) => [
                ...prev,
                {
                    id: `err-${Date.now()}`,
                    sender: 'assistant',
                    message: err?.message || 'Không thể kết nối tới Trợ lý AI lúc này. Bạn thử lại sau giây lát nhé!',
                    cards: [],
                    plan: null,
                    toolTraces: [],
                },
            ]);
        } finally {
            setSending(false);
        }
    };

    const handleSavePlanFromChat = async (msgId, plan) => {
        if (!plan || !plan.days || savingPlanMsgId || savedPlanMsgIds[msgId]) return;
        setSavingPlanMsgId(msgId);
        try {
            const daysCount = plan.num_days || plan.days.length;
            const nightsCount = Math.max(0, daysCount - 1);
            const start = new Date().toISOString().split('T')[0];
            const endD = new Date(start);
            endD.setDate(endD.getDate() + (daysCount - 1));
            const end = endD.toISOString().split('T')[0];

            const daysMap = {};
            plan.days.forEach((dayData) => {
                const itemsList = [];
                (dayData.items || []).forEach((it, idx) => {
                    const isLodgingItem =
                        ['checkin', 'checkout', 'return', 'lodging'].includes(it.type) ||
                        Boolean(it.label && it.label.toLowerCase().includes('khách sạn'));
                    const isDiningItem =
                        !isLodgingItem &&
                        ['breakfast', 'lunch', 'dinner', 'meal', 'food', 'dining', 'cafe'].includes(it.type);

                    itemsList.push({
                        id: it.id || Date.now() + idx,
                        placeId: it.id || null,
                        destinationId: !isLodgingItem && !isDiningItem && it.id > 0 ? it.id : null,
                        lodgingId: isLodgingItem && it.id > 0 ? it.id : null,
                        diningId: isDiningItem && it.id > 0 ? it.id : null,
                        name: it.name,
                        location: it.district ? `${it.district}, ${it.region || 'Đà Nẵng'}` : 'Đà Nẵng',
                        time: it.start || '08:00',
                        endTime: it.end || '10:00',
                        tag: it.label || it.type,
                        type: it.type || 'attraction',
                        priceEst: it.price_est || 0,
                        budget: it.price_est || 0,
                        notes: it.description || null,
                        checklists: [],
                    });
                });
                daysMap[dayData.day] = itemsList;
            });

            const currentUserId = getCurrentUserId();
            const newItinerary = {
                userId: currentUserId || undefined,
                title: `Lịch trình DanaGO AI ${daysCount} Ngày ${nightsCount} Đêm`,
                startDate: start,
                endDate: end,
                description: `Được tạo bởi Trợ lý Du lịch DanaGO (~${Number(plan.total_cost_pp || 0).toLocaleString('vi-VN')} đ/người).`,
                coverImg: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80',
                budget: plan.total_cost_pp || 0,
                days: daysMap,
            };

            let savedDb = null;
            try {
                savedDb = await saveItineraryFull(newItinerary);
            } catch {
                // fallback localStorage
            }

            const finalIt = { ...newItinerary, id: savedDb?.id || Date.now() };
            const storageKey = getItinerariesStorageKey();
            const prevRaw = localStorage.getItem(storageKey);
            const prevArr = prevRaw ? JSON.parse(prevRaw) : [];
            localStorage.setItem(storageKey, JSON.stringify([finalIt, ...(Array.isArray(prevArr) ? prevArr : [])]));

            setSavedPlanMsgIds((prev) => ({ ...prev, [msgId]: true }));
            setTimeout(() => router.push('/itinerary'), 900);
        } finally {
            setSavingPlanMsgId(null);
        }
    };

    const getCardHref = (card) => {
        if (card.card_type === 'dining') return `/dining?id=${card.id}`;
        if (card.card_type === 'lodging') return `/lodging?id=${card.id}`;
        return `/explore/place/${card.id}`;
    };

    if (!isLoggedIn) {
        return null;
    }

    return (
        <>
            {/* Tab nhỏ bên mép phải để mở lại khi đã ẩn chatbox */}
            {!open && hidden && (
                <button
                    type="button"
                    onClick={() => toggleHidden(false)}
                    aria-label="Hiện Trợ lý AI DanaGO"
                    title="Hiện Trợ lý AI DanaGO"
                    className="fixed bottom-5 right-0 z-40 rounded-l-full border border-r-0 border-slate-200 bg-white/95 py-2.5 pl-3 pr-2 text-[#006971] shadow-md hover:bg-teal-50 transition-colors cursor-pointer"
                >
                    <Bot size={18} />
                </button>
            )}

            {/* Nút bong bóng mở Chatbot góc phải dưới */}
            {!open && !hidden && (
                <div className="fixed bottom-5 right-5 z-50">
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            toggleHidden(true);
                        }}
                        aria-label="Ẩn Trợ lý AI"
                        title="Ẩn hộp chat"
                        className="absolute -top-2 -right-2 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-white text-slate-500 hover:text-rose-600 shadow-md border border-slate-200 cursor-pointer transition-colors"
                    >
                        <X size={13} />
                    </button>
                    <button
                        type="button"
                        onClick={() => setOpen(true)}
                        aria-label="Mở Trợ lý AI DanaGO"
                        className="group flex items-center gap-2.5 rounded-full bg-gradient-to-r from-[#005960] via-[#006971] to-[#00897b] pl-4 pr-5 py-3.5 text-white shadow-xl shadow-[#006971]/35 hover:scale-105 transition-all cursor-pointer border border-white/20"
                    >
                        <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-white/15">
                            <Bot size={19} className="text-amber-300" />
                            <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#006971]" />
                        </span>
                        <div className="text-left">
                            <div className="text-xs font-extrabold tracking-tight flex items-center gap-1">
                                DanaGO AI <Sparkles size={12} className="text-amber-300 fill-amber-300" />
                            </div>
                            <div className="text-[10px] text-teal-100 font-medium">Tư vấn & lập lịch trình</div>
                        </div>
                    </button>
                </div>
            )}

            {/* Khung cửa sổ Chatbot */}
            {open && (
                <div
                    className={`fixed bottom-4 right-4 z-50 flex flex-col bg-white rounded-3xl shadow-2xl border border-teal-900/15 overflow-hidden transition-all duration-200 ${
                        expanded
                            ? 'w-[95vw] sm:w-[660px] h-[85vh]'
                            : 'w-[94vw] sm:w-[430px] h-[630px] max-h-[84vh]'
                    }`}
                >
                    {/* Header */}
                    <div className="bg-gradient-to-r from-[#004e54] via-[#006971] to-[#00838f] px-4 py-3.5 text-white flex items-center justify-between shrink-0">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                                <Bot size={20} className="text-amber-300" />
                            </div>
                            <div className="min-w-0">
                                <h3 className="text-sm font-extrabold flex items-center gap-1.5 truncate">
                                    Trợ lý Du lịch DanaGO
                                    <Sparkles size={13} className="text-amber-300 fill-amber-300 shrink-0" />
                                </h3>
                                <p className="text-[11px] text-teal-100 truncate">
                                    Đà Nẵng & Quảng Nam • Điểm đến, Ẩm thực, Lưu trú
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={handleNewChat}
                                title="Cuộc trò chuyện mới"
                                className="p-1.5 rounded-xl hover:bg-white/15 transition-colors cursor-pointer"
                            >
                                <Plus size={17} />
                            </button>
                            {sessions.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setShowHistory((v) => !v)}
                                    title="Lịch sử trò chuyện"
                                    className={`p-1.5 rounded-xl transition-colors cursor-pointer ${
                                        showHistory ? 'bg-white/25' : 'hover:bg-white/15'
                                    }`}
                                >
                                    <History size={16} />
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setExpanded((v) => !v)}
                                title={expanded ? 'Thu gọn' : 'Mở rộng'}
                                className="hidden sm:inline-flex p-1.5 rounded-xl hover:bg-white/15 transition-colors cursor-pointer"
                            >
                                {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                            </button>
                            <button
                                type="button"
                                onClick={() => setOpen(false)}
                                title="Đóng"
                                className="p-1.5 rounded-xl hover:bg-white/15 transition-colors cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>
                    </div>

                    {/* Panel lịch sử chat (nếu bật) */}
                    {showHistory && (
                        <div className="bg-slate-50 border-b border-slate-200 max-h-52 overflow-y-auto p-2.5 space-y-1 shrink-0">
                            <div className="text-[11px] font-bold text-slate-500 px-2 py-1">
                                Các cuộc trò chuyện đã lưu ({sessions.length})
                            </div>
                            {sessions.map((s) => (
                                <div
                                    key={s.id}
                                    onClick={() => handleSelectSession(s.id)}
                                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                                        activeSessionId === s.id
                                            ? 'bg-teal-50 text-[#006971]'
                                            : 'hover:bg-white text-slate-700'
                                    }`}
                                >
                                    <span className="truncate">{s.title || `Hội thoại #${s.id}`}</span>
                                    <button
                                        type="button"
                                        onClick={(e) => handleDeleteSession(s.id, e)}
                                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                                        title="Xóa"
                                    >
                                        <Trash2 size={13} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Danh sách tin nhắn */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#f6f9fa]">
                        {messages.map((msg) => {
                            const isUser = msg.sender === 'user';
                            return (
                                <div
                                    key={msg.id}
                                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                                >
                                    {/* Nhãn công cụ AI đã gọi */}
                                    {!isUser && msg.toolTraces && msg.toolTraces.length > 0 && (
                                        <div className="flex flex-wrap gap-1 mb-1.5">
                                            {msg.toolTraces.map((tc, idx) => (
                                                <span
                                                    key={idx}
                                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200/80 text-[10px] font-bold text-[#006971]"
                                                >
                                                    <Wrench size={10} />
                                                    {TOOL_LABELS[tc.name] || tc.name}
                                                </span>
                                            ))}
                                        </div>
                                    )}

                                    <div
                                        className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] shadow-2xs ${
                                            isUser
                                                ? 'bg-[#006971] text-white rounded-br-sm'
                                                : 'bg-white text-slate-700 border border-slate-200/80 rounded-bl-sm'
                                        }`}
                                    >
                                        {isUser ? (
                                            <p className="whitespace-pre-wrap leading-relaxed">{msg.message}</p>
                                        ) : (
                                            <div className="space-y-0.5">{renderFormattedText(msg.message)}</div>
                                        )}
                                    </div>

                                    {/* Thẻ gợi ý địa điểm / quán ăn / khách sạn */}
                                    {!isUser && msg.cards && msg.cards.length > 0 && (
                                        <div className="w-full mt-2 flex gap-2.5 overflow-x-auto pb-1.5">
                                            {msg.cards.map((card, i) => (
                                                <Link
                                                    key={`${card.card_type}-${card.id}-${i}`}
                                                    href={getCardHref(card)}
                                                    onClick={() => {
                                                        if (typeof window !== 'undefined') {
                                                            window.dispatchEvent(
                                                                new CustomEvent('danago-open-detail', {
                                                                    detail: { type: card.card_type, id: card.id },
                                                                }),
                                                            );
                                                        }
                                                    }}
                                                    className="min-w-[210px] max-w-[225px] bg-white rounded-2xl border border-slate-200 p-3 shadow-2xs hover:border-[#006971] hover:shadow-md transition-all shrink-0 flex flex-col justify-between"
                                                >
                                                    <div className="space-y-1">
                                                        <div className="flex items-center justify-between gap-1">
                                                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-[#006971]">
                                                                {card.card_type === 'dining' ? (
                                                                    <Utensils size={10} />
                                                                ) : card.card_type === 'lodging' ? (
                                                                    <Hotel size={10} />
                                                                ) : (
                                                                    <MapPin size={10} />
                                                                )}
                                                                {card.card_type === 'dining'
                                                                    ? 'Ẩm thực'
                                                                    : card.card_type === 'lodging'
                                                                      ? card.type || 'Lưu trú'
                                                                      : 'Tham quan'}
                                                            </span>
                                                            <span className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-amber-600">
                                                                <Star size={11} className="fill-amber-400 text-amber-400" />
                                                                {Number(card.rating || 4.4).toFixed(1)}
                                                            </span>
                                                        </div>
                                                        <h4 className="text-xs font-extrabold text-slate-900 line-clamp-1 pt-0.5">
                                                            {card.name}
                                                        </h4>
                                                        <p className="text-[11px] text-slate-500 truncate">
                                                            📍 {card.district}
                                                        </p>
                                                        {card.dishes && (
                                                            <p className="text-[10px] text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded truncate">
                                                                🍽️ {card.dishes}
                                                            </p>
                                                        )}
                                                    </div>
                                                    <div className="pt-2 mt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                                                        <span className="font-bold text-[#006971] truncate">
                                                            {card.price || 'Xem chi tiết'}
                                                        </span>
                                                        {card.hours && (
                                                            <span className="text-[10px] text-slate-400 flex items-center gap-0.5 shrink-0">
                                                                <Clock size={10} /> {card.hours}
                                                            </span>
                                                        )}
                                                    </div>
                                                </Link>
                                            ))}
                                        </div>
                                    )}

                                    {/* Nút Lưu Lịch Trình trực tiếp nếu AI vừa gọi plan_trip */}
                                    {!isUser && msg.plan && msg.plan.days && (
                                        <div className="mt-2 w-[88%] bg-gradient-to-r from-teal-50 to-emerald-50 border border-teal-200 rounded-2xl p-3 flex items-center justify-between gap-3">
                                            <div className="min-w-0">
                                                <div className="text-xs font-extrabold text-[#006971]">
                                                    Lịch trình {msg.plan.num_days} ngày đã sẵn sàng!
                                                </div>
                                                <div className="text-[11px] text-slate-600 truncate">
                                                    Ước tính ~{Number(msg.plan.total_cost_pp || 0).toLocaleString('vi-VN')} đ/người
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                disabled={savingPlanMsgId === msg.id || Boolean(savedPlanMsgIds[msg.id])}
                                                onClick={() => handleSavePlanFromChat(msg.id, msg.plan)}
                                                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-all ${
                                                    savedPlanMsgIds[msg.id]
                                                        ? 'bg-emerald-600 text-white'
                                                        : 'bg-[#006971] hover:bg-[#005258] text-white'
                                                }`}
                                            >
                                                {savingPlanMsgId === msg.id ? (
                                                    <Loader2 size={14} className="animate-spin" />
                                                ) : savedPlanMsgIds[msg.id] ? (
                                                    <CheckCircle2 size={14} />
                                                ) : (
                                                    <Save size={14} />
                                                )}
                                                {savedPlanMsgIds[msg.id] ? 'Đã lưu!' : 'Lưu lịch trình'}
                                            </button>
                                        </div>
                                    )}
                                </div>
                            );
                        })}

                        {/* Gợi ý nhanh khi mới mở */}
                        {messages.length <= 1 && !sending && (
                            <div className="pt-1 space-y-1.5">
                                <p className="text-[11px] font-bold text-slate-400 px-1">Gợi ý câu hỏi nhanh:</p>
                                <div className="flex flex-wrap gap-1.5">
                                    {QUICK_PROMPTS.map((q) => (
                                        <button
                                            key={q}
                                            type="button"
                                            onClick={() => handleSend(q.replace(/^[^\s]+\s/, ''))}
                                            className="text-left text-[11px] font-semibold px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:border-[#006971] hover:text-[#006971] transition-colors cursor-pointer"
                                        >
                                            {q}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {sending && (
                            <div className="flex items-center gap-2 text-xs font-semibold text-[#006971] bg-white border border-teal-100 rounded-2xl px-3.5 py-2.5 w-fit shadow-2xs">
                                <Loader2 size={14} className="animate-spin" />
                                <span>DanaGO AI đang suy nghĩ & tra cứu dữ liệu...</span>
                            </div>
                        )}

                        <div ref={bottomRef} />
                    </div>

                    {/* Ô nhập tin nhắn */}
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            handleSend();
                        }}
                        className="p-3 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0"
                    >
                        <input
                            type="text"
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            placeholder="Hỏi quán ăn, địa điểm, khách sạn, lịch trình..."
                            disabled={sending}
                            className="flex-1 px-3.5 py-2.5 bg-slate-100 rounded-2xl text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#006971]/30"
                        />
                        <button
                            type="submit"
                            disabled={!input.trim() || sending}
                            aria-label="Gửi tin nhắn"
                            className="p-2.5 rounded-2xl bg-[#006971] hover:bg-[#005258] disabled:opacity-45 text-white transition-colors cursor-pointer shrink-0"
                        >
                            <Send size={17} />
                        </button>
                    </form>
                </div>
            )}
        </>
    );
}
