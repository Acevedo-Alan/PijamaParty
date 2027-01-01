# Operations runbook

**Status:** Draft (T-E6-08, 2026-11-07) · **Audience:** whoever operates the server · **Owner's guide:** `docs/operations/GUIA-BACKOFFICE.md` (Spanish)

This runbook documents what the repository contains today. Steps that depend on work not done yet are listed in
[Gaps](#gaps-to-close) instead of being invented; each one names the task that closes it. Commands run from the
repository root on the server, with `deploy/secrets/` filled (see `deploy/secrets/README.md`) and `.env` set.

`COMPOSE` below stands for `docker compose -f deploy/docker-compose.yml --env-file .env --env-file deploy/state/image-tag.env`
(the second file, written by `deploy/deploy.sh`, says which image tag runs; see section 4).

## 1. The stack

One server (8 GB RAM, 2 vCPU; section 12), four containers (`deploy/docker-compose.yml`):

| Service | What it does | Notes |
|---|---|---|
| `caddy` | HTTPS, static storefront, product photos, proxy to the API | The only service with published ports (80, 443). Fixed address `172.30.0.10`, the only proxy the API trusts for `X-Forwarded-For`. |
| `api` | Spring Boot, profile `prod` | No ports. Reads the Docker secrets as files. Photos in the `uploads` volume. |
| `db` | PostgreSQL 17 | On the internal `data` network only. Data in the `db-data` volume. |
| `migrate` | Flyway, one shot, as `tienda_owner` | Runs before `api` starts; the API never holds the owner credentials. |

Volumes: `db-data` (the database), `uploads` (product photos), `caddy-data` (certificates; losing it only means
Caddy asks for new ones), `caddy-config`.

Database roles (`deploy/db/init/01-roles.sh`, created once, when `db-data` is empty): `tienda_owner` (migrations),
`tienda_app` (the API; no DDL, no `BYPASSRLS`), `tienda_backup` (read-only, for `pg_dump`). Changing a password file
later does **not** change the role: use `ALTER ROLE`.

## 2. Start, stop, restart

```
$COMPOSE up -d --no-build --wait     # start everything with the images already loaded; waits for the health checks
$COMPOSE ps                          # state of each service
$COMPOSE restart api                 # restart one service (caddy, api, db)
$COMPOSE stop                        # stop all; data stays in the volumes
$COMPOSE down                        # remove the containers; volumes stay. Never add -v: it deletes the data
```

`restart: unless-stopped` brings every service back after a reboot of the server or of Docker.

## 3. Health and logs

- Health: `GET https://DOMAIN/api/health`. The storefront's home page answers from Caddy even if the API is down.
- Logs: `$COMPOSE logs --tail=200 api` (add `-f` to follow; same for `caddy` and `db`). Each container keeps 5 files
  of 10 MB (json-file driver), so the disk cannot fill with logs.
- Logs and the database log carry no personal data by design (R-05): no email, national ID or address. If you find
  one, it is a bug; report it.
- The API answers `503` with `Retry-After` when its pools are saturated and `429` with `Retry-After` on rate limits.
  A burst of either is load or abuse, not a crash.

## 4. Deploy a new version

The server does not build anything (it has 2 GB; section 12). The images are built on **your PC** (Windows, Git Bash,
Docker Desktop running), tagged with the first 12 characters of the commit hash, sent over SSH and started on the server.

**One-time setup**
- On the PC: copy `deploy/ship.env.example` to `deploy/ship.env` (git-ignored) and set `SHIP_HOST` (the server's
  address, or a `Host` alias of `~/.ssh/config`), `SHIP_USER` (`deploy`), `SHIP_PORT` (`5688`; 22 when empty), `SHIP_DIR` (the
  repository's folder on the server) and, if you use analytics, the two `VITE_` ids (they
  are build-time values: the server's `.env` does not carry them).
- On the server (section 13): the SSH user can run `docker` (member of the `docker` group) and the repository is cloned in
  `SHIP_DIR` with `.env` and `deploy/secrets/` filled. The key login works without a password (`SHIP_SSH="ssh -o BatchMode=yes"`).

**Each deploy**
1. Commit and `git push` (the server pulls the same commit: its compose file, scripts and maintenance
   page must match the images).
2. On the PC, from the repository: `deploy/ship.sh`. It refuses uncommitted changes to tracked files; builds
   `pijamaparty/api`, `pijamaparty/caddy` and `pijamaparty/migrate` for `linux/amd64`; checks each image's architecture and
   that every non-empty `VITE_` value is inside the built site (it stops otherwise); sends them with
   `docker save | gzip | ssh | docker load` (about 450 MB per deploy: the layers do not shrink, `docker load` always receives them all);
   and runs `deploy/deploy.sh --tag <tag>` on the server. `--no-deploy` stops after the load; `--no-send` only builds.
3. `deploy/deploy.sh` on the server (it can also be run by hand: `deploy/deploy.sh --tag <tag>`): checks `.env`, the secret
   files and the working tree, pulls the code (`git pull --ff-only`; `--no-pull` skips it), requires that the three images of
   the tag exist and are for this machine's architecture and that the tag is the checked-out commit, takes a `pg_dump` into
   `deploy/backups/` (the last 5 are kept), turns maintenance mode on, starts everything with `up -d --no-build --wait`
   (`migrate` runs Flyway first, then `api`, then `caddy`), turns maintenance mode off and checks `GET /api/health` through
   Caddy. It records the tag in `deploy/state/image-tag.env` (the previous one in `image-tag.previous`) and removes the images
   of older tags: the current and the previous ones stay. `--check` only verifies that everything is in place.

If a step fails **before** maintenance mode (no images, a dirty tree, a failed dump) nothing changed. If it fails after, it
**leaves maintenance mode on**, prints the last lines of the `migrate` and `api` logs, the previous commit and the backup
file, and does not roll back by itself (Flyway may already have changed the schema). Fix it and run it again, or go back.

**Going back to the previous version:** `deploy/rollback.sh` (or `deploy/rollback.sh <tag>` for another tag still on the
server; `docker image ls pijamaparty/api` lists them). It does not build, migrate or touch the code or the database: maintenance
on, `api` and `caddy` restarted with the other tag, health check, maintenance off. Running it again goes forward again. It
**refuses when the Flyway migrations differ** between the two commits, since the older code may not work with the newer
schema; if the migration is backward compatible (only adds), `--force` overrides it. Otherwise: `deploy/deploy.sh` of a fixed
commit, or the pre-deploy dump with the restore of section 11. After a rollback the checkout is still at the newer commit: before
the next deploy fix it forward, do not `git reset`.

Schema changes only come through Flyway migrations; never edit the database by hand to "fix" a version.

## 5. Maintenance mode

While the file `deploy/maintenance/maintenance.on` exists, Caddy answers every page with the maintenance page (`503`,
`Retry-After`) and `/api/*` with a problem+json `503` (RNF-31.7). Caddy also shows the page by itself when the API
cannot answer a page (`502`, `503`, `504`).

```
touch deploy/maintenance/maintenance.on     # on
rm deploy/maintenance/maintenance.on        # off
```

The deploy script turns it on and off by itself; around a restore (T-E6-04) do it by hand.

## 6. Secrets and configuration

- One file per secret in `deploy/secrets/` (never committed); the table in `deploy/secrets/README.md` says what each
  one is and where to get it. Non-secret settings are in `.env` (`.env.example` documents each).
- Rotating a secret: change the file, then `$COMPOSE up -d --force-recreate api` (the `api` reads secrets at start).
  Exceptions: the role passwords (`ALTER ROLE`, see section 1) and `SECOND_FACTOR_KEY` (never change it once an
  administrator enrolled: every one of them would have to enrol again, see section 8).
- `ADMIN_INITIAL_PASSWORD` is used only at the first start. Afterwards overwrite the file with a random value; it
  never changes the administrator's password.
- `ADMIN_RESET_SECOND_FACTOR` and `ADMIN_RESET_SECOND_FACTOR_EMAIL` (both in `.env`) are for one start only, to reset the
  second factor of one administrator (section 8). Left on, they delete it again at every start.
- `MERCADOPAGO_STATEMENT_DESCRIPTOR` (`.env`, T-E3-41) is the store's name on the buyer's card statement, 23 characters at
  most (the `api` does not start with more); `PIJAMAPARTY` when it is not set, and nothing is sent when it is set empty.
- `MERCADOPAGO_ACCOUNT_BUTTON_ENABLED` (`.env`, T-E3-44) stays off (the default) until the store has the button to pay with
  the MercadoPago account: on, a buyer stopped by MercadoPago's security review is already told to use it.
- MODO is off unless `MODO_ENABLED=true`; Google and Facebook sign-in are each off while their client id is empty.
- Analytics ids (`VITE_GA4_MEASUREMENT_ID`, `VITE_META_PIXEL_ID`) are read **when the image is built**: changing them
  needs a new build with `deploy/ship.sh` (the values come from `deploy/ship.env` on the PC).

## 7. Payments and email (what to check when an order looks wrong)

- **An order waits for payment** (`AWAITING_PAYMENT`): the stock is reserved for 30 minutes. The buyer can retry from
  the tracking link; after the reservation the order expires and the units go back on sale. Nothing to do.
- **A paid order does not move to "pagado"**: MercadoPago's webhook did not arrive or was refused. The endpoint is
  `https://DOMAIN/api/payments/mercadopago/webhook` (event "Order (Mercado Pago)", and "Chargebacks" for the chargeback
  alerts of T-E3-42: it arrives as `type=order` too) and it is signed with `MERCADOPAGO_WEBHOOK_SECRET`; a wrong secret makes
  every notification fail with `401` (look for them in the `api` and `caddy` logs). Fix the secret, then resend the notification from the MercadoPago panel.
- **Payment approved after the order expired or was cancelled**: the order detail shows an alert. Refund from the
  MercadoPago panel (there is no refund button in the back office yet).
- **Why a card was refused** (T-E3-40): the order detail lists each attempt with its reason. An attempt MercadoPago refused
  before creating its order (a timeout, the store's credentials) is only in the `api` log. `HIGH_RISK` is MercadoPago's
  security review, not a fault of the store.
- **Chargeback, refund, second payment or another amount** (T-E3-42): the order detail shows an alert, and "Para hacer hoy" the
  urgent ones of the last 30 days. Nothing changes the order or the stock: that is the administrator's decision.
- **Rolling back to a version before T-E3-40** (`deploy/rollback.sh --force`, with V52 in place): it works, V52 only adds and
  that version keeps recording its notifications (without the reason and the amount). Leave V52 there. Only if the table must
  be as before, with the `api` stopped and a backup taken, as `tienda_owner` and in one transaction (tested by
  `PaymentEventReasonMigrationTest`; it loses the reasons and the amounts):

  ```sql
  DROP INDEX payment_event_order_number_idx;
  INSERT INTO payment_event (provider, external_payment_id, status, order_number, received_at)
  SELECT provider, external_payment_id, 'OTHER', order_number, min(received_at) FROM payment_event
  WHERE status IN ('PARTIALLY_REFUNDED', 'REFUNDED', 'CHARGED_BACK')
  GROUP BY provider, external_payment_id, order_number
  ON CONFLICT (provider, external_payment_id, status) DO NOTHING;
  DELETE FROM payment_event WHERE status IN ('PARTIALLY_REFUNDED', 'REFUNDED', 'CHARGED_BACK');
  ALTER TABLE payment_event
      DROP CONSTRAINT payment_event_reason_ck,
      DROP CONSTRAINT payment_event_amount_cents_ck,
      DROP CONSTRAINT payment_event_status_ck,
      ADD CONSTRAINT payment_event_status_ck CHECK (status IN ('APPROVED', 'REJECTED', 'PENDING', 'OTHER')),
      DROP COLUMN reason,
      DROP COLUMN amount_cents;
  DELETE FROM flyway_schema_history WHERE version = '52';
  ```

- **Emails** go through an outbox, sent every minute with retries at 1, 5, 15 and 60 minutes, up to 5 attempts. If
  `RESEND_API_KEY` or `MAIL_FROM` is wrong, emails wait in the outbox and end as `FAILED`; the order detail then
  tells the owner to call the buyer. Fix the configuration and recreate `api`; failed emails are not resent on their
  own. Bounces and complaints arrive at `https://DOMAIN/api/mail/webhook` (secret `RESEND_WEBHOOK_SECRET`) and mark
  the order with an alert.

## 8. The administrators

- **Change the password** (T-E1-25): in the back office, "Seguridad" (`/admin/seguridad`). It asks for the current
  password, the new one twice (12 characters at least, 72 bytes at most) and a code of the authenticator app or a
  recovery code. The session that changes it stays open and every other one ends; "Actividad" records it. Do it right
  after the first sign-in, so the value of `ADMIN_INITIAL_PASSWORD` stops working. It allows 5 attempts per 15 minutes.
  Rolling back to a version before T-E1-25 (`deploy/rollback.sh --force`) works with V47 in place and
  keeps the new password, but once a change is recorded "Actividad" fails there: that version does not know the action.
- **Who can enter** (UC-51, T-E8-58): up to 3 administrators, counting the invited ones, all with the same permissions.
  "Administradores" (`/admin/administradores`) lists them and invites, resends, cancels and disables; each change asks for
  the password and a code of who makes it. The invited person gets an email with a link that works once, for 24 hours,
  chooses its password and enrols its own authenticator app. The link is `PUBLIC_URL/admin/invitacion#TOKEN`
  (`PUBLIC_URL` is `https://DOMAIN`, set by the compose file); the token never reaches the logs.
- **Any administrator can disable any other**, the first one included: there is no owner above the rest, so invite only
  somebody you would trust with the whole store. Disabling ends its sessions at once, deletes its second factor and its
  recovery codes and replaces its password; its row and its name in "Actividad" stay. Nobody can disable itself, and
  the database keeps at least one active administrator, also when two disable each other at the same moment. Somebody
  disabled by mistake is invited again from the list.
- **Forgot the password, with another administrator active**: the other one disables the account and invites it again.
  The person chooses a new password and enrols its app again. Nothing to do on the server.
- **Forgot the password, and nobody else can enter**: the screen above needs the current one and the store's
  "¿Olvidaste tu contraseña?" is for customers only. The access is recovered through the database, below.
- **Account locked**: after 5 wrong passwords the account is locked; the sign-in screen says until when (UC-04). The
  lock of one never stops the others.
- **Lost the phone and the recovery codes**: another active administrator disables the account and invites it again. With
  nobody else, in `.env` set `ADMIN_RESET_SECOND_FACTOR=true` and `ADMIN_RESET_SECOND_FACTOR_EMAIL` to the email of who
  lost them, run `$COMPOSE up -d --force-recreate api`, sign in (the back office offers to enrol the second factor again
  and shows new recovery codes), then set the first back to `false`, empty the second and recreate `api` again. The email
  may stay empty while a single one is active; with more, nothing is deleted without it. In every
  case the API starts, and its log says what it did (never with the email). The reset does not lift a lock: wait for it
  to end.
- **Sessions** last 60 minutes, and end at the next request of an administrator that was disabled.
- **The notices of paid orders** go to `NOTIFICATIONS_ADMIN_EMAIL`, whoever the administrators are.

- **Rolling back to a version before T-E8-56** (`deploy/rollback.sh --force`, with V51 in place): every active
  administrator still signs in with its account, and an invited or disabled one still cannot. While there: do not use
  `ADMIN_RESET_SECOND_FACTOR` with more than one administrator (that version would not start), nobody can be invited or
  disabled, the links already sent do not work, and "Actividad" fails once an invitation or a change of the administrators
  is recorded, because that version does not know those actions.
  **One invitation email still waiting stops every email of that version**, the receipts of the orders too. Right after
  the rollback, as the database's superuser: `UPDATE email_outbox SET status = 'FAILED' WHERE type = 'ADMIN_INVITATION' AND
  status = 'PENDING';` (0 rows is the usual answer). The next minute sends the rest; back on the newer version, resend the
  invitation from the back office.

### Recover the access through the database

For when no active administrator can enter: the password is lost, or the only active one is not reachable. It needs
the SSH access of section 13. Take a dump first (`deploy/deploy.sh` shows how, or the first step of the script).

- **An active administrator without its password**: its password is replaced with the one of a customer account created
  in the store for this, whose password is known. It is done in one transaction, always by the email of the
  administrator, with the row of before kept aside; the owner's rescue script does it step by step. Then change the password
  in "Seguridad" and delete the customer account.
- **An account that was disabled, with nobody active that can invite it again**: recover an active one as above, and
  invite from the back office. Do not change `admin_state`, `admin_slot` or `role` by hand: they depend on each other.
- Never create an administrator with SQL, never write a password in a command, and never delete the row of an
  administrator: "Actividad" and the stock history take the names from it.

### Accepted risk: an administrator's row in the database

The API never returns the password hash or the second-factor secret of anybody. In the database, however, the Row Level
Security policy that shows the administrators to each other works by row, not by column: a session of the application
with the role `ADMIN` could read another administrator's bcrypt hash and its encrypted TOTP secret. It is accepted
(2026-12-30) because:

- no endpoint gives an administrator SQL: it takes a flaw that runs SQL inside the API, and such a flaw could already
  read its own row and every order;
- the hash is bcrypt of 12 characters or more, and the TOTP secret is encrypted with `SECOND_FACTOR_KEY`, which is a
  Docker secret outside the database and its backups;
- every administrator already has the same permissions, so there is nothing more to reach with another's account;
- separating the columns takes another table and a new migration of the sign-in, more risk today than what it avoids.

A customer never reaches the row of an administrator. Look at this again if the administrators ever get different
permissions.

## 9. Disk and capacity

- Shoppers behind one shared IP answered with `429` on the catalog: raise `CATALOG_RATE_LIMIT_PER_MINUTE` in `.env` (600 by
  default, T-E6-33) and `$COMPOSE up -d api`. It counts only the public catalog reads; the other limits are in `application.yml`.
- `docker system df` shows the space used by images, containers and volumes; `docker image prune` removes unused
  images after several deploys. Do not prune volumes.
- The database is tuned for the 2 GB server (`max_connections=30`, `shared_buffers=128MB`, 400 MB container limit; section 12). At fewer than 20 orders a
  day the limit to watch is memory: `docker stats --no-stream`.

## 10. DNS records of the web

The zone lives at the DNS provider the owner delegated the domain to at nic.ar (Cloudflare, DNS only). Every record of
the web is **DNS only (grey cloud, no proxy)**: Caddy must reach Let's Encrypt itself and see the real client address.
Create these before the first start, because Caddy asks for each certificate when it starts:

| Type | Name | Value |
|---|---|---|
| `A` | `@` | The server's IPv4 address |
| `AAAA` | `@` | The server's IPv6 address (optional) |
| `CNAME` | `www` | `@` (the bare domain; or an `A` record to the same address) |

`www.DOMAIN` is only a redirect: Caddy answers it with `301` to `https://DOMAIN` keeping the path and the query string
(`deploy/caddy/Caddyfile`). Without the `www` record the redirect is never reached and Caddy cannot get its certificate;
the rest of the store is not affected. The mail records (SPF, DKIM, DMARC) come from Resend's dashboard when the sending domain is verified (T-E6-15).

## 11. Backups and restore

`deploy/backup/backup.sh` (T-E0-10, T-E6-04) copies the database and the product photos off the server every day.
It uses [restic](https://restic.net) from its Docker image, so the server needs nothing but Docker, and the copies go
to **any restic repository** (S3-compatible storage, Backblaze B2, SFTP, a mounted disk): the choice is one line in a
file. restic encrypts everything on the server before it leaves, with a password only the owner of the copies holds.

What one run does, in order: `pg_dump` as `tienda_backup` (custom format) to a private temporary file and a check that
`pg_restore` can read it; the dump and the `uploads` volume go into the repository as two snapshots (tags `db` and
`uploads`); snapshots beyond the last `BACKUP_KEEP_DAYS` days (14) with a backup are forgotten and pruned; a sample (5%)
of the stored data is read back and verified. Any failed step ends the run with a non-zero exit (the systemd unit shows
as failed) and, if `BACKUP_PING_URL` is set, reports `/fail` to the monitor. The pre-deploy dumps of `deploy.sh` stay as
they are, on the server, as a second, short-lived safety net.

### Set up (once)

1. Create the storage and its credentials (what the owner or you provide is listed in the answer of T-E0-10).
2. `cp deploy/backup/backup.env.example deploy/secrets/backup.env`, fill it (`chmod 600`) and keep **RESTIC_PASSWORD in a
   second place off the server**: lost, the backups cannot be read, and a dead server takes the only other copy.
3. `deploy/backup/backup.sh --init` (creates the repository), then `deploy/backup/backup.sh --check`.
4. Run it once by hand (`deploy/backup/backup.sh`) and look at the snapshots: `deploy/backup/restore.sh list`.
5. Schedule it: edit `User` and the paths in `deploy/backup/pijamaparty-backup.service`, then
   `sudo cp deploy/backup/pijamaparty-backup.{service,timer} /etc/systemd/system/ && sudo systemctl daemon-reload &&
   sudo systemctl enable --now pijamaparty-backup.timer`. It runs at 05:15 store time, after the app's nightly jobs.
   `systemctl list-timers pijamaparty-backup.timer` shows the next run; `journalctl -u pijamaparty-backup` the last one.
6. Create the check at the monitor (Healthchecks-style, period 1 day, grace 2 hours) and put its URL in
   `BACKUP_PING_URL`: it also alerts when no run happens at all (server down, timer stopped).

### Check that a restore works (monthly)

`deploy/backup/restore.sh verify` reads the repository back, restores the latest dump into a scratch database, compares
its number of tables and last migration with the live database, and drops the scratch database. It changes nothing else.
Do it after the first backup and then once a month; a backup that was never restored is a hope, not a backup.

### Restore

Both restores turn maintenance mode on and leave it on: look at the store, then `rm deploy/maintenance/maintenance.on`.
`snapshot` is an id from `restore.sh list` (of the right kind) or `latest`.

- **Database** (`deploy/backup/restore.sh db [snapshot] --yes`): restores the dump into a new database beside the live one
  (the live one is untouched if this fails), stops the API, swaps the two, runs the migrations of the checked-out code on
  the restored one and starts the API (`--no-start` leaves it stopped). The database as it was before is kept under the
  name `NAME_before_restore_TIMESTAMP`; the script prints the command to drop it once the store has been checked. On a
  **new server**: do the first start (`deploy/deploy.sh` with the secrets and `.env`) so the roles and the empty database
  exist, then run this.
- **Photos** (`deploy/backup/restore.sh uploads [snapshot] --yes`): writes the photos of the snapshot into the `uploads`
  volume. It adds and overwrites files, it deletes none.
- After either, open the home page, a product with photos and the back office, and place a test order.
- Whole server lost: new server (section 4 and `deploy/secrets/README.md`), `backup.env` with the **same**
  `RESTIC_REPOSITORY` and `RESTIC_PASSWORD`, `restore.sh db`, `restore.sh uploads`. The `SECOND_FACTOR_KEY` secret must be
  the same as before (it is not in the backup: keep it with the other secrets), or the administrator has to be reset
  (section 8).

Not covered by the backup: `.env`, `deploy/secrets/` (keep your own copy), the Caddy certificates (Caddy asks for new
ones) and the pre-deploy dumps.

## 12. Memory of the containers

### The API on the 8 GB server (T-E6-34)

Since 2026-12-28 the `api` container has 1,536 MB (before, 704): `-Xms256m -Xmx512m`, Metaspace 192 MB, code cache 64 MB;
the rest of the flags did not change. Why: libvips takes up to 204 MB for a 50-megapixel progressive JPEG or interlaced
PNG (measured on 2026-12-28 with the API image), so two at once need about 408 MB, and 704 MB left them about 124. With
everything running the limits add up to 2,480 MB. The change reaches the server with the next deploy, never by itself.

Check it after that deploy:

1. `docker stats --no-stream`: `pijamaparty-api-1` must say `/ 1.5GiB` in MEM USAGE / LIMIT. Idle, expect between 300 and
   700 MB; the heap grows with use and that is not a leak.
2. While photos are being imported, `docker stats` (without `--no-stream`) on that container: under 1.3 GB is fine.
3. The peak since it started, which `docker stats` does not keep (bytes):
   `$COMPOSE exec api cat /sys/fs/cgroup/memory.peak`.
4. Nothing was killed: `$COMPOSE exec api cat /sys/fs/cgroup/memory.events` must say `oom_kill 0`, and
   `docker inspect -f '{{.RestartCount}} {{.State.OOMKilled}}' pijamaparty-api-1` must say `0 false`.
5. `free -m` on the server: more than 4 GB in `available`.

If the API is killed or stays over 1.3 GB, look in `$COMPOSE logs api` for `Image conversion` and `OutOfMemoryError`. To go
back, put the old values (table below) in `deploy/docker-compose.yml` and `$COMPOSE up -d api`.

### The first sizing, for a 2 GB, 2 vCPU server

The limits of T-E6-14 (the API's are now the ones above; measured locally on 2026-12-17 with `e2e/load-limits/run.sh`). The
containers cannot use swap (`memswap_limit` equals `mem_limit`), so one that goes over its limit is killed and restarted
alone instead of dragging the server down.

| Container | Limit | Measured peak (kernel, page cache included) | Notes |
|---|---|---|---|
| `caddy` | 96 MB | 89 MB (36 MB working set) | the peak is cached photos; reclaimable |
| `api` | 704 MB | 572 MB (517 MB working set), 307 MB idle | `-Xmx256m`, Metaspace 160 MB, code cache 40 MB, direct buffers 96 MB, serial GC |
| `db` | 400 MB | 168 MB (110 MB working set) | `shared_buffers` 128 MB, `max_connections` 30 |
| `migrate` (deploy only) | 256 MB | not measured apart | Flyway, `-Xmx128m` |
| restic (backup only) | 192 MB | 82 MB | 200 MB of photos plus the dump |

The limits add up to 1,648 MB with everything running at once, which never happens (`migrate` ends before the backup
hour). What was learned the hard way: Metaspace at 112 MB killed the API (`OutOfMemoryError: Metaspace`), and direct
buffers at 48 MB made six simultaneous 10 MB uploads fail with 500. The values in the file are the ones that survived.

Measured with the load test (50 shoppers, 10 checkouts with repeated keys, 5 webhooks at once, 20 buyers for the last
unit, saturation, rate limits): everything passes, the p95 of the catalog is 48 ms and there are no OOM kills. With six
24-megapixel photos uploaded and the backup running during the 50 shoppers, nothing fails (an upload that finds both
conversions busy gets 503 with `Retry-After`, as designed) but the catalog's p95 rises to about 0.9 s: do not upload
many photos while the backup runs (05:15) or at the busiest hours.

**The images are not built on this server** (section 4). Building (`docker compose build`) took the Docker host from
0.7 GB to 1.7 GB used (about 1 GB more, with Maven and Vite each taking what they want), and 509 s (api) plus 236 s (caddy)
on an 8-core PC: with the 1.2 GB the stack reserves, a 2 GB server would run out of memory and kill the running containers.
`deploy/ship.sh` builds on the PC and sends the three images (about 450 MB compressed). A CI that builds and pushes to a
registry would replace the sending step; it is not done (the CI has never run, billing lock).

**Swap of 2 GB on the host**: already done on the production server (checked on 2026-12-23: `/swapfile` of 2 GB, in
`/etc/fstab`, `vm.swappiness=10`). For a new server, once, as root, before the first deploy. The containers cannot use it (`memswap_limit`), but the
operating system, Docker and `sshd` can, and a spike there then slows the server instead of killing something:

```
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
echo 'vm.swappiness=10' > /etc/sysctl.d/99-swap.conf && sysctl --system
swapon --show && free -m          # check: 2 GB of swap, almost all free
```

`fallocate` does not work for a swap file on some file systems (btrfs, some XFS setups): use
`dd if=/dev/zero of=/swapfile bs=1M count=2048` there. If `free -m` shows swap in use in normal days, the server is too
small. The swap is not a place for the database: `db` has the 400 MB limit with no swap.

Not measured: a real 2 vCPU server (the test pinned the containers to two cores of an 8-core PC, so the CPU-bound
times are optimistic), the OS and `dockerd` share of the 2 GB (about 300 to 400 MB expected), and the restore of a
backup under memory limits.

## 13. Access to the server and firewall

- **SSH** is reached on port **5688**, not 22 (`sshd` also listens on 22, but the firewall blocks it), and only accepts keys
  (ed25519): `ssh -p 5688 deploy@SERVER`. For `scp` the port
  goes in capitals (`scp -P 5688`). `deploy/ship.sh` takes it from `SHIP_PORT` (section 4); `deploy.sh` and `rollback.sh` run
  on the server and open no SSH connection.
- **User `deploy`**: it has no password, and neither passwords nor `root` can sign in over SSH. It is in the `docker` group,
  which is equivalent to root: guard its key as you would root's. It has no `sudo`, so the steps of this runbook that need
  root (`sudo`, `ufw`, `apt`, the systemd units of section 11) are done as `root` from the hosting provider's console.
- **Firewall (`ufw`)**: everything incoming is denied except these ports.

| Port | Protocol | For |
|---|---|---|
| 5688 | TCP | SSH |
| 80 | TCP | HTTP: the redirect to HTTPS and the certificates |
| 443 | TCP | HTTPS |
| 443 | UDP | HTTP/3 |

To check it: `ufw status verbose` (as root) and `systemctl is-enabled ufw`, which must say `enabled`: otherwise the rules are
not loaded after a reboot (`systemctl enable ufw`, as root, fixes it). To set it up on a new server, as root (allow SSH **before** enabling it, or you
lock yourself out):

```
ufw default deny incoming && ufw default allow outgoing
ufw allow 5688/tcp && ufw allow 80/tcp && ufw allow 443/tcp && ufw allow 443/udp
ufw enable && systemctl enable ufw && ufw status verbose
```

Docker writes its own firewall rules, so `ufw` does not close a port that a container publishes. Only `caddy` may publish
ports (section 1); never add `ports:` to `api` or `db`.

## Gaps to close

These have no procedure in the repository yet. Add each one here when its task is done, and delete the line:

| Missing | Task |
|---|---|
| Provisioning the server, Docker, firewall and SSH key access | T-E0-07 |
| DNS and the HTTPS certificate check | T-E0-08 |
| First deploy with the script (T-E0-09 wrote it; it needs the server) | T-E0-07, T-E0-09 |
| **Storage for the backups chosen, the first backup run and the first `restore.sh verify` on the real server** (the scripts and the procedure are in section 11) | T-E0-10, T-E6-04 |
| Uptime monitoring and alerts on `/api/health` and the home page | T-E6-05 |
| What to do if the hosting provider fails (single server) | T-E6-12, with the real provider |
| Real-server checks of idempotency, rate limits and email (SPF, DKIM, DMARC) | T-E6-15 |
| Load figures measured on the real server (RNF-21, RNF-22) | T-E6-14 |
