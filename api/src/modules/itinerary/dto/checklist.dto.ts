import { IsString, IsNotEmpty, IsOptional, IsBoolean, IsNumber, IsObject, IsDateString } from 'class-validator';

export class CreateChecklistDto {
  @IsOptional()
  @IsNumber()
  itineraryItemId?: number;

  @IsString()
  @IsNotEmpty()
  itemName: string;

  @IsOptional()
  @IsBoolean()
  isChecked?: boolean;
}

export class UpdateChecklistDto {
  @IsOptional()
  @IsString()
  itemName?: string;

  @IsOptional()
  @IsBoolean()
  isChecked?: boolean;
}

export class SaveFullItineraryDto {
  @IsOptional()
  @IsNumber()
  id?: number;

  @IsOptional()
  @IsNumber()
  userId?: number;

  @IsString()
  @IsNotEmpty()
  title: string;

  // Ngày dạng ISO 8601, ví dụ 2027-01-10; sai định dạng trả 400 thay vì lỗi 500 từ Prisma
  @IsDateString({}, { message: 'startDate phải là ngày hợp lệ (YYYY-MM-DD)' })
  startDate: string;

  // Ngày dạng ISO 8601, ví dụ 2027-01-10; sai định dạng trả 400 thay vì lỗi 500 từ Prisma
  @IsDateString({}, { message: 'endDate phải là ngày hợp lệ (YYYY-MM-DD)' })
  endDate: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  coverImg?: string;

  @IsOptional()
  @IsNumber()
  budget?: number;

  @IsOptional()
  @IsObject()
  days?: Record<string, any[]>;
}
