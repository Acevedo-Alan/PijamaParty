# Pijama Party Santa Fe: Custom E-commerce Platform

> A full-stack online store for a sleepwear business in Santa Fe, Argentina. It replaces a hosted Treinta store with a custom platform the business owns. I designed it, specified it and built it alone, from the first spec to a production-ready Docker stack.

**Role:** Solo developer (requirements, architecture, backend, frontend, testing, DevOps)
**Timeline:** October to November 2026 (about 6 weeks, 368 commits)
**Repository:** https://github.com/Acevedo-Alan/PijamaParty

---

## At a glance

| | |
|---|---|
| **Backend** | Java 21 · Spring Boot · Spring Security · Spring Modulith · PostgreSQL · Flyway |
| **Frontend** | React 19 · TypeScript (strict) · Vite · TanStack Query · Tailwind CSS 4 · Radix UI |
| **Infrastructure** | Docker Compose · Caddy (HTTPS, CSP, HSTS) · one 4 GB server |
| **Integrations** | MercadoPago (Orders API + webhooks) · Resend (email) · Google / Facebook OAuth2 |
| **Testing** | JUnit 5 · Testcontainers · ArchUnit · Vitest · Playwright · k6 · Lighthouse · sqlmap |
| **Size** | ~53k lines of Java + ~81k lines of Java tests · ~60k lines of TypeScript · 46 Flyway migrations |
| **Tests** | ~3,000 backend tests · ~930 frontend tests · Playwright end-to-end flows |

---

## The problem

The business sold through Treinta, a hosted store builder. Treinta gave it no control over the checkout, promotions, stock or customer data, and it could not support the brand's design. The business needed:

- A **mobile-first store** in Spanish, with prices in Argentine pesos and the legal requirements of Argentine e-commerce, such as the "botón de arrepentimiento" (the button that lets a buyer withdraw from a purchase).
- **Reliable payments** through MercadoPago, with no double charges and no lost orders.
- **Stock that never oversells**, even when two people buy the last unit at the same moment.
- A **back office that works on a phone**, for products, stock, orders, coupons, reviews and customers.
- **Low running costs:** one small server and fewer than 20 orders per day.

## What I built

### Storefront (customers)
- Catalog with categories, filters, sorting and full-text search
- Product pages with size and color variants and live stock
- Cart with coupon codes and automatic discount rules
- 3-step checkout: guest or signed in, with prefilled addresses and shipping cost by zone
- MercadoPago payment, confirmation email and order tracking link
- Customer accounts: email/password, Google or Facebook sign-in, address book, order history, reviews
- Privacy tools: download my data, delete my account
- Withdrawal button, as required by Argentine consumer law
- SEO: structured data, sitemap, link previews for products, Lighthouse-audited performance

### Back office (store owner)
- Business summary dashboard
- Product, variant, image and category management, with image processing through libvips
- Stock screen with movement history and low-stock alerts
- Order management with a state machine, search and packing slips
- Coupons, automatic promotions, review moderation
- Customer profiles, store settings and an audit log of every admin change
- Two-factor authentication (TOTP) for the administrator
- Designed for both phone and desktop

---

## Architecture

**Modular monolith with hexagonal architecture (ports and adapters) inside each module, light Domain-Driven Design and a CQRS-lite read side.**

I chose this over microservices on purpose. One developer and one 4 GB server can't justify the operational cost of microservices. This design keeps one deployable and real database transactions, and tests enforce the module boundaries. Any module could be extracted later, because its `api` package is already its contract.

```
14 modules: catalog · inventory · cart · promotions · shipping · ordering · payments
            notifications · accounts · reviews · settings · activity · backoffice · platform

Inside each module:
  api/          public contract (interfaces, DTO records, events)
  domain/       pure Java: aggregates, value objects, invariants
  application/  one class per use case + its ports
  adapter/in    REST controllers, webhooks, schedulers
  adapter/out   persistence, MercadoPago, Resend, image storage
```

**Rules enforced by the build:**
- **Spring Modulith** fails the build on cyclic module dependencies or on access to another module's internals.
- **ArchUnit** keeps the domain free of Spring, JPA and Jackson, forbids field injection and forbids `Instant.now()` in business code (a `Clock` is injected instead, so time-based rules can be tested).
- Cross-module reactions go through **domain events** stored in PostgreSQL and delivered at least once, with idempotent handlers. A test rejects any event that carries personal data.
- When two modules need each other, the composition lives in a `backoffice` module that nothing depends on, or the dependency is inverted through a port.

