import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ drain: vi.fn() }));
vi.mock("../auth-api", () => ({ requireApiSession: vi.fn() }));
vi.mock(".", () => ({ drainImports: mocks.drain, IMPORT_DRAIN_RESERVE_MS: 35_000 }));
import { drainImportsBefore } from "./route-budget";
const context = { userId: "member", establishmentId: "tenant" };
afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks(); });
it.each([{ documentIds: undefined }, { documentIds: [] }, { documentIds: ["selected"] }])("forwards the selection and remaining deadline: $documentIds", async ({ documentIds }) => {
  vi.spyOn(Date, "now").mockReturnValue(1000);
  await drainImportsBefore(context, 81_000, { documentIds });
  expect(mocks.drain).toHaveBeenCalledExactlyOnceWith(context, { budgetMs: 80_000, documentIds });
});
it.each([0, 34_999, 35_000])("does not invoke a worker with only %i ms left", async remaining => {
  vi.spyOn(Date, "now").mockReturnValue(1000);
  await drainImportsBefore(context, 1000 + remaining, { documentIds: ["selected"] });
  expect(mocks.drain).not.toHaveBeenCalled();
});
