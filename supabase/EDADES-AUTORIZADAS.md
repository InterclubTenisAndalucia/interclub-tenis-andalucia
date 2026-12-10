# Edad en las fichas públicas

La ficha muestra años cumplidos. El servidor calcula la edad usando la fecha privada y el día local en la zona Europe/Madrid. Se recalcula cada vez que se consulta la ficha al cargar la web. La consulta pública devuelve únicamente el identificador del jugador y su edad.

La migración se instala con una lista vacía. La organización registra y retira autorizaciones desde **Protección de datos de jugadores** en el panel de administración. La tabla de autorizaciones solo se puede gestionar con permisos de organización. Se pueden autorizar jugadores de cualquier club. Los clubes y jugadores inactivos quedan excluidos. Para retirar una autorización se quita únicamente su fila de publicación.

Primero aplica la migración en una copia de pruebas y comprueba la ficha con jugadores sintéticos. En producción aplica este archivo, no la propuesta anterior de fechas completas. Después registra las autorizaciones y publica esta rama. Para suspender la consulta pública, revoca `EXECUTE` sobre `list_authorized_player_ages()` para `anon` y `authenticated`.
