export {};
const d = JSON.parse(await Bun.file(process.argv[2]!).text());
const f = (s: string) => { const b = Buffer.from(s, "base64"); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4); };
console.log("n", d.n, "input", Array.from(f(d.input).slice(0, 40)).map((v) => +v.toFixed(3)).join(" "));
console.log("agents", Array.from(f(d.agents)).join(" "));
const c = f(d.cache); console.log("cache len", c.length, "hdr", Array.from(c.slice(0, 32)).join(" "));
console.log("fx nonzero", f(d.fx).reduce((n, v) => n + (v !== 0 ? 1 : 0), 0), "cam", Array.from(f(d.cam).slice(0, 24)).map((v) => +v.toFixed(2)).join(" "));
