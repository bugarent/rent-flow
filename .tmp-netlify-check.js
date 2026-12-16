const { execSync } = require("child_process");
const raw = execSync(
  `npx --yes netlify api listSiteDeploys --data "{\\"site_id\\":\\"987a8e55-1028-4fef-acfd-63934ca1589c\\"}"`,
  { encoding: "utf8", maxBuffer: 20e6 },
);
const d = JSON.parse(raw)
  .slice(0, 4)
  .map((x) => ({
    state: x.state,
    commit: (x.commit_ref || "").slice(0, 8),
    created: x.created_at,
  }));
console.log(JSON.stringify(d, null, 2));
