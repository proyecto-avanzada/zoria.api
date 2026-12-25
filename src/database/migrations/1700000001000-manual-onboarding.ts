import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { MigrationInterface, QueryRunner } from 'typeorm';

export class ManualOnboarding1700000001000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // Un solo DDL para la CLI de TypeORM y el historial de Supabase.
    const file = resolve(__dirname, '../../../supabase/migrations/0002_manual_onboarding.sql');
    await queryRunner.query(await readFile(file, 'utf8'));
  }

  async down(): Promise<void> {
    // Una empresa nueva no tiene plan previo ni equivalencia de facturación.
    throw new Error('Alta manual irreversible automáticamente. Restaurar el respaldo previo o usar una migración correctiva.');
  }
}
