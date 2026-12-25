[Documentación](README.md) / 05

# PostgreSQL, pgvector y TypeORM

El modelo operativo tiene **14 entidades**. La bandeja de solicitudes reside en `zoria_private`. Las otras trece tablas se encuentran en `public`. Los datos de contacto se reciben antes de que exista una empresa. Solo una solicitud convertida tiene `tenant_id`.

## Instalación y actualización

El [DataSource de la API](../src/database/data-source.ts) convierte columnas y relaciones a `snake_case`. La [conexión de migraciones](../src/database/migration-data-source.ts) comparte las opciones del modelo, SSL, `synchronize: false` e `installExtensions: false`. La CLI admite credenciales independientes para ejecutar cambios estructurales.

### Dos historiales, una sola ruta por base

Elige **un único historial por base**. Si la administra TypeORM, sigue las cinco [migraciones versionadas](../src/database/migrations/). Si la administra Supabase, sigue el [historial SQL](../supabase/migrations/). Una instalación nueva comienza en 0001. Al actualizar, identifica la última migración aplicada por el gestor correspondiente y ejecuta únicamente las pendientes, en orden. Si faltan registros de historial o existen objetos ajenos al historial, detén la actualización y reconcilia el esquema.

| Orden | Migración | Efecto |
| --- | --- | --- |
| 1 | [Esquema inicial de TypeORM](../src/database/migrations/1700000000000-initial-schema.ts) o [0001 de Supabase](../supabase/migrations/0001_initial_schema.sql) | Crea el modelo histórico, `pgcrypto`, pgvector y el índice HNSW. Las definiciones originales difieren en datos iniciales, triggers y políticas. |
| 2 | [0002_manual_onboarding.sql](../supabase/migrations/0002_manual_onboarding.sql) | Introduce la bandeja privada, las reglas del alta manual y los roles de usuario. Retira del modelo operativo las dependencias comerciales. |
| 3 | [0003_integrity.sql](../supabase/migrations/0003_integrity.sql) | Normaliza las restricciones de unicidad, corrige triggers y concilia el catálogo de gestos. |
| 4 | [0004_tenant_security.sql](../supabase/migrations/0004_tenant_security.sql) | Define grupos de PostgreSQL, permisos específicos y políticas de seguridad por fila (RLS). |
| 5 | [0005_knowledge_retention.sql](../supabase/migrations/0005_knowledge_retention.sql) | Incorpora búsqueda vectorial con contexto de empresa y purga de chats a los 30 días. |

Desde 0002, los archivos TypeScript cargan el mismo SQL que usa Supabase. Al distribuir la CLI, incluye `supabase/migrations/` con los archivos 0002 a 0005 junto a `dist/`, conservando las rutas relativas desde la raíz. Comprueba que el artefacto contenga el SQL antes de conectar a la base.

### Precauciones de migración

- Reserva una ventana de mantenimiento y prepara un respaldo con restauración comprobada. El alta manual bloquea tablas y requiere ejecución transaccional. Revisa duplicados de administradores, roles desconocidos y superadministradores asociados a empresas. El cambio se interrumpe ante datos incompatibles.
- Cuando existen datos históricos, 0002 copia filas y relaciones retiradas a `zoria_legacy`. El archivo queda fuera del modelo activo y se revocan permisos de `PUBLIC`. Revisa su retención y privilegios. Mantén `zoria_legacy` y `zoria_private` fuera de los esquemas expuestos al público.
- Revisa antes de 0003 las colisiones por normalización. Los índices conservan los valores originales y fallan ante duplicados. Resuelve cada caso con el responsable de los datos sin eliminar ni fusionar registros automáticamente.
- Comprueba que la identidad de migraciones pueda gestionar los objetos y grupos requeridos. Revisa los grupos preexistentes, las extensiones disponibles y los permisos en el destino. La creación de usuarios de conexión y la asignación de membresías son tareas del despliegue.
- La reversión automática de las migraciones 0002 a 0005 está bloqueada. Ante un problema, prepara una migración correctiva o una restauración autorizada del respaldo.

### Integridad y catálogo

