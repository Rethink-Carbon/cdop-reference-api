/** CI writes a result file; alert decisions never depend on pnpm forwarding an exit code. */
import { writeFile } from "node:fs/promises";
import { collectDriftChecks } from "./drift-check.js";
const output = process.argv[2];
if (!output) throw new Error("Supply a result file path");
await writeFile(output, JSON.stringify(await collectDriftChecks(), null, 2) + "\n");
