import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateRFPDto } from '../../../src/modules/sales/dto/update-rfp.dto';

const errors = async (body: object) =>
  (await validate(plainToInstance(UpdateRFPDto, body))).map((e) => e.property);

describe('editing an RFP', () => {
  it('accepts what the edit page sends, without a user name', async () => {
    expect(await errors({ title: 'Cold room', contactEmail: '', estimatedBudget: 900000 })).toEqual(
      [],
    );
  });

  it('still checks an address that was typed', async () => {
    expect(await errors({ contactEmail: 'nobody' })).toEqual(['contactEmail']);
  });
});
