import dotenv from "dotenv";

import mongoose from "mongoose";
dotenv.config(); 

import app from "./app.js";
import generateRoutes from "./src/routes/generate.route.js";
import authRoutes from "./src/routes/auth.route.js";
import presentationRoutes from "./src/routes/presentation.route.js";
import agentRoutes from "./src/routes/agent.route.js";
import pdfRoutes from "./src/routes/pdf.route.js";
import providersRoutes from "./src/routes/providers.route.js";
import localAgentRoutes from "./src/routes/localAgent.route.js";

// Mount API routes
app.use("/api/generate", generateRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/presentations", presentationRoutes);
app.use("/api/agent", agentRoutes);
app.use("/api/pdf", pdfRoutes);
app.use("/api/providers", providersRoutes);
app.use("/api/local-agent", localAgentRoutes);

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
    console.log("GROQ KEY LOADED:", process.env.GROQ_API_KEY ? "YES" : "NO");
});

mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/slideOS")
  .then(() => console.log(' MongoDB Connected'))
  .catch(err => console.error('❌ MongoDB connection error:', err));
