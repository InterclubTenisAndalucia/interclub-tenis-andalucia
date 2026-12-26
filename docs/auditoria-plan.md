# Revisión de mejoras · 26 diciembre 2026

Esta rama es una propuesta para revisión. No modifica la base de datos ni Fantasy.

## Seguridad
La política INSERT de club_players es RESTRICTIVE y exige organizador o capitán activo con can_add_players. Las políticas permisivas ALL se combinan con ella mediante AND. La hipótesis de que cualquier miembro puede insertar no queda demostrada por la inspección actual. Las políticas UPDATE y DELETE de club_players y club_player_private permiten operaciones a miembros del club. Confirmar con coordinación el alcance deseado antes de cambiarlo.

Probar con usuarios sintéticos en un entorno aislado las combinaciones aficionado, capitán sin permiso, capitán autorizado, organizador y miembro de otro club. Comprobar SELECT público, INSERT, UPDATE y DELETE por separado, incluyendo fechas de nacimiento y retirada del consentimiento. Revisar funciones SECURITY DEFINER y permisos EXECUTE. No ejecutar escrituras de prueba en producción. Evaluar protección de contraseñas y segundo factor según el plan disponible.

## Interfaz
Se externalizan estilos, mapa y acceso conservando el orden de ejecución. El acceso tiene una acción principal, recuperación y visibilidad de contraseña. El mapa mantiene una lista de coordenadas pendientes de verificar. La clasificación incorpora filtro por provincia sin recalcular la posición global. La portada muestra la plantilla del club seleccionado. Se añade indicador de conexión. Interclub Press permite filtrar noticias publicadas por menciones de club o provincia. Los carteles existentes conservan la vista previa y la exportación.

## Pendiente antes de publicar
Validar navegación a 320, 390 y 768 píxeles, teclado, contraste y zoom. Probar confirmación, recuperación y renovación concurrente con cuentas de prueba. Medir LCP, INP y CLS en red lenta y con datos reales. Comprobar mapa con clubes confirmados y pendientes mediante una fuente de inscripciones explícita. Revisar el proceso de actas y sincronización tras validar antes de modificarlo. Preparar noticias aprobadas y notificaciones con preferencias y consentimiento. Optimizar imágenes después de comprobar dimensiones y duplicados. Revisar el uso de observadores y temporizadores.

## Reversión
La rama main y la base de datos no se modifican. Si se integra esta propuesta posteriormente, conservar el SHA anterior y revertir el commit de integración si fallan las pruebas. No se incluyen migraciones de producción.
