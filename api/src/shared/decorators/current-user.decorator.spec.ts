import { ExecutionContext } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { CurrentUser } from './current-user.decorator';

function getParamDecoratorFactory(decorator: (...args: any[]) => ParameterDecorator) {
  class TestHost {
    test(@decorator() _value: any) {}
  }
  const metadata = Reflect.getMetadata(ROUTE_ARGS_METADATA, TestHost, 'test');
  const key = Object.keys(metadata)[0];
  return metadata[key].factory;
}

describe('CurrentUser decorator', () => {
  const factory = getParamDecoratorFactory(CurrentUser);

  const mockCtx = (user: any): ExecutionContext =>
    ({
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    }) as unknown as ExecutionContext;

  it('trả về toàn bộ req.user khi không truyền data', () => {
    const user = { id: 1, role: 'USER' };
    expect(factory(undefined, mockCtx(user))).toEqual(user);
  });

  it('trả về đúng field của req.user khi truyền data và undefined khi thiếu user', () => {
    expect(factory('id', mockCtx({ id: 42, role: 'ADMIN' }))).toBe(42);
    expect(factory('id', mockCtx(undefined))).toBeUndefined();
  });
});
