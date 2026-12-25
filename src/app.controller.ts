import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

@ApiTags('root')
@Controller()
export class AppController {
  @Get()
  root() {
    return { message: 'Zoria API — Nest.js + TypeORM + Supabase' };
  }
}
