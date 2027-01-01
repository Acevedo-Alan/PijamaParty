# E8 – The complete admin panel

**Status:** Draft (E8a scope approved on 2026-10-20) · **Use cases (E8a):** UC-33, UC-34, UC-36, UC-37 and UC-51, and changes to UC-06, UC-07 and UC-18 · **Spanish counterpart:** `docs/specs/E8-panel-admin` (spec, plan and tasks)

**Modules involved:** `backoffice` (dashboard and customer profile composition), two new modules, `activity` (UC-37) and `settings` (UC-36), plus read additions in `ordering`, `catalog`, `accounts`, `reviews` and `notifications`, and one activity entry per admin write in every module that has one.

## Goal

Run the whole shop from `/admin`. Signing in opens a summary of the business (UC-33) that links to every section, the owner can find any order, product, variant or customer in seconds, the store's contact data is edited without a deploy, and every change made from the back office is recorded.

E8 has three phases (see the Spanish spec). This file covers **E8a**. E8b (owner alerts, payments, size or color exchanges, reports) and E8c (refunds, "before" price, featured products, review replies) get their use cases when each phase starts.

**Out of scope for E8:** roles and permissions. Up to 3 administrators, all with the same permissions, each with its own second factor (UC-04, UC-51; D-E8-01, changed on 2026-12-30). UC-38 is not used. The rest of the out-of-scope list is in the Spanish spec.

## Decisions

| ID | Topic | Status | Decision |
|---|---|---|---|
| D-E8-01 | Back-office users and roles | Changed (2026-12-30) | Up to 3 administrators, invited by email, all with the same permissions (UC-51). No roles, no UC-38. From 2026-10-20 until then there was a single administrator. |
| D-E8-03 | Low-stock threshold | Decided (2026-10-20) | One for the whole shop, 3 units by default, editable in "Datos de la tienda" (UC-36). |
| D-E8-04 | Refunds | Decided (2026-10-20) | Full refunds through MercadoPago from the order (UC-42, E8c). UC-18 keeps sending refunds to the provider's panel until then. |
| D-E8-10 | Packing slip | Decided (2026-10-20) | A printable page from the order detail, without prices. |
| D-E8-11 | Activity retention | Decided (2026-10-20) | 2 years. |

## Shared rules (E8a)

- **Sales:** an order counts as a sale when its status is `PAID`, `PREPARING`, `SHIPPED` or `DELIVERED`. `AWAITING_PAYMENT`, `EXPIRED` and `CANCELLED` never count, so an order cancelled after payment leaves the figures. The amount is `total_cents` (products after the discount, plus shipping).
- **Dates** are Argentina dates (R-07): a day runs from 00:00 to 24:00 `America/Argentina/Buenos_Aires`, and an order belongs to the day of its `created_at`. The reservation lasts 30 minutes (UC-16), so the purchase and the payment are almost always on the same day. "Now" always comes from the injected `Clock`.
- **Personal data** (R-05, RNF-27): names, emails, phones, national IDs and addresses show only in the back office. They never reach logs, events, analytics or the activity log. Search text is personal data too: it is never logged.
- **Authorization:** every endpoint of this file is under `/api/admin`. It needs the `ADMIN` actor: a customer gets `403` and an anonymous caller `401`. The use cases check the actor and RLS enforces it again.
- **Lists** have 50 rows per page from page 0, with `hasMore`, as the existing admin lists. A page out of 0 to 10,000 is `400`.

---

## UC-33 Business summary (dashboard)

**Actor:** Administrator · **Module:** `backoffice` (reads `ordering`, `catalog`, `inventory`, `accounts`, `reviews`, `notifications`, `settings`) · **Stage:** E8a

**Preconditions:** the administrator is signed in (UC-04).

**Main flow**
1. The administrator signs in, or opens `/admin`.
2. The system shows the summary: "Para hacer hoy", sales of the chosen period, the sales chart, low stock, best sellers, recent orders, recent activity and the totals.
3. Each count and row links to its screen, already filtered.

**Alternative flows**
- No sales in a period: its figures show `$0` and `0 pedidos`. With nothing in the period before, words stand in place of the variation ("Sin datos del mes pasado"), never a dash (T-E8-43).
- The summary cannot be loaded: the page shows an error with "Reintentar". It is one read in one transaction (design notes), so the blocks load or fail together. "Actividad reciente" is its own read of UC-37: if only it fails, only its block says so.
- A custom period that is not valid (design notes): the summary is not asked for, and the dates say what is wrong; the API answers `400`.
- No variant at or under the threshold: the low-stock block reads "Sin productos con stock bajo".

