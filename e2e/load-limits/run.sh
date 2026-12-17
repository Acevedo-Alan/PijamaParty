#!/usr/bin/env bash
# T-E6-14 on the 2 GB, 2 vCPU server: builds the production images (measuring what the build asks of the machine),
# starts the stack with its memory limits, runs the load test plus the uploads-and-backup scenario while sampling every
# container's memory, and prints each container's peak. Local only: fake secrets, a throwaway Compose project (ppload),
# everything removed at the end (`./run.sh down` also cleans up after an interrupted run).
#   ./run.sh build    build the images, sampling the Docker VM's memory
#   ./run.sh up       secrets, env file, start the stack, seed the uploads volume
#   ./run.sh test     the Playwright run (load + limits) with the sampler
#   ./run.sh down     remove the stack, its volumes and the fake secrets
# Needs: Docker, libvips on the PATH or VIPS_BIN_DIR (to make the photos), `npm ci` in e2e/.
set -euo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/../.."
ROOT="$PWD"
WORK="${LIMITS_WORK:-$ROOT/e2e/load-limits/.work}"   # git-ignored scratch: env file, photos, logs, the restic repository
export COMPOSE_PROJECT_NAME=ppload
COMPOSE=(docker compose -p ppload -f deploy/docker-compose.yml -f e2e/load-limits/compose.yml --env-file e2e/load-limits/.work/env)
mkdir -p "$WORK"

vm_used_mb() { docker run --rm alpine sh -c "awk '/MemTotal/{t=\$2} /MemAvailable/{a=\$2} END{print int((t-a)/1024)}' /proc/meminfo"; }

secrets() {
    find deploy/secrets -type f ! -name README.md -delete
    for name in DB_ADMIN_PASSWORD DB_OWNER_PASSWORD DB_APP_PASSWORD DB_BACKUP_PASSWORD; do
        openssl rand -hex 16 | tr -d '\r\n' > "deploy/secrets/$name"
    done
    printf '%s' 'e2e-admin-password' > deploy/secrets/ADMIN_INITIAL_PASSWORD   # gitleaks:allow
    openssl rand -base64 32 | tr -d '\r\n' > deploy/secrets/SECOND_FACTOR_KEY
    printf '%s' 'e2e-access-token' > deploy/secrets/MERCADOPAGO_ACCESS_TOKEN
    printf '%s' 'TEST-e2e-public-key' > deploy/secrets/MERCADOPAGO_PUBLIC_KEY
    printf '%s' 'e2e-webhook-secret' > deploy/secrets/MERCADOPAGO_WEBHOOK_SECRET
    printf '%s' 'e2e-resend-key' > deploy/secrets/RESEND_API_KEY
    for name in MODO_USERNAME MODO_PASSWORD RESEND_WEBHOOK_SECRET GOOGLE_CLIENT_SECRET FACEBOOK_CLIENT_SECRET; do
        printf '%s' 'unused' > "deploy/secrets/$name"
    done
    find deploy/secrets -type f ! -name README.md -exec chmod 444 {} +
}

envfile() {
    cat > "$WORK/env" <<'ENV'
DB_NAME=pijamaparty
DB_APP_USER=tienda_app
DB_OWNER_USER=tienda_owner
DB_BACKUP_USER=tienda_backup
DOMAIN=localhost
HTTP_PORT=8088
HTTPS_PORT=8443
ADMIN_EMAIL=admin@pijamaparty.test
ADMIN_NAME=Administracion E2E
MAIL_FROM=Pijama Party <tienda@pijamaparty.test>
NOTIFICATIONS_ADMIN_EMAIL=admin@pijamaparty.test
ENV
}

case "${1:-}" in
build)
    : > "$WORK/vm-build.csv"
    echo "baseline VM used: $(vm_used_mb) MB"
    ( while true; do echo "$(date +%s) $(vm_used_mb)" >> "$WORK/vm-build.csv"; sleep 3; done ) &
    SAMPLER=$!
    trap 'kill $SAMPLER 2>/dev/null || true' EXIT
    envfile; secrets
    for service in api caddy migrate; do
        start=$(date +%s)
        "${COMPOSE[@]}" build --no-cache "$service" > "$WORK/build-$service.log" 2>&1
        echo "build $service: $(( $(date +%s) - start )) s"
    done
    kill $SAMPLER; trap - EXIT
    sort -k2 -n "$WORK/vm-build.csv" | tail -1 | awk '{print "peak VM used while building: " $2 " MB"}'
    docker image ls --format '{{.Repository}}:{{.Tag}} {{.Size}}' | grep -i ppload
    ;;
up)
    envfile; [ -f deploy/secrets/DB_APP_PASSWORD ] || secrets
    "${COMPOSE[@]}" up -d --wait
    # A realistic uploads volume for the backup: about 200 MB of photos (random bytes, which restic cannot shrink).
    docker run --rm -v ppload_uploads:/u alpine sh -c 'mkdir -p /u/seed && i=0; while [ $i -lt 100 ]; do head -c 2097152 /dev/urandom > /u/seed/p$i.webp; i=$((i+1)); done; du -sm /u'
    ;;
test)
    export VIPS_BIN_DIR="${VIPS_BIN_DIR:-}"
    # Paths Docker must read are relative to the repository root (a Windows Docker does not take /c/... paths)
    export ENV_FILE=e2e/load-limits/.work/env BACKUP_ENV=e2e/load-limits/.work/backup.env PHASE_LOG=load-limits/.work/phases.log
    export RESTIC_LOCAL_DIR="$(pwd -W 2>/dev/null || pwd)/e2e/load-limits/.work/restic-repo"
    export BIG_PHOTOS=load-limits/.work/photos   # relative to e2e/, where Playwright runs
    rm -rf "$RESTIC_LOCAL_DIR"; docker volume rm pijamaparty-restic-cache >/dev/null 2>&1 || true
    mkdir -p "$WORK/photos" "$RESTIC_LOCAL_DIR"
    if [ -z "$(ls "$WORK/photos" 2>/dev/null)" ]; then
        export PATH="${VIPS_BIN_DIR:+$VIPS_BIN_DIR:}$PATH"
        # 24 megapixels (6000x4000) JPEGs of about 9 MB: the biggest photo a phone makes that the 10 MB limit lets in
        # vips is a Windows program there: relative paths from the scratch folder
        ( cd "$WORK" && vips gaussnoise n.v 6000 4000 --mean 128 --sigma 30 --seed 7 && vips bandjoin "n.v n.v n.v" rgb.v \
          && for n in 1 2 3 4 5 6; do vips jpegsave rgb.v "photos/big$n.jpg" --Q 78; done )
        ls -l "$WORK/photos" | awk 'NR>1{print $5, $9}'
    fi
    { echo "RESTIC_REPOSITORY=/restic-repo"; echo "RESTIC_PASSWORD=$(openssl rand -hex 16 | tr -d '\r\n')"; } > "$BACKUP_ENV"
    : > "$WORK/phases.log"
    bash deploy/backup/backup.sh --init
    # Sampler: every 2 s, every container's memory (docker stats' working set; restic's container is unnamed and shows too)
    : > "$WORK/stats.csv"
    ( while true; do
        ts=$(date +%s)
        docker stats --no-stream --format '{{.Name}},{{.MemUsage}},{{.CPUPerc}}' | sed "s/^/$ts,/" >> "$WORK/stats.csv"
      done ) &
    SAMPLER=$!
    trap 'kill $SAMPLER 2>/dev/null || true' EXIT
    set +e
    ( cd e2e && npx playwright test --config playwright.load-limits.config.ts ${PW_ARGS:-} 2>&1 | tee "$WORK/playwright.log" )
    RESULT=${PIPESTATUS[0]}
    set -e
    kill $SAMPLER; trap - EXIT
    echo "== kernel's peak per container (memory.peak, page cache included) and OOM kills =="
    for c in $("${COMPOSE[@]}" ps -q); do
        name=$(docker inspect -f '{{.Name}}' "$c" | sed 's#^/##')
        peak=$(docker exec "$c" cat /sys/fs/cgroup/memory.peak 2>/dev/null || echo 0)
        oom=$(docker exec "$c" sh -c 'grep -E "^oom_kill " /sys/fs/cgroup/memory.events' 2>/dev/null || echo "oom_kill ?")
        limit=$(docker inspect -f '{{.HostConfig.Memory}}' "$c")
        restarts=$(docker inspect -f '{{.RestartCount}}' "$c")
        echo "$name peak=$((peak/1048576))MB limit=$((limit/1048576))MB $oom restarts=$restarts"
    done
    echo "== peak of docker stats (working set) per container =="
    awk -F, '{ split($3,u," / "); m=u[1]; v=m+0; if (m ~ /GiB/) v*=1024; else if (m ~ /KiB/) v/=1024; else if (m ~ /MiB/) v=v; else v/=1048576; n=$2; if (v>mx[n]) mx[n]=v } END { for (k in mx) printf "%s %.0f MB\n", k, mx[k] }' "$WORK/stats.csv" | sort
    exit "$RESULT"
    ;;
down)
    "${COMPOSE[@]}" down -v --remove-orphans 2>/dev/null || true
    find deploy/secrets -type f ! -name README.md -delete
    rm -f deploy/maintenance/maintenance.on
    docker volume rm pijamaparty-restic-cache 2>/dev/null || true
    ;;
*) echo "usage: $0 build|up|test|down"; exit 2 ;;
esac
