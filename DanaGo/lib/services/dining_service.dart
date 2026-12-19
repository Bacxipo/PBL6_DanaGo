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
}
