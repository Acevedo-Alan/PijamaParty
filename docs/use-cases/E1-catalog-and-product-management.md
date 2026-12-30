# E1 – Catalog, search and product management

**Status:** Draft · **Use cases:** UC-01 to UC-07 and UC-26 · **Spanish counterpart:** `docs/specs/E1-catalogo/spec.md`

**Modules involved:** `catalog`, `inventory`, `accounts`, `platform`.

---

## UC-01 Browse the catalog

**Actor:** Visitor · **Module:** `catalog` (query side) · **Stage:** E1

**Preconditions:** active products exist.

**Main flow**
1. The visitor opens the shop or a category.
2. The system shows a grid of active products with photo, name and "from" price.
3. Products load 24 at a time with a "Show more" button.

**Alternative flows**
- Category without products: show a message and a link to the full catalog.
- Unknown or inactive category: `404`, shown as the store's own 404 page with a link to the shop (T-E7-117).
- Product with no stock in any variant: show it with a "Sold out" label.

**Business rules**
- A product is listed when it is published, its category is active and it has an active priced variant. Hidden products and products of inactive categories never appear.
- The shop shows a category (menu, links, sitemap and link preview) only while it has a listed product, sold out or not; it appears by itself when its first product is published and leaves with the last one (T-E1-28, owner's request of 2026-12-24). It still opens by its URL, with the message of a category without products. The back office always lists every category.
- The "from" price is the lowest price among the product's active priced variants, with or without stock. The card says "Desde" before it only when those variants have different prices; with a single price it shows the price alone.
- A product is sold out when none of its active priced variants has available stock (on hand − reserved).
- Newest first by default (creation date of the product). The sold-out products go last, whatever the sort (UC-02) and in the search too (UC-26), across all the pages; the sort orders each of the two groups (T-E1-36, asked on 2026-12-26).
- Each product says how many available units its active priced variants have together, for the card's "Últimas unidades" (T-E1-36).
- The grid shows the product's first photo (any color); a product without photos shows none.

**Acceptance criteria**
- Given an inactive product, when the catalog is listed, then it does not appear.
- Given a product whose variants are all out of stock, when listed, then it appears with "Sold out".
- Given more than 24 matches, when the catalog opens, then 24 are shown and a button to show more.
- Given an active category without published products, when the menu's categories or the sitemap are requested, then it is not there; when its first product is published, then it is.

**Design notes**
- Inbound query port: `ListProducts` (`catalog.application`); sealed result `Listed(items, hasMore)`, `UnknownCategory` or `InvalidFilter`. No actor: the listing is public. The category comes from `LoadCategories` by slug and must be active.
- Outbound read port: `ProductListingQuery`. Adapter: `JdbcProductListingQuery` (`adapter.out.persistence`), native SQL with named parameters. Availability comes from the view `v_variant_availability` (V9), published by `inventory` (rule 4 of ARCHITECTURE.md section 3): `available` is `on_hand` until E3 subtracts reservations. The view is read-only for `tienda_app`.
- Result record: `ProductListingItem(slug, name, image?, fromPrice: Money, soldOut: boolean)`; `image` carries the placeholder and the files of the first photo (400, 800 and 1200 px, for `srcset`).
- Endpoint: `GET /api/catalog/products?category=&page=` (category by slug) → `200` `{items, hasMore}`, each item with `slug`, `name`, `image` (or null: `placeholder` and `files` with `width` and `url`), `fromPriceCents`, `soldOut` and `availableUnits`; `400` invalid parameters; `404` unknown or inactive category. Offset pagination with page size 24, pages from 0 to 1,000; revisit if the catalog exceeds a few thousand products.
- Rate-limit policy: catalog (600 per minute per IP since T-E6-33), activated in T-E1-15.
- **Edit link for the administrator (T-E8-27):** `features/catalog/AdminEditLink` asks `GET /api/admin/auth/me` (the session query of the back office) only when the browser holds the hint `pp-admin` in `localStorage`, written by the back-office layout once a session is signed in and removed when it is signed out, expired or refused; the hint only avoids a request on every visit, the server decides who is an administrator. A signed-in administrator gets a link to `/admin/productos/{product id}` (the detail already carries the id); anyone else gets nothing, and a refused check removes the hint. No new endpoint.
- Storefront pages (T-E1-09): the whole shop at `/` and a category at `/categoria/{slug}`; each card links to `/producto/{slug}` (UC-03). These public paths are Spanish because customers read and share them; API routes stay in English. An unknown or inactive category shows the own 404 page (T-E7-117); an active one without products, the empty-category message with a link to `/`. A failed "Show more" keeps the products already shown and lets the visitor retry.

---

## UC-02 Filter and sort products

**Actor:** Visitor · **Module:** `catalog` · **Stage:** E1

**Preconditions:** none.

**Main flow**
1. The visitor opens the filters (a sliding panel on mobile).
2. Chooses values for price range, size, color, material, season (`SUMMER`, `MID_SEASON`, `WINTER`) and audience (adults or kids).
3. The system updates the grid and the URL with the applied filters.
4. The visitor can sort by price (ascending or descending) or by newest.

**Alternative flows**
- No matches: show a message and an option to clear the filters.

**Business rules**
- Different filters combine with AND; several values of the same filter combine with OR.
- A size or color only counts when the variant has available stock.
- Size and color apply to the same variant: with size M and color pink, a product appears only when one of its active priced variants is M, pink and has available stock.
- The price range applies to the "from" price (UC-01), bounds included, in cents. A minimum above the maximum is invalid.
- Sizes, colors and materials match the exact text, except the single value "Único", which any spelling ("Unico", "ÚNICO") matches (T-E1-31). At most 20 values per filter.
- The material "Sin especificar", what the import gives a product without one (UC-49), is not offered as a filter nor shown on the product page until the product has a real one (T-E7-115).
- The color "Único" says nothing to a buyer, so it is never shown: not in the color filter, the cards, the cart, the checkout or the order emails, which name the size alone. Only the display changes: orders and products keep the stored color (T-E1-34).
- The store has two audiences, "Adultos" and "Niños" (T-E7-156, asked by the owner on 2026-12-28). The database keeps its four values: a product for adults is saved as `UNISEX`, and the older `WOMEN` and `MEN` are adults too. The storefront filters adults by `WOMEN`, `MEN` and `UNISEX` together, and counts them as women plus men minus unisex, since the server counts a unisex product under both.
- In the API, a unisex product is for women and men alike (T-E1-32): the filters `WOMEN` and `MEN` show it too, and the options offer both when there is one. `UNISEX` alone shows only those.
- The store links to an audience (header, footer, phone menu, "Elegí para quién") only when it has published products (T-E1-32); while that is not known, all of them show. The options of the filters panel come from the listed products, as always.
- Sort: `NEWEST` (default), `PRICE_ASC` or `PRICE_DESC` on the "from" price; ties go newest first.
- The sort key comes from an enum, never from raw request text.
- "Solo con stock" (T-E7-128) leaves out the sold-out products; without it they show, as always.
- The panel says how many products each option would show (T-E7-128): those of the panel's current choices with that option alone in its group, so what is chosen in a group does not change that group's own counts. Hidden products and drafts never count. An option without products stays in its place and cannot be chosen; one already chosen can always be taken off.
- The filter options are those of the listed products of the category (or of the whole shop), not narrowed by the other filters: sizes and colors of active priced variants with available stock, materials, seasons and audiences, and the lowest and highest "from" price. Sizes and colors follow their smallest display position, then the text; materials go by text; seasons and audiences in the enum order.

**Acceptance criteria**
- Given the filters size M and season summer, when applied, then only products with an M variant in stock and season summer appear.
- Given an applied filter, when the URL is shared, then whoever opens it sees the same filters.
- Given a unisex product, when the listing is filtered by `WOMEN` or by `MEN`, then it appears in both (T-E1-32).
- Given no published product for adults, when the store is opened, then neither the navigation nor "Elegí para quién" offers "Adultos" (T-E1-32).
- Given a product saved as women's, another as men's and another as unisex, when the store is filtered by "Adultos", then the three appear once each (T-E7-156).
- Given filters with no matches, when applied, then a message and a "clear filters" option are shown.
- Given the panel's choices, when they change, then the button says how many products they show and each option how many it would, before anything is applied (T-E7-128).
- Given a sold-out product, when "Solo con stock" is applied, then it does not appear (T-E7-128).
- Given a sold-out product cheaper and newer than the rest, when listed in any sort, then it comes after every product with stock (T-E1-36).
- Given the two handles of the price, when one is taken past the other, then it stops one step (500 pesos) before (T-E7-128).

**Design notes**
- Inbound query ports: `ListProducts` (with `ProductFilter` and `ProductSort`) and `GetFilterOptions` (sealed result `Found(FilterOptions)` or `UnknownCategory`). Outbound read ports: `ProductListingQuery` and `FilterOptionsQuery`.
- `ProductFilter` is a record in `catalog.domain` (value object) that enforces the limits above. `ProductSort` is an enum in `catalog.domain`.
- The SQL is one constant text block per query (RNF-28: Semgrep rejects SQL built at run time). Every filter is a condition that an empty array parameter switches off (`cardinality(:sizes) = 0 OR ...`), and the sort is a whitelisted `CASE` on the bound enum name. A new filter adds a condition and a parameter to that query.
- Endpoints: `GET /api/catalog/products?category=&size=&color=&material=&season=&audience=&minPrice=&maxPrice=&sort=&page=` (repeat a parameter for several values) and `GET /api/catalog/filters?category=` → `200` `{sizes, colors, materials, seasons, audiences, minPriceCents, maxPriceCents}` (prices null without listed products); `404` unknown or inactive category. Invalid values answer `400`. Since T-E7-128, `/products` also takes `inStock=true`, and `GET /api/catalog/filters/counts` takes the filters of the listing (and `q`) and answers `200` `{total, inStock, sizes, colors, materials, seasons, audiences: [{value, products}], prices: [{priceCents, products}]}`: one read-only query (`CountFilterMatches`, `FilterCountsQuery`) over the listed products; the prices ignore the price range, so the panel draws its bars and counts a moving range by itself.
- Storefront (T-E1-10): a "Filter" button opens the filters in a sliding panel (a modal `dialog`) at every width; the visitor picks values and confirms with "Show results", and "Clear" empties the panel. The sort is a select next to the button and applies at once. The URL is the source of truth, so a shared link shows the same filters and sort, and the browser's back button undoes the last change. Its query keys and values are Spanish, like the public paths: `talle`, `color`, `material` (repeated for several values, exact text), `temporada` (`verano`, `media-estacion`, `invierno`), `publico` (`mujer`, `hombre`, `infantil`), `precio-desde` and `precio-hasta` (whole pesos; the panel asks for pesos and the API receives cents) and `orden` (`menor-precio`, `mayor-precio`; absent means newest). Unknown values, values past the 20th of a filter and a minimum above the maximum are ignored when reading the URL; the panel refuses a minimum above the maximum. Groups without options are not shown, and the price group only appears when the options carry a price range. With filters and no matches the grid shows the no-matches message and "Clear filters", which keeps the sort. The panel lists its groups in the order of the filter bar (audience, size, color, material, season, price); each group opens and closes from its header, which shows the chosen values while closed, and the panel opens with the pressed button's group and every group with an applied value open. Sizes appear apart as letters (XXS to XXXL), numbers and the rest, each in natural order (2, 4, 10 rather than 10, 2, 4), with a heading per kind only when there are several. Above the grid, each applied value is a chip that removes it at once, and with more than one, "Clear all" removes them all; both keep the sort.

---

## UC-03 View a product and pick a variant

**Actor:** Visitor · **Module:** `catalog` + `inventory.api` · **Stage:** E1

**Preconditions:** the product exists and is active.

**Main flow**
1. The visitor opens a product.
2. The system shows gallery, description, material, season and price.
3. The visitor picks a size and a color; the system shows the available stock of that combination.
4. With an available combination, the "Add to cart" button is enabled (UC-08).

**Alternative flows**
- Unknown or inactive slug: `404` page with a link to the shop.
- An administrator signed in to the back office opens the product page (decided 2026-11-06): the page shows, only to them, a small administration bar over the page (T-E7-119) with an "Editar producto" link to that product's back-office form (UC-06), which already links back with "Ver en la tienda". Visitors and customers see nothing different.

**Business rules**
- A product opens when it is listed (UC-01): published, its category active and with an active priced variant. Otherwise its slug answers `404`, like an unknown one.
- Only the active priced variants are shown; the sizes and colors offered are theirs, in display order. The gallery holds the photos of the whole product and of the shown colors, by position.
- Each shown variant has its own price and its available stock (on hand − reserved) as an exact count.
- Combinations without stock are shown disabled.
- "Add to cart" stays disabled until both size and color are chosen.

**Acceptance criteria**
- Given a product with pink M in stock and light-blue M out of stock, when the detail opens, then only light-blue M is shown as sold out.
- Given a combination with available stock 0, when selected, then the buy button is disabled.
- Given the detail open, when the color changes, then the price updates to that variant and the gallery shows the photos of that color first.
- Given the detail open and a color with 3 photos of its own, when that color is picked, then a screen reader hears "Fotos del color Rosa primero (3)" and nothing changes on screen; given a color without photos of its own, then nothing is announced (T-E6-25).
- Given the store's WhatsApp number set and a picked size and color with stock, when the detail shows, then under "Agregar al carrito" a "Consultar por WhatsApp" link opens the chat in a new tab with the message "¡Hola! Quería consultar por Pijama Luna, talle M, color Rosa ($ 25.000). {product link}"; given no number set, a missing pick or a picked variant without stock, then the link is not shown.
- Given a product with every size and color out of stock, when it opens, then the card says "Sin stock por ahora" and, with the store's WhatsApp number set, a full-width "Consultar reposición por WhatsApp" opens the chat with "Hola, ¿va a volver a haber stock de Pijama Luna? {product link}"; the quantity, "Agregar al carrito" and the shipping by province are not shown, and the fixed bar on phones has that same action (T-E7-137). Given only some sizes out of stock, then nothing of the purchase changes.
- Given a size out of stock, when it shows, then it is disabled, with one soft diagonal behind its number in the muted ink, and a screen reader hears "Talle 8, agotado" (T-E7-137).
- Given a slug that does not exist, when opened, then a 404 page with a link to the shop is shown.
- Given an administrator signed in to the back office, when a product page opens in the store, then it shows "Editar producto", which opens that product's back-office form; given a visitor or a customer, then the link is not shown.- Given a browser that never opened the back office, when a product page opens, then no back-office request is made.

**Design notes**
- Inbound query port: `GetProductDetail`; sealed result `Found(ProductDetail)` or `NotFound`. No actor: the detail is public. The product comes from `LoadProducts.findBySlug` (a text that is not a slug finds nothing), its category from `LoadCategories`; `Product.isListedIn(category)` holds the rule above and `Product.sellableVariants()` gives the active priced variants.
- `catalog.application` depends on the port `VariantAvailabilityLookup`, implemented by an adapter that calls `inventory.api.StockAvailability`. It answers every requested variant, 0 for one without a stock level.
- Look (T-E7-119, owner, 2026-12-24): the name, the price, the description, the picks, the quantity, "Agregar al carrito" and "Consultar por WhatsApp" sit on one ornate sheet, `OrnateCard`, the same component as the questions of the FAQ; "Calculá el envío" is on it too since T-E7-135 (2026-12-26), after the buttons and before the folding sections, always open, in a plain cream box; the floral divider between the photos and the sheet is gone. The trust strip is a grid of up to four benefits, each with its icon, a title and a line: "Envíos por Correo Argentino" with the delivery times (left out when no variant has stock), "Pagá con Mercado Pago" (the methods switched on), "10 días para arrepentirte" and "Seguí tu pedido"; free shipping only with a threshold set. The times are one constant, shared with "Envíos y entregas" and the order page. On a computer the photo, its thumbnails and the trust strip are one column as wide as the sheet, which stays on screen while it fits whole; on a phone the order is photo, thumbnails, sheet, trust strip. The photo has a cream mat with a thin line, no ornaments. The add button's amount is the price by the quantity.
- Fixed bar on phones (T-E7-120): once "Agregar al carrito" is scrolled past, a bar at the bottom shows the price, what is picked and the same action. Without a size its button reads "Elegí tu talle" and goes to the sizes; with a picked color out of stock, "Sin stock", disabled; with nothing in stock at all, the card's own "Consultar reposición por WhatsApp", and no bar without the store's number (T-E7-137). It does not show before the button has been reached, nor while the quantity is typed.
- Columns on a computer (T-E7-135, T-E7-137): the shorter of the two, the photos or the purchase card, stays on screen below the header while the other scrolls, only when it fits whole on the screen.
- Phones and size text (T-E7-139, asked on 2026-12-27): below 860 px the trust strip is a summary, icon and title two by two, since the folding sections tell the rest; on every screen the delivery times are one plain line under the benefits, each place in bold. The fixed bar is ivory with a warm edge, and the page ends with room to spare above it. A size reads the same in the label, the fixed bar, the cart and the checkout (`sizeText.ts`, from the size alone): "Talle único" for "Único", "Talle único · Infantil/Adulto" for one that spans audiences, and "Talle N" for any other, also when it is the product's only one.
- Folding sections (T-E7-121), at the end of the purchase card, with `Foldout`, the FAQ's own component (the browser's `<details>`): "Descripción", which starts open only from 1024 px and when it is not long (T-E7-137; 400 characters or 10 lines, constants of `ProductSections.tsx`), with the product's text as written, then its material and season, a long one cut to 6 lines with "Ver más"; "Envíos y entregas", the FAQ's answer on delivery times and tracking; "Cambios y devoluciones", with the link to the policy. The description is never split or interpreted. Each one's only icon is a plus at its right that becomes a minus while it is open (T-E7-135).
- Size table dialog (T-E7-122): "Ver tabla de talles" opens a modal dialog with the photos marked as the size table, one at a time in the gallery's own enlarged view (arrows, press to zoom, two fingers on a phone), then the category's guide. The large files load when it opens; one that fails says so and can be retried.
- Storefront (T-E7-126, decided on 2026-12-25): a product with a single size shows it as a label, named as T-E7-139 says, not as a button; it is already picked while it has stock. From 1 to 3 units the stock note says they are the last ("Última unidad disponible", "¡Últimas 3!"). "Consultar por WhatsApp" keeps its message; the promise of an answer within the day stays off until the owner confirms it.
- Storefront (T-E1-11): the page lives at `/producto/{slug}`; an unknown slug, and one the API rejects with `400`, shows the own 404 page. Color and size are two radio groups in the order of `colors` and `sizes`; a group with a single option starts picked (a size only when it has stock), and so does the only size with stock among several (in the color that starts picked, or in any color; T-E7-74). A size without stock in the picked color (or in any color, before one is picked) is disabled. A color stays selectable, since it also orders the gallery, and is marked sold out when it has no stock in the picked size; picking it drops a size it has no stock in. The price is the picked variant's; before both are picked it is the lowest price of the variants that match the picks, prefixed "from" when they differ. With both picked, the exact available stock shows. The gallery shows a main photo (loaded eagerly, blurred placeholder until it loads) and thumbnails; a new color starts it again from that color's first photo. Picking another color announces it to screen readers through a visually hidden status ("Fotos del color {color} primero ({n})", `es.product.colorPhotos`) when that color has photos of its own (T-E6-25, WCAG 4.1.3, decided 2026-11-14); the first render announces nothing. "Consultar por WhatsApp" (decided 2026-11-14): with the store's WhatsApp number (UC-36) and both picks made on a variant with stock, a secondary link under the add button opens `https://wa.me/{number}?text=…` in a new tab, the message naming the product, size, color, the variant's price and the product's address (`{origin}/producto/{slug}`), nothing about the visitor (R-05). It is a question to the business, not another way to buy: checkout stays the way an order is placed. A sale the business closes in the chat is not an order of the store; its stock is adjusted by hand on the Stock screen (UC-07). Alternative text is name, color (for photos of a color) and photo number. "Add to cart" does nothing until UC-08.
- `inventory.api.StockAvailability.available(variantIds)`: the available stock of each variant, read from the view `v_variant_availability` (V9) through the inventory port `AvailableStock`, so "on hand − reserved" is written only in the view. Joins the caller's transaction, read-only.
- Endpoint: `GET /api/catalog/products/{slug}` → `200` `{slug, name, description, material, season, audience, fromPriceCents, sizes, colors, variants, images}`; each variant with `id`, `sku`, `size`, `color`, `priceCents` and `available` (the `sku` is the item id of the analytics events from `add_to_cart` on, T-E2-12); each image with `color` (null for the whole product), `placeholder` and `files` (`width`, `url`). `NotFound` maps to `404` `problem+json`; a slug longer than 4 × 140 characters answers `400`.
- Rate-limit policy: catalog (600 per minute per IP since T-E6-33), activated in T-E1-15.

