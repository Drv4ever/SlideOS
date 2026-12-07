#!/usr/bin/env node
import { createBridgeServer, getBridgeToken } from "./app.js";

const PORT = Number(process.env.SLIDEOS_BRIDGE_PORT || 11435);
const HOST = "127.0.0.1";

const server = createBridgeServer();
const token = getBridgeToken();

server.listen(PORT, HOST, () => {
  console.log(`\nSlideOS Local AI Bridge running at http://${HOST}:${PORT}`);
  console.log(`Pairing Token (for hosted SlideOS): ${token}\n`);
});
