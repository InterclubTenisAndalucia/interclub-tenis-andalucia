# Fechas de nacimiento en fichas públicas

El cambio es aplicable a todos los clubes. La lista de autorizaciones vacía hace que ninguna fecha se publique al instalar la migración. La organización registra el identificador de cada jugador y la fecha exacta autorizada en `player_birth_date_publication` desde el panel de Supabase. Si cambia la fecha privada, el club se oculta o el jugador se desactiva, deja de aparecer. Para retirar una autorización se elimina únicamente su fila de publicación.

La tabla original `club_player_private` conserva sus permisos. La función entrega al público solo el UUID del jugador y la fecha autorizada, que cualquier visitante podrá consultar. Comprueba que la autorización cubra la publicación de la fecha completa en Internet, incluida la autorización de los representantes legales cuando corresponda.

Primero aplica la migración en una copia de pruebas, registra autorizaciones sintéticas y valida la ficha. Para activar en producción, un administrador aplica el SQL y registra las autorizaciones verificadas antes de publicar la rama de interfaz. Revertir la interfaz elimina la visualización. Para desactivar también la consulta, revoca `EXECUTE` sobre la función para `anon` y `authenticated`.
