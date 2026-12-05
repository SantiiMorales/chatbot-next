import express from "express";
import "dotenv/config";
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { stepCountIs, streamText, type ModelMessage } from 'ai';
import { readFile } from "fs/promises";
import { join } from "path";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { SSMClient, GetParameterCommand } from "@aws-sdk/client-ssm";
import { ulid } from "ulid";

const app = express();
app.use(express.json());

const PORT = 3000;
const TABLE_NAME = process.env.TABLE_NAME ?? "chat-sessions";
const OPENCODE_API_PARAM = process.env.OPENCODE_API_PARAM ?? "/chatbot/prod/OPENCODE_API";
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const ssm = new SSMClient({});

const parameterCache = new Map<string, string>();

async function getParameter(name: string): Promise<string> {
    const cached = parameterCache.get(name);
    if (cached !== undefined) return cached;

    const { Parameter } = await ssm.send(new GetParameterCommand({
        Name: name,
        WithDecryption: true,
    }));

    if (!Parameter?.Value) {
        throw new Error(`SSM parameter ${name} is not configured`);
    }

    parameterCache.set(name, Parameter.Value);
    return Parameter.Value;
}

type ChatRole = "user" | "assistant";

interface StoredMessage {
    sessionId: string;
    messageId: string;
    role: ChatRole;
    content: string;
    createdAt: number;
    expiresAt: number;
}

async function getHistory(sessionId: string): Promise<ModelMessage[]> {
    const items: StoredMessage[] = [];
    let exclusiveStartKey: Record<string, unknown> | undefined;

    do {
        const result = await ddb.send(new QueryCommand({
            TableName: TABLE_NAME,
            KeyConditionExpression: "sessionId = :sessionId",
            ExpressionAttributeValues: { ":sessionId": sessionId },
            ScanIndexForward: true,
            ExclusiveStartKey: exclusiveStartKey,
        }));

        for (const item of result.Items ?? []) {
            items.push(item as StoredMessage);
        }

        exclusiveStartKey = result.LastEvaluatedKey;
    } while (exclusiveStartKey);

    return items.map((item) => ({ role: item.role, content: item.content } as ModelMessage));
}

async function saveMessage(sessionId: string, role: ChatRole, content: string): Promise<void> {
    if (!content.trim()) return;

    const now = Math.floor(Date.now() / 1000);
    const message: StoredMessage = {
        sessionId,
        messageId: ulid(),
        role,
        content,
        createdAt: now,
        expiresAt: now + SESSION_TTL_SECONDS,
    };

    await ddb.send(new PutCommand({
        TableName: TABLE_NAME,
        Item: message,
    }));
}

const apiKey = process.env.OPENCODE_API || await getParameter(OPENCODE_API_PARAM);

const opencode = createOpenAICompatible({
    name: "opencode",
    apiKey,
    baseURL: "https://opencode.ai/inference/go/openai/v1",
    includeUsage: true,
    headers: {
        "User-Agent": "chatbot-next/1.0",
    },
});

async function leerMd(rutaArchivo: string): Promise<string> {
    const rutaCompleta = join(import.meta.dirname, rutaArchivo);
    const contenido = await readFile(rutaCompleta, { encoding: 'utf-8' });

    if (!contenido) {
        console.error("Error al leer el archivo md:");
    }

    return contenido;
}

const promptInstruction = await leerMd("../prompt-instruction.md");

app.get("/", (_req, res) => {
    res.send("<h1>Servidor listo para probar fetch en consola</h1>");
});

app.post("/chat", async (req, res) => {
    const { prompt, sessionId } = req.body;

    if (typeof prompt !== "string" || prompt.trim() === "") {
        res.status(400).json({ error: "El prompt debe ser un texto" });
        return;
    }

    if (typeof sessionId !== "string" || sessionId.trim() === "") {
        res.status(400).json({ error: "El sessionId es requerido" });
        return;
    }

    let answer = "";
    let saved = false;
    const controller = new AbortController();

    const saveAnswer = async () => {
        if (saved) return;
        saved = true;
        try {
            await saveMessage(sessionId, "assistant", answer);
        } catch (error) {
            console.error("No se pudo guardar la respuesta del asistente:", error);
        }
    };

    res.on("close", () => {
        if (!res.writableEnded) {
            controller.abort();
        }
    });

    try {
        const previous = await getHistory(sessionId);
        await saveMessage(sessionId, "user", prompt);

        const messages: ModelMessage[] = [...previous, { role: "user", content: prompt }];
        const result = streamText({
            model: opencode('deepseek-v4.1-flash'),
            instructions: promptInstruction,
            messages,
            stopWhen: stepCountIs(5),
            headers: { "x-opencode-session": sessionId },
            abortSignal: controller.signal,
        });

        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache");

        for await (const chunk of result.textStream) {
            answer += chunk;
            if (!res.writableEnded) {
                res.write(chunk);
            }
        }

        const usage = await result.totalUsage;
        const jsonTokens = JSON.stringify({
            tokensEntrada: usage.inputTokens,
            tokensSalida: usage.outputTokens,
            tokensTotales: usage.totalTokens,
        });

        await saveAnswer();           // ← se guarda ANTES de cerrar la respuesta

        if (!res.writableEnded) {
            res.write(jsonTokens);
            res.end();
        }
    } catch (error) {
        console.error("Error de OpenCode:", error);
        await saveAnswer();           // ← guarda lo parcial antes de cerrar
        if (!res.headersSent) {
            res.status(500).json({ error: "No se pudo generar la respuesta." });
        } else if (!res.writableEnded) {
            res.end();
        }
    }
});


app.listen(PORT, () => {
    console.log(`Servidor corriendo en el puerto: ${PORT}`);
});