**Patterns used:** aggregates with invariants (`Order`, `Cart`, `StockLevel`, `Coupon`), value objects (`Money` in integer cents, `Sku`, `Email`), strategies (`DiscountRule`, `ShippingCostCalculator`, `PaymentGateway`), an order state machine, an anti-corruption layer for MercadoPago and Resend, a transactional outbox for emails, and idempotent receivers.

**Modern Java 21:** records, sealed interfaces for use-case results (the compiler checks that every outcome is handled), pattern-matching `switch` to turn results into HTTP responses, and text blocks for SQL. Expected business failures (`OutOfStock`, `CouponExpired`) are typed results, not exceptions.

---

## Security and reliability highlights

| Concern | How it's handled |
|---|---|
| **Data isolation** | PostgreSQL **Row Level Security** on every table with customer data. Every transaction sets the actor (anonymous, customer, admin, system) and SHA-256 token hashes. The app's database role is neither table owner nor `BYPASSRLS`. Each policy is tested with customer A, customer B, guest, admin and system. |
| **SQL injection** | Only parameterized SQL; sort columns come from enums. Gates: find-sec-bugs, custom **Semgrep** rules and an automated **sqlmap** scan of every public and admin endpoint. |
| **Idempotency** | Checkout requires an `Idempotency-Key`. Webhooks, stock movements, order transitions and emails are deduplicated by PostgreSQL unique constraints. |
| **Overselling** | Stock reservations, with concurrency tests on the last unit against a real PostgreSQL. |
| **Payments** | MercadoPago webhooks are verified by signature and processed idempotently. A repeated or rejected payment is covered by end-to-end tests. |
| **Abuse and overload** | Rate limiting in the app (Bucket4j, `429` + `Retry-After`). Bounded pools that return `503` + `Retry-After` when saturated, checked with a k6 load test. |
| **Privacy** | No personal data in logs, events or analytics. Customers can export or delete their data. |
| **Web security** | Strict CSP and HSTS in Caddy, CSRF protection, sessions stored in the database, hashed tokens, admin 2FA, secret scanning with gitleaks and dependency scanning with OWASP Dependency-Check. |
| **Errors** | `application/problem+json` everywhere, documented in OpenAPI. |

---

## Engineering process: spec-driven development

Every feature started as a written spec before any code:

1. **Specs** (Spanish, for the business): use cases with Given / When / Then acceptance criteria, plus cross-cutting requirements for idempotency, RLS, legal rules, SEO and accessibility.
2. **Use cases** (English, for implementation): 45+ use cases across 9 stages (E0 to E8).
3. **Tasks:** about 225 small tasks, each linked to a use case (`T-E3-14` → `UC-13`).
4. **Implementation:** one task at a time, with Conventional Commits that cite the task (`feat(UC-03): ...`).
5. **Verification:** every acceptance criterion has a test. When behavior had to change, I updated the spec first, then the code.

I also used AI-assisted development (Claude Code) inside this workflow, with repository rules, custom subagents for architecture, security and UI reviews, and a skill that scaffolds a new use case. The specs and tests kept the generated code inside the agreed design.

## Testing strategy

| Level | Tooling |
|---|---|
| Domain unit tests (no Spring) | JUnit 5, AssertJ |
| Use-case tests with in-memory fakes | JUnit 5 |
| **Contract tests:** one abstract test per port, run against both the fake and the real adapter | JUnit 5 + Testcontainers |
| Persistence, RLS policies and concurrency | Testcontainers PostgreSQL |
| Web slices: validation, problem+json, rate limits | MockMvc |
| Architecture | ArchUnit, Spring Modulith |
| Frontend components | Vitest, Testing Library |
| End to end: guest purchase, last unit, rejected payment, repeated webhook, coupons, admin flows | Playwright with MercadoPago and Resend stubs |
| Performance, SEO, security headers | Lighthouse against the production Caddy image |
| Load | k6 |
| Security | sqlmap, Semgrep, find-sec-bugs, gitleaks, Dependency-Check |

---

## What I learned

- **Matching architecture to scale:** a modular monolith gave me clear boundaries without the cost of distributed systems, and the build enforces those boundaries.
- **Defense in depth for data:** Row Level Security limits the damage of a logic bug in the app, but it does not stop SQL injection, because any role can call `set_config`. Parameterized queries and static analysis cover that risk.
- **Payments are a distributed-systems problem:** idempotency keys, at-least-once events and webhook deduplication are what make "never charge twice" true.
- **Specs before code:** writing acceptance criteria first made scope changes explicit and kept a large codebase consistent while one person built it.

