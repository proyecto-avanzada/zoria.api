[Documentación](../README.md) / Historias de usuario

# Historias de usuario del backend

Esta carpeta contiene las fichas técnicas de las historias documentadas en `zoria.api`. El issue de GitHub conserva los criterios acordados y el tablero `zoria-scrum` indica el estado del sprint.

| Historia | Issue | Alcance | Evidencia disponible |
| --- | --- | --- | --- |
| [HU-01 · Base de datos y arranque de NestJS](HU-01.md) | [#7](https://github.com/proyecto-avanzada/zoria.api/issues/7) | Supabase, PostgreSQL, pgvector, TypeORM, NestJS y salud | Validación local completada. Despliegue en Supabase pendiente de verificar |

## Incorporar otra historia

1. Copia [PLANTILLA.md](PLANTILLA.md) a `HU-<número>.md` con el identificador asignado en el issue. El número de historia puede ser distinto del número de issue.
2. Indica el alcance, propiedad de archivos y dependencias. Enlaza los [requisitos](../02-ERS-ZORIA.md) y [contratos](../04-CONTRATOS-API.md) que correspondan.
3. Conserva los criterios originales y distingue los resultados locales de la verificación en el entorno de destino. Registra evidencia sin secretos ni datos de visitantes.
4. Añade la ficha a la tabla y actualízala en el PR correspondiente. Sigue el [flujo del equipo](../../README.md).
