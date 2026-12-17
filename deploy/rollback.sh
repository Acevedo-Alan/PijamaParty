#!/usr/bin/env bash
# Goes back to the images of the previous deploy without building, migrating or touching the code (T-E0-09). On the
# server, from any folder:
#
#   deploy/rollback.sh             the previous tag (deploy/state/image-tag.previous)
#   deploy/rollback.sh <tag>       any tag whose images are still in this server's Docker (docker image ls pijamaparty/api)
#   deploy/rollback.sh --force     also when the Flyway migrations differ between the two commits
#
# The two newest tags are kept by deploy/deploy.sh. Only the api and caddy containers change: the database is left
# alone, so this is only safe when the schema works with the older code. The script checks that with the migration files
# of the two commits and refuses otherwise; then the way back is the pre-deploy dump (RUNBOOK, section 4).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

STATE=deploy/state
TAG_FILE="$STATE/image-tag.env"
PREVIOUS_FILE="$STATE/image-tag.previous"
FLAG=deploy/maintenance/maintenance.on
MIGRATIONS=backend/src/main/resources/db/migration
REPOS=(api caddy migrate)

force=false
target=""
for argument in "$@"; do
    case "$argument" in
        --force) force=true ;;
        -*) echo "Unknown option: $argument (use --force or a tag)" >&2; exit 2 ;;
        *) target="$argument" ;;
    esac
done

say() { printf '==> %s\n' "$*"; }
fail() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
env_value() {
    local line
    line="$(grep -E "^$1=" .env | tail -n 1 || true)"
    line="${line#*=}"
    line="${line%\"}"
    printf '%s' "${line#\"}"
}

[ -f "$TAG_FILE" ] || fail "No deploy has run here ($TAG_FILE is missing): there is nothing to go back from."
current="$(sed -n 's/^IMAGE_TAG=//p' "$TAG_FILE")"
[ -n "$target" ] || target="$(cat "$PREVIOUS_FILE" 2> /dev/null || true)"
[ -n "$target" ] || fail "There is no previous tag ($PREVIOUS_FILE): only one version has been deployed."
[ "$target" != "$current" ] || fail "Tag $target is already the running one."

for repo in "${REPOS[@]}"; do
    docker image inspect "pijamaparty/$repo:$target" > /dev/null 2>&1 \
        || fail "Image pijamaparty/$repo:$target is not in this server's Docker (ship it again with deploy/ship.sh)."
done

# The tags are commit hashes: the migrations that the newer code added are the difference between the two commits.
if git cat-file -e "$target^{commit}" 2> /dev/null && git cat-file -e "$current^{commit}" 2> /dev/null; then
    added="$(git diff --name-status "$target" "$current" -- "$MIGRATIONS" || true)"
    if [ -n "$added" ] && ! $force; then
        {
            printf 'ERROR: the migrations differ between %s and %s:\n%s\n\n' "$target" "$current" "$added"
            printf 'The older code may not work with the newer schema, and Flyway would refuse to start it.\n'
            printf 'Nothing was changed. If the changes are backward compatible, run again with --force;\n'
            printf 'otherwise restore the pre-deploy dump in deploy/backups/ (RUNBOOK, section 4).\n'
        } >&2
        exit 1
    fi
else
    $force || fail "Commit $target or $current is not in this checkout, so the migrations cannot be compared (--force skips the check)."
fi

say "Rolling back $current -> $target (api and caddy; the database is not touched)"
touch "$FLAG"
printf 'IMAGE_TAG=%s\n' "$target" > "$TAG_FILE"
COMPOSE=(docker compose -f deploy/docker-compose.yml --env-file .env --env-file "$TAG_FILE")
if ! "${COMPOSE[@]}" up -d --no-build --no-deps --wait api caddy; then
    # Put the record back: the containers may be half way
    printf 'IMAGE_TAG=%s\n' "$current" > "$TAG_FILE"
    printf 'ERROR: the older containers did not start. Maintenance mode stays ON (%s).\n' "$FLAG" >&2
    "${COMPOSE[@]}" logs --no-color --tail=40 api >&2 || true
    exit 1
fi
printf '%s\n' "$current" > "$PREVIOUS_FILE"

rm -f "$FLAG"
domain="$(env_value DOMAIN)"
port="$(env_value HTTPS_PORT)"
url="https://$domain${port:+:$port}/api/health"
insecure=()
[ "$domain" != "localhost" ] || insecure=(-k)
say "Checking $url"
if ! curl -fsS "${insecure[@]}" --max-time 5 --retry 10 --retry-delay 3 --retry-connrefused "$url" > /dev/null; then
    touch "$FLAG"
    fail "$url did not answer 200; maintenance mode is ON."
fi
say "Running $target again (it was $current; run rollback.sh once more to undo this). Check the home page and the back office."
