import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, forwardRef } from '@nestjs/common';
import { assertNoDuplicatePlace, DuplicateCandidate } from '../../../shared/utils/duplicate.utils';
import { DestinationRepository } from '../repositories/destination.repository';
import { UserService } from '../../identity/services/user.service';
import { DestinationMapper } from '../mappers/destination.mapper';
import { DestinationResponseDto, DestinationImageDto } from '../dto/destination-response.dto';
import { CreateDestinationDto } from '../dto/create-destination.dto';
import { UpdateDestinationDto } from '../dto/update-destination.dto';
import { UpdateDestinationStatusDto } from '../dto/update-destination-status.dto';
import { UpdateDestinationFeaturedDto } from '../dto/update-destination-featured.dto';
import { CreateCategoryDto } from '../dto/create-category.dto';
import { UpdateCategoryDto } from '../dto/update-category.dto';
import { DestinationNotFoundException } from '../exceptions/destination-not-found.exception';
import { SupabaseStorageService } from '../../../shared/storage/supabase-storage.service';
import { ContentStatus, UserRole } from '@prisma/client';

@Injectable()
export class DestinationService {
  constructor(
    private readonly destinationRepository: DestinationRepository,
    private readonly storageService: SupabaseStorageService,
    @Inject(forwardRef(() => UserService))
    private readonly userService: UserService,
  ) { }

  private notifyAiServiceReload(): void {
    const urls = [
      process.env.AI_SERVICE_URL,
      'http://localhost:8000',
      'http://host.docker.internal:8000',
    ].filter(Boolean) as string[];

    void (async () => {
      for (const base of urls) {
        try {
          const res = await fetch(`${base.replace(/\/$/, '')}/reload`, { method: 'POST' });
          if (res.ok) break;
        } catch {
          // Bỏ qua nếu AI Service chưa bật
        }
      }
    })();
  }

  getCategories() {
    return this.destinationRepository.findCategories();
  }

  async assertNotDuplicate(candidate: DuplicateCandidate): Promise<void> {
    const existing = await this.destinationRepository.findAll();
    assertNoDuplicatePlace(candidate, existing, 'Địa điểm');
  }

  async createDestination(dto: CreateDestinationDto, userId?: number): Promise<DestinationResponseDto> {
    await this.assertNotDuplicate({
      name: dto.name ?? '',
      district: dto.district,
      latitude: dto.latitude,
      longitude: dto.longitude,
    });
    const created = await this.destinationRepository.create(dto, userId);
    this.notifyAiServiceReload();
    return DestinationMapper.toResponseDto(created);
  }

  async getAllDestinations(
    status?: ContentStatus,
    search?: string,
    categoryId?: number,
    district?: string,
    proposalsOnly = false,
  ): Promise<DestinationResponseDto[]> {
    const list = await this.destinationRepository.findAll(
      status,
      search,
      categoryId,
      district,
      proposalsOnly,
    );
    return list.map((item) => DestinationMapper.toResponseDto(item));
  }

  async getAllCategories() {
    return this.destinationRepository.getAllCategories();
  }

  async getDestinationById(id: number): Promise<DestinationResponseDto> {
    const entity = await this.destinationRepository.findById(id);
    if (!entity) {
      throw new DestinationNotFoundException(id);
    }
    return DestinationMapper.toResponseDto(entity);
  }

  async updateDestination(id: number, dto: UpdateDestinationDto): Promise<DestinationResponseDto> {
    await this.getDestinationById(id);
    const updated = await this.destinationRepository.update(id, dto);
    this.notifyAiServiceReload();
    return DestinationMapper.toResponseDto(updated);
  }

  async updateDestinationStatus(id: number, dto: UpdateDestinationStatusDto): Promise<DestinationResponseDto> {
    await this.getDestinationById(id);
    const updated = await this.destinationRepository.updateStatus(id, dto.status);
    this.notifyAiServiceReload();
    return DestinationMapper.toResponseDto(updated);
  }

  // Bật/tắt "địa điểm nổi bật" (hiện ở trang chủ). Chỉ địa điểm đã duyệt mới được đặt nổi bật.
  async updateDestinationFeatured(id: number, dto: UpdateDestinationFeaturedDto): Promise<DestinationResponseDto> {
    const current = await this.getDestinationById(id);
    if (dto.isFeatured && current.status !== ContentStatus.APPROVED) {
      throw new BadRequestException('Chỉ địa điểm đã được duyệt mới có thể đặt làm nổi bật.');
    }
    const updated = await this.destinationRepository.updateFeatured(id, dto.isFeatured);
    return DestinationMapper.toResponseDto(updated);
  }

  async deleteDestination(id: number): Promise<{ message: string }> {
    await this.getDestinationById(id);
    await this.destinationRepository.delete(id);
    this.notifyAiServiceReload();
    return { message: `Đã xóa điểm đến ID ${id} thành công.` };
  }