0003 aplica índices únicos sobre expresiones en minúsculas. En el nombre de empresa compacta espacios consecutivos y quita los extremos. En el NIT elimina espacios, puntos, barras y guiones. En el slug y el correo de usuario quita los espacios de los extremos. La tabla de verificaciones admite varios envíos al mismo correo y mantiene el token único. Se añaden índices de consulta por correo de verificación y por empresa y fecha en auditoría.

El cambio retira los triggers de `updated_at` de cuatro tablas sin esa columna y configura la actualización de fechas en las nueve tablas públicas que sí la tienen. Los tres gestos base y las doce opciones se insertan o actualizan por código, conservando los identificadores y las selecciones de empresas existentes. Revisa por separado cualquier código adicional que haya creado una instalación previa.

### Roles de PostgreSQL y bandeja privada

Los grupos se crean con `NOLOGIN` y las migraciones no asignan membresías automáticamente. En el despliegue se debe autorizar por separado cada identidad de conexión según su función.

| Grupo | Finalidad |
| --- | --- |
| `zoria_api` | Operaciones de una empresa dentro del contexto de su transacción |
| `zoria_platform` | Gestión privada de la bandeja y alta de empresas |
| `zoria_contact` | Inserción de solicitudes del formulario sin lectura de la bandeja |
| `zoria_maintenance` | Ejecución de la purga de chats |

Configura `DB_USERNAME` con un login independiente, `NOINHERIT`, sin superusuario, sin `BYPASSRLS`, sin propiedad de objetos y miembro únicamente de `zoria_api` con permiso para asumir ese rol. Evita privilegios directos sobre las tablas. Reserva las [credenciales de migración](06-DESARROLLO-LOCAL.md) para el proceso de despliegue.

Para consultas administrativas de empresa, el llamador extrae el identificador del JWT validado y lo pasa a [TenantContextService.run](../src/database/tenant-context.service.ts). El servicio valida el UUID, abre una transacción y ejecuta `SET LOCAL ROLE zoria_api` y `set_config('app.tenant_id', $1, true)`. Usa exclusivamente el `EntityManager` entregado al callback y filtra las consultas por empresa. Ambos ajustes caducan al confirmar o revertir la transacción, antes de devolver la conexión al pool.

Los roles de aplicación `company_admin` y `super_admin` se validarán en el backend. Asumir un grupo de PostgreSQL exige una conexión autorizada. La bandeja privada requiere una identidad de plataforma separada de las conexiones empresariales y del formulario público.

### Qué permiten las políticas

- El rol empresarial puede leer los datos de su empresa y cambiar teléfono, sitio web, sector y país. TypeORM también envía `updated_at` y el trigger fija la hora. El rol carece de lectura sobre la clave BYOK cifrada, las contraseñas, la bandeja, las verificaciones de correo y las respuestas de idempotencia.
- Los fragmentos y turnos heredan el ámbito de la fuente o sesión correspondiente. Al crear o editar una fuente, el rol empresarial debe dejarla en `pending`. Puede eliminarla, pero solo tiene lectura sobre los fragmentos. La aprobación y la indexación requieren permisos independientes en la futura historia de validación por IA.
- El rol empresarial solo inserta sesiones y turnos con la hora de la transacción. La base rechaza fechas manipuladas. El catálogo de interacciones es compartido y de solo lectura.
- Las políticas usan el contexto que establece el backend. El identificador en `app.tenant_id` se puede cambiar desde una conexión con acceso SQL. La validación de identidad y la selección de empresa en el backend son indispensables. El cliente nunca recibe las credenciales de PostgreSQL.

## Diccionario de tablas

