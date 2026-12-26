# E1 – Tareas

- [x] **T-E1-01** Migraciones: `categoria`, `producto`, `variante`, `imagen`, `movimiento_stock`, `usuario` (CU-04 a CU-07). En el código: `category`, `product`, `variant`, `product_image`, `stock_level`, `stock_movement` y `app_user` (el stock sale de la variante, ARCHITECTURE.md sección 12).
- [x] **T-E1-02** Autenticación de administrador con sesión y CSRF, y bloqueo por intentos (CU-04).
- [x] **T-E1-03** ABM de categorías en backend (CU-05). La pantalla del backoffice va en T-E1-12.
- [x] **T-E1-04** ABM de productos y generación de la matriz de variantes (CU-06).
- [x] **T-E1-05** Subida y procesamiento de imágenes: WebP, miniaturas y placeholder (CU-06).
- [x] **T-E1-06** Ajustes de stock e historial de movimientos (CU-07).
- [x] **T-E1-07** API pública: lista con filtros, orden y paginación (CU-01, CU-02).
- [x] **T-E1-08** API pública: detalle de producto con stock disponible por variante (CU-03).
- [x] **T-E1-09** Storefront: grilla de productos, "Agotado" y "Ver más" (CU-01).
- [x] **T-E1-10** Storefront: panel de filtros mobile y filtros en la URL (CU-02).
- [x] **T-E1-11** Storefront: página de detalle, selector de talle y color, galería y blur-up (CU-03).
- [x] **T-E1-12** Backoffice: pantallas de login, categorías, productos y stock (CU-04 a CU-07).
- [x] **T-E1-13** Tests de los criterios de aceptación de CU-01 a CU-07. El criterio de la foto de 8 MB reducida en el celular (CU-06) se prueba en T-E1-22.
- [x] **T-E1-14** Límite de 2 conversiones de imagen simultáneas (RNF-21).
- [x] **T-E1-15** Activar las políticas de rate limiting de login, catálogo y búsqueda (RNF-22).
- [x] **T-E1-16** Segundo factor TOTP obligatorio para el administrador, con códigos de recuperación (RNF-24, RNF-29.8).
- [x] **T-E1-17** Migración de búsqueda: extensión `unaccent`, columna `busqueda` e índice GIN (CU-26).
- [x] **T-E1-18** Backend: búsqueda y sugerencias, y recálculo de `busqueda` al guardar productos y variantes (CU-26).
- [x] **T-E1-19** Storefront: barra de búsqueda con sugerencias y pantalla de búsqueda en celular (CU-26).
- [x] **T-E1-20** Tests de los criterios de aceptación de CU-26.
- [x] **T-E1-21** Backoffice responsive desde 360 px en todas las pantallas (RNF-26).
- [x] **T-E1-22** Carga de fotos desde el celular: selección múltiple, reducción en el navegador, progreso y reintento idempotente (CU-06, RNF-26).
- [x] **T-E1-23** Banner de consentimiento y cargador de analítica (GA4 y Meta Pixel) que solo se activa tras aceptar (RNF-25).
- [x] **T-E1-24** Eventos de analítica del catálogo: `view_item_list`, `view_item` y `search` (RNF-25).
- [x] **T-E1-25** Cambio de contraseña del administrador desde el backoffice, y aviso en el ingreso de la tienda cuando la sesión es del backoffice (CU-04; pedido del dueño el 2026-12-23).
- [x] **T-E1-26** Carga masiva de fotos: arrastrar y soltar en la ficha del producto, "Importar fotos" desde un zip con vista previa, y alto máximo de 1600 px (CU-06, CU-48; pedido del dueño el 2026-12-23).
- [x] **T-E1-27** Importar productos desde un CSV con vista previa, reporte y listado de carpetas para las fotos (CU-49; pedido del dueño el 2026-12-24).
- [x] **T-E1-28** La tienda no muestra las categorías sin productos publicados, ni en el menú ni en el mapa del sitio (CU-01, CU-26, RNF-31.1; pedido del dueño el 2026-12-24).
- [x] **T-E1-29** Importar productos: precio por talle, y material, temporada y público por fila (CU-49; pedido del dueño el 2026-12-24).
- [x] **T-E1-30** Ficha de producto guiada paso a paso, con lo que falta a la vista, Publicar al final, y en la lista la insignia y el filtro de lo que falta (CU-06; pedido del dueño el 2026-12-24). La consulta de la lista suma `priced`, `inStock`, `photoCount` y el filtro `readiness`, solo de lectura.
- [x] **T-E1-31** Un solo valor "Único" para los talles y colores de los productos que no tienen, en la carga, el importador, los filtros y los datos ya guardados (migración V49), y la ficha sin selector de color cuando hay uno solo (CU-03, CU-06, CU-49; pedido del dueño el 2026-12-24).
- [x] **T-E1-32** Público "Unisex", que aparece también en Mujer y en Hombre, y la tienda sin los públicos que no tienen productos publicados (CU-02, CU-06, CU-30, CU-31, CU-49; pedido del dueño el 2026-12-24).
- [x] **T-E1-33** Marcar una foto como "tabla de talles" (migración V50): queda al final, no representa al producto y la abre el enlace "Ver tabla de talles", que muestra todas las del producto; el importador de fotos marca sola la que tiene "tabla" en el nombre (CU-03, CU-06, CU-48; pedido del dueño el 2026-12-24).
- [x] **T-E1-34** El color "Único" no se muestra en el filtro, las tarjetas, el carrito, el checkout ni los correos del pedido; es solo visual, lo guardado no cambia (CU-02, CU-09, CU-13, CU-17; pedido del dueño el 2026-12-24).
- [x] **T-E1-35** (UC-26) Buscador en un panel propio: búsquedas populares, últimas búsquedas guardadas solo en el navegador, secciones, hasta 6 productos en vivo con foto, precio y "Sin stock", y mensajes para cuando no hay resultados o falla la conexión (pedido del dueño el 2026-12-25). `GET /api/catalog/suggestions` suma `fromPriceCents`, `priceVaries` y `soldOut`, solo lectura y sin migraciones.
- [x] **T-E1-36** (UC-01, UC-02, UC-26) Los productos agotados van al final del listado y del buscador, en todos los órdenes y a lo largo de las páginas, y el listado informa las unidades disponibles de cada producto. Solo cambia la consulta de lectura: sin migraciones (pedido del dueño el 2026-12-26).

**Terminado cuando:** el dueño carga un producto con su matriz de variantes y fotos desde el celular, un visitante lo encuentra filtrando o buscando por texto, y una variante sin stock figura agotada.
