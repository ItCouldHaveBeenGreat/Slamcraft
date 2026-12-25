# AWS multiplayer deployment

## Target

Serve the full game from one Ubuntu Lightsail instance with a static IPv4 address. Caddy serves HTTPS and passes both HTTP and WebSockets to the existing Node service on loopback port 8787. GitHub Pages continues to serve solo play. The AWS runner does not need access to the host's SSH port.

Lightsail is the selected host. Use CodePipeline and AWS Systems Manager for releases. The previous GitHub Actions SSH deployment remains disabled.

## Release flow

1. CodeConnections authorizes AWS to read the Slamcraft GitHub repository. CodePipeline picks up changes to main from that connection.
2. CodeBuild installs the pinned Node dependencies and runs the automated tests, including the HTTP and WebSocket integration tests. It produces an S3-backed deployment artifact with the tested source, release revision, and deployment scripts.
3. The CodePipeline V2 EC2 deploy action selects the Linux Systems Manager managed node tagged `SlamcraftDeployTarget=production`. The Lightsail VM is enrolled with a one-node hybrid activation. SSM Agent connects outbound to AWS. The pipeline deploy role can target only the intended managed node and the node can read only the intended artifact bucket or prefix.
4. The deploy action copies the artifact to a staging directory and invokes the release script. Bundle runtime dependencies in CodeBuild and stage them before switching the live path. Restart Node, check the local HTTP health endpoint, and restore the previous release if startup fails.
5. A successful deployment records the commit and reports its status in CodePipeline. Replacing the running server ends active rooms. Start with a manual approval before deploying to production, while tests run automatically for every push.

## Provisioning

Use CDK to define the V2 pipeline, CodeBuild project, artifact bucket, roles, and deploy action. Accept the authorized CodeConnections ARN and managed node target as inputs. The AWS account owner authorizes the GitHub connection, provisions the Lightsail instance and static IP, controls the DNS record, and enrolls the node via the Lightsail browser console or launch script. Accept the existing region and hostname during setup. Retain a single production target.

Only HTTPS and HTTP for certificate issuance or redirect are needed for public application traffic. Administrative access for one-time setup is separate from deployment. Do not place AWS access keys, hybrid activation codes, or private SSH keys in GitHub or chat.

### Setup checklist

- [x] Create the Ubuntu Lightsail VM and attach its static IPv4 address.
- [x] Register the VM with Systems Manager and tag it as the production deploy target.
- [x] Finish authorizing the Slamcraft repository in CodeConnections. Confirm the connection is Available.
- [x] Verify Session Manager access from a fresh session after closing inbound SSH.
- [ ] Review both Lightsail firewalls, confirm the Node listener is on loopback, enable security updates, and verify the scoped pipeline and managed-node permissions. Keep the game closed to the public during setup.
- [x] Provision the [CDK-managed pipeline](../infra/README.md) and verify the first app release over loopback.
- [ ] Verify the combined app and proxy deploy and rollback on Lightsail.
- [x] Apply the proxy configuration, establish browser-trusted HTTPS on the static IP, and verify live multiplayer with two clients.
- [ ] Complete the remaining public security checks.

## Security before public launch

- Review the separate Lightsail IPv4 and IPv6 firewalls. During setup, keep the public game ports closed. Confirm a working Systems Manager administrative session before removing public SSH. The finished VM accepts only HTTPS on TCP 443 and HTTP on TCP 80 for certificate validation or redirects. Node listens on 127.0.0.1:8787. The deployment agent connects outbound. A temporary IP can identify the VM during setup. Public multiplayer requires a browser-trusted certificate before invites are shared.
- The public reverse proxy serves only the game assets, documented room APIs, and the WebSocket upgrade on the game origin. The local release health check is not part of the public API. The legacy spaceship editor remains available on GitHub Pages. Deployment artifacts, repository metadata, configuration files, credentials, and diagnostics are not web content.
- Keep the production game bound to its exact origin. Require room membership for state-changing player operations and WebSocket relay traffic. Derive identity and role from the authenticated session. Preserve role and room isolation checks, payload limits, connection limits, and authentication timeouts. Invite access grants a game seat, not access to the host. Keep room keys and invite secrets out of logs.
- Run Node as a dedicated non-root account. Keep deployment hooks, service configuration, and the live release read-only to that account. Enable Ubuntu security updates and maintain a patch process for Node, the WebSocket dependency, Caddy, and SSM Agent. Keep logs available for troubleshooting without logging credentials.
- Separate CodeBuild, deployment, and managed-node permissions. Build can publish artifacts, deployment can run commands against the designated managed node, and the node can read its artifact prefix. Keep the S3 artifact bucket private. Treat production SSM command access as administrative access and restrict it to the deploy role and designated operators. Keep the repository connection scoped to Slamcraft and use the approval stage to review the revision before deployment.

## Acceptance

