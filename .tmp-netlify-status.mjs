import { spawnSync } from "node:child_process";

const payload = JSON.stringify(JSON.stringify({ site_id: "987a8e55-1028-4fef-acfd-63934ca1589c" }));
const result = spawnSync("npx", ["netlify", "api", "listSiteDeploys", "--data", payload], {
  shell: true,
  encoding: "utf8",
  maxBuffer: 8 * 1024 * 1024,
});
if (result.status !== 0) {
  console.error(result.stderr || result.stdout);
  process.exit(result.status || 1);
}
const deploys = JSON.parse(result.stdout);
console.log(JSON.stringify(deploys.slice(0, 2).map((d) => ({ state: d.state, sha: (d.commit_ref || "").slice(0, 8) })), null, 2));
