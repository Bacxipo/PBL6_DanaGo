import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ContentStatus, UserRole } from '@prisma/client';
import { SupabaseStorageService } from '../../../shared/storage/supabase-storage.service';
import { UserService } from '../../identity/services/user.service';
import { DestinationNotFoundException } from '../exceptions/destination-not-found.exception';
import { DestinationRepository } from '../repositories/destination.repository';
import { DestinationService } from './destination.service';

describe('DestinationService', () => {
  let service: DestinationService;
  let destinationRepository: Record<string, jest.Mock>;
  let storageService: { uploadFile: jest.Mock; deleteFileByUrl: jest.Mock };
  let userService: { getPreferenceCategoryIds: jest.Mock };

  const baseEntity = {
    id: 1,
    name: 'Cầu Rồng',
    description: null,
    district: 'Hải Châu',
    latitude: null,
    longitude: null,
    addressUrl: null,
    categoryId: 1,
    ticketPrice: null,
    openHours: null,
    avgRating: '4.5',
    isFeatured: false,
    status: ContentStatus.PENDING,
    createdBy: 1,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  beforeEach(async () => {
    destinationRepository = {
      findCategories: jest.fn(),
      create: jest.fn().mockResolvedValue(baseEntity),
      findAll: jest.fn().mockResolvedValue([baseEntity]),
      getAllCategories: jest.fn(),
      findById: jest.fn(),
      update: jest.fn(),
      updateStatus: jest.fn(),
      updateFeatured: jest.fn(),
      delete: jest.fn(),
      addImage: jest.fn(),
      findImageById: jest.fn(),
      deleteImage: jest.fn(),
      findFeatured: jest.fn().mockResolvedValue([]),
      findRecommended: jest.fn().mockResolvedValue([]),
      findNearby: jest.fn().mockResolvedValue([]),
      findCategoryByName: jest.fn(),
      findCategoryById: jest.fn(),
      createCategory: jest.fn(),
      updateCategory: jest.fn(),
      deleteCategory: jest.fn(),
    };
    storageService = {
      uploadFile: jest.fn().mockResolvedValue('https://cdn/dest.jpg'),
      deleteFileByUrl: jest.fn().mockResolvedValue(true),
    };
    userService = { getPreferenceCategoryIds: jest.fn().mockResolvedValue([1, 2]) };
    global.fetch = jest.fn().mockResolvedValue({ ok: true }) as any;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DestinationService,
        { provide: DestinationRepository, useValue: destinationRepository },
        { provide: SupabaseStorageService, useValue: storageService },
        { provide: UserService, useValue: userService },
      ],
    }).compile();

    service = module.get(DestinationService);
  });

  it('getDestinationById ném DestinationNotFoundException khi không có', async () => {
    destinationRepository.findById.mockResolvedValue(null);
    await expect(service.getDestinationById(99)).rejects.toThrow(DestinationNotFoundException);
  });

  it('updateDestinationFeatured từ chối đặt nổi bật nếu địa điểm chưa APPROVED', async () => {
    destinationRepository.findById.mockResolvedValue(baseEntity);
    await expect(service.updateDestinationFeatured(1, { isFeatured: true })).rejects.toThrow(BadRequestException);

    destinationRepository.findById.mockResolvedValue({ ...baseEntity, status: ContentStatus.APPROVED });
    destinationRepository.updateFeatured.mockResolvedValue({ ...baseEntity, status: ContentStatus.APPROVED, isFeatured: true });
    const res = await service.updateDestinationFeatured(1, { isFeatured: true });
    expect(res.isFeatured).toBe(true);
  });

  it('createCategory / updateCategory / deleteCategory kiểm tra trùng tên và không tìm thấy', async () => {
    destinationRepository.findCategoryByName.mockResolvedValueOnce({ id: 1, name: 'Biển' });
    await expect(service.createCategory({ name: ' Biển ' })).rejects.toThrow(ConflictException);

    destinationRepository.findCategoryById.mockResolvedValueOnce(null);
    await expect(service.updateCategory(5, { name: 'Mới' })).rejects.toThrow(NotFoundException);

    destinationRepository.findCategoryById.mockResolvedValueOnce(null);
    await expect(service.deleteCategory(5)).rejects.toThrow(NotFoundException);
  });

  it('deleteImage xóa file trên storage trước khi xóa record DB', async () => {
    destinationRepository.findImageById.mockResolvedValueOnce(null);
    await expect(service.deleteImage(10)).rejects.toThrow(NotFoundException);

    destinationRepository.findImageById.mockResolvedValueOnce({ id: 10, imageUrl: 'https://cdn/x.jpg' });
    await service.deleteImage(10);
    expect(storageService.deleteFileByUrl).toHaveBeenCalledWith('https://cdn/x.jpg', 'destination_image');
    expect(destinationRepository.deleteImage).toHaveBeenCalledWith(10);
  });

  it('uploadImages cho phép chủ địa điểm PENDING hoặc ADMIN/STAFF, chặn user khác hoặc địa điểm đã APPROVED', async () => {
    destinationRepository.findById.mockResolvedValue({ ...baseEntity, createdBy: 1, status: ContentStatus.PENDING });
    destinationRepository.addImage.mockResolvedValue({ id: 5, imageUrl: 'https://cdn/dest.jpg' });

    await expect(service.uploadImages(1, [{} as any], 2, UserRole.USER)).rejects.toThrow(ForbiddenException);
    await expect(service.uploadImages(1, [{} as any], 1, UserRole.USER)).resolves.toEqual([
      { id: 5, imageUrl: 'https://cdn/dest.jpg' },
    ]);

    destinationRepository.findById.mockResolvedValue({ ...baseEntity, createdBy: 1, status: ContentStatus.APPROVED });
    await expect(service.uploadImages(1, [{} as any], 1, UserRole.USER)).rejects.toThrow(ForbiddenException);
    await expect(service.uploadImages(1, [{} as any], 99, UserRole.ADMIN)).resolves.toHaveLength(1);
  });
});
