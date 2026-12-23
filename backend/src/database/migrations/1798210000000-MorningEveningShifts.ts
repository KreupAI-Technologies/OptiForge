import { MigrationInterface, QueryRunner } from 'typeorm';

/** The shift form offers morning and evening shifts; the column could not store them. */
export class MorningEveningShifts1798210000000 implements MigrationInterface {
  name = 'MorningEveningShifts1798210000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.setValues(queryRunner, [
      'General',
      'Rotating',
      'Flexible',
      'Night',
      'Morning',
      'Evening',
    ]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "hr_shifts" SET "type" = 'General' WHERE "type" IN ('Morning', 'Evening')`,
    );
    await this.setValues(queryRunner, ['General', 'Rotating', 'Flexible', 'Night']);
  }

  private async setValues(queryRunner: QueryRunner, values: string[]): Promise<void> {
    await queryRunner.query(`ALTER TYPE "hr_shifts_type_enum" RENAME TO "hr_shifts_type_enum_old"`);
    await queryRunner.query(
      `CREATE TYPE "hr_shifts_type_enum" AS ENUM (${values.map((v) => `'${v}'`).join(', ')})`,
    );
    await queryRunner.query(`ALTER TABLE "hr_shifts" ALTER COLUMN "type" DROP DEFAULT`);
    await queryRunner.query(
      `ALTER TABLE "hr_shifts" ALTER COLUMN "type" TYPE "hr_shifts_type_enum" USING "type"::text::"hr_shifts_type_enum"`,
    );
    await queryRunner.query(`ALTER TABLE "hr_shifts" ALTER COLUMN "type" SET DEFAULT 'General'`);
    await queryRunner.query(`DROP TYPE "hr_shifts_type_enum_old"`);
  }
}
