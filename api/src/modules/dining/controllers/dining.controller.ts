import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseIntPipe,
  UseGuards,
  NotFoundException,
  UseInterceptors,
  UploadedFiles,
  BadRequestException,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { DiningService } from '../services/dining.service';
import { DiningResponseDto, DiningImageDto } from '../dto/dining-response.dto';
import { CreateDiningDto } from '../dto/create-dining.dto';
import { UpdateDiningDto } from '../dto/update-dining.dto';
import { UpdateDiningStatusDto } from '../dto/update-dining-status.dto';
import { OptionalJwtAuthGuard } from '../../../shared/guards/optional-jwt-auth.guard';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

@ApiTags('dinings')
@Controller('dinings')
export class DiningController {
  constructor(private readonly diningService: DiningService) {}

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Lấy danh sách ẩm thực (quán ăn, nhà hàng, cà phê) kèm bộ lọc' })
  async getAll(
    @Query('status') status?: string,
    @CurrentUser('role') role?: UserRole,
    @Query('search') search?: string,
    @Query('type') type?: string,
    @Query('district') district?: string,
    @Query('region') region?: string,
    @Query('maxPrice') maxPrice?: string,
    // proposals=true: chỉ lấy quán do người dùng đề xuất (không gồm quán admin/staff tạo)
    @Query('proposals') proposals?: string,
  ): Promise<DiningResponseDto[]> {
    const canModerate = role === UserRole.ADMIN || role === UserRole.STAFF;
    const targetStatus = canModerate ? (status || 'APPROVED') : 'APPROVED';
    const parsedMaxPrice = maxPrice ? Number(maxPrice) : undefined;

    return this.diningService.getAllDinings({
      status: targetStatus,
      search,
      type,
      district,
      region,
      maxPrice: parsedMaxPrice,
      proposalsOnly: proposals === 'true',
    });
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  async getById(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser('role') role?: UserRole,
  ): Promise<DiningResponseDto> {
    const dining = await this.diningService.getDiningById(id);
    if (
      dining.status !== 'APPROVED' &&
      role !== UserRole.ADMIN &&
      role !== UserRole.STAFF
    ) {
      throw new NotFoundException('Không tìm thấy địa điểm ẩm thực.');
    }
    return dining;
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  async create(
    @Body() dto: CreateDiningDto,
    @CurrentUser('sub') userId?: number,
    @CurrentUser('role') role?: UserRole,
  ): Promise<DiningResponseDto> {
    return this.diningService.createDining(dto, userId, role);
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateDiningDto,
  ): Promise<DiningResponseDto> {
    return this.diningService.updateDining(id, dto);
  }

  @Patch(':id/status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  async updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateDiningStatusDto,
  ): Promise<DiningResponseDto> {
    return this.diningService.updateDiningStatus(id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  async delete(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<{ message: string }> {
    return this.diningService.deleteDining(id);
  }

  @Post(':id/images')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FilesInterceptor('images', 10))
  async uploadImages(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFiles() files: Express.Multer.File[],
    @CurrentUser('sub') userId?: number,
    @CurrentUser('role') role?: UserRole,
  ): Promise<DiningImageDto[]> {
    if (!files || files.length === 0) {
      throw new BadRequestException(
        'Vui lòng chọn ít nhất 1 ảnh để tải lên (field: images).',
      );
    }
    return this.diningService.uploadImages(id, files, userId, role);
  }

  @Delete('images/:imageId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  async deleteImage(
    @Param('imageId', ParseIntPipe) imageId: number,
  ): Promise<{ message: string }> {
    return this.diningService.deleteImage(imageId);
  }
}
