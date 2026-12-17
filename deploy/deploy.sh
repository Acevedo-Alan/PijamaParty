#!/usr/bin/env bash
# One-command deploy (T-E0-09). Run on the server, from any folder:
#
#   deploy/deploy.sh             update the code, back up the database, migrate and start everything
#   deploy/deploy.sh --check     only verify that everything is in place; changes nothing
#   deploy/deploy.sh --no-pull   deploy the commit that is already checked out
#   deploy/deploy.sh --tag T     the image tag to start (default: the 12 characters of the checked-out commit)
#
# Nothing is built here (the 2 GB server cannot): deploy/ship.sh, on the owner's PC, builds the images tagged with the
# commit and loads them into this server's Docker. Going back to the previous images: deploy/rollback.sh.
#
# The steps and what happens when one fails are in docs/use-cases/E0-foundation.md ("Deploy script"). In short: a
# failure before maintenance mode changes nothing; a failure after it leaves maintenance mode on and never rolls the
# code back by itself, because Flyway may already have changed the schema.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

STATE=deploy/state
TAG_FILE="$STATE/image-tag.env"
PREVIOUS_FILE="$STATE/image-tag.previous"
COMPOSE=(docker compose -f deploy/docker-compose.yml --env-file .env)
# The tag the running stack uses (written below after a successful start; the default "local" only fails the checks)
[ ! -f "$TAG_FILE" ] || COMPOSE+=(--env-file "$TAG_FILE")
FLAG=deploy/maintenance/maintenance.on
BACKUPS=deploy/backups
KEEP_BACKUPS=5
REPOS=(api caddy migrate)

check_only=false
pull=true
tag=""
while [ "$#" -gt 0 ]; do
    case "$1" in
        --check) check_only=true ;;
        --no-pull) pull=false ;;
        --tag) [ "$#" -ge 2 ] || { echo "--tag needs a value" >&2; exit 2; }; tag="$2"; shift ;;
        *) echo "Unknown option: $1 (use --check, --no-pull or --tag <tag>)" >&2; exit 2 ;;
    esac
    shift
done

say() { printf '==> %s\n' "$*"; }
fail() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

# Value of KEY in .env (no sourcing: values such as MAIL_FROM contain spaces and angle brackets).
env_value() {
    local line
    line="$(grep -E "^$1=" .env | tail -n 1 || true)"
    line="${line#*=}"
    line="${line%\"}"
    printf '%s' "${line#\"}"
}

# --- 1. Checks -------------------------------------------------------------------------------------------------------
[ -f .env ] || fail ".env is missing (copy .env.example and fill it)."
domain="$(env_value DOMAIN)"
[ -n "$domain" ] || fail "DOMAIN is empty in .env."

missing=()
while IFS= read -r secret; do
    [ -f "deploy/secrets/$secret" ] || missing+=("$secret")
done < <(sed -n 's|^ *file: \./secrets/\(.*\)$|\1|p' deploy/docker-compose.yml)
if [ "${#missing[@]}" -gt 0 ]; then
    printf 'Missing secret files in deploy/secrets/ (see deploy/secrets/README.md):\n' >&2
    printf '  %s\n' "${missing[@]}" >&2
    exit 1
fi

if [ -n "$(git status --porcelain)" ]; then
    git status --short >&2
    fail "The working tree has uncommitted changes; commit or discard them first."
fi
"${COMPOSE[@]}" config --quiet || fail "docker compose config is not valid."

# The images of one tag, loaded by deploy/ship.sh, for the architecture of this server.
images_present() { # images_present <tag>
    local repo found host
    case "$(uname -m)" in x86_64 | amd64) host=amd64 ;; aarch64 | arm64) host=arm64 ;; *) host="$(uname -m)" ;; esac
    for repo in "${REPOS[@]}"; do
        found="$(docker image inspect -f '{{.Architecture}}' "pijamaparty/$repo:$1" 2> /dev/null || true)"
        [ -n "$found" ] || { echo "Missing image pijamaparty/$repo:$1" >&2; return 1; }
        [ "$found" = "$host" ] || { echo "pijamaparty/$repo:$1 is $found; this server is $host" >&2; return 1; }
    done
}

if $check_only; then
    say "Ready: .env, secrets, working tree and compose file are in place."
    exit 0
fi

# --- 2. Update the code ----------------------------------------------------------------------------------------------
previous="$(git rev-parse --short HEAD)"
if $pull; then
    say "Updating the code (git pull --ff-only)"
    git pull --ff-only
fi
current="$(git rev-parse --short HEAD)"
say "Commit: $previous -> $current"

# --- 3. The images (built on the owner's PC) --------------------------------------------------------------------------
if [ -z "$tag" ]; then
    tag="$(git rev-parse --short=12 HEAD)"
