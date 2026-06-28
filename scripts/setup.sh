#!/usr/bin/env bash
#
# Product Wizard infrastructure bootstrap (Ubuntu 24.04).
# RUN AS A USER WITH SUDO:  sudo bash scripts/setup.sh
#
# Installs: Node LTS, Docker (for Supabase local), nginx, certbot, PM2, the
# Supabase CLI. Sets up the nginx route include dir + a narrow passwordless
# sudoers rule so the orchestrator can reload nginx without a password.
#
# After this, follow scripts/infra-runbook.md for DNS + wildcard TLS, then
# start everything with PM2.
set -euo pipefail

# The non-root user who owns the app + runs PM2/orchestrator.
APP_USER="${SUDO_USER:-$(whoami)}"
BASE_DOMAIN="${BASE_DOMAIN:-domain.com}"
DASHBOARD_PORT="${DASHBOARD_PORT:-3000}"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ROUTES_DIR="/etc/product-wizard/routes"

if [ "$(id -u)" -ne 0 ]; then
  echo "Please run with sudo: sudo bash scripts/setup.sh" >&2
  exit 1
fi

echo "==> Updating apt and installing base packages"
apt-get update -y
apt-get install -y ca-certificates curl gnupg nginx

echo "==> Installing Node.js LTS (NodeSource, system-wide)"
if ! command -v node >/dev/null 2>&1 || [ "$(node -v | cut -dv -f2 | cut -d. -f1)" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
echo "    node $(node -v), npm $(npm -v)"

echo "==> Installing Docker Engine (Supabase local runtime)"
if ! command -v docker >/dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
    | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  chmod a+r /etc/apt/keyrings/docker.gpg
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
fi
usermod -aG docker "$APP_USER" || true
systemctl enable --now docker

echo "==> Installing PM2 and Supabase CLI (global)"
npm install -g pm2 supabase

echo "==> Installing certbot (wildcard TLS via DNS-01)"
apt-get install -y certbot

echo "==> Creating nginx route include dir (owned by $APP_USER)"
mkdir -p "$ROUTES_DIR"
chown -R "$APP_USER":"$APP_USER" /etc/product-wizard
cat > /etc/nginx/conf.d/product-wizard.conf <<EOF
# Per-product server blocks written by the Product Wizard orchestrator.
include $ROUTES_DIR/*.conf;
EOF

echo "==> Installing dashboard nginx config for dashboard.$BASE_DOMAIN"
render_dashboard() {
  sed -e "s/{{BASE_DOMAIN}}/$BASE_DOMAIN/g" \
      -e "s/{{DASHBOARD_PORT}}/$DASHBOARD_PORT/g" \
      "$REPO_DIR/templates/nginx-dashboard.conf.tmpl"
}
if [ -f "/etc/letsencrypt/live/$BASE_DOMAIN/fullchain.pem" ]; then
  render_dashboard > /etc/nginx/conf.d/dashboard.conf
  echo "    TLS cert found — installed HTTPS dashboard config."
else
  # No cert yet: serve the dashboard over plain HTTP so it is reachable now.
  cat > /etc/nginx/conf.d/dashboard.conf <<EOF
server {
    listen 80;
    listen [::]:80;
    server_name dashboard.$BASE_DOMAIN;
    location / {
        proxy_pass http://127.0.0.1:$DASHBOARD_PORT;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF
  echo "    No TLS cert yet — installed HTTP-only dashboard config."
  echo "    After issuing the wildcard cert (see runbook), re-run this script"
  echo "    to switch the dashboard + products to HTTPS."
fi

echo "==> Installing Supabase gateway nginx config for supabase.$BASE_DOMAIN"
# The browser bundle reaches Supabase over TLS at this hostname (the build-time
# 127.0.0.1:54321 is unreachable from remote browsers). Requires the wildcard
# cert; without it, browser logins fail with "Failed to fetch".
if [ -f "/etc/letsencrypt/live/$BASE_DOMAIN/fullchain.pem" ]; then
  sed -e "s/{{BASE_DOMAIN}}/$BASE_DOMAIN/g" \
      "$REPO_DIR/templates/nginx-supabase.conf.tmpl" \
      > /etc/nginx/conf.d/supabase.conf
  echo "    Installed HTTPS Supabase gateway at supabase.$BASE_DOMAIN."
  echo "    Set NEXT_PUBLIC_SUPABASE_URL=https://supabase.$BASE_DOMAIN in .env.local."
else
  echo "    No TLS cert yet — skipped. Re-run after issuing the wildcard cert."
fi

echo "==> Adding narrow passwordless sudoers rule for nginx reload"
NGINX_BIN="$(command -v nginx)"
cat > /etc/sudoers.d/product-wizard <<EOF
$APP_USER ALL=(root) NOPASSWD: $NGINX_BIN -t, $NGINX_BIN -s reload
EOF
chmod 0440 /etc/sudoers.d/product-wizard
visudo -cf /etc/sudoers.d/product-wizard

echo "==> Validating and reloading nginx"
nginx -t
systemctl enable --now nginx
systemctl reload nginx

cat <<EOF

✓ Infra bootstrap complete.

Next steps (see scripts/infra-runbook.md):
  1. Point DNS A records for  $BASE_DOMAIN  and  *.$BASE_DOMAIN  at this server.
  2. Issue the wildcard TLS cert:
       sudo certbot certonly --manual --preferred-challenges dns \\
         -d '$BASE_DOMAIN' -d '*.$BASE_DOMAIN'
     then re-run this script to enable HTTPS.
  3. As $APP_USER, from $REPO_DIR:
       cp .env.local.example .env.local   # set BASE_DOMAIN=$BASE_DOMAIN
       npm install
       npm run db:start && npm run sync-env
       npm run build
       pm2 start ecosystem.config.js && pm2 save
       pm2 startup    # follow the printed instruction to enable boot start

NOTE: log out/in once so the docker group membership for $APP_USER takes effect.
EOF
