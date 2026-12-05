#!/usr/bin/env node
import * as cdk from "aws-cdk-lib";
import { ChatbotStack } from "../lib/chatbot-stack";
import { PipelineStack } from "../lib/pipeline-stack";

const app = new cdk.App();

const env = {
  account: "746727375193",
  region: "us-east-2",
};

const mode = app.node.tryGetContext("mode") ?? "standalone";

if (mode === "pipeline") {
  new PipelineStack(app, "PipelineStack", {
    env,
    stackName: "chatbot-pipeline",
  });
} else {
  new ChatbotStack(app, "ChatbotStack", {
    env,
    stackName: "chatbot-prod",
  });
}
