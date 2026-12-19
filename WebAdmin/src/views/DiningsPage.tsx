'use client';

import React, { useMemo, useState, useRef } from 'react';
import Header from '@/components/Header';
import {
  Modal,
  Field,
  ModalActions,
  inputClass,
  PageHeading,
  searchInputClass,
  selectClass,
  StatusBadge,
  AsyncContent,
} from '@/components/ui';
import { useApi, upsertById, removeById, orUndefined, getImageUrl, getImageId, formatVND, formatDate } from '@/lib/utils';
import { ImageGallery, DetailGrid, DetailRow, DetailActions, detailButtonClass } from '@/components/DetailView';
import Pagination from '@/components/Pagination';
import { useAction, usePending } from '@/lib/context';
import {
  CONTENT_STATUS_LABEL,
  CONTENT_STATUSES,
  DISTRICTS,
  DINING_TYPES,
  DINING_TYPE_LABEL,
  type ContentStatus,
  type Dining,
  type DiningInput,
  type DestinationImage,
} from '@/lib/types';
import {
  Search,
  Utensils,
  Coffee,
  Edit,
  Trash2,
  Star,
  Compass,
  CheckCircle2,
  ImageOff,
  Upload,
  X,
  ImageIcon,
  Clock,
  ArrowUp,
  ArrowDown,
  ExternalLink,
} from 'lucide-react';
import { diningApi } from '@/lib/api';

const emptyForm = {
  name: '',
  type: DINING_TYPES[0] as string,
  address: '',
  district: DISTRICTS[0],
  dishes: '',
  priceMin: '35000',
  priceMax: '80000',
  openTime: '06:00',
  closeTime: '22:00',
  avgRating: '4.4',
  latitude: '16.0678',
  longitude: '108.2208',
  addressUrl: '',
  description: '',
  status: 'APPROVED' as ContentStatus,
};
type FormState = typeof emptyForm;

const toForm = (d: Dining): FormState => ({
  name: d.name,
  type: d.type || DINING_TYPES[0],
  address: d.address ?? '',
  district: d.district || DISTRICTS[0],
  dishes: d.dishes ?? '',
  priceMin: String(d.priceMin ?? 35000),
  priceMax: String(d.priceMax ?? 80000),
  openTime: d.openTime || '06:00',
  closeTime: d.closeTime || '22:00',
  avgRating: String(d.avgRating ?? 4.4),
  latitude: d.latitude?.toString() ?? '16.0678',
  longitude: d.longitude?.toString() ?? '108.2208',
  addressUrl: d.addressUrl ?? '',
  description: d.description ?? '',
  status: (d.status as ContentStatus) || 'APPROVED',
});

const toInput = (f: FormState): DiningInput => ({
  name: f.name.trim(),
  type: f.type,
  address: orUndefined(f.address),
  district: f.district,
  dishes: orUndefined(f.dishes),
  priceMin: Number(f.priceMin) || 0,
  priceMax: Number(f.priceMax) || 0,
  openTime: f.openTime || '06:00',
  closeTime: f.closeTime || '22:00',
  avgRating: f.avgRating ? Number(f.avgRating) : 4.4,
  latitude: f.latitude ? Number(f.latitude) : undefined,
  longitude: f.longitude ? Number(f.longitude) : undefined,
  addressUrl: orUndefined(f.addressUrl),
  description: orUndefined(f.description),
  status: f.status,
});

interface PendingUploadFile {
  file: File;
  previewUrl: string;
}

const PAGE_SIZE = 10;

function formatDiningPrice(d: Dining): string {
  const pMin = Number(d.priceMin ?? 0);
  const pMax = Number(d.priceMax ?? 0);
  if (pMin > 0 && pMax > 0 && pMax > pMin) {
    return `${formatVND(pMin)} – ${formatVND(pMax)}`;
  }
  if (pMin > 0) return formatVND(pMin);
  if (pMax > 0) return formatVND(pMax);
  return 'Tùy món';
}