---

## UC-04 Sign in to the back office

**Actor:** Administrator · **Module:** `accounts` · **Stage:** E1

**Preconditions:** an active administrator account exists: the first one is created from environment variables at deploy time, the others by invitation (UC-51).

**Main flow**
1. The administrator enters email and password.
2. The system validates the credentials and opens a session.

**Alternative flows**
- Wrong credentials: a generic message that does not reveal which field failed.
- Locked account: a message with the unlock time.
- Change of password (T-E1-25): signed in, the administrator types its current password, a new one and a code of the authenticator app (or a recovery code); the new password replaces the old one.

**Business rules**
- Only users with role `ADMIN` reach `/admin`.
- After 5 consecutive failures the account is locked for 15 minutes.
- There are up to 3 administrators, all with the same permissions; there are no other roles (D-E8-01, changed on 2026-12-30). They are managed in the back office (UC-51).
- Only an `ACTIVE` administrator signs in. For one invited or disabled the answer is that of wrong credentials, and its attempts are not counted.
- An open session is not enough: every request made with it checks in the database that the administrator is still active (UC-51).
- Session expires after 60 minutes of inactivity.
- A second factor (TOTP) is mandatory for the administrator: the password alone never opens the back office (RNF-24, RNF-29.8).

**Acceptance criteria**
- Given correct credentials and a valid code of the authenticator app, when signing in, then the administrator reaches the panel.
- Given the right password and a wrong or already used code, when signing in, then the back office stays closed and the attempt counts as a failure.
- Given an administrator without a second factor, when the password is right, then the back office only opens after enrolling an authenticator app, and the recovery codes are shown once.
- Given an unused recovery code, when used instead of a code, then the administrator gets in once with it.
- Given wrong credentials, when trying, then a generic message is shown.
- Given a user with role `CUSTOMER`, when opening `/admin`, then access is denied.
- Given more than 5 sign-in attempts in a minute from the same IP, when another arrives, then it receives `429` with `Retry-After`.
- Given a signed-in administrator, when it changes its password with the current one and a valid code, then only the new password signs in, the session it used stays open and every other one ends.
- Given a wrong current password, a wrong or used code, or a new password that breaks the rules, when changing the password, then nothing changes and the message says which one it was.
- Given an administrator's session, when the store's sign-in page opens, then it says the back office is open and links to it, instead of asking a customer's credentials.

