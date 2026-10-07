import { beforeEach, afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  verify: vi.fn(),
  collect: vi.fn(),
  process: vi.fn(),
  drain: vi.fn(),
  reextract: vi.fn(),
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
vi.mock("./index", () => ({ drainImports: mocks.drain, reextractDocument: mocks.reextract }));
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
  mocks.reextract.mockResolvedValue({ documentId: "selected-document", taskId: "selected-task", status: "queued" });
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

it("re-extracts only the explicitly selected document under the verified operator context", async () => {
  mocks.transaction.mockResolvedValue({ status: "completed", documentStatus: "completed" });
  expect(await runImportCli(["reextract", "selected-document", "--user", "operator", "--establishment", "verified-establishment"])).toBe(0);
  expect(mocks.reextract).toHaveBeenCalledExactlyOnceWith(context, "selected-document");
  expect(mocks.drain).toHaveBeenCalledExactlyOnceWith(context, { documentIds: ["selected-document"], maxTasks: 1 });
  expect(mocks.collect).not.toHaveBeenCalled();
  expect(mocks.stdout).toHaveBeenCalledWith(expect.stringContaining('"status":"completed"'));
});

it("reports durable deferred recovery without claiming completion when its budget did not admit work", async () => {
  mocks.drain.mockResolvedValue({ processed: 0, pending: 1, suspended: false });
  mocks.transaction.mockResolvedValue({ status: "queued", documentStatus: "queued" });
  expect(await runImportCli(["reextract", "selected-document", "--user", "operator"])).toBe(0);
  expect(mocks.drain).toHaveBeenCalledOnce();
  expect(mocks.stdout).toHaveBeenCalledWith(expect.stringContaining('"status":"deferred"'));
  expect(JSON.stringify(mocks.stdout.mock.calls)).not.toContain('"status":"completed"');
});

it.each(["failed", "suspended"])("reports a safe failure after a %s re-extraction", async status => {
  mocks.drain.mockResolvedValue({ processed: 1, pending: status === "suspended" ? 0 : 1, suspended: status === "suspended" });
  mocks.transaction.mockResolvedValue({ status, documentStatus: status });
  expect(await runImportCli(["reextract", "selected-document", "--user", "operator"])).toBe(1);
  expect(mocks.reextract).toHaveBeenCalledOnce();
  expect(mocks.drain).toHaveBeenCalledOnce();
  expect(mocks.disconnect).toHaveBeenCalledOnce();
});

it("reports a fresh invoice conflict without displaying completed recovery", async () => {
  mocks.drain.mockResolvedValue({ processed: 1, pending: 0, suspended: false });
  mocks.transaction.mockResolvedValue({ status: "completed", documentStatus: "conflict" });
  expect(await runImportCli(["reextract", "selected-document", "--user", "operator"])).toBe(1);
  expect(mocks.stdout).toHaveBeenCalledWith(expect.stringContaining('"status":"conflict"'));
  expect(JSON.stringify(mocks.stdout.mock.calls)).not.toContain('"status":"completed"');
});

it.each([
  ["reextract", "--user", "operator"],
  ["reextract", "", "--user", "operator"],
  ["reextract", "selected", "extra", "--user", "operator"],
  ["reextract", "selected", "--user", "operator", "--resume-suspended"],
].map(args => ({ args })))("rejects invalid recovery arguments before accessing business data: $args", async ({ args }) => {
  expect(await runImportCli(args)).toBe(1);
  expect(mocks.verify).not.toHaveBeenCalled();
  expect(mocks.reextract).not.toHaveBeenCalled();
  expect(mocks.drain).not.toHaveBeenCalled();
});
