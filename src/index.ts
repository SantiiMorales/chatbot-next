import express from "express"; 
import "dotenv/config";
import { getRootnetTools, closeMcp } from "./mcp.js";
//importamos el sdk
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { stepCountIs, streamText, type ModelMessage } from 'ai'; //para que devuelva texto y no un json
import { readFile } from "fs/promises";
import { join } from "path";
const app = express();
app.use(express.json()); // es un middleware que permite parsear el body de las peticiones (req.body) en formato JSON

const PORT = 3000;


//setear el proveedor

const apiKey = process.env.OPENCODE_API;// leemos la api desde una variable por si hay error
const sessions = new Map<string, ModelMessage[]>();// lista para guardar el historial de mensajes por sessionID

//setear el cliente
const tools = await getRootnetTools();


if (!apiKey) {
    throw new Error("OPENCODE_API is not configured");
}

const opencode = createOpenAICompatible({//instanciamos el proveedor
    name: "opencode",
    apiKey,
    baseURL: "https://opencode.ai/inference/go/openai/v1",
    includeUsage: true,
    headers: {
        "User-Agent": "chatbot-next/1.0",
    },
})


async function leerMd(rutaArchivo: string): Promise<string> {
    const rutaCompleta = join(import.meta.dirname, rutaArchivo);
    const contenido  = await readFile(rutaCompleta, {encoding: 'utf-8'});

    if(!contenido){
        console.error("Error al leer el archivo md:")
    }
    return contenido;
}

const promptInstruction = await leerMd("../prompt-instruction.md")//await para indicarle a javascript que lea el archivo primero y siga con lo demas despues de eso para no entregar Promise vacio

app.get("/", (_req, res) => {
  res.send("<h1>Servidor listo para probar fetch en consola</h1>");
});

// este endpoint es para que no se cargue la restriccion default-src none


app.post("/chat", async (req, res) => {
    const {prompt, sessionId} = req.body;// enviamos prompt y sessionid 

    if (typeof prompt !== "string" || prompt.trim() === "") {// validacion para que el prompt sea string.
        res.status(400).json({ error: "El prompt debe ser un texto" })
        return;
    }
    
    if (typeof sessionId !== "string" || sessionId.trim() === "") {// validacion para que el sessionId sea string.
        res.status(400).json({ error: "El sessionId es requerido" })
        return;
    }

    try {
    
        const previous = sessions.get(sessionId) || [];//obtiene el session id en cada llamada pero como esta en memoria si se recarga el navegador no devuelve nada
        const messages: ModelMessage[] = [...previous, { role: "user", content: prompt }];// guardamos el historial de mensajes en un array de objetos con role y content
        const result = streamText({// enviamos el historial y nos devuelve un stream de texto
            model: opencode('deepseek-v4.1-flash'),
            instructions: promptInstruction,
            messages,// enviamos el historial de mensajes
            tools,
            stopWhen: stepCountIs(5),
            headers: {
                "x-opencode-session": sessionId,
            },
        });

        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache");


        let answer = "";
        for await (const chunk of result.textStream) {
            answer += chunk;// a answer le agregamos la respuesta del modelo
            res.write(chunk);
        }
        const { messages: nuevos } = await result.response;//la guardamos
        sessions.set(sessionId, [...messages, ...nuevos]);// ponemos el session Id y messages en memoria para que se pueda usar en la siguiente llamada

        const usage = await result.totalUsage;// despues de la respuesta obtenemos el uso de tokens

        const jsonTokens = JSON.stringify({// parseamos el objeto json a texto plano porque res.write solo acepta texto plano
            tokensEntrada: usage.inputTokens,
            tokensSalida: usage.outputTokens,
            tokensTotales: usage.totalTokens,
        });

        res.write(jsonTokens);
    

        res.end();

    
    }
    catch (error) {
    console.error("Error de OpenCode:", error);
    if (!res.headersSent) {
      res.status(500).json({ error: "No se pudo generar la respuesta." });
    } else {
      res.end();
    }
  }
});


app.listen(PORT, () => {
    console.log(`Servidor corriendo en el puerto: ${PORT}`);
});

process.on('SIGINT', async () => { await closeMcp(); process.exit(0); });