import cors from "cors";
import express from "express";

const app = express();

const isOriginAllowed = (origin) => {
  if (!origin) return true; // allow mobile / server-to-server / curl
  // Allow any localhost or 127.0.0.1 port (e.g. 5173, 5174, 5175, 3000, etc.)
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    return true;
  }
  // Allow production domains and Vercel deployments
  if (
    origin === "https://slide-os.vercel.app" ||
    (process.env.CLIENT_URL && origin === process.env.CLIENT_URL) ||
    origin.endsWith(".vercel.app")
  ) {
    return true;
  }
  return false;
};

const corsOptions = {
  origin: (origin, callback) => {
    if (isOriginAllowed(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "Accept"],
  optionsSuccessStatus: 200,
};

app.use(cors(corsOptions));
app.options("*", cors(corsOptions));

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

app.get("/api/health", (req, res) => {
  res.status(200).json({ status: "ok", timestamp: new Date().toISOString() });
});

export default app;
