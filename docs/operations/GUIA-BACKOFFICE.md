# Guía del backoffice

**Estado:** Borrador (T-E6-08, 2026-11-07) · **Para:** el dueño de Pijama Party Santa Fe · **Se entrega en:** T-E6-12

Esta guía explica, paso a paso, cómo manejar la tienda desde el backoffice. Usa los mismos nombres que ves en pantalla. Funciona igual en el celular, la tablet y la computadora; en el celular el menú se abre con el botón de arriba.

## 1. Entrar

1. Abrí `https://TU-DOMINIO/admin/ingresar` (la dirección exacta te la damos en la entrega).
2. Escribí tu email y tu contraseña, y tocá **Ingresar**.
3. Escribí el código de 6 números que muestra la app de autenticación del teléfono y tocá **Verificar**.

**La primera vez** el backoffice te pide activar la verificación en dos pasos: escaneá el código QR con Google Authenticator, Microsoft Authenticator u otra app, escribí el código que muestra y tocá **Activar**. Después te muestra los **códigos de recuperación**: tocá **Descargar los códigos** y guardalos en un lugar seguro. Cada uno te deja entrar una sola vez si perdés el teléfono, y no se vuelven a mostrar.

- Si te equivocás 5 veces con la contraseña, la cuenta se bloquea por seguridad; la pantalla te dice hasta qué hora.
- La sesión dura 60 minutos. Si vence, ingresás de nuevo y seguís.
- Si perdiste el teléfono **y** los códigos de recuperación, o te olvidaste la contraseña, pedile a otro administrador que te desactive y te invite de nuevo (ver "Administradores", más abajo). Si no hay otro que pueda entrar, avisale a quien administra el servidor: tiene un procedimiento.
- Para cambiar la contraseña, entrá a **Seguridad** (en el menú, grupo **Tienda**). Escribí la actual, la nueva dos veces (12 caracteres o más) y un código de la app de autenticación, y tocá **Cambiar contraseña**. Se cierra la sesión en los demás dispositivos.
- Para salir, tocá **Cerrar sesión** (abajo del menú). **Ver tienda** abre la tienda como la ve un cliente.

### Administradores: quién más puede entrar

En **Administradores** (en el menú, grupo **Tienda**) ves quiénes pueden entrar al panel. Son hasta 3, contando las invitaciones sin aceptar, y todos pueden hacer lo mismo que vos.

- **Invitar a alguien:** escribí su nombre y su email, tu contraseña y un código de tu app, y tocá **Enviar invitación**. Le llega un email con un enlace que sirve una sola vez, por 24 horas. Con él elige su contraseña y después activa la verificación en su propio teléfono. Vos nunca ves su contraseña. El email no puede ser el de un cliente de la tienda.
- **Reenviar invitación:** manda un enlace nuevo; el anterior deja de funcionar. **Cancelar invitación** lo anula y libera el lugar.
- **Desactivar:** cierra su sesión al instante y ya no puede entrar. Lo que hizo sigue en **Actividad** con su nombre. Si vuelve, tocá **Invitar de nuevo**.

**Importante:** cualquier administrador puede desactivar a cualquier otro, también a vos. Invitá solo a alguien a quien le confiarías la tienda entera. Nadie puede desactivarse a sí mismo, y siempre queda al menos uno activo. Cada persona tiene que entrar con su cuenta: si comparten una, **Actividad** no puede decir quién hizo cada cambio.

Los avisos de pedidos pagados llegan siempre al email de la tienda, no al de cada administrador.

## 2. Moverte por el backoffice

El menú tiene estas secciones:

| Grupo | Secciones |
|---|---|
| (solo) | **Resumen** |
| **Ventas** | Pedidos, Arrepentimientos, Clientes |
| **Catálogo** | Productos, Categorías, Stock |
| **Marketing** | Cupones, Reseñas, Portada |
| **Tienda** | Envíos, Datos de la tienda, Actividad, Administradores, Seguridad |

- Al lado de **Pedidos** aparece un número: son los pedidos pagados que todavía no preparaste.
- **Buscar en todo** (arriba; en la computadora, `Ctrl K`) encuentra pedidos por número, productos y clientes por nombre o email, desde cualquier pantalla.
- Todos los cambios que hacés quedan guardados en **Actividad** (ver sección 12).

## 3. Resumen: cómo está la tienda hoy

Es la primera pantalla al entrar.

