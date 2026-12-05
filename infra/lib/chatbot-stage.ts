import * as cdk from "aws-cdk-lib";
import { Construct } from "constructs";
import { ChatbotStack } from "./chatbot-stack";

export class ChatbotStage extends cdk.Stage {
  constructor(scope: Construct, id: string, props: cdk.StageProps) {
    super(scope, id, props);

    new ChatbotStack(this, "ChatbotStack", {
      env: props.env,
      stackName: "chatbot-prod",
    });
  }
}
