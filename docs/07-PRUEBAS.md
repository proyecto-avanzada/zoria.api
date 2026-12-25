[Documentación](README.md) / 07

# Pruebas y diagnóstico de HU-01

## Comprobaciones automáticas

Ejecuta en serie desde la raíz. En Linux o macOS, `DOTENV_CONFIG_PATH=/dev/null` evita la lectura del archivo local de credenciales.

```bash
npm run lint
npm run build
DOTENV_CONFIG_PATH=/dev/null npm test
git diff --check
git status --short
```

| Comprobación | Qué demuestra | Límite |
| --- | --- | --- |
| ESLint | Las fuentes de `src/**/*.ts` cumplen la configuración local | No revisa Markdown ni los tests JS |
| Compilación | Nest puede generar `dist/` con la configuración TypeScript | No abre una conexión a la base |
| [Metadatos](../test/infrastructure.test.js) | 14 entidades, bandeja privada, ausencia de las entidades comerciales, cinco migraciones, dimensión 768, FK de fuente y sincronización desactivada | No ejecuta el SQL |
| [SSL](../test/database-ssl.test.js) | Carga de la CA, verificación habilitada y error ante una ruta ausente | Sin conexión TLS remota |
| [Prueba HTTP](../test/infrastructure.test.js) | Respuestas de salud, fallos individuales, ausencia de clave, cabecera interna, redirecciones bloqueadas y 404 con prefijo antiguo | Usa Nest local, un DataSource simulado y una sustitución de `fetch` |
| [Alta manual](../test/manual-onboarding.test.js) | Esquema limpio, estados, rechazo, invitación, unicidad, denegación a un rol sin privilegios y conservación de datos previos | PGlite en memoria. La prueba no comprueba JWT ni acceso en Supabase |
| [Integridad](../test/integrity.test.js) | Las rutas TypeORM y SQL conservan tres gestos base y doce opciones, índices, unicidad normalizada y triggers correctos | PGlite ejecuta las migraciones sin el historial de la CLI |
| [Contexto empresarial](../test/tenant-context.test.js) | Validación de UUID, cambio de rol, configuración local y propagación de fallos | Transacción y administrador de entidades simulados |
| [RLS y permisos](../test/rls.test.js) | Aislamiento entre dos empresas, limpieza tras confirmar o revertir, restricciones sobre BYOK y bandeja, conversión con administrador invitado | Roles locales en PGlite. Falta probar los logins reales y el pooler de Supabase |
| [Búsqueda y retención](../test/integrity.test.js) | Similitud, contexto, fuentes aprobadas, límites, permisos y purga a 30 días sin borrar turnos recientes | Ejecución directa sobre datos ficticios. Falta verificar la automatización con `pg_cron` |
| Git | Errores de formato del diff y lista de archivos | Revisar también los archivos nuevos y posibles secretos |

## Prueba manual del servicio

Tras seguir la [instalación](06-DESARROLLO-LOCAL.md), verifica que Swagger incluya `/api` y `/api/health`. Prueba en desarrollo la sonda con ambas dependencias disponibles y después con la IA sin configurar. Espera `ok` y luego `degraded` con `database: up` y `aiService: down`. Para simular la caída de PostgreSQL sin interrumpir una base compartida usa la prueba automatizada.

## Diagnóstico SQL de solo lectura

Ejecutar únicamente sobre una base identificada. Estas consultas sirven para registrar evidencia de [HU-01](historias-de-usuario/HU-01.md) sin mostrar credenciales ni contenido de clientes.

### Destino, extensiones e historial

```sql
SELECT current_database(), current_schema(), to_regclass('public.migrations');
SELECT extname, extversion FROM pg_extension WHERE extname IN ('pgcrypto', 'vector', 'pg_cron');
SELECT to_regclass('public.tenants'), to_regclass('public.document_chunks');
```

Si existe `public.migrations`, consultar `SELECT name FROM public.migrations ORDER BY id;` y contrastar las cinco migraciones con el [inventario](05-BASE-DE-DATOS.md). Si la instalación usa el historial SQL de Supabase, consultar `SELECT version FROM supabase_migrations.schema_migrations ORDER BY version;` cuando esté disponible. Evitar mezclar los dos historiales.

### Catálogos y vectores

Comprobar la bandeja privada y la ausencia de tablas comerciales en `public`. En una instalación limpia se esperan tres interacciones base y doce elegibles en ambas rutas desde 0003. Para el vector se espera `vector(768)` y un índice HNSW con `vector_cosine_ops`. Usa una identidad autorizada para el inventario. RLS puede limitar los conteos que ve una conexión de empresa.

```sql
SELECT to_regclass('zoria_private.contact_requests') AS bandeja,
       to_regclass('public.plans') AS retirado,
       to_regclass('public.payment_transactions') AS retirado_pagos;
SELECT role, count(*) FROM public.users GROUP BY role;
SELECT is_base, count(*) FROM public.interaction_catalog GROUP BY is_base;
SELECT format_type(atttypid, atttypmod) AS tipo
FROM pg_attribute
WHERE attrelid = 'public.document_chunks'::regclass
  AND attname = 'embedding' AND NOT attisdropped;
SELECT indexname, indexdef FROM pg_indexes
WHERE schemaname = 'public' AND tablename = 'document_chunks';
```

### Políticas, restricciones y triggers