- A push to main appears in CodePipeline, builds an artifact for that revision, and stops before deployment if a test fails.
- After approval, the pipeline installs the tested revision with no inbound SSH path. The public HTTPS site serves the new revision and the WebSocket upgrade works.
- Two browsers on different networks can join via invite, ready up, and see the same guest probe and impact. A bad release restores the previous working version.
- GitHub Pages continues to serve solo play without connecting to AWS.
- Before inviting players, verify HTTPS and WSS, the public route allowlist, cross-origin and unauthenticated relay rejection, and the absence of public SSH and direct Node access on both address families.

## Combined application and proxy releases

The production pipeline will deploy the game and its Caddy configuration from the same Git revision. CodePipeline V2 remains the orchestrator, CodeBuild runs tests and packages the revision, and the EC2 deploy action invokes the release hook through Systems Manager on the existing Lightsail managed node. Keep the manual production approval as the only routine operator action. Stack changes and VM provisioning have their own lifecycle.

### Release inputs and host configuration

- Add [the Caddyfile template](../deploy/Caddyfile.ip) to the tested release artifact alongside the game, runtime dependencies, revision, and release hook. CodeBuild renders the template with a sample IPv4 address and validates it with the same supported Caddy version as production. Verify the public route allowlist against the browser client's required routes, including the WebSocket endpoint.
- Provision Caddy and its systemd unit once. Store the public IPv4 address in a root-owned host setting. Derive the rendered Caddyfile and Slamcraft's exact HTTPS origin from that same value. Keep Caddy's certificate storage and keys on the VM across releases. App and proxy updates need no SSH access and no extra AWS service or credentials.
- Before enabling the combined deploy, establish a known-good public baseline on the existing VM. Confirm browser-trusted HTTPS on the IP address and complete the two-client multiplayer smoke test. Record the deployed app revision and active Caddyfile as the first rollback baseline.

### Deploy and roll back

1. Acquire the existing deployment lock. Refer to the artifact's commit SHA throughout the release. Finish recovery from any interrupted activation before staging a new one.
2. Stage the app and render the candidate Caddyfile on the host. Validate the actual rendered file as the Caddy service user, using the installed binary. Compare it to the active file. If staging or validation fails, leave the running revision in place and fail the action.
3. Record the previous app target and Caddyfile before changing either. Switch the app using the existing atomic symlink replacement and restart it when its runtime files changed. Check the private loopback health endpoint. For a changed Caddyfile, replace the file atomically and use the systemd reload action. A config-only release can skip restarting Node, and a game-only release can skip reloading Caddy.
4. Check the result through Caddy over trusted HTTPS. From the VM, connect to the local listener while keeping the public IP in the URL and verifying the certificate. Check that the game entry point and a required asset are served, the local health route returns 404 through the proxy, and a room WebSocket can upgrade from the configured origin. Close any temporary test room after the check. Record the successful app and proxy revision only after the checks pass.
5. On startup, reload, or smoke-test failure, restore the previous app target and on-disk Caddyfile, then restart or reload the affected service and recheck the restored release. Report the attempted release as failed and surface a failed recovery separately. Persist enough prior state to recover after interruption. A retry of the same successful revision should verify health without needlessly restarting services.

### Acceptance and automatic deployment

- An invalid Caddyfile fails before activation and leaves the current app and proxy available.
- Exercise a compatible proxy change, an app-only change, a proxy-only change, and a forced post-activation failure. Verify the expected reload or restart, matching revision records, and restoration of both components after the failure.
- Verify browser-trusted HTTPS and WebSocket play from two clients on different networks. Confirm the public route allowlist and that the local health check and Caddy admin endpoint are inaccessible from outside the VM.
- Keep production approval until the combined release and rollback have passed on the VM. Make automatic deployment a CDK setting with approval required by default. When enabled, a successful build from main proceeds directly to deploy. A Node restart still ends active rooms, so enable automatic deployment deliberately.

### Prior art

The existing [CodePipeline EC2 deploy action](https://docs.aws.amazon.com/codepipeline/latest/userguide/action-reference-EC2Deploy.html) provides AWS-managed artifact delivery and hooks for Linux SSM-managed nodes. Follow the backup and service-validation pattern in [CodeDeploy lifecycle hooks](https://docs.aws.amazon.com/codedeploy/latest/userguide/reference-appspec-file-structure-hooks.html) and its [previous-revision rollback model](https://docs.aws.amazon.com/codedeploy/latest/userguide/deployments-rollback-and-redeploy.html). The release hook owns rollback on this host. Use [Caddy's configuration validation](https://caddyserver.com/docs/command-line#caddy-validate) and [systemd reload](https://caddyserver.com/docs/running) for the proxy. AWS SAM [uses version promotion and rollback for Lambda](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/automating-updates-to-serverless-apps.html). On the single Lightsail VM, use in-place activation and a previous revision rather than traffic splitting.

## AWS references

- [Register Lightsail with Systems Manager](https://repost.aws/knowledge-center/add-lightsail-to-systems-manager)
- [CodePipeline GitHub connections](https://docs.aws.amazon.com/codepipeline/latest/userguide/connections-github.html)
- [CodePipeline deploy action for Linux SSM-managed nodes](https://docs.aws.amazon.com/codepipeline/latest/userguide/action-reference-EC2Deploy.html)
