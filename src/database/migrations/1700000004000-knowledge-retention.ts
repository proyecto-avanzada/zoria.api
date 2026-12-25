import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { MigrationInterface, QueryRunner } from 'typeorm';

export class KnowledgeRetention1700000004000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    const file = resolve(__dirname, '../../../supabase/migrations/0005_knowledge_retention.sql');
    await queryRunner.query(await readFile(file, 'utf8'));
  }

  async down(): Promise<void> {
    throw new Error('Para conservar el aislamiento y la integridad, usa una migración correctiva o restaura el respaldo previo.');
  }
}
