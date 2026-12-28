import 'dart:io';
import 'package:flutter/material.dart';
import 'package:smarttrip/services/destination_service.dart';
import 'package:smarttrip/theme/app_colors.dart';

class FeedCreatePlaceView extends StatefulWidget {
  final TextEditingController nameController;
  final TextEditingController descController;
  final Function(Map<String, dynamic> data)? onDataChanged;
  final List<String> selectedImages;
  final VoidCallback? onAddImage;
  final Function(int index)? onRemoveImage;

  const FeedCreatePlaceView({
    super.key,
    required this.nameController,
    required this.descController,
    this.onDataChanged,
    this.selectedImages = const [],
    this.onAddImage,
    this.onRemoveImage,
  });

  @override
  State<FeedCreatePlaceView> createState() => _FeedCreatePlaceViewState();
}

class _FeedCreatePlaceViewState extends State<FeedCreatePlaceView> {
  static const List<String> _districts = [
    'Hải Châu',
    'Sơn Trà',
    'Ngũ Hành Sơn',
    'Thanh Khê',
    'Liên Chiểu',
    'Cẩm Lệ',
    'Hòa Vang',
    'Hội An',
    'Điện Bàn',
    'Duy Xuyên',
    'Tam Kỳ',
    'Núi Thành',
  ];

  static const List<Map<String, String>> _placeKinds = [
    {'id': 'destination', 'label': 'Điểm tham quan'},
    {'id': 'dining', 'label': 'Ẩm thực'},
    {'id': 'lodging', 'label': 'Lưu trú'},
  ];

  static const List<Map<String, String>> _diningTypes = [
    {'value': 'quan_an', 'label': 'Quán ăn'},
    {'value': 'nha_hang', 'label': 'Nhà hàng'},
    {'value': 'ca_phe', 'label': 'Cà phê / Trà'},
  ];

  static const List<String> _lodgingTypes = [
    'Khách sạn',
    'Homestay',
    'Resort',
  ];

  String _placeKind = 'destination';
  String _selectedDistrict = _districts.first;
  int? _selectedCategoryId;
  List<Map<String, dynamic>> _categories = [];
  String _diningType = 'quan_an';
  String _lodgingType = 'Khách sạn';
  bool _isFree = false;

  late final TextEditingController _addressController;
  late final TextEditingController _dishesController;
  late final TextEditingController _pricePerNightController;
  late final TextEditingController _maxGuestsController;
  late final TextEditingController _openTimeController;
  late final TextEditingController _closeTimeController;
  late final TextEditingController _minPriceController;
  late final TextEditingController _maxPriceController;
  late final TextEditingController _addressUrlController;

  @override
  void initState() {
    super.initState();
    _addressController = TextEditingController();
    _dishesController = TextEditingController();
    _pricePerNightController = TextEditingController(text: '500000');
    _maxGuestsController = TextEditingController(text: '2');
    _openTimeController = TextEditingController(text: '07:00');
    _closeTimeController = TextEditingController(text: '22:30');
    _minPriceController = TextEditingController(text: '25.000');
    _maxPriceController = TextEditingController(text: '65.000');
    _addressUrlController = TextEditingController();

    for (final c in [
      _addressController,
      _dishesController,
      _pricePerNightController,
      _maxGuestsController,
      _openTimeController,
      _closeTimeController,
      _minPriceController,
      _maxPriceController,
      _addressUrlController,
    ]) {
      c.addListener(_notifyParent);
    }

    _loadCategories();
    WidgetsBinding.instance.addPostFrameCallback((_) => _notifyParent());
  }

  Future<void> _loadCategories() async {
    final cats = await DestinationService.instance.getCategories();
    if (!mounted) return;
    setState(() {
      _categories = cats
          .where((c) => (c['id'] as num?) != null && (c['id'] as num) > 0)
          .toList();
    });
  }

  void _notifyParent() {
    final openTime = _openTimeController.text.trim();
    final closeTime = _closeTimeController.text.trim();
    final priceFrom = _minPriceController.text.trim();
    final priceTo = _maxPriceController.text.trim();
    final ticketPrice = _isFree
        ? 'Miễn phí'
        : 'Khoảng giá: $priceFrom - $priceTo'
              'đ';

    widget.onDataChanged?.call({
      'placeKind': _placeKind,
      'district': _selectedDistrict,
      'categoryId': _selectedCategoryId,
      'diningType': _diningType,
      'lodgingType': _lodgingType,
      'address': _addressController.text.trim(),
      'dishes': _dishesController.text.trim(),
      'pricePerNight': _pricePerNightController.text.trim(),
      'maxGuests': _maxGuestsController.text.trim(),
      'openTime': openTime,
      'closeTime': closeTime,
      'openHours': '$openTime - $closeTime',
      'isFree': _isFree,
      'priceFrom': priceFrom,
      'priceTo': priceTo,
      'ticketPrice': ticketPrice,
      'addressUrl': _addressUrlController.text.trim(),
    });
  }

