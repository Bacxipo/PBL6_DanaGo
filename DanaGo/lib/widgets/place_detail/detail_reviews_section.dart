import 'package:flutter/material.dart';
import 'package:flutter_svg/svg.dart';
import 'package:smarttrip/models/review_item.dart';
import 'package:smarttrip/theme/app_colors.dart';
import 'package:smarttrip/widgets/common/app_cached_image.dart';

class DetailReviewsSection extends StatelessWidget {
  final List<ReviewItemModel> reviews;
  final VoidCallback onSeeAll;
  final VoidCallback onWriteReview;
  const DetailReviewsSection({
    super.key,
    required this.reviews,
    required this.onSeeAll,
    required this.onWriteReview,
  });
  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Column(
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              'Đánh giá nổi bật',
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.bold,
                color: isDark ? Colors.white : AppColors.textPrimary,
              ),
            ),
            Row(
              children: [
                // Nút Viết đánh giá
                GestureDetector(
                  onTap: onWriteReview,
                  child: Text(
                    '+ Viết đánh giá',
                    style: TextStyle(
                      color: isDark
                          ? const Color(0xFF2DD4BF)
                          : AppColors.primary,
                      fontWeight: FontWeight.bold,
                      fontSize: 14,
                    ),
                  ),
                ),
                const SizedBox(width: 12),
                // Nút Xem tất cả
                GestureDetector(
                  onTap: onSeeAll,
                  child: const Text(
                    'Xem tất cả',
                    style: TextStyle(
                      color: AppColors.textTertiary,
                      fontSize: 13,
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
        const SizedBox(height: 12),
        ListView.separated(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          itemCount: reviews.length,
          separatorBuilder: (_, _) => const SizedBox(height: 12),
          itemBuilder: (context, index) {
            final review = reviews[index];
            return Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: Theme.of(context).cardColor,
                borderRadius: BorderRadius.circular(16),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: isDark ? 0.2 : 0.03),
                    blurRadius: 8,
                    offset: const Offset(0, 2),
                  ),
                ],
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      ClipOval(
                        child: review.avatarUrl.endsWith('.svg')
                            ? SvgPicture.asset(
                                review.avatarUrl,
                                width: 36,
                                height: 36,
                                fit: BoxFit.cover,
                              )
                            : AppCachedImage(
                                imageUrl: review.avatarUrl,
                                width: 36,
                                height: 36,
                                memCacheWidth: 96,
                                fit: BoxFit.cover,
                                errorWidget: SvgPicture.asset(
                                  'assets/images/default-avatar.svg',
                                  width: 36,
                                  height: 36,
                                  fit: BoxFit.cover,
                                ),
                              ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              review.userName,
                              style: TextStyle(
                                fontWeight: FontWeight.bold,
                                fontSize: 14,
                                color: isDark
                                    ? Colors.white
                                    : AppColors.textPrimary,
                              ),
                            ),
                            Text(
                              review.timeAgo,
                              style: const TextStyle(
                                color: AppColors.textHint,
                                fontSize: 12,
                              ),
                            ),
                          ],
                        ),
                      ),
                      Row(
                        children: [
                          const Icon(
                            Icons.star,
                            color: AppColors.starActive,
                            size: 16,
                          ),
                          const SizedBox(width: 4),
                          Text(
                            review.rating.toStringAsFixed(1),
                            style: TextStyle(
                              fontWeight: FontWeight.bold,
                              fontSize: 13,
                              color: isDark ? Colors.white : Colors.black87,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Text(
                    review.comment,
                    style: TextStyle(
                      fontSize: 13,
                      color: isDark ? Colors.white70 : AppColors.textSecondary,
                      height: 1.4,
                    ),
                  ),
                  if (review.images.isNotEmpty) ...[
                    const SizedBox(height: 12),
                    SizedBox(
                      height: 76,
                      child: ListView.separated(
                        scrollDirection: Axis.horizontal,
                        physics: const BouncingScrollPhysics(),
                        itemCount: review.images.length,
                        separatorBuilder: (_, _) => const SizedBox(width: 8),
                        itemBuilder: (context, imgIndex) {
                          return GestureDetector(
                            onTap: () => _openImagePreview(
                              context,
                              review.images,
                              imgIndex,
                            ),
                            child: ClipRRect(
                              borderRadius: BorderRadius.circular(10),
                              child: AppCachedImage(
                                imageUrl: review.images[imgIndex],
                                width: 76,
                                height: 76,
                                memCacheWidth: 220,
                                fit: BoxFit.cover,
                                errorWidget: Container(
                                  width: 76,
                                  height: 76,
                                  color: AppColors.bgSecondary,
                                  child: const Icon(
                                    Icons.image_not_supported_outlined,
                                    color: AppColors.textHint,
                                    size: 20,
                                  ),
                                ),
                              ),
                            ),
                          );
                        },
                      ),
                    ),
                  ],
                ],
              ),
            );
          },
        ),
      ],
    );
  }

  void _openImagePreview(
    BuildContext context,
    List<String> images,
    int initialIndex,
  ) {
    showDialog<void>(
      context: context,
      barrierColor: Colors.black87,
      builder: (dialogCtx) {
        final controller = PageController(initialPage: initialIndex);
        return Dialog(
          backgroundColor: Colors.transparent,
          insetPadding: EdgeInsets.zero,
          child: Stack(
            children: [
              PageView.builder(
                controller: controller,
                itemCount: images.length,
                itemBuilder: (_, idx) => InteractiveViewer(
                  minScale: 0.8,
                  maxScale: 4.0,
                  child: Center(
                    child: AppCachedImage(
                      imageUrl: images[idx],
                      fit: BoxFit.contain,
                    ),
                  ),
                ),
              ),
              Positioned(
                top: 16,
                right: 16,
                child: IconButton(
                  onPressed: () => Navigator.of(dialogCtx).pop(),
                  icon: const Icon(
                    Icons.close_rounded,
                    color: Colors.white,
                    size: 28,
                  ),
                  style: IconButton.styleFrom(
                    backgroundColor: Colors.black54,
                  ),
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}
