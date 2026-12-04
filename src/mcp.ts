// mcp.ts
// Esta va a ser nuestro mcp client para que sea intermediario entre el mcp server y el chatbot
import { createMCPClient, type MCPClient } from '@ai-sdk/mcp';
import { StdioMCPTransport } from '@ai-sdk/mcp/mcp-stdio';
import { join } from 'path/win32';

let clientPromise: Promise<MCPClient> | undefined;

function getClient() {
  clientPromise ??= createMCPClient({
    transport: new StdioMCPTransport({
      command: 'node',
      args: [join(import.meta.dirname, '../rootnet-mcp/dist/mcp_server.js')],
      env: {
        ROOTNET_TOKEN: process.env.ROOTNET_TOKEN ?? '',
      },
    }),
  });
  return clientPromise;
}

export async function getRootnetTools(): Promise<Awaited<ReturnType<MCPClient['tools']>>> {
  return (await getClient()).tools();
}

export async function closeMcp() {
  if (!clientPromise) return;
  await (await clientPromise).close();
  clientPromise = undefined;
}
