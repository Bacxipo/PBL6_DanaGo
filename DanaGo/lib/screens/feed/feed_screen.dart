import 'package:flutter_svg/flutter_svg.dart';
import 'package:smarttrip/services/auth_service.dart';
import 'package:flutter/material.dart';
import 'package:smarttrip/models/feed_post_model.dart';
import 'package:smarttrip/screens/feed/create_post_screen.dart';
import 'package:smarttrip/screens/feed/notifications_screen.dart';
import 'package:smarttrip/screens/profile/user_profile_posts_screen.dart';
import 'package:smarttrip/theme/app_colors.dart';
import 'package:smarttrip/widgets/common/app_cached_image.dart';
import 'package:smarttrip/widgets/feed/feed_post_card.dart';
import 'package:smarttrip/services/favorite_service.dart';
import 'package:smarttrip/services/feed_service.dart';
import 'package:smarttrip/services/notification_service.dart';

class FeedScreen extends StatefulWidget {
  const FeedScreen({super.key});

  @override
  State<FeedScreen> createState() => _FeedScreenState();
}

class _FeedScreenState extends State<FeedScreen> {
  static const int _pageSize = 5;
  List<FeedPostModel> _posts = [];
  bool _hasMore = true;
  bool _isLoadingMore = false;
  String? _userAvatar;
  String _userName = "Bạn";
  final ScrollController _scrollController = ScrollController();

  @override
  void initState() {
    super.initState();
    _loadUserProfile();
    AuthService.instance.addListener(_loadUserProfile);
    _scrollController.addListener(_onScroll);
    _handleRefresh();
  }

  @override
  void dispose() {
    AuthService.instance.removeListener(_loadUserProfile);
    _scrollController.removeListener(_onScroll);
    _scrollController.dispose();
    super.dispose();
  }

  void _onScroll() {
    if (!_scrollController.hasClients || _isLoadingMore || !_hasMore) return;
    if (_scrollController.position.pixels >=
        _scrollController.position.maxScrollExtent - 60) {
      _loadMore();
    }
  }

  Future<void> _loadUserProfile() async {
    final profile = await AuthService.instance.getProfile();
    if (profile != null && mounted) {
      final userId = (profile['id'] as num?)?.toInt();
      setState(() {
        _userAvatar = profile['avatarUrl'] as String?;
        _userName = (profile['fullName'] as String?) ?? 'Bạn';
      });
      NotificationService.instance.refreshUnreadCount(userId: userId);
    }
  }

  Future<void> _handleRefresh() async {
    final results = await Future.wait<dynamic>([
      FeedService.instance.getPosts(limit: _pageSize),
      AuthService.instance.getProfile(),
      FavoriteService.instance.getFavorites(),
    ]);
    final data = results[0] as List<FeedPostModel>;
    final profile = results[1] as Map<String, dynamic>?;
    final userId = (profile?['id'] as num?)?.toInt();
    if (userId != null) {
      NotificationService.instance.refreshUnreadCount(userId: userId);
    }
    if (mounted) {
      setState(() {
        _posts = data;
        _hasMore = data.length >= _pageSize;
      });
    }
  }

  Future<void> _loadMore() async {
    if (_isLoadingMore || !_hasMore || _posts.isEmpty) return;
    setState(() => _isLoadingMore = true);
    try {
      final next = await FeedService.instance.getPosts(
        limit: _pageSize,
        cursor: int.tryParse(_posts.last.id),
      );
      if (!mounted) return;
      final existingIds = _posts.map((p) => p.id).toSet();
      setState(() {
        _posts.addAll(next.where((p) => !existingIds.contains(p.id)));
        _hasMore = next.length >= _pageSize;
      });
    } finally {
      if (mounted) setState(() => _isLoadingMore = false);
    }
  }

