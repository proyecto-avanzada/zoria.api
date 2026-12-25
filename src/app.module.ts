import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiClientModule } from '@/ai-client/ai-client.module';
import { AppController } from '@/app.controller';
import { AppDataSource } from '@/database/data-source';
import { TenantContextService } from '@/database/tenant-context.service';
import { HealthController } from '@/health/health.controller';

@Module({
  imports: [TypeOrmModule.forRoot(AppDataSource.options), AiClientModule],
  controllers: [AppController, HealthController],
  providers: [TenantContextService],
  exports: [TenantContextService],
})
export class AppModule {}
