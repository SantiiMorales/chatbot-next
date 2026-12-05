import * as cdk from "aws-cdk-lib";
import { CodePipeline, CodePipelineSource, ShellStep } from "aws-cdk-lib/pipelines";
import { Construct } from "constructs";
import { ChatbotStage } from "./chatbot-stage";

const CONNECTION_ARN =
  "arn:aws:codeconnections:us-east-2:746727375193:connection/861cb116-10dd-409b-a7a8-7e316679c688";
const REPO = "SantiiMorales/chatbot-next";
const BRANCH = "release/lambda-v1";

export class PipelineStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const source = CodePipelineSource.connection(REPO, BRANCH, {
      connectionArn: CONNECTION_ARN,
    });

    const pipeline = new CodePipeline(this, "ChatbotPipeline", {
      pipelineName: "chatbot-next-pipeline",
      synth: new ShellStep("Synth", {
        input: source,
        commands: [
          "cd infra",
          "npm ci",
          "npx cdk synth --context mode=pipeline",
        ],
        primaryOutputDirectory: "infra/cdk.out",
      }),
    });

    pipeline.addStage(new ChatbotStage(this, "Prod", {
      env: {
        account: this.account,
        region: this.region,
      },
    }));
  }
}
