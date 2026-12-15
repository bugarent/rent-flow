import { execSync } from "node:child_process";

const data = JSON.stringify({ site_id: "987a8e55-1028-4fef-acfd-63934ca1589c" });
const raw = execSync(`npx netlify api listSiteDeploys --data ${JSON.stringify(data)}`, {
  encoding: "utf8",
  maxBuffer: 10 * 1024 * 1024,
  shell: true,
});
const deploys = JSON.parse(raw);
const target = "9f1d44f6";
const match = deploys.find((x) => (x.commit_ref || "").startsWith(target));
console.log(JSON.stringify(deploys.slice(0, 3).map((x) => ({ state: x.state, commit: (x.commit_ref || "").slice(0, 8) })), null, 2));
if (!match) process.exit(3);
console.log("TARGET", match.state);
process.exit(match.state === "ready" ? 0 : 2);