**Design notes**
- Inbound ports: `SignInAdministrator` (the password; sealed result `PasswordAccepted(nextStep)`, `InvalidCredentials`, `Locked(until)`), then `VerifySecondFactor`, or `StartSecondFactorEnrollment` and `ConfirmSecondFactorEnrollment` (T-E1-16); `ResetAdministratorSecondFactor` at startup.
- Outbound ports: `LoadUser` and `SaveUser` (read and write), `UserSignInStore` (one `SYSTEM` transaction with the user's row locked), `PasswordHasher` (BCrypt adapter); the second-factor ports below (T-E1-16).
- The web adapter opens and closes the session through `platform.security.SessionAuthentication` (ARCHITECTURE.md section 8), so no session port reaches the application layer.
- Rate limits (T-E1-15, RNF-22): two policies on `POST /api/admin/auth/login`, each 5 per minute: `login-ip` (the `429` criterion) and `login-account` (RNF-29.5), keyed by the email of the body, normalized as `Email` does and stored as its SHA-256. The rate-limit filter reads the body before the controller through `PeekableRequest` (at most 8 KB) and replays it. The account is never looked up, so the `429` does not reveal whether it exists; a body without a usable email (not JSON, no email, over 8 KB) shares one bucket instead of escaping the limit.
- The account lock rule lives in the `User` aggregate (`registerFailedSignIn(now)`), with time from the injected `Clock`. `app_user` stores it in `failed_login_attempts` and `locked_until`. Sign-in runs without a signed-in actor, so reading the user and recording attempts happen as `SYSTEM`; RLS lets `SYSTEM` create the initial administrator, read users and update them (RNF-27).
- Endpoints: `POST /api/admin/auth/login`, `POST /api/admin/auth/logout`, `GET /api/admin/auth/me`. Session cookie `HttpOnly`, `Secure`, `SameSite=Lax`, CSRF protection on.
- Lock details (T-E1-02):
  - Only consecutive failures count: a successful sign-in resets the counter.
  - The 5th failure sets `locked_until = now + 15 minutes` and resets the counter, so after the lock the administrator has 5 attempts again.
  - While locked, the password is not checked and the attempt does not extend the lock.
- Responses:
  - Right password: `200` `{nextStep}`; the session opens (new session id and CSRF token) only after the second factor (T-E1-16).
  - `InvalidCredentials`: `401` generic `problem+json`, the same for an unknown email and a wrong password. An unknown email still costs one hash check, so timing does not reveal it.
  - `Locked`: `423` `problem+json` with `lockedUntil` (decided, and kept on 2026-12-30 with up to 3 administrators: this reveals that the email exists; the message tells the administrator why it cannot get in and until when, and the lock of one never stops the others).
  - Known risk: anyone who knows the administrator's email can keep the account locked with 5 attempts every 15 minutes, and the per-account limit of RNF-29.5 does not stop that. The limits of T-E1-15 slow that down but do not stop it (5 attempts per minute are enough). With the mandatory second factor (T-E1-16) a guessed or stolen password no longer opens the account, so this stays a nuisance, not a breach; counting failures per IP and account before locking remains an option if it happens.
  - `CUSTOMER` on `/api/admin/**`: `403`.
  - Rate limited (`429` with `Retry-After`): see the rate limits above.
- Passwords: BCrypt with cost 12, stored with the `{bcrypt}` prefix so the algorithm can change later. At most 72 bytes and at least 12 characters.
- Initial administrator:
  - Set with `ADMIN_EMAIL`, `ADMIN_NAME` and `ADMIN_INITIAL_PASSWORD` (a Docker secret).
  - At startup, if no administrator exists, it is created as `SYSTEM`, already active. If one exists, whatever its state, these values are ignored and never overwrite it.
- Sign-in runs as `SYSTEM`, because nobody is signed in yet. RLS restricts what `SYSTEM` may change to the attempts and the lock (V5). The persistence adapter opens that system transaction, because use cases and web adapters never switch to `SYSTEM` (ARCHITECTURE.md section 9). `GET /me` runs as the `ADMIN` actor.
- Sessions expire after 60 minutes of inactivity (Spring Session JDBC). The session principal name is the user id, never the email (RNF-27).
- Back office (T-E1-12): the sign-in page is `/admin/ingresar`; `/admin` opens the product list. Every other back-office page asks `GET /me` first: without a session it opens the sign-in page and, once signed in, returns to the page asked for; a `CUSTOMER` sees an access-denied page. A `401` on a later call (expired session) opens the sign-in page again with a notice. Wrong credentials show one generic message, a lock shows the unlock time (Argentina time) and a `429` asks to wait. "Sign out" ends the session and opens the sign-in page. The back office has its own header (products, categories, view store, sign out) and is never indexed.
- Second factor (T-E1-16, RNF-24, RNF-29.8):
  - Mandatory: the back office never opens with the password alone. A right password answers `200` `{nextStep}` without opening the session: `SECOND_FACTOR` when the administrator has one, `ENROLLMENT` when not yet (the first sign-in after deploying, or after a reset). The session keeps a pending sign-in (user id only, plus the encrypted secret being enrolled) for 5 minutes; it is not authenticated and reaches nothing under `/api/admin/**` except the steps below.
  - The code is TOTP (RFC 6238: HMAC-SHA1, 6 digits, 30-second steps, one step of tolerance either side), from any authenticator app. A code is accepted once: the step of the last accepted code is stored and a code of that step or an earlier one is refused (replay).
  - `POST /api/admin/auth/second-factor {code}`: a TOTP code or an unused recovery code. Right: the session opens (new session id and CSRF token) and answers `200` with the administrator. Wrong: `401`, the same generic message, and it counts as a failed sign-in (same counter and 15-minute lock as a wrong password); locked: `423`; no pending sign-in or more than 5 minutes: `409`, start again with the password.
  - Enrollment: `GET /api/admin/auth/enrollment` answers `200` `{secret, otpauthUri, qrCode}` (the QR as a PNG `data:` URI, issuer "Pijama Party"); each call creates a new secret and keeps it, encrypted, in the pending sign-in. `POST /api/admin/auth/enrollment {code}` with a right code stores the second factor, creates 10 recovery codes, opens the session and answers `200` `{administrator, recoveryCodes}`, the only time the codes are shown. A wrong code answers `401` and counts as a failed sign-in; `409` as above, also when a second factor already exists.
  - Recovery codes: 10 codes of 10 characters from an alphabet without look-alikes, shown as `XXXXX-XXXXX`, stored only as SHA-256 and each usable once; case, spaces and dashes are ignored when typed. Enrolling again replaces them.
  - The secret is stored encrypted (AES-256-GCM) with the key `store.admin.second-factor-key` (base64 of 32 bytes; in production the Docker secret `SECOND_FACTOR_KEY`). Neither the secret nor a code ever reaches a log or an event.
  - Lost phone and lost recovery codes: start the API once with `ADMIN_RESET_SECOND_FACTOR=true` and, with more than one administrator, `ADMIN_RESET_SECOND_FACTOR_EMAIL` with the email of the one that lost them. At startup it deletes the second factor and the recovery codes of that administrator only, so its next sign-in enrolls again; then remove both variables (runbook, T-E6-08).
    - Without the email: with one active administrator it is that one, as always; with more than one it deletes nothing.
    - An email that is not of an active administrator deletes nothing, also when there is only one.
    - Whatever the case, the API starts. What was done, or why nothing was, goes to the log, without the email.
    - The other way, from the back office, is that another administrator disables the account and invites it again (UC-51).
  - Schema (V11): `app_user.totp_secret` (bytea, encrypted), `totp_enabled_at` and `totp_last_step`, all present or all absent; table `admin_recovery_code` (`user_id`, `code_hash`, `used_at`), unique on `(user_id, code_hash)`, with Row Level Security that lets only `SYSTEM` read and write it. The update guard of V5 also lets `SYSTEM` store a second factor only when there is none, move `totp_last_step` forward, or delete the second factor.
  - Ports: `TotpVerifier` (the step a code matches, if any), `TotpSecretGenerator`, `SecondFactorCipher` (encrypt and decrypt the secret), `RecoveryCodeGenerator`, `RecoveryCodes` (replace and consume, as `SYSTEM`) and `EnrollmentQrCode`; the sign-in store also finds and locks the user by id.
  - Rate limits: the `login-ip` policy (5 per minute per IP) also covers `POST /api/admin/auth/second-factor` and `POST /api/admin/auth/enrollment`.
  - Back office: after the password, the sign-in page asks for the 6-digit code (with a note that a recovery code also works). On enrollment it shows the QR, the secret as text for typing it by hand, and the code field; then the recovery codes, with "Download" (a `.txt` file) and a checkbox "I saved them" required before going on.
- Change of password (T-E1-25):
  - `PUT /api/admin/auth/password` `{currentPassword, newPassword, code}`, as the signed-in administrator: `204`. `code` is a TOTP code or an unused recovery code, spent as in the sign-in. Refusals: `422` `PASSWORD_TOO_SHORT` (under 12 characters) or `PASSWORD_TOO_LONG` (over 72 bytes); `423` with `lockedUntil` while the sign-in is locked; `403` `WRONG_PASSWORD`; `403` `INVALID_CODE` (wrong, used or not a code); `401` without an administrator's session.
  - Checked in that order, so a wrong password never spends a code. The new password is hashed outside any transaction (RNF-21).
  - A wrong password or code does not count toward the lock of the sign-in (as in UC-28), so a stolen session cannot lock the owner out; the policy `admin-password` (5 per 15 minutes per user) limits the guesses instead.
  - The code is spent as `SYSTEM`, as in the sign-in; then the password changes in its own transaction as the administrator itself, with the row locked and only if the password is still the one that was checked. A failure between both spends the code and changes nothing.
  - After the commit every other session of the administrator ends (Spring Session, by principal name); the one that asked stays open.
  - Recorded in the activity log as `ADMIN_PASSWORD_CHANGED` (UC-37), without fields.
  - Schema (V47): the policy `app_user_admin_update` lets `ADMIN` update its own row only, and the update guard lets it change only `password_hash` and `updated_at`. V51 adds what it may do to the row of another administrator (UC-51); its own row stays as here.
  - Back office: "Seguridad" (`/admin/seguridad`), in the "Tienda" group of the menu, with the new password typed twice.
  - Store: `/cuenta/ingresar` asks who is signed in to the back office only in a browser that had a back-office session (the hint of T-E8-27). To sign in there as a customer, first "Cerrar sesión" in the back office: both share the session.
  - A forgotten password is out of this use case: the change needs the current one.
- Back office layout (T-E1-21, RNF-26): every screen works from 360 px wide without horizontal scrolling. Forms are one column on small screens; every link, button and switch is at least 44 px tall; long names, SKUs and notes wrap instead of widening the page. Lists are cards on small screens and, from 860 px, rows with their values aligned in columns (products: name, category and variants, state; stock history: quantity, reason, date and user). Photos go two per row at 360 px. Checked with a 360 px browser run of every screen (no horizontal overflow, no target under 44 px); the real devices come in T-E6-17.

---

## UC-05 Manage categories

**Actor:** Administrator · **Module:** `catalog` · **Stage:** E1

**Preconditions:** the administrator is signed in.

**Main flow:** list, create, rename, reorder, deactivate, reactivate and delete categories.

**Alternative flows**
- Name whose slug is already used by another category: rejected with a clear message.
- Category with products: deletion is rejected; the administrator can deactivate it instead.

**Business rules**
- The slug is unique.
- The slug is generated from the name: lower case, accents removed, every run of other characters turned into one hyphen, no hyphen at either end (`"Pijamas de Niñas"` → `pijamas-de-ninas`). Renaming regenerates it, so the URL always matches the name.
- The name is stored trimmed, 1 to 80 characters, without control or invisible characters, and must produce a slug of 1 to 100 characters.
- A category deleted while another change to it is in flight stays deleted (the change answers `404`).
- A new category goes last in the order.
- A category with products cannot be deleted; it can only be deactivated. A category without products can be deleted.
- Deactivation can be undone (reactivate).

**Acceptance criteria**
- Given an existing category name, when another with the same slug is created, then it is rejected with a clear message.
- Given a category with products, when deletion is attempted, then only deactivation is allowed.

**Design notes**
- One use case per class (Single Responsibility): `ListAllCategories`, `CreateCategory`, `RenameCategory`, `ReorderCategories`, `DeactivateCategory`, `ActivateCategory`, `DeleteCategory`. Each command carries the `Actor`; any actor other than `ADMIN` gets `Forbidden`.
- `Category` aggregate with the `CategoryName` and `Slug` value objects; uniqueness is enforced by a database constraint and surfaced as a `SlugAlreadyUsed` result.
- Outbound ports: `LoadCategories` (read), `SaveCategory` (write; returns `SLUG_ALREADY_USED` on the unique constraint) and `RemoveCategory` (returns `HAS_PRODUCTS` on the product foreign key). The catalog holds no personal data, so no Row Level Security (RNF-27).
- Reorder takes the complete list of category ids in the new order; a list that does not name every category exactly once is rejected (`InvalidOrder`).
- Endpoints under `/api/admin/catalog/categories` (errors as `problem+json`, the slug in the `slug` property of a `409`):
  - `GET` → `200` every category, active or not, by position.
  - `POST {name}` → `201` with the category; `409` slug already used; `422` invalid name.
  - `PATCH /{id} {name}` → `200`; `404`; `409`; `422`.
  - `PUT /order {categoryIds}` → `200` the reordered list; `422` invalid order.
  - `POST /{id}/deactivate`, `POST /{id}/activate` → `200`; `404`.
  - `DELETE /{id}` → `204`; `404`; `409` has products (deactivate it instead).
- Back office (T-E1-12): `/admin/categorias` lists every category by position with its state. A form above the list creates one. Each row renames in place, moves up or down (sending the whole new order), deactivates or reactivates, and deletes after a confirmation; a `409` on delete says the category has products and offers to deactivate it instead. A `409` on a name shows the slug already used.
- Back office since T-E8-45 (2026-12-28, owner's request; the rules and the endpoints do not change): one card with a compact row per category, made for 30 or more.
  - Each row has a drag handle, a cover, the name (pressed, it becomes a field: Enter saves, Escape leaves it), the slug, the number of products, "Con guía" or "Sin guía" (opens the size guide), a switch for active, and "⋯" with "Renombrar", "Guía de talles", "Subir", "Bajar" and, apart, "Eliminar" with a confirmation. An inactive row is dimmed and reads "Oculta en la tienda".
  - The number of products counts hidden ones too. It and the cover come from the back office's product list (`GET /api/admin/catalog/products`), grouped by category; whether there is a guide, from `GET .../{id}/size-guide`, four at a time. If the products cannot be read, the count is left out.
  - A category with products has "Eliminar" off, with "Tiene N productos, desactivala". The `409` of the server still rules.
  - Dragging, "Subir" and "Bajar" all send the whole new order (`PUT /order`). An order or a switch shows at once and goes back, with a message, when the server refuses it.
  - A name the server refuses says why under its field. After "Crear" the focus stays in the field.

---

## UC-06 Manage products and variants

**Actor:** Administrator · **Module:** `catalog` (+ `inventory.api`) · **Stage:** E1

**Preconditions:** the administrator is signed in.

**Main flow**
1. The administrator creates a product with name, description, material, season, audience and category.
2. Defines the sizes and colors; the system generates the variant matrix.
3. Sets the price of each variant.
4. Uploads photos; the system converts them to WebP and generates thumbnails and a blurred placeholder.
5. Publishes the product.

**Alternative flows**
- Upload interrupted by a bad connection: the administrator can retry without duplicating the photo.
- A wrong photo: the administrator deletes it.

**Business rules**
- No two variants of a product share the same size and color.
- Sizes and colors are free text per product. They are shown in the order the administrator entered them when generating the matrix (`size_position`, `color_position` on the variant).
- The SKU is unique across the shop. The system generates it when it creates the variant: `PP-` and 8 random characters from an alphabet without look-alikes (for example `PP-7K3M9QX2`). It cannot be edited. A clash is retried with new codes.
- The slug follows the same rules as a category's (UC-05): generated from the name (at most 140 characters), unique, regenerated on rename; a name whose slug another product uses is rejected.
- Name: trimmed, 1 to 120 characters, without control or invisible characters. Description: trimmed, up to 5000 characters, line breaks allowed, may be empty. Material: trimmed, 1 to 80 characters. Size: 1 to 20 characters; color: 1 to 30. Season and audience come from their enums. The category must exist (active or not).
- A new product is hidden and has no variants.
- Generating the matrix is additive: it creates only the size × color combinations the product does not have yet and never deletes a variant. The sizes and colors of the request come first in the display order, in the order given, followed by the product's other sizes and colors in their previous order. Repeating a generation creates nothing.
- A generation takes 1 to 20 sizes and 1 to 20 colors without repeated values (exact text after trimming), and a product has at most 20 sizes and 20 colors in total (400 variants).
- A new variant is active and has no price. The price is set in cents, from 1 to 1,000,000,000 (ARS 10,000,000), and can be changed but not removed.
- A variant can be deactivated and reactivated. Deactivating the last active priced variant of a published product is rejected: hide the product first.
- A product without at least one active priced variant cannot be published. Its category may be inactive (the public listing leaves those out). Publishing a published product or hiding a hidden one changes nothing.
- Stock and photos are recommended, never required: publishing without them asks the administrator first, only in the page (T-E1-30, owner's decision of 2026-12-24).
- Products are not deleted: hiding takes them out of the shop.
- Photos: JPG, PNG or WebP up to 10 MB, at most 8 per product (proposed). The device shrinks each photo (max 1600 px per side) before upload.
- The type comes from the content (magic bytes), never from the `Content-Type` or the file name. Before decoding, each side must be at most 10,000 px and the photo at most 50 megapixels.
- Each photo is stored as WebP (quality 80) at 400, 600, 800 and 1200 px wide, never enlarged and at most 1600 px tall (T-E1-26: a very tall photo is then narrower than its nominal width), plus a 10 px wide WebP placeholder kept as a `data:` URI. The EXIF orientation is applied, every metadata block is removed and colors are converted to sRGB. An animated image keeps only its first frame. The 600 px file (T-E6-27, RNF-11) is the one a phone picks for the product page's main photo (about 350 CSS px at 1.75x); without it the phone loaded the 800 px file. Photos uploaded before T-E6-27 have no 600 px file and are not converted again: the real catalog is loaded afterwards (T-E6-11), and a test photo is uploaded again.
- File names are generated by the server (a random storage key, `<key>-<width>.webp`), never taken from the upload.
- A photo may belong to one of the product's colors, so it is shown for every size of that color; a photo without a color belongs to the whole product. A color the product does not have is rejected. The color of a photo is chosen at upload; to change it, delete it and upload it again.
- A new photo goes last. Reordering takes the complete list of the product's photo ids in the new order (as for categories, UC-05). Deleting a photo closes the gap in the order.
- Size tables (T-E1-33, owner's request of 2026-12-24): a photo can be marked as "Es la tabla de talles", and a product can have several. They count toward the 8, always stay after the other photos (marking, unmarking, uploading and reordering keep it so) and never stand for the product: not in the grid, the search, the cart, the emails, the link preview or the structured data. A product with only size tables counts as without photos.
- An upload carries an `Idempotency-Key` (UUID), scoped to the product. The same key with the same file (SHA-256) returns the stored photo without storing it again; the same key with another file is rejected. A key whose photo was deleted can upload again.
- Initial stock is recorded through UC-07 (reason `INITIAL_LOAD`), so every stock change leaves a movement.

**Acceptance criteria**
- Given 3 sizes and 2 colors, when the matrix is generated, then 6 variants are created.
- Given a 4 MB JPG, when uploaded, then lighter WebP versions and a placeholder are stored.
- Given an uploaded photo, when its files are stored, then they are readable by every user (`0644`, in a `0755` directory), since Caddy serves them as another user without the capability to skip file permissions.
- Given a hidden product, when published, then it appears in the catalog.
- Given a product without an active priced variant, when its page opens, then publishing is locked and lists what is missing, each item leading to its section (T-E1-30).
- Given a product without stock or photos, when it is published, then the page asks for confirmation first (T-E1-30).
- Given products at different stages, when the list is filtered by what is missing, then it shows the ones without price, without stock, without photos, or hidden and complete (T-E1-30).
- Given an 8 MB photo chosen on a phone, when uploaded, then it is shrunk on the device first and processed by the server like any other.
- Given an upload cut by a lost connection, when the signal returns, then it can be retried without duplicating the photo.
- Given a file named `.jpg` whose content is not JPG, PNG or WebP, when uploaded, then it is rejected.
- Given a product with 8 photos, when another is uploaded, then it is rejected.
- Given a photo, when deleted, then it leaves the product and its files are removed.
- Given a photo, when it is marked as the size table, then it moves after the other photos; when unmarked, it goes back among them (T-E1-33).
- Given a product whose only photo is a size table, when it is listed, then it shows no photo and counts as without photos (T-E1-33).

**Design notes**
- Use cases: `CreateProduct`, `UpdateProduct`, `GenerateVariantMatrix`, `UpdateVariant`, `PublishProduct`, `HideProduct`, `ListAllProducts`, `GetProductForAdmin` (T-E1-04); `UploadProductImage`, `ReorderProductImages`, `DeleteProductImage` (T-E1-05). Each command carries the `Actor`; any actor other than `ADMIN` gets `Forbidden`.
- `Product` aggregate owns its `Variant` and `ProductImage` entities and enforces uniqueness of size + color, the size and color limits, the publish rule, the last-priced-variant rule, and the photo limit, colors and order. `VariantMatrix` is a domain service that builds the missing variants from sizes × colors and the new display order.
- Outbound ports: `LoadProducts` (read, with a variant that locks the product row for writes), `SaveProduct` (write; returns `SLUG_ALREADY_USED`, `SKU_ALREADY_USED` or `UNKNOWN_CATEGORY` on the database constraints, keeping the caller's transaction usable), `ProductSummaries` (read side of the back-office list), `SkuGenerator`, `OpenStockLevels`; `ImageProcessor` (WebP conversion, thumbnails, placeholder; at most 2 conversions at a time, T-E1-14) and `ImageStore` (volume served by Caddy under `/uploads`) in T-E1-05.
- Images (T-E1-05):
  - `ImageProcessor` is implemented with the libvips command line (`vipsheader`, `vips thumbnail`), installed in the API image and run as a separate process with a timeout and `VIPS_BLOCK_UNTRUSTED`. A crash or a decompression bomb stays outside the JVM and its 768 MB heap. Without libvips on the developer's machine, the adapter's contract test is skipped; CI always runs it.
  - The domain detects the format from the first bytes (`ImageFormat`), before anything reaches libvips.
  - At most 2 conversions run at a time (T-E1-14, RNF-21): a decorator of `ImageProcessor` around the libvips adapter holds a semaphore of 2 permits (`store.images.conversions`). Another upload waits up to 10 s for a permit, then answers `503` with `Retry-After` (RNF-21) without converting anything; the back office keeps its `Idempotency-Key`, so "Retry" never duplicates the photo. The permit is released however the conversion ends.
  - A conversion that runs out of memory (killed by the kernel, or libvips cannot allocate) says nothing about the photo: it answers `503` as a full queue does, never `422` (T-E8-48). On Linux each libvips process asks the kernel to be killed before the JVM. Every failed step logs its command, exit code and what libvips wrote (300 characters, no temporary path); one that takes over 30 s is logged and answers `500`.
  - The conversion runs outside the database transaction, so it never holds a pooled connection. The upload first checks the product, the key, the photo limit and the color (read only), then converts and writes the files, and then, in one transaction, locks the product, checks again and inserts the row. When the row is not inserted, the files are removed.
  - Deleting removes the row, and after the commit the files. A file that cannot be removed is logged (storage key only) and left behind.
  - `product_image` (V7): `variant_id` is replaced by `color` (text, optional), plus `upload_key` (UUID) and `content_sha256` (bytea), unique on `(product_id, upload_key)`.
- Write use cases lock the product row (`SELECT ... FOR UPDATE`), so two requests on the same product run one after the other.
- Stock levels: `OpenStockLevels` is implemented by an adapter that calls `inventory.api.StockLevels.open(variantIds)`, which creates a `StockLevel` with 0 for each new variant in the same transaction (idempotent: `INSERT ... ON CONFLICT DO NOTHING`). A synchronous call and not an event: `catalog` already depends on `inventory.api` (UC-03), so `inventory` listening to a `catalog.api` event would be a module cycle.
- Event (in `catalog.api`): `ProductChanged(productId)`, for the search index (UC-26). It is published from T-E1-18, together with its listener.
- Upload endpoint accepts an `Idempotency-Key` so retries do not duplicate photos.
- Endpoints under `/api/admin/catalog` (errors as `problem+json`):
  - `GET /products?page=` → `200` `{items, hasMore}`, 50 per page, every product published or not, newest first.
  - `POST /products {categoryId, name, description, material, season, audience}` → `201` with the product; `409` slug already used (`slug` property); `422` invalid fields (`fields` property) or unknown category.
  - `GET /products/{id}` → `200` the product with sizes, colors and variants; `404`.
  - `PUT /products/{id}` (same body) → `200`; `404`; `409`; `422`.
  - `POST /products/{id}/variants/generate {sizes, colors}` → `200` the product; `404`; `422` invalid sizes or colors, or too many.
  - `POST /products/{id}/publish` → `200`; `404`; `409` without an active priced variant. `POST /products/{id}/hide` → `200`; `404`.
  - `PATCH /variants/{id} {priceCents?, active?}` → `200` the product; `404`; `409` last active priced variant of a published product; `422` invalid price.
  - `GET /products/{id}` also returns `images`, by position: `id`, `color` (or null), `placeholder` and `files` (`width`, `url` under `/uploads/`).
  - `POST /products/{id}/images` (multipart: part `file`, optional field `color`; header `Idempotency-Key`) → `201` with the photo; `200` with the stored photo when the key was already used with the same file; `400` missing or invalid key or file; `404`; `409` already 8 photos; `413` over 10 MB; `422` with `problem`: `UNSUPPORTED_FORMAT`, `TOO_LARGE` (dimensions), `UNREADABLE`, `UNKNOWN_COLOR` or `KEY_REUSED` (same key, another file); `503` with `Retry-After` when 2 conversions have kept running for 10 s.
  - `PUT /products/{id}/images/order {imageIds}` → `200` the product; `404`; `422` invalid order.
  - `DELETE /products/{id}/images/{imageId}` → `204`; `404` unknown product or photo.
  - `PUT /products/{id}/images/{imageId}/size-table {sizeTable}` → `200` with the product; `404` unknown product or photo. The upload also takes the optional field `sizeTable`, and every photo of an answer carries it (T-E1-33).
- Back office (T-E1-12):
  - **Two columns and one save** (T-E8-38, T-E8-39, decided on 2026-12-24). From 1024 px the form is on the left and, on the right and always on screen, the preview (UC-50) and "Publicar" with the state, what is missing and the main buttons. On a phone there is one column and a bar at the bottom with "Vista previa" and the main button of the moment. "Guardar cambios" saves the details and every price typed, each with its own request as before; a price that fails stays typed and says why. "Publicar" waits while something is unsaved, so what is published is what is on screen. Leaving with unsaved changes asks first; leaving while a change is being saved waits for its answer, and asks only if something is still unsaved. "Guardar precio" shows only on a row whose price changed. Deleting a photo is a quiet text button apart from the arrows, and still asks. The chibi (decorative, never in lists or bulk screens) goes with what is missing, with "¡Está listo para publicar!", with a product just published, and with the empty photos and variants.
  - `/admin/productos` lists the products newest first with category, state (published or hidden) and number of variants, with "See more" for the next 50. `/admin/productos/nuevo` creates one and opens it.
  - `/admin/productos/{id}` has, since T-E1-30, a bar of steps and five sections in the order a product is loaded: details, sizes and colors, prices and stock, photos, publish (before, four sections with the state second). Details: the same form as creation; the fields of a `422` are marked. State: publish or hide; a `409` on publish says a priced active variant is needed. Variants: sizes and colors are typed separated by commas to generate the matrix; the variants show by color and size in display order, each with its SKU, a price in pesos (up to 2 decimals, saved per variant), an active switch and a link to its stock. Photos: by position, each with its color (or "whole product"), move up or down, and delete after a confirmation.
  - Steps (T-E1-30): the bar stays on screen with each step complete or missing and the first gap ("Falta: stock (+1 más)"); a step scrolls to its section, points it out and focuses the first pending field (no smooth scroll with reduced motion). The gaps are, in order: no variants, no active priced variant, no available units, no photos. Only the first two lock the last section, which is veiled (blurred where `backdrop-filter` exists, nearly opaque where not), with its button `aria-disabled` and out of the tab order. Whether there is stock comes from the product's own row of the list, searched by one of its SKUs.
  - Read data (T-E1-30): each item of `GET /products` adds `priced`, `inStock` (available units of its active variants) and `photoCount`, and the optional parameter `readiness` filters: `NO_PRICE`, `NO_STOCK`, `NO_PHOTOS` (they can overlap) or `READY` (hidden, with none of the three). All in the same single query. The list shows a badge with the first gap and how many more, or "Listo para publicar".
  - Upload in this task: one file at a time with an optional color. Its `Idempotency-Key` is created when the file is chosen and sent again by "Retry" until it uploads or another file is chosen, so a retry never duplicates the photo. Selecting several files, shrinking on the device, progress and drag to reorder come in T-E1-22.
  - Upload from the phone (T-E1-22, RNF-26): the file field takes several photos at once (`multiple`, JPG, PNG or WebP, so the phone offers camera or gallery and iPhone turns HEIC into JPEG). The color chosen before picking applies to all of them. Each photo becomes a row of an upload list with its name, a progress bar and its state (shrinking, waiting, uploading, uploaded, failed); they upload one after the other.
  - Shrinking on the device: a photo larger than 1600 px on its longest side is drawn on a canvas at most 1600 px wide or tall, with its EXIF orientation applied, and saved as JPEG at quality 0.85 (PNG stays PNG). A smaller one, or one the browser cannot decode, is sent as it is and the server decides. The result is kept with its `Idempotency-Key`, so "Retry" sends the very same bytes and never duplicates the photo nor gets `KEY_REUSED`.
  - A lost connection or a `503` (busy converting) leaves the row failed with "Retry"; a rejection (`409` full, `413`, `422`) shows its reason and can only be removed from the list. Progress comes from `XMLHttpRequest` upload events, which `fetch` does not offer.
  - Dropping files (T-E1-26): with a mouse, photos can also be dropped on the upload area, with the same effect as picking them. Photos beyond the 8 of the product (counting the stored ones and the ones on their way) are refused on the device, without sending them. With more than one failed photo, "Reintentar las que fallaron" sends all of them again.
  - Reordering: drag and drop on screens with a mouse, and the up and down buttons everywhere. Dropping sends the whole new order, as the buttons do.

---

## UC-48 Import the photos of many products (2026-12-23, owner's request)

**Actor:** Administrator · **Module:** `catalog` · **Stage:** E1 (T-E1-26)

**Preconditions:** the administrator is signed in, with the second factor when it is on (UC-04).

**Main flow**
1. The administrator opens "Importar fotos" from the product list and picks a `.zip` with one folder per product. The folder's name is the product's slug or its exact name.
2. The system shows a preview, and nothing has been uploaded yet: which photos go to which product and in which order, the folders without a product, the products that stay without photos, and the refused files with their reason.
3. The administrator confirms. The photos go up one after the other, each through UC-06, with the overall progress.
4. At the end the system says how many were uploaded and lists the ones that were not, with their reason.

**Alternative flows**
- A photo fails (lost connection, busy server): the others go on, and "Reintentar" sends the failed ones again.
- A photo is refused by the server (unreadable, too large): the others go on.
- Three photos in a row cannot be sent: the import pauses instead of failing every photo, and "Reintentar" goes on.
- The administrator stops the import: the photo in flight ends and the rest can go on later.
- The same zip is imported again: the photos already stored are recognized and not repeated.

**Business rules**
- The zip is opened by the browser and never reaches the server: the server receives only photos, one per request, with every rule of UC-06 (content by magic bytes, 10 MB, 8 per product, WebP, `0644` files, one activity entry per photo).
- A folder names a product when, trimmed, it is exactly its slug or its name (accents written either way are the same). Hidden products count too. Two folders of the same product: the first one is used and the other one is reported.
- The folder of a photo is the one that directly holds it, so a zip of a folder of folders also works. A photo outside any folder is refused.
- Photos go in the order of their file names, numbers by value (`2.jpg` before `10.jpg`), after the ones the product has. Photos beyond the product's 8 are reported and not uploaded.
- Imported photos belong to the whole product; the color is chosen only in the product's page.
- A file whose name contains "tabla" (any case: `tabla.jpg`, `Tabla talles 2.png`) is uploaded as a size table (UC-06, T-E1-33), after the photos; the preview counts and names them. Only the file name counts, never the folder. A photo already uploaded is recognized by its content, so renaming it does not mark it: that is done in the product's page.
- Limits: a zip of 2 GB, 3000 entries, 1000 photos, 2 GB unpacked in total and 30 MB unpacked per photo. Beyond the zip's own limits nothing is read; a photo over its limit is refused alone.
- The sizes the zip states are not trusted: unpacking a photo stops as soon as it exceeds its stated size, and its size and checksum (CRC-32) must match.
- Refused files: absolute paths or with `..` (path traversal), encrypted ones, compression other than stored or deflate, content that is not JPG, PNG or WebP whatever its extension, and the same photo twice in a folder. System files (`__MACOSX`, `.DS_Store`, `Thumbs.db`, `desktop.ini`, `._*`) are skipped without a word.

**Acceptance criteria**
- Given a zip with folders named by slug and by exact name, when it is picked, then the preview shows each photo under its product and nothing is uploaded until confirmed.
- Given a folder that names no product, a product without photos and a file that is not a photo, when previewed, then each is listed apart.
- Given a product with 6 photos and a folder with 3, when previewed, then 2 are to be uploaded and 1 is reported as beyond the 8.
- Given a photo the server refuses, when importing, then the others are uploaded and it is listed with its reason.
- Given a zip already imported, when previewed again, then its photos are reported as already uploaded.
- Given a file named with "tabla", when imported, then the preview says it is a size table and it is stored marked (T-E1-33).
- Given an entry with `..` in its path, or one that unpacks to more than it states, when read, then it is refused and never uploaded.
- Given a visitor, a customer or an administrator who has not completed the second factor, when the preview is asked for, then it is refused.
- Given the screen at 360 px, when used, then nothing scrolls sideways.

**Design notes**
- Why the browser: the production server has 2 GB of RAM and the reverse proxy answers within 30 s. Unpacking there would need the disk twice, a job queue and a zip parser exposed to the network. The browser already shrinks the photos (UC-06).
- `PreviewPhotoImport` (inbound) with the domain service `PhotoImportPlan`; outbound read port `ImportableProducts` (id, name, slug and upload keys of every product).
- `POST /api/admin/catalog/photo-imports/preview {folders: [{name, photoKeys}]}` → `200` `{folders: [{name, outcome, product, toUpload, alreadyUploaded, beyondLimit}], productsWithoutPhotos}`; `outcome` is `MATCHED`, `UNKNOWN_PRODUCT` or `REPEATED_PRODUCT`. A `POST` because of the length of the list: it stores nothing. `400` over 1000 folders or 1000 photos in one.
- The `Idempotency-Key` of an imported photo is made from its CRC-32 and size, so importing the same file again finds the stored one. A `KEY_REUSED` answer (the same original shrunk by another browser) also means it is already there.
- The zip reader (`photoZip.ts`) reads the central directory and then one photo at a time through `Blob.slice` and `DecompressionStream`, so the whole zip is never in memory. Zip64 is not needed under 2 GB and is refused.
- A `503` is retried up to 3 times, 3 s apart, before the photo counts as failed. A `500`, `502` or `504` too, after 2, 4 and 8 s (T-E8-48); the 3 retries are shared by all of them, always with the same `Idempotency-Key`. No other answer is retried by itself, nor is a lost connection. A photo that still fails can be sent again by hand.

---

## UC-49 Import products from a CSV (2026-12-24, owner's request)

**Actor:** Administrator · **Module:** `catalog` · **Stage:** E1 (T-E1-27, T-E1-29)

**Preconditions:** the administrator is signed in, with the second factor when it is on (UC-04).

**Main flow**
1. The administrator opens "Importar productos" from the product list and picks a `.csv`.
2. The system shows a preview, and nothing has been created yet: the new products, the new categories, the products that already exist, the rows with problems with their reasons, the products whose category or price must be reviewed, that have a different price by size, or that have no description.
3. The administrator gives the material, season and audience of the products whose row does not bring them (each is asked only when some row lacks it) and confirms. The missing categories are created (UC-05) and then the products, one after the other, with the overall progress.
4. At the end the system says how many were created and offers two files: a report of every row (created, skipped or with problems) and the folder names the photo import expects (UC-48), slug and exact name.

**Alternative flows**
- A row has a problem, or the server refuses it: the others go on and it is listed with its reason.
- A product cannot be sent (lost connection, busy server): the others go on, and "Reintentar" sends the failed ones again. Three in a row pause the import.
- The administrator stops the import: the product in flight ends and the rest can go on later.
- The same file is imported again: every product of it is reported as existing and nothing is created or changed.
- A product with the same name was created meanwhile: it is reported as existing and left as it is.

**Business rules**
- The file is UTF-8 (with or without BOM), separated by commas, quoted as RFC 4180 says, with a header row. Columns: `nombre`, `descripcion`, `precio`, `categoria`, and optional `talles`, `colores`, `stock`, `precios_por_talle`, `material`, `temporada` and `publico`, in any order. Up to 1000 products and 5 MB. A row with another number of columns than the header is refused alone.
- A product exists when its name gives the slug of a stored one, published or not: case, accents and punctuation do not count. It is never changed. Two rows whose names give the same slug: the first one counts and the other one is a problem.
- Every product is created hidden, without photos and with stock 0. A `stock` value other than 0 is reported and not used: stock is loaded with its movement (UC-07).
- Texts are stored as they come, only trimmed at both ends. Nothing is shortened: a name or description over its limit (UC-06) is a problem of the row.
- The price has a decimal point and at most two decimals, within the limits of UC-06, and is given to every variant of a size that `precios_por_talle` does not name. A price that is not a multiple of ARS 100 is imported and marked to review; the preview opens that list, with each price, so it is read before confirming (T-E8-42).
- `precios_por_talle` is `size=price` between commas, such as `S=28000, M=27500, L=`: the price of every variant of that size (each variant has its own price, UC-06). Nothing after the equals sign leaves the size without a price, so it is not sold until the administrator gives it one. A size that is not of the row, or named twice, or a price that is not valid is a problem of the row. The products whose sizes do not all have the same price are listed with them, in the preview and the report.
- `material`, `temporada` and `publico` of a row win over the ones given for the file. `temporada` and `publico` are the names the store shows ("Verano", "Media estación", "Invierno"; "Adultos" or "Niños"), whatever their case and accents; for the files written before T-E7-156, "Mujer", "Hombre", "Unisex" and "Unisex adulto" mean adults and "Infantil" means kids; any other text is a problem of the row.
- `talles` and `colores` are separated by commas and generate the variants as in UC-06. An empty one becomes the single value "Único", so a product without sizes or colors has one variant, which keeps its price. Any spelling of it is stored as "Único", here and in UC-06 (T-E1-31; V49 changed the variants already stored, except where a product would end with the same variant twice; the orders already placed keep their text). The color cannot be left out: every variant has one (UC-06), so the product page hides it instead (UC-03).
- A category is the stored one whose name gives the same slug, active or not; otherwise it is created with the exact name. A name that ends in a note such as "(revisar adulto/infantil)" means the category without the note, and its products are listed to classify by hand.
- A product, its variants and their price are created together or not at all, so importing again never meets a half-created product. Each one leaves one activity entry.

**Acceptance criteria**
- Given a file with new products and categories, when it is picked, then the preview lists both and nothing is created until confirmed.
- Given a row without sizes or colors, when imported, then the product is hidden and has one variant "Único" / "Único" with its price and stock 0.
- Given a row with the size "Unico", when imported, then it is stored as "Único" (T-E1-31).
- Given a row with sizes and colors, when imported, then it has every combination, each with the price.
- Given a stored "Medias 3/4 EL ETERNAUTA" and a row "medias 3/4 el eternauta", when imported, then it is reported as existing and the stored product does not change.
- Given rows without a price, with an invalid price, without a name, with a repeated name or with a description over 5000 characters, when previewed, then each is listed with its reason and the others are imported.
- Given a category "Pijamas (revisar adulto/infantil)" and a stored "Pijamas", when imported, then the products go to "Pijamas" and are listed to classify.
- Given a row with sizes S, M and L, price 28000 and `S=27500, L=`, when imported, then S costs 27500, M 28000 and L has no price; the preview and the report list the three.
- Given `precios_por_talle` with a size the row does not have, when previewed, then the row is listed with that reason.
- Given a row with `temporada` "Verano" and no `publico`, when imported with "Adultos" and "Invierno" for the file, then the product is of summer and for adults; given a file whose rows bring the three, then none is asked.
- Given a price of 27850.50, when imported, then it is stored exactly and marked to review.
- Given a file already imported, when imported again, then nothing is created.
- Given a visitor, a customer or an administrator who has not completed the second factor, when the preview or the creation is asked for, then it is refused.
- Given the screen at 360 px, when used, then nothing scrolls sideways.

**Design notes**
- As in UC-48, the browser reads the file and sends the rows; the server decides what each row means, with the same rules in the preview and in the creation (domain service `ProductImportPlan`, `ProductImportRow`).
- `PreviewProductImport` and `ImportProduct` (inbound). `POST /api/admin/catalog/product-imports/preview {rows}` stores nothing (400 over 1000 rows). The browser turns the names of season and audience into the codes of the API (the texts are its i18n bundle's); the server refuses a code it does not know. `POST /api/admin/catalog/product-imports {row, categoryId, material?, season?, audience?}` creates one product → `201`; `409` with the slug when it exists; `422` with the problems or fields, or an unknown category.
- Why not the three calls of UC-06 (create, generate, price each variant): a connection lost between them would leave a product without a price, and importing again would skip it as existing.
- Importing a product needs no `Idempotency-Key`: the unique slug makes a repeated one a `409`, which the screen reports as existing.

---

## UC-07 Manage stock

**Actor:** Administrator · **Module:** `inventory` (+ `accounts.api`) · **Stage:** E1

**Preconditions:** the administrator is signed in; the variant exists (a `StockLevel` was created when it was).

**Main flow**
1. The administrator picks a variant and records an adjustment (add or subtract) with a reason.
2. The system updates the stock and appends a movement to the history.

**Alternative flows**
- Adjustment that would make stock negative: rejected with the current stock.
- Adjustment retried after a lost response: the stock changes only once.

**Business rules**
- Stock never goes negative, and is at most 1,000,000 units.
- Every stock change creates a movement (append-only).
- A movement has a fixed type (`INITIAL_LOAD`, `ADJUSTMENT`, and from E3 `RESERVATION`, `DEDUCTION`, `RELEASE`), a signed quantity and an optional free-text note from the administrator. The history shows the note as the reason. The note is free text and may contain personal data, so it never reaches logs or events.
- The administrator does not choose the type: the first movement of a variant is `INITIAL_LOAD`, every later one `ADJUSTMENT`. Stock starts at 0, so the first movement always adds.
- Quantity: a whole number from −10,000 to 10,000, not 0. Note: trimmed, at most 200 characters, one line, without control or invisible characters; empty means no note.
- Any variant can be adjusted, active or not, of a published product or not: the inventory does not know those states.
- An adjustment carries an `Idempotency-Key` (UUID), scoped to the variant. The same key with the same quantity and note changes nothing and returns the current stock; the same key with another quantity or note is rejected.
- The history of a variant is shown newest first, 50 movements per page, together with its current stock. Each movement shows date, user (name), quantity and reason. The name comes from `accounts`; a user the administrator cannot see (Row Level Security shows it only its own user) has no name.
- On mobile, the screen offers − and + buttons as well as a numeric field.

**Acceptance criteria**
- Given stock 3, when subtracting 5, then it is rejected.
- Given a valid adjustment, when saved, then the history shows date, user, amount and reason.
- Given an adjustment whose response was lost, when retried with the same key, then the stock changes only once.
- Given a variant without movements, when stock is added, then the movement is the initial load.

**Design notes**
- Use cases: `AdjustStock` and `ListStockMovements`. Each command carries the `Actor`; any actor other than `ADMIN` gets `Forbidden`.
  - `AdjustStock`: sealed result `Adjusted(newOnHand)`, `AlreadyAdjusted(onHand)` (a retry), `WouldGoNegative(currentOnHand)`, `WouldGoBelowReserved(currentOnHand, reserved)` (from E3), `WouldExceedMaximum(currentOnHand)`, `InvalidQuantity`, `InvalidNote`, `KeyReused`, `UnknownVariant`, `Forbidden`.
  - `ListStockMovements`: `Listed(onHand, movements, hasMore)`, `UnknownVariant`, `Forbidden`.
- `StockLevel` aggregate: `adjust(...)` enforces the non-negative invariant and the maximum, and picks the movement type. `StockMovement` is an immutable record. `MovementNote` never prints its text.
- Outbound ports: `LoadStockLevels` (locks the level of a variant with `SELECT ... FOR UPDATE`, and finds the movement of an adjustment key), `SaveStockLevels` (write), `StockHistory` (read side: current stock and a page of movements), `UserNameLookup` (names of users, backed by `accounts.api.UserNames`). The existing `AddStockLevels` stays as it is.
- `inventory` depends on `accounts.api` (no cycle: `accounts` depends on nothing). `accounts.api.UserNames` returns the names of the users that the caller's security context shows, joining the caller's transaction.
- Public API for other modules (`inventory.api`): `StockAvailability` (read, T-E1-08) and, from E3, `StockReservations` (reserve, commit, release). Keep the two interfaces separate (Interface Segregation).
- Concurrency: an adjustment locks the stock level row, then checks the key, then writes: a conditional `UPDATE` (`WHERE on_hand + :delta >= 0`) and the insert of the movement, in the same transaction. Two requests with the same key run one after the other, and the second finds the movement of the first.
- `stock_movement` (V8): `adjustment_key` (UUID), present exactly on `INITIAL_LOAD` and `ADJUSTMENT`, unique on `(variant_id, adjustment_key)` as the last line of defense (RNF-20.4). `stock_level.on_hand` at most 1,000,000.
- Endpoints (errors as `problem+json`):
  - `POST /api/admin/stock-adjustments {variantId, quantity, note?}` (header `Idempotency-Key`) → `201` `{variantId, onHand}`; `200` the same with the current stock when the key was already used with the same adjustment; `400` missing or invalid key or body; `404` unknown variant; `409` with `problem` `WOULD_GO_NEGATIVE` or `WOULD_EXCEED_MAXIMUM` and the current stock in `onHand`, or, from E3, `WOULD_GO_BELOW_RESERVED` with `onHand` and the units reserved by orders awaiting payment in `reserved` (UC-16, T-E3-04); `422` with `problem` `INVALID_QUANTITY`, `INVALID_NOTE` or `KEY_REUSED`.
  - `GET /api/admin/variants/{id}/stock-movements?page=` → `200` `{variantId, onHand, items, hasMore}`, each item with `id`, `type`, `quantity`, `note` (or null), `userId` and `userName` (or null) and `createdAt`; `404` unknown variant.
- Back office (T-E1-12): each variant of the product page links to `/admin/productos/{id}/variantes/{variantId}/stock`. The page shows the product, size, color and SKU, the current stock, the adjustment form (a quantity with − and + buttons around the numeric field, and an optional note) and the history, 50 at a time with "See more". The `Idempotency-Key` belongs to one quantity and note: a retry after a lost answer sends it again, and changing the quantity or the note creates a new one. A `409` shows the current stock. The reason column shows the note, or the movement type when there is none; a user without a name shows a dash.

---

## UC-26 Search products by text

**Actor:** Visitor · **Module:** `catalog` · **Stage:** E1

**Preconditions:** none.

**Main flow**
1. The visitor types in the search bar (on mobile, an icon opens a full-screen search).
2. From 2 characters on, the system suggests up to 5 products with photo and name.
3. On confirmation, it shows a grid of results sorted by relevance, with the same filters as UC-02.

**Alternative flows**
- No results: a message and links to the categories.

**Business rules**
- The search ignores accents and case and understands singular and plural in Spanish.
- It searches name, category, material, description and variant colors; the name weighs most.
- Only active products appear.
- Queries shorter than 2 characters are not executed; text is capped at 100 characters.

**Acceptance criteria**
- Given the product "Pijama de algodón", when searching "algodon" without the accent, then it appears.
- Given the same product, when searching "pijamas", then it appears.
- Given products matching by name and others only by description, when searching, then the name matches come first.
- Given a search with no results, when shown, then there is a message and links to the categories.
- Given a search combined with size M, when applied, then only products with an M variant in stock appear.
- Given an inactive product, when searching its name, then it does not appear.
- Given text with quotes, symbols or injection attempts, when searching, then it is treated as plain text and causes no error.
- Given a product's name as the shop writes it ("Full Print - Kitty Gris"), or the same words with quotes, dashes or slashes, when searching or typing, then the product appears (T-E1-37).
- Given "kitty" among the visitor's searches, when the panel opens, then "Kitty" is not among the popular ones; once deleted, it is (T-E1-38).
- Given a typed text, when the field's "×" is pressed, then the field empties and keeps the focus (T-E1-38).
- Given the panel, when it opens, then the newest products are asked for, and only then (T-E1-38).
- Given more than 60 searches per minute from one IP, when another arrives, then it receives `429` with `Retry-After`.

**Design notes**
- Inbound ports: `SearchProducts`, `SuggestProducts`. Outbound read port: `ProductSearchQuery` (PostgreSQL full text, `spanish` configuration, `unaccent`).
- Index maintenance: an application-level listener `RefreshSearchVector` reacts to `ProductChanged` and recomputes the `search_vector` column (weights: name A, category and material B, description and variant colors C) with a GIN index. `unaccent` is not immutable, so a generated column is not possible.
- Schema (T-E1-17): the trusted extension `unaccent` (created by the schema owner, no superuser), `product.search_vector TSVECTOR NOT NULL DEFAULT ''` (a product not indexed yet matches nothing) and the GIN index `product_search_vector_idx`. The weighting lives once in the SQL function `product_search_vector(product_id)`: the migration fills existing products with it and the listener of T-E1-18 runs `update product set search_vector = product_search_vector(id)`. Only active variants contribute colors, so an inactive variant's color does not match.
- Query: `plainto_tsquery('spanish', unaccent(…))` of the text as typed or of its words without signs, whichever matches (T-E1-37), ranked with `ts_rank`; suggestions use prefix matching on the last word.
- Out of v1: typo tolerance (`pg_trgm`).
- Endpoints: `GET /api/catalog/products?q=` and `GET /api/catalog/suggestions?q=`.
- Search details (T-E1-18):
  - `SearchText` (value object in `catalog.domain`): the text trimmed, with control and invisible characters turned into spaces, cut to its first 100 characters. Under 2 characters it is not a search.
  - `SearchProducts` takes the text plus the filters and page of `ListProducts` (UC-02); sealed result `Listed(items, hasMore)`, `UnknownCategory`, `InvalidFilter` or `TextTooShort`. A product appears when it is listed (UC-01) and matches every word of the text, in any order. Nothing the visitor types is syntax (T-E1-37, asked on 2026-12-26: a dash used to exclude the word after it). Without a sort, results go by relevance, ties newest first; an explicit sort (`NEWEST`, `PRICE_ASC`, `PRICE_DESC`) replaces relevance.
  - `SuggestProducts`: up to 6 listed products (`slug`, `name`, first photo or none and, since T-E1-35, the lowest price, whether it varies and whether it is sold out, by the rules of UC-01) by relevance, then newest. Every word but the last must match, the last one as a prefix. The words are the runs of letters and digits of the text, and two numbers with a slash ("3/4") are one, as PostgreSQL reads them in the names (T-E1-37), so nothing the visitor types reaches `to_tsquery` as syntax. A text under 2 characters, or without words, suggests nothing and runs no query.
  - The listing and the search share one constant SQL text block, where a null `:q` switches the text off (RNF-28).
  - `GET /api/catalog/products?q=` takes the filters, `sort` and `page` of UC-02 and answers like the listing; no `sort` means relevance; `400` for a text under 2 characters. `GET /api/catalog/suggestions?q=` → `200` `{items}`, each with `slug`, `name`, `image` (as in the listing, or null), `fromPriceCents`, `priceVaries` and `soldOut`; a text under 2 characters gets an empty list.
  - A `q` longer than 4 × 100 characters answers `400` before reaching the use case (it only bounds the request, as for slugs).
  - Index maintenance: `CreateProduct`, `UpdateProduct`, `GenerateVariantMatrix` and `UpdateVariant` publish `ProductChanged(productId)`, and `RenameCategory` publishes `CategoryRenamed(categoryId)` because the category name is searchable; both events are in `catalog.api` and go out through the port `CatalogEvents`. On either event, `RefreshSearchVector` recomputes the vector of the product, or of every product of the category, through the port `SearchVectors`. The listener runs synchronously in the publishing transaction, so the index commits or rolls back with the change (the event publication registry is not involved).
- Storefront (T-E1-19):
  - Every public page has the store header: the store name (linking to `/`) and the search. From 960 px it looks like a field; below, it is a search icon. Both open the same modal `dialog` with the field focused and a close button: the whole screen on a phone, no taller than what its keyboard leaves in view, and a panel under the header on a wider one (T-E1-35, asked on 2026-12-25; before, the field from 960 px was a real one).
  - Suggestions: from 2 characters, 250 ms after the last keystroke, up to 6 with photo, name, price and "Sin stock", in a listbox under the field (ARIA combobox: arrows move, Enter opens the highlighted one, Escape closes the dialog), and "Ver todos los resultados". A suggestion opens `/producto/{slug}`. A new text cancels the request of the one before. While the first ones load there are grey rows; a failed request says so with "Reintentar", and Enter keeps working; nothing found says so and offers the popular searches and the sections. Their number is announced politely (T-E1-35).
  - Before typing (T-E1-35): "Búsquedas populares" (a list in `popularSearches.ts`), the last 5 texts searched, kept only in the browser's `localStorage` and deleted one by one or all, and the audiences and season of the header. All this is downloaded when the visitor reaches for the search, not with the page.
  - The panel on a phone (T-E1-38, asked on 2026-12-27): the visitor's searches, then the popular ones not among them, then the audiences and season two to a row (an odd last one takes the whole row), then "Lo más nuevo": up to 6 products with stock of the listing's newest page (UC-01), asked for once the panel opens, with its room kept so nothing moves. There is no "most viewed" row: no endpoint gives it. The field has its own "×" while it has text. With a small phone's keyboard open, only the last 3 searches show, so the popular ones stay in view.
  - Enter without a highlighted suggestion opens `/buscar?q={text}` with no filters and the default sort; with fewer than 2 characters it does nothing. The full-screen search closes on either navigation.
  - `/buscar` shows "Results for \"{text}\"", the filters panel with the options of the whole shop, the sort (Relevance, the default and left out of the URL, then Newest as `orden=novedades`, Lowest and Highest price) and the grid with "Show more" as in UC-01. The text lives in the URL key `q`, cut to 100 characters, next to the filter keys of UC-02. The header field shows the text of the page.
  - No results without filters: a message with the text and links to the categories the shop shows (UC-01), plus one to the whole catalog; with filters, the no-matches message and "Clear filters" of UC-02. `/buscar` without a text, or with fewer than 2 characters, asks for at least 2 characters and runs no search.
  - Public endpoint for those links: `GET /api/catalog/categories` → `200` `{items}`, the active categories with a listed product (UC-01, port `ListedCategories`) by position, each with `slug` and `name` (inbound port `ListShopCategories`, no actor; rate-limit policy catalog).
  - A `q` in the URL of `/` or of a category page is ignored: only `/buscar` searches.
- Rate limits (T-E1-15, RNF-22): a search is a `GET` of either endpoint that carries `q`. The `search` policy allows 60 per minute per IP and the request also counts for the `catalog` policy (600 per minute per IP since T-E6-33, every `GET /api/catalog/**`), so browsing without text is limited only by the latter. Buckets refill continuously (Bucket4j greedy refill): a burst of 60, then one search per second.

---

## Analytics and consent (RNF-25)

**Module:** frontend only (ARCHITECTURE.md section 8): the backend never receives or forwards analytics data. **Tasks:** T-E1-23 (consent and loader), T-E1-24 (catalog events).

**Consent and loader (T-E1-23)**
- The tools are Google Analytics 4 and Meta Pixel. Their ids come from the build variables `VITE_GA4_MEASUREMENT_ID` and `VITE_META_PIXEL_ID` (Docker build arguments taken from `.env`), never from the code. A tool without an id is never loaded; without either, no banner is shown.
- Every public page (not the back office) shows a banner at the bottom until the visitor chooses: a short text, "Aceptar" and "Rechazar", with the same weight. Nothing of either tool loads before "Aceptar".
- The choice is kept in the browser (`localStorage`, key `pp-consent`, with the date it was made) for 12 months; after that, or with an unreadable value, the banner asks again.
- The footer of every public page has a "Cookies" link that opens the banner again, with the current choice stated, to change it.
- Focus (T-E6-25, WCAG 2.4.3, decided 2026-11-14): the banner is not a modal; the page stays usable while it shows. Opened again from the footer's "Cookies" link, focus moves to the banner (its region, so its text is read first). After "Aceptar" or "Rechazar", focus goes back to that "Cookies" link when the banner was opened from it, and otherwise to the page (its heading, as after a navigation), without scrolling.
- Accepting loads `gtag.js` and `fbevents.js` asynchronously, after the page. Rejecting loads nothing. Changing from accepted to rejected deletes the cookies of both tools (`_ga`, `_ga_*`, `_fbp`) and reloads the page, so the loaded scripts go away.
- Page views are sent by the app on every route change (GA4 `page_view` with its automatic one turned off, Pixel `PageView`), with the address without query string or fragment: queries can hold search texts and, from E3, tracking tokens. No event carries a national ID, email, name or address (R-05).
- Caddy's content security policy allows only the domains these tools need (`www.googletagmanager.com`, `*.google-analytics.com`, `*.analytics.google.com`, `connect.facebook.net`, `www.facebook.com`). Verification with Pixel Helper and GA4 DebugView is T-E6-16.

**Catalog events (T-E1-24)**
- Sent only once the tools are loaded (after "Aceptar"); before that, or for a tool without an id, nothing is sent.
- `view_item_list` (GA4 only): each page of products shown, the first and every "Show more", with `item_list_id` and `item_list_name` (`all_products`, `category_{slug}` or `search_results`) and its `items`, each with `item_id`, `item_name`, `price` and `index` (its place in the whole list, from 0).
- `view_item` (GA4) and `ViewContent` (Pixel): once per product page opened, with `currency: "ARS"`, `value` (the "from" price) and the product as the single item (Pixel: `content_ids`, `content_type: "product"`, `value`, `currency`).
- `search` (GA4, `search_term`) and `Search` (Pixel, `search_string`): once per text searched, when its results page opens. A text with `@` or a run of 7 or more digits is not sent, because it may be an email or a national ID (R-05).
- Amounts go in pesos (`cents / 100`) with `currency: "ARS"`.
- Item id: RNF-25 asks for the SKU, but a listing or a product page has no chosen variant yet, so these events identify the product by its slug. The SKU is the item id from `add_to_cart` (E2) on, where a variant is chosen.
