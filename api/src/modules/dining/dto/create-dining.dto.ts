import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsNumber,
  IsIn,
  Min,
  Max,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateDiningDto {
  @IsString({ message: 'Tên quán ăn / nhà hàng phải là chuỗi ký tự.' })
  @IsNotEmpty({ message: 'Tên quán ăn / nhà hàng không được để trống.' })
  @MaxLength(200)
  name: string;

  @IsString({ message: 'Loại hình ẩm thực phải là chuỗi ký tự.' })
  @IsNotEmpty({ message: 'Loại hình ẩm thực không được để trống.' })
  @IsIn(['quan_an', 'nha_hang', 'ca_phe'], {
    message: 'Loại hình ẩm thực phải là quan_an, nha_hang hoặc ca_phe.',
  })
  type: string;

  @IsString({ message: 'Địa chỉ phải là chuỗi ký tự.' })
  @IsOptional()
  @MaxLength(500)
  address?: string;

  @IsString({ message: 'Quận/Huyện phải là chuỗi ký tự.' })
  @IsOptional()
  district?: string;

  @Type(() => Number)
  @IsNumber({}, { message: 'Vĩ độ (latitude) phải là số.' })
  @IsOptional()
  latitude?: number;

  @Type(() => Number)
  @IsNumber({}, { message: 'Kinh độ (longitude) phải là số.' })
  @IsOptional()
  longitude?: number;

  @IsString()
  @IsOptional()
  dishes?: string;

  @Type(() => Number)
  @IsNumber({}, { message: 'Giá tối thiểu (priceMin) phải là số.' })
  @Min(0)
  @IsOptional()
  priceMin?: number;

  @Type(() => Number)
  @IsNumber({}, { message: 'Giá tối đa (priceMax) phải là số.' })
  @Min(0)
  @IsOptional()
  priceMax?: number;

  @IsString()
  @IsOptional()
  priceUnit?: string;

  @IsString()
  @IsOptional()
  openTime?: string;

  @IsString()
  @IsOptional()
  closeTime?: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(5)
  @IsOptional()
  avgRating?: number;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  @MaxLength(4096)
  addressUrl?: string;

  @IsString()
  @IsOptional()
  @IsIn(['PENDING', 'APPROVED', 'REJECTED'])
  status?: 'PENDING' | 'APPROVED' | 'REJECTED';
}
