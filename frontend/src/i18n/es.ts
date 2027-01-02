/**
 * User-facing texts (Spanish). Code, API routes and identifiers stay in English; only these strings and the public
 * storefront paths (/categoria, /producto: UC-01) are shown to customers (CLAUDE.md "Language"). Keep one entry per
 * text so a future translation tool can take this file as is.
 */
import { formatNumber } from './formatNumber.ts';

/** T-E7-135: the delivery times (T-E5-12), written once: the FAQ, the product page and the order page read them here. */
export const DELIVERY_DAYS = { santaFe: '1 a 3 días hábiles', elsewhere: '3 a 7 días hábiles' } as const;
export const DELIVERY_SINCE = 'contados desde que se acredita el pago';

/** T-E7-136: the withdrawal term (UC-29) as the withdrawal page counts it: from the later of the two. */
const WITHDRAWAL_TERM =
  'Tenés 10 días corridos desde que recibís el producto o desde la compra, lo que ocurra último, para arrepentirte, sin costo para vos.';

export const es = {
  store: {
    name: 'Pijama Party Santa Fe',
  },
  /** WCAG 2.4.1: the first link of every storefront page. */
  skipToContent: 'Ir al contenido',
  /** T-E6-23 (RNF-31.1): the descriptions search engines show; drafted for the owner to review. */
  seo: {
    homeDescription: 'Pijamas y ropa de dormir para adultos y niños. Tienda online de Pijama Party Santa Fe.',
    categoryDescription: (category: string) => `${category}: pijamas y ropa de dormir de Pijama Party Santa Fe.`,
    categoriesDescription: 'Todas las categorías de Pijama Party Santa Fe, con fotos y la cantidad de productos de cada una.',
    faqDescription: 'Costos y plazos de envío, medios de pago y cambios de Pijama Party Santa Fe.',
    howToBuyDescription: 'Cómo comprar en Pijama Party Santa Fe: elegí tus pijamas, pagá y seguí tu pedido en pocos pasos.',
    returnsDescription: 'Cambios por talle o color dentro de los 30 días y arrepentimiento de compra en Pijama Party Santa Fe.',
    termsDescription: 'Términos y condiciones de compra en la tienda online de Pijama Party Santa Fe.',
    privacyDescription: 'Política de privacidad de Pijama Party Santa Fe: qué datos recogemos, para qué y cómo ejercer tus derechos.',
    cookiesDescription: 'Qué cookies usa la tienda de Pijama Party Santa Fe, cuáles son opcionales y cómo cambiar tu elección.',
    dataDeletionDescription: 'Cómo eliminar tu cuenta y tus datos personales de Pijama Party Santa Fe.',
    sizeGuidesDescription: 'Guía de talles de los pijamas de Pijama Party Santa Fe, con las medidas de cada categoría.',
    withdrawalDescription:
      'Botón de arrepentimiento de Pijama Party Santa Fe: revocá tu compra dentro de los 10 días corridos, sin costo.',
    /** The price (with "Desde" when prices differ), then the description cut at 200 characters. */
    productDescription: (price: string, description: string) =>
      description === '' ? price : `${price}. ${description}`,
  },
  catalog: {
    allTitle: 'Todos los productos',
    categoryTitle: 'Productos',
    fromPrice: 'Desde',
    soldOut: 'Agotado',
    /** D-05: a product created in the last 30 days. */
    isNew: 'Nuevo',
    /** T-E7-34: the newest products, in the empty cart and a search without results. */
    newest: 'Lo más nuevo',
    /** D-04: what a screen reader hears for the swatches of a card, e.g. "Colores: Rosa, Beige y Salvia". */
    colors: (colors: readonly string[]) =>
      `${colors.length === 1 ? 'Color' : 'Colores'}: ${new Intl.ListFormat('es', { type: 'conjunction' }).format(colors)}`,
    /** T-E7-71: beside the print circle of a card whose colors are named designs ("Snoopy en su casita"). */
    designs: (count: number) => `${String(count)} diseños`,
    /** T-E7-35: what a screen reader hears for the sizes in stock of a card, e.g. "Talles: S y L". */
    sizes: (sizes: readonly string[]) =>
      `${sizes.length === 1 ? 'Talle' : 'Talles'}: ${new Intl.ListFormat('es', { type: 'conjunction' }).format(sizes)}`,
    /** T-E7-141: before the only size of a product, "Talle 10", as its page says it (sizeText.ts). */
    sizeLabel: 'Talle',
    /** T-E7-130: of several sizes, one is left. */
    lastSizeLabel: 'Solo talle',
    lastSize: (size: string) => `Solo queda el talle ${size}`,
    /** T-E7-130: up to LOW_STOCK_UNITS units left among all its sizes. */
    lastUnits: 'Últimas unidades',
    /** The gray word before the sizes of a card, so a lone "4" reads as a size. */
    sizesLabel: 'Talles',
    /** D-11: the number of products that match, e.g. "1 producto" or "1.250 productos". */
    productCount: (count: number) =>
      `${formatNumber(count)} ${count === 1 ? 'producto' : 'productos'}`,
    showMore: 'Ver más productos',
    /** How far the visitor got, above "Ver más" (E7), e.g. "Mostrando 24 de 134". */
    seenOf: (seen: number, total: number) =>
      `Mostrando ${formatNumber(seen)} de ${formatNumber(total)}`,
    loading: 'Cargando productos…',
    loadingMore: 'Cargando…',
    backToTop: 'Volver arriba',
    /** The size "Infantil/Adulto" (T-E7-160). */
    wholeFamilySize: 'Chicos y grandes',
    emptyShop: 'Todavía no hay productos.',
    emptyShopHint: 'Volvé en un ratito: estamos preparando los pijamas.',
    emptyCategory: 'No hay productos en esta categoría.',
    seeAll: 'Ver todo el catálogo',
    loadError: 'No pudimos cargar los productos.',
    loadMoreError: 'No pudimos cargar más productos.',
    retry: 'Reintentar',
    noMatches: 'No encontramos eso con esos filtros.',
    /** T-E7-76: the support line under it. */
    noMatchesHint: 'Probá quitando algún filtro o explorá todo el catálogo.',
    clearFilters: 'Limpiar filtros',
    /** T-E7-76: a header link's filter ("Adultos") without products: no combination of filters to blame. */
    noneInLink: (link: string) => `Todavía no tenemos productos en ${link}.`,
    noneInLinkHint: 'Mientras tanto, mirá todo lo que hay en la tienda.',
    seeAllProducts: 'Ver todos los productos',
    /** T-E7-06: the grid or the list, kept for the visit. */
    view: 'Vista del listado',
    gridView: 'Ver en cuadrícula',
    listView: 'Ver en lista',
  },
  home: {
    /** UC-30 (T-E7-04): the fixed texts of the home page (D-03); changing them needs a deploy. */
    carousel: {
      label: 'Bienvenida',
      roleDescription: 'carrusel',
      slideRoleDescription: 'imagen',
      /** The label of a slide, e.g. "1 de 3". */
      slide: (position: number, total: number) => `${String(position)} de ${String(total)}`,
      showSlide: (position: number, total: number) => `Ver imagen ${String(position)} de ${String(total)}`,
      pause: 'Pausar carrusel',
      resume: 'Reanudar carrusel',
      /** The alternative texts of the slides' photos (D-15). */
      photos: {
        family: 'Una familia en pijama se ríe sentada en una cama.',
        popcorn: 'Una mamá y su hija en pijamas cortos y medias largas comparten pochoclos sobre la cama.',
        fort: 'Tres chicos en pijama se ríen dentro de un fuerte de sábanas con lucecitas.',
      },
    },
    /** T-E7-91: what the store sells, said plainly (the free-shipping amount is in the announcement ticker). */
    title: 'Pijamas con tus personajes favoritos, para toda la familia',
    text: 'Stitch, Hello Kitty, Spider-Man y muchos más. Envíos a todo el país.',
    discover: 'Descubrí la colección',
    audienceTitle: 'Elegí para quién',
    audienceText: 'Ropa cómoda para cada integrante de la familia.',
    /** T-E7-153: the section of the categories, and its link, which screen readers hear whole. */
    categoriesTitle: 'Comprá por categoría',
    allCategories: 'Ver todas',
    allCategoriesOf: 'las categorías',
    /** T-E7-11: below "Todos los productos" on the home page, as in the prototype. */
    listingText: 'Filtrá por talle, color, temporada y más.',
  },
  /** T-E7-156: who the products are for, the same everywhere: menu, cards, filters and back office. */
  audiences: { ADULTS: 'Adultos', KIDS: 'Niños' },
  /** T-E7-156: the pages /adultos and /ninos; the link previews say the same (messages.properties). */
  audiencePages: {
    ADULTS: {
      title: 'Pijamas para adultos',
      description: 'Pijamas y ropa de dormir para adultos, para ellos y para ellas, en Pijama Party Santa Fe.',
    },
    KIDS: {
      title: 'Pijamas para niños',
      description: 'Pijamas y ropa de dormir para niños, con sus personajes favoritos, en Pijama Party Santa Fe.',
    },
  },
  /** T-E7-153: the page with every category. */
  categories: {
    title: 'Todas las categorías',
    loadError: 'No pudimos cargar las categorías.',
  },
  filters: {
    /** The bar of buttons that open the panel at one group (T-E7-06). */
    bar: 'Filtrar por',
    /** A group's button with the number of its chosen values, e.g. "Talle (2)". */
    groupWithCount: (group: string, count: number) => (count === 0 ? group : `${group} (${String(count)})`),
    title: 'Filtros',
    /** T-E7-141: the phone's one button for them all, with how many are applied, e.g. "Filtros (2)". */
    open: (count: number) => (count === 0 ? 'Filtros' : `Filtros (${String(count)})`),
    close: 'Cerrar filtros',
    apply: 'Ver resultados',
    /** T-E7-128: how many products the panel's choices would show. */
    applyCount: (count: number) => `Ver ${formatNumber(count)} ${count === 1 ? 'resultado' : 'resultados'}`,
    resultCount: (count: number) => `${formatNumber(count)} ${count === 1 ? 'resultado' : 'resultados'}`,
    chosenInPanel: 'Filtros elegidos',
    noneChosen: 'Elegí talle, precio o lo que quieras.',
    inStockOnly: 'Solo con stock',
    inStockChip: 'Con stock',
    minPriceSlider: 'Precio mínimo',
    maxPriceSlider: 'Precio máximo',
    clear: 'Limpiar',
    loading: 'Cargando filtros…',
    loadError: 'No pudimos cargar los filtros.',
    retry: 'Reintentar',
    none: 'No hay filtros para estos productos.',
    size: 'Talle',
    color: 'Color',
    material: 'Material',
    season: 'Temporada',
    audience: 'Público',
    price: 'Precio',
    minPrice: 'Mínimo',
    maxPrice: 'Máximo',
    priceRangeError: 'El mínimo no puede ser mayor que el máximo.',
    priceInvalid: 'Ingresá montos en pesos, sin centavos.',
    seasons: { SUMMER: 'Verano', MID_SEASON: 'Media estación', WINTER: 'Invierno' },
    /** The sizes of the panel, apart by kind when there are several (changes to UC-02). */
    sizeKinds: { letters: 'Letras', numbers: 'Números', other: 'Otros' },
    /** A group's header says what is chosen in it, e.g. "M, L", or "3 elegidos" when that would not fit a phone. */
    chosenSummary: (values: readonly string[]) => {
      const joined = values.join(', ');
      return values.length === 1 || joined.length <= 20 ? joined : `${String(values.length)} elegidos`;
    },
    priceFrom: (min: string) => `Desde ${min}`,
    priceUpTo: (max: string) => `Hasta ${max}`,
    priceBetween: (min: string, max: string) => `${min} – ${max}`,
    /** The chips of the applied filters above the grid. */
    applied: 'Filtros aplicados',
    sizeChip: (size: string) => `Talle ${size}`,
    removeChip: (label: string) => `Quitar filtro ${label}`,
    clearAll: 'Limpiar todo',
  },
  product: {
    /** E7: back in history when the visitor came from the store, otherwise to the home page. */
    breadcrumbs: 'Ruta de navegación',
    home: 'Inicio',
    loading: 'Cargando producto…',
    loadError: 'No pudimos cargar el producto.',
    retry: 'Reintentar',
    fromPrice: 'Desde',
    material: 'Material',
    season: 'Temporada',
    gallery: 'Fotos del producto',
    /** Alternative text of a photo: name, color and view (RNF-31.4), e.g. "Pijama Luna, rosa, foto 2". */
    photoAlt: (name: string, color: string | null, position: number) =>
      color === null ? `${name}, foto ${String(position)}` : `${name}, ${color}, foto ${String(position)}`,
    showPhoto: (position: number) => `Ver foto ${String(position)}`,
    noPhoto: 'Sin fotos',
    /** T-E6-25: read by screen readers when a picked color moves its photos to the front of the gallery. */
    colorPhotos: (color: string, count: number) => `Fotos del color ${color} primero (${String(count)})`,
    /** UC-03: the question to the business about the picked variant, in WhatsApp; nothing about the visitor (R-05). */
    whatsAppAsk: 'Consultar por WhatsApp',
    /** WCAG 3.2.5: the link opens WhatsApp in a new tab, and says so. */
    whatsAppAskLabel: 'Consultar por WhatsApp (se abre en una pestaña nueva)',
    /** T-E7-137: a product without stock in any size; it asks, and promises no restock. */
    restockAsk: 'Consultar reposición por WhatsApp',
    restockAskLabel: 'Consultar reposición por WhatsApp (se abre en una pestaña nueva)',
    restockAskMessage: (name: string, link: string) => `Hola, ¿va a volver a haber stock de ${name}? ${link}`,
    /** T-E7-126: hidden until the owner confirms it (whatsAppReplyTime.ts). */
    whatsAppReplyTime: 'Te respondemos en el día',
    whatsAppAskMessage: (name: string, size: string, color: string | null, price: string, link: string) =>
      `¡Hola! Quería consultar por ${name}, talle ${size}${color === null ? '' : `, color ${color}`} (${price}). ${link}`,
    /** E7: the enlarged view of the main photo. */
    enlargePhoto: 'Ampliar foto',
    /** T-E8-27: the shortcut of a signed-in administrator to the product's form in the back office. */
    adminEdit: 'Editar producto',
    adminBar: 'Administración',
    adminBarNote: 'Solo la ves vos.',
    enlarged: 'Foto ampliada',
    closeEnlarged: 'Cerrar foto ampliada',
    /** The keyboard's way to the 2x zoom of the enlarged photo. */
    zoomPhoto: 'Acercar foto',
    previousPhoto: 'Foto anterior',
    nextPhoto: 'Foto siguiente',
    /** The position in the enlarged view, e.g. "2 / 5". */
    photoCount: (position: number, total: number) => `${String(position)} / ${String(total)}`,
    size: 'Talle',
    color: 'Color',
    /** The units to add (E7), from 1 to the available stock of the picked variant. */
    quantity: 'Cantidad',
    lessUnits: 'Restar una unidad',
    moreUnits: 'Sumar una unidad',
    /** The name of a color without stock, e.g. "Celeste, agotado", and of a size, "Talle 8, agotado" (T-E7-137). */
    soldOutOption: (value: string) => `${value}, agotado`,
    soldOutSize: (size: string) => `Talle ${size}, agotado`,
    /** The exact available stock of the picked size and color (UC-03). */
    available: (count: number) => (count === 1 ? 'Última unidad disponible' : `Hay ${String(count)} disponibles`),
    /** T-E7-126: few units left, from two up. */
    lastUnits: (count: number) => `¡Últimas ${String(count)}!`,
    /** T-E7-139: a size on the product's page, the cart and the checkout; which one says sizeText.ts. */
    oneSize: (name: string | null) => (name === null ? 'Talle único' : `Talle único · ${name}`),
    sizeNamed: (size: string) => `Talle ${size}`,
    noStock: 'Sin stock en este talle y color',
    /** T-E7-36: a picked color sold out in every size. */
    noStockInColor: 'Sin stock en este color',
    /** T-E1-31: the same two for a product with one color, which has nothing to say about it. */
    noStockInSize: 'Sin stock en este talle',
    noStockAtAll: 'Sin stock por ahora',
    /** T-E7-36: below a group still without a pick, once the add button was pressed. */
    pickSize: 'Elegí un talle',
    pickColor: 'Elegí un color',
    /** T-E7-120: the fixed bar's button on phones, without a size and without stock. */
    chooseSize: 'Elegí tu talle',
    soldOut: 'Sin stock',
    /** E7: what the fixed bar on phones says is picked, e.g. "Talle M · Rosa"; null without picks. */
    pickedSummary: (sizeText: string | null, color: string | null) => {
      const parts = [sizeText, color].filter((part) => part !== null);
      return parts.length === 0 ? null : parts.join(' · ');
    },
    addToCart: 'Agregar al carrito',
    /**
     * T-E7-87: "Agregar al carrito" in two parts, so a narrow button hides the second from view and keeps it for
     * screen readers. Together they are addToCart (addMotion.test.tsx).
     */
    addToCartShort: 'Agregar',
    addToCartRest: 'al carrito',
    /** T-E7-94: share the product, through the system's sheet or by copying its address. */
    share: 'Compartir',
    shareCopied: 'Enlace copiado',
    shareCopyFailed: 'Copiá el enlace de la barra del navegador.',
    adding: 'Agregando…',
    /** E7 motion: the add button confirms a successful add for a moment. */
    added: '¡Agregado!',
    /** UC-08: an add above the available stock, e.g. "Solo quedan 3". */
    onlyLeft: (count: number) =>
      count === 0 ? 'Sin stock' : count === 1 ? 'Solo queda 1' : `Solo quedan ${String(count)}`,
    noLongerAvailable: 'Este producto ya no está disponible.',
    addError: 'No pudimos agregar el producto. Probá de nuevo.',
    /** RNF-31.5: the size guide of the category, in a dialog opened beside "Talle" (T-E7-36). */
    sizeGuide: 'Guía de talles',
    /** T-E7-112: the link beside the sizes; the panel it opens is titled as the size guide. */
    openSizeGuide: 'Ver tabla de talles',
    sizeTableAlt: (product: string, index: number, total: number) =>
      total === 1 ? `Tabla de talles de ${product}` : `Tabla de talles ${String(index)} de ${String(total)} de ${product}`,
    sizeTableHint: 'Tocá la tabla para verla más grande.',
    /** T-E7-122: instead of an enlarged photo that did not load, with "Reintentar". */
    photoError: 'No pudimos cargar la imagen.',
    closeSizeGuide: 'Cerrar guía de talles',
    sizeGuideTable: 'Tabla de talles',
    /** A blank value of the size guide. */
    noMeasure: '–',
    /** T-E7-80: under the guide's title, instead of " (cm)" after every column. */
    allInCentimeters: 'Todas las medidas están en centímetros.',
    /** T-E7-121: the folding sections below the add button; "Envíos y entregas" repeats the FAQ's answer. */
    description: 'Descripción',
    seeMore: 'Ver más',
    seeLess: 'Ver menos',
    deliveries: 'Envíos y entregas',
    returns: 'Cambios y devoluciones',
    returnsText: WITHDRAWAL_TERM,
    returnsLink: 'Cómo cambiar o devolver un producto',
    /** E7 (D-07): the shipping cost of one province, the same the checkout charges (UC-12). */
    shipping: 'Calculá el envío',
    chooseProvince: 'Elegí tu provincia',
    shippingTo: (province: string, cost: string) => `Envío a ${province}: ${cost}`,
    freeShippingTo: (province: string) => `Envío gratis a ${province}`,
    shippingLoading: 'Buscando el costo…',
    /** T-E7-135: a province without a cost loaded; then the link to WhatsApp. */
    noShippingCost: 'Todavía no tenemos el costo para esa provincia',
    askShippingCost: 'consultanos por WhatsApp',
    /** E7 (D-08): the newest products of the same category, below the product. */
    related: 'Completá tu look',
    /** T-E7-33: the last products this browser opened. */
    recentlyViewed: 'Vistos recientemente',
  },
  reviews: {
    /** UC-24 (T-E5-07): the approved reviews on the product page. */
    product: {
      title: 'Opiniones',
      /** The average and count, e.g. "4,5 · 12 opiniones". */
      summary: (average: string, count: number) =>
        `${average} · ${count === 1 ? '1 opinión' : `${String(count)} opiniones`}`,
      /** The accessible name of the average, e.g. "4,5 de 5 estrellas". */
      stars: (average: string) => `${average} de 5 estrellas`,
      /** The accessible name of a review's rating, e.g. "4 de 5 estrellas". */
      rating: (count: number) => `${String(count)} de 5 estrellas`,
      empty: 'Todavía no hay opiniones de este producto.',
      loading: 'Cargando opiniones…',
      loadError: 'No pudimos cargar las opiniones.',
      retry: 'Reintentar',
      more: 'Ver más opiniones',
      loadingMore: 'Cargando…',
      moreError: 'No pudimos cargar más opiniones. Probá de nuevo.',
    },
    /** UC-24: the customer's own review on the product page. */
    mine: {
      title: 'Tu opinión',
      signIn: 'Ingresá',
      signInToReview: 'para dejar tu opinión si compraste este producto.',
      loading: 'Cargando tu opinión…',
      loadError: 'No pudimos cargar tu opinión.',
      notABuyer: 'Solo pueden opinar quienes compraron este producto.',
      statusLabel: 'Estado:',
      status: { PENDING: 'En revisión', APPROVED: 'Publicada', REJECTED: 'No publicada' },
      rating: 'Tu calificación',
      /** The accessible name of a rating, e.g. "4 estrellas". */
      stars: (count: number) => (count === 1 ? '1 estrella' : `${String(count)} estrellas`),
      yourRating: (count: number) => `Tu calificación: ${count === 1 ? '1 estrella' : `${String(count)} estrellas`}.`,
      pickRating: 'Elegí una calificación de 1 a 5 estrellas.',
      text: 'Contanos qué te pareció (opcional)',
      /** Characters typed of the most allowed, e.g. "120/1000". */
      count: (typed: number, max: number) => `${String(typed)}/${String(max)}`,
      textTooLong: (max: number) => `El texto puede tener hasta ${formatNumber(max)} caracteres.`,
      send: 'Enviar opinión',
      save: 'Guardar cambios',
      sending: 'Enviando…',
      sent: '¡Gracias! Tu opinión se publicará cuando la revisemos.',
      error: 'No pudimos guardar tu opinión. Probá de nuevo.',
    },
  },
  cart: {
    title: 'Mi carrito',
    /** The header button with the units in the cart, e.g. "Carrito, 3 productos". */
    open: (count: number) =>
      count === 0 ? 'Carrito' : count === 1 ? 'Carrito, 1 producto' : `Carrito, ${String(count)} productos`,
    close: 'Cerrar carrito',
    loading: 'Cargando carrito…',
    loadError: 'No pudimos cargar el carrito.',
    retry: 'Reintentar',
    empty: 'Tu carrito está vacío.',
    emptyHint: 'Tu próxima noche de pijamas empieza acá.',
    keepShopping: 'Ir a la tienda',
    /** Alternative text of an item's photo (RNF-31.4), e.g. "Pijama Luna, Rosa". */
    photoAlt: (name: string, color: string | null) => (color === null ? name : `${name}, ${color}`),
    /** An item's color, when it has one, and size, e.g. "Rosa · Talle M". */
    variant: (color: string | null, sizeText: string) => (color === null ? sizeText : `${color} · ${sizeText}`),
    /** The quantity control of an item (UC-09), named after its product, e.g. "Cantidad de Pijama Luna". */
    quantityOf: (name: string) => `Cantidad de ${name}`,
    decrease: (name: string) => `Restar una unidad de ${name}`,
    increase: (name: string) => `Sumar una unidad de ${name}`,
    /** T-E7-133: the units beside the title, and one unit's price when there are more. */
    units: (count: number) => `(${String(count)})`,
    each: (price: string) => `${price} c/u`,
    /** T-E7-133: why "+" is off. */
    maxReached: (available: number) =>
      available === 1 ? 'Es la última que queda.' : `Llegaste al máximo: quedan ${String(available)}.`,
    remove: 'Quitar',
    removeLabel: (name: string) => `Quitar ${name} del carrito`,
    /** The notices of a request that failed, with "Reintentar". */
    changeFailed: (name: string) => `No pudimos cambiar la cantidad de ${name}.`,
    removeFailed: (name: string) => `No pudimos sacar ${name} del carrito.`,
    /** An UNAVAILABLE item: sold out or no longer sold; it is not bought. */
    soldOut: 'Sin stock',
    /** An INSUFFICIENT_STOCK item, after "Solo quedan N". */
    lowerToBuy: 'Bajá la cantidad para comprarlo.',
    /** A changed unit price, read before the struck-through previous one and the current one. */
    previousPrice: 'Precio anterior',
    currentPrice: 'Precio actual',
    pricesChanged: 'Cambiaron los precios de algunos productos.',
    acknowledge: 'Entendido',
    acknowledgeError: 'No pudimos confirmar los precios. Probá de nuevo.',
    unknownProduct: 'Producto no disponible',
    subtotal: 'Subtotal',
    /** T-E7-133: the cart does not know the province yet; the checkout says the cost (UC-12). */
    shipping: 'Envío',
    shippingLater: 'Se calcula al comprar',
    totalNow: (total: string) => `Total del carrito: ${total}`,
    securePayment: 'Pagás de forma segura con Mercado Pago',
    /** T-E7-133: only with INSTALLMENTS_WITHOUT_INTEREST filled in, e.g. "3 y 6 cuotas sin interés". */
    installments: (counts: readonly number[]) => `${counts.join(' y ')} cuotas sin interés`,
    discount: 'Descuento',
    /** The discount line of the coupon that discounts (UC-10, UC-23), e.g. "Descuento PIJAMA10". */
    discountWith: (code: string) => `Descuento ${code}`,
    total: 'Total',
    /** The free-shipping bar (E7), with the missing amount already formatted, e.g. "$ 25.001". */
    freeShippingMissing: (missing: string) => `Te faltan ${missing} para envío gratis`,
    freeShippingReached: '¡Tenés envío gratis!',
    /** What screen readers hear when an add opens the panel (E7, T-E7-157). */
    addedNotice: 'Agregado al carrito',
    /** The notice of an add that leaves the panel closed. */
    addedProduct: (name: string) => `Agregaste ${name} al carrito`,
    seeCart: 'Ver carrito',
    /** T-E7-93: the notice after removing an item, with the button that puts it back. */
    removedNotice: (name: string) => `Sacaste ${name} del carrito`,
    undoRemove: 'Deshacer',
    undoRemoveLabel: (name: string) => `Volver a agregar ${name}`,
    undoNoStock: (name: string) => `Ya no queda stock de ${name}.`,
    undoFailed: (name: string) => `No pudimos volver a agregar ${name}.`,
    couponCode: 'Código de cupón',
    couponPlaceholder: 'Ej. VERANO10…',
    applyCoupon: 'Aplicar',
    /** The applied coupon, e.g. "Cupón PIJAMA10". */
    coupon: (code: string) => `Cupón ${code}`,
    removeCoupon: 'Quitar',
    removeCouponLabel: (code: string) => `Quitar el cupón ${code}`,
    /** Why a code was refused, or why the applied coupon does not discount now (UC-10). */
    couponRefused: {
      UNKNOWN: 'No encontramos ese cupón.',
      INACTIVE: 'Este cupón no está activo.',
      NOT_STARTED: 'Este cupón todavía no está vigente.',
      EXPIRED: 'El cupón venció.',
      USED_UP: 'Este cupón ya no tiene usos disponibles.',
    },
    /** A cart below the coupon's minimum purchase, with the missing amount already formatted, e.g. "$ 3.000". */
    couponBelowMinimum: (missing: string) => `Te faltan ${missing} para usar este cupón.`,
    /** UC-23: the applied code applies, but an automatic coupon that takes more discounts instead. */
    couponNotAdded: (code: string) => `Tu cupón ${code} no se suma: ya tenés un descuento mejor.`,
    couponTooManyAttempts: 'Hiciste muchos intentos. Esperá un minuto y probá de nuevo.',
    couponApplyError: 'No pudimos aplicar el cupón. Probá de nuevo.',
    couponRemoveError: 'No pudimos quitar el cupón. Probá de nuevo.',
    startCheckout: 'Iniciar compra',
  },
  checkout: {
    title: 'Finalizar compra',
    backToStore: '← Volver a la tienda',
    loading: 'Cargando tu compra…',
    loadError: 'No pudimos cargar tu carrito.',
    retry: 'Reintentar',
    empty: 'Tu carrito está vacío.',
    emptyHint: 'Agregá productos para comprarlos.',
    goShopping: 'Ir a la tienda',
    steps: 'Pasos de la compra',
    /** The step indicator's names, each after its numbered circle (T-E7-38). */
    stepNames: { 1: 'Envío', 2: 'Pago', 3: 'Revisión' },
    currentStep: 'paso actual',
    /** T-E7-38: what screen readers hear after a completed step. */
    stepDone: 'completado',
    /** A cart with items that cannot be bought as they are (UC-09). */
    cartNotReady: 'Algunos productos de tu carrito no se pueden comprar así: no hay stock suficiente o cambió su precio.',
    reviewCart: 'Revisar carrito',
    shippingTitle: 'Datos de envío',
    /** UC-21: the saved addresses of a signed-in customer, and the choice of a new one. */
    savedAddresses: 'Dirección de envío',
    otherAddress: 'Otra dirección',
    saveAddress: 'Guardar en mis direcciones',
    /** D-13 (T-E7-10): a guest on step 1 may sign in and come back to the checkout with the cart. */
    signIn: 'Ingresá',
    /** T-E7-146: after "Ingresá". */
    signInWhy: 'para usar tus datos guardados.',
    fields: {
      firstName: 'Nombre',
      lastName: 'Apellido',
      email: 'Email',
      phone: 'Teléfono',
      nationalId: 'DNI',
      street: 'Calle',
      number: 'Número',
      floor: 'Piso',
      apartment: 'Departamento',
      city: 'Ciudad',
      province: 'Provincia',
      postalCode: 'Código postal',
    },
    /** T-E7-132: an example in each field; the optional ones have none. */
    examples: {
      firstName: 'ej. María',
      lastName: 'ej. González',
      email: 'ej. maria@correo.com',
      phone: 'ej. 342 123-4567',
      nationalId: 'ej. 12345678',
      street: 'ej. San Martín',
      number: 'ej. 1234',
      floor: undefined,
      apartment: undefined,
      city: 'ej. Santa Fe',
      postalCode: 'ej. 3000',
      province: undefined,
    },
    phoneHint: 'Con código de área',
    optional: 'Opcional',
    chooseProvince: 'Elegí tu provincia',
    /** What each field needs, shown when it is empty or breaks a rule of UC-13. */
    errors: {
      firstName: 'Ingresá tu nombre, de hasta 50 caracteres.',
      lastName: 'Ingresá tu apellido, de hasta 50 caracteres.',
      email: 'Ingresá un email válido.',
      phone: 'Ingresá un teléfono con código de área, de 8 a 15 números.',
      nationalId: 'Ingresá un DNI de 7 u 8 números, sin puntos.',
      street: 'Ingresá la calle.',
      number: 'Ingresá el número, de hasta 10 caracteres.',
      floor: 'El piso puede tener hasta 10 caracteres.',
      apartment: 'El departamento puede tener hasta 10 caracteres.',
      city: 'Ingresá la ciudad.',
      province: 'Elegí la provincia.',
      postalCode: 'Ingresá un código postal de 4 números o un CPA como S3000ABC.',
    },
    noShipping: 'Por ahora no hacemos envíos a esta provincia.',
    /** Before the suggested email, a button, and a closing "?" (T-E3-24). */
    emailSuggestion: '¿Quisiste decir',
    shippingLoading: 'Calculando el envío…',
    shippingError: 'No pudimos calcular el envío.',
    toPayment: 'Continuar al pago',
    paymentTitle: 'Medio de pago',
    /** The options of step 2 (T-E3b-04); MODO's name stands in for its logo until the brand kit arrives. */
    providers: {
      /**
       * `payAt` goes under "Confirmar y pagar" (T-E7-38, T-E7-46): MercadoPago's card is typed on the store's order
       * page (T-E3-29), so it offers cards only; MODO takes the buyer to its own page.
       */
      MERCADOPAGO: {
        name: 'MercadoPago',
        hint: 'Tarjetas de crédito y débito',
        payAt: 'Vas a ingresar los datos de tu tarjeta en el paso siguiente, sin salir de la tienda.',
      },
      MODO: { name: 'MODO', hint: 'Pagá con la app de tu banco', payAt: 'Vas a completar el pago en MODO.' },
    },
    toReview: 'Revisar compra',
    back: 'Volver',
    reviewTitle: 'Revisá tu compra',
    contactAndShipping: 'Contacto y envío',
    /** T-E7-45: the two groups inside "Contacto y envío". */
    contactGroup: 'Contacto',
    deliveryGroup: 'Entrega',
    /** The only carrier (UC-21) and the summary's shipping cost, e.g. "Correo Argentino a domicilio · $ 5.000". */
    deliveryMethod: (cost: string) => `Correo Argentino a domicilio · ${cost}`,
    paymentMethod: 'Medio de pago',
    edit: 'Editar',
    /** The edit links of the review, named after their block, e.g. "Editar contacto y envío". */
    editLabel: (block: string) => `Editar ${block.toLowerCase()}`,
    /** The address lines of the review: "Calle 123, piso 2, depto. B". */
    floorPart: (floor: string) => `piso ${floor}`,
    apartmentPart: (apartment: string) => `depto. ${apartment}`,
    /** The city, province and postal code, e.g. "Santa Fe, Santa Fe (3000)". */
    place: (city: string, province: string, postalCode: string) => `${city}, ${province} (${postalCode})`,
    nationalIdLine: (nationalId: string) => `DNI ${nationalId}`,
    termsBefore: 'Acepto los ',
    terms: 'términos y condiciones',
    termsBetween: ' y la ',
    /** Read by screen readers after a link that opens another tab. */
    opensInNewTab: ' (se abre en otra pestaña)',
    returns: 'política de cambios y devoluciones',
    termsRequired: 'Aceptá los términos para confirmar la compra.',
    confirm: 'Confirmar y pagar',
    /** T-E7-38: the final button with the total the summary shows, e.g. "Confirmar y pagar · $ 219.600". */
    confirmWithTotal: (total: string) => `Confirmar y pagar · ${total}`,
    confirming: 'Confirmando…',
    openingPayment: 'Abriendo el pago…',
    /** Why the confirmation did not place the order. */
    refused: {
      emptyCart: 'Tu carrito quedó vacío. Agregá productos para comprarlos.',
      cartNotReady: 'Algunos productos cambiaron. Revisá tu carrito antes de confirmar.',
      couponNotApplicable: 'Tu cupón ya no aplica. Quitalo para seguir con la compra.',
      tooManyAttempts: 'Hiciste muchos intentos. Esperá un minuto y probá de nuevo.',
      paymentProviderNotEnabled: 'Ese medio de pago ya no está disponible. Elegí otro para seguir.',
      unknown: 'No pudimos confirmar tu compra. Probá de nuevo.',
    },
    summaryTitle: 'Mi compra',
    /** T-E7-132: on a phone the summary is folded under this button. */
    showSummary: (total: string) => `Ver resumen · ${total}`,
    hideSummary: 'Ocultar resumen',
    /** T-E7-132: beside the button that goes on, in a phone's bar. */
    barTotal: (total: string) => `Total ${total}`,
    /** T-E7-132: the owner's words (2026-12-26): where it is paid, not a promise. */
    securePayment: 'Pagás de forma segura con Mercado Pago',
    /** T-E7-38: opens the cart panel, where quantities and the coupon change. */
    backToCart: 'Volver al carrito',
    /** An item's color and size, e.g. "Rosa · Talle M"; the quantity goes on its own line (T-E7-38). */
    itemDetail: (color: string | null, sizeText: string) => (color === null ? sizeText : `${color} · ${sizeText}`),
    itemQuantity: (quantity: number) => `Cantidad: ${String(quantity)}`,
    subtotal: 'Subtotal',
    discount: 'Descuento',
    discountWith: (code: string) => `Descuento ${code}`,
    shipping: 'Envío',
    shippingPending: 'Elegí tu provincia',
    free: 'Gratis',
    total: 'Total',
  },
  checkoutResult: {
    title: 'Gracias por tu compra',
    /** Back from MercadoPago or MODO in a tab without the order's token: another tab or device. */
    noOrder: 'Cuando se confirme el pago te va a llegar un email con el enlace para seguir tu pedido.',
    backToStore: 'Volver a la tienda',
  },
  consent: {
    title: 'Cookies',
    text: 'Usamos Google Analytics y Meta Pixel para medir las visitas y mejorar la tienda. Solo se activan si aceptás.',
    accept: 'Aceptar',
    reject: 'Rechazar',
    current: { accepted: 'Ahora están aceptadas.', rejected: 'Ahora están rechazadas.' },
    footerLink: 'Cookies',
    policyLink: 'Política de cookies',
  },
  search: {
    label: 'Buscar productos',
    placeholder: 'Buscar productos',
    open: 'Buscar productos',
    close: 'Cerrar',
    /** T-E1-38: the "×" inside the field. */
    clear: 'Borrar lo escrito',
    title: 'Buscar',
    suggestions: 'Productos encontrados',
    /** T-E1-35: the search dialog. */
    popular: 'Búsquedas populares',
    recent: 'Tus últimas búsquedas',
    forget: (text: string) => `Borrar "${text}" de tus búsquedas`,
    forgetAll: 'Borrar todas',
    sections: 'Mirá por sección',
    allResults: 'Ver todos los resultados',
    soldOut: 'Sin stock',
    /** What a screen reader hears when the products arrive. */
    found: (count: number) =>
      count === 0 ? 'No encontramos productos.' : count === 1 ? '1 producto encontrado.' : `${String(count)} productos encontrados.`,
    nothing: (text: string) => `No encontramos "${text}"`,
    nothingHint: 'Probá con otra palabra o con una de estas.',
    loadError: 'No pudimos buscar. Revisá tu conexión.',
    retry: 'Reintentar',
    /** The title of the results page, e.g. "Resultados para "pijama"". */
    resultsFor: (text: string) => `Resultados para "${text}"`,
    noResults: (text: string) => `No encontramos productos para "${text}". Probá con otra palabra o mirá las categorías.`,
    categories: 'Categorías',
    tooShort: 'Escribí al menos 2 letras para buscar.',
  },
  /** UC-31 (T-E7-02, T-E7-39): the header, its navigation, the phone menu and the announcement ticker. */
  header: {
    navigation: 'Navegación principal',
    menuTitle: 'Menú',
    /** T-E7-39: inside a level of the phone menu, back to its first level. */
    back: 'Volver',
    backLabel: 'Volver al menú',
    /** T-E7-39: the first link of the "Todo" level, to every product. */
    seeAll: 'Ver todo',
    /** T-E7-140: a link of the phone menu that leaves the store, e.g. "Instagram (se abre en una pestaña nueva)". */
    external: (name: string) => `${name} (se abre en una pestaña nueva)`,
    /** T-E7-39: the ticker above the header; no installments or discounts here (D-01, D-02). */
    ticker: {
      label: 'Anuncios',
      carrier: 'Envíos por Correo Argentino',
      pause: 'Pausar anuncios',
      resume: 'Reanudar anuncios',
    },
    all: 'Todo',
    /** T-E7-91: the season of the navigation, summer since 2026-12-09 (winter before). */
    season: 'Temporada Verano',
    /** T-E1-38: the same link on the small cards of the search. */
    seasonShort: 'Verano',
    openMenu: 'Abrir menú',
    closeMenu: 'Cerrar menú',
    account: 'Tu cuenta',
    shortcuts: 'Accesos rápidos',
    /** T-E7-37: the menu's cart shortcut with the units in the cart, e.g. "Mi carrito, 3 productos". */
    cartShortcut: (count: number) =>
      count === 0 ? 'Mi carrito' : count === 1 ? 'Mi carrito, 1 producto' : `Mi carrito, ${String(count)} productos`,
    help: '¿Necesitás ayuda?',
    /** No installments or discounts here until the owner decides them (D-01, D-02). */
    freeShippingFrom: (amount: string) => `Envío gratis desde ${amount}`,
  },
  /**
   * UC-31 (T-E7-03, T-E7-20, T-E7-24, T-E7-25): the footer's store block and columns; the withdrawal and Cookies links
   * keep their own texts.
   */
  footer: {
    /** The first line of the footer's store block. */
    tagline: 'Pijamas para toda la familia',
    /** The header's navigation, again. */
    shop: 'Tienda',
    help: 'Ayuda y legales',
    /** T-E7-28: the help pages, after the FAQ. */
    howToBuy: 'Cómo comprar',
    sizeGuides: 'Guía de talles',
    returns: 'Cambios y devoluciones',
    terms: 'Términos y condiciones',
    /** T-E6-06 (RNF-30.5, RNF-25). */
    privacy: 'Política de privacidad',
    cookiesPolicy: 'Política de cookies',
    contact: 'Contacto',
    social: 'Redes sociales',
    instagram: 'Instagram',
    whatsApp: 'WhatsApp',
    facebook: 'Facebook',
    tiktok: 'TikTok',
    payments: 'Medios de pago',
    /** T-E7-26: the carrier, under the payment providers. */
    shipping: 'Envíos',
    carrier: 'Correo Argentino',
    /** The tooltip of the address. */
    maps: 'Ver en Google Maps',
    /**
     * T-E6-30 (RNF-30.2, RNF-30.3): only the names of the data typed in "Datos de la tienda"; the store states nothing
     * legal of its own.
     */
    seller: 'Datos del vendedor',
    taxId: (cuit: string) => `CUIT: ${cuit}`,
    vatCondition: (condition: string) => `Condición frente al IVA: ${condition}`,
    legalAddress: (address: string) => `Domicilio: ${address}`,
    dataFiscal: 'Data Fiscal',
    consumers: 'Defensa del consumidor',
    consumerDefense: 'Defensa de las y los Consumidores',
    federalClaims: 'Ventanilla Federal de reclamos',
    /** The last line, e.g. "© 2026 Pijama Party Santa Fe". */
    copyright: (year: number, store: string) => `© ${String(year)} ${store}`,
  },
  /**
   * UC-31 (T-E7-21): the benefits bar above the footer. The titles are uppercased in CSS. It promises no payment
   * method, installments, discount or surcharge the checkout does not have (D-01, D-02).
   */
  benefits: {
    label: 'Beneficios',
    shippingTitle: 'Enviamos tu compra',
    shippingText: 'Entregas dentro de Santa Fe Capital y todo el país',
    paymentsTitle: 'Todas las formas de pago',
  },
  /** UC-30 (T-E7-03, D-09): "Contactanos" at the end of the home page, links only. */
  contact: {
    title: 'Contactanos',
    /** A question to the store: the purchase happens on the page (T-E7-75). */
    text: 'Escribinos y te ayudamos a elegir el talle, el color o lo que necesites.',
    /** T-E7-75: a question to the store, not a second way to buy. */
    whatsApp: 'Escribinos por WhatsApp',
    /** T-E7-27: the name of the floating button. */
    whatsAppButton: 'Escribinos por WhatsApp',
    /** WCAG 3.2.5: the link opens WhatsApp in a new tab, and says so. */
    whatsAppButtonLabel: 'Escribinos por WhatsApp (se abre en una pestaña nueva)',
  },
  /** The store's own select (T-E7-159). */
  select: {
    close: 'Cerrar',
  },
  sort: {
    label: 'Ordenar por',
    RELEVANCE: 'Relevancia',
    NEWEST: 'Novedades',
    PRICE_ASC: 'Menor precio',
    PRICE_DESC: 'Mayor precio',
  },
  /** The 24 jurisdictions of Argentina (UC-12), by the Province code of the API. */
  provinces: {
    BUENOS_AIRES: 'Buenos Aires',
    CIUDAD_DE_BUENOS_AIRES: 'Ciudad Autónoma de Buenos Aires',
    CATAMARCA: 'Catamarca',
    CHACO: 'Chaco',
    CHUBUT: 'Chubut',
    CORDOBA: 'Córdoba',
    CORRIENTES: 'Corrientes',
    ENTRE_RIOS: 'Entre Ríos',
    FORMOSA: 'Formosa',
    JUJUY: 'Jujuy',
    LA_PAMPA: 'La Pampa',
    LA_RIOJA: 'La Rioja',
    MENDOZA: 'Mendoza',
    MISIONES: 'Misiones',
    NEUQUEN: 'Neuquén',
    RIO_NEGRO: 'Río Negro',
    SALTA: 'Salta',
    SAN_JUAN: 'San Juan',
    SAN_LUIS: 'San Luis',
    SANTA_CRUZ: 'Santa Cruz',
    SANTA_FE: 'Santa Fe',
    SANTIAGO_DEL_ESTERO: 'Santiago del Estero',
    TIERRA_DEL_FUEGO: 'Tierra del Fuego',
    TUCUMAN: 'Tucumán',
  },
  tracking: {
    /** The page title with the order number, e.g. "Pedido #1001". */
    title: (number: number) => `Pedido #${String(number)}`,
    greeting: (firstName: string) => `Hola, ${firstName}`,
    loading: 'Cargando tu pedido…',
    loadError: 'No pudimos cargar tu pedido.',
    retry: 'Reintentar',
    notFoundTitle: 'No encontramos tu pedido',
    notFoundBody: 'Revisá que el enlace esté completo, tal como te llegó.',
    backToStore: 'Volver a la tienda',
    /** The order states (GLOSSARY.md). */
    statuses: {
      AWAITING_PAYMENT: 'Pago pendiente',
      PAID: 'Pagado',
      PREPARING: 'En preparación',
      SHIPPED: 'Enviado',
      DELIVERED: 'Entregado',
      CANCELLED: 'Cancelado',
      EXPIRED: 'Vencido',
    },
    /** The time the reservation ends, already formatted, e.g. "14:30". */
    /** T-E7-149: before the time left, "mm:ss"; the minutes are for screen readers. */
    reservedFor: 'Reservamos tus productos por',
    reservedForMinutes: (minutes: number) =>
      `Reservamos tus productos por ${minutes === 1 ? '1 minuto' : `${String(minutes)} minutos`} más.`,
    reservedUntil: (time: string) => `Reservamos tus productos hasta las ${time}. Completá el pago para confirmar la compra.`,
    /** T-E7-149: the steps of the purchase while the order waits for its payment. */
    steps: { cart: 'Carrito', details: 'Datos', payment: 'Pago', done: 'Listo' },
    payTitle: 'Completá tu pago',
    payHint: 'Es el último paso para confirmar tu compra.',
    pay: 'Pagar',
    paying: 'Abriendo el pago…',
    /** T-E7-149: in a phone's bar, back to the card form when it is out of sight. */
    goToPay: 'Ir a pagar',
    /** Back from an approved payment before its confirmation arrived (T-E3-11). */
    confirmingTitle: 'Tu pago se está acreditando',
    confirmingPayment: 'Estamos confirmando tu pago. Esto puede tardar unos segundos.',
    reservationOverTitle: 'La reserva venció',
    backToCart: 'Volver al carrito',
    reservationOver: 'La reserva de tus productos venció y el pedido no se pagó. Podés volver a comprarlos desde la tienda.',
    providerUnavailable: 'El medio de pago no respondió. Esperá un momento y probá de nuevo.',
    tooManyAttempts: 'Hiciste muchos intentos. Esperá un minuto y probá de nuevo.',
    /** T-E3-32: another card payment of the order is in progress or in review. */
    chargeInProgress: 'Ya hay un pago de este pedido en curso. Esperá unos minutos a que se confirme antes de probar con otra tarjeta.',
    payError: 'No pudimos abrir el pago. Probá de nuevo.',
    /** T-E3-29: the card typed in MercadoPago's form, inside the store's page. */
    card: {
      title: 'Pagá con tarjeta de crédito o débito',
      safety: 'Los datos de tu tarjeta los procesa Mercado Pago',
      loading: 'Cargando el formulario de pago…',
      loadError: 'No pudimos cargar el formulario de pago.',
      unavailable: 'El pago con tarjeta no está disponible en este momento. Probá de nuevo más tarde.',
      /** T-E7-50: while the card is being charged, beside the waiting chibi. */
      charging: 'Procesando tu pago…',
      approved: '¡Listo! Tu pago fue aprobado.',
      inProcess: 'Tu pago quedó en revisión en Mercado Pago. Te avisamos por email cuando se confirme.',
      rejections: {
        INSUFFICIENT_FUNDS: 'Fondos insuficientes. Probá con otra tarjeta.',
        BAD_CARD_DATA: 'Algún dato de la tarjeta no es correcto. Revisalos y probá de nuevo.',
        CALL_FOR_AUTHORIZE: 'Tu banco pide que autorices el pago. Comunicate con él y después probá de nuevo.',
        CARD_DISABLED: 'La tarjeta está deshabilitada. Activala con tu banco o probá con otra.',
        MAX_ATTEMPTS: 'Llegaste al límite de intentos con esta tarjeta. Probá con otra.',
        /** T-E3-40: another card right away may be stopped too, so it never asks for one. */
        HIGH_RISK:
          'Mercado Pago no pudo validar este pago. No insistas con otra tarjeta ahora. Escribinos por WhatsApp y lo resolvemos.',
        ISSUER_REJECTED: 'Tu banco no autorizó el pago. Consultalo con tu banco o usá otro medio.',
        AMOUNT_LIMIT: 'La compra supera el límite de tu tarjeta. Probá con otra.',
        INSTALLMENTS: 'Esa cantidad de cuotas no está disponible. Elegí otra.',
        PROCESSING_ERROR: 'Hubo un problema al procesar el pago. Esperá unos minutos antes de reintentar.',
        INVALID_CARD_TOKEN: 'Volvé a cargar los datos de la tarjeta.',
        OTHER: 'El pago no se aprobó. Probá con otro medio o escribinos.',
      },
      /** T-E3-44: instead of HIGH_RISK, while the store takes payments with the MercadoPago account. */
      highRiskWithAccount:
        'Mercado Pago no pudo validar este pago. No insistas con otra tarjeta ahora: probá con tu cuenta de Mercado Pago o escribinos.',
    },
    shipment: 'Número de seguimiento del envío',
    /** After an item's color and size, e.g. "Rosa · Talle M · 2 unidades". */
    units: (quantity: number) => (quantity === 1 ? '1 unidad' : `${String(quantity)} unidades`),
    subtotal: 'Subtotal',
    discountWith: (code: string) => `Descuento ${code}`,
    discount: 'Descuento',
    shipping: 'Envío',
    free: 'Gratis',
    total: 'Total',
    /** Where the order goes: the city and province only, e.g. "Envío a Santa Fe, Santa Fe". */
    shipTo: (city: string, province: string) => `Envío a ${city}, ${province}`,
    /** T-E7-44: the purchase's confirmation, only once the order is paid (the webhook confirms it, UC-15). */
    paid: {
      thanks: (firstName: string) => `¡Gracias por tu compra, ${firstName}!`,
      lines: {
        PAID: 'Recibimos tu pago y vamos a preparar tu pedido.',
        PREPARING: 'Ya estamos preparando tu pedido.',
        SHIPPED: 'Tu pedido está en camino.',
        DELIVERED: 'Tu pedido fue entregado.',
      },
      copyLabel: (number: number) => `Copiar el número del pedido #${String(number)}`,
      copied: 'Copiado',
      copyFailed: 'No se pudo copiar',
      progress: 'Avance del pedido',
      completed: 'completado',
      delivery: 'Entrega',
      /** T-E7-73: "{carrier} {shipsHomeIn} {city}, {province}", the carrier and the place in bold. */
      carrier: 'Correo Argentino',
      shipsHomeIn: 'a domicilio en',
      /** The delivery times of the FAQ (T-E5-12), the days in bold: "{arrivesIn} {days} {arrivesSince}". */
      arrivesIn: 'Llega en',
      daysInSantaFe: DELIVERY_DAYS.santaFe,
      daysElsewhere: DELIVERY_DAYS.elsewhere,
      arrivesSince: 'desde que se acreditó el pago.',
    },
    /** Only the order number goes in the message, never the buyer's data (T-E7-44). */
    whatsApp: 'Consultar por WhatsApp',
    whatsAppMessage: (number: number) => `¡Hola! Hice el pedido #${String(number)} y quería consultar…`,
    instagram: 'Seguinos en Instagram',
    /** T-E7-149: the end of the page. */
    closing: 'Seguir en la tienda',
    keepLooking: 'Seguir mirando productos',
    /** Before the link "Mis pedidos", only when the account has the order. */
    keptInOrders: 'Mientras dure la reserva, encontrás este pedido en',
    /** UC-17 (T-E3-23): the buyer corrects its email; the page never shows the one the order has. */
    emailCorrection: {
      /** T-E7-149: where the receipt goes, never which email: the page does not know it (UC-17). */
      sent: 'Te enviamos el comprobante por email.',
      willSend: 'Cuando se acredite el pago, te enviamos el comprobante por email.',
      question: '¿Es otro email?',
      /** Once the reservation is over, when no receipt is promised. */
      mistyped: '¿Escribiste mal tu email?',
      open: 'Corregilo',
      label: 'Tu email correcto',
      save: 'Guardar',
      saving: 'Guardando…',
      /** The email as the buyer just typed it. */
      resent: (email: string) => `Listo. Te reenviamos la confirmación a ${email}.`,
      savedForLater: (email: string) =>
        `Listo. Cuando se acredite el pago, te enviaremos la confirmación a ${email}.`,
      invalid: 'Revisá el email: no parece válido.',
      tooManyAttempts: 'Cambiaste el email muchas veces. Probá de nuevo en un rato.',
      error: 'No pudimos guardar el email. Probá de nuevo.',
    },
  },
  /** UC-29 (T-E3-25). The texts about the right are placeholders, to be validated with a professional. */
  withdrawal: {
    link: 'Botón de arrepentimiento',
    title: 'Botón de arrepentimiento',
    intro:
      'Podés revocar tu compra dentro de los 10 días corridos desde que la recibiste o desde que la hiciste, lo que haya pasado último. La devolución no tiene costo para vos. Completá el número de pedido y el email con el que compraste.',
    orderNumber: 'Número de pedido',
    orderNumberHint: 'Por ejemplo, 1001',
    email: 'Email de la compra',
    send: 'Enviar solicitud',
    sending: 'Enviando…',
    requested: 'Recibimos tu solicitud. Tu código de trámite es:',
    alreadyRequested: 'Ya habías hecho esta solicitud. Tu código de trámite es:',
    keepIt: 'Guardalo; también te lo enviamos por email.',
    noMatchingOrder: 'No encontramos un pedido con ese número y ese email. Revisá los datos.',
    notWithdrawable: 'Este pedido no tiene un pago para devolver.',
    tooManyAttempts: 'Hiciste muchos intentos. Probá de nuevo en un rato.',
    error: 'No pudimos enviar la solicitud. Probá de nuevo.',
  },
  account: {
    emailExample: 'nombre@ejemplo.com',
    signInLink: 'Ingresar',
    greeting: (firstName: string) => `Hola, ${firstName}`,
    signOut: 'Salir',
    /** T-E7-66: "Salir" while the sign-out is on its way, and the goodbye under the header once it is done. */
    signingOut: 'Saliendo…',
    /** T-E7-152: once the server ended the session. */
    goodbye: '¡Hasta pronto!',
    signOutRetry: 'Reintentar',
    /** T-E7-148: the server did not end the session, so the customer is still in. */
    signOutFailed: 'No pudimos cerrar tu sesión. Probá de nuevo.',
    /** T-E7-148: only with a purchase halfway, whose typed data leaves the browser with the account. */
    signOutQuestion: {
      title: '¿Salir de tu cuenta?',
      text: 'Tenés una compra sin terminar. Si salís, los datos que cargaste se borran de este navegador. Tu carrito queda guardado en tu cuenta.',
      leave: 'Salir igual',
      stay: 'Seguir con mi compra',
    },
    /** T-E7-72: under the header once the customer signs in; an account may have no name. */
    welcomeNotice: (firstName: string) => (firstName === '' ? '¡Hola! Ya ingresaste.' : `¡Hola, ${firstName}! Ya ingresaste.`),
    closeNotice: 'Cerrar aviso',
    email: 'Email',
    password: 'Contraseña',
    tooManyAttempts: 'Hiciste muchos intentos. Probá de nuevo en un rato.',
    /** T-E7-23: the eye button of the password fields, and what an empty field says once the form is sent. */
    showPassword: 'Mostrar contraseña',
    missing: {
      name: 'Escribí tu nombre y apellido.',
      email: 'Escribí tu email.',
      password: 'Escribí tu contraseña.',
    },
    register: {
      title: 'Crear cuenta',
      intro: 'Con una cuenta guardás tus datos para la próxima compra. También podés comprar sin cuenta.',
      name: 'Nombre y apellido',
      passwordHint: 'Al menos 8 caracteres.',
      send: 'Crear cuenta',
      sending: 'Creando…',
      /** T-E7-111: once the account is created. The email shows on its own line between `done` and `doneHint`. */
      doneTitle: 'Revisá tu correo',
      done: 'Te enviamos un enlace para verificar tu cuenta a:',
      doneHint: 'El enlace vence en 24 horas. Si no lo ves, revisá la carpeta de spam.',
      backToStore: 'Volver a la tienda',
      notReceived: '¿No te llegó?',
      resend: 'Reenviar email',
      /** While it waits, e.g. "Reenviar en 0:59". */
      resendIn: (wait: string) => `Reenviar en ${wait}`,
      resending: 'Reenviando…',
      resent: (email: string) => `¡Listo! Te enviamos otro email a ${email}. Puede tardar unos minutos.`,
      resendError: 'No pudimos reenviarlo. Revisá tu conexión y probá de nuevo.',
      resendRefused: 'No pudimos reenviarlo desde acá.',
      resendBySigningIn: 'Iniciá sesión y te mandamos otro',
      haveAccount: '¿Ya tenés cuenta?',
      emailTaken: 'Ya hay una cuenta con ese email.',
      emailTakenAction: 'Ingresá',
      invalidEmail: 'Revisá el email: no parece válido.',
      invalidName: 'Escribí tu nombre (hasta 100 caracteres).',
      passwordTooShort: 'La contraseña tiene que tener al menos 8 caracteres.',
      passwordTooLong: 'La contraseña es demasiado larga.',
      error: 'No pudimos crear la cuenta. Probá de nuevo.',
    },
    signIn: {
      /** T-E7-131: a greeting, so "Ingresar" is only the button. */
      title: '¡Hola de nuevo!',
      send: 'Ingresar',
      sending: 'Ingresando…',
      intro: 'Mirá tus pedidos y comprá más rápido.',
      firstTime: '¿Primera vez acá?',
      verified: '¡Listo! Verificaste tu email. Ya podés ingresar.',
      invalidCredentials: 'El email o la contraseña no son correctos.',
      emailNotVerified:
        'Todavía no verificaste tu email. Te enviamos un enlace nuevo: abrilo desde tu correo y después ingresá.',
      locked: (time: string) => `Por seguridad bloqueamos el ingreso hasta las ${time}. Probá de nuevo después.`,
      error: 'No pudimos ingresar. Probá de nuevo.',
      forgotPassword: '¿Olvidaste tu contraseña?',
      passwordReset: '¡Listo! Cambiaste tu contraseña. Ya podés ingresar con la nueva.',
      /** T-E1-25: with the back office open in this browser, whose session is not a customer's. */
      backOffice: {
        title: 'Estás en el backoffice',
        intro: 'Este ingreso es para clientes de la tienda, y vos ya ingresaste como administrador.',
        open: 'Ir al backoffice',
        password: 'Cambiar mi contraseña',
        asCustomer: 'Para ingresar como cliente, primero cerrá sesión en el backoffice.',
      },
    },
    recover: {
      title: 'Recuperar contraseña',
      intro: 'Escribí el email de tu cuenta y te enviamos un enlace para elegir una contraseña nueva.',
      send: 'Enviar enlace',
      sending: 'Enviando…',
      done: (email: string) =>
        `Si hay una cuenta con ${email}, te enviamos un email con un enlace para elegir una contraseña nueva. El enlace vence en 30 minutos. Si no lo ves, revisá la carpeta de spam.`,
      backToSignIn: 'Volver a ingresar',
      remembered: '¿Te acordaste de tu contraseña?',
      error: 'No pudimos enviar el enlace. Probá de nuevo.',
    },
    reset: {
      title: 'Elegir contraseña nueva',
      intro: 'Elegí la contraseña con la que vas a ingresar de ahora en más.',
      newPassword: 'Contraseña nueva',
      passwordHint: 'Al menos 8 caracteres.',
      send: 'Guardar contraseña',
      sending: 'Guardando…',
      invalidLink: 'Este enlace ya se usó o venció. Pedí uno nuevo para elegir tu contraseña.',
      newLink: 'Pedir un enlace nuevo',
      passwordTooShort: 'La contraseña tiene que tener al menos 8 caracteres.',
      passwordTooLong: 'La contraseña es demasiado larga.',
      error: 'No pudimos guardar la contraseña. Probá de nuevo.',
    },
    myAccountLink: 'Mi cuenta',
    /** T-E7-152: under the greeting of the phone menu, e.g. "Pedido #1002 · Enviado". */
    orderLine: (order: number, state: string) => `Pedido #${String(order)} · ${state}`,
    /** T-E7-60: the account area's navigation, a sidebar on a computer and a row of pills on a phone. */
    area: {
      navigation: 'Secciones de tu cuenta',
      summary: 'Resumen',
      orders: 'Mis pedidos',
      profile: 'Perfil',
    },
    /** T-E7-61: the summary at /cuenta. */
    summary: {
      /** T-E7-63: the line under the greeting. */
      intro: 'Tu último pedido y lo que más usás, a mano.',
      /** T-E7-127: how complete the account is. */
      profile: {
        title: 'Completá tu perfil',
        count: (done: number, total: number) => `${String(done)} de ${String(total)} listos`,
        steps: { email: 'Email verificado', phone: 'Teléfono', address: 'Dirección principal' },
        done: 'listo',
        missing: 'falta',
        addShort: 'Agregar',
        add: { email: '', phone: 'Agregar teléfono', address: 'Agregar dirección principal' },
        complete: 'Tu perfil está completo. ¡Gracias!',
      },
      /** T-E7-142: the newest order, then the ways in and one row of the profile. */
      lastOrder: 'Tu último pedido',
      shortcuts: 'Accesos directos',
      /** T-E7-150: the visible text of the link to the orders, beside "Tu último pedido"; its name is the next one. */
      seeAll: 'Ver todos',
      allOrders: 'Ver todos mis pedidos',
      keepShopping: 'Seguir comprando',
      sizeGuides: 'Guía de talles',
      whatsApp: 'Consultar por WhatsApp',
      /** T-E7-150: the welcome, by the customer's hour and its last order. */
      welcome: {
        greeting: {
          morning: (firstName: string) => `Buen día, ${firstName}`,
          afternoon: (firstName: string) => `Buenas tardes, ${firstName}`,
          night: (firstName: string) => `Buenas noches, ${firstName}`,
        },
        noOrders: 'Todo tranquilo por acá: todavía no tenés pedidos.',
        order: {
          AWAITING_PAYMENT: (order: number) => `Tu pedido #${String(order)} espera el pago.`,
          PAID: (order: number) => `Recibimos el pago de tu pedido #${String(order)}.`,
          PREPARING: (order: number) => `Estamos preparando tu pedido #${String(order)}.`,
          SHIPPED: (order: number) => `Tu pedido #${String(order)} va en camino.`,
          DELIVERED: (order: number) => `Tu pedido #${String(order)} fue entregado. ¡Que lo disfrutes!`,
          CANCELLED: (order: number) => `Tu pedido #${String(order)} se canceló.`,
          EXPIRED: (order: number) => `La reserva de tu pedido #${String(order)} venció.`,
        },
      },
      yourProfile: 'Tu perfil',
      name: 'Nombre',
      phone: 'Teléfono',
      noPhone: 'Todavía no cargaste tu teléfono.',
      loading: 'Cargando…',
      ordersError: 'No pudimos cargar tus pedidos.',
      retry: 'Reintentar',
    },
    /** UC-31 (T-E7-02): the header's entries; with a session, "Mi cuenta" opens the list of the account links. */
    registerLink: 'Crear cuenta',
    menu: 'Mi cuenta',
    /** UC-27 (T-E4-15): how the customer signs in, linking and unlinking providers and creating a password. */
    myAccount: {
      /** T-E7-142: /cuenta/perfil, with the addresses among its blocks. */
      title: 'Perfil',
      personalTitle: 'Datos personales',
      /** T-E7-62: the UC-19 recovery email, sent to the account's own email. */
      changePassword: 'Cambiar contraseña por email',
      changingPassword: 'Enviando…',
      changePasswordSent: (email: string) =>
        `Te enviamos un email a ${email} con un enlace para elegir una contraseña nueva. Vence en 30 minutos.`,
      changePasswordError: 'No pudimos enviar el email. Probá de nuevo.',
      /** T-E7-63: the row of "Cambiar contraseña por email" while it waits, e.g. "… · Reenviar en 0:59". */
      passwordLinkSent: (wait: string) => `Enlace enviado a tu correo · Reenviar en ${wait}`,
      privacyTitle: 'Privacidad',
      /** UC-40 (T-E4-18): the phone, added or changed in its row of "Datos personales". */
      addPhoneLabel: 'Agregar teléfono',
      editPhoneLabel: 'Editar teléfono',
      phoneField: 'Teléfono',
      phoneHint: 'Con código de área, por ejemplo 342 400-0000.',
      savePhone: 'Guardar',
      savingPhone: 'Guardando…',
      phoneSaved: 'Guardamos tu teléfono.',
      invalidPhone: 'Revisá el teléfono: tiene que tener de 8 a 15 números, con el código de área.',
      phoneError: 'No pudimos guardar el teléfono. Probá de nuevo.',
      methodsTitle: 'Formas de ingresar',
      methodsIntro: 'Podés ingresar con tu contraseña o con las cuentas que vincules.',
      loading: 'Cargando…',
      loadError: 'No pudimos cargar tus formas de ingresar.',
      retry: 'Reintentar',
      password: 'Contraseña',
      /** T-E7-63: the value of the password's row. */
      passwordSet: 'Configurada',
      passwordMissing: 'Sin contraseña',
      createPassword: 'Crear contraseña',
      newPassword: 'Nueva contraseña',
      passwordHint: 'Al menos 8 caracteres.',
      savePassword: 'Guardar contraseña',
      savingPassword: 'Guardando…',
      cancel: 'Cancelar',
      passwordCreated: 'Listo: ya podés ingresar también con tu email y tu contraseña.',
      passwordAlreadySet: 'Tu cuenta ya tiene contraseña. Si no la recordás, podés restablecerla.',
      passwordTooShort: 'La contraseña tiene que tener al menos 8 caracteres.',
      passwordTooLong: 'La contraseña es demasiado larga.',
      passwordError: 'No pudimos guardar la contraseña. Probá de nuevo.',
      linkedAs: (email: string) => `Vinculada con ${email}`,
      notLinked: 'Sin vincular',
      link: 'Vincular',
      linkProvider: (provider: string) => `Vincular ${provider}`,
      unlink: 'Desvincular',
      unlinkProvider: (provider: string) => `Desvincular ${provider}`,
      confirmUnlink: (provider: string) =>
        `¿Desvincular ${provider}? Después no vas a poder ingresar con esa cuenta hasta que la vuelvas a vincular.`,
      confirmUnlinkYes: 'Sí, desvincular',
      unlinked: (provider: string) => `Desvinculaste ${provider}.`,
      notLinkedAnymore: 'Esa cuenta ya no estaba vinculada.',
      lastSignInMethod: (provider: string) =>
        `No podés desvincular ${provider}: es tu única forma de ingresar. Creá una contraseña o vinculá otra cuenta primero.`,
      unlinkError: 'No pudimos desvincular la cuenta. Probá de nuevo.',
      linkError: 'No pudimos empezar la vinculación. Probá de nuevo.',
      linkNotEnabled: 'Ese servicio no está disponible en este momento.',
      social: {
        linked: 'Listo: vinculaste la cuenta. Ya podés ingresar con ella.',
        alreadyLinked:
          'Esa cuenta ya está vinculada con otra cuenta de la tienda, o ya tenés otra cuenta de ese servicio vinculada.',
        cancelled: 'Cancelaste la vinculación. No cambió nada.',
        failed: 'No pudimos vincular la cuenta. Probá de nuevo.',
        reauthenticated: 'Confirmaste que sos vos. Ya podés eliminar tu cuenta.',
        reauthenticationCancelled: 'Cancelaste la confirmación. Tu cuenta sigue igual.',
        reauthenticationFailed:
          'No pudimos confirmar que sos vos. Ingresá con la misma cuenta que tenés vinculada y probá de nuevo.',
      },
      /** UC-28 (T-E4-16): downloading the customer's data and deleting its account. */
      dataTitle: 'Tus datos',
      dataIntro: 'Podés descargar una copia de tus datos o eliminar tu cuenta.',
      download: 'Descargar mis datos',
      downloading: 'Preparando…',
      downloadError: 'No pudimos preparar tus datos. Probá de nuevo.',
      deleteAccount: 'Eliminar mi cuenta',
      deleteTitle: '¿Eliminar tu cuenta?',
      deleteExplanation:
        'Vamos a borrar tu cuenta, tus direcciones, tus cuentas vinculadas y tu carrito, y vas a salir en todos tus dispositivos. No se puede deshacer.',
      deleteOrders:
        'Tus pedidos se conservan por las obligaciones legales de la tienda, pero ya no van a estar asociados a una cuenta.',
      deletePassword: 'Tu contraseña',
      deleteWithPassword: 'Eliminar mi cuenta',
      deleting: 'Eliminando…',
      orConfirmWith: 'O confirmá ingresando de nuevo con tu cuenta vinculada:',
      confirmWithIntro: 'Para confirmar, ingresá de nuevo con tu cuenta vinculada.',
      confirmWith: (provider: string) => `Confirmar con ${provider}`,
      deleteNow: 'Sí, eliminar mi cuenta',
      wrongPassword: 'La contraseña no es correcta.',
      reauthenticationRequired:
        'Pasaron más de 5 minutos desde que confirmaste. Volvé a confirmar para eliminar tu cuenta.',
      reauthenticationNotLinked: 'Esa cuenta ya no está vinculada.',
      reauthenticationError: 'No pudimos empezar la confirmación. Probá de nuevo.',
      deleteError: 'No pudimos eliminar tu cuenta. Probá de nuevo.',
      accountDeleted: 'Tu cuenta fue eliminada.',
    },
    /** UC-22 (T-E4-07): the customer's orders and the detail of each, with its tracking. */
    orders: {
      title: 'Mis pedidos',
      loading: 'Cargando tus pedidos…',
      loadError: 'No pudimos cargar tus pedidos.',
      retry: 'Reintentar',
      empty: 'Todavía no hiciste ningún pedido. ¡Tu próximo pijama te está esperando!',
      goShopping: 'Ir a la tienda',
      /** The order's date, already formatted, e.g. "Hecho el 13/10/2026". */
      placedOn: (date: string) => `Hecho el ${date}`,
      more: 'Ver más',
      loadingMore: 'Cargando…',
      moreError: 'No pudimos cargar más pedidos. Probá de nuevo.',
      back: 'Volver a mis pedidos',
      /** T-E7-64: the visible text of the back link; its name stays "Volver a mis pedidos". */
      backShort: 'Mis pedidos',
      /** T-E7-64: an order's card and its detail. */
      /** T-E7-147: beside the date, e.g. "23/12/2026 · 3 prendas". */
      garments: (count: number) => (count === 1 ? '1 prenda' : `${String(count)} prendas`),
      /** T-E7-127: the steps of the timeline, short enough for four in a row on a phone. */
      steps: { PAID: 'Pago aprobado', PREPARING: 'Preparando', SHIPPED: 'Enviado', DELIVERED: 'Entregado' },
      stepDone: 'completado',
      photos: 'Productos del pedido',
      morePhotos: (count: number) => `y ${String(count)} más`,
      cancelledNote: 'Este pedido se canceló.',
      /** T-E7-151: once the server expired it, its stock is back (UC-16); in the minute before, it is not yet. */
      expiredNote: 'El plazo para pagar venció y los productos volvieron al stock.',
      overdueNote: 'El plazo para pagar venció.',
      payInTime: 'Completá el pago antes de que se termine el tiempo.',
      /** T-E7-150: an order awaiting payment, and one whose reservation is over. */
      pay: 'Completar pago',
      rebuild: 'Volver a armar el pedido',
      /** T-E7-150: under the first product of the last order. */
      moreProducts: (count: number) => (count === 1 ? 'y 1 producto más' : `y ${String(count)} productos más`),
      /** T-E7-147, T-E7-150: under the timeline, what happens now, in the store's voice. */
      now: {
        PAID: '¡Recibimos tu pago! Pronto empezamos a preparar tu pedido.',
        PREPARING: 'Estamos preparando tu pedido con mucho mimo.',
        SHIPPED: 'Tu pedido ya salió: va en camino con Correo Argentino.',
        DELIVERED: 'Ya está en casa. ¡Dulces sueños!',
      },
      viewDetail: 'Ver detalle',
      /** UC-22: the account has no link to pay (its token is kept only as a hash): the email has it. */
      payFromEmail: 'Lo pagás desde el enlace del email que te enviamos al hacer el pedido.',
      trackingNumber: 'Número de seguimiento',
      /** T-E4-19: who collected the payment. */
      paidWith: { MERCADOPAGO: 'Pagado con Mercado Pago', MODO: 'Pagado con MODO' },
      /** T-E7-151: the detail. */
      pageTitle: (order: number) => `Pedido #${String(order)} · Pijama Party`,
      stateTitle: 'Estado del pedido',
      stepPayment: 'Pago',
      summary: 'Resumen',
      paymentMethod: 'Método de pago',
      returnRequest: {
        action: 'Pedir cambio o devolución',
        message: (order: number) => `¡Hola! Quiero pedir un cambio o una devolución de mi pedido #${String(order)}.`,
      },
      data: {
        title: 'Datos del pedido',
        number: 'Número de pedido',
        copy: 'Copiar',
        copyNumber: 'Copiar el número de pedido',
        placed: 'Fecha y hora',
        email: 'Email de tu cuenta',
        phone: 'Teléfono de tu cuenta',
      },
      /** T-E7-151: the expired orders, folded at the end of the list. */
      expiredGroup: (count: number) => `Vencidos (${String(count)})`,
      loadingOrder: 'Cargando tu pedido…',
      loadOrderError: 'No pudimos cargar tu pedido.',
      notFoundTitle: 'No encontramos tu pedido',
      notFoundBody: 'No está entre los pedidos de tu cuenta.',
      items: 'Productos',
      address: 'Dirección de envío',
      shipment: 'Envío',
      noShipmentYet: 'Cuando despachemos tu pedido vas a ver acá el número de seguimiento.',
      copy: 'Copiar seguimiento',
      copied: 'Copiado',
      trackAtCorreo: 'Seguir envío en Correo Argentino',
      /** T-E7-144: the orders shown. */
      filter: {
        label: 'Mostrar pedidos',
        all: 'Todos',
        ongoing: 'En curso',
        delivered: 'Entregados',
        expired: 'Vencidos',
        none: {
          expired: 'No tenés pedidos vencidos.',
          ongoing: 'No tenés pedidos en curso.',
          delivered: 'Todavía no tenés pedidos entregados.',
          soFar: 'No hay ninguno entre los pedidos cargados. Tocá "Ver más" para buscar en los anteriores.',
        },
      },
      /** T-E7-143: the order's items to the cart again. */
      reorder: {
        action: 'Volver a comprar',
        /** T-E7-147: on the card of a closed order. */
        short: 'Volver a pedir',
        adding: 'Agregando…',
        /** T-E7-151: what went, what did not and any new price, before the cart. */
        someAdded: 'Entraron al carrito:',
        someMissing: 'No entraron:',
        went: (product: string, units: number) => `${product}: ${units === 1 ? '1 unidad' : `${String(units)} unidades`}.`,
        newPrice: (before: string, now: string) => `Cambió de precio: antes ${before}, ahora ${now}.`,
        noneAdded: 'No pudimos agregar nada al carrito:',
        noStock: (product: string) => `${product}: sin stock por ahora.`,
        partly: (product: string, added: number, wanted: number) =>
          `${product}: agregamos ${String(added)} de ${String(wanted)}, no hay más stock.`,
        failed: (product: string) => `${product}: no pudimos agregarlo. Probá de nuevo.`,
        seeCart: 'Ver mi carrito',
      },
      /** T-E7-143: the end of an order's detail. */
      help: {
        title: '¿Necesitás ayuda?',
        whatsApp: 'Ayuda con este pedido',
        message: (order: number) => `¡Hola! Necesito ayuda con mi pedido #${String(order)}.`,
        returns: 'Cambios y devoluciones',
        withdrawal: 'Botón de arrepentimiento',
      },
      trackingHint: 'Copiá el número y pegalo en la página de Correo Argentino.',
    },
    /** UC-20 (T-E4-05): the address book. The fields use the checkout's labels and rules. */
    addresses: {
      title: 'Mis direcciones',
      intro: 'La dirección que marques como principal se seleccionará automáticamente al comprar.',
      /** T-E7-63: beside the title; T-E7-68: only from 8 addresses. */
      count: (count: number) => `${String(count)} de 10`,
      loading: 'Cargando tus direcciones…',
      loadError: 'No pudimos cargar tus direcciones.',
      retry: 'Reintentar',
      empty: 'Todavía no guardaste ninguna dirección. Con una, tu próxima compra es más rápida.',
      primary: 'Principal',
      add: 'Agregar dirección',
      newTitle: 'Nueva dirección',
      editTitle: 'Editar dirección',
      edit: (line: string) => `Editar ${line}`,
      makePrimary: (line: string) => `Usar ${line} como principal`,
      remove: (line: string) => `Eliminar ${line}`,
      editShort: 'Editar',
      makePrimaryShort: 'Usar como principal',
      removeShort: 'Eliminar',
      confirmRemove: '¿Eliminar esta dirección? Tus pedidos conservan la dirección con la que se enviaron.',
      confirmRemoveYes: 'Sí, eliminar',
      cancel: 'Cancelar',
      primaryCheckbox: 'Usar como dirección principal',
      save: 'Guardar dirección',
      saving: 'Guardando…',
      full: 'Llegaste al máximo de 10 direcciones. Eliminá una para agregar otra.',
      saved: 'Guardamos la dirección.',
      removed: 'Eliminamos la dirección.',
      primaryChanged: 'Cambiamos tu dirección principal.',
      notFound: 'Esa dirección ya no existe. Actualizamos la lista.',
      error: 'No pudimos guardar la dirección. Probá de nuevo.',
      removeError: 'No pudimos eliminar la dirección. Probá de nuevo.',
    },
    /** UC-27 (T-E4-14): sign-in and registration with Google and Facebook. */
    social: {
      continueWith: (provider: string) => `Continuar con ${provider}`,
      or: 'o con tu email',
      confirmLink:
        'Ya hay una cuenta con ese email. Te enviamos un correo para confirmar que es tuyo: abrilo y después continuá de nuevo con el mismo botón.',
      cancelled: 'Cancelaste el ingreso. Podés probar de nuevo o ingresar con tu email.',
      alreadyLinked:
        'Tu cuenta ya está vinculada con otra cuenta de ese servicio. Ingresá con esa o con tu email y contraseña.',
      failed: 'No pudimos ingresar con ese servicio. Probá de nuevo o ingresá con tu email.',
    },
    completeEmail: {
      title: 'Completá tu email',
      intro: 'Tu cuenta de Facebook no nos dio un email. Escribilo y te enviamos un enlace para confirmar que es tuyo.',
      send: 'Enviar enlace',
      sending: 'Enviando…',
      done: (email: string) =>
        `Te enviamos un email a ${email} con los pasos a seguir. Si no lo ves, revisá la carpeta de spam.`,
      invalidEmail: 'Revisá el email: no parece válido.',
      expired: 'Pasó demasiado tiempo. Volvé a continuar con Facebook para empezar de nuevo.',
      backToSignIn: 'Volver a ingresar',
      error: 'No pudimos enviar el enlace. Probá de nuevo.',
    },
    link: {
      title: 'Vincular cuenta',
      intro: 'Vas a conectar una cuenta de Facebook a tu cuenta de Pijama Party. Después vas a poder ingresar con ella.',
      notYou:
        'Si no pediste esta vinculación, no continúes: cerrá esta página y tu cuenta sigue igual. Quien tenga esa cuenta de Facebook podría ingresar a la tuya.',
      confirm: 'Vincular mi cuenta de Facebook',
      linking: 'Vinculando tu cuenta…',
      linked: '¡Listo! Vinculamos tu cuenta. Ya podés ingresar con el mismo botón que usaste.',
      invalidLink: 'Este enlace ya se usó o venció. Continuá de nuevo con el mismo botón y te enviamos uno nuevo.',
      alreadyLinked:
        'No pudimos vincularla: esa cuenta ya está vinculada con otra, o la tuya ya tiene otra cuenta de ese servicio.',
      error: 'No pudimos vincular tu cuenta. Probá abrir el enlace de nuevo.',
      signIn: 'Ir a ingresar',
    },
    verify: {
      title: 'Verificar email',
      verifying: 'Verificando tu email…',
      invalidLink:
        'Este enlace ya se usó o venció. Si todavía no verificaste tu email, ingresá con tu email y tu contraseña y te enviamos uno nuevo.',
      error: 'No pudimos verificar tu email. Probá abrir el enlace de nuevo.',
      signIn: 'Ir a ingresar',
    },
  },
  /** UC-31 (T-E7-28): "Cómo comprar", the steps of the real flow. Payment methods are not named: the server has them. */
  howToBuy: {
    title: 'Cómo comprar',
    intro: 'Comprar en Pijama Party es fácil y no necesitás crear una cuenta.',
    steps: [
      {
        title: 'Elegí tus pijamas',
        text: 'Recorré las categorías o usá el buscador. En cada producto elegí el talle y el color; si dudás con el talle, abrí la guía de talles de la ficha cuando el producto la tenga.',
      },
      {
        title: 'Revisá tu carrito',
        text: 'Desde el carrito podés cambiar las cantidades, quitar productos y aplicar un cupón de descuento si tenés uno.',
      },
      {
        title: 'Completá tus datos',
        text: 'Finalizá la compra en 3 pasos: tus datos y la dirección de entrega, donde ves el costo de envío a tu provincia; el medio de pago; y la revisión de todo antes de confirmar.',
      },
      {
        title: 'Pagá',
        text: 'Te llevamos al medio de pago que elegiste para que pagues de forma segura. Mientras tanto, reservamos tus productos.',
      },
      {
        title: 'Seguí tu pedido',
        text: 'Cuando se acredita el pago, te llega un email con la confirmación y el enlace de tu pedido. Ahí vas a ver el número de seguimiento de Correo Argentino cuando lo despachemos.',
      },
    ],
    more: '¿Te quedó alguna duda? Mirá las',
    moreLink: 'preguntas frecuentes',
  },
  /** UC-31 (T-E7-28): the exchanges policy (D-18, draft until T-E6-21) and the withdrawal right (UC-29). */
  returnsPolicy: {
    title: 'Cambios y devoluciones',
    exchangesTitle: 'Cambios',
    exchanges: [
      'Podés cambiar tu compra por otro talle o color dentro de los 30 días corridos desde que la recibiste, según el stock disponible.',
      'La prenda tiene que estar sin uso, sin lavar y con sus etiquetas.',
      'El envío de ida y vuelta corre por tu cuenta. Si la prenda tiene una falla de fábrica, nos hacemos cargo del envío.',
    ],
    howTo:
      'Para pedir un cambio, escribinos con tu número de pedido; los datos de contacto están al pie de la página. Te indicamos cómo enviarnos la prenda.',
    withdrawalTitle: 'Arrepentimiento de compra',
    withdrawal:
      'Además, tenés 10 días corridos desde que recibiste tu compra para arrepentirte, sin costo. Te devolvemos el dinero por el mismo medio de pago.',
    withdrawalLink: 'Pedilo desde el',
  },
  /**
   * UC-31 (T-E7-28): the terms of purchase (RNF-30.6), a draft until T-E6-21 validates it; store.ordering.terms-version
   * changes whenever these texts change. The seller's identification is in the footer (RNF-30.2).
   */
  terms: {
    title: 'Términos y condiciones',
    sections: {
      acceptance: {
        title: 'Aceptación',
        text: 'Estos términos rigen las compras en la tienda online de Pijama Party Santa Fe. Al confirmar una compra los aceptás, y guardamos con tu pedido la versión vigente en ese momento.',
      },
      products: {
        title: 'Productos y precios',
        text: 'Los precios están en pesos argentinos y son finales, con impuestos incluidos. Respetamos el precio que confirmaste al pagar. Las fotos son ilustrativas: los colores pueden verse un poco distintos según tu pantalla.',
      },
      purchase: {
        title: 'Compra y pago',
        text: 'Pagás con los medios de pago que ofrecemos al finalizar la compra. Mientras completás el pago, reservamos tus productos durante 30 minutos. El pedido se confirma cuando el pago se acredita. Si el pago falla, podés reintentarlo desde el enlace de tu pedido mientras dure la reserva; después, el pedido vence y los productos vuelven a estar disponibles.',
      },
      shipping: {
        title: 'Envíos',
        text: 'Enviamos por Correo Argentino a las provincias que figuran en las preguntas frecuentes, y ves el costo de envío antes de pagar. A Santa Fe llega en 1 a 3 días hábiles y al resto del país en 3 a 7, contados desde que se acredita el pago.',
      },
      data: {
        title: 'Datos personales',
        text: 'Tratamos tus datos personales según la Ley 25.326 de Protección de los Datos Personales. Si tenés cuenta, podés eliminarla desde Mi cuenta.',
      },
      law: {
        title: 'Ley aplicable',
        text: 'Estos términos se rigen por las leyes de la República Argentina, incluida la Ley 24.240 de Defensa del Consumidor. Ante un reclamo, podés acudir a los tribunales de tu domicilio.',
      },
      contact: {
        title: 'Contacto',
        text: 'Para cualquier consulta, escribinos: los datos de contacto están al pie de la página.',
      },
    },
    exchangesTitle: 'Cambios y arrepentimiento',
    exchangesBefore: 'Podés cambiar tu compra según la',
    policyLink: 'política de cambios y devoluciones',
    exchangesBetween: 'y arrepentirte dentro de los 10 días corridos desde que la recibiste con el',
  },
  /**
   * T-E6-06 (RNF-30.5): the privacy policy, a draft until T-E6-21 validates it. It names no legal name, CUIT or address:
   * the seller is identified in the footer and in the contact data.
   */
  privacy: {
    title: 'Política de privacidad',
    intro:
      'En Pijama Party Santa Fe cuidamos tus datos personales y los tratamos según la Ley 25.326 de Protección de los Datos Personales. Acá te contamos qué recogemos, para qué y cómo ejercer tus derechos.',
    sections: {
      controller: {
        title: 'Quién es responsable',
        text: 'El responsable del tratamiento es el vendedor que figura al pie de la página, con los datos de contacto que ahí se indican.',
      },
      collected: {
        title: 'Qué datos recogemos',
        text: 'Cuando comprás: nombre y apellido, email, teléfono, DNI y dirección de entrega. Si creás una cuenta: tu email y tu contraseña, que guardamos cifrada, y las direcciones que guardes. Si ingresás con Google o Facebook: el nombre y el email que esos servicios nos comparten. No guardamos los datos de tu tarjeta: los recibe directamente Mercado Pago. Sí guardamos el resultado de cada intento de pago: si se aprobó o no, el motivo y el importe.',
      },
      purpose: {
        title: 'Para qué los usamos',
        text: 'Para procesar y entregar tu pedido, cobrarlo de forma segura y prevenir pagos no autorizados, avisarte de su estado por email, darte acceso a tu cuenta, atender tus consultas y cumplir nuestras obligaciones contables e impositivas. No vendemos tus datos ni los usamos para otros fines.',
      },
      sharing: {
        title: 'Con quién los compartimos',
        payment:
          'Con Mercado Pago, para cobrar tu compra y verificar que el pago sea seguro. Le enviamos tu nombre y apellido, email, teléfono, dirección de entrega, el documento del titular de la tarjeta y el detalle del pedido: productos, envío, descuento e importe.',
        /** T-E3-43: the script of Mercado Pago's card form, which looks at the device. */
        device:
          'Además, cuando abrís el formulario de pago, Mercado Pago analiza directamente datos técnicos del dispositivo y de la conexión, por ejemplo el navegador, el sistema, el idioma, la zona horaria y la dirección IP. La tienda no recibe ni guarda ese análisis. Mercado Pago trata esos datos según su propia política de privacidad.',
        /** Only while the store takes MODO (T-E3b-02). */
        modo: 'Con MODO, si elegís pagar con ese medio: le enviamos el número de pedido y el importe.',
        others:
          'Con nuestro proveedor de envío de emails, para enviarte los avisos del pedido, y con Correo Argentino, para entregarlo. Google y Meta solo reciben datos de uso anónimos de la tienda si aceptás las cookies de medición, y los datos de tu cuenta de Google o Facebook solo si ingresás con ellos.',
      },
      retention: {
        title: 'Cuánto tiempo los guardamos',
        text: 'Guardamos tu cuenta mientras la tengas. Los pedidos los conservamos el plazo que exige la ley contable e impositiva, sin vínculo con tu cuenta si la eliminás.',
      },
      rights: {
        title: 'Tus derechos',
        text: 'Podés acceder a tus datos, rectificarlos y suprimirlos. Desde Mi cuenta descargás tus datos y corregís tu perfil y tus direcciones. También podés escribirnos a los datos de contacto del pie de la página.',
      },
      authority: {
        title: 'Autoridad de control',
        text: 'La Agencia de Acceso a la Información Pública es el órgano de control de la Ley 25.326 y atiende las denuncias y reclamos por incumplimientos de las normas de protección de datos personales.',
      },
    },
    moreBefore: 'Para más información, mirá la',
    cookiesLink: 'política de cookies',
    moreBetween: 'y cómo',
    deletionLink: 'eliminar tus datos',
  },
  /** T-E6-06 (RNF-25): the cookies and analytics policy, a draft until T-E6-21. */
  cookiesPolicy: {
    title: 'Política de cookies',
    intro: 'Usamos cookies para que la tienda funcione y, si aceptás, para medir las visitas y mejorar la tienda.',
    necessaryTitle: 'Cookies necesarias',
    necessaryIntro: 'No necesitan tu consentimiento porque sin ellas la tienda no funciona:',
    necessary: [
      'Tu sesión, para mantenerte con la cuenta iniciada.',
      'Una cookie de seguridad (XSRF-TOKEN), que protege tus acciones contra pedidos falsificados.',
      'El carrito (__Host-cart_token), que recuerda tu carrito aunque no tengas cuenta.',
    ],
    optionalTitle: 'Cookies de medición',
    optionalIntro: 'Solo se activan si aceptás el aviso de cookies. Antes de eso no se carga nada de Google ni de Meta:',
    optional: [
      'Google Analytics (_ga y _ga_*): cuenta las visitas y muestra qué páginas se miran.',
      'Meta Pixel (_fbp): mide el resultado de nuestros anuncios.',
    ],
    noPersonalData: 'No enviamos a estas herramientas tu email, tu DNI ni tu dirección.',
    choiceTitle: 'Tu elección',
    choiceText:
      'Guardamos tu elección en tu navegador durante 12 meses. Podés cambiarla cuando quieras desde "Cookies", al pie de la página; si rechazás, borramos las cookies de medición.',
    privacyBefore: 'Más sobre tus datos en la',
    privacyLink: 'política de privacidad',
  },
  /** T-E6-06 (T-E4-12, UC-28): the data deletion instructions Meta requires, a draft until T-E6-21. */
  dataDeletion: {
    title: 'Eliminación de datos',
    intro: 'Podés pedir que eliminemos tu cuenta y tus datos personales cuando quieras.',
    stepsTitle: 'Cómo hacerlo desde la tienda',
    steps: [
      'Ingresá a tu cuenta, con tu email o con Google o Facebook.',
      'Entrá a Mi cuenta y, en "Tus datos", elegí "Eliminar mi cuenta".',
      'Confirmá con tu contraseña o volviendo a ingresar con Google o Facebook.',
    ],
    withoutAccessTitle: 'Si no podés ingresar',
    withoutAccess:
      'Escribinos desde el email de tu cuenta, a los datos de contacto del pie de la página, y la eliminamos nosotros.',
    whatTitle: 'Qué se elimina y qué se conserva',
    what: 'Eliminamos tu cuenta, tus direcciones, tus cuentas de Google o Facebook vinculadas, tu carrito y tus reseñas, y cerramos todas tus sesiones. Los pedidos los conservamos el plazo que exige la ley, sin vínculo con tu cuenta.',
    downloadTitle: 'Antes de eliminar',
    download:
      'Desde Mi cuenta, con "Descargar mis datos", podés guardar un archivo con tu perfil, direcciones, pedidos y reseñas.',
    privacyBefore: 'Más sobre tus datos en la',
    privacyLink: 'política de privacidad',
  },
  /** UC-31 (T-E7-29, RNF-31.5): the size guide page, with the guides of the back office. */
  sizeGuides: {
    title: 'Guía de talles',
    intro: 'Las medidas de cada categoría, las mismas que ves en la ficha de sus productos.',
    /** The name of each category's table. */
    tableOf: (category: string) => `Tabla de talles de ${category}`,
    none: 'Todavía no hay guías de talles. Si tenés dudas con un talle, mirá las',
    faq: 'preguntas frecuentes',
    loading: 'Cargando las guías de talles…',
    loadError: 'No pudimos cargar las guías de talles.',
    retry: 'Reintentar',
  },
  /** RNF-31.6 (T-E5-12): the FAQ page and its summary on the product page. */
  faq: {
    title: 'Preguntas frecuentes',
    /** T-E7-103: under the title. */
    subtitle: 'Envíos, pagos y cambios en un solo lugar',
    /** T-E7-103: the closing of the page, above the WhatsApp button (the store's number, UC-36). */
    closing: '¿Te quedó alguna otra duda?',
    retry: 'Reintentar',
    shipping: {
      question: '¿Cuánto cuesta el envío?',
      intro: 'El costo depende de la provincia de entrega:',
      table: 'Costos de envío por provincia',
      province: 'Provincia',
      cost: 'Costo',
      free: 'Gratis',
      notListed: 'Por ahora no hacemos envíos a las provincias que no figuran en la tabla.',
      /** The free-shipping threshold of UC-12, compared with the subtotal after the discount. */
      freeFrom: (amount: string) => `El envío es gratis en compras desde ${amount}, con el descuento aplicado.`,
      none: 'Por ahora no estamos haciendo envíos.',
      loading: 'Cargando los costos de envío…',
      loadError: 'No pudimos cargar los costos de envío.',
    },
    delivery: {
      question: '¿Cuánto tarda en llegar mi pedido?',
      answer:
        `A Santa Fe llega en ${DELIVERY_DAYS.santaFe} y al resto del país en ${DELIVERY_DAYS.elsewhere}, ${DELIVERY_SINCE}.`,
      tracking: 'Cuando despachamos tu pedido, el número de seguimiento aparece en el enlace de tu pedido.',
    },
    payment: {
      question: '¿Cómo puedo pagar?',
      intro: 'Elegís el medio de pago al finalizar la compra:',
      loading: 'Cargando los medios de pago…',
      loadError: 'No pudimos cargar los medios de pago.',
    },
    returns: {
      question: '¿Puedo cambiar o devolver un producto?',
      withdrawal:
        `${WITHDRAWAL_TERM} Pedilo desde el`,
      policy: 'Conocé todas las condiciones en la',
      policyLink: 'política de cambios y devoluciones',
    },
    /** T-E7-135: the benefits under the product's photos. */
    summary: {
      label: 'Envíos y pagos',
      freeFrom: (amount: string) => `Envío gratis en compras desde ${amount}`,
      carrier: 'Envíos por Correo Argentino',
      deliveryTimes: [
        { place: 'Santa Fe', days: DELIVERY_DAYS.santaFe },
        { place: 'Resto del país', days: DELIVERY_DAYS.elsewhere },
      ],
      deliverySince: 'Contados desde que se acredita el pago',
      /** The payment methods as one phrase, e.g. "Pagá con MercadoPago o MODO". */
      payWith: (methods: string) => `Pagá con ${methods}`,
      methods: { MERCADOPAGO: 'Mercado Pago', MODO: 'MODO' },
      paySafety: 'Los datos de tu tarjeta los procesa Mercado Pago',
      withdrawal: '10 días para arrepentirte',
      withdrawalFree: 'Sin costo para vos',
      tracking: 'Seguí tu pedido',
      trackingText: 'El número de seguimiento aparece en el enlace de tu pedido',
      link: 'Envíos, pagos y cambios',
    },
  },
  /**
   * T-E7-52: the faces that follow six texts, drawn as generated content with empty alternative text (base.css), so
   * screen readers never read them.
   */
  kaomoji: {
    freeShipping: '＼(^o^)／',
    emptyCart: '(－ω－) zzZ',
    noResults: '(・・?)',
    notFound: '(´・ω・`)',
    paid: '(ﾉ◕ヮ◕)ﾉ*:･ﾟ✧',
  },
  notFound: {
    title: 'No encontramos esta página',
    body: 'Puede que el enlace esté mal escrito o que la página ya no exista.',
    backToStore: 'Volver a la tienda',
  },
  /** RNF-31.7 (T-E6-25): the contact line of the 404 and the error page, e.g. "¿Necesitás ayuda? Escribinos por WhatsApp o a hola@…". */
  errorPages: {
    needHelp: '¿Necesitás ayuda?',
    writeTo: 'Escribinos a',
    orTo: 'o a',
  },
  /** Failed or slow route loading (T-E8-21). */
  routeError: {
    title: 'Algo salió mal',
    body: 'No pudimos cargar esta página. Puede que haya una versión nueva de la tienda: recargá para verla.',
    reload: 'Recargar',
    loading: 'Cargando…',
  },
} as const;

export type Messages = typeof es;
