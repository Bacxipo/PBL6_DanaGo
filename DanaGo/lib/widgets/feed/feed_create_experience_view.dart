import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_svg/svg.dart';
import 'package:smarttrip/services/auth_service.dart';
import 'package:smarttrip/theme/app_colors.dart';
import 'package:smarttrip/widgets/common/app_cached_image.dart';
import 'package:smarttrip/widgets/feed/feed_destination_picker.dart';

class FeedCreateExperienceView extends StatefulWidget {
  final TextEditingController contentController;
  final List<String> selectedImages;
  final VoidCallback? onAddImage;
  final int? selectedDestinationId;
  final String selectedDestinationName;
  final void Function(int? id, String name)? onDestinationSelected;
  final Function(int index)? onRemoveImage;

  const FeedCreateExperienceView({
    super.key,
    required this.contentController,
    this.selectedImages = const [],
    this.onAddImage,
    this.selectedDestinationId,
    this.selectedDestinationName = '',
    this.onDestinationSelected,
    this.onRemoveImage,
  });

  @override
  State<FeedCreateExperienceView> createState() =>
      _FeedCreateExperienceViewState();
}

class _FeedCreateExperienceViewState extends State<FeedCreateExperienceView> {
  String _userName = 'Bạn';
  String _userAvatar = '';
  final List<String> _suggestedHashtags = const [
    '#CheckInDaNang',
    '#SonTra',
    '#MyKheBeach',
    '#BanhTrangCuon',
    '#DaNangTrip',
  ];

  @override
  void initState() {
    super.initState();
    _loadUser();
  }

  Future<void> _loadUser() async {
    final p = await AuthService.instance.getProfile();
    if (p != null && mounted) {
      setState(() {
        _userName = p['fullName'] as String? ?? 'Bạn';
        _userAvatar = p['avatarUrl'] as String? ?? '';
      });
    }
  }

