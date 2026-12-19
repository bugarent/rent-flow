const { execSync } = require("child_process");
const site = "987a8e55-1028-4fef-acfd-63934ca1589c";

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const head = execSync("git rev-parse origin/main", { encoding: "utf8" }).trim();
  for (let i = 0; i < 40; i++) {
    const out = execSync(
      `npx netlify api listSiteDeploys --data "{\\"site_id\\":\\"${site}\\"}"`,
      { encoding: "utf8" }
    );
    const deploys = JSON.parse(out);
    const d =
      deploys.find((x) => x.commit_ref && x.commit_ref.startsWith(head.slice(0, 7))) ||
      deploys[0];
    console.log(
      JSON.stringify(
        {
          i,
          head,
          id: d.id,
          state: d.state,
          error_message: d.error_message,
          commit_ref: d.commit_ref,
        },
        null,
        2
      )
    );
    if (d.state === "ready" && d.commit_ref && d.commit_ref.startsWith(head.slice(0, 7))) {
      process.exit(0);
    }
    if (d.state === "error" || d.state === "rejected") process.exit(1);
    await sleep(15000);
  }
  process.exit(2);
}

main();
