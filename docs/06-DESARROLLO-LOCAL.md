[Documentación](README.md) / 06

# Desarrollo local

Usa Node.js 22.13 o superior de la serie 22 y npm. La referencia local de esta rama es Node.js 22.22.1 y npm 9.2.0. Ejecuta los comandos desde la raíz de `zoria.api`.

## 1. Instalar y validar sin servicios externos

```bash
node --version
npm --version
npm ci
npm run lint
npm test
```

`npm test` compila y ejecuta los archivos `test/*.test.js` con el ejecutor de Node. La sonda HTTP usa dependencias simuladas. Las pruebas de migración usan PGlite con pgcrypto y pgvector en memoria. Para evitar que `dotenv` lea un `.env` local, en Linux o macOS ejecuta `DOTENV_CONFIG_PATH=/dev/null npm test`. Consulta la [cobertura y los límites de las pruebas](07-PRUEBAS.md).

### Importaciones internas

Usa `@/` para importar desde la raíz de `src/`, por ejemplo `import { AppModule } from '@/app.module';`. El [tsconfig](../tsconfig.json) define el alias y la CLI de Nest lo resuelve al compilar. Así, la aplicación y la CLI de TypeORM pueden ejecutar el JavaScript de `dist/` directamente. En las pruebas, `npm test` precarga [register-alias.cjs](../test/register-alias.cjs) para que Node resuelva `@/` contra `dist/`. Los paquetes externos y los módulos de Node conservan sus nombres.

## 2. Configurar el entorno

Si todavía no tienes `.env`, crea una copia de [la plantilla](../.env.example) sin sobrescribir archivos locales.

```bash
test -f .env || cp .env.example .env
```

El DataSource carga `dotenv/config`. Sustituye los valores de ejemplo solo en tu entorno. No incluyas el archivo, las claves ni capturas con credenciales en Git.

| Variable | Uso |
| --- | --- |
| `PORT` | Puerto HTTP. Valor predeterminado 3000 |
| `NODE_ENV` | Identifica el entorno. La configuración actual no selecciona archivos distintos por entorno |
| `DB_HOST`, `DB_PORT` | Dirección y puerto de PostgreSQL. Puerto predeterminado 5432 |
| `DB_USERNAME`, `DB_PASSWORD`, `DB_DATABASE` | Usuario restringido de Nest, contraseña y base de destino |
| `DB_MIGRATION_USERNAME`, `DB_MIGRATION_PASSWORD` | Par opcional exclusivo de la [CLI de migraciones](../src/database/migration-data-source.ts). Si falta uno, la CLI se detiene. Si faltan ambos, reutiliza las credenciales de Nest |
| `DB_SSL` | Activa SSL con el texto `true`. Respeta el requisito del servidor |
| `DB_SSL_CA_PATH` | Certificado PEM para PostgreSQL. Admite una ruta absoluta o relativa a la raíz del proyecto. Si está vacío, Node usa su almacén de confianza predeterminado |
| `DB_LOGGING` | Activa registros de TypeORM con `true`. Mantener desactivado si puede haber datos sensibles |
| `AI_SERVICE_URL` | Origen de IA. El cliente resuelve la ruta absoluta `/health` |
| `INTERNAL_API_KEY` | Clave compartida enviada como `X-Internal-Key`. Si falta esta clave o la URL, la sonda de IA informa `down` |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Reservadas para autenticación |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Configuración prevista para Storage. La clave de servicio pertenece exclusivamente al servidor |
| `ENCRYPTION_KEY` | Reservada para cifrado de claves BYOK |

### Conectar a Supabase antes de migrar

