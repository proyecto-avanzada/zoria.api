[Documentación](README.md) / 04

# Contratos HTTP de ZORIA

El [contrato v1.2 revisado](../.agents/skills/zoria-project-context/references/api-contracts.md) detalla los cuerpos, cabeceras y códigos acordados. Esta guía diferencia las rutas de la rama de las previstas para el MVP. En desarrollo, [Swagger](http://localhost:3000/docs) describe los controladores cargados.

## Rutas disponibles

| Método y ruta | Respuesta actual |
| --- | --- |
| `GET /api` | 200 con `{"message":"Zoria API — Nest.js + TypeORM + Supabase"}` |
| `GET /api/health` | 200 con el estado de la base y del servicio de IA |
| `GET /docs` | Interfaz Swagger |
| `GET /docs-json` | Documento OpenAPI |

El prefijo es `/api`. La ruta `/api/v1/health` devuelve 404. Las dos rutas de la API actual se consultan sin cuerpo ni credenciales de usuario.

### Comprobar el estado

```bash
curl -i http://localhost:3000/api/health
```

Ejemplo de respuesta con PostgreSQL disponible y la IA sin configurar:

```json
{
  "status": "degraded",
  "database": "up",
  "aiService": "down",
  "timestamp": "2026-12-21T22:05:13.837Z"
}
```

| PostgreSQL | IA | `status` | Interpretación |
| --- | --- | --- | --- |
| up | up | ok | Ambas comprobaciones respondieron a tiempo |
| up | down | degraded | Revisar configuración, autenticación y disponibilidad de IA |
| down | up | degraded | Falló la consulta después del arranque |
| down | down | degraded | Fallaron ambas comprobaciones |

El monitor debe leer `status` además del código HTTP. Si el proceso no terminó de arrancar o dejó de escuchar, el monitor no recibirá este JSON.

**Pendiente de alinear con el contrato v1.2 revisado.** La implementación usa `down` para fallos individuales y mantiene HTTP 200. El ejemplo de referencia solo muestra `up`. La sonda global llama a `GET /health` de IA con `X-Internal-Key` sin empresa asociada. Confirmar esta excepción a `tenant_id` con el equipo de IA antes de la integración real.

## Propuesta de contrato para la nueva alta

El equipo acordó el flujo de negocio. Las rutas, nombres de campos, estados y respuestas siguientes quedan propuestos para coordinación entre web y API. **HU-01 implementa el modelo de datos. Los endpoints y la interfaz de bandeja quedan pendientes.** Los cuerpos de ejemplo, validaciones y reglas de reintento están en la [referencia del contrato](../.agents/skills/zoria-project-context/references/api-contracts.md).

| Actor | Método y ruta propuestos | Resultado |
| --- | --- | --- |
| Interesado | `POST /api/public/contact-requests` | `201` con acuse sin información de otras solicitudes. `400` entrada inválida, `429` exceso de solicitudes |
| Equipo ZORIA | `GET /api/super-admin/contact-requests` | `200` con bandeja paginada y filtro por estado |
| Equipo ZORIA | `PATCH /api/super-admin/contact-requests/:id/status` | `200` al registrar contacto, reunión o decisión. `409` ante un salto no válido |
| Equipo ZORIA | `POST /api/super-admin/contact-requests/:id/convert` | `201` al crear empresa y administrador. `409` por falta de aceptación o conflicto de unicidad |

El formulario acepta `companyName`, `fullName`, `email`, `phone` opcional y `captchaToken`. El servidor descarta el CAPTCHA después de validarlo. Ningún solicitante puede asignar estado, empresa, rol o contraseña desde el formulario. Las operaciones de bandeja requieren JWT de `super_admin`. Sin autenticación se devuelve `401`, con otro rol `403` y si falta la solicitud `404`.

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> contacted
    contacted --> meeting_held
    meeting_held --> accepted
    accepted --> converted: Alta manual
    pending --> declined
    contacted --> declined
    meeting_held --> declined
    accepted --> declined
    declined --> [*]
    converted --> [*]
```

Al convertir, bloquear la solicitud, validar datos empresariales e insertar empresa sin publicar y administrador invitado. Actualizar la solicitud y auditar en la misma transacción. Enviar la invitación tras confirmar los cambios. La activación por el cliente y el reenvío de invitaciones requieren un contrato de autenticación posterior.

## Otras operaciones previstas

| Área | Operaciones previstas | Condiciones |
| --- | --- | --- |
| Catálogo y publicación | `GET /api/public/interactions`, `GET /api/public/tenants/:slug` | Configuración pública solo de empresas publicadas y sin suspensión |
| Widget | `GET /api/public/widget/:widgetKey/config` | Empresa publicada y no suspendida, `Origin` real y dominio activo. Origen inválido 403 |
| Chat | `POST /api/public/chat/query` | Mensaje vacío o mayor de 1000 caracteres 400, widget inválido 403, concurrencia o frecuencia 429 |
| Acceso | `POST /api/auth/login`, `GET /api/auth/me`, `PATCH /api/auth/password` | Usuario activo y verificado. Sin alta pública |
| Vista previa | `POST /api/admin/preview/chat` | Administrador de la propia empresa |
| Configuración | `GET` y `PUT /api/admin/interactions`, grupo `/api/admin/tenant/*` | Marca, voz, contactos, publicación y BYOK cifrada |
| Contenido | Grupos `domains`, `onboarding`, `avatar` y `knowledge` bajo `/api/admin/` | Autorización, límites técnicos y validación de conocimiento |
| Operación | Métricas y auditoría de empresa, soporte de plataforma en `/api/super-admin/*` | Separación de roles, filtros y auditoría |

### Cabeceras y errores previstos

- `Authorization: Bearer <jwt_token>` en administración y superadministración.
- `X-Widget-Session` para chat del widget. El token se obtiene tras verificar el origen.
- `Idempotency-Key: <uuid>` para solicitud, conversión, altas de conocimiento, generación de avatar y finalización del onboarding.
- `X-Internal-Key` entre servicios. La IA recibe las operaciones de negocio en `/internal/onboarding/next`, `/internal/avatar/suggest`, `/internal/avatar/generate`, `/internal/knowledge/validate-and-index` y `/internal/rag/query`, todas mediante POST.

El formato de error objetivo contiene `statusCode`, `error`, `message` y `code`. Ejemplo del contrato para un dominio de widget sin autorización:

```json
{
  "statusCode": 403,
  "error": "Forbidden",
  "message": "El origen del widget no está autorizado.",
  "code": "WIDGET_ORIGIN_NOT_ALLOWED"
}
```

Si falta un método, un campo o una respuesta de error, acordarlo en el issue e incorporarlo al contrato antes de implementar.

## Contratos internos de PostgreSQL en HU-01

Estas funciones se invocan por SQL desde una conexión autorizada. El esquema `zoria_private` se mantiene fuera de la API pública de Supabase y de Swagger. La [migración 0005](../supabase/migrations/0005_knowledge_retention.sql) define ambas funciones.

- `zoria_private.match_document_chunks(p_tenant_id uuid, p_embedding vector, p_limit integer DEFAULT 5)` devuelve `chunk_id`, `source_id`, `content` y `similarity` en orden de proximidad coseno. Solo admite el rol empresarial con el [contexto de la transacción](05-BASE-DE-DATOS.md) correspondiente. Requiere una fuente aprobada y excluye vectores ausentes o de norma cero. Sin coincidencias devuelve cero filas. Un contexto ausente o ajeno produce SQLSTATE `42501`. Una consulta con vector nulo, de norma cero o de dimensión distinta de 768, o con límite nulo o fuera de 1 a 100, produce `22023`.
- `zoria_private.purge_expired_chats()` se reserva para mantenimiento. Devuelve una fila con `deleted_turns` y `deleted_sessions`. El plazo de 30 días es fijo. La llamada elimina datos y requiere autorización en el destino.
