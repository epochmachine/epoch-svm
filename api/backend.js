const net = require("../cloud.cjs");
module.exports = async (req, res) => {
  const fail = (code, error) => res.status(code).json({ error });
  try {
    const url = new URL(req.url, "https://localhost");
    const ep =
      url.searchParams.get("ep") || req.query.ep || url.pathname.slice(1);
    if (typeof ep !== "string" || !/^([a-z]+)(\/[a-z0-9]+)?$/.test(ep))
      return fail(400, "Invalid route");
    url.searchParams.delete("ep");
    const path = "/" + ep;
    if (path === "/api/epoch" && req.method === "GET")
      return require("../epoch.cjs").serve(req, res);
    const r = {
      url: path + url.search,
      method: req.method,
      headers: req.headers,
    };
    res.setHeader("Cache-Control", "no-store");
    if (
      req.method === "POST" &&
      req.headers.origin !== "https://" + req.headers.host
    )
      return fail(403, "Same origin required");
    if (path.startsWith("/api/") && req.method === "GET")
      return await require("../chain.cjs")(r, res);
    if (/^\/slot\/\d{1,10}$/.test(path))
      return await require("../slot.cjs").specific(+path.split("/")[2], res);
    if (path === "/slot") return await require("../slot.cjs").serve(r, res);
    if (path === "/execute")
      return await require("../runtime/coordinator.cjs").serve(r, res);
    if (req.method !== "POST") return fail(404, "Unknown endpoint");
    const d = req.body;
    if (!d || typeof d !== "object" || JSON.stringify(d).length > 12000)
      return fail(400, "Invalid body");
    if (path.startsWith("/net/")) {
      if (
        req.headers["x-epoch-client"] !== "1" ||
        (req.headers["sec-fetch-site"] &&
          req.headers["sec-fetch-site"] !== "same-origin")
      )
        return fail(403, "Same-origin client required");
      const session = require("../session.cjs");
      if (path === "/net/session") return session.bootstrap(req, res, d);
      if (!session.readRoom(req)) return fail(401, "Worker session required");
      return await net(path, d, req, res);
    }
    if (path === "/rpc") {
      const { method, params, id } = d;
      if (
        ![
          "getLatestBlockhash",
          "getSignatureStatuses",
          "getTransaction",
          "getGenesisHash",
        ].includes(method) ||
        JSON.stringify(d).length > 2048
      )
        return fail(400, "Unsupported request");
      const result = await fetch(require("../rpc.cjs")(), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ method, params, id, jsonrpc: "2.0" }),
      });
      return res.status(result.status).json(await result.json());
    }
    return fail(404, "Unknown endpoint");
  } catch (e) {
    console.error(
      "Epoch",
      e.name,
      String(e.message).split("https:")[0].slice(0, 120),
    );
    if (!res.headersSent)
      return fail(503, "Service unavailable. Retry shortly.");
  }
};
