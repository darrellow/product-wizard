# Product Wizard — Infrastructure Runbook

Steps that require **sudo** or **DNS/registrar access**. The application code is
already built; this wires up the host so the dashboard and products are reachable
at `dashboard.domain.com` and `<slug>.domain.com`.

Replace `domain.com` with your base domain and `xx.xx.xx.xx` with your server's
public IPv4 address throughout these steps. Run `curl -4 https://api.ipify.org`
on the server to check its public IPv4 address.

---

## 1. Install host dependencies (sudo)

```bash
cd ~/Workspace/product-wizard
sudo BASE_DOMAIN=domain.com bash scripts/setup.sh
```

Installs Node LTS, Docker, nginx, certbot, PM2, and the Supabase CLI; creates
`/etc/product-wizard/routes` (owned by you); adds a narrow passwordless sudoers
rule for `nginx -t` / `nginx -s reload`; installs the dashboard nginx config
(HTTP-only until the TLS cert exists).

**Log out and back in once** so your `docker` group membership takes effect.

## 2. DNS (at your registrar)

Create or update these **A records** at your registrar.

| Name           | Type | Value         |
| -------------- | ---- | ------------- |
| `domain.com`   | A    | `xx.xx.xx.xx` |
| `*.domain.com` | A    | `xx.xx.xx.xx` |

The wildcard covers the dashboard and every product subdomain.

Run `dig +short dashboard.domain.com` and confirm it returns your server's public IPv4 address.

## 3. Wildcard TLS certificate (DNS-01)

Wildcards can't use HTTP-01, so use the manual DNS challenge:

```bash
sudo certbot certonly --manual --preferred-challenges dns \
  -d 'domain.com' -d '*.domain.com'
```

certbot prints a `_acme-challenge.domain.com` TXT record — add it at your
registrar, wait for propagation (`dig +short TXT _acme-challenge.domain.com`),
then continue. The cert lineage is created at
`/etc/letsencrypt/live/domain.com/`.

Then enable HTTPS (re-run setup, which now finds the cert):

```bash
sudo BASE_DOMAIN=domain.com bash scripts/setup.sh
```

(Optional) automate renewal reload: `echo "nginx -s reload" | sudo tee \
/etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh && sudo chmod +x \
/etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh`. Manual DNS-01 certs
don't auto-renew; re-run the certbot command before expiry (90 days).

## 4. App: database, build, run

```bash
cd ~/Workspace/product-wizard
cp .env.local.example .env.local        # set BASE_DOMAIN to the domain used in setup
npm install
npm run db:start                        # supabase local stack (Docker)
npm run sync-env                        # write real Supabase keys into .env.local
npm run build
pm2 start ecosystem.config.js && pm2 save
pm2 startup                             # run the command it prints (enables boot start)
```

## 5. Verify end-to-end

1. `pm2 ls` shows `dashboard` and `orchestrator` online.
2. Open `https://dashboard.domain.com` (or `http://dashboard.domain.com`
   pre-TLS) — the dashboard is public, no login required.
3. Click **Generate ideas** → watch the job log → ideas appear.
4. **Approve & build** an idea → watch the build log → the product appears as
   `running` with a `<slug>.domain.com` link, served on its own port.
5. `pm2 ls` shows a `prod-<slug>` process; `curl -I http://127.0.0.1:<port>`
   returns 200.

## Operations

- Logs: `pm2 logs orchestrator` / `pm2 logs dashboard`.
- Stop a product: use the dashboard **Stop**, or `pm2 stop prod-<slug>`.
- Each product runs its own Supabase Docker stack — keep an eye on resources
  (`docker ps`). Stop idle products to reclaim memory. Raise/lower the soft cap
  via **Settings → Max active products**.
- Stripe runs in **test mode**; set test keys in **Settings** (injected into each
  product's `.env.local` at build time).
