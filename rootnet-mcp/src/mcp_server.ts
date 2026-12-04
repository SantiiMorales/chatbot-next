import {McpServer} from "@modelcontextprotocol/sdk/server/mcp.js";
import {StdioServerTransport} from "@modelcontextprotocol/sdk/server/stdio.js";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import {string, z} from "zod";


const ROOTNET_API = "https://rootstack-api.rootnetapp.com";

function getToken() {
    // let raw = "";
    // raw  = process.env.ROOTNET_TOKEN || "";



    const token = process.env.ROOTNET_TOKEN;
    if (!token) throw new Error("No hay token. Pega uno en ~/.rootnet-token");

    const payload = token.split(".")[1];
    if (!payload) {
    throw new Error("Token inválido");
    }

    const claims = JSON.parse(
    Buffer.from(payload, "base64url").toString()
    );

    if (claims.exp * 1000 < Date.now())
        throw new Error("Token vencido: pega uno nuevo en ~/.rootnet-token");
    return { token, claims };

}

//helper de llamadas api

async function api(path: string, params: [string, string][]){
    const {token} =  getToken();

    const qs = params.map(([k,v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');

    const res = await fetch(`${ROOTNET_API}${path}?${qs}`, {
        headers : {Authorization: `Bearer ${token}`, Accept: "application/json"},
        signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`Rootnet ${res.status} en ${path}?${qs}: ${(await res.text()).slice(0, 500)}`);
    return res.json();
}





const server = new McpServer({
    name: "rootnet-mcp",
    version: "1.0.0",
});


server.registerTool("list_my_tasks", {
    description: "Tareas del usuario en estado 'In Progress' en Rootnet (todos los proyectos)",
    inputSchema: {
        projectId: z.number().optional(),
        as: z.enum(["responsible", "assignee"]).default("responsible"),
        },
    }, async ({projectId, as}) => {
        const { claims } = getToken();
        const params: [string, string][] = [
            ["formatResponse", "detailed"], ["status", "In Progress"],
            [as === "assignee" ? "assigneeId" : "responsibleId", String(claims.person_id)],
            ["paginate", "true"], ["page", "1"], ["limit", "50"],
        ];
        if (projectId) params.push(["projectId", String(projectId)]);
        const data = await api("/v2/project/tasks", params)
        const tasks = data.list.map((t: any) => ({
            id: t.id, key: t.identify, name: t.name, project: t.projectName, status: t.statusName,
            estimatedHours: (t.estimatedTime ?? 0) / 3600,
            start: t.timelineStart, end: t.timelineEnd,
            priority: ["", "alta", "media", "baja"][t.priority] ?? t.priority,
        }));

        return {content : [{type: "text", text: JSON.stringify({total: data.pager?.count, tasks})}]};
    }
 );

 await server.connect(new StdioServerTransport());

const TZ = "-04:00";   // offset que usó Rootnet en la captura; ajústalo si tu zona es otra
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Formato YYYY-MM-DD");

server.registerTool("list_eods", {
    description: "Lista los EOD del usuario entre dos fechas (una fila por proyecto o rol de cada EOD): eodId, estado, proyecto, horas y cantidad de descripciones. Sirve para un solo día (to omitido) o un rango.",
    inputSchema: {
        from: fecha.describe("Fecha inicial YYYY-MM-DD (inclusive)"),
        to: fecha.optional().describe("Fecha final YYYY-MM-DD (inclusive). Si se omite, es igual a from (un solo día)"),
    },
    annotations: {readOnlyHint: true},
}, async ({from, to}) => {
    const {claims} = getToken();
    const data = await api("/v1/community/eod/entries", [
        ["limit", "50"], ["page", "1"],
        ["startDate", `${from}T00:00:00${TZ}`],
        ["endDate", `${to ?? from}T23:59:59${TZ}`],
    ]);
    const entries = data.list
        .filter((e: any) => e.authorId == claims.profile_id)
        .map((e: any) => ({
            eodId: e.eodId, date: e.date, status: e.status,
            project: e.projectKeycode ?? e.name,
            hours: (e.registeredTime ?? 0) / 3600,
            descriptions: e.descriptions,
        })); 
    return { content: [{ type: "text", text: JSON.stringify({ entries }) }] };    

}); 