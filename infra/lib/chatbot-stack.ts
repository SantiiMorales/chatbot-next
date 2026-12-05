import * as path from "path";
import * as cdk from "aws-cdk-lib";
import * as cloudwatch from "aws-cdk-lib/aws-cloudwatch";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as logs from "aws-cdk-lib/aws-logs";
import { Construct } from "constructs";

export class ChatbotStack extends cdk.Stack {
  public readonly functionUrl: cdk.CfnOutput;
  public readonly table: dynamodb.Table;

  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    this.table = new dynamodb.Table(this, "ChatSessions", {
      tableName: "chat-sessions",
      partitionKey: { name: "sessionId", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "messageId", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: "expiresAt",
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    const fn = new lambda.DockerImageFunction(this, "ChatbotFunction", {
      functionName: "chatbot-prod",
      architecture: lambda.Architecture.X86_64,
      memorySize: 1024,
      timeout: cdk.Duration.seconds(60),
      tracing: lambda.Tracing.ACTIVE,
      code: lambda.DockerImageCode.fromImageAsset(path.join(__dirname, "..", ".."), {
        file: "Dockerfile.chatbot",
        exclude: [
          ".git",
          ".env",
          ".dockerignore",
          ".gitignore",
          "BRANCHES.md",
          "README.md",
          "build",
          "**/build",
          "infra",
          "node_modules",
          "**/node_modules",
          "public",
          "rootnet-mcp",
        ],
      }),
      environment: {
        TABLE_NAME: this.table.tableName,
        OPENCODE_API_PARAM: "/chatbot/prod/OPENCODE_API",
        ROOTNET_TOKEN_PARAM: "/chatbot/prod/ROOTNET_TOKEN",
      },
    });

    this.table.grantReadWriteData(fn);

    fn.addToRolePolicy(new iam.PolicyStatement({
      actions: ["ssm:GetParameter"],
      resources: [
        `arn:${this.partition}:ssm:${this.region}:${this.account}:parameter/chatbot/prod/*`,
      ],
    }));

    fn.addToRolePolicy(new iam.PolicyStatement({
      actions: ["kms:Decrypt"],
      resources: ["*"],
      conditions: {
        StringEquals: {
          "kms:ViaService": `ssm.${this.region}.amazonaws.com`,
        },
      },
    }));

    new logs.LogRetention(this, "ChatbotLogsRetention", {
      logGroupName: `/aws/lambda/${fn.functionName}`,
      retention: logs.RetentionDays.TWO_WEEKS,
    });

    const fnUrl = fn.addFunctionUrl({
      authType: lambda.FunctionUrlAuthType.NONE,
      invokeMode: lambda.InvokeMode.RESPONSE_STREAM,
      cors: {
        allowedOrigins: ["*"],
        allowedMethods: [
          lambda.HttpMethod.GET,
          lambda.HttpMethod.POST,
          lambda.HttpMethod.OPTIONS,
        ],
        allowedHeaders: ["content-type"],
        maxAge: cdk.Duration.hours(24),
      },
    });

    fn.metricErrors({ period: cdk.Duration.minutes(5) }).createAlarm(this, "ChatbotErrorsAlarm", {
      threshold: 5,
      evaluationPeriods: 1,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      alarmDescription: "Errores de la Lambda del chatbot en los últimos 5 minutos",
    });

    fn.metricInvocations({ period: cdk.Duration.minutes(5) }).createAlarm(this, "ChatbotInvocationsAlarm", {
      threshold: 1000,
      evaluationPeriods: 1,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      alarmDescription: "Volumen alto de invocaciones al chatbot en los últimos 5 minutos",
    });

    this.functionUrl = new cdk.CfnOutput(this, "ChatbotFunctionUrl", {
      value: fnUrl.url,
      description: "URL pública de la Function URL del chatbot",
    });

    new cdk.CfnOutput(this, "ChatSessionsTableName", {
      value: this.table.tableName,
      description: "Nombre de la tabla DynamoDB de sesiones",
    });

    new cdk.CfnOutput(this, "ChatbotFunctionName", {
      value: fn.functionName,
      description: "Nombre de la función Lambda del chatbot",
    });
  }
}
