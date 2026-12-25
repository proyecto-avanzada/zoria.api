import 'dotenv/config';
import { join } from 'node:path';
import { DataSource, DataSourceOptions, DefaultNamingStrategy } from 'typeorm';
import { snakeCase } from 'typeorm/util/StringUtils';
import { databaseSsl } from '@/database/database-ssl';
import { Tenant } from '@/database/entities/tenant.entity';
import { User } from '@/database/entities/user.entity';
import { ContactRequest } from '@/database/entities/contact-request.entity';
import { InteractionCatalog } from '@/database/entities/interaction-catalog.entity';
import { TenantInteraction } from '@/database/entities/tenant-interaction.entity';
import { EmailVerification } from '@/database/entities/email-verification.entity';
import { AllowedDomain } from '@/database/entities/allowed-domain.entity';
import { OnboardingSession } from '@/database/entities/onboarding-session.entity';
import { KnowledgeSource } from '@/database/entities/knowledge-source.entity';
import { DocumentChunk } from '@/database/entities/document-chunk.entity';
import { ChatSession } from '@/database/entities/chat-session.entity';
import { ChatTurn } from '@/database/entities/chat-turn.entity';
import { IdempotencyKey } from '@/database/entities/idempotency-key.entity';
import { AuditLog } from '@/database/entities/audit-log.entity';

class DatabaseNamingStrategy extends DefaultNamingStrategy {
  override columnName(property: string, customName: string, prefixes: string[]) {
    return [...prefixes.map(snakeCase), customName || snakeCase(property)].join('_');
  }

  override joinColumnName(relation: string, referencedColumn: string) {
    return snakeCase(`${relation}_${referencedColumn}`);
  }
}

export const databaseOptions = {
  type: 'postgres',
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT ?? '5432', 10),
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  ssl: databaseSsl(process.env),
  entities: [
    Tenant,
    User,
    ContactRequest,
    InteractionCatalog,
    TenantInteraction,
    EmailVerification,
    AllowedDomain,
    OnboardingSession,
    KnowledgeSource,
    DocumentChunk,
    ChatSession,
    ChatTurn,
    IdempotencyKey,
    AuditLog,
  ],
  namingStrategy: new DatabaseNamingStrategy(),
  synchronize: false,
  installExtensions: false,
  logging: process.env.DB_LOGGING === 'true',
  migrations: [join(__dirname, 'migrations', '*{.js,.ts}')],
  subscribers: [],
} satisfies DataSourceOptions;

export const AppDataSource = new DataSource(databaseOptions);
