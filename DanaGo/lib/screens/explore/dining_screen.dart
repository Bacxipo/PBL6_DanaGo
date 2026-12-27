import 'package:flutter/material.dart';
import 'package:smarttrip/models/dining_item.dart';
import 'package:smarttrip/services/dining_service.dart';
import 'package:smarttrip/theme/app_colors.dart';

class DiningScreen extends StatefulWidget {
  final int? initialDiningId;
  final String? initialSearch;

  const DiningScreen({
    super.key,
    this.initialDiningId,
    this.initialSearch,
  });

  @override
  State<DiningScreen> createState() => _DiningScreenState();
}

class _DiningScreenState extends State<DiningScreen> {
  final GlobalKey<ScaffoldState> _scaffoldKey = GlobalKey<ScaffoldState>();
  final TextEditingController _searchController = TextEditingController();

  List<DiningItem> _allDinings = [];
  bool _isLoading = true;
  bool _didAutoOpenDetail = false;

  // Bộ lọc bên trái
  String _selectedType = 'Tất cả';
  String _selectedRegion = 'Tất cả';
  String _selectedDistrict = 'Tất cả';
  String _selectedTimeSlot = 'Tất cả';
  double _maxPrice = 1000000;

  static const List<Map<String, String>> _typeOptions = [
    {'value': 'Tất cả', 'label': 'Tất cả loại hình'},
    {'value': 'quan_an', 'label': 'Quán ăn địa phương'},
    {'value': 'nha_hang', 'label': 'Nhà hàng'},
    {'value': 'ca_phe', 'label': 'Cà phê & Tiệm trà'},
  ];

  static const List<Map<String, String>> _timeSlotOptions = [
    {'value': 'Tất cả', 'label': 'Mọi khung giờ'},
    {'value': 'breakfast', 'label': 'Ăn sáng (≤ 08:00)'},
    {'value': 'lunch_dinner', 'label': 'Trưa & Tối'},
    {'value': 'late_night', 'label': 'Mở khuya (≥ 22:00)'},
  ];

  static const Map<String, List<String>> _regionDistrictMap = {
    'Đà Nẵng nội thành': [
      'Hải Châu',
      'Sơn Trà',
      'Ngũ Hành Sơn',
      'Thanh Khê',
      'Liên Chiểu',
      'Cẩm Lệ',
    ],
    'Hòa Vang - Bà Nà': ['Hòa Vang', 'Bà Nà'],
    'Hội An - Điện Bàn': ['Hội An', 'Điện Bàn'],
    'Cù Lao Chàm': ['Cù Lao Chàm', 'Tân Hiệp'],
    'Duy Xuyên - Mỹ Sơn': ['Duy Xuyên', 'Mỹ Sơn'],
    'Nam Quảng Nam': ['Tam Kỳ', 'Núi Thành', 'Thăng Bình', 'Phú Ninh'],
    'Tây Bắc Quảng Nam': ['Đông Giang', 'Tây Giang', 'Đại Lộc'],
    'Tây Nam Quảng Nam': ['Nam Giang', 'Phước Sơn', 'Bắc Trà My', 'Nam Trà My', 'Tiên Phước'],
  };

