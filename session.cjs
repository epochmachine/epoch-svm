const { randomBytes } = require("node:crypto");
const cookieName = "__Host-epoch-room";
const valid = (value) =>
  typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
function readRoom(req) {
  const cookies = (req.headers.cookie || "")
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s.startsWith(cookieName + "="));
  if (cookies.length !== 1) return null;
  const value = cookies[0].slice(cookieName.length + 1);
  return valid(value) ? value : null;
}
function bootstrap(req, res, body) {
  const existing = readRoom(req);
  if (!existing && body.legacy !== undefined && !valid(body.legacy))
    return res.status(400).json({ error: "Invalid room" });
  // Retain the existing capability so previously saved receipts remain accessible.
  const key = existing || body.legacy || randomBytes(32).toString("hex");
  res.setHeader(
    "Set-Cookie",
    cookieName +
      "=" +
      key +
      "; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000",
  );
  return res.status(200).json({ ready: true });
}
module.exports = { readRoom, bootstrap };