  Future<void> _pickTime(TextEditingController controller) async {
    final parts = controller.text.split(':');
    final initial = TimeOfDay(
      hour: int.tryParse(parts.isNotEmpty ? parts[0] : '') ?? 8,
      minute: int.tryParse(parts.length > 1 ? parts[1] : '') ?? 0,
    );
    final picked = await showTimePicker(
      context: context,
      initialTime: initial,
      builder: (ctx, child) => MediaQuery(
        data: MediaQuery.of(ctx).copyWith(alwaysUse24HourFormat: true),
        child: child!,
      ),
    );
    if (picked != null && mounted) {
      final hh = picked.hour.toString().padLeft(2, '0');
      final mm = picked.minute.toString().padLeft(2, '0');
      controller.text = '$hh:$mm';
    }
  }

  @override
  void dispose() {
    _addressController.dispose();
    _dishesController.dispose();
    _pricePerNightController.dispose();
    _maxGuestsController.dispose();
    _openTimeController.dispose();
    _closeTimeController.dispose();
    _minPriceController.dispose();
    _maxPriceController.dispose();
    _addressUrlController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return ListView(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      children: [
        _buildSectionHeader('Loại hình đề xuất'),
        const SizedBox(height: 8),
        Row(
          children: _placeKinds.map((kind) {
            final isSelected = _placeKind == kind['id'];
            return Expanded(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 3),
                child: InkWell(
                  onTap: () {
                    setState(() => _placeKind = kind['id']!);
                    _notifyParent();
                  },
                  borderRadius: BorderRadius.circular(12),
                  child: Container(
                    padding: const EdgeInsets.symmetric(vertical: 10),
                    decoration: BoxDecoration(
                      color: isSelected
                          ? AppColors.primary
                          : (isDark
                                ? const Color(0xFF1E293B)
                                : const Color(0xFFF8FAFC)),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: isSelected
                            ? AppColors.primary
                            : AppColors.borderLight,
                      ),
                    ),
                    alignment: Alignment.center,
                    child: Text(
                      kind['label']!,
                      style: TextStyle(
                        fontFamily: 'Be Vietnam Pro',
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: isSelected
                            ? Colors.white
                            : (isDark ? Colors.white70 : AppColors.textPrimary),
                      ),
                    ),
                  ),
                ),
              ),
            );
          }).toList(),
        ),
        const SizedBox(height: 16),

        _buildSectionHeader('Tên địa điểm mới', isRequired: true),
        const SizedBox(height: 6),
        _buildBoxInput(
          controller: widget.nameController,
          hint: 'VD: Tiệm Cà Phê Rừng Dừa Cẩm Lệ, Bánh Mì Bà Lan CS2...',
          bold: true,
        ),
        const SizedBox(height: 16),

        if (_placeKind == 'destination') ...[
          _buildSectionHeader('Danh mục'),
          const SizedBox(height: 6),
          _buildDropdownBox<int?>(
            value: _selectedCategoryId,
            items: [
              const DropdownMenuItem<int?>(
                value: null,
                child: Text('Chưa chọn danh mục'),
              ),
              ..._categories.map(
                (c) => DropdownMenuItem<int?>(
                  value: (c['id'] as num).toInt(),
                  child: Text((c['name'] ?? '').toString()),
                ),
              ),
            ],
            onChanged: (val) {
              setState(() => _selectedCategoryId = val);
              _notifyParent();
            },
          ),
          const SizedBox(height: 16),
        ],

