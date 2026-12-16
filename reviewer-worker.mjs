// A single temporary pass. Replace the secret with "disabled" to revoke all its sessions.
export const deadline = Date.parse("2027-01-23T00:00:00+09:00");
const cookie = "__Host-manabo-review";
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/reviewer") return env.ASSETS.fetch(request);
    const headers = new Headers({ "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" });
    const deny = () => new Response(null, { status: 403, headers });
    const secret = env.MANABO_REVIEW_PASS || "";
    if (Date.now() >= deadline || !/^[a-f0-9]{64}\.[a-f0-9]{64}$/.test(secret)) return deny();
    const [digest, token] = secret.split(".");
    if (request.method === "POST") {
      if (request.headers.get("origin") !== url.origin ||
          request.headers.get("content-type") !== "application/json" ||
          Number(request.headers.get("content-length")) > 256) return deny();
      const code = (await request.json().catch(() => null))?.code;
      if (typeof code !== "string" || !/^review-[a-z0-9]{4}$/i.test(code)) return deny();
      const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code.toLowerCase()));
      if (Array.from(new Uint8Array(bytes), v => v.toString(16).padStart(2,"0")).join("") !== digest) return deny();
      headers.set("Set-Cookie", `${cookie}=${token}; Path=/; Secure; HttpOnly; SameSite=Lax; Expires=${new Date(deadline).toUTCString()}`);
    } else if (request.method !== "GET" ||
        !(request.headers.get("cookie") || "").split(/;\s*/).includes(`${cookie}=${token}`)) return deny();
    return Response.json({ expiresAt: deadline, now: Date.now() }, { headers });
  }
};
