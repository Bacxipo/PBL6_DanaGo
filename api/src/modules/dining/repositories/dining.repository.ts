import { Injectable } from '@nestjs/common';
import { ContentStatus, UserRole } from '@prisma/client';
import { PrismaService } from '../../../shared/database/prisma.service';
import { DiningEntity, DiningImageEntity } from '../entities/dining.entity';
import { CreateDiningDto } from '../dto/create-dining.dto';
import { UpdateDiningDto } from '../dto/update-dining.dto';
import { inferRegionFromDistrict } from '../../lodging/repositories/lodging.repository';

function formatTimeField(val: any, fallback = '07:00'): string {
  if (!val) return fallback;
  if (typeof val === 'string') {
    const m = val.match(/(\d{2}:\d{2})/);
    return m ? m[1] : fallback;
  }
  if (val instanceof Date && !isNaN(val.getTime())) {
    const hh = String(val.getUTCHours()).padStart(2, '0');
    const mm = String(val.getUTCMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }
  return fallback;
}

function parseTimeFieldToDate(val?: string, fallback = '07:00'): Date {
  const raw = (val || fallback).trim();
  const match = raw.match(/^(\d{1,2}):(\d{2})/);
  const hh = match ? String(Math.min(23, Math.max(0, Number(match[1])))).padStart(2, '0') : '07';
  const mm = match ? String(Math.min(59, Math.max(0, Number(match[2])))).padStart(2, '0') : '00';
  return new Date(`1970-01-01T${hh}:${mm}:00.000Z`);
}

function toContentStatus(val?: string): ContentStatus {
  if (val === 'PENDING') return ContentStatus.PENDING;
  if (val === 'REJECTED') return ContentStatus.REJECTED;
  return ContentStatus.APPROVED;
}

@Injectable()
export class DiningRepository {
  constructor(private readonly prisma: PrismaService) {}

  private mapToEntity(row: any): DiningEntity {
    return {
      id: Number(row.id),
      name: row.name,
      type: row.type,
      address: row.address ?? '',
      district: row.district ?? 'Hải Châu',
      region: inferRegionFromDistrict(row.district),
      latitude: row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : 16.06,
      longitude: row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : 108.22,
      dishes: row.dishes ?? undefined,
      priceMin: row.priceMin !== null && row.priceMin !== undefined ? Number(row.priceMin) : undefined,
      priceMax: row.priceMax !== null && row.priceMax !== undefined ? Number(row.priceMax) : undefined,
      priceUnit: row.priceUnit || 'per_person',
      openTime: formatTimeField(row.openTime, '06:00'),
      closeTime: formatTimeField(row.closeTime, '22:00'),
      avgRating: row.avgRating !== null && row.avgRating !== undefined ? Number(row.avgRating) : 4.4,
      description: row.description ?? undefined,
      addressUrl: row.addressUrl ?? undefined,
      status: row.status || 'APPROVED',
      createdBy: row.createdBy !== null && row.createdBy !== undefined ? Number(row.createdBy) : undefined,
      createdAt: row.createdAt,
      images: Array.isArray(row.images)
        ? row.images.map((img: any) => ({
            id: Number(img.id),
            diningId: Number(img.diningId),
            imageUrl: img.imageUrl,
          }))
        : [],
    };
  }

  async findAll(params: {
    status?: string;
    search?: string;
    type?: string;
    district?: string;
    region?: string;
    maxPrice?: number;
    proposalsOnly?: boolean;
  }): Promise<DiningEntity[]> {
    const where: any = {};

    // Quán đề xuất = quán do tài khoản người dùng thường tạo (admin/staff tạo thì duyệt luôn)
    if (params.proposalsOnly) {
      where.creator = { role: UserRole.USER };
    }

    if (params.status && params.status !== 'ALL') {
      where.status = toContentStatus(params.status);
    }

    if (params.search && params.search.trim()) {
      const q = params.search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { dishes: { contains: q, mode: 'insensitive' } },
        { address: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        { district: { contains: q, mode: 'insensitive' } },
      ];
    }

    if (params.type && params.type !== 'ALL' && params.type !== 'Tất cả') {
      where.type = params.type;
    }

    if (
      params.district &&
      params.district !== 'ALL' &&
      params.district !== 'Tất cả' &&
      params.district !== 'Tất cả quận'
    ) {
      where.district = params.district;
    }

    const rows = await this.prisma.dining.findMany({
      where,
      orderBy: [{ avgRating: 'desc' }, { id: 'desc' }],
      include: {
        images: true,
      },
    });

    let entities = rows.map((r) => this.mapToEntity(r));

    if (
      params.region &&
      params.region !== 'ALL' &&
      params.region !== 'Tất cả' &&
      params.region !== 'Tất cả khu vực'
    ) {
      const targetRegions = params.region
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (targetRegions.length > 0) {
        entities = entities.filter((e) => e.region && targetRegions.includes(e.region));
      }
    }

    if (params.maxPrice && Number.isFinite(params.maxPrice) && params.maxPrice > 0) {
      const ceiling = Number(params.maxPrice);
      entities = entities.filter((e) => {
        const refPrice = e.priceMin ?? e.priceMax ?? 0;
        return refPrice <= ceiling;
      });
    }

    return entities;
  }

  async findById(id: number): Promise<DiningEntity | null> {
    const row = await this.prisma.dining.findUnique({
      where: { id: BigInt(id) },
      include: {
        images: true,
      },
    });
    return row ? this.mapToEntity(row) : null;
  }

  async create(dto: CreateDiningDto, createdBy?: number): Promise<DiningEntity> {
    const district = dto.district ?? 'Hải Châu';
    const created = await this.prisma.dining.create({
      data: {
        name: dto.name,
        type: dto.type,
        address: dto.address?.trim() || `${district}, Đà Nẵng`,
        district,
        latitude: dto.latitude ?? 16.0678,
        longitude: dto.longitude ?? 108.2208,
        dishes: dto.dishes,
        priceMin: dto.priceMin !== undefined ? Number(dto.priceMin) : 35000,
        priceMax: dto.priceMax !== undefined ? Number(dto.priceMax) : 100000,
        priceUnit: dto.priceUnit || 'per_person',
        openTime: parseTimeFieldToDate(dto.openTime, '06:00'),
        closeTime: parseTimeFieldToDate(dto.closeTime, '22:00'),
        avgRating: dto.avgRating !== undefined ? Number(dto.avgRating) : 4.4,
        description: dto.description,
        addressUrl: dto.addressUrl,
        status: toContentStatus(dto.status),
        ...(createdBy ? { createdBy } : {}),
      },
      include: {
        images: true,
      },
    });
    return this.mapToEntity(created);
  }

  async update(id: number, dto: UpdateDiningDto): Promise<DiningEntity> {
    const updated = await this.prisma.dining.update({
      where: { id: BigInt(id) },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.type !== undefined && { type: dto.type }),
        ...(dto.address !== undefined && { address: dto.address }),
        ...(dto.district !== undefined && { district: dto.district }),
        ...(dto.latitude !== undefined && { latitude: dto.latitude }),
        ...(dto.longitude !== undefined && { longitude: dto.longitude }),
        ...(dto.dishes !== undefined && { dishes: dto.dishes }),
        ...(dto.priceMin !== undefined && { priceMin: Number(dto.priceMin) }),
        ...(dto.priceMax !== undefined && { priceMax: Number(dto.priceMax) }),
        ...(dto.priceUnit !== undefined && { priceUnit: dto.priceUnit }),
        ...(dto.openTime !== undefined && { openTime: parseTimeFieldToDate(dto.openTime, '06:00') }),
        ...(dto.closeTime !== undefined && { closeTime: parseTimeFieldToDate(dto.closeTime, '22:00') }),
        ...(dto.avgRating !== undefined && { avgRating: Number(dto.avgRating) }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.addressUrl !== undefined && { addressUrl: dto.addressUrl }),
        ...(dto.status !== undefined && { status: toContentStatus(dto.status) }),
      },
      include: {
        images: true,
      },
    });
    return this.mapToEntity(updated);
  }

  async updateStatus(id: number, status: string): Promise<DiningEntity> {
    const updated = await this.prisma.dining.update({
      where: { id: BigInt(id) },
      data: { status: toContentStatus(status) },
      include: {
        images: true,
      },
    });
    return this.mapToEntity(updated);
  }

  async delete(id: number): Promise<boolean> {
    await this.prisma.dining.delete({
      where: { id: BigInt(id) },
    });
    return true;
  }

  async addImage(diningId: number, imageUrl: string): Promise<DiningImageEntity> {
    const img = await this.prisma.diningImage.create({
      data: {
        diningId: BigInt(diningId),
        imageUrl,
      },
    });
    return {
      id: Number(img.id),
      diningId: Number(img.diningId),
      imageUrl: img.imageUrl,
    };
  }

  async findImageById(imageId: number): Promise<DiningImageEntity | null> {
    const img = await this.prisma.diningImage.findUnique({
      where: { id: imageId },
    });
    if (!img) return null;
    return {
      id: Number(img.id),
      diningId: Number(img.diningId),
      imageUrl: img.imageUrl,
    };
  }

  async deleteImage(imageId: number): Promise<boolean> {
    await this.prisma.diningImage.delete({
      where: { id: imageId },
    });
    return true;
  }
}
