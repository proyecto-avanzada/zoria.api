import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource, DataSourceOptions } from 'typeorm';
import { AppController } from './app.controller';
import { HealthController } from './health/health.controller';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: async (): Promise<DataSourceOptions> => ({
        type: 'postgres',
        host: process.env.DB_HOST,
        port: parseInt(process.env.DB_PORT ?? '5432', 10),
        username: process.env.DB_USERNAME,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_DATABASE,
        ssl: process.env.DB_SSL === 'true',
        entities: [],
        synchronize: false,
        logging: process.env.DB_LOGGING === 'true',
      }),
      dataSourceFactory: async (options: DataSourceOptions | undefined) => {
        const dataSource = await new DataSource(options ?? {} as DataSourceOptions).initialize();
        return dataSource;
      },
    }),
  ],
  controllers: [AppController, HealthController],
  providers: [],
})
export class AppModule {
  constructor(private dataSource: DataSource) {}
}
