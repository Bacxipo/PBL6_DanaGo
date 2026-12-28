import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:smarttrip/services/dining_service.dart';
import 'package:smarttrip/services/feed_service.dart';
import 'package:smarttrip/services/lodging_service.dart';
import 'package:smarttrip/theme/app_colors.dart';
import 'package:smarttrip/widgets/feed/feed_create_experience_view.dart';
import 'package:smarttrip/widgets/feed/feed_create_place_view.dart';
import 'package:smarttrip/widgets/feed/feed_create_question_view.dart';
import 'package:smarttrip/widgets/feed/feed_create_tab_bar.dart';

class CreatePostScreen extends StatefulWidget {
  const CreatePostScreen({super.key});

  @override
  State<CreatePostScreen> createState() => _CreatePostScreenState();
}

class _CreatePostScreenState extends State<CreatePostScreen> {
  int _currentTabIndex = 0;
  bool _isSubmitting = false;

  final TextEditingController _expContentController = TextEditingController();
  final TextEditingController _qContentController = TextEditingController();
  final TextEditingController _placeNameController = TextEditingController();
  final TextEditingController _placeDescController = TextEditingController();

  int? _selectedDestinationId;
  String _selectedDestinationName = '';
  final List<String> _selectedImagePaths = [];
  Map<String, dynamic> _placeData = {};
  bool _isPickerActive = false;

  Future<void> _pickImages() async {
    if (_isPickerActive) return;
    _isPickerActive = true;
    try {
      final picker = ImagePicker();
      final images = await picker.pickMultiImage(
        maxWidth: 1920,
        maxHeight: 1920,
        imageQuality: 75,
      );
      if (images.isNotEmpty && mounted) {
        setState(() {
          for (final img in images) {
            if (_selectedImagePaths.length < 5 &&
                !_selectedImagePaths.contains(img.path)) {
              _selectedImagePaths.add(img.path);
            }
          }
        });
      }
    } catch (_) {
      // Bỏ qua lỗi already_active hoặc huỷ chọn
    } finally {
      _isPickerActive = false;
    }
  }

  @override
  void dispose() {
    _expContentController.dispose();
    _qContentController.dispose();
    _placeNameController.dispose();
    _placeDescController.dispose();
    super.dispose();
  }

  void _clearTabData(int tabIndex) {
    switch (tabIndex) {
      case 0:
        _expContentController.clear();
        _selectedDestinationId = null;
        _selectedDestinationName = '';
        _selectedImagePaths.clear();
        break;
      case 1:
        _qContentController.clear();
        _selectedDestinationId = null;
        _selectedDestinationName = '';
        _selectedImagePaths.clear();
        break;
      case 2:
        _placeNameController.clear();
        _placeDescController.clear();
        _selectedImagePaths.clear();
        _placeData = {};
        break;
    }
  }

  void _handleTabChanged(int newIndex) {
    if (_currentTabIndex == newIndex || _isSubmitting) return;
    _clearTabData(_currentTabIndex);
    setState(() => _currentTabIndex = newIndex);
  }

  double? _parsePrice(dynamic raw) {
    final digits = (raw?.toString() ?? '').replaceAll(RegExp(r'[^\d]'), '');
    return digits.isEmpty ? null : double.tryParse(digits);
  }

