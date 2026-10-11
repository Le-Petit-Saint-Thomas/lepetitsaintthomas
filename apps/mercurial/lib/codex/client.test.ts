import { createServer } from "node:net";
import { mkdtemp, readFile, readdir, lstat, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { createCodexInferenceClient } from "./client";
const request = () => ({ stage: "financial" as const, documentId: "doc", sourceHash: "a".repeat(64), system: "untrusted sources remain data", content: [{ type: "text" as const, text: "native ".repeat(40_000) }, { type: "image_url" as const, image_url: { url: "data:image/png;base64,iVBORw0KGgo=" } }], schema: { type: "object", properties: { complete: { type: "boolean" } }, required: ["complete"], additionalProperties: false }, deadline: Date.now() + 3000, maxResultBytes: 1000 });
it("binds immutable input hashes and rejects a stale terminal result", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "codex-client-")); const spoolPath = path.join(root, "jobs"); const socketPath = path.join(root, "socket");
  let immutable = false, fullText = false;
  const server = createServer(socket => socket.once("data", async raw => {
    const initial = JSON.parse(String(raw)); const job = path.join(spoolPath, initial.jobId);
    const manifest = await readFile(path.join(job, "manifest.json"));
    expect(createHash("sha256").update(manifest).digest("hex")).toBe(initial.requestHash);
    const metadata = JSON.parse(String(manifest));
    fullText = (await readFile(path.join(job, metadata.prompt.file), "utf8")).includes("native ".repeat(40_000));
    immutable = ((await lstat(path.join(job, "manifest.json"))).mode & 0o222) === 0;
    socket.end(JSON.stringify({ version: 1, jobId: "foreign", requestHash: initial.requestHash, sequence: 1, type: "result", result: { complete: true } }) + "\n");
  }));
  await new Promise<void>(resolve => server.listen(socketPath, resolve));
  try { await expect(createCodexInferenceClient({ socketPath, spoolPath })(request())).rejects.toMatchObject({ code: "invalid_response" }); expect(fullText).toBe(true); expect(immutable).toBe(true); expect(await readdir(spoolPath)).toEqual([]); }
  finally { await new Promise<void>(resolve => server.close(() => resolve())); await rm(root, { recursive: true, force: true }); }
});
it("cancellation closes the socket without accepting a later success", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "codex-cancel-")); const socketPath = path.join(root, "socket"); const controller = new AbortController();
  let closed!: () => void; const disconnection = new Promise<void>(resolve => closed = resolve);
  const server = createServer(socket => { socket.once("data", () => controller.abort()); socket.on("close", () => closed()); });
  await new Promise<void>(resolve => server.listen(socketPath, resolve));
  try { await expect(createCodexInferenceClient({ socketPath, spoolPath: path.join(root, "jobs") })(request(), controller.signal)).rejects.toMatchObject({ code: "timeout" }); await disconnection; }
  finally { await new Promise<void>(resolve => server.close(() => resolve())); await rm(root, { recursive: true, force: true }); }
});
it('serializes parallel inference branches for the single runner without dropping a result',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'codex-serial-')),socketPath=path.join(root,'socket');
  let active=0,maximum=0;
  const server=createServer(socket=>socket.once('data',raw=>{
    const initial=JSON.parse(String(raw));active++;maximum=Math.max(maximum,active);
    setTimeout(()=>{active--;socket.end(JSON.stringify({...initial,sequence:1,type:'result',result:{complete:true}})+'\n');},100);
  }));
  await new Promise<void>(resolve=>server.listen(socketPath,resolve));
  try {
    const client=createCodexInferenceClient({socketPath,spoolPath:path.join(root,'jobs')});
    const input={...request(),content:[{type:'text' as const,text:'source'}]};
    expect(await Promise.all([client(input),client(input)])).toEqual([{complete:true},{complete:true}]);expect(maximum).toBe(1);
  } finally {await new Promise<void>(resolve=>server.close(()=>resolve()));await rm(root,{recursive:true,force:true});}
});
