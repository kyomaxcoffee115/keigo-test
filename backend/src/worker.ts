import { Hono } from "hono";

import { errorResponse } from "./errors.js";
import { registerWorkerAssetRoutes } from "./workerAssets.js";
import { registerWorkerAdminRoutes } from "./workerAdmin.js";
import { registerWorkerAuthRoutes, type WorkerBindings } from "./workerAuth.js";
import { registerWorkerReservationRoutes } from "./workerReservations.js";
import { registerWorkerProcurementRoutes } from "./workerProcurement.js";
import { registerWorkerOperationRoutes } from "./workerOperations.js";
import { registerWorkerMaintenanceRoutes } from "./workerMaintenance.js";
import { registerWorkerStocktakeRoutes } from "./workerStocktakes.js";
import { registerWorkerSaasRoutes } from "./workerSaas.js";

const app = new Hono<{ Bindings: WorkerBindings }>();

app.use("/api/*", async (context, next) => {
  if (["POST", "PATCH", "DELETE"].includes(context.req.method)) {
    const origin = context.req.header("Origin");
    if (origin && origin !== new URL(context.req.url).origin) {
      return context.json(
        {
          error: {
            code: "INVALID_ORIGIN",
            message: "許可されていない送信元です。",
          },
        },
        403,
      );
    }
  }
  await next();
});
app.onError(errorResponse);
app.get("/api/health", (context) =>
  context.json({ status: "ok", runtime: "workers" }),
);
registerWorkerSaasRoutes(app);
registerWorkerAuthRoutes(app);
registerWorkerAdminRoutes(app);
registerWorkerAssetRoutes(app);
registerWorkerReservationRoutes(app);
registerWorkerProcurementRoutes(app);
registerWorkerOperationRoutes(app);
registerWorkerMaintenanceRoutes(app);
registerWorkerStocktakeRoutes(app);

export default app;
