import { serve } from "@hono/node-server";

import { createApp } from "./app.js";
import { openDatabase } from "./database.js";

const database = openDatabase();
const port = Number(process.env.PORT ?? 3000);

serve({ fetch: createApp(database).fetch, port });
console.log(`CINEGU API is running on http://localhost:${port}`);
