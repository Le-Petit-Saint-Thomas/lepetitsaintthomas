import { beforeEach, afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  verify: vi.fn(),
  collect: vi.fn(),
  process: vi.fn(),
  drain: vi.fn(),
  disconnect: vi.fn(),
  transaction: vi.fn(),
  stdout: vi.fn(),
  stderr: vi.fn(),
}));
vi.mock("@lpst/mercurial-database", () => ({
  database: { $disconnect: mocks.disconnect },
}));
vi.mock("../mercurial/data", () => ({
  requireAccessContext: mocks.verify,
  accessContextForUser: mocks.verify,
  withMercurialTransaction: mocks.transaction,
}));
vi.mock("./index", () => ({ drainImports: mocks.drain }));
vi.mock("./gmail", () => ({
  collectGmailPage: mocks.collect,
  processNextGmailMessage: mocks.process,
  resumeSuspendedGmailMessages: vi.fn(),
}));
import { runImportCli } from "../../scripts/import-mercurial";
const context = {
  userId: "operator",
  establishmentId: "verified-establishment",
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.verify.mockResolvedValue(context);
  mocks.collect.mockRejectedValue(new Error("PRIVATE_PROVIDER_PAYLOAD"));
  mocks.drain.mockResolvedValue({ processed: 1, pending: 0 });
  mocks.transaction.mockResolvedValue({
    documents: 0,
    messages: 0,
    archives: [{ failures: 0n }],
  });
  vi.spyOn(console, "log").mockImplementation(mocks.stdout);
  vi.spyOn(console, "error").mockImplementation(mocks.stderr);
});
afterEach(() => vi.restoreAllMocks());
it("drains existing durable tasks after one listing failure then returns a safe nonzero CLI result", async () => {
  const code = await runImportCli([
    "gmail",
    "connection",
    "--user",
    "operator",
    "--establishment",
    "verified-establishment",
  ]);
  expect(mocks.drain).toHaveBeenCalledExactlyOnceWith(context);
  expect(mocks.collect).toHaveBeenCalledTimes(1);
  expect(code).toBe(1);
  expect(mocks.stderr).toHaveBeenCalledWith(
    expect.stringContaining("collecte"),
  );
  expect(
    JSON.stringify([mocks.stdout.mock.calls, mocks.stderr.mock.calls]),
  ).not.toContain("PRIVATE_PROVIDER_PAYLOAD");
  expect(mocks.disconnect).toHaveBeenCalledOnce();
});
it("does not drain business data when operator membership verification fails", async () => {
  mocks.verify.mockRejectedValue(new Error("PRIVATE_AUTH_FAILURE"));
  expect(
    await runImportCli([
      "gmail",
      "connection",
      "--user",
      "operator",
      "--establishment",
      "foreign",
    ]),
  ).toBe(1);
  expect(mocks.drain).not.toHaveBeenCalled();
  expect(mocks.collect).not.toHaveBeenCalled();
  expect(JSON.stringify(mocks.stderr.mock.calls)).not.toContain(
    "PRIVATE_AUTH_FAILURE",
  );
});
it("ends the CLI with a visible suspension while leaving pending originals queued", async () => {
  mocks.drain
    .mockResolvedValueOnce({ processed: 1, pending: 2, suspended: true })
    .mockResolvedValue({ processed: 0, pending: 0, suspended: false });
  const code = await runImportCli(["drain", "--user", "operator"]);
  expect(code).toBe(1);
  expect(mocks.drain).toHaveBeenCalledOnce();
  expect(mocks.stderr).toHaveBeenCalledWith(expect.stringContaining("suspendu"));
  expect(mocks.disconnect).toHaveBeenCalledOnce();
});
