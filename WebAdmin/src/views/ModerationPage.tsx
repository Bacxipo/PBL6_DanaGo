'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Header from '@/components/Header';
import { StatusBadge, StatusFilter, AsyncContent, EmptyState, Modal, ModalActions } from '@/components/ui';
import { DetailActions, DetailGrid, DetailRow, ImageGallery } from '@/components/DetailView';
import Pagination from '@/components/Pagination';
import { useApi, removeById, timeAgo, getImageUrl, getImageId } from '@/lib/utils';
import Avatar from '@/components/Avatar';
import { useAction, useAuth, usePending } from '@/lib/context';
import { CONTENT_STATUSES, DINING_TYPE_LABEL, type ContentStatus, type Destination, type Dining, type FeedPost, type Lodging } from '@/lib/types';
import { CheckCircle2, XCircle, ExternalLink, MapPin, MessageSquare, Heart, Star, Trash2, Utensils, Hotel, Eye } from 'lucide-react';
import { destinationApi, diningApi, feedApi, lodgingApi, reviewApi, userApi } from '@/lib/api';

type Tab = 'reviews' | 'pois' | 'dinings' | 'lodgings' | 'posts';
type DetailItem =
  | { kind: 'pois'; item: Destination }
  | { kind: 'dinings'; item: Dining }
  | { kind: 'lodgings'; item: Lodging }
  | { kind: 'posts'; item: FeedPost };
const TABS: readonly Tab[] = ['reviews', 'pois', 'dinings', 'lodgings', 'posts'];
const isTab = (v: string | null): v is Tab => TABS.includes(v as Tab);

// Nút duyệt / từ chối dùng chung cho cả 2 loại nội dung
function ReviewButtons({ status, busy, onSet }: { status: ContentStatus; busy: boolean; onSet: (s: ContentStatus) => void }) {
  return (
    <div className="flex items-center gap-2">
      {status !== 'APPROVED' && (
        <button disabled={busy} onClick={() => onSet('APPROVED')} className="px-3 py-1.5 bg-[#006971] hover:bg-[#005258] text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60">
          <CheckCircle2 className="w-3.5 h-3.5" /> Phê duyệt
        </button>
      )}
      {status !== 'REJECTED' && (
        <button disabled={busy} onClick={() => onSet('REJECTED')} className="px-3 py-1.5 border border-rose-200 text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60">
          <XCircle className="w-3.5 h-3.5" /> Từ chối
        </button>
      )}
    </div>
  );
}

