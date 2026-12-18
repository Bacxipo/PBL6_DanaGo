import 'package:flutter/material.dart';
import 'package:flutter_svg/svg.dart';
import 'package:smarttrip/models/feed_post_model.dart';
import 'package:smarttrip/services/feed_service.dart';
import 'package:smarttrip/services/auth_service.dart';
import 'package:smarttrip/theme/app_colors.dart';
import 'package:smarttrip/widgets/common/app_cached_image.dart';

class FeedCommentSheet extends StatefulWidget {
  final FeedPostModel post;
  final Function(CommentItem newComment)? onCommentAdded;

  const FeedCommentSheet({super.key, required this.post, this.onCommentAdded});

  static Future<void> show(
    BuildContext context, {
    required FeedPostModel post,
    Function(CommentItem)? onCommentAdded,
  }) {
    return showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) =>
          FeedCommentSheet(post: post, onCommentAdded: onCommentAdded),
    );
  }

  @override
  State<FeedCommentSheet> createState() => _FeedCommentSheetState();
}

class _FeedCommentSheetState extends State<FeedCommentSheet> {
  final TextEditingController _commentController = TextEditingController();
  final FocusNode _focusNode = FocusNode();
  List<CommentItem> _comments = [];
  int? _replyToUserId;
  String? _replyToUserName;
  bool _isSubmitting = false;
  bool _isCommentMutating = false;
  int? _currentUserId;

  @override
  void initState() {
    super.initState();
    _loadComments();
    _loadCurrentUser();
  }

  Future<void> _loadCurrentUser() async {
    final profile = await AuthService.instance.getProfile();
    final id = (profile?['id'] as num?)?.toInt();
    if (mounted) setState(() => _currentUserId = id);
  }

  @override
  void dispose() {
    _commentController.dispose();
    _focusNode.dispose();
    super.dispose();
  }

  Future<void> _loadComments() async {
    final data = await FeedService.instance.getComments(widget.post.id);
    if (mounted) setState(() => _comments = data);
  }

  void _startReply(CommentItem cmt) {
    setState(() {
      _replyToUserId = cmt.authorId;
      _replyToUserName = cmt.authorName;
    });
    final prefix = '@${cmt.authorName} ';
    final current = _commentController.text;
    if (!current.startsWith(prefix)) {
      _commentController.text = prefix;
      _commentController.selection = TextSelection.fromPosition(
        TextPosition(offset: _commentController.text.length),
      );
    }
    _focusNode.requestFocus();
  }

  void _cancelReply() {
    setState(() {
      _replyToUserId = null;
      _replyToUserName = null;
    });
  }

