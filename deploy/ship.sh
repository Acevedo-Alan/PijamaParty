#!/usr/bin/env bash
# Builds the images on this computer, sends them to the server over SSH and deploys them there (T-E0-09). Run on the
# owner's PC (Windows: Git Bash) from any folder of the repository, with Docker running:
#
#   deploy/ship.sh               build, verify, send and run deploy/deploy.sh on the server
#   deploy/ship.sh --no-deploy   build, verify and send; deploy later with `deploy/deploy.sh --tag <tag>` on the server
#   deploy/ship.sh --no-send     build and verify only (nothing leaves this computer)
#
# The images are tagged with the first 12 characters of the commit hash, so each one says what it was built from and
# the previous ones stay on the server for deploy/rollback.sh. Settings: deploy/ship.env (see ship.env.example).
set -euo pipefail
# Git Bash would turn /srv/www in a docker argument into a Windows path
export MSYS_NO_PATHCONV=1

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
SHIP_ENV="${SHIP_ENV:-deploy/ship.env}"
PLATFORM=linux/amd64
REPOS=(api caddy migrate)

deploy=true
send=true
for argument in "$@"; do
    case "$argument" in
        --no-deploy) deploy=false ;;
        --no-send) send=false; deploy=false ;;
        *) echo "Unknown option: $argument (use --no-deploy or --no-send)" >&2; exit 2 ;;
    esac
done

say() { printf '==> %s\n' "$*"; }
fail() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

# Value of KEY in the settings file (no sourcing: a value may hold spaces; a file saved on Windows may end lines in CRLF).
setting() {
    local line
    line="$(grep -E "^$1=" "$SHIP_ENV" 2> /dev/null | tail -n 1 || true)"
    line="${line%$'\r'}"
    line="${line#*=}"
    line="${line%\"}"
    printf '%s' "${line#\"}"
}

# --- 1. Checks -------------------------------------------------------------------------------------------------------
docker info > /dev/null 2>&1 || fail "Docker is not running."
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    git status --short --untracked-files=no >&2
    fail "The working tree has uncommitted changes: the tag would not say what was built. Commit or discard them."
fi
tag="$(git rev-parse --short=12 HEAD)"
revision="$(git rev-parse HEAD)"
ga4="$(setting VITE_GA4_MEASUREMENT_ID)"
pixel="$(setting VITE_META_PIXEL_ID)"
if $send; then
    host="$(setting SHIP_HOST)"
    dir="$(setting SHIP_DIR)"
    user="$(setting SHIP_USER)"
    port="$(setting SHIP_PORT)"
    ssh_command="$(setting SHIP_SSH)"
    [ -n "$host" ] || fail "SHIP_HOST is not set in $SHIP_ENV (copy deploy/ship.env.example)."
    [ -n "$dir" ] || fail "SHIP_DIR is not set in $SHIP_ENV."
    if [ -n "$user" ]; then
        case "$host" in *@*) fail "SHIP_HOST already names a user: leave SHIP_USER empty or remove it from SHIP_HOST." ;; esac
        host="$user@$host"
    fi
    ssh_command="${ssh_command:-ssh}"
    # Without SHIP_PORT ssh uses its own default: 22, or the Port of a Host alias of ~/.ssh/config
    if [ -n "$port" ]; then
        if ! [[ "$port" =~ ^[1-9][0-9]{0,4}$ ]] || [ "$port" -gt 65535 ]; then
            fail "SHIP_PORT must be a number from 1 to 65535."
        fi
        ssh_command="$ssh_command -p $port"
    fi
fi
upstream="$(git rev-parse '@{u}' 2> /dev/null || true)"
if $deploy && [ "$upstream" != "$revision" ]; then
    say "Warning: $tag is not pushed to the upstream branch; deploy.sh pulls on the server and will refuse a different commit."
fi
say "Commit $tag, platform $PLATFORM"

# --- 2. Build --------------------------------------------------------------------------------------------------------
build() { # build <repo> <context> [docker build options...]
    local repo="$1" context="$2"
    shift 2
    say "Building pijamaparty/$repo:$tag"
    docker build --platform "$PLATFORM" --label "org.opencontainers.image.revision=$revision" \
        -t "pijamaparty/$repo:$tag" "$@" "$context"
}
build api backend
build migrate . -f deploy/migrate/Dockerfile
# RNF-25: the ids are build arguments of the frontend stage; empty means no analytics
build caddy . -f deploy/caddy/Dockerfile \
    --build-arg "VITE_GA4_MEASUREMENT_ID=$ga4" --build-arg "VITE_META_PIXEL_ID=$pixel"

# --- 3. Verify -------------------------------------------------------------------------------------------------------
for repo in "${REPOS[@]}"; do
    found="$(docker image inspect -f '{{.Os}}/{{.Architecture}}' "pijamaparty/$repo:$tag")"
    [ "$found" = "$PLATFORM" ] || fail "pijamaparty/$repo:$tag is $found, not $PLATFORM."
    say "pijamaparty/$repo:$tag is $found"
done
# The ids must be inside the built site, not only passed in: a Dockerfile that stopped using the arguments would
# silently ship a site without analytics.
for value in "$ga4" "$pixel"; do
    if [ -n "$value" ]; then
        docker run --rm --entrypoint sh "pijamaparty/caddy:$tag" -c 'grep -rqF -- "$1" /srv/www' _ "$value" \
            || fail "The build argument value $value is not in the built site."
        say "VITE id $value is in the built site"
    fi
done
[ -n "$ga4$pixel" ] || say "No VITE_ ids set: the site is built without analytics and without the consent banner."

$send || { say "Built and verified $tag (nothing sent)."; exit 0; }

# --- 4. Send ---------------------------------------------------------------------------------------------------------
say "Sending the images to $host, port ${port:-of SSH by default} (docker save | gzip | ssh | docker load)"
# shellcheck disable=SC2086  # SHIP_SSH is a command with its options
docker save "pijamaparty/api:$tag" "pijamaparty/caddy:$tag" "pijamaparty/migrate:$tag" | gzip \
    | $ssh_command "$host" 'gunzip | docker load'
for repo in "${REPOS[@]}"; do
    # shellcheck disable=SC2086
    $ssh_command "$host" "docker image inspect -f '{{.Architecture}}' pijamaparty/$repo:$tag" | grep -qx amd64 \
        || fail "pijamaparty/$repo:$tag is not on the server after the load."
done
say "The three images are on the server"

$deploy || { say "Sent $tag. Deploy it with: deploy/deploy.sh --tag $tag (on the server)."; exit 0; }

# --- 5. Deploy -------------------------------------------------------------------------------------------------------
say "Running deploy/deploy.sh --tag $tag on the server"
# shellcheck disable=SC2086
$ssh_command "$host" "cd '$dir' && deploy/deploy.sh --tag $tag"
