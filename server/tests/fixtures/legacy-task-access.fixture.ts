import { oversightRepository } from "../../src/modules/oversight/oversight.repository.js";
import { vi } from "vitest";
import { collaborationRepository } from "../../src/modules/collaboration/collaboration.repository.js";
import { taskSharesRepository } from "../../src/modules/task-shares/task-shares.repository.js";
import { taskProxiesRepository } from "../../src/modules/general-task-assignments/task-proxies.repository.js";

/** The legacy-task scenarios using this fixture have no shares, active collaboration or proxy grants.
 * Tests for those features use their own explicit grant fixtures. Keep real access resolution under test.
 */
export function mockNoAdditionalTaskGrants() {
  vi.spyOn(oversightRepository, "grant").mockResolvedValue(null);
  vi.spyOn(collaborationRepository, "active").mockResolvedValue(false);
  vi.spyOn(taskSharesRepository, "grant").mockResolvedValue(null);
  vi.spyOn(taskProxiesRepository, "grants").mockResolvedValue([]);
  vi.spyOn(taskProxiesRepository, "forActor").mockResolvedValue([]);
  vi.spyOn(taskProxiesRepository, "isExecutor").mockResolvedValue(false);
}

