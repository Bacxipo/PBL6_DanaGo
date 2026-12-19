import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RegisterDto } from './register.dto';

describe('RegisterDto validation', () => {
  it('hợp lệ với đầy đủ trường đúng định dạng', async () => {
    const dto = plainToInstance(RegisterDto, {
      username: 'danago1',
      fullName: 'Nguyen Van A',
      email: 'a@example.com',
      password: 'secret123',
    });
    expect(await validate(dto)).toHaveLength(0);
  });

  it('báo lỗi khi email sai, password ngắn hoặc thiếu username', async () => {
    const dto = plainToInstance(RegisterDto, {
      username: '',
      fullName: 'Nguyen Van A',
      email: 'not-an-email',
      password: '123',
    });
    const errors = await validate(dto);
    const fields = errors.map((e) => e.property);
    expect(fields).toEqual(expect.arrayContaining(['username', 'email', 'password']));
  });
});
