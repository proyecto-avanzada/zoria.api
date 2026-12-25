import { Injectable } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { DataSource, EntityManager } from 'typeorm';

@Injectable()
export class TenantContextService {
  constructor(private readonly dataSource: DataSource) {}

  // El llamador obtiene tenantId del JWT validado y usa exclusivamente este manager.
  async run<T>(tenantId: string, work: (manager: EntityManager) => Promise<T>): Promise<T> {
    if (!isUUID(tenantId)) {
      throw new TypeError('El contexto de empresa requiere un UUID válido.');
    }

    return this.dataSource.transaction(async manager => {
      // Ambos ajustes terminan con la transacción, antes de devolver la conexión al pool.
      await manager.query('SET LOCAL ROLE zoria_api');
      await manager.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
      return work(manager);
    });
  }
}
