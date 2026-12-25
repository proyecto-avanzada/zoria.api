[Documentación](README.md) / 03

# Arquitectura y lógica de la API

La [HU-01](historias-de-usuario/HU-01.md) establece la base de NestJS y la persistencia DB-First. Versiones de referencia en [package-lock.json](../package-lock.json) para esta rama: NestJS 10.4.22, TypeScript 5.9.3, `@nestjs/typeorm` 10.0.2, TypeORM 0.3.31, `pg` 8.23.1 y `@nestjs/swagger` 7.4.2.

## Arranque y peticiones

1. [main.ts](../src/main.ts#L6) crea la aplicación. [AppModule](../src/app.module.ts#L9) registra TypeORM con las opciones del [DataSource](../src/database/data-source.ts), el cliente de IA y los dos controladores. La conexión inicial a PostgreSQL debe funcionar para terminar el arranque.
2. [configureApp](../src/configure-app.ts#L5) fija el prefijo `/api`, habilita CORS y registra un `ValidationPipe` global. Los DTO con validadores admiten conversión implícita y rechazan propiedades adicionales. El control de orígenes del widget sigue pendiente.
3. El proceso escucha en `PORT` o 3000. Swagger se monta en [`/docs`](../src/configure-app.ts#L27). [AppController](../src/app.controller.ts) identifica la API y [HealthController](../src/health/health.controller.ts#L30) comprueba las dependencias.

```mermaid
sequenceDiagram
    participant M as Monitor
    participant N as NestJS
    participant P as PostgreSQL
    participant C as AiClientService
    participant I as zoria.ai
    M->>N: GET /api/health
    par Base de datos
        N->>P: SELECT 1
        P-->>N: Resultado o error
    and Servicio IA
        N->>C: isHealthy()
        C->>I: GET /health con X-Internal-Key
        I-->>C: Estado HTTP
        C-->>N: Disponible o caído
    end
    N-->>M: HTTP 200 con ok o degraded
```

[La sonda de IA](../src/ai-client/ai-client.service.ts#L5) omite la llamada si falta la URL o la clave, rechaza redirecciones y acepta cualquier respuesta 2xx. El límite es de tres segundos por dependencia. En [PostgreSQL](../src/health/health.controller.ts#L47), agotar el plazo termina la espera del controlador, pero la consulta puede seguir en ejecución.

## Transacciones de empresa

[AppModule](../src/app.module.ts) registra [TenantContextService](../src/database/tenant-context.service.ts). Los futuros servicios de administración obtendrán el identificador de empresa del JWT validado. Al llamar a `run`, usarán el administrador de entidades entregado por la transacción para todas sus consultas. La [política de acceso](05-BASE-DE-DATOS.md#qué-permiten-las-políticas) complementa el filtro explícito por empresa. El alta manual y el formulario requieren conexiones con permisos distintos.

## Fronteras de la Fase 1

| Componente | Responsabilidad |
| --- | --- |
| `zoria.web` | Interfaz administrativa, página pública y widget. Consume la API central. |
| `zoria.api` | Validación, autorización, aislamiento, bandeja y alta manual, persistencia y coordinación de IA. Hoy solo se exponen las [rutas de infraestructura](04-CONTRATOS-API.md). |
| PostgreSQL de Supabase | Consultas relacionales y vectoriales a través de TypeORM. Estructura bajo [migraciones](05-BASE-DE-DATOS.md). |
| Supabase Storage | Destino previsto para `avatars` y `knowledge-pdfs`. El SDK de Supabase se reserva a archivos. |
| `zoria.ai` | Validación de contenido, embeddings, RAG y generación. La integración actual se limita a salud. |

## Reglas para extender el backend

- Las rutas administrativas de empresa toman `tenantId` de `req.user.tenantId`. Toda lectura o modificación por identificador debe comprobar también la empresa, incluso cuando la pertenencia se resuelve mediante otra tabla.
- Las operaciones compuestas usan transacciones. Las mutaciones críticas requieren `Idempotency-Key`. La conversión vincula una única solicitud aceptada con la empresa y su administrador. La bandeja es de plataforma y solo el equipo con rol `super_admin` puede gestionarla.
- La clave Gemini propia se cifra con AES-256-GCM mediante `ENCRYPTION_KEY`. Nunca debe llegar a una respuesta GET, un log o evidencia de pruebas.
- Las peticiones de negocio a IA pasan por `AiClientModule` con clave interna y un límite de 12 s. Si no hay evidencia o falla el servicio, el chat debe derivar a contactos. La sonda de salud tiene un plazo independiente.

Estas reglas orientan las implementaciones pendientes. Las pruebas actuales se describen en [07 · Pruebas](07-PRUEBAS.md).