  Future<void> _openCreatePost() async {
    final newPost = await Navigator.push<FeedPostModel>(
      context,
      MaterialPageRoute(builder: (_) => const CreatePostScreen()),
    );

    if (newPost != null) {
      setState(() {
        _posts.insert(0, newPost);
      });
      _scrollController.animateTo(
        0,
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeOut,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: _handleRefresh,
          color: AppColors.primary,
          child: CustomScrollView(
            controller: _scrollController,
            slivers: [
              // 1. Feed Page Header with Title & Notification Bell
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 16,
                    vertical: 8,
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        crossAxisAlignment: CrossAxisAlignment.center,
                        children: [
                          Text(
                            'Bảng tin',
                            style: TextStyle(
                              fontFamily: 'Be Vietnam Pro',
                              fontSize: 30,
                              fontWeight: FontWeight.w800,
                              letterSpacing: -0.6,
                              color: AppColors.labelPrimary(context),
                            ),
                          ),
                          ListenableBuilder(
                            listenable: NotificationService.instance,
                            builder: (context, _) {
                              final unread =
                                  NotificationService.instance.unreadCount;
                              return InkWell(
                                borderRadius: BorderRadius.circular(24),
                                onTap: () async {
                                  await Navigator.push(
                                    context,
                                    MaterialPageRoute(
                                      builder: (_) =>
                                          const NotificationsScreen(),
                                    ),
                                  );
                                  NotificationService.instance
                                      .refreshUnreadCount();
                                },
                                child: Container(
                                  width: 44,
                                  height: 44,
                                  decoration: BoxDecoration(
                                    color: AppColors.surfaceGrouped(context),
                                    shape: BoxShape.circle,
                                    border: Border.all(
                                      color: AppColors.hairlineBorder(context),
                                      width: 0.9,
                                    ),
                                  ),
                                  child: Stack(
                                    clipBehavior: Clip.none,
                                    alignment: Alignment.center,
                                    children: [
                                      Icon(
                                        Icons.notifications_none_rounded,
                                        color: AppColors.accentOf(context),
                                        size: 24,
                                      ),
                                      if (unread > 0)
                                        Positioned(
                                          right: 2,
                                          top: 2,
                                          child: Container(
                                            padding: const EdgeInsets.symmetric(
                                              horizontal: 5,
                                              vertical: 1.5,
                                            ),
                                            constraints: const BoxConstraints(
                                              minWidth: 18,
                                              minHeight: 18,
                                            ),
                                            decoration: BoxDecoration(
                                              color: AppColors.error,
                                              borderRadius:
                                                  BorderRadius.circular(10),
                                              border: Border.all(
                                                color: AppColors.surfaceGrouped(
                                                  context,
                                                ),
                                                width: 1.5,
                                              ),
                                            ),
                                            child: Center(
                                              child: Text(
                                                unread > 99 ? '99+' : '$unread',
                                                style: const TextStyle(
                                                  fontFamily: 'Be Vietnam Pro',
                                                  fontSize: 10,
                                                  fontWeight: FontWeight.w700,
                                                  color: Colors.white,
                                                  height: 1.1,
                                                ),
                                              ),
                                            ),
                                          ),
                                        ),
                                    ],
                                  ),
                                ),
                              );
                            },
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      // Quick Share / Compose Card
                      InkWell(
                        onTap: _openCreatePost,
                        borderRadius: BorderRadius.circular(16),
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 14,
                            vertical: 12,
                          ),
                          decoration: BoxDecoration(
                            color: Theme.of(context).cardColor,
                            borderRadius: BorderRadius.circular(16),
                            boxShadow: [
                              BoxShadow(
                                color: Colors.black.withValues(
                                  alpha: isDark ? 0.2 : 0.03,
                                ),
                                blurRadius: 8,
                                offset: const Offset(0, 2),
                              ),
                            ],
                          ),
                          child: Row(
                            children: [
                              GestureDetector(
                                onTap: () {
                                  Navigator.push(
                                    context,
                                    MaterialPageRoute(
                                      builder: (_) => UserProfilePostsScreen(
                                        authorName: _userName,
                                        authorAvatar:
                                            (_userAvatar != null &&
                                                _userAvatar!.isNotEmpty)
                                            ? _userAvatar!
                                            : 'assets/images/default-avatar.svg',
                                        isVerified: true,
                                        isCurrentUser: true,
                                      ),
                                    ),
                                  );
                                },
                                child: ClipOval(
                                  child:
                                      (_userAvatar != null &&
                                          _userAvatar!.isNotEmpty)
                                      ? AppCachedImage(
                                          imageUrl: _userAvatar!,
                                          width: 36,
                                          height: 36,
                                          memCacheWidth: 96,
                                          fit: BoxFit.cover,
                                          errorWidget: SvgPicture.asset(
                                            'assets/images/default-avatar.svg',
                                            width: 36,
                                            height: 36,
                                            fit: BoxFit.cover,
                                          ),
                                        )
                                      : SvgPicture.asset(
                                          'assets/images/default-avatar.svg',
                                          width: 36,
                                          height: 36,
                                          fit: BoxFit.cover,
                                        ),
                                ),
                              ),
                              const SizedBox(width: 12),
                              const Expanded(
                                child: Text(
                                  'Lưu lại khoảnh khắc mới nhất của bạn nào!',
                                  style: TextStyle(
                                    fontFamily: 'Be Vietnam Pro',
                                    fontSize: 13,
                                    color: AppColors.textHint,
                                  ),
                                ),
                              ),
                              Container(
                                padding: const EdgeInsets.all(6),
                                decoration: BoxDecoration(
                                  color: AppColors.primaryLight,
                                  borderRadius: BorderRadius.circular(10),
                                ),
                                child: const Icon(
                                  Icons.edit_note_rounded,
                                  size: 20,
                                  color: AppColors.primary,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),

              // 2. Post Feed List
              SliverList(
                delegate: SliverChildBuilderDelegate((context, index) {
                  final post = _posts[index];
                  return FeedPostCard(
                    key: ValueKey(post.id),
                    post: post,
                    onPostUpdated: () => setState(() {}),
                    onPostDeleted: () {
                      setState(() {
                        _posts.removeWhere((p) => p.id == post.id);
                      });
                    },
                  );
                }, childCount: _posts.length),
              ),

              // Bottom loading indicator & padding above floating Liquid Glass tab bar
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.only(top: 12, bottom: 150),
                  child: _isLoadingMore
                      ? const Center(
                          child: SizedBox(
                            width: 24,
                            height: 24,
                            child: CircularProgressIndicator(
                              strokeWidth: 2.5,
                              color: AppColors.primary,
                            ),
                          ),
                        )
                      : (!_hasMore && _posts.isNotEmpty)
                          ? const Center(
                              child: Text(
                                'Bạn đã xem hết tất cả bài viết',
                                style: TextStyle(
                                  fontFamily: 'Be Vietnam Pro',
                                  fontSize: 12,
                                  color: AppColors.textHint,
                                ),
                              ),
                            )
                          : const SizedBox.shrink(),
                ),
              ),
            ],
          ),
        ),
      ),
      // Floating Action Button "Viết bài" lifted above floating Liquid Glass tab bar
      floatingActionButton: Padding(
        padding: const EdgeInsets.only(bottom: 92),
        child: FloatingActionButton.extended(
          heroTag: 'feed_fab',
          onPressed: _openCreatePost,
          backgroundColor: AppColors.primary,
          elevation: 3,
          icon: const Icon(Icons.edit_outlined, size: 18, color: Colors.white),
          label: const Text(
            'Viết bài',
            style: TextStyle(
              fontFamily: 'Be Vietnam Pro',
              fontSize: 13,
              fontWeight: FontWeight.w700,
              color: Colors.white,
            ),
          ),
        ),
      ),
    );
  }
}
