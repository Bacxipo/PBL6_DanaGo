'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Grid3X3, HelpCircle, Image as ImageIcon, MessageSquareText, X } from 'lucide-react';
import StandardPostCard from './StandardPostCard';

function isQuestionPost(post) {
  const raw = post?.postType || post?.type;
  return raw === 'QUESTION' || raw === 'hoi-dap';
}

function extractPostImages(posts) {
  const items = [];
  posts.forEach((post) => {
    const imgs = Array.isArray(post?.images) ? post.images : [];
    imgs.forEach((img, idx) => {
      const url = typeof img === 'string' ? img : img?.imageUrl;
      if (url) {
        items.push({
          key: `${post.id}-${idx}`,
          url,
          postId: post.id,
          caption: post.content || '',
        });
      }
    });
  });
  return items;
}

export default function ProfilePostsTabs({
  posts = [],
  currentUserId,
  isCurrentUser = false,
  onDeleted,
  onUpdated,
  postRefs,
  highlightedPostId,
}) {
  const [activeTab, setActiveTab] = useState('posts'); // 'posts' | 'images' | 'questions'
  const [previewImage, setPreviewImage] = useState(null);

  const allImages = useMemo(() => extractPostImages(posts), [posts]);
  const questionPosts = useMemo(() => posts.filter(isQuestionPost), [posts]);

  const tabs = [
    { id: 'posts', label: `Bài viết (${posts.length})`, icon: MessageSquareText },
    { id: 'images', label: `Hình ảnh (${allImages.length})`, icon: ImageIcon },
    { id: 'questions', label: `Hỏi đáp (${questionPosts.length})`, icon: HelpCircle },
  ];

  const renderPostList = (list, emptyContent) => {
    if (list.length === 0) return emptyContent;
    return (
      <div className="space-y-4">
        {list.map((post) => (
          <div
            key={post.id}
            ref={
              postRefs
                ? (el) => {
                    postRefs.current[post.id] = el;
                  }
                : undefined
            }
            className={`rounded-2xl transition-shadow duration-500 ${
              highlightedPostId === Number(post.id)
                ? 'ring-4 ring-teal-300 ring-offset-2'
                : ''
            }`}
          >
            <StandardPostCard
              post={post}
              currentUserId={currentUserId}
              onDeleted={onDeleted}
              onUpdated={onUpdated}
            />
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="w-full">
      {/* Thanh tab ngang giống App: Bài viết | Hình ảnh | Hỏi đáp */}
      <div className="flex border-b border-gray-200 mb-5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 flex items-center justify-center gap-2 py-3 px-3 text-sm font-bold border-b-2 transition cursor-pointer ${
                isActive
                  ? 'border-[#006971] text-[#006971]'
                  : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}
            >
              <Icon size={16} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Bài viết */}
      {activeTab === 'posts' &&
        renderPostList(
          posts,
          <div className="flex flex-col items-center py-16 gap-3 text-gray-500">
            <Grid3X3 size={48} />
            <p>
              {isCurrentUser
                ? 'Bạn chưa có bài viết nào.'
                : 'Tài khoản này chưa có bài viết công khai.'}
            </p>
            {isCurrentUser && (
              <Link href="/community" className="text-[#006971] underline">
                Đăng bài viết đầu tiên
              </Link>
            )}
          </div>,
        )}

      {/* Tab 2: Hình ảnh */}
      {activeTab === 'images' &&
        (allImages.length === 0 ? (
          <div className="py-16 text-center text-sm text-gray-500">
            Chưa có hình ảnh nào được tải lên
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {allImages.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setPreviewImage(item)}
                className="group relative aspect-square overflow-hidden rounded-xl bg-slate-100 cursor-pointer"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.url}
                  alt={item.caption || 'Ảnh bài viết'}
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                />
              </button>
            ))}
          </div>
        ))}

      {/* Tab 3: Hỏi đáp */}
      {activeTab === 'questions' &&
        renderPostList(
          questionPosts,
          <div className="py-16 text-center text-sm text-gray-500">
            {isCurrentUser
              ? 'Bạn chưa có câu hỏi nào.'
              : 'Chưa có câu hỏi nào từ tác giả này'}
          </div>,
        )}

      {/* Lightbox xem ảnh lớn */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewImage(null)}
        >
          <button
            type="button"
            onClick={() => setPreviewImage(null)}
            aria-label="Đóng ảnh"
            className="absolute top-4 right-4 rounded-full bg-black/60 p-2 text-white hover:bg-black cursor-pointer"
          >
            <X size={22} />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewImage.url}
            alt={previewImage.caption || 'Ảnh bài viết'}
            className="max-h-[85vh] max-w-[92vw] rounded-xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
