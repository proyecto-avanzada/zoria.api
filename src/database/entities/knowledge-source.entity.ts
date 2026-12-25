import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { Tenant } from '@/database/entities/tenant.entity';

@Entity('knowledge_sources')
@Index(['tenant', 'sourceHash'], { unique: true })
export class KnowledgeSource {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Tenant, { nullable: false })
  tenant: Tenant;

  @Column({ type: 'varchar', length: 100 })
  type: string; // pdf, text, faq, onboarding

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'varchar', length: 64 })
  sourceHash: string; // SHA-256

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: string; // pending, approved, rejected

  @Column({ type: 'text', nullable: true })
  rejectionReason?: string;

  @Column({ type: 'bigint', default: 0 })
  fileSizeBytes: number;

  @Column({ type: 'text', nullable: true })
  storagePath?: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