  Future<void> _showCommentActions(CommentItem comment) async {
    final action = await showModalBottomSheet<String>(
      context: context,
      backgroundColor: Theme.of(context).cardColor,
      builder: (sheetContext) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              leading: const Icon(Icons.edit_outlined, color: AppColors.primary),
              title: const Text('Chỉnh sửa bình luận'),
              onTap: () => Navigator.pop(sheetContext, 'edit'),
            ),
            ListTile(
              leading: const Icon(Icons.delete_outline, color: AppColors.error),
              title: const Text('Xóa bình luận'),
              onTap: () => Navigator.pop(sheetContext, 'delete'),
            ),
          ],
        ),
      ),
    );

    if (!mounted) return;
    if (action == 'edit') await _editComment(comment);
    if (action == 'delete') await _deleteComment(comment);
  }

  Future<void> _editComment(CommentItem comment) async {
    final controller = TextEditingController(text: comment.content);
    final content = await showDialog<String>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Chỉnh sửa bình luận'),
        content: TextField(
          controller: controller,
          autofocus: true,
          maxLines: 4,
          decoration: const InputDecoration(hintText: 'Nội dung bình luận'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: const Text('Hủy'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, controller.text.trim()),
            child: const Text('Lưu'),
          ),
        ],
      ),
    );
    controller.dispose();

    if (!mounted || content == null || content.trim().isEmpty) return;
    setState(() => _isCommentMutating = true);
    final updated = await FeedService.instance.updateComment(comment.id, content);
    if (!mounted) return;
    if (updated != null) {
      setState(() {
        comment.content = updated.content;
        _isCommentMutating = false;
      });
    } else {
      setState(() => _isCommentMutating = false);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Không thể chỉnh sửa bình luận.')),
      );
    }
  }

  Future<void> _deleteComment(CommentItem comment) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Xóa bình luận'),
        content: const Text('Bạn có chắc muốn xóa bình luận này không?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Hủy'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            style: FilledButton.styleFrom(backgroundColor: AppColors.error),
            child: const Text('Xóa'),
          ),
        ],
      ),
    );
    if (!mounted || confirmed != true) return;

    setState(() => _isCommentMutating = true);
    final deleted = await FeedService.instance.deleteComment(comment.id);
    if (!mounted) return;
    if (deleted) {
      setState(() {
        _comments.removeWhere((item) => item.id == comment.id);
        widget.post.commentsCount = _comments.length;
        _isCommentMutating = false;
      });
    } else {
      setState(() => _isCommentMutating = false);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Không thể xóa bình luận.')),
      );
    }
  }

  void _submitComment() async {
    if (_isSubmitting) return;
    final text = _commentController.text.trim();
    if (text.isEmpty) return;

    final replyTargetId = _replyToUserId;
    setState(() {
      _isSubmitting = true;
      _replyToUserId = null;
      _replyToUserName = null;
    });
    _commentController.clear();
    FocusScope.of(context).unfocus();

    final created = await FeedService.instance.addComment(
      widget.post.id,
      text,
      replyToUserId: replyTargetId,
    );
    if (!mounted) return;
    setState(() => _isSubmitting = false);
    if (created != null) {
      setState(() {
        _comments.add(created);
        widget.post.commentsCount = _comments.length;
      });
      widget.onCommentAdded?.call(created);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    final safeBottom = MediaQuery.viewPaddingOf(context).bottom;
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Container(
      constraints: BoxConstraints(
        maxHeight: MediaQuery.of(context).size.height * 0.82,
      ),
      decoration: BoxDecoration(
        color: Theme.of(context).cardColor,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
      ),
      child: Column(
        children: [
          Center(
            child: Container(
              margin: const EdgeInsets.only(top: 10, bottom: 6),
              width: 36,
              height: 4,
              decoration: BoxDecoration(
                color: isDark ? Colors.white24 : Colors.grey.shade300,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
          ),
          // Header
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
            child: Row(
              children: [
                Text(
                  'Bình luận (${_comments.length})',
                  style: TextStyle(
                    fontFamily: 'Be Vietnam Pro',
                    fontSize: 16,
                    fontWeight: FontWeight.w700,
                    color: isDark ? Colors.white : AppColors.textPrimary,
                  ),
                ),
                const Spacer(),
                IconButton(
                  icon: Icon(
                    Icons.close_rounded,
                    size: 20,
                    color: isDark ? Colors.white70 : Colors.black87,
                  ),
                  onPressed: () => Navigator.pop(context),
                  visualDensity: VisualDensity.compact,
                ),
              ],
            ),
          ),
          Divider(
            height: 1,
            thickness: 1,
            color: isDark ? Colors.white12 : AppColors.divider,
          ),
          // Comment list
          Expanded(
            child: _comments.isEmpty
                ? const Center(
                    child: Padding(
                      padding: EdgeInsets.all(24.0),
                      child: Text(
                        'Chưa có bình luận nào.\nHãy là người đầu tiên để lại ý kiến!',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontFamily: 'Be Vietnam Pro',
                          fontSize: 14,
                          color: AppColors.neutral,
                        ),
                      ),
                    ),
                  )
                : ListView.separated(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 16,
                      vertical: 12,
                    ),
                    itemCount: _comments.length,
                    separatorBuilder: (context, index) =>
                        const SizedBox(height: 16),
                    itemBuilder: (context, index) {
                      final cmt = _comments[index];
                      return _buildCommentItem(cmt, isDark);
                    },
                  ),
          ),
          // Input field area with reply indicator & keyboard/nav-bar safe insets
          Container(
            padding: EdgeInsets.only(
              left: 16,
              right: 16,
              top: _replyToUserName != null ? 8 : 10,
              bottom: (bottomInset > 0 ? bottomInset : safeBottom) + 12,
            ),
            decoration: BoxDecoration(
              color: Theme.of(context).cardColor,
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: isDark ? 0.2 : 0.04),
                  blurRadius: 8,
                  offset: const Offset(0, -2),
                ),
              ],
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (_replyToUserName != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Row(
                      children: [
                        Icon(
                          Icons.reply_rounded,
                          size: 15,
                          color: AppColors.primary,
                        ),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            'Đang trả lời $_replyToUserName',
                            style: TextStyle(
                              fontFamily: 'Be Vietnam Pro',
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: AppColors.primary,
                            ),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        GestureDetector(
                          onTap: _cancelReply,
                          child: Padding(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 4,
                              vertical: 2,
                            ),
                            child: Icon(
                              Icons.close_rounded,
                              size: 16,
                              color: isDark
                                  ? Colors.white60
                                  : AppColors.textSecondary,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                Row(
                  children: [
                    ClipOval(
                      child: SvgPicture.asset(
                        'assets/images/default-avatar.svg',
                        width: 32,
                        height: 32,
                        fit: BoxFit.cover,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 14),
                        decoration: BoxDecoration(
                          color: isDark
                              ? const Color(0xFF0F172A)
                              : const Color(0xFFEFF5F5),
                          borderRadius: BorderRadius.circular(24),
                        ),
                        child: TextField(
                          controller: _commentController,
                          focusNode: _focusNode,
                          style: TextStyle(
                            color: isDark ? Colors.white : AppColors.textPrimary,
                            fontSize: 13,
                          ),
                          decoration: InputDecoration(
                            hintText: _replyToUserName != null
                                ? 'Trả lời $_replyToUserName...'
                                : 'Thêm bình luận...',
                            hintStyle: const TextStyle(
                              fontFamily: 'Be Vietnam Pro',
                              fontSize: 13,
                              color: AppColors.textHint,
                            ),
                            border: InputBorder.none,
                            isDense: true,
                            contentPadding:
                                const EdgeInsets.symmetric(vertical: 10),
                          ),
                          textInputAction: TextInputAction.send,
                          onSubmitted: (_) => _submitComment(),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    IconButton(
                      onPressed: _isSubmitting ? null : _submitComment,
                      icon: _isSubmitting
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: AppColors.primary,
                              ),
                            )
                          : const Icon(
                              Icons.send_rounded,
                              color: AppColors.primary,
                            ),
                      visualDensity: VisualDensity.compact,
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildCommentItem(CommentItem cmt, bool isDark) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        ClipOval(
          child: cmt.authorAvatar.endsWith('.svg')
              ? SvgPicture.asset(
                  cmt.authorAvatar,
                  width: 40,
                  height: 40,
                  fit: BoxFit.cover,
                )
              : AppCachedImage(
                  imageUrl: cmt.authorAvatar,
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
                ),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 8,
                ),
                decoration: BoxDecoration(
                  color: isDark
                      ? const Color(0xFF0F172A)
                      : const Color(0xFFF3F6F6),
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      cmt.authorName,
                      style: TextStyle(
                        fontFamily: 'Be Vietnam Pro',
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: isDark ? Colors.white : AppColors.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      cmt.content,
                      style: TextStyle(
                        fontFamily: 'Be Vietnam Pro',
                        fontSize: 13,
                        height: 1.35,
                        color: isDark
                            ? Colors.white70
                            : AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 4),
              Row(
                children: [
                  const SizedBox(width: 6),
                  Text(
                    cmt.timeAgo,
                    style: const TextStyle(
                      fontFamily: 'Be Vietnam Pro',
                      fontSize: 11,
                      color: AppColors.neutral,
                    ),
                  ),
                  const SizedBox(width: 14),
                  InkWell(
                    onTap: () => _startReply(cmt),
                    borderRadius: BorderRadius.circular(6),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 4,
                        vertical: 2,
                      ),
                      child: Text(
                        'Trả lời',
                        style: TextStyle(
                          fontFamily: 'Be Vietnam Pro',
                          fontSize: 11.5,
                          fontWeight: FontWeight.w600,
                          color: isDark
                              ? Colors.white70
                              : AppColors.textSecondary,
                        ),
                      ),
                    ),
                  ),
                  if (_currentUserId != null && _currentUserId == cmt.authorId)
                    PopupMenuButton<String>(
                      enabled: !_isCommentMutating,
                      icon: const Icon(Icons.more_horiz, size: 18),
                      onSelected: (_) => _showCommentActions(cmt),
                      itemBuilder: (_) => const [
                        PopupMenuItem(value: 'actions', child: Text('Tùy chọn')),
                      ],
                    ),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }
}