```sql
SELECT t.tablename, t.rowsecurity, p.policyname, p.roles, p.cmd, p.qual, p.with_check
FROM pg_tables t
LEFT JOIN pg_policies p ON (p.schemaname, p.tablename) = (t.schemaname, t.tablename)
WHERE t.schemaname IN ('public', 'zoria_private')
ORDER BY t.tablename, p.policyname;

SELECT conrelid::regclass AS tabla, conname, pg_get_constraintdef(oid) AS regla
FROM pg_constraint
WHERE connamespace IN ('public'::regnamespace, 'zoria_private'::regnamespace)
  AND contype IN ('u', 'f', 'c')
ORDER BY tabla, conname;

SELECT c.relname AS tabla, t.tgname
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_proc p ON p.oid = t.tgfoid
WHERE c.relnamespace = 'public'::regnamespace
  AND p.proname = 'set_updated_at' AND NOT t.tgisinternal
  AND NOT EXISTS (
    SELECT 1 FROM pg_attribute a
    WHERE a.attrelid = c.oid AND a.attname = 'updated_at' AND NOT a.attisdropped
  );
```

La última consulta debe devolver cero filas en un esquema coherente. Si no hay triggers, también devuelve cero. Verificar su existencia por separado. Revisar las políticas sin filtro de empresa y contrastar el inventario con las [14 tablas operativas](05-BASE-DE-DATOS.md).

### Identidad de Nest y permisos

Tras 0004, consulta desde la conexión de Nest. Se espera un login sin privilegios administrativos, sin herencia y con membresía solo en `zoria_api` entre los cuatro grupos.

```sql
SELECT rolcanlogin, rolsuper, rolbypassrls, rolinherit
FROM pg_roles WHERE rolname = current_user;
SELECT rolname, rolcanlogin, pg_has_role(current_user, oid, 'MEMBER') AS miembro
FROM pg_roles WHERE rolname IN
  ('zoria_api', 'zoria_contact', 'zoria_platform', 'zoria_maintenance');
```

La membresía por sí sola no demuestra que la aplicación pueda asumir el grupo ni que RLS aísle datos. Repite las pruebas de dos empresas con conexiones reales en un entorno de prueba.

### Funciones privadas y programación

Tras 0005, consulta con una identidad autorizada para inspeccionar los objetos.

```sql
SELECT proname, prosecdef AS usa_permisos_del_propietario,
       has_function_privilege('zoria_api', oid, 'EXECUTE') AS api,
       has_function_privilege('zoria_maintenance', oid, 'EXECUTE') AS mantenimiento
FROM pg_proc
WHERE pronamespace = 'zoria_private'::regnamespace
  AND proname IN ('match_document_chunks', 'purge_expired_chats');
```

La búsqueda usa los permisos del invocador y corresponde a `zoria_api`. La purga usa los del propietario y corresponde a `zoria_maintenance`. **No invoques la purga durante el diagnóstico**. Si está disponible `pg_cron`, revisa con la identidad que programó el trabajo si existe una única tarea activa a las 03:00 y si su última ejecución terminó correctamente.

```sql
SELECT jobid, schedule, active FROM cron.job
WHERE jobname = 'zoria-purge-expired-chats';
SELECT d.status, d.start_time, d.end_time
FROM cron.job_run_details d JOIN cron.job j USING (jobid)
WHERE j.jobname = 'zoria-purge-expired-chats'
ORDER BY d.start_time DESC LIMIT 1;
```

La instalación de la extensión por sí sola no demuestra la ejecución. Si faltan registros, revisar permisos, configuración e historial según la [guía de retención](05-BASE-DE-DATOS.md#retención-y-programación).

## Casos que requieren un entorno aislado

| Escenario | Resultado necesario para cerrar el criterio |
| --- | --- |
| Migrar una base limpia y repetir el comando | La segunda ejecución no aplica de nuevo la migración |
| Enviar un formulario, rechazar una solicitud o dejarla aceptada | Ninguno de esos pasos crea empresa o usuario |
| Acceder a la bandeja desde una sesión de empresa | Se deniega el acceso aunque la empresa haya sido creada a partir de esa solicitud |
| Forzar un fallo tras crear la empresa y antes de confirmar el administrador | La transacción no deja registros parciales |
| Intentar dos administradores en la misma empresa | La base impide el segundo, incluso con inserciones concurrentes |
| Consultar como A un fragmento de B o de una fuente rechazada | La función de búsqueda vectorial excluye ambos resultados |
| Verificar RLS con los roles reales y datos sintéticos | Cada operación permitida conserva el aislamiento de empresa |
| Probar retención con datos ficticios | Se purgan los chats a 30 días sin eliminar empresas |

## Fallos frecuentes

- **No hay respuesta HTTP al arrancar.** Revisar el destino de PostgreSQL, SSL, credenciales y disponibilidad del puerto. La sonda solo se expone una vez iniciado Nest.
- **HTTP 200 con IA caída.** Revisar `AI_SERVICE_URL`, la ruta absoluta `/health`, la clave compartida y el plazo de tres segundos, sin imprimir la clave.
- **La relación ya existe.** Detener la aplicación de migraciones y comparar los dos historiales. Evitar borrar tablas o activar sincronización automática.
- **Falta un archivo en `dist/`.** Ejecutar `npm run build` y revisar el primer error de compilación.
- **Falta el catálogo de interacciones.** Revisar el destino, los permisos de lectura y la presencia de 0003 en el historial elegido.
- **Falla el cambio de rol.** Confirmar que el login de Nest puede asumir `zoria_api`. Reservar las credenciales de migración para la CLI.
