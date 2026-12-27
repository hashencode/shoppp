import { cleanupTraffic } from "./analytics/service";
import { createApp } from "./http/app";
import type { ApiBindings } from "./http/context";
import { expireDueReservations } from "./inventory/expiry";
import {
  consumeNotificationQueue,
  dispatchPendingNotifications,
} from "./automation/queue-consumer";
import { startScheduledD1Backup } from "./operations/d1-backup";
import { cleanupExpiredAdminAuthState } from "./iam/password-auth";
import { cleanupExpiredIdempotencyClaims } from "./middleware/idempotency";
import { cleanupExpiredStorefrontPreviews } from "./storefront-experience/cleanup";

export { NotificationDeliveryWorkflow } from "./automation/workflows";
export { D1BackupWorkflow } from "./operations/d1-backup";

const app = createApp();

export default {
  fetch: app.fetch,
  async scheduled(
    controller: ScheduledController,
    env: ApiBindings,
    _context: ExecutionContext,
  ): Promise<void> {
    if (controller.cron === "0 0 * * *") {
      await startScheduledD1Backup(env.BACKUP_WORKFLOW, controller.scheduledTime);
      return;
    }
    const scheduledDate = new Date(controller.scheduledTime);
    const tasks: Array<{ name: string; run: () => Promise<unknown> }> = [
      {
        name: "cleanupExpiredStorefrontPreviews",
        run: () => cleanupExpiredStorefrontPreviews(env, scheduledDate),
      },
      { name: "expireDueReservations", run: () => expireDueReservations(env.DB) },
      { name: "cleanupTraffic", run: () => cleanupTraffic(env.DB, controller.scheduledTime) },
      {
        name: "cleanupExpiredAdminAuthState",
        run: () => cleanupExpiredAdminAuthState(env.DB, scheduledDate),
      },
      {
        name: "cleanupExpiredIdempotencyClaims",
        run: () => cleanupExpiredIdempotencyClaims(env.DB, scheduledDate.toISOString()),
      },
      ...(env.NOTIFICATION_QUEUE
        ? [
            {
              name: "dispatchPendingNotifications",
              run: () => dispatchPendingNotifications(env.DB, env.NOTIFICATION_QUEUE!),
            },
          ]
        : []),
    ];
    const failures: Array<{ error: unknown; name: string }> = [];
    for (const task of tasks) {
      try {
        await task.run();
      } catch (error) {
        failures.push({ error, name: task.name });
        console.error(`Scheduled task ${task.name} failed:`, error);
      }
    }
    if (failures.length > 0) {
      throw new AggregateError(
        failures.map((item) => item.error),
        `Scheduled maintenance tasks failed: ${failures.map((item) => item.name).join(", ")}`,
      );
    }
  },
  async queue(
    batch: MessageBatch<unknown>,
    env: ApiBindings,
    _context: ExecutionContext,
  ): Promise<void> {
    await consumeNotificationQueue(batch, env);
  },
} satisfies ExportedHandler<ApiBindings>;
