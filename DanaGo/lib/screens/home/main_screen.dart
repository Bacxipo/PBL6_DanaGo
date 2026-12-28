import 'dart:async';
import 'package:flutter/material.dart';
import 'package:smarttrip/models/notification_item.dart';
import 'package:smarttrip/screens/home/home_screen.dart';
import 'package:smarttrip/screens/explore/explore_map_screen.dart';
import 'package:smarttrip/screens/itinerary/itinerary_screen.dart';
import 'package:smarttrip/screens/feed/feed_screen.dart';
import 'package:smarttrip/screens/feed/notifications_screen.dart';
import 'package:smarttrip/screens/profile/profile_screen.dart';
import 'package:smarttrip/screens/ai/ai_chat_screen.dart';
import 'package:smarttrip/screens/ai/suggest_itinerary_screen.dart';
import 'package:smarttrip/services/api_client.dart';
import 'package:smarttrip/services/auth_service.dart';
import 'package:smarttrip/services/notification_service.dart';
import 'package:smarttrip/services/push_notification_service.dart';
import 'package:smarttrip/theme/app_colors.dart';
import 'package:smarttrip/widgets/home/custom_bottom_nav_bar.dart';

class MainScreen extends StatefulWidget {
  final int initialIndex;
  final bool initialExploreAiMode;

  const MainScreen({
    super.key,
    this.initialIndex = 0,
    this.initialExploreAiMode = false,
  });

  @override
  State<MainScreen> createState() => _MainScreenState();
}

class _MainScreenState extends State<MainScreen> with WidgetsBindingObserver {
  late int _currentIndex;
  final List<Widget?> _pages = List<Widget?>.filled(6, null);
  Timer? _notifTimer;
  StreamSubscription<NotificationItem>? _incomingNotifSub;
  bool _isLoggedIn = false;

  Future<void> _syncAuthState() async {
    final token = await ApiClient.instance.token;
    if (!mounted) return;
    final authed = token != null && token.isNotEmpty;
    if (authed) {
      unawaited(NotificationService.instance.connectRealtime());
      unawaited(PushNotificationService.instance.syncDeviceToken());
    } else {
      NotificationService.instance.disconnectRealtime();
    }
    if (_isLoggedIn != authed) {
      setState(() => _isLoggedIn = authed);
    }
  }

  Widget _buildPage(int index) {
    switch (index) {
      case 0:
        return HomeScreen(onSearchTap: () => _switchTab(1));
      case 1:
        return ExploreMapScreen(initialAiMode: widget.initialExploreAiMode);
      case 2:
        return const ItineraryScreen();
      case 3:
        return const FeedScreen();
      case 4:
        return const SuggestItineraryScreen();
      case 5:
        return const ProfileScreen();
      default:
        return const SizedBox.shrink();
    }
  }

  void _ensureTabBuilt(int index) {
    if (index >= 0 && index < _pages.length && _pages[index] == null) {
      _pages[index] = _buildPage(index);
    }
  }

  void _switchTab(int index) {
    setState(() {
      _ensureTabBuilt(index);
      _currentIndex = index;
    });
    if (index == 3 || index == 5) {
      NotificationService.instance.refreshUnreadCount();
    }
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    AuthService.instance.addListener(_syncAuthState);
    _syncAuthState();
    _currentIndex = widget.initialIndex.clamp(0, _pages.length - 1);
    // Chỉ khởi tạo duy nhất tab đang mở ban đầu (lazy-load các tab khác khi bấm)
    _ensureTabBuilt(_currentIndex);

    NotificationService.instance.refreshUnreadCount();
    _incomingNotifSub = NotificationService.instance.onNewNotification.listen((
      item,
    ) {
      if (!mounted) return;
      final messenger = ScaffoldMessenger.maybeOf(context);
      if (messenger == null) return;
      messenger.hideCurrentSnackBar();
      messenger.showSnackBar(
        SnackBar(
          behavior: SnackBarBehavior.floating,
          backgroundColor: AppColors.primary,
          duration: const Duration(seconds: 4),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                item.title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontWeight: FontWeight.bold,
                  color: Colors.white,
                ),
              ),
              if (item.body.isNotEmpty)
                Text(
                  item.body,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(color: Colors.white70, fontSize: 12),
                ),
            ],
          ),
          action: SnackBarAction(
            label: 'Xem',
            textColor: Colors.amberAccent,
            onPressed: () {
              Navigator.push(
                context,
                MaterialPageRoute(builder: (_) => const NotificationsScreen()),
              );
            },
          ),
        ),
      );
    });
    _notifTimer = Timer.periodic(const Duration(seconds: 30), (_) {
      NotificationService.instance.refreshUnreadCount();
    });
  }

  @override
  void dispose() {
    _notifTimer?.cancel();
    _incomingNotifSub?.cancel();
    AuthService.instance.removeListener(_syncAuthState);
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      NotificationService.instance.connectRealtime();
      NotificationService.instance.refreshUnreadCount();
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      backgroundColor: theme.scaffoldBackgroundColor,
      extendBody: true,
      body: Stack(
        children: [
          IndexedStack(
            index: _currentIndex,
            children: _pages.map((p) => p ?? const SizedBox.shrink()).toList(),
          ),
          if (_isLoggedIn)
            Positioned(
              right: 16,
              bottom: 92,
              child: FloatingActionButton.small(
                heroTag: 'danago_ai_chat_fab',
                backgroundColor: AppColors.primary,
                foregroundColor: Colors.white,
                tooltip: 'Trợ lý AI DanaGO',
                onPressed: () {
                  Navigator.push(
                    context,
                    MaterialPageRoute(builder: (_) => const AiChatScreen()),
                  );
                },
                child: const Icon(Icons.smart_toy_rounded, size: 20),
              ),
            ),
        ],
      ),
      bottomNavigationBar: CustomBottomNavBar(
        currentIndex: _currentIndex,
        onTap: _switchTab,
      ),
    );
  }
}
