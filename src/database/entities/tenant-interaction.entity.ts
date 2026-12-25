import {
  Entity,
  PrimaryGeneratedColumn,
  ManyToOne,
  Index,
  CreateDateColumn,
} from 'typeorm';
import { Tenant } from '@/database/entities/tenant.entity';
import { InteractionCatalog } from '@/database/entities/interaction-catalog.entity';

@Entity('tenant_interactions')
@Index(['tenant', 'interactionCatalog'], { unique: true })
export class TenantInteraction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Tenant, { nullable: false })
  tenant: Tenant;

  @ManyToOne(() => InteractionCatalog, { nullable: false })
  interactionCatalog: InteractionCatalog;

  @CreateDateColumn()
  createdAt: Date;
}
