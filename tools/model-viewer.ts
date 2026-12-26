// Dev server for the 3D model showcase: bun run tools/model-viewer.ts  →  http://localhost:8423
import { join, normalize } from "node:path";
const ROOT = join(import.meta.dir, "..");
const PORT = Number(process.env.VIEWER_PORT ?? 8423);
Bun.serve({
  port: PORT, hostname: "0.0.0.0",
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/") return new Response(Bun.file(join(ROOT, "client/showcase.html")));
    if (url.pathname === "/showcase.js") {
      const r = await Bun.build({ entrypoints: [join(ROOT, "client/showcase.ts")], target: "browser" });
      if (!r.success) { console.error(r.logs); return new Response(`console.error(${JSON.stringify(r.logs.map(String).join("\n"))})`, { headers: { "content-type": "text/javascript" } }); }
      return new Response(await r.outputs[0]!.text(), { headers: { "content-type": "text/javascript" } });
    }
    if (url.pathname.startsWith("/assets/")) {
      const p = normalize(join(ROOT, "client", url.pathname));
      if (!p.startsWith(join(ROOT, "client/assets"))) return new Response("no", { status: 404 });
      const f = Bun.file(p);
      if (await f.exists()) return new Response(f);
    }
    return new Response("not found", { status: 404 });
  },
});
console.log(`[viewer] http://localhost:${PORT}`);
