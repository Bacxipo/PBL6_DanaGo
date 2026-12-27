import 'package:flutter/material.dart';
import 'package:smarttrip/screens/explore/detail_place_screen.dart';
import 'package:smarttrip/screens/explore/dining_screen.dart';
import 'package:smarttrip/screens/explore/lodging_screen.dart';
import 'package:smarttrip/services/ai_service.dart';
import 'package:smarttrip/services/destination_service.dart';
import 'package:smarttrip/theme/app_colors.dart';

class AiChatScreen extends StatefulWidget {
  const AiChatScreen({super.key});

  @override
  State<AiChatScreen> createState() => _AiChatScreenState();
}

class _ChatMsgItem {
  final String id;
  final String sender; // 'user' | 'assistant'
  final String message;
  final List<Map<String, dynamic>> cards;
  final Map<String, dynamic>? plan;
  final List<Map<String, dynamic>> toolTraces;

  _ChatMsgItem({
    required this.id,
    required this.sender,
    required this.message,
    this.cards = const [],
    this.plan,
    this.toolTraces = const [],
  });
}

class _AiChatScreenState extends State<AiChatScreen> {
  final GlobalKey<ScaffoldState> _scaffoldKey = GlobalKey<ScaffoldState>();
  final TextEditingController _inputController = TextEditingController();
  final ScrollController _scrollController = ScrollController();

  List<Map<String, dynamic>> _sessions = [];
  int? _activeSessionId;
  bool _isSending = false;
  String? _savingPlanMsgId;
  final Set<String> _savedPlanMsgIds = {};

  static const List<String> _quickPrompts = [
    'Quán mì Quảng ngon ở Hải Châu dưới 60k',
    'Khách sạn gần biển Mỹ Khê cho 2 người',
    'Bãi biển đẹp miễn phí vé ở Đà Nẵng',
    'Lập lịch trình đi Đà Nẵng - Hội An 3 ngày ngân sách 3 triệu',
  ];

  static const Map<String, String> _toolLabels = {
    'search_places': 'Tìm điểm tham quan',
    'search_dining': 'Tìm quán ăn & cà phê',
    'search_lodging': 'Tìm nơi lưu trú',
    'plan_trip': 'Lập lịch trình tối ưu',
    'get_user_profile': 'Đọc sở thích cá nhân',
  };

  late List<_ChatMsgItem> _messages;

  @override
  void initState() {
    super.initState();
    _resetWelcome();
    _loadSessions();
  }

