import 'package:flutter/material.dart';
import 'package:smarttrip/screens/HOME/interest_screen.dart';
import 'package:smarttrip/screens/HOME/main_screen.dart';
import 'package:smarttrip/services/auth_service.dart';
import 'package:smarttrip/theme/app_colors.dart';
import 'package:smarttrip/utils/ui_helpers.dart';
import 'package:smarttrip/widgets/common/custom_text_field.dart';

class ResetPasswordScreen extends StatefulWidget {
  final bool requireCurrentPass;
  const ResetPasswordScreen({super.key, this.requireCurrentPass = false});
  @override
  State<ResetPasswordScreen> createState() => _ResetPasswordScreenState();
}

class _ResetPasswordScreenState extends State<ResetPasswordScreen> {
  final _currentCtrl = TextEditingController();
  final _newCtrl = TextEditingController();
  final _confirmCtrl = TextEditingController();

  bool _obscureCurrent = true;
  bool _obscureNew = true;
  bool _obscureConfirm = true;
  bool _isLoading = false;
  @override
  void dispose() {
    _currentCtrl.dispose();
    _newCtrl.dispose();
    _confirmCtrl.dispose();
    super.dispose();
  }

  Future<void> _handleSubmit() async {
    if (_isLoading) return;
    final currentPass = _currentCtrl.text;
    final newPass = _newCtrl.text;
    final confirmPass = _confirmCtrl.text;

    if (widget.requireCurrentPass && currentPass.isEmpty) {
      UiHelpers.showError(context, 'Vui lòng nhập mật khẩu hiện tại!');
      return;
    }
    if (newPass.length < 6) {
      UiHelpers.showError(context, 'Mật khẩu mới phải ít nhất 6 ký tự!');
      return;
    }
    if (newPass != confirmPass) {
      UiHelpers.showError(context, 'Xác nhận mật khẩu không khớp!');
      return;
    }
    setState(() => _isLoading = true);
    try {
      final msg = await AuthService.instance.changePass(
        currentPass: widget.requireCurrentPass ? currentPass : null,
        newPass: newPass,
        confirmPass: confirmPass,
      );
      if (!mounted) return;
      UiHelpers.showSuccess(context, msg);

      if (widget.requireCurrentPass) {
        Navigator.pop(context);
        return;
      }
      final prefs = await AuthService.instance.getPreferences();
      if (!mounted) return;
      if (prefs.isEmpty) {
        Navigator.pushReplacement(
          context,
          MaterialPageRoute(builder: (_) => const InterestScreen()),
        );
      } else {
        Navigator.pushAndRemoveUntil(
          context,
          MaterialPageRoute(builder: (_) => const MainScreen()),
          (route) => false,
        );
      }
    } catch (e) {
      if (!mounted) return;
      UiHelpers.showError(context, e.toString());
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.primaryLight,
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        elevation: 0,
        automaticallyImplyLeading: widget.requireCurrentPass,
        leading: widget.requireCurrentPass
            ? IconButton(
                onPressed: () => Navigator.pop(context),
                icon: const Icon(Icons.arrow_back, color: AppColors.primary),
              )
            : null,
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 10),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              const SizedBox(height: 16),
              Container(
                width: 84,
                height: 84,
                decoration: const BoxDecoration(
                  color: Colors.white,
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.lock_outline_rounded,
                  color: AppColors.primary,
                  size: 42,
                ),
              ),
              const SizedBox(height: 20),
              Text(
                widget.requireCurrentPass ? 'Đổi mật khẩu' : 'Đặt mật khẩu mới',
                style: const TextStyle(
                  fontSize: 24,
                  fontWeight: FontWeight.bold,
                  color: AppColors.primary,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                widget.requireCurrentPass
                    ? 'Nhập mật khẩu hiện tại và mật khẩu mới (tối thiểu 6 ký tự).'
                    : 'Mật khẩu tạm thời được xác nhận. Vui lòng đặt mật khẩu mới để tiếp tục',
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 13.5,
                  color: AppColors.textTertiary,
                  height: 1.4,
                ),
              ),
              const SizedBox(height: 28),
              if (widget.requireCurrentPass) ...[
                CustomTextField(
                  controller: _currentCtrl,
                  label: 'Mật khẩu hiện tại',
                  hintText: 'Nhập mật khẩu hiện tại',
                  prefixIcon: Icons.lock_outline,
                  obscureText: _obscureCurrent,
                  suffixIcon: IconButton(
                    onPressed: () =>
                        setState(() => _obscureCurrent = !_obscureCurrent),
                    icon: Icon(
                      _obscureCurrent
                          ? Icons.visibility_off_outlined
                          : Icons.visibility_outlined,
                      color: AppColors.textHint,
                    ),
                  ),
                ),
                const SizedBox(height: 14),
              ],
              CustomTextField(
                controller: _newCtrl,
                label: 'Mật khẩu mới',
                hintText: 'Nhập mật khẩu mới (ít nhất 6 ký tự)',
                prefixIcon: Icons.lock_reset_rounded,
                obscureText: _obscureNew,
                suffixIcon: IconButton(
                  onPressed: () => setState(() => _obscureNew = !_obscureNew),
                  icon: Icon(
                    _obscureNew
                        ? Icons.visibility_off_outlined
                        : Icons.visibility_outlined,
                    color: AppColors.textHint,
                  ),
                ),
              ),
              const SizedBox(height: 14),
              CustomTextField(
                controller: _confirmCtrl,
                label: 'Xác nhận mật khẩu',
                hintText: 'Nhập lại mật khẩu mới',
                prefixIcon: Icons.check_circle_outline_rounded,
                obscureText: _obscureConfirm,
                suffixIcon: IconButton(
                  onPressed: () =>
                      setState(() => _obscureConfirm = !_obscureConfirm),
                  icon: Icon(
                    _obscureConfirm
                        ? Icons.visibility_off_outlined
                        : Icons.visibility_outlined,
                    color: AppColors.textHint,
                  ),
                ),
              ),
              const SizedBox(height: 28),
              SizedBox(
                width: double.infinity,
                height: 52,
                child: ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    elevation: 0,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(16),
                    ),
                  ),
                  onPressed: _isLoading ? null : _handleSubmit,
                  child: _isLoading
                      ? const SizedBox(
                          width: 22,
                          height: 22,
                          child: CircularProgressIndicator(
                            strokeWidth: 2.5,
                            color: Colors.white,
                          ),
                        )
                      : const Text(
                          'Lưu mật khẩu mới',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 16,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
