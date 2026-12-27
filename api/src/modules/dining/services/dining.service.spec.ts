import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ContentStatus, UserRole } from '@prisma/client';
import { SupabaseStorageService } from '../../../shared/storage/supabase-storage.service';
import { DiningNotFoundException } from '../exceptions/dining-not-found.exception';
import { DiningRepository } from '../repositories/dining.repository';
import { DiningService } from './dining.service';

describe('DiningService', () => {
  let service: DiningService;
  let diningRepository: Record<string, jest.Mock>;
  let storageService: { uploadFile: jest.Mock; deleteFileByUrl: jest.Mock };

  const baseEntity = {
    id: 1,
    name: 'Quán X',
    type: 'Quán ăn',
    address: '1 A',
    district: 'Hải Châu',
    region: null,
    latitude: null,
    longitude: null,
    dishes: null,
    priceMin: null,
    priceMax: null,
    priceUnit: null,
    openTime: null,
    closeTime: null,
    avgRating: 4.5,
    description: null,
    addressUrl: null,
    status: ContentStatus.APPROVED,
    createdBy: 1,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  beforeEach(async () => {
    diningRepository = {
      findAll: jest.fn().mockResolvedValue([baseEntity]),
      findById: jest.fn(),
      create: jest.fn().mockResolvedValue(baseEntity),
      update: jest.fn().mockResolvedValue(baseEntity),
      updateStatus: jest.fn().mockResolvedValue(baseEntity),
      delete: jest.fn(),
      addImage: jest.fn().mockResolvedValue({ id: 2, imageUrl: 'https://cdn/d.jpg' }),
      findImageById: jest.fn(),
      deleteImage: jest.fn(),
    };
    storageService = {
      uploadFile: jest.fn().mockResolvedValue('https://cdn/d.jpg'),
      deleteFileByUrl: jest.fn().mockResolvedValue(true),
    };
    global.fetch = jest.fn().mockResolvedValue({ ok: true }) as any;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DiningService,
        { provide: DiningRepository, useValue: diningRepository },
        { provide: SupabaseStorageService, useValue: storageService },
      ],
    }).compile();

    service = module.get(DiningService);
  });

  it('getDiningById ném DiningNotFoundException khi không tồn tại và existsById trả boolean', async () => {
    diningRepository.findById.mockResolvedValueOnce(null);
    await expect(service.getDiningById(99)).rejects.toThrow(DiningNotFoundException);

    diningRepository.findById.mockResolvedValueOnce(baseEntity);
    await expect(service.existsById(1)).resolves.toBe(true);
  });

  it('create/update/delete dining hoạt động đúng và kiểm tra tồn tại trước khi update/delete', async () => {
    diningRepository.findAll.mockResolvedValueOnce([]);
    const created = await service.createDining({ name: 'Quán X' } as any, 1);
    expect(created.id).toBe(1);

    diningRepository.findById.mockResolvedValueOnce(null);
    await expect(service.updateDining(9, {} as any)).rejects.toThrow(DiningNotFoundException);

    diningRepository.findById.mockResolvedValueOnce(baseEntity);
    await expect(service.deleteDining(1)).resolves.toEqual({
      message: 'Đã xóa địa điểm ẩm thực ID 1 thành công.',
    });
  });

  it('createDining ép status PENDING cho USER và uploadImages kiểm tra quyền chủ sở hữu PENDING', async () => {
    diningRepository.findAll.mockResolvedValueOnce([]);
    await service.createDining({ name: 'Quán X', status: 'APPROVED' } as any, 1, UserRole.USER);
    expect(diningRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ status: ContentStatus.PENDING }),
      1,
    );

    diningRepository.findById.mockResolvedValueOnce({ ...baseEntity, status: ContentStatus.APPROVED, createdBy: 1 });
    await expect(service.uploadImages(1, [{ originalname: 'a.jpg' } as any], 1, UserRole.USER)).rejects.toThrow(
      ForbiddenException,
    );

    diningRepository.findById.mockResolvedValueOnce({ ...baseEntity, status: ContentStatus.PENDING, createdBy: 1 });
    const imgs = await service.uploadImages(1, [{ originalname: 'a.jpg' } as any], 1, UserRole.USER);
    expect(imgs).toEqual([{ id: 2, imageUrl: 'https://cdn/d.jpg' }]);

    diningRepository.findImageById.mockResolvedValueOnce(null);
    await expect(service.deleteImage(5)).rejects.toThrow(NotFoundException);

    diningRepository.findImageById.mockResolvedValueOnce({ id: 5, imageUrl: 'https://cdn/d.jpg' });
    await service.deleteImage(5);
    expect(storageService.deleteFileByUrl).toHaveBeenCalled();
    expect(diningRepository.deleteImage).toHaveBeenCalledWith(5);
  });
});
