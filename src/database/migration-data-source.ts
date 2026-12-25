import { DataSource } from 'typeorm';
import { databaseOptions } from '@/database/data-source';

const username = process.env.DB_MIGRATION_USERNAME?.trim();
const password = process.env.DB_MIGRATION_PASSWORD;

if (Boolean(username) !== Boolean(password)) {
  throw new Error('Configura DB_MIGRATION_USERNAME y DB_MIGRATION_PASSWORD juntos.');
}

// Solo la CLI puede sustituir las credenciales de ejecución de Nest.
export const MigrationDataSource = new DataSource({
  ...databaseOptions,
  ...(username ? { username, password } : {}),
});
