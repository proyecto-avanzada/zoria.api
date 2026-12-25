# Contratos de API (REST-01 + Comunicación Interna IA) — ZORIA

**Revisión local de v1.2** · Alta manual y bandeja de solicitudes. Los contratos nuevos son propuestas para las historias de API.
**Prefijo API Central (`zoria.api`):** `/api`  
**Prefijo Microservicio IA (`zoria.ai`):** `/internal`  

---

## 1. Convenciones globales

### Formato de error estándar (`zoria.api`)
```json
{
  "statusCode": 403,
  "error": "Forbidden",
  "message": "El origen del widget no está autorizado.",
  "code": "WIDGET_ORIGIN_NOT_ALLOWED"
}
```

### Headers estándar
- **Rutas privadas (`/api/admin/*`, `/api/super-admin/*`):** `Authorization: Bearer <jwt_token>`
- **Rutas internas (`zoria.api` → `zoria.ai`):** `X-Internal-Key: <INTERNAL_API_KEY>`
- **Widget `iframe` (`/api/public/chat/query` con `channel: "widget"`):** `X-Widget-Session: <widgetSessionToken>`
- **Idempotencia en operaciones críticas:** `Idempotency-Key: <uuid>` (alta desde solicitud aceptada, envío de solicitud, `POST /api/admin/knowledge/*`, `POST /api/admin/avatar/generate`, `POST /api/admin/onboarding/finalize`).

---

## 2. Salud y API Pública (`zoria.web` ↔ `zoria.api`)

### 2.0 `GET /api/health`
Retorna `{ "status": "ok" | "degraded", "database": "up", "aiService": "up", "timestamp": "..." }`.

### 2.1 Solicitud pública de contacto (propuesta)

`POST /api/public/contact-requests` · Body de ejemplo:

```json
{
  "companyName": "Empresa de ejemplo",
  "fullName": "Ana García",
  "email": "ana@example.org",
  "phone": "+570000000000",
  "captchaToken": "..."
}
```

Teléfono opcional. Validar formato, CAPTCHA y frecuencia. Descartar el CAPTCHA tras validarlo. No aceptar contraseña, rol, estado ni identificador de empresa. Responder `201` con acuse de recibo sin datos privados, `400` por entrada inválida o `429` por exceso de solicitudes. Una solicitud nueva inicia en `pending`. No se crean empresa, usuario ni sesión.

### 2.2 `GET /api/public/interactions`
Lista el catálogo maestro de interacciones alegres disponibles (3 base + 12 elegibles).

### 2.3 `GET /api/public/tenants/:slug`
Obtiene configuración pública para `/z/:slug`.
- Si no está publicada o está suspendida, bloquear con `403` o `404`.
- **Respuesta `200 OK`:** Incluye `branding`, `avatarConfig`, `enabledInteractions`, `voiceConfig` (`enabled`, `voiceProfile`), y `contactChannels`.

### 2.4 `GET /api/public/widget/:widgetKey/config` (Handshake `Origin` para `iframe`)
- Verificar empresa publicada y no suspendida, y `Origin` real en `allowed_domains` activo. Un dominio no autorizado devuelve `403` (`WIDGET_ORIGIN_NOT_ALLOWED`).
- Retorna `{ "widgetSessionToken": "...", "tenant": { ... } }`.

### 2.5 `POST /api/public/chat/query`
Endpoint síncrono del chat público (`channel: "web" | "widget"`).
- **Request:** `{ "channel", "slug", "widgetKey", "sessionId", "clientMessageId", "message", "enableVoiceResponse": false }`
- **Response `200 OK`:**
  ```json
  {
    "answer": "¡Con gusto! Nuestro horario de atención es de lunes a viernes de 8:00 a.m. a 6:00 p.m.",
    "abstained": false,
    "interactionCode": "asentimiento_amable",
    "audioBase64": null,
    "contactChannels": null,
    "latencyMs": 1120
  }
  ```
- **Errores:** `400` (mensaje vacío/`>1000`), `403` (origen/token widget inválido), `429` (rate limit o consulta paralela activa en misma `sessionId`).

---

## 3. Alta privada y autenticación

### 3.1 Bandeja de solicitudes y alta por super_admin (propuesta)

Requiere JWT de plataforma con rol `super_admin`. Sin autenticación, `401`. Otro rol, `403`. Solicitud inexistente, `404`. Registrar actor y operación en auditoría sin exponer el contacto en logs.

| Método y ruta propuesta | Entrada y respuesta |
| --- | --- |
| `GET /api/super-admin/contact-requests` | Filtro opcional `status`, paginación `page` y `limit`. `200` con solicitudes, datos de contacto y estado |
| `PATCH /api/super-admin/contact-requests/:id/status` | `{ "status": "contacted" }`. `200` con estado resultante. Cambio no permitido, `409` |
| `POST /api/super-admin/contact-requests/:id/convert` | Datos corporativos validados y administrador designado. `201` con `tenantId` y `adminId`. Conflicto por duplicado o falta de aceptación, `409` |

