# Lightsail deployment pipeline

Use the same AWS region as the GitHub connection and the Systems Manager managed node. The stack creates the pipeline, build project and private artifact bucket. The source is Slamcraft's `main` branch. After tests pass, an authorized operator approves the production deployment in CodePipeline.

## Prepare the managed node

In a Session Manager terminal, check that `/usr/bin/node --version` reports Node 22 or newer and that `curl` and `flock` are installed. Install `deploy/slamcraft.service` from this repository as `/etc/systemd/system/slamcraft.service` with root ownership. Then run:

```sh
id slamcraft >/dev/null 2>&1 || sudo useradd --system --user-group --no-create-home --shell /usr/sbin/nologin slamcraft
sudo install -d -o root -g root -m 0755 /opt/slamcraft /opt/slamcraft/releases
sudo install -d -o root -g root -m 0700 /opt/slamcraft/staging
sudo touch /etc/slamcraft.env
sudo chmod 0600 /etc/slamcraft.env
sudo systemctl daemon-reload
sudo systemctl enable slamcraft.service
```

Before the first combined deploy on a new VM, install Caddy and render the production configuration below. Set the HTTPS origin in the environment file. Validate and activate the proxy configuration before opening the public ports for certificate issuance. Caddy can obtain the certificate before the application is running.

## Provision the pipeline

Get the IAM role name associated with the hybrid managed node. In an authenticated AWS CLI shell, use `aws ssm describe-instance-information --region REGION --filters Key=InstanceIds,Values=MANAGED_NODE_ID --query 'InstanceInformationList[0].IamRole' --output text`. The stack adds artifact read access to that existing role.

From the repository root, generate an uploadable CloudFormation template:

```sh
npm install --prefix infra --ignore-scripts
npm run --silent --prefix infra synth > slamcraft-pipeline.json
```

In CloudFormation, create a stack from the generated template. Enter the CodeConnections ARN, the Systems Manager managed node ID, and its IAM role name. Acknowledge IAM resource creation. When the first run reaches **Approve**, verify the source revision and deploy. A failed activation marks the pipeline run failed and restores the previous live app and proxy configuration when available.

From the Session Manager terminal, verify the result:

```sh
sudo systemctl status slamcraft.service --no-pager
cat /opt/slamcraft/current/.revision
curl --fail --silent --show-error -X POST http://127.0.0.1:8787/api/rooms/status
```

## Production configuration

Before deploying private site access, run [set-site-passphrase.sh](../deploy/set-site-passphrase.sh) in Session Manager. The deployment installs the credential drop-in and verifies anonymous rejection and authorized HTTPS access. To rotate the passphrase, rerun the helper and restart `slamcraft.service`. This expires existing site sessions and ends active rooms.

- **Caddy** uses [Caddyfile.ip](../deploy/Caddyfile.ip) for the current static IPv4 setup. Replace both `PUBLIC_IPV4` placeholders with the Lightsail static IP. The rendered file lives at `/etc/caddy/Caddyfile`. The `default_sni` setting lets Caddy select the IP certificate for clients that omit SNI. Let's Encrypt issues and renews the short-lived IP certificate. Caddy keeps certificate state and keys on the VM.
- **Slamcraft** uses [slamcraft.service](../deploy/slamcraft.service) as its systemd unit. Its listener is `127.0.0.1:8787`. Set `SLAMCRAFT_ORIGIN=https://PUBLIC_IPV4` in the root-owned `/etc/slamcraft.env` before public launch. The value is the exact origin without a trailing slash. If Node was installed under `/opt`, the systemd `ExecStart` override points at that installation.
- **Public routes** include the game page, solar assets, the site unlock and sign-out requests, the room API methods named in the Caddyfile and the WebSocket endpoint. The health check remains on loopback. The firewall permits inbound TCP 80 and 443 for the proxy and certificate validation once public access is enabled. Session Manager handles administration.
- **AWS deployment** is defined in [app.mjs](app.mjs). The GitHub connection ARN, managed node ID and managed node IAM role are CloudFormation parameters. The pipeline releases the Node app and rendered Caddyfile from one tested commit. It restarts Node only when runtime files changed or the service is unhealthy, and reloads Caddy only when its configuration changes. Caddy keeps its certificate state. Keep `RequireProductionApproval=true` for one-click releases. Once the combined release and rollback have passed in production, update the CloudFormation stack with that parameter set to `false` to deploy automatically on pushes to main.
