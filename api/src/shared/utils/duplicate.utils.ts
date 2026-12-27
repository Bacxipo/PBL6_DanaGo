import { ConflictException } from '@nestjs/common';

export interface DuplicateCandidate {
  name: string;
  district?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface ExistingPlaceRecord extends DuplicateCandidate {
  id: number;
  status?: string | null;
}

/**
 * Chuẩn hóa chuỗi tiếng Việt để so sánh tên/quận không phân biệt dấu và ký tự đặc biệt.
 */
export function normalizePlaceText(value?: string | null): string {
  if (!value) return '';
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function distanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadius = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * earthRadius * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function tokenOverlapRatio(a: string, b: string): number {
  const tokensA = new Set(a.split(' ').filter(Boolean));
  const tokensB = new Set(b.split(' ').filter(Boolean));
  if (!tokensA.size || !tokensB.size) return 0;
  let common = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) common += 1;
  }
  return (2 * common) / (tokensA.size + tokensB.size);
}

/**
 * Kiểm tra xem địa điểm/quán ăn/nơi lưu trú đề xuất có trùng với bản ghi hiện có (APPROVED/PENDING) không.
 */
export function findDuplicatePlace(
  candidate: DuplicateCandidate,
  existingPlaces: ExistingPlaceRecord[] = [],
): ExistingPlaceRecord | null {
  const candidateName = normalizePlaceText(candidate.name);
  if (!candidateName) return null;
  const candidateDistrict = normalizePlaceText(candidate.district);
  const hasCandidateCoords =
    typeof candidate.latitude === 'number' &&
    typeof candidate.longitude === 'number' &&
    Number.isFinite(candidate.latitude) &&
    Number.isFinite(candidate.longitude);

  for (const item of existingPlaces) {
    if (item.status === 'REJECTED') continue;

    const itemName = normalizePlaceText(item.name);
    if (!itemName) continue;
    const itemDistrict = normalizePlaceText(item.district);

    const sameDistrict =
      !candidateDistrict || !itemDistrict || candidateDistrict === itemDistrict;

    if (itemName === candidateName && sameDistrict) {
      return item;
    }

    if (
      hasCandidateCoords &&
      typeof item.latitude === 'number' &&
      typeof item.longitude === 'number' &&
      Number.isFinite(item.latitude) &&
      Number.isFinite(item.longitude)
    ) {
      const dist = distanceMeters(
        candidate.latitude!,
        candidate.longitude!,
        item.latitude,
        item.longitude,
      );
      if (
        dist <= 100 &&
        (itemName.includes(candidateName) ||
          candidateName.includes(itemName) ||
          tokenOverlapRatio(candidateName, itemName) >= 0.6)
      ) {
        return item;
      }
    }
  }

  return null;
}

export function assertNoDuplicatePlace(
  candidate: DuplicateCandidate,
  existingPlaces: ExistingPlaceRecord[] | undefined,
  entityLabel: string,
): void {
  const duplicate = findDuplicatePlace(candidate, existingPlaces ?? []);
  if (!duplicate) return;
  const statusNote =
    duplicate.status === 'PENDING' ? 'đang chờ duyệt' : 'đã tồn tại';
  throw new ConflictException(
    `${entityLabel} "${duplicate.name}" ${statusNote} trong hệ thống, vui lòng kiểm tra lại.`,
  );
}
