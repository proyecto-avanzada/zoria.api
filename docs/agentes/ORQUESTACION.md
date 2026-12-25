[Documentación](../README.md) / [Responsabilidades](RESPONSABILIDADES.md)

# Orquestación de agentes para zoria.api

El hilo principal de Codex actúa como coordinador. Los seis especialistas trabajan por encargo dentro de este repositorio. La configuración se activa al pedir orquestación o trabajo delegado. El arranque de NestJS y las peticiones de los usuarios de ZORIA siguen su flujo habitual.

## Cómo empezar

Abre la raíz de `zoria.api` en Codex. Si el hilo estaba abierto cuando se instalaron los perfiles, inicia uno nuevo para cargar las instrucciones actualizadas. Para revisar tu historia, copia este mensaje:

> Orquesta la HU-01 del issue #7 en modo análisis. Usa en paralelo architect, database y security. Revisa los criterios de docs/historias-de-usuario/HU-01.md. No edites archivos ni ejecutes migraciones. Espera todos los informes y entrégame un plan priorizado con referencias y pruebas.

Para avanzar después de revisar el plan, indica los puntos que apruebas. Por ejemplo:

> Apruebo únicamente el primer punto del plan. Orquesta su implementación. Asigna un propietario por archivo, verifica con QA y actualiza la ficha de HU-01 con la evidencia. No apliques migraciones ni despliegues.

Para revisar cambios ya hechos:

> Orquesta una revisión de HU-01 en solo lectura. Compara la rama con develop e incluye los cambios locales y archivos nuevos. Pide a architect, security y qa que revisen alcance, aislamiento y cobertura respectivamente. Ordena los hallazgos por impacto y cita archivo y línea.

## Flujo de una historia

```mermaid
flowchart TD
    A[Hilo principal · alcance y estado de Git] --> B[architect]
    A --> C[database]
    A --> D[security]
    B --> E[Hallazgos y plan consolidado]
    C --> E
    D --> E
    E --> F{Implementación aprobada}
    F -->|No| G[Entregar plan y detener cambios]
    F -->|Sí| H[Asignar archivos y dependencias]
    H --> I[database · migraciones]
    H --> J[backend · código]
    H --> K[qa · casos de prueba]
    I --> L[Integrar y verificar en serie]
    J --> L
    K --> L
    L --> M[security · revisión]
    L --> N[documentation · evidencia]
    M --> O[Coordinador · revisión final]
    N --> O
```

1. **Delimitar.** Leer [AGENTS.md](../../AGENTS.md), [dev-senior](../../.agents/skills/dev-senior.md), [contexto de ZORIA](../../.agents/skills/zoria-project-context/SKILL.md) y la [ficha de la historia](../historias-de-usuario/README.md). Comprobar rama, cambios locales y propiedad de archivos. Distinguir el trabajo preexistente del nuevo.
2. **Investigar.** Asignar preguntas independientes y un modo de solo lectura. Esperar los informes y verificar los hallazgos en el código. Para una revisión, entregar los resultados sin editar.
3. **Acordar.** Presentar pasos pequeños con criterios, archivos, dependencias, riesgos y pruebas. Aplicar solo los puntos aprobados. Si falta un contrato o cambia el alcance, elevar la decisión al hilo principal.
4. **Implementar.** Entregar listas disjuntas de archivos. Si la entidad depende de una migración, acordar primero el esquema. Si dos tareas necesitan tocar el mismo archivo, asignar un solo responsable y ejecutarlas en orden.
5. **Verificar.** Una vez integrados los cambios, QA ejecuta en serie las [verificaciones](../07-PRUEBAS.md). `npm test` vuelve a compilar. Evitar procesos concurrentes sobre `dist/`. Solicitar revisión de seguridad y documentar solo la evidencia disponible. Si cambia el código después, repetir las comprobaciones afectadas.
6. **Cerrar.** El coordinador revisa el diff, los archivos nuevos, el alcance y la trazabilidad. Debe indicar qué pasó, qué falló y qué queda sin verificar. Si un agente falla, reasignar su encargo o identificarlo como pendiente.

### Ejemplo de encargo acotado

| Campo | Ejemplo |
| --- | --- |
| Historia y criterio | HU-01, catálogo de interacciones |
| Especialista y fase | `database`, análisis |
| Pregunta | ¿Qué datos crea cada ruta de migración al instalar en una base vacía? |
| Archivos de consulta | `src/database/migrations/` y `supabase/migrations/` |
| Archivos editables | Ninguno |
| Resultado | Tabla de conteos esperados por ruta, evidencia con líneas y casos de prueba |
| Límites | Sin acceso remoto, cambios ni ejecución de SQL |

## Configuración y permisos

[.codex/config.toml](../../.codex/config.toml) habilita hasta tres subagentes simultáneos además del coordinador. Los perfiles heredan el modelo y los permisos de la sesión. Solo el coordinador delega. Cada especialista usa contexto y tokens adicionales, así que conviene elegir únicamente los roles necesarios.

El modo de lectura indicado en los perfiles es una instrucción de trabajo. Para imponer una restricción técnica, usa una sesión principal con permisos de solo lectura. La aprobación de un plan de código no implica permiso para acceder a producción, aplicar migraciones, borrar datos o desplegar.

Si el cliente no muestra los perfiles, comprueba que abriste el repositorio correcto y que Codex carga su configuración. Con la CLI instalada se puede ejecutar desde la raíz:

```bash
codex --version
codex --strict-config app-server --print-startup-config
```

El segundo comando valida la configuración de arranque. Para comprobar la delegación, utiliza el ejemplo de análisis y comprueba que el hilo principal recoge los tres informes. En la CLI puedes consultar los hilos con `/subagents`. Si un perfil no está disponible, el coordinador puede asignar sus instrucciones a un subagente genérico y debe indicarlo. Si no existe soporte de subagentes, debe avisar antes de proponer una revisión secuencial.

Referencia de uso, perfiles y permisos en la [guía oficial de subagentes de Codex](https://learn.chatgpt.com/docs/agent-configuration/subagents).
