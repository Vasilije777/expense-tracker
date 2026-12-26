import "dotenv/config";
import express from "express";
import cors from "cors";
import { authRouter, requireAuth } from "./auth.js";
import { categoriesRouter } from "./routes/categories.js";
import { rulesRouter } from "./routes/rules.js";
import { transactionsRouter } from "./routes/transactions.js";
import { budgetsRouter } from "./routes/budgets.js";
import { recurringRouter } from "./routes/recurring.js";
import { goalsRouter } from "./routes/goals.js";
import { importRouter } from "./routes/import.js";
import { insightsRouter } from "./routes/insights.js";
import { evenupRouter } from "./routes/evenup.js";

const app = express();
app.set("trust proxy", 1);
app.use(cors({ origin: process.env.CORS_ORIGIN ?? "http://localhost:5173" }));
app.use(express.json({ limit: "5mb" })); // CSV izvodi mogu biti veliki

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.use("/api/auth", authRouter);
app.use("/api/categories", requireAuth, categoriesRouter);
app.use("/api/rules", requireAuth, rulesRouter);
app.use("/api/transactions", requireAuth, transactionsRouter);
app.use("/api/budgets", requireAuth, budgetsRouter);
app.use("/api/recurring", requireAuth, recurringRouter);
app.use("/api/goals", requireAuth, goalsRouter);
app.use("/api/import", requireAuth, importRouter);
app.use("/api/insights", requireAuth, insightsRouter);
app.use("/api/evenup", evenupRouter);

const port = Number(process.env.PORT) || 4000;
app.listen(port, () => console.log(`Server radi na http://localhost:${port}`));