elif [ "$tag" != "$(git rev-parse --short=12 HEAD)" ]; then
    # The compose file, the maintenance page and the scripts of the checkout must be the ones the images came from
    fail "Tag $tag is not the checked-out commit ($(git rev-parse --short=12 HEAD)): pull it first, or ship again."
fi
images_present "$tag" || fail "Run deploy/ship.sh on your PC to build and send the images of $tag; nothing was changed."
say "Images of $tag are here"

# --- 4. Backup before migrating --------------------------------------------------------------------------------------
backup=""
if [ -n "$("${COMPOSE[@]}" ps --status running -q db)" ]; then
    mkdir -p "$BACKUPS"
    backup="$BACKUPS/pre-deploy-$(date -u +%Y%m%dT%H%M%SZ)-$previous.dump"
    say "Backing up the database to $backup"
    # The role's password is a Docker secret already mounted in db; it never appears on a command line.
    # shellcheck disable=SC2016  # the expansion must happen inside the container
    if ! "${COMPOSE[@]}" exec -T db sh -c \
        'PGPASSWORD="$(cat /run/secrets/DB_BACKUP_PASSWORD)" pg_dump -U tienda_backup -Fc "$POSTGRES_DB"' \
        > "$backup"; then
        rm -f "$backup"
        fail "The backup failed; nothing was changed."
    fi
    [ -s "$backup" ] || { rm -f "$backup"; fail "The backup is empty; nothing was changed."; }
    # Keep the newest ones only.
    # shellcheck disable=SC2012
    ls -1t "$BACKUPS"/pre-deploy-*.dump | tail -n +$((KEEP_BACKUPS + 1)) | xargs -r rm -f
else
    say "No running database: first deploy, no backup to take"
fi

# --- 5. Maintenance on -----------------------------------------------------------------------------------------------
mkdir -p "$(dirname "$FLAG")"
touch "$FLAG"
say "Maintenance mode on"

stop_in_maintenance() {
    {
        printf 'ERROR: %s\n' "$1"
        printf '\nMaintenance mode stays ON (%s). Nothing was rolled back.\n' "$FLAG"
        printf 'Previous commit: %s   Current commit: %s\n' "$previous" "$current"
        [ -z "$backup" ] || printf 'Database backup taken before migrating: %s\n' "$backup"
        printf '\n--- migrate (last 40 lines)\n'
        "${COMPOSE[@]}" logs --no-color --tail=40 migrate || true
        printf '\n--- api (last 40 lines)\n'
        "${COMPOSE[@]}" logs --no-color --tail=40 api || true
        printf '\nFix it and run deploy/deploy.sh again, or go back with deploy/rollback.sh (RUNBOOK, section 4).\n'
        printf 'Commit to go back to: %s\n' "$previous"
    } >&2
    exit 1
}

# --- 6. Start --------------------------------------------------------------------------------------------------------
say "Starting (migrate, api, caddy)"
mkdir -p "$STATE"
running="$(sed -n 's/^IMAGE_TAG=//p' "$TAG_FILE" 2> /dev/null || true)"
printf 'IMAGE_TAG=%s\n' "$tag" > "$TAG_FILE"
COMPOSE=(docker compose -f deploy/docker-compose.yml --env-file .env --env-file "$TAG_FILE")
"${COMPOSE[@]}" up -d --no-build --wait || stop_in_maintenance "docker compose up failed."
if [ -n "$running" ] && [ "$running" != "$tag" ]; then
    printf '%s\n' "$running" > "$PREVIOUS_FILE"
fi

# --- 7. Maintenance off and smoke test -------------------------------------------------------------------------------
rm -f "$FLAG"
say "Maintenance mode off"
port="$(env_value HTTPS_PORT)"
url="https://$domain${port:+:$port}/api/health"
insecure=()
[ "$domain" != "localhost" ] || insecure=(-k)
say "Checking $url"
if ! curl -fsS "${insecure[@]}" --max-time 5 --retry 10 --retry-delay 3 --retry-connrefused "$url" > /dev/null; then
    touch "$FLAG"
    stop_in_maintenance "$url did not answer 200."
fi

# Keep the images of this tag and the previous one for deploy/rollback.sh; older ones only take disk
keep=" $tag $(cat "$PREVIOUS_FILE" 2> /dev/null || true) "
for repo in "${REPOS[@]}"; do
    while IFS= read -r old; do
        case "$keep" in *" $old "*) ;; *) docker image rm "pijamaparty/$repo:$old" > /dev/null 2>&1 || true ;; esac
    done < <(docker image ls "pijamaparty/$repo" --format '{{.Tag}}' | grep -vx -e local -e '<none>' || true)
done

say "Deployed $current (images $tag). Check the home page, one product and the back office."
