import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { MigrationInterface, QueryRunner } from 'typeorm';

export class TenantSecurity1700000003000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    const file = resolve(__dirname, '../../../supabase/migrations/0004_tenant_security.sql');
    await queryRunner.query(await readFile(file, 'utf8'));
  }

  async down(): Promise<void> {
    throw new Error('Para conservar el aislamiento y la integridad, usa una migración correctiva o restaura el respaldo previo.');
  }
}
