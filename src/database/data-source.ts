import { DataSource } from 'typeorm';
import { Tenant } from './entities/tenant.entity';
import { User } from './entities/user.entity';
import { Plan } from './entities/plan.entity';
import { InteractionCatalog } from './entities/interaction-catalog.entity';
import { TenantInteraction } from './entities/tenant-interaction.entity';
import { EmailVerification } from './entities/email-verification.entity';
import { PaymentTransaction } from './entities/payment-transaction.entity';
import { AllowedDomain } from './entities/allowed-domain.entity';
import { OnboardingSession } from './entities/onboarding-session.entity';
import { KnowledgeSource } from './entities/knowledge-source.entity';
import { DocumentChunk } from './entities/document-chunk.entity';
import { ChatSession } from './entities/chat-session.entity';
import { ChatTurn } from './entities/chat-turn.entity';
import { IdempotencyKey } from './entities/idempotency-key.entity';
import { AuditLog } from './entities/audit-log.entity';

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT ?? '5432', 10),
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  ssl: process.env.DB_SSL === 'true',
  entities: [
    Tenant,
    User,
    Plan,
    InteractionCatalog,
    TenantInteraction,
    EmailVerification,
    PaymentTransaction,
    AllowedDomain,
    OnboardingSession,
    KnowledgeSource,
    DocumentChunk,
    ChatSession,
    ChatTurn,
    IdempotencyKey,
    AuditLog,
  ],
  synchronize: false,
  logging: process.env.DB_LOGGING === 'true',
  migrations: ['src/database/migrations/*.ts'],
  subscribers: [],
});
