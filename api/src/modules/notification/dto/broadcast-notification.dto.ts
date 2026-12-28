import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { NotificationType } from '@prisma/client';

export class BroadcastNotificationDto {
  @IsString()
  @IsNotEmpty({ message: 'Tiêu đề thông báo không được để trống.' })
  @MaxLength(150, { message: 'Tiêu đề tối đa 150 ký tự.' })
  title!: string;

  @IsString()
  @IsNotEmpty({ message: 'Nội dung thông báo không được để trống.' })
  @MaxLength(2000, { message: 'Nội dung tối đa 2000 ký tự.' })
  content!: string;

  @IsOptional()
  @IsEnum(NotificationType, { message: 'Loại thông báo không hợp lệ.' })
  type?: NotificationType;
}
