'use client';

import React, { useMemo, useState, useRef } from 'react';
import Header from '@/components/Header';
import Pagination from '@/components/Pagination';
import { Modal, Field, ModalActions, inputClass, PageHeading, searchInputClass, selectClass, StatusBadge, AsyncContent, EmptyState } from '@/components/ui';
import { useApi, upsertById, removeById, formatDate, orUndefined, getImageUrl, getImageId, todayIso } from '@/lib/utils';
import { useAction, usePending } from '@/lib/context';
import SearchSelect, { type SearchSelectOption } from '@/components/SearchSelect';
import { getTimeline, TIMELINE_LABEL, type ContentStatus, type EventItem, type EventTimeline, type DestinationImage } from '@/lib/types';
import { Calendar, Search, MapPin, Edit, Trash2, ImageOff, Ticket, CheckCircle2, XCircle, Upload, X } from 'lucide-react';
import { destinationApi, eventApi } from '@/lib/api';
import { ImageGallery, DetailGrid, DetailRow, DetailActions, detailButtonClass } from '@/components/DetailView';

interface PendingUploadFile {
  file: File;
  previewUrl: string;
}

const TIMELINE_STYLE: Record<EventTimeline, string> = {
  HAPPENING: 'bg-emerald-500 text-white',
  UPCOMING: 'bg-amber-500 text-white',
  ENDED: 'bg-gray-500 text-white'
};
const TIMELINE_ORDER: Record<EventTimeline, number> = { HAPPENING: 0, UPCOMING: 1, ENDED: 2 };

const priceLabel = (price: EventItem['ticketPrice']) =>
  Number(price) === 0 ? 'Miễn phí' : `${Number(price).toLocaleString('vi-VN')} đ`;

const emptyForm = () => ({ name: '', description: '', destinationId: '', locationNote: '', startDate: todayIso(), endDate: todayIso(), ticketPrice: '0' });
type FormState = ReturnType<typeof emptyForm>;