| Tabla | Responsabilidad | Restricción o vínculo actual |
| --- | --- | --- |
| `zoria_private.contact_requests` | Contacto y seguimiento previo al alta | Estado inicial `pending`. Una empresa solo se vincula al convertir y no se puede reasignar |
| `interaction_catalog` | Interacciones base y opcionales | `code` único |
| `tenant_interactions` | Gestos seleccionados | Único por empresa e interacción del catálogo |
| `tenants` | Identidad, publicación y BYOK | Nombre, `slug` y `tax_id` únicos tras normalización. Comienza sin publicar |
| `users` | Credenciales, rol, verificación y versión de sesión | Correo único. Un `company_admin` como máximo por empresa. `super_admin` sin empresa. Contraseña nula solo para administrador inactivo y sin verificar |
| `email_verifications` | Token, vencimiento y uso | Token único. La referencia a empresa admite nulos y usa `ON DELETE SET NULL` |
| `allowed_domains` | Orígenes del widget | Único por empresa y dominio |
| `onboarding_sessions` | Entrevista JSONB, resumen y estado | Vinculada a empresa |
| `knowledge_sources` | Contenido, hash, aprobación y ruta de archivo | Único por empresa y `source_hash` |
| `document_chunks` | Fragmentos y vectores | Único por `source_id` y `chunk_index`. La empresa se obtiene desde la fuente |
| `chat_sessions` | Sesión pública, canal y slug | Única por empresa y `session_id` |
| `chat_turns` | Mensaje, respuesta, abstención y latencia | `session_id` referencia la PK de `chat_sessions`. `client_message_id` es único globalmente |
| `idempotency_keys` | Operación, respuesta y vencimiento | `key` única globalmente. Falta distinguir actor, ámbito y hash de solicitud |
| `audit_logs` | Acción, entidad y metadatos | `tenant_id` y `user_id` opcionales de texto sin FK |

### Relaciones para consultas por empresa

```mermaid
erDiagram
    TENANTS |o--o| USERS : administra
    CONTACT_REQUESTS |o--o| TENANTS : origina
    TENANTS |o--o{ EMAIL_VERIFICATIONS : verifica
    TENANTS ||--o{ ALLOWED_DOMAINS : permite
    TENANTS ||--o{ ONBOARDING_SESSIONS : inicia
    TENANTS ||--o{ KNOWLEDGE_SOURCES : posee
    KNOWLEDGE_SOURCES ||--o{ DOCUMENT_CHUNKS : contiene
    TENANTS ||--o{ CHAT_SESSIONS : recibe
    CHAT_SESSIONS ||--o{ CHAT_TURNS : contiene
    TENANTS ||--o{ TENANT_INTERACTIONS : elige
    INTERACTION_CATALOG ||--o{ TENANT_INTERACTIONS : identifica
```

Las claves de idempotencia y la auditoría no tienen FK en este esquema. Al consultar fragmentos, unir `document_chunks.source_id` con `knowledge_sources.id` y filtrar por empresa y estado `approved`. El índice `idx_document_chunks_embedding_hnsw` acelera la búsqueda de similitud coseno sobre `vector(768)`. No aplica esos filtros.

## Verificaciones pendientes en Supabase

- Usa las [consultas de diagnóstico](07-PRUEBAS.md) para revisar los índices, triggers, catálogos y políticas del destino. Prueba la bandeja y el aislamiento entre dos empresas con los logins reales, incluida la reutilización de conexiones.
- Comprueba que la búsqueda excluya fuentes no aprobadas y filas de otra empresa. Verifica el plazo de 30 días con chats ficticios en un entorno aislado. Confirma disponibilidad, programación y ejecución efectiva de `pg_cron` antes de dar por automatizada la purga.
- El despliegue remoto, las membresías reales y la programación de mantenimiento siguen sin verificar. El servicio de conversión atómica desde una solicitud aceptada, la autorización JWT, la auditoría del alta y la activación privada se implementarán en las historias de API.

## Retención y programación

La [función de purga](04-CONTRATOS-API.md#contratos-internos-de-postgresql-en-hu-01) elimina turnos de al menos 30 días de todas las empresas. Retira sesiones vacías solo si su creación y su última actualización tienen la misma antigüedad mínima. Omite sesiones bloqueadas hasta la siguiente ejecución. La función usa los permisos del propietario de la migración y un `search_path` restringido. La identidad de mantenimiento solo necesita ejecutar la función.

Si `pg_cron` ya está instalado al aplicar 0005, se registra `zoria-purge-expired-chats` a las 03:00 diarias según la zona horaria del programador. La identidad que registra el trabajo debe poder ejecutarlo. Si la extensión falta, la migración emite un aviso y la purga **queda sin programar**. Tras autorizar el despliegue, configurar [Supabase Cron](https://supabase.com/docs/guides/cron/quickstart) con ese nombre, el horario `0 3 * * *` y el comando `SELECT * FROM zoria_private.purge_expired_chats()`, o programar el mismo comando con una identidad de mantenimiento externa. Confirmar que haya un único trabajo y revisar el resultado de su primera ejecución.