export default function ModerationPage() {
  const { user } = useAuth();
  const { counts, refresh } = usePending();
  const { run, busy } = useAction();
  // ?tab=posts|pois|reviews (bấm từ chuông "Việc cần xử lý") -> mở đúng tab, lọc Chờ duyệt
  const router = useRouter();
  const tabParam = useSearchParams().get('tab');
  const [tab, setTab] = useState<Tab>(isTab(tabParam) ? tabParam : 'reviews');
  const [status, setStatus] = useState<ContentStatus>('PENDING');
  const [page, setPage] = useState(1);
  const [confirmDelete, setConfirmDelete] = useState<{ id: number; author: string; place: string } | null>(null);
  const [detailItem, setDetailItem] = useState<DetailItem | null>(null);
  // Đang ở sẵn trang này mà bấm chuông: URL đổi nhưng component không mount lại -> đồng bộ khi render
  const [lastTabParam, setLastTabParam] = useState(tabParam);
  if (tabParam !== lastTabParam) {
    setLastTabParam(tabParam);
    if (isTab(tabParam)) {
      setTab(tabParam);
      setStatus('PENDING');
    }
  }
  // Tự bấm tab: ghi tab lên URL (F5 giữ tab) nhưng giữ nguyên bộ lọc đang chọn
  const selectTab = (next: Tab) => {
    setTab(next);
    setLastTabParam(next);
    router.replace(`/moderation?tab=${next}`, { scroll: false });
  };

  const PAGE_SIZE = 8;
  const paginate = <T,>(list: T[]) => {
    const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    const currentPage = Math.min(page, totalPages);
    const start = (currentPage - 1) * PAGE_SIZE;
    return { paged: list.slice(start, start + PAGE_SIZE), currentPage, totalPages };
  };

  // Chỉ ADMIN xem được danh sách tài khoản -> dùng để hiện tên người gửi địa điểm
  const users = useApi(userApi.list, [], user?.role === 'ADMIN');
  const userName = (id?: number) => users.data?.find((u) => u.id === id)?.fullName ?? (id ? `Tài khoản #${id}` : 'Quản trị viên');
  const isUserProposal = (createdBy?: number | null) => {
    if (!createdBy) return false;
    const creator = users.data?.find((u) => u.id === createdBy);
    return creator ? creator.role === 'USER' : true;
  };

  const handleTabChange = (nextTab: Tab) => {
    setTab(nextTab);
    setPage(1);
  };

  const handleStatusChange = (nextStatus: ContentStatus) => {
    setStatus(nextStatus);
    setPage(1);
  };

  // Review giờ luôn APPROVED ngay khi tạo/sửa (không còn hàng chờ duyệt) -> chỉ hiện danh sách đã duyệt,
  // không lọc theo "status" như 2 mục còn lại.
  const reviews = useApi(reviewApi.listApproved, [], tab === 'reviews');
  const pois = useApi(() => destinationApi.listProposals(status), [status], tab === 'pois');
  const dinings = useApi(() => diningApi.listProposals(status), [status], tab === 'dinings');
  const lodgings = useApi(() => lodgingApi.listProposals(status), [status], tab === 'lodgings');
  const posts = useApi(() => feedApi.listByStatus(status), [status], tab === 'posts');

  // Đổi trạng thái xong thì bỏ mục khỏi danh sách đang lọc
  const moderate = (kind: 'pois' | 'dinings' | 'lodgings' | 'posts', id: number, next: ContentStatus) =>
    run(async () => {
      if (kind === 'pois') {
        await destinationApi.setStatus(id, next);
        pois.setData((xs) => removeById(xs, id));
      } else if (kind === 'dinings') {
        await diningApi.setStatus(id, next);
        dinings.setData((xs) => removeById(xs, id));
      } else if (kind === 'lodgings') {
        await lodgingApi.setStatus(id, next);
        lodgings.setData((xs) => removeById(xs, id));
      } else {
        await feedApi.setStatus(id, next);
        posts.setData((xs) => removeById(xs, id));
      }
      refresh();
    }, next === 'APPROVED' ? 'Đã phê duyệt.' : 'Đã từ chối.');

  // Đánh giá không còn hàng chờ duyệt nên thay "Từ chối" bằng "Xóa" (xác nhận bằng modal trong app)
  const confirmRemoveReview = () => {
    if (!confirmDelete) return;
    const targetId = confirmDelete.id;
    run(async () => {
      await reviewApi.remove(targetId);
      reviews.setData((xs) => removeById(xs, targetId));
      setConfirmDelete(null);
      refresh();
    }, 'Đã xóa đánh giá.');
  };

  const tabs = [
    { key: 'reviews' as const, label: 'Đánh giá của du khách', icon: Star, count: counts.reviews },
    { key: 'pois' as const, label: 'Địa điểm đề xuất', icon: MapPin, count: counts.destinations },
    { key: 'dinings' as const, label: 'Quán ăn đề xuất', icon: Utensils, count: counts.dinings },
    { key: 'lodgings' as const, label: 'Nơi lưu trú đề xuất', icon: Hotel, count: counts.lodgings },
    { key: 'posts' as const, label: 'Bài đăng cộng đồng', icon: MessageSquare, count: counts.feedPosts }
  ];

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Kiểm Duyệt Nội Dung" breadcrumb="Kiểm duyệt cộng đồng" />

      <div className="p-6 md:p-8 space-y-6 max-w-7xl w-full mx-auto">
        <div className="flex border-b border-[#e2e8f0] gap-6">
          {tabs.map((t) => (
            <button key={t.key} onClick={() => handleTabChange(t.key)} className={`pb-3.5 px-2 text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer ${tab === t.key ? 'text-[#006971] border-b-2 border-[#006971]' : 'text-gray-500 hover:text-gray-900'}`}>
              <t.icon className="w-4 h-4" /> {t.label}
              {t.count > 0 && <span className="px-2 py-0.5 text-xs rounded-full bg-amber-100 text-amber-800 font-bold">{t.count}</span>}
            </button>
          ))}
        </div>

        {/* Review không còn trạng thái chờ duyệt */}
        {tab !== 'reviews' && (
          <StatusFilter
            value={status}
            onChange={handleStatusChange}
            statuses={CONTENT_STATUSES}
          />
        )}

        {tab === 'reviews' && (
          <AsyncContent loading={reviews.loading} error={reviews.error} data={reviews.data} onRetry={reviews.reload}>
            {(list) => {
              if (list.length === 0) return <EmptyState icon={Star} title="Không có đánh giá nào trong mục này" />;
              const { paged, currentPage, totalPages } = paginate(list);
              return (
                <div className="space-y-4">
                  <div className="space-y-3">
                    {paged.map((r) => (
                    <div key={r.id} className="bg-white rounded-2xl border border-[#e2e8f0] p-5 shadow-xs hover:border-[#006971]/40 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex items-start gap-4 min-w-0">
                        <Avatar src={r.user?.avatarUrl} className="w-11 h-11 rounded-full bg-[#e6f4f2] border border-gray-200 shrink-0 object-cover" />
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-gray-900 text-sm">{r.user?.fullName ?? `Tài khoản #${r.userId}`}</span>
                            <span className="text-xs text-gray-400">• {timeAgo(r.createdAt)}</span>
                            <span className="text-xs text-gray-500">tại</span>
                            <span className="text-xs font-bold text-[#006971] bg-[#e6f4f2] px-2 py-0.5 rounded-md">{r.destination?.name ?? `Điểm đến #${r.destinationId}`}</span>
                          </div>
                          <div className="flex items-center gap-0.5" aria-label={`${r.rating} trên 5 sao`}>
                            {[...Array(5)].map((_, i) => <span key={i} className={`text-sm ${i < r.rating ? 'text-amber-400' : 'text-gray-200'}`}>★</span>)}
                          </div>
                          {r.comment && <p className="text-gray-700 text-sm leading-relaxed">&ldquo;{r.comment}&rdquo;</p>}
                          {r.images.length > 0 && (
                            <div className="flex gap-2 pt-1">{r.images.map((url, idx) => <img key={getImageId(url) ?? idx} src={getImageUrl(url)} alt="" className="w-16 h-16 rounded-lg object-cover border border-gray-200" />)}</div>
                          )}
                        </div>
                      </div>
                      <div className="flex md:flex-col items-center md:items-end justify-between gap-3 shrink-0">
                        <StatusBadge status={r.status} />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmDelete({ id: r.id, author: r.user?.fullName ?? `Tài khoản #${r.userId}`, place: r.destination?.name ?? `Điểm đến #${r.destinationId}` })}
                          className="px-3 py-1.5 border border-rose-200 text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Xóa
                        </button>
                      </div>
                    </div>
                  ))}
                  </div>
                  <Pagination page={currentPage} totalPages={totalPages} onChange={setPage} />
                </div>
              );
            }}
          </AsyncContent>
        )}

        {tab === 'pois' && (
          <AsyncContent loading={pois.loading} error={pois.error} data={pois.data} onRetry={pois.reload}>
            {(rawList) => {
              const list = rawList.filter((d) => isUserProposal(d.createdBy));
              if (list.length === 0) return <EmptyState icon={MapPin} title="Không có địa điểm nào trong mục này" />;
              const { paged, currentPage, totalPages } = paginate(list);
              return (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {paged.map((d) => (
                    <div
                      key={d.id}
                      onClick={() => setDetailItem({ kind: 'pois', item: d })}
                      className="bg-white rounded-2xl border border-[#e2e8f0] hover:border-[#006971]/50 transition-colors p-5 shadow-xs space-y-3 cursor-pointer"
                    >
                      {d.images?.[0] && <img src={getImageUrl(d.images[0])} alt="" className="w-full h-32 object-cover rounded-xl" />}
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-gray-100 text-gray-700">{d.district}</span>
                          <h4 className="font-bold text-base text-gray-900 mt-1">{d.name}</h4>
                        </div>
                        <StatusBadge status={d.status} />
                      </div>
                      {d.description && <p className="text-xs text-gray-600 leading-relaxed bg-[#e6f4f2] p-3 rounded-xl line-clamp-3">&ldquo;{d.description}&rdquo;</p>}
                      <dl className="grid grid-cols-2 gap-2 text-xs">
                        <div><dt className="text-gray-400 text-[10px] uppercase font-semibold">Tọa độ GPS</dt><dd className="font-mono text-gray-800">{d.latitude ?? '—'}, {d.longitude ?? '—'}</dd></div>
                        <div>
                          <dt className="text-gray-400 text-[10px] uppercase font-semibold">Bản đồ</dt>
                          <dd>{d.addressUrl ? <a href={d.addressUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="text-[#006971] hover:underline inline-flex items-center gap-1">Mở Google Maps <ExternalLink className="w-3 h-3" /></a> : <span className="text-rose-600">Chưa có link</span>}</dd>
                        </div>
                        <div><dt className="text-gray-400 text-[10px] uppercase font-semibold">Giờ mở cửa</dt><dd className="text-gray-800">{d.openHours ?? '—'}</dd></div>
                        <div><dt className="text-gray-400 text-[10px] uppercase font-semibold">Giá vé</dt><dd className="text-gray-800">{d.ticketPrice ?? '—'}</dd></div>
                      </dl>
                      <div className="pt-3 border-t border-gray-100 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-gray-500">Người gửi: <b className="text-gray-700">{userName(d.createdBy)}</b> · {timeAgo(d.createdAt)}</span>
                        <div onClick={(e) => e.stopPropagation()}>
                          <ReviewButtons status={d.status} busy={busy} onSet={(s) => moderate('pois', d.id, s)} />
                        </div>
                      </div>
                    </div>
                  ))}
                  </div>
                  <Pagination page={currentPage} totalPages={totalPages} onChange={setPage} />
                </div>
              );
            }}
          </AsyncContent>
        )}

        {tab === 'dinings' && (
          <AsyncContent loading={dinings.loading} error={dinings.error} data={dinings.data} onRetry={dinings.reload}>
            {(rawList) => {
              const list = rawList.filter((d) => isUserProposal(d.createdBy));
              if (list.length === 0) return <EmptyState icon={Utensils} title="Không có quán ăn / ẩm thực nào trong mục này" />;
              const { paged, currentPage, totalPages } = paginate(list);
              return (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {paged.map((d) => (
                    <div
                      key={d.id}
                      onClick={() => setDetailItem({ kind: 'dinings', item: d })}
                      className="bg-white rounded-2xl border border-[#e2e8f0] hover:border-[#006971]/50 transition-colors p-5 shadow-xs space-y-3 cursor-pointer"
                    >
                      {d.images?.[0] && <img src={getImageUrl(d.images[0])} alt="" className="w-full h-32 object-cover rounded-xl" />}
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-gray-100 text-gray-700">{d.district}</span>
                            <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-teal-50 text-[#006971]">{DINING_TYPE_LABEL[d.type] ?? d.type}</span>
                          </div>
                          <h4 className="font-bold text-base text-gray-900 mt-1">{d.name}</h4>
                        </div>
                        <StatusBadge status={d.status} />
                      </div>
                      {d.description && <p className="text-xs text-gray-600 leading-relaxed bg-[#e6f4f2] p-3 rounded-xl">&ldquo;{d.description}&rdquo;</p>}
                      <dl className="grid grid-cols-2 gap-2 text-xs">
                        <div><dt className="text-gray-400 text-[10px] uppercase font-semibold">Giờ mở cửa</dt><dd className="text-gray-800">{d.openTime || d.closeTime ? `${d.openTime ?? '?'} - ${d.closeTime ?? '?'}` : '—'}</dd></div>
                        <div>
                          <dt className="text-gray-400 text-[10px] uppercase font-semibold">Bản đồ</dt>
                          <dd>{d.addressUrl ? <a href={d.addressUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="text-[#006971] hover:underline inline-flex items-center gap-1">Mở Google Maps <ExternalLink className="w-3 h-3" /></a> : <span className="text-rose-600">Chưa có link</span>}</dd>
                        </div>
                        <div><dt className="text-gray-400 text-[10px] uppercase font-semibold">Món nổi bật</dt><dd className="text-gray-800">{d.dishes ?? '—'}</dd></div>
                        <div><dt className="text-gray-400 text-[10px] uppercase font-semibold">Khoảng giá</dt><dd className="text-gray-800">{d.priceMin != null || d.priceMax != null ? `${(d.priceMin ?? 0).toLocaleString('vi-VN')} - ${(d.priceMax ?? 0).toLocaleString('vi-VN')} đ` : '—'}</dd></div>
                      </dl>
                      <div className="pt-3 border-t border-gray-100 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-gray-500">Người gửi: <b className="text-gray-700">{userName(d.createdBy)}</b> · {timeAgo(d.createdAt)}</span>
                        <div onClick={(e) => e.stopPropagation()}>
                          <ReviewButtons status={d.status} busy={busy} onSet={(s) => moderate('dinings', d.id, s)} />
                        </div>
                      </div>
                    </div>
                  ))}
                  </div>
                  <Pagination page={currentPage} totalPages={totalPages} onChange={setPage} />
                </div>
              );
            }}
          </AsyncContent>
        )}

        {tab === 'lodgings' && (
          <AsyncContent loading={lodgings.loading} error={lodgings.error} data={lodgings.data} onRetry={lodgings.reload}>
            {(list) => {
              if (list.length === 0) return <EmptyState icon={Hotel} title="Không có nơi lưu trú nào trong mục này" />;
              const { paged, currentPage, totalPages } = paginate(list);
              return (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {paged.map((l) => (
                    <div
                      key={l.id}
                      onClick={() => setDetailItem({ kind: 'lodgings', item: l })}
                      className="bg-white rounded-2xl border border-[#e2e8f0] hover:border-[#006971]/50 transition-colors p-5 shadow-xs space-y-3 cursor-pointer"
                    >
                      {l.images?.[0] && <img src={getImageUrl(l.images[0])} alt="" className="w-full h-32 object-cover rounded-xl" />}
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-gray-100 text-gray-700">{l.district}</span>
                            <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-teal-50 text-[#006971]">{l.type}</span>
                          </div>
                          <h4 className="font-bold text-base text-gray-900 mt-1">{l.name}</h4>
                        </div>
                        <StatusBadge status={l.status} />
                      </div>
                      {l.description && <p className="text-xs text-gray-600 leading-relaxed bg-[#e6f4f2] p-3 rounded-xl line-clamp-3">&ldquo;{l.description}&rdquo;</p>}
                      <dl className="grid grid-cols-2 gap-2 text-xs">
                        <div><dt className="text-gray-400 text-[10px] uppercase font-semibold">Giá / đêm</dt><dd className="text-gray-800">{l.pricePerNight ? `${l.pricePerNight.toLocaleString('vi-VN')} đ` : '—'}</dd></div>
                        <div>
                          <dt className="text-gray-400 text-[10px] uppercase font-semibold">Bản đồ</dt>
                          <dd>{l.addressUrl ? <a href={l.addressUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="text-[#006971] hover:underline inline-flex items-center gap-1">Mở Google Maps <ExternalLink className="w-3 h-3" /></a> : <span className="text-rose-600">Chưa có link</span>}</dd>
                        </div>
                        <div><dt className="text-gray-400 text-[10px] uppercase font-semibold">Check-in / out</dt><dd className="text-gray-800">{l.checkin || l.checkout ? `${l.checkin ?? '?'} - ${l.checkout ?? '?'}` : '—'}</dd></div>
                        <div><dt className="text-gray-400 text-[10px] uppercase font-semibold">Số khách tối đa</dt><dd className="text-gray-800">{l.maxGuests ?? '—'}</dd></div>
                      </dl>
                      <div className="pt-3 border-t border-gray-100 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-gray-500">Người gửi: <b className="text-gray-700">{userName(l.createdBy)}</b> · {timeAgo(l.createdAt)}</span>
                        <div onClick={(e) => e.stopPropagation()}>
                          <ReviewButtons status={l.status} busy={busy} onSet={(s) => moderate('lodgings', l.id, s)} />
                        </div>
                      </div>
                    </div>
                  ))}
                  </div>
                  <Pagination page={currentPage} totalPages={totalPages} onChange={setPage} />
                </div>
              );
            }}
          </AsyncContent>
        )}

        {tab === 'posts' && (
          <AsyncContent loading={posts.loading} error={posts.error} data={posts.data} onRetry={posts.reload}>
            {(list) => {
              if (list.length === 0) return <EmptyState icon={MessageSquare} title="Không có bài đăng nào trong mục này" />;
              const { paged, currentPage, totalPages } = paginate(list);
              return (
                <div className="space-y-4">
                  <div className="space-y-3">
                    {paged.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => setDetailItem({ kind: 'posts', item: p })}
                      className="bg-white rounded-2xl border border-[#e2e8f0] hover:border-[#006971]/50 transition-colors p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 cursor-pointer"
                    >
                      <div className="flex items-start gap-4 min-w-0">
                        <Avatar src={p.user.avatarUrl} className="w-11 h-11 rounded-full bg-[#e6f4f2] border border-gray-200 shrink-0 object-cover" />
                        <div className="space-y-1.5 min-w-0">
                          <p className="text-sm"><b className="text-gray-900">{p.user.fullName}</b> <span className="text-xs text-gray-400">• {timeAgo(p.createdAt)}</span></p>
                          <p className="text-gray-700 text-sm leading-relaxed whitespace-pre-line line-clamp-4">{p.content}</p>
                          {p.images.length > 0 && (
                            <div className="flex gap-2 pt-1">{p.images.map((im, idx) => <img key={getImageId(im) ?? idx} src={getImageUrl(im)} alt="" className="w-16 h-16 rounded-lg object-cover border border-gray-200" />)}</div>
                          )}
                          <p className="text-[11px] text-gray-400 flex items-center gap-3"><span className="flex items-center gap-1"><Heart className="w-3 h-3" />{p._count.likes}</span><span className="flex items-center gap-1"><MessageSquare className="w-3 h-3" />{p._count.comments}</span></p>
                        </div>
                      </div>
                      <div className="flex md:flex-col items-center md:items-end justify-between gap-3 shrink-0">
                        <StatusBadge status={p.status} />
                        <div onClick={(e) => e.stopPropagation()}>
                          <ReviewButtons status={p.status} busy={busy} onSet={(s) => moderate('posts', p.id, s)} />
                        </div>
                      </div>
                    </div>
                  ))}
                  </div>
                  <Pagination page={currentPage} totalPages={totalPages} onChange={setPage} />
                </div>
              );
            }}
          </AsyncContent>
        )}
      </div>

      {detailItem && (
        <Modal
          title={
            detailItem.kind === 'posts'
              ? `Bài đăng của ${detailItem.item.user.fullName}`
              : detailItem.item.name
          }
          subtitle={
            detailItem.kind === 'pois'
              ? 'Chi tiết địa điểm đề xuất'
              : detailItem.kind === 'dinings'
                ? 'Chi tiết quán ăn / ẩm thực đề xuất'
                : detailItem.kind === 'lodgings'
                  ? 'Chi tiết nơi lưu trú đề xuất'
                  : `Bài đăng cộng đồng · ${timeAgo(detailItem.item.createdAt)}`
          }
          icon={Eye}
          maxWidth="max-w-2xl"
          onClose={() => setDetailItem(null)}
        >
          <div className="space-y-4">
            <ImageGallery images={detailItem.item.images} />

            {detailItem.kind === 'pois' && (
              <DetailGrid>
                <DetailRow label="Khu vực">{detailItem.item.district}</DetailRow>
                <DetailRow label="Trạng thái"><StatusBadge status={detailItem.item.status} /></DetailRow>
                <DetailRow label="Tọa độ GPS">{detailItem.item.latitude ?? '—'}, {detailItem.item.longitude ?? '—'}</DetailRow>
                <DetailRow label="Bản đồ">
                  {detailItem.item.addressUrl ? (
                    <a href={detailItem.item.addressUrl} target="_blank" rel="noreferrer" className="text-[#006971] hover:underline inline-flex items-center gap-1">
                      Mở Google Maps <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : 'Chưa có link'}
                </DetailRow>
                <DetailRow label="Giờ mở cửa">{detailItem.item.openHours ?? '—'}</DetailRow>
                <DetailRow label="Giá vé">{detailItem.item.ticketPrice ?? '—'}</DetailRow>
                <DetailRow label="Người đề xuất" full>{userName(detailItem.item.createdBy)} · {timeAgo(detailItem.item.createdAt)}</DetailRow>
                <DetailRow label="Mô tả chi tiết" full>
                  <p className="font-normal whitespace-pre-line">{detailItem.item.description ?? '—'}</p>
                </DetailRow>
              </DetailGrid>
            )}

            {detailItem.kind === 'dinings' && (
              <DetailGrid>
                <DetailRow label="Khu vực">{detailItem.item.district}</DetailRow>
                <DetailRow label="Loại hình">{DINING_TYPE_LABEL[detailItem.item.type] ?? detailItem.item.type}</DetailRow>
                <DetailRow label="Địa chỉ" full>{detailItem.item.address ?? '—'}</DetailRow>
                <DetailRow label="Giờ mở cửa">{detailItem.item.openTime || detailItem.item.closeTime ? `${detailItem.item.openTime ?? '?'} - ${detailItem.item.closeTime ?? '?'}` : '—'}</DetailRow>
                <DetailRow label="Khoảng giá">{detailItem.item.priceMin != null || detailItem.item.priceMax != null ? `${(detailItem.item.priceMin ?? 0).toLocaleString('vi-VN')} - ${(detailItem.item.priceMax ?? 0).toLocaleString('vi-VN')} đ` : '—'}</DetailRow>
                <DetailRow label="Món nổi bật" full>{detailItem.item.dishes ?? '—'}</DetailRow>
                <DetailRow label="Bản đồ">
                  {detailItem.item.addressUrl ? (
                    <a href={detailItem.item.addressUrl} target="_blank" rel="noreferrer" className="text-[#006971] hover:underline inline-flex items-center gap-1">
                      Mở Google Maps <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : 'Chưa có link'}
                </DetailRow>
                <DetailRow label="Người đề xuất">{userName(detailItem.item.createdBy)} · {timeAgo(detailItem.item.createdAt)}</DetailRow>
                <DetailRow label="Mô tả chi tiết" full>
                  <p className="font-normal whitespace-pre-line">{detailItem.item.description ?? '—'}</p>
                </DetailRow>
              </DetailGrid>
            )}

            {detailItem.kind === 'lodgings' && (
              <DetailGrid>
                <DetailRow label="Khu vực">{detailItem.item.district ?? '—'}</DetailRow>
                <DetailRow label="Loại hình">{detailItem.item.type}</DetailRow>
                <DetailRow label="Giá / đêm">{detailItem.item.pricePerNight ? `${detailItem.item.pricePerNight.toLocaleString('vi-VN')} đ` : '—'}</DetailRow>
                <DetailRow label="Số khách tối đa">{detailItem.item.maxGuests ?? '—'}</DetailRow>
                <DetailRow label="Check-in / Check-out">{detailItem.item.checkin || detailItem.item.checkout ? `${detailItem.item.checkin ?? '?'} - ${detailItem.item.checkout ?? '?'}` : '—'}</DetailRow>
                <DetailRow label="Bản đồ">
                  {detailItem.item.addressUrl ? (
                    <a href={detailItem.item.addressUrl} target="_blank" rel="noreferrer" className="text-[#006971] hover:underline inline-flex items-center gap-1">
                      Mở Google Maps <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : 'Chưa có link'}
                </DetailRow>
                <DetailRow label="Website">{detailItem.item.website ?? '—'}</DetailRow>
                <DetailRow label="Người đề xuất">{userName(detailItem.item.createdBy)} · {timeAgo(detailItem.item.createdAt)}</DetailRow>
                {!!detailItem.item.amenities?.length && (
                  <DetailRow label="Tiện ích" full>{detailItem.item.amenities.join(', ')}</DetailRow>
                )}
                <DetailRow label="Mô tả chi tiết" full>
                  <p className="font-normal whitespace-pre-line">{detailItem.item.description ?? '—'}</p>
                </DetailRow>
              </DetailGrid>
            )}

            {detailItem.kind === 'posts' && (
              <DetailGrid>
                <DetailRow label="Tác giả">{detailItem.item.user.fullName}</DetailRow>
                <DetailRow label="Trạng thái"><StatusBadge status={detailItem.item.status} /></DetailRow>
                <DetailRow label="Tương tác">{detailItem.item._count.likes} cảm xúc · {detailItem.item._count.comments} bình luận</DetailRow>
                <DetailRow label="Thời gian">{timeAgo(detailItem.item.createdAt)}</DetailRow>
                <DetailRow label="Nội dung đầy đủ" full>
                  <p className="font-normal whitespace-pre-line">{detailItem.item.content}</p>
                </DetailRow>
              </DetailGrid>
            )}

            <DetailActions>
              <ReviewButtons
                status={detailItem.item.status}
                busy={busy}
                onSet={async (s) => {
                  const ok = await moderate(detailItem.kind, detailItem.item.id, s);
                  if (ok) setDetailItem(null);
                }}
              />
            </DetailActions>
          </div>
        </Modal>
      )}

      {confirmDelete && (
        <Modal title="Xóa đánh giá" icon={Trash2} maxWidth="max-w-md" onClose={() => setConfirmDelete(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              confirmRemoveReview();
            }}
            className="space-y-4"
          >
            <p className="text-sm text-gray-700 leading-relaxed">
              Bạn có chắc muốn xóa đánh giá của <b>{confirmDelete.author}</b> tại <b>{confirmDelete.place}</b>?
            </p>
            <p className="text-xs text-rose-600 font-medium">
              Đánh giá sẽ bị xóa vĩnh viễn và không thể khôi phục.
            </p>
            <ModalActions onCancel={() => setConfirmDelete(null)} submitLabel="Xóa vĩnh viễn" busy={busy} danger />
          </form>
        </Modal>
      )}
    </div>
  );
}
