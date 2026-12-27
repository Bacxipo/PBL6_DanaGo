'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, X } from 'lucide-react';
import UserAvatar from '@/components/comon/ui/UserAvatar';
import { getFollowers, getFollowing, toggleFollow } from '@/lib/identity-api';

export default function FollowListModal({
  userId,
  kind, // 'followers' | 'following' | null
  currentUserId = null,
  onClose,
  onFollowChanged,
}) {
  const router = useRouter();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    if (!kind || !userId) return;
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const token = localStorage.getItem('accessToken');
        const list =
          kind === 'followers'
            ? await getFollowers(userId, token)
            : await getFollowing(userId, token);
        if (active) setUsers(list);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Không thể tải danh sách.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [userId, kind]);

  if (!kind) return null;

  const handleToggleFollow = async (targetUserId) => {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      onClose?.();
      router.push('/login');
      return;
    }
    setBusyId(targetUserId);
    try {
      const res = await toggleFollow(targetUserId, token);
      setUsers((prev) =>
        prev.map((u) => (u.id === targetUserId ? { ...u, isFollowing: res.isFollowing } : u)),
      );
      onFollowChanged?.(res.isFollowing);
    } catch {
      // Ignore transient errors
    } finally {
      setBusyId(null);
    }
  };

  const title = kind === 'followers' ? 'Người theo dõi' : 'Đang theo dõi';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-md max-h-[80vh] flex flex-col shadow-xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500">
              <Loader2 size={18} className="animate-spin text-[#006971]" />
              <span>Đang tải danh sách...</span>
            </div>
          ) : error ? (
            <p className="text-center text-xs text-rose-600 py-8">{error}</p>
          ) : users.length === 0 ? (
            <p className="text-center text-sm text-slate-400 py-10">
              {kind === 'followers' ? 'Chưa có người theo dõi nào.' : 'Chưa theo dõi ai.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {users.map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-3 p-2 rounded-xl hover:bg-slate-50"
                >
                  <Link
                    href={`/personal/${u.id}`}
                    onClick={onClose}
                    className="flex items-center gap-3 min-w-0 group"
                  >
                    <UserAvatar user={u} size={40} />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-800 truncate group-hover:text-[#006971]">
                        {u.fullName || u.username}
                      </p>
                      <p className="text-xs text-slate-400 truncate">@{u.username}</p>
                    </div>
                  </Link>

                  {currentUserId !== u.id && (
                    <button
                      type="button"
                      disabled={busyId === u.id}
                      onClick={() => handleToggleFollow(u.id)}
                      className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                        u.isFollowing
                          ? 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          : 'bg-[#006971] text-white hover:bg-[#005258]'
                      }`}
                    >
                      {u.isFollowing ? 'Đang theo dõi' : 'Theo dõi'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
