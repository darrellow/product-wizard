// PM2 process definitions for Product Wizard.
//   pm2 start ecosystem.config.js
//   pm2 save && pm2 startup   (persist across reboots)
//
// Note: scripts/setup.sh installs Node system-wide so PM2's boot environment
// has node/npm on PATH. Ensure ~/.local/bin (where `claude` lives) is also on
// PATH for the orchestrator — setup.sh adds it to the PM2 env.
const REPO = __dirname;

module.exports = {
  apps: [
    {
      name: "dashboard",
      cwd: REPO,
      script: "npm",
      args: "run start",
      env: { NODE_ENV: "production", DASHBOARD_PORT: "3000" },
      autorestart: true,
      max_restarts: 10,
    },
    {
      name: "orchestrator",
      cwd: REPO,
      script: "npm",
      args: "run orchestrator",
      env: { NODE_ENV: "production" },
      autorestart: true,
      max_restarts: 10,
      // Builds are long; don't kill on "no output".
      kill_timeout: 10000,
    },
  ],
};