- **Para hacer hoy** lista lo que espera una acción: pedidos pagados por preparar, pedidos en preparación, arrepentimientos sin resolver, reseñas por moderar, pedidos con email rebotado, variantes agotadas y con stock bajo. Cada número te lleva a la lista ya filtrada. Empezá siempre por lo **Urgente**.
- **Ventas** muestra lo vendido y la cantidad de pedidos en el período que elijas (**Hoy**, **7 días**, **Este mes** o **Fechas**, hasta 366 días), con la variación contra el período anterior y el ticket promedio. El gráfico se ve por **Días** o por **Meses**. Una venta es un pedido pagado o posterior, sin los cancelados.
- También ves **Stock bajo**, **Más vendidos** (últimos 30 días), **Pedidos recientes**, **Actividad reciente** y los **Totales**.
- **Actualizar** vuelve a leer los números; **Actualizar cada 5 minutos** lo hace solo mientras la pantalla está abierta.
- **Accesos rápidos**: Nuevo producto, Cupones y Ver pedidos.

## 4. Pedidos: lo que más vas a usar

**Pedidos** lista todos los pedidos, con filtro por **Estado** y búsqueda por número (`1001` o `#1001`), nombre, apellido o email del comprador, y por fechas (**Desde** y **Hasta**).

Abrí un pedido para ver el comprador, el DNI, la dirección de envío, los productos (talle, color y cantidad), el pago y el estado.

**El recorrido de un pedido pagado:**

1. Cuando el pago se acredita, el pedido queda **pagado** y el comprador recibe un email con el enlace de seguimiento. Vos recibís un aviso de pedido pagado en el email de la tienda.
2. Tocá **Imprimir remito** para sacar el remito (sin precios) que va dentro del paquete, y preparalo. Tocá **Preparar**.
3. Cuando lo despachás por Correo Argentino, tocá **Marcar como enviado**, escribí el **Número de seguimiento del correo** y tocá **Confirmar envío**. El comprador lo ve en su enlace de seguimiento. Si te equivocaste, **Corregir número**.
4. Cuando llega, **Marcar como entregado**.

**Cancelar:** **Cancelar pedido** te pregunta **¿Reponer el stock?**. Elegí "Sí, volver a poner los productos a la venta" si la mercadería está con vos, o "No, el stock queda como está". Después **Confirmar cancelación**.

**Avisos en rojo dentro del pedido, y qué hacer:**
- *El comprador pidió arrepentirse*: **no lo envíes**, coordiná la devolución (sección 5).
- *El pago se aprobó después de que el pedido venció o se canceló*: hacé el reembolso desde el panel de MercadoPago (por ahora no se reembolsa desde acá).
- *Hay un contracargo*: la persona desconoció el pago en su banco. Si no lo enviaste, esperá; respondé el reclamo desde el panel de Mercado Pago, que tiene plazo.
- *Tiene más de un pago aprobado* o *aprobó un pago por un monto distinto*: revisalo en el panel de Mercado Pago y devolvé lo que sobre.
- *Un pago se devolvió* (todo o una parte): es para que lo revises antes de enviar; el pedido y el stock no cambian solos.
- *No pudimos enviarle el correo* o *el correo rebotó*: llamá o escribile al comprador al teléfono que muestra el aviso, para confirmar sus datos.

**Intentos de pago**, debajo de los productos, muestra cada tarjeta probada con fecha, hora y, si se rechazó, por qué. *Mercado Pago lo frenó por seguridad* no es un problema de la tienda ni de la tarjeta: ofrecele a la persona otro medio, y que no siga probando tarjetas.

Un pedido que nadie pagó vence solo a los 30 minutos y los productos vuelven a estar a la venta; no tenés que hacer nada.

## 5. Arrepentimientos

Por ley, el comprador tiene 10 días corridos desde que recibe su compra para arrepentirse. **Arrepentimientos** lista las solicitudes (**Pendiente** o **Resuelta**), con el pedido, quién la hizo y cuándo; una pedida pasados los 10 días aparece como **Fuera de término**.

Cuando coordinaste la devolución y devolviste el dinero con el comprador, tocá **Marcar resuelta**. Mirá esta lista todos los días: es un trámite con plazo legal.

## 6. Clientes

**Clientes** lista a quienes crearon una cuenta (50 por página). Buscá por nombre o email, o por fecha de alta. La ficha muestra el contacto (con botones para escribir un email o abrir WhatsApp), las direcciones, los pedidos hechos con su cuenta, cuántas compras y cuánto gastó. Es solo de lectura: cada cliente puede eliminar su cuenta desde "Mi cuenta". Los pedidos hechos sin cuenta están en **Pedidos**.

