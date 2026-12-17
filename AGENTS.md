# Interclub Studio Pro — rendimiento web
Aplicar estas reglas a la aplicación oficial y a las funciones de Fantasy, sin cambiar sus reglas de negocio.

- Medir antes y después en móvil (Lighthouse y Playwright cuando estén disponibles); no prometer puntuaciones ni porcentajes sin evidencia. Objetivos: LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1 en p75 de datos reales.
- Priorizar carga inicial: imágenes responsivas y comprimidas, dimensiones reservadas, lazy loading fuera de pantalla, decoding async en listados, evitar recursos duplicados. No aplazar la imagen LCP a ciegas.
- Reducir trabajo del hilo principal: agrupar eventos de búsqueda, evitar reconstrucciones innecesarias, respetar prefers-reduced-motion. No modificar orden de scripts dependientes sin pruebas.
- Mantener PWA, rutas y autenticación: nunca almacenar respuestas privadas, tokens, fichajes, puntuaciones o datos en vivo en cachés compartidas. Verificar actualización y cierre de sesión.
- No alterar Supabase, permisos, RLS, registro, mercado o puntuaciones en un cambio de rendimiento sin una revisión específica.
- Antes de publicar: ejecutar `node --test tests/studio-performance.test.mjs`, y comprobar login/registro, navegación móvil, clubes, jugadores, favoritos, Fantasy y Live en un entorno de prueba. Registrar métricas y plan de reversión. No presentar el control estático como medición de rendimiento real.
