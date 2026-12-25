import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { AiClientService } from '@/ai-client/ai-client.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly db: DataSource,
    private readonly ai: AiClientService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Estado del servicio y sus dependencias' })
  @ApiResponse({
    status: 200,
    description: 'Estado ok o degraded según la disponibilidad de PostgreSQL y zoria.ai',
    schema: {
      type: 'object',
      required: ['status', 'database', 'aiService', 'timestamp'],
      properties: {
        status: { type: 'string', enum: ['ok', 'degraded'] },
        database: { type: 'string', enum: ['up', 'down'] },
        aiService: { type: 'string', enum: ['up', 'down'] },
        timestamp: { type: 'string', format: 'date-time' },
      },
    },
  })
  async check() {
    const [database, aiService] = await Promise.all([
      this.checkDatabase(),
      this.ai.isHealthy(),
    ]);
    return {
      status: database && aiService ? 'ok' : 'degraded',
      database: database ? 'up' : 'down',
      aiService: aiService ? 'up' : 'down',
      timestamp: new Date().toISOString(),
    };
  }

  private async checkDatabase(): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        this.db.query('SELECT 1').then(() => true),
        new Promise<boolean>((resolve) => {
          timer = setTimeout(() => resolve(false), 3000);
        }),
      ]);
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
}
