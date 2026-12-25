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
- [ ] Provision and run the [CDK-managed pipeline](../infra/README.md). Verify the deploy and rollback using the local health check.
- [ ] Apply the public proxy allowlist and HTTPS configuration. Complete the public security and multiplayer checks before sharing invites.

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

## AWS references

- [Register Lightsail with Systems Manager](https://repost.aws/knowledge-center/add-lightsail-to-systems-manager)
- [CodePipeline GitHub connections](https://docs.aws.amazon.com/codepipeline/latest/userguide/connections-github.html)
- [CodePipeline deploy action for Linux SSM-managed nodes](https://docs.aws.amazon.com/codepipeline/latest/userguide/action-reference-EC2Deploy.html)
