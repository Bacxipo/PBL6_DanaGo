import 'package:flutter/material.dart';
import 'package:smarttrip/theme/app_colors.dart';

class FeedActionBar extends StatelessWidget {
  static const List<Map<String, dynamic>> reactions = [
    {'type': 'LIKE', 'emoji': '👍', 'label': 'Thích', 'color': Color(0xFF006971)},
    {'type': 'LOVE', 'emoji': '❤️', 'label': 'Yêu thích', 'color': Color(0xFFEF4444)},
    {'type': 'HAHA', 'emoji': '😆', 'label': 'Haha', 'color': Color(0xFFF59E0B)},
    {'type': 'WOW', 'emoji': '😮', 'label': 'Wow', 'color': Color(0xFFF59E0B)},
    {'type': 'SAD', 'emoji': '😢', 'label': 'Buồn', 'color': Color(0xFFD97706)},
    {'type': 'ANGRY', 'emoji': '😡', 'label': 'Phẫn nộ', 'color': Color(0xFFEA580C)},
  ];

  final int likesCount;
  final int commentsCount;
  final bool isLiked;
  final String? myReaction;
  final Map<String, int>? reactionCounts;
  final bool isBookmarked;
  final VoidCallback? onLikePressed;
  final void Function(String type)? onReactionSelected;
  final VoidCallback? onCommentPressed;
  final VoidCallback? onSharePressed;
  final VoidCallback? onBookmarkPressed;

  const FeedActionBar({
    super.key,
    required this.likesCount,
    required this.commentsCount,
    this.isLiked = false,
    this.myReaction,
    this.reactionCounts,
    this.isBookmarked = false,
    this.onLikePressed,
    this.onReactionSelected,
    this.onCommentPressed,
    this.onSharePressed,
    this.onBookmarkPressed,
  });

  void _showReactionPicker(BuildContext context) {
    if (onReactionSelected == null) return;
    showDialog<void>(
      context: context,
      barrierColor: Colors.black26,
      builder: (dialogCtx) => Center(
        child: Material(
          color: Colors.transparent,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: Theme.of(context).cardColor,
              borderRadius: BorderRadius.circular(32),
              boxShadow: const [
                BoxShadow(
                  color: Colors.black26,
                  blurRadius: 16,
                  offset: Offset(0, 4),
                ),
              ],
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: reactions.map((r) {
                return InkWell(
                  onTap: () {
                    Navigator.pop(dialogCtx);
                    onReactionSelected!(r['type'] as String);
                  },
                  borderRadius: BorderRadius.circular(24),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
                    child: Text(
                      r['emoji'] as String,
                      style: const TextStyle(fontSize: 26),
                    ),
                  ),
                );
              }).toList(),
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final iconColor = isDark ? Colors.grey.shade400 : AppColors.textSecondary;
    final activeType = myReaction ?? (isLiked ? 'LIKE' : null);
    final activeMeta = activeType != null
        ? reactions.firstWhere(
            (r) => r['type'] == activeType,
            orElse: () => reactions.first,
          )
        : null;
    final topEmojis = reactions
        .where((r) => (reactionCounts?[r['type']] ?? 0) > 0)
        .take(3)
        .map((r) => r['emoji'] as String)
        .toList();

    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Row(
        children: [
          // Like / Reaction Button (tap to toggle, long-press to pick reaction)
          InkWell(
            onTap: onLikePressed,
            onLongPress: () => _showReactionPicker(context),
            borderRadius: BorderRadius.circular(16),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
              child: Row(
                children: [
                  if (activeMeta != null)
                    Text(
                      activeMeta['emoji'] as String,
                      style: const TextStyle(fontSize: 18),
                    )
                  else
                    Icon(
                      Icons.favorite_border_rounded,
                      size: 20,
                      color: iconColor,
                    ),
                  if (topEmojis.isNotEmpty && activeMeta == null) ...[
                    const SizedBox(width: 4),
                    Text(
                      topEmojis.join(''),
                      style: const TextStyle(fontSize: 12),
                    ),
                  ],
                  const SizedBox(width: 6),
                  Text(
                    activeMeta != null
                        ? '${activeMeta['label']} · $likesCount'
                        : '$likesCount',
                    style: TextStyle(
                      fontFamily: 'Be Vietnam Pro',
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: activeMeta != null
                          ? (activeMeta['color'] as Color)
                          : iconColor,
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
          const Spacer(),
          // Share Button
          IconButton(
            icon: Icon(Icons.share_outlined, size: 20, color: iconColor),
            onPressed: onSharePressed ??
                () {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                      content: Text('Đã sao chép liên kết bài viết'),
                      duration: Duration(seconds: 1),
                    ),
                  );
                },
            visualDensity: VisualDensity.compact,
            splashRadius: 20,
          ),
          // Bookmark Button
          IconButton(
            icon: Icon(
              isBookmarked ? Icons.bookmark_rounded : Icons.bookmark_border_rounded,
              size: 20,
              color: isBookmarked ? AppColors.primary : iconColor,
            ),
            onPressed: onBookmarkPressed,
            visualDensity: VisualDensity.compact,
            splashRadius: 20,
          ),
        ],
      ),
    );
  }
}

