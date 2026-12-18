import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:smarttrip/services/google_auth_service.dart';
import 'package:smarttrip/screens/HOME/reset_password_screen.dart';
import 'package:smarttrip/screens/PROFILE/edit_profile_screen.dart';
import 'package:smarttrip/screens/PROFILE/favorites_screen.dart';
import 'package:smarttrip/screens/HOME/login_screen.dart';
import 'package:smarttrip/screens/HOME/main_screen.dart';
import 'package:smarttrip/screens/PROFILE/my_reviews_screen.dart';
import 'package:smarttrip/screens/FEED/notifications_screen.dart';
import 'package:smarttrip/screens/PROFILE/user_profile_posts_screen.dart';
import 'package:smarttrip/services/review_service.dart';
import 'package:smarttrip/theme/app_colors.dart';
import 'package:smarttrip/widgets/common/danago_logo.dart';
import 'package:smarttrip/widgets/profile/profile_header.dart';
import 'package:smarttrip/widgets/profile/profile_menu_section.dart';
import 'package:smarttrip/widgets/profile/profile_stats_pill.dart';
import 'package:smarttrip/theme/theme_controller.dart';
import 'package:smarttrip/services/auth_service.dart';
import 'package:smarttrip/services/favorite_service.dart';
import 'package:smarttrip/services/event_service.dart';
import 'package:smarttrip/services/itinerary_service.dart';
import 'package:smarttrip/services/notification_service.dart';

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  int _eventFavoritesCount = 0;
  final Map<String, dynamic> _user = {
    'name': 'Đang tải',
    'email': '...',
    'phone': '...',
    'bio': '...',
    'avatar': 'assets/images/default-avatar.svg',
    'joinDate': '...',
    'tripsCount': 0,
    'reviewsCount': 0,
    'favoritesCount': 0,
  };
  @override
  void initState() {
    super.initState();
    _loadUserProfile();
    FavoriteService.instance.addListener(_onStatsChanged);
    ReviewService.instance.addListener(_onStatsChanged);
    ItineraryService.instance.addListener(_onStatsChanged);
  }

  @override
  void dispose() {
    FavoriteService.instance.removeListener(_onStatsChanged);
    ReviewService.instance.removeListener(_onStatsChanged);
    ItineraryService.instance.removeListener(_onStatsChanged);
    super.dispose();
  }

  void _onStatsChanged() {
    if (mounted) {
      setState(() {
        _user['favoritesCount'] = FavoriteService.instance.favoriteCount + _eventFavoritesCount;
        _user['reviewsCount'] = ReviewService.instance.myReviewsCount;
        _user['tripsCount'] = ItineraryService.instance.myItinerariesCount;
      });
    }
  }

  Future<void> _loadUserProfile() async {
    final results = await Future.wait<dynamic>([
      AuthService.instance.getProfile(),
      FavoriteService.instance.getFavorites(),
      ReviewService.instance.getMyReviews(),
      EventService.instance.getFavoriteEvents(),
    ]);
    final profile = results[0] as Map<String, dynamic>?;
    final userId = (profile?['id'] as num?)?.toInt();
    if (userId != null) {
      await Future.wait([
        ItineraryService.instance.getUserItineraries(userId),
        NotificationService.instance.refreshUnreadCount(userId: userId),
      ]);
    }
    if (mounted) {
      setState(() {
        if (profile != null) {
          if (profile['fullName'] != null) {
            _user['name'] = profile['fullName'];
          }
          if (profile['email'] != null) {
            _user['email'] = profile['email'];
          }
          _user['phone'] = (profile['phoneNumber'] as String?) ?? '';
          if (profile['avatarUrl'] != null &&
              (profile['avatarUrl'] as String).isNotEmpty) {
            _user['avatar'] = profile['avatarUrl'];
          } else {
            _user['avatar'] = 'assets/images/default-avatar.svg';
          }
          if (profile['bio'] != null) {
            _user['bio'] = profile['bio'];
          }
          _user['hasPassword'] = profile['hasPassword'] != false;
          if (profile['createdAt'] != null) {
            try {
              final dt = DateTime.parse(profile['createdAt'] as String);
              const months = [
                '',
                'Tháng 1',
                'Tháng 2',
                'Tháng 3',
                'Tháng 4',
                'Tháng 5',
                'Tháng 6',
                'Tháng 7',
                'Tháng 8',
                'Tháng 9',
                'Tháng 10',
                'Tháng 11',
                'Tháng 12',
              ];
              _user['joinDate'] = '${months[dt.month]}, ${dt.year}';
            } catch (_) {
              _user['joinDate'] = profile['createdAt'];
            }
          }
        }
        _eventFavoritesCount = (results[3] as List).length;
        _user['favoritesCount'] = FavoriteService.instance.favoriteCount + _eventFavoritesCount;
        _user['reviewsCount'] = ReviewService.instance.myReviewsCount;
        _user['tripsCount'] = ItineraryService.instance.myItinerariesCount;
      });
    }
  }

  void _navigateToEditProfile() async {
    final result = await Navigator.push(
      context,
      MaterialPageRoute(
        builder: (context) => EditProfileScreen(userData: _user),
      ),
    );
    if (result != null && result is Map<String, dynamic>) {
      setState(() {
        _user.addAll(result);
      });
    }
  }

  void _navigateToFavorites() async {
    await Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => const FavoritesScreen()),
    );
    final eventFavorites = await EventService.instance.getFavoriteEvents();
    if (!mounted) return;
    setState(() {
      _eventFavoritesCount = eventFavorites.length;
      _user['favoritesCount'] = FavoriteService.instance.favoriteCount + _eventFavoritesCount;
    });
  }

  void _navigateToMyReviews() {
    Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => const MyReviewsScreen()),
    );
  }

  void _navigateToItinerary() {
    Navigator.pushAndRemoveUntil(
      context,
      MaterialPageRoute(builder: (_) => const MainScreen(initialIndex: 2)),
      (route) => false,
    );
  }

  void _navigateToNotifications() {
    Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => const NotificationsScreen()),
    );
  }

  void _navigateToPublicProfile() {
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => UserProfilePostsScreen(
          authorName: _user['name'] ?? 'Bạn',
          authorAvatar: _user['avatar'] ?? 'assets/images/default-avatar.svg',
          isVerified: true,
          isCurrentUser: true,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      body: CustomScrollView(
        physics: const BouncingScrollPhysics(),
        slivers: [
          SliverToBoxAdapter(
            child: ProfileHeader(
              user: _user,
              onEditAvatar: _navigateToEditProfile,
              onSettingsTap: _navigateToEditProfile,
            ),
          ),
          SliverToBoxAdapter(
            child: ProfileStatsPill(
              tripsCount: _user['tripsCount'] ?? 0,
              reviewsCount: _user['reviewsCount'] ?? 0,
              favoritesCount: _user['favoritesCount'] ?? 0,
              onTripsTap: _navigateToItinerary,
              onReviewsTap: _navigateToMyReviews,
              onFavoritesTap: _navigateToFavorites,
            ),
          ),

          // ─── Account Section ──────────────────────────────────────
          SliverToBoxAdapter(child: _buildSectionLabel('Tài khoản')),
          SliverToBoxAdapter(
            child: ProfileMenuSection(
              items: [
                ProfileMenuItem(
                  icon: Icons.person_outline_rounded,
                  title: 'Chỉnh sửa hồ sơ',
                  subtitle: 'Cập nhật thông tin cá nhân',
                  onTap: _navigateToEditProfile,
                ),
                ProfileMenuItem(
                  icon: Icons.badge_outlined,
                  title: 'Trang cá nhân của tôi',
                  subtitle: 'Xem trang công khai & bài viết đã đăng',
                  onTap: _navigateToPublicProfile,
                ),
                ProfileMenuItem(
                  icon: Icons.favorite_outline_rounded,
                  title: 'Địa điểm và sự kiện yêu thích',
                  subtitle: '${_user['favoritesCount']} mục đã lưu',
                  onTap: _navigateToFavorites,
                ),
                ProfileMenuItem(
                  icon: Icons.star_outline_rounded,
                  title: 'Đánh giá của tôi',
                  subtitle: '${_user['reviewsCount']} đánh giá đã đăng',
                  onTap: _navigateToMyReviews,
                ),
                ProfileMenuItem(
                  icon: Icons.map_outlined,
                  title: 'Lịch trình đã lưu',
                  subtitle: '${_user['tripsCount']} chuyến đi đã tạo',
                  onTap: _navigateToItinerary,
                ),
              ],
            ),
          ),
          // ─── Settings Section ─────────────────────────────────────
          SliverToBoxAdapter(child: _buildSectionLabel('Cài đặt')),
          ValueListenableBuilder<ThemeMode>(
            valueListenable: ThemeController.themeMode,
            builder: (context, mode, _) {
              final isDark = mode == ThemeMode.dark;
              return SliverToBoxAdapter(
                child: ProfileMenuSection(
                  items: [
                    ProfileMenuItem(
                      icon: Icons.notifications_none_rounded,
                      title: 'Thông báo',
                      subtitle: 'Quản lý thông báo',
                      trailing: ListenableBuilder(
                        listenable: NotificationService.instance,
                        builder: (context, _) {
                          final unread =
                              NotificationService.instance.unreadCount;
                          if (unread <= 0) {
                            return const Icon(
                              Icons.chevron_right_rounded,
                              color: AppColors.textTertiary,
                            );
                          }
                          return Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 8,
                              vertical: 3,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.error,
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: Text(
                              unread > 99 ? '99+' : '$unread',
                              style: const TextStyle(
                                fontFamily: 'Be Vietnam Pro',
                                fontSize: 11,
                                fontWeight: FontWeight.w700,
                                color: Colors.white,
                              ),
                            ),
                          );
                        },
                      ),
                      onTap: _navigateToNotifications,
                    ),
                    // 🔥 Mục Chế độ tối chuẩn kiểu ProfileMenuItem:
                    ProfileMenuItem(
                      icon: isDark
                          ? Icons.dark_mode_rounded
                          : Icons.light_mode_rounded,
                      title: 'Chế độ tối',
                      subtitle: isDark
                          ? 'Đang bật giao diện tối'
                          : 'Đang dùng giao diện sáng',
                      trailing: Switch(
                        value: isDark,
                        activeThumbColor: AppColors.primary,
                        onChanged: (val) {
                          ThemeController.toggleTheme(val);
                        },
                      ),
                      onTap: () {
                        ThemeController.toggleTheme(!isDark);
                      },
                    ),
                    ProfileMenuItem(
                      icon: Icons.shield_outlined,
                      title: 'Bảo mật & Quyền riêng tư',
                      subtitle: 'Đổi mật khẩu & bảo vệ tài khoản',
                      onTap: _showSecuritySheet,
                    ),
                  ],
                ),
              );
            },
          ),
          // ─── Other Section ────────────────────────────────────────
          SliverToBoxAdapter(child: _buildSectionLabel('Khác')),
          SliverToBoxAdapter(
            child: ProfileMenuSection(
              items: [
                ProfileMenuItem(
                  icon: Icons.help_outline_rounded,
                  title: 'Trợ giúp & Hỗ trợ',
                  subtitle: 'Câu hỏi thường gặp & liên hệ',
                  onTap: _showHelpSheet,
                ),
                ProfileMenuItem(
                  icon: Icons.info_outline_rounded,
                  title: 'Về DanaGo',
                  subtitle: 'Phiên bản 1.0.0',
                  onTap: _showAboutDialog,
                ),
              ],
            ),
          ),

          // ─── Logout Button ────────────────────────────────────────
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 20, 20, 40),
              child: Material(
                color: Colors.transparent,
                child: InkWell(
                  onTap: _showLogoutDialog,
                  borderRadius: BorderRadius.circular(16),
                  child: Container(
                    padding: const EdgeInsets.symmetric(vertical: 16),
                    decoration: BoxDecoration(
                      border: Border.all(
                        color: AppColors.error.withValues(alpha: 0.3),
                      ),
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: const Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(
                          Icons.logout_rounded,
                          color: AppColors.error,
                          size: 20,
                        ),
                        SizedBox(width: 8),
                        Text(
                          'Đăng xuất',
                          style: TextStyle(
                            fontFamily: 'Be Vietnam Pro',
                            fontSize: 15,
                            fontWeight: FontWeight.w600,
                            color: AppColors.error,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),

          const SliverToBoxAdapter(child: SizedBox(height: 100)),
        ],
      ),
    );
  }

  Widget _buildSectionLabel(String label) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 10),
      child: Text(
        label,
        style: TextStyle(
          fontFamily: 'Be Vietnam Pro',
          fontSize: 14,
          fontWeight: FontWeight.w600,
          color: isDark ? const Color(0xFF94A3B8) : AppColors.textTertiary,
          letterSpacing: 0.5,
        ),
      ),
    );
  }

  void _showSecuritySheet() {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final hasPassword = _user['hasPassword'] != false;

    showModalBottomSheet(
      context: context,
      backgroundColor: Theme.of(context).cardColor,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (sheetCtx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(
                child: Container(
                  width: 36,
                  height: 4,
                  margin: const EdgeInsets.only(bottom: 16),
                  decoration: BoxDecoration(
                    color: isDark ? Colors.white24 : Colors.grey.shade300,
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              ),
              Text(
                'Bảo mật & Quyền riêng tư',
                style: TextStyle(
                  fontFamily: 'Be Vietnam Pro',
                  fontSize: 17,
                  fontWeight: FontWeight.w700,
                  color: AppColors.labelPrimary(context),
                ),
              ),
              const SizedBox(height: 14),
              ListTile(
                contentPadding: const EdgeInsets.symmetric(horizontal: 4),
                leading: Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    color: AppColors.primary.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: const Icon(
                    Icons.lock_reset_rounded,
                    color: AppColors.primary,
                    size: 20,
                  ),
                ),
                title: Text(
                  hasPassword ? 'Đổi mật khẩu' : 'Thiết lập mật khẩu',
                  style: TextStyle(
                    fontFamily: 'Be Vietnam Pro',
                    fontSize: 14.5,
                    fontWeight: FontWeight.w600,
                    color: AppColors.labelPrimary(context),
                  ),
                ),
                subtitle: Text(
                  hasPassword
                      ? 'Cập nhật mật khẩu đăng nhập tài khoản'
                      : 'Tạo mật khẩu riêng cho tài khoản Google',
                  style: TextStyle(
                    fontFamily: 'Be Vietnam Pro',
                    fontSize: 12,
                    color: AppColors.labelSecondary(context),
                  ),
                ),
                trailing: const Icon(
                  Icons.chevron_right_rounded,
                  color: AppColors.textTertiary,
                ),
                onTap: () {
                  Navigator.pop(sheetCtx);
                  Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => ResetPasswordScreen(
                        requireCurrentPass: hasPassword,
                      ),
                    ),
                  );
                },
              ),
              const Divider(height: 16),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(
                    Icons.verified_user_outlined,
                    size: 18,
                    color: AppColors.success,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      'Phiên đăng nhập (JWT) được lưu mã hóa an toàn trên thiết bị. Vị trí GPS chỉ dùng khi bạn tìm địa điểm gần mình và không chia sẻ ra bên ngoài.',
                      style: TextStyle(
                        fontFamily: 'Be Vietnam Pro',
                        fontSize: 12.5,
                        height: 1.45,
                        color: AppColors.labelSecondary(context),
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _showHelpSheet() {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    const supportEmail = 'phamxuanbac0211@gmail.com';

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Theme.of(context).cardColor,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (sheetCtx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(
                child: Container(
                  width: 36,
                  height: 4,
                  margin: const EdgeInsets.only(bottom: 16),
                  decoration: BoxDecoration(
                    color: isDark ? Colors.white24 : Colors.grey.shade300,
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              ),
              Text(
                'Trợ giúp & Hỗ trợ',
                style: TextStyle(
                  fontFamily: 'Be Vietnam Pro',
                  fontSize: 17,
                  fontWeight: FontWeight.w700,
                  color: AppColors.labelPrimary(context),
                ),
              ),
              const SizedBox(height: 12),
              _buildFaqTile(
                'Làm sao lập lịch trình bằng AI?',
                'Mở tab AI Plan, chọn số ngày (1–7 ngày), ngân sách, sở thích và khu vực rồi bấm Tạo lịch trình. Sau đó bấm Lưu để quản lý cùng Checklist hành lý.',
              ),
              _buildFaqTile(
                'Vì sao bài viết mới đăng chưa hiện trên Bảng tin?',
                'Mọi bài viết và đề xuất địa điểm mới đều qua kiểm duyệt của quản trị viên để đảm bảo chất lượng cộng đồng. Bạn sẽ nhận thông báo ngay khi bài được duyệt.',
              ),
              _buildFaqTile(
                'Quên mật khẩu thì lấy lại bằng cách nào?',
                'Tại màn hình Đăng nhập chọn "Quên mật khẩu?", nhập email để nhận mật khẩu tạm (hiệu lực 15 phút), đăng nhập vào rồi đặt mật khẩu mới.',
              ),
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppColors.primary.withValues(alpha: 0.08),
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Row(
                  children: [
                    const Icon(
                      Icons.mail_outline_rounded,
                      color: AppColors.primary,
                      size: 20,
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Email hỗ trợ kỹ thuật',
                            style: TextStyle(
                              fontFamily: 'Be Vietnam Pro',
                              fontSize: 11.5,
                              color: AppColors.labelSecondary(context),
                            ),
                          ),
                          Text(
                            supportEmail,
                            style: TextStyle(
                              fontFamily: 'Be Vietnam Pro',
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                              color: AppColors.labelPrimary(context),
                            ),
                          ),
                        ],
                      ),
                    ),
                    TextButton(
                      onPressed: () {
                        Clipboard.setData(
                          const ClipboardData(text: supportEmail),
                        );
                        Navigator.pop(sheetCtx);
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('Đã sao chép email hỗ trợ'),
                            behavior: SnackBarBehavior.floating,
                          ),
                        );
                      },
                      child: const Text(
                        'Sao chép',
                        style: TextStyle(
                          fontFamily: 'Be Vietnam Pro',
                          fontWeight: FontWeight.w700,
                          color: AppColors.primary,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildFaqTile(String question, String answer) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            question,
            style: TextStyle(
              fontFamily: 'Be Vietnam Pro',
              fontSize: 13.5,
              fontWeight: FontWeight.w700,
              color: AppColors.labelPrimary(context),
            ),
          ),
          const SizedBox(height: 3),
          Text(
            answer,
            style: TextStyle(
              fontFamily: 'Be Vietnam Pro',
              fontSize: 12.5,
              height: 1.4,
              color: AppColors.labelSecondary(context),
            ),
          ),
        ],
      ),
    );
  }

  void _showAboutDialog() {
    showDialog(
      context: context,
      builder: (dialogCtx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(22)),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const SizedBox(height: 6),
            const DanaGoLogo.vertical(markSize: 58, fontSize: 22),
            const SizedBox(height: 6),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                color: AppColors.primary.withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(12),
              ),
              child: const Text(
                'Phiên bản 1.0.0',
                style: TextStyle(
                  fontFamily: 'Be Vietnam Pro',
                  fontSize: 11.5,
                  fontWeight: FontWeight.w700,
                  color: AppColors.primary,
                ),
              ),
            ),
            const SizedBox(height: 14),
            Text(
              'Hệ thống hỗ trợ du lịch thông minh Đà Nẵng — khám phá địa điểm, lưu trú, ẩm thực, sự kiện, cộng đồng và lập lịch trình cá nhân hóa bằng AI.',
              textAlign: TextAlign.center,
              style: TextStyle(
                fontFamily: 'Be Vietnam Pro',
                fontSize: 13,
                height: 1.45,
                color: AppColors.labelSecondary(context),
              ),
            ),
            const SizedBox(height: 12),
            Text(
              'Đồ án PBL6 • Khoa CNTT\nTrường ĐH Bách khoa – ĐH Đà Nẵng',
              textAlign: TextAlign.center,
              style: TextStyle(
                fontFamily: 'Be Vietnam Pro',
                fontSize: 11.5,
                fontWeight: FontWeight.w600,
                color: AppColors.labelPrimary(context),
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogCtx),
            child: const Text(
              'Đóng',
              style: TextStyle(
                fontFamily: 'Be Vietnam Pro',
                fontWeight: FontWeight.w700,
                color: AppColors.primary,
              ),
            ),
          ),
        ],
      ),
    );
  }

  void _showLogoutDialog() {
    bool isLoggingOut = false;

    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (dialogContext) => StatefulBuilder(
        builder: (dialogContext, setDialogState) => AlertDialog(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(20),
          ),
          title: const Text(
            'Đăng xuất',
            style: TextStyle(
              fontFamily: 'Be Vietnam Pro',
              fontWeight: FontWeight.w700,
            ),
          ),
          content: const Text(
            'Bạn có chắc chắn muốn đăng xuất khỏi tài khoản không?',
            style: TextStyle(
              fontFamily: 'Be Vietnam Pro',
              color: AppColors.textSecondary,
            ),
          ),
          actions: [
            TextButton(
              onPressed: isLoggingOut
                  ? null
                  : () => Navigator.pop(dialogContext),
              child: const Text(
                'Hủy',
                style: TextStyle(
                  fontFamily: 'Be Vietnam Pro',
                  color: AppColors.textTertiary,
                ),
              ),
            ),
            ElevatedButton(
              onPressed: isLoggingOut
                  ? null
                  : () async {
                      setDialogState(() => isLoggingOut = true);
                      try {
                        await AuthService.instance.logout();
                      } catch (_) {}
                      try {
                        await GoogleAuthService.instance.signOut();
                      } catch (_) {}

                      if (!mounted) return;
                      Navigator.of(
                        context,
                        rootNavigator: true,
                      ).pushAndRemoveUntil(
                        MaterialPageRoute(builder: (_) => const LoginScreen()),
                        (route) => false,
                      );
                    },
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.error,
                foregroundColor: Colors.white,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
              ),
              child: isLoggingOut
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: Colors.white,
                      ),
                    )
                  : const Text(
                      'Đăng xuất',
                      style: TextStyle(
                        fontFamily: 'Be Vietnam Pro',
                        fontWeight: FontWeight.w600,
                      ),
                    ),
            ),
          ],
        ),
      ),
    );
  }
}
