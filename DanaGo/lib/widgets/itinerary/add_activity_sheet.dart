import 'package:flutter/material.dart';
import 'package:smarttrip/models/destination_item.dart';
import 'package:smarttrip/models/dining_item.dart';
import 'package:smarttrip/models/itinerary_model.dart';
import 'package:smarttrip/services/destination_service.dart';
import 'package:smarttrip/services/dining_service.dart';
import 'package:smarttrip/theme/app_colors.dart';
import 'package:smarttrip/widgets/common/app_cached_image.dart';

class _SelectablePlace {
  final int? destinationId;
  final int? diningId;
  final String name;
  final String category;
  final String categoryKey; // 'sightseeing' | 'food' | 'cafe'
  final String address;
  final String imageUrl;
  final double rating;
  final String priceLabel;
  final double budget;
  final String description;
  final double? latitude;
  final double? longitude;

  const _SelectablePlace({
    this.destinationId,
    this.diningId,
    required this.name,
    required this.category,
    required this.categoryKey,
    required this.address,
    required this.imageUrl,
    required this.rating,
    required this.priceLabel,
    required this.budget,
    required this.description,
    this.latitude,
    this.longitude,
  });

  bool get isDining => diningId != null;
}

class AddActivitySheet extends StatefulWidget {
  final int activeDay;
  final String dayLabel;
  final String defaultStartTime;
  final int initialTab; // 0: Địa điểm & Ẩm thực, 1: Di chuyển, 2: Nghỉ ngơi / Khác

  const AddActivitySheet({
    super.key,
    required this.activeDay,
    required this.dayLabel,
    this.defaultStartTime = '08:00',
    this.initialTab = 0,
  });

  @override
  State<AddActivitySheet> createState() => _AddActivitySheetState();
}

