import 'package:flutter/material.dart';
import 'package:smarttrip/theme/app_colors.dart';

class FeedActionBar extends StatelessWidget {
  final int likesCount;
  final int commentsCount;
  final bool isLiked;
  final VoidCallback? onLikePressed;
  final VoidCallback? onCommentPressed;

  const FeedActionBar({
    super.key,
    required this.likesCount,
    required this.commentsCount,
    this.isLiked = false,
    this.onLikePressed,
    this.onCommentPressed,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final iconColor = isDark ? Colors.grey.shade400 : AppColors.textSecondary;

    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Row(
        children: [
          // Like Button
          InkWell(
            onTap: onLikePressed,
            borderRadius: BorderRadius.circular(16),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
              child: Row(
                children: [
                  Icon(
                    isLiked ? Icons.favorite_rounded : Icons.favorite_border_rounded,
                    size: 20,
                    color: isLiked ? const Color(0xFFEF4444) : iconColor,
                  ),
                  const SizedBox(width: 6),
                  Text(
                    '$likesCount',
                    style: TextStyle(
                      fontFamily: 'Be Vietnam Pro',
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: isLiked ? const Color(0xFFEF4444) : iconColor,
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(width: 16),
          // Comment Button
          InkWell(
            onTap: onCommentPressed,
            borderRadius: BorderRadius.circular(16),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
              child: Row(
                children: [
                  Icon(
                    Icons.chat_bubble_outline_rounded,
                    size: 19,
                    color: iconColor,
                  ),
                  const SizedBox(width: 6),
                  Text(
                    '$commentsCount',
                    style: TextStyle(
                      fontFamily: 'Be Vietnam Pro',
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: iconColor,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

