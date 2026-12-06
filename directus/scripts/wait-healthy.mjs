// Waits until Directus answers /server/health (after `backend:up` or a restart). Used by
// `npm run backend:setup`. Times out after WAIT_SECONDS (default 120).
const BASE = (
  process.env.DIRECTUS_URL ?? `http://localhost:${process.env.DIRECTUS_PORT ?? 8055}`
).replace(/\/$/, "");
const deadline = Date.now() + Number(process.env.WAIT_SECONDS ?? 120) * 1000;

// A restart takes a moment to stop the old process; do not accept the very first answer blindly.
await new Promise((r) => setTimeout(r, 2000));
for (;;) {
  try {
    const res = await fetch(`${BASE}/server/health`);
    if (res.ok) {
      console.log(`Directus is up at ${BASE}`);
      break;
    }
  } catch {
    // not listening yet
  }
  if (Date.now() > deadline) {
    console.error(
      `Directus did not answer at ${BASE}/server/health. Check: docker compose logs directus`,
    );
    process.exit(1);
  }
  await new Promise((r) => setTimeout(r, 2000));
}
