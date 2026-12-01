import { NotFoundException } from '@nestjs/common';

export class DiningNotFoundException extends NotFoundException {
  constructor(id: number) {
    super(`Không tìm thấy địa điểm ẩm thực với ID ${id}.`);
  }
}
