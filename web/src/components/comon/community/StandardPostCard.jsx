'use client';

import React, { useEffect, useState } from 'react';
import { MoreVertical, Heart, MessageCircle, Store, HelpCircle, CheckCircle2, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import ContentPost from './ContentPost';
import NewPlacePost from './NewPlacePost';
import PostCommentSection from './PostCommentSection';
import EditPostForm from './EditPostForm';
import UserAvatar from '@/components/comon/ui/UserAvatar';

import { toggleFeedLike, deleteFeedPost, updateFeedPost, getFeedPostReactions, } from '@/lib/feed-api';

const REACTIONS = [
  { type: 'LIKE', emoji: '👍', label: 'Thích', color: 'text-[#006971]' },
  { type: 'LOVE', emoji: '❤️', label: 'Yêu thích', color: 'text-rose-500' },
  { type: 'HAHA', emoji: '😆', label: 'Haha', color: 'text-amber-500' },
  { type: 'WOW', emoji: '😮', label: 'Wow', color: 'text-amber-500' },
  { type: 'SAD', emoji: '😢', label: 'Buồn', color: 'text-amber-600' },
  { type: 'ANGRY', emoji: '😡', label: 'Phẫn nộ', color: 'text-orange-600' },
];

const REACTION_MAP = Object.fromEntries(REACTIONS.map((r) => [r.type, r]));

export default function StandardPostCard({ post, currentUserId, onDeleted, onUpdated, onHashtagClick }) {
  const router = useRouter();
  const [isLiked, setIsLiked] = useState(post?.isLiked || false);
  const [acceptedCommentId, setAcceptedCommentId] = useState(post?.acceptedCommentId ?? null);
  const [myReaction, setMyReaction] = useState(
    post?.myReaction || (post?.isLiked ? 'LIKE' : null),
  );
  const [reactionCounts, setReactionCounts] = useState(post?.reactionCounts || {});
  const [likesCount, setLikesCount] = useState(post?.likes || 0);
  const [showReactions, setShowReactions] = useState(false);
  const hoverTimerRef = React.useRef(null);
  const [reactionsModalOpen, setReactionsModalOpen] = useState(false);
  const [reactionUsers, setReactionUsers] = useState([]);
  const [reactionTab, setReactionTab] = useState('ALL');
  const [reactionsLoading, setReactionsLoading] = useState(false);
  const [reactionsError, setReactionsError] = useState('');

  const [isLiking, setIsLiking] = useState(false);
  const [likeError, setLikeError] = useState('');
  const [isLoggedIn, setIsLoggedIn] = useState(null);

  useEffect(() => {
    const syncAuth = () => {
      setIsLoggedIn(Boolean(localStorage.getItem('accessToken')));
      setLikeError('');
    };
    syncAuth();
    window.addEventListener('auth-changed', syncAuth);
    return () => window.removeEventListener('auth-changed', syncAuth);
  }, []);

  const [commentsCount, setCommentsCount] = useState(
    post?.commentsCount ?? 0
  );

  const [isDeleting, setIsDeleting] = useState(false);
  const [actionError, setActionError] = useState('');

  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const isOwner = currentUserId === post.userId;
  const canInteract = post.status === 'APPROVED';
  const statusBadge = {
    PENDING: { label: 'Chờ duyệt', color: 'bg-amber-50 text-amber-700' },
    APPROVED: { label: 'Đã duyệt', color: 'bg-emerald-50 text-emerald-700' },
    REJECTED: { label: 'Bị từ chối', color: 'bg-red-50 text-red-700' },
  }[post.status];

  const [showComments, setShowComments] = useState(false);

  const toggleComments = () => {
    if (!canInteract) return;
    setLikeError('');
    setShowComments((previous) => !previous);
  };

  const rawPostType = post?.postType || post?.type || 'trai-nghiem';

  const postType = {
    NORMAL: 'trai-nghiem',
    QUESTION: 'hoi-dap',
    NEW_DESTINATION: 'dia-diem-moi',
  }[rawPostType] || rawPostType;

  const toggleLike = async (reactionType) => {
    if (isLiking || !canInteract) return;

    setLikeError('');
    setShowReactions(false);

    const token = localStorage.getItem('accessToken');

    if (!token) {
      setIsLoggedIn(false);
      router.push('/login');
      return;
    }

    setIsLiking(true);

    try {
      const targetType = reactionType || (myReaction ? myReaction : 'LIKE');
      const result = await toggleFeedLike(post.id, token, targetType);

      setIsLiked(Boolean(result.liked));
      setMyReaction(result.myReaction ?? null);
      if (result.reactionCounts) setReactionCounts(result.reactionCounts);
      if (typeof result.totalLikes === 'number') {
        setLikesCount(result.totalLikes);
      }
    } catch (error) {
      setLikeError(
        error instanceof Error
          ? error.message
          : 'Không thể cập nhật cảm xúc.'
      );
    } finally {
      setIsLiking(false);
    }
  };

  const openReactionsModal = async () => {
    if (!canInteract || likesCount <= 0) return;
    setReactionsModalOpen(true);
    setReactionTab('ALL');
    setReactionsLoading(true);
    setReactionsError('');
    try {
      const token = localStorage.getItem('accessToken');
      const list = await getFeedPostReactions(post.id, token);
      setReactionUsers(list);
    } catch (error) {
      setReactionsError(
        error instanceof Error ? error.message : 'Không thể tải danh sách cảm xúc.',
      );
    } finally {
      setReactionsLoading(false);
    }
  };

  const openReactionBar = () => {
    if (!canInteract) return;
    clearTimeout(hoverTimerRef.current);
    setShowReactions(true);
  };

  const closeReactionBar = () => {
    clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = setTimeout(() => setShowReactions(false), 180);
  };

  const topReactionEmojis = REACTIONS.filter((r) => (reactionCounts?.[r.type] ?? 0) > 0)
    .sort((a, b) => (reactionCounts?.[b.type] ?? 0) - (reactionCounts?.[a.type] ?? 0))
    .slice(0, 3);
  const activeReaction = myReaction ? REACTION_MAP[myReaction] : null;

  const renderAvatar = () => (
    <UserAvatar user={{ avatarUrl: post?.user?.avatar, fullName: post?.user?.name }} size={40} />
  );

  const handleDelete = async () => {
    if (isDeleting) return;

    const confirmed = window.confirm(
      'Bạn có chắc muốn xóa bài viết này?'
    );

    if (!confirmed) return;

    setActionError('');

    const token = localStorage.getItem('accessToken');

    if (!token) {
      setActionError('Bạn cần đăng nhập.');
      return;
    }

    setIsDeleting(true);

    try {
      await deleteFeedPost(post.id, token);
      onDeleted?.(post.id);
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : 'Không thể xóa bài viết.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const openEdit = () => {
    setEditContent(post.content);
    setActionError('');
    setIsEditing(true);
  };

  const handleSave = async (event) => {
    event.preventDefault();

    const content = editContent.trim();

    if (!content || isSaving || isDeleting) return;

    setActionError('');

    const token = localStorage.getItem('accessToken');

    if (!token) {
      setActionError('Bạn cần đăng nhập để chỉnh sửa bài viết.');
      return;
    }

    setIsSaving(true);

    try {
      const updatedPost = await updateFeedPost(
        post.id,
        content,
        token
      );

      onUpdated?.(updatedPost);
      setIsEditing(false);
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : 'Không thể cập nhật bài viết.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className={`mb-6 space-y-4 rounded-3xl border p-5 shadow-[0_4px_24px_-16px_rgba(7,61,70,0.2)] transition-shadow hover:shadow-md ${
        postType === 'hoi-dap'
          ? 'border-amber-200/90 bg-gradient-to-b from-amber-50/40 to-white'
          : 'border-slate-200/70 bg-white'
      }`}
    >

      {/* ================= 1. HEADER ================= */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <Link href={`/personal/${post.userId}`} aria-label={`Xem trang cá nhân của ${post?.user?.name || 'tác giả'}`}>
            {renderAvatar()}
          </Link>
          <div>
            <h4 className="font-bold text-gray-900 text-base leading-tight">
              <Link href={`/personal/${post.userId}`} className="hover:text-[#006971] hover:underline">
                {post?.user?.name || 'Người dùng'}
              </Link>
            </h4>
            <span className="text-xs text-gray-400 font-normal">
              {post?.date || 'Vừa xong'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isOwner && statusBadge && (
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadge.color}`}>
              {statusBadge.label}
            </span>
          )}
          {postType === 'trai-nghiem' && (
            <span className="text-xs font-semibold text-[#006971]">
              Trải nghiệm
            </span>
          )}

          {postType === 'hoi-dap' && (
            <div className="flex items-center gap-1.5">
              {acceptedCommentId && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-full border border-emerald-200">
                  <CheckCircle2 size={12} />
                  Đã giải đáp
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-amber-100 text-amber-800 px-2.5 py-1 rounded-full border border-amber-200">
                <HelpCircle size={12} />
                Hỏi đáp cộng đồng
              </span>
            </div>
          )}

          {postType === 'dia-diem-moi' && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded-full border border-emerald-200">
              <Store size={12} />
              Địa điểm mới
            </span>
          )}

          {isOwner && (
            <details className="relative">
              <summary
                aria-label="Tùy chọn bài viết"
                className="list-none cursor-pointer p-1 text-gray-400 hover:text-gray-600"
              >
                <MoreVertical className="w-4 h-4" />
              </summary>

              <div className="absolute right-0 top-full z-20 mt-2 w-48 rounded-xl border border-gray-100 bg-white p-1 shadow-lg">
                <button
                  type="button"
                  onClick={openEdit}
                  disabled={isDeleting || isSaving}
                  className="w-full rounded-lg px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  Chỉnh sửa bài viết
                </button>

                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={isDeleting || isSaving}
                  className="w-full rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
                >
                  {isDeleting ? 'Đang xóa...' : 'Xóa bài viết'}
                </button>
              </div>
            </details>
          )}
        </div>
      </div>

      {actionError && !isEditing && (
        <p role="alert" className="text-sm text-red-600">
          {actionError}
        </p>
      )}

      {isEditing && (
        <EditPostForm
          images={post.images}
          postId={post.id}
          content={editContent}
          onContentChange={setEditContent}
          onSubmit={handleSave}
          onCancel={() => {
            setIsEditing(false);
            setActionError('');
          }}
          isSaving={isSaving}
          isDeleting={isDeleting}
          error={actionError}
        />
      )}

      {/* ================= 2. NỘI DUNG ================= */}
      {postType === 'dia-diem-moi' ? (
        <NewPlacePost post={post} onHashtagClick={onHashtagClick} />
      ) : (
        <ContentPost post={post} onHashtagClick={onHashtagClick} />
      )}

      {/* ================= 3. THỐNG KÊ (YÊU THÍCH - BÌNH LUẬN) ================= */}
      <div className="flex items-center justify-between text-xs text-gray-500 font-medium px-1 pt-1">
        <button
          type="button"
          onClick={openReactionsModal}
          disabled={!canInteract || likesCount <= 0}
          className="inline-flex items-center gap-1.5 hover:underline hover:text-[#006971] disabled:hover:no-underline disabled:hover:text-gray-500 disabled:cursor-default cursor-pointer"
        >
          {topReactionEmojis.length > 0 && (
            <span className="inline-flex items-center -space-x-1">
              {topReactionEmojis.map((r) => (
                <span key={r.type} className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-xs ring-2 ring-white">
                  {r.emoji}
                </span>
              ))}
            </span>
          )}
          <span>{likesCount} cảm xúc</span>
        </button>
        <button
          type="button"
          onClick={toggleComments}
          disabled={!canInteract}
          className="hover:underline hover:text-[#006971] cursor-pointer"
        >
          {postType === 'hoi-dap'
            ? (commentsCount === 0 ? 'Chưa có câu trả lời' : `${commentsCount} câu trả lời`)
            : `${commentsCount} bình luận`}
        </button>
      </div>

      {/* ================= 4. HÀNG NÚT HÀNH ĐỘNG ================= */}
      <div className="border-t border-gray-100 pt-3 flex items-center justify-around text-gray-600 font-semibold text-sm">
        <div
          className="relative"
          onMouseEnter={openReactionBar}
          onMouseLeave={closeReactionBar}
        >
          {showReactions && canInteract && (
            <div
              onMouseEnter={openReactionBar}
              onMouseLeave={closeReactionBar}
              className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-30 flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1.5 shadow-xl"
            >
              {REACTIONS.map((reaction) => (
                <button
                  key={reaction.type}
                  type="button"
                  title={reaction.label}
                  aria-label={reaction.label}
                  onClick={() => toggleLike(reaction.type)}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-xl transition-transform hover:scale-125 hover:bg-slate-100 cursor-pointer"
                >
                  {reaction.emoji}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            disabled={isLiking || !canInteract}
            aria-pressed={isLiked}
            onClick={() => toggleLike()}
            className={`flex items-center gap-2 enabled:hover:text-[#006971] transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 py-1.5 px-4 rounded-xl enabled:hover:bg-slate-100/70 ${
              activeReaction ? `${activeReaction.color} font-bold` : ''
            }`}
          >
            {activeReaction ? (
              <span className="text-lg leading-none">{activeReaction.emoji}</span>
            ) : (
              <Heart className="w-5 h-5" />
            )}
            <span>{activeReaction ? activeReaction.label : 'Thích'}</span>
          </button>
        </div>

        {/*3. Bấm nút Bình luận sẽ toggle ẩn/hiện bình luận bên dưới */}
        <button
          type="button"
          disabled={!canInteract}
          onClick={toggleComments}
          className={`flex items-center gap-2 transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 py-1.5 px-4 rounded-xl ${showComments
            ? 'text-[#006971] bg-teal-50/60 font-bold'
            : 'hover:text-[#006971] hover:bg-teal-50/50'
            }`}
        >
          <MessageCircle className="w-5 h-5" />
          <span>{postType === 'hoi-dap' ? 'Trả lời' : 'Bình luận'}</span>
        </button>
      </div>
      {!canInteract && (
        <p className="text-sm text-gray-500">
          Chỉ có thể thích và bình luận khi bài viết được duyệt.
        </p>
      )}
      {canInteract && isLoggedIn && likeError && (
        <p role="alert" className="text-sm text-red-600">{likeError}</p>
      )}
      {/* ================= 5. KHUNG BÌNH LUẬN HIỂN THỊ PHÍA DƯỚI BÀI VIẾT ================= */}
      {canInteract && showComments && (
        <PostCommentSection
          post={post}
          acceptedCommentId={acceptedCommentId}
          onAcceptComment={setAcceptedCommentId}
          onCommentAdded={() =>
            setCommentsCount((previous) => previous + 1)
          }
            onCommentRemoved={() =>
              setCommentsCount((previous) => Math.max(0, previous - 1))
            }
        />
      )}

      {reactionsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setReactionsModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <h3 className="text-sm font-bold text-slate-900">Người đã bày tỏ cảm xúc</h3>
              <button
                type="button"
                onClick={() => setReactionsModalOpen(false)}
                aria-label="Đóng"
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-100 px-4 py-2 text-xs">
              <button
                type="button"
                onClick={() => setReactionTab('ALL')}
                className={`rounded-full px-3 py-1 font-semibold cursor-pointer ${
                  reactionTab === 'ALL'
                    ? 'bg-[#006971] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Tất cả ({reactionUsers.length})
              </button>
              {REACTIONS.filter((r) => reactionUsers.some((u) => u.reactionType === r.type)).map((r) => {
                const cnt = reactionUsers.filter((u) => u.reactionType === r.type).length;
                return (
                  <button
                    key={r.type}
                    type="button"
                    onClick={() => setReactionTab(r.type)}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold cursor-pointer ${
                      reactionTab === r.type
                        ? 'bg-[#006971] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <span>{r.emoji}</span>
                    <span>{cnt}</span>
                  </button>
                );
              })}
            </div>

            <div className="max-h-80 overflow-y-auto p-3 space-y-2">
              {reactionsLoading ? (
                <p className="py-6 text-center text-xs text-slate-400">Đang tải danh sách...</p>
              ) : reactionsError ? (
                <p className="py-6 text-center text-xs text-red-600">{reactionsError}</p>
              ) : (
                reactionUsers
                  .filter((item) => reactionTab === 'ALL' || item.reactionType === reactionTab)
                  .map((item) => {
                    const meta = REACTION_MAP[item.reactionType] ?? REACTION_MAP.LIKE;
                    const displayName = item.user?.fullName || item.user?.username || 'Người dùng';
                    return (
                      <div
                        key={item.userId}
                        className="flex items-center justify-between gap-3 rounded-xl px-2 py-1.5 hover:bg-slate-50"
                      >
                        <Link
                          href={`/personal/${item.userId}`}
                          onClick={() => setReactionsModalOpen(false)}
                          className="flex items-center gap-2.5 min-w-0"
                        >
                          <UserAvatar user={item.user} size={34} />
                          <span className="truncate text-sm font-semibold text-slate-800 hover:text-[#006971]">
                            {displayName}
                          </span>
                        </Link>
                        <span className="text-lg shrink-0" title={meta.label}>
                          {meta.emoji}
                        </span>
                      </div>
                    );
                  })
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
