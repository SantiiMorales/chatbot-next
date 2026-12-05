#!/usr/bin/env node
import * as cdk from "aws-cdk-lib";
import { PipelineStack } from "../lib/pipeline-stack";

const app = new cdk.App();

const env = {
  account: "746727375193",
  region: "us-east-2",
};

new PipelineStack(app, "PipelineStack", {
  env,
  stackName: "chatbot-pipeline",
});
