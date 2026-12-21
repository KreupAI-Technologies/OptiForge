import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { validateEntityBody } from '../../../../src/common/validation/entity-body.pipe';
import { PettyCash } from '../../../../src/modules/accounts/entities/petty-cash.entity';

@Entity('probe_decision')
class Decided {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() title: string;
  @Column({ nullable: true }) status: string;
  @Column({ nullable: true }) approvedBy: string;
  @Column({ type: 'timestamp', nullable: true }) approvedAt: Date;
  @Column({ type: 'timestamp', nullable: true }) postedAt: Date;
}

describe('EntityBodyPipe decision fields', () => {
  it('drops who/when-approved fields from create and edit bodies', () => {
    const out = validateEntityBody(Decided, {
      title: 'x',
      approvedBy: 'mallory',
      approvedAt: '2026-12-20T00:00:00Z',
      postedAt: '2026-12-20T00:00:00Z',
    });
    expect(out).toEqual({ title: 'x' });
  });

  it('keeps them when a route allows them explicitly', () => {
    const out = validateEntityBody(
      Decided,
      { title: 'x', approvedBy: 'u1' },
      { allow: ['approvedBy'] },
    );
    expect(out).toEqual({ title: 'x', approvedBy: 'u1' });
  });

  it('petty cash edits cannot approve through status', () => {
    const out = validateEntityBody(
      PettyCash,
      { status: 'approved', approvedBy: 'me' },
      { deny: ['status'] },
    );
    expect(out).toEqual({});
  });
});

describe('PrismaBodyPipe decision fields', () => {
  it('drops approvedBy/approvedAt from Prisma bodies too', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { validatePrismaBody } = require('../../../../src/common/validation/prisma-body.pipe');
    const out = validatePrismaBody('CarrierRate', {
      approvedBy: 'mallory',
      approvedAt: '2026-12-20T00:00:00Z',
    });
    expect(out).not.toHaveProperty('approvedBy');
    expect(out).not.toHaveProperty('approvedAt');
  });
});
