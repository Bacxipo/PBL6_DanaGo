import 'package:flutter/material.dart';
import 'package:smarttrip/models/destination_item.dart';
import 'package:smarttrip/models/event_item.dart';
import 'package:smarttrip/screens/explore/detail_place_screen.dart';
import 'package:smarttrip/screens/home/event_detail_screen.dart';
import 'package:smarttrip/theme/app_colors.dart';
import 'package:smarttrip/widgets/favorites/favorite_empty_state.dart';
import 'package:smarttrip/widgets/favorites/favorite_place_card.dart';
import 'package:smarttrip/services/favorite_service.dart';
import 'package:smarttrip/services/event_service.dart';
import 'package:smarttrip/widgets/home/event_card.dart';

class FavoritesScreen extends StatefulWidget {
  const FavoritesScreen({super.key});

  @override
  State<FavoritesScreen> createState() => _FavoritesScreenState();
}

class _FavoritesScreenState extends State<FavoritesScreen> {
  final TextEditingController _searchCtrl = TextEditingController();
  List<DestinationItem> _favorites = [];
  List<EventItem> _favoriteEvents = [];
  bool _isLoading = true;
  String _selectedType = 'places';

  String _selectedCategory = 'Tất cả';

  List<String> get _categories => [
    'Tất cả',
    ..._favorites.map((e) => e.category).where((c) => c.isNotEmpty).toSet(),
  ];

  @override
  void initState() {
    super.initState();
    _loadFavorites();
  }

