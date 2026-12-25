# Guía Completa para Developers — Zoria

Manual operativo oficial para trabajar en **`zoria.api`** (Backend — Nest.js + Supabase), **`zoria.web`** (Frontend — React + Vite) y **`zoria.ai`** (Microservicio IA / RAG — Python + FastAPI + Google Gemini), coordinados bajo **Scrum** en el tablero **`zoria-scrum`**.

---

## Documentación del backend

- [Índice de documentación](docs/README.md) · [Instalación y entorno](docs/06-DESARROLLO-LOCAL.md) · [Pruebas](docs/07-PRUEBAS.md)
- [Arquitectura](docs/03-ARQUITECTURA-Y-LOGICA.md) · [Contratos HTTP](docs/04-CONTRATOS-API.md) · [Base de datos y diferencias entre migraciones](docs/05-BASE-DE-DATOS.md)
- [Historias de usuario del backend](docs/historias-de-usuario/README.md) · [Plantilla para nuevas historias](docs/historias-de-usuario/PLANTILLA.md)
- [Orquestación de agentes en Codex](docs/agentes/ORQUESTACION.md) · [Roles y responsabilidades](docs/agentes/RESPONSABILIDADES.md)

## 0. Contexto del proyecto Zoria (ERS v0.6 revisada)

**Zoria** es una plataforma multi-tenant que provee a las empresas una **representante virtual inteligente** (avatar completo en pantalla + chat con RAG) conectada a una base de conocimiento validada por IA y una API unificada (`zoria.api`) que orquesta la web (`zoria.web`) y el servicio de IA (`zoria.ai`).

- **Alcance Fase 1 (MVP actual):**
  - **Superficies de `zoria.web` (React + Vite).** Formulario público, bandeja privada de ZORIA, panel administrativo privado (`/admin/*`), página pública dedicada (`/z/:slug`) con avatar completo en pantalla, y widget embebible aislado (`iframe` vía `/embed.js` hacia `/widget/:widgetKey`).
  - **Onboarding guiado por IA (`RF-09`):** Entrevista corporativa inicial (info general, misión, visión, quiénes son, equipo/roles y operación).
  - **Avatar híbrido (`RF-02`, `RF-10`):** Subir avatar propio, elegir plantilla animada sugerida por IA o generar imagen 2D con Gemini, con 3 estados (`espera` → `procesando` → `respondiendo`).
  - **Validación y aprobación automática por IA (`RF-04`, `RN-03`):** PDFs (`<= 10 MB`, texto seleccionable sin OCR), texto plano, FAQs y consolidado de onboarding evaluados por `zoria.ai` (`approved` o `rejected` con motivo explícito; eliminación/desactivación por el admin).
  - **Motor RAG estricto + Anti-abuso (`RF-01`, `RF-03`, `RN-01`, `RN-02`, `RN-06`):** Responde solo sobre la empresa con fuentes `approved`, **1 consulta por vez** por sesión, *rate limiting* y abstención obligatoria mostrando **canales de contacto configurados**.
  - **Roles, branding y multi-tenancy (`RF-05`, `RF-06`, `RN-04`, `RN-05`, `RNF-03`):** 1 `company_admin` por empresa + `super_admin` de plataforma, aislamiento estricto por `tenant_id` en BD e índices vectoriales, e idempotencia en operaciones críticas (`Idempotency-Key`).
  - **Solicitud y alta manual (`RF-06`, `RF-11`, `RN-07`)**. La empresa envía un formulario. El equipo ZORIA lo recibe en una bandeja privada, contacta y se reúne con la empresa. Solo tras su aceptación un `super_admin` crea la empresa y habilita el acceso de su `company_admin`.
  - **Configuración y publicación (`RF-12`, `RN-08`)**. Se mantienen las interacciones, la voz y BYOK opcional. Publicar exige una empresa no suspendida, un contacto y una fuente aprobada. El widget requiere un origen autorizado.