1. Abre el proyecto en [Supabase](https://supabase.com/dashboard), pulsa **Connect** y selecciona **Session pooler** si tu red usa IPv4. Copia los parámetros de ese mismo método en `.env`. El host depende del proyecto y de la región. La [guía de conexiones](https://supabase.com/docs/guides/database/connecting-to-postgres) explica las alternativas.
2. Usa el dominio en `DB_HOST` y el usuario completo en `DB_USERNAME`. Por ejemplo, para un login de aplicación llamado `zoria_runtime`, el pooler compartido usa `zoria_runtime.PROJECT_REF`. En conexión directa usa `db.PROJECT_REF.supabase.co` y `zoria_runtime`. Ambos métodos usan el puerto 5432. Sustituye el nombre y la referencia por los datos de tu proyecto.
3. Pon la contraseña original de PostgreSQL en `DB_PASSWORD`, sin codificación de URL. Usa comillas si contiene `#`. Comprueba `DB_DATABASE=postgres`, `DB_SSL=true` y `DB_LOGGING=false`. TypeORM en este repositorio lee parámetros separados. Una variable `DATABASE_URL` por sí sola no configura la conexión.
4. Configura `DB_SSL_CA_PATH=./certs/prod-ca-2021.crt` para usar la [CA de Supabase](../certs/prod-ca-2021.crt). NestJS y la CLI de TypeORM cargan el certificado automáticamente con `DB_SSL=true`. Incluye `certs/` junto a `dist/` en el despliegue o indica la ruta absoluta al archivo montado. Si el proyecto usa otra CA, descárgala en [Database Settings → SSL Configuration](https://supabase.com/docs/guides/platform/ssl-enforcement) y actualiza la ruta. Si la ruta configurada no existe, el arranque se interrumpe. Mantén activa la verificación TLS.
5. Ejecuta `npm run start:dev` y consulta `GET /api/health`. Con `database: up` se ha comprobado la conexión. Es posible recibir `status: degraded` si falta la configuración de IA. Las claves de Storage, JWT y BYOK son independientes.

Los nombres de login son ilustrativos. La migración 0004 crea cuatro [grupos sin login](05-BASE-DE-DATOS.md#roles-de-postgresql-y-bandeja-privada). El despliegue debe aprovisionar el usuario de Nest con `NOINHERIT`, sin propiedad de tablas ni permisos de superusuario o `BYPASSRLS`, y permitirle asumir únicamente `zoria_api`. La sonda ejecuta `SELECT 1` y no verifica esta membresía. Mantén las credenciales de migración exclusivamente en el entorno del proceso que ejecuta la CLI.

## 3. Preparar PostgreSQL

Para una base de desarrollo vacía, comprueba que el servidor dispone de `pgcrypto` y `vector` con HNSW. Revisa el [inventario de migraciones](05-BASE-DE-DATOS.md) y las [comprobaciones de lectura](07-PRUEBAS.md). Usa un único historial por base. Si la administra TypeORM, confirma el destino, la autorización y los permisos para crear los grupos y gestionar los objetos antes de ejecutar el siguiente comando.

```bash
npm run migration:run
```

Este comando **escribe en la base configurada**. Compila y ejecuta `typeorm migration:run -d dist/database/migration-data-source.js`. Nest no aplica migraciones al arrancar. De las cinco migraciones de TypeORM, las cuatro últimas leen los archivos 0002 a 0005 de [supabase/migrations/](../supabase/migrations/) y no admiten reversión automática.

0003 concilia el catálogo, los índices y los triggers. 0004 aplica permisos y RLS. 0005 incorpora la búsqueda vectorial y la purga de chats. Si `pg_cron` está ausente al aplicar 0005, la purga queda sin programar. Sigue la [guía de retención](05-BASE-DE-DATOS.md#retención-y-programación) y verifica el trabajo en el entorno de destino.

## 4. Arrancar y comprobar

```bash
npm run start:dev
```

En otra terminal, con el puerto predeterminado:

```bash
curl -i http://localhost:3000/api
curl -i http://localhost:3000/api/health
```

Abre [Swagger](http://localhost:3000/docs) y contrasta el resultado con [Contratos HTTP](04-CONTRATOS-API.md). Si no tienes curl, puedes abrir ambas rutas GET en el navegador.

| Comando | Qué hace |
| --- | --- |
| `npm run start` | Arranca Nest mediante la CLI |
| `npm run start:dev` | Arranca en modo observación |
| `npm run build` | Compila TypeScript de `src/` a `dist/` |
| `npm run start:prod` | Ejecuta `node dist/main` con la compilación existente |

**¿Qué es `dist/`?** Es la salida generada por el compilador. Contiene JavaScript, mapas de código y declaraciones de tipos. Se edita `src/` y se vuelve a compilar. [Git la ignora](../.gitignore) para que los cambios generados no entren en los PR.
