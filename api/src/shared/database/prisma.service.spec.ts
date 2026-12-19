import { withConnectionLimit } from './prisma.service';

describe('withConnectionLimit', () => {
  const originalLimit = process.env.PRISMA_CONNECTION_LIMIT;

  afterEach(() => {
    if (originalLimit === undefined) {
      delete process.env.PRISMA_CONNECTION_LIMIT;
    } else {
      process.env.PRISMA_CONNECTION_LIMIT = originalLimit;
    }
  });

  it('trả về nguyên giá trị khi undefined hoặc URL không hợp lệ', () => {
    expect(withConnectionLimit(undefined)).toBeUndefined();
    expect(withConnectionLimit('not-a-url')).toBe('not-a-url');
  });

  it('thêm connection_limit mặc định là 5 nếu chưa có', () => {
    delete process.env.PRISMA_CONNECTION_LIMIT;
    const result = withConnectionLimit('postgresql://test:test@localhost:5433/db');
    expect(result).toContain('connection_limit=5');
  });

  it('ưu tiên PRISMA_CONNECTION_LIMIT từ env và không ghi đè nếu URL đã có', () => {
    process.env.PRISMA_CONNECTION_LIMIT = '12';
    expect(withConnectionLimit('postgresql://test:test@localhost:5433/db')).toContain('connection_limit=12');
    expect(withConnectionLimit('postgresql://test:test@localhost:5433/db?connection_limit=3')).toContain('connection_limit=3');
  });
});
