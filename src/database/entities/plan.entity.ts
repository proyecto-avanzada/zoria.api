import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { TenantInteraction } from './tenant-interaction.entity';

@Entity('plans')
export class Plan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  code: string; // trial, starter, growth, enterprise

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'int' })
  maxSources: number;

  @Column({ type: 'int' })
  maxPdfMb: number;

  @Column({ type: 'int' })
  maxDomains: number;

  @Column({ type: 'int' })
  maxQueriesPerMonth: number;

  @Column({ type: 'int' })
  maxCustomInteractions: number;

  @Column({ type: 'boolean', default: false })
  voiceEnabled: boolean;

  @Column({ type: 'text', nullable: true })
  allowedVoices?: string;

  @Column({ type: 'int', default: 0 })
  maxAiAvatarRegenerations: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  priceMonthlyCents: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  priceSemiannualCents: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  priceAnnualCents: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => TenantInteraction, (ti) => ti.plan)
  tenantInteractions: TenantInteraction[];
}