  @override
  void initState() {
    super.initState();
    final initialQ = widget.initialSearch?.trim() ?? '';
    if (initialQ.isNotEmpty) {
      _searchController.text = initialQ;
    }
    _loadInitialData();
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _loadInitialData() async {
    setState(() => _isLoading = true);
    final items = await DiningService.instance.getDinings();
    if (!mounted) return;
    setState(() {
      _allDinings = items;
      _isLoading = false;
    });

    if (!_didAutoOpenDetail &&
        (widget.initialDiningId != null ||
            (widget.initialSearch?.trim().isNotEmpty ?? false))) {
      _didAutoOpenDetail = true;
      DiningItem? matched;
      if (widget.initialDiningId != null) {
        for (final item in items) {
          if (item.id == widget.initialDiningId) {
            matched = item;
            break;
          }
        }
      }
      final q = widget.initialSearch?.trim().toLowerCase() ?? '';
      if (matched == null && q.isNotEmpty) {
        for (final item in items) {
          if (item.name.toLowerCase() == q) {
            matched = item;
            break;
          }
        }
        matched ??= items
            .where((item) => item.name.toLowerCase().contains(q))
            .cast<DiningItem?>()
            .firstWhere((e) => e != null, orElse: () => null);
      }
      if (matched != null) {
        final target = matched;
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (!mounted) return;
          final isDark = Theme.of(context).brightness == Brightness.dark;
          _showDiningDetailSheet(target, isDark);
        });
      }
    }
  }

  List<String> get _availableDistricts {
    final set = <String>{'Tất cả'};
    for (final d in _allDinings) {
      if (d.district.trim().isNotEmpty) {
        set.add(d.district.trim());
      }
    }
    return set.toList();
  }

  int _hmToMinutes(String hm, int fallback) {
    final parts = hm.split(':');
    if (parts.length < 2) return fallback;
    final h = int.tryParse(parts[0]) ?? (fallback ~/ 60);
    final m = int.tryParse(parts[1]) ?? (fallback % 60);
    return h * 60 + m;
  }

  List<DiningItem> get _filteredDinings {
    final q = _searchController.text.trim().toLowerCase();
    return _allDinings.where((item) {
      if (q.isNotEmpty) {
        final matchName = item.name.toLowerCase().contains(q);
        final matchDishes = (item.dishes ?? '').toLowerCase().contains(q);
        final matchAddr = item.address.toLowerCase().contains(q);
        final matchDist = item.district.toLowerCase().contains(q);
        final matchDesc = (item.description ?? '').toLowerCase().contains(q);
        if (!matchName && !matchDishes && !matchAddr && !matchDist && !matchDesc) {
          return false;
        }
      }
      if (_selectedType != 'Tất cả' && item.type != _selectedType) {
        return false;
      }
      if (_selectedRegion != 'Tất cả') {
        if (item.region != null && item.region == _selectedRegion) {
          // khớp trực tiếp từ backend
        } else {
          final allowed = _regionDistrictMap[_selectedRegion] ?? [];
          final distLower = item.district.toLowerCase();
          final matched = allowed.any((d) => distLower.contains(d.toLowerCase()));
          if (!matched) return false;
        }
      }
      if (_selectedDistrict != 'Tất cả' &&
          !item.district.toLowerCase().contains(_selectedDistrict.toLowerCase())) {
        return false;
      }
      if (_maxPrice < 1000000) {
        final refPrice = (item.priceMin ?? item.priceMax ?? 0).toDouble();
        if (refPrice > _maxPrice) return false;
      }
      if (_selectedTimeSlot != 'Tất cả') {
        final openM = _hmToMinutes(item.openTime, 360);
        final closeM = _hmToMinutes(item.closeTime, 1320);
        if (_selectedTimeSlot == 'breakfast' && openM > 480) return false;
        if (_selectedTimeSlot == 'late_night' && closeM < 1320) return false;
        if (_selectedTimeSlot == 'lunch_dinner' && closeM < 720) return false;
      }
      return true;
    }).toList();
  }

  int get _activeFilterCount {
    int count = 0;
    if (_selectedType != 'Tất cả') count++;
    if (_selectedRegion != 'Tất cả') count++;
    if (_selectedDistrict != 'Tất cả') count++;
    if (_selectedTimeSlot != 'Tất cả') count++;
    if (_maxPrice < 1000000) count++;
    return count;
  }

  void _resetFilters() {
    setState(() {
      _searchController.clear();
      _selectedType = 'Tất cả';
      _selectedRegion = 'Tất cả';
      _selectedDistrict = 'Tất cả';
      _selectedTimeSlot = 'Tất cả';
      _maxPrice = 1000000;
    });
  }

  String _formatVnd(num amount) {
    final s = amount.round().toString();
    final reg = RegExp(r'\B(?=(\d{3})+(?!\d))');
    return '${s.replaceAllMapped(reg, (m) => '.')}đ';
  }

  String _formatPriceRange(DiningItem item) {
    final pMin = item.priceMin ?? 0;
    final pMax = item.priceMax ?? 0;
    if (pMin > 0 && pMax > 0 && pMax > pMin) {
      return '${_formatVnd(pMin)} - ${_formatVnd(pMax)}';
    }
    if (pMin > 0) return 'Từ ${_formatVnd(pMin)}';
    if (pMax > 0) return 'Đến ${_formatVnd(pMax)}';
    return 'Tùy theo món';
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final filtered = _filteredDinings;

    return Scaffold(
      key: _scaffoldKey,
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      drawer: _buildFilterDrawer(isDark),
      appBar: AppBar(
        backgroundColor: isDark ? const Color(0xFF1A202C) : Colors.white,
        elevation: 0.5,
        leading: IconButton(
          icon: Icon(
            Icons.arrow_back_ios_new_rounded,
            size: 18,
            color: isDark ? Colors.white : AppColors.textPrimary,
          ),
          onPressed: () => Navigator.pop(context),
        ),
        title: Text(
          'Ẩm thực Đà Nẵng & Quảng Nam',
          style: TextStyle(
            fontFamily: 'Be Vietnam Pro',
            fontSize: 16.5,
            fontWeight: FontWeight.w800,
            color: isDark ? Colors.white : AppColors.textPrimary,
          ),
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: InkWell(
              borderRadius: BorderRadius.circular(12),
              onTap: () => _scaffoldKey.currentState?.openDrawer(),
              child: Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                decoration: BoxDecoration(
                  color: AppColors.primary.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(
                    color: AppColors.primary.withValues(alpha: 0.35),
                  ),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(
                      Icons.tune_rounded,
                      size: 16,
                      color: AppColors.primary,
                    ),
                    const SizedBox(width: 5),
                    Text(
                      _activeFilterCount > 0
                          ? 'Bộ lọc ($_activeFilterCount)'
                          : 'Bộ lọc',
                      style: const TextStyle(
                        fontFamily: 'Be Vietnam Pro',
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: AppColors.primary,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
      body: Column(
        children: [
          // Thanh tìm kiếm + chip loại quán
          Container(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
            color: isDark ? const Color(0xFF1A202C) : Colors.white,
            child: Column(
              children: [
                Row(
                  children: [
                    InkWell(
                      onTap: () => _scaffoldKey.currentState?.openDrawer(),
                      borderRadius: BorderRadius.circular(12),
                      child: Container(
                        padding: const EdgeInsets.all(11),
                        decoration: BoxDecoration(
                          color: AppColors.primary,
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: const Icon(
                          Icons.filter_list_rounded,
                          color: Colors.white,
                          size: 20,
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: TextField(
                        controller: _searchController,
                        onChanged: (_) => setState(() {}),
                        decoration: InputDecoration(
                          hintText: 'Tìm tên quán, mì Quảng, hải sản, cà phê...',
                          hintStyle: const TextStyle(
                            fontFamily: 'Be Vietnam Pro',
                            fontSize: 13,
                          ),
                          prefixIcon:
                              const Icon(Icons.search_rounded, size: 19),
                          suffixIcon: _searchController.text.isNotEmpty
                              ? IconButton(
                                  icon: const Icon(Icons.close, size: 17),
                                  onPressed: () {
                                    _searchController.clear();
                                    setState(() {});
                                  },
                                )
                              : null,
                          contentPadding: const EdgeInsets.symmetric(
                            horizontal: 14,
                            vertical: 10,
                          ),
                          filled: true,
                          fillColor: isDark
                              ? const Color(0xFF2D3748)
                              : const Color(0xFFF1F5F9),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: BorderSide.none,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                SizedBox(
                  height: 34,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: _typeOptions.length,
                    separatorBuilder: (_, _) => const SizedBox(width: 8),
                    itemBuilder: (context, idx) {
                      final opt = _typeOptions[idx];
                      final isSelected = _selectedType == opt['value'];
                      return ChoiceChip(
                        label: Text(
                          opt['label']!,
                          style: TextStyle(
                            fontFamily: 'Be Vietnam Pro',
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: isSelected
                                ? Colors.white
                                : (isDark
                                    ? Colors.white70
                                    : AppColors.textPrimary),
                          ),
                        ),
                        selected: isSelected,
                        selectedColor: AppColors.primary,
                        onSelected: (_) {
                          setState(() => _selectedType = opt['value']!);
                        },
                      );
                    },
                  ),
                ),
              ],
            ),
          ),

          // Dòng thống kê kết quả
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 6),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  'Tìm thấy ${filtered.length} địa điểm ẩm thực',
                  style: TextStyle(
                    fontFamily: 'Be Vietnam Pro',
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: isDark ? Colors.white70 : Colors.blueGrey.shade700,
                  ),
                ),
                if (_activeFilterCount > 0)
                  GestureDetector(
                    onTap: _resetFilters,
                    child: const Text(
                      'Xóa bộ lọc',
                      style: TextStyle(
                        fontFamily: 'Be Vietnam Pro',
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: Colors.redAccent,
                      ),
                    ),
                  ),
              ],
            ),
          ),

          // Danh sách quán ăn / cà phê
          Expanded(
            child: _isLoading
                ? const Center(child: CircularProgressIndicator())
                : filtered.isEmpty
                    ? Center(
                        child: Padding(
                          padding: const EdgeInsets.all(24),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                Icons.restaurant_menu_rounded,
                                size: 54,
                                color: Colors.grey.shade400,
                              ),
                              const SizedBox(height: 12),
                              const Text(
                                'Không tìm thấy quán ăn / cà phê phù hợp.',
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  fontFamily: 'Be Vietnam Pro',
                                  fontSize: 14,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              const SizedBox(height: 10),
                              ElevatedButton.icon(
                                onPressed: _resetFilters,
                                icon: const Icon(Icons.refresh, size: 16),
                                label: const Text('Đặt lại bộ lọc'),
                              ),
                            ],
                          ),
                        ),
                      )
                    : RefreshIndicator(
                        onRefresh: _loadInitialData,
                        child: ListView.separated(
                          padding: const EdgeInsets.fromLTRB(16, 6, 16, 24),
                          itemCount: filtered.length,
                          separatorBuilder: (_, _) =>
                              const SizedBox(height: 14),
                          itemBuilder: (context, index) {
                            final item = filtered[index];
                            return _buildDiningCard(item, isDark);
                          },
                        ),
                      ),
          ),
        ],
      ),
    );
  }

  Widget _buildFilterDrawer(bool isDark) {
    return Drawer(
      width: MediaQuery.of(context).size.width * 0.84,
      backgroundColor: isDark ? const Color(0xFF1A202C) : Colors.white,
      child: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
              decoration: BoxDecoration(
                border: Border(
                  bottom: BorderSide(
                    color: isDark ? Colors.white12 : Colors.grey.shade200,
                  ),
                ),
              ),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Row(
                    children: [
                      Icon(
                        Icons.restaurant_menu_rounded,
                        color: AppColors.primary,
                        size: 20,
                      ),
                      SizedBox(width: 8),
                      Text(
                        'Bộ lọc ẩm thực',
                        style: TextStyle(
                          fontFamily: 'Be Vietnam Pro',
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ],
                  ),
                  TextButton(
                    onPressed: _resetFilters,
                    child: const Text(
                      'Đặt lại',
                      style: TextStyle(
                        fontFamily: 'Be Vietnam Pro',
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: Colors.redAccent,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _buildSectionTitle('🍜 Loại hình ẩm thực'),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: _typeOptions.map((opt) {
                        final selected = _selectedType == opt['value'];
                        return ChoiceChip(
                          label: Text(
                            opt['label']!,
                            style: TextStyle(
                              fontFamily: 'Be Vietnam Pro',
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: selected
                                  ? Colors.white
                                  : (isDark
                                      ? Colors.white70
                                      : AppColors.textPrimary),
                            ),
                          ),
                          selected: selected,
                          selectedColor: AppColors.primary,
                          onSelected: (_) =>
                              setState(() => _selectedType = opt['value']!),
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 20),

                    _buildSectionTitle('📍 Khu vực'),
                    const SizedBox(height: 8),
                    DropdownButtonFormField<String>(
                      initialValue: _selectedRegion,
                      decoration: InputDecoration(
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 10,
                        ),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(10),
                        ),
                      ),
                      items: [
                        const DropdownMenuItem(
                          value: 'Tất cả',
                          child: Text('Tất cả khu vực'),
                        ),
                        ..._regionDistrictMap.keys.map(
                          (r) => DropdownMenuItem(value: r, child: Text(r)),
                        ),
                      ],
                      onChanged: (val) {
                        setState(() => _selectedRegion = val ?? 'Tất cả');
                      },
                    ),
                    const SizedBox(height: 12),

                    _buildSectionTitle('🗺️ Quận / Huyện chi tiết'),
                    const SizedBox(height: 8),
                    DropdownButtonFormField<String>(
                      initialValue:
                          _availableDistricts.contains(_selectedDistrict)
                              ? _selectedDistrict
                              : 'Tất cả',
                      decoration: InputDecoration(
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 10,
                        ),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(10),
                        ),
                      ),
                      items: _availableDistricts
                          .map(
                            (d) => DropdownMenuItem(
                              value: d,
                              child:
                                  Text(d == 'Tất cả' ? 'Tất cả quận/huyện' : d),
                            ),
                          )
                          .toList(),
                      onChanged: (val) {
                        setState(() => _selectedDistrict = val ?? 'Tất cả');
                      },
                    ),
                    const SizedBox(height: 20),

                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        _buildSectionTitle('💰 Giá tối đa / người'),
                        Text(
                          _maxPrice >= 1000000
                              ? 'Không giới hạn'
                              : _formatVnd(_maxPrice),
                          style: const TextStyle(
                            fontFamily: 'Be Vietnam Pro',
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: AppColors.primary,
                          ),
                        ),
                      ],
                    ),
                    Slider(
                      value: _maxPrice,
                      min: 30000,
                      max: 1000000,
                      divisions: 97,
                      activeColor: AppColors.primary,
                      onChanged: (val) => setState(() => _maxPrice = val),
                    ),
                    const SizedBox(height: 16),

                    _buildSectionTitle('🕒 Khung giờ phục vụ'),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: _timeSlotOptions.map((opt) {
                        final selected = _selectedTimeSlot == opt['value'];
                        return ChoiceChip(
                          label: Text(
                            opt['label']!,
                            style: TextStyle(
                              fontFamily: 'Be Vietnam Pro',
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: selected
                                  ? Colors.white
                                  : (isDark
                                      ? Colors.white70
                                      : AppColors.textPrimary),
                            ),
                          ),
                          selected: selected,
                          selectedColor: AppColors.primary,
                          onSelected: (_) =>
                              setState(() => _selectedTimeSlot = opt['value']!),
                        );
                      }).toList(),
                    ),
                  ],
                ),
              ),
            ),
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                border: Border(
                  top: BorderSide(
                    color: isDark ? Colors.white12 : Colors.grey.shade200,
                  ),
                ),
              ),
              child: SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 13),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                  onPressed: () => Navigator.pop(context),
                  child: Text(
                    'Xem ${_filteredDinings.length} địa điểm ẩm thực',
                    style: const TextStyle(
                      fontFamily: 'Be Vietnam Pro',
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSectionTitle(String title) {
    return Text(
      title,
      style: const TextStyle(
        fontFamily: 'Be Vietnam Pro',
        fontSize: 13,
        fontWeight: FontWeight.w700,
      ),
    );
  }

  Widget _buildDiningCard(DiningItem item, bool isDark) {
    final dishes = item.dishList;
    return GestureDetector(
      onTap: () => _showDiningDetailSheet(item, isDark),
      child: Container(
        decoration: BoxDecoration(
          color: isDark ? const Color(0xFF1E293B) : Colors.white,
          borderRadius: BorderRadius.circular(16),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.06),
              blurRadius: 10,
              offset: const Offset(0, 4),
            ),
          ],
        ),
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Stack(
              children: [
                SizedBox(
                  height: 175,
                  width: double.infinity,
                  child: Image.network(
                    item.thumbnailUrl,
                    fit: BoxFit.cover,
                    errorBuilder: (_, _, _) => Container(
                      color: Colors.blueGrey.shade100,
                      child: Center(
                        child: Icon(
                          item.type == 'ca_phe'
                              ? Icons.local_cafe_rounded
                              : Icons.restaurant_rounded,
                          size: 44,
                          color: Colors.blueGrey,
                        ),
                      ),
                    ),
                  ),
                ),
                Positioned(
                  top: 10,
                  left: 10,
                  child: Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                    decoration: BoxDecoration(
                      color: Colors.black.withValues(alpha: 0.65),
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          item.type == 'ca_phe'
                              ? Icons.local_cafe_rounded
                              : Icons.restaurant_rounded,
                          size: 12,
                          color: Colors.white,
                        ),
                        const SizedBox(width: 4),
                        Text(
                          item.typeLabel,
                          style: const TextStyle(
                            fontFamily: 'Be Vietnam Pro',
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: Colors.white,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                Positioned(
                  top: 10,
                  right: 10,
                  child: Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                    decoration: BoxDecoration(
                      color: Colors.amber.shade600,
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(Icons.star_rounded,
                            size: 14, color: Colors.white),
                        const SizedBox(width: 3),
                        Text(
                          item.avgRating.toStringAsFixed(1),
                          style: const TextStyle(
                            fontFamily: 'Be Vietnam Pro',
                            fontSize: 11,
                            fontWeight: FontWeight.w800,
                            color: Colors.white,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
            Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    item.name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontFamily: 'Be Vietnam Pro',
                      fontSize: 15,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 5),
                  Row(
                    children: [
                      const Icon(
                        Icons.location_on_outlined,
                        size: 14,
                        color: AppColors.primary,
                      ),
                      const SizedBox(width: 4),
                      Expanded(
                        child: Text(
                          item.address.isNotEmpty ? item.address : item.district,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontFamily: 'Be Vietnam Pro',
                            fontSize: 12,
                            color: isDark
                                ? Colors.white70
                                : Colors.blueGrey.shade600,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      const Icon(
                        Icons.access_time_rounded,
                        size: 13,
                        color: Colors.orange,
                      ),
                      const SizedBox(width: 3),
                      Text(
                        '${item.openTime}–${item.closeTime}',
                        style: const TextStyle(
                          fontFamily: 'Be Vietnam Pro',
                          fontSize: 11.5,
                          fontWeight: FontWeight.w600,
                          color: Colors.orange,
                        ),
                      ),
                    ],
                  ),
                  if (dishes.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: dishes.take(3).map((dish) {
                        return Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 3,
                          ),
                          decoration: BoxDecoration(
                            color: Colors.amber.withValues(alpha: 0.14),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Text(
                            '🍽️ $dish',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontFamily: 'Be Vietnam Pro',
                              fontSize: 11,
                              fontWeight: FontWeight.w600,
                              color: isDark
                                  ? Colors.amber.shade200
                                  : Colors.brown.shade800,
                            ),
                          ),
                        );
                      }).toList(),
                    ),
                  ],
                  const SizedBox(height: 10),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Khoảng giá / người',
                            style: TextStyle(
                              fontFamily: 'Be Vietnam Pro',
                              fontSize: 11,
                              color: Colors.grey,
                            ),
                          ),
                          Text(
                            _formatPriceRange(item),
                            style: const TextStyle(
                              fontFamily: 'Be Vietnam Pro',
                              fontSize: 14.5,
                              fontWeight: FontWeight.w800,
                              color: AppColors.primary,
                            ),
                          ),
                        ],
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 7,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.primary,
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: const Text(
                          'Xem chi tiết',
                          style: TextStyle(
                            fontFamily: 'Be Vietnam Pro',
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: Colors.white,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _showDiningDetailSheet(DiningItem item, bool isDark) {
    final dishes = item.dishList;
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: isDark ? const Color(0xFF1A202C) : Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (context) {
        return DraggableScrollableSheet(
          expand: false,
          initialChildSize: 0.78,
          maxChildSize: 0.92,
          minChildSize: 0.5,
          builder: (context, scrollController) {
            return SingleChildScrollView(
              controller: scrollController,
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Center(
                    child: Container(
                      width: 44,
                      height: 4,
                      margin: const EdgeInsets.only(bottom: 16),
                      decoration: BoxDecoration(
                        color: Colors.grey.shade400,
                        borderRadius: BorderRadius.circular(4),
                      ),
                    ),
                  ),
                  ClipRRect(
                    borderRadius: BorderRadius.circular(16),
                    child: SizedBox(
                      height: 210,
                      width: double.infinity,
                      child: item.images.length > 1
                          ? PageView.builder(
                              itemCount: item.images.length,
                              itemBuilder: (context, i) => Image.network(
                                item.images[i].imageUrl,
                                fit: BoxFit.cover,
                              ),
                            )
                          : Image.network(
                              item.thumbnailUrl,
                              fit: BoxFit.cover,
                            ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.primary.withValues(alpha: 0.12),
                          borderRadius: BorderRadius.circular(20),
                        ),
                        child: Text(
                          item.typeLabel,
                          style: const TextStyle(
                            fontFamily: 'Be Vietnam Pro',
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: AppColors.primary,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      const Icon(Icons.star_rounded,
                          size: 16, color: Colors.amber),
                      const SizedBox(width: 3),
                      Text(
                        '${item.avgRating.toStringAsFixed(1)} / 5.0',
                        style: const TextStyle(
                          fontFamily: 'Be Vietnam Pro',
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Text(
                    item.name,
                    style: const TextStyle(
                      fontFamily: 'Be Vietnam Pro',
                      fontSize: 19,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    '📍 Địa chỉ: ${item.address.isNotEmpty ? item.address : item.district}',
                    style: TextStyle(
                      fontFamily: 'Be Vietnam Pro',
                      fontSize: 13,
                      color:
                          isDark ? Colors.white70 : Colors.blueGrey.shade700,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    '🕒 Giờ mở cửa: ${item.openTime} – ${item.closeTime}',
                    style: TextStyle(
                      fontFamily: 'Be Vietnam Pro',
                      fontSize: 12.5,
                      color:
                          isDark ? Colors.white60 : Colors.blueGrey.shade600,
                    ),
                  ),
                  const SizedBox(height: 14),
                  Text(
                    '${_formatPriceRange(item)} / người',
                    style: const TextStyle(
                      fontFamily: 'Be Vietnam Pro',
                      fontSize: 18,
                      fontWeight: FontWeight.w800,
                      color: AppColors.primary,
                    ),
                  ),
                  if (dishes.isNotEmpty) ...[
                    const SizedBox(height: 16),
                    const Text(
                      'Món đặc trưng nên thử',
                      style: TextStyle(
                        fontFamily: 'Be Vietnam Pro',
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: dishes.map((dish) {
                        return Chip(
                          label: Text(
                            '🍽️ $dish',
                            style: const TextStyle(
                              fontFamily: 'Be Vietnam Pro',
                              fontSize: 12,
                            ),
                          ),
                        );
                      }).toList(),
                    ),
                  ],
                  if (item.description != null &&
                      item.description!.trim().isNotEmpty) ...[
                    const SizedBox(height: 14),
                    const Text(
                      'Giới thiệu',
                      style: TextStyle(
                        fontFamily: 'Be Vietnam Pro',
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      item.description!,
                      style: TextStyle(
                        fontFamily: 'Be Vietnam Pro',
                        fontSize: 13,
                        height: 1.5,
                        color:
                            isDark ? Colors.white70 : Colors.blueGrey.shade800,
                      ),
                    ),
                  ],
                ],
              ),
            );
          },
        );
      },
    );
  }
}
