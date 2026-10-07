import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { expect, it } from "vitest";
const exec = promisify(execFile);
it("prints operator help without loading any database or provider credentials", async () => {
  const { stdout } = await exec(
    process.execPath,
    [
      "--conditions=react-server",
      "--import",
      "tsx",
      "scripts/import-mercurial.ts",
      "--help",
    ],
    {
      env: {
        ...process.env,
        DATABASE_URL: "",
        OPENCODE_API_KEY: "",
        R2_BUCKET: "",
      },
    },
  );
  expect(stdout).toContain("mbox");
  expect(stdout).toContain("--user");
  expect(stdout).toContain("drain");
  expect(stdout).toContain("--resume-suspended");
  expect(stdout).toContain("reextract <documentId>");
});
it("rejects an absent verified operator identity before loading a database", async () => {
  await expect(
    exec(
      process.execPath,
      [
        "--conditions=react-server",
        "--import",
        "tsx",
        "scripts/import-mercurial.ts",
        "drain",
      ],
      { env: { ...process.env, DATABASE_URL: "" } },
    ),
  ).rejects.toMatchObject({
    code: 1,
    stderr: expect.stringContaining("--user"),
  });
});
