import { Injectable, NotFoundException } from '@nestjs/common';
import { DiningRepository } from '../repositories/dining.repository';
import { DiningMapper } from '../mappers/dining.mapper';
import { DiningResponseDto, DiningImageDto } from '../dto/dining-response.dto';
import { CreateDiningDto } from '../dto/create-dining.dto';
import { UpdateDiningDto } from '../dto/update-dining.dto';
import { UpdateDiningStatusDto } from '../dto/update-dining-status.dto';
import { DiningNotFoundException } from '../exceptions/dining-not-found.exception';
import { SupabaseStorageService } from '../../../shared/storage/supabase-storage.service';

const DINING_BUCKET = process.env.SUPABASE_BUCKET_DININGS || 'dinings_image';

@Injectable()
export class DiningService {
  constructor(
    private readonly diningRepository: DiningRepository,
    private readonly storageService: SupabaseStorageService,
  ) {}

  async getAllDinings(params: {
    status?: string;
    search?: string;
    type?: string;
    district?: string;
    region?: string;
    maxPrice?: number;
  }): Promise<DiningResponseDto[]> {
    const list = await this.diningRepository.findAll(params);
    return list.map((item) => DiningMapper.toResponseDto(item));
  }

  async getDiningById(id: number): Promise<DiningResponseDto> {
    const entity = await this.diningRepository.findById(id);
    if (!entity) {
      throw new DiningNotFoundException(id);
    }
    return DiningMapper.toResponseDto(entity);
  }

  async existsById(id: number): Promise<boolean> {
    const entity = await this.diningRepository.findById(id);
    return Boolean(entity);
  }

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

  async createDining(dto: CreateDiningDto, createdBy?: number): Promise<DiningResponseDto> {
    const created = await this.diningRepository.create(dto, createdBy);
    this.notifyAiServiceReload();
    return DiningMapper.toResponseDto(created);
  }

  async updateDining(id: number, dto: UpdateDiningDto): Promise<DiningResponseDto> {
    await this.getDiningById(id);
    const updated = await this.diningRepository.update(id, dto);
    this.notifyAiServiceReload();
    return DiningMapper.toResponseDto(updated);
  }

  async updateDiningStatus(id: number, dto: UpdateDiningStatusDto): Promise<DiningResponseDto> {
    await this.getDiningById(id);
    const updated = await this.diningRepository.updateStatus(id, dto.status);
    this.notifyAiServiceReload();
    return DiningMapper.toResponseDto(updated);
  }

  async deleteDining(id: number): Promise<{ message: string }> {
    await this.getDiningById(id);
    await this.diningRepository.delete(id);
    this.notifyAiServiceReload();
    return { message: `Đã xóa địa điểm ẩm thực ID ${id} thành công.` };
  }

  async uploadImages(
    diningId: number,
    files: Express.Multer.File[],
  ): Promise<DiningImageDto[]> {
    await this.getDiningById(diningId);

    const uploadedResults: DiningImageDto[] = [];
    for (const file of files) {
      const imageUrl = await this.storageService.uploadFile(
        file,
        DINING_BUCKET,
        `dining-${diningId}`,
      );

      const savedImg = await this.diningRepository.addImage(diningId, imageUrl);
      uploadedResults.push({
        id: savedImg.id,
        imageUrl: savedImg.imageUrl,
      });
    }

    return uploadedResults;
  }

  async deleteImage(imageId: number): Promise<{ message: string }> {
    const image = await this.diningRepository.findImageById(imageId);
    if (!image) {
      throw new NotFoundException(`Không tìm thấy ảnh với ID ${imageId}`);
    }

    await this.storageService.deleteFileByUrl(image.imageUrl, DINING_BUCKET);
    await this.diningRepository.deleteImage(imageId);

    return { message: `Đã xóa ảnh ID ${imageId} thành công.` };
  }
}
