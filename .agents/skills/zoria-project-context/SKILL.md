---
name: zoria-project-context
description: >-
  Contexto oficial, contratos API, reglas DB-First con TypeORM y flujo de trabajo de ZORIA para zoria.api.
  Activar siempre al diseñar, crear, modificar o revisar módulos, entidades, migraciones o endpoints en zoria.api.
---

# ZORIA Backend Context (`zoria.api`)

## Cuándo usar esta skill
Actívala antes de escribir cualquier archivo en `zoria.api` (entidades, migraciones, guards, DTOs, controladores, servicios o tests).

## Documentos de referencia locales
- Reglas de negocio, roles y requisitos: [zoria-specs.md](./references/zoria-specs.md)
- Contratos REST `/api/*` e internos `/internal/*`: [api-contracts.md](./references/api-contracts.md)

## Procedimiento obligatorio de desarrollo
1. **Verificar frontera y propiedad de la HU:** Confirma que solo modificas los archivos/módulos asignados a tu Historia de Usuario (`README.md`).
2. **DB-First y TypeORM (`synchronize: false`):**
   - Toda tabla, índice HNSW, columna generada o RPC vive en Supabase PostgreSQL vía migración en `src/database/migrations/`.
   - Nunca habilites `synchronize: true`.
   - Usa `DataSource.transaction` para operaciones compuestas (conversión de una solicitud aceptada en empresa y administrador).
   - Usa `@supabase/supabase-js` únicamente en `StorageModule` (`avatars` y `knowledge-pdfs`).
3. **Contratos e Idempotencia:**
   - Respeta exactamente las rutas, DTOs, códigos de error (`400`, `403`, `409`, `422`, `429`) y formato JSON definido en `references/api-contracts.md`.
   - Protege mutaciones críticas con `Idempotency-Key`. La bandeja y el alta manual son exclusivas de `super_admin`. El formulario solo crea solicitudes.
4. **Multi-Tenancy y Seguridad:**
   - En `/api/admin/*`, obtén `tenantId` exclusivamente del JWT (`req.user.tenantId`), nunca del body/query.
   - Cifra y descifra claves `BYOK` con AES-256-GCM; nunca las devuelvas ni loguees.
   - Valida `Origin` real en `/api/public/widget/:widgetKey/config` emitiendo `widgetSessionToken` solo para empresas publicadas, no suspendidas y con dominio autorizado.
5. **Verificación antes de abrir PR:**
   - Ejecuta build/lint/tests (`npm run build`, `npm test`) y verifica que `git status` no incluya `.env`, `console.log` de depuración ni cambios fuera de tu módulo.
