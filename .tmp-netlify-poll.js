const { execSync } = require("child_process");
const site = "987a8e55-1028-4fef-acfd-63934ca1589c";
const commit = "557e679";

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  for (let i = 0; i < 40; i++) {
    const out = execSync(
      `npx netlify api listSiteDeploys --data "{\\"site_id\\":\\"${site}\\"}"`,
      { encoding: "utf8" }
    );
    const deploys = JSON.parse(out);
    const d =
      deploys.find((x) => x.commit_ref && x.commit_ref.startsWith(commit)) ||
      deploys[0];
    console.log(
      JSON.stringify(
        {
          i,
          id: d.id,
          state: d.state,
          error_message: d.error_message,
          commit_ref: d.commit_ref,
          created_at: d.created_at,
        },
        null,
        2
      )
    );
    if (d.state === "ready") process.exit(0);
    if (d.state === "error" || d.state === "rejected") process.exit(1);
    await sleep(15000);
  }
  process.exit(2);
}

main();
