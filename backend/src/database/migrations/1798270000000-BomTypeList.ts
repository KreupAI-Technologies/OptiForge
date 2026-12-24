import { MigrationInterface, QueryRunner } from 'typeorm';

const values = (rows: [string, string][]) =>
  JSON.stringify(rows.map(([value, label]) => ({ value, label, isActive: true })));

const BOM_TYPES = values([
  ['Manufacture', 'Manufacturing BOM'],
  ['Assembly', 'Assembly BOM'],
  ['Kit', 'Kit BOM'],
  ['Disassembly', 'Disassembly BOM'],
  ['Planning', 'Planning BOM (MRP)'],
]);
const OLD = values([
  ['manufacturing', 'Manufacturing BOM'],
  ['engineering', 'Engineering BOM'],
  ['planning', 'Planning BOM (MRP)'],
  ['costing', 'Costing BOM'],
]);

/** The BOM type dropdown offered codes that no BOM can have. */
export class BomTypeList1798270000000 implements MigrationInterface {
  name = 'BomTypeList1798270000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.replace(queryRunner, BOM_TYPES);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await this.replace(queryRunner, OLD);
  }

  private replace(queryRunner: QueryRunner, to: string): Promise<unknown> {
    return queryRunner.query(
      `UPDATE "option_lists" SET "values" = $1::jsonb, "defaultValue" = NULL WHERE "key" = 'bom_type'`,
      [to],
    );
  }
}