Flujo propuesto: `pending → contacted → meeting_held → accepted → converted`. Se puede cerrar como `declined` antes del alta. Las acciones de contacto y reunión son humanas. Solo la conversión puede establecer `converted`. Se permite una empresa por solicitud. Una repetición con la misma clave y cuerpo recupera el resultado previo.

Ejemplo para la conversión tras confirmar la aceptación:

```json
{
  "companyName": "Empresa de ejemplo",
  "taxId": "900123456-7",
  "slug": "empresa-ejemplo",
  "website": "https://example.org",
  "country": "CO",
  "sector": "Tecnología",
  "phone": "+570000000000",
  "fullName": "Ana García",
  "email": "ana@example.org"
}
```

Verificar empresa, correo corporativo y unicidad normalizada de nombre, NIT/RUC, slug y correo. El servidor fija `company_admin`. En una transacción bloquear la solicitud aceptada, crear empresa sin publicar y administrador pendiente de activación, vincular la solicitud y registrar auditoría. Un fallo revierte todos los cambios. Enviar la invitación al cliente después de confirmar la transacción.

### 3.2 Activación del administrador (propuesta)

El cliente verifica el correo y establece su contraseña mediante una invitación de un solo uso con caducidad. Acordar transporte, vigencia y payload con la historia de autenticación. La activación solo habilita una cuenta ya provisionada. No habilita la publicación externa.

### 3.3 `POST /api/auth/login`, `GET /api/auth/me`, `PATCH /api/auth/password`
- `login` valida contraseña, estado `email_verified` y `is_active`. `password` incrementa `token_version`.

---

## 4. Panel Admin, vista previa y BYOK (`company_admin`)

### 4.1 Vista previa interna (`POST /api/admin/preview/chat`)

Permite al administrador autenticado probar su bot antes de publicar.

### 4.2 API propia BYOK (propuesta de ruta)

`PUT /api/admin/tenant/ai-key` recibe `aiKeyMode` (`platform` o `byok`) y `apiKey` para clave propia. Validar antes de cifrar con AES-256-GCM. Nunca devolver la clave ni registrarla.

### 4.3 Catálogo de Interacciones y Voz (`/api/admin/interactions`, `/api/admin/tenant/*`)
- `GET /api/admin/interactions` — Retorna las elegidas por el tenant, las 3 base y las opciones del catálogo.
- `PUT /api/admin/interactions` — Body: `{ "selectedCodes": ["saludo_entusiasta", "celebracion_logro", "corazon_agradecimiento"] }`. Valida códigos existentes sin duplicados.
- `PATCH /api/admin/tenant/branding` — Incluye `voiceProfile` (validado contra los perfiles disponibles).
- `PATCH /api/admin/tenant/contacts` — Canales obligatorios (`RN-02`).
- `PATCH /api/admin/tenant/publish` — Exige empresa no suspendida, al menos un contacto y una fuente `approved`.

### 4.4 Dominios, Onboarding, Avatar y Conocimiento
- `/api/admin/domains/*` — Valida pertenencia, formato y unicidad del dominio.
- `/api/admin/onboarding/*` (`GET`, `POST /message`, `PATCH /summary`, `POST /finalize`, `POST /reset`).
- `/api/admin/avatar/*` (`POST /suggest`, `POST /generate` con control de frecuencia, `POST /upload`, `PATCH /select-preset`).
- `/api/admin/knowledge/*` (`GET` paginado, `GET /:id`, `POST /pdf` con validación de tamaño y `SHA-256`, `POST /text`, `PATCH /:id`, `DELETE /:id`).
- `GET /api/admin/metrics`, `GET /api/admin/audit-logs`.

---

## 5. Super Admin (`super_admin`)

- `GET /api/super-admin/tenants?page=1&limit=20&status=...`
- `PATCH /api/super-admin/tenants/:tenantId/status` (`isSuspended`, `reason`)
- `POST /api/super-admin/tenants/:tenantId/reset-password`
- `GET /api/super-admin/metrics`

---

## 6. API Interna de IA (`zoria.api` → `zoria.ai` FastAPI)

Todos los endpoints exigen `X-Internal-Key`, `tenant_id` y aceptan opcionalmente `"byok_api_key": "..."` (si la empresa usa su propia API de Gemini).

- `GET /health`
- `POST /internal/onboarding/next`
- `POST /internal/avatar/suggest`
- `POST /internal/avatar/generate`
- `POST /internal/knowledge/validate-and-index`
- `POST /internal/rag/query`:
  - **Request incluye:** `"enabled_interactions": ["espera_viva", "saludo_entusiasta", ...]`, `"voice_enabled": bool`, `"voice_profile": "alegre_femenina" | null`, `"recent_history": [...]`.
  - **Response:** `{ "answer": "...", "abstained": bool, "abstention_reason": "...", "interaction_code": "saludo_entusiasta", "audio_base64": "...", "matched_source_ids": [...] }`.
