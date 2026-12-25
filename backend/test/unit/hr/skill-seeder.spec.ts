import { SkillSeederService } from '../../../src/modules/hr/services/skill-seeder.service';

/** The sample skills describe a software vendor's team, not the customer's. */
describe('SkillSeederService', () => {
  const saved = process.env.SEED_DEMO_DATA;
  afterEach(() => {
    if (saved === undefined) delete process.env.SEED_DEMO_DATA;
    else process.env.SEED_DEMO_DATA = saved;
  });

  function build() {
    const repo = () => ({
      findOne: jest.fn().mockResolvedValue(null),
      save: jest.fn(async (row: any) => ({ id: 'id', ...row })),
      create: jest.fn((row: any) => row),
    });
    const [categories, skills, levels, gaps] = [repo(), repo(), repo(), repo()];
    const svc = new SkillSeederService(
      categories as any,
      skills as any,
      levels as any,
      gaps as any,
    );
    return { svc, categories, skills, levels, gaps };
  }

  it('gives a real company only the proficiency scale', async () => {
    process.env.SEED_DEMO_DATA = 'false';
    const { svc, categories, skills, levels, gaps } = build();
    await svc.seedCompany();
    expect(levels.save).toHaveBeenCalled();
    expect(categories.save).not.toHaveBeenCalled();
    expect(skills.save).not.toHaveBeenCalled();
    expect(gaps.save).not.toHaveBeenCalled();
  });

  it('still adds the sample skills on the demo', async () => {
    process.env.SEED_DEMO_DATA = 'true';
    const { svc, categories, levels } = build();
    await svc.seedCompany();
    expect(levels.save).toHaveBeenCalled();
    expect(categories.save).toHaveBeenCalled();
  });
});