        if (_placeKind == 'dining') ...[
          _buildSectionHeader('Loại hình ẩm thực'),
          const SizedBox(height: 6),
          _buildDropdownBox<String>(
            value: _diningType,
            items: _diningTypes
                .map(
                  (t) => DropdownMenuItem<String>(
                    value: t['value'],
                    child: Text(t['label']!),
                  ),
                )
                .toList(),
            onChanged: (val) {
              if (val != null) {
                setState(() => _diningType = val);
                _notifyParent();
              }
            },
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: _buildBoxInput(
                  controller: _addressController,
                  hint: 'Địa chỉ cụ thể',
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: _buildBoxInput(
                  controller: _dishesController,
                  hint: 'Món nổi bật (Mì Quảng)',
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
        ],

        if (_placeKind == 'lodging') ...[
          _buildSectionHeader('Thông tin lưu trú'),
          const SizedBox(height: 6),
          _buildDropdownBox<String>(
            value: _lodgingType,
            items: _lodgingTypes
                .map((t) => DropdownMenuItem<String>(value: t, child: Text(t)))
                .toList(),
            onChanged: (val) {
              if (val != null) {
                setState(() => _lodgingType = val);
                _notifyParent();
              }
            },
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Giá/đêm (VNĐ)',
                      style: TextStyle(fontSize: 11, color: AppColors.neutral),
                    ),
                    const SizedBox(height: 4),
                    _buildBoxInput(
                      controller: _pricePerNightController,
                      hint: '500000',
                      keyboardType: TextInputType.number,
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Số khách tối đa',
                      style: TextStyle(fontSize: 11, color: AppColors.neutral),
                    ),
                    const SizedBox(height: 4),
                    _buildBoxInput(
                      controller: _maxGuestsController,
                      hint: '2',
                      keyboardType: TextInputType.number,
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
        ],

        _buildSectionHeader(
          _placeKind == 'lodging'
              ? 'Giờ Check-in & Check-out'
              : 'Giờ mở cửa & Chi phí',
        ),
        const SizedBox(height: 8),
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: Theme.of(context).cardColor,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(
              color: isDark ? Colors.white10 : AppColors.borderLight,
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          _placeKind == 'lodging' ? 'Check-in' : 'Mở cửa',
                          style: const TextStyle(
                            fontSize: 11,
                            color: AppColors.neutral,
                          ),
                        ),
                        const SizedBox(height: 4),
                        _buildTimeField(_openTimeController),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          _placeKind == 'lodging' ? 'Check-out' : 'Đóng cửa',
                          style: const TextStyle(
                            fontSize: 11,
                            color: AppColors.neutral,
                          ),
                        ),
                        const SizedBox(height: 4),
                        _buildTimeField(_closeTimeController),
                      ],
                    ),
                  ),
                ],
              ),
              if (_placeKind != 'lodging') ...[
                const SizedBox(height: 12),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'Khoảng giá tham khảo (VNĐ)',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    Row(
                      children: [
                        Checkbox(
                          value: _isFree,
                          onChanged: (val) {
                            setState(() => _isFree = val ?? false);
                            _notifyParent();
                          },
                          visualDensity: VisualDensity.compact,
                          activeColor: AppColors.primary,
                        ),
                        const Text('Miễn phí', style: TextStyle(fontSize: 11)),
                      ],
                    ),
                  ],
                ),
                if (!_isFree)
                  Row(
                    children: [
                      Expanded(
                        child: _buildBoxInput(
                          controller: _minPriceController,
                          hint: 'Từ: 25.000',
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: _buildBoxInput(
                          controller: _maxPriceController,
                          hint: 'Đến: 65.000',
                        ),
                      ),
                    ],
                  ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 16),

        _buildSectionHeader('Mô tả địa điểm', isRequired: true),
        const SizedBox(height: 6),
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: Theme.of(context).cardColor,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: isDark ? Colors.white10 : AppColors.borderLight,
            ),
          ),
          child: TextField(
            controller: widget.descController,
            maxLines: 4,
            decoration: const InputDecoration(
              hintText:
                  'Chia sẻ mô tả chi tiết, điểm nổi bật, trải nghiệm thực tế...',
              hintStyle: TextStyle(
                fontFamily: 'Be Vietnam Pro',
                fontSize: 13,
                color: AppColors.textHint,
              ),
              border: InputBorder.none,
            ),
            style: const TextStyle(fontSize: 13.5),
          ),
        ),
        const SizedBox(height: 16),

        _buildSectionHeader('Quận/Huyện', isRequired: true),
        const SizedBox(height: 6),
        _buildDropdownBox<String>(
          value: _selectedDistrict,
          items: _districts
              .map((d) => DropdownMenuItem<String>(value: d, child: Text(d)))
              .toList(),
          onChanged: (val) {
            if (val != null) {
              setState(() => _selectedDistrict = val);
              _notifyParent();
            }
          },
        ),
        const SizedBox(height: 16),

        _buildSectionHeader('Đường dẫn bản đồ'),
        const SizedBox(height: 6),
        _buildBoxInput(
          controller: _addressUrlController,
          hint: 'https://maps.google.com/...',
          keyboardType: TextInputType.url,
        ),
        const SizedBox(height: 16),

        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            _buildSectionHeader('Ảnh thực tế', isRequired: true),
            Text(
              '${widget.selectedImages.length}/5 ảnh',
              style: const TextStyle(fontSize: 11, color: AppColors.neutral),
            ),
          ],
        ),
        const SizedBox(height: 8),
        SizedBox(
          height: 85,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: widget.selectedImages.length < 5
                ? widget.selectedImages.length + 1
                : widget.selectedImages.length,
            separatorBuilder: (_, _) => const SizedBox(width: 8),
            itemBuilder: (context, index) {
              if (index == widget.selectedImages.length) {
                return InkWell(
                  onTap: widget.onAddImage,
                  borderRadius: BorderRadius.circular(12),
                  child: Container(
                    width: 85,
                    height: 85,
                    decoration: BoxDecoration(
                      color: isDark
                          ? const Color(0xFF1E293B)
                          : const Color(0xFFF8FAFC),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: AppColors.primary.withValues(alpha: 0.3),
                      ),
                    ),
                    child: const Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(
                          Icons.add_a_photo_outlined,
                          size: 24,
                          color: AppColors.primary,
                        ),
                        SizedBox(height: 4),
                        Text(
                          'Thêm ảnh',
                          style: TextStyle(
                            fontSize: 11,
                            color: AppColors.primary,
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              }
              return Stack(
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(12),
                    child: Image.file(
                      File(widget.selectedImages[index]),
                      width: 85,
                      height: 85,
                      fit: BoxFit.cover,
                    ),
                  ),
                  Positioned(
                    top: 3,
                    right: 3,
                    child: GestureDetector(
                      onTap: () => widget.onRemoveImage?.call(index),
                      child: Container(
                        padding: const EdgeInsets.all(2),
                        decoration: const BoxDecoration(
                          color: Colors.black54,
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(
                          Icons.close,
                          size: 14,
                          color: Colors.white,
                        ),
                      ),
                    ),
                  ),
                ],
              );
            },
          ),
        ),
        const SizedBox(height: 24),
      ],
    );
  }

  Widget _buildSectionHeader(String title, {bool isRequired = false}) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Row(
      children: [
        Text(
          title,
          style: TextStyle(
            fontFamily: 'Be Vietnam Pro',
            fontSize: 13,
            fontWeight: FontWeight.w700,
            color: isDark ? Colors.white : AppColors.textPrimary,
          ),
        ),
        if (isRequired)
          const Text(
            ' *',
            style: TextStyle(color: Colors.red, fontWeight: FontWeight.bold),
          ),
      ],
    );
  }

  Widget _buildBoxInput({
    required TextEditingController controller,
    required String hint,
    bool bold = false,
    TextInputType? keyboardType,
  }) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 2),
      decoration: BoxDecoration(
        color: Theme.of(context).cardColor,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: isDark ? Colors.white10 : AppColors.borderLight,
        ),
      ),
      child: TextField(
        controller: controller,
        keyboardType: keyboardType,
        decoration: InputDecoration(
          hintText: hint,
          hintStyle: const TextStyle(
            fontFamily: 'Be Vietnam Pro',
            fontSize: 12.5,
            color: AppColors.textHint,
          ),
          border: InputBorder.none,
        ),
        style: TextStyle(
          fontFamily: 'Be Vietnam Pro',
          fontSize: 13,
          fontWeight: bold ? FontWeight.w700 : FontWeight.w500,
          color: isDark ? Colors.white : AppColors.textPrimary,
        ),
      ),
    );
  }

  Widget _buildDropdownBox<T>({
    required T value,
    required List<DropdownMenuItem<T>> items,
    required ValueChanged<T?> onChanged,
  }) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12),
      decoration: BoxDecoration(
        color: Theme.of(context).cardColor,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: isDark ? Colors.white10 : AppColors.borderLight,
        ),
      ),
      child: DropdownButtonHideUnderline(
        child: DropdownButton<T>(
          dropdownColor: isDark ? const Color(0xFF1E293B) : Colors.white,
          value: value,
          isExpanded: true,
          items: items,
          onChanged: onChanged,
          style: TextStyle(
            fontFamily: 'Be Vietnam Pro',
            fontSize: 13,
            color: isDark ? Colors.white : AppColors.textPrimary,
          ),
        ),
      ),
    );
  }

  Widget _buildTimeField(TextEditingController controller) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return InkWell(
      onTap: () => _pickTime(controller),
      borderRadius: BorderRadius.circular(10),
      child: Container(
        height: 40,
        padding: const EdgeInsets.symmetric(horizontal: 12),
        decoration: BoxDecoration(
          color: isDark ? const Color(0xFF1E293B) : const Color(0xFFF8FAFC),
          borderRadius: BorderRadius.circular(10),
          border: Border.all(
            color: isDark ? Colors.white12 : AppColors.borderLight,
          ),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            ValueListenableBuilder<TextEditingValue>(
              valueListenable: controller,
              builder: (_, val, _) => Text(
                val.text,
                style: TextStyle(
                  fontFamily: 'Be Vietnam Pro',
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: isDark ? Colors.white : AppColors.textPrimary,
                ),
              ),
            ),
            const Icon(
              Icons.access_time_rounded,
              size: 16,
              color: AppColors.neutral,
            ),
          ],
        ),
      ),
    );
  }
}
