import 'dart:io';
import 'package:flutter/material.dart';
import 'package:smarttrip/theme/app_colors.dart';
import 'package:smarttrip/widgets/feed/feed_destination_picker.dart';

class FeedCreateQuestionView extends StatelessWidget {
  final TextEditingController contentController;
  final List<String> selectedImages;
  final VoidCallback? onAddImage;
  final int? selectedDestinationId;
  final String selectedDestinationName;
  final void Function(int? id, String name)? onDestinationSelected;
  final Function(int index)? onRemoveImage;

  const FeedCreateQuestionView({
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
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return ListView(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              'NỘI DUNG CÂU HỎI',
              style: TextStyle(
                fontFamily: 'Be Vietnam Pro',
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: isDark ? Colors.white70 : AppColors.textPrimary,
              ),
            ),
            const Text(
              'Càng rõ càng tốt',
              style: TextStyle(
                fontFamily: 'Be Vietnam Pro',
                fontSize: 11,
                color: AppColors.neutral,
              ),
            ),
          ],
        ),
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
            controller: contentController,
            maxLines: 6,
            decoration: const InputDecoration(
              hintText: 'Bạn muốn đặt câu hỏi gì về du lịch Đà Nẵng nào ?',
              hintStyle: TextStyle(
                fontFamily: 'Be Vietnam Pro',
                fontSize: 13,
                height: 1.45,
                color: AppColors.textHint,
              ),
              border: InputBorder.none,
            ),
            style: TextStyle(
              fontFamily: 'Be Vietnam Pro',
              fontSize: 14,
              height: 1.45,
              color: isDark ? Colors.white : AppColors.textPrimary,
            ),
          ),
        ),
        const SizedBox(height: 14),

        FeedDestinationPicker(
          selectedDestinationId: selectedDestinationId,
          selectedDestinationName: selectedDestinationName,
          onChanged: (id, name) => onDestinationSelected?.call(id, name),
        ),
        const SizedBox(height: 16),

        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              'HÌNH ẢNH ĐÍNH KÈM',
              style: TextStyle(
                fontFamily: 'Be Vietnam Pro',
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: isDark ? Colors.white70 : AppColors.textPrimary,
              ),
            ),
            Text(
              '${selectedImages.length}/5 ảnh',
              style: TextStyle(
                fontFamily: 'Be Vietnam Pro',
                fontSize: 11,
                color: isDark ? Colors.white54 : AppColors.neutral,
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        SizedBox(
          height: 80,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: selectedImages.length < 5
                ? selectedImages.length + 1
                : selectedImages.length,
            separatorBuilder: (_, _) => const SizedBox(width: 8),
            itemBuilder: (context, index) {
              if (index == selectedImages.length) {
                return InkWell(
                  onTap: onAddImage,
                  borderRadius: BorderRadius.circular(12),
                  child: Container(
                    width: 80,
                    height: 80,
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
                          Icons.add_photo_alternate_outlined,
                          size: 24,
                          color: AppColors.primary,
                        ),
                        SizedBox(height: 4),
                        Text(
                          'Thêm ảnh',
                          style: TextStyle(
                            fontFamily: 'Be Vietnam Pro',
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
                      File(selectedImages[index]),
                      width: 80,
                      height: 80,
                      fit: BoxFit.cover,
                    ),
                  ),
                  Positioned(
                    top: 3,
                    right: 3,
                    child: GestureDetector(
                      onTap: () => onRemoveImage?.call(index),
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
        const SizedBox(height: 16),

        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: isDark
                ? const Color(0xFF064E3B).withValues(alpha: 0.3)
                : const Color(0xFFF0FDF4),
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: isDark
                  ? const Color(0xFF059669).withValues(alpha: 0.4)
                  : const Color(0xFFBBF7D0),
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  const Icon(
                    Icons.lightbulb_outline_rounded,
                    size: 18,
                    color: Color(0xFF16A34A),
                  ),
                  const SizedBox(width: 6),
                  Text(
                    'Văn hóa hỏi đáp DanaGO',
                    style: TextStyle(
                      fontFamily: 'Be Vietnam Pro',
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: isDark
                          ? const Color(0xFF86EFAC)
                          : const Color(0xFF15803D),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              _buildGuidelineItem(
                context,
                'Tôn trọng người chia sẻ & người dân bản địa Đà Nẵng.',
              ),
              _buildGuidelineItem(
                context,
                'Ghi rõ khoảng ngân sách ước tính để nhận gợi ý phù hợp.',
              ),
              _buildGuidelineItem(
                context,
                'Thả tim hoặc bấm bình luận cảm ơn cho câu trả lời hữu ích!',
              ),
            ],
          ),
        ),
        const SizedBox(height: 24),
      ],
    );
  }

  Widget _buildGuidelineItem(BuildContext context, String text) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '• ',
            style: TextStyle(
              color: isDark ? const Color(0xFFA7F3D0) : const Color(0xFF166534),
              fontWeight: FontWeight.bold,
            ),
          ),
          Expanded(
            child: Text(
              text,
              style: TextStyle(
                fontFamily: 'Be Vietnam Pro',
                fontSize: 11.5,
                color: isDark
                    ? const Color(0xFFA7F3D0)
                    : const Color(0xFF166534),
                height: 1.35,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
