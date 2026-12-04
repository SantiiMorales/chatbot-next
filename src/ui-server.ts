import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const PORT = 3001;
const API_URL = "http://localhost:3000";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, "..", "public");

app.use(express.json());
app.use(express.static(publicDir));

app.post("/chat", async (req, res) => {
    try {
        const upstream = await fetch(`${API_URL}/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(req.body),
        });

        if (!upstream.ok || !upstream.body) {
            const text = await upstream.text();
            res.status(upstream.status).setHeader("Content-Type", "application/json");
            res.send(text || JSON.stringify({ error: "Error del API" }));
            return;
        }

        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache");

        const reader = upstream.body.getReader();
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            res.write(value);
        }
        res.end();
    } catch (error) {
        console.error("Error del proxy:", error);
        if (!res.headersSent) {
            res.status(502).json({ error: "No se pudo conectar con el API en el puerto 3000." });
        } else {
            res.end();
        }
    }
});

app.listen(PORT, () => {
    console.log(`Frontend corriendo en http://localhost:${PORT}`);
});
