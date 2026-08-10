import { serve } from "@hono/node-server";

import { createApp } from "./app.js";
import { openDatabase } from "./database.js";

const database = openDatabase();
const port = Number(process.env.PORT ?? 3000);

serve({ fetch: createApp(database).fetch, hostname: "127.0.0.1", port });
console.log(`CINEGU API is running on http://localhost:${port}`);
