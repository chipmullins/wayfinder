// Runs the server against the mock API instead of the real one.
process.env.GW2_API_BASE = "http://127.0.0.1:4100";
process.env.GW2_RENDER_BASE = "http://127.0.0.1:4100";
process.env.GW2_TILE_BASE = "http://127.0.0.1:4100";
void import("../src/index.js");