- **Fase 2 (`RF-07`)**. App móvil en modo presentación y *lip-sync* biomecánico avanzado.
- **Fuera de alcance en Fase 1**. Diapositivas o fichas en app móvil, canales de terceros (WhatsApp, redes sociales), integraciones nativas CRM/ERP y OCR.

### Desarrollo local de `zoria.api`

Con Node.js 22.13+ y npm, ejecuta `npm ci`, `npm run lint` y `npm test`. Para configurar PostgreSQL y arrancar Nest, sigue la [guía de desarrollo local](docs/06-DESARROLLO-LOCAL.md). Antes de aplicar migraciones, consulta las [diferencias entre TypeORM y el SQL de Supabase](docs/05-BASE-DE-DATOS.md).

---

## Tabla de contenidos
0. [Contexto del proyecto Zoria (ERS v0.6 revisada)](#0-contexto-del-proyecto-zoria-ers-v06-revisada)
1. [Reglas de oro del equipo](#1-reglas-de-oro-del-equipo)
2. [Manejo del tablero (`zoria-scrum`) y orden para agregar tareas](#2-manejo-del-tablero-zoria-scrum-y-orden-para-agregar-tareas)
3. [Estrategia de ramas](#3-estrategia-de-ramas)
4. [Guía de commits (*Conventional Commits*)](#4-guía-de-commits-conventional-commits)
5. [Flujo diario paso a paso (con comandos Git)](#5-flujo-diario-paso-a-paso-con-comandos-git)
6. [Guía completa de Pull Requests (PR) y Code Review](#6-guía-completa-de-pull-requests-pr-y-code-review)
7. [Coordinación Backend (`zoria.api`) ↔ IA (`zoria.ai`) ↔ Frontend (`zoria.web`)](#7-coordinación-backend-zoriaapi--ia-zoriaai--frontend-zoriaweb)
8. [Reporte y corrección de bugs](#8-reporte-y-corrección-de-bugs)
9. [Comandos Git útiles para el día a día](#9-comandos-git-útiles-para-el-día-a-día)
10. [Checklist obligatorio antes de abrir un PR](#10-checklist-obligatorio-antes-de-abrir-un-pr)

---

## 1. Reglas de oro del equipo

1. **Contribución individual trazable en Git:** Todos tus commits deben salir desde tu propia cuenta de GitHub. No envíes código por chat ni subas avances hechos por otro compañero bajo tu usuario; la actividad individual en Git impacta directamente la evaluación.
2. **Prohibido trabajar directo en `main` o `develop`:** Ambas ramas están protegidas. Todo cambio entra únicamente mediante una rama de trabajo y un **Pull Request (PR)** revisado.
3. **Nunca apruebes ni fusiones tu propio PR:** Todo PR hacia `develop` requiere **al menos 2 aprobaciones** de otros integrantes del equipo (tu par técnico + un segundo revisor elegido por el Scrum Master). *(El Scrum Master conserva permiso administrativo de bypass para destrabar merges cuando corresponda).*
4. **Cero secretos en el repositorio:** Nunca subas archivos `.env` reales, credenciales de Supabase, API keys de Gemini/LLM, `INTERNAL_API_KEY`, llaves privadas de widget ni secretos JWT. Si agregas una variable nueva, documenta únicamente el nombre en `.env.example`.
5. **Uso responsable y transparente de IA:** Puedes usar herramientas de IA para agilizar, investigar o depurar, pero **debes entender, explicar, modificar y defender cada línea de código** que entregues.
6. **Cierre estricto antes de sustentaciones:** El último commit en todos los repositorios debe hacerse **como máximo 2 horas antes** del inicio del cronograma general de sustentaciones. Cualquier commit posterior genera una penalización de **20 puntos**.

---

## 2. Manejo del tablero (`zoria-scrum`) y orden para agregar tareas

Trabajamos con **un solo tablero** (`zoria-scrum` en GitHub Projects) para los tres repositorios (`zoria.api`, `zoria.web` y `zoria.ai`). Mantener tus tarjetas actualizadas es parte de tu trabajo diario.

### Qué significa cada columna y cuándo mover tu tarjeta

| Orden | Columna | Significado | Quién la mueve |
| :---: | :--- | :--- | :--- |
| **1** | **`Backlog`** | Tareas creadas y refinadas pendientes de entrar al sprint actual. | Entra aquí al crear el Issue. |
| **2** | **`Ready`** | Tareas del sprint actual que cumplen *Definition of Ready* y están listas para tomarse. | Se mueven en la Sprint Planning / Refinamiento. |
| **3** | **`In progress`** | Tareas en las que estás programando en este momento. | **Tú** la mueves aquí justo antes de crear tu rama. *(Máximo 1 o 2 tareas activas a la vez).* |
| **4** | **`In review`** | Tareas con Pull Request abierto hacia `develop` esperando revisión. | **Se mueve sola** si la automatización del Project está activa al vincular el PR con `Closes #<id>`; si no, muévela manualmente al abrir el PR. |
| **5** | **`QA / Testing`** | PR aprobado y fusionado en `develop`; pendiente validar el flujo integrado. *(Nota: el Issue sigue abierto porque GitHub solo autocierra al mergear a `main`).* | **Tú** (o el workflow de PR merged del Project) la mueves tras fusionar en `develop` para probarla. |
| **6** | **`Done`** | Cumple el 100 % de los criterios de aceptación y está probada en `develop`. | **Tú** la mueves aquí al marcar todos los checkboxes del Issue y el Project cerrará el Issue automáticamente (o lo cierras manualmente si no se cerró). |

### 2.1 Orden correcto para crear y agregar tareas nuevas
Sigue este orden cada vez que vayas a registrar una tarea o bug en **`zoria-scrum`**:

1. **Identifica el origen en la ERS v0.6 revisada:** Ubica el requisito (`RF-01`..`RF-12`) o regla (`RN-01`..`RN-08`) de Fase 1 (MVP) al que aporta la tarea.
2. **Elige el repositorio correcto:**
   - Endpoints REST, BD/Supabase, auth JWT, CORS, idempotencias, métricas, orquestación → **`zoria.api`**.
   - Vistas **React + Vite**, chat UI, avatar completo, panel admin, widget `/embed.js` + `iframe` → **`zoria.web`**.
   - FastAPI, onboarding IA, validación/vectorización de conocimiento, motor RAG + Gemini, generación de avatar → **`zoria.ai`**.
   - *(Si una funcionalidad cruza repositorios, deja escrita la dependencia entre Issues, ej. `Depende de zoria.api#12`).*
3. **Formato del Issue:**
   - Para tareas o historias nuevas, abre un **Issue normal** en GitHub con título claro, objetivo y criterios de aceptación.
   - Para errores detectados en local o en `QA / Testing`, usa la plantilla **`Reporte de Bug`** (`.github/ISSUE_TEMPLATE/bug_report.yml`).
4. **Completa el Issue antes de guardarlo:**
   - Título claro, descripción, **criterios de aceptación en checkboxes (`- [ ]`)** y, si cruza servicios, referencia al contrato de API.
   - Verifica que en la barra lateral quede seleccionado el proyecto **`zoria-scrum`** (los Issues en `zoria.api` entran automáticamente; en `zoria.web` y `zoria.ai` selecciona `zoria-scrum` en `Projects` si no se agregó solo) y asigna las etiquetas correspondientes.
5. **Pasa de `Backlog` a `Ready` (*Definition of Ready — DoR*):**
   - Una tarjeta solo puede moverse a **`Ready`** si tiene criterios de aceptación claros, sin bloqueos abiertos y con contrato de API definido (cuando aplique).
6. **Toma la tarea (`Ready` → `In progress`):**
   - Antes de escribir código, verifica estar asignado en **`Assignees`**, mueve la tarjeta a **`In progress`** y crea tu rama desde `develop`.

### 2.2 Etiquetas recomendadas en los repositorios
- **Activas por defecto en GitHub:** `bug`, `enhancement`, `documentation`, `accessibility`.
- **Etiquetas del equipo:** `feat`, `chore`, `refactor`, `test`, `qa`, `blocked`, `backend`, `frontend`, `ia-rag`, `fase-1`, `fase-2`.

---

## 3. Estrategia de ramas

Los tres repositorios (`zoria.api`, `zoria.web` y `zoria.ai`) manejan exactamente la misma jerarquía:

```text
main                                    ← Producción (despliegue público en Cloud). PROTEGIDA.
 └── develop                            ← Integración del equipo. PROTEGIDA.
      ├── feat/zr-<id>-<descripcion>    ← Nueva funcionalidad
      ├── fix/zr-<id>-<descripcion>     ← Corrección de bug
      ├── refactor/zr-<id>-<descripcion>← Mejora interna sin cambiar comportamiento
      ├── test/zr-<id>-<descripcion>    ← Pruebas unitarias o de integración
      ├── docs/zr-<id>-<descripcion>    ← Documentación
      └── chore/zr-<id>-<descripcion>   ← Configuración, librerías o mantenimiento
```

### Reglas de nombrado de ramas
- Usa siempre **minúsculas**, **sin tildes**, **sin espacios** (separa con guiones `-`).
- Incluye siempre el número de Issue (`<id>`).
- **Ejemplos correctos:**
  - `feat/zr-12-chat-rag-empresa`
  - `fix/zr-19-validar-dominio-widget`
  - `refactor/zr-24-servicio-embeddings`
  - `chore/zr-03-configurar-supabase`

---

## 4. Guía de commits (*Conventional Commits*)

Hacemos **commits pequeños, frecuentes y descriptivos** (un commit por cada avance lógico, no un mega-commit al final del día).

### Formato obligatorio
```text
<tipo>(<modulo>): <descripción corta en imperativo> #<id-issue>
```

### Tipos de commit permitidos

| Tipo | Cuándo usarlo | Ejemplo en `zoria.api` / `zoria.web` / `zoria.ai` |
| :--- | :--- | :--- |
| **`feat`** | Nueva funcionalidad o módulo para el usuario. | `feat(rag): add tenant-scoped query endpoint with strict abstention #12` |
| **`fix`** | Corrección de un error o bug. | `fix(widget): reject initialization from unauthorized origin #19` |
| **`refactor`** | Mejora de código interno sin agregar funciones ni arreglar bugs. | `refactor(knowledge): extract pdf text chunker to service #24` |
| **`style`** | Cambios visuales/formato que no afectan la lógica (CSS, indentación, espacios). | `style(avatar): adjust idle and responding states on mobile #15` |
| **`docs`** | Cambios en documentación (`README.md`, contratos de API, comentarios). | `docs(api): document widget config and chat payload #08` |
| **`test`** | Creación o ajuste de pruebas unitarias o de integración. | `test(knowledge): add unit tests for rejected vs approved retrieval #22` |
| **`chore`** | Configuración, instalación de dependencias, `.env.example`, linters. | `chore(deps): install class-validator and class-transformer #02` |
| **`perf`** | Mejora específica de rendimiento o consultas. | `perf(rag): add tenant_id filter index on vector search #30` |

### Qué NO hacer en tus commits
- ❌ `git commit -m "cambios"`
- ❌ `git commit -m "avance del dia"`
- ❌ `git commit -m "arreglado"`
- ❌ `git commit -m "final final ahora si"`

---

## 5. Flujo diario paso a paso (con comandos Git)

### Paso 1: Tomar tu tarea en el tablero
Entra a **`zoria-scrum`**, toma tu tarjeta asignada en **`Ready`** (verificando que tú estés en `Assignees`) y muévela a **`In progress`**.

### Paso 2: Actualizar `develop` y crear tu rama
Nunca crees una rama desde `main` ni desde otra rama `feat/...` sin acuerdo previo. Haz siempre esto:

```bash
# 1. Asegúrate de estar en develop
git checkout develop

# 2. Descarga lo último aprobado por el equipo
git pull origin develop

# 3. Crea y muévete a tu rama de trabajo con el ID del Issue
git checkout -b feat/zr-12-chat-rag-empresa
```

### Paso 3: Desarrollar cumpliendo estándares técnicos
- **En `zoria.api` (Nest.js + Supabase):**
  - Respeta la arquitectura modular del equipo: mantén separada la lógica de negocio de los controladores y del acceso a datos.
  - Valida todas las entradas (DTOs), aplica `Idempotency-Key` y transacciones atómicas en operaciones críticas, exige `tenant_id` del JWT en el 100 % de consultas (`RN-04`, `RNF-03`), valida dominios con `widgetSessionToken` (`RN-05`) y aplica bloqueo de 1 consulta por vez + *rate limit* (`RN-06`).
  - Comunica con `zoria.ai` mediante `X-Internal-Key` y timeout máximo de `12 s` con *fallback* a canales de contacto (`RN-02`, `RNF-06`).
- **En `zoria.ai` (Python + FastAPI + Gemini):**
  - Protege todo `/internal/*` con `X-Internal-Key` y exige `tenant_id` explícito en cada operación.
  - Valida y aprueba/rechaza fuentes automáticamente (detectando PDFs escaneados sin texto e intentos de *prompt injection*, `RN-03`), fija `output_dimensionality = 768` en embeddings y aplica *scope guard* + abstención estricta en RAG (`RN-01`, `RN-02`).
- **En `zoria.web` (React + Vite):**
  - Diseño **responsive** (móvil y escritorio) compatible con las últimas 2 versiones estables de Chrome, Edge, Firefox y Safari (`RNF-04`).
  - Separa el formulario público, la bandeja de plataforma y las superficies `/admin/*`, `/z/:slug`, `/widget/:widgetKey`. Renderiza el avatar completo con estados (`espera`, `procesando`, `respondiendo`), deshabilita envíos paralelos hasta recibir respuesta (`RN-06`) y compila `/embed.js` ligero para `iframe` aislado (`RF-08`).

### Paso 4: Guardar tus avances con commits atómicos
```bash
# Revisa qué archivos modificaste (verifica que no vaya ningún .env)
git status

# Agrega los archivos de tu cambio
git add .

# Haz commit siguiendo Conventional Commits
git commit -m "feat(chat): add input validation and message submit handler #12"
```

### Paso 5: Sincronizar con `develop` y resolver conflictos (antes de subir)
Mientras trabajabas, otros compañeros pudieron fusionar cambios en `develop`. Tráelos a tu rama para resolver cualquier conflicto localmente:

```bash
git fetch origin
git merge origin/develop
```
- **Si no hay conflictos:** continúa al Paso 6.
- **Si hay conflictos:** VS Code te marcará los archivos en conflicto. Elige el código correcto, prueba que el proyecto siga compilando sin errores y cierra el merge:
  ```bash
  git add .
  git commit -m "chore: resolve merge conflicts with develop #12"
  ```

### Paso 6: Subir tu rama a GitHub
```bash
git push -u origin feat/zr-12-chat-rag-empresa
```

---

## 6. Guía completa de Pull Requests (PR) y Code Review

### 6.1 Cómo abrir un Pull Request correctamente
1. Entra a GitHub en el repositorio correspondiente (`zoria.api`, `zoria.web` o `zoria.ai`) y haz clic en el banner **`Compare & pull request`**.
2. **Verifica las ramas arriba:**
   - `base:` **`develop`** (¡NUNCA `main` para tareas diarias!)
   - `compare:` tu rama (`feat/zr-12-...`)
3. **Título del PR:** usa formato Conventional Commits (ej. `feat(rag): endpoint de consulta con aislamiento multi-tenant`).
4. **Descripción del PR:** GitHub cargará automáticamente `.github/pull_request_template.md`. Completa la plantilla y escribe obligatoriamente **`Closes #<id>`** (ej. `Closes #12`) para vincular el Issue con el PR y activar **`In review`** en `zoria-scrum`.
5. **Revisores (`Reviewers`):** la rama `develop` exige **2 aprobaciones**; asigna a tu par técnico y coordina con el **Scrum Master** quién será el **2do revisor** (o si el Scrum Master aplicará su bypass administrativo).

### 6.2 Plantilla de descripción del PR (`.github/pull_request_template.md`)
```markdown
## Descripción
<!-- Qué implementaste o corregiste y por qué -->

## Issue relacionado
Closes #<numero-del-issue>

## Tipo de cambio
- [ ] Nueva funcionalidad (`feat`)
- [ ] Corrección de bug (`fix`)
- [ ] Refactorización (`refactor`)
- [ ] Pruebas (`test`)
- [ ] Documentación / Configuración (`docs` / `chore`)

## Cómo probarlo
1. Levantar el proyecto (`npm run start:dev` en `zoria.api` / `npm run dev` en `zoria.web` / `uvicorn app.main:app --reload` en `zoria.ai`).
2. Ir a la ruta/endpoint `...`
3. Ejecutar `...` y verificar que `...`

## Checklist de calidad
- [ ] La rama base del PR es `develop` (nunca `main`, salvo release).
- [ ] El proyecto compila y corre sin errores en local.
- [ ] No expone `.env`, credenciales, tokens ni `console.log` / `print` de depuración.
- [ ] Si aplica a datos o RAG, mantiene aislamiento estricto por `tenant_id`.

## Evidencia (captura de pantalla o respuesta JSON)
<!-- Pega aquí una imagen de la interfaz o el resultado de Postman/Thunder Client -->
```

### 6.3 Si eres el Revisor (cómo hacer un buen Code Review)
Cuando te asignen un PR:
1. Abre la pestaña **`Files changed`** y lee todos los archivos modificados.
2. Verifica estos 6 puntos:
   - Cumple todos los criterios de aceptación del Issue vinculado.
   - Respeta la arquitectura del proyecto (no hay lógica de negocio en controladores ni llamadas desordenadas en componentes) y mantiene aislamiento por `tenant_id`.
   - Tiene validaciones de entrada, idempotencia donde aplica y manejo de errores.
   - **No** expone archivos `.env`, tokens, contraseñas ni API keys.
   - **No** deja `console.log` / `print` de depuración, código comentado innecesario ni archivos basura.
   - El cambio no rompe funcionalidades existentes.
3. Haz clic en **`Review changes`** (arriba a la derecha) y elige una opción:
   - **`Approve`:** Todo está limpio y listo para integrarse.
   - **`Request changes`:** Hay errores, faltan validaciones o no cumple algún criterio. Deja comentarios específicos en las líneas exactas explicando qué ajustar.
   - **`Comment`:** Sugerencias menores o preguntas que no bloquean el merge.

### 6.4 Si te piden cambios (`Request changes`)
No cierres el PR ni crees una rama nueva. Simplemente:
```bash
# Haz las correcciones en tu misma rama local
git add .
git commit -m "fix(rag): enforce approved-only source filter per tenant #12"
git push
```
El PR se actualiza automáticamente. Responde los comentarios y vuelve a pedir revisión (ícono de recargar junto al nombre del revisor).

### 6.5 Merge a `develop`, limpieza y paso a `Done`
1. Cuando tu PR tenga las **2 aprobaciones** requeridas (o aprobación del Scrum Master) y cero conflictos, haz clic en **`Merge pull request`** hacia `develop`.
2. Inmediatamente después, haz clic en **`Delete branch`** en GitHub para mantener limpio el repositorio.
3. En tu máquina local, vuelve a `develop`, actualiza y borra tu rama local:
   ```bash
   git checkout develop
   git pull origin develop
   git branch -d feat/zr-12-chat-rag-empresa
   ```
4. En **`zoria-scrum`**, verifica que la tarjeta pase a **`QA / Testing`** y prueba la funcionalidad integrada (conectando `zoria.web`, `zoria.api`, `zoria.ai` y Supabase).
5. Cuando verifiques que cumple todos los criterios de aceptación, marca los checkboxes del Issue y mueve la tarjeta a **`Done`** (el workflow del tablero cerrará el Issue automáticamente; si no lo cierra, ciérralo manualmente).

### 6.6 Paso de `develop` a `main` (Release / Fin de Sprint)
Cuando las funcionalidades del sprint o bloque estén completas y validadas en **`Done`** sobre `develop`:
1. El Scrum Master o un responsable designado abre un PR con `base: main` ← `compare: develop` (título `chore(release): merge develop into main`).
2. Se revisa y se fusiona en `main` para despliegue a producción. *(Nunca borrar la rama `develop` al hacer este merge).*

---

## 7. Coordinación Backend (`zoria.api`) ↔ IA (`zoria.ai`) ↔ Frontend (`zoria.web`)

Para avanzar en paralelo sin bloquear a otros frentes:
1. **Contrato de API primero:** Antes de programar una funcionalidad entre servicios, revisen los [contratos de API](docs/04-CONTRATOS-API.md) y acuerden cualquier ajuste en los comentarios del Issue:
   - Método HTTP y ruta (ej. `POST /api/public/chat/query` o `POST /internal/knowledge/validate-and-index`)
   - JSON de entrada (`body` / `params` / `query`) y headers requeridos (`Authorization`, `X-Internal-Key`, `X-Widget-Session`, `Idempotency-Key`)
   - JSON de respuesta exitosa (`200`/`201`) y errores (`400`/`401`/`403`/`404`/`409`/`422`/`429`)
2. **Trabajo en paralelo:** Frontend avanza construyendo la UI (React + Vite) con datos *mock* mientras Backend e IA construyen los endpoints y la lógica RAG.
3. **Integración inmediata:** Apenas los PRs entran en `develop`, conectan los servicios reales y validan juntos el flujo completo en `QA / Testing`.

---

## 8. Reporte y corrección de bugs

Si encuentras un error probando en local o en `QA / Testing`:
1. Crea un **Issue** en el repositorio donde ocurre el fallo (`zoria.api`, `zoria.web` o `zoria.ai`) usando la plantilla **`Reporte de Bug`** (`.github/ISSUE_TEMPLATE/bug_report.yml`) y la etiqueta **`bug`**.
   - Verifica que quede agregado a **`zoria-scrum`**.
2. Incluye: **pasos para reproducirlo**, **comportamiento esperado**, **comportamiento actual**, captura o log del error y requisito relacionado.
3. Para corregirlo, sigue el flujo normal creando una rama `fix/zr-<id>-<descripcion>` desde `develop` y abriendo su PR con `Closes #<id>`.

---

## 9. Comandos Git útiles para el día a día

```bash
# Ver en qué rama estás y qué archivos cambiaste
git status

# Guardar cambios sin terminar temporalmente para cambiar de rama
git stash
git stash pop   # Para recuperarlos después

# Ver los últimos 5 commits de forma compacta
git log --oneline -n 5

# Corregir el mensaje de tu último commit (antes de hacer push)
git commit --amend -m "feat(modulo): mensaje corregido #12"

# Descartar cambios locales en un archivo específico (¡cuidado, no se recupera!)
git checkout -- ruta/del/archivo.ts
```

---

## 10. Checklist obligatorio antes de abrir un PR

- [ ] Mi tarjeta está en `In progress` y asignada a mí en `zoria-scrum`.
- [ ] Mi rama salió de `develop` actualizado y el PR apunta a **`develop`**.
- [ ] El proyecto compila y corre sin errores en local (`npm run start:dev` / `npm run dev` / `uvicorn app.main:app --reload`).
- [ ] Incluí **`Closes #<id>`** en la descripción del PR.
- [ ] Mis commits siguen *Conventional Commits* y tienen mi autoría.
- [ ] No subí archivos `.env`, credenciales, `console.log` / `print` innecesarios ni código muerto.
- [ ] Asigné a los **2 revisores** requeridos en `Reviewers` (o coordiné con el Scrum Master).
- [ ] Entiendo al 100 % el código que estoy subiendo y puedo explicarlo en sustentación.
