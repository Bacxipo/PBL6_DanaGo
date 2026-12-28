'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search, UserPlus, FileText, Filter, Loader2, X } from 'lucide-react';
import CreatePostBox from '@/components/comon/community/CreatePostBox';
import CreatePostModal from '@/components/comon/community/CreatePostModal';
import CommunityFeed from '@/components/comon/community/CommunityFeed';
import UserAvatar from '@/components/comon/ui/UserAvatar';

import { getFeedPosts, getMyFeedPosts } from '@/lib/feed-api';
import { getMyProfile, getSuggestedUsers, searchUsers, toggleFollow } from '@/lib/identity-api';
import { mapFeedPost, updatePostInList } from '@/lib/feed-utils';

const FEED_PAGE_SIZE = 5;

const POST_TYPE_FILTERS = [
  { value: 'ALL', label: 'Tất cả bài viết' },
  { value: 'NORMAL', label: 'Trải nghiệm' },
  { value: 'QUESTION', label: 'Hỏi đáp' },
  { value: 'NEW_DESTINATION', label: 'Đề xuất địa điểm' },
];

export default function Community() {
  const router = useRouter();
  const [posts, setPosts] = useState([]);
  const [myPosts, setMyPosts] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const loadMoreRef = React.useRef(null);
  const [myPostsLoading, setMyPostsLoading] = useState(false);
  const [feedError, setFeedError] = useState('');
  const [currentUser, setCurrentUser] = useState(null);

  // Left sidebar states
  const [activeNav, setActiveNav] = useState('search-posts'); // 'search-posts' | 'find-friends' | 'my-posts'
  const [postSearch, setPostSearch] = useState('');
  const [postTypeFilter, setPostTypeFilter] = useState('ALL');

  // Find friends state
  const [friendQuery, setFriendQuery] = useState('');
  const [friendResults, setFriendResults] = useState([]);
  const [friendLoading, setFriendLoading] = useState(false);

  // Right sidebar: suggested friends
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [followBusyId, setFollowBusyId] = useState(null);

  const handleAddPost = (message) => {
    setNotice(
      typeof message === 'string' && message
        ? message
        : 'Đăng bài thành công. Bài viết đang chờ duyệt.',
    );
    if (activeNav === 'my-posts') {
      loadMyPosts();
    }
  };

  async function loadMyPosts() {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      router.push('/login');
      return;
    }
    setMyPostsLoading(true);
    try {
      const data = await getMyFeedPosts(token);
      setMyPosts(data.map(mapFeedPost));
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Không thể tải bài đăng của bạn.');
    } finally {
      setMyPostsLoading(false);
    }
  }

  useEffect(() => {
    let active = true;

    async function loadUserAndSuggestions() {
      const token = localStorage.getItem('accessToken');
      if (!token) {
        if (active) {
          setCurrentUser(null);
          setSuggestions([]);
        }
        return;
      }

      try {
        setSuggestionsLoading(true);
        const [user, suggested] = await Promise.all([
          getMyProfile(token),
          getSuggestedUsers(token, 5).catch(() => []),
        ]);
        if (active && token === localStorage.getItem('accessToken')) {
          setCurrentUser(user);
          setSuggestions(suggested);
        }
      } catch {
        if (active) {
          setCurrentUser(null);
          setSuggestions([]);
        }
      } finally {
        if (active) setSuggestionsLoading(false);
      }
    }

    loadUserAndSuggestions();
    window.addEventListener('auth-changed', loadUserAndSuggestions);
    return () => {
      active = false;
      window.removeEventListener('auth-changed', loadUserAndSuggestions);
    };
  }, []);

  // Tải bài viết từ server theo tìm kiếm & bộ lọc (reset về trang 1 mỗi khi đổi)
  useEffect(() => {
    if (activeNav === 'my-posts') return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      setFeedError('');
      try {
        const token = localStorage.getItem('accessToken');
        const data = await getFeedPosts(token, {
          limit: FEED_PAGE_SIZE,
          ...(postTypeFilter !== 'ALL' ? { postType: postTypeFilter } : {}),
          ...(postSearch.trim() ? { search: postSearch.trim() } : {}),
        });
        if (cancelled) return;
        setPosts(data.map(mapFeedPost));
        setHasMore(data.length >= FEED_PAGE_SIZE);
      } catch (error) {
        if (!cancelled) {
          setFeedError(error instanceof Error ? error.message : 'Không thể tải bài viết.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, postSearch.trim() ? 300 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeNav, postTypeFilter, postSearch]);

  // Infinite scroll: tự động tải thêm bài viết khi cuộn xuống cuối danh sách
  useEffect(() => {
    if (activeNav === 'my-posts' || !hasMore || loading || loadingMore) return;
    const target = loadMoreRef.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      async (entries) => {
        if (!entries[0]?.isIntersecting || loadingMore || !hasMore) return;
        const lastPost = posts[posts.length - 1];
        if (!lastPost) return;

        setLoadingMore(true);
        try {
          // Chờ nhẹ để tránh bắn nhiều request liên tiếp khi người dùng cuộn nhanh
          await new Promise((resolve) => setTimeout(resolve, 450));
          const token = localStorage.getItem('accessToken');
          const nextData = await getFeedPosts(token, {
            limit: FEED_PAGE_SIZE,
            cursor: lastPost.id,
            ...(postTypeFilter !== 'ALL' ? { postType: postTypeFilter } : {}),
            ...(postSearch.trim() ? { search: postSearch.trim() } : {}),
          });
          const mapped = nextData.map(mapFeedPost);
          setPosts((prev) => {
            const seen = new Set(prev.map((p) => p.id));
            return [...prev, ...mapped.filter((p) => !seen.has(p.id))];
          });
          setHasMore(nextData.length >= FEED_PAGE_SIZE);
        } catch {
          // Bỏ qua lỗi tạm thời khi cuộn; người dùng có thể cuộn lại để thử tiếp
        } finally {
          setLoadingMore(false);
        }
      },
      { rootMargin: '0px', threshold: 0.2 },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [activeNav, hasMore, loading, loadingMore, posts, postTypeFilter, postSearch]);

  // Debounced user search for "Kết bạn"
  useEffect(() => {
    if (activeNav !== 'find-friends') return;
    const q = friendQuery.trim();
    if (!q) {
      setFriendResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setFriendLoading(true);
      try {
        const token = localStorage.getItem('accessToken');
        const res = await searchUsers(q, token);
        if (!cancelled) setFriendResults(res);
      } catch {
        if (!cancelled) setFriendResults([]);
      } finally {
        if (!cancelled) setFriendLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [friendQuery, activeNav]);

  const handleToggleFollowUser = async (targetUserId) => {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      router.push('/login');
      return;
    }
    setFollowBusyId(targetUserId);
    try {
      const res = await toggleFollow(targetUserId, token);
      setSuggestions((prev) =>
        prev.map((u) => (u.id === targetUserId ? { ...u, isFollowing: res.isFollowing } : u)),
      );
      setFriendResults((prev) =>
        prev.map((u) => (u.id === targetUserId ? { ...u, isFollowing: res.isFollowing } : u)),
      );
    } catch {
      // Ignore transient errors
    } finally {
      setFollowBusyId(null);
    }
  };

  const handleSelectNav = (key) => {
    if (key === 'my-posts') {
      if (activeNav === 'my-posts') {
        setActiveNav('search-posts');
        return;
      }
      setActiveNav('my-posts');
      loadMyPosts();
      return;
    }
    setActiveNav(key);
  };

  const baseList = activeNav === 'my-posts' ? myPosts : posts;
  const visiblePosts = useMemo(() => {
    const q = postSearch.trim().toLowerCase();
    return baseList.filter((p) => {
      if (postTypeFilter !== 'ALL' && p.postType !== postTypeFilter) return false;
      if (!q) return true;
      const contentMatch = (p.content || '').toLowerCase().includes(q);
      const authorMatch = (p.user?.fullName || p.user?.username || '').toLowerCase().includes(q);
      const destMatch = (p.destination?.name || '').toLowerCase().includes(q);
      return contentMatch || authorMatch || destMatch;
    });
  }, [baseList, postSearch, postTypeFilter]);

  const isFeedLoading = activeNav === 'my-posts' ? myPostsLoading : loading;

  return (
    <div className="dana-content-page min-h-screen bg-slate-50/50 py-8 px-4 sm:px-6">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ================= CỘT TRÁI: MENU & BỘ LỌC BÀI VIẾT ================= */}
        <aside className="lg:col-span-3 space-y-4 lg:sticky lg:top-24">
          {/* Menu 3 chức năng giống thanh bên Instagram */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-3 shadow-2xs space-y-1">
            <button
              type="button"
              onClick={() => handleSelectNav('search-posts')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-colors cursor-pointer ${activeNav === 'search-posts'
                ? 'bg-teal-50 text-[#006971] font-bold'
                : 'text-slate-700 font-medium hover:bg-slate-50'
                }`}
            >
              <Search size={19} />
              <span>Tìm kiếm bài viết</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectNav('find-friends')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-colors cursor-pointer ${activeNav === 'find-friends'
                ? 'bg-teal-50 text-[#006971] font-bold'
                : 'text-slate-700 font-medium hover:bg-slate-50'
                }`}
            >
              <UserPlus size={19} />
              <span>Kết bạn</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectNav('my-posts')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-colors cursor-pointer ${activeNav === 'my-posts'
                ? 'bg-teal-50 text-[#006971] font-bold'
                : 'text-slate-700 font-medium hover:bg-slate-50'
                }`}
            >
              <FileText size={19} />
              <span>Các bài đăng của mình</span>
            </button>

            {/* Ô nhập tìm kiếm bài viết */}
            {activeNav === 'search-posts' && (
              <div className="pt-2 px-1">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={postSearch}
                    onChange={(e) => setPostSearch(e.target.value)}
                    placeholder="Tìm nội dung, địa điểm..."
                    className="w-full pl-8 pr-7 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#006971] focus:bg-white"
                  />
                  {postSearch && (
                    <button
                      type="button"
                      onClick={() => setPostSearch('')}
                      aria-label="Xóa tìm kiếm"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Ô tìm kiếm người dùng để kết bạn */}
            {activeNav === 'find-friends' && (
              <div className="pt-2 px-1 space-y-2.5">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={friendQuery}
                    onChange={(e) => setFriendQuery(e.target.value)}
                    placeholder="Nhập tên hoặc username..."
                    className="w-full pl-8 pr-7 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#006971] focus:bg-white"
                  />
                  {friendQuery && (
                    <button
                      type="button"
                      onClick={() => setFriendQuery('')}
                      aria-label="Xóa tìm kiếm người dùng"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                {friendLoading ? (
                  <div className="flex items-center gap-2 text-xs text-slate-400 py-2 px-1">
                    <Loader2 size={14} className="animate-spin text-[#006971]" />
                    <span>Đang tìm người dùng...</span>
                  </div>
                ) : friendQuery.trim() && friendResults.length === 0 ? (
                  <p className="text-xs text-slate-400 py-1 px-1">Không tìm thấy người dùng nào.</p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
                    {friendResults.map((u) => (
                      <div key={u.id} className="flex items-center justify-between gap-2 p-1.5 rounded-xl hover:bg-slate-50">
                        <Link href={`/personal/${u.id}`} className="flex items-center gap-2 min-w-0">
                          <UserAvatar user={u} size={32} />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800 truncate">{u.fullName || u.username}</p>
                            <p className="text-[11px] text-slate-400 truncate">@{u.username}</p>
                          </div>
                        </Link>
                        <button
                          type="button"
                          disabled={followBusyId === u.id}
                          onClick={() => handleToggleFollowUser(u.id)}
                          className={`shrink-0 text-xs font-bold cursor-pointer disabled:opacity-50 ${u.isFollowing ? 'text-slate-500 hover:text-slate-700' : 'text-[#006971] hover:underline'
                            }`}
                        >
                          {u.isFollowing ? 'Đang theo dõi' : 'Theo dõi'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Ô lọc bài viết */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
              <Filter size={15} className="text-[#006971]" />
              <span>Lọc bài viết</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {POST_TYPE_FILTERS.map((f) => {
                const active = postTypeFilter === f.value;
                return (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => setPostTypeFilter(f.value)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${active
                      ? 'bg-[#006971] text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-teal-50 hover:text-[#006971]'
                      }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* ================= CỘT GIỮA: BẢNG TIN CỘNG ĐỒNG ================= */}
        <main className="lg:col-span-6 space-y-5 min-w-0">
          {/* Community Header */}
          <div className="space-y-2 rounded-2xl border border-teal-100 bg-gradient-to-br from-white to-teal-50/70 p-6">
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#006971]">Góc chuyện trò & trải nghiệm</span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#163438] tracking-tight">
              Cộng đồng DanaGo
            </h1>
            <p className="text-slate-500 font-medium text-sm sm:text-base">
              Chia sẻ hành trình, khám phá những bí mật địa phương.
            </p>
          </div>

          {/* Create Post Inline Box */}
          <CreatePostBox currentUser={currentUser} onOpenModal={() => setIsModalOpen(true)} />

          {activeNav === 'my-posts' && (
            <div className="flex items-center justify-between bg-teal-50/80 border border-teal-200/80 rounded-xl px-4 py-2.5 text-xs">
              <span className="font-bold text-[#006971]">Đang xem: Các bài đăng của bạn</span>
              <button
                type="button"
                onClick={() => setActiveNav('search-posts')}
                className="font-bold text-slate-600 hover:text-[#006971] underline cursor-pointer"
              >
                Quay lại bảng tin chung
              </button>
            </div>
          )}

          {notice && (
            <p role="status" className="rounded-xl bg-teal-50 p-3 text-sm text-teal-800">
              {notice}
            </p>
          )}

          {/* Feed List */}
          {isFeedLoading ? (
            <div role="status" aria-label="Đang tải bài viết" className="space-y-6">
              <span className="sr-only">Đang tải bài viết…</span>
              {[0, 1].map((item) => (
                <div key={item} aria-hidden="true" className="space-y-5 rounded-2xl border border-slate-200/70 bg-white p-6 motion-safe:animate-pulse">
                  <div className="flex items-center gap-3"><div className="h-10 w-10 rounded-full bg-teal-50" /><div className="h-3 w-32 rounded bg-slate-200" /></div>
                  <div className="h-3 rounded bg-slate-100" /><div className="h-3 w-3/4 rounded bg-slate-100" /><div className="h-48 rounded-xl bg-slate-100" />
                </div>
              ))}
            </div>
          ) : feedError ? (
            <p role="alert" className="text-red-600">
              {feedError}
            </p>
          ) : visiblePosts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center text-sm text-slate-500">
              {activeNav === 'my-posts'
                ? 'Bạn chưa có bài đăng nào phù hợp.'
                : 'Không có bài viết nào phù hợp với bộ lọc hiện tại.'}
            </div>
          ) : (
            <CommunityFeed
              posts={visiblePosts}
              currentUserId={currentUser?.id}
              onHashtagClick={(tag) => {
                setActiveNav('search-posts');
                setPostSearch(tag);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onUpdated={(updatedPost) => {
                const updater = (previous) =>
                  updatePostInList(previous, updatedPost).filter((post) =>
                    activeNav === 'my-posts' ? true : post.status === 'APPROVED',
                  );
                setPosts(updater);
                setMyPosts(updater);
                setNotice('Đã cập nhật bài viết. Bài đang chờ duyệt lại.');
              }}
              onDeleted={(postId) => {
                setPosts((previous) => previous.filter((item) => item.id !== postId));
                setMyPosts((previous) => previous.filter((item) => item.id !== postId));
              }}
            />
          )}

          {activeNav !== 'my-posts' && !isFeedLoading && !feedError && visiblePosts.length > 0 && (
            <div ref={loadMoreRef} className="py-4 text-center text-xs text-slate-400">
              {loadingMore ? (
                <span className="inline-flex items-center gap-2 font-medium text-[#006971]">
                  <Loader2 size={15} className="animate-spin" />
                  Đang tải thêm bài viết...
                </span>
              ) : !hasMore ? (
                <span>Bạn đã xem hết tất cả bài viết</span>
              ) : null}
            </div>
          )}
        </main>

        {/* ================= CỘT PHẢI: BẠN BÈ GỢI Ý ================= */}
        <aside className="lg:col-span-3 lg:sticky lg:top-24">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-800">Gợi ý cho bạn</h2>
              {currentUser && (
                <button
                  type="button"
                  onClick={() => setActiveNav('find-friends')}
                  className="text-xs font-bold text-[#006971] hover:underline cursor-pointer"
                >
                  Tìm thêm
                </button>
              )}
            </div>

            {!currentUser ? (
              <div className="text-xs text-slate-500 space-y-2.5 py-2">
                <p>Đăng nhập để xem gợi ý bạn bè chung sở thích du lịch hoặc người theo dõi chung.</p>
                <Link
                  href="/login"
                  className="inline-flex items-center justify-center px-3.5 py-2 rounded-xl bg-[#006971] text-white font-bold hover:bg-[#005258] transition-colors"
                >
                  Đăng nhập ngay
                </Link>
              </div>
            ) : suggestionsLoading ? (
              <div className="space-y-3 py-1">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex items-center gap-3 animate-pulse">
                    <div className="w-9 h-9 rounded-full bg-slate-200 shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3 w-24 bg-slate-200 rounded" />
                      <div className="h-2.5 w-32 bg-slate-100 rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : suggestions.length === 0 ? (
              <p className="text-xs text-slate-400 py-2">Chưa có gợi ý bạn bè mới lúc này.</p>
            ) : (
              <div className="space-y-3">
                {suggestions.map((u) => (
                  <div key={u.id} className="flex items-center justify-between gap-2.5">
                    <Link href={`/personal/${u.id}`} className="flex items-center gap-2.5 min-w-0 group">
                      <UserAvatar user={u} size={36} />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 truncate group-hover:text-[#006971]">
                          {u.fullName || u.username}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {u.reason || 'Gợi ý cho bạn'}
                        </p>
                      </div>
                    </Link>
                    <button
                      type="button"
                      disabled={followBusyId === u.id}
                      onClick={() => handleToggleFollowUser(u.id)}
                      className={`shrink-0 text-xs font-bold cursor-pointer disabled:opacity-50 ${u.isFollowing ? 'text-slate-500 hover:text-slate-700' : 'text-[#006971] hover:underline'
                        }`}
                    >
                      {u.isFollowing ? 'Đang theo dõi' : 'Theo dõi'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Create Post Modal */}
      <CreatePostModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onAddPost={handleAddPost}
      />
    </div>
  );
}
