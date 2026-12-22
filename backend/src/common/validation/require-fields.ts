import { BadRequestException } from '@nestjs/common';

/**
 * Refuses a create body that leaves out a field the record can't exist without.
 * Call it before a `findOne({ where: { code: dto.code } })` duplicate check:
 * TypeORM ignores an undefined condition, so the lookup would match any row and
 * the user would read "Shift undefined already exists".
 */
export function requireFields<T extends object>(dto: T, ...fields: (keyof T & string)[]): void {
  const absent = fields.filter((f) => dto?.[f] === undefined || dto[f] === null || dto[f] === '');
  if (!absent.length) return;
  const names = absent.map((f) => f.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase());
  throw new BadRequestException(
    absent.length === 1
      ? `A required field is missing: ${names[0]}`
      : `Required fields are missing: ${names.join(', ')}`,
  );
}
