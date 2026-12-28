import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:smarttrip/models/itinerary_model.dart';
import 'package:smarttrip/screens/explore/detail_place_screen.dart';
import 'package:smarttrip/services/destination_service.dart';
import 'package:smarttrip/services/itinerary_service.dart';
import 'package:smarttrip/theme/app_colors.dart';
import 'package:smarttrip/widgets/ai_plan/ai_plan_map_view.dart';
import 'package:smarttrip/widgets/common/app_cached_image.dart';
import 'package:smarttrip/widgets/itinerary/add_activity_sheet.dart';
import 'package:smarttrip/widgets/itinerary/checklist_bottom_sheet.dart';
import 'package:smarttrip/widgets/itinerary/create_itinerary_sheet.dart';
import 'package:smarttrip/widgets/itinerary/itinerary_bottom_bar.dart';
import 'package:smarttrip/widgets/itinerary/itinerary_day_tab_bar.dart';
import 'package:smarttrip/widgets/itinerary/itinerary_timeline_item.dart';

class ItineraryDetailScreen extends StatefulWidget {
  final Itinerary itinerary;

  const ItineraryDetailScreen({super.key, required this.itinerary});

  @override
  State<ItineraryDetailScreen> createState() => _ItineraryDetailScreenState();
}

class _ItineraryDetailScreenState extends State<ItineraryDetailScreen>
    with TickerProviderStateMixin {
  late TabController _tabController;
  late Itinerary _itinerary;
  int _selectedDay = 0;
  bool _isSaved = true;
  bool _isSaving = false;

  @override
  void initState() {
    super.initState();
    _itinerary = widget.itinerary;
    _initTabController(_itinerary.days.length);
    _refreshFromServer();
  }

  void _initTabController(int length, {int initialIndex = 0}) {
    final safeLen = length <= 0 ? 1 : length;
    final safeIdx = initialIndex.clamp(0, safeLen - 1);
    _tabController = TabController(
      length: safeLen,
      vsync: this,
      initialIndex: safeIdx,
    );
    _selectedDay = safeIdx;
    _tabController.addListener(() {
      if (!_tabController.indexIsChanging && mounted) {
        setState(() => _selectedDay = _tabController.index);
      }
    });
  }

  Future<void> _refreshFromServer() async {
    final dbId = _itinerary.dbId;
    if (dbId == null) return;
    final fresh = await ItineraryService.instance.getItineraryById(dbId);
    if (fresh != null && mounted) {
      final prevLen = _tabController.length;
      final prevIdx = _selectedDay;
      setState(() {
        _itinerary = fresh;
        _isSaved = true;
        if (fresh.days.length != prevLen && fresh.days.isNotEmpty) {
          _tabController.dispose();
          _initTabController(fresh.days.length, initialIndex: prevIdx);
        }
      });
    }
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  Future<bool> _saveItinerary({bool silent = false}) async {
    if (_isSaving) return false;
    setState(() => _isSaving = true);
    HapticFeedback.lightImpact();

    try {
      final saved = await ItineraryService.instance.saveFullItinerary(
        _itinerary.toSavePayload(),
      );
      if (saved != null && mounted) {
        final prevLen = _tabController.length;
        final prevIdx = _selectedDay;
        setState(() {
          _itinerary = saved;
          _isSaved = true;
          if (saved.days.length != prevLen && saved.days.isNotEmpty) {
            _tabController.dispose();
            _initTabController(saved.days.length, initialIndex: prevIdx);
          }
        });
        if (!silent) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('Đã lưu toàn bộ thay đổi lịch trình!'),
              backgroundColor: AppColors.primary,
              behavior: SnackBarBehavior.floating,
              duration: Duration(seconds: 2),
            ),
          );
        }
        return true;
      }
      return false;
    } catch (e) {
      if (mounted && !silent) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Lỗi lưu lịch trình: $e'),
            backgroundColor: Colors.red,
            behavior: SnackBarBehavior.floating,
          ),
        );
      }
      return false;
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  Future<void> _openChecklist() async {
    // Nếu có thay đổi chưa lưu, lưu trước để các điểm đến có ID trong DB
    if (!_isSaved) {
      await _saveItinerary(silent: true);
    }
    if (!mounted) return;
    await showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => ChecklistBottomSheet(itinerary: _itinerary),
    );
    _refreshFromServer();
  }

  String _fmtMinutes(int totalMinutes) {
    final safe = totalMinutes.clamp(0, 23 * 60 + 59);
    final h = (safe ~/ 60).toString().padLeft(2, '0');
    final m = (safe % 60).toString().padLeft(2, '0');
    return '$h:$m';
  }

  int _parseMinutes(String timeStr) {
    final parts = timeStr.split(':');
    final h = (parts.isNotEmpty ? int.tryParse(parts[0]) : null) ?? 8;
    final m = (parts.length > 1 ? int.tryParse(parts[1]) : null) ?? 0;
    return h * 60 + m;
  }

  bool _hasDuplicateStartTime(
    List<ItineraryPlace> places,
    String targetTime, {
    int? excludeIndex,
  }) {
    for (int i = 0; i < places.length; i++) {
      if (i == excludeIndex) continue;
      if (places[i].startTime == targetTime) return true;
    }
    return false;
  }

  String _findNextAvailableTime(
    List<ItineraryPlace> places, {
    String preferred = '08:00',
  }) {
    if (!_hasDuplicateStartTime(places, preferred)) return preferred;
    final startMins = _parseMinutes(preferred);
    for (int mins = startMins + 60; mins < 24 * 60; mins += 60) {
      final candidate = _fmtMinutes(mins);
      if (!_hasDuplicateStartTime(places, candidate)) return candidate;
    }
    for (int mins = 0; mins < 24 * 60; mins += 30) {
      final candidate = _fmtMinutes(mins);
      if (!_hasDuplicateStartTime(places, candidate)) return candidate;
    }
    return preferred;
  }

  String _defaultNextTimeForDay(ItineraryDay day) {
    if (day.places.isEmpty) return '08:00';
    final sorted = [...day.places]
      ..sort((a, b) => a.startTime.compareTo(b.startTime));
    final lastMins = _parseMinutes(sorted.last.startTime);
    return _fmtMinutes((lastMins + 120).clamp(0, 23 * 60));
  }

  Future<void> _openAddActivitySheet(
    int dayListIndex, {
    int initialTab = 0,
  }) async {
    if (_itinerary.days.isEmpty) return;
    final safeIdx = dayListIndex.clamp(0, _itinerary.days.length - 1);
    final currentDay = _itinerary.days[safeIdx];
    final preferredTime = _defaultNextTimeForDay(currentDay);

    final added = await showModalBottomSheet<ItineraryPlace>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => AddActivitySheet(
        activeDay: currentDay.dayIndex,
        dayLabel: '${currentDay.label} (${currentDay.date})',
        defaultStartTime: preferredTime,
        initialTab: initialTab,
      ),
    );

    if (added == null || !mounted) return;

    final updatedDays = List<ItineraryDay>.from(_itinerary.days);
    final currentPlaces = List<ItineraryPlace>.from(currentDay.places);
    final resolvedStart = _findNextAvailableTime(
      currentPlaces,
      preferred: added.startTime,
    );

    ItineraryPlace normalized = added;
    if (resolvedStart != added.startTime) {
      final diff = (_parseMinutes(added.endTime) - _parseMinutes(added.startTime))
          .clamp(30, 8 * 60);
      final nextEnd = _fmtMinutes(_parseMinutes(resolvedStart) + diff);
      normalized = added.copyWith(startTime: resolvedStart, endTime: nextEnd);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Giờ ${added.startTime} đã có hoạt động khác, đã tự xếp vào $resolvedStart.',
          ),
          behavior: SnackBarBehavior.floating,
        ),
      );
    }

    currentPlaces.add(normalized);
    currentPlaces.sort((a, b) => a.startTime.compareTo(b.startTime));
    updatedDays[safeIdx] = currentDay.copyWith(places: currentPlaces);

    setState(() {
      _itinerary = _itinerary.copyWith(days: updatedDays);
      _isSaved = false;
    });
  }

  Future<void> _editPlaceTime(int dayListIndex, int placeIndex) async {
    final day = _itinerary.days[dayListIndex];
    final place = day.places[placeIndex];
    final sParts = place.startTime.split(':');
    final eParts = place.endTime.split(':');
    var startTod = TimeOfDay(
      hour: (int.tryParse(sParts.first) ?? 8).clamp(0, 23),
      minute: (sParts.length > 1 ? int.tryParse(sParts[1]) ?? 0 : 0).clamp(0, 59),
    );
    var endTod = TimeOfDay(
      hour: (int.tryParse(eParts.first) ?? 10).clamp(0, 23),
      minute: (eParts.length > 1 ? int.tryParse(eParts[1]) ?? 0 : 0).clamp(0, 59),
    );
    String? errorMsg;

    final result = await showDialog<List<TimeOfDay>>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) {
          String fmt(TimeOfDay t) =>
              '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}';
          return AlertDialog(
            title: Text(
              'Chỉnh giờ • ${place.name}',
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
            ),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (errorMsg != null) ...[
                  Text(
                    errorMsg!,
                    style: const TextStyle(color: Colors.red, fontSize: 12),
                  ),
                  const SizedBox(height: 10),
                ],
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton(
                        onPressed: () async {
                          final p = await showTimePicker(
                            context: ctx,
                            initialTime: startTod,
                          );
                          if (p != null) {
                            setDialogState(() {
                              startTod = p;
                              errorMsg = null;
                            });
                          }
                        },
                        child: Text('Bắt đầu: ${fmt(startTod)}'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: OutlinedButton(
                        onPressed: () async {
                          final p = await showTimePicker(
                            context: ctx,
                            initialTime: endTod,
                          );
                          if (p != null) {
                            setDialogState(() {
                              endTod = p;
                              errorMsg = null;
                            });
                          }
                        },
                        child: Text('Kết thúc: ${fmt(endTod)}'),
                      ),
                    ),
                  ],
                ),
              ],
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(ctx),
                child: const Text('Hủy'),
              ),
              ElevatedButton(
                onPressed: () {
                  final startStr = fmt(startTod);
                  final sMins = startTod.hour * 60 + startTod.minute;
                  final eMins = endTod.hour * 60 + endTod.minute;
                  if (eMins < sMins) {
                    setDialogState(
                      () => errorMsg = 'Giờ kết thúc phải sau giờ bắt đầu.',
                    );
                    return;
                  }
                  if (_hasDuplicateStartTime(
                    day.places,
                    startStr,
                    excludeIndex: placeIndex,
                  )) {
                    setDialogState(
                      () => errorMsg =
                          'Thời gian $startStr đã có hoạt động khác trong ngày.',
                    );
                    return;
                  }
                  Navigator.pop(ctx, [startTod, endTod]);
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  foregroundColor: Colors.white,
                ),
                child: const Text('Áp dụng'),
              ),
            ],
          );
        },
      ),
    );

    if (result == null || !mounted) return;
    String fmt(TimeOfDay t) =>
        '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}';
    final updatedPlaces = List<ItineraryPlace>.from(day.places);
    updatedPlaces[placeIndex] = place.copyWith(
      startTime: fmt(result[0]),
      endTime: fmt(result[1]),
    );
    updatedPlaces.sort((a, b) => a.startTime.compareTo(b.startTime));

    final updatedDays = List<ItineraryDay>.from(_itinerary.days);
    updatedDays[dayListIndex] = day.copyWith(places: updatedPlaces);
    setState(() {
      _itinerary = _itinerary.copyWith(days: updatedDays);
      _isSaved = false;
    });
  }

  Future<void> _editItineraryInfo() async {
    final data = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => CreateItinerarySheet(initialItinerary: _itinerary),
    );
    if (data == null || !mounted) return;
    final start =
        DateTime.tryParse(data['startDateIso']?.toString() ?? '') ??
        _itinerary.startDate ??
        DateTime.now();
    final end =
        DateTime.tryParse(data['endDateIso']?.toString() ?? '') ??
        _itinerary.endDate ??
        start;

    final updated = _itinerary.withUpdatedMetadata(
      title: data['title']?.toString() ?? _itinerary.title,
      startDate: start,
      endDate: end,
      description: data['description']?.toString() ?? '',
    );

    final prevIdx = _selectedDay;
    setState(() {
      _itinerary = updated;
      _isSaved = false;
      if (updated.days.length != _tabController.length) {
        _tabController.dispose();
        _initTabController(updated.days.length, initialIndex: prevIdx);
      }
    });
  }

  Future<void> _togglePlaceChecklist(
    int dayListIndex,
    int placeIndex,
    int checklistIndex,
    bool isChecked,
  ) async {
    final updatedDays = List<ItineraryDay>.from(_itinerary.days);
    final day = updatedDays[dayListIndex];
    final updatedPlaces = List<ItineraryPlace>.from(day.places);
    final place = updatedPlaces[placeIndex];
    final updatedChecklists = List<ItineraryChecklistItem>.from(place.checklists);
    final target = updatedChecklists[checklistIndex];
    target.isChecked = isChecked;
    updatedPlaces[placeIndex] = place.copyWith(checklists: updatedChecklists);
    updatedDays[dayListIndex] = day.copyWith(places: updatedPlaces);

    setState(() {
      _itinerary = _itinerary.copyWith(days: updatedDays);
      if (target.id == null) _isSaved = false;
    });

    if (target.id != null) {
      await ItineraryService.instance.updateChecklistItem(
        target.id!,
        isChecked: isChecked,
      );
    }
  }

  Future<void> _handleLeaveAttempt() async {
    if (_isSaved) {
      if (mounted) Navigator.pop(context);
      return;
    }

    final choice = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Bạn có thay đổi chưa lưu'),
        content: const Text(
          'Bạn muốn lưu các chỉnh sửa trước khi rời khỏi lịch trình không?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, 'stay'),
            child: const Text('Ở lại'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, 'discard'),
            style: TextButton.styleFrom(foregroundColor: Colors.red),
            child: const Text('Bỏ qua'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, 'save'),
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.primary,
              foregroundColor: Colors.white,
            ),
            child: const Text('Lưu & Thoát'),
          ),
        ],
      ),
    );

    if (!mounted || choice == null || choice == 'stay') return;
    if (choice == 'discard') {
      setState(() => _isSaved = true);
      Navigator.pop(context);
      return;
    }
    if (choice == 'save') {
      final ok = await _saveItinerary();
      if (ok && mounted) Navigator.pop(context);
    }
  }

  void _openExpandedMap(int activeDayNumber) {
    final mapPlan = _itinerary.toAiPlanResult();
    if (mapPlan == null) return;
    showDialog<void>(
      context: context,
      builder: (ctx) => Dialog(
        insetPadding: const EdgeInsets.all(12),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        clipBehavior: Clip.antiAlias,
        child: SizedBox(
          height: MediaQuery.of(context).size.height * 0.78,
          child: Column(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                color: AppColors.primary,
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'Bản đồ tuyến đường lịch trình',
                      style: TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.bold,
                        fontSize: 14,
                      ),
                    ),
                    IconButton(
                      onPressed: () => Navigator.pop(ctx),
                      icon: const Icon(Icons.close_rounded, color: Colors.white),
                      padding: EdgeInsets.zero,
                      constraints: const BoxConstraints(),
                    ),
                  ],
                ),
              ),
              Expanded(
                child: AiPlanMapView(
                  plan: mapPlan,
                  activeDay: activeDayNumber,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _removePlaceFromDay(int dayListIndex, int placeIndex) {
    final updatedDays = List<ItineraryDay>.from(_itinerary.days);
    final currentDay = updatedDays[dayListIndex];
    final currentPlaces = List<ItineraryPlace>.from(currentDay.places);
    currentPlaces.removeAt(placeIndex);
    updatedDays[dayListIndex] = currentDay.copyWith(places: currentPlaces);

    setState(() {
      _itinerary = _itinerary.copyWith(days: updatedDays);
      _isSaved = false;
    });
  }

  Future<void> _openPlaceDetail(ItineraryPlace place) async {
    final destId = place.destinationId;
    if (destId == null) return;
    final dest = await DestinationService.instance.getById(destId);
    if (dest != null && mounted) {
      Navigator.push(
        context,
        MaterialPageRoute(builder: (_) => DetailPlaceScreen(item: dest)),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final it = _itinerary;
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return PopScope(
      canPop: _isSaved,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) {
          _handleLeaveAttempt();
        }
      },
      child: Scaffold(
        backgroundColor: Theme.of(context).scaffoldBackgroundColor,
        body: NestedScrollView(
          headerSliverBuilder: (context, innerBoxIsScrolled) => [
            _buildSliverAppBar(it, innerBoxIsScrolled),
          ],
          body: it.days.isEmpty
              ? _buildEmptyDays()
              : Column(
                  children: [
                    ItineraryDayTabBar(
                      itinerary: it,
                      selectedDay: _selectedDay,
                      onDaySelect: (index) {
                        _tabController.animateTo(index);
                      },
                    ),
                    Expanded(
                      child: TabBarView(
                        controller: _tabController,
                        children: it.days.asMap().entries.map((entry) {
                          return _buildDayContent(entry.key, entry.value, isDark);
                        }).toList(),
                      ),
                    ),
                  ],
                ),
        ),
        bottomNavigationBar: ItineraryBottomBar(
          isSaved: _isSaved,
          isSaving: _isSaving,
          onAutoSave: () => _saveItinerary(),
          onAddPlace: () => _openAddActivitySheet(_selectedDay),
        ),
      ),
    );
  }

  Widget _buildSliverAppBar(Itinerary it, bool innerBoxIsScrolled) {
    return SliverAppBar(
      expandedHeight: 280,
      pinned: true,
      backgroundColor: AppColors.primary,
      leading: GestureDetector(
        onTap: _handleLeaveAttempt,
        child: Container(
          margin: const EdgeInsets.all(8),
          decoration: BoxDecoration(
            color: Colors.black26,
            borderRadius: BorderRadius.circular(12),
          ),
          child: const Icon(Icons.arrow_back_rounded, color: Colors.white),
        ),
      ),
      actions: [
        // Edit itinerary metadata button
        GestureDetector(
          onTap: _editItineraryInfo,
          child: Container(
            margin: const EdgeInsets.symmetric(vertical: 10, horizontal: 2),
            padding: const EdgeInsets.all(7),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: Colors.grey.shade300),
            ),
            child: const Icon(
              Icons.edit_outlined,
              size: 16,
              color: AppColors.primary,
            ),
          ),
        ),
        // Checklist button
        GestureDetector(
          onTap: _openChecklist,
          child: Container(
            margin: const EdgeInsets.symmetric(vertical: 10, horizontal: 4),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: Colors.grey.shade300),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.04),
                  blurRadius: 4,
                  offset: const Offset(0, 2),
                ),
              ],
            ),
            child: const Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  Icons.check_box_outlined,
                  size: 15,
                  color: AppColors.primary,
                ),
                SizedBox(width: 5),
                Text(
                  'Checklist',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.bold,
                    color: Color(0xFF1E293B),
                  ),
                ),
              ],
            ),
          ),
        ),
        // Save button
        GestureDetector(
          onTap: _isSaving ? null : () => _saveItinerary(),
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 250),
            margin: const EdgeInsets.only(
              top: 10,
              bottom: 10,
              left: 4,
              right: 14,
            ),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
            decoration: BoxDecoration(
              color: _isSaved ? const Color(0xFFECFDF5) : AppColors.primary,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(
                color: _isSaved ? const Color(0xFFA7F3D0) : AppColors.primary,
              ),
              boxShadow: _isSaved
                  ? []
                  : [
                      BoxShadow(
                        color: AppColors.primary.withValues(alpha: 0.3),
                        blurRadius: 6,
                        offset: const Offset(0, 2),
                      ),
                    ],
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (_isSaving)
                  const SizedBox(
                    width: 13,
                    height: 13,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: Colors.white,
                    ),
                  )
                else
                  Icon(
                    _isSaved ? Icons.check_rounded : Icons.save_rounded,
                    size: 15,
                    color: _isSaved ? const Color(0xFF047857) : Colors.white,
                  ),
                const SizedBox(width: 4),
                Text(
                  _isSaving ? 'Đang lưu' : (_isSaved ? 'Đã lưu' : 'Lưu'),
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.bold,
                    color: _isSaved ? const Color(0xFF047857) : Colors.white,
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
      flexibleSpace: FlexibleSpaceBar(
        background: Stack(
          fit: StackFit.expand,
          children: [
            AppCachedImage(
              imageUrl: it.coverImage,
              memCacheWidth: 900,
              fit: BoxFit.cover,
              errorWidget: Container(color: AppColors.primary),
            ),
            Container(
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [Colors.black26, Colors.black87],
                  stops: [0.4, 1.0],
                ),
              ),
            ),
            Positioned(
              bottom: 16,
              left: 16,
              right: 16,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 5,
                    ),
                    decoration: BoxDecoration(
                      color: it.statusColor,
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(it.statusIcon, color: Colors.white, size: 13),
                        const SizedBox(width: 5),
                        Text(
                          it.statusLabel,
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 12,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      const Icon(
                        Icons.calendar_today_rounded,
                        color: Colors.white70,
                        size: 13,
                      ),
                      const SizedBox(width: 5),
                      Text(
                        it.dateRange,
                        style: const TextStyle(
                          color: Colors.white70,
                          fontSize: 13,
                        ),
                      ),
                      const SizedBox(width: 16),
                      const Icon(
                        Icons.place_rounded,
                        color: Colors.white70,
                        size: 13,
                      ),
                      const SizedBox(width: 4),
                      Text(
                        '${it.placeCount} điểm đến',
                        style: const TextStyle(
                          color: Colors.white70,
                          fontSize: 13,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    it.title,
                    style: const TextStyle(
                      fontSize: 24,
                      fontWeight: FontWeight.bold,
                      color: Colors.white,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      if (it.costPerPerson > 0)
                        _infoChip(
                          Icons.account_balance_wallet_rounded,
                          '~${_formatCurrency(it.costPerPerson)}/người',
                        ),
                      if (it.temperature.isNotEmpty) ...[
                        const SizedBox(width: 8),
                        _infoChip(Icons.wb_sunny_rounded, it.temperature),
                      ],
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _infoChip(IconData icon, String label) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.2),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: Colors.white30),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, color: Colors.white, size: 13),
          const SizedBox(width: 5),
          Text(
            label,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 12,
              fontWeight: FontWeight.w500,
            ),
          ),
        ],
      ),
    );
  }

  String _sessionKeyForTime(String startTime) {
    final mins = _parseMinutes(startTime);
    if (mins < 13 * 60 + 30) return 'morning';
    if (mins < 18 * 60) return 'afternoon';
    return 'evening';
  }

  Widget _buildDayContent(int dayListIndex, ItineraryDay day, bool isDark) {
    final sortedWithIdx = day.places.asMap().entries.toList()
      ..sort((a, b) => a.value.startTime.compareTo(b.value.startTime));

    final sessionDefs = const [
      (key: 'morning', label: 'Buổi sáng', range: 'Trước 13:30', color: Color(0xFFD97706)),
      (key: 'afternoon', label: 'Buổi chiều', range: '13:30 – 17:59', color: Color(0xFF0284C7)),
      (key: 'evening', label: 'Buổi tối', range: 'Từ 18:00', color: Color(0xFF4F46E5)),
    ];

    final grouped = <({String key, String label, String range, Color color, List<MapEntry<int, ItineraryPlace>> items})>[];
    for (final s in sessionDefs) {
      final matches = sortedWithIdx
          .where((e) => _sessionKeyForTime(e.value.startTime) == s.key)
          .toList();
      if (matches.isNotEmpty) {
        grouped.add((
          key: s.key,
          label: s.label,
          range: s.range,
          color: s.color,
          items: matches,
        ));
      }
    }

    final mapPlan = _itinerary.toAiPlanResult();
    final dayHasGeo = mapPlan != null &&
        mapPlan.days.any((d) => d.day == day.dayIndex && d.items.isNotEmpty);

    int runningStep = 0;

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 100),
      children: [
        Text(
          day.places.isNotEmpty
              ? '${day.label}: ${_getDayTitle(day)} — ${day.places.length} hoạt động'
              : '${day.label} (${day.date}) — Chưa có hoạt động',
          style: TextStyle(
            fontSize: 16,
            fontWeight: FontWeight.bold,
            color: isDark ? Colors.white : AppColors.textPrimary,
          ),
        ),
        const SizedBox(height: 10),
        // Quick action chips (matching Web)
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: [
              _quickAddChip(
                icon: Icons.place_outlined,
                label: '+ Địa điểm / Ăn uống',
                color: AppColors.primary,
                onTap: () => _openAddActivitySheet(dayListIndex, initialTab: 0),
              ),
              const SizedBox(width: 8),
              _quickAddChip(
                icon: Icons.directions_car_outlined,
                label: '+ Di chuyển',
                color: const Color(0xFF0284C7),
                onTap: () => _openAddActivitySheet(dayListIndex, initialTab: 1),
              ),
              const SizedBox(width: 8),
              _quickAddChip(
                icon: Icons.coffee_outlined,
                label: '+ Nghỉ ngơi',
                color: const Color(0xFF7C3AED),
                onTap: () => _openAddActivitySheet(dayListIndex, initialTab: 2),
              ),
            ],
          ),
        ),
        if (dayHasGeo) ...[
          const SizedBox(height: 12),
          GestureDetector(
            onTap: () => _openExpandedMap(day.dayIndex),
            child: Container(
              height: 160,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(16),
                border: Border.all(
                  color: AppColors.primary.withValues(alpha: 0.25),
                ),
              ),
              clipBehavior: Clip.antiAlias,
              child: Stack(
                children: [
                  IgnorePointer(
                    child: AiPlanMapView(
                      plan: mapPlan,
                      activeDay: day.dayIndex,
                    ),
                  ),
                  Positioned(
                    top: 8,
                    right: 8,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 5,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.92),
                        borderRadius: BorderRadius.circular(10),
                        boxShadow: const [
                          BoxShadow(color: Colors.black12, blurRadius: 4),
                        ],
                      ),
                      child: const Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            Icons.open_in_full_rounded,
                            size: 13,
                            color: AppColors.primary,
                          ),
                          SizedBox(width: 4),
                          Text(
                            'Phóng to bản đồ',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.bold,
                              color: AppColors.primary,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
        const SizedBox(height: 14),
        for (final group in grouped) ...[
          Padding(
            padding: const EdgeInsets.only(bottom: 8, top: 4),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: group.color.withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(
                          color: group.color.withValues(alpha: 0.35),
                        ),
                      ),
                      child: Text(
                        group.label,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.bold,
                          color: group.color,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Text(
                      group.range,
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.textHint,
                      ),
                    ),
                  ],
                ),
                Text(
                  '${group.items.length} hoạt động',
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: AppColors.textTertiary,
                  ),
                ),
              ],
            ),
          ),
          ...group.items.asMap().entries.map((entry) {
            final idxInGroup = entry.key;
            final placeEntry = entry.value;
            final originalIndex = placeEntry.key;
            final place = placeEntry.value;
            final step = runningStep++;
            return ItineraryTimelineItem(
              place: place,
              index: step,
              total: idxInGroup == group.items.length - 1 ? step + 1 : step + 2,
              onTap: place.destinationId != null
                  ? () => _openPlaceDetail(place)
                  : null,
              onRemove: () => _removePlaceFromDay(dayListIndex, originalIndex),
              onEditTime: () => _editPlaceTime(dayListIndex, originalIndex),
              onOpenChecklist: _openChecklist,
              onToggleChecklist: (chkIdx, checked) => _togglePlaceChecklist(
                dayListIndex,
                originalIndex,
                chkIdx,
                checked,
              ),
            );
          }),
          const SizedBox(height: 8),
        ],
        const SizedBox(height: 6),
        _buildAddPlaceButton(dayListIndex, day),
      ],
    );
  }

  Widget _quickAddChip({
    required IconData icon,
    required String label,
    required Color color,
    required VoidCallback onTap,
  }) {
    return ActionChip(
      avatar: Icon(icon, size: 15, color: color),
      label: Text(
        label,
        style: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w600,
          color: color,
        ),
      ),
      backgroundColor: color.withValues(alpha: 0.08),
      side: BorderSide(color: color.withValues(alpha: 0.25)),
      onPressed: onTap,
    );
  }

  String _getDayTitle(ItineraryDay day) {
    if (day.places.isNotEmpty) {
      return '${day.places.first.name.split(' ').take(3).join(' ')}...';
    }
    return '';
  }

  Widget _buildAddPlaceButton(int dayListIndex, ItineraryDay day) {
    return Center(
      child: OutlinedButton.icon(
        onPressed: () => _openAddActivitySheet(dayListIndex),
        icon: const Icon(
          Icons.add_location_alt_outlined,
          size: 18,
          color: AppColors.primary,
        ),
        label: Text(
          'Thêm hoạt động vào ${day.label}',
          style: const TextStyle(
            fontWeight: FontWeight.bold,
            color: AppColors.primary,
          ),
        ),
        style: OutlinedButton.styleFrom(
          side: const BorderSide(color: AppColors.primary),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
        ),
      ),
    );
  }

  Widget _buildEmptyDays() {
    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(
            Icons.calendar_today_outlined,
            size: 60,
            color: AppColors.primary.withValues(alpha: 0.3),
          ),
          const SizedBox(height: 12),
          const Text(
            'Chưa có ngày nào trong lịch trình',
            style: TextStyle(color: AppColors.textSecondary, fontSize: 15),
          ),
        ],
      ),
    );
  }

  String _formatCurrency(double amount) {
    final s = amount.toInt().toString();
    final buffer = StringBuffer();
    int count = 0;
    for (int i = s.length - 1; i >= 0; i--) {
      buffer.write(s[i]);
      count++;
      if (count % 3 == 0 && i > 0) buffer.write('.');
    }
    return '${buffer.toString().split('').reversed.join()}đ';
  }
}
