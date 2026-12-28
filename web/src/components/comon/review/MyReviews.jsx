'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { MapPin, Pencil, Star, Trash2 } from 'lucide-react';
import Rating from '../ui/Rating';
import { getDestinations } from '@/lib/destination-api';
import { deleteReview, getMyReviews, updateReview } from '@/lib/review-api';

export default function MyReviews() {
  const [reviews, setReviews] = useState([]);
  const [destLookup, setDestLookup] = useState({});
  const [filter, setFilter] = useState('ALL');
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const items = await getMyReviews(token);
      setReviews(items);

      const missingMeta = items.some(
        (item) => !item.destination?.name || !item.destination?.imageUrl,
      );
      if (missingMeta && items.length > 0) {
        try {
          const allDestinations = await getDestinations({ status: 'APPROVED' });
          const nextMap = {};
          for (const d of allDestinations) {
            nextMap[Number(d.id)] = {
              name: d.name,
              district: d.district,
              imageUrl: d.img || null,
            };
          }
          setDestLookup(nextMap);
        } catch {
          // keep fallback if destinations lookup fails
        }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thể tải đánh giá.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function remove(review) {
    if (!window.confirm('Bạn có chắc muốn xóa đánh giá này?')) return;
    const token = localStorage.getItem('accessToken');
    if (!token) return;
    await deleteReview(review.id, token);
    setReviews((current) => current.filter((item) => item.id !== review.id));
  }

  async function save(event) {
    event.preventDefault();
    const token = localStorage.getItem('accessToken');
    if (!token || !editing) return;
    const updated = await updateReview(
      editing.id,
      { rating: editing.rating, comment: editing.comment },
      token,
    );
    setReviews((current) =>
      current.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)),
    );
    setEditing(null);
  }

  const visible = reviews.filter(
    (review) =>
      filter === 'ALL' ||
      (filter === 'IMAGE'
        ? review.images?.length > 0
        : review.rating === Number(filter)),
  );

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h3 className="text-xl font-bold text-gray-800">Đánh giá của tôi</h3>
        <p className="text-sm text-gray-500">Quản lý những đánh giá bạn đã đăng.</p>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {[
          ['ALL', 'Tất cả'],
          ['5', '5 sao'],
          ['4', '4 sao'],
          ['IMAGE', 'Có hình ảnh'],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold cursor-pointer ${
              filter === key
                ? 'bg-[#006971] text-white'
                : 'bg-white text-slate-600 ring-1 ring-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <p role="status">Đang tải đánh giá...</p>
      ) : error ? (
        <p role="alert" className="text-red-600">
          {error}
        </p>
      ) : visible.length === 0 ? (
        <p className="rounded-xl bg-slate-50 p-8 text-center text-slate-500">
          Chưa có đánh giá phù hợp.
        </p>
      ) : (
        <div className="space-y-3">
          {visible.map((review) => {
            const fallbackDest = destLookup[Number(review.destinationId)];
            const destName =
              review.destination?.name ||
              fallbackDest?.name ||
              `Địa điểm #${review.destinationId}`;
            const destImage =
              review.destination?.imageUrl || fallbackDest?.imageUrl || null;
            const destHref = `/explore/place/${review.destinationId}`;

            return (
              <article
                key={review.id}
                className="rounded-2xl border border-slate-200 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Link
                      href={destHref}
                      className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-teal-50/70 flex items-center justify-center"
                    >
                      {destImage ? (
                        <Image
                          src={destImage}
                          alt={destName}
                          fill
                          unoptimized
                          sizes="48px"
                          className="object-cover"
                        />
                      ) : (
                        <MapPin className="h-5 w-5 text-[#006971]" />
                      )}
                    </Link>

                    <div className="min-w-0">
                      <Link
                        href={destHref}
                        className="block truncate font-bold text-[#006971] hover:underline"
                      >
                        {destName}
                      </Link>
                      <Rating rating={review.rating} />
                    </div>
                  </div>

                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing({ ...review })}
                      aria-label="Sửa đánh giá"
                      className="text-slate-500 hover:text-[#006971] cursor-pointer"
                    >
                      <Pencil size={17} />
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(review)}
                      aria-label="Xóa đánh giá"
                      className="text-slate-500 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                </div>

                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {review.comment || 'Không có nội dung.'}
                </p>

                {review.images?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {review.images.map((image) => (
                      <Image
                        key={image.id || image.imageUrl}
                        src={image.imageUrl}
                        alt="Ảnh đánh giá"
                        width={64}
                        height={64}
                        unoptimized
                        className="h-16 w-16 rounded-lg object-cover"
                      />
                    ))}
                  </div>
                )}

                <p className="mt-3 text-xs text-slate-400">
                  {new Date(review.createdAt).toLocaleDateString('vi-VN')}
                </p>
              </article>
            );
          })}
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={save}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6"
          >
            <h4 className="text-lg font-bold">Sửa đánh giá</h4>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() =>
                    setEditing((value) => ({ ...value, rating: star }))
                  }
                  className="cursor-pointer"
                >
                  <Star
                    size={25}
                    className={
                      star <= editing.rating
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-300'
                    }
                  />
                </button>
              ))}
            </div>
            <textarea
              value={editing.comment || ''}
              onChange={(event) =>
                setEditing((value) => ({ ...value, comment: event.target.value }))
              }
              rows={4}
              className="w-full rounded-xl border border-slate-300 p-3"
              required
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-xl bg-slate-100 px-4 py-2 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#006971] px-4 py-2 font-semibold text-white cursor-pointer"
              >
                Lưu
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
