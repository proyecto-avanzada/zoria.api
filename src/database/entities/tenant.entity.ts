import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { User } from './user.entity';

@Entity('tenants')
@Index(['taxId'], { unique: true })
@Index(['slug'], { unique: true })
export class Tenant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 100 })
  slug: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  taxId: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  country?: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  sector?: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  phone?: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  website?: string;

  @Column({ type: 'varchar', length: 50, default: 'trial' })
  subscriptionStatus: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  trialEndsAt?: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  graceDeleteAt?: Date;

  @Column({ type: 'varchar', length: 20, default: 'platform' })
  aiKeyMode: string;

  @Column({ type: 'text', nullable: true })
  encryptedAiApiKey?: string;

  @Column({ type: 'boolean', default: false })
  isPublicActive: boolean;

  @Column({ type: 'boolean', default: false })
  isSuspended: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => User, (user) => user.tenant)
  users: User[];
}
