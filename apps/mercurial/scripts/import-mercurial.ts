import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
const help = `Mercurial imports (Node 22)\nUsage: pnpm --filter @lpst/mercurial exec node --conditions=react-server --import tsx scripts/import-mercurial.ts <command> --user <id> [--establishment <id>]\n  mbox <path>      Stream and checkpoint a private MBOX, then drain extraction tasks\n  gmail <id>      Collect Gmail history and attachments, then drain extraction tasks\n  drain           Resume queued/expired extraction tasks until exhausted\n  reextract <documentId>  Owner requests fresh extraction of one completed nonusable document\n  --resume-suspended  Explicitly retry Gmail authorization/quota suspensions once\n  --help          Show help without connecting to services\nRe-extraction retains the private original and prior observations. A deferred result remains queued.\nSuspended and permanent failures remain visible; they do not loop. No private content is logged.`;
class CollectionIncomplete extends Error {}
class ProviderSuspended extends Error {}
async function main(args: string[]) {
  const { values, positionals } = parseArgs({
    args,
    options: {
      user: { type: "string" },
      establishment: { type: "string" },
      help: { type: "boolean" },
      "resume-suspended": { type: "boolean" },
    },
    allowPositionals: true,
  });
  if (values.help) {
    console.log(help);
    return;
  }
  const [command, input] = positionals;
  if (
    !values.user ||
    !["mbox", "gmail", "drain", "reextract"].includes(command ?? "") ||
    (command !== "drain" && !input) ||
    (command === "reextract" && (positionals.length !== 2 || !input?.trim() || input.length > 200 || /[\u0000-\u001f\u007f]/.test(input) || values["resume-suspended"]))
  )
    throw new Error(
      "Arguments invalides. --user est obligatoire. Utilisez --help.",
    );
  const { database } = await import("@lpst/mercurial-database");
  try {
    const { requireAccessContext, accessContextForUser, withMercurialTransaction } =
      await import("../lib/mercurial/data");
    const { drainImports, reextractDocument } = await import("../lib/imports");
    const context = values.establishment
      ? await requireAccessContext(values.user, values.establishment)
      : await accessContextForUser(values.user);
    if (command === "reextract") {
      const receipt = await reextractDocument(context, input);
      const result = await drainImports(context, { documentIds: [receipt.documentId], maxTasks: 1 });
      const current = await withMercurialTransaction(context, async tx => {
        const task = await tx.mercurialImportTask.findFirstOrThrow({ where: { establishmentId: context.establishmentId, documentId: receipt.documentId } });
        const document = await tx.mercurialDocument.findFirstOrThrow({ where: { establishmentId: context.establishmentId, id: receipt.documentId } });
        return { status: task.status, documentStatus: document.status };
      });
      const completed = current.status === "completed" && current.documentStatus === "completed";
      const deferred = result.processed === 0 && ["queued", "processing"].includes(current.status);
      const status = completed ? "completed" : deferred ? "deferred" : current.documentStatus === "conflict" ? "conflict" : current.status;
      console.log(JSON.stringify({ documentId: receipt.documentId, ...result, status }));
      if (result.suspended || current.status === "suspended") throw new ProviderSuspended();
      if (!completed && !deferred) throw new Error("Re-extraction incomplete");
      return;
    }
    if (command === "mbox") {
      const { importMbox } = await import("../lib/imports/mbox");
      console.log(JSON.stringify(await importMbox(context, input)));
    }
    let collectionFailed = false;
    if (command === "gmail") {
      try {
        const {
          collectGmailPage,
          processNextGmailMessage,
          resumeSuspendedGmailMessages,
        } = await import("../lib/imports/gmail");
        if (values["resume-suspended"])
          await resumeSuspendedGmailMessages(context, input);
        let collecting = true;
        while (collecting) {
          const result = await collectGmailPage(context, input);
          collecting = result.state !== "idle";
          if (result.state === "busy")
            await new Promise((r) => setTimeout(r, 1000));
        }
        while (true) {
          if (await processNextGmailMessage(context, input)) continue;
          const pending = await withMercurialTransaction(context, async (tx) => {
            const cp = await tx.mercurialGmailCheckpoint.findFirst({
              where: {
                establishmentId: context.establishmentId,
                connectionId: input,
              },
            });
            return cp
              ? tx.mercurialGmailMessage.count({
                  where: {
                    establishmentId: context.establishmentId,
                    checkpointId: cp.id,
                    status: { in: ["queued", "processing"] },
                  },
                })
              : 0;
          });
          if (!pending) break;
          await new Promise((r) => setTimeout(r, 1000));
        }
      } catch {
        collectionFailed = true;
      }
    }
    let providerSuspended = false;
    while (true) {
      const result = await drainImports(context);
      console.log(JSON.stringify(result));
      if (result.suspended) { providerSuspended = true; break; }
      if (!result.pending) break;
      await new Promise((r) => setTimeout(r, 1000));
    }
    const failures = await withMercurialTransaction(context, async (tx) => ({
      documents: await tx.mercurialImportTask.count({
        where: {
          establishmentId: context.establishmentId,
          status: { in: ["failed", "suspended"] },
        },
      }),
      messages: await tx.mercurialGmailMessage.count({
        where: {
          establishmentId: context.establishmentId,
          status: { in: ["failed", "suspended"] },
        },
      }),
      archives: await tx.$queryRaw<
        Array<{ failures: bigint }>
      >`SELECT COALESCE(SUM(jsonb_array_length(issues)),0)::bigint AS failures FROM archive_checkpoint WHERE "establishmentId"=${context.establishmentId}`,
    }));
    console.log(
      JSON.stringify({
        failedDocuments: failures.documents,
        failedMessages: failures.messages,
        archiveIssues: Number(failures.archives[0]?.failures ?? 0),
      }),
    );
    if (providerSuspended) throw new ProviderSuspended();
    if (collectionFailed) throw new CollectionIncomplete();
  } finally {
    await database.$disconnect();
  }
}
export async function runImportCli(args: string[]): Promise<number> {
  try {
    await main(args);
    return 0;
  } catch (error) {
    console.error(
      error instanceof ProviderSuspended
        ? "Traitement IA suspendu ; les originaux restent en attente. Rétablissez l’accès fournisseur puis relancez explicitement le document suspendu depuis Documents."
        : error instanceof CollectionIncomplete
        ? "La collecte Gmail a échoué ; les tâches déjà enregistrées ont été traitées. Relancez la collecte plus tard."
        : error instanceof Error &&
            error.message.startsWith("Arguments invalides")
          ? error.message
          : "Import interrompu ; progression conservée. Consultez les statuts privés et relancez la commande.",
    );
    return 1;
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  void runImportCli(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
