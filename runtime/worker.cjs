const { execFile } = require("node:child_process"),
  path = require("node:path");
const bin = path.join(process.cwd(), "runtime", "epoch-runtime");
const programs = [
  "11111111111111111111111111111111",
  "ComputeBudget111111111111111111111111111111",
];
function execute(task) {
  return new Promise((resolve, reject) => {
    if (
      typeof task.wire !== "string" ||
      task.wire.length > 1700 ||
      task.accounts.length > 12 ||
      task.accounts.some(([k, w]) => !w && !programs.includes(k))
    )
      return reject(Error("Unsupported task"));
    let proc = execFile(
      bin,
      [],
      { timeout: 12000, maxBuffer: 32768 },
      (err, stdout) => {
        if (err)
          return reject(
            Error("Signature, runtime or historical state check failed"),
          );
        try {
          resolve(JSON.parse(stdout));
        } catch {
          reject(Error("Invalid response"));
        }
      },
    );
    proc.stdin.on("error", () => {});
    proc.stdin.end(JSON.stringify(task));
  });
}
module.exports = execute;