  @override
  void dispose() {
    _inputController.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  void _resetWelcome() {
    _messages = [
      _ChatMsgItem(
        id: 'welcome',
        sender: 'assistant',
        message:
            'Xin chào! Mình là Trợ lý Du lịch DanaGO — chuyên tư vấn khám phá Đà Nẵng & Quảng Nam.\nBạn muốn tìm điểm tham quan, quán ăn đặc sản, khách sạn hay lập lịch trình trọn gói?',
      ),
    ];
  }

  Future<void> _loadSessions() async {
    final list = await AiService.instance.getChatSessions();
    if (!mounted) return;
    setState(() => _sessions = list);
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollController.hasClients) {
        _scrollController.animateTo(
          _scrollController.position.maxScrollExtent,
          duration: const Duration(milliseconds: 280),
          curve: Curves.easeOut,
        );
      }
    });
  }

  Future<void> _selectSession(int sessionId) async {
    final detail = await AiService.instance.getChatSessionDetail(sessionId);
    if (detail == null || !mounted) return;
    final rawMsgs = (detail['messages'] as List?) ?? [];
    setState(() {
      _activeSessionId = sessionId;
      _messages = rawMsgs
          .whereType<Map<String, dynamic>>()
          .map(
            (m) => _ChatMsgItem(
              id: '${m['id'] ?? DateTime.now().millisecondsSinceEpoch}',
              sender: m['sender']?.toString() ?? 'assistant',
              message: m['message']?.toString() ?? '',
            ),
          )
          .toList();
    });
    Navigator.of(context).maybePop();
    _scrollToBottom();
  }

  Future<void> _sendMessage([String? preset]) async {
    final text = (preset ?? _inputController.text).trim();
    if (text.isEmpty || _isSending) return;

    setState(() {
      _messages.add(
        _ChatMsgItem(
          id: 'u-${DateTime.now().millisecondsSinceEpoch}',
          sender: 'user',
          message: text,
        ),
      );
      if (preset == null) _inputController.clear();
      _isSending = true;
    });
    _scrollToBottom();

    try {
      final res = await AiService.instance.sendChatMessage(
        message: text,
        sessionId: _activeSessionId,
      );

      if (!mounted) return;
      final newSid = (res['sessionId'] as num?)?.toInt();
      if (newSid != null && newSid != _activeSessionId) {
        _activeSessionId = newSid;
        _loadSessions();
      }

      final replyObj = res['reply'] as Map<String, dynamic>?;
      final replyText = replyObj?['message']?.toString() ??
          'Dạ, mời bạn xem các gợi ý phù hợp bên dưới nhé!';
      final rawCards = (res['cards'] as List?) ?? [];
      final rawTraces = (res['toolTraces'] as List?) ?? [];
      final planMap = res['plan'] is Map<String, dynamic>
          ? res['plan'] as Map<String, dynamic>
          : null;

      setState(() {
        _messages.add(
          _ChatMsgItem(
            id: '${replyObj?['id'] ?? DateTime.now().millisecondsSinceEpoch}',
            sender: 'assistant',
            message: replyText,
            cards: rawCards.whereType<Map<String, dynamic>>().toList(),
            plan: planMap,
            toolTraces: rawTraces.whereType<Map<String, dynamic>>().toList(),
          ),
        );
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _messages.add(
          _ChatMsgItem(
            id: 'err-${DateTime.now().millisecondsSinceEpoch}',
            sender: 'assistant',
            message: e.toString().replaceFirst('Exception: ', ''),
          ),
        );
      });
    } finally {
      if (mounted) {
        setState(() => _isSending = false);
        _scrollToBottom();
      }
    }
  }

  Future<void> _savePlanFromChat(String msgId, Map<String, dynamic> plan) async {
    if (_savingPlanMsgId != null || _savedPlanMsgIds.contains(msgId)) return;
    setState(() => _savingPlanMsgId = msgId);

    try {
      final rawDays = (plan['days'] as List?) ?? [];
      final numDays = (plan['num_days'] as num?)?.toInt() ?? rawDays.length;
      final start = DateTime.now();
      final end = start.add(Duration(days: numDays > 0 ? numDays - 1 : 0));
      final startStr = start.toIso8601String().split('T').first;
      final endStr = end.toIso8601String().split('T').first;

      final daysMap = <String, dynamic>{};
      for (final d in rawDays.whereType<Map<String, dynamic>>()) {
        final dayNum = d['day']?.toString() ?? '1';
        final rawItems = (d['items'] as List?) ?? [];
        final itemsList = <Map<String, dynamic>>[];

        for (int idx = 0; idx < rawItems.length; idx++) {
          final it = rawItems[idx];
          if (it is! Map<String, dynamic>) continue;
          final typeStr = it['type']?.toString() ?? 'attraction';
          final labelStr = (it['label']?.toString() ?? '').toLowerCase();
          final rawId = (it['id'] as num?)?.toInt() ?? 0;

          final isLodging = ['checkin', 'checkout', 'return', 'lodging'].contains(typeStr) ||
              labelStr.contains('khách sạn');
          final isDining = !isLodging &&
              ['breakfast', 'lunch', 'dinner', 'meal', 'food', 'dining', 'cafe']
                  .contains(typeStr);

          itemsList.add({
            'id': rawId > 0 ? rawId : DateTime.now().millisecondsSinceEpoch + idx,
            'placeId': rawId > 0 ? rawId : null,
            'destinationId': !isLodging && !isDining && rawId > 0 ? rawId : null,
            'lodgingId': isLodging && rawId > 0 ? rawId : null,
            'diningId': isDining && rawId > 0 ? rawId : null,
            'name': it['name']?.toString() ?? 'Hoạt động',
            'location': it['district'] != null
                ? '${it['district']}, ${it['region'] ?? 'Đà Nẵng'}'
                : 'Đà Nẵng',
            'time': it['start']?.toString() ?? '08:00',
            'endTime': it['end']?.toString() ?? '10:00',
            'tag': it['label']?.toString() ?? typeStr,
            'type': typeStr,
            'budget': (it['price_est'] as num?)?.toInt() ?? 0,
            'checklists': [],
          });
        }
        daysMap[dayNum] = itemsList;
      }

      final ok = await AiService.instance.saveItineraryFull({
        'title': 'Lịch trình DanaGO AI $numDays Ngày',
        'startDate': startStr,
        'endDate': endStr,
        'description': 'Được tạo tự động bởi Trợ lý Du lịch DanaGO.',
        'budget': (plan['total_cost_pp'] as num?)?.toInt() ?? 0,
        'days': daysMap,
      });

      if (!mounted) return;
      if (ok) {
        setState(() => _savedPlanMsgIds.add(msgId));
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Đã lưu lịch trình thành công vào mục Lịch trình!'),
            backgroundColor: AppColors.primary,
          ),
        );
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Vui lòng đăng nhập để lưu lịch trình vào tài khoản.'),
            backgroundColor: Colors.redAccent,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _savingPlanMsgId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      key: _scaffoldKey,
      backgroundColor: isDark ? const Color(0xFF0F172A) : const Color(0xFFF4F7F8),
      endDrawer: _buildSessionsDrawer(isDark),
      appBar: AppBar(
        backgroundColor: AppColors.primary,
        foregroundColor: Colors.white,
        elevation: 0,
        titleSpacing: 0,
        title: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(7),
              decoration: BoxDecoration(
                color: Colors.white.withValues(alpha: 0.16),
                borderRadius: BorderRadius.circular(12),
              ),
              child: const Icon(
                Icons.smart_toy_rounded,
                size: 20,
                color: Color(0xFFFFD54F),
              ),
            ),
            const SizedBox(width: 10),
            const Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Trợ lý Du lịch DanaGO',
                    style: TextStyle(
                      fontFamily: 'Be Vietnam Pro',
                      fontSize: 15,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  Text(
                    'Điểm đến • Ẩm thực • Lưu trú • Lịch trình',
                    style: TextStyle(
                      fontFamily: 'Be Vietnam Pro',
                      fontSize: 11,
                      color: Colors.white70,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Cuộc trò chuyện mới',
            onPressed: () {
              setState(() {
                _activeSessionId = null;
                _resetWelcome();
              });
            },
            icon: const Icon(Icons.add_comment_outlined, size: 20),
          ),
          if (_sessions.isNotEmpty)
            IconButton(
              tooltip: 'Lịch sử trò chuyện',
              onPressed: () => _scaffoldKey.currentState?.openEndDrawer(),
              icon: const Icon(Icons.history_rounded, size: 22),
            ),
        ],
      ),
      body: Column(
        children: [
          Expanded(
            child: ListView.builder(
              controller: _scrollController,
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 16),
              itemCount: _messages.length + (_isSending ? 1 : 0),
              itemBuilder: (context, idx) {
                if (idx == _messages.length) {
                  return _buildTypingIndicator(isDark);
                }
                return _buildMessageItem(_messages[idx], isDark);
              },
            ),
          ),
          if (_messages.length <= 1 && !_isSending)
            Container(
              height: 42,
              padding: const EdgeInsets.symmetric(horizontal: 12),
              margin: const EdgeInsets.only(bottom: 6),
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: _quickPrompts.length,
                separatorBuilder: (_, _) => const SizedBox(width: 8),
                itemBuilder: (context, i) {
                  return ActionChip(
                    backgroundColor: isDark ? const Color(0xFF1E293B) : Colors.white,
                    side: BorderSide(color: AppColors.primary.withValues(alpha: 0.3)),
                    label: Text(
                      _quickPrompts[i],
                      style: const TextStyle(
                        fontFamily: 'Be Vietnam Pro',
                        fontSize: 11.5,
                        fontWeight: FontWeight.w600,
                        color: AppColors.primary,
                      ),
                    ),
                    onPressed: () => _sendMessage(_quickPrompts[i]),
                  );
                },
              ),
            ),
          _buildInputBar(isDark),
        ],
      ),
    );
  }

  Widget _buildMessageItem(_ChatMsgItem msg, bool isDark) {
    final isUser = msg.sender == 'user';
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Column(
        crossAxisAlignment:
            isUser ? CrossAxisAlignment.end : CrossAxisAlignment.start,
        children: [
          if (!isUser && msg.toolTraces.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(bottom: 5),
              child: Wrap(
                spacing: 6,
                runSpacing: 4,
                children: msg.toolTraces.map((tc) {
                  final tname = tc['name']?.toString() ?? '';
                  return Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 3,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.primary.withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Text(
                      '🔧 ${_toolLabels[tname] ?? tname}',
                      style: const TextStyle(
                        fontFamily: 'Be Vietnam Pro',
                        fontSize: 10.5,
                        fontWeight: FontWeight.w700,
                        color: AppColors.primary,
                      ),
                    ),
                  );
                }).toList(),
              ),
            ),
          Container(
            constraints: BoxConstraints(
              maxWidth: MediaQuery.of(context).size.width * 0.84,
            ),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
            decoration: BoxDecoration(
              color: isUser
                  ? AppColors.primary
                  : (isDark ? const Color(0xFF1E293B) : Colors.white),
              borderRadius: BorderRadius.only(
                topLeft: const Radius.circular(18),
                topRight: const Radius.circular(18),
                bottomLeft: Radius.circular(isUser ? 18 : 4),
                bottomRight: Radius.circular(isUser ? 4 : 18),
              ),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.04),
                  blurRadius: 6,
                  offset: const Offset(0, 2),
                ),
              ],
            ),
            child: Text(
              msg.message.replaceAll('**', ''),
              style: TextStyle(
                fontFamily: 'Be Vietnam Pro',
                fontSize: 13.5,
                height: 1.48,
                color: isUser
                    ? Colors.white
                    : (isDark ? Colors.white : AppColors.textPrimary),
              ),
            ),
          ),
          if (!isUser && msg.cards.isNotEmpty) ...[
            const SizedBox(height: 8),
            SizedBox(
              height: 122,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: msg.cards.length,
                separatorBuilder: (_, _) => const SizedBox(width: 10),
                itemBuilder: (context, i) => _buildSuggestionCard(msg.cards[i], isDark),
              ),
            ),
          ],
          if (!isUser && msg.plan != null && msg.plan!['days'] is List) ...[
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.primary.withValues(alpha: 0.1),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(
                  color: AppColors.primary.withValues(alpha: 0.35),
                ),
              ),
              child: Row(
                children: [
                  const Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Lịch trình AI đã sẵn sàng!',
                          style: TextStyle(
                            fontFamily: 'Be Vietnam Pro',
                            fontSize: 12.5,
                            fontWeight: FontWeight.w800,
                            color: AppColors.primary,
                          ),
                        ),
                        SizedBox(height: 2),
                        Text(
                          'Lưu ngay vào mục Lịch trình cá nhân',
                          style: TextStyle(
                            fontFamily: 'Be Vietnam Pro',
                            fontSize: 11,
                          ),
                        ),
                      ],
                    ),
                  ),
                  ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: _savedPlanMsgIds.contains(msg.id)
                          ? Colors.green
                          : AppColors.primary,
                      foregroundColor: Colors.white,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                    onPressed: () => _savePlanFromChat(msg.id, msg.plan!),
                    icon: Icon(
                      _savedPlanMsgIds.contains(msg.id)
                          ? Icons.check_circle_rounded
                          : Icons.bookmark_add_rounded,
                      size: 16,
                    ),
                    label: Text(
                      _savingPlanMsgId == msg.id
                          ? 'Đang lưu...'
                          : (_savedPlanMsgIds.contains(msg.id) ? 'Đã lưu' : 'Lưu'),
                      style: const TextStyle(
                        fontFamily: 'Be Vietnam Pro',
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  bool _isOpeningCard = false;

  Future<void> _openSuggestionCard(Map<String, dynamic> card) async {
    if (_isOpeningCard) return;
    final ctype = card['card_type']?.toString() ?? 'destination';
    final rawId = card['id'];
    final id = rawId is num ? rawId.toInt() : int.tryParse(rawId?.toString() ?? '');
    final name = card['name']?.toString().trim() ?? '';

    if (ctype == 'dining') {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => DiningScreen(
            initialDiningId: id,
            initialSearch: name.isNotEmpty ? name : null,
          ),
        ),
      );
      return;
    }

    if (ctype == 'lodging') {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => LodgingScreen(
            initialLodgingId: id,
            initialSearch: name.isNotEmpty ? name : null,
          ),
        ),
      );
      return;
    }

    _isOpeningCard = true;
    try {
      var place = id != null ? await DestinationService.instance.getById(id) : null;
      if (place == null && name.isNotEmpty) {
        final list = await DestinationService.instance.getAll(search: name);
        if (list.isNotEmpty) {
          place = list.first;
        }
      }
      if (!mounted) return;
      if (place != null) {
        Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => DetailPlaceScreen(item: place!)),
        );
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              name.isNotEmpty
                  ? 'Không tìm thấy chi tiết cho "$name".'
                  : 'Không tìm thấy thông tin chi tiết địa điểm này.',
            ),
          ),
        );
      }
    } finally {
      _isOpeningCard = false;
    }
  }

  Widget _buildSuggestionCard(Map<String, dynamic> card, bool isDark) {
    final ctype = card['card_type']?.toString() ?? 'destination';
    return GestureDetector(
      onTap: () => _openSuggestionCard(card),
      child: Container(
        width: 215,
        padding: const EdgeInsets.all(11),
        decoration: BoxDecoration(
          color: isDark ? const Color(0xFF1E293B) : Colors.white,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(
            color: AppColors.primary.withValues(alpha: 0.25),
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  ctype == 'dining'
                      ? '🍜 Ẩm thực'
                      : (ctype == 'lodging' ? '🏨 Lưu trú' : '📍 Tham quan'),
                  style: const TextStyle(
                    fontFamily: 'Be Vietnam Pro',
                    fontSize: 10.5,
                    fontWeight: FontWeight.w700,
                    color: AppColors.primary,
                  ),
                ),
                Text(
                  '⭐ ${(card['rating'] as num?)?.toStringAsFixed(1) ?? '4.4'}',
                  style: const TextStyle(
                    fontFamily: 'Be Vietnam Pro',
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                    color: Colors.amber,
                  ),
                ),
              ],
            ),
            Text(
              card['name']?.toString() ?? '',
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontFamily: 'Be Vietnam Pro',
                fontSize: 12.5,
                fontWeight: FontWeight.w800,
              ),
            ),
            Text(
              '${card['district'] ?? ''} • ${card['price'] ?? ''}',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontFamily: 'Be Vietnam Pro',
                fontSize: 11,
                color: isDark ? Colors.white70 : Colors.blueGrey.shade600,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildTypingIndicator(bool isDark) {
    return Align(
      alignment: Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        decoration: BoxDecoration(
          color: isDark ? const Color(0xFF1E293B) : Colors.white,
          borderRadius: BorderRadius.circular(16),
        ),
        child: const Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            SizedBox(
              width: 14,
              height: 14,
              child: CircularProgressIndicator(strokeWidth: 2),
            ),
            SizedBox(width: 10),
            Text(
              'DanaGO AI đang tra cứu & phản hồi...',
              style: TextStyle(
                fontFamily: 'Be Vietnam Pro',
                fontSize: 12,
                fontWeight: FontWeight.w600,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildInputBar(bool isDark) {
    return SafeArea(
      top: false,
      child: Container(
        padding: const EdgeInsets.fromLTRB(12, 8, 12, 10),
        decoration: BoxDecoration(
          color: isDark ? const Color(0xFF1E293B) : Colors.white,
          border: Border(
            top: BorderSide(
              color: isDark ? Colors.white12 : Colors.grey.shade200,
            ),
          ),
        ),
        child: Row(
          children: [
            Expanded(
              child: TextField(
                controller: _inputController,
                enabled: !_isSending,
                onSubmitted: (_) => _sendMessage(),
                decoration: InputDecoration(
                  hintText: 'Hỏi quán ăn, điểm đến, lịch trình...',
                  hintStyle: const TextStyle(
                    fontFamily: 'Be Vietnam Pro',
                    fontSize: 13,
                  ),
                  contentPadding: const EdgeInsets.symmetric(
                    horizontal: 16,
                    vertical: 11,
                  ),
                  filled: true,
                  fillColor: isDark
                      ? const Color(0xFF0F172A)
                      : const Color(0xFFF1F5F9),
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(22),
                    borderSide: BorderSide.none,
                  ),
                ),
              ),
            ),
            const SizedBox(width: 8),
            CircleAvatar(
              radius: 22,
              backgroundColor: AppColors.primary,
              child: IconButton(
                onPressed: _isSending ? null : () => _sendMessage(),
                icon: const Icon(
                  Icons.send_rounded,
                  color: Colors.white,
                  size: 19,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSessionsDrawer(bool isDark) {
    return Drawer(
      backgroundColor: isDark ? const Color(0xFF1E293B) : Colors.white,
      child: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Padding(
              padding: EdgeInsets.all(16),
              child: Text(
                'Lịch sử trò chuyện',
                style: TextStyle(
                  fontFamily: 'Be Vietnam Pro',
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
            const Divider(height: 1),
            Expanded(
              child: ListView.builder(
                itemCount: _sessions.length,
                itemBuilder: (context, i) {
                  final s = _sessions[i];
                  final sid = (s['id'] as num?)?.toInt() ?? 0;
                  return ListTile(
                    selected: sid == _activeSessionId,
                    title: Text(
                      s['title']?.toString() ?? 'Hội thoại #$sid',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontFamily: 'Be Vietnam Pro',
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    trailing: IconButton(
                      icon: const Icon(Icons.delete_outline, size: 18),
                      onPressed: () async {
                        await AiService.instance.deleteChatSession(sid);
                        await _loadSessions();
                      },
                    ),
                    onTap: () => _selectSession(sid),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}