  Future<void> _loadFavorites() async {
    setState(() => _isLoading = true);
    final results = await Future.wait([
      FavoriteService.instance.getFavorites(),
      EventService.instance.getFavoriteEvents(),
    ]);
    if (mounted) {
      setState(() {
        _favorites = results[0] as List<DestinationItem>;
        _favoriteEvents = results[1] as List<EventItem>;
        _isLoading = false;
      });
    }
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  List<DestinationItem> get _filteredFavorites {
    final query = _searchCtrl.text.trim().toLowerCase();
    return _favorites.where((item) {
      final matchesQuery =
          query.isEmpty ||
          item.title.toLowerCase().contains(query) ||
          (item.address ?? '').toLowerCase().contains(query);

      final matchesCategory =
          _selectedCategory == 'Tất cả' ||
          item.category.toUpperCase().contains(_selectedCategory.toUpperCase());

      return matchesQuery && matchesCategory;
    }).toList();
  }

  List<EventItem> get _filteredEvents {
    final query = _searchCtrl.text.trim().toLowerCase();
    if (query.isEmpty) return _favoriteEvents;
    return _favoriteEvents.where((event) {
      return event.name.toLowerCase().contains(query) ||
          event.locationText.toLowerCase().contains(query);
    }).toList();
  }

  void _removeFavorite(DestinationItem item, int index) async {
    setState(() {
      _favorites.remove(item);
    });
    await FavoriteService.instance.removeFavorite(item.id);
    if (!mounted) return;
    ScaffoldMessenger.of(context).clearSnackBars();
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('Đã bỏ lưu "${item.title}"'),
        action: SnackBarAction(
          label: 'Hoàn tác',
          textColor: AppColors.accent,
          onPressed: () async {
            setState(() {
              _favorites.insert(index.clamp(0, _favorites.length), item);
            });
            await FavoriteService.instance.addFavorite(item.id);
          },
        ),
        duration: const Duration(seconds: 3),
      ),
    );
  }

  void _removeEventFavorite(EventItem event, int index) async {
    setState(() => _favoriteEvents.remove(event));
    await EventService.instance.toggleFavorite(event.id);
    if (!mounted) return;
    ScaffoldMessenger.of(context).clearSnackBars();
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('Đã bỏ lưu "${event.name}"'),
        action: SnackBarAction(
          label: 'Hoàn tác',
          textColor: AppColors.accent,
          onPressed: () async {
            await EventService.instance.toggleFavorite(event.id);
            if (mounted) setState(() => _favoriteEvents.insert(index.clamp(0, _favoriteEvents.length), event));
          },
        ),
        duration: const Duration(seconds: 3),
      ),
    );
  }

  Widget _typeChip(String key, String label, int count, bool isDark) {
    final selected = _selectedType == key;
    return GestureDetector(
      onTap: () => setState(() {
        _selectedType = key;
        _searchCtrl.clear();
      }),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        decoration: BoxDecoration(
          color: selected
              ? AppColors.primary
              : (isDark ? const Color(0xFF1E293B) : Colors.white),
          borderRadius: BorderRadius.circular(20),
          border: Border.all(
            color: selected
                ? AppColors.primary
                : (isDark ? Colors.white12 : Colors.grey.shade200),
          ),
        ),
        child: Text(
          '$label ($count)',
          style: TextStyle(
            fontFamily: 'Be Vietnam Pro',
            fontSize: 12,
            fontWeight: FontWeight.w700,
            color: selected
                ? Colors.white
                : (isDark ? Colors.white70 : AppColors.textSecondary),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final list = _filteredFavorites;
    final eventList = _filteredEvents;
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(
        backgroundColor: Theme.of(context).cardColor,
        elevation: 0,
        leading: IconButton(
          icon: Icon(
            Icons.arrow_back_ios_new_rounded,
            color: isDark ? Colors.white : AppColors.textPrimary,
            size: 20,
          ),
          onPressed: () => Navigator.pop(context),
        ),
        title: Text(
          'Địa điểm và sự kiện yêu thích',
          style: TextStyle(
            fontFamily: 'Be Vietnam Pro',
            fontSize: 18,
            fontWeight: FontWeight.w700,
            color: isDark ? Colors.white : AppColors.textPrimary,
          ),
        ),
        centerTitle: true,
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(1),
          child: Container(
            color: isDark ? Colors.white12 : AppColors.divider,
            height: 1,
          ),
        ),
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
            child: Row(
              children: [
                _typeChip('places', 'Địa điểm', _favorites.length, isDark),
                const SizedBox(width: 8),
                _typeChip('events', 'Sự kiện', _favoriteEvents.length, isDark),
              ],
            ),
          ),
          // Search & Filter Header Container
          Container(
            color: Theme.of(context).cardColor,
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Search Input
                Container(
                  height: 44,
                  decoration: BoxDecoration(
                    color: isDark
                        ? const Color(0xFF0F172A)
                        : AppColors.bgSecondary,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: TextField(
                    controller: _searchCtrl,
                    onChanged: (_) => setState(() {}),
                    textInputAction: TextInputAction.search,
                    style: TextStyle(
                      color: isDark ? Colors.white : AppColors.textPrimary,
                      fontSize: 13,
                    ),
                    decoration: InputDecoration(
                      hintText: _selectedType == 'places'
                          ? 'Tìm kiếm trong địa điểm yêu thích...'
                          : 'Tìm kiếm trong sự kiện yêu thích...',
                      hintStyle: const TextStyle(
                        fontFamily: 'Be Vietnam Pro',
                        fontSize: 13,
                        color: AppColors.textHint,
                      ),
                      prefixIcon: const Icon(
                        Icons.search_rounded,
                        color: AppColors.neutral,
                        size: 20,
                      ),
                      suffixIcon: _searchCtrl.text.isNotEmpty
                          ? GestureDetector(
                              onTap: () {
                                _searchCtrl.clear();
                                setState(() {});
                              },
                              child: const Icon(
                                Icons.clear_rounded,
                                color: AppColors.neutral,
                                size: 18,
                              ),
                            )
                          : null,
                      border: InputBorder.none,
                      contentPadding: const EdgeInsets.symmetric(vertical: 12),
                    ),
                  ),
                ),
                const SizedBox(height: 12),

                if (_selectedType == 'places')
                  // Category Filter Chips
                  SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    physics: const BouncingScrollPhysics(),
                    child: Row(
                      children: _categories.map((cat) {
                      final isSelected = _selectedCategory == cat;
                      return Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: Text(cat),
                          selected: isSelected,
                          onSelected: (selected) {
                            if (selected) {
                              setState(() {
                                _selectedCategory = cat;
                              });
                            }
                          },
                          labelStyle: TextStyle(
                            fontFamily: 'Be Vietnam Pro',
                            fontSize: 12,
                            fontWeight: isSelected
                                ? FontWeight.w600
                                : FontWeight.w400,
                            color: isSelected
                                ? Colors.white
                                : (isDark
                                      ? Colors.grey.shade300
                                      : AppColors.textSecondary),
                          ),
                          selectedColor: AppColors.primary,
                          backgroundColor: isDark
                              ? const Color(0xFF0F172A)
                              : AppColors.bgSecondary,
                          side: BorderSide.none,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(20),
                          ),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 4,
                          ),
                        ),
                      );
                      }).toList(),
                    ),
                  ),
              ],
            ),
          ),

          // Count indicator
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 6),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  _selectedType == 'places'
                      ? '${list.length} địa điểm đã lưu'
                      : '${eventList.length} sự kiện đã lưu',
                  style: const TextStyle(
                    fontFamily: 'Be Vietnam Pro',
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: AppColors.textTertiary,
                  ),
                ),
              ],
            ),
          ),

          // Content List or Empty State
          Expanded(
            child: _isLoading
                ? const Center(
                    child: CircularProgressIndicator(color: AppColors.primary),
                  )
                : (_selectedType == 'places' ? list.isEmpty : eventList.isEmpty)
                ? FavoriteEmptyState(
                    title: _selectedType == 'places'
                        ? 'Chưa có địa điểm yêu thích'
                        : 'Chưa có sự kiện yêu thích',
                    description: _selectedType == 'places'
                        ? 'Hãy khám phá những địa danh tuyệt vời tại Đà Nẵng rồi lưu lại đây nhé!'
                        : 'Hãy khám phá các sự kiện và lễ hội thú vị rồi lưu lại đây nhé!',
                    onExploreTap: () => Navigator.pop(context),
                  )
                : _selectedType == 'places'
                ? ListView.builder(
                    padding: const EdgeInsets.only(top: 4, bottom: 24),
                    physics: const BouncingScrollPhysics(),
                    itemCount: list.length,
                    itemBuilder: (context, index) {
                      final item = list[index];
                      return FavoritePlaceCard(
                        item: item,
                        onTap: () async {
                          await Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (_) => DetailPlaceScreen(item: item),
                            ),
                          );
                          _loadFavorites();
                        },
                        onRemoveFavorite: () => _removeFavorite(item, index),
                      );
                    },
                  )
                : ListView.builder(
                    padding: const EdgeInsets.only(top: 4, bottom: 24),
                    physics: const BouncingScrollPhysics(),
                    itemCount: eventList.length,
                    itemBuilder: (context, index) {
                      final event = eventList[index];
                      return EventCard(
                        event: event,
                        onTap: () async {
                          await Navigator.push(
                            context,
                            MaterialPageRoute(builder: (_) => EventDetailScreen(event: event)),
                          );
                          _loadFavorites();
                        },
                        onFavoriteToggle: () => _removeEventFavorite(event, index),
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}
