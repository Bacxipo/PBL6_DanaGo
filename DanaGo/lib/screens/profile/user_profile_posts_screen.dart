import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:smarttrip/services/auth_service.dart';
import 'package:smarttrip/screens/profile/edit_profile_screen.dart';
import 'package:smarttrip/models/feed_post_model.dart';
import 'package:smarttrip/screens/feed/create_post_screen.dart';
import 'package:smarttrip/theme/app_colors.dart';
import 'package:smarttrip/widgets/common/app_cached_image.dart';
import 'package:smarttrip/widgets/feed/feed_post_card.dart';
import 'package:smarttrip/widgets/user_profile/user_profile_empty_posts.dart';
import 'package:smarttrip/widgets/user_profile/user_profile_header.dart';
import 'package:smarttrip/services/feed_service.dart';

class UserProfilePostsScreen extends StatefulWidget {
  final int? authorId;
  final String authorName;
  final String authorAvatar;
  final bool isVerified;
  final List<FeedPostModel>? initialPosts;
  final bool isCurrentUser;

  const UserProfilePostsScreen({
    super.key,
    this.authorId,
    required this.authorName,
    required this.authorAvatar,
    this.isVerified = false,
    this.initialPosts,
    this.isCurrentUser = false,
  });

  @override
  State<UserProfilePostsScreen> createState() => _UserProfilePostsScreenState();
}