class _AddActivitySheetState extends State<AddActivitySheet>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;

  // Tab 1: Places & Dining
  final TextEditingController _searchCtrl = TextEditingController();
  String _placeFilter = 'all'; // 'all' | 'sightseeing' | 'food' | 'cafe'
  List<_SelectablePlace> _allPlaces = [];
  bool _isLoadingPlaces = true;

  // Shared Time Selection
  late TimeOfDay _startTime;
  late TimeOfDay _endTime;

  // Custom Activity Form (Tab 2 & 3)
  String _customType = 'transit'; // 'transit' | 'rest' | 'meal' | 'custom'
  String _vehicle = 'Xe máy';
  final TextEditingController _customNameCtrl = TextEditingController();
  final TextEditingController _locationCtrl = TextEditingController();
  final TextEditingController _budgetCtrl = TextEditingController();
  final TextEditingController _notesCtrl = TextEditingController();
  String? _formError;

  static const List<String> _vehicles = [
    'Xe máy',
    'Taxi / Grab',
    'Ô tô riêng',
    'Đi bộ',
    'Xe buýt',
    'Tàu / Thuyền',
  ];

  @override
  void initState() {
    super.initState();
    final safeTab = widget.initialTab.clamp(0, 2);
    _tabController = TabController(length: 3, vsync: this, initialIndex: safeTab);
    _tabController.addListener(() {
      if (!_tabController.indexIsChanging && mounted) {
        setState(() {
          _formError = null;
          if (_tabController.index == 1) {
            _customType = 'transit';
            if (_customNameCtrl.text.trim().isEmpty) {
              _customNameCtrl.text = 'Di chuyển đến ';
            }
          } else if (_tabController.index == 2 && _customType == 'transit') {
            _customType = 'rest';
          }
        });
      }
    });

    if (safeTab == 1) {
      _customType = 'transit';
      _customNameCtrl.text = 'Di chuyển đến ';
    } else if (safeTab == 2) {
      _customType = 'rest';
    }

    _startTime = _parseTime(widget.defaultStartTime);
    final endHour = (_startTime.hour + 2).clamp(0, 23);
    _endTime = TimeOfDay(hour: endHour, minute: _startTime.minute);
    _loadPlacesAndDinings();
  }

  @override
  void dispose() {
    _tabController.dispose();
    _searchCtrl.dispose();
    _customNameCtrl.dispose();
    _locationCtrl.dispose();
    _budgetCtrl.dispose();
    _notesCtrl.dispose();
    super.dispose();
  }

  TimeOfDay _parseTime(String str) {
    final parts = str.split(':');
    final h = (parts.isNotEmpty ? int.tryParse(parts[0]) : null) ?? 8;
    final m = (parts.length > 1 ? int.tryParse(parts[1]) : null) ?? 0;
    return TimeOfDay(hour: h.clamp(0, 23), minute: m.clamp(0, 59));
  }

  String _fmtTime(TimeOfDay t) =>
      '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}';

  int _toMinutes(TimeOfDay t) => t.hour * 60 + t.minute;

  Future<void> _pickTime(bool isStart) async {
    final picked = await showTimePicker(
      context: context,
      initialTime: isStart ? _startTime : _endTime,
    );
    if (picked == null || !mounted) return;
    setState(() {
      _formError = null;
      if (isStart) {
        _startTime = picked;
        if (_toMinutes(_endTime) <= _toMinutes(_startTime)) {
          final nextMins = (_toMinutes(_startTime) + 120).clamp(0, 23 * 60 + 59);
          _endTime = TimeOfDay(hour: nextMins ~/ 60, minute: nextMins % 60);
        }
      } else {
        _endTime = picked;
      }
    });
  }

  Future<void> _loadPlacesAndDinings() async {
    try {
      final results = await Future.wait([
        DestinationService.instance.getAll(),
        DiningService.instance.getDinings(status: 'APPROVED'),
      ]);
      final destinations = results[0] as List<DestinationItem>;
      final dinings = results[1] as List<DiningItem>;

      final combined = <_SelectablePlace>[];

      for (final d in destinations) {
        final catLower = d.category.toLowerCase();
        final catKey = catLower.contains('ẩm thực') || catLower.contains('ăn')
            ? 'food'
            : (catLower.contains('cà phê') || catLower.contains('trà')
                  ? 'cafe'
                  : 'sightseeing');
        combined.add(
          _SelectablePlace(
            destinationId: int.tryParse(d.id),
            name: d.title,
            category: d.category.isNotEmpty ? d.category : 'Địa điểm tham quan',
            categoryKey: catKey,
            address: d.address ?? 'Đà Nẵng',
            imageUrl: d.imageUrl.isNotEmpty
                ? d.imageUrl
                : ItineraryPlace.defaultPlaceImage,
            rating: d.rating > 0 ? d.rating : 4.5,
            priceLabel: d.tag.isNotEmpty ? d.tag : 'Miễn phí',
            budget: d.price ?? 0,
            description: d.description ?? 'Tham quan & Khám phá',
            latitude: d.latitude,
            longitude: d.longitude,
          ),
        );
      }

      for (final din in dinings) {
        final catKey = din.type == 'ca_phe' ? 'cafe' : 'food';
        final minP = din.priceMin ?? 0;
        final maxP = din.priceMax ?? 0;
        final priceText = minP > 0 && maxP > minP
            ? '${(minP / 1000).round()}k - ${(maxP / 1000).round()}k'
            : (minP > 0 ? 'Từ ${(minP / 1000).round()}k' : 'Tùy món');
        combined.add(
          _SelectablePlace(
            diningId: din.id,
            name: din.name,
            category: din.typeLabel,
            categoryKey: catKey,
            address: din.address.isNotEmpty ? din.address : din.district,
            imageUrl: din.thumbnailUrl,
            rating: din.avgRating > 0 ? din.avgRating : 4.4,
            priceLabel: priceText,
            budget: minP.toDouble(),
            description: din.dishes?.isNotEmpty == true
                ? din.dishes!
                : (din.description ?? 'Thưởng thức ẩm thực địa phương'),
            latitude: din.latitude,
            longitude: din.longitude,
          ),
        );
      }

      if (mounted) {
        setState(() {
          _allPlaces = combined;
          _isLoadingPlaces = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _isLoadingPlaces = false);
    }
  }

  List<_SelectablePlace> get _filteredPlaces {
    final q = _searchCtrl.text.trim().toLowerCase();
    return _allPlaces.where((p) {
      if (_placeFilter != 'all' && p.categoryKey != _placeFilter) return false;
      if (q.isEmpty) return true;
      return p.name.toLowerCase().contains(q) ||
          p.address.toLowerCase().contains(q) ||
          p.category.toLowerCase().contains(q);
    }).toList();
  }

  void _selectPlace(_SelectablePlace place) {
    if (_toMinutes(_endTime) < _toMinutes(_startTime)) {
      setState(() => _formError = 'Giờ kết thúc phải sau giờ bắt đầu.');
      return;
    }
    final sStr = _fmtTime(_startTime);
    final eStr = _fmtTime(_endTime);
    final item = ItineraryPlace(
      destinationId: place.destinationId,
      diningId: place.diningId,
      name: place.name,
      imageUrl: place.imageUrl,
      startTime: sStr,
      endTime: eStr,
      timeRange: '$sStr - $eStr',
      duration: ItineraryPlace.computeDuration(sStr, eStr),
      description: place.description,
      rating: place.rating,
      price: place.priceLabel,
      budget: place.budget,
      travelTime: 'Di chuyển linh hoạt',
      travelMode: place.category,
      address: place.address,
      itemType: place.isDining ? 'dining' : 'attraction',
      tag: place.category,
      latitude: place.latitude,
      longitude: place.longitude,
    );
    Navigator.pop(context, item);
  }

  void _submitCustomActivity() {
    final title = _customNameCtrl.text.trim();
    if (title.isEmpty) {
      setState(() => _formError = 'Vui lòng nhập tên hoạt động.');
      return;
    }
    if (_toMinutes(_endTime) < _toMinutes(_startTime)) {
      setState(() => _formError = 'Giờ kết thúc phải sau giờ bắt đầu.');
      return;
    }

    final sStr = _fmtTime(_startTime);
    final eStr = _fmtTime(_endTime);
    final parsedBudget =
        double.tryParse(_budgetCtrl.text.replaceAll(RegExp(r'[^0-9]'), '')) ??
        0;
    final tag = switch (_customType) {
      'transit' => 'Di chuyển',
      'rest' => 'Nghỉ ngơi',
      'meal' => 'Ăn uống',
      _ => 'Hoạt động',
    };
    final notesText = [
      if (_customType == 'transit') 'Phương tiện: $_vehicle',
      if (_notesCtrl.text.trim().isNotEmpty) _notesCtrl.text.trim(),
    ].join(' • ');

    final item = ItineraryPlace(
      name: title,
      imageUrl: ItineraryPlace.defaultPlaceImage,
      startTime: sStr,
      endTime: eStr,
      timeRange: '$sStr - $eStr',
      duration: ItineraryPlace.computeDuration(sStr, eStr),
      description: notesText.isNotEmpty ? notesText : tag,
      rating: 4.5,
      price: parsedBudget > 0 ? '${parsedBudget.toInt()}đ' : 'Miễn phí',
      budget: parsedBudget,
      travelTime: _customType == 'transit' ? _vehicle : 'Di chuyển linh hoạt',
      travelMode: _customType == 'transit' ? _vehicle : tag,
      address: _locationCtrl.text.trim().isNotEmpty
          ? _locationCtrl.text.trim()
          : 'Đà Nẵng',
      itemType: _customType,
      tag: tag,
    );
    Navigator.pop(context, item);
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Container(
      height: MediaQuery.of(context).size.height * 0.88,
      decoration: BoxDecoration(
        color: Theme.of(context).cardColor,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(26)),
      ),
      child: Column(
        children: [
          // Header
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 16, 12, 8),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Thêm hoạt động • ${widget.dayLabel}',
                        style: TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.bold,
                          color: isDark ? Colors.white : AppColors.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 2),
                      const Text(
                        'Chọn địa điểm tham quan, ẩm thực hoặc di chuyển/nghỉ ngơi',
                        style: TextStyle(fontSize: 12, color: AppColors.textHint),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  onPressed: () => Navigator.pop(context),
                  icon: const Icon(Icons.close_rounded),
                ),
              ],
            ),
          ),

          // Time range bar (shared)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
            child: Row(
              children: [
                Expanded(
                  child: _buildTimeButton(
                    label: 'Bắt đầu',
                    time: _fmtTime(_startTime),
                    onTap: () => _pickTime(true),
                    isDark: isDark,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: _buildTimeButton(
                    label: 'Kết thúc',
                    time: _fmtTime(_endTime),
                    onTap: () => _pickTime(false),
                    isDark: isDark,
                  ),
                ),
              ],
            ),
          ),

          if (_formError != null)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
              child: Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(
                  color: Colors.red.shade50,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: Colors.red.shade200),
                ),
                child: Text(
                  _formError!,
                  style: const TextStyle(color: Colors.red, fontSize: 12),
                ),
              ),
            ),

          // Tabs
          TabBar(
            controller: _tabController,
            labelColor: AppColors.primary,
            unselectedLabelColor: AppColors.textHint,
            indicatorColor: AppColors.primary,
            labelStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold),
            tabs: const [
              Tab(text: 'Địa điểm & Ẩm thực'),
              Tab(text: 'Di chuyển'),
              Tab(text: 'Nghỉ ngơi / Khác'),
            ],
          ),

          Expanded(
            child: TabBarView(
              controller: _tabController,
              children: [
                _buildPlacesTab(isDark),
                _buildCustomTab(isDark, isTransit: true),
                _buildCustomTab(isDark, isTransit: false),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildTimeButton({
    required String label,
    required String time,
    required VoidCallback onTap,
    required bool isDark,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
        decoration: BoxDecoration(
          color: isDark ? const Color(0xFF0F172A) : const Color(0xFFF0FDFA),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: AppColors.primary.withValues(alpha: 0.25),
          ),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: const TextStyle(fontSize: 10, color: AppColors.textHint),
                ),
                Text(
                  time,
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.bold,
                    color: isDark ? Colors.white : AppColors.primary,
                  ),
                ),
              ],
            ),
            const Icon(Icons.access_time_rounded, size: 18, color: AppColors.primary),
          ],
        ),
      ),
    );
  }

  Widget _buildPlacesTab(bool isDark) {
    final places = _filteredPlaces;
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 6),
          child: TextField(
            controller: _searchCtrl,
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(
              hintText: 'Tìm địa điểm tham quan, quán ăn, cà phê...',
              prefixIcon: const Icon(Icons.search_rounded, size: 20),
              filled: true,
              fillColor: isDark ? const Color(0xFF0F172A) : AppColors.bgSecondary,
              contentPadding: const EdgeInsets.symmetric(vertical: 10),
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(14),
                borderSide: BorderSide.none,
              ),
            ),
          ),
        ),
        SizedBox(
          height: 36,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            children: [
              _filterChip('all', 'Tất cả'),
              _filterChip('sightseeing', 'Tham quan'),
              _filterChip('food', 'Ẩm thực'),
              _filterChip('cafe', 'Cà phê'),
            ],
          ),
        ),
        const SizedBox(height: 6),
        Expanded(
          child: _isLoadingPlaces
              ? const Center(
                  child: CircularProgressIndicator(color: AppColors.primary),
                )
              : places.isEmpty
                  ? const Center(
                      child: Text(
                        'Không tìm thấy địa điểm phù hợp',
                        style: TextStyle(color: AppColors.textHint),
                      ),
                    )
                  : ListView.separated(
                      padding: const EdgeInsets.fromLTRB(16, 6, 16, 20),
                      itemCount: places.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 10),
                      itemBuilder: (_, idx) {
                        final p = places[idx];
                        return InkWell(
                          onTap: () => _selectPlace(p),
                          borderRadius: BorderRadius.circular(14),
                          child: Container(
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              color: isDark
                                  ? const Color(0xFF1E293B)
                                  : Colors.white,
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(
                                color: isDark
                                    ? Colors.white12
                                    : AppColors.borderLight,
                              ),
                            ),
                            child: Row(
                              children: [
                                ClipRRect(
                                  borderRadius: BorderRadius.circular(10),
                                  child: AppCachedImage(
                                    imageUrl: p.imageUrl,
                                    width: 60,
                                    height: 60,
                                    memCacheWidth: 160,
                                    fit: BoxFit.cover,
                                  ),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        p.name,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: TextStyle(
                                          fontWeight: FontWeight.bold,
                                          fontSize: 14,
                                          color: isDark
                                              ? Colors.white
                                              : AppColors.textPrimary,
                                        ),
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        '${p.category} • ${p.address}',
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontSize: 11,
                                          color: AppColors.textHint,
                                        ),
                                      ),
                                      const SizedBox(height: 4),
                                      Row(
                                        children: [
                                          const Icon(
                                            Icons.star_rounded,
                                            size: 13,
                                            color: AppColors.starActive,
                                          ),
                                          const SizedBox(width: 3),
                                          Text(
                                            p.rating.toStringAsFixed(1),
                                            style: const TextStyle(
                                              fontSize: 11,
                                              fontWeight: FontWeight.w600,
                                            ),
                                          ),
                                          const SizedBox(width: 10),
                                          Text(
                                            p.priceLabel,
                                            style: const TextStyle(
                                              fontSize: 11,
                                              fontWeight: FontWeight.w600,
                                              color: AppColors.primary,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ],
                                  ),
                                ),
                                const Icon(
                                  Icons.add_circle_outline_rounded,
                                  color: AppColors.primary,
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
        ),
      ],
    );
  }

  Widget _filterChip(String key, String label) {
    final selected = _placeFilter == key;
    return Padding(
      padding: const EdgeInsets.only(right: 8),
      child: ChoiceChip(
        label: Text(label, style: const TextStyle(fontSize: 12)),
        selected: selected,
        onSelected: (_) => setState(() => _placeFilter = key),
        selectedColor: AppColors.primary,
        labelStyle: TextStyle(
          color: selected ? Colors.white : AppColors.textSecondary,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }

  Widget _buildCustomTab(bool isDark, {required bool isTransit}) {
    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(
        16,
        14,
        16,
        MediaQuery.of(context).viewInsets.bottom + 24,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (!isTransit) ...[
            const Text(
              'Loại hoạt động',
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              children: [
                _typeChip('rest', 'Nghỉ ngơi'),
                _typeChip('meal', 'Ăn uống'),
                _typeChip('custom', 'Hoạt động khác'),
              ],
            ),
            const SizedBox(height: 14),
          ] else ...[
            const Text(
              'Phương tiện di chuyển',
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 6,
              children: _vehicles
                  .map(
                    (v) => ChoiceChip(
                      label: Text(v, style: const TextStyle(fontSize: 12)),
                      selected: _vehicle == v,
                      onSelected: (_) => setState(() => _vehicle = v),
                      selectedColor: AppColors.primary,
                      labelStyle: TextStyle(
                        color: _vehicle == v
                            ? Colors.white
                            : AppColors.textSecondary,
                      ),
                    ),
                  )
                  .toList(),
            ),
            const SizedBox(height: 14),
          ],
          TextField(
            controller: _customNameCtrl,
            decoration: InputDecoration(
              labelText: 'Tên hoạt động *',
              hintText: isTransit
                  ? 'VD: Di chuyển đến Bà Nà Hills'
                  : 'VD: Nghỉ trưa tại khách sạn / Chợ đêm...',
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(12),
              ),
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _locationCtrl,
            decoration: InputDecoration(
              labelText: 'Địa điểm (không bắt buộc)',
              hintText: 'VD: Hải Châu, Đà Nẵng',
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(12),
              ),
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _budgetCtrl,
            keyboardType: TextInputType.number,
            decoration: InputDecoration(
              labelText: 'Chi phí dự kiến (VNĐ)',
              hintText: 'VD: 150000',
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(12),
              ),
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _notesCtrl,
            maxLines: 2,
            decoration: InputDecoration(
              labelText: 'Ghi chú',
              hintText: 'Lưu ý thêm cho hoạt động này...',
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(12),
              ),
            ),
          ),
          const SizedBox(height: 18),
          SizedBox(
            width: double.infinity,
            height: 48,
            child: ElevatedButton(
              onPressed: _submitCustomActivity,
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.primary,
                foregroundColor: Colors.white,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
              ),
              child: Text(
                'Thêm vào Ngày ${widget.activeDay}',
                style: const TextStyle(fontWeight: FontWeight.bold),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _typeChip(String typeKey, String label) {
    final selected = _customType == typeKey;
    return ChoiceChip(
      label: Text(label, style: const TextStyle(fontSize: 12)),
      selected: selected,
      onSelected: (_) => setState(() => _customType = typeKey),
      selectedColor: AppColors.primary,
      labelStyle: TextStyle(
        color: selected ? Colors.white : AppColors.textSecondary,
        fontWeight: FontWeight.w600,
      ),
    );
  }
}
