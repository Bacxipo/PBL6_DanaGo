import 'package:flutter/material.dart';
import 'package:smarttrip/theme/app_colors.dart';

class ItineraryBottomBar extends StatelessWidget {
  final VoidCallback? onAutoSave;
  final VoidCallback? onAddPlace;
  final bool isSaved;
  final bool isSaving;

  const ItineraryBottomBar({
    super.key,
    this.onAutoSave,
    this.onAddPlace,
    this.isSaved = true,
    this.isSaving = false,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
      decoration: BoxDecoration(
        color: Theme.of(context).cardColor,
        boxShadow: const [
          BoxShadow(
            color: Colors.black12,
            blurRadius: 10,
            offset: Offset(0, -3),
          ),
        ],
      ),
      child: Row(
        children: [
          Expanded(
            child: OutlinedButton.icon(
              onPressed: isSaving ? null : (onAutoSave ?? () {}),
              icon: Icon(
                isSaved ? Icons.check_circle_outline_rounded : Icons.save_rounded,
                size: 18,
                color: AppColors.primary,
              ),
              label: Text(
                isSaving
                    ? 'Đang lưu...'
                    : (isSaved ? 'Đã lưu' : 'Lưu thay đổi'),
                style: const TextStyle(color: AppColors.primary),
              ),
              style: OutlinedButton.styleFrom(
                side: const BorderSide(color: AppColors.primary),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                ),
                padding: const EdgeInsets.symmetric(vertical: 14),
              ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: ElevatedButton.icon(
              onPressed: onAddPlace ?? () {},
              icon: const Icon(Icons.add_circle_outline_rounded, size: 18),
              label: const Text('Thêm hoạt động'),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.primary,
                foregroundColor: Colors.white,
                elevation: 0,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                ),
                padding: const EdgeInsets.symmetric(vertical: 14),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
