import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { MigrationInterface, QueryRunner } from 'typeorm';

export class Integrity1700000002000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    const file = resolve(__dirname, '../../../supabase/migrations/0003_integrity.sql');
    await queryRunner.query(await readFile(file, 'utf8'));
  }

  async down(): Promise<void> {
    // Los dos historiales previos diferían en triggers, datos del catálogo y selecciones existentes.
    throw new Error('No hay reversión automática segura del catálogo y sus vínculos. Usar una migración correctiva o restaurar el respaldo previo.');
  }
}
