/** Leaves a line for the morning message. Never worth failing a job over. */
import { londonDay } from "../../tools/social/pick.mjs";

export const report = (call, job, detail) =>
  call("job_reports?on_conflict=job,day", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify([{ job, day: londonDay(Date.now()), ok: true, detail, at: new Date().toISOString() }]) })
    .catch((err) => console.log(`Not reported: ${err.message}`));
