import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { ChatSession } from './chat-session.entity';

@Entity('chat_turns')
@Index(['clientMessageId'], { unique: true })
export class ChatTurn {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => ChatSession, { nullable: false })
  session: ChatSession;

  @Column({ type: 'varchar', length: 100 })
  clientMessageId: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'text', nullable: true })
  answer?: string;

  @Column({ type: 'boolean', default: false })
  abstained: boolean;

  @Column({ type: 'varchar', length: 100, nullable: true })
  interactionCode?: string;

  @Column({ type: 'int', nullable: true })
  latencyMs?: number;

  @CreateDateColumn()
  createdAt: Date;
}
