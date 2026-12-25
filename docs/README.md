# ZORIA · Documentación del backend

`zoria.api` es el backend central de la Fase 1. Esta guía cubre el código de la rama ZR-07, el alcance previsto en la ERS v0.6 revisada y las historias del repositorio.

Nest expone `GET /api`, `GET /api/health` y Swagger en `/docs`. La [HU-01](historias-de-usuario/HU-01.md) incluye 14 entidades y cinco migraciones de TypeORM. El modelo contempla la bandeja privada de solicitudes, el catálogo de interacciones, el aislamiento por empresa mediante RLS, la búsqueda vectorial de fuentes aprobadas y la purga de chats a los 30 días.

Los endpoints del formulario, gestión y alta manual, así como autenticación, publicación y chat, quedan para sus respectivas historias. En Supabase falta verificar el despliegue, los permisos de las identidades de conexión y la ejecución programada de la purga con `pg_cron`.

| Si necesitas… | Consulta |
| --- | --- |
| Entender el producto y sus límites | [01 · Alcance del MVP](01-PRD.md) |
| Vincular una funcionalidad con sus requisitos | [02 · Requisitos y trazabilidad](02-ERS-ZORIA.md) |
| Seguir una petición y ubicar el código | [03 · Arquitectura y lógica](03-ARQUITECTURA-Y-LOGICA.md) |
| Integrar el frontend o la IA | [04 · Contratos de API](04-CONTRATOS-API.md) |
| Revisar tablas, relaciones, índices y riesgos de despliegue | [05 · Base de datos](05-BASE-DE-DATOS.md) |
| Instalar, configurar y arrancar el servidor | [06 · Desarrollo local](06-DESARROLLO-LOCAL.md) |
| Comprobar el servicio y diagnosticar fallos | [07 · Pruebas](07-PRUEBAS.md) |
| Preparar una entrega o registrar otra historia | [Historias de usuario](historias-de-usuario/README.md) |

## Trabajo con Codex

Consulta la [guía de orquestación](agentes/ORQUESTACION.md) para solicitar un análisis de la HU-01 y la [distribución de responsabilidades](agentes/RESPONSABILIDADES.md) para asignar tareas sin solapar archivos.

## Cómo mantener esta carpeta

- El código y Swagger describen lo ejecutable. La [ERS](../.agents/skills/zoria-project-context/references/zoria-specs.md) y el [contrato v1.2 revisado](../.agents/skills/zoria-project-context/references/api-contracts.md) describen el objetivo. Documenta cualquier diferencia antes de implementar un cambio de interfaz.
- Guarda cada historia en `docs/historias-de-usuario/`. Enlaza su issue, los requisitos, los archivos afectados y las pruebas. El tablero `zoria-scrum` conserva el estado del sprint.
- En el mismo PR que cambia una ruta, tabla o variable, actualiza la guía correspondiente y la evidencia de la historia. Sigue el [flujo del equipo](../README.md) y las [reglas del repositorio](../AGENTS.md).
