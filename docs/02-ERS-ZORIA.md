[Documentación](README.md) / 02

# Requisitos y trazabilidad del backend

Esta matriz resume la [ERS v0.6 revisada](../.agents/skills/zoria-project-context/references/zoria-specs.md). Cada fila indica qué verificar al desarrollar la funcionalidad. La [HU-01](historias-de-usuario/HU-01.md) aporta la infraestructura de datos y el arranque de Nest. Los identificadores RF corresponden a requisitos de producto.

| Requisito | Criterio observable en la API | Reglas relacionadas |
| --- | --- | --- |
| RF-01 · Chat | Una segunda consulta simultánea en la misma sesión recibe 429 | RN-06 |
| RF-02 · Interacciones | Se conservan tres estados base y solo se eligen gestos disponibles en el catálogo | RN-08 |
| RF-03 · RAG | La respuesta usa fuentes aprobadas de la empresa o deriva a contactos | RN-01, RN-02, RN-04 |
| RF-04 · Conocimiento | Se deduplican fuentes por empresa y se explica el rechazo antes de indexar | RN-03, RN-04 |
| RF-05 · Identidad | La configuración publicada incluye marca y canales de contacto | RN-02 |
| RF-06 · Identidad empresarial | Alta atómica por superadministrador, verificación, JWT y un administrador por empresa | RN-04, RN-07 |
| RF-08 · Widget | Se valida el origen real y el token de sesión del iframe | RN-05, RN-07 |
| RF-09 · Onboarding | El resumen final pasa por validación de conocimiento | RN-03 |
| RF-10 · Avatar | Se selecciona un avatar y se controla el cupo de regeneraciones | RN-08 |
| RF-11 · Solicitudes | El equipo gestiona un contacto privado, registra la reunión y convierte solo tras la aceptación de la empresa | RN-07 |
| RF-12 · Voz | Se valida el perfil de voz configurado | RN-08 |

RF-07 pertenece a Fase 2. RF-10 y RF-12 tienen prioridad *Should* en Fase 1. Los demás requisitos de esta tabla tienen prioridad *Must*.

## Objetivos de calidad pendientes de demostrar

- **RNF-01 y RNF-02.** Primera respuesta de texto con RAG en menos de 3 s en el percentil 95 con 100 usuarios concurrentes. Disponibilidad mensual mínima del 99,5 %. La sonda HTTP por sí sola no mide estos objetivos.
- **RNF-03.** Probar solicitudes entre dos empresas, contraseñas con Argon2 o bcrypt, protección de claves propias, CAPTCHA, límites de frecuencia y autorización de widget.
- **RNF-04.** Coordinar con web las pruebas de integración en las dos últimas versiones estables de Chrome, Edge, Firefox y Safari.
- **RNF-05.** Evitar datos personales de visitantes en turnos. Verificar la purga de chats y restringir los datos de contacto a la bandeja de plataforma.
- **RNF-06.** Verificar límites técnicos, exclusión por sesión, tiempo máximo de IA de 12 s y respuesta con contactos ante fallo.
- **RNF-07.** Evaluar un conjunto de preguntas sin contexto y entre empresas. Objetivo de cero respuestas inventadas y cero cruces entre empresas.

Los casos de prueba y sus límites actuales se detallan en [Pruebas](07-PRUEBAS.md).