export default function DiningsPage() {
  const { data, loading, error, reload, setData } = useApi(diningApi.listAll);

  const { refresh } = usePending();
  const { run, busy } = useAction();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [district, setDistrict] = useState('ALL');
  const [status, setStatus] = useState<ContentStatus | 'ALL'>('ALL');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  const [editing, setEditing] = useState<Dining | null>(null);
  const [viewingId, setViewingId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);

  // Quản lý ảnh trong form (upload vào bucket dinings_image)
  const [existingImages, setExistingImages] = useState<(string | DestinationImage)[]>([]);
  const [pendingFiles, setPendingFiles] = useState<PendingUploadFile[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return (data ?? [])
      .filter(
        (d) =>
          (typeFilter === 'ALL' || d.type === typeFilter) &&
          (district === 'ALL' || d.district === district) &&
          (status === 'ALL' || d.status === status) &&
          (d.name.toLowerCase().includes(q) ||
            (d.dishes ?? '').toLowerCase().includes(q) ||
            (d.address ?? '').toLowerCase().includes(q) ||
            (d.description ?? '').toLowerCase().includes(q) ||
            (d.district ?? '').toLowerCase().includes(q))
      )
      .sort((a, b) => (sortOrder === 'asc' ? a.id - b.id : b.id - a.id));
  }, [data, search, typeFilter, district, status, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * PAGE_SIZE;
  const paged = filtered.slice(pageStart, pageStart + PAGE_SIZE);
  const viewing = viewingId === null ? null : (data ?? []).find((d) => d.id === viewingId) ?? null;

  const upsert = (saved: Dining) => setData((xs) => upsertById(xs, saved));

  const cleanupPendingFiles = () => {
    pendingFiles.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setPendingFiles([]);
  };

  const openForm = (d: Dining | null) => {
    cleanupPendingFiles();
    setEditing(d);
    setForm(d ? toForm(d) : emptyForm);
    setExistingImages(d?.images ? [...d.images] : []);
    setFormOpen(true);
  };

  const closeForm = () => {
    cleanupPendingFiles();
    setFormOpen(false);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg', 'image/gif'];
    const validFiles: PendingUploadFile[] = [];

    const totalAllowed = 10 - (existingImages.length + pendingFiles.length);
    if (files.length > totalAllowed) {
      alert(`Bạn chỉ có thể chọn thêm tối đa ${Math.max(0, totalAllowed)} ảnh.`);
    }

    for (const file of files.slice(0, Math.max(0, totalAllowed))) {
      if (!allowedTypes.includes(file.type)) {
        alert(`File "${file.name}" không đúng định dạng. Chỉ chấp nhận JPG, PNG, WebP, GIF.`);
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        alert(`Ảnh "${file.name}" vượt quá giới hạn 10MB của bucket dinings_image.`);
        continue;
      }
      validFiles.push({
        file,
        previewUrl: URL.createObjectURL(file),
      });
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

  const deleteExistingImage = async (img: string | DestinationImage) => {
    const imgId = getImageId(img);
    if (!window.confirm('Bạn có chắc muốn xóa ảnh này khỏi địa điểm ẩm thực?')) return;

    if (imgId) {
      await run(async () => {
        await diningApi.deleteImage(imgId);
        setExistingImages((prev) => prev.filter((x) => getImageId(x) !== imgId));
        if (editing) {
          const updatedImages = (editing.images ?? []).filter((x) => getImageId(x) !== imgId);
          setEditing({ ...editing, images: updatedImages });
          upsert({ ...editing, images: updatedImages });
        }
      }, 'Đã xóa ảnh khỏi bucket dinings_image.');
    }
  };

  const approve = (d: Dining) =>
    run(async () => {
      upsert(await diningApi.setStatus(d.id, 'APPROVED'));
      refresh();
    }, `Đã duyệt "${d.name}".`);

  const remove = (d: Dining) => {
    if (!window.confirm(`Xóa địa điểm ẩm thực "${d.name}"?`)) return;
    run(async () => {
      await diningApi.remove(d.id);
      setData((xs) => removeById(xs, d.id));
      refresh();
    }, 'Đã xóa địa điểm ẩm thực.');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await run(async () => {
      let saved: Dining;
      if (!editing) {
        saved = await diningApi.create(toInput(form));
      } else {
        saved = await diningApi.update(editing.id, toInput(form));
      }

      if (pendingFiles.length > 0) {
        const filesToUpload = pendingFiles.map((p) => p.file);
        const uploadedImages = await diningApi.uploadImages(saved.id, filesToUpload);
        saved.images = [...(saved.images ?? []), ...uploadedImages];
      }

      upsert(saved);
    }, editing ? 'Đã cập nhật địa điểm ẩm thực và hình ảnh.' : 'Đã thêm địa điểm ẩm thực mới thành công.');

    if (ok) closeForm();
  };

  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Quản Lý Ẩm Thực" breadcrumb="Quán ăn địa phương, Nhà hàng & Cà phê" />

      <div className="p-6 md:p-8 space-y-6 max-w-7xl w-full mx-auto">
        <PageHeading
          title="Ẩm Thực"
          description="Quản lý danh sách quán ăn đặc sản, nhà hàng, cà phê & tiệm trà"
          actionLabel="Thêm Ẩm Thực"
          onAction={() => openForm(null)}
        />

        <div className="flex flex-wrap items-center gap-3 bg-white p-4 rounded-2xl border border-[#e2e8f0] shadow-xs">
          <div className="relative min-w-[220px] flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Tìm theo tên quán, món ăn đặc trưng, địa chỉ..."
              className={searchInputClass}
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
            className={selectClass}
            aria-label="Lọc loại hình ẩm thực"
          >
            <option value="ALL">Tất cả loại hình</option>
            {DINING_TYPES.map((t) => (
              <option key={t} value={t}>
                {DINING_TYPE_LABEL[t] || t}
              </option>
            ))}
          </select>

          <select
            value={district}
            onChange={(e) => { setDistrict(e.target.value); setPage(1); }}
            className={selectClass}
            aria-label="Lọc quận/huyện"
          >
            <option value="ALL">Tất cả quận/huyện</option>
            {DISTRICTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={status}
            onChange={(e) => { setStatus(e.target.value as ContentStatus | 'ALL'); setPage(1); }}
            className={selectClass}
            aria-label="Lọc trạng thái"
          >
            <option value="ALL">Tất cả trạng thái</option>
            {CONTENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {CONTENT_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>

        <AsyncContent loading={loading} error={error} data={data} onRetry={reload}>
          {() => (
            <div className="bg-white rounded-2xl border border-[#e2e8f0] shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#f8fafc] border-b border-[#e2e8f0] text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                      <th
                        onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                        className="py-3.5 pl-4 w-16 cursor-pointer hover:bg-[#e6f4f2] transition-colors select-none"
                        title={sortOrder === 'asc' ? 'Đang xếp cũ → mới, bấm để đổi' : 'Đang xếp mới → cũ, bấm để đổi'}
                      >
                        <div className="flex items-center gap-1 text-gray-700">
                          <span>STT</span>
                          {sortOrder === 'asc' ? (
                            <ArrowUp className="w-3.5 h-3.5 text-[#006971]" />
                          ) : (
                            <ArrowDown className="w-3.5 h-3.5 text-[#006971]" />
                          )}
                        </div>
                      </th>
                      <th className="py-3.5 px-3">Địa điểm ẩm thực</th>
                      <th className="py-3.5 px-3">Loại hình</th>
                      <th className="py-3.5 px-3">Khu vực</th>
                      <th className="py-3.5 px-3">Giờ mở cửa</th>
                      <th className="py-3.5 px-3">Mức giá / người</th>
                      <th className="py-3.5 px-3">Đánh giá</th>
                      <th className="py-3.5 px-3">Trạng thái</th>
                      <th className="py-3.5 pr-4 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-xs">
                    {filtered.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-gray-400 font-medium">
                          Không có địa điểm ẩm thực nào phù hợp.
                        </td>
                      </tr>
                    ) : (
                      paged.map((d, i) => {
                        const firstImgUrl = getImageUrl(d.images?.[0]);
                        const imageCount = d.images?.length ?? 0;

                        return (
                          <tr
                            key={d.id}
                            onClick={() => setViewingId(d.id)}
                            title="Bấm để xem chi tiết"
                            className="hover:bg-[#e6f4f2]/70 transition-colors cursor-pointer"
                          >
                            <td className="py-3 pl-4 font-mono font-bold text-gray-600 whitespace-nowrap">
                              {pageStart + i + 1}
                            </td>
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-3">
                                <div className="relative shrink-0">
                                  {firstImgUrl ? (
                                    <img
                                      src={firstImgUrl}
                                      alt=""
                                      className="w-12 h-12 rounded-xl object-cover border border-gray-200"
                                    />
                                  ) : (
                                    <div className="w-12 h-12 rounded-xl bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-400">
                                      <ImageOff className="w-4 h-4" />
                                    </div>
                                  )}
                                  {imageCount > 1 && (
                                    <span className="absolute -bottom-1 -right-1 bg-black/70 text-white text-[9px] font-bold px-1.5 py-0.2 rounded-full">
                                      +{imageCount - 1}
                                    </span>
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="font-bold text-gray-900 text-sm">{d.name}</p>
                                  <p className="text-[11px] text-gray-500 truncate max-w-[260px]">
                                    {d.dishes || d.address || d.description || '—'}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#e6f4f2] text-[#006971]">
                                {d.type === 'ca_phe' ? <Coffee className="w-3 h-3" /> : <Utensils className="w-3 h-3" />}
                                {DINING_TYPE_LABEL[d.type] || d.type}
                              </span>
                            </td>
                            <td className="py-3 px-3 font-semibold text-gray-700 whitespace-nowrap">
                              {d.district || '—'}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap text-gray-700 font-semibold">
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-amber-600" /> {d.openTime} – {d.closeTime}
                              </span>
                            </td>
                            <td className="py-3 px-3 font-bold text-[#006971] whitespace-nowrap">
                              {formatDiningPrice(d)}
                            </td>
                            <td className="py-3 px-3">
                              <span className="flex items-center gap-1 font-bold text-gray-900">
                                <Star className="w-3.5 h-3.5 fill-[#FFB347] text-[#FFB347]" />
                                {Number(d.avgRating ?? 4.4).toFixed(1)}
                              </span>
                            </td>
                            <td className="py-3 px-3">
                              <StatusBadge status={d.status} size="xs" />
                            </td>
                            <td className="py-3 pr-4" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center justify-end gap-1.5">
                                {d.status === 'PENDING' && (
                                  <button
                                    onClick={() => approve(d)}
                                    disabled={busy}
                                    title="Duyệt"
                                    className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-4 h-4" />
                                  </button>
                                )}
                                <button
                                  onClick={() => openForm(d)}
                                  title="Chỉnh sửa & Tải ảnh"
                                  className="p-1.5 text-gray-500 hover:text-[#006971] hover:bg-[#e6f4f2] rounded-lg cursor-pointer"
                                >
                                  <Edit className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => remove(d)}
                                  disabled={busy}
                                  title="Xóa"
                                  className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <div className="p-4 border-t border-gray-100 flex flex-col md:flex-row items-center justify-between gap-3">
                <p className="text-xs text-gray-500">
                  {filtered.length === 0 ? (
                    <>Không có địa điểm ẩm thực nào</>
                  ) : (
                    <>
                      Hiển thị <b>{pageStart + 1}–{pageStart + paged.length}</b> trong <b>{filtered.length}</b> địa điểm ẩm thực
                    </>
                  )}
                </p>
                <Pagination page={currentPage} totalPages={totalPages} onChange={setPage} />
              </div>
            </div>
          )}
        </AsyncContent>
      </div>

      {viewing && !formOpen && (
        <Modal title={viewing.name} icon={Utensils} maxWidth="max-w-3xl" onClose={() => setViewingId(null)}>
          <div className="space-y-4">
            <ImageGallery key={viewing.id} images={viewing.images} />

            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={viewing.status} size="xs" />
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#e6f4f2] text-[#006971]">
                {viewing.type === 'ca_phe' ? <Coffee className="w-3 h-3" /> : <Utensils className="w-3 h-3" />}
                {DINING_TYPE_LABEL[viewing.type] || viewing.type}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-gray-900">
                <Star className="w-3.5 h-3.5 fill-[#FFB347] text-[#FFB347]" /> {Number(viewing.avgRating ?? 0).toFixed(1)}
              </span>
            </div>

            <DetailGrid>
              <DetailRow label="Khoảng giá / người">
                <span className="text-[#006971]">{formatDiningPrice(viewing)}</span>
              </DetailRow>
              <DetailRow label="Giờ mở cửa">
                {viewing.openTime || '—'} – {viewing.closeTime || '—'}
              </DetailRow>
              <DetailRow label="Quận / Huyện">{viewing.district || '—'}</DetailRow>
              <DetailRow label="Bản đồ">
                <a
                  href={viewing.addressUrl || `https://www.google.com/maps?q=${viewing.latitude},${viewing.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[#006971] hover:underline"
                >
                  Mở Google Maps <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </DetailRow>
              <DetailRow label="Địa chỉ chi tiết" full>
                {viewing.address || '—'}
              </DetailRow>
              <DetailRow label="Món đặc trưng" full>
                {viewing.dishes ? (
                  <div className="flex flex-wrap gap-1.5">
                    {viewing.dishes
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .map((dish, idx) => (
                        <span key={idx} className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900">
                          🍽️ {dish}
                        </span>
                      ))}
                  </div>
                ) : (
                  '—'
                )}
              </DetailRow>
              <DetailRow label="Ngày tạo">{formatDate(viewing.createdAt)}</DetailRow>
              <DetailRow label="Mô tả" full>
                <p className="font-normal text-gray-700 whitespace-pre-line leading-relaxed">{viewing.description || '—'}</p>
              </DetailRow>
            </DetailGrid>
          </div>

          <DetailActions>
            {viewing.status === 'PENDING' && (
              <button onClick={() => approve(viewing)} disabled={busy} className={`${detailButtonClass} text-emerald-700 bg-emerald-50 hover:bg-emerald-100`}>
                <CheckCircle2 className="w-4 h-4" /> Duyệt
              </button>
            )}
            <button onClick={() => remove(viewing)} disabled={busy} className={`${detailButtonClass} text-red-600 bg-red-50 hover:bg-red-100`}>
              <Trash2 className="w-4 h-4" /> Xóa
            </button>
            <button onClick={() => openForm(viewing)} className={`${detailButtonClass} text-white bg-[#006971] hover:bg-[#005258]`}>
              <Edit className="w-4 h-4" /> Chỉnh sửa
            </button>
          </DetailActions>
        </Modal>
      )}

      {formOpen && (
        <Modal
          title={editing ? 'Chỉnh Sửa Địa Điểm Ẩm Thực & Hình Ảnh' : 'Thêm Địa Điểm Ẩm Thực Mới'}
          icon={Utensils}
          maxWidth="max-w-3xl"
          onClose={closeForm}
        >
          <form onSubmit={submit} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Tên quán ăn / nhà hàng / cà phê" required className="md:col-span-2">
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={form.name}
                  onChange={(e) => set({ name: e.target.value })}
                  placeholder="VD: Mì Quảng Bà Mua, Hải sản Bé Mặn..."
                  className={inputClass}
                />
              </Field>

              <Field label="Loại hình ẩm thực" required>
                <select
                  value={form.type}
                  onChange={(e) => set({ type: e.target.value })}
                  className={inputClass}
                >
                  {DINING_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {DINING_TYPE_LABEL[t] || t}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Quận / Huyện" required>
                <select
                  value={form.district}
                  onChange={(e) => set({ district: e.target.value })}
                  className={inputClass}
                >
                  {DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Địa chỉ chi tiết" className="md:col-span-2">
                <input
                  type="text"
                  maxLength={500}
                  value={form.address}
                  onChange={(e) => set({ address: e.target.value })}
                  placeholder="VD: 19 Trần Bình Trọng, Hải Châu, Đà Nẵng"
                  className={inputClass}
                />
              </Field>

              <Field label="Các món ăn / đồ uống đặc trưng (phân cách bằng dấu phẩy)" className="md:col-span-2">
                <input
                  type="text"
                  value={form.dishes}
                  onChange={(e) => set({ dishes: e.target.value })}
                  placeholder="VD: Mì Quảng ếch, mì Quảng gà ta, bánh tráng cuốn thịt heo"
                  className={inputClass}
                />
              </Field>

              <Field label="Giá tối thiểu / người (VND)">
                <input
                  type="number"
                  min={0}
                  step={5000}
                  value={form.priceMin}
                  onChange={(e) => set({ priceMin: e.target.value })}
                  className={inputClass}
                />
              </Field>

              <Field label="Giá tối đa / người (VND)">
                <input
                  type="number"
                  min={0}
                  step={5000}
                  value={form.priceMax}
                  onChange={(e) => set({ priceMax: e.target.value })}
                  className={inputClass}
                />
              </Field>

              <Field label="Giờ mở cửa (HH:mm)">
                <input
                  type="text"
                  value={form.openTime}
                  onChange={(e) => set({ openTime: e.target.value })}
                  placeholder="06:00"
                  className={inputClass}
                />
              </Field>

              <Field label="Giờ đóng cửa (HH:mm)">
                <input
                  type="text"
                  value={form.closeTime}
                  onChange={(e) => set({ closeTime: e.target.value })}
                  placeholder="22:00"
                  className={inputClass}
                />
              </Field>

              <Field label="Điểm đánh giá (0 - 5)">
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={5}
                  value={form.avgRating}
                  onChange={(e) => set({ avgRating: e.target.value })}
                  className={inputClass}
                />
              </Field>

              <Field label="Trạng thái kiểm duyệt">
                <select
                  value={form.status}
                  onChange={(e) => set({ status: e.target.value as ContentStatus })}
                  className={inputClass}
                >
                  {CONTENT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {CONTENT_STATUS_LABEL[s]}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Link Google Maps" className="md:col-span-2">
                <input
                  type="url"
                  value={form.addressUrl}
                  onChange={(e) => set({ addressUrl: e.target.value })}
                  placeholder="https://www.google.com/maps/search/?api=1&query=..."
                  className={inputClass}
                />
              </Field>

              <div className="md:col-span-2 p-3.5 rounded-xl bg-[#e6f4f2]/50 border border-[#006971]/20">
                <span className="font-bold text-xs text-[#006971] flex items-center gap-1.5 mb-2">
                  <Compass className="w-4 h-4" /> Tọa độ GPS
                </span>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Vĩ độ (Latitude)">
                    <input
                      type="number"
                      step="any"
                      value={form.latitude}
                      onChange={(e) => set({ latitude: e.target.value })}
                      className={`${inputClass} font-mono`}
                    />
                  </Field>
                  <Field label="Kinh độ (Longitude)">
                    <input
                      type="number"
                      step="any"
                      value={form.longitude}
                      onChange={(e) => set({ longitude: e.target.value })}
                      className={`${inputClass} font-mono`}
                    />
                  </Field>
                </div>
              </div>

              <Field label="Mô tả chi tiết" className="md:col-span-2">
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => set({ description: e.target.value })}
                  placeholder="Giới thiệu hương vị đặc trưng, không gian và lưu ý khi ghé quán..."
                  className={inputClass}
                />
              </Field>
            </div>

            {/* Khu vực tải ảnh lên bucket dinings_image */}
            <div className="pt-4 border-t border-[#e2e8f0] space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-[#006971]" /> Hình ảnh ẩm thực (Bucket: dinings_image)
                  </h4>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Ảnh tải lên sẽ được lưu trực tiếp vào Supabase Storage bucket <b>dinings_image</b> (Tối đa 10MB/ảnh)
                  </p>
                </div>
                <span className="text-xs font-semibold text-gray-500">
                  {existingImages.length + pendingFiles.length} / 10 ảnh
                </span>
              </div>

              {existingImages.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold text-gray-700 mb-2">Ảnh đã lưu:</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                    {existingImages.map((img, idx) => {
                      const url = getImageUrl(img);
                      return (
                        <div
                          key={idx}
                          className="group relative aspect-square rounded-xl overflow-hidden border border-gray-200 bg-gray-50 shadow-xs"
                        >
                          <img src={url} alt="" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => deleteExistingImage(img)}
                            className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-black/60 text-white hover:bg-red-600 transition-colors cursor-pointer"
                            title="Xóa ảnh này"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {pendingFiles.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold text-emerald-700 mb-2">Ảnh mới chuẩn bị tải lên:</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                    {pendingFiles.map((p, idx) => (
                      <div
                        key={idx}
                        className="group relative aspect-square rounded-xl overflow-hidden border-2 border-emerald-500/50 bg-emerald-50/20 shadow-xs"
                      >
                        <img src={p.previewUrl} alt="" className="w-full h-full object-cover" />
                        <span className="absolute bottom-1 left-1 right-1 bg-black/70 text-white text-[9px] px-1 py-0.5 rounded truncate">
                          {p.file.name}
                        </span>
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
                      Bấm để chọn ảnh từ máy tính <span className="text-[#006971]">tải lên bucket dinings_image</span>
                    </p>
                    <p className="text-[10px] text-gray-500 mt-0.5">
                      Định dạng JPG, PNG, WebP (Tối đa 10MB mỗi ảnh)
                    </p>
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

            <ModalActions
              onCancel={closeForm}
              submitLabel={editing ? 'Lưu Thay Đổi & Tải Ảnh' : 'Tạo Ẩm Thực & Tải Ảnh'}
              busy={busy}
            />
          </form>
        </Modal>
      )}
    </div>
  );
}
