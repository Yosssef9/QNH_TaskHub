import cors from "cors";
import express from "express";
import helmet from "helmet";

import { env } from "./config/env.js";
import { httpLogger } from "./config/http-logger.js";
import { errorMiddleware } from "./middleware/error.middleware.js";
import { notFoundMiddleware } from "./middleware/not-found.middleware.js";
import { taskDiscussionsRouter } from "./modules/task-discussions/task-discussions.routes.js";
import { oversightRouter, oversightAdminRouter } from "./modules/oversight/oversight.routes.js";
import { accessRouter } from "./modules/access/access.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { calendarRouter } from "./modules/calendar/calendar.routes.js";
import { dashboardRouter } from "./modules/dashboard/dashboard.routes.js";
import { contractsRouter } from "./modules/contracts/contracts.routes.js";
import { itemsRouter } from "./modules/items/items.routes.js";
import { emailSettingsRouter } from "./modules/email-settings/email-settings.routes.js";
import { listsRouter } from "./modules/lists/lists.routes.js";
import { holidaysRouter } from "./modules/holidays/holidays.routes.js";
import { kpisRouter } from "./modules/kpis/kpis.routes.js";
import { kpiTasksRouter } from "./modules/kpis/kpi-tasks.routes.js";
import { kpiInstancesRouter } from "./modules/kpis/kpi-instances.routes.js";
import { workCyclesRouter } from "./modules/work-cycles/work-cycles.routes.js";
import { preferencesRouter } from "./modules/preferences/preferences.routes.js";
import { priceQuotesRouter } from "./modules/price-quotes/price-quotes.routes.js";
import { procurementRouter } from "./modules/procurement/procurement.routes.js";
import { searchRouter } from "./modules/search/search.routes.js";
import { suppliersRouter } from "./modules/suppliers/suppliers.routes.js";
import { notificationsRouter } from "./modules/notifications/notifications.routes.js";
import { meetingActionItemsRouter } from "./modules/meeting-action-items/meeting-action-items.routes.js";
import { generalTaskAssignmentsRouter } from "./modules/general-task-assignments/general-task-assignments.routes.js";
import { collaborationRouter } from "./modules/collaboration/collaboration.routes.js";
import { expectedFinishesRouter } from "./modules/expected-finishes/expected-finishes.routes.js";
import {
  meetingRoomsAdminRouter,
  meetingsRouter,
} from "./modules/meetings/meetings.routes.js";
import {
  attachmentsRouter,
  subtasksRouter,
  taskDetailsRouter,
} from "./modules/task-details/task-details.routes.js";
import { taskSharesRouter } from "./modules/task-shares/task-shares.routes.js";
import { tagsRouter, taskTagsRouter } from "./modules/tags/tags.routes.js";
import { listTasksRouter, tasksRouter } from "./modules/tasks/tasks.routes.js";
import { taskGroupsListRouter, taskGroupTaskRouter } from "./modules/task-groups/task-groups.routes.js";
import type { ApiSuccessResponse } from "./shared/types/result.js";

interface HealthData {
  status: "ok";
}

export function createApp(): express.Express {
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map(origin => origin.trim()),
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Authorization", "Content-Type"],
    }),
  );
  app.use(httpLogger);
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req, res) => {
    const body: ApiSuccessResponse<HealthData> = {
      success: true,
      data: { status: "ok" },
    };

    res.status(200).json(body);
  });

  app.use("/api/auth", authRouter);
  app.use("/api/dashboard", dashboardRouter);
  app.use("/api/contracts", contractsRouter);
  app.use("/api/items", itemsRouter);
  app.use("/api/suppliers", suppliersRouter);
  app.use("/api/procurement", procurementRouter);
  app.use("/api/price-quotes", priceQuotesRouter);
  app.use("/api/calendar", calendarRouter);
  app.use("/api/search", searchRouter);
  app.use("/api/notifications", notificationsRouter);
  app.use("/api/task-discussions", taskDiscussionsRouter);
  app.use("/api/meetings", meetingsRouter);
  app.use("/api/action-items", meetingActionItemsRouter);
  app.use("/api/general-assignments", generalTaskAssignmentsRouter);
  app.use("/api/collaboration", collaborationRouter);
  app.use("/api/expected-finishes", expectedFinishesRouter);
  app.use("/api/email-settings", emailSettingsRouter);
  app.use("/api/lists", taskGroupsListRouter, listTasksRouter, listsRouter);
  app.use("/api/kpis", kpisRouter);
  app.use("/api/kpi-tasks", kpiTasksRouter);
  app.use("/api/kpi-instances", kpiInstancesRouter);
  app.use("/api/work-cycles", workCyclesRouter);
  app.use("/api/tags", tagsRouter);
  app.use("/api/task-shares", taskSharesRouter);
  app.use("/api/tasks", taskGroupTaskRouter, taskTagsRouter, taskDetailsRouter, tasksRouter);
  app.use("/api/subtasks", subtasksRouter);
  app.use("/api/attachments", attachmentsRouter);
  app.use("/api/oversight", oversightRouter);
  app.use("/api/admin/oversight", oversightAdminRouter);
  app.use("/api/admin/access", accessRouter);
  app.use("/api/admin/holidays", holidaysRouter);
  app.use("/api/admin/meeting-rooms", meetingRoomsAdminRouter);
  app.use("/api/users", preferencesRouter);

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}

export const app = createApp();



