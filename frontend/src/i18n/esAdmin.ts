/**
 * The back office's texts (Spanish), apart from es.ts so that only the back office's chunk carries them: a shopper's
 * first load never downloads them (T-E6-27, RNF-11). Same rules as es.ts: one entry per text.
 */
import { formatNumber } from './formatNumber.ts';

/** T-E1-30: what a product can lack, as the badges and links name it. */
const GAP_NAMES = { variants: 'talles', price: 'precio', stock: 'stock', photos: 'fotos' };
type ProductGapName = keyof typeof GAP_NAMES;

interface OtherGaps {
  noPrice: number;
  noPhotos: number;
}

/** What else the products about to be published lack. */
function alsoLacking({ noPrice, noPhotos }: OtherGaps): string[] {
  return [
    ...(noPrice > 0 ? [`Sin precio, no se van a poder publicar: ${formatNumber(noPrice)}.`] : []),
    ...(noPhotos > 0 ? [`Sin fotos: ${formatNumber(noPhotos)}.`] : []),
  ];
}

export const esAdmin = {
  /** The name of the back office: beside the shop's logo, in the phone's menu and in every tab, "Pedidos · Admin". */
  title: 'Admin',
  nav: 'Secciones del panel',
  /** E8a navigation: the menu's groups, and its button and panel under 860 px. */
  navGroups: { sales: 'Ventas', catalog: 'Catálogo', marketing: 'Marketing', store: 'Tienda' },
  /** Under the name of who is signed in, at the bottom of the menu (D-E8-12, UC-51), and in its place without a name. */
  administrator: 'Administrador',
  administrators: 'Administradores',
  menu: 'Menú',
  closeMenu: 'Cerrar menú',
  closeSearch: 'Cerrar búsqueda',
  /** UC-39: the global search of the top bar (Ctrl+K). */
  search: {
    open: 'Buscar en todo',
    shortcut: 'Ctrl K',
    shortcutMac: '⌘ K',
    title: 'Buscar en el panel',
    label: 'Buscar pedidos, productos y clientes',
    placeholder: 'Pedido, producto o cliente…',
    hint: 'Escribí un número de pedido, un producto o el nombre o email de un cliente.',
    tooShort: 'Escribí al menos 2 letras.',
    searching: 'Buscando…',
    failed: 'No pudimos cargar esta búsqueda.',
    none: 'Sin resultados',
    hidden: 'oculto',
    groups: { orders: 'Pedidos', products: 'Productos', customers: 'Clientes' },
  },
  skipToContent: 'Ir al contenido',
  /** T-E7-158: under the words of an empty list with filters on. */
  listEmpty: {
    filteredHint: 'Probá con otra búsqueda o sacá algún filtro.',
  },
  summary: 'Resumen',
  /** UC-33: the summary the back office opens on. */
  dashboard: {
    title: 'Resumen',
    intro: 'Así está tu tienda hoy.',
    refresh: 'Actualizar',
    refreshing: 'Actualizando…',
    loading: 'Cargando el resumen…',
    loadError: 'No pudimos cargar el resumen.',
    /** The time of the last read, already formatted, e.g. "10:05". */
    updatedAt: (time: string) => `Actualizado a las ${time}`,
    autoRefresh: 'Actualizar cada 5 minutos',
    refreshOptions: 'Opciones de actualización',
    /** T-E8-32: only the screen's primary action; Cupones and Pedidos are in the side menu. */
    quick: { newProduct: 'Nuevo producto' },
    todo: {
      title: 'Para hacer hoy',
      /** The three levels of D-E8-12, most urgent first. */
      levels: { urgent: 'Urgente', operational: 'Operativo', inventory: 'Inventario' },
      paidOrders: 'Pedidos pagados por preparar',
      preparingOrders: 'Pedidos en preparación',
      receivedWithdrawals: 'Arrepentimientos sin resolver',
      pendingReviews: 'Reseñas por moderar',
      emailAlerts: 'Pedidos con email rebotado',
      /** T-E3-42: a chargeback, a second payment or one for another amount. */
      paymentAlert: (number: number) => `Revisar el pago del pedido #${String(number)}`,
      soldOutVariants: 'Variantes agotadas',
      /** T-E8-43: orders whose 30-minute reservation is running; the server cancels them when it ends. */
      awaitingPayment: 'Pagos pendientes, vencen a los 30 minutos',
      /** More than the first page of the list holds, e.g. "50+". */
      atLeast: (count: number) => `${formatNumber(count)}+`,
      nothing: '¡Todo al día! No hay nada pendiente.',
      /** E.g. "Con stock bajo (3 o menos)". */
      lowStock: (units: number) => `Con stock bajo (${formatNumber(units)} o menos)`,
    },
    sales: {
      title: 'Ventas',
      averageTicket: 'Ticket promedio del período',
      periodLabel: 'Período de las ventas',
      periods: { TODAY: 'Hoy', LAST_7_DAYS: '7 días', MONTH: 'Este mes', CUSTOM: 'Fechas' },
      from: 'Desde',
      to: 'Hasta',
      /** The dates the figures cover, e.g. "1 oct al 15 oct". */
      dates: (from: string, to: string) => (from === to ? from : `${from} al ${to}`),
      invalid: {
        missing: 'Elegí las dos fechas.',
        order: '“Desde” tiene que ser antes de “Hasta” o el mismo día.',
        future: '“Hasta” no puede ser después de hoy.',
        tooLong: 'Elegí un período de hasta 366 días.',
      },
      /** E.g. "3 pedidos". */
      orders: (count: number) => (count === 1 ? '1 pedido' : `${formatNumber(count)} pedidos`),
      /** The variation against the period before, e.g. "+50 %" or "−12 %". */
      variation: (percent: number) =>
        `${percent > 0 ? '+' : percent < 0 ? '−' : ''}${formatNumber(Math.abs(percent))}\u00a0%`,
      /** The average ticket without orders: words, never a dash alone (T-E8-43). */
      none: 'Sin pedidos',
      versus: {
        TODAY: 'vs. ayer',
        LAST_7_DAYS: 'vs. 7 días anteriores',
        MONTH: 'vs. mismos días del mes pasado',
        CUSTOM: (days: number) => (days === 1 ? 'vs. el día anterior' : `vs. ${formatNumber(days)} días anteriores`),
      },
      /** In place of the variation when nothing sold in the period before (T-E8-43). */
      noVariation: {
        TODAY: 'Sin datos de ayer',
        LAST_7_DAYS: 'Sin datos de los 7 días anteriores',
        MONTH: 'Sin datos del mes pasado',
        CUSTOM: 'Sin datos del período anterior',
      },
    },
    chart: {
      title: 'Ventas de la tienda',
      days: 'Días',
      months: 'Meses',
      kindLabel: 'Ver el gráfico por',
      empty: 'Todavía no hay ventas en este período.',
      emptyHint: 'Cuando alguien compre, lo vas a ver acá.',
      tableCaption: (kind: 'DAYS' | 'MONTHS') =>
        kind === 'DAYS' ? 'Ventas de los últimos 30 días' : 'Ventas de los últimos 12 meses',
      period: 'Período',
      amount: 'Monto',
      orders: 'Pedidos',
      /** Under the last bar of the days. */
      today: 'Hoy',
      /** What a bar says to screen readers when the arrow keys reach it, e.g. "15 oct: $ 12.000 · 3 pedidos". */
      reading: (period: string, amount: string, orders: string) => `${period}: ${amount} · ${orders}`,
    },
    lowStock: {
      title: 'Stock bajo',
      /** E.g. "Con 3 unidades o menos". */
      threshold: (units: number) =>
        `Con ${formatNumber(units)} ${units === 1 ? 'unidad' : 'unidades'} o menos`,
      none: 'Sin productos con stock bajo',
      soldOut: 'Agotado',
      available: (units: number) => (units === 1 ? '1 disponible' : `${formatNumber(units)} disponibles`),
      /** No count: the block counts variants of published products, sold-out ones included (decided on 2026-11-04). */
      seeAll: 'Ver en Stock',
    },
    bestSellers: {
      title: 'Productos más vendidos',
      subtitle: 'Últimos 30 días',
      none: 'Todavía no hay ventas en los últimos 30 días.',
      units: (count: number) => (count === 1 ? '1 unidad' : `${formatNumber(count)} unidades`),
    },
    recentOrders: {
      title: 'Pedidos recientes',
      none: 'Todavía no hay pedidos.',
      seeAll: 'Ver todos los pedidos',
    },
    activity: {
      title: 'Actividad reciente',
      seeAll: 'Ver toda la actividad',
      none: 'Todavía no hay cambios registrados.',
      loadError: 'No pudimos cargar la actividad.',
    },
    totals: {
      title: 'Totales',
      publishedProducts: 'Productos publicados',
      customers: 'Clientes registrados',
      /** Under the customers, e.g. "3 nuevos este mes". */
      newCustomers: (count: number) => (count === 1 ? '1 nuevo este mes' : `${formatNumber(count)} nuevos este mes`),
    },
    /** UC-46: "Tu tienda, lista", the store setup guide with the chibi. */
    setupGuide: {
      /** T-E8-43: while something is pending; with nothing pending there is no card. */
      title: 'Lista para abrir',
      /** How many of the items are done or omitted, e.g. "4 de 6 listos". */
      ready: (ready: number, total: number) => `${formatNumber(ready)} de ${formatNumber(total)} listos`,
      showSteps: 'Ver pasos',
      hideSteps: 'Ocultar pasos',
      /** What a row's mark means, for screen readers (T-E8-32). */
      states: { DONE: 'Listo', PENDING: 'Pendiente', OMITTED: 'Omitido', UNKNOWN: 'Sin comprobar' },
      configure: 'Configurar',
      /** A row's button name for screen readers: its visible words, then the item. */
      actionLabel: (action: string, item: string) => `${action}: ${item}`,
      check: 'Revisar',
      /** T-E8-43: what the store cannot open without, worked out from its own data. */
      opening: {
        STORE_DATA: 'Datos de la tienda completos',
        SHIPPING: 'Costos de envío cargados',
        MERCADO_PAGO: 'Mercado Pago configurado',
        PRODUCTS: 'Productos publicados',
      },
      /** What "Datos de la tienda" still lacks, e.g. "Falta: WhatsApp, CUIT". */
      missing: (names: string[]) => `Falta: ${names.join(', ')}`,
      missingNames: {
        whatsAppNumber: 'WhatsApp',
        email: 'email de contacto',
        legalName: 'razón social',
        taxId: 'CUIT',
        vatCondition: 'condición frente al IVA',
        legalAddress: 'domicilio legal',
      },
      provinces: (count: number) => `${formatNumber(count)} de 24 provincias con costo`,
      published: (count: number) => (count === 1 ? '1 publicado' : `${formatNumber(count)} publicados`),
      mercadoPagoPending: 'Se configura en el servidor, no desde acá.',
      unknown: 'No pudimos comprobarlo.',
      loadError: 'No pudimos cargar la guía de tu tienda.',
      saveError: 'No pudimos guardar el cambio.',
      omit: 'Omitir',
      /** The omit button's name for screen readers, with the item it omits. */
      omitLabel: (item: string) => `Omitir «${item}»`,
      showAgain: 'Volver a mostrar',
      showAgainLabel: (item: string) => `Volver a mostrar «${item}»`,
      items: {
        WHATSAPP: {
          title: 'Cargá el número de WhatsApp',
          why: 'Sin él, la tienda no muestra los botones para escribirte.',
        },
        EMAIL: {
          title: 'Cargá el email de contacto',
          why: 'Aparece en el pie de la tienda y en los emails a tus clientas.',
        },
        SIZE_GUIDES: {
          title: 'Categorías sin guía de talles',
          why: 'Sin guía, la ficha no muestra «Guía de talles».',
          action: 'Configurar guías',
        },
        PRODUCT_PHOTOS: {
          title: 'Productos publicados sin foto',
          why: 'En la tienda se ven con un fondo de color en lugar de la foto.',
          action: 'Cargar fotos',
        },
        INSTAGRAM: {
          title: 'Sumá tu Instagram',
          why: 'Aparece en el pie y en el menú de la tienda.',
        },
        HOME_BANNER: {
          title: 'Publicá el banner de la portada',
          why: 'Es la franja de personajes de la portada.',
        },
      },
    },
  },
  /** What the badge on "Pedidos" says to screen readers (T-E8-05). */
  paidWaiting: (count: number) =>
    count === 1 ? '1 pedido pagado por preparar' : `${String(count)} pedidos pagados por preparar`,
  orders: 'Pedidos',
  withdrawals: 'Arrepentimientos',
  customers: 'Clientes',
  products: 'Productos',
  categories: 'Categorías',
  coupons: 'Cupones',
  reviews: 'Reseñas',
  shipping: 'Envíos',
  storeSettings: 'Datos de la tienda',
  home: 'Portada',
  activity: 'Actividad',
  security: 'Seguridad',
  viewStore: 'Ver tienda',
  signOut: 'Cerrar sesión',
  loading: 'Cargando…',
  loadError: 'No pudimos cargar los datos.',
  actionError: 'No pudimos guardar el cambio. Revisá la conexión y probá de nuevo.',
  retry: 'Reintentar',
  /** T-E8-35: opens the filters of a list on a phone, with how many are on. */
  moreFilters: (on: number) => (on === 0 ? 'Filtros' : `Filtros (${String(on)})`),
  showMore: 'Ver más',
  save: 'Guardar',
  cancel: 'Cancelar',
  /** T-E8-53: what every question before deleting adds. */
  noUndo: 'No se puede deshacer.',
  /** T-E8-53: before leaving a screen with something unsaved or on its way; the screen adds what would be lost. */
  leave: { title: '¿Salir igual?', confirm: 'Salir', cancel: 'Quedarme' },
  saved: 'Cambios guardados.',
  saving: 'Guardando…',
  accessDenied: {
    title: 'Acceso denegado',
    body: 'Esta sección es solo para la administración de la tienda.',
  },
  signIn: {
    title: 'Ingresar al panel',
    email: 'Email',
    password: 'Contraseña',
    submit: 'Ingresar',
    submitting: 'Ingresando…',
    invalidCredentials: 'El email o la contraseña no son correctos.',
    /** The unlock time of an account locked after 5 failures (UC-04), e.g. "14:30". */
    locked: (time: string) => `La cuenta está bloqueada por seguridad hasta las ${time}.`,
    tooManyAttempts: 'Hubo demasiados intentos. Esperá un momento y probá de nuevo.',
    expired: 'Tu sesión venció. Ingresá de nuevo para seguir.',
    invited: 'Listo, guardamos tu contraseña. Ingresá con tu email; después vas a activar la verificación en dos pasos.',
    failed: 'No pudimos ingresar. Probá de nuevo en unos segundos.',
    codeTitle: 'Verificación en dos pasos',
    /** Above the title: where the owner is and which step of the sign-in it is. */
    step: (step: number, of: number) => `Panel · Paso ${String(step)} de ${String(of)}`,
    lastStep: 'Panel · Último paso',
    back: 'Usar otra cuenta',
    codeLabel: 'Código de verificación',
    codeHint: 'Abrí la app de autenticación y escribí los 6 números.',
    recoveryCodeLabel: 'Código de recuperación',
    recoveryCodeHint: 'Cada código de recuperación sirve una sola vez.',
    useRecoveryCode: '¿No tenés el teléfono? Usá un código de recuperación',
    useAppCode: 'Usar el código de la app',
    verify: 'Verificar',
    verifying: 'Verificando…',
    invalidCode: 'El código no es correcto o ya se usó.',
    expiredStep: 'Pasaron más de 5 minutos. Ingresá la contraseña de nuevo.',
    enrollTitle: 'Activá la verificación en dos pasos',
    enrollIntro:
      'Para proteger los datos de la tienda, el panel pide además un código de una app de autenticación (Google Authenticator, Microsoft Authenticator u otra). Escaneá el código QR con la app o escribí la clave a mano.',
    loadingEnrollment: 'Preparando…',
    qrAlt: 'Código QR para la app de autenticación',
    secretLabel: 'Clave para escribir a mano',
    enrollCodeLabel: 'Código que muestra la app',
    enroll: 'Activar',
    enrolling: 'Activando…',
    recoveryTitle: 'Guardá tus códigos de recuperación',
    recoveryIntro:
      'Si perdés el teléfono, cada uno de estos códigos te deja entrar una sola vez. Es la única vez que se muestran: guardalos en un lugar seguro.',
    download: 'Descargar los códigos',
    recoveryFileName: 'pijama-party-codigos-de-recuperacion.txt',
    saved: 'Guardé los códigos en un lugar seguro',
    continue: 'Entrar al panel',
  },
  categoryList: {
    title: 'Categorías',
    newName: 'Nueva categoría',
    create: 'Crear',
    empty: 'Todavía no hay categorías.',
    /** T-E8-45: an inactive category's row. */
    hiddenInStore: 'Oculta en la tienda',
    /** The switch of a row. */
    activeOf: (name: string) => `${name} activa en la tienda`,
    products: (count: number) => (count === 1 ? '1 producto' : `${formatNumber(count)} productos`),
    productsOf: (count: number, name: string) => `${count === 1 ? '1 producto' : `${formatNumber(count)} productos`} de ${name}`,
    /** The row's "⋯", and its handle. */
    more: (name: string) => `Más acciones de ${name}`,
    drag: 'Arrastrar para ordenar',
    rename: 'Renombrar',
    renameOf: (name: string) => `${name}, renombrar`,
    /** The field to rename a category, e.g. "Nuevo nombre de Pijamas". */
    renameLabel: (name: string) => `Nuevo nombre de ${name}`,
    moveUp: 'Subir',
    moveDown: 'Bajar',
    delete: 'Eliminar',
    keptByProducts: (count: number) => (count === 1 ? 'Tiene 1 producto, desactivala' : `Tiene ${formatNumber(count)} productos, desactivala`),
    confirmDelete: (name: string) => `¿Eliminar la categoría ${name}?`,
    slugUsed: (slug: string) => `Ya hay una categoría con ese nombre (dirección /categoria/${slug}).`,
    invalidName: 'El nombre tiene que tener letras o números y hasta 80 caracteres.',
    hasProducts: 'La categoría tiene productos, así que no se puede eliminar. Podés desactivarla.',
    notFound: 'La categoría ya no existe.',
    /** RNF-31.5: opens the category's size guide. */
    sizeGuide: 'Guía de talles',
    /** In a row: whether it has one, or just the link while that is not known. */
    withGuide: 'Con guía',
    withoutGuide: 'Sin guía',
    sizeGuideShort: 'Guía',
    sizeGuideOf: (name: string, hasGuide: boolean | null) =>
      `Guía de talles de ${name}${hasGuide === null ? '' : hasGuide ? ': con guía' : ': sin guía'}`,
  },
  sizeGuidePage: {
    /** RNF-31.5 (T-E5-11): the size guide of one category. */
    title: 'Guía de talles',
    /** E.g. "Guía de talles de Pijamas de mujer". */
    heading: (category: string) => `Guía de talles de ${category}`,
    back: 'Volver a categorías',
    hint: 'Nombrá las columnas (por ejemplo «Busto (cm)» o «Edad») y cargá una fila por talle. Se muestra en la ficha de cada producto de la categoría.',
    noGuide: 'Esta categoría todavía no tiene guía de talles.',
    columnsTitle: 'Columnas',
    columnLabel: (position: number) => `Columna ${String(position)}`,
    addColumn: 'Agregar columna',
    /** E.g. "Quitar la columna Busto (cm)". */
    removeColumn: (name: string) => `Quitar la columna ${name}`,
    rowsTitle: 'Talles',
    rowTitle: (position: number) => `Fila ${String(position)}`,
    sizeLabel: 'Talle',
    addRow: 'Agregar talle',
    removeRow: (position: number) => `Quitar la fila ${String(position)}`,
    moveUp: (position: number) => `Subir la fila ${String(position)}`,
    moveDown: (position: number) => `Bajar la fila ${String(position)}`,
    remove: 'Quitar',
    note: 'Nota (opcional)',
    noteHint: 'Por ejemplo, cómo tomarse las medidas.',
    delete: 'Eliminar guía',
    confirmDelete: '¿Eliminar la guía de talles?',
    confirmDeleteHint: 'Los productos de la categoría dejan de mostrarla.',
    deleted: 'Guía eliminada.',
    invalid: 'Revisá lo marcado.',
    invalidColumns: 'Entre 1 y 6 columnas con nombres distintos, de hasta 30 caracteres.',
    invalidRows: 'Entre 1 y 20 talles distintos, de hasta 20 caracteres, con un valor de hasta 20 caracteres en cada columna.',
    invalidNote: 'La nota puede tener hasta 500 caracteres.',
    notFound: 'La categoría ya no existe.',
  },
  homeBanner: {
    /** UC-32 (T-E7-13): the character banner of the home page. */
    pageTitle: 'Portada',
    intro: 'El banner de personajes se muestra en la portada de la tienda mientras está publicado.',
    published: 'Publicado',
    hiddenState: 'Oculto',
    title: 'Título',
    body: 'Texto (opcional)',
    linkText: 'Texto del enlace',
    linkPath: 'Destino del enlace',
    linkPathHint: 'Una página de la tienda, empezando con /. Por ejemplo /categoria/kigurumis o /ninos.',
    invalid: 'Revisá lo marcado.',
    invalidFields: {
      title: 'El título va de 1 a 60 caracteres.',
      body: 'El texto puede tener hasta 200 caracteres.',
      linkText: 'El texto del enlace va de 1 a 30 caracteres.',
      linkPath: 'Tiene que ser una página de esta tienda: empieza con una sola / y tiene hasta 200 caracteres.',
    },
    photoTitle: 'Foto',
    noPhoto: 'Todavía no hay foto.',
    addPhoto: 'Subir foto (JPG, PNG o WebP)',
    replacePhoto: 'Cambiar foto (JPG, PNG o WebP)',
    photoHint: 'Se achica en el teléfono antes de subirse y reemplaza a la foto actual.',
    previewTitle: 'Vista previa',
    previewNoTitle: 'Escribí un título',
    previewNoLink: 'Texto del enlace',
    publish: 'Publicar',
    hide: 'Ocultar',
    publishHint: 'Se publica lo guardado: guardá los cambios antes de publicar.',
    publishedNotice: 'El banner está publicado.',
    hidden: 'El banner está oculto.',
    parts: {
      photo: 'la foto',
      title: 'el título',
      linkText: 'el texto del enlace',
      linkPath: 'el destino del enlace',
    },
    /** E.g. "Para publicar falta la foto y el título." */
    incomplete: (missing: string[]) =>
      `Para publicar falta ${
        missing.length <= 1 ? (missing[0] ?? '') : `${missing.slice(0, -1).join(', ')} y ${missing.at(-1) ?? ''}`
      }.`,
  },
  /** UC-32 (T-E7-156): the photo of the "Adultos" card. */
  adultsPhoto: {
    title: 'Foto de Adultos',
    alt: 'La foto que muestra la tarjeta Adultos de la portada',
    replace: 'Cambiar la foto de Adultos (JPG, PNG o WebP)',
    hint: 'Va mejor una foto vertical, con las caras en la mitad de arriba: el nombre tapa la parte de abajo.',
    restore: 'Volver a la foto de la tienda',
    restored: 'La tarjeta volvió a la foto de la tienda.',
  },
  couponList: {
    title: 'Cupones',
    newCoupon: 'Nuevo cupón',
    create: 'Crear cupón',
    empty: 'Todavía no hay cupones.',
    inactive: 'Inactivo',
    /** UC-23: a coupon that applies on its own. */
    automatic: 'Automático',
    /** What an automatic coupon discounts, e.g. "Alcance: Pijamas, Camisón Luna". */
    scope: (targets: string) => `Alcance: ${targets}`,
    wholeCart: 'Alcance: todo el carrito',
    /** A scope target the catalog no longer has. */
    removed: 'Eliminado',
    /** The scope while the catalog names cannot be read, e.g. "Alcance: 3 categorías y productos". */
    scopeCount: (count: number) => `Alcance: ${String(count)} categorías y productos`,
    /** E.g. "10 % de descuento". */
    percentOff: (percent: number) => `${String(percent)} % de descuento`,
    /** E.g. "$ 2.000 de descuento". */
    amountOff: (amount: string) => `${amount} de descuento`,
    validBetween: (from: string, until: string) => `Vale del ${from} al ${until}`,
    validFrom: (from: string) => `Vale desde el ${from}`,
    validUntil: (until: string) => `Vale hasta el ${until}`,
    noExpiry: 'Sin vencimiento',
    minimum: (amount: string) => `Compra mínima: ${amount}`,
    /** The confirmed orders that used it, e.g. "Usos: 3 de 10", or "Usos: 3" without a maximum. */
    uses: (uses: number, maxUses: number | null) =>
      maxUses === null ? `Usos: ${String(uses)}` : `Usos: ${String(uses)} de ${String(maxUses)}`,
    edit: 'Editar',
    /** The title of a coupon being edited, e.g. "Editar VERANO10". */
    editing: (code: string) => `Editar ${code}`,
    deactivate: 'Desactivar',
    activate: 'Activar',
    delete: 'Eliminar',
    confirmDelete: (code: string) => `¿Eliminar el cupón ${code}?`,
    hasUses: 'El cupón ya se usó, así que no se puede eliminar. Podés desactivarlo.',
    notFound: 'El cupón ya no existe.',
  },
  couponForm: {
    code: 'Código',
    codeHint: 'De 3 a 20 letras, números o guiones. Se guarda en mayúsculas.',
    type: 'Tipo',
    types: { PERCENTAGE: 'Porcentaje', FIXED_AMOUNT: 'Monto fijo' },
    percent: 'Porcentaje de descuento (%)',
    amount: 'Monto de descuento ($)',
    validFrom: 'Vale desde',
    validUntil: 'Vale hasta',
    optional: 'Opcional.',
    maxUses: 'Usos máximos',
    maxUsesHint: 'Opcional. Vacío: sin límite.',
    minimum: 'Compra mínima ($)',
    minimumHint: 'Opcional. Vacío: sin mínimo.',
    /** UC-23, only when creating: it cannot change later. */
    automatic: 'Automático',
    automaticHint:
      'Se aplica solo cuando el carrito cumple las condiciones, sin escribir el código. El código es el nombre del descuento en el carrito. No se puede cambiar después.',
    scope: 'Alcance',
    scopeHint: 'Opcional. Sin elegir nada, descuenta todo el carrito. Hasta 100 categorías y productos en total.',
    /** How many targets are picked, e.g. "3 de 100 elegidos". */
    scopeCount: (count: number) => `${String(count)} de 100 elegidos`,
    categories: 'Categorías',
    products: 'Productos',
    productFilter: 'Buscar producto',
    noProducts: 'Ningún producto coincide.',
    /** A picked target the catalog no longer has; unticking it takes it out of the scope. */
    removed: 'Eliminado',
    scopeLoadError: 'No pudimos cargar las categorías y los productos.',
    codeUsed: (code: string) => `Ya hay un cupón con el código ${code}.`,
    invalid: 'Revisá los campos marcados.',
    errors: {
      CODE: 'De 3 a 20 letras, números o guiones, sin espacios en el medio.',
      DISCOUNT_VALUE: 'Un porcentaje entero de 1 a 100, o un monto de $ 0,01 a $ 10.000.000.',
      VALIDITY: 'La fecha de inicio no puede ser posterior a la de fin.',
      MAX_USES: 'Un número entero de 1 a 1.000.000.',
      MINIMUM_PURCHASE: 'Un monto de $ 0,01 a $ 10.000.000.',
      SCOPE: 'Solo un cupón automático tiene alcance, de hasta 100 categorías y productos.',
    },
  },
  shippingPage: {
    title: 'Envíos',
    zonesTitle: 'Costo de envío por provincia',
    zonesHint: 'En pesos. Vacío: no hay envío a esa provincia. $ 0: envío gratis a esa provincia.',
    saveZones: 'Guardar costos',
    common: 'Un mismo costo para todas ($)',
    commonHint: 'Completa las 24 provincias; después podés cambiar las que quieras.',
    applyToAll: 'Aplicar este costo a todas',
    appliedToAll: 'Listo. Revisá los costos y tocá "Guardar costos".',
    invalidCost: 'Un monto de $ 0 a $ 10.000.000.',
    invalidZones: 'Revisá los costos marcados.',
    freeShippingTitle: 'Envío gratis',
    threshold: 'Envío gratis desde ($)',
    thresholdHint: 'Se compara con el subtotal con descuento. Vacío: no hay envío gratis.',
    saveThreshold: 'Guardar envío gratis',
    invalidThreshold: 'Un monto de $ 0,01 a $ 10.000.000.',
  },
  /** UC-36 (T-E8-04): the store's contact data, networks, header strip and low-stock threshold. */
  /** UC-04 (T-E1-25): the administrator changes its password. */
  securityPage: {
    intro: 'La contraseña con la que entrás a este panel.',
    passwordTitle: 'Cambiar contraseña',
    labels: {
      current: 'Contraseña actual',
      replacement: 'Contraseña nueva',
      repeated: 'Repetí la contraseña nueva',
      code: 'Código de verificación',
    },
    hints: {
      current: undefined,
      replacement: '12 caracteres o más.',
      repeated: undefined,
      code: 'Los 6 números de tu app de autenticación, o un código de recuperación.',
    },
    missing: {
      current: 'Escribí tu contraseña actual.',
      replacement: 'Escribí la contraseña nueva.',
      repeated: 'Escribí otra vez la contraseña nueva.',
      code: 'Escribí el código.',
    },
    tooShort: 'Usá al menos 12 caracteres.',
    tooLong: 'Es demasiado larga. Usá hasta 72 caracteres; los acentos y la ñ cuentan doble.',
    different: 'Las dos contraseñas nuevas no son iguales.',
    wrongPassword: 'Esa no es tu contraseña actual.',
    invalidCode: 'El código no es correcto o ya se usó. Si ingresaste recién, esperá el siguiente de la app.',
    locked: (time: string) => `Por seguridad bloqueamos el ingreso hasta las ${time}. Probá de nuevo después.`,
    tooManyAttempts: 'Hiciste muchos intentos. Probá de nuevo en unos minutos.',
    error: 'No pudimos confirmar el cambio. Revisá la conexión y probá de nuevo.',
    submit: 'Cambiar contraseña',
    changed: 'Listo, cambiaste tu contraseña. Cerramos la sesión en tus otros dispositivos.',
  },
  /** UC-51: who can enter the back office. */
  administratorsPage: {
    intro: 'Quiénes pueden entrar a este panel. Todos pueden hacer lo mismo.',
    places: (taken: number, limit: number) => `${String(taken)} de ${String(limit)} lugares ocupados`,
    full: (limit: number) =>
      `Ya hay ${String(limit)} administradores, contando las invitaciones. Para invitar a otra persona, desactivá a alguien o cancelá una invitación.`,
    you: '(vos)',
    states: { ACTIVE: 'Activo', INVITED: 'Invitación enviada', DISABLED: 'Desactivado' },
    inviteTitle: 'Invitar a alguien',
    inviteIntro: 'Le mandamos un email con un enlace para elegir su contraseña. Sirve una sola vez, por 24 horas.',
    name: 'Nombre',
    email: 'Email',
    yourPassword: 'Tu contraseña',
    yourCode: 'Tu código de verificación',
    missingName: 'Escribí el nombre.',
    missingEmail: 'Escribí el email.',
    invite: 'Enviar invitación',
    inviting: 'Enviando…',
    invited: (email: string) => `Listo, le mandamos la invitación a ${email}.`,
    back: 'Volver',
    error: 'No pudimos confirmar el cambio. Revisá la conexión y mirá la lista antes de probar de nuevo.',
    actions: {
      resend: {
        button: 'Reenviar invitación',
        label: (name: string) => `Reenviar la invitación de ${name}`,
        title: (name: string) => `¿Reenviar la invitación a ${name}?`,
        explains: 'Le mandamos un email con un enlace nuevo. El anterior deja de funcionar.',
        done: ({ email }: { email: string }) => `Listo, le mandamos otra invitación a ${email}.`,
      },
      cancel: {
        button: 'Cancelar invitación',
        label: (name: string) => `Cancelar la invitación de ${name}`,
        title: (name: string) => `¿Cancelar la invitación de ${name}?`,
        explains: 'El enlace que recibió deja de funcionar y se libera su lugar.',
        done: ({ name }: { name: string }) => `Listo, cancelaste la invitación de ${name}.`,
      },
      disable: {
        button: 'Desactivar',
        label: (name: string) => `Desactivar a ${name}`,
        title: (name: string) => `¿Desactivar a ${name}?`,
        explains:
          'Se cierra su sesión en todos lados y no puede volver a entrar. Su nombre queda en la actividad. Si vuelve, la invitás de nuevo desde esta lista.',
        done: ({ name }: { name: string }) => `Listo, ${name} ya no puede entrar al panel.`,
      },
      inviteAgain: {
        button: 'Invitar de nuevo',
        label: (name: string) => `Invitar de nuevo a ${name}`,
        title: (name: string) => `¿Invitar de nuevo a ${name}?`,
        explains: 'Le mandamos un email con un enlace para elegir otra contraseña y activar otra vez la verificación en dos pasos.',
        done: ({ email }: { email: string }) => `Listo, le mandamos la invitación a ${email}.`,
      },
    },
    problems: {
      WRONG_PASSWORD: 'Esa no es tu contraseña.',
      INVALID_CODE: 'El código no es correcto o ya se usó. Si lo usaste recién, esperá el siguiente de la app.',
      INVALID_NAME: 'Escribí un nombre de hasta 100 caracteres.',
      INVALID_EMAIL: 'Revisá el email: no parece completo.',
      EMAIL_OF_A_CUSTOMER: 'Ese email ya es de un cliente de la tienda. No creamos nada: usá otro email.',
      EMAIL_OF_AN_ADMINISTRATOR:
        'Ese email ya es de un administrador. Buscalo en la lista; si está desactivado, invitalo de nuevo desde ahí.',
      LIMIT_REACHED: 'Ya no quedan lugares. Desactivá a alguien o cancelá una invitación.',
      CHANGED: 'Esta persona cambió mientras tanto. Volvé a la lista para ver cómo quedó.',
    },
  },
  /** UC-51: the page the link of the invitation opens. */
  invitationPage: {
    title: 'Te invitaron al panel',
    intro: 'Elegí la contraseña con la que vas a entrar al panel de la tienda.',
    password: 'Contraseña',
    hint: '12 caracteres o más.',
    submit: 'Guardar contraseña',
    invalidLink:
      'Este enlace no sirve: venció, ya se usó o está incompleto. Abrilo de nuevo desde el email o pedí otra invitación a quien te invitó.',
    error: 'No pudimos guardar la contraseña. Probá de nuevo en unos segundos.',
  },
  storeSettingsPage: {
    title: 'Datos de la tienda',
    intro: 'Lo que la tienda muestra para contactarte. Un dato vacío no aparece en la tienda.',
    contactTitle: 'Contacto',
    socialTitle: 'Redes sociales',
    /** T-E6-30 (RNF-30.2, RNF-30.3). */
    sellerTitle: 'Datos del vendedor y enlaces oficiales',
    sellerIntro: 'Se ven al pie de la tienda, tal como los escribas. Un dato vacío no aparece.',
    stripTitle: 'Franja de anuncios',
    stockTitle: 'Stock bajo',
    labels: {
      email: 'Email de contacto',
      whatsAppNumber: 'WhatsApp',
      openingHours: 'Horario de atención',
      address: 'Dirección',
      instagramUrl: 'Instagram',
      facebookUrl: 'Facebook',
      tiktokUrl: 'TikTok',
      announcement: 'Anuncio',
      lowStockThreshold: 'Umbral de stock bajo',
      legalName: 'Razón social o nombre',
      taxId: 'CUIT',
      vatCondition: 'Condición frente al IVA',
      legalAddress: 'Domicilio',
      dataFiscalUrl: 'Enlace a Data Fiscal',
      consumerDefenseUrl: 'Enlace a Defensa del Consumidor',
      federalClaimsUrl: 'Enlace a Ventanilla Federal',
    },
    hints: {
      email: 'Se muestra en “Contactanos” y en el pie.',
      whatsAppNumber: 'Con código de país y de área, por ejemplo +54 9 342 400-0000.',
      openingHours: 'Como querés que se lea, por ejemplo “Lunes a viernes de 9 a 18 h”.',
      address: 'Como la encuentra Google Maps, por ejemplo “San Martín 2000, Santa Fe”.',
      instagramUrl: 'El enlace completo, por ejemplo https://www.instagram.com/pijamaparty.zzz/',
      facebookUrl: 'El enlace completo, por ejemplo https://www.facebook.com/pijamaparty',
      tiktokUrl: 'El enlace completo, por ejemplo https://www.tiktok.com/@pijamaparty',
      announcement: 'Hasta 80 caracteres. Vacío: se muestra el envío gratis.',
      lowStockThreshold: 'Una variante con estas unidades o menos tiene stock bajo. 0: solo las agotadas.',
      legalName: 'Hasta 120 caracteres.',
      taxId: 'Los 11 números, con o sin guiones.',
      vatCondition: 'Escribila como te la indique tu contador. Hasta 60 caracteres.',
      legalAddress: 'El del vendedor; puede ser distinto de la dirección de Contacto. Hasta 160 caracteres.',
      dataFiscalUrl: 'El enlace de tu formulario Data Fiscal, por ejemplo http://qr.afip.gob.ar/?qr=…',
      consumerDefenseUrl: 'El enlace completo a la página oficial, de un sitio terminado en .gob.ar.',
      federalClaimsUrl: 'El enlace completo a la página oficial, de un sitio terminado en .gob.ar.',
    },
    errors: {
      email: 'Un email como hola@ejemplo.com, de hasta 254 caracteres.',
      whatsAppNumber: 'De 10 a 15 números, con código de país y de área.',
      openingHours: 'Hasta 80 caracteres, en una sola línea.',
      address: 'Hasta 120 caracteres, en una sola línea.',
      instagramUrl: 'Un enlace https:// a instagram.com con tu usuario.',
      facebookUrl: 'Un enlace https:// a facebook.com con tu página.',
      tiktokUrl: 'Un enlace https:// a tiktok.com con tu usuario.',
      announcement: 'Hasta 80 caracteres, en una sola línea.',
      lowStockThreshold: 'Un número entero de 0 a 1.000.',
      legalName: 'Hasta 120 caracteres, en una sola línea.',
      taxId: 'Ese CUIT no es válido: revisá los 11 números.',
      vatCondition: 'Hasta 60 caracteres, en una sola línea.',
      legalAddress: 'Hasta 160 caracteres, en una sola línea.',
      dataFiscalUrl: 'Un enlace completo a un sitio de afip.gob.ar o arca.gob.ar, sin el resto del código.',
      consumerDefenseUrl: 'Un enlace https:// a una página de un sitio terminado en .gob.ar.',
      federalClaimsUrl: 'Un enlace https:// a una página de un sitio terminado en .gob.ar.',
    },
    invalid: 'Revisá los datos marcados.',
    changed: 'Alguien guardó los datos desde otra pestaña. Cargamos los datos actuales: revisá y volvé a guardar.',
    previewTitle: 'Así se ve la franja',
    unsavedChanges: 'Hay cambios sin guardar en los datos de la tienda.',
  },
  orderList: {
    title: 'Pedidos',
    /** T-E8-46: the tabs, and what each says with its counter to a screen reader. */
    views: 'Pedidos por estado',
    viewNames: { hacer: 'Para hacer', enviados: 'Enviados', pendientes: 'Pago pendiente', cerrados: 'Vencidos y cancelados', todos: 'Todos' },
    viewCount: (name: string, count: string) => `${name}: ${count}`,
    /** Past the first page the list reads, e.g. "50+". */
    atLeast: (count: number) => `${formatNumber(count)}+`,
    /** The one status a link of the summary asks for, and what pressing it does. */
    onlyStatus: (status: string) => `Solo: ${status}`,
    clearStatus: 'quitar el filtro',
    placedIn: 'Fecha del pedido',
    card: 'Detalle del pedido',
    chooseOne: 'Elegí un pedido',
    chooseOneHint: 'Acá vas a ver sus productos, el comprador y el envío.',
    /** The table's header (T-E8-50). */
    columns: { number: 'Pedido', placed: 'Fecha', buyer: 'Comprador', destination: 'Destino', total: 'Total', status: 'Estado' },
    /** Where it goes: "Rosario, Santa Fe". */
    destination: (city: string, province: string) => `${city}, ${province}`,
    back: 'Volver',
    emptyToDo: '¡Todo al día! No hay pedidos para preparar ni para enviar.',
    empty: 'No hay pedidos.',
    emptyInStatus: 'No hay pedidos en este estado.',
    emptyFiltered: 'No hay pedidos con estos filtros.',
    /** T-E8-06: the search and the dates. */
    filters: 'Buscar pedidos',
    search: 'Buscar',
    searchHint: 'Número, nombre o email del comprador',
    searchInvalid: 'Escribí un número de pedido o al menos 2 letras.',
    from: 'Desde',
    to: 'Hasta',
    invalidPeriod: 'La fecha “Desde” no puede ser posterior a “Hasta”.',
    /** The order number, e.g. "#1001". */
    number: (number: number) => `#${String(number)}`,
  },
  /** T-E8-10, UC-34: "Clientes", the registered customers. */
  /** T-E8-46: the time of something of today or yesterday, e.g. "Hoy, 14:30". */
  today: (time: string) => `Hoy, ${time}`,
  yesterday: (time: string) => `Ayer, ${time}`,
  /** T-E8-44: the date chips over a list. */
  dateShortcuts: { WEEK: 'Esta semana', MONTH: 'Este mes', QUARTER: 'Últimos 3 meses', CUSTOM: 'Fechas' },
  customerList: {
    title: 'Clientes',
    filters: 'Buscar clientes',
    search: 'Buscar',
    searchHint: 'Nombre o email del cliente',
    searchInvalid: 'Escribí al menos 2 caracteres.',
    from: 'Registrados desde',
    to: 'Hasta',
    invalidPeriod: 'La fecha “Registrados desde” no puede ser posterior a “Hasta”.',
    /** T-E8-44: the chips, and the group they make for screen readers. */
    segments: 'Grupos de clientes',
    segmentNames: { WITH_ORDERS: 'Con pedidos', WITHOUT_ORDERS: 'Sin pedidos', FREQUENT: 'Frecuentes', NEW: 'Nuevos este mes' },
    registeredIn: 'Fecha de registro',
    order: 'Ordenar',
    orderNewest: 'Más recientes',
    orderMostOrders: 'Más pedidos',
    counter: (count: number) => (count === 1 ? '1 cliente' : `${formatNumber(count)} clientes`),
    /** Past what the page reads by itself. */
    onlyNewest: (count: number) => `Los grupos y el orden cuentan los ${formatNumber(count)} clientes más recientes.`,
    /** The open customer's side, for screen readers, and what it shows while none is open. */
    card: 'Ficha del cliente',
    chooseOne: 'Elegí un cliente',
    chooseOneHint: 'Acá vas a ver sus datos, sus direcciones y sus pedidos.',
    back: 'Volver',
    empty: 'Todavía no hay clientes registrados.',
    emptyFiltered: 'No encontramos clientes con esa búsqueda.',
    /** The registration date, as formatDate writes it. */
    since: (date: string) => `Desde el ${date}`,
    orders: (count: number) => (count === 1 ? '1 pedido' : `${formatNumber(count)} pedidos`),
  },
  /** T-E8-11, UC-34: a customer's profile. */
  customerProfile: {
    notFound: 'Esta cuenta no existe.',
    /** The registration date, as formatDate writes it. */
    since: (date: string) => `Cliente desde el ${date}`,
    figures: 'Compras del cliente',
    purchases: 'Compras',
    spent: 'Total gastado',
    lastPurchase: 'Última compra',
    noPurchases: 'Sin compras',
    /** Under "Compras": all the orders, e.g. "de 3 pedidos". */
    ofOrders: (count: number) => (count === 1 ? 'de 1 pedido' : `de ${formatNumber(count)} pedidos`),
    purchasesHint: 'Cuentan los pedidos pagados que no se cancelaron.',
    orders: 'Pedidos',
    noOrders: 'Todavía no hizo pedidos con su cuenta.',
    noOrdersHint: 'Los pedidos que hizo como invitado no se suman.',
    contact: 'Contacto',
    email: 'Email',
    verified: 'Verificado',
    unverified: 'Sin verificar',
    phone: 'Teléfono',
    noPhone: 'No guardó un teléfono.',
    writeEmail: 'Escribir un email',
    writeWhatsApp: 'Escribir por WhatsApp',
    /** What the chat opens with: nothing about the customer. */
    whatsAppText: '¡Hola! Te escribimos de Pijama Party Santa Fe.',
    allOrders: 'Ver todos sus pedidos',
    averageTicket: 'Ticket promedio',
    copy: 'Copiar',
    copied: 'Copiado',
    /** What the copy buttons say to a screen reader. */
    copyEmail: 'Copiar email',
    copyPhone: 'Copiar el teléfono',
    signIn: 'Ingresa con',
    providers: { GOOGLE: 'Google', FACEBOOK: 'Facebook' },
    noProviders: 'Email y contraseña',
    addresses: 'Direcciones',
    noAddresses: 'No guardó direcciones.',
    primary: 'Principal',
    /** "Santa Fe, Santa Fe (S3000ABC)". */
    cityLine: (city: string, province: string, postalCode: string) => `${city}, ${province} (${postalCode})`,
  },
  withdrawalList: {
    title: 'Arrepentimientos',
    filter: 'Estado',
    all: 'Todas',
    statuses: { RECEIVED: 'Pendiente', RESOLVED: 'Resuelta' },
    empty: 'No hay solicitudes de arrepentimiento.',
    emptyInStatus: 'No hay solicitudes en este estado.',
    /** The order it is for, e.g. "Pedido #1001". */
    order: (number: number) => `Pedido #${String(number)}`,
    outOfTerm: 'Fuera de término',
    /** Who and when, e.g. "Ana Pérez · pedida el 13/10/2026, 15:00". */
    requested: (buyerName: string, dateTime: string) => `${buyerName} · pedida el ${dateTime}`,
    resolvedAt: (dateTime: string) => `Resuelta el ${dateTime}`,
    resolve: 'Marcar resuelta',
    resolving: 'Guardando…',
    resolved: (code: string) => `Solicitud ${code} resuelta.`,
    alreadyResolved: 'Esa solicitud ya estaba resuelta. Actualizamos la lista.',
    notFound: 'No encontramos esa solicitud. Actualizamos la lista.',
  },
  /** UC-37 (T-E8-01): the changes made from the back office. */
  activityList: {
    title: 'Actividad',
    /** Who made the change (T-E8-57). */
    by: (name: string) => `por ${name}`,
    filters: 'Filtrar la actividad',
    area: 'Sección',
    all: 'Todas',
    from: 'Desde',
    to: 'Hasta',
    invalidPeriod: 'La fecha “Desde” no puede ser posterior a “Hasta”.',
    empty: 'Todavía no hay cambios registrados.',
    emptyFiltered: 'No hay cambios con estos filtros.',
    areas: {
      CATALOG: 'Catálogo',
      STOCK: 'Stock',
      ORDERS: 'Pedidos',
      PROMOTIONS: 'Cupones',
      REVIEWS: 'Reseñas',
      SHIPPING: 'Envíos',
      CONTENT: 'Portada',
      SETTINGS: 'Datos de la tienda',
      CUSTOMERS: 'Clientes',
      ACCOUNT: 'Ingresos',
    },
    actions: {
      CATEGORY_CREATED: 'Categoría creada',
      CATEGORY_RENAMED: 'Categoría renombrada',
      CATEGORIES_REORDERED: 'Categorías reordenadas',
      CATEGORY_DEACTIVATED: 'Categoría desactivada',
      CATEGORY_ACTIVATED: 'Categoría activada',
      CATEGORY_DELETED: 'Categoría eliminada',
      PRODUCT_CREATED: 'Producto creado',
      PRODUCT_UPDATED: 'Producto editado',
      PRODUCT_PUBLISHED: 'Producto publicado',
      PRODUCT_HIDDEN: 'Producto ocultado',
      VARIANTS_GENERATED: 'Variantes generadas',
      VARIANT_UPDATED: 'Variante editada',
      PRODUCT_IMAGE_UPLOADED: 'Foto subida',
      PRODUCT_IMAGES_REORDERED: 'Fotos reordenadas',
      PRODUCT_SIZE_TABLE_MARKED: 'Tabla de talles marcada o desmarcada',
      PRODUCT_IMAGE_DELETED: 'Foto eliminada',
      SIZE_GUIDE_SAVED: 'Guía de talles guardada',
      SIZE_GUIDE_DELETED: 'Guía de talles eliminada',
      STOCK_ADJUSTED: 'Stock ajustado',
      ORDER_STATUS_CHANGED: 'Estado del pedido cambiado',
      TRACKING_NUMBER_CORRECTED: 'Número de seguimiento corregido',
      WITHDRAWAL_RESOLVED: 'Arrepentimiento resuelto',
      COUPON_CREATED: 'Cupón creado',
      COUPON_UPDATED: 'Cupón editado',
      COUPON_ACTIVATED: 'Cupón activado',
      COUPON_DEACTIVATED: 'Cupón desactivado',
      COUPON_DELETED: 'Cupón eliminado',
      REVIEW_APPROVED: 'Reseña aprobada',
      REVIEW_REJECTED: 'Reseña rechazada',
      REVIEW_DELETED: 'Reseña eliminada',
      SHIPPING_ZONES_CHANGED: 'Costos de envío cambiados',
      FREE_SHIPPING_THRESHOLD_CHANGED: 'Envío gratis cambiado',
      HOME_BANNER_UPDATED: 'Banner de la portada editado',
      HOME_BANNER_PUBLISHED: 'Banner de la portada publicado',
      HOME_BANNER_HIDDEN: 'Banner de la portada ocultado',
      HOME_BANNER_PHOTO_REPLACED: 'Foto de la portada cambiada',
      STORE_SETTINGS_CHANGED: 'Datos de la tienda cambiados',
      CUSTOMER_VIEWED: 'Ficha de cliente consultada',
      ADMIN_SIGNED_IN: 'Ingreso al panel',
      SECOND_FACTOR_ENROLLED: 'Segundo factor configurado',
      RECOVERY_CODE_USED: 'Código de recuperación usado',
      ADMIN_PASSWORD_CHANGED: 'Contraseña del panel cambiada',
      ADMINISTRATOR_INVITED: 'Administrador invitado',
      ADMINISTRATOR_INVITATION_RESENT: 'Invitación reenviada',
      ADMINISTRATOR_INVITATION_CANCELLED: 'Invitación cancelada',
      ADMINISTRATOR_INVITATION_ACCEPTED: 'Invitación aceptada',
      ADMINISTRATOR_DISABLED: 'Administrador desactivado',
    },
    /** What an entry without a label of its own is about, so it still links to its section. */
    subjects: {
      CATEGORY: 'Categorías',
      HOME_BANNER: 'Banner de la portada',
      REVIEW: 'Reseñas',
      SHIPPING: 'Envíos',
      STORE_SETTINGS: 'Datos de la tienda',
    },
    /** The names of the changed fields; a key without a name here shows as it comes. */
    fields: {
      name: 'Nombre',
      order: 'Orden',
      description: 'Descripción',
      category: 'Categoría',
      material: 'Material',
      season: 'Temporada',
      audience: 'Público',
      variants: 'Variantes',
      sizes: 'Talles',
      colors: 'Colores',
      price: 'Precio',
      active: 'Activa',
      title: 'Título',
      body: 'Texto',
      linkText: 'Texto del enlace',
      linkPath: 'Destino del enlace',
      adultsPhoto: 'Foto de Adultos',
      quantity: 'Cantidad',
      stock: 'Stock',
      status: 'Estado',
      trackingNumber: 'Número de seguimiento',
      restock: 'Stock devuelto',
      code: 'Código',
      type: 'Tipo',
      value: 'Descuento',
      validFrom: 'Vale desde',
      validUntil: 'Vale hasta',
      maxUses: 'Usos máximos',
      minimumPurchase: 'Compra mínima',
      scopeProducts: 'Productos del cupón',
      scopeCategories: 'Categorías del cupón',
      cost: 'Costo de envío',
      threshold: 'Envío gratis desde',
      email: 'Email de contacto',
      whatsAppNumber: 'WhatsApp',
      openingHours: 'Horario de atención',
      address: 'Dirección',
      instagramUrl: 'Instagram',
      facebookUrl: 'Facebook',
      tiktokUrl: 'TikTok',
      announcement: 'Anuncio',
      lowStockThreshold: 'Umbral de stock bajo',
      legalName: 'Razón social o nombre',
      taxId: 'CUIT',
      vatCondition: 'Condición frente al IVA',
      legalAddress: 'Domicilio',
      dataFiscalUrl: 'Enlace a Data Fiscal',
      consumerDefenseUrl: 'Enlace a Defensa del Consumidor',
      federalClaimsUrl: 'Enlace a Ventanilla Federal',
    } as Readonly<Partial<Record<string, string>>>,
    /**
     * The values the server records as names (a yes/no, a choice); any other value shows as it comes. The order
     * statuses and coupon types come from their own screens' words.
     */
    values: {
      active: { true: 'Sí', false: 'No' },
      restock: { true: 'Sí', false: 'No' },
      season: { SUMMER: 'Verano', MID_SEASON: 'Media estación', WINTER: 'Invierno' },
      // T-E7-156: adults are saved as UNISEX; the other two only remain in entries from before.
      audience: { WOMEN: 'Mujer', MEN: 'Hombre', UNISEX: 'Adultos', KIDS: 'Niños' },
      adultsPhoto: { STORE: 'La de la tienda', CHOSEN: 'Foto subida' },
    } as Readonly<Partial<Record<string, Readonly<Partial<Record<string, string>>>>>>,
    /** A value the field did not have before, or no longer has. */
    noValue: '—',
    /** One changed field, e.g. "Precio: $20.000 → $22.000". */
    change: (field: string, before: string, after: string) => `${field}: ${before} → ${after}`,
  },
  /** UC-25 (T-E5-08): review moderation. */
  reviewList: {
    title: 'Reseñas',
    tabs: 'Estado de las reseñas',
    statuses: { PENDING: 'Pendientes', APPROVED: 'Aprobadas', REJECTED: 'Rechazadas' },
    empty: {
      PENDING: 'No hay reseñas pendientes.',
      APPROVED: 'No hay reseñas aprobadas.',
      REJECTED: 'No hay reseñas rechazadas.',
    },
    productGone: 'Producto eliminado',
    /** The accessible name of a rating, e.g. "4 de 5 estrellas". */
    rating: (count: number) => `${String(count)} de 5 estrellas`,
    /** Who and when it was last submitted, e.g. "Ana · enviada el 13/10/2026, 15:00". */
    submitted: (authorName: string, dateTime: string) => `${authorName} · enviada el ${dateTime}`,
    noText: 'Sin comentario.',
    approve: 'Aprobar',
    reject: 'Rechazar',
    delete: 'Eliminar',
    confirmDelete: (authorName: string) => `¿Eliminar la reseña de ${authorName}?`,
    approved: (authorName: string) => `Reseña de ${authorName} aprobada.`,
    rejected: (authorName: string) => `Reseña de ${authorName} rechazada.`,
    deleted: (authorName: string) => `Reseña de ${authorName} eliminada.`,
    notFound: 'No encontramos esa reseña. Actualizamos la lista.',
  },
  /** UC-18 (T-E8-07, D-E8-10): the packing slip, without prices, to go inside the parcel. */
  packingSlip: {
    print: 'Imprimir remito',
    /** The tab title, e.g. "Remito del pedido #1001". */
    title: (number: number) => `Remito del pedido #${String(number)}`,
    backToOrder: 'Volver al pedido',
    printAgain: 'Imprimir',
    notPrintable: 'Este pedido todavía no se pagó o ya se cerró: no tiene remito.',
    /** When it was placed, already formatted, e.g. "Pedido del 13/10/2026". */
    placedOn: (date: string) => `Pedido del ${date}`,
    recipient: 'Destinatario',
    items: 'Productos',
    product: 'Producto',
    size: 'Talle',
    color: 'Color',
    quantity: 'Cantidad',
    sku: 'SKU',
    shipment: 'Número de seguimiento',
  },
  orderDetail: {
    backToList: 'Volver a pedidos',
    /** T-E8-11: the order was opened from a customer's profile. */
    backToCustomer: 'Volver al cliente',
    notFound: 'No encontramos este pedido.',
    /** The order number, e.g. "Pedido #1001". */
    title: (number: number) => `Pedido #${String(number)}`,
    /** When it was placed, already formatted, e.g. "Hecho el 13/10/2026, 15:00". */
    placedAt: (dateTime: string) => `Hecho el ${dateTime}`,
    /** T-E8-46: its history; the steps not reached yet say so to a screen reader. */
    history: 'Historial del pedido',
    steps: { AWAITING_PAYMENT: 'Creado', PAID: 'Pagado', PREPARING: 'Preparando', SHIPPED: 'Enviado', DELIVERED: 'Entregado' },
    stepPending: ' (todavía no)',
    expiredUnpaid: (day: string) => `Venció el ${day} sin pago.`,
    expiredOn: (day: string) => `Venció el ${day}.`,
    /** Without a day when "Actividad" does not say it. */
    cancelled: (day: string | null) => (day === null ? 'Se canceló.' : `Se canceló el ${day}.`),
    more: 'Más acciones del pedido',
    whatsApp: 'WhatsApp',
    /** What the chat opens with: the order's number and nothing else about it. */
    whatsAppText: (number: number) => `¡Hola! Te escribimos de Pijama Party Santa Fe por tu pedido #${String(number)}.`,
    copyPhone: 'Copiar el teléfono',
    copyEmail: 'Copiar el email',
    copyAddress: 'Copiar dirección',
    copyShipment: 'Copiar el número de seguimiento',
    alerts: {
      /** The procedure code, and whether it came after the 10-day term. */
      WITHDRAWAL_REQUESTED: (code: string, outOfTerm: boolean) =>
        `El comprador pidió arrepentirse de la compra (trámite ${code}${outOfTerm ? ', fuera de término' : ''}). No lo envíes: coordiná la devolución.`,
      PAID_AFTER_CLOSING:
        'El pago se aprobó después de que el pedido venció o se canceló. Hacé el reembolso desde el panel de MercadoPago.',
      /** T-E3-42: they only warn; the order and its stock stay as they are. */
      CHARGED_BACK:
        'Hay un contracargo: la persona que compró desconoció el pago en su banco. Si no lo enviaste, esperá. Respondé el reclamo desde el panel de Mercado Pago, que tiene plazo.',
      DUPLICATE_PAYMENT:
        'Este pedido tiene más de un pago aprobado. Revisalos en el panel de Mercado Pago y devolvé el que sobra.',
      AMOUNT_MISMATCH:
        'Mercado Pago aprobó un pago por un monto distinto al total del pedido. Revisalo en su panel antes de enviar.',
      PAYMENT_REFUNDED:
        'Un pago de este pedido se devolvió en Mercado Pago. El pedido y el stock no cambiaron: revisalos antes de enviar.',
      PAYMENT_PARTIALLY_REFUNDED:
        'Parte de un pago de este pedido se devolvió en Mercado Pago. El pedido y el stock no cambiaron.',
      /** The buyer's phone, to call about the email that did not arrive. */
      BUYER_EMAIL_FAILED: (phone: string) =>
        `No pudimos enviarle el correo de confirmación al comprador. Llamalo o escribile al ${phone}.`,
      /** The buyer's phone, to confirm the address the email bounced from. */
      BUYER_EMAIL_BOUNCED: (phone: string) =>
        `El correo de confirmación rebotó: el email del comprador no existe o no recibe correos. Llamalo o escribile al ${phone} para confirmarlo.`,
    },
    buyer: 'Comprador',
    nationalId: (id: string) => `DNI ${id}`,
    address: 'Dirección de envío',
    /** Floor and apartment, e.g. "Piso 3, depto. B". */
    floorAndApartment: (floor: string | null, apartment: string | null) =>
      [floor === null ? null : `Piso ${floor}`, apartment === null ? null : `depto. ${apartment}`]
        .filter((part) => part !== null)
        .join(', '),
    items: 'Productos',
    /** A line's color, size, quantity and unit price, e.g. "Rosa · Talle M · 2 × $ 20.000". */
    lineDetail: (color: string, size: string, quantity: number, unitPrice: string) =>
      `${color} · Talle ${size} · ${String(quantity)}\u00a0×\u00a0${unitPrice}`,
    payment: (provider: string) => `Pago con ${provider === 'MERCADOPAGO' ? 'MercadoPago' : provider}`,
    /** T-E3-40: what the providers said of each payment, oldest first. */
    payments: {
      title: 'Intentos de pago',
      statuses: {
        APPROVED: 'Aprobado',
        REJECTED: 'Rechazado',
        PENDING: 'En revisión',
        PARTIALLY_REFUNDED: 'Devuelto en parte',
        REFUNDED: 'Devuelto',
        CHARGED_BACK: 'Contracargo',
        OTHER: 'Otro estado',
      },
      rejections: {
        INSUFFICIENT_FUNDS: 'Fondos insuficientes',
        BAD_CARD_DATA: 'Datos de la tarjeta mal cargados',
        CALL_FOR_AUTHORIZE: 'El banco pide autorizar el pago',
        CARD_DISABLED: 'Tarjeta deshabilitada',
        MAX_ATTEMPTS: 'Demasiados intentos con la misma tarjeta',
        HIGH_RISK: 'Mercado Pago lo frenó por seguridad',
        ISSUER_REJECTED: 'El banco no lo autorizó',
        AMOUNT_LIMIT: 'Supera el límite de la tarjeta',
        INSTALLMENTS: 'Cuotas no disponibles',
        PROCESSING_ERROR: 'Error al procesarlo en Mercado Pago',
        INVALID_CARD_TOKEN: 'Había que volver a cargar la tarjeta',
        OTHER: 'Otro motivo',
      },
      /** A rejection stored before the reasons were. */
      unknownReason: 'Motivo sin registrar',
    },
    shipment: 'Número de seguimiento',
    correctShipment: 'Corregir número',
    correctedShipment: 'Número de seguimiento corregido.',
    changeTo: 'Acciones del pedido',
    /** The action that moves the order to each status. */
    actions: {
      PREPARING: 'Preparar',
      SHIPPED: 'Marcar como enviado',
      DELIVERED: 'Marcar como entregado',
      CANCELLED: 'Cancelar pedido',
    },
    shipmentLabel: 'Número de seguimiento del correo',
    ship: 'Confirmar envío',
    restockQuestion: '¿Reponer el stock?',
    restockYes: 'Sí, volver a poner los productos a la venta',
    restockNo: 'No, el stock queda como está',
    confirmCancel: 'Confirmar cancelación',
    keep: 'Volver',
    changed: (status: string) => `Pedido actualizado: ${status}.`,
    stale: 'El pedido cambió mientras lo mirabas. Lo actualizamos: revisalo y probá de nuevo.',
    problems: {
      INVALID_TRANSITION: 'Este cambio de estado no está permitido.',
      MISSING_TRACKING_NUMBER: 'Ingresá el número de seguimiento.',
      INVALID_TRACKING_NUMBER: 'El número de seguimiento tiene que tener de 1 a 60 caracteres.',
      RESTOCK_DECISION_REQUIRED: 'Elegí si se repone el stock.',
      UNEXPECTED_FIELD: 'No pudimos guardar el cambio. Recargá la página y probá de nuevo.',
    },
  },
  productList: {
    title: 'Productos',
    create: 'Nuevo producto',
    importProducts: 'Importar productos',
    importPhotos: 'Importar fotos',
    empty: 'Todavía no hay productos.',
    published: 'Publicado',
    hidden: 'Oculto',
    variants: (count: number) => (count === 1 ? '1 variante' : `${String(count)} variantes`),
    noCategory: 'Sin categoría',
    /** T-E8-08: the search and the filters. */
    filters: 'Buscar productos',
    search: 'Buscar',
    searchHint: 'Nombre del producto o SKU.',
    searchInvalid: 'Escribí al menos 2 caracteres.',
    category: 'Categoría',
    allCategories: 'Todas',
    unknownCategory: 'Categoría que ya no existe',
    states: { PUBLISHED: 'Publicados', HIDDEN: 'Ocultos' },
    stock: 'Stock',
    allStock: 'Todos',
    stocks: { IN_STOCK: 'Con stock', LOW: 'Stock bajo', OUT: 'Agotados' },
    apply: 'Buscar',
    emptyFiltered: 'No hay productos con estos filtros.',
    /** T-E1-30: what is left to prepare. */
    ready: 'Listo para publicar',
    /** T-E8-55: the chips over the list. */
    chips: 'Estado y qué falta',
    allProducts: 'Todos',
    readinessOptions: {
      NO_PRICE: 'Falta precio',
      NO_STOCK: 'Falta stock',
      NO_PHOTOS: 'Faltan fotos',
      READY: 'Listo para publicar',
    },
    sort: 'Ordenar',
    sorts: { newest: 'Más nuevos', name: 'Nombre (A a Z)', leastStock: 'Menos stock primero' },
    /** The lowest price of its variants, e.g. "Desde $ 15.721". */
    from: (price: string) => `Desde ${price}`,
    noPrice: 'Sin precio',
    select: (name: string) => `Elegir ${name}`,
    selectPage: 'Elegir los de esta página',
    selectAll: (count: number) => `Elegir los ${formatNumber(count)} de la lista`,
    viewInStore: (name: string) => `Ver ${name} en la tienda (se abre en una pestaña nueva)`,
    /** The switch of a row: on while the product is published. */
    publishedSwitch: (name: string) => `Publicado: ${name}`,
    switchPublish: 'Publicar',
    switchHide: 'Ocultar',
    switchFailed: 'No pudimos guardar el cambio. Probá de nuevo.',
    pages: 'Páginas de productos',
    previous: 'Anterior',
    next: 'Siguiente',
    /** E.g. "1 a 50 de 323". */
    range: (from: number, to: number, total: number) =>
      `${formatNumber(from)} a ${formatNumber(to)} de ${formatNumber(total)}`,
    reading: 'Leyendo el resto de los productos…',
    /** T-E8-40: what is done to the ticked products. */
    bulk: {
      label: 'Productos elegidos',
      selected: (count: number) => (count === 1 ? '1 producto elegido' : `${formatNumber(count)} productos elegidos`),
      progress: (done: number, total: number) => `Guardando ${formatNumber(done)} de ${formatNumber(total)}…`,
      nothing: 'Los elegidos ya están así: no hay nada que cambiar.',
      publish: (count: number) => `Publicar (${formatNumber(count)})`,
      hide: (count: number) => `Ocultar (${formatNumber(count)})`,
      category: (count: number) => `Cambiar categoría (${formatNumber(count)})`,
      clear: 'Quitar selección',
      confirmPublish: (count: number, lacks: OtherGaps) => ({
        title: count === 1 ? '¿Publicar 1 producto?' : `¿Publicar ${formatNumber(count)} productos?`,
        text: alsoLacking(lacks).join(' '),
        confirm: 'Publicar',
        cancel: 'Cancelar',
      }),
      alsoLacking,
      confirmHide: (count: number) =>
        count === 1
          ? { title: '¿Ocultar 1 producto?', text: 'Deja de verse en la tienda.', confirm: 'Ocultar', cancel: 'Cancelar' }
          : { title: `¿Ocultar ${formatNumber(count)} productos?`, text: 'Dejan de verse en la tienda.', confirm: 'Ocultar', cancel: 'Cancelar' },
      confirmCategory: (count: number, name: string) => ({
        title: count === 1 ? `¿Pasar 1 producto a "${name}"?` : `¿Pasar ${formatNumber(count)} productos a "${name}"?`,
        confirm: 'Cambiar categoría',
        cancel: 'Cancelar',
      }),
      done: {
        publish: (count: number) => (count === 1 ? 'Se publicó 1 producto.' : `Se publicaron ${formatNumber(count)} productos.`),
        hide: (count: number) => (count === 1 ? 'Se ocultó 1 producto.' : `Se ocultaron ${formatNumber(count)} productos.`),
        category: (count: number) =>
          count === 1 ? 'Cambió de categoría 1 producto.' : `Cambiaron de categoría ${formatNumber(count)} productos.`,
      },
      failed: (count: number) => (count === 1 ? '1 no se pudo cambiar:' : `${formatNumber(count)} no se pudieron cambiar:`),
      reasons: {
        needsPrice: 'le falta una variante activa con precio',
        notFound: 'ya no existe',
        invalid: 'el servidor no aceptó sus datos; abrilo para revisarlo',
        connection: 'se cortó la conexión; probá de nuevo',
      },
      dismiss: 'Cerrar el resumen',
    },
  },
  /** UC-50: what is being edited, as the store would show it. */
  preview: {
    title: 'Vista previa: así se vería publicado',
    open: 'Vista previa',
    close: 'Cerrar la vista previa',
    enlarge: 'Ver en grande',
    size: 'Tamaño de pantalla',
    sizes: { phone: 'Celular', desktop: 'Escritorio' },
    view: 'Qué ver',
    views: { page: 'Ficha', card: 'Tarjeta' },
    hint: 'Podés tocar las fotos y los talles. Los enlaces y “Agregar” no hacen nada acá.',
    storeHint: 'Los enlaces y botones no hacen nada acá.',
    productFrame: 'Vista previa del producto',
    published: 'Publicado',
    hidden: 'Oculto',
    hiddenNote: 'Los clientes todavía no lo ven.',
    publishedSaved: 'Los clientes ya lo ven así.',
    publishedUnsaved: 'Los clientes ven lo último que guardaste.',
    noName: 'Sin nombre',
    noVariants: 'Sin un talle activo con precio, no se muestran ni el precio ni los talles.',
    noCard: 'La tarjeta aparece cuando un talle activo tiene precio.',
    stockUnknown: 'No pudimos leer el stock: los talles se ven agotados.',
    inactiveCategory: 'La categoría está inactiva: aunque lo publiques, la tienda no lo muestra.',
    storeFrame: 'Vista previa del pie y del contacto',
    storeSaved: 'Los clientes ya lo ven así.',
    storeUnsaved: 'Los clientes ven lo último que guardaste.',
    /** The typed values the store would not take yet, e.g. "Sin completar: CUIT, WhatsApp." */
    incomplete: (fields: string) => `Incompletos o con un formato que la tienda no acepta, por eso no se ven: ${fields}.`,
  },
  productForm: {
    newTitle: 'Nuevo producto',
    name: 'Nombre',
    description: 'Descripción',
    material: 'Material',
    season: 'Temporada',
    audience: 'Público',
    category: 'Categoría',
    pickCategory: 'Elegí una categoría',
    inactiveCategory: (name: string) => `${name} (inactiva)`,
    create: 'Crear producto',
    needsCategory: 'Para cargar productos, primero creá una categoría.',
    slugUsed: (slug: string) => `Ya hay un producto con ese nombre (dirección /producto/${slug}).`,
    invalid: 'Revisá los campos marcados.',
    errors: {
      CATEGORY: 'Elegí una categoría que exista.',
      NAME: 'De 1 a 120 caracteres, en una sola línea y con letras o números.',
      DESCRIPTION: 'Hasta 5000 caracteres.',
      MATERIAL: 'De 1 a 80 caracteres, en una sola línea.',
      SEASON: 'Elegí una temporada.',
      AUDIENCE: 'Elegí un público.',
    },
  },
  /** T-E1-30: the steps of a product's page and what is missing. */
  productSteps: {
    label: 'Pasos del producto',
    names: { details: 'Datos', variants: 'Talles', price: 'Precio y stock', photos: 'Fotos', publish: 'Publicar' },
    complete: ': completo',
    missing: ': falta',
    /** E.g. "Falta: stock" or "Falta: stock +1". */
    gap: (gap: ProductGapName, more: number) =>
      more === 0 ? `Falta: ${GAP_NAMES[gap]}` : `Falta: ${GAP_NAMES[gap]} +${String(more)}`,
    /** E.g. "Falta: stock (+2 más) →". */
    gapLink: (gap: ProductGapName, more: number) =>
      more === 0 ? `Falta: ${GAP_NAMES[gap]} →` : `Falta: ${GAP_NAMES[gap]} (+${String(more)} más) →`,
  },
  /** T-E8-54: before publishing something without stock. */
  noStock: {
    title: 'Este producto no tiene stock',
    text: 'Si lo publicás, se va a ver en la tienda como agotado y nadie va a poder comprarlo hasta que cargues stock.',
    titleMany: (lacking: number, chosen: number) =>
      `${formatNumber(lacking)} de los ${formatNumber(chosen)} productos que elegiste no ${lacking === 1 ? 'tiene' : 'tienen'} stock`,
    textMany:
      'Si los publicás, se van a ver en la tienda como agotados y nadie va a poder comprarlos hasta que cargues stock.',
    noPhotosEither: 'Tampoco tiene fotos.',
    already: (count: number) =>
      count === 1 ? '1 de los que elegiste ya está publicado.' : `${formatNumber(count)} de los que elegiste ya están publicados.`,
    loadStock: 'Cargar stock',
    publishAnyway: 'Publicar igual',
    noPhotos: {
      title: 'Este producto no tiene fotos',
      text: '¿Querés publicarlo igual?',
      confirm: 'Publicar igual',
      cancel: 'Cancelar',
    },
  },
  productEdit: {
    backToList: 'Volver a productos',
    notFound: 'No encontramos este producto.',
    details: 'Datos básicos',
    /** T-E8-38: the page's one save, for the details and every price typed. */
    saveChanges: 'Guardar cambios',
    allSaved: 'Guardado',
    pricesPending: 'Algunos precios no se guardaron. Revisalos en “Precio y stock”.',
    unsavedChanges: 'Hay cambios sin guardar en este producto.',
    saveFirst: 'Guardá los cambios antes de publicar.',
    state: 'Publicar',
    published: 'Publicado: se ve en la tienda.',
    hidden: 'Oculto: no se ve en la tienda.',
    publish: 'Publicar',
    publishing: 'Publicando…',
    hide: 'Ocultar',
    hiding: 'Ocultando…',
    /** T-E8-39: what the chibi says in "Publicar". */
    ready: '¡Está listo para publicar!',
    celebration: '¡Listo! Ya se ve en la tienda.',
    viewInStore: 'Ver en la tienda',
    locked: 'Todavía no se puede publicar. Falta:',
    recommended: 'Ya se puede publicar. Te recomendamos antes:',
    advice: 'Te recomendamos completar:',
    toDo: {
      variants: 'Cargar los talles y colores',
      price: 'Ponerle precio a una variante activa',
      stock: 'Cargar stock',
      photos: 'Agregar fotos',
    },
    needsPricedVariant: 'Para publicarlo, necesita al menos una variante activa con precio.',
  },
  variants: {
    title: 'Talles y colores',
    pricesTitle: 'Precio y stock',
    /** What the product already has. */
    current: (sizes: string, colors: string) => `Talles: ${sizes} · Colores: ${colors}`,
    sizes: 'Talles',
    colors: 'Colores',
    listHint: 'Separados por coma, por ejemplo: S, M, L',
    generate: 'Generar variantes',
    created: (count: number) =>
      count === 0
        ? 'Esas combinaciones ya existían: no se creó ninguna variante.'
        : count === 1
          ? 'Se creó 1 variante.'
          : `Se crearon ${String(count)} variantes.`,
    empty: 'Todavía no hay variantes. Cargá primero los talles y colores.',
    sku: 'SKU',
    /** The price field of one variant, e.g. "Precio de M, Rosa ($)". */
    priceLabel: (size: string, color: string) => `Precio de ${size}, ${color} ($)`,
    noPrice: 'Sin precio',
    savePrice: 'Guardar precio',
    /** T-E8-42: a warning, not an error. */
    unusualPrice: 'Revisá el precio: tiene centavos o no es múltiplo de $ 100. Si está bien, podés guardarlo igual.',
    active: 'Activa',
    /** The active switch of one variant, e.g. "M, Rosa activa". */
    activeLabel: (size: string, color: string) => `${size}, ${color} activa`,
    stock: 'Stock',
    stockLink: (size: string, color: string) => `Stock de ${size}, ${color}`,
    priceInvalid: 'Ingresá un precio en pesos, por ejemplo 12500 o 12500,50.',
    priceOutOfRange: 'El precio tiene que ser mayor que 0 y de hasta $ 10.000.000.',
    lastActivePriced:
      'Es la última variante activa con precio de un producto publicado. Para desactivarla, primero ocultá el producto.',
    notFound: 'La variante ya no existe.',
    problems: {
      INVALID_SIZE: 'Cada talle tiene que tener de 1 a 20 caracteres.',
      INVALID_COLOR: 'Cada color tiene que tener de 1 a 30 caracteres.',
      NO_SIZES: 'Ingresá al menos un talle.',
      NO_COLORS: 'Ingresá al menos un color.',
      REPEATED_SIZES: 'Hay talles repetidos.',
      REPEATED_COLORS: 'Hay colores repetidos.',
      TOO_MANY_SIZES: 'Un producto tiene como máximo 20 talles.',
      TOO_MANY_COLORS: 'Un producto tiene como máximo 20 colores.',
    },
  },
  /** UC-48: the photos of many products from a zip. */
  /** UC-48, UC-49. */
  importQueue: {
    busy: 'El servidor está ocupado.',
    notSent: 'No se pudo enviar. Revisá la conexión.',
    serverFailed: 'El servidor falló varias veces. Probá de nuevo en unos minutos.',
  },
  /** UC-49: products from a CSV. */
  productImport: {
    title: 'Importar productos',
    intro: 'Creá muchos productos juntos desde un archivo .csv. Se crean ocultos, sin fotos y con stock 0.',
    steps: [
      'Columnas: nombre, descripcion, precio y categoria. Son opcionales talles, colores, stock, precios_por_talle, material, temporada y publico.',
      'En precios_por_talle va el precio de los talles que no usan el general: "S=28000, M=27500". Con "L=" ese talle queda sin precio y no se vende hasta que se lo pongas.',
      'Temporada: Verano, Media estación o Invierno. Público: Adultos o Niños.',
      'El archivo va separado por comas, en UTF-8, con punto decimal en los precios. Hasta 1000 productos y 5 MB.',
      'Los productos que ya existen no se tocan.',
    ],
    file: 'Archivo .csv con los productos',
    reading: 'Revisando el archivo…',
    previewFailed: 'No pudimos revisar el archivo. Probá elegirlo de nuevo.',
    fileProblems: {
      TOO_LARGE: 'El archivo pesa más de 5 MB. Dividilo en varios.',
      NOT_UTF8: 'El archivo no está en UTF-8. Guardalo como "CSV UTF-8" y elegilo de nuevo.',
      BROKEN_QUOTES: 'No pudimos leer el archivo: hay comillas sin cerrar o mal puestas.',
      MISSING_COLUMNS:
        'La primera fila tiene que traer las columnas nombre, descripcion, precio y categoria, separadas por comas y sin repetir.',
      NO_PRODUCTS: 'El archivo no tiene productos.',
      TOO_MANY_PRODUCTS: 'El archivo tiene más de 1000 productos. Dividilo en varios.',
    },
    problems: {
      EMPTY_NAME: 'No tiene nombre.',
      INVALID_NAME: 'El nombre no es válido: hasta 120 caracteres, en una línea y con letras o números.',
      REPEATED_NAME: 'Otra fila anterior tiene el mismo nombre.',
      DESCRIPTION_TOO_LONG: 'La descripción tiene más de 5000 caracteres.',
      INVALID_DESCRIPTION: 'La descripción tiene caracteres invisibles que no se pueden guardar.',
      EMPTY_PRICE: 'No tiene precio.',
      INVALID_PRICE: 'El precio no es válido: va con punto decimal, sin separador de miles, mayor que 0 y hasta 10000000.',
      EMPTY_CATEGORY: 'No tiene categoría.',
      INVALID_CATEGORY: 'La categoría no es válida: hasta 80 caracteres, con letras o números.',
      INVALID_VARIANTS: 'Los talles o los colores no son válidos: están repetidos, son muy largos o son más de 20.',
      INVALID_SIZE_PRICES:
        'Los precios por talle no son válidos: van como "S=28000, M=27500", una vez cada talle, y solo con talles de la fila.',
      INVALID_MATERIAL: 'El material no es válido: hasta 80 caracteres, en una línea.',
      INVALID_SEASON: 'La temporada no es válida: va Verano, Media estación o Invierno.',
      INVALID_AUDIENCE: 'El público no es válido: va Adultos o Niños.',
    },
    misshapen: 'La fila no tiene la misma cantidad de columnas que la primera. Revisá las comas y las comillas.',
    unnamed: (row: number) => `Producto ${String(row)} del archivo`,
    preview: 'Vista previa',
    nothing: 'No hay productos nuevos para crear.',
    summary: (products: number) =>
      products === 1
        ? 'Todavía no se creó nada. Hay 1 producto nuevo.'
        : `Todavía no se creó nada. Hay ${String(products)} productos nuevos.`,
    sharedHint: 'Se usan en los productos que no traen estos datos en el archivo. Después los podés cambiar en cada uno.',
    defaultMaterial: 'Sin especificar',
    pick: 'Elegí una opción',
    confirm: (products: number) => (products === 1 ? 'Crear 1 producto' : `Crear ${String(products)} productos`),
    created: (count: number) => `Productos nuevos (${String(count)})`,
    meta: (category: string, price: string, sizes: string[], colors: string[]) =>
      [category, price, `Talles: ${sizes.join(', ')}`, `Colores: ${colors.join(', ')}`].join(' · '),
    review: {
      category: 'categoría',
      price: 'precio',
      sizePrices: 'precios distintos por talle',
      unpriced: 'talles sin precio',
      description: 'sin descripción',
      stock: 'stock no cargado',
    },
    sizePrice: (size: string, price: string | null) => `${size}: ${price ?? 'sin precio'}`,
    reviewLine: (notes: string[]) => `Revisar: ${notes.join(', ')}`,
    newCategories: (count: number) => `Categorías nuevas (${String(count)})`,
    existing: (count: number) => `Ya existen y no se tocan (${String(count)})`,
    rejected: (count: number) => `Filas con problemas (${String(count)})`,
    toClassify: (count: number) => `Categoría a revisar (${String(count)})`,
    goesTo: (category: string, original: string) => `va a ${category}. En el archivo dice "${original}".`,
    toPrice: (count: number) => `Precio a revisar: tiene centavos o no es múltiplo de $ 100 (${String(count)})`,
    bySize: (count: number) => `Precios distintos por talle (${String(count)})`,
    undescribed: (count: number) => `Sin descripción (${String(count)})`,
    stockIgnored: (count: number) => `Stock del archivo que no se carga (${String(count)})`,
    progress: {
      title: 'Creación de productos',
      stop: 'Detener',
      done: 'Listo: se crearon los productos. Están ocultos.',
      retry: (products: number) =>
        products === 1 ? 'Reintentar 1 producto' : `Reintentar ${String(products)} productos`,
      unfinished: (pending: number, rejected: number) =>
        pending > 0
          ? `Quedaron ${pending === 1 ? '1 producto' : `${String(pending)} productos`} por crear.`
          : `Terminó. ${rejected === 1 ? '1 producto no se pudo crear' : `${String(rejected)} productos no se pudieron crear`}.`,
      rejected: (count: number) => `Productos que no se crearon (${String(count)})`,
    },
    count: (created: number, total: number) => `${String(created)} de ${String(total)} creados`,
    now: (product: string) => `Creando ${product}`,
    categoryFailed: (category: string) => `No se pudo crear la categoría ${category}.`,
    refused: 'El servidor no aceptó los datos.',
    alreadyExists: 'Ya existía un producto con ese nombre.',
    downloads: 'Archivos para descargar',
    downloadsHint: 'El listado de carpetas trae los nombres que acepta "Importar fotos": sirve el de cualquiera de las dos columnas.',
    downloadReport: 'Descargar reporte',
    downloadFolders: 'Descargar listado de carpetas',
    results: { created: 'Creado', skipped: 'Omitido', problem: 'Con problemas', notCreated: 'No se creó' },
    reportColumns: ['producto_numero', 'nombre', 'slug', 'categoria', 'resultado', 'revisar', 'detalle', 'precios_por_talle'],
    folderColumns: ['carpeta_slug', 'nombre_exacto'],
    leave: 'Se están creando productos. Si salís, los que faltan no se crean.',
  },
  photoImport: {
    title: 'Importar fotos',
    intro: 'Subí las fotos de muchos productos juntas, en un archivo .zip con una carpeta por producto.',
    steps: [
      'El nombre de cada carpeta es el nombre exacto del producto, o la última parte de la dirección de su página en la tienda (por ejemplo, pijama-luna).',
      'Las fotos entran en el orden de su nombre: 1.jpg, 2.jpg, 3.jpg… Hasta 8 por producto.',
      'La foto de la tabla de talles tiene que llevar “tabla” en el nombre (por ejemplo, tabla.jpg o tabla-2.jpg): se marca sola y la abre el enlace “Ver tabla de talles”.',
      'El archivo puede pesar hasta 2 GB y traer hasta 1000 fotos.',
    ],
    file: 'Archivo .zip con las fotos',
    dropHint: 'También podés arrastrar el archivo y soltarlo acá.',
    reading: 'Revisando el archivo…',
    previewFailed: 'No pudimos revisar el archivo. Probá elegirlo de nuevo.',
    problems: {
      NOT_A_ZIP: 'No pudimos abrir el archivo: no es un .zip o está dañado.',
      ZIP_TOO_LARGE: 'El archivo pesa más de 2 GB. Dividilo en varios .zip.',
      TOO_MANY_FILES: 'El .zip tiene demasiados archivos (más de 3000). Dividilo en varios.',
      TOO_MANY_PHOTOS: 'El .zip tiene más de 1000 fotos. Dividilo en varios.',
      UNPACKS_TOO_LARGE: 'Las fotos del .zip pesan más de 2 GB descomprimidas. Dividilo en varios.',
      NO_PHOTOS: 'No encontramos fotos dentro de carpetas en el .zip.',
    },
    refusals: {
      UNSAFE_PATH: 'su ruta no es válida.',
      NO_FOLDER: 'está fuera de las carpetas de productos.',
      ENCRYPTED: 'tiene contraseña.',
      UNSUPPORTED_COMPRESSION: 'está comprimido de una forma que no podemos leer.',
      TOO_LARGE: 'pesa más de 30 MB.',
      NOT_A_PHOTO: 'no es una foto JPG, PNG o WebP.',
      REPEATED: 'es la misma foto que otra de la carpeta.',
      DAMAGED: 'está dañado.',
    },
    preview: 'Vista previa',
    nothing: 'No hay fotos nuevas para subir.',
    summary: (photos: number) =>
      photos === 1 ? 'Todavía no se subió nada. Hay 1 foto lista.' : `Todavía no se subió nada. Hay ${String(photos)} fotos listas.`,
    confirm: (photos: number) => (photos === 1 ? 'Subir 1 foto' : `Subir ${String(photos)} fotos`),
    matched: (count: number) => `Productos encontrados (${String(count)})`,
    folder: (name: string) => `Carpeta: ${name}`,
    toUpload: (photos: number) => (photos === 1 ? 'Se sube 1 foto' : `Se suben ${String(photos)} fotos`),
    alreadyUploaded: (photos: number) =>
      photos === 1 ? '1 foto ya estaba subida.' : `${String(photos)} fotos ya estaban subidas.`,
    sizeTables: 'Como tabla de talles',
    sizeTableCount: (tables: number) =>
      tables === 1 ? '1 es una tabla de talles.' : `${String(tables)} son tablas de talles.`,
    beyondLimit: 'No entran, el producto llega a 8 fotos',
    unknown: (count: number) => `Carpetas sin producto (${String(count)})`,
    unknownFolder: (photos: number) =>
      `ningún producto se llama así (${photos === 1 ? '1 foto' : `${String(photos)} fotos`}).`,
    repeatedFolder: (product: string) => `otra carpeta ya es de ${product}.`,
    refused: (count: number) => `Archivos rechazados (${String(count)})`,
    withoutPhotos: (count: number) => `Productos que siguen sin fotos (${String(count)})`,
    progress: {
      title: 'Subida de fotos',
      stop: 'Detener',
      done: 'Listo: se subieron todas las fotos.',
      retry: (photos: number) => (photos === 1 ? 'Reintentar 1 foto' : `Reintentar ${String(photos)} fotos`),
      unfinished: (pending: number, notUploaded: number) =>
        pending > 0
          ? `Quedaron ${pending === 1 ? '1 foto' : `${String(pending)} fotos`} por subir.`
          : `Terminó. ${notUploaded === 1 ? '1 foto no se pudo subir' : `${String(notUploaded)} fotos no se pudieron subir`}.`,
      rejected: (count: number) => `Fotos que no se subieron (${String(count)})`,
    },
    count: (uploaded: number, total: number) => `${String(uploaded)} de ${String(total)} subidas`,
    now: (product: string, photo: string) => `Subiendo ${product}, ${photo}`,
    zipGone: 'No pudimos leer el .zip. Si lo moviste o lo cambiaste, elegilo de nuevo.',
    leave: 'Se están subiendo fotos. Si salís, las que faltan no se suben.',
  },
  photos: {
    title: 'Fotos',
    empty: 'Todavía no hay fotos.',
    emptyHint: 'Agregá al menos una foto para que se vea bien en la tienda.',
    wholeProduct: 'Todo el producto',
    /** Alternative text of a photo in the back office, e.g. "Foto 2, Rosa". */
    alt: (position: number, color: string | null) =>
      color === null ? `Foto ${String(position)}` : `Foto ${String(position)}, ${color}`,
    moveUp: (position: number) => `Subir foto ${String(position)}`,
    moveDown: (position: number) => `Bajar foto ${String(position)}`,
    delete: (position: number) => `Eliminar foto ${String(position)}`,
    confirmDelete: (position: number) => `¿Eliminar la foto ${String(position)}?`,
    deleteConfirm: 'Eliminar',
    file: 'Agregar fotos (JPG, PNG o WebP)',
    fileHint: 'Podés elegir varias o sacarlas con la cámara. Se achican en el teléfono antes de subirse.',
    color: 'Color de las fotos',
    dropHint: 'También podés arrastrar las fotos y soltarlas acá.',
    retryAll: 'Reintentar las que fallaron',
    sizeTable: 'Es la tabla de talles',
    sizeTableOf: (position: number) => `La foto ${String(position)} es la tabla de talles`,
    sizeTableHint: 'Si una foto es la tabla de talles, marcala: queda al final y la abre el enlace “Ver tabla de talles”.',
    dragHint: 'Con el mouse podés arrastrar las fotos para cambiar el orden.',
    uploads: 'Fotos que se están subiendo',
    states: {
      shrinking: 'Preparando…',
      waiting: 'En espera',
      uploading: 'Subiendo…',
      uploaded: 'Subida',
      failed: 'No se subió',
      rejected: 'Rechazada',
    },
    progress: (name: string) => `Progreso de ${name}`,
    retryOne: (name: string) => `Reintentar ${name}`,
    dismiss: (name: string) => `Quitar ${name} de la lista`,
    dismissShort: 'Quitar',
    busy: 'El servidor está procesando otras fotos. Tocá “Reintentar” en unos segundos: la foto no se va a duplicar.',
    upload: 'Subir foto',
    uploading: 'Subiendo…',
    uploaded: 'Foto subida.',
    connectionLost: 'Se cortó la conexión. Tocá “Reintentar”: la foto no se va a duplicar.',
    retry: 'Reintentar',
    tooMany: 'Un producto tiene como máximo 8 fotos.',
    fileTooLarge: 'La foto pesa más de 10 MB.',
    problems: {
      UNSUPPORTED_FORMAT: 'El archivo no es una foto JPG, PNG o WebP.',
      TOO_LARGE: 'La foto es demasiado grande: hasta 10.000 píxeles por lado y 50 megapíxeles.',
      UNREADABLE: 'No pudimos leer la foto. Probá con otra.',
      UNKNOWN_COLOR: 'El producto no tiene ese color.',
      KEY_REUSED: 'No pudimos subir la foto. Elegila de nuevo y volvé a intentar.',
    },
    notFound: 'La foto ya no existe.',
  },
  stock: {
    title: 'Stock',
    backToProduct: 'Volver al producto',
    variantNotFound: 'No encontramos esta variante.',
    /** The variant whose stock is shown, e.g. "Pijama Luna · M, Rosa". */
    variant: (product: string, size: string, color: string) => `${product} · ${size}, ${color}`,
    onHand: (count: number) => (count === 1 ? 'Hay 1 unidad.' : `Hay ${String(count)} unidades.`),
    adjust: 'Ajustar stock',
    quantity: 'Cantidad (positiva suma, negativa resta)',
    decrease: 'Restar 1',
    increase: 'Sumar 1',
    note: 'Motivo (opcional)',
    submit: 'Guardar ajuste',
    submitting: 'Guardando…',
    adjusted: (count: number) => `Stock actualizado: ${count === 1 ? '1 unidad' : `${String(count)} unidades`}.`,
    quantityInvalid: 'Ingresá un número entero, sin decimales.',
    wouldGoNegative: (count: number) => `No alcanza el stock: hay ${String(count)}.`,
    wouldExceedMaximum: (count: number) =>
      `El stock no puede superar 1.000.000 de unidades: hay ${String(count)}.`,
    /** UC-16: the units held by orders awaiting payment cannot be subtracted. */
    wouldGoBelowReserved: (reserved: number, count: number) =>
      `No se puede: ${reserved === 1 ? 'hay 1 unidad reservada' : `hay ${String(reserved)} unidades reservadas`} ` +
      `por pedidos pendientes de pago. Hay ${String(count)}.`,
    problems: {
      INVALID_QUANTITY: 'La cantidad tiene que ser de −10.000 a 10.000, distinta de 0.',
      INVALID_NOTE: 'El motivo tiene que ser una sola línea de hasta 200 caracteres.',
      KEY_REUSED: 'No pudimos guardar el ajuste. Probá de nuevo.',
    },
    connectionLost: 'Se cortó la conexión. Volvé a tocar “Guardar ajuste”: el ajuste no se va a duplicar.',
    history: 'Movimientos',
    noMovements: 'Todavía no hay movimientos.',
    unknownUser: '—',
    types: {
      INITIAL_LOAD: 'Carga inicial',
      ADJUSTMENT: 'Ajuste',
      RESERVATION: 'Reserva',
      DEDUCTION: 'Venta',
      RELEASE: 'Liberación',
      RESTOCK: 'Reposición por cancelación',
    },
    /** A signed quantity, e.g. "+3" or "−2". */
    signedQuantity: (quantity: number) => (quantity > 0 ? `+${String(quantity)}` : `−${String(-quantity)}`),
  },
  /** T-E8-09, T-E8-41, UC-07: the Stock screen, every product with its sizes. */
  stockOverview: {
    title: 'Stock',
    lead: 'Primero lo que menos tiene. Escribí cuántas unidades hay de cada talle: Tab pasa al siguiente y Enter baja al próximo producto. Se guarda todo junto.',
    /** T-E8-47: not built yet; the button says so. */
    importCsv: 'Importar stock (CSV)',
    importSoon: 'Próximamente',
    filters: 'Buscar en el stock',
    search: 'Buscar',
    searchHint: 'Nombre del producto o SKU',
    category: 'Categoría',
    allCategories: 'Todas las categorías',
    unknownCategory: 'Categoría que ya no existe',
    filter: 'Stock',
    all: 'Todos',
    levels: { OUT: 'Sin stock', LOW: 'Stock bajo', HIDDEN: 'Ocultos' },
    /** Under a size with few units, where "Stock bajo" does not fit. */
    few: 'Bajo',
    empty: 'Todavía no hay variantes activas.',
    emptyFiltered: 'No hay productos con estos filtros.',
    units: (units: number) => formatNumber(units),
    unitsWord: (units: number) => (units === 1 ? 'unidad' : 'unidades'),
    availableUnits: (units: number) =>
      units === 0 ? 'Sin stock' : `${formatNumber(units)} ${units === 1 ? 'disponible' : 'disponibles'}`,
    /** Units held by orders awaiting payment (UC-16), e.g. "2 reservadas, quedan 3 para vender". */
    held: (reserved: number, available: number) =>
      `${formatNumber(reserved)} ${reserved === 1 ? 'reservada' : 'reservadas'}, ${available === 1 ? 'queda' : 'quedan'} ${formatNumber(available)} para vender`,
    heldShort: (reserved: number) => `${formatNumber(reserved)} reserv.`,
    hidden: 'Oculto',
    onlyColor: (color: string) => `Color: ${color}`,
    noColor: 'Sin color',
    /** The field of a size, e.g. "Stock talle 4 de Pijama Luna". */
    stockOf: (size: string, product: string) => `Stock ${size.charAt(0).toLowerCase()}${size.slice(1)} de ${product}`,
    /** What a size had before what is typed and not saved. */
    before: (units: number) => `Antes: ${formatNumber(units)}`,
    lessOne: (name: string) => `Restar una unidad: ${name}`,
    oneMore: (name: string) => `Sumar una unidad: ${name}`,
    unitsInvalid: 'Ingresá un número entero, 0 o más.',
    history: 'Movimientos',
    historyOf: (name: string) => `Movimientos: ${name}`,
    backToStock: 'Volver a Stock',
    closeHistory: 'Cerrar los movimientos',
    openHistory: 'Abrir en su página',
    size: 'Talle',
    moreOf: (product: string) => `Más acciones de ${product}`,
    viewProduct: 'Ver producto',
    setAll: 'Poner todos los talles en…',
    setAllTitle: (count: number, product: string) =>
      count === 1 ? `Cambiar el stock de ${product}` : `Poner los ${formatNumber(count)} talles de ${product} en la misma cantidad`,
    setAllUnits: 'Unidades de cada talle',
    setAllHint: 'Los campos quedan cambiados y se guardan con "Guardar".',
    setAllConfirm: 'Cambiar',
    setAllCancel: 'Cancelar',
    /** The bar of what is not saved yet. */
    pendingLabel: 'Cambios sin guardar',
    pending: (count: number) => (count === 1 ? '1 cambio sin guardar' : `${formatNumber(count)} cambios sin guardar`),
    progress: (done: number, total: number) => `Guardando ${formatNumber(done)} de ${formatNumber(total)}…`,
    note: 'Motivo (opcional)',
    save: 'Guardar',
    discard: 'Descartar',
    savedCount: (count: number) =>
      count === 1 ? 'Se guardó el stock de 1 talle.' : `Se guardó el stock de ${formatNumber(count)} talles.`,
    moved: (name: string, units: number) =>
      `${name}: quedó en ${formatNumber(units)}, porque el stock cambió mientras lo editabas.`,
    failedCount: (count: number) =>
      count === 1
        ? '1 talle no se pudo guardar. Está marcado con el motivo.'
        : `${formatNumber(count)} talles no se pudieron guardar. Están marcados con el motivo.`,
    connectionLost: 'Se cortó la conexión. Volvé a guardar: el cambio no se va a duplicar.',
    /** Leaving the screen with something not saved yet. */
    unsavedChanges: 'Hay cambios sin guardar en el stock.',
  },
  /** UC-47 (T-E8-31): the "?" after each screen's title, with the chibi and two or three lines on the screen. */
  screenHelp: {
    open: (screen: string) => `Ayuda: ${screen}`,
    close: 'Entendido',
    screens: {
      summary: [
        '"Para hacer hoy" junta lo que te espera: pedidos pagados por preparar, arrepentimientos sin resolver y reseñas por moderar.',
        'Cada número es un enlace a su pantalla, ya filtrada.',
        'Elegí el período para ver sus ventas y cuánto cambiaron.',
      ],
      orders: [
        'Un pedido pagado te espera: "Preparar", después "Marcar como enviado" con el número de seguimiento y al final "Marcar como entregado".',
        'Al cancelar un pedido pagado elegís si su stock vuelve.',
        'El dinero se devuelve desde el panel de MercadoPago o de MODO.',
      ],
      withdrawals: [
        'Cada pedido llega con su código de trámite y su pedido.',
        '"Fuera de término" es solo un aviso: decidís vos.',
        'Coordiná la devolución (la paga la tienda), cancelá el pedido, devolvé el dinero desde el medio de pago y marcalo como resuelto.',
      ],
      customers: [
        'Las clientas y clientes registrados, de los más nuevos a los más viejos; buscá por nombre o email.',
        'Abrí uno para ver sus datos y sus pedidos.',
      ],
      products: [
        'Elegí los talles y los colores: se arma una variante por combinación, cada una con su precio.',
        'Las fotos se convierten y se achican solas.',
        'Un producto oculto no se ve en la tienda.',
      ],
      categories: [
        'Creá, renombrá, ordená o desactivá categorías.',
        'Una categoría con productos no se puede borrar: desactivala.',
        'Cada una tiene su guía de talles, que se ve en la ficha de sus productos.',
      ],
      stock: [
        'Escribí cuántas unidades hay de cada talle y tocá "Guardar"; el motivo es opcional.',
        'En "⋯" de cada producto están sus movimientos y "Poner todos los talles en…".',
        'Las compras descuentan solas: ajustá solo lo que cambie fuera de la tienda.',
        'El umbral de stock bajo se elige en "Datos de la tienda".',
      ],
      coupons: [
        'Un cupón es un porcentaje o un monto fijo, con fechas, usos máximos y compra mínima si querés.',
        'Desactivalo para pausarlo sin perder sus usos.',
      ],
      reviews: [
        'Las reseñas nuevas esperan tu aprobación antes de verse en la tienda.',
        'Aprobar la muestra y la suma al promedio; rechazar la oculta.',
        'Si la clienta la edita, vuelve a pendiente.',
      ],
      home: [
        'El banner de personajes de la portada: foto, título, texto y botón.',
        'Guardá los cambios, mirá la vista previa y después publicá.',
        'Ocultarlo lo saca de la portada sin borrarlo.',
      ],
      shipping: [
        'Un costo por provincia; una provincia sin costo no tiene envío.',
        '$0 es envío gratis a esa provincia.',
        'El envío gratis desde un monto se compara con el subtotal después del descuento.',
      ],
      storeSettings: [
        'Lo que cargues acá se ve en la tienda: WhatsApp, email, horarios, dirección y redes.',
        'Los datos del vendedor y los enlaces oficiales van al pie de la tienda.',
        'El anuncio es la cinta de arriba de la tienda; vacío, muestra el envío gratis.',
        'El umbral de stock bajo decide de qué variantes te avisa el resumen.',
      ],
      activity: [
        'Cada cambio hecho en el panel queda anotado acá con el nombre de quien lo hizo, de lo más nuevo a lo más viejo.',
        'Filtrá por tipo y por fecha.',
      ],
      administrators: [
        'Pueden entrar hasta 3 personas, y todas pueden hacer lo mismo.',
        'A quien invitás le llega un email para elegir su contraseña. Vos nunca la ves.',
        'Desactivar a alguien cierra su sesión al instante. No podés desactivarte a vos.',
      ],
      security: [
        'Cambiá tu contraseña con la actual y un código de tu app de autenticación.',
        'Al cambiarla se cierra la sesión en tus otros dispositivos; en este seguís adentro.',
      ],
    },
  },
} as const;
