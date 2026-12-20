import "dotenv/config";
import express from "express";
import cors from "cors";
import { authRouter, requireAuth } from "./auth.js";
import { categoriesRouter } from "./routes/categories.js";
import { rulesRouter } from "./routes/rules.js";
import { transactionsRouter } from "./routes/transactions.js";

const app = express();
app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json());

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.use("/api/auth", authRouter);
app.use("/api/categories", requireAuth, categoriesRouter);
app.use("/api/rules", requireAuth, rulesRouter);
app.use("/api/transactions", requireAuth, transactionsRouter);

const port = Number(process.env.PORT) || 4000;
app.listen(port, () => console.log(`Server radi na http://localhost:${port}`));
