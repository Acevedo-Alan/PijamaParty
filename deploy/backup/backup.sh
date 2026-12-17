#!/usr/bin/env bash
# Daily backup (T-E0-10, T-E6-04). Run on the server, from any folder, by the systemd timer (deploy/backup/*.timer):
#
#   deploy/backup/backup.sh --init     once: create the encrypted restic repository
#   deploy/backup/backup.sh            dump the database, copy it and the uploads volume off the server, prune, check
#   deploy/backup/backup.sh --check    only verify that the configuration is in place; changes nothing
#
# What it does, in order: pg_dump (as tienda_backup, custom format) to a private temporary file, checked with
# pg_restore --list; that dump and the photos volume go into the restic repository (encrypted on this machine before
# anything leaves it); snapshots older than BACKUP_KEEP_DAYS days are forgotten and pruned (14 by default); a sample of
# the repository is read back and verified. If a step fails, the script exits non-zero (the unit is marked failed) and,
# when BACKUP_PING_URL is set, reports the failure there. A run that never happens is noticed by that same service.
# Restoring: deploy/backup/restore.sh. The procedure is in docs/operations/RUNBOOK.md.
set -euo pipefail
# shellcheck source=deploy/backup/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

mode="${1:-run}"
case "$mode" in
    run | --init | --check) ;;
    *) echo "Unknown option: $mode (use --init or --check)" >&2; exit 2 ;;
esac

require_config
# From here on a failed check must reach the ERR trap below (it reports the failure), not just exit.
fail() { printf 'ERROR: %s\n' "$*" >&2; return 1; }

ping_url="$(file_value BACKUP_PING_URL)"
keep_days="$(file_value BACKUP_KEEP_DAYS)"
keep_days="${keep_days:-14}"
[[ "$keep_days" =~ ^[0-9]+$ ]] && [ "$keep_days" -ge 1 ] || fail "BACKUP_KEEP_DAYS must be a whole number of days, at least 1."

# Tells the monitoring service (Healthchecks-style: URL, URL/start, URL/fail). The URL is never printed.
ping() {
    [ -n "$ping_url" ] || return 0
    local suffix="${1:-}" body="${2:-}"
    curl -fsS -m 10 --retry 3 --data-raw "$body" "$ping_url$suffix" > /dev/null \
        || echo "WARNING: the monitoring service could not be reached" >&2
}

step="starting"
tmp=""
cleanup() {
    if [ -n "$tmp" ]; then
        rm -rf "$tmp"
    fi
}
failed() {
    local code=$?
    trap - ERR
    printf 'ERROR: backup failed at step "%s" (exit %s)\n' "$step" "$code" >&2
    ping /fail "backup failed at step: $step"
    exit "$code"
}
trap cleanup EXIT
trap failed ERR

if [ "$mode" = "--init" ]; then
    step="init the repository"
    restic init
    say "Repository created. Keep RESTIC_PASSWORD somewhere off this server: without it the copies cannot be read."
    exit 0
fi

step="check the configuration"
[ -n "$("${COMPOSE[@]}" ps --status running -q db)" ] || fail "The db container is not running."
uploads="$(uploads_volume)"
restic cat config > /dev/null 2>&1 || fail "The restic repository is unreachable or not initialized (--init)."
if [ "$mode" = "--check" ]; then
    say "Ready: configuration, database, uploads volume ($uploads) and repository are in place."
    exit 0
fi

ping /start

step="dump the database"
umask 077
tmp="$(mktemp -d)"
say "Dumping the database"
# The role's password is a Docker secret already mounted in db; it never appears on a command line.
# shellcheck disable=SC2016  # the expansion must happen inside the container
"${COMPOSE[@]}" exec -T db sh -c \
    'PGPASSWORD="$(cat /run/secrets/DB_BACKUP_PASSWORD)" pg_dump -U tienda_backup -Fc "$POSTGRES_DB"' \
    > "$tmp/db.dump"
[ -s "$tmp/db.dump" ] || fail "The dump is empty."

step="read the dump back"
"${COMPOSE[@]}" exec -T db pg_restore --list < "$tmp/db.dump" > /dev/null

step="copy the database to the repository"
say "Copying the database ($(wc -c < "$tmp/db.dump" | tr -d ' ') bytes) to the repository"
restic backup --quiet --stdin --stdin-filename db.dump --host "$SNAPSHOT_HOST" --tag db < "$tmp/db.dump"
rm -f "$tmp/db.dump"

step="copy the uploads"
say "Copying the uploads volume to the repository"
MOUNTS=(-v "$uploads:/data/uploads:ro")
restic backup --quiet --host "$SNAPSHOT_HOST" --tag uploads /data/uploads
MOUNTS=()

step="prune old snapshots"
say "Keeping $keep_days daily snapshots"
restic forget --quiet --host "$SNAPSHOT_HOST" --group-by tags --keep-daily "$keep_days" --prune

step="verify the repository"
say "Verifying the repository (metadata and 5% of the data)"
restic check --quiet --read-data-subset=5%

step="done"
trap - ERR
ping "" "backup ok"
say "Backup finished"
