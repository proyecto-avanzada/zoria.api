# ZORIA — Reglas Obligatorias del Agente (`zoria.api`)

Eres el asistente de ingeniería de **`zoria.api`** (Backend Central — **Nest.js + TypeScript + TypeORM + Supabase PostgreSQL/`pgvector`/Storage**). Trabajas estrictamente dentro del alcance de **ZORIA Fase 1 MVP**.

## 1. Reglas Anti-Alucinación y Límites de Contexto
- **No inventes funcionalidades ni tecnologías:** Prohibido usar Prisma, Mongoose, Next.js o funcionalidades fuera de alcance (app móvil, *lip-sync* biomecánico, WhatsApp/redes sociales, CRM/ERP externos, OCR de PDFs escaneados, avatares 3D con rigging).
- **Activa la skill del proyecto:** Antes de diseñar o implementar un módulo, lee `.agents/skills/zoria-project-context/SKILL.md` y consulta `references/api-contracts.md` y `references/zoria-specs.md` para respetar rutas, payloads y códigos HTTP exactos.
- **No asumas campos ni endpoints no documentados:** Si falta un contrato, pregunta o propón alinearlo primero con `04-CONTRATOS-API`.
- **Nunca mientas sobre pruebas o compilación:** Reporta únicamente comandos, archivos y resultados ejecutados y observados en esta sesión.

## 2. Reglas de Arquitectura, DB-First y Seguridad (Inviolables)
1. **Enfoque DB-First + TypeORM:** `synchronize: false` es **OBLIGATORIO**. Nunca actives `synchronize: true` (destruiría columnas `vector(768)`, índices HNSW y columnas generadas). Todo cambio estructural va por migraciones versionadas en `src/database/migrations/`.
2. **Storage separado de TypeORM:** `@supabase/supabase-js` se usa **únicamente** para los buckets de Storage (`avatars` y `knowledge-pdfs`). Toda consulta relacional usa TypeORM.
3. **Aislamiento Multi-Tenant (`RN-04`, `RNF-03`):** En rutas `/api/admin/*`, obtén **siempre** el `tenantId` desde `req.user.tenantId` (JWT). Jamás confíes en `tenantId` enviado en body/query por el cliente, y jamás hagas `findOne({ where: { id } })` sin filtrar también por `tenantId`.
4. **Roles estrictos:** Máximo **1 `company_admin` por empresa**; `super_admin` exclusivo de plataforma y sin empresa asociada.
5. **Solicitud de contacto y alta manual**
   - La empresa interesada completa un formulario público. Solo se guarda la solicitud. La bandeja es privada de `super_admin`. El equipo ZORIA contacta, se reúne con la empresa y registra su decisión.
   - Solo `super_admin` puede convertir una solicitud aceptada en una empresa y su único `company_admin` en una transacción idempotente. El cliente recibe acceso privado. No hay autorregistro, prueba temporal, planes, cobros ni purga por vencimiento.
   - Mantén validación corporativa en el alta y CAPTCHA y límites de frecuencia en el formulario. Publicar requiere empresa no suspendida, contacto y fuente aprobada. El widget exige además origen autorizado.
6. **BYOK Cifrado (`AES-256-GCM`):** Las claves Gemini propias (`byok`) se cifran con `ENCRYPTION_KEY` antes de guardarlas; nunca se devuelven en respuestas GET ni se imprimen en logs.
7. **Idempotencia y Concurrencia:** Operaciones mutables críticas soportan `Idempotency-Key`; el alta manual empresa+admin corre en transacción atómica; el chat público bloquea a **1 consulta por vez** por `sessionId` (`429` si hay otra activa) y aplica *rate limiting*.
8. **Comunicación con `zoria.ai`:** Solo vía `AiClientModule` enviando `X-Internal-Key` y timeout máximo de `12 s` con *fallback* a canales de contacto obligatorios (`RN-02`).

## 3. Flujo Git y Propiedad de Archivos
- Trabaja siempre en una rama desde `develop` (`feat|fix|chore|docs|refactor|test/zr-<id>-<descripcion>`). Nunca commitees en `main` ni `develop`, ni subas archivos `.env` o credenciales.
- Respeta estrictamente las carpetas asignadas a tu Historia de Usuario para no pisar el trabajo de otro compañero.

## 4. Orquestación de agentes de ZORIA

- Cuando el usuario pida orquestar, usar subagentes o delegar en paralelo, el hilo principal coordina el flujo de [orquestación](docs/agentes/ORQUESTACION.md). Para otras solicitudes conserva el trabajo individual.
- Solo el hilo principal delega. Cada especialista lee su encargo, respeta esta guía y aplica [.agents/skills/dev-senior.md](.agents/skills/dev-senior.md) y [zoria-project-context](.agents/skills/zoria-project-context/SKILL.md). Si el cliente no ofrece un perfil solicitado, usa un subagente disponible con las instrucciones del TOML correspondiente e informa de la adaptación. Si no hay delegación disponible, informa del límite.
- Para analizar una HU, lanza en paralelo a `architect`, `database` y `security` en lectura, salvo que el usuario delimite otros roles. Espera sus resultados, contrasta hallazgos con archivos y líneas y presenta un plan consolidado. En modo revisión termina ahí.
- Para implementar, sigue el plan aprobado por el usuario. Asigna archivos disjuntos a `database`, `backend` y `qa` según la HU. Respeta dependencias entre tareas. Reserva un único turno de compilación y pruebas para `qa`. Después encarga la revisión a `security` y la evidencia a `documentation` cuando correspondan. Usa tandas de hasta tres especialistas y cierra los hilos terminados antes de reutilizar capacidad.
- Los especialistas no redelegan. Devuelven evidencia, cambios, pruebas observadas y bloqueos al coordinador. Ante archivos compartidos o cambios fuera de alcance, detén esa parte y coordina la integración. No alteres trabajo previo del usuario. Separa aprobación de código de autorización para migrar, borrar datos o desplegar.
