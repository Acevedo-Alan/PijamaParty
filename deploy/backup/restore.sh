#!/usr/bin/env bash
# Restore from the restic repository (T-E0-10, T-E6-04). Run on the server, from any folder:
#
#   deploy/backup/restore.sh list                    the snapshots in the repository
#   deploy/backup/restore.sh verify [snapshot]       restore the database dump into a scratch database, compare it with
#                                                    the live one and drop it; touches nothing else (run it monthly)
#   deploy/backup/restore.sh db [snapshot] --yes     REPLACE the live database with the dump (--no-start: leave the API stopped)
#   deploy/backup/restore.sh uploads [snapshot] --yes  put the photos of the snapshot back into the uploads volume
#
# `snapshot` is a restic snapshot id of the right kind (see `list`), or `latest` (the default). `db` and `uploads`
# turn maintenance mode on and leave it on: look at the store, then `rm deploy/maintenance/maintenance.on`.
# `db` restores into a new database, stops the API, swaps it for the live one (the old one is kept, renamed), runs the migrations of the checked-out code on it and starts the API again.
# `uploads` only adds and overwrites files; it deletes none. The steps around a restore are in docs/operations/RUNBOOK.md.
set -euo pipefail
# shellcheck source=deploy/backup/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

command="${1:-}"
snapshot="latest"
confirmed=false
start_api=true
shift || true
for argument in "$@"; do
    case "$argument" in
        --yes) confirmed=true ;;
        --no-start) start_api=false ;;
        -*) echo "Unknown option: $argument" >&2; exit 2 ;;
        *) snapshot="$argument" ;;
    esac
done

usage() { sed -n '2,13p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//' >&2; exit 2; }
[ -n "$command" ] || usage

require_config

# The dump of the snapshot, on stdout.
dump_snapshot() {
    restic dump --host "$SNAPSHOT_HOST" --tag db "$snapshot" /db.dump
}

case "$command" in
    list)
        restic snapshots --host "$SNAPSHOT_HOST" --group-by tags
        ;;

    verify)
        [ -n "$("${COMPOSE[@]}" ps --status running -q db)" ] || fail "The db container is not running."
        scratch="restore_check"
        say "Checking the repository"
        restic check --quiet --read-data-subset=5%
        drop_scratch() {
            db_sh "psql -q -U postgres -d postgres -c 'DROP DATABASE IF EXISTS $scratch'" > /dev/null || true
        }
        trap drop_scratch EXIT
        drop_scratch
        db_sh "psql -q -U postgres -d postgres -v ON_ERROR_STOP=1 -c 'CREATE DATABASE $scratch'" > /dev/null
        say "Restoring the dump of snapshot '$snapshot' into the scratch database $scratch"
        dump_snapshot | "${COMPOSE[@]}" exec -T db pg_restore -U postgres -d "$scratch" --no-owner --no-acl --exit-on-error
        # The same figures in the live database and in the restored one: tables and the last migration.
        figures='SELECT (SELECT count(*) FROM information_schema.tables WHERE table_schema = current_schema()), (SELECT max(version::int) FROM flyway_schema_history WHERE success)'
        live="$(db_sh "psql -At -U postgres -d \"\$POSTGRES_DB\" -c \"$figures\"")"
        restored="$(db_sh "psql -At -U postgres -d $scratch -c \"$figures\"")"
        say "Live (tables|last migration):     $live"
        say "Restored (tables|last migration): $restored"
        rows="$(db_sh "psql -At -U postgres -d $scratch -c \"SELECT coalesce(sum(n_live_tup), 0) FROM pg_stat_user_tables\"")"
        say "Rows counted in the restored database (statistics, approximate): $rows"
        if [ "$live" != "$restored" ]; then
            fail "The restored database differs from the live one: the dump is older than the last migration, or incomplete. Compare the figures above."
        fi
        say "The dump restores and matches the live database."
        ;;

    db)
        $confirmed || fail "This REPLACES the live database with snapshot '$snapshot'. Run it again with --yes."
        [ -n "$("${COMPOSE[@]}" ps --status running -q db)" ] || fail "The db container is not running."
        name="$(db_sh 'printf %s "$POSTGRES_DB"')"
        fresh="${name}_restore"
        old="${name}_before_restore_$(date -u +%Y%m%dT%H%M%SZ)"
        sql() { db_sh "psql -q -U postgres -d postgres -v ON_ERROR_STOP=1 -c \"$1\"" > /dev/null; }
        say "Maintenance mode on"
        mkdir -p "$(dirname "$FLAG")"
        touch "$FLAG"
        # Restored beside the live database, which stays untouched until the copy is complete (and afterwards, as $old).
        say "Restoring snapshot '$snapshot' into a new database ($fresh)"
        sql "DROP DATABASE IF EXISTS $fresh"
        sql "CREATE DATABASE $fresh OWNER tienda_owner"
        # The same database and schema privileges as deploy/db/init/01-roles.sh gives the first database.
        sql "REVOKE ALL ON DATABASE $fresh FROM PUBLIC"
        sql "GRANT CONNECT ON DATABASE $fresh TO tienda_app, tienda_backup"
        db_sh "psql -q -U postgres -d $fresh -v ON_ERROR_STOP=1 -c 'ALTER SCHEMA public OWNER TO tienda_owner; REVOKE ALL ON SCHEMA public FROM PUBLIC; GRANT USAGE ON SCHEMA public TO tienda_app, tienda_backup'" > /dev/null
        if ! dump_snapshot | "${COMPOSE[@]}" exec -T db pg_restore -U postgres -d "$fresh" --exit-on-error; then
            sql "DROP DATABASE IF EXISTS $fresh"
            fail "The restore failed; the live database was not touched."
        fi
        say "Stopping the API and swapping the databases"
        "${COMPOSE[@]}" stop api
        sql "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname IN ('$name', '$fresh') AND pid <> pg_backend_pid()"
        sql "ALTER DATABASE $name RENAME TO $old"
        sql "ALTER DATABASE $fresh RENAME TO $name"
        say "Running the migrations of the checked-out code on the restored database"
        "${COMPOSE[@]}" run --rm migrate
        if $start_api; then
            say "Starting the API"
            "${COMPOSE[@]}" up -d --wait api
        else
            say "The API stays stopped (--no-start): start it with deploy/deploy.sh --no-pull"
        fi
        say "Done. The database as it was before is kept as $old: once the store is checked, drop it with"
        say "  ${COMPOSE[*]} exec -T db psql -U postgres -d postgres -c 'DROP DATABASE $old'"
        say "Maintenance mode stays ON ($FLAG): check the store, then remove that file."
        ;;

    uploads)
        $confirmed || fail "This writes the photos of snapshot '$snapshot' into the uploads volume. Run it again with --yes."
        uploads="$(uploads_volume)"
        say "Maintenance mode on"
        mkdir -p "$(dirname "$FLAG")"
        touch "$FLAG"
        say "Restoring the photos from snapshot '$snapshot' into $uploads (files are added or overwritten, none deleted)"
        MOUNTS=(-v "$uploads:/data/uploads")
        restic restore --host "$SNAPSHOT_HOST" --tag uploads --target / --include /data/uploads "$snapshot"
        say "Done. Maintenance mode stays ON ($FLAG): check the store, then remove that file."
        ;;

    *)
        usage
        ;;
esac
