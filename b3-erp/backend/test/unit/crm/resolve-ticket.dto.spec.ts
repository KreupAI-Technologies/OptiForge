import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ResolveTicketDto } from '../../../src/modules/crm/dto/resolve-ticket.dto';

describe('ResolveTicketDto', () => {
  const errors = (body: unknown) =>
    validate(plainToInstance(ResolveTicketDto, body as object), {
      whitelist: true,
      forbidNonWhitelisted: true,
    });

  it('accepts a resolution', async () => {
    expect(await errors({ resolution: 'Replaced the igniter' })).toHaveLength(0);
  });

  it('rejects a missing, empty or non-text resolution and extra fields', async () => {
    expect((await errors({})).length).toBeGreaterThan(0);
    expect((await errors({ resolution: '' })).length).toBeGreaterThan(0);
    expect((await errors({ resolution: 42 })).length).toBeGreaterThan(0);
    expect((await errors({ resolution: 'ok', status: 'closed' })).length).toBeGreaterThan(0);
  });
});
