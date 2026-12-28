'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Smile, CheckCircle2 } from 'lucide-react';
import {
  getFeedComments,
  createFeedComment,
  updateFeedComment,
  deleteFeedComment,
  acceptFeedComment,
} from '@/lib/feed-api';
import UserAvatar from '@/components/comon/ui/UserAvatar';
import { getMyProfile } from '@/lib/identity-api';
import { useRouter } from 'next/navigation';

function mapComment(comment) {
  return {
    id: comment.id,
    userId: comment.userId ?? comment.user?.id,
    user: {
      ...comment.user,
      name: comment.user.fullName || comment.user.username,
      avatar: comment.user.avatarUrl,
    },
    text: comment.content,
    timeAgo: new Date(comment.createdAt).toLocaleString('vi-VN'),
  };
}

export default function PostCommentSection({ post, acceptedCommentId, onAcceptComment, onCommentAdded, onCommentRemoved }) {
  const router = useRouter();
  const [profile, setProfile] = useState(null);
  useEffect(() => {
    let active = true;
    let generation = 0;
    async function load() {
      const request = ++generation;
      const token = localStorage.getItem('accessToken');
      setProfile(null);
      if (!token) return;
      try {
        const user = await getMyProfile(token);
        if (active && request === generation && token === localStorage.getItem('accessToken')) setProfile(user);
      } catch {
        if (active && request === generation) setProfile(null);
      }
    }
    load();
    window.addEventListener('auth-changed', load);
    return () => {
      active = false;
      window.removeEventListener('auth-changed', load);
    };
  }, []);
  const [commentText, setCommentText] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const inputRef = useRef(null);
  const [comments, setComments] = useState([]);
  const [replyTarget, setReplyTarget] = useState(null);
  const inputRef = useRef(null);

  const COMMENT_EMOJIS = [
    '😀', '😂', '😍', '🥰', '🤩', '😎', '😮', '😢',
    '😡', '👍', '❤️', '🔥', '👏', '🙏', '🎉', '🌊',
    '🏖️', '⛰️', '🍜', '☕', '✨', '💯',
  ];

  const insertEmoji = (emoji) => {
    const el = inputRef.current;
    const start = el?.selectionStart ?? commentText.length;
    const end = el?.selectionEnd ?? commentText.length;
    const next = `${commentText.slice(0, start)}${emoji}${commentText.slice(end)}`;
    setCommentText(next);
    setSendError('');
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      const pos = start + emoji.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const [loading, setLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);

  const [loadError, setLoadError] = useState('');
  const [sendError, setSendError] = useState('');
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editingText, setEditingText] = useState('');
  const [isMutatingComment, setIsMutatingComment] = useState(false);

  useEffect(() => {
    const clearError = () => setSendError('');
    window.addEventListener('auth-changed', clearError);
    return () => window.removeEventListener('auth-changed', clearError);
  }, []);


  const handleSendComment = async (event) => {
    event.preventDefault();

    const content = commentText.trim();

    if (!content || isSending || loading || loadError) return;

    setSendError('');

    const token = localStorage.getItem('accessToken');

    if (!token) {
      router.push('/login');
      return;
    }

    setIsSending(true);

    try {
      const savedComment = await createFeedComment(
        post.id,
        content,
        token,
        replyTarget?.userId,
      );

      setComments((previous) => [
        ...previous,
        mapComment(savedComment),
      ]);

      setCommentText('');
      setReplyTarget(null);
      onCommentAdded?.();
    } catch (error) {
      setSendError(
        error instanceof Error
          ? error.message
          : 'Không thể gửi bình luận.'
      );
    } finally {
      setIsSending(false);
    }
  };

  const startReply = (comment) => {
    const nextPrefix = `@${comment.user.name} `;
    setCommentText((prev) => {
      const prevPrefix = replyTarget ? `@${replyTarget.name} ` : '';
      const stripped = prevPrefix && prev.startsWith(prevPrefix)
        ? prev.slice(prevPrefix.length)
        : prev;
      return stripped.startsWith(nextPrefix) ? stripped : `${nextPrefix}${stripped}`;
    });
    setReplyTarget({ userId: comment.userId, name: comment.user.name });
    setSendError('');
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const cancelReply = () => {
    if (replyTarget) {
      const prefix = `@${replyTarget.name} `;
      setCommentText((prev) => (prev.startsWith(prefix) ? prev.slice(prefix.length) : prev));
    }
    setReplyTarget(null);
  };

  const startEditing = (comment) => {
    setEditingCommentId(comment.id);
    setEditingText(comment.text);
    setSendError('');
  };

  const cancelEditing = () => {
    setEditingCommentId(null);
    setEditingText('');
  };

  const saveEdit = async (event, commentId) => {
    event.preventDefault();
    const content = editingText.trim();
    const token = localStorage.getItem('accessToken');
    if (!content || !token || isMutatingComment) return;

    setIsMutatingComment(true);
    setSendError('');
    try {
      const updated = await updateFeedComment(commentId, content, token);
      setComments((previous) => previous.map((comment) => (
        comment.id === commentId ? mapComment(updated) : comment
      )));
      cancelEditing();
    } catch (error) {
      setSendError(error instanceof Error ? error.message : 'Không thể chỉnh sửa bình luận.');
    } finally {
      setIsMutatingComment(false);
    }
  };

  const removeComment = async (commentId) => {
    const token = localStorage.getItem('accessToken');
    if (!token || isMutatingComment) return;
    if (!window.confirm('Bạn có chắc muốn xóa bình luận này?')) return;

    setIsMutatingComment(true);
    setSendError('');
    try {
      await deleteFeedComment(commentId, token);
      setComments((previous) => previous.filter((comment) => comment.id !== commentId));
      onCommentRemoved?.();
    } catch (error) {
      setSendError(error instanceof Error ? error.message : 'Không thể xóa bình luận.');
    } finally {
      setIsMutatingComment(false);
    }
  };

  useEffect(() => {
    let active = true;

    async function loadComments() {
      setLoading(true);
      setLoadError('');

      try {
        const data = await getFeedComments(post.id);

        if (active) {
          setComments(data.map(mapComment));
        }
      } catch (error) {
        if (active) {
          setLoadError(
            error instanceof Error
              ? error.message
              : 'Không thể tải bình luận.'
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadComments();

    return () => {
      active = false;
    };
  }, [post.id]);

  return (
    <div className="pt-3 border-t border-gray-100 space-y-3">
      {loading && <p>Đang tải bình luận...</p>}
      {loadError && (
        <p role="alert" className="text-sm text-red-600">{loadError}</p>
      )}
      {/* 1. Danh sách bình luận (Giới hạn độ cao max-h-60 có thanh cuộn) */}
      <div className="max-h-60 overflow-y-auto space-y-3 pr-1.5 scrollbar-thin">
        {[...comments].sort((a, b) => {
          if (a.id === acceptedCommentId) return -1;
          if (b.id === acceptedCommentId) return 1;
          return 0;
        }).map((cmt) => {
          const profileHref = Number.isSafeInteger(cmt.userId) && cmt.userId > 0
            ? `/personal/${cmt.userId}`
            : null;
          const isAccepted = cmt.id === acceptedCommentId;
          const isQuestionOwner = post?.postType === 'QUESTION' && profile?.id === post?.userId;

          return (
            <div key={cmt.id} className="flex items-start gap-2.5">
              {/* Avatar người bình luận */}
              <div className="w-8 h-8 rounded-full overflow-hidden border border-gray-200 shrink-0 mt-0.5">
                {profileHref ? (
                  <Link href={profileHref} aria-label={`Xem trang cá nhân của ${cmt.user.name}`}>
                    <UserAvatar user={cmt.user} size={32} />
                  </Link>
                ) : (
                  <UserAvatar user={cmt.user} size={32} />
                )}
              </div>

              {/* Khung nội dung bình luận */}
              <div className={`flex-1 p-2.5 rounded-2xl border transition ${isAccepted ? 'bg-emerald-50/70 border-emerald-200' : 'bg-gray-50/80 hover:bg-gray-50 border-gray-100'}`}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-gray-900 text-xs">
                      {profileHref ? (
                        <Link href={profileHref} className="hover:text-[#006971] hover:underline">
                          {cmt.user.name}
                        </Link>
                      ) : cmt.user.name}
                    </span>
                    {isAccepted && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        <CheckCircle2 size={10} /> Hữu ích nhất
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[10px]">
                    {isQuestionOwner && (
                      <button
                        type="button"
                        disabled={isMutatingComment}
                        onClick={async () => {
                          const token = localStorage.getItem('accessToken');
                          if (!token) return;
                          setIsMutatingComment(true);
                          try {
                            const nextId = isAccepted ? null : cmt.id;
                            const res = await acceptFeedComment(post.id, nextId, token);
                            onAcceptComment?.(res.acceptedCommentId);
                          } finally {
                            setIsMutatingComment(false);
                          }
                        }}
                        className="font-semibold text-emerald-700 hover:underline disabled:opacity-50 cursor-pointer"
                      >
                        {isAccepted ? 'Bỏ chọn hay nhất' : 'Chọn hay nhất'}
                      </button>
                    )}
                    {profile?.id === cmt.userId && (
                      <>
                        <button type="button" onClick={() => startEditing(cmt)} className="text-[#006971] hover:underline">Sửa</button>
                        <button type="button" onClick={() => removeComment(cmt.id)} disabled={isMutatingComment} className="text-red-600 hover:underline disabled:opacity-50">Xóa</button>
                      </>
                    )}
                  </div>
                </div>
                {editingCommentId === cmt.id ? (
                  <form onSubmit={(event) => saveEdit(event, cmt.id)} className="mt-2 space-y-2">
                    <input
                      type="text"
                      value={editingText}
                      onChange={(event) => setEditingText(event.target.value)}
                      disabled={isMutatingComment}
                      autoFocus
                      className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#006971]"
                    />
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={cancelEditing} disabled={isMutatingComment} className="text-xs text-gray-500">Hủy</button>
                      <button type="submit" disabled={!editingText.trim() || isMutatingComment} className="rounded-full bg-[#006971] px-3 py-1 text-xs font-semibold text-white disabled:opacity-50">Lưu</button>
                    </div>
                  </form>
                ) : (
                  <p className="text-gray-700 text-xs leading-relaxed mt-1 font-normal">
                    {cmt.text}
                  </p>
                )}
                <div className="mt-1 flex items-center gap-3 text-[10px]">
                  <span className="text-gray-400 font-normal">
                    {cmt.timeAgo || '1 ngày'}
                  </span>
                  <button
                    type="button"
                    onClick={() => startReply(cmt)}
                    className="font-semibold text-gray-500 hover:text-[#006971] cursor-pointer"
                  >
                    Trả lời
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {!loading && !loadError && comments.length === 0 && (
          <p className="text-center text-sm text-gray-400">
            Chưa có bình luận nào. Hãy là người đầu tiên bình luận!
          </p>
        )}
      </div>

      {/* 2. Thanh thông báo đang trả lời bình luận */}
      {replyTarget && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-teal-50/70 px-3 py-1.5 text-xs text-[#006971]">
          <span className="inline-flex items-center gap-1.5 font-semibold truncate">
            <Reply size={14} className="shrink-0" />
            <span className="truncate">Đang trả lời {replyTarget.name}</span>
          </span>
          <button
            type="button"
            onClick={cancelReply}
            aria-label="Hủy trả lời"
            className="rounded-full p-0.5 text-slate-500 hover:bg-teal-100 hover:text-slate-700 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* 3. Ô nhập bình luận & Nút Đăng ở bên cạnh */}
      <form
        onSubmit={handleSendComment}
        className="flex items-center gap-2 pt-2 border-t border-gray-50"
      >
        {/* Avatar của bạn */}
        <div className="w-8 h-8 rounded-full border border-gray-200 shrink-0 bg-slate-100 flex items-center justify-center text-slate-400">
          <UserAvatar user={profile} size={32} />
        </div>

        {/* Ô input + nút chọn emoji */}
        <div className="relative min-w-0 flex-1 flex items-center">
          <input
            ref={inputRef}
            type="text"
            value={commentText}
            onChange={(e) => {
              setCommentText(e.target.value);
              setSendError('');
            }}
            disabled={isSending}
            placeholder="Thêm bình luận..."
            className="w-full pl-4 pr-9 py-2 text-xs rounded-full border border-gray-200 bg-gray-50/70 focus:bg-white text-gray-800 placeholder-gray-400 focus:outline-none focus:border-[#006971] transition"
          />
          <button
            type="button"
            onClick={() => setShowEmojiPicker((prev) => !prev)}
            disabled={isSending}
            aria-label="Chọn biểu tượng cảm xúc"
            title="Chèn biểu tượng cảm xúc"
            className="absolute right-2.5 text-gray-400 hover:text-[#006971] transition cursor-pointer disabled:opacity-50"
          >
            <Smile className="w-4 h-4" />
          </button>

          {showEmojiPicker && (
            <div className="absolute bottom-full right-0 mb-2 z-30 w-60 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xl">
              <div className="grid grid-cols-6 gap-1">
                {COMMENT_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => insertEmoji(emoji)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-base hover:bg-slate-100 transition cursor-pointer"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Nút Đăng ở bên cạnh */}
        <button
          type="submit"
          disabled={
            !commentText.trim() ||
            isSending ||
            loading ||
            Boolean(loadError)
          }
          className="shrink-0 rounded-full bg-[#006971] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#00555c] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSending ? 'Đang gửi...' : 'Đăng'}
        </button>
      </form>
      {sendError && (
        <p role="alert" className="text-sm text-red-600">{sendError}</p>
      )}
    </div>
  );
}
