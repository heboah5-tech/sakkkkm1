import * as Sentry from "@sentry/nextjs";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

const server = Sentry.wrapMcpServerWithSentry(new McpServer({
  name: "my-mcp-server",
  version: "1.0.0",
}));

export default server;
