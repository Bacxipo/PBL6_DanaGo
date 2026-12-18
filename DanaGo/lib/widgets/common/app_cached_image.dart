import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';

class AppCachedImage extends StatelessWidget {
  final String imageUrl;
  final double? width;
  final double? height;
  final BoxFit fit;
  final int? memCacheWidth;
  final Widget? errorWidget;

  const AppCachedImage({
    super.key,
    required this.imageUrl,
    this.width,
    this.height,
    this.fit = BoxFit.cover,
    this.memCacheWidth,
    this.errorWidget,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final fallback =
        errorWidget ??
        Container(
          width: width,
          height: height,
          color: isDark ? const Color(0xff1e293b) : const Color(0xffe2e8f0),
          child: const Icon(Icons.broken_image_outlined, size: 22),
        );

    if (imageUrl.trim().isEmpty) {
      return fallback;
    }

    return CachedNetworkImage(
      imageUrl: imageUrl,
      width: width,
      height: height,
      fit: fit,
      memCacheWidth: memCacheWidth,
      placeholder: (_, _) => Container(
        width: width,
        height: height,
        color: isDark ? const Color(0xff1e293b) : const Color(0xffe2e8f0),
      ),
      errorWidget: (_, _, _) => fallback,
    );
  }
}
