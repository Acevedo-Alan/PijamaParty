#!/usr/bin/env bash
# Shared by backup.sh and restore.sh (T-E0-10, T-E6-04). Source it, do not run it.
#
# restic runs from its Docker image, so the server needs nothing but Docker. Where the copies go is one value in
# deploy/secrets/backup.env (RESTIC_REPOSITORY): any restic backend works (S3 compatible, Backblaze B2, SFTP, a rest
# server, a mounted disk), so nothing here depends on a provider.
set -euo pipefail

# Git Bash on Windows (local tests) must not rewrite the container paths below.
export MSYS_NO_PATHCONV=1

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

ENV_FILE="${ENV_FILE:-.env}"
BACKUP_ENV="${BACKUP_ENV:-deploy/secrets/backup.env}"
# Pinned by digest, as the CI images are (restic 0.18.1).
RESTIC_IMAGE="${RESTIC_IMAGE:-restic/restic@sha256:39d9072fb5651c80d75c7a811612eb60b4c06b32ffe87c2e9f3c7222e1797e76}"
# The snapshots of this store, whatever the server's host name is (a new server must still prune the old ones).
SNAPSHOT_HOST="pijamaparty"
PROJECT="${COMPOSE_PROJECT_NAME:-pijamaparty}"
COMPOSE=(docker compose -f deploy/docker-compose.yml --env-file "$ENV_FILE")
# The image tag that deploy/deploy.sh started (without it compose would look for the "local" images)
[ ! -f deploy/state/image-tag.env ] || COMPOSE+=(--env-file deploy/state/image-tag.env)
FLAG=deploy/maintenance/maintenance.on

say() { printf '==> %s\n' "$*"; }
fail() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

# Value of KEY in backup.env (no sourcing: the file is Docker's env-file format, and values never reach a command line).
file_value() {
    local line
    line="$(grep -E "^$1=" "$BACKUP_ENV" | tail -n 1 || true)"
    printf '%s' "${line#*=}"
}

require_config() {
    [ -f "$BACKUP_ENV" ] || fail "$BACKUP_ENV is missing (copy deploy/backup/backup.env.example and fill it)."
    local name
    for name in RESTIC_REPOSITORY RESTIC_PASSWORD; do
        [ -n "$(file_value "$name")" ] || fail "$name is empty in $BACKUP_ENV."
    done
    [ -f "$ENV_FILE" ] || fail "$ENV_FILE is missing."
}

# The Docker volume of the product photos (its name depends on the Compose project).
uploads_volume() {
    local volume
    volume="$(docker volume ls -q \
        --filter "label=com.docker.compose.project=$PROJECT" \
        --filter "label=com.docker.compose.volume=uploads" | head -n 1)"
    [ -n "$volume" ] || fail "The uploads volume of project $PROJECT does not exist."
    printf '%s' "$volume"
}

# restic in its container. MOUNTS (an array set by the caller) adds volumes; a repository given as an absolute path is
# mounted from RESTIC_LOCAL_DIR (default: the same path), for a mounted disk or a test.
MOUNTS=()
restic() {
    local repo args
    repo="$(file_value RESTIC_REPOSITORY)"
    # RESTIC_MEMORY: the container's cap (the 2 GB server's budget, deploy/docker-compose.yml); GOGC and one core keep restic inside it.
    args=(run --rm -i --memory "${RESTIC_MEMORY:-192m}" --memory-swap "${RESTIC_MEMORY:-192m}" --env-file "$BACKUP_ENV"
        -e RESTIC_CACHE_DIR=/cache -e GOMAXPROCS=1 -e GOGC=50 -v pijamaparty-restic-cache:/cache)
    if [[ "$repo" == /* ]]; then
        args+=(-v "${RESTIC_LOCAL_DIR:-$repo}:$repo")
    fi
    args+=("${MOUNTS[@]+"${MOUNTS[@]}"}")
    docker "${args[@]}" "$RESTIC_IMAGE" "$@"
}

# psql and pg_restore run inside the db container, as the superuser over its local socket (trusted inside the container).
db_sh() { "${COMPOSE[@]}" exec -T db sh -c "$1"; }
