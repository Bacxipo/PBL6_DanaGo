import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class RegisterDeviceTokenDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fcmToken!: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  platform?: string;
}

export class RemoveDeviceTokenDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fcmToken!: string;
}