Los datos personales son confidenciales: no los compartas ni los copies fuera de lo necesario para atender el pedido. Abrir una ficha queda registrado en **Actividad**.

## 7. Productos

**Productos** lista todo el catálogo. Buscá por nombre o SKU y filtrá por **Categoría**, **Estado** (**Publicados** u **Ocultos**) y **Stock** (**Con stock**, **Stock bajo**, **Agotados**).

Cada producto muestra lo primero que le falta (por ejemplo **Falta: stock +1**: falta stock y una cosa más) o **Listo para publicar**. Para trabajar por tandas, usá el filtro **Qué falta**: **Falta precio**, **Falta stock**, **Faltan fotos** o **Listo para publicar**.

La ficha va en el orden en que se carga un producto, con una barra de pasos siempre a la vista: ✓ es completo. Tocá un paso, o **Falta: … →**, y te lleva a lo que hay que completar.

En la computadora, a la derecha tenés siempre a la vista la **Vista previa** y la tarjeta **Publicar**, con lo que falta y los botones principales. En el celular, esos botones están en la barra de abajo. **Guardar cambios** guarda juntos los datos y los precios que hayas escrito, y pasa a decir **Guardado**; si salís con algo sin guardar, te pregunta antes.

**Vista previa.** Muestra el producto como lo vería un cliente, con lo que estás escribiendo aunque no lo hayas guardado. Elegí **Ficha** o **Tarjeta** (como sale en el listado) y **Celular** o **Escritorio**; el botón de las flechas la abre en grande. Arriba dice si el producto está **Publicado** u **Oculto**: si está oculto, los clientes todavía no lo ven, aunque la previa lo muestre. Los enlaces y **Agregar** no hacen nada ahí. No muestra la marca **Nuevo**, los talles que escribiste y todavía no generaste, ni las fotos hasta que terminan de subir.

**Cargar un producto nuevo:** necesitás tener al menos una categoría (sección 8).
1. **Nuevo producto**: completá **Nombre**, **Descripción**, **Material**, **Temporada**, **Público** y **Categoría**, y tocá **Crear producto**. El público es **Adultos** o **Niños**.
2. En **Talles y colores**, escribí los **Talles** y los **Colores** separados por coma (por ejemplo `S, M, L`) y tocá **Generar variantes**: se crea una variante por cada combinación.
3. En **Precio y stock**, a cada variante ponele su **Precio** y tocá **Guardar cambios** (guarda todos juntos) o **Guardar precio** en esa fila. Una variante sin precio no se puede vender. Con **Stock** cargás sus unidades (sección 9).
4. En **Fotos**, tocá **Agregar fotos** (JPG, PNG o WebP; hasta 8 por producto, de hasta 10 MB cada una). Podés elegir varias o sacarlas con la cámara. Si una foto es de un color en particular, elegí ese color en **Color de las fotos**; si es de todo el producto, dejá **Todo el producto**. Ordenalas con las flechas (o arrastrando, en la computadora).
5. Tocá **Publicar**. Si hay cambios sin guardar, primero guardalos. Hace falta al menos una variante activa con precio: hasta entonces la sección está bloqueada y dice qué falta. El stock y las fotos son recomendados: si faltan, te pregunta antes de publicar. **Ocultar** lo saca de la tienda sin borrarlo, y **Ver en la tienda** abre la ficha.

Si algo falla al subir una foto, tocá **Reintentar**: la foto no se duplica. En la computadora también podés arrastrar las fotos desde una carpeta y soltarlas en el recuadro.

**Crear muchos productos juntos.** En **Productos**, tocá **Importar productos**.

1. Prepará un archivo `.csv` en UTF-8, separado por comas, con las columnas `nombre`, `descripcion`, `precio` y `categoria`. El precio va con punto decimal y sin separador de miles. Son opcionales:
   - `talles`, `colores` y `stock`.
   - `precios_por_talle`, si no todos los talles valen lo mismo: `S=28000, M=27500`. Los que no nombres usan el `precio` general. Con `L=` ese talle queda sin precio y no se vende hasta que se lo pongas en la ficha.
   - `material`, `temporada` (Verano, Media estación o Invierno) y `publico` (Adultos o Niños). Los archivos anteriores con Mujer, Hombre o Unisex entran como Adultos.
