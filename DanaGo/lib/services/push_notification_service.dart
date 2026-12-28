import 'dart:async';
import 'dart:io';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:smarttrip/firebase_options.dart';
import 'package:smarttrip/screens/feed/notifications_screen.dart';
import 'package:smarttrip/services/api_client.dart';
import 'package:smarttrip/services/notification_service.dart';

/// Handler chạy nền khi app ở Background hoặc Terminated (Android/iOS).
@pragma('vm:entry-point')
Future<void> firebaseMessagingBackgroundHandler(RemoteMessage message) async {
  try {
    if (Firebase.apps.isEmpty) {
      await Firebase.initializeApp(
        options: DefaultFirebaseOptions.currentPlatform,
      );
    }
  } catch (e) {
    debugPrint('FCM background init error: $e');
  }
}

/// Quản lý Firebase Cloud Messaging (FCM): xin quyền, đồng bộ device token lên Backend,
/// làm mới badge khi nhận thông báo Foreground và điều hướng khi bấm thông báo.
class PushNotificationService {
  PushNotificationService._();
  static final PushNotificationService instance = PushNotificationService._();

  final GlobalKey<NavigatorState> navigatorKey = GlobalKey<NavigatorState>();

  bool _initialized = false;
  String? _lastSyncedToken;
  RemoteMessage? _pendingInitialMessage;

  bool get _isSupportedPlatform =>
      !kIsWeb && (Platform.isAndroid || Platform.isIOS);

  Future<void> initialize() async {
    if (_initialized || !_isSupportedPlatform) return;
    _initialized = true;

    try {
      final messaging = FirebaseMessaging.instance;

      await messaging.requestPermission(
        alert: true,
        badge: true,
        sound: true,
      );

      // Hiện thông báo dạng banner trên iOS ngay cả khi app đang mở
      await messaging.setForegroundNotificationPresentationOptions(
        alert: true,
        badge: true,
        sound: true,
      );

      // Tự động đồng bộ lại nếu FCM cấp token mới
      messaging.onTokenRefresh.listen((newToken) {
        _sendTokenToBackend(newToken);
      });

      // Khi app đang mở (Foreground): cập nhật ngay badge thông báo chưa đọc
      FirebaseMessaging.onMessage.listen((message) {
        debugPrint('FCM foreground message: ${message.notification?.title}');
        NotificationService.instance.refreshUnreadCount();
      });

      // Khi người dùng bấm vào thông báo lúc app đang chạy nền (Background)
      FirebaseMessaging.onMessageOpenedApp.listen(_handleNotificationTap);

      // Khi người dùng mở app từ thông báo lúc app đã tắt hẳn (Terminated)
      _pendingInitialMessage = await messaging.getInitialMessage();
    } catch (e) {
      debugPrint('PushNotificationService.initialize error: $e');
    }
  }

  /// Đồng bộ FCM token của thiết bị hiện tại lên Backend (gọi sau khi đăng nhập).
  Future<void> syncDeviceToken() async {
    if (!_isSupportedPlatform) return;
    try {
      final jwt = await ApiClient.instance.token;
      if (jwt == null || jwt.isEmpty) return;

      final fcmToken = await FirebaseMessaging.instance.getToken();
      if (fcmToken == null || fcmToken.isEmpty) return;

      await _sendTokenToBackend(fcmToken);

      // Xử lý thông báo mở từ trạng thái tắt app nếu có
      if (_pendingInitialMessage != null) {
        final msg = _pendingInitialMessage!;
        _pendingInitialMessage = null;
        WidgetsBinding.instance.addPostFrameCallback((_) {
          _handleNotificationTap(msg);
        });
      }
    } catch (e) {
      debugPrint('FCM syncDeviceToken error: $e');
    }
  }

  Future<void> _sendTokenToBackend(String fcmToken) async {
    final jwt = await ApiClient.instance.token;
    if (jwt == null || jwt.isEmpty) return;
    if (_lastSyncedToken == fcmToken) return;

    try {
      await ApiClient.instance.post(
        '/notifications/device-token',
        body: {
          'fcmToken': fcmToken,
          'platform': Platform.isIOS ? 'ios' : 'android',
        },
      );
      _lastSyncedToken = fcmToken;
    } catch (e) {
      debugPrint('FCM register token backend error: $e');
    }
  }

  /// Hủy đăng ký FCM token khỏi Backend trước khi xóa JWT lúc đăng xuất.
  Future<void> unregisterDeviceToken() async {
    if (!_isSupportedPlatform) return;
    try {
      final jwt = await ApiClient.instance.token;
      final fcmToken =
          _lastSyncedToken ?? await FirebaseMessaging.instance.getToken();
      _lastSyncedToken = null;
      if (jwt == null || jwt.isEmpty || fcmToken == null || fcmToken.isEmpty) {
        return;
      }
      await ApiClient.instance.post(
        '/notifications/device-token/remove',
        body: {'fcmToken': fcmToken},
      );
    } catch (e) {
      debugPrint('FCM unregisterDeviceToken error: $e');
    }
  }

  void _handleNotificationTap(RemoteMessage message) {
    NotificationService.instance.refreshUnreadCount();
    final nav = navigatorKey.currentState;
    if (nav == null) return;
    nav.push(
      MaterialPageRoute(builder: (_) => const NotificationsScreen()),
    );
  }
}