class _UserProfilePostsScreenState extends State<UserProfilePostsScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;
  List<FeedPostModel> _userPosts = [];
  String? _authorAvatar;
  String _authorName = '';
  String _authorEmail = '';
  String _authorPhone = '';
  String _authorBio = 'Yêu du lịch, thích khám phá văn hóa & ẩm thực Đà Nẵng';
  String _joinDate = 'Tham gia từ 2026';
  int? _resolvedUserId;
  int _followersCount = 0;
  int _followingCount = 0;
  bool _isFollowing = false;
  int get _totalLikes => _userPosts.fold(0, (sum, p) => sum + p.likes);

  @override
  void initState() {
    super.initState();
    _resolvedUserId = widget.authorId;
    _authorName = widget.authorName;
    _authorAvatar = widget.authorAvatar;
    _tabController = TabController(length: 3, vsync: this);
    _loadUserPosts();
  }

  Future<void> _loadUserPosts() async {
    if (widget.isCurrentUser) {
      final profile = await AuthService.instance.getProfile(forceRefresh: true);
      if (profile != null && mounted) {
        setState(() {
          _resolvedUserId = (profile['id'] as num?)?.toInt() ?? _resolvedUserId;
          _authorName = profile['fullName'] ?? widget.authorName;
          _authorAvatar = profile['avatarUrl'] ?? widget.authorAvatar;
          _authorEmail = profile['email'] as String? ?? '';
          _authorPhone = profile['phoneNumber'] as String? ?? '';
          _followersCount = (profile['followersCount'] as num?)?.toInt() ?? 0;
          _followingCount = (profile['followingCount'] as num?)?.toInt() ?? 0;
          if (profile['bio'] != null && (profile['bio'] as String).isNotEmpty) {
            _authorBio = profile['bio'];
          }
          if (profile['createdAt'] != null) {
            try {
              final dt = DateTime.parse(profile['createdAt']);
              _joinDate = 'Tham gia từ tháng ${dt.month}, ${dt.year}';
            } catch (_) {}
          }
        });
      }
    } else {
      _authorName = widget.authorName;
      _authorAvatar = widget.authorAvatar;
      if (widget.authorId != null) {
        final stats = await AuthService.instance.getFollowStats(
          widget.authorId!,
        );
        if (stats != null && mounted) {
          setState(() {
            _followersCount = (stats['followersCount'] as num?)?.toInt() ?? 0;
            _followingCount = (stats['followingCount'] as num?)?.toInt() ?? 0;
            _isFollowing = stats['isFollowing'] as bool? ?? false;
          });
        }
      }
    }

    final posts = widget.isCurrentUser
        ? await FeedService.instance.getMyPosts()
        : (await FeedService.instance.getPosts())
              .where(
                (p) =>
                    p.authorName.toLowerCase() ==
                    widget.authorName.toLowerCase(),
              )
              .toList();
    if (mounted) setState(() => _userPosts = posts);
  }

  void _toggleFollow() async {
    if (widget.authorId == null) return;
    final res = await AuthService.instance.toggleFollow(widget.authorId!);
    if (res != null && mounted) {
      setState(() {
        _isFollowing = res['isFollowing'] as bool? ?? !_isFollowing;
        _followersCount =
            (res['followersCount'] as num?)?.toInt() ?? _followersCount;
      });
    }
  }

  Future<void> _openFollowListSheet({required int initialTab}) async {
    int? targetId = _resolvedUserId ?? widget.authorId;
    if (targetId == null && widget.isCurrentUser) {
      final profile = await AuthService.instance.getProfile();
      targetId = (profile?['id'] as num?)?.toInt();
    }
    if (targetId == null || !mounted) return;

    final changed = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => _FollowListSheet(
        targetUserId: targetId!,
        initialTab: initialTab,
        currentUserId: AuthService.instance.cachedUserId,
      ),
    );

    if (changed == true && mounted) {
      _loadUserPosts();
    }
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  void _navigateToCreatePost() async {
    final result = await Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => const CreatePostScreen()),
    );
    if (result != null && result is FeedPostModel) {
      setState(() {
        _userPosts.insert(0, result);
      });
    }
  }

  void _navigateToEditProfile() async {
    final result = await Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => EditProfileScreen(
          userData: {
            'name': _authorName.isNotEmpty ? _authorName : widget.authorName,
            'email': _authorEmail,
            'phone': _authorPhone,
            'avatar': _authorAvatar ?? widget.authorAvatar,
            'bio': _authorBio,
          },
        ),
      ),
    );
    if (result != null) {
      _loadUserPosts();
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(
        backgroundColor: Theme.of(context).cardColor,
        elevation: 0,
        leading: IconButton(
          icon: Icon(
            Icons.arrow_back_ios_new_rounded,
            color: isDark ? Colors.white : AppColors.textPrimary,
            size: 20,
          ),
          onPressed: () => Navigator.pop(context),
        ),
        title: Text(
          _authorName.isNotEmpty ? _authorName : widget.authorName,
          style: TextStyle(
            fontFamily: 'Be Vietnam Pro',
            fontSize: 18,
            fontWeight: FontWeight.w700,
            color: isDark ? Colors.white : AppColors.textPrimary,
          ),
        ),
        centerTitle: true,
        actions: [
          IconButton(
            icon: Icon(
              Icons.share_outlined,
              color: isDark ? Colors.white : AppColors.textPrimary,
              size: 20,
            ),
            onPressed: () {
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(
                  content: Text(
                    'Chia sẻ trang cá nhân của ${widget.authorName}',
                  ),
                ),
              );
            },
          ),
        ],
      ),
      body: NestedScrollView(
        headerSliverBuilder: (context, innerBoxIsScrolled) {
          return [
            SliverToBoxAdapter(
              child: UserProfileHeader(
                authorName: _authorName.isEmpty
                    ? widget.authorName
                    : _authorName,
                authorAvatar: _authorAvatar ?? widget.authorAvatar,
                bio: _authorBio,
                joinDate: _joinDate,
                isVerified: widget.isVerified,
                postsCount: _userPosts.length,
                likesCount: _totalLikes,
                followersCount: _followersCount,
                followingCount: _followingCount,
                isCurrentUser: widget.isCurrentUser,
                isFollowing: _isFollowing,
                onFollowToggle: _toggleFollow,
                onFollowersTap: () => _openFollowListSheet(initialTab: 0),
                onFollowingTap: () => _openFollowListSheet(initialTab: 1),
                onEditProfile: _navigateToEditProfile,
              ),
            ),
            SliverPersistentHeader(
              pinned: true,
              delegate: _TabBarDelegate(
                TabBar(
                  controller: _tabController,
                  indicatorColor: AppColors.primary,
                  indicatorWeight: 3,
                  labelColor: isDark ? Colors.white : AppColors.primary,
                  unselectedLabelColor: AppColors.neutral,
                  labelStyle: const TextStyle(
                    fontFamily: 'Be Vietnam Pro',
                    fontWeight: FontWeight.w700,
                    fontSize: 14,
                  ),
                  unselectedLabelStyle: const TextStyle(
                    fontFamily: 'Be Vietnam Pro',
                    fontWeight: FontWeight.w500,
                    fontSize: 14,
                  ),
                  tabs: [
                    Tab(text: 'Bài viết (${_userPosts.length})'),
                    const Tab(text: 'Hình ảnh'),
                    const Tab(text: 'Hỏi đáp'),
                  ],
                ),
              ),
            ),
          ];
        },
        body: TabBarView(
          controller: _tabController,
          children: [
            // Tab 1: Posts (havepost or none)
            _userPosts.isEmpty
                ? SingleChildScrollView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    child: UserProfileEmptyPosts(
                      isCurrentUser: widget.isCurrentUser,
                      onCreatePost: _navigateToCreatePost,
                    ),
                  )
                : ListView.builder(
                    padding: const EdgeInsets.only(top: 8, bottom: 24),
                    physics: const AlwaysScrollableScrollPhysics(),
                    itemCount: _userPosts.length,
                    itemBuilder: (context, index) {
                      final post = _userPosts[index];
                      return FeedPostCard(
                        key: ValueKey(post.id),
                        post: post,
                        onPostUpdated: () => setState(() {}),
                        onPostDeleted: () {
                          setState(() {
                            _userPosts.removeWhere((p) => p.id == post.id);
                          });
                        },
                      );
                    },
                  ),

            // Tab 2: Photos Grid
            _buildPhotosGrid(),

            // Tab 3: Q&A
            _buildQuestionsList(),
          ],
        ),
      ),
    );
  }

  Widget _buildPhotosGrid() {
    final allImages = _userPosts.expand((p) => p.images).toList();
    if (allImages.isEmpty) {
      return const SingleChildScrollView(
        physics: AlwaysScrollableScrollPhysics(),
        child: Padding(
          padding: EdgeInsets.symmetric(vertical: 60),
          child: Center(
            child: Text(
              'Chưa có hình ảnh nào được tải lên',
              style: TextStyle(
                fontFamily: 'Be Vietnam Pro',
                fontSize: 14,
                color: AppColors.textTertiary,
              ),
            ),
          ),
        ),
      );
    }

    return GridView.builder(
      padding: const EdgeInsets.all(12),
      physics: const AlwaysScrollableScrollPhysics(),
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 3,
        crossAxisSpacing: 8,
        mainAxisSpacing: 8,
      ),
      itemCount: allImages.length,
      itemBuilder: (context, index) {
        return ClipRRect(
          borderRadius: BorderRadius.circular(8),
          child: AppCachedImage(
            imageUrl: allImages[index].imageUrl,
            memCacheWidth: 360,
            fit: BoxFit.cover,
            errorWidget: Container(
              color: AppColors.bgSecondary,
              child: const Icon(
                Icons.image_not_supported,
                color: AppColors.textHint,
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _buildQuestionsList() {
    final questions = _userPosts
        .where((p) => p.type == PostType.question)
        .toList();
    if (questions.isEmpty) {
      return const SingleChildScrollView(
        physics: AlwaysScrollableScrollPhysics(),
        child: Padding(
          padding: EdgeInsets.symmetric(vertical: 60),
          child: Center(
            child: Text(
              'Chưa có câu hỏi nào từ tác giả này',
              style: TextStyle(
                fontFamily: 'Be Vietnam Pro',
                fontSize: 14,
                color: AppColors.textTertiary,
              ),
            ),
          ),
        ),
      );
    }

    return ListView.builder(
      padding: const EdgeInsets.only(top: 8, bottom: 24),
      physics: const AlwaysScrollableScrollPhysics(),
      itemCount: questions.length,
      itemBuilder: (context, index) {
        final post = questions[index];
        return FeedPostCard(
          key: ValueKey(post.id),
          post: post,
          onPostUpdated: () => setState(() {}),
          onPostDeleted: () {
            setState(() {
              _userPosts.removeWhere((p) => p.id == post.id);
            });
          },
        );
      },
    );
  }
}

class _TabBarDelegate extends SliverPersistentHeaderDelegate {
  final TabBar tabBar;

  _TabBarDelegate(this.tabBar);

  @override
  double get minExtent => tabBar.preferredSize.height + 1.0;
  @override
  double get maxExtent => tabBar.preferredSize.height + 1.0;

  @override
  Widget build(
    BuildContext context,
    double shrinkOffset,
    bool overlapsContent,
  ) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Container(
      color: Theme.of(context).cardColor,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          tabBar,
          Container(
            color: isDark ? Colors.white12 : AppColors.divider,
            height: 1.0,
          ),
        ],
      ),
    );
  }

  @override
  bool shouldRebuild(_TabBarDelegate oldDelegate) => true;
}

class _FollowListSheet extends StatefulWidget {
  final int targetUserId;
  final int initialTab;
  final int? currentUserId;

  const _FollowListSheet({
    required this.targetUserId,
    required this.initialTab,
    required this.currentUserId,
  });

  @override
  State<_FollowListSheet> createState() => _FollowListSheetState();
}

class _FollowListSheetState extends State<_FollowListSheet>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;
  List<Map<String, dynamic>> _followers = [];
  List<Map<String, dynamic>> _following = [];
  bool _isLoading = true;
  bool _hasChanged = false;
  final Set<int> _togglingIds = {};

  @override
  void initState() {
    super.initState();
    _tabController = TabController(
      length: 2,
      vsync: this,
      initialIndex: widget.initialTab.clamp(0, 1),
    );
    _loadLists();
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  Future<void> _loadLists() async {
    setState(() => _isLoading = true);
    final results = await Future.wait([
      AuthService.instance.getFollowers(widget.targetUserId),
      AuthService.instance.getFollowing(widget.targetUserId),
    ]);
    if (!mounted) return;
    setState(() {
      _followers = results[0].map((e) => Map<String, dynamic>.from(e)).toList();
      _following = results[1].map((e) => Map<String, dynamic>.from(e)).toList();
      _isLoading = false;
    });
  }

  Future<void> _toggleFollowUser(Map<String, dynamic> user) async {
    final userId = (user['id'] as num?)?.toInt();
    if (userId == null || _togglingIds.contains(userId)) return;
    setState(() => _togglingIds.add(userId));
    try {
      final res = await AuthService.instance.toggleFollow(userId);
      if (res != null && mounted) {
        final newFollowing =
            res['isFollowing'] as bool? ?? !(user['isFollowing'] == true);
        setState(() {
          _hasChanged = true;
          for (final item in _followers) {
            if ((item['id'] as num?)?.toInt() == userId) {
              item['isFollowing'] = newFollowing;
            }
          }
          for (final item in _following) {
            if ((item['id'] as num?)?.toInt() == userId) {
              item['isFollowing'] = newFollowing;
            }
          }
        });
      }
    } finally {
      if (mounted) {
        setState(() => _togglingIds.remove(userId));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final sheetBg = isDark ? const Color(0xFF0F172A) : Colors.white;
    final bottomInset = MediaQuery.of(context).padding.bottom;

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) {
          Navigator.of(context).pop(_hasChanged);
        }
      },
      child: Container(
        height: MediaQuery.of(context).size.height * 0.72,
        decoration: BoxDecoration(
          color: sheetBg,
          borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
        ),
        child: Column(
          children: [
            const SizedBox(height: 10),
            Container(
              width: 40,
              height: 4,
              decoration: BoxDecoration(
                color: isDark ? Colors.white24 : Colors.black12,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
            const SizedBox(height: 8),
            TabBar(
              controller: _tabController,
              labelColor: AppColors.primary,
              unselectedLabelColor: AppColors.textTertiary,
              indicatorColor: AppColors.primary,
              indicatorWeight: 2.5,
              labelStyle: const TextStyle(
                fontFamily: 'Be Vietnam Pro',
                fontWeight: FontWeight.w700,
                fontSize: 14,
              ),
              tabs: [
                Tab(text: 'Người theo dõi (${_followers.length})'),
                Tab(text: 'Đang theo dõi (${_following.length})'),
              ],
            ),
            Divider(
              height: 1,
              color: isDark ? Colors.white12 : AppColors.divider,
            ),
            Expanded(
              child: _isLoading
                  ? const Center(
                      child: CircularProgressIndicator(
                        color: AppColors.primary,
                      ),
                    )
                  : TabBarView(
                      controller: _tabController,
                      children: [
                        _buildUserList(
                          _followers,
                          emptyText: 'Chưa có người theo dõi nào.',
                          isDark: isDark,
                          bottomInset: bottomInset,
                        ),
                        _buildUserList(
                          _following,
                          emptyText: 'Chưa theo dõi tài khoản nào.',
                          isDark: isDark,
                          bottomInset: bottomInset,
                        ),
                      ],
                    ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildUserList(
    List<Map<String, dynamic>> users, {
    required String emptyText,
    required bool isDark,
    required double bottomInset,
  }) {
    if (users.isEmpty) {
      return Center(
        child: Text(
          emptyText,
          style: const TextStyle(
            fontFamily: 'Be Vietnam Pro',
            fontSize: 14,
            color: AppColors.textTertiary,
          ),
        ),
      );
    }

    return ListView.separated(
      padding: EdgeInsets.fromLTRB(16, 12, 16, 20 + bottomInset),
      itemCount: users.length,
      separatorBuilder: (_, _) => const SizedBox(height: 10),
      itemBuilder: (context, index) {
        final user = users[index];
        final userId = (user['id'] as num?)?.toInt();
        final fullName = (user['fullName'] as String?)?.trim();
        final username = (user['username'] as String?)?.trim() ?? '';
        final displayName = (fullName != null && fullName.isNotEmpty)
            ? fullName
            : (username.isNotEmpty ? username : 'Người dùng DanaGo');
        final avatarUrl = (user['avatarUrl'] as String?) ?? '';
        final isFollowing = user['isFollowing'] == true;
        final isMe =
            widget.currentUserId != null && userId == widget.currentUserId;
        final isBusy = userId != null && _togglingIds.contains(userId);

        return InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: () {
            if (userId == null) return;
            Navigator.push(
              context,
              MaterialPageRoute(
                builder: (_) => UserProfilePostsScreen(
                  authorId: userId,
                  authorName: displayName,
                  authorAvatar: avatarUrl.isNotEmpty
                      ? avatarUrl
                      : 'assets/images/default-avatar.svg',
                  isVerified: true,
                  isCurrentUser: isMe,
                ),
              ),
            );
          },
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 4),
            child: Row(
              children: [
                ClipOval(
                  child: avatarUrl.startsWith('http')
                      ? AppCachedImage(
                          imageUrl: avatarUrl,
                          width: 46,
                          height: 46,
                          memCacheWidth: 120,
                          fit: BoxFit.cover,
                          errorWidget: SvgPicture.asset(
                            'assets/images/default-avatar.svg',
                            width: 46,
                            height: 46,
                            fit: BoxFit.cover,
                          ),
                        )
                      : SvgPicture.asset(
                          'assets/images/default-avatar.svg',
                          width: 46,
                          height: 46,
                          fit: BoxFit.cover,
                        ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        displayName,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontFamily: 'Be Vietnam Pro',
                          fontSize: 14.5,
                          fontWeight: FontWeight.w700,
                          color: isDark ? Colors.white : AppColors.textPrimary,
                        ),
                      ),
                      if (username.isNotEmpty)
                        Text(
                          '@$username',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontFamily: 'Be Vietnam Pro',
                            fontSize: 12,
                            color: AppColors.textTertiary,
                          ),
                        ),
                    ],
                  ),
                ),
                if (!isMe && widget.currentUserId != null)
                  SizedBox(
                    height: 34,
                    child: ElevatedButton(
                      onPressed: isBusy ? null : () => _toggleFollowUser(user),
                      style: ElevatedButton.styleFrom(
                        elevation: 0,
                        backgroundColor: isFollowing
                            ? (isDark
                                  ? const Color(0xFF1E293B)
                                  : AppColors.bgSecondary)
                            : AppColors.primary,
                        foregroundColor: isFollowing
                            ? (isDark ? Colors.white : AppColors.textPrimary)
                            : Colors.white,
                        padding: const EdgeInsets.symmetric(horizontal: 14),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(18),
                        ),
                      ),
                      child: Text(
                        isFollowing ? 'Đang theo dõi' : 'Theo dõi',
                        style: const TextStyle(
                          fontFamily: 'Be Vietnam Pro',
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        );
      },
    );
  }
}
