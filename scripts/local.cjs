// Loopback-only demo. Only serve build assets and the recorded replay API.
const http = require("node:http");
const fs = require("node:fs");
const { serve } = require("../runtime/coordinator.cjs");
const types = {
  html: "text/html",
  js: "text/javascript",
  css: "text/css",
  woff2: "font/woff2",
  wasm: "application/wasm",
  json: "application/json",
  circom: "text/plain",
  zkey: "application/octet-stream",
};
const host = "127.0.0.1:8917";
http
  .createServer((req, res) => {
    const reject = () =>
      res
        .writeHead(404, { "Content-Type": "application/json" })
        .end(
          JSON.stringify({
            error: "Offline mode. Use the recorded slot or configure Vercel.",
          }),
        );
    if (req.headers.host !== host) return reject();
    const u = new URL(req.url, "http://" + host);
    if (
      u.pathname === "/execute" &&
      u.searchParams.get("source") === "recorded" &&
      req.headers.origin === "http://" + host
    )
      return serve(req, res);
    const file =
      u.pathname === "/"
        ? "index.html"
        : u.pathname === "/sample"
          ? "sample.json"
          : u.pathname.slice(1);
    if (
      req.method !== "GET" ||
      !/^[-\w]+\.\w+$/.test(file) ||
      !fs.existsSync("public/" + file)
    )
      return reject();
    res.setHeader(
      "Content-Type",
      types[file.split(".")[1]] || "application/octet-stream",
    );
    fs.createReadStream("public/" + file).pipe(res);
  })
  .listen(8917, "127.0.0.1", () =>
    console.log("Recorded replay at http://" + host),
  );