2. Elegí el archivo y revisá la **vista previa**: productos y categorías nuevos, los que ya existen (no se tocan), las filas con problemas y los productos con precios distintos por talle.
3. Si te los pide, elegí el material, la temporada y el público de los productos que no los traen en el archivo, y tocá **Crear productos**. Dejá la página abierta hasta que termine.
4. Descargá el **reporte** y el **listado de carpetas**, que trae los nombres que usa **Importar fotos**.

Los productos quedan **ocultos**, sin fotos y con stock 0. Los que no traen talles o colores quedan con una sola variante **Único**. Si el producto en realidad tiene talles, conviene completarlos en el archivo antes de importar: una variante no se puede borrar, solo desactivar. Importar otra vez el mismo archivo no duplica nada.

**Subir fotos de muchos productos juntas.** En **Productos**, tocá **Importar fotos**.

1. Armá una carpeta por producto. El nombre de cada carpeta tiene que ser el nombre exacto del producto, o la última parte de la dirección de su página en la tienda (por ejemplo `pijama-luna`).
2. Dentro de cada carpeta, numerá las fotos en el orden en que querés mostrarlas (`1.jpg`, `2.jpg`…). Hasta 8 por producto.
   La foto de la tabla de talles tiene que llevar "tabla" en el nombre (`tabla.jpg`, `tabla-2.jpg`): se marca sola.
3. Comprimí las carpetas en un solo archivo `.zip` (hasta 2 GB y 1000 fotos) y elegilo en la pantalla.
4. Revisá la **vista previa** y tocá **Subir fotos**. Dejá la página abierta hasta que termine.

Si se corta, volvé a elegir el mismo zip: las fotos que ya se subieron no se repiten.

Desactivar una variante (el interruptor **Activa**) la saca de la venta; no podés desactivar la última variante activa con precio de un producto publicado: primero ocultá el producto.

Con la sesión abierta en el backoffice, la ficha del producto en la tienda muestra arriba una barra **Administración** con **Editar producto**, solo para vos.

## 8. Categorías y guía de talles

**Categorías**: **Nueva categoría** → **Crear**. Cada una tiene **Renombrar**, subir o bajar (para cambiar el orden), **Desactivar** y **Eliminar**. Una categoría con productos no se puede eliminar: desactivala. Desactivada, no aparece en la tienda. Tampoco aparece mientras no tenga ningún producto publicado: se muestra sola al publicar el primero.

**Guía de talles** (dentro de cada categoría): armá una tabla de medidas con hasta 6 columnas (por ejemplo "Busto (cm)", "Cintura (cm)" o "Edad") y una fila por talle (hasta 20), con una nota opcional sobre cómo medirse. Se muestra en la ficha de cada producto de la categoría y en la página "Guía de talles". Una categoría sin guía no muestra el enlace. Una buena guía reduce los cambios por talle.

**Tabla de talles en foto**: si la tabla de un producto es una foto, marcá "Es la tabla de talles" debajo de esa foto en la página del producto. Queda al final de la galería y la abre el enlace "Ver tabla de talles". Un producto puede tener varias.

## 9. Stock

**Stock** muestra una tarjeta por producto con un renglón por talle, de menos a más disponibles. En cada renglón ves cuántas se pueden vender; con **Más** ves **En mano** (lo que hay), **Reservadas** (apartadas por pedidos que todavía no se pagaron) y **Disponibles** (lo que se puede vender: en mano menos reservadas). Filtrá por **Stock bajo** o **Agotadas**.

- **Ajuste rápido:** en el renglón del talle, escribí la cantidad y tocá **+** para sumar o **−** para restar. En **Más** podés agregar un **Motivo** (por ejemplo "llegó mercadería" o "contado en el inventario"). Si te equivocás, **Deshacer**.
- No podés restar más de lo que hay, ni de lo que está reservado por pedidos pendientes de pago.
- **Ver movimientos** (dentro de **Más**) muestra el historial de la variante: cargas, ajustes, ventas, reservas y reposiciones por cancelación.
- Una variante con stock 0 no se puede comprar. El umbral de "stock bajo" lo elegís en **Datos de la tienda** (3 unidades al comienzo).

## 10. Marketing

**Cupones.** **Nuevo cupón** y completá:
- **Código** (de 3 a 20 letras, números o guiones; se guarda en mayúsculas), **Tipo** (**Porcentaje** o **Monto fijo**) y el descuento.
- Opcionales: **Vale desde** y **Vale hasta**, **Usos máximos** y **Compra mínima**.
- **Automático**: el descuento se aplica solo cuando el carrito cumple las condiciones, sin que el cliente escriba nada (por ejemplo una oferta de temporada). No se puede cambiar después de crearlo.
- **Alcance** (solo en los automáticos): categorías o productos a los que aplica; sin elegir, descuenta todo el carrito.

