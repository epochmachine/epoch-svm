// Share one bootstrap across concurrent UI requests. A failed request can retry.
const roomFetch = (() => {
  let ready;
  async function connect() {
    const legacy = localStorage.getItem("epochRoom") || undefined;
    const response = await fetch("/net/session", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-Epoch-Client": "1" },
      body: JSON.stringify({ legacy }),
    });
    if (!response.ok) throw Error("Could not open a worker session.");
  }
  return async (url, options) => {
    if (!/^\/net\/[a-z]+$/.test(url)) throw Error("Invalid room route");
    try {
      await (ready ??= connect());
    } catch (error) {
      ready = undefined;
      throw error;
    }
    const result = await fetch(url, {
      ...options,
      credentials: "same-origin",
      headers: { ...options.headers, "X-Epoch-Client": "1" },
    });
    if (result.ok) localStorage.removeItem("epochRoom");
    if (result.status === 401) ready = undefined;
    return result;
  };
})();
