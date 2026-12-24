import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CompanySeeder } from '../../../common/seeding';
import { OptionList } from './option-list.entity';
import { STANDARD_LISTS } from './standard-lists';

/**
 * Gives a company the standard lists it does not have yet. A list it has is
 * the company's own: only codes the program added since are put at its end.
 */
@CompanySeeder('reference', 10)
@Injectable()
export class OptionListSeederService {
  constructor(@InjectRepository(OptionList) private readonly lists: Repository<OptionList>) {}

  async seedCompany(): Promise<void> {
    const existing = new Map((await this.lists.find()).map((list) => [list.key, list]));
    const changed: OptionList[] = [];
    for (const standard of STANDARD_LISTS) {
      const list = existing.get(standard.key);
      if (!list) {
        changed.push(
          this.lists.create({
            ...standard,
            locked: standard.locked ?? false,
            source: standard.source ?? null,
            defaultValue: standard.defaultValue ?? null,
            values: standard.values.map(([value, label]) => ({ value, label, isActive: true })),
          }),
        );
        continue;
      }
      if (!list.locked) continue;
      const missing = standard.values.filter(([v]) => !list.values.some((x) => x.value === v));
      if (missing.length) {
        list.values = [
          ...list.values,
          ...missing.map(([value, label]) => ({ value, label, isActive: true })),
        ];
        changed.push(list);
      }
    }
    if (changed.length) await this.lists.save(changed, { chunk: 100 });
  }
}
