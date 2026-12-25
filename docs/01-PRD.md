[Documentación](README.md) / 01

# Alcance del producto en Fase 1

Síntesis para backend basada en la [ERS v0.6 revisada](02-ERS-ZORIA.md). Describe el comportamiento esperado. Para conocer las rutas que ya funcionan, consulta [Contratos de API](04-CONTRATOS-API.md).

ZORIA permite que una empresa publique una representante virtual que responde con información corporativa aprobada. Cuando falta evidencia, el visitante recibe los canales de contacto de la empresa.

| Actor | Necesidad | Superficie |
| --- | --- | --- |
| Empresa interesada | Solicitar contacto y acordar una reunión | Formulario público |
| Administrador de empresa | Activar su acceso, configurar, probar y publicar | Panel privado de `zoria.web` |
| Visitante anónimo | Consultar información de una empresa | Página `/z/:slug` o widget aislado en iframe |
| Superadministrador | Gestionar la bandeja, dar de alta empresas, dar soporte y auditar cambios | Administración de plataforma |

## Recorrido de una empresa

1. **Solicitud.** La empresa interesada deja sus datos de contacto. La solicitud llega a la bandeja privada de ZORIA. El formulario no crea credenciales, sesiones ni empresas.
2. **Contacto y reunión.** Un `super_admin` registra que el equipo contactó a la empresa, que se celebró la reunión personal y qué decidió la empresa. Si declina, se cierra la solicitud sin crear una cuenta.
3. **Alta manual.** Tras la aceptación, el equipo comprueba los datos corporativos. El superadministrador convierte la solicitud en una empresa y un único `company_admin` en una transacción. Se invita al cliente a activar su acceso privado.
4. **Preparación.** El cliente completa la entrevista de conocimiento, agrega fuentes, configura contactos, marca, avatar, interacciones y voz. La entrevista de IA ocurre después del alta y es independiente de la reunión comercial.
5. **Publicación.** La empresa comienza sin publicar. Para habilitar la salida externa se exige que no esté suspendida y que tenga al menos un contacto y una fuente aprobada. El widget requiere además un origen autorizado.
6. **Retención.** Los chats se purgan a los 30 días. Queda por acordar la retención de las solicitudes y sus datos de contacto. El cierre de una solicitud nunca elimina una empresa existente.

## Interacciones y voz

Se mantienen los tres estados base (`espera_viva`, `procesando`, `respondiendo`) y las doce opciones del catálogo. Se validan los códigos seleccionados y los perfiles de voz configurados. Los límites técnicos de archivos y frecuencia se aplican independientemente de la contratación.

Quedan fuera de la Fase 1 la aplicación móvil, el *lip-sync* biomecánico, los avatares 3D con rigging, el OCR de documentos escaneados, redes sociales, WhatsApp e integraciones con CRM o ERP externos.
