import { GoogleLoginDto, LinkGoogleDto } from '../dto/google-login.dto';
import { GoogleIdTokenDto } from '../dto/google-id-token.dto';
import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { AuthService } from '../services/auth.service';
import { RegisterDto } from '../dto/register.dto';
import { LoginDto } from '../dto/login.dto';
import { AuthResponseDto } from '../dto/auth-response.dto';
import { ForgotPasswordDto } from '../dto/forgot-password.dto';

@Controller('identity/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  async register(@Body() dto: RegisterDto): Promise<AuthResponseDto> {
    return this.authService.register(dto);
  }

  @Post('google/mobile')
  @HttpCode(HttpStatus.OK)
  async googleMobile(@Body() dto: GoogleIdTokenDto): Promise<AuthResponseDto> {
    return this.authService.loginWithGoogleIdToken(dto.idToken);
  }

  @Post('google')
  @HttpCode(HttpStatus.OK)
  async google(@Body() dto: GoogleLoginDto): Promise<AuthResponseDto> {
    return this.authService.loginWithGoogle(dto.accessToken);
  }

  @Post('google/link')
  @HttpCode(HttpStatus.OK)
  async linkGoogle(@Body() dto: LinkGoogleDto): Promise<AuthResponseDto> {
    return this.authService.linkGoogle(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto): Promise<AuthResponseDto> {
    return this.authService.login(dto, 'user');
  }

  // Cổng quản trị (WebAdmin): chỉ ADMIN/STAFF; endpoint /login ở trên từ chối ADMIN/STAFF
  @Post('admin/login')
  @HttpCode(HttpStatus.OK)
  async adminLogin(@Body() dto: LoginDto): Promise<AuthResponseDto> {
    return this.authService.login(dto, 'admin');
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  async forgotPassword(@Body() dto: ForgotPasswordDto): Promise<{ message: string }> {
    return this.authService.requestPasswordReset(dto.email);
  }
}
