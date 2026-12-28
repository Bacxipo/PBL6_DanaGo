import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:smarttrip/models/notification_item.dart';
import 'package:smarttrip/services/api_client.dart';

class NotificationService extends ChangeNotifier {
  NotificationService._();
  static final NotificationService instance = NotificationService._();

  int _unreadCount = 0;
  int get unreadCount => _unreadCount;

  List<NotificationItem> _notifications = [];
  List<NotificationItem> get notifications => List.unmodifiable(_notifications);

  final StreamController<NotificationItem> _incomingController =
      StreamController<NotificationItem>.broadcast();
  Stream<NotificationItem> get onNewNotification => _incomingController.stream;

  WebSocket? _socket;
  StreamSubscription<dynamic>? _socketSub;
  Timer? _reconnectTimer;
  String? _connectedToken;
  bool _isConnecting = false;
  bool _shouldReconnect = false;

  void clear() {
    disconnectRealtime();
    final hadChanges = _unreadCount != 0 || _notifications.isNotEmpty;
    _unreadCount = 0;
    _notifications = [];
    if (hadChanges) {
      notifyListeners();
    }
  }

  /// Kết nối WebSocket (Socket.IO v4 /notifications) để nhận thông báo realtime.
  Future<void> connectRealtime() async {
    final token = await ApiClient.instance.token;
    if (token == null || token.isEmpty) {
      disconnectRealtime();
      return;
    }

    if ((_socket != null || _isConnecting) && _connectedToken == token) {
      return;
    }

    await _teardownSocket();
    _connectedToken = token;
    _shouldReconnect = true;
    _isConnecting = true;

    try {
      final base = ApiClient.instance.baseUrl;
      final wsBase = base.startsWith('https://')
          ? base.replaceFirst('https://', 'wss://')
          : base.replaceFirst('http://', 'ws://');
      final wsUrl = '$wsBase/socket.io/?EIO=4&transport=websocket';

      final socket = await WebSocket.connect(
        wsUrl,
        headers: {'Authorization': 'Bearer $token'},
      );

      if (!_shouldReconnect || _connectedToken != token) {
        await socket.close();
        return;
      }

      _socket = socket;
      _socketSub = socket.listen(
        (raw) => _handleSocketMessage(raw, token),
        onDone: () => _handleSocketClosed(token),
        onError: (_) => _handleSocketClosed(token),
        cancelOnError: true,
      );
    } catch (_) {
      _handleSocketClosed(token);
    } finally {
      _isConnecting = false;
    }
  }

  void disconnectRealtime() {
    _shouldReconnect = false;
    _connectedToken = null;
    _isConnecting = false;
    _reconnectTimer?.cancel();
    _reconnectTimer = null;
    unawaited(_teardownSocket());
  }

  Future<void> _teardownSocket() async {
    await _socketSub?.cancel();
    _socketSub = null;
    final current = _socket;
    _socket = null;
    if (current != null) {
      try {
        await current.close();
      } catch (_) {}
    }
  }

  void _handleSocketMessage(dynamic raw, String token) {
    final msg = raw?.toString() ?? '';
    if (msg.isEmpty) return;

    if (msg.startsWith('0')) {
      _socket?.add('40/notifications,${jsonEncode({'token': token})}');
      return;
    }

    if (msg == '2') {
      _socket?.add('3');
      return;
    }

    const eventPrefix = '42/notifications,';
    if (!msg.startsWith(eventPrefix)) return;

    try {
      final decoded = jsonDecode(msg.substring(eventPrefix.length));
      if (decoded is List &&
          decoded.length >= 2 &&
          decoded[0] == 'notification:new' &&
          decoded[1] is Map) {
        final item = NotificationItem.fromJson(
          Map<String, dynamic>.from(decoded[1] as Map),
        );
        if (!_notifications.any((n) => n.id == item.id)) {
          _notifications = [item, ..._notifications];
          if (!item.isRead) {
            _unreadCount++;
          }
          _incomingController.add(item);
          notifyListeners();
        }
      }
    } catch (_) {}
  }

  void _handleSocketClosed(String token) {
    _isConnecting = false;
    _socket = null;
    _socketSub?.cancel();
    _socketSub = null;

    if (!_shouldReconnect || _connectedToken != token) return;
    _reconnectTimer?.cancel();
    _reconnectTimer = Timer(const Duration(seconds: 5), () {
      if (_shouldReconnect && _connectedToken == token) {
        unawaited(connectRealtime());
      }
    });
  }

  /// Lấy danh sách thông báo của người dùng (từ API /notifications/user/:userId hoặc /notifications/me)
  Future<List<NotificationItem>> getNotifications({int? userId}) async {
    try {
      if (userId == null) {
        final token = await ApiClient.instance.token;
        if (token == null || token.isEmpty) {
          clear();
          return [];
        }
      }
      final endpoint = userId != null
          ? '/notifications/user/$userId'
          : '/notifications/me';
      final res = await ApiClient.instance.get(endpoint);
      if (res is List) {
        final list = res
            .whereType<Map<String, dynamic>>()
            .map(NotificationItem.fromJson)
            .toList();
        _notifications = list;
        _unreadCount = list.where((n) => !n.isRead).length;
        notifyListeners();
        return list;
      }
      return [];
    } catch (_) {
      return [];
    }
  }

  Future<void> refreshUnreadCount({int? userId}) async {
    await getNotifications(userId: userId);
  }

  /// Đánh dấu 1 thông báo là đã đọc
  Future<bool> markAsRead(String id) async {
    try {
      final res = await ApiClient.instance.patch('/notifications/$id/read');
      if (res != null) {
        for (final item in _notifications) {
          if (item.id == id && !item.isRead) {
            item.isRead = true;
            break;
          }
        }
        if (_unreadCount > 0) {
          _unreadCount--;
        }
        notifyListeners();
      }
      return res != null;
    } catch (_) {
      return false;
    }
  }

  /// Đánh dấu tất cả thông báo là đã đọc
  Future<bool> markAllAsRead({int? userId}) async {
    try {
      final endpoint = userId != null
          ? '/notifications/user/$userId/read-all'
          : '/notifications/read-all';
      final res = await ApiClient.instance.patch(endpoint);
      if (res != null) {
        for (final item in _notifications) {
          item.isRead = true;
        }
        _unreadCount = 0;
        notifyListeners();
      }
      return res != null;
    } catch (_) {
      return false;
    }
  }

  /// Xóa 1 thông báo
  Future<bool> deleteNotification(String id, {bool wasUnread = false}) async {
    try {
      final res = await ApiClient.instance.delete('/notifications/$id');
      if (res != null) {
        _notifications.removeWhere((item) => item.id == id);
        if (wasUnread && _unreadCount > 0) {
          _unreadCount--;
        }
        notifyListeners();
      }
      return res != null;
    } catch (_) {
      return false;
    }
  }
}