**Business rules**
- **Para hacer hoy:**
  - `PAID` orders, waiting to be prepared;
  - `PREPARING` orders;
  - withdrawal requests `RECEIVED` (UC-29);
  - `PENDING` reviews (UC-25);
  - open orders with an email alert: orders in `PAID`, `PREPARING` or `SHIPPED` whose buyer email is `BOUNCED` or `FAILED` (UC-17, UC-18);
  - orders whose payment needs a look (T-E3-42): a chargeback, two approved payments or one for another amount (UC-18), notified in the last 30 days. Each is its own entry and leads to its order, first under Urgente. Refunds are not here: the administrator made them; the order's detail shows them. Nothing marks them as solved: they leave after the 30 days, or, for the last two, once the payment is refunded.
  - sold-out variants: active variants of published products with no available stock (UC-07), linking to the Stock screen filtered by sold out.
  Each count links to its list with that filter, and its row ends with a chevron so it reads as a link. A count of 0 is left out, and so is a level without any; with nothing waiting the card says so (T-E8-43; until then a 0 showed dimmed).
  - orders `AWAITING_PAYMENT` (T-E8-43), linking to the order list with that status. The summary does not count them: the page reads the first page of that list, so past 50 it shows "50+". Each expires 30 minutes after it was placed (UC-15).
  Shipped orders without a tracking number are not an entry: shipping an order requires one (UC-18).
  The counts show in three levels (D-E8-12), each with its own tone and title: Urgente (payments to review, email alerts, withdrawal requests), Operativo (`PAID`, `PREPARING`, reviews) and Inventario (sold-out variants, and the variants with low stock: the count of the low-stock block, "Con stock bajo (N o menos)", linking where that block's link goes).
- **Sales of one period**, chosen with a selector (D-E8-12): "Hoy", "7 días" (today and the 6 days before), "Este mes" (from the 1st to today; the default) or "Fechas", a custom period ("Desde" and "Hasta", store dates, both included). It shows the amount and the number of orders, and the variation of the amount in percent against the period before: yesterday; the 7 days before those; the same days of the previous month (the 1st up to today's day number, or that month's last day if it is shorter); and for a custom period, the same number of days just before "Desde". With nothing in the earlier period, it reads "Sin datos de ayer", "Sin datos de los 7 días anteriores", "Sin datos del mes pasado" or "Sin datos del período anterior". Variations are rounded to whole percents.
- **Custom period:** "Desde" on or before "Hasta", "Hasta" not after today, at most 366 days. Only the sales block follows it: the chart, best sellers and the rest keep their own periods.
- **Average ticket of the period:** the chosen period's amount divided by its number of orders, rounded down to the cent; "Sin pedidos" without orders.
- **Chart:** sales per day for the last 30 days (today included), or per month for the last 12 months (this month included). Days or months without sales show as 0, not as gaps. The view switches between days and months. Three guide lines carry round amounts, and today (or this month) stands on a tinted band. Hovering, tapping or reaching a bar with the arrow keys shows its day, amount and orders in a tooltip; Escape closes it (T-E8-43).
- **Low stock:** active variants of published products whose available stock (UC-07: on hand minus reserved) is at or under the threshold of UC-36, sold-out ones first, then by available stock and product name. At most 10, with the number of all of them and a link to the Stock screen filtered by low stock. Each row shows the product, size, color and available units.
- **Best sellers:** the 5 products with the most units sold in the last 30 days, among orders that count as sales, grouped by product (every size and color together). Each row shows the units and the amount. Ties are broken by amount, then by name. The block sits beside the chart (T-E8-43) and says "Últimos 30 días", also when the chart shows months.
- **Recent orders:** the 5 newest orders of any status, with number, date, buyer name, status and total.
- **Totals:** published products; registered customers, with how many registered this month.
- **Recent activity:** the 5 newest entries of the activity log (UC-37), each with its action, what it was about and its time, and a link to "Actividad".
- **Payment methods:** deferred until E3b adds MODO; until then every payment is MercadoPago, and the block would only say 100 %.
- The figures are read when the page opens and when the period changes. "Actualizar" reads them again. "Actualizar cada 5 minutos", a switch off by default and remembered in that browser, reads them every 5 minutes while the page is visible; a refresh keeps everything in place (D-E8-12).
- The time of the last read, "Actualizado a las HH:MM", is small text directly under "Actualizar"; the 5-minute switch sits in a small options menu (gear) attached to that button (2026-11-06), so the row holds one button.
- **Quick actions** (D-E8-12, moved on 2026-11-06; T-E8-32): only "Nuevo producto" (the new product form, the screen's one primary action), in the top row of the page beside the refresh controls. "Cupones" and "Ver pedidos" are gone: the side menu already has them one press away. "Actualizado a las HH:MM" sits on the same row, before "Actualizar", so the row keeps one height.

**Acceptance criteria**
- Given an administrator who signs in, when the back office opens, then it shows the summary, not the product list; `/admin` shows it too.
- Given one paid and one cancelled order today, when the summary opens, then today's sales count only the paid one.
- Given an order created at 23:30 Argentina time, when the summary opens the next day, then it is in yesterday's sales, not today's.
- Given an `AWAITING_PAYMENT` order and an `EXPIRED` one, when the summary opens, then neither counts as a sale.
- Given $100,000 yesterday and $150,000 today, when "Hoy" is chosen, then it shows +50%.
- Given $90,000 from October 1 to 3 and $60,000 from September 28 to 30, when the period is October 1 to 3, then it shows $90,000 and +50%.
- Given "Desde" after "Hasta", "Hasta" after today, or more than 366 days, when the API is asked, then it answers `400`; the page does not ask.
- Given a custom period, when the summary shows, then the chart and the best sellers keep their own periods.
- Given 3 orders of $30,000, $20,000 and $10,000 in the chosen period, when it shows, then the average ticket is $20,000.
- Given "Actualizar cada 5 minutos" on, when 5 minutes pass with the page visible, then the figures are read again; when the page opens again in that browser, the switch is still on.
- Given 7 activity entries, when the summary shows, then "Actividad reciente" lists the 5 newest.
- Given nothing sold yesterday, when the summary opens, then today's variation reads "Sin datos de ayer".
- Given a day without sales within the last 30, when the chart shows days, then that day is a 0 bar.
- Given a threshold of 3, and published variants with 2, 3 and 4 available units, when the summary opens, then the first two show in "Stock bajo" and the third does not, and "Inventario" reads 2 with low stock.
- Given a variant with 5 on hand and 3 reserved, and a threshold of 3, when the summary opens, then it shows with 2 available.
- Given a variant of a hidden product with 0 units, when the summary opens, then it is not in "Stock bajo".
- Given 12 variants at or under the threshold, when the summary opens, then 10 show and the link reads 12.
- Given a product sold in two sizes, 3 and 2 units, when the summary opens, then the best sellers show it once with 5 units.
- Given 2 `PAID` orders, when "Para hacer hoy" is opened from its count, then the order list shows the `PAID` filter.
- Given a bounced email and 2 `PAID` orders, when the summary opens, then the email alert shows under "Urgente" and the paid orders under "Operativo".
- Given an order with a chargeback of 29 days ago, one of 31 days ago and a refund, when the summary opens, then only the first is under "Urgente" and its entry leads to the order (T-E3-42).
- Given the summary read at 10:05, when it shows, then it reads "Actualizado a las 10:05".
- Given a `SHIPPED` order with a bounced email, when the summary opens, then it counts in the email alerts; once `DELIVERED`, it does not.
- Given a published product with one variant at 0 available units and one with 2, and a hidden product with a variant at 0, when the summary opens, then "Para hacer hoy" shows 1 sold-out variant.
- Given a customer session, when it calls `GET /api/admin/dashboard`, then it gets `403`.
- Given a count of 0 in "Para hacer hoy", when the summary shows, then it is left out; a count above 0 ends with a chevron and links to its list; with every count at 0 the card says nothing is waiting (T-E8-43).
- Given 50 orders awaiting payment and more, when the summary shows, then their entry reads "50+".
- Given the chart, when the arrow keys move over it, then each day's amount and orders are read.
- Given the sales selector, when it shows, then "Fechas" carries a calendar icon; the average ticket block has the same neutral surface as the sales block, also without orders (2026-11-06).

**Design notes**
- **Inbound port:** `backoffice.application.GetDashboard` (`Query(actor, chart: DAYS | MONTHS, period: TODAY | LAST_7_DAYS | MONTH | CUSTOM, from?, to?)`; result `Shown(Dashboard)`, `InvalidPeriod` or `Forbidden`). `SalesPeriods` checks a custom period and gives the range before it. It is one read-only transaction as `ADMIN`. `Dashboard` is a record of the blocks above. The periods are computed by `backoffice.domain.SalesPeriods` from the `Clock`'s date in Argentina (pure, unit tested: month ends, a 31st against a 30-day month, a leap year). The variation and the average ticket are computed by `backoffice.domain.Variation` and `Money`.
- **Outbound ports of `backoffice`, each backed by an `api` of its owner:**
  - As built in T-E8-12, the ports are named after what the summary reads: `SalesReadings` (`total`, `perDay`, `perMonth`, `byVariant`) over `ordering.api.SalesFigures`; `OrderCounts` (the `OrderWorkload` below) over `ordering.api.OrderWorkload`; `BuyerEmails.ordersWithProblems` over `notifications.api.BuyerEmailStatus`; `CatalogFigures` (low stock, published products and the product of each sold variant) over `catalog.api.LowStockVariants`, `PublishedProducts` and `VariantDescriptions`; `PendingReviewCount` over `reviews.api.PendingReviews`; and `LowStockThreshold`. The catalog's `LowStockVariants` and `PublishedProducts` share one service and one port (`StockWatch`), both being small reads of the same tables for the summary; T-E8-09 splits them if the Stock screen needs more. The rule of an open order (`PAID`, `PREPARING` or `SHIPPED`) is `OrderStatus.isOpen()` in `ordering.domain`.
  - `SalesFigures`, backed by a new `ordering.api.SalesFigures`: `totals(from, to)` → amount and count; `perDay(from, to)` and `perMonth(from, to)` → series; `unitsByVariant(from, to)` → variant id, units and amount. These are SQL aggregates with `status IN (...)` from an enum-built constant list, and Argentina dates through `created_at AT TIME ZONE 'America/Argentina/Buenos_Aires'`. Days without rows are filled in the domain, not in SQL.
  - `OrderWorkload`, backed by a new `ordering.api.OrderWorkload` (T-E8-05 built its first part as `backoffice.application.OrderCounts.paidWaiting()`, the menu's badge; UC-33 grows that port rather than adding a second one over the same data): counts by status, `RECEIVED` withdrawals, the 5 newest orders, and the open orders among a set of ids.
  - `EmailAlerts`, backed by a new method on `notifications.api.BuyerEmailStatus`: the ids of orders whose buyer email is `BOUNCED` or `FAILED`.
  - `LowStock`, backed by a new `catalog.api.LowStockVariants`: `list(threshold, limit)` and `count(threshold)` (`count(0)` gives the sold-out variants of "Para hacer hoy"), over the catalog tables joined to `inventory.v_variant_availability` (ARCHITECTURE.md rule 4). Shared with the Stock screen (changes to UC-07).
  - `ProductNames`, backed by `catalog.api.VariantDescriptions` and `ProductNames`: groups the best sellers' variants by product.
  - `CustomerCounts`, backed by a new `accounts.api.CustomerCounts`: total, and registered since a date (needs the RLS change of UC-34).
  - `PendingReviews`, backed by a new `reviews.api.PendingReviews.count()`.
  - `LowStockThreshold`, backed by `settings.api.StoreSettings` (UC-36).
- **Built before T-E8-04, T-E8-09 and T-E8-10 (decided 2026-10-31, the owner wanted the summary first):**
  - The low-stock threshold comes from the `LowStockThreshold` port through an adapter that answers the default of D-E8-03, 3 units, until T-E8-04 backs it with `settings.api.StoreSettings`.
  - `catalog.api.LowStockVariants` is written here; T-E8-09 reuses its reading for the Stock screen. Since T-E8-09, the sold-out count of "Para hacer hoy" opens the Stock screen filtered by `OUT`, and the low-stock count and the low-stock block's link ("Ver en Stock", without a count) open it filtered by `LOW` (decided on 2026-11-04). The figures can differ: the summary counts variants of published products only, and its low stock includes the sold-out ones, which the Stock screen lists under `OUT`. (Before T-E8-09, the links led to the product list filtered by published and `OUT` or `LOW`.)
  - The totals show the published products only; the registered customers join them with T-E8-10, which brings the RLS change `CustomerCounts` needs. (T-E8-10 left them out; T-E8-14 added them: `accounts.api.CustomerCounts.count(since)` → registered and registered since, read through the `backoffice` port `CustomerFigures` from the 1st of the month, a store date; "Totales" shows "Clientes registrados" and "N nuevos este mes".)
  - No migration of its own: the `orders (created_at DESC)` index (`orders_created_idx`, which T-E8-06 found already there since V20) also serves the period sums (a btree reads both ways), and V42 and V44 stay with T-E8-04 and T-E8-10 (V43 is T-E8-09's view).
- **Module graph:** `backoffice` adds `accounts`, `reviews` and `settings` to its dependencies (`reviews` now; `accounts` with T-E8-10 and `settings` with T-E8-04). Nobody depends on `backoffice`, so no cycle.
- **Endpoint:** `GET /api/admin/dashboard?chart=DAYS|MONTHS&period=TODAY|LAST_7_DAYS|MONTH|CUSTOM&from=&to=` (default `MONTH`; `from` and `to` only with `CUSTOM`, both required then) → `200` with the blocks (amounts in cents; the sales block carries its period, its dates and the average ticket); `400` problem for another `chart` or `period`, or an invalid custom period. OpenAPI is updated.
- **Recent activity** reads `GET /api/admin/activity` (UC-37), the first page, newest first, and shows 5: no new port, and `backoffice` does not depend on `activity`.
- **Indexes:** `orders (created_at)` for the period sums (the existing index leads with `status`). At under 20 orders a day, 12 months are under 10,000 rows, so no materialized view.
- **Page:** `DashboardPage` at `/admin` (the index route, replacing the redirect to `/admin/productos`). After signing in, the administrator lands on `/admin` unless they were sent to sign in from another admin page. The "Resumen" entry heads the menu. Switching days and months keeps the figures on screen until the other chart arrives, and loading the summary refreshes the menu's badge. The email alerts lead to the unfiltered order list until it gets a filter for them. The chart is a hand-written SVG bar chart (no chart library in the admin chunk), with a visually hidden table of the same values for screen readers. Blocks are cards: one column at 360 px, two from 860 px (RNF-26). Amounts are formatted with the shared ARS formatter.

---

## UC-34 Customers

**Actor:** Administrator · **Module:** `accounts` (list) and `backoffice` (profile, with `ordering`) · **Stage:** E8a

**Preconditions:** the administrator is signed in (UC-04).

**Main flow**
1. The administrator opens "Clientes".
2. The system lists registered customers, newest first.
3. The administrator searches by name or email, or filters by registration date.
4. Opens a customer and sees the profile.

**Alternative flows**
- No customer matches: "No encontramos clientes con esa búsqueda".
- The customer was deleted meanwhile (UC-28), or the id is unknown: the profile answers `404` and the page says "Esta cuenta no existe." (decided on 2026-11-04: without a cause, since a mistyped address gets it too).

**Business rules**
- Only users with role `CUSTOMER`; the administrator does not list itself.
- **List row:** name, email, registration date, number of orders.
- **Search** (`q`): 2 to 100 characters, trimmed. It matches customers whose name or email contains it, ignoring case and accents. `%`, `_` and `\` are literal characters, never wildcards. A shorter `q` is `400`.
- **Registration filter:** `from` and `to`, optional Argentina dates, both inclusive; `from` after `to` is `400`, and so is a date before 2000 or after 2100 (`INVALID_PERIOD`; T-E8-10, so an extreme date never reaches PostgreSQL).
- **Profile:** name, email (and whether it is verified), phone, registration date, linked sign-in providers (Google, Facebook), saved addresses (main one first), and the customer's orders, newest first, 20 per page, each with number, date, status and total linked to the order detail. Also the number of purchases, the total spent (sum of the orders that count as sales) and the date of the last purchase.
- Orders a guest made with the same email are not added: only the orders linked to the account count (UC-21, UC-28).
- Read-only. The customer edits or deletes their own account (UC-19, UC-28).
- **Contact (decided on 2026-11-04):** the email opens the mail app (`mailto:`) and the phone opens a WhatsApp chat (`https://wa.me/549<area code and number>`: the 10 digits of an Argentine number, without a leading 0; a phone that does not reduce to them gets no WhatsApp link); each has a "Copiar" button. Nothing is sent from the store.
- Opening a profile adds an activity entry `CUSTOMER_VIEWED` with the customer's id, never their name or email (UC-37). Loading more of its orders (`ordersPage` above 0) adds nothing.

**Acceptance criteria**
- Given 3 customers and the administrator, when "Clientes" opens, then the 3 customers show, newest first, and the administrator does not.
- Given customers "Ana Gómez" and "Juan Pérez", when searching "gómez", "GÓMEZ" or "gomez", then only Ana shows.
- Given a customer whose email is `ana_1@x.com` and another `ana11@x.com`, when searching `ana_1`, then only the first shows.
- Given a one-character search, when sent, then the API answers `400`.
- Given a registration filter from 2026-10-01 to 2026-10-15, when applied, then only customers registered on those days, Argentina time, show.
- Given a customer with a `DELIVERED` order of $30,000, a `CANCELLED` one of $10,000 and an `AWAITING_PAYMENT` one of $5,000, when the profile opens, then it shows 3 orders, 1 purchase and $30,000 spent.
- Given a profile opened, when "Actividad" opens, then it shows `CUSTOMER_VIEWED`, and the entry has neither the name nor the email.
- Given a customer session, when it calls the customer list or a profile, then it gets `403`; a customer can still read only their own user (RLS).
- Given a search, when the request is logged, then the log line has no `q` value.
- Given a profile opened, when its second page of orders loads, then no second `CUSTOMER_VIEWED` is added.
- Given an unknown id or the administrator's own id, when its profile is asked for, then the API answers `404`.

**Design notes**
- **RLS (one migration in `accounts`):** a new policy `app_user_admin_customer_select` lets `ADMIN` read the `CUSTOMER` rows of `app_user`. `app_user_admin_select` keeps the administrator's own row. Nothing else widens: no update, no other role. `address_admin_select` already exists. `external_identity` gets an `ADMIN` select policy, and the profile returns only the provider, never the external subject or its email. The security review (security-reviewer agent) checks the policies before the commit. It is V44 (T-E8-10). Since then the administrator also sees a customer's name wherever a screen names users through `accounts.api.UserNames` (the stock history of UC-07).
- **`accounts`:**
  - `accounts.api.CustomerDirectory` (T-E8-10): `list(q?, from?, to?, page)` → `Listed(customers, hasMore)`, `InvalidSearch` or `InvalidPeriod`, implemented by `CustomerDirectoryService` over the read port `CustomerPages`; the actor check is `backoffice`'s `ListCustomers`, and Row Level Security decides what is visible. The SQL is constant: `lower(unaccent(name)) LIKE lower(unaccent(:pattern)) ESCAPE '\'` (and the same on the email), with the pattern escaped in Java by `LikePattern` (RNF-28). It returns users only: `ordering` depends on `accounts`, so `accounts` cannot ask `ordering` for order counts.
  - `accounts.api.CustomerProfiles` (new): `find(userId)` → name, email, verified, phone, created at, providers, addresses.
- **`backoffice`:** `ListCustomers` (T-E8-10; wraps the `accounts` list, exposed as `accounts.api.CustomerDirectory`, and adds the order counts from a new `ordering.api.CustomerOrderCounts`, one grouped query for the page's ids) and `GetCustomerProfile` (`Query(actor, userId, ordersPage)`; result `Shown(profile, orders)`, `NotFound` or `Forbidden`). They compose `accounts.api.CustomerProfiles` with a new `ordering.api.CustomerOrders`: page, count, purchases, spent, last purchase, for a user id. `GetCustomerProfile` records `CUSTOMER_VIEWED` through `activity.api.ActivityLog` in the same transaction.
- **Endpoints:** `GET /api/admin/customers?q=&from=&to=&page=` → `200` `{items, hasMore}`; `400`. `GET /api/admin/customers/{id}?ordersPage=` → `200`; `404`. Both are `backoffice.adapter.in.web`. The search is never logged: the application logs no query strings (a test checks the output), and Caddy drops them from its access log.
- **Pages:** `/admin/clientes` (list with the search box and the date filter, both kept in the URL) and `/admin/clientes/:customerId` (profile; since T-E8-44 it leads to the list with that customer open). The orders link to `/admin/pedidos/:orderId`.
- **Profile layout (T-E8-11, decided on 2026-11-04, Jakob's law):** the layout store owners already know from other e-commerce back offices. From 860 px it has two columns: the main one holds the purchase figures (purchases, total spent, last purchase) and the orders, as the rows of "Pedidos" with "Ver más"; the side one holds the contact details, the sign-in providers and the addresses. On a phone they stack in that order. Motion as D-E8-12: the cards rise in one after another once, and nothing moves under reduced motion.

### UC-34 changes of T-E8-44 (2026-12-28, owner's request: a list and its card on one page)

- **Two columns** from 1024 px: the list on the left and the open customer's card on the right, without changing page. Below, one at a time on the whole screen, with "Volver". The open customer is in the address (`?cliente=<id>`), so "Atrás" and a copied link work.
- **Search** while typing, 300 ms after the last key; one character asks for nothing and says why.
- **Groups with their counts:** "Con pedidos", "Sin pedidos", "Frecuentes" (3 orders or more) and "Nuevos este mes". **Registration dates:** "Esta semana" (from Monday), "Este mes", "Últimos 3 meses", or "Fechas" for any other period. **Order:** "Más recientes" or "Más pedidos". All of it is in the address.
- The groups and the order are worked out by the page over the rows it reads: up to 500 customers (10 pages) by itself; past that it says so and offers "Ver más".
- **Rows:** initials, name, email, number of orders and registration date. The total spent and the last purchase are only on the card: the list endpoint does not answer them (a "más gastaron" order waits for that read).
- **Card:** as the profile of T-E8-11, plus the average ticket (total spent over purchases, rounded down) and three actions: "Escribir por WhatsApp" (only with a phone that gives a link; the chat opens with a greeting that says nothing about the customer), "Copiar email" and "Ver todos sus pedidos" (the order list searched by that email, so orders placed as a guest show too).
- **Keyboard:** the arrows move between rows without opening them (each opening is recorded, `CUSTOMER_VIEWED`), Enter opens, Escape closes and returns to the row. The window getting the focus back does not read the card again, so it adds no entry.
- **Shared component:** `components/ui/ListDetail`, for the other screens with a list and a card.

**Acceptance criteria (T-E8-44)**
- Given a search typed, when the typing rests, then the list is asked for once, trimmed, and the address keeps it.
- Given customers with 0, 1 and 4 orders, when "Con pedidos" and "Más pedidos" are chosen, then two show, the one with 4 first.
- Given a row focused, when the down arrow is pressed, then the next row has the focus and no card opens; Enter opens it, and Escape closes it with the focus back on the row.
- Given the address customers had before, when it opens, then the list shows with that customer open.

---

## UC-36 Store settings

**Actor:** Administrator (edits); Visitor (reads the public part) · **Module:** `settings` (new) · **Stage:** E8a

**Preconditions:** the administrator is signed in (UC-04).

**Main flow**
1. The administrator opens "Datos de la tienda".
2. Edits the contact email, the WhatsApp number, the opening hours, the address, the Instagram, Facebook and TikTok links, the announcement text, the low-stock threshold, and the seller data and official links of the footer (T-E6-30).
3. Saves. The storefront shows the new data on its next load.

**Alternative flows**
- Invalid data: `422` with the failing fields, and nothing is saved.
- Another save got in first: `409`, and the page reloads the settings and says they changed.

**Business rules**
- There is one row, created by the migration with a threshold of 3 and everything else empty, except the WhatsApp number and the Instagram link the business already sent (D-15 of E7: `5493425304507` and `https://www.instagram.com/pijamaparty.zzz/`), so the store keeps showing them (decided on 2026-11-04).
- **Contact email:** optional, at most 254 characters, the format of UC-13's buyer email, stored in lowercase.
- **WhatsApp:** optional, digits only, 10 to 15, in international format as `wa.me` takes it (e.g. `5493424000000`). Spaces, `+` and dashes are removed before checking.
- **Opening hours and address** (T-E7-26; they joined UC-36 on 2026-11-04): optional plain text as it should read ("Lunes a viernes de 9 a 18 h", "San Martín 2000, Santa Fe"), trimmed, without line breaks or control characters, at most 80 characters for the hours and 120 for the address. The footer shows them in Contacto, and the address opens Google Maps (UC-31). They are the store's business data, not personal data.
- **Social links:** optional, at most 200 characters. Each must be `https://` and its host must be its network: `instagram.com` or `www.instagram.com`; `facebook.com`, `www.facebook.com` or `m.facebook.com`; `tiktok.com` or `www.tiktok.com`. It must have a path after the host and no user info or port. Anything else is refused, so a link can never send shoppers to another site.
- **Announcement:** optional, 0 to 80 characters, plain text, trimmed, without line breaks or control characters. When it is set, the header strip shows it. When it is empty, the strip shows "Envío gratis desde $X" as today (UC-31), or nothing without a threshold.
- **Low-stock threshold** (D-E8-03): an integer from 0 to 1,000. 0 means only sold-out variants count as low.
- An empty field is saved as "none", and its link is not shown in the store (UC-30, UC-31 as today).
- **In the emails** (T-E3-33, UC-17): the footer of every email shows the WhatsApp number, the contact email and the social links that are set, read when each email is composed (`settings.api.StoreContact`); not the opening hours, the address or the announcement.
- **Seller data and official links** (T-E6-30, decided on 2026-12-23; RNF-30.2, RNF-30.3): edited here, never written in the code, so they are loaded or corrected without a deploy. All optional and empty in a new store:
  - Legal name (1 to 120 characters), VAT condition (1 to 60) and address (1 to 160, apart from the contact address): plain text with the rules of the hours. The VAT condition is free text, worded by the business's accountant, not a list.
  - CUIT: 11 digits with a right check digit; spaces and dashes are removed before checking. Stored as digits, shown as `30-00000000-7`.
  - Data Fiscal: a link of at most 300 characters to a host under `afip.gob.ar` or `arca.gob.ar`, `http` or `https` (the form's QR addresses do not answer over `https`, checked on 2026-12-23).
  - Defensa del Consumidor and Ventanilla Federal: `https` links of at most 300 characters to a host under `gob.ar`.
  - Each link has a path or a query after the host and no user info or port, so it can never send shoppers to another site.
  - The footer shows them (UC-31). The store adds only the names of the data and states nothing legal of its own; the legal pages do not change with them.
- The free-shipping threshold (UC-12) is not part of this screen.
- Saving adds an activity entry with the fields that changed, before and after (UC-37). These are business data, not personal data.
- **Unsaved changes** (decided on 2026-11-04, T-E8-14, as the Stock screen of UC-07): while a field differs from what was last loaded or saved, leaving the screen, reloading or closing the tab asks first ("Hay cambios sin guardar en los datos de la tienda. ¿Salir igual?"). Saving, and the redirect to sign in when the session ends, do not ask.

**Acceptance criteria**
- Given an edited field not saved yet, when the administrator opens another screen, then it asks before leaving; once saved, it does not ask.
- Given a WhatsApp number `+54 9 342 400-0000`, when saved, then it is stored as `5493424000000` and the contact section links to `https://wa.me/5493424000000`.
- Given an Instagram link `https://evil.example/instagram.com`, `http://instagram.com/x` or `https://instagram.com.evil.example/x`, when saved, then it is refused with `422`.
- Given an announcement "Envío gratis a todo Santa Fe", when the store opens, then the strip shows it instead of the free-shipping amount.
- Given an empty announcement and a $50,000 free-shipping threshold, when the store opens, then the strip reads "Envío gratis desde $50.000".
- Given an empty TikTok link, when the footer shows, then it has no TikTok link.
- Given a Facebook link `https://www.facebook.com/pijamaparty`, when the footer shows, then "Redes sociales" links to it next to Instagram.
- Given the opening hours "Lunes a viernes de 9 a 18 h" and the address "San Martín 2000, Santa Fe", when the footer shows, then Contacto shows both and the address opens Google Maps.
- Given a WhatsApp number and an Instagram link and no email, Facebook or TikTok, when the next order email is composed, then its footer links to `https://wa.me/{number}` and to Instagram, and to nothing else (T-E3-33).
- Given hours of 81 characters or an announcement with a line break, when saved, then it is refused with `422`.
- Given a threshold of 0, when the summary opens, then only sold-out variants show in "Stock bajo".
- Given a threshold of 1,001 or -1, when saved, then it is refused with `422`.
- Given two tabs that saved the same version, when the second saves, then it gets `409` and nothing of it is saved.
- Given a CUIT `30-00000000-7`, when saved, then it is stored as `30000000007`; given `30-00000000-8`, then it is refused with `422` (T-E6-30).
- Given a Data Fiscal link `http://qr.afip.gob.ar/?qr=x`, when saved, then it is accepted; given `http://qr.afip.gob.ar.evil.example/?qr=x` or a consumer link outside `gob.ar` or over `http`, then it is refused with `422` (T-E6-30).
- Given a new store, when a visitor reads the contact data, then every seller value and official link is null (T-E6-30).
- Given a visitor, when it calls `PUT /api/admin/store/settings`, then it gets `401`; a customer gets `403`.

**Design notes**
- **New module `settings`** (depends only on `activity`, for the entry of each save). `settings.domain.StoreSettings` aggregate with value objects `ContactEmail`, `WhatsAppNumber`, `SocialLink` (one per network, with its allowed hosts), `PlainText` (the announcement, the hours and the address, each with its maximum length), `LowStockThreshold` and `SellerData` (T-E6-30: its texts, `TaxId` and `OfficialLink`, one per target with its allowed domains; columns of V48), plus a `version` for the optimistic check. The table is `store_settings` (one migration): a single row with an `id` fixed by a check constraint, the columns above, `version` and `updated_at`, and check constraints backing the domain rules. It has no personal data, so there is no RLS and it joins the public list of `RowLevelSecurityCoverageTest` with that reason. Insert and delete are revoked from `tienda_app`, as `shop_setting`.
- **Inbound ports:** `GetPublicStoreContact` (no actor; the contact links and the announcement), `GetStoreSettings` (admin), `UpdateStoreSettings` (`Command(actor, version, fields...)`; result `Updated(settings)`, `Invalid(fields)`, `VersionChanged(current)` or `Forbidden`).
- **`settings.api.StoreSettings`:** `lowStockThreshold()`, for `backoffice` and the Stock screen.
- **Endpoints:**
  - `GET /api/store/contact` → `200` `{email, whatsAppNumber, openingHours, address, instagramUrl, facebookUrl, tiktokUrl, announcement, legalName, taxId, vatCondition, legalAddress, dataFiscalUrl, consumerDefenseUrl, federalClaimsUrl}`, with nulls for empty values (catalog rate-limit policy).
  - `GET /api/admin/store/settings` → `200`, everything plus `version`.
  - `PUT /api/admin/store/settings` with every field and `version` → `200`; `409` `SETTINGS_CHANGED`; `422` with the fields.
- **Storefront:** `storeContact.ts` stops being the source. `useStoreContact()` (TanStack Query, one shared query, `staleTime` 5 minutes) feeds `ContactSection`, `WhatsAppButton`, the phone menu, `SiteFooter` (Facebook joins Instagram and TikTok in "Redes sociales") and the header strip. The strip is the ticker of T-E7-39: the announcement takes the place of "Envío gratis desde $X", and the carrier and the payment providers stay. While it loads, or when it fails, nothing that depends on it is shown, as today with empty values. The test helper `frontend/src/test/storeContact.ts` mocks the query instead.
- **Page:** `/admin/datos-de-la-tienda`, a one-column form at 360 px with the strip preview.

---

## UC-37 Activity log

**Actor:** Administrator (reads); System (writes, inside each admin use case) · **Module:** `activity` (new) · **Stage:** E8a

**Preconditions:** the administrator is signed in (UC-04).

**Main flow**
1. The administrator changes something in the back office.
2. In the same transaction, the system records what changed.
3. The administrator opens "Actividad" and sees the entries, newest first, filtered by type and date if wanted.

**Alternative flows**
- The change is rejected or makes no change (a validation error, a `409`, a retried idempotent request): nothing is recorded.
- The change fails after the entry was written: both roll back, so there is never an entry without its change or a change without its entry.

**Business rules**
- **What is recorded:** every write of the back office.

  | Area | Actions |
  |---|---|
  | `CATALOG` | Categories (UC-05): created, renamed, reordered, deactivated, activated, deleted. Products (UC-06): created, details updated, published, hidden; variants generated; a variant's price or active state changed; photos uploaded, reordered, deleted. Size guide saved or deleted (RNF-31.5). |
  | `STOCK` | A stock adjustment (UC-07), with the quantity and the stock before and after. |
  | `ORDERS` | Status changed, with from and to, and whether the stock was put back. Tracking number set or corrected. Withdrawal resolved (UC-29). |
  | `PROMOTIONS` | Coupons (UC-11, UC-23): created, updated, activated, deactivated, deleted. |
  | `REVIEWS` | Approved, rejected, deleted (UC-25). |
  | `SHIPPING` | Zone costs changed, with the provinces that changed; free-shipping threshold changed (UC-12). |
  | `CONTENT` | Home banner updated, published, hidden, photo replaced (UC-32). |
  | `SETTINGS` | Store settings changed (UC-36). |
  | `CUSTOMERS` | Customer profile viewed (UC-34). |
  | `ACCOUNT` | Administrator signed in. Second factor enrolled. Recovery code used. Password changed (UC-04). Administrator invited, invitation sent again, invitation cancelled, invitation accepted, administrator disabled (UC-51). |

- **Each entry:** when (from the `Clock`); the administrator's user id; the area and the action; the subject (its type and id, plus a label that is never personal data: product or category name, SKU, coupon code, order number `#1001`, withdrawal code, province); and the changed fields, each with its before and after value as display text, at most 20 fields of at most 200 characters each.
- **Never recorded:** buyer or customer names, emails, phones, national IDs or addresses; the free-text note of a stock adjustment (it may contain personal data, UC-07); review texts; passwords, second-factor secrets, codes, tokens or idempotency keys; photo file names.
- Entries are append-only: nothing edits or deletes them, except the retention job.
- **Retention** (D-E8-11): a daily job at 03:00 Argentina time deletes the entries older than 2 years.
- **Screen:** "Actividad" lists 50 per page, newest first, filterable by area and by a date range (Argentina dates, both inclusive). Each row shows the date and time, the action in Spanish, the name of the administrator that did it, the subject label linked to its screen (a product or an order opens itself; a category, a coupon, a review, a withdrawal, the shipping table, the banner and the store settings (T-E8-04) open their section; a variant, a customer and the administrator are not links until their screens exist), and the changed fields as "antes → después".

**Acceptance criteria**
- Given a variant whose price changes from $20,000 to $22,000, when saved, then "Actividad" shows the change with the SKU, $20.000 → $22.000 and the time.
- Given a stock adjustment of +5 with the note "devolución de Ana", when saved, then the entry shows +5 and the stock before and after, and never the note.
- Given an order moved to `SHIPPED` with a tracking number, when "Actividad" opens, then the entry shows `#1001`, PREPARANDO → ENVIADO and the tracking number, without the buyer's name.
- Given a stock adjustment retried with the same `Idempotency-Key`, when it is answered from the stored result, then there is still one entry.
- Given a coupon update rejected with `422`, when "Actividad" opens, then there is no entry for it.
- Given an order status change whose conditional update finds the order changed (`409`), when it ends, then there is no entry.
- Given entries of 2 years and 1 day ago and of 1 year ago, when the retention job runs, then only the older one is deleted.
- Given the filter `STOCK` and 2026-10-01 to 2026-10-15, when applied, then only stock entries of those Argentina days show.
- Given a customer session, when it calls `GET /api/admin/activity`, then it gets `403`; and through RLS a `CUSTOMER` or `ANONYMOUS` context reads no row of the table.
- Given entries of two administrators, when "Actividad" opens, then each shows the name of who did it, also the entries recorded before there were two and those of a disabled one.
- Given any entry, when its stored JSON is checked by the test that covers every action, then it contains no email, phone, national ID or buyer name of the fixture order.

**Design notes**
- **New module `activity`** (no dependencies, so every module may depend on its `api` without cycles).
  - `activity.api.ActivityLog`: `record(ActivityEntry)`. It must be called inside the caller's transaction. It is a plain synchronous call, not an event: an event would carry the changed values through `event_publication`, and a synchronous call shares the transaction (ARCHITECTURE.md section 3, rule 5, applies to events only).
  - `ActivityEntry(UserId actor, Area area, Action action, Subject subject, List<FieldChange> changes)`. `Action` is an enum per area. `Subject(type, id, label)`. `FieldChange(field, before, after)`, where field is a stable key the frontend translates (`price`, `status`, `trackingNumber`...). The domain enforces the size limits.
  - `ListActivity` (`Query(actor, area?, from?, to?, page)`; result `Listed(entries, hasMore)`, `Invalid(field)` or `Forbidden`), read port `ActivityPages`.
  - `PurgeOldActivity` (system, `@Scheduled`, `callAsSystem`), port `ActivityRetention`.
  - `activity.api.AdministratorNames`: the names by user id, implemented by `accounts` (ARCHITECTURE.md section 3, rule 3), so `activity` still depends on nothing. The log stores ids only; the names are read when listing, both of who acted and, in the entries of UC-51, of whom it was about. An account that no longer exists (a cancelled invitation) has no name and shows "—".
- **Table** `activity_entry` (migration): `id`, `occurred_at`, `actor_id` (uuid, no FK, rule 6), `area`, `action`, `subject_type`, `subject_id`, `subject_label`, `changes` (`jsonb`, an array of `{field, before, after}`), indexed on `(occurred_at DESC)` and `(area, occurred_at DESC)`. **RLS:** `ADMIN` inserts and selects; `SYSTEM` inserts only `ACCOUNT` entries (sign-in runs before there is an `ADMIN` actor, UC-04) and deletes rows older than 2 years (a policy with `occurred_at < now() - interval '2 years'`); nobody updates. `UPDATE` and `TRUNCATE` are revoked from `tienda_app`.
- **Recording:** each admin use case builds its entry from the before and after state it already holds and calls `ActivityLog` after its own write succeeds, inside its transaction. Results that change nothing (`Invalid`, `NotFound`, `StatusChanged`, a replayed idempotent result) record nothing. Each module gets one small outbound port (`<Module>Activity`) with an adapter over `activity.api`, so use-case tests assert entries through an in-memory fake (contract test per port, CLAUDE.md L). A shared test, `ActivityPersonalDataTest`, runs every recorded action against fixtures with known personal data and fails if any of it appears in `changes` or `subject_label`.
- **Catalog and content entries** (T-E8-02, decided on 2026-10-23). Values are display text: money as `$22.000` (`$22.000,50` with cents, `activity.api.ActivityValues`), a yes/no as `true`/`false` and a choice as its enum name (`SUMMER`, `WOMEN`), which the screen translates along with the field names; an empty text (a banner without body) is no value; a description is cut to 200 characters like any value. An entry without a label (the banner, the category order) shows "Banner de la portada" or "Categorías" on the screen, linked to its section.

  | Action | Subject (label) | Changed fields |
  |---|---|---|
  | `CATEGORY_CREATED` | category (name) | `name`: none → new |
  | `CATEGORY_RENAMED` | category (new name) | `name`: old → new |
  | `CATEGORIES_REORDERED` | `CATEGORY` without an id or label | `order`: the names in the old order → in the new order, comma-separated |
  | `CATEGORY_ACTIVATED`, `CATEGORY_DEACTIVATED`, `CATEGORY_DELETED` | category (name) | none |
  | `PRODUCT_CREATED`, `PRODUCT_PUBLISHED`, `PRODUCT_HIDDEN` | product (name) | none |
  | `PRODUCT_UPDATED` | product (new name) | only the ones that changed: `name`, `description`, `category` (names), `material`, `season`, `audience` |
  | `VARIANTS_GENERATED` | product (name) | `variants`: none → how many were created; `sizes` and `colors`: none → those of the new combinations, comma-separated |
  | `VARIANT_UPDATED` | variant (SKU) | only the ones that changed: `price`, `active` |
  | `PRODUCT_IMAGE_UPLOADED`, `PRODUCT_IMAGES_REORDERED`, `PRODUCT_SIZE_TABLE_MARKED`, `PRODUCT_IMAGE_DELETED` | product (name) | none (never a file name) |
  | `SIZE_GUIDE_SAVED`, `SIZE_GUIDE_DELETED` | category (name) | none |
  | `HOME_BANNER_UPDATED` | `HOME_BANNER` | only the ones that changed: `title`, `body`, `linkText`, `linkPath` |
  | `HOME_BANNER_PUBLISHED`, `HOME_BANNER_HIDDEN`, `HOME_BANNER_PHOTO_REPLACED` | `HOME_BANNER` | none |

  Nothing is recorded when the write changes nothing: publishing a published product or banner, hiding a hidden one, activating an active category or deactivating an inactive one, renaming to the same name, saving the same details, variant values, banner texts or size guide, generating no new combination, a photo order that moves nothing, deleting a size guide that does not exist, and a photo upload answered from an earlier one with the same key.
- **Entries of the other areas** (T-E8-03, decided on 2026-10-24). Same value rules as the catalog; a date is `01/10/2026` (`ActivityValues.date`), a count its number, and a stock adjustment its signed quantity (`+5`, `-3`). An entry without a label (the free-shipping threshold, a review of a product the catalog no longer has) shows "Envíos" or "Reseñas" on the screen, linked to its section; a province label, an order status and a coupon type are translated.

  | Action | Subject (label) | Changed fields |
  |---|---|---|
  | `STOCK_ADJUSTED` | variant (SKU) | `quantity`: none → the signed quantity; `stock`: on hand before → after. Never the note |
  | `ORDER_STATUS_CHANGED` | order (`#1001`) | `status`: from → to; `trackingNumber`: none → the number, when shipped; `restock`: none → `true`/`false`, when cancelling a paid or preparing order |
  | `TRACKING_NUMBER_CORRECTED` | order (`#1001`) | `trackingNumber`: old → new |
  | `WITHDRAWAL_RESOLVED` | withdrawal (code, `ARR-...`) | none |
  | `COUPON_CREATED`, `COUPON_ACTIVATED`, `COUPON_DEACTIVATED`, `COUPON_DELETED` | coupon (code) | none |
  | `COUPON_UPDATED` | coupon (new code) | only the ones that changed: `code`, `type` (`PERCENTAGE`, `FIXED_AMOUNT`), `value` (`15%` or `$5.000`), `validFrom`, `validUntil`, `maxUses` (none: unlimited), `minimumPurchase` (none: no minimum), and the scope as counts, `scopeProducts` and `scopeCategories` (both `0`: the whole cart), each recorded when its set changed even if the count did not |
  | `REVIEW_APPROVED`, `REVIEW_REJECTED`, `REVIEW_DELETED` | review (its product's name; none when the catalog no longer has it) | none (never the text, the rating or the author) |
  | `SHIPPING_ZONES_CHANGED` | `SHIPPING` without an id, labelled with the province (`SANTA_FE`); one entry per province whose cost changed | `cost`: before → after (none: not served) |
  | `FREE_SHIPPING_THRESHOLD_CHANGED` | `SHIPPING` without an id or label | `threshold`: before → after (none: no free shipping) |
  | `STORE_SETTINGS_CHANGED` | `STORE_SETTINGS` without an id or label (T-E8-04) | only the ones that changed: `email`, `whatsAppNumber`, `openingHours`, `address`, `instagramUrl`, `facebookUrl`, `tiktokUrl`, `announcement` (each as stored; none: empty) and `lowStockThreshold` (a count) |
  | `ADMIN_SIGNED_IN` | `ADMINISTRATOR` (the administrator's id, no label) | none |
  | `RECOVERY_CODE_USED`, `SECOND_FACTOR_ENROLLED` | `ADMINISTRATOR` | none; recorded next to the `ADMIN_SIGNED_IN` of the same sign-in, so every sign-in has one |
  | `ADMIN_PASSWORD_CHANGED` | `ADMINISTRATOR` | none (T-E1-25) |

  Nothing is recorded when the write changes nothing: an adjustment answered from an earlier one with the same key, correcting a tracking number to the same one, resolving a resolved withdrawal, saving a coupon with the same terms, activating an active coupon or deactivating an inactive one, approving an approved review or rejecting a rejected one, saving the same zone costs or threshold, saving the same store settings. A refused write (a `409`, a `422`, deleting a coupon that has uses) records nothing either.
- **Variant SKUs for stock entries:** `inventory` cannot depend on `catalog` (`catalog` already depends on `inventory::api`), so `inventory.api.VariantSkus` declares the lookup and `catalog` implements it over its own store (dependency inversion, ARCHITECTURE.md section 3, rule 3).
- **Sign-in entries** are recorded by `accounts` after a successful sign-in as `ADMIN`, never for failed attempts: those stay in the lock counter of UC-04.
- **Endpoint:** `GET /api/admin/activity?area=&from=&to=&page=` → `200` `{items, hasMore}`; `400`.
- **Page:** `/admin/actividad`. Action and field names are translated in `es.ts`. Money values are stored as display text already formatted (`$22.000`), so old entries read the same after any format change.

---

## Changes to UC-18 (orders: search and packing slip)

**Business rules (new)**
- **Search** (`q`): when it is an order number (`1001` or `#1001`, the `OrderNumberText` rule of UC-29), it finds that order. Otherwise, 2 to 100 characters after trimming, it matches orders whose buyer first name, last name, full name (first name, a space, last name: "María José Pérez"; decided on 2026-11-04) or email contains it, ignoring case and accents, with `%`, `_` and `\` literal. Any other text (1 character, over 100) is a `400`.
- **Date filter:** `from` and `to`, optional Argentina dates on `created_at`, both inclusive.
- Search, dates and status combine. The list keeps its order (newest first) and its 50 per page, and all three are kept in the URL.
- **Packing slip** (D-E8-10): "Imprimir remito" on the order detail, for orders in `PAID`, `PREPARING`, `SHIPPED` or `DELIVERED`. It opens a print page with the store name, order number and date, the lines (product, size, color, quantity, SKU), the buyer's name and phone, the shipping address, and the tracking number when there is one. It has no prices, so it can go inside the parcel. The print dialog opens on load, and the page has a "Volver al pedido" link.

**Acceptance criteria**
- Given orders #1001 and #1002, when searching `#1002` or `1002`, then only #1002 shows.
- Given a buyer "María José" "Pérez", when searching `pérez`, then her orders show.
- Given the same buyer, when searching `maria jose perez`, then her orders show; searching `100%` matches only a literal `100%`.
- Given a search of 1 character or over 100, when sent, then it is `400`.
- Given a date filter from 2026-10-10 to 2026-10-10 and an order at 23:59 Argentina time that day, when applied, then it shows; one at 00:00 on the 11th does not.
- Given a search and the `PAID` filter, when both are applied, then only paid orders matching the search show.
- Given a `PREPARING` order, when "Imprimir remito" opens, then the page shows the lines, name, phone and address, and no amount.
- Given an `AWAITING_PAYMENT` order, when its detail opens, then there is no "Imprimir remito".
- Given a search, when the request is logged, then the log line has no `q` value.

**Design notes**
- `ListOrders.Query` gains `q`, `from` and `to`. `OrderPages` builds one constant SQL text with optional conditions (`(:number IS NULL OR number = :number)`, `(:pattern IS NULL OR lower(unaccent(customer_first_name)) LIKE :pattern ESCAPE '\' OR ...)`), never by concatenation (RNF-28, the Semgrep gate). The index on `orders (created_at DESC)` already exists (`orders_created_idx`, V20) and serves both the list and UC-33, so T-E8-06 has no migration. The dates become instants with the store zone of the `Clock` (as UC-37's `ActivityPeriod`): from 00:00 of `from` to 00:00 of the day after `to`, exclusive.
- `GET /api/admin/orders?status=&q=&from=&to=&page=` → `200`; `400` for an invalid `q`, a bad date or `from` after `to`.
- The packing slip needs no endpoint: `/admin/pedidos/:orderId/remito` reads the existing `GET /api/admin/orders/{id}`, whose lines gain their `sku` for it (T-E8-07; `order_item` already stores it), and uses print CSS (`@media print`: no admin menu, black on white, A4 and a 10 cm label width). It is not recorded as activity, because it changes nothing.

### UC-18 changes of T-E8-46 (2026-12-28, owner's request: orders in tabs, with the open one beside the list)

Presentation only: the statuses, their transitions, the stock, the emails and every endpoint stay as they are.

- **Tabs**, each with its counter and kept in the URL (`vista`): "Para hacer" (`PAID` and `PREPARING`; the one it opens on), "Enviados" (`SHIPPED`), "Pago pendiente" (`AWAITING_PAYMENT`), "Vencidos y cancelados" (`EXPIRED` and `CANCELLED`, in a softer tone) and "Todos" (the only one with the `DELIVERED` ones; no counter). The API filters by one status, so each is read apart, 50 at a time, and joined newest first: an order waits for "Ver más" while one not read yet could go before it. A counter past the first page reads "50+".
- An address with `estado` (the summary's links) opens that status's tab showing only it, with a chip to take the filter out. An address with a search and no tab opens on "Todos".
- The search runs as it is typed (300 ms) and keeps the tab. An order pressed before the 300 ms are over opens with the search as typed, and the rows stay while the search is read; the same in "Clientes" (T-E8-49). The dates have the shortcuts of UC-34 and "Fechas" for any other period.
- **The open order** (`?pedido=`) shows beside the list from 1024 px, and alone with "Volver" below. `/admin/pedidos/:orderId` shows the same card on its own page.
- **The card:** number, status, date and total; the one action that moves the order on; cancelling and "Imprimir remito" under "⋯". What does not apply is not there. Then the products with their photo and the amounts, and the buyer (WhatsApp with the order's number, copy) and the address (copy), with the tracking number.
- **Its history** replaces the empty "Estado" card: created, paid, preparing, shipped, delivered, with their dates. The order gives when it was created and delivered; "Actividad" (UC-37) gives when it was prepared, shipped or cancelled. **When it was paid is not in the API**, so that step has no date. An expired or cancelled order has one line instead ("Venció el 13 oct sin pago.": 30 minutes after it was placed, UC-16).
- Not shown because the API does not have them: the number of items in the list, the payment's id at Mercado Pago and an internal note.

**Acceptance criteria (T-E8-46)**
- Given orders of every status, when "Pedidos" opens, then only the paid and preparing ones show, newest first, and each tab counts its own.
- Given 51 paid orders, when the tab opens, then its counter reads "50+", 50 orders show, and "Ver más" shows the rest in order.
- Given `?estado=PAID`, when it opens, then only paid orders show until the chip is pressed.
- Given an order pressed, when it opens, then the list stays, the address has it, and "Atrás" closes it.
- Given a shipped order with its changes in "Actividad", when it opens, then the history shows those dates, and none for the payment.
- Given an expired order, when it opens, then it says when it expired and offers no action.

### UC-18 changes of T-E8-50 (2026-12-29, owner's request: a calmer, easier to read back office)

Presentation only, in every screen:
- A state is always a dot and its name, in one of four tones that mean the same everywhere (`StatusBadge`, `statusTone.ts`): good (paid, shipped, delivered, published, approved, resolved), wait (awaiting payment, preparing, low stock, something missing, pending), bad (sold out, out of term, an error) and off (expired, cancelled, hidden, inactive, rejected). What is off steps back in its list.
- The list of orders shows where each one goes, city and province. When it has the room it is a table whose header stays in sight; in less, two lines per order.
- The shop's serif is only for the title of a page, of an order and of the store's card that asks before publishing without stock (T-E8-54). The top bar shows the shop's logo and "Admin", the name also of the phone's menu and of every browser tab, "Pedidos · Admin" (T-E8-51); its own texts call it "panel", "Ingresar al panel" (T-E8-52).
- Empty lists, "all done" and "choose one" show the small chibi with a short message.
- Every question (before deleting, publishing, hiding, changing the category of several products or leaving something unsaved) is the panel's own dialog (T-E8-53), never the browser's: the browser offers to stop asking and from then on answers "no" in silence. Only reloading or closing the tab with something unsaved shows the browser's question, which no page can replace.

---

## Changes to UC-06 (products: search and filters)

**Business rules (new)**
- The product list gains:
  - search (`q`, 2 to 100 characters): name contains it, ignoring case and accents; or a variant's SKU equals it, ignoring case;
  - category filter;
  - state: published or hidden;
  - stock, one of three that never overlap: `OUT` (no active variant has available units, which includes a product without active variants; decided on 2026-11-04), `LOW` (not `OUT`, and some active variant is at or under the threshold, sold-out ones included) or `IN_STOCK` (not `OUT`, and every active variant is above the threshold).
- The filters combine, are kept in the URL, and the list keeps its order and 50 per page.
- **Prices to look at twice** (T-E8-42, asked on 2026-12-26): a variant's price with cents, or that is not a multiple of ARS 100, shows a warning under its field while it is typed and once stored. It is a warning: the price is saved and charged as it is.
- **Covers, sorting and pages** (T-E8-40, asked on 2026-12-25): each row shows the product's cover (its first photo that is not a size table, or the chibi without one), name, category, lowest price, available units and state. A row of chips filters by state ("Publicados", "Ocultos") and by what is missing, with how many products each lists; one of each kind can be on, and "Todos" lets go of both (T-E8-55). They are kept in the URL (`estado`, `falta`). The list sorts by newest, name or least stock, 50 products per page with "Anterior" and "Siguiente"; sort and page are kept in the URL (`orden`, `pagina`).
- **Said once** (T-E8-55, asked on 2026-12-29): a row has one badge for the state and at most one for what is missing (the first gap and how many more). A published product without stock says "Sin stock" in red beside its price and its badge leaves the stock out; a hidden one says "Falta: stock" in the calm tone. On a computer each product is one line of about 64 px; a name that does not fit shows whole as a tooltip.
- **Publish from the list** (T-E8-40): a switch on each row publishes or hides the product with the rule of UC-06 (an active variant with a price) and its question when there is no stock or no photo. A refusal says why in the row, and the row keeps its place, unless a chip of state or of what is missing no longer lets it through.
- **Without stock** (T-E8-54, asked on 2026-12-29): publishing a product without stock, from the list, its page or several at once, opens a dialog that says it will show as sold out, with "Cargar stock" (the Stock screen filtered by that product's name; by sold out when several lack it), "Publicar igual" and "Cancelar". For several, the title says how many of the chosen ones lack stock. The missing photos, prices and the ones already published are said there too. Without photos but with stock, the shorter question stays.
- **Several at once** (T-E8-40): ticked products can be published, hidden or moved to a category together. It asks first, saying how many lack a price, stock or photos; it goes product by product with the same rules, and ends with how many changed and which did not and why. Those stay ticked. Each action says how many of the ticked ones it would change (T-E8-55). Only products the filters show can be ticked.
- **Back to the list** (decided on 2026-11-04): the "back to the list" link of a product, and of "Nuevo producto", returns to the list with the filters it was opened from. Opened another way (the summary, a saved or pasted address), it returns to the unfiltered list. The order list (UC-18) and its order detail do the same, and so does the order's packing slip on its way back to the order. An order opened from a customer's profile (UC-34; decided on 2026-11-04) returns to that profile instead ("Volver al cliente"), through its packing slip too, and the profile still returns to "Clientes" with the filters it was opened from.

**Acceptance criteria**
- Given a product "Pijama Corazón" and a search `corazon`, when applied, then it shows.
- Given a variant SKU `PP-AB12CD34`, when searching `pp-ab12cd34`, then its product shows.
- Given the filter `OUT` and a product whose only variant has 2 on hand and 2 reserved, when applied, then it shows.
- Given a hidden product without stock, when its switch is pressed, then the dialog opens on "Cargar stock", and Escape leaves it hidden (T-E8-54).
- Given a hidden product and the published filter, when applied, then it does not show.
- Given a product without active variants, when the filter `OUT` is applied, then it shows; with `LOW` or `IN_STOCK`, it does not.
- Given a search of 1 character or over 100, or an unknown state or stock, when sent, then it is `400`.
- Given the list filtered by `LOW`, when a product opens and its "back to the list" link is followed, then the list shows filtered by `LOW`; a product opened from its address returns to the unfiltered list.

**Design notes**
- Back to the list: the list passes its query string in the navigation state of the links it opens (`ListReturn`), and the detail page's link appends it to the list's path. Not `history.back()`, which would leave the back office when the detail was the first page opened.
- `ListAllProducts.Query` gains `q`, `categoryId`, `state` and `stock` (enums). `ProductSummaries` uses one constant SQL text with optional conditions, the name compared with `lower(unaccent(...))` (the extension of UC-26, V10), and `inventory.v_variant_availability` for stock. The threshold comes from `settings.api.StoreSettings`, so `catalog` gains a dependency on `settings` (it has none of its own, so no cycle).
- T-E8-40: each item also carries `availableUnits`, `fromPriceCents` (null without a price) and `coverUrl` (the 400 px WebP of the first photo that is not a size table, or null), read only and without a migration. The page reads the first 50 and the rest behind them, so it counts, sorts and pages by itself; `readiness` stays in the API. Changing a category sends the product's other details back as they are (`PUT /api/admin/catalog/products/{id}`).
- `GET /api/admin/catalog/products?q=&category=&state=PUBLISHED|HIDDEN&stock=IN_STOCK|LOW|OUT&page=`; `400` for unknown enum values or a category that is not a UUID, and `INVALID_SEARCH` for a search of 1 character or over 100. The search is the catalog's, not personal data.

---

## Changes to UC-07 (stock: the Stock screen)

**Business rules (new)**
- A "Stock" screen lists every active variant of every product, gathered in one card per product with its cover, name, state and, when it has one color, that color; with several, its sizes are gathered by color. Each size is a card named "Talle 4" with its units on hand, large, and how it is doing: "Sin stock", "Pocas unidades" (available at or under the threshold) or "Con stock"; the reserved units show when there are any. The product with fewest available units comes first, 25 products per page.
- Filters: `LOW` or `OUT` list the products with a size at that level, whole; product name or a size's whole SKU, as it is typed; category. They combine and are kept in the URL (`filtro`, `buscar`, `categoria`), as in UC-06.
- **Foldable filters** (T-E8-35, asked on 2026-12-24): below 640 px, Productos shows the search, "Filtros" (with how many are on, "Filtros (2)") and "Buscar"; "Filtros" opens and closes the other ones. On a wider screen they are always in view.
- **Setting the units** (T-E8-41, asked on 2026-12-25; it replaces the quick adjustment of T-E8-09 and its "Deshacer"): "Cantidad" says how many units there are, and "−" and "+" change it by one. Nothing is saved until "Guardar cambios", in a bar that shows while something is pending, with how many sizes, an optional note for all of them and "Descartar". Each size is saved as one stock adjustment of UC-07 with the difference, its own `Idempotency-Key`, its rules (stock never under the reserved units) and its history. The key belongs to one difference and note: saving again after a lost connection sends it again. A refused size keeps what was typed and says why, and the others are saved. When the stock moved while it was being edited, the difference is applied to what there is and the screen says the units it ended with.
- **Quick load** (T-E8-41): a table with a row per product (and color) and a column per size, for the products of the page. Tab, Enter and the arrows move between the cells; "Mismo stock para todos" sets every size of the row; a cell not saved yet is marked. Saving asks first.
- **Unsaved changes** (decided on 2026-11-04, T-E8-41): what is typed outlives the filters, the pages and the change of mode. Leaving the screen, reloading or closing the tab with something pending asks first ("Hay cambios sin guardar en el stock. ¿Salir igual?"); the redirect to sign in when the session ends does not.
- The link of each size opens the variant's stock history (UC-07), and returns to the Stock screen with its filters (as in UC-06).
- The "Stock" screen is in the menu under Catálogo. The summary's sold-out entry opens it filtered by `OUT`, and the low-stock entry and the low-stock block's link ("Ver en Stock", without a count) filtered by `LOW` (decided on 2026-11-04). The figures can differ: the summary counts variants of published products only, and its low stock includes the sold-out ones.

**Acceptance criteria**
- Given the filter `LOW`, a threshold of 3 and variants with 0, 2 and 5 available, when read with the API's filter, then only the one with 2 is listed; with `OUT`, only the one with 0.
- Given a size with 4 on hand and 3 reserved, when 2 are saved, then it says why and nothing is sent.
- Given +3 saved twice with the same key (a retry), when it ends, then the stock grew by 3 and there is one movement.
- Given a saved adjustment, when the variant's history opens, then the movement is there with its note.
- Given two sizes changed, when saved with a note, then each sends its difference with the note, and the cards show the new units.
- Given a size the server refuses, when saved with others, then the others are saved, and that one keeps what was typed and says why.
- Given something typed and not saved, when the screen is left (a menu entry or a size's history), then it asks first; changing the filters keeps it without asking.
- Given the quick load, when the same units are applied to a product, then each of its sizes is marked until saved.

**Design notes**
- Read side in `catalog`: `ListStockOverview` (`Query(actor, filter, q?, categoryId?, page)`), read port `StockOverviewPages`, joining the catalog tables with `inventory.v_variant_availability`, the same reading as `catalog.api.LowStockVariants` (UC-33). It is a constant SQL text with an enum for the filter. The threshold comes from the `LowStockThreshold` port of UC-06.
- Migration V43 (inventory): `v_variant_availability` gains `on_hand` and `reserved` after `available`, so the screen reads the three through the view the inventory publishes (ARCHITECTURE.md section 3, rule 4), never `stock_level` itself. Replacing the view keeps its read-only privileges (V9). The planned V43 of T-E8-10 becomes V44.
- `GET /api/admin/catalog/stock?filter=ALL|LOW|OUT&q=&category=&page=&size=` → `200`; `size` is 1 to 500, 50 by default, and each item carries its product's `coverUrl` (T-E8-41). The page reads the whole stock in pages of 500 and filters it by itself. The writes keep using `POST /api/admin/stock-adjustments`.
- Page: `/admin/stock` (`?modo=rapida` for the quick load), cards at 360 px with the 44 px buttons of RNF-26.

### UC-07 changes of T-E8-47 (2026-12-28, owner's request: one row per product)

Presentation only: the adjustments, their rules, the reserved units, the optional note and the endpoints stay as they are. It replaces the cards and the quick load of T-E8-41 (`modo=rapida` opens the same screen).

- **One row per product:** cover, name, units in all and, at the right, a field per size with its name over it; they wrap only when they do not fit, and go under the name below 860 px. 25 products per page.
- **The field** holds the units there are. Tab goes to the next size; Enter and the vertical arrows go to the same size of the next product, or to its first one when it lacks it. Small "+" and "−" beside it from 640 px; on a phone the number is typed.
- **Only what needs a look is said:** "Oculto" on the product; under a size, "Sin stock" (red) or "Bajo" (amber, at or under the threshold of "Datos de la tienda"), and its reserved units. Never the color alone.
- **Not saved yet:** the field is marked and says what it had ("Antes: 4"). The bar says how many changes there are, with the note, "Descartar" and "Guardar". They are saved together, as before, and a refused size keeps what was typed with its reason.
- **Filters** in sight while scrolling on a computer: name or SKU, category, "Sin stock", "Stock bajo" and "Ocultos" with their counters, in the URL.
- **"⋯" of a product:** "Movimientos" (a panel at the right, the whole screen on a phone, with a chip per size; it does not leave the screen), "Poner todos los talles en…" (asks for the units, fills the fields, and they are saved with the rest) and "Ver producto".
- "Importar stock (CSV)" is there, off, and says "Próximamente".

**Acceptance criteria (T-E8-47)**
- Given a published product with units in every size, when it shows, then nothing is said of its state.
- Given a field, when Enter is pressed, then the focus is on the same size of the next product.
- Given "Poner todos los talles en…" with 3, when confirmed, then the sizes that had other units wait to be saved, and nothing was sent.
- Given something not saved, when "Movimientos" opens, then it does not ask, and what was typed is still there after closing it.
- Given "Ocultos", when pressed, then only the hidden products show; pressed again, all of them.

---

## Back-office navigation (E8a)

**Business rules**
- The side menu is grouped:
  - Resumen;
  - Ventas: Pedidos, Arrepentimientos, Clientes;
  - Catálogo: Productos, Categorías, Stock;
  - Marketing: Cupones, Reseñas, Portada;
  - Tienda: Envíos, Datos de la tienda, Administradores (UC-51), Actividad (D-E8-12: one group for how the store runs, instead of Envíos alone and Configuración);
  - then "Ver tienda", and who is signed in (the administrator's name and "Administrador") with "Cerrar sesión" as an icon button named by that label.
  Every entry has a small decorative icon; its label names it.
  E8b and E8c add their screens to these groups when they arrive, and so do the E8a screens still to come: Resumen (T-E8-13), Clientes (T-E8-10), Stock (T-E8-09) and Datos de la tienda (T-E8-04). Until then the menu lists only the screens that exist.
- The current page is marked with `aria-current="page"`.
- Under 860 px the menu is closed behind a "Menú" button, in a side panel. It traps the focus, Escape closes it and gives the focus back to the button, and choosing a link closes it; a window that grows to 860 px closes it too. From 860 px it is always visible, and a skip link ("Ir al contenido") leads the keyboard past it to the page.
- "Pedidos" shows the number of `PAID` orders waiting as a badge, from the same read as UC-33's "Para hacer hoy" (a count, refreshed when the summary or the order list loads).

**Acceptance criteria**
- Given a 360 px screen, when "Menú" is pressed, then the panel opens with every group, and Escape closes it and returns the focus to "Menú".
- Given `/admin/stock`, when the menu shows, then "Stock" is marked as the current page (with T-E8-09; until then, the same holds for any listed screen, as `/admin/actividad`).
- Given 2 `PAID` orders, when the back office opens, then "Pedidos" shows 2.

**Design notes**
- `AdminLayout` gets `AdminNav` (the groups as a data list, so a phase adds an entry without editing the component's logic) and `AdminMenuPanel` (a modal `dialog`, like the store's `MobileMenu` of UC-31). The badge reads `GET /api/admin/dashboard/counts`, a small part of UC-33 (`backoffice.application.GetWorkloadCounts`), so the menu does not load the whole summary.

---

## UC-39 Back-office frame and global search (2026-11-06, owner's review of the summary)

**Actor:** Administrator · **Module:** `backoffice` (front end only) · **Stage:** E8

**Main flow**
1. The back office uses the whole width of the window: the side menu is flush with the left edge and the page fills the rest, up to a readable maximum width on very wide screens.
2. The top bar (from 860 px) holds the search, starting where the page's content starts (after the side menu's column), and on the right "Ver tienda" (the live storefront, same tab) and who is signed in: a pill with a round avatar of their initials and their name (T-E8-32). "Cerrar sesión" is only at the foot of the side menu, apart from "Ver tienda", so it is not pressed by mistake. Under 860 px the menu panel keeps its own entries.
3. The administrator presses Ctrl+K (Cmd+K on Mac) or the search button: a dialog opens with a search box. Typing 2 or more characters (100 at most) searches orders, products and customers at once; each group shows its first 5 matches.
4. Choosing a match opens its page: the order, the product's form or the customer's profile. Escape closes the dialog and focus returns to where it was.

**Business rules**
- No new endpoint: the dialog asks the three lists that already search (UC-18: orders by number or buyer; UC-06: products by name or SKU; UC-34: customers by name or email) with the same rules, so each answers `400` to a text it would refuse and the dialog does not ask for it.
- Search text is personal data (R-05): it is sent as the lists' `q`, never stored in the browser (no history, no `localStorage`) and never logged; the dialog keeps it only while open.
- A group that fails says so without hiding the others; a group with no match says "Sin resultados".
- Only an administrator session reaches it; the shortcut is ignored while typing in a field other than the search box.

**Acceptance criteria**
- Given the back office open, when Ctrl+K is pressed, then the search dialog opens with focus in its box; Escape closes it and returns focus.
- Given "1001" typed, when the orders list finds order 1001, then it shows under "Pedidos" and opens `/admin/pedidos/{id}`.
- Given "luna" typed, then matching products and customers show in their groups, up to 5 each.
- Given one character typed, then nothing is asked.
- Given the customers list failing, then orders and products still show and customers say they could not load.
- Given a search, when it is closed, then nothing of it remains in the browser's storage.
- Given a 1,280 px wide window, when the back office opens, then the side menu touches the left edge.

**Design notes**
- `AdminSearch` (`features/admin`): a native `dialog` like `AdminMenuPanel`, three TanStack queries (`enabled` from 2 characters, debounced 250 ms) over `fetchOrders`, `fetchProductSummaries` and `fetchCustomers` with their `q`; results are links. The header gets the search button, a "Ver tienda" link and the signed-in name with a sign-out button.

---

## UC-46 Store setup guide on the summary (2026-11-24, owner's request: tips with the chibi as a guide)

**Actor:** Administrator · **Module:** `backoffice` (reads `settings` and `catalog`; owns the omitted items) · **Stage:** E8a

The owner sets the store up alone, from a phone or a computer, and the back office does not say what is still missing: a store without a WhatsApp number shows no WhatsApp buttons, a category without a size guide shows no "Guía de talles", a published product without photos shows a gradient. The summary gets a card, "Tu tienda, lista", where the store's chibi lists what is missing, read from the store's own data, each item leading to the screen that fixes it. It is the first part of the back-office guide; the "?" tips of each screen come later, as tasks of their own, and reuse the server-side choice of this one.

**Preconditions:** the administrator is signed in (UC-04).

**Main flow**
1. The administrator opens `/admin`.
2. The system shows, at the top of the summary, the card "Tu tienda, lista" with the chibi, how many items are done ("4 de 6 listos") and each pending item with its reason and a link to fix it.
3. The administrator follows a link, fixes the item and comes back: the item is done.

**Alternative flows**
- **Omit:** an item the store may not need (Instagram, the banner) has "Omitir". It leaves the pending list and counts as done; the card then offers "Ver omitidos (N)", which lists them, each with "Volver a mostrar". The choice is kept on the server, so it holds on the owner's phone and computer.
- **All done:** with nothing pending, the chibi celebrates and the card shrinks to one line, "¡Tu tienda está lista!", keeping "Ver omitidos (N)" when there are some.
- **The guide cannot be read:** only the card says so, with "Reintentar"; the rest of the summary is a read of its own (UC-33) and is not affected. A failed "Omitir" or "Volver a mostrar" leaves the item where it was and says "No pudimos guardar el cambio."

**Business rules**
- **The items,** in this order, each done or pending from the data at the moment of the read:
  1. `WHATSAPP`, "Cargá el número de WhatsApp": "Sin él, la tienda no muestra los botones para escribirte." Done when "Datos de la tienda" has the number (UC-36). Link: `/admin/datos-de-la-tienda`.
  2. `EMAIL`, "Cargá el email de contacto": "Aparece en el pie de la tienda y en los emails a tus clientas." Done with the email (UC-36). Same link.
  3. `SIZE_GUIDES`, "Categorías sin guía de talles": "Sin guía, la ficha no muestra «Guía de talles»." Done when every active category with at least one published product has a size guide (RNF-31.5). Pending, it names up to 5 of those categories in the categories' order, each linking to its guide (`/admin/categorias/{id}/guia-de-talles`), and "y N más" to `/admin/categorias` when there are more.
  4. `PRODUCT_PHOTOS`, "Productos publicados sin foto": "En la tienda se ven con un fondo de color en lugar de la foto." Done when every published product has at least one photo. Pending, it names up to 5 of them, newest first, each linking to its edit page (`/admin/productos/{id}`), and "y N más" to `/admin/productos`.
  5. `INSTAGRAM`, "Sumá tu Instagram": "Aparece en el pie y en el menú de la tienda." Done with the Instagram link (UC-36). Link: `/admin/datos-de-la-tienda`.
  6. `HOME_BANNER`, "Publicá el banner de la portada": "Es la franja de personajes de la portada." Done while the banner is published (UC-32). Link: `/admin/portada`.
- **Omitting** is allowed for `INSTAGRAM` and `HOME_BANNER` only: the other four are what a working store needs (the buttons to write, the footer's contact, the size guides and the photos), so they stay until done. An omitted item that becomes done stays omitted until shown again; shown again, it is pending or done by its data.
- "N de 6 listos" counts done and omitted items together.
- **Not in the activity log (UC-37):** omitting or showing again changes what the guide shows the owner, not the store, as the summary's 5-minute switch does not either. Nothing of it reaches logs or analytics; no personal data is involved.
- **The chibi** (the shared `Chibi`, T-E7-48) is decorative (`aria-hidden`): mood `idle`, pose `guide` (holding a small clipboard) while something is pending; mood `success`, pose `guide`, when nothing is. 96 px on the card, 48 px on the one-line card. Under reduced motion it stays still.

**Acceptance criteria**
- Given a store without a WhatsApp number, when the summary opens, then "Tu tienda, lista" shows "Cargá el número de WhatsApp" linking to "Datos de la tienda"; once the number is saved, it is done.
- Given the active categories "Pijamas" (with a size guide and a published product), "Ropa de casa" (without one, with a published product) and "Batas" (without one and without published products), when the summary opens, then the size guide item names only "Ropa de casa", linking to its guide.
- Given 7 published products without photos, when the summary opens, then the item names the 5 newest and "y 2 más" links to the product list; a hidden product without photos does not count.
- Given the banner hidden, when "Omitir" is pressed on its item, then it leaves the list, "N de 6 listos" counts it, and after signing in on another device it is still omitted.
- Given an omitted item, when "Volver a mostrar" is pressed, then it shows again as pending or done by its data.
- Given the API asked to omit `WHATSAPP`, `EMAIL`, `SIZE_GUIDES` or `PRODUCT_PHOTOS`, then it answers `409` and nothing is stored; an unknown item is `400`.
- Given the same item omitted twice, then both answers are `204` and one row is stored.
- Given everything done, when the summary opens, then the card is one line, "¡Tu tienda está lista!", with the chibi celebrating.
- Given the guide failing and the summary not, when the summary opens, then only the card shows the error with "Reintentar".
- Given a customer session, when it calls the guide's endpoints, then it gets `403`; an anonymous caller gets `401`.

**Design notes**
- **Inbound ports (`backoffice.application`):** `GetSetupGuide` (`Query(actor)`; `Shown(SetupGuide)` or `Forbidden`), `OmitSetupItem` (`Command(actor, item)`; `Omitted`, `NotOmittable` or `Forbidden`) and `ShowSetupItem` (`Command(actor, item)`; `Shown` or `Forbidden`). Showing an item that was not omitted is `Shown` too.
- **Domain (`backoffice.domain`):** `SetupItem` (the six items in order, and whether each may be omitted) and `SetupGuide.from(facts, omitted)`, which decides each item's state (`DONE`, `PENDING`, `OMITTED`) and keeps the names and the total of the two items that name things. Pure, unit tested.
- **Outbound ports:** `StoreContactFacts` (has WhatsApp, email, Instagram) over `settings.api.StoreContact`; `CatalogSetupFacts` over a new `catalog.api.CatalogSetup` (`categoriesWithoutSizeGuide(limit)` and `publishedProductsWithoutPhoto(limit)`, each the first names, as id and name in the order above, and the total; and `homeBannerPublished()`), constant SQL over the catalog tables; `LoadOmittedSetupItems` and `SaveOmittedSetupItems` (read and write apart) over table `setup_guide_omission` (V46: `item` text primary key with a check on the two omittable items, `omitted_at`). One row per item: the store has one administrator (D-E8-01). No personal data, so no Row Level Security; it joins the public list of `RowLevelSecurityCoverageTest` with that reason. Omitting is `INSERT … ON CONFLICT DO NOTHING`, showing again a `DELETE`.
- **Endpoints:** `GET /api/admin/setup-guide` → `200` `{ items: [{ item, state, total, names: [{ id, name }] }] }` (`total` and `names` empty but for the two items that name things); `PUT /api/admin/setup-guide/omitted/{item}` → `204`, or `409` problem for an item that may not be omitted; `DELETE /api/admin/setup-guide/omitted/{item}` → `204`; an `{item}` outside the enum is `400`. OpenAPI is updated. The admin endpoints' session and CSRF rules apply as to the others.
- **Page:** `SetupGuideCard` in `features/admin`, first on `DashboardPage`, its own TanStack query (`['admin', 'setup-guide']`), invalidated after omitting or showing again and when the summary's "Actualizar" reads again. The chibi is a `LazyChibi`. One column on a phone (RNF-26).
- **Chibi:** a new pose `guide`: a small clipboard with two ticked lines in the right hand (`Held` `clipboard`), drawn like the key and the bag of T-E7-47 and T-E7-49.

### UC-46 changes of T-E8-32 (2026-11-25, owner's review of the summary)

The card took the summary's whole first screen, so the day's figures were out of sight. From T-E8-32:
- **Collapsed by default:** one line with the chibi (pose `guide`), "Terminá de configurar tu tienda", "{ready} de {total}" and a thin progress bar, and "Ver pasos" (`aria-expanded`) on the right; the summary's blocks show right below it. The browser remembers whether it was left open (a per-browser convenience; without storage it starts collapsed).
- **Expanded:** all six items as rows of one pattern: a state mark on the left (a filled `--success` circle with a tick when done, an empty circle when pending, a dashed circle when omitted; decorative, the row says its state for screen readers), the title and its reason in the middle, and the actions on the right: pending, a secondary link button to where it is fixed ("Configurar"; "Configurar guías" for size guides, "Cargar fotos" for photos), and "Omitir" for the two omittable items; omitted, "Volver a mostrar"; done, nothing. The separate "Ver omitidos" list is gone.
- **No names:** an item about categories or products shows only how many, in its title ("Productos publicados sin foto (286)"); nobody fixes 286 products from the summary, and its button leads to the list. The API still answers the first names, unused by this page.
- **Title:** "Terminá de configurar tu tienda" while something is pending (not "Tu tienda, lista", which contradicted "2 de 6"); with everything done or omitted, the one line "¡Tu tienda está lista!" with the chibi celebrating, as before.

**Acceptance criteria (T-E8-32)**
- Given 2 of 6 items ready, when the summary opens, then the card is one line with "Terminá de configurar tu tienda", "2 de 6" and a progress bar at 2 of 6, and its items are hidden behind "Ver pasos".
- Given the card expanded and 286 published products without a photo, when it is read, then that row says "(286)", names no product, and its "Cargar fotos" leads to `/admin/productos`; a done item shows its tick and no action.
- Given the banner omitted, when the card is expanded, then its row shows it omitted with "Volver a mostrar".

### UC-46 changes of T-E8-43 (2026-12-28, owner's review of the summary)

The card is now "Lista para abrir", under "Para hacer hoy". It starts with what the store cannot open without, worked out by the page from reads that already exist, so the API does not change:
- **Datos de la tienda completos:** WhatsApp, contact email, legal name, CUIT, VAT condition and legal address (UC-36). It names what is missing. Link: `/admin/datos-de-la-tienda`. It covers the guide's `WHATSAPP` and `EMAIL`, which are no longer rows of their own.
- **Costos de envío cargados:** at least one province has a cost; it says how many of the 24 do. Link: `/admin/envios`.
- **Mercado Pago configurado:** the checkout offers it and its card form has a public key (`GET /api/checkout/payment-providers`). The key is never shown. It has no link: the credentials live on the server.
- **Productos publicados:** at least one; it says how many. Link: `/admin/productos`.

The other four items of the guide follow, as before. "N de 8" counts them all. With nothing pending the card is gone (it was one line with the chibi celebrating), so an omitted item can be shown again only while something is pending. An item that cannot be read says so and counts as not ready.

**Acceptance criteria (T-E8-43)**
- Given a store without WhatsApp and CUIT, when the card is expanded, then "Datos de la tienda completos" names both and links to the store's data.
- Given Mercado Pago configured, when the card is expanded, then its row is done and the key is nowhere on the page.
- Given the shipping costs cannot be read, when the card is expanded, then that row says so.
- Given everything done or omitted, when the summary opens, then there is no card.

## UC-47 Screen help with the chibi (2026-11-25, owner's request: tips with the chibi as a guide, second part)

**Actor:** Administrator · **Module:** none (frontend only: static texts, nothing read or stored on the server) · **Stage:** E8

**Preconditions:** the administrator is signed in (UC-04).

**Main flow**
1. On any of the 15 screens of the back-office menu, a "?" button sits right after the screen's title.
2. The administrator presses it: a small card opens under it with the store's chibi (pose `guide`, mood `idle`), the screen's name and two or three short lines on how that screen works.
3. "Entendido", Escape, a press outside the card or pressing "?" again closes it.

**Business rules**
- The lines only say what the screen does, as its use cases define it; they promise nothing else.
- Static: the same lines for every administrator, in `esAdmin.ts`; nothing is remembered (the one-time tips are a later part).
- One card open at a time; it never covers the menu and fits a 320 px phone.

**Screens and lines**
- **Resumen** (UC-33): "Para hacer hoy" gathers what is waiting: paid orders to prepare, unresolved withdrawals, reviews to moderate. Every count is a link to its screen, already filtered. Pick the period to see its sales and how much they changed.
- **Pedidos** (UC-18): A paid order waits for you: "Preparar", then "Marcar como enviado" with the tracking number, and at the end "Marcar como entregado". Cancelling a paid order, you choose whether its stock comes back. Money is refunded from the MercadoPago or MODO panel.
- **Arrepentimientos** (UC-29): Every request comes with its procedure code and its order. "Fuera de término" is only a notice: you decide. Arrange the return (the store pays it), cancel the order, refund from the payment provider and mark it resolved.
- **Clientes** (UC-34): The registered customers, newest first; search by name or email. Open one to see their data and their orders.
- **Productos** (UC-06): Pick the sizes and colors: one variant per combination, each with its price. Photos are converted and resized by themselves. A hidden product is not shown in the store.
- **Categorías** (UC-05): Create, rename, reorder or deactivate categories. A category with products cannot be deleted: deactivate it. Each one has its size guide, shown on its products' pages.
- **Stock** (UC-07): Every active variant with its units; adjust by adding or subtracting, with a reason. Purchases take their units by themselves: adjust only what changes outside the store. The low-stock threshold is set in "Datos de la tienda".
- **Cupones** (UC-11): A coupon is a percentage or a fixed amount, with optional dates, maximum uses and minimum purchase. Deactivate it to pause it without losing its uses.
- **Reseñas** (UC-25): New reviews wait for your approval before showing in the store. Approving shows it and counts it in the average; rejecting hides it. If the customer edits it, it goes back to pending.
- **Portada** (UC-32): The characters banner of the home page: photo, title, text and button. Save your changes, check the preview, then publish. Hiding it takes it off the home page without deleting it.
- **Envíos** (UC-12): One cost per province; a province without a cost has no shipping. $0 is free shipping to that province. Free shipping from an amount compares with the subtotal after the discount.
- **Datos de la tienda** (UC-36): What you enter here shows in the store: WhatsApp, email, hours, address and networks. The announcement is the strip on top of the store; empty, it shows the free shipping. The low-stock threshold decides which variants the summary warns about.
- **Actividad** (UC-37): Every change made in the back office is written down here, newest first. Filter by type and date.

**Acceptance criteria**
- Given the Pedidos screen, when "?" is pressed, then a card with the chibi and the Pedidos lines opens under it, "?" reports it expanded, and "Entendido" closes it and gives the focus back to "?".
- Given the card open, when Escape is pressed or the page is pressed outside it, then it closes.
- Given each of the 15 screens of the menu, when it opens, then its title is followed by its own "?", named "Ayuda: {screen}", and the title keeps its name.

**Design notes**
- **Component:** `ScreenTitle` in `features/admin` renders the `h1` and `ScreenHelp`, the "?" (a 44 px ghost icon button, `aria-expanded`, `aria-controls`) and the card (a disclosure, not a dialog: the focus stays on "?" and Tab reaches the card next; absolutely placed under the title, `min(360px, 100vw - 32px)` wide). The chibi is `LazyChibi`, so its chunk loads only when a card opens.

## UC-50 Preview what is being edited (2026-12-24, owner's request)

**Actor:** Administrator · **Module:** none (frontend only: the endpoints of UC-05, UC-06, UC-07, UC-12 and UC-36, read as before) · **Stage:** E8

**Preconditions:** the administrator is signed in with the second factor (UC-04, UC-32).

**Main flow**
1. The administrator opens a product (UC-06) or "Datos de la tienda" (UC-36).
2. "Vista previa: así se vería publicado" shows what the store would show with what is on the form now, saved or not. It follows the typing.
3. The administrator picks the screen, "Celular" (360 px) or "Escritorio" (1280 px), and for a product what to see: "Ficha" (the product's page) or "Tarjeta" (its card in the listing).

**Business rules**
- **The same components and styles as the store**, never a copy, so the preview cannot drift from it.
- **A product's page** shows the gallery with the size tables last and "Ver tabla de talles", the sizes without stock struck through, the price, the description and the shipping calculator. As in the store, only active variants with a price are for sale; their stock is the current one (UC-07).
- **The state is always said**: "Publicado" or "Oculto" and, when hidden, that shoppers do not see it yet. Published with unsaved changes, that shoppers see what was last saved. An inactive category is said too, since its products are not listed.
- **The store's data** shows the footer with the seller data and the official links, and "Contactanos". A value the store would not accept as typed (an incomplete CUIT or WhatsApp, a link without `http`) is left out and named. The server still checks every rule on saving.
- **What is typed goes nowhere.** No public route or endpoint shows a hidden product or a draft: the preview lives in the page's memory, inside the signed-in back office. In it, "Agregar al carrito", the links, sharing and the visit statistics do nothing.
- **Not shown:** the "Nuevo" mark (the back office does not read the date), sizes and colors typed but not generated yet, photos before they upload, the store's header and footer around a product, "Completá tu look" and "Vistos recientemente", the texts that are in the code, and the emails.

**Acceptance criteria**
- Given a hidden product, when its page opens, then the preview shows it as published, with "Oculto" and "Los clientes todavía no lo ven.".
- Given a name, description or price being typed, when it changes, then the preview shows it without saving, and nothing is sent to the server.
- Given a variant without stock, when previewed, then its size is struck through as in the store; a variant inactive or without a price does not appear.
- Given a preview, when "Agregar al carrito" or a link in it is pressed, then nothing is added, sent or opened.
- Given a phone, when "Vista previa" is pressed, then it fills the screen, and Escape, back or "Cerrar la vista previa" return to the form with what was typed.
- Given a CUIT with 9 digits, when typed, then the preview leaves it out and names it as incomplete.

**Design notes**
- `ProductDetailView`, `ProductCard`, `SiteFooter` and `ContactSection` are drawn with a React portal into an empty same-origin `<iframe srcdoc>`, so the store's media queries answer to 360 or 1280 px and not to the back office's window; the app's stylesheets are copied into it. It is scaled down to fit. The production CSP allows it unchanged.
- `toPreviewProduct.ts` and `toPreviewContact.ts` turn the form into the shapes of the public API. `PreviewMode` (a context in `features/catalog`) turns off the cart, the statistics, sharing and prefetching. The preview is in the back office's chunks: shoppers do not download it.

---

## UC-51 Manage the administrators (2026-12-30, owner's request)

**Actor:** Administrator; invited person (accepts the invitation) · **Module:** `accounts` · **Stage:** E8

**Preconditions:** the administrator is signed in (UC-04).

**Main flow**
1. The administrator opens "Administradores" and sees who can enter the back office and in which state.
2. It types the name and the email of the new person, its own password and a code of its authenticator app.
3. The system creates the account as invited and sends that person an email with a link.
4. The person opens the link and chooses a password.
5. The person signs in (UC-04), enrolls an authenticator app and reaches the back office.

**Alternative flows**
- **Resend:** a new email with a new link; the earlier one stops working.
- **Cancel an invitation:** the link stops working and the place is free again.
- **Disable an administrator:** it is signed out everywhere and can no longer enter.
- **Bring a disabled administrator back:** it is invited again, from the list, and chooses a password and enrolls an app again.
- The email belongs to a customer: the back office says so and creates nothing.
- The email belongs to an administrator, in any state: the back office says so and creates nothing; a disabled one is invited again from the list.
- There are already 3: the back office says so and creates nothing.
- Link expired, already used or invented: one same answer for the three, which says to ask for another invitation.

**Business rules**
- **States:** `INVITED` (has not chosen a password yet), `ACTIVE` and `DISABLED`. Only `ACTIVE` enters.
- **At most 3**, counting invited and active ones. A disabled one takes no place.
- **Same permissions for all.** Any administrator can invite and can disable any other, the first one included. Nobody can disable itself, so there is always one active administrator, also when two disable each other at the same moment: one of the two is refused.
- **What an administrator can do to another is only this:** invite, resend, cancel and disable. It cannot change its name, email or password, nor see its password or its second factor. The database enforces it too.
- **Inviting, resending, cancelling and disabling ask for the password and a code** of the administrator that acts. As in the change of password (UC-04), a wrong one does not count toward the lock of the sign-in; a rate limit does that work.
- **The link** works once and for 24 hours from the sending. Only its SHA-256 is stored. The email carries the link and never a password.
- **Accepting only activates** an account created from the back office. No public route creates an administrator. It does not sign in: the person then signs in and enrolls the second factor.
- **Disabling** ends its sessions, deletes its second factor and recovery codes, and replaces its password with a random one nobody knows. The row stays, so "Actividad" and the stock history keep showing its name.
- **Cancelling** deletes the account when the person never entered, so the email is free again (a mistyped one may be a customer's). A disabled administrator invited again goes back to disabled.
- An administrator's email, disabled included, cannot be used for a customer account.
- **The emails of the sales** keep going to `NOTIFICATIONS_ADMIN_EMAIL` only, whoever the administrators are.
- **Nobody left who can enter:** the rescue is done on the server, over the database (runbook, section 6).

**Acceptance criteria**
- Given a signed-in administrator, when it invites a person with its password and a valid code, then the account is invited, one email is queued, and "Actividad" records it with the name of who did it.
- Given the link, when the person chooses a valid password, then the account is active and the next sign-in asks to enroll an authenticator app.
- Given a link that expired, was used or was invented, when a password is sent, then the three answers are identical and nothing changes.
- Given an invitation sent again, when the first link is opened, then it no longer works.
- Given 3 administrators between invited and active, when another is invited, then it is refused and nothing is created; also when two invitations compete for the last place.
- Given the email of a customer, when it is invited, then the back office says so, and the customer's account does not change.
- Given a wrong password or a wrong or used code, when inviting, resending, cancelling or disabling, then nothing changes and the message says which one it was.
- Given two active administrators, when one disables the other, then the open sessions of the other stop working at once, it cannot sign in, and "Actividad" keeps its name.
- Given two active administrators that disable each other at the same moment, when both requests end, then exactly one is active.
- Given an administrator, when it tries to disable itself, then it is refused.
- Given an administrator locked by failed attempts, when another signs in, then it gets in and works.
- Given a customer or a visitor, when it calls the endpoints of the list, then it gets `403` or `401`.
- Given any answer of these endpoints, then it has no password hash, second-factor secret, code or token.
- Given the administrator that existed before this change, when the migration runs, then it is active and its id, email, password and second factor are the same.

**Design notes**
- **Endpoints**

  | Endpoint | Body | Right | Refused |
  |---|---|---|---|
  | `GET /api/admin/administrators` | – | `200` `{administrators: [{id, name, email, state, you}], limit}` | – |
  | `POST /api/admin/administrators` | `{name, email, currentPassword, code}` | `201` `{id}` | `409` `EMAIL_OF_A_CUSTOMER`, `EMAIL_OF_AN_ADMINISTRATOR`, `LIMIT_REACHED` |
  | `POST /api/admin/administrators/{id}/invitation` | `{currentPassword, code}` | `204` (resends, or invites a disabled one again) | `409` `ALREADY_ACTIVE`, `LIMIT_REACHED` |
  | `POST /api/admin/administrators/{id}/invitation/cancellation` | `{currentPassword, code}` | `204` | `409` `NOT_INVITED` |
  | `POST /api/admin/administrators/{id}/deactivation` | `{currentPassword, code}` | `204` | `409` `NOT_ACTIVE`, `OWN_ACCOUNT` |
  | `POST /api/admin/auth/invitation` (public) | `{token, password}` | `204` | `410` `INVALID_LINK`; `422` `PASSWORD_TOO_SHORT` or `PASSWORD_TOO_LONG`, and the link stays unused |

  The four writes also answer `403` `WRONG_PASSWORD` or `INVALID_CODE`, `423` with `lockedUntil` and `404` for an unknown id. The code is checked last, so a refusal that can be known before never spends it; a refusal found when writing (two changes at once) does.
- **The token stays out of the logs:** the email links to `/admin/invitacion#<token>`. A fragment never reaches a server, and the page sends it in the body of a `POST`. The page is `noindex` with `Referrer-Policy: no-referrer`, and removes the fragment from the address bar. The token is minted when the email is sent and is never in the outbox, an event, an exception or an error body.
- **Schema (V51):** `app_user.admin_state` and `app_user.admin_slot` (1 to 3, unique, only for invited and active ones): the unique slot is the limit of 3, also with simultaneous requests. It replaces the index that allowed a single administrator. The purpose `ADMIN_INVITATION` in `user_token` and the type `ADMIN_INVITATION` in `email_outbox`.
- **Row Level Security (V51):** `ADMIN` reads the rows of administrators, inserts only invited ones, and updates another administrator only to disable it or invite it (the update guard refuses anything else, and refuses it when the actor is not active). `SYSTEM` activates an invited one only in the transaction that uses its token. A customer still reads and writes its own row only. `SYSTEM` creates an administrator only in a store that has none, in any state. When the state changes to invited or disabled, a trigger deletes the links and the recovery codes in the same transaction; counting failed sign-ins changes no state, so it never spoils an invitation. Resending changes no state either: the service revokes the earlier links through a database function that only an active administrator may use. `ADMIN` needs no access to those tables.
- **Simultaneous changes:** each write locks the rows of all the administrators in the order of their id and checks the actor again after that.
- **Per-request check:** the port `platform.security.ActiveAdministrators`, implemented by `accounts`, runs in the security chain for every request whose session is an administrator's. Not active: the session ends and the request goes on as a visitor, so the back office answers `401`. Ending the sessions when disabling is not enough on its own: a sign-in halfway through would open one just after.
- **Rate limits (RNF-22):** `admin-invitation` (10 per 15 minutes per IP, for accepting; its own bucket, not the sign-in's) and `admin-administrators` (10 per 15 minutes per user, for the four writes).
- **Back office:** "Administradores" (`/admin/administradores`), in the "Tienda" group. Under the name of who is signed in, the menu says "Administrador".
