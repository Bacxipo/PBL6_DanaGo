'use client';

import React, { useEffect, useState } from 'react';
import { Heart, MapPin } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  addFavorite,
  getFavoriteIdsCached,
  removeFavorite,
  updateFavoriteIdsCache,
} from '@/lib/favorite-api';
import FormattedPostContent from './FormattedPostContent';

export default function ContentPost({ post, onHashtagClick }) {
  const router = useRouter();
  const destinationId = Number(post?.destinationId ?? post?.destination?.id);
  const hasDestinationId = Number.isSafeInteger(destinationId) && destinationId > 0;
  const locationName = post?.location || post?.destination?.name;

  const [isFavorited, setIsFavorited] = useState(false);
  const [favSaving, setFavSaving] = useState(false);

  useEffect(() => {
    if (!hasDestinationId) return;
    let active = true;

    const syncFavorite = async () => {
      const token = localStorage.getItem('accessToken');
      if (!token) {
        if (active) setIsFavorited(false);
        return;
      }
      try {
        const ids = await getFavoriteIdsCached(token);
        if (active && token === localStorage.getItem('accessToken')) {
          setIsFavorited(ids.has(destinationId));
        }
      } catch {
        // ignore silent background sync error
      }
    };

    const onFavoritesChanged = (event) => {
      if (event?.detail?.destinationId === destinationId) {
        setIsFavorited(Boolean(event.detail.isFavorited));
      }
    };

    const onStorage = (event) => {
      if (event.key === 'accessToken' || event.key === null) syncFavorite();
    };

    syncFavorite();
    window.addEventListener('auth-changed', syncFavorite);
    window.addEventListener('storage', onStorage);
    window.addEventListener('favorites-changed', onFavoritesChanged);
    return () => {
      active = false;
      window.removeEventListener('auth-changed', syncFavorite);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('favorites-changed', onFavoritesChanged);
    };
  }, [destinationId, hasDestinationId]);

  const handleToggleFavorite = async () => {
    if (!hasDestinationId || favSaving) return;
    const token = localStorage.getItem('accessToken');
    if (!token) {
      router.push('/login');
      return;
    }

    setFavSaving(true);
    try {
      if (isFavorited) {
        await removeFavorite(destinationId, token);
        setIsFavorited(false);
        updateFavoriteIdsCache(destinationId, false, token);
      } else {
        await addFavorite(destinationId, token);
        setIsFavorited(true);
        updateFavoriteIdsCache(destinationId, true, token);
      }
    } catch {
      // keep previous state on error
    } finally {
      setFavSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Nội dung bài viết (hỗ trợ H1/H2, xuống dòng và #hashtag in đậm) */}
      {post?.content && <FormattedPostContent content={post.content} onHashtagClick={onHashtagClick} />}

      {/* Badge/link địa điểm check-in và icon yêu thích */}
      {locationName && (
        <div className="flex flex-wrap items-center gap-2">
          {hasDestinationId ? (
            <Link
              href={`/explore/place/${destinationId}`}
              className="inline-flex items-center gap-1.5 bg-teal-50 border border-teal-100 text-[#006971] px-3 py-1 rounded-full text-xs font-semibold hover:bg-teal-100/70 transition"
            >
              <MapPin className="w-3.5 h-3.5 text-[#006971]" />
              <span>{locationName}</span>
            </Link>
          ) : (
            <div className="inline-flex items-center gap-1.5 bg-teal-50 border border-teal-100 text-[#006971] px-3 py-1 rounded-full text-xs font-semibold">
              <MapPin className="w-3.5 h-3.5 text-[#006971]" />
              <span>{locationName}</span>
            </div>
          )}

          {hasDestinationId && (
            <button
              type="button"
              onClick={handleToggleFavorite}
              disabled={favSaving}
              aria-label={isFavorited ? 'Bỏ khỏi địa điểm yêu thích' : 'Thêm vào địa điểm yêu thích'}
              aria-pressed={isFavorited}
              title={isFavorited ? 'Đã lưu vào địa điểm yêu thích' : 'Thêm vào địa điểm yêu thích'}
              className={`inline-flex items-center justify-center rounded-full border p-1.5 transition cursor-pointer disabled:opacity-50 ${
                isFavorited
                  ? 'border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100/70'
                  : 'border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-500'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${isFavorited ? 'fill-rose-500 text-rose-500' : ''}`} />
            </button>
          )}
        </div>
      )}

      {/* Ảnh đính kèm nếu có */}
      {post.images?.length > 0 && (
        <div>
          <div
            className="flex w-full overflow-x-auto snap-x snap-mandatory rounded-2xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            aria-label="Ảnh bài viết"
            tabIndex={0}
          >
            {post.images.map((url, index) => (
              <div
                key={`${url}-${index}`}
                className="relative w-full shrink-0 snap-center snap-always h-64 sm:h-96 overflow-hidden bg-gray-100"
              >
                <Image
                  src={url}
                  alt={`Ảnh bài viết ${index + 1}`}
                  fill
                  sizes="(max-width: 768px) 100vw, 650px"
                  className="object-contain"
                  draggable={false}
                />

                {post.images.length > 1 && (
                  <span
                    className="
                absolute right-3 top-3
                rounded-full bg-black/60
                px-3 py-1 text-xs font-medium text-white
              "
                  >
                    {index + 1}/{post.images.length}
                  </span>
                )}
              </div>
            ))}
          </div>

          {post.images.length > 1 && (
            <p className="mt-2 text-center text-xs text-gray-400">
              Vuốt ngang để xem thêm ảnh
            </p>
          )}
        </div>
      )}
    </div>
  );
}
