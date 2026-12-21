import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Tenant } from './tenant.entity';
import { Plan } from './plan.entity';
import { InteractionCatalog } from './interaction-catalog.entity';

@Entity('tenant_interactions')
@Index(['tenantId', 'interactionCatalogId'], { unique: true })
export class TenantInteraction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Tenant, { nullable: false })
  tenant: Tenant;

  @ManyToOne(() => Plan, { nullable: false })
  plan: Plan;

  @ManyToOne(() => InteractionCatalog, { nullable: false })
  interactionCatalog: InteractionCatalog;

  @CreateDateColumn()
  createdAt: Date;
}
