import { IsOptional, IsString } from 'class-validator';
import { BodyValidationPipe } from '../../../../src/common/validation/body-validation.pipe';

class LeadDto {
  @IsString()
  name: string;
}
class ScopedDto extends LeadDto {
  @IsOptional()
  @IsString()
  companyId?: string;
}

describe('BodyValidationPipe', () => {
  const pipe = new BodyValidationPipe({
    whitelist: true,
    transform: true,
    forbidNonWhitelisted: true,
  });
  const body = (metatype: any) => ({ type: 'body' as const, metatype });

  it('drops a companyId the DTO does not declare', async () => {
    const out = await pipe.transform({ name: 'A', companyId: 'x' }, body(LeadDto));
    expect(out).toEqual({ name: 'A' });
  });

  it('keeps it where the DTO declares it', async () => {
    const out = await pipe.transform({ name: 'A', companyId: 'x' }, body(ScopedDto));
    expect(out.companyId).toBe('x');
  });

  it('still refuses any other unknown field', async () => {
    await expect(pipe.transform({ name: 'A', role: 'x' }, body(LeadDto))).rejects.toThrow();
  });
});
