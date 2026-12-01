import { DiningEntity } from '../entities/dining.entity';
import { DiningResponseDto } from '../dto/dining-response.dto';

export class DiningMapper {
  static toResponseDto(entity: DiningEntity): DiningResponseDto {
    return {
      id: entity.id,
      name: entity.name,
      type: entity.type,
      address: entity.address,
      district: entity.district,
      region: entity.region,
      latitude: entity.latitude,
      longitude: entity.longitude,
      dishes: entity.dishes,
      priceMin: entity.priceMin,
      priceMax: entity.priceMax,
      priceUnit: entity.priceUnit,
      openTime: entity.openTime,
      closeTime: entity.closeTime,
      avgRating: entity.avgRating,
      description: entity.description,
      addressUrl: entity.addressUrl,
      status: entity.status,
      createdBy: entity.createdBy,
      createdAt: entity.createdAt,
      images: entity.images
        ? entity.images.map((img) => ({
            id: img.id,
            imageUrl: img.imageUrl,
          }))
        : [],
    };
  }
}
