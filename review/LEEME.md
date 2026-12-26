# Vista previa de mejoras

La rama `preview/interclub-mejoras-20261226` contiene una propuesta aislada. No se han aplicado migraciones ni desplegado cambios a producción. Fantasy queda intacto.

## Probar

Abrir `interclub-preview.html` desde un servidor HTTP local o `interclub-vista-previa.html` directamente. El archivo autónomo arranca con datos ficticios identificados. El botón «Volver a datos públicos» consulta la API pública de Supabase en modo lectura. No se solicitan credenciales. Para la aplicación existente, abrir `index.html`.

## Alcance

La vista previa permite explorar portada por club, clasificación, calendario, resultados en directo, clubes, jugadores, noticias y generar PNG de 1080 × 1920 con un escudo aportado por el usuario. Las incidencias y preferencias se guardan en el navegador. Los avisos requieren permiso y funcionan con la vista abierta. La comparación con la web oficial se realiza en otra pestaña.

La propuesta de política RLS está en `review/permisos-jugadores-propuesta.sql`. Requiere probar con usuarios sintéticos de dos clubes antes de aplicarse. Nunca ejecutar automáticamente. Revisar también los permisos de datos privados y las funciones SECURITY DEFINER. Las políticas y la autenticación de producción siguen sin cambios.

## Validación

```bash
node --test tests/interclub-preview.test.cjs tests/studio-performance.test.mjs
node tools/build-preview.cjs
```

Antes de publicar hacen falta pruebas de navegador reales en móvil y escritorio, usuarios de prueba para cada rol, revisión de RLS y verificación de correo y cierre de sesión en staging. Las pruebas estáticas no miden Core Web Vitals. Los avisos con la aplicación cerrada requieren un servicio push y configuración del servidor.

## Reversión

Conservar la versión anterior de la rama y revertir el commit de la propuesta si falla la validación. Si se aplica posteriormente la política propuesta, revisar y ejecutar su reversión explícita en una migración independiente. No modificar Fantasy.
