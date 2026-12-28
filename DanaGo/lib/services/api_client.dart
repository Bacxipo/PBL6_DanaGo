import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';
import 'package:smarttrip/config/auth_config.dart';

/// Lớp xử lý lỗi khi gọi API
class ApiException implements Exception {
  final String message;
  final int? statusCode;

  ApiException(this.message, {this.statusCode});
  @override
  String toString() => message;
}

/// ApiClient: Cầu nối gửi nhận dữ liệu giữa Mobile và NestJS
class ApiClient {
  ApiClient._();
  static final ApiClient instance = ApiClient._();

  static const _storage = FlutterSecureStorage();
  final http.Client _client = http.Client();

  /// Gọi khi request có token mà Backend trả 401 (token hết hạn, tài khoản bị khóa/xóa).
  /// AuthService đăng ký để tự đăng xuất, tránh import vòng giữa 2 service.
  static void Function(String message)? onSessionEnded;
  // Địa chỉ Backend NestJS
  String get baseUrl => AuthConfig.apiUrl.replaceFirst(RegExp(r'/+$'), '');
  // Lấy mã JWT token
  Future<String?> get token async => await _storage.read(key: 'accessToken');

  bool get _isLocalServer {
    final lower = baseUrl.toLowerCase();
    return lower.contains('127.0.0.1') ||
        lower.contains('localhost') ||
        lower.contains('10.0.2.2');
  }

  /// Ping endpoint công khai nhẹ nhất để khởi động cả NestJS lẫn pool DB.
  Future<bool> wakeUpServer({
    Duration maxWait = const Duration(seconds: 60),
  }) async {
    final effectiveWait = _isLocalServer ? const Duration(seconds: 5) : maxWait;
    final uri = Uri.parse('$baseUrl/destinations/categories');
    final sw = Stopwatch()..start();
    var fastFailCount = 0;

    while (sw.elapsed < effectiveWait) {
      final remaining = effectiveWait - sw.elapsed;
      if (remaining <= Duration.zero) break;

      final attemptStart = sw.elapsed;
      try {
        final response = await _client
            .get(uri, headers: const {'Accept': 'application/json'})
            .timeout(remaining);

        if (response.statusCode >= 200 && response.statusCode < 300) {
          return true;
        }

        // Trong lúc Render đang khởi động container, proxy có thể trả 502/503/504 tạm thời
        if (response.statusCode == 502 ||
            response.statusCode == 503 ||
            response.statusCode == 504) {
          fastFailCount = 0;
        } else {
          return false;
        }
      } on TimeoutException {
        return false;
      } on SocketException {
        final attemptTook = sw.elapsed - attemptStart;
        if (attemptTook < const Duration(seconds: 3)) {
          fastFailCount++;
          if (fastFailCount >= 3) return false;
        } else {
          fastFailCount = 0;
        }
      } on http.ClientException {
        final attemptTook = sw.elapsed - attemptStart;
        if (attemptTook < const Duration(seconds: 3)) {
          fastFailCount++;
          if (fastFailCount >= 3) return false;
        } else {
          fastFailCount = 0;
        }
      } catch (_) {
        return false;
      }

      final left = effectiveWait - sw.elapsed;
      if (left <= Duration.zero) break;
      await Future<void>.delayed(
        left < const Duration(seconds: 2) ? left : const Duration(seconds: 2),
      );
    }
    return false;
  }

  // Tự động kẹp Token vào Header để Backend biết ai đang gọi
  Future<Map<String, String>> _buildHeaders() async {
    final headers = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
    final currentToken = await token;
    if (currentToken != null && currentToken.isNotEmpty) {
      headers['Authorization'] = 'Bearer $currentToken';
    }
    return headers;
  }

  // 1. Hàm GET: Dùng để LẤY dữ liệu về
  Future<dynamic> get(String endpoint) async {
    return _send(() async {
      final path = endpoint.startsWith('/') ? endpoint : '/$endpoint';
      final uri = Uri.parse('$baseUrl$path');
      final headers = await _buildHeaders();
      final response = await _client
          .get(uri, headers: headers)
          .timeout(const Duration(seconds: 15));
      return _processResponse(response);
    });
  }

