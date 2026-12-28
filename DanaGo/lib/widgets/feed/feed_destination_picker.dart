import 'package:flutter/material.dart';
import 'package:smarttrip/models/destination_item.dart';
import 'package:smarttrip/services/destination_service.dart';
import 'package:smarttrip/theme/app_colors.dart';
import 'package:smarttrip/widgets/common/app_cached_image.dart';

class FeedDestinationPicker extends StatelessWidget {
  final int? selectedDestinationId;
  final String selectedDestinationName;
  final void Function(int? id, String name) onChanged;

  const FeedDestinationPicker({
    super.key,
    required this.selectedDestinationId,
    required this.selectedDestinationName,
    required this.onChanged,
  });

  Future<void> _pickDestination(BuildContext context) async {
    final list = await DestinationService.instance.getAll();
    if (!context.mounted) return;

    final chosen = await showModalBottomSheet<DestinationItem>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) {
        String query = '';
        return StatefulBuilder(
          builder: (context, setSheetState) {
            final isDarkSheet = Theme.of(context).brightness == Brightness.dark;
            final filtered = list.where((d) {
              final q = query.toLowerCase().trim();
              return d.title.toLowerCase().contains(q) ||
                  d.category.toLowerCase().contains(q);
            }).toList();
            return Container(
              height: MediaQuery.of(context).size.height * 0.7,
              decoration: BoxDecoration(
                color: Theme.of(context).cardColor,
                borderRadius: const BorderRadius.vertical(
                  top: Radius.circular(20),
                ),
              ),
              child: Column(
                children: [
                  Container(
                    margin: const EdgeInsets.symmetric(vertical: 8),
                    width: 40,
                    height: 4,
                    decoration: BoxDecoration(
                      color: isDarkSheet
                          ? Colors.white24
                          : Colors.grey.shade300,
                      borderRadius: BorderRadius.circular(2),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 16,
                      vertical: 4,
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          'Chọn địa điểm gắn kèm',
                          style: TextStyle(
                            fontFamily: 'Be Vietnam Pro',
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                            color: isDarkSheet
                                ? Colors.white
                                : AppColors.textPrimary,
                          ),
                        ),
                        IconButton(
                          icon: Icon(
                            Icons.close_rounded,
                            size: 20,
                            color: isDarkSheet
                                ? Colors.white70
                                : Colors.black87,
                          ),
                          onPressed: () => Navigator.pop(context),
                        ),
                      ],
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 16,
                      vertical: 6,
                    ),
                    child: TextField(
                      onChanged: (val) => setSheetState(() => query = val),
                      decoration: InputDecoration(
                        hintText: 'Tìm địa điểm (Sơn Trà, Mỹ Khê...)...',
                        hintStyle: TextStyle(
                          color: isDarkSheet
                              ? Colors.white38
                              : AppColors.textHint,
                          fontSize: 13,
                        ),
                        prefixIcon: Icon(
                          Icons.search,
                          size: 20,
                          color: isDarkSheet
                              ? Colors.white54
                              : AppColors.neutral,
                        ),
                        isDense: true,
                        filled: true,
                        fillColor: isDarkSheet
                            ? const Color(0xFF1E293B)
                            : const Color(0xFFF3F4F6),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                          borderSide: BorderSide.none,
                        ),
                      ),
                    ),
                  ),
                  Expanded(
                    child: filtered.isEmpty
                        ? Center(
                            child: Text(
                              'Không tìm thấy địa điểm nào',
                              style: TextStyle(
                                color: isDarkSheet
                                    ? Colors.white54
                                    : AppColors.neutral,
                              ),
                            ),
                          )
                        : ListView.separated(
                            itemBuilder: (_, i) {
                              final d = filtered[i];
                              return ListTile(
                                leading: ClipRRect(
                                  borderRadius: BorderRadius.circular(8),
                                  child: AppCachedImage(
                                    imageUrl: d.imageUrl,
                                    width: 44,
                                    height: 44,
                                    memCacheWidth: 120,
                                    fit: BoxFit.cover,
                                    errorWidget: Container(
                                      width: 44,
                                      height: 44,
                                      color: isDarkSheet
                                          ? const Color(0xFF1E293B)
                                          : AppColors.primaryLight,
                                      child: const Icon(
                                        Icons.place,
                                        color: AppColors.primary,
                                        size: 20,
                                      ),
                                    ),
                                  ),
                                ),
                                title: Text(
                                  d.title,
                                  style: TextStyle(
                                    fontSize: 14,
                                    color: isDarkSheet
                                        ? Colors.white
                                        : AppColors.textPrimary,
                                  ),
                                ),
                                subtitle: Text(
                                  d.category,
                                  style: TextStyle(
                                    fontSize: 12,
                                    color: isDarkSheet
                                        ? Colors.white54
                                        : AppColors.neutral,
                                  ),
                                ),
                                onTap: () => Navigator.pop(context, d),
                              );
                            },
                            separatorBuilder: (_, _) =>
                                const Divider(height: 1),
                            itemCount: filtered.length,
                          ),
                  ),
                ],
              ),
            );
          },
        );
      },
    );

    if (chosen != null) {
      onChanged(int.tryParse(chosen.id), chosen.title);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final hasSelection =
        selectedDestinationId != null && selectedDestinationName.isNotEmpty;

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: Theme.of(context).cardColor,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: isDark ? Colors.white10 : AppColors.borderLight,
        ),
      ),
      child: Row(
        children: [
          const Icon(
            Icons.location_on_rounded,
            size: 18,
            color: AppColors.accent,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              hasSelection
                  ? selectedDestinationName
                  : 'Gắn địa điểm (không bắt buộc)',
              style: TextStyle(
                fontFamily: 'Be Vietnam Pro',
                fontSize: 13,
                fontWeight: hasSelection ? FontWeight.w600 : FontWeight.w400,
                color: hasSelection ? AppColors.primary : AppColors.textHint,
              ),
            ),
          ),
          if (hasSelection)
            IconButton(
              onPressed: () => onChanged(null, ''),
              icon: const Icon(
                Icons.close_rounded,
                size: 18,
                color: AppColors.neutral,
              ),
            ),
          TextButton(
            onPressed: () => _pickDestination(context),
            child: Text(
              hasSelection ? 'Đổi' : 'Chọn',
              style: const TextStyle(
                fontFamily: 'Be Vietnam Pro',
                fontSize: 13,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
