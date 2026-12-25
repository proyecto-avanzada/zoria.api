[Documentación](../README.md) / [Orquestación](ORQUESTACION.md)

# Responsabilidades y propiedad de archivos

El [hilo coordinador](../../AGENTS.md) interpreta el encargo, verifica la historia, asigna tareas y responde al usuario. Conserva las decisiones sobre contratos, archivos compartidos, permisos e integración. Cada perfil tiene instrucciones propias y recibe el contexto específico de la tarea.

| Perfil | Función | Escritura tras aprobar el plan | Entrega |
| --- | --- | --- | --- |
| [architect](../../.codex/agents/architect.toml) | Revisar ERS, contrato, dependencias y flujo | Solo lectura | Criterios, brechas y orden de trabajo |
| [database](../../.codex/agents/database.toml) | Contrastar SQL, TypeORM, pgvector y restricciones | Migraciones asignadas en `src/database/migrations/` | Impacto sobre datos, reversibilidad y pruebas propuestas |
| [backend](../../.codex/agents/backend.toml) | Implementar NestJS y el mapeo TypeORM | Archivos de aplicación y entidades expresamente asignados | Cambios de comportamiento, dependencias y riesgos |
| [security](../../.codex/agents/security.toml) | Revisar controles defensivos, roles, privacidad y separación de empresas | Solo lectura | Hallazgos por impacto y casos de aislamiento |
| [qa](../../.codex/agents/qa.toml) | Contrastar criterios y cobertura, ejecutar las verificaciones | Tests asignados y salida de compilación durante su turno | Comando, entorno, resultado y limitaciones |
| [documentation](../../.codex/agents/documentation.toml) | Mantener guías, referencias e historia | Documentos asignados de la HU | Enlaces comprobados y evidencia por criterio |

## Reglas de coordinación

- La propiedad definida por la historia prevalece sobre las áreas generales de la tabla. Un encargo de análisis nunca habilita ediciones.
- No modificar en paralelo los mismos archivos. Reservar los manifiestos, el lockfile y la configuración común a un único responsable designado por el coordinador.
- Comunicar una discrepancia con el [contrato](../04-CONTRATOS-API.md) antes de crear campos, métodos o códigos de respuesta.
- Omitir credenciales y datos personales en los informes. Diferenciar inspección estática, simulaciones, pruebas locales y verificaciones en destino.
- Los especialistas informan al coordinador. El coordinador resuelve contradicciones consultando la fuente y comunica al usuario las decisiones pendientes.

## Formato de entrega de cada especialista

| Campo | Contenido |
| --- | --- |
| Criterio | Identificador de la HU y resultado que debía comprobar |
| Hallazgo | Comportamiento observado y referencia `archivo:línea` |
| Impacto | Consecuencia y prioridad para la historia |
| Cambios | Archivos que editó o indicación de solo lectura |
| Verificación | Comando, resultado y entorno, o «sin ejecutar» |
| Pendiente | Dependencia, decisión o prueba faltante |
