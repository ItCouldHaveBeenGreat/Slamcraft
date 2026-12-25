import { readFileSync } from 'node:fs';
import { App, ArnFormat, Aws, BootstraplessSynthesizer, CfnCondition, CfnParameter, Fn, Stack } from 'aws-cdk-lib';
import { BuildSpec, LinuxBuildImage, PipelineProject } from 'aws-cdk-lib/aws-codebuild';
import { CfnPipeline } from 'aws-cdk-lib/aws-codepipeline';
import { Policy, PolicyStatement, Role, ServicePrincipal } from 'aws-cdk-lib/aws-iam';
import { BlockPublicAccess, Bucket, BucketEncryption } from 'aws-cdk-lib/aws-s3';

const app = new App({ outdir: 'cdk.out' });
const stack = new Stack(app, 'SlamcraftPipeline', { synthesizer: new BootstraplessSynthesizer() });
const connection = new CfnParameter(stack, 'ConnectionArn', { type: 'String' });
const node = new CfnParameter(stack, 'ManagedNodeId', {
  type: 'String',
  allowedPattern: 'mi-[0-9a-f]{17}',
});
const nodeRole = new CfnParameter(stack, 'ManagedNodeRoleName', { type: 'String' });
const approval = new CfnParameter(stack, 'RequireProductionApproval', {
  type: 'String',
  allowedValues: ['true', 'false'],
  default: 'true',
  description: 'Pause for operator approval before deploying to Lightsail.',
});
const requireApproval = new CfnCondition(stack, 'ProductionApprovalEnabled', {
  expression: Fn.conditionEquals(approval.valueAsString, 'true'),
});
const pipelineName = 'SlamcraftProduction';
const artifacts = new Bucket(stack, 'Artifacts', {
  blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
  encryption: BucketEncryption.S3_MANAGED,
  enforceSSL: true,
});
const role = new Role(stack, 'PipelineRole', {
  assumedBy: new ServicePrincipal('codepipeline.amazonaws.com'),
});
artifacts.grantReadWrite(role, `${pipelineName}/*`);
const readArtifacts = new Policy(stack, 'ManagedNodeArtifactAccess', {
  statements: [
    new PolicyStatement({
      actions: ['s3:GetObject', 's3:GetObjectVersion'],
      resources: [artifacts.arnForObjects(`${pipelineName}/Release/*`)],
    }),
  ],
});
readArtifacts.attachToRole(Role.fromRoleName(stack, 'ManagedNodeRole', nodeRole.valueAsString));

const codeBuild = new PipelineProject(stack, 'Build', {
  environment: { buildImage: LinuxBuildImage.STANDARD_7_0 },
  buildSpec: BuildSpec.fromObject({
    version: '0.2',
    phases: {
      install: { 'runtime-versions': { nodejs: 22 }, commands: ['npm install --ignore-scripts'] },
      build: { commands: ['npm test', 'bash -n deploy/ssm-release.sh', 'bash deploy/package-release.sh'] },
    },
    artifacts: { 'base-directory': 'release', files: ['**/*', '.revision'] },
  }),
});
artifacts.grantReadWrite(codeBuild, `${pipelineName}/*`);

const statement = (actions, resources, conditions) =>
  new PolicyStatement({ actions, resources, conditions });
const arn = (service, resource, resourceName, account = stack.account) =>
  stack.formatArn({ service, resource, resourceName, account, arnFormat: ArnFormat.SLASH_RESOURCE_NAME });
const deployPolicy = new Policy(stack, 'PipelineActions', {
  roles: [role],
  statements: [
    statement(['codeconnections:UseConnection', 'codestar-connections:UseConnection'], [connection.valueAsString]),
    statement(['codebuild:StartBuild', 'codebuild:BatchGetBuilds'], [codeBuild.projectArn]),
    statement(['ec2:DescribeInstances', 'ssm:DescribeInstanceInformation', 'ssm:ListCommandInvocations', 'ssm:CancelCommand'], ['*']),
    statement(['ssm:SendCommand'], [arn('ssm', 'managed-instance', node.valueAsString)], {
      StringEquals: { 'aws:ResourceTag/SlamcraftDeployTarget': 'production' },
    }),
    statement(['ssm:SendCommand'], [arn('ssm', 'document', 'AWS-RunShellScript', '')]),
    statement(['logs:CreateLogGroup', 'logs:CreateLogStream', 'logs:PutLogEvents'], [
      stack.formatArn({ service: 'logs', resource: 'log-group', resourceName: `/aws/codepipeline/${pipelineName}:*`, arnFormat: ArnFormat.COLON_RESOURCE_NAME }),
    ]),
  ],
});

const action = (category, provider, configuration, input, output) => ({
  name: provider,
  actionTypeId: { category, provider, owner: 'AWS', version: '1' },
  configuration,
  ...(input && { inputArtifacts: [{ name: input }] }),
  ...(output && { outputArtifacts: [{ name: output }] }),
});
const pipeline = new CfnPipeline(stack, 'Pipeline', {
  name: pipelineName,
  pipelineType: 'V2',
  executionMode: 'QUEUED',
  artifactStore: { location: artifacts.bucketName, type: 'S3' },
  roleArn: role.roleArn,
  stages: [
    { name: 'Source', actions: [action('Source', 'CodeStarSourceConnection', {
      ConnectionArn: connection.valueAsString,
      FullRepositoryId: 'ItCouldHaveBeenGreat/Slamcraft',
      BranchName: 'main',
      DetectChanges: 'true',
    }, undefined, 'Source')] },
    { name: 'Test', actions: [action('Build', 'CodeBuild', { ProjectName: codeBuild.projectName }, 'Source', 'Release')] },
    Fn.conditionIf(requireApproval.logicalId, {
      Name: 'Approve',
      Actions: [{
        Name: 'Manual',
        ActionTypeId: { Category: 'Approval', Provider: 'Manual', Owner: 'AWS', Version: '1' },
        Configuration: { CustomData: 'A game server restart closes active rooms.' },
      }],
    }, Aws.NO_VALUE),
    { name: 'Deploy', actions: [action('Deploy', 'EC2', {
      InstanceType: 'SSM_MANAGED_NODE',
      InstanceTagKey: 'SlamcraftDeployTarget',
      InstanceTagValue: 'production',
      TargetDirectory: '/opt/slamcraft/staging',
      PostScript: 'ssm-release.sh',
    }, 'Release')] },
  ],
});
pipeline.node.addDependency(deployPolicy, readArtifacts, role, codeBuild);
const assembly = app.synth();
console.log(readFileSync(assembly.getStackArtifact(stack.artifactId).templateFullPath, 'utf8'));