export default function EventsPage() {
  const { data, loading, error, reload, setData } = useApi(eventApi.listAll);
  const { data: destinations } = useApi(destinationApi.listAll);
  const { refresh } = usePending();
  const { run, busy } = useAction();

  const [search, setSearch] = useState('');
  const [timelineFilter, setTimelineFilter] = useState<EventTimeline | 'ALL'>('ALL');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<EventItem | null>(null);
  // Popup xem chi tiết: lưu id để popup luôn lấy bản mới nhất (sau khi duyệt / sửa)
  const [viewingId, setViewingId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);

  // Quản lý ảnh trong form (giống DestinationsPage)
  const [existingImages, setExistingImages] = useState<DestinationImage[]>([]);
  const [pendingFiles, setPendingFiles] = useState<PendingUploadFile[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const destinationOptions = useMemo<SearchSelectOption[]>(
    () => (destinations ?? []).filter((d) => d.status === 'APPROVED').map((d) => ({ value: String(d.id), label: d.name, hint: d.district })),
    [destinations]
  );

  const rows = useMemo(() => {
    const q = search.toLowerCase();
    return (data ?? [])
      .filter((ev) => ev.name.toLowerCase().includes(q) || (ev.locationNote ?? '').toLowerCase().includes(q) || (ev.destination?.name ?? '').toLowerCase().includes(q))
      .map((ev) => ({ ev, timeline: getTimeline(ev) }))
      .filter(({ timeline }) => timelineFilter === 'ALL' || timeline === timelineFilter)
      .sort((a, b) => TIMELINE_ORDER[a.timeline] - TIMELINE_ORDER[b.timeline] || a.ev.startDate.localeCompare(b.ev.startDate));
  }, [data, search, timelineFilter]);

  // Bị xóa thì không còn trong data -> popup tự đóng
  const viewing = viewingId === null ? null : (data ?? []).find((ev) => ev.id === viewingId) ?? null;

  const upsert = (saved: EventItem) => setData((xs) => upsertById(xs, saved));

  const cleanupPendingFiles = () => {
    pendingFiles.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setPendingFiles([]);
  };

  const openForm = (ev: EventItem | null) => {
    cleanupPendingFiles();
    setEditing(ev);
    setExistingImages(ev?.images ?? []);
    setForm(
      ev
        ? { name: ev.name, description: ev.description ?? '', destinationId: ev.destinationId?.toString() ?? '', locationNote: ev.locationNote ?? '', startDate: ev.startDate.slice(0, 10), endDate: ev.endDate.slice(0, 10), ticketPrice: String(Number(ev.ticketPrice)) }
        : emptyForm()
    );
    setFormOpen(true);
  };

  const closeForm = () => {
    cleanupPendingFiles();
    setFormOpen(false);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    const validFiles: PendingUploadFile[] = [];

    const totalAllowed = 10 - (existingImages.length + pendingFiles.length);
    if (files.length > totalAllowed) {
      alert(`Bạn chỉ có thể chọn thêm tối đa ${Math.max(0, totalAllowed)} ảnh (tối đa 10 ảnh cho mỗi sự kiện).`);
    }

    for (const file of files.slice(0, Math.max(0, totalAllowed))) {
      if (!allowedTypes.includes(file.type)) {
        alert(`File "${file.name}" không đúng định dạng. Chỉ chấp nhận ảnh JPG, PNG, WebP.`);
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        alert(`Ảnh "${file.name}" vượt quá dung lượng tối đa 10MB.`);
        continue;
      }
      validFiles.push({ file, previewUrl: URL.createObjectURL(file) });
    }

    setPendingFiles((prev) => [...prev, ...validFiles]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removePendingFile = (index: number) => {
    setPendingFiles((prev) => {
      URL.revokeObjectURL(prev[index].previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  };

  const deleteExistingImage = (img: DestinationImage) => {
    if (!window.confirm('Bạn có chắc muốn xóa ảnh này khỏi sự kiện?')) return;
    run(async () => {
      await eventApi.deleteImage(img.id);
      setExistingImages((prev) => prev.filter((x) => x.id !== img.id));
      if (editing) {
        const updatedImages = editing.images.filter((x) => x.id !== img.id);
        setEditing({ ...editing, images: updatedImages });
        upsert({ ...editing, images: updatedImages });
      }
    }, 'Đã xóa ảnh thành công.');
  };

  const setEventStatus = (ev: EventItem, next: ContentStatus) =>
    run(async () => {
      upsert(await eventApi.setStatus(ev.id, next));
      refresh();
    }, next === 'APPROVED' ? `Đã duyệt "${ev.name}".` : `Đã từ chối "${ev.name}".`);

  const remove = (ev: EventItem) => {
    if (!window.confirm(`Xóa sự kiện "${ev.name}"?`)) return;
    run(async () => {
      await eventApi.remove(ev.id);
      setData((xs) => removeById(xs, ev.id));
      refresh();
    }, 'Đã xóa sự kiện.');
  };

  // DB (event) yêu cầu có địa điểm: điểm đến hoặc ghi chú
  const noLocation = !form.destinationId && !form.locationNote.trim();
  const badDates = form.endDate < form.startDate;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (noLocation || badDates) return;
    const input = {
      name: form.name.trim(),
      description: orUndefined(form.description),
      destinationId: form.destinationId ? Number(form.destinationId) : undefined,
      locationNote: orUndefined(form.locationNote),
      startDate: form.startDate,
      endDate: form.endDate,
      ticketPrice: Number(form.ticketPrice) || 0
    };
    const ok = await run(async () => {
      let saved: EventItem = editing ? await eventApi.update(editing.id, input) : await eventApi.create(input);

      // Upload ảnh mới nếu có
      if (pendingFiles.length > 0) {
        const uploadedImages = await eventApi.uploadImages(saved.id, pendingFiles.map((p) => p.file));
        saved = { ...saved, images: [...saved.images, ...uploadedImages] };
      }

      upsert(saved);
      refresh();
    }, editing ? 'Đã cập nhật sự kiện và hình ảnh.' : 'Đã thêm sự kiện và tải ảnh lên thành công.');
    if (ok) closeForm();
  };

  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Sự Kiện & Lễ Hội" breadcrumb="Lịch sự kiện Đà Nẵng" />

      <div className="p-6 md:p-8 space-y-6 max-w-7xl w-full mx-auto">
        <PageHeading title="Sự Kiện & Lễ Hội Thành Phố" description="Sự kiện đã duyệt được gợi ý vào lịch trình khi ngày đi của du khách trùng thời gian diễn ra" actionLabel="Thêm Sự Kiện Mới" onAction={() => openForm(null)} />

        <div className="flex flex-wrap items-center gap-3 bg-white p-4 rounded-2xl border border-[#e2e8f0] shadow-xs">
          <div className="relative min-w-[220px] flex-1 md:max-w-sm">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input type="search" placeholder="Tìm sự kiện, địa điểm..." value={search} onChange={(e) => setSearch(e.target.value)} className={searchInputClass} />
          </div>
          <select value={timelineFilter} onChange={(e) => setTimelineFilter(e.target.value as EventTimeline | 'ALL')} className={selectClass} aria-label="Lọc theo thời gian diễn ra">
            <option value="ALL">Tất cả</option>
            {(['HAPPENING', 'UPCOMING', 'ENDED'] as EventTimeline[]).map((t) => <option key={t} value={t}>{TIMELINE_LABEL[t]}</option>)}
          </select>
        </div>

        <AsyncContent loading={loading} error={error} data={data} onRetry={reload}>
          {() => {
            if (rows.length === 0) return <EmptyState icon={Calendar} title="Không có sự kiện nào phù hợp" />;
            const PAGE_SIZE = 9;
            const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
            const currentPage = Math.min(page, totalPages);
            const pagedRows = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
            return (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {pagedRows.map(({ ev, timeline }) => (
                  <div
                    key={ev.id}
                    onClick={() => setViewingId(ev.id)}
                    title="Bấm để xem chi tiết"
                    className={`bg-white rounded-2xl border overflow-hidden shadow-xs hover:border-[#006971]/40 transition-all flex flex-col cursor-pointer ${ev.status === 'PENDING' ? 'border-amber-300' : 'border-[#e2e8f0]'} ${timeline === 'ENDED' || ev.status === 'REJECTED' ? 'opacity-75' : ''}`}>
                    <div className="relative h-44 bg-gray-100">
                      {ev.images[0] ? <img src={ev.images[0].imageUrl} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center"><ImageOff className="w-8 h-8 text-gray-300" /></div>}
                      <span className={`absolute top-3 right-3 px-2.5 py-1 text-[11px] font-bold rounded-lg shadow-xs ${TIMELINE_STYLE[timeline]}`}>{TIMELINE_LABEL[timeline]}</span>
                    </div>

                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-extrabold text-base text-gray-900 line-clamp-2">{ev.name}</h3>
                          <StatusBadge status={ev.status} size="xs" />
                        </div>
                        {ev.description && <p className="text-xs text-gray-500 line-clamp-2">{ev.description}</p>}
                        <div className="space-y-1.5 pt-2 text-xs text-gray-600">
                          <p className="flex items-center gap-2"><Calendar className="w-3.5 h-3.5 text-[#006971] shrink-0" />{formatDate(ev.startDate)} — {formatDate(ev.endDate)}</p>
                          <p className="flex items-start gap-2">
                            <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                            <span>{ev.destination && <b className="text-[#006971]">{ev.destination.name}</b>}{ev.destination && ev.locationNote && ' · '}{ev.locationNote}</span>
                          </p>
                          <p className="flex items-center gap-2"><Ticket className="w-3.5 h-3.5 text-gray-400" /><b className="text-gray-800">{priceLabel(ev.ticketPrice)}</b></p>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-[#e2e8f0] flex items-center justify-between gap-2" onClick={(e) => e.stopPropagation()}>
                        {ev.status === 'PENDING' ? (
                          <div className="flex gap-1.5">
                            <button disabled={busy} onClick={() => setEventStatus(ev, 'APPROVED')} className="px-2.5 py-1.5 bg-[#006971] hover:bg-[#005258] text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"><CheckCircle2 className="w-3.5 h-3.5" /> Duyệt</button>
                            <button disabled={busy} onClick={() => setEventStatus(ev, 'REJECTED')} className="px-2.5 py-1.5 border border-rose-200 text-rose-600 hover:bg-rose-50 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"><XCircle className="w-3.5 h-3.5" /> Từ chối</button>
                          </div>
                        ) : <span />}
                        <div className="flex gap-1">
                          <button onClick={() => openForm(ev)} title="Chỉnh sửa" className="p-2 text-gray-500 hover:text-[#006971] hover:bg-[#f1f5f9] rounded-lg cursor-pointer"><Edit className="w-4 h-4" /></button>
                          <button onClick={() => remove(ev)} disabled={busy} title="Xóa" className="p-2 text-gray-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer disabled:opacity-50"><Trash2 className="w-4 h-4" /></button>
                        </div>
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
      </div>

      {viewing && !formOpen && (() => {
        const timeline = getTimeline(viewing);
        return (
          <Modal title={viewing.name} icon={Calendar} maxWidth="max-w-3xl" onClose={() => setViewingId(null)}>
            <div className="space-y-4">
              <ImageGallery key={viewing.id} images={viewing.images} />

              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={viewing.status} size="xs" />
                <span className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full ${TIMELINE_STYLE[timeline]}`}>{TIMELINE_LABEL[timeline]}</span>
              </div>

              <DetailGrid>
                <DetailRow label="Thời gian">
                  {formatDate(viewing.startDate)} — {formatDate(viewing.endDate)}
                </DetailRow>
                <DetailRow label="Giá vé">{priceLabel(viewing.ticketPrice)}</DetailRow>
                <DetailRow label="Điểm đến liên kết">
                  {viewing.destination ? (
                    <>
                      <span className="text-[#006971]">{viewing.destination.name}</span>
                      <span className="text-gray-500 font-normal"> · {viewing.destination.district}</span>
                    </>
                  ) : (
                    <span className="text-gray-500 font-normal">Không gắn điểm đến</span>
                  )}
                </DetailRow>
                <DetailRow label="Ngày tạo">{formatDate(viewing.createdAt)}</DetailRow>
                {viewing.locationNote && (
                  <DetailRow label="Địa điểm tổ chức" full>
                    {viewing.locationNote}
                  </DetailRow>
                )}
                <DetailRow label="Mô tả" full>
                  <p className="font-normal text-gray-700 whitespace-pre-line leading-relaxed">{viewing.description || '—'}</p>
                </DetailRow>
              </DetailGrid>
            </div>

            <DetailActions>
              {viewing.status === 'PENDING' && (
                <>
                  <button onClick={() => setEventStatus(viewing, 'APPROVED')} disabled={busy} className={`${detailButtonClass} text-emerald-700 bg-emerald-50 hover:bg-emerald-100`}>
                    <CheckCircle2 className="w-4 h-4" /> Duyệt
                  </button>
                  <button onClick={() => setEventStatus(viewing, 'REJECTED')} disabled={busy} className={`${detailButtonClass} text-rose-600 bg-white border border-rose-200 hover:bg-rose-50`}>
                    <XCircle className="w-4 h-4" /> Từ chối
                  </button>
                </>
              )}
              <button onClick={() => remove(viewing)} disabled={busy} className={`${detailButtonClass} text-red-600 bg-red-50 hover:bg-red-100`}>
                <Trash2 className="w-4 h-4" /> Xóa
              </button>
              <button onClick={() => openForm(viewing)} className={`${detailButtonClass} text-white bg-[#006971] hover:bg-[#005258]`}>
                <Edit className="w-4 h-4" /> Chỉnh sửa
              </button>
            </DetailActions>
          </Modal>
        );
      })()}

      {formOpen && (
        <Modal title={editing ? 'Chỉnh Sửa Sự Kiện' : 'Thêm Sự Kiện Mới'} icon={Calendar} maxWidth="max-w-xl" onClose={closeForm}>
          <form onSubmit={submit} className="space-y-3">
            <Field label="Tên sự kiện / lễ hội" required>
              <input type="text" required maxLength={150} value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="VD: Lễ hội Pháo hoa Quốc tế Đà Nẵng" className={inputClass} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Ngày bắt đầu" required><input type="date" required value={form.startDate} onChange={(e) => set({ startDate: e.target.value })} className={inputClass} /></Field>
              <Field label="Ngày kết thúc" required><input type="date" required min={form.startDate} value={form.endDate} onChange={(e) => set({ endDate: e.target.value })} className={`${inputClass} ${badDates ? 'border-rose-400' : ''}`} /></Field>
            </div>
            <div className={`p-3 rounded-xl border space-y-3 ${noLocation ? 'bg-rose-50/50 border-rose-200' : 'bg-[#e6f4f2]/50 border-[#006971]/20'}`}>
              <p className="text-xs font-bold text-[#006971]">Địa điểm tổ chức (chọn điểm đến, ghi chú, hoặc cả hai)</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="block text-xs font-semibold text-gray-700 mb-1">Tại điểm đến có sẵn</span>
                  <SearchSelect
                    value={form.destinationId}
                    onChange={(value) => set({ destinationId: value })}
                    options={destinationOptions}
                    placeholder="— Không gắn —"
                    searchPlaceholder="Gõ tên điểm đến hoặc quận..."
                    emptyLabel="— Không gắn —"
                  />
                </div>
                <Field label="Ghi chú địa điểm"><input type="text" maxLength={255} value={form.locationNote} onChange={(e) => set({ locationNote: e.target.value })} placeholder="VD: Công viên Biển Đông" className={inputClass} /></Field>
              </div>
              {noLocation && <p className="text-[11px] text-rose-600">Cần chọn điểm đến hoặc nhập ghi chú địa điểm.</p>}
            </div>
            <Field label="Giá vé (VNĐ, 0 = miễn phí)"><input type="number" min={0} value={form.ticketPrice} onChange={(e) => set({ ticketPrice: e.target.value })} className={inputClass} /></Field>
            <Field label="Mô tả chi tiết"><textarea rows={3} value={form.description} onChange={(e) => set({ description: e.target.value })} className={inputClass} /></Field>

            {/* Ảnh sự kiện (giống DestinationsPage) */}
            <div className="space-y-3">
              {existingImages.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold text-gray-700 mb-2">Ảnh đã lưu:</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                    {existingImages.map((img) => (
                      <div key={img.id} className="group relative aspect-square rounded-xl overflow-hidden border border-gray-200 bg-gray-50 shadow-xs">
                        <img src={getImageUrl(img)} alt="" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => deleteExistingImage(img)}
                          className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-black/60 text-white hover:bg-red-600 transition-colors cursor-pointer"
                          title="Xóa ảnh này"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {pendingFiles.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold text-emerald-700 mb-2">Ảnh mới chuẩn bị tải lên:</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                    {pendingFiles.map((p, idx) => (
                      <div key={idx} className="group relative aspect-square rounded-xl overflow-hidden border-2 border-emerald-500/50 bg-emerald-50/20 shadow-xs">
                        <img src={p.previewUrl} alt="" className="w-full h-full object-cover" />
                        <span className="absolute bottom-1 left-1 right-1 bg-black/70 text-white text-[9px] px-1 py-0.5 rounded truncate">{p.file.name}</span>
                        <button
                          type="button"
                          onClick={() => removePendingFile(idx)}
                          className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-black/60 text-white hover:bg-rose-600 transition-colors cursor-pointer"
                          title="Hủy ảnh này"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {existingImages.length + pendingFiles.length < 10 && (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-[#006971]/30 hover:border-[#006971] bg-[#e6f4f2]/30 hover:bg-[#e6f4f2]/60 rounded-2xl p-5 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2"
                >
                  <div className="w-10 h-10 rounded-full bg-[#006971]/10 text-[#006971] flex items-center justify-center">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-gray-800">
                      Bấm để chọn ảnh từ máy tính <span className="text-[#006971]">hoặc kéo thả vào đây</span>
                    </p>
                    <p className="text-[10px] text-gray-500 mt-0.5">Định dạng JPG, PNG, WebP (Tối đa 10MB mỗi ảnh)</p>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp,image/jpg"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                </div>
              )}
            </div>

            <ModalActions onCancel={closeForm} submitLabel={editing ? 'Lưu Thay Đổi & Tải Ảnh' : 'Tạo Sự Kiện & Tải Ảnh'} busy={busy} />
          </form>
        </Modal>
      )}
    </div>
  );
}
