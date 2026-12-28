import 'package:smarttrip/models/dining_item.dart';
import 'package:smarttrip/services/api_client.dart';

class DiningService {
  DiningService._();
  static final DiningService instance = DiningService._();
  final ApiClient _api = ApiClient.instance;

  Future<List<DiningItem>> getDinings({
    String? search,
    String? type,
    String? district,
    String? region,
    double? maxPrice,
    String status = 'APPROVED',
  }) async {
    try {
      final queryParams = <String, String>{};
      if (status.isNotEmpty) queryParams['status'] = status;
      if (search != null && search.trim().isNotEmpty) {
        queryParams['search'] = search.trim();
      }
      if (type != null && type.isNotEmpty && type != 'Tất cả') {
        queryParams['type'] = type;
      }
      if (district != null && district.isNotEmpty && district != 'Tất cả') {
        queryParams['district'] = district;
      }
      if (region != null && region.isNotEmpty && region != 'Tất cả') {
        queryParams['region'] = region;
      }
      if (maxPrice != null && maxPrice > 0) {
        queryParams['maxPrice'] = maxPrice.round().toString();
      }

      final queryString = Uri(queryParameters: queryParams).query;
      final endpoint =
          queryString.isNotEmpty ? '/dinings?$queryString' : '/dinings';
      final response = await _api.get(endpoint);
      if (response is List) {
        return response
            .whereType<Map<String, dynamic>>()
            .map(DiningItem.fromJson)
            .toList();
      }
      return [];
    } catch (_) {
      return [];
    }
  }

  Future<DiningItem?> createProposal({
    required String name,
    required String type,
    required String district,
    String? address,
    String? dishes,
    double? priceMin,
    double? priceMax,
    String? openTime,
    String? closeTime,
    String? description,
    String? addressUrl,
    List<String> imagePaths = const [],
  }) async {
    final body = <String, dynamic>{
      'name': name.trim(),
      'type': type,
      'district': district.trim(),
      if (address != null && address.trim().isNotEmpty)
        'address': address.trim(),
      if (dishes != null && dishes.trim().isNotEmpty) 'dishes': dishes.trim(),
      'priceMin': ?priceMin,
      'priceMax': ?priceMax,
      if (openTime != null && openTime.trim().isNotEmpty)
        'openTime': openTime.trim(),
      if (closeTime != null && closeTime.trim().isNotEmpty)
        'closeTime': closeTime.trim(),
      if (description != null && description.trim().isNotEmpty)
        'description': description.trim(),
      if (addressUrl != null && addressUrl.trim().isNotEmpty)
        'addressUrl': addressUrl.trim(),
    };
    final created = await _api.post('/dinings', body: body);
    if (created is Map<String, dynamic>) {
      final id = created['id'];
      if (id != null && imagePaths.isNotEmpty) {
        await _api.uploadFiles('/dinings/$id/images', imagePaths);
      }
      return DiningItem.fromJson(created);
    }
    return null;
  }
}