  // 2. Hàm POST: Dùng để GỬI dữ liệu lên
  Future<dynamic> post(
    String endpoint, {
    Map<String, dynamic>? body,
    Duration timeout = const Duration(seconds: 20),
  }) async {
    return _send(() async {
      final path = endpoint.startsWith('/') ? endpoint : '/$endpoint';
      final uri = Uri.parse('$baseUrl$path');
      final headers = await _buildHeaders();
      final response = await _client
          .post(
            uri,
            headers: headers,
            body: body != null ? jsonEncode(body) : null,
          )
          .timeout(timeout);
      return _processResponse(response);
    });
  }

  //3. Hàm PATCH: Dùng để CẬP NHẬT dữ liệu
  Future<dynamic> patch(String endpoint, {Map<String, dynamic>? body}) async {
    return _send(() async {
      final path = endpoint.startsWith('/') ? endpoint : '/$endpoint';
      final uri = Uri.parse('$baseUrl$path');
      final headers = await _buildHeaders();
      final response = await _client
          .patch(
            uri,
            headers: headers,
            body: body != null ? jsonEncode(body) : null,
          )
          .timeout(const Duration(seconds: 20));
      return _processResponse(response);
    });
  }

  // 4. Hàm DELETE: Dùng để XÓA dữ liệu
  Future<dynamic> delete(String endpoint) async {
    return _send(() async {
      final path = endpoint.startsWith('/') ? endpoint : '/$endpoint';
      final uri = Uri.parse('$baseUrl$path');
      final headers = await _buildHeaders();
      final response = await _client
          .delete(uri, headers: headers)
          .timeout(const Duration(seconds: 15));
      return _processResponse(response);
    });
  }

  // 5. Upload nhiều ảnh multipart (dùng cho đề xuất dining / lodging)
  Future<dynamic> uploadFiles(
    String endpoint,
    List<String> filePaths, {
    String fieldName = 'images',
    Duration timeout = const Duration(seconds: 30),
  }) async {
    return _send(() async {
      final path = endpoint.startsWith('/') ? endpoint : '/$endpoint';
      final uri = Uri.parse('$baseUrl$path');
      final req = http.MultipartRequest('POST', uri);
      final currentToken = await token;
      if (currentToken != null && currentToken.isNotEmpty) {
        req.headers['Authorization'] = 'Bearer $currentToken';
      }
      for (final filePath in filePaths) {
        final ext = filePath.split('.').last.toLowerCase();
        final subType = ext == 'png'
            ? 'png'
            : (ext == 'webp' ? 'webp' : 'jpeg');
        req.files.add(
          await http.MultipartFile.fromPath(
            fieldName,
            filePath,
            contentType: MediaType('image', subType),
          ),
        );
      }
      final streamed = await req.send().timeout(timeout);
      final response = await http.Response.fromStream(streamed);
      return _processResponse(response);
    });
  }

  // Đọc phản hồi từ Backend và xử lý thông báo lỗi nếu có
  dynamic _processResponse(http.Response response) {
    dynamic jsonBody;
    try {
      jsonBody = response.body.isNotEmpty ? jsonDecode(response.body) : null;
    } catch (_) {
      jsonBody = null;
    }
    if (response.statusCode >= 200 && response.statusCode < 300) {
      return jsonBody;
    }
    final msg = (jsonBody is Map && jsonBody['message'] != null)
        ? (jsonBody['message'] is List
              ? (jsonBody['message'] as List).join(',')
              : jsonBody['message'].toString())
        : 'yêu cầu thất bại (${response.statusCode})';
    // Phiên đang dùng không còn hợp lệ (VD: admin vừa khóa tài khoản) → đăng xuất
    final sentToken =
        response.request?.headers.containsKey('Authorization') ?? false;
    if (response.statusCode == 401 && sentToken) {
      onSessionEnded?.call(msg);
    }
    throw ApiException(msg, statusCode: response.statusCode);
  }

  // Bắt các lỗi mất kết nối vật lý
  Future<T> _send<T>(Future<T> Function() request) async {
    try {
      return await request();
    } on SocketException catch (e) {
      throw ApiException('Lỗi Socket: ${e.message}');
    } on TimeoutException {
      throw ApiException('Máy chủ phản hồi quá lâu (Timeout).');
    } on http.ClientException catch (e) {
      throw ApiException('Lỗi kết nối: ${e.message}');
    } catch (e) {
      throw ApiException('Lỗi ngoại lệ: $e');
    }
  }
}
