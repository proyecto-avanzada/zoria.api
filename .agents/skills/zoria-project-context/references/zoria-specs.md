# Especificación de Requisitos de Software (ERS) — ZORIA

**Representante virtual inteligente para empresas**  
**Revisión local de la ERS v0.6** · Alta asistida por el equipo ZORIA. El flujo sustituye el autorregistro y las suscripciones. Las rutas nuevas están en propuesta.

---

## 1. Propósito, stack y roles

### Stack tecnológico oficial
- **Frontend (`zoria.web`):** React + Vite + TypeScript (formulario de interés, bandeja privada de plataforma y superficies aisladas para empresa y visitantes en `/admin/*`, `/z/:slug`, `/widget/:widgetKey` + `/embed.js`).
- **Backend Central (`zoria.api`):** Nest.js + TypeScript + **TypeORM** + Supabase (PostgreSQL + `pgvector` + Storage).
- **Microservicio de IA (`zoria.ai`):** Python + FastAPI + Google Gemini API (LLM, Embeddings, Imagen 2D y Voz/TTS).

### Roles del sistema
* **Empresa interesada.** Envía una solicitud pública sin cuenta y acepta o declina tras la reunión con ZORIA.
* **Visitante / Cliente:** Usuario final anónimo en `/z/:slug` o widget embebido.
* **Administrador de empresa (`company_admin`):** Usuario único por empresa que configura datos corporativos, API propia opcional (`BYOK`), onboarding, conocimiento, avatar, catálogo de interacciones y dominios del widget.
* **Super Administrador (`super_admin`):** Miembro del equipo ZORIA que gestiona la bandeja privada y da de alta empresas tras su aceptación. Responsable de soporte, auditoría, métricas globales y control operativo.
* **Empresario / Rep. Comercial (Fase 2):** Usuario autenticado en la app móvil en modo kiosco.

---

## 2. Reglas de negocio y restricciones

* **RN-01 — Fundamentación estricta y límite temático (*Scope Guard*):** ZORIA responde únicamente preguntas sobre la empresa asignada y fundamentadas exclusivamente en sus fuentes aprobadas.
* **RN-02 — Abstención obligatoria y derivación:** Si no hay respaldo en fuentes aprobadas o la pregunta sale del ámbito de la empresa, ZORIA se abstiene y muestra los **canales de contacto obligatorios** configurados.
* **RN-03 — Validación y aprobación automática por IA:** Toda fuente (onboarding, PDF, texto, FAQ) es evaluada por `zoria.ai` antes de indexarse. Válida → `approved` (indexada); ilegible/escaneada/maliciosa → `rejected` con motivo explícito. El `company_admin` puede deshabilitar o eliminar fuentes en cualquier momento.
* **RN-04 — Aislamiento multi-tenant:** Ningún documento, vector, clave API propia (`BYOK`), configuración o métrica de una empresa puede ser accesible desde otra organización.
* **RN-05 — Widget.** Solo se permite la publicación de empresas no suspendidas con un contacto y una fuente aprobada. El widget requiere además un origen real autorizado y activo.
* **RN-06 — Procesamiento y antiabuso.** Una consulta por sesión a la vez y límites técnicos de frecuencia.
* **RN-07 — Alta asistida.** La solicitud pública llega a una bandeja exclusiva de `super_admin`. ZORIA contacta, celebra la reunión y registra la decisión de la empresa. Solo tras su aceptación, un superadministrador crea manualmente la empresa y su administrador. La recepción o aceptación por sí sola nunca genera acceso.
* **RN-08 — Configuración.** Se conserva Gemini de plataforma o BYOK cifrada. La empresa puede elegir interacciones del catálogo y voces disponibles. Se mantienen las validaciones técnicas y de seguridad.
* **REST-01 — API unificada.** `zoria.api` centraliza autenticación, autorización y reglas de negocio. Delega la IA a `zoria.ai` mediante `X-Internal-Key`.

---

## 3. Requisitos funcionales

