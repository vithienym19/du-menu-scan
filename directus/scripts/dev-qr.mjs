// Development QR codes for testing on a phone on the same Wi-Fi (BE-22). Prints scannable QR codes
// in the terminal for http://<this Mac's LAN IP>:<port>/r/<code>. NOT for printing: posters must
// use the team domain (npm run qr, BE-13).
//
// Usage: npm run qr:dev                       (port 5173, cafeterias main-hall and dorm)
//        npm run qr:dev -- --port 5180 --cafeteria main-hall --ip 192.168.0.10
import { networkInterfaces } from "node:os";
import QRCode from "qrcode";

function arg(name) {
  const out = [];
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++)
    if (argv[i] === `--${name}` && argv[i + 1]) out.push(argv[++i]);
  return out;
}

const PRIVATE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
function lanIp() {
  const nets = networkInterfaces();
  // Prefer the Wi-Fi / Ethernet interfaces (en*) over VM bridges (bridge*, vmnet*, utun*).
  const names = Object.keys(nets).sort(
    (a, b) => (b.startsWith("en") ? 1 : 0) - (a.startsWith("en") ? 1 : 0),
  );
  for (const name of names)
    for (const n of nets[name] ?? [])
      if (n.family === "IPv4" && !n.internal && PRIVATE.test(n.address)) return n.address;
  return null;
}

const ip = arg("ip")[0] ?? lanIp();
if (!ip) {
  console.error("No private LAN IPv4 address found. Connect to Wi-Fi or pass --ip.");
  process.exit(1);
}
const port = arg("port")[0] ?? "5173";
const codes = arg("cafeteria").length ? arg("cafeteria") : ["main-hall", "dorm"];

for (const code of codes) {
  const url = `http://${ip}:${port}/r/${encodeURIComponent(code)}`;
  console.log(`\n${code}: ${url}`);
  console.log(await QRCode.toString(url, { type: "terminal", small: true }));
}
console.log(
  "Phone and computer must be on the same Wi-Fi; the web app must run with --host (see README).",
);
