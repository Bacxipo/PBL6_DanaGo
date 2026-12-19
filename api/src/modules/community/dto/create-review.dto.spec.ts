import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateReviewDto } from './create-review.dto';

describe('CreateReviewDto validation', () => {
  it('hợp lệ khi rating trong khoảng 1-5 và ép kiểu số', async () => {
    const dto = plainToInstance(CreateReviewDto, {
      destinationId: '10',
      rating: '5',
      comment: 'Rat dep',
    });
    expect(await validate(dto)).toHaveLength(0);
  });

  it('từ chối rating ngoài khoảng 1-5 hoặc destinationId không phải số nguyên', async () => {
    const dto = plainToInstance(CreateReviewDto, {
      destinationId: 'abc',
      rating: 6,
    });
    const errors = await validate(dto);
    const fields = errors.map((e) => e.property);
    expect(fields).toEqual(expect.arrayContaining(['destinationId', 'rating']));
  });
});
