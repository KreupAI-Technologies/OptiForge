import * as fs from 'fs';
import * as path from 'path';
import { getMetadataArgsStorage } from 'typeorm';
import {
  entityColumnRules,
  entityRelationRules,
  validateEntityBody,
} from '../../../../src/common/validation/entity-body.pipe';

function entityFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? entityFiles(p) : d.name.endsWith('.entity.ts') ? [p] : [];
  });
}

describe('EntityBodyPipe over every entity in the codebase', () => {
  beforeAll(() => {
    for (const file of entityFiles(path.join(__dirname, '../../../../src'))) {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      require(file);
    }
  });

  it('derives rules and resolves every relation target', () => {
    const entities = getMetadataArgsStorage()
      .tables.map((t) => t.target)
      .filter((t): t is Function => typeof t === 'function');
    expect(entities.length).toBeGreaterThan(300);
    const unresolved: string[] = [];
    for (const entity of entities) {
      expect(() => validateEntityBody(entity, {})).not.toThrow();
      expect(entityColumnRules(entity).has('id')).toBe(false);
      for (const [prop, rel] of entityRelationRules(entity)) {
        if (!rel.target()) unresolved.push(`${entity.name}.${prop}`);
      }
    }
    expect(unresolved).toEqual([]);
  });
});