---

## CV / résumé entries

### Short version (one line)
**Pijama Party Santa Fe: E-commerce platform** · Java 21, Spring Boot, PostgreSQL, React, TypeScript, Docker
Built alone a full-stack store with MercadoPago payments, a back office and Row Level Security, replacing a hosted Treinta store.

### Standard version (bullets)
**Full-Stack Developer · Pijama Party Santa Fe (freelance) · Oct 2026 – Nov 2026**
- Designed and built alone a custom e-commerce platform (Java 21 / Spring Boot / PostgreSQL / React + TypeScript) to replace a hosted store, covering catalog, cart, coupons, checkout, MercadoPago payments, customer accounts and a back office that works on a phone.
- Built a **modular monolith with hexagonal architecture** (14 modules), with module and layer boundaries enforced in the build by Spring Modulith and ArchUnit.
- Added **PostgreSQL Row Level Security** with a security context per transaction, and tested every policy for each actor type.
- Made payments and stock **idempotent and safe under concurrency** (idempotency keys, webhook deduplication, transactional outbox, stock reservations), so the store never charges twice or oversells.
- Wrote **~4,000 automated tests**: unit, contract tests with Testcontainers, architecture, Playwright end to end, k6 load, Lighthouse and an automated sqlmap scan.
- Hardened the app against the OWASP Top 10 risks: strict CSP, rate limiting, 2FA, hashed tokens, and Semgrep, find-sec-bugs, gitleaks and dependency scanning.
- Followed a **spec-driven process**: 45+ use cases with acceptance criteria and about 225 tasks, each traced to commits.
- Packaged the stack with Docker Compose and Caddy (automatic HTTPS) for one low-cost server.

### Spanish version (for Argentine job applications)
**Desarrollador Full-Stack · Pijama Party Santa Fe (freelance) · oct. 2026 – nov. 2026**
- Diseñé y desarrollé solo una tienda online a medida (Java 21 / Spring Boot / PostgreSQL / React + TypeScript) que reemplaza una tienda de Treinta: catálogo, carrito, cupones, checkout, pagos con MercadoPago, cuentas de cliente y un panel de administración que funciona en el celular.
- Arquitectura de monolito modular con arquitectura hexagonal (14 módulos), con límites verificados en el build por Spring Modulith y ArchUnit.
- Row Level Security en PostgreSQL, con contexto de seguridad por transacción y tests por cada tipo de usuario.
- Pagos y stock idempotentes y seguros ante concurrencia: sin cobros dobles ni sobreventa.
- Unos 4.000 tests automatizados: unitarios, de contrato con Testcontainers, de arquitectura, end-to-end con Playwright, de carga con k6, Lighthouse y un escaneo de SQL injection con sqlmap.
- Desarrollo guiado por specs: más de 45 casos de uso con criterios de aceptación y unas 225 tareas trazadas a commits.

---

## Portfolio card (short blurb)

> **Pijama Party Santa Fe**: a custom e-commerce platform for an Argentine sleepwear brand. A modular monolith in Java 21 and Spring Boot with hexagonal architecture, PostgreSQL Row Level Security, idempotent MercadoPago payments and a React + TypeScript storefront designed for phones. It has about 4,000 automated tests, from unit tests to Playwright, k6 and an automated SQL-injection scan.
>
> `Java 21` `Spring Boot` `PostgreSQL` `React` `TypeScript` `Docker` `MercadoPago` `Playwright`

## Interview talking points

1. **"Why not microservices?"** One developer, one 4 GB server, under 20 orders a day. A modular monolith gives real transactions and simple operations, and Spring Modulith keeps the boundaries as strict as separate services would.
2. **"How do you prevent double charges?"** The checkout has an idempotency key with a PostgreSQL unique constraint, the webhook receiver is idempotent, events are delivered at least once to idempotent handlers, and end-to-end tests send repeated webhooks.
3. **"How do you protect customer data?"** Row Level Security closes everything by default, the app's database role can't bypass it, tokens are stored as hashes, logs and events carry no personal data, and customers can export or delete their data.
4. **"How do you keep a large codebase consistent alone?"** Specs first, one task at a time, architecture rules that fail the build, and contract tests that make fakes and real adapters behave the same.

---

<!-- Add before publishing: screenshots (phone + desktop: home, product, cart, checkout, back office),
     a live demo link if the store is deployed, and a short architecture diagram. -->
