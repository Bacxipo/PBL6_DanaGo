class DiningImageItem {
  final int id;
  final String imageUrl;

  DiningImageItem({
    required this.id,
    required this.imageUrl,
  });

  factory DiningImageItem.fromJson(Map<String, dynamic> json) {
    return DiningImageItem(
      id: (json['id'] as num?)?.toInt() ?? 0,
      imageUrl: json['imageUrl']?.toString() ?? '',
    );
  }
}

class DiningItem {
  final int id;
  final String name;
  final String type;
  final String address;
  final String district;
  final String? region;
  final double latitude;
  final double longitude;
  final String? dishes;
  final int? priceMin;
  final int? priceMax;
  final String priceUnit;
  final String openTime;
  final String closeTime;
  final double avgRating;
  final String? description;
  final String status;
  final String? addressUrl;
  final List<DiningImageItem> images;

  DiningItem({
    required this.id,
    required this.name,
    required this.type,
    required this.address,
    required this.district,
    this.region,
    required this.latitude,
    required this.longitude,
    this.dishes,
    this.priceMin,
    this.priceMax,
    required this.priceUnit,
    required this.openTime,
    required this.closeTime,
    required this.avgRating,
    this.description,
    required this.status,
    this.addressUrl,
    required this.images,
  });

  String get typeLabel {
    switch (type) {
      case 'quan_an':
        return 'Quán ăn địa phương';
      case 'nha_hang':
        return 'Nhà hàng';
      case 'ca_phe':
        return 'Cà phê & Tiệm trà';
      default:
        return type;
    }
  }

  List<String> get dishList {
    if (dishes == null || dishes!.trim().isEmpty) return [];
    return dishes!
        .split(',')
        .map((e) => e.trim())
        .where((e) => e.isNotEmpty)
        .toList();
  }

  String get thumbnailUrl {
    if (images.isNotEmpty && images.first.imageUrl.isNotEmpty) {
      return images.first.imageUrl;
    }
    return 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=600';
  }

  factory DiningItem.fromJson(Map<String, dynamic> json) {
    final rawImages = (json['images'] as List?) ?? [];
    return DiningItem(
      id: (json['id'] as num?)?.toInt() ?? 0,
      name: json['name']?.toString() ?? 'Địa điểm ẩm thực',
      type: json['type']?.toString() ?? 'quan_an',
      address: json['address']?.toString() ?? '',
      district: json['district']?.toString() ?? 'Đà Nẵng',
      region: json['region']?.toString(),
      latitude: (json['latitude'] as num?)?.toDouble() ?? 16.0678,
      longitude: (json['longitude'] as num?)?.toDouble() ?? 108.2208,
      dishes: json['dishes']?.toString(),
      priceMin: (json['priceMin'] as num?)?.toInt(),
      priceMax: (json['priceMax'] as num?)?.toInt(),
      priceUnit: json['priceUnit']?.toString() ?? 'per_person',
      openTime: json['openTime']?.toString() ?? '06:00',
      closeTime: json['closeTime']?.toString() ?? '22:00',
      avgRating: (json['avgRating'] as num?)?.toDouble() ?? 4.4,
      description: json['description']?.toString(),
      status: json['status']?.toString() ?? 'APPROVED',
      addressUrl: json['addressUrl']?.toString(),
      images: rawImages
          .whereType<Map<String, dynamic>>()
          .map(DiningImageItem.fromJson)
          .toList(),
    );
  }
}
