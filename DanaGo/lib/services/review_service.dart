import 'package:flutter/material.dart';
import 'package:smarttrip/models/review_item.dart';
import 'package:smarttrip/services/api_client.dart';
import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';

class ReviewService extends ChangeNotifier {
  ReviewService._();
  static final instance = ReviewService._();

  int _myReviewsCount = 0;
  int get myReviewsCount => _myReviewsCount;

  String? _lastError;
  String? get lastError => _lastError;

  MediaType _imageContentType(String path) {
    final ext = path.split('.').last.toLowerCase();
    final subType = switch (ext) {
      'png' => 'png',
      'webp' => 'webp',
      'gif' => 'gif',
      _ => 'jpeg',
    };
    return MediaType('image', subType);
  }

  String _extractErrorMessage(String body, int statusCode) {
    try {
      final decoded = jsonDecode(body);
      if (decoded is Map<String, dynamic> && decoded['message'] != null) {
        final msg = decoded['message'];
        if (msg is List) return msg.join(', ');
        return msg.toString();
      }
    } catch (_) {}
    return 'Lỗi máy chủ ($statusCode).';
  }

  void clear() {
    _myReviewsCount = 0;
    notifyListeners();
  }
  Future<List<ReviewItemModel>> getDestinationReviews(
    String destinationId,
  ) async {
    try {
      final res = await ApiClient.instance.get(
        '/community/reviews/destination/$destinationId',
      );
      if (res is List) {
        return res
            .whereType<Map<String, dynamic>>()
            .map(ReviewItemModel.fromJson)
            .toList();
      }
      return [];
    } catch (_) {
      return [];
    }
  }

  Future<ReviewItemModel?> createReview({
    required String destinationId,
    required int rating,
    required String comment,
    List<String> imagePaths = const [],
  }) async {
    _lastError = null;
    try {
      final token = await ApiClient.instance.token;
      final uri = Uri.parse('${ApiClient.instance.baseUrl}/community/reviews');
      final req = http.MultipartRequest('POST', uri);
      if (token != null) req.headers['Authorization'] = 'Bearer $token';
      req.fields['destinationId'] = destinationId;
      req.fields['rating'] = rating.toString();
      req.fields['comment'] = comment;
      for (final path in imagePaths) {
        req.files.add(
          await http.MultipartFile.fromPath(
            'images',
            path,
            contentType: _imageContentType(path),
          ),
        );
      }
      final streamed = await req.send();
      final resBody = await streamed.stream.bytesToString();
      if (streamed.statusCode >= 200 && streamed.statusCode < 300) {
        _myReviewsCount++;
        notifyListeners();
        return ReviewItemModel.fromJson(jsonDecode(resBody));
      }
      _lastError = _extractErrorMessage(resBody, streamed.statusCode);
      debugPrint('LỖI TẠO ĐÁNH GIÁ: ${streamed.statusCode} - $resBody');
      return null;
    } catch (e) {
      _lastError = 'Không thể kết nối máy chủ.';
      debugPrint('LỖI TẠO ĐÁNH GIÁ: $e');
      return null;
    }
  }

  Future<List<Map<String, dynamic>>> getMyReviews() async {
    try {
      final res = await ApiClient.instance.get('/community/reviews/my');
      if (res is List) {
        final list = res.whereType<Map<String, dynamic>>().toList();
        _myReviewsCount = list.length;
        notifyListeners();
        return list;
      }
      return [];
    } catch (_) {
      return [];
    }
  }

  Future<bool> updateReview({
    required String reviewId,
    required int rating,
    required String comment,
    required List<String> keptImageUrls,
    List<String> newImagePaths = const [],
  }) async {
    _lastError = null;
    try {
      final token = await ApiClient.instance.token;
      final uri = Uri.parse(
        '${ApiClient.instance.baseUrl}/community/reviews/$reviewId',
      );
      final req = http.MultipartRequest('PUT', uri);
      if (token != null) req.headers['Authorization'] = 'Bearer $token';

      req.fields['rating'] = rating.toString();
      req.fields['comment'] = comment;
      for (int i = 0; i < keptImageUrls.length; i++) {
        req.fields['images[$i]'] = keptImageUrls[i];
      }
      for (final path in newImagePaths) {
        req.files.add(
          await http.MultipartFile.fromPath(
            'images',
            path,
            contentType: _imageContentType(path),
          ),
        );
      }

      final streamed = await req.send();
      final resBody = await streamed.stream.bytesToString();
      if (streamed.statusCode >= 200 && streamed.statusCode < 300) {
        return true;
      }
      _lastError = _extractErrorMessage(resBody, streamed.statusCode);
      debugPrint('LỖI CẬP NHẬT ĐÁNH GIÁ: ${streamed.statusCode} - $resBody');
      return false;
    } catch (e) {
      _lastError = 'Không thể kết nối máy chủ.';
      debugPrint('LỖI CẬP NHẬT ĐÁNH GIÁ: $e');
      return false;
    }
  }

  Future<bool> deleteReview(String reviewId) async {
    try {
      await ApiClient.instance.delete('/community/reviews/$reviewId');
      if (_myReviewsCount > 0) _myReviewsCount--;
      notifyListeners();
      return true;
    } catch (_) {
      return false;
    }
  }
}