| ID | Título | Prioridad | Fase | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **RF-01** | Chat textual síncrono (1 consulta por vez) | Must | Fase 1 | Aprobado |
| **RF-02** | Avatar completo con catálogo de interacciones alegres | Must | Fase 1 | Aprobado |
| **RF-03** | Motor RAG estricto, scope guard y abstención | Must | Fase 1 | Aprobado |
| **RF-04** | Gestión de conocimiento con validación/aprobación IA | Must | Fase 1 | Aprobado |
| **RF-05** | Identidad visual y canales de contacto obligatorios | Must | Fase 1 | Aprobado |
| **RF-06** | Alta manual e invitación, JWT (`company_admin`/`super_admin`) y aislamiento | Must | Fase 1 | Aprobado |
| **RF-07** | App móvil de presentación + *lip-sync* biomecánico avanzado | Could | Fase 2 | Planificado |
| **RF-08** | Widget embebible aislado (`iframe`) con dominios autorizados | Must | Fase 1 | Aprobado |
| **RF-09** | Onboarding corporativo guiado por IA | Must | Fase 1 | Aprobado |
| **RF-10** | Creación/selección híbrida de 1 avatar por empresa con control de regeneraciones | Should | Fase 1 | Aprobado |
| **RF-11** | Formulario de interés, bandeja privada, seguimiento y aceptación | Must | Fase 1 | Aprobado |
| **RF-12** | Selección de voces disponibles para la IA | Should | Fase 1 | Aprobado |

### Criterios clave de requisitos actualizados

- **RF-02 (Catálogo de interacciones alegres e interactivas):**
  - El sistema provee 3 estados base obligatorios (`espera_viva`, `procesando`, `respondiendo`) más un **catálogo de 12 interacciones alegres y expresivas** (`saludo_entusiasta`, `celebracion_logro`, `guino_complice`, `asentimiento_amable`, `sorpresa_positiva`, `invitacion_contacto`, `pensativo_curioso`, `corazon_agradecimiento`, `apoyo_empatico`, `presentacion_marca`, `despedida_alegre`, `micro_reaccion_hover`).
  - Cada empresa selecciona sus opciones del catálogo. La IA solo devuelve una interacción habilitada para la empresa.
- **RF-06 y RF-11.** El formulario público valida contacto, CAPTCHA y frecuencia. No solicita contraseña ni admite privilegios. El equipo valida nombre, NIT/RUC, web, slug, país, sector, teléfono y administrador con correo corporativo antes del alta. Empresa, administrador y vínculo con la solicitud se confirman juntos o se revierten juntos. El cliente activa su acceso privado. La empresa inicia sin publicar.
- **RF-12.** Solo se admite un perfil de voz válido entre los configurados. Se conserva la respuesta de texto.

---

## 4. Requisitos no funcionales

* **RNF-01 — Rendimiento:** Primera respuesta textual + RAG en `p95 < 3 s` bajo 100 usuarios concurrentes.
* **RNF-02 — Disponibilidad:** Objetivo mensual `>= 99.5 %` monitoreado por `/api/health` y `/health`.
* **RNF-03 — Seguridad, BYOK y multi-tenancy:** Contraseñas con `argon2`/`bcrypt`; `tenant_id` validado en 100 % de queries y RPC; API keys `byok` cifradas con **AES-256-GCM** y jamás expuestas en respuestas GET ni logs; CAPTCHA + *rate limit* en el formulario; `X-Internal-Key` entre API e IA; `widgetSessionToken` para iframes.
* **RNF-04 — Compatibilidad web:** Últimas 2 versiones estables de Chrome, Edge, Firefox y Safari (escritorio y móvil).
* **RNF-05 — Privacidad y retención:** Sin PII de visitantes en `chat_turns`; purga automática a 30 días en chats y acceso a datos de solicitudes solo por personal autorizado.
* **RNF-06 — Anti-abuso y tolerancia a fallos:** Límites técnicos de fuentes, consultas y regeneraciones, 1 consulta por vez por sesión, timeout `12 s` hacia IA con *fallback* a contacto.
* **RNF-07 — Calidad RAG:** Dataset de evaluación verificando `0 %` alucinaciones sin contexto y `0 %` cruce entre tenants.
