import { MigrationInterface, QueryRunner } from 'typeorm';

/** The program form builds a curriculum; hr_training_programs had nowhere to keep it. */
export class TrainingProgramModules1798200000000 implements MigrationInterface {
  name = 'TrainingProgramModules1798200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "hr_training_programs" ADD COLUMN IF NOT EXISTS "modules" jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "hr_training_programs" DROP COLUMN IF EXISTS "modules"`);
  }
}