  void _addHashtag(String tag) {
    final current = widget.contentController.text;
    if (!current.contains(tag)) {
      final updated = current.isEmpty ? '$tag ' : '$current $tag ';
      widget.contentController.value = TextEditingValue(
        text: updated,
        selection: TextSelection.collapsed(offset: updated.length),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return ListView(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      children: [
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: Theme.of(context).cardColor,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(
              color: isDark ? Colors.white10 : AppColors.borderLight,
            ),
          ),
          child: Row(
            children: [
              ClipOval(
                child: _userAvatar.isNotEmpty
                    ? AppCachedImage(
                        imageUrl: _userAvatar,
                        width: 40,
                        height: 40,
                        memCacheWidth: 96,
                        fit: BoxFit.cover,
                        errorWidget: SvgPicture.asset(
                          'assets/images/default-avatar.svg',
                          width: 40,
                          height: 40,
                          fit: BoxFit.cover,
                        ),
                      )
                    : SvgPicture.asset(
                        'assets/images/default-avatar.svg',
                        width: 40,
                        height: 40,
                        fit: BoxFit.cover,
                      ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      _userName,
                      style: TextStyle(
                        fontFamily: 'Be Vietnam Pro',
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: isDark ? Colors.white : AppColors.textPrimary,
                      ),
                    ),
                    const Text(
                      'Trải nghiệm • Công khai',
                      style: TextStyle(
                        fontFamily: 'Be Vietnam Pro',
                        fontSize: 11,
                        color: AppColors.neutral,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),

        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: Theme.of(context).cardColor,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: isDark ? Colors.white10 : AppColors.borderLight,
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              TextField(
                controller: widget.contentController,
                maxLines: 5,
                maxLength: 1500,
                decoration: const InputDecoration(
                  hintText: 'Lưu lại khoảng khắc mới nhất của bạn nào !',
                  hintStyle: TextStyle(
                    fontFamily: 'Be Vietnam Pro',
                    fontSize: 13,
                    height: 1.45,
                    color: AppColors.textHint,
                  ),
                  border: InputBorder.none,
                  counterText: '',
                ),
                style: TextStyle(
                  fontFamily: 'Be Vietnam Pro',
                  fontSize: 14,
                  height: 1.45,
                  color: isDark ? Colors.white : AppColors.textPrimary,
                ),
              ),
              const SizedBox(height: 6),
              ValueListenableBuilder<TextEditingValue>(
                valueListenable: widget.contentController,
                builder: (context, value, _) {
                  return Align(
                    alignment: Alignment.centerRight,
                    child: Text(
                      '${value.text.length}/1500',
                      style: const TextStyle(
                        fontFamily: 'Be Vietnam Pro',
                        fontSize: 11,
                        color: AppColors.neutral,
                      ),
                    ),
                  );
                },
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),

        SizedBox(
          height: 32,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: _suggestedHashtags.length,
            separatorBuilder: (_, _) => const SizedBox(width: 8),
            itemBuilder: (context, index) {
              final tag = _suggestedHashtags[index];
              return InkWell(
                onTap: () => _addHashtag(tag),
                borderRadius: BorderRadius.circular(16),
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 6,
                  ),
                  decoration: BoxDecoration(
                    color: isDark
                        ? const Color(0xFF1E293B)
                        : const Color(0xFFEFF5F5),
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(
                      color: AppColors.primary.withValues(
                        alpha: isDark ? 0.4 : 0.2,
                      ),
                    ),
                  ),
                  child: Text(
                    tag,
                    style: TextStyle(
                      fontFamily: 'Be Vietnam Pro',
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      color: isDark
                          ? const Color(0xFF38BDF8)
                          : AppColors.primary,
                    ),
                  ),
                ),
              );
            },
          ),
        ),
        const SizedBox(height: 14),

        FeedDestinationPicker(
          selectedDestinationId: widget.selectedDestinationId,
          selectedDestinationName: widget.selectedDestinationName,
          onChanged: (id, name) => widget.onDestinationSelected?.call(id, name),
        ),
        const SizedBox(height: 14),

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
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'Hình ảnh đính kèm',
                    style: TextStyle(
                      fontFamily: 'Be Vietnam Pro',
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: isDark ? Colors.white : AppColors.textPrimary,
                    ),
                  ),
                  Text(
                    '${widget.selectedImages.length}/5 ảnh',
                    style: const TextStyle(
                      fontFamily: 'Be Vietnam Pro',
                      fontSize: 12,
                      color: AppColors.neutral,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              if (widget.selectedImages.isNotEmpty)
                SizedBox(
                  height: 90,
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
                          child: Container(
                            width: 80,
                            decoration: BoxDecoration(
                              color: isDark
                                  ? const Color(0xFF1E293B)
                                  : const Color(0xFFF8FAFC),
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(
                                color: AppColors.primary.withValues(alpha: 0.3),
                              ),
                            ),
                            child: const Icon(
                              Icons.add_photo_alternate_outlined,
                              color: AppColors.primary,
                            ),
                          ),
                        );
                      }
                      return Stack(
                        children: [
                          ClipRRect(
                            borderRadius: BorderRadius.circular(10),
                            child: Image.file(
                              File(widget.selectedImages[index]),
                              width: 80,
                              height: 90,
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
                )
              else
                InkWell(
                  onTap: widget.onAddImage,
                  borderRadius: BorderRadius.circular(12),
                  child: Container(
                    height: 90,
                    width: double.infinity,
                    decoration: BoxDecoration(
                      color: isDark
                          ? const Color(0xFF1E293B)
                          : const Color(0xFFF8FAFC),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: AppColors.primary.withValues(alpha: 0.3),
                      ),
                    ),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(
                          Icons.add_photo_alternate_outlined,
                          size: 28,
                          color: isDark
                              ? const Color(0xFF38BDF8)
                              : AppColors.primary,
                        ),
                        const SizedBox(height: 6),
                        Text(
                          'Thêm ảnh thực tế (tối đa 5 ảnh)',
                          style: TextStyle(
                            fontFamily: 'Be Vietnam Pro',
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: isDark
                                ? const Color(0xFF38BDF8)
                                : AppColors.primary,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: isDark
                ? const Color(0xFF064E3B).withValues(alpha: 0.3)
                : const Color(0xFFF0FDF4),
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: isDark
                  ? const Color(0xFF059669).withValues(alpha: 0.4)
                  : const Color(0xFFBBF7D0),
            ),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Icon(
                Icons.shield_outlined,
                size: 18,
                color: Color(0xFF16A34A),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  'Quy tắc cộng đồng: Bài viết cần chia sẻ thông tin văn minh, hình ảnh chân thực và tôn trọng người dân địa phương Đà Nẵng.',
                  style: TextStyle(
                    fontFamily: 'Be Vietnam Pro',
                    fontSize: 11,
                    height: 1.4,
                    color: isDark
                        ? const Color(0xFF86EFAC)
                        : const Color(0xFF15803D),
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 24),
      ],
    );
  }
}