  Future<void> _submitPost() async {
    if (_isSubmitting) return;

    if (_currentTabIndex == 0 || _currentTabIndex == 1) {
      final isQuestion = _currentTabIndex == 1;
      final content = (isQuestion
              ? _qContentController.text
              : _expContentController.text)
          .trim();
      if (content.isEmpty) {
        _showErrorSnackBar(
          isQuestion
              ? 'Vui lòng nhập nội dung câu hỏi!'
              : 'Vui lòng nhập nội dung bài viết!',
        );
        return;
      }

      setState(() => _isSubmitting = true);
      try {
        final created = await FeedService.instance.createPost(
          content: content,
          postType: isQuestion ? 'QUESTION' : 'NORMAL',
          destinationId: _selectedDestinationId,
          imagePaths: _selectedImagePaths,
        );
        if (!mounted) return;
        if (created != null) {
          _showSuccessSnackBar('Đã gửi bài viết (chờ Admin duyệt)!');
          Navigator.pop(context, created);
        } else {
          _showErrorSnackBar('Không thể đăng bài viết, vui lòng thử lại!');
        }
      } finally {
        if (mounted) setState(() => _isSubmitting = false);
      }
      return;
    }

    // Tab 2: Đề xuất địa điểm / ẩm thực / lưu trú mới (đồng bộ với Web)
    final name = _placeNameController.text.trim();
    final desc = _placeDescController.text.trim();
    final district = (_placeData['district'] ?? '').toString().trim();
    final addressUrl = (_placeData['addressUrl'] ?? '').toString().trim();

    if (name.isEmpty) {
      _showErrorSnackBar('Vui lòng nhập tên địa điểm!');
      return;
    }
    if (district.isEmpty) {
      _showErrorSnackBar('Vui lòng chọn quận/huyện!');
      return;
    }
    if (desc.isEmpty) {
      _showErrorSnackBar('Vui lòng nhập mô tả địa điểm!');
      return;
    }
    if (_selectedImagePaths.isEmpty) {
      _showErrorSnackBar('Vui lòng chọn ít nhất một ảnh thực tế!');
      return;
    }
    if (addressUrl.isNotEmpty) {
      final parsed = Uri.tryParse(addressUrl);
      if (parsed == null ||
          !parsed.hasScheme ||
          (parsed.scheme != 'http' && parsed.scheme != 'https')) {
        _showErrorSnackBar('Đường dẫn bản đồ phải bắt đầu bằng http:// hoặc https://');
        return;
      }
    }

    final placeKind = (_placeData['placeKind'] ?? 'destination').toString();
    setState(() => _isSubmitting = true);

    try {
      if (placeKind == 'dining') {
        final isFree = _placeData['isFree'] == true;
        final created = await DiningService.instance.createProposal(
          name: name,
          type: (_placeData['diningType'] ?? 'quan_an').toString(),
          district: district,
          address: _placeData['address']?.toString(),
          dishes: _placeData['dishes']?.toString(),
          priceMin: isFree ? 0 : _parsePrice(_placeData['priceFrom']),
          priceMax: isFree ? 0 : _parsePrice(_placeData['priceTo']),
          openTime: _placeData['openTime']?.toString(),
          closeTime: _placeData['closeTime']?.toString(),
          description: desc,
          addressUrl: addressUrl.isNotEmpty ? addressUrl : null,
          imagePaths: _selectedImagePaths,
        );
        if (!mounted) return;
        if (created != null) {
          _showSuccessSnackBar(
            'Đã gửi đề xuất quán ăn/ẩm thực! Quản trị viên sẽ duyệt trước khi hiển thị.',
          );
          Navigator.pop(context);
        } else {
          _showErrorSnackBar('Không thể gửi đề xuất ẩm thực, vui lòng thử lại!');
        }
        return;
      }

      if (placeKind == 'lodging') {
        final pricePerNight =
            _parsePrice(_placeData['pricePerNight']) ?? 500000;
        final maxGuests =
            int.tryParse((_placeData['maxGuests'] ?? '2').toString()) ?? 2;
        final created = await LodgingService.instance.createProposal(
          name: name,
          type: (_placeData['lodgingType'] ?? 'Khách sạn').toString(),
          district: district,
          pricePerNight: pricePerNight,
          maxGuests: maxGuests.clamp(1, 50),
          checkin: _placeData['openTime']?.toString(),
          checkout: _placeData['closeTime']?.toString(),
          description: desc,
          addressUrl: addressUrl.isNotEmpty ? addressUrl : null,
          imagePaths: _selectedImagePaths,
        );
        if (!mounted) return;
        if (created != null) {
          _showSuccessSnackBar(
            'Đã gửi đề xuất nơi lưu trú! Quản trị viên sẽ duyệt trước khi hiển thị.',
          );
          Navigator.pop(context);
        } else {
          _showErrorSnackBar('Không thể gửi đề xuất lưu trú, vui lòng thử lại!');
        }
        return;
      }

      final categoryId = _placeData['categoryId'];
      final proposal = <String, dynamic>{
        'name': name,
        'district': district,
        'description': desc,
        if (categoryId is int && categoryId > 0) 'categoryId': categoryId,
        if (addressUrl.isNotEmpty) 'addressUrl': addressUrl,
        'ticketPrice': (_placeData['ticketPrice'] ?? 'Miễn phí').toString(),
        'openHours': (_placeData['openHours'] ?? '07:00 - 22:30').toString(),
      };

      final created = await FeedService.instance.createPost(
        content: desc,
        postType: 'NEW_DESTINATION',
        proposal: proposal,
        imagePaths: _selectedImagePaths,
      );
      if (!mounted) return;
      if (created != null) {
        _showSuccessSnackBar('Đã gửi đề xuất địa điểm (chờ Admin duyệt)!');
        Navigator.pop(context, created);
      } else {
        _showErrorSnackBar('Không thể gửi đề xuất địa điểm, vui lòng thử lại!');
      }
    } catch (e) {
      if (mounted) {
        _showErrorSnackBar(e.toString());
      }
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  void _showSuccessSnackBar(String msg) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(msg),
        backgroundColor: AppColors.primary,
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
      ),
    );
  }

  void _showErrorSnackBar(String msg) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          msg,
          style: const TextStyle(fontFamily: 'Be Vietnam Pro', fontSize: 13),
        ),
        backgroundColor: AppColors.error,
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
      ),
    );
  }

  Widget _buildCurrentTab() {
    switch (_currentTabIndex) {
      case 0:
        return FeedCreateExperienceView(
          key: const ValueKey('tab_experience'),
          contentController: _expContentController,
          selectedDestinationId: _selectedDestinationId,
          selectedDestinationName: _selectedDestinationName,
          onDestinationSelected: (id, name) => setState(() {
            _selectedDestinationId = id;
            _selectedDestinationName = name;
          }),
          selectedImages: _selectedImagePaths,
          onAddImage: _pickImages,
          onRemoveImage: (index) =>
              setState(() => _selectedImagePaths.removeAt(index)),
        );
      case 1:
        return FeedCreateQuestionView(
          key: const ValueKey('tab_question'),
          contentController: _qContentController,
          selectedDestinationId: _selectedDestinationId,
          selectedDestinationName: _selectedDestinationName,
          onDestinationSelected: (id, name) => setState(() {
            _selectedDestinationId = id;
            _selectedDestinationName = name;
          }),
          selectedImages: _selectedImagePaths,
          onAddImage: _pickImages,
          onRemoveImage: (index) =>
              setState(() => _selectedImagePaths.removeAt(index)),
        );
      case 2:
        return FeedCreatePlaceView(
          key: const ValueKey('tab_place'),
          nameController: _placeNameController,
          descController: _placeDescController,
          onDataChanged: (data) => _placeData = data,
          selectedImages: _selectedImagePaths,
          onAddImage: _pickImages,
          onRemoveImage: (index) =>
              setState(() => _selectedImagePaths.removeAt(index)),
        );
      default:
        return const SizedBox.shrink();
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(
        backgroundColor: Theme.of(context).cardColor,
        elevation: 0,
        centerTitle: true,
        leading: TextButton(
          onPressed: _isSubmitting ? null : () => Navigator.pop(context),
          child: Text(
            'Hủy',
            style: TextStyle(
              fontFamily: 'Be Vietnam Pro',
              fontSize: 14,
              color: isDark ? Colors.grey.shade400 : AppColors.neutral,
            ),
          ),
        ),
        title: Text(
          'Tạo bài viết',
          style: TextStyle(
            fontFamily: 'Be Vietnam Pro',
            fontSize: 16,
            fontWeight: FontWeight.w700,
            color: isDark ? Colors.white : AppColors.textPrimary,
          ),
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 12, top: 10, bottom: 10),
            child: ElevatedButton(
              onPressed: _isSubmitting ? null : _submitPost,
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.primary,
                foregroundColor: Colors.white,
                elevation: 0,
                padding: const EdgeInsets.symmetric(horizontal: 16),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(20),
                ),
              ),
              child: Text(
                _isSubmitting ? 'Đang đăng...' : 'Đăng bài',
                style: const TextStyle(
                  fontFamily: 'Be Vietnam Pro',
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            FeedCreateTabBar(
              selectedIndex: _currentTabIndex,
              onTabSelected: _handleTabChanged,
            ),
            Expanded(child: _buildCurrentTab()),
          ],
        ),
      ),
    );
  }
}
