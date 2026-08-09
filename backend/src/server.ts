import { serve } from "@hono/node-server";

import { createApp } from "./app.js";
import { openDatabase } from "./database.js";

const database = openDatabase();
const port = Number(process.env.PORT ?? 3000);
const server = serve({ fetch: createApp(database).fetch, port }, (info) => {
  console.log(`API server is running at http://localhost:${info.port}`);
});

const shutdown = () => {
  server.close(() => {
    database.close();
    process.exit(0);
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
