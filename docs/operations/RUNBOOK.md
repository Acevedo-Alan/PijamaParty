# Operations runbook

**Status:** Draft (T-E6-08, 2026-11-07) · **Audience:** whoever operates the server · **Owner's guide:** `docs/operations/GUIA-BACKOFFICE.md` (Spanish)

This runbook documents what the repository contains today. Steps that depend on work not done yet are listed in
[Gaps](#gaps-to-close) instead of being invented; each one names the task that closes it. Commands run from the
repository root on the server, with `deploy/secrets/` filled (see `deploy/secrets/README.md`) and `.env` set.

`COMPOSE` below stands for `docker compose -f deploy/docker-compose.yml --env-file .env`.

## 1. The stack

One server (4 GB RAM), four containers (`deploy/docker-compose.yml`):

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
$COMPOSE up -d --build --wait        # build and start everything; waits for the health checks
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

One command, from any folder of the server: `deploy/deploy.sh` (T-E0-09). `--check` only verifies that `.env`, the secret
files and the compose file are in place; `--no-pull` deploys the commit already checked out. It pulls the code (`git pull
--ff-only`), builds the images with the site still up, takes a `pg_dump` into `deploy/backups/` (the last 5 are kept), turns
maintenance mode on, starts everything (`migrate` runs Flyway first, then `api`, then `caddy`), turns maintenance mode off
and checks `GET /api/health` through Caddy.

If it fails after maintenance mode went on, it **leaves maintenance mode on**, prints the last lines of the `migrate` and
`api` logs, the previous commit and the backup file, and does not roll back by itself (Flyway may already have changed the
schema). Fix it and run the script again, or go back to the previous commit and restore the backup. Afterwards open the
home page and one product and sign in to the back office.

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
  Exceptions: the role passwords (`ALTER ROLE`, see section 1) and `SECOND_FACTOR_KEY` (never change it once the
  administrator enrolled, see section 8).
- `ADMIN_INITIAL_PASSWORD` is used only at the first start. Afterwards overwrite the file with a random value; it
  never changes the administrator's password.
- MODO is off unless `MODO_ENABLED=true`; Google and Facebook sign-in are each off while their client id is empty.
- Analytics ids (`VITE_GA4_MEASUREMENT_ID`, `VITE_META_PIXEL_ID`) are read **when the image is built**: changing them
  needs `up -d --build`.

## 7. Payments and email (what to check when an order looks wrong)

- **An order waits for payment** (`AWAITING_PAYMENT`): the stock is reserved for 30 minutes. The buyer can retry from
  the tracking link; after the reservation the order expires and the units go back on sale. Nothing to do.
- **A paid order does not move to "pagado"**: MercadoPago's webhook did not arrive or was refused. The endpoint is
  `https://DOMAIN/api/payments/mercadopago/webhook` (event "Order (Mercado Pago)") and it is signed with
  `MERCADOPAGO_WEBHOOK_SECRET`; a wrong secret makes every notification fail with `401` (look for them in the `api`
  and `caddy` logs). Fix the secret, then resend the notification from the MercadoPago panel.
- **Payment approved after the order expired or was cancelled**: the order detail shows an alert. Refund from the
  MercadoPago panel (there is no refund button in the back office yet).
- **Emails** go through an outbox, sent every minute with retries at 1, 5, 15 and 60 minutes, up to 5 attempts. If
  `RESEND_API_KEY` or `MAIL_FROM` is wrong, emails wait in the outbox and end as `FAILED`; the order detail then
  tells the owner to call the buyer. Fix the configuration and recreate `api`; failed emails are not resent on their
  own. Bounces and complaints arrive at `https://DOMAIN/api/mail/webhook` (secret `RESEND_WEBHOOK_SECRET`) and mark
  the order with an alert.

## 8. The administrator

- **Forgot the password**: no procedure exists (see Gaps). The first administrator is created from `ADMIN_EMAIL`,
  `ADMIN_NAME` and `ADMIN_INITIAL_PASSWORD` only when none exists, so changing those later does nothing.
- **Account locked**: after 5 wrong passwords the account is locked; the sign-in screen says until when (UC-04).
- **Lost the phone and the recovery codes**: in `.env` set `ADMIN_RESET_SECOND_FACTOR=true`, run
  `$COMPOSE up -d --force-recreate api`, sign in (the back office offers to enrol the second factor again and shows
  new recovery codes), then set the variable back to `false` and recreate `api` again.
- **Sessions** last 60 minutes.

## 9. Disk and capacity

- `docker system df` shows the space used by images, containers and volumes; `docker image prune` removes unused
  images after several deploys. Do not prune volumes.
- The database is tuned for the 4 GB server (`max_connections=30`, `shared_buffers=512MB`). At fewer than 20 orders a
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

## 12. Running on a 2 GB, 2 vCPU server

`deploy/docker-compose.yml` is sized for it (T-E6-14, measured locally on 2026-12-17 with `e2e/load-limits/run.sh`): the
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

**Do not build the images on this server.** Building (`docker compose build`) took the Docker host from 0.7 GB to
1.7 GB used (about 1 GB more, with Maven and Vite each taking what they want), and 509 s (api) plus 236 s (caddy) on an
8-core PC. With the 1.2 GB the stack reserves, a 2 GB server would run out of memory and kill the running containers.
Ways out, in order of preference:

1. **Build in CI and pull** (recommended): a workflow builds `api`, `caddy` and `migrate` on the CI runner (7 GB), pushes
   them to a registry (GitHub Container Registry, private, free for this size) tagged with the commit, and `deploy.sh`
   runs `docker compose pull` instead of `build`, with `image: ghcr.io/<owner>/pijamaparty-<service>:${TAG}` in
   the compose file. The server needs a read-only token to the registry. Not implemented: it needs the registry and the
   token, and the CI has never run (billing lock).
2. **Build on your PC and send:** `docker save | gzip | ssh server docker load` for the three images (about 330 MB
   compressed). No registry, but a manual step every deploy.
3. **A 2 GB swap file on the host** (`fallocate -l 2G /swapfile`, `mkswap`, `swapon`, `vm.swappiness=10`) as a safety net
   in any case; slow, but a build or a spike finishes instead of killing processes. Containers still cannot use it.

Not measured: a real 2 vCPU server (the test pinned the containers to two cores of an 8-core PC, so the CPU-bound
times are optimistic), the OS and `dockerd` share of the 2 GB (about 300 to 400 MB expected), and the restore of a
backup under memory limits.

## Gaps to close

These have no procedure in the repository yet. Add each one here when its task is done, and delete the line:

| Missing | Task |
|---|---|
| Provisioning the server, Docker, firewall and SSH key access | T-E0-07 |
| DNS and the HTTPS certificate check | T-E0-08 |
| First deploy with the script (T-E0-09 wrote it; it needs the server) | T-E0-07, T-E0-09 |
| **Storage for the backups chosen, the first backup run and the first `restore.sh verify` on the real server** (the scripts and the procedure are in section 11) | T-E0-10, T-E6-04 |
| Resetting the administrator's forgotten password (UC-04 defines none; decide the flow first) | to be assigned |
| Uptime monitoring and alerts on `/api/health` and the home page | T-E6-05 |
| What to do if the hosting provider fails (single server) | T-E6-12, with the real provider |
| Real-server checks of idempotency, rate limits and email (SPF, DKIM, DMARC) | T-E6-15 |
| Load figures measured on the real server (RNF-21, RNF-22) | T-E6-14 |