En la lista ves cuántos usos lleva cada cupón. **Desactivar** lo apaga sin borrarlo; un cupón que ya se usó no se puede eliminar, solo desactivar.

**Reseñas.** Las opiniones de los clientes esperan tu aprobación. En **Pendientes**, leé cada una y tocá **Aprobar** (se publica en la ficha del producto) o **Rechazar**. **Eliminar** la borra para siempre.

**Portada.** Más abajo, **Foto de Adultos** cambia la foto de esa tarjeta de la página de inicio; va mejor una vertical, con las caras en la mitad de arriba, y **Volver a la foto de la tienda** deja la original. Arriba, el banner de personajes de la página de inicio: **Título**, **Texto** opcional, **Texto del enlace** y **Destino del enlace** (una página de la tienda que empieza con `/`, por ejemplo `/categoria/kigurumis`), más la **Foto**. Mirá la **Vista previa**, tocá **Guardar** y después **Publicar**; **Ocultar** lo saca sin borrarlo. Se publica lo que está guardado: guardá antes de publicar.

## 11. Tienda: envíos y datos

**Envíos.**
- **Costo de envío por provincia**, en pesos. Una provincia vacía significa que no hay envío ahí; $ 0 es envío gratis a esa provincia. Para cargar las 24 de una vez, escribí el monto en **Un mismo costo para todas**, tocá **Aplicar este costo a todas** y corregí las que sean distintas. Tocá **Guardar costos**: hasta entonces no cambia nada.
- **Envío gratis desde**: el monto de compra desde el cual el envío es gratis (se compara con el subtotal ya con descuento). Vacío: no hay envío gratis. Tocá **Guardar envío gratis**.

El comprador ve el costo antes de pagar, así que revisá estos números con cuidado.

**Datos de la tienda.** Lo que la tienda muestra para contactarte: email, WhatsApp (con código de país y de área), horario, dirección, Instagram, Facebook y TikTok (enlaces completos). Un dato vacío no aparece. Acá también está el **Anuncio** de la franja de arriba (hasta 80 caracteres; vacío, muestra el envío gratis) y el **Umbral de stock bajo**. Tocá **Guardar**.

La **Vista previa** (a la derecha en la computadora; con el botón **Vista previa** en el celular) muestra el pie de la tienda y **Contactanos** con lo que estás escribiendo, antes de guardar. Si un dato está incompleto, la previa no lo muestra y te dice cuál es.

**Datos del vendedor y enlaces oficiales** (en la misma pantalla): razón social o nombre, CUIT, condición frente al IVA, domicilio y los enlaces a Data Fiscal, Defensa del Consumidor y Ventanilla Federal. Se ven al pie de la tienda tal como los escribas; un dato vacío no aparece. Cargalos como te los indiquen tu contador y tu abogado. En los enlaces pegá solo la dirección (la que empieza con `http`), no el código completo que da ARCA. Se aceptan solo sitios oficiales.

## 12. Actividad

**Actividad** es el registro de todo lo que se cambió desde el backoffice: precios, stock, publicar u ocultar, estados de pedidos, cupones, reseñas, envíos, portada y datos de la tienda, con fecha, el nombre de quien lo hizo, qué cambió ("antes → después") y a qué sección corresponde. Filtrá por **Sección** y por fechas. No se puede editar ni borrar, y se conserva 2 años. Sirve para saber quién cambió qué y cuándo.

## 13. Si algo no anda

| Qué pasa | Qué hacer |
|---|---|
| "No pudimos cargar los datos" o una pantalla en blanco | Tocá **Reintentar** o recargá la página. Si sigue, avisá a quien administra el servidor. |
| "Tu sesión venció" | Ingresá de nuevo; no se pierde lo ya guardado. |
| "El pedido cambió mientras lo mirabas" | Se actualizó solo: revisalo y repetí la acción. |
| Un cliente dice que pagó y el pedido no aparece como pagado | Puede tardar unos minutos en acreditarse. Si sigue igual, avisá a quien administra el servidor con el número de pedido. |
| La tienda muestra "mantenimiento" | Es una pausa breve por una actualización o un problema técnico; volvé a probar en unos minutos. |
| Perdiste el teléfono de la verificación | Usá un código de recuperación (entra una sola vez). Si no los tenés, avisá a quien administra el servidor. |

Qué datos conviene tener a mano para avisar de un problema: la hora, la pantalla, el número de pedido y el mensaje que ves.
