/**
 * One video step of the storefront's builder, run in its own process so its long blocking work (ffmpeg, the voice,
 * the render) never stops the web server from answering. Started by `isolatedWriter` in builder.ts with one JSON
 * argument (a `Job`); its last line on stdout is `JOB-RESULT <json>` or `JOB-ERROR <json message>`.
 */
import { Workspace } from "../core/workspace.ts";
import { apiWriter, type Job } from "./builder.ts";

const job = JSON.parse(process.argv[2] ?? "null") as Job | null;
if (!job) throw new Error("job.ts needs one argument: the job as JSON.");
const ws = new Workspace(job.root);
const writer = apiWriter(job.llm);
try {
  const result = job.kind === "video" ? await writer.video(ws, job.slug, job.series, job.pick, job.captions) : await writer.captions(ws, job.slug, job.episode);
  console.log(`JOB-RESULT ${JSON.stringify(result ?? null)}`);
} catch (err) {
  console.log(`JOB-ERROR ${JSON.stringify(err instanceof Error ? err.message : String(err))}`);
  process.exitCode = 1;
}