  // --- Upload and manage Destination Images ---
  async uploadImages(
    destinationId: number,
    files: Express.Multer.File[],
    userId?: number,
    role?: UserRole,
  ): Promise<DestinationImageDto[]> {
    const dest = await this.getDestinationById(destinationId);
    const isModerator = role === UserRole.ADMIN || role === UserRole.STAFF;
    if (!isModerator && (dest.createdBy !== userId || dest.status !== ContentStatus.PENDING)) {
      throw new ForbiddenException('Bạn chỉ có thể tải ảnh lên địa điểm đang chờ duyệt do chính bạn tạo.');
    }

    const uploadedResults: DestinationImageDto[] = [];
    for (const file of files) {
      // 1. Upload lên Supabase Storage bucket 'destinations'
      const imageUrl = await this.storageService.uploadFile(
        file,
        'destination_image',
        `dest-${destinationId}`,
      );

      // 2. Lưu URL vào bảng destination_image
      const savedImg = await this.destinationRepository.addImage(destinationId, imageUrl, userId);
      uploadedResults.push({
        id: savedImg.id,
        imageUrl: savedImg.imageUrl,
      });
    }

    return uploadedResults;
  }

  async deleteImage(imageId: number): Promise<{ message: string }> {
    const image = await this.destinationRepository.findImageById(imageId);
    if (!image) {
      throw new NotFoundException(`Không tìm thấy ảnh với ID ${imageId}`);
    }

    // Xóa trên Supabase Storage
    await this.storageService.deleteFileByUrl(image.imageUrl, 'destination_image');

    // Xóa record trong DB
    await this.destinationRepository.deleteImage(imageId);

    return { message: `Đã xóa ảnh ID ${imageId} thành công.` };
  }

  async getFeatured(limit = 10): Promise<DestinationResponseDto[]> {
    const destinations = await this.destinationRepository.findFeatured(limit);
    return destinations.map((dest) => DestinationMapper.toResponseDto(dest));
  }
  async getRecommended(userId?: number, limit = 6): Promise<DestinationResponseDto[]> {
    const categoryIds = userId ? await this.userService.getPreferenceCategoryIds(userId) : [];
    const list = await this.destinationRepository.findRecommended(categoryIds, limit);
    return list.map((dest) => DestinationMapper.toResponseDto(dest));
  }
  async getNearby(lat?: number, lng?: number, limit = 6): Promise<DestinationResponseDto[]> {
    const list = await this.destinationRepository.findNearby(lat, lng, limit);
    return list.map((dest) => DestinationMapper.toResponseDto(dest));
  }
  async createCategory(dto: CreateCategoryDto) {
    const name = dto.name.trim();

    const duplicate = await this.destinationRepository.findCategoryByName(name);
    if (duplicate) {
      throw new ConflictException('Tên danh mục đã tồn tại.');
    }

    return this.destinationRepository.createCategory({
      name,
      iconUrl: dto.iconUrl?.trim(),
    });
  }

  async updateCategory(id: number, dto: UpdateCategoryDto) {
    const existing = await this.destinationRepository.findCategoryById(id);
    if (!existing) {
      throw new NotFoundException('Không tìm thấy danh mục.');
    }

    const name = dto.name?.trim();
    if (name) {
      const duplicate = await this.destinationRepository.findCategoryByName(name, id);
      if (duplicate) {
        throw new ConflictException('Tên danh mục đã tồn tại.');
      }
    }

    return this.destinationRepository.updateCategory(id, {
      ...(name === undefined ? {} : { name }),
      ...(dto.iconUrl === undefined ? {} : { iconUrl: dto.iconUrl?.trim() ?? null }),
    });
  }

  async deleteCategory(id: number) {
    const existing = await this.destinationRepository.findCategoryById(id);
    if (!existing) {
      throw new NotFoundException('Không tìm thấy danh mục.');
    }

    await this.destinationRepository.deleteCategory(id);
    return { message: 'Đã xóa danh mục thành công.' };
  }

  findRatingTarget(id: number) {
    return this.destinationRepository.findRatingTarget(id);
  }

  updateAvgRating(id: number, avgRating: number) {
    return this.destinationRepository.updateAvgRating(id, avgRating);
  }

  existsById(id: number): Promise<boolean> {
    return this.destinationRepository.existsById(id);
  }

  isApprovedDestination(id: number): Promise<boolean> {
    return this.destinationRepository.existsApproved(id);
  }

  categoryExists(id: number): Promise<boolean> {
    return this.destinationRepository.categoryExists(id);
  }

  findCategoriesByIds(ids: number[]) {
    return this.destinationRepository.findCategoriesByIds(ids);
  }

  imageUrlExists(imageUrl: string): Promise<boolean> {
    return this.destinationRepository.imageUrlExists(imageUrl);
  }
}
