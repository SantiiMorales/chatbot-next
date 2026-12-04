# Proyecto Chatbot con NODE + VERCEL AI SDK
------------------------

### Comandos Basicos: 

- npm run dev: se fija en el script "dev" dentro del package.json, basicamente dentro de este script le decimos que vea siempre lo que hay en x archivo y si hay modificaciones se actualiza solo.
- tsc: compila el proyecto de typescript a javascript
-tsconfig.json: Configuracion del entorno de typescript
- la dependencia de desarrollo basicamente se declara para cuando el proyecto es importado no descargue esas dependencias que consumen mas
- tsx watch: es una dependencia que al ponerla dentro del script dev hace que al hacer npm run dev compile y escuche activamente los cambios en el .ts.
- ai @ai-sdk/openai-compatible: es el sdk de vercel para usar la api key de opencode go.
- El SDK devuelve un json objeto, pero las res necesitan texto.
- streamText: devuelve objetos de respuesta de la libreria ai.

• text. Se resuelve con la cadena de texto completa generada al final.
• content. Devuelve el arreglo completo de partes del contenido generado (texto, razonamiento, archivos o llamadas a funciones).
• output. Contiene el objeto JSON o arreglo final ya validado contra tu esquema.
• finishReason. Indica el motivo por el cual el modelo detuvo la generación ("stop", "length", "tool-calls", "error", etc.).
• usage. Devuelve un objeto con el conteo de tokens consumidos (promptTokens, completionTokens y totalTokens).
• toolCalls y toolResults. Listan todas las herramientas que el modelo decidió invocar y los resultados devueltos por su ejecución.
• steps y finalStep. Detallan cada paso individual ejecutado cuando el modelo realiza múltiples llamadas encadenadas a herramientas.
• sources y files. Incluyen las citas bibliográficas, URLs o archivos adjuntos que el modelo haya referenciado o producido.


```
Search for `interface StreamTextResult|type StreamTextResult|class StreamTextResult`

Normalmente `streamText(...)` te da un **objeto JavaScript** parecido a este (simplificado; no es una representación exacta):

```ts
{
  textStream: /* flujo de fragmentos de texto */,
  text: /* promesa con el texto completo */,
  usage: /* promesa con el uso de tokens */,
  finishReason: /* promesa con la razón por la que terminó */
}
```

En tu código, `result` es ese objeto. Por ejemplo, `result.textStream` es un flujo que puedes recorrer con `for await...of`, mientras que `await result.usage` espera a que el SDK tenga los datos de uso.

No es necesariamente un objeto JSON que debas imprimir tal cual: contiene flujos y promesas, además de otros valores que expone el SDK.
```


https://ai-sdk.dev/cookbook/api-servers/express
https://gomodel.enterpilot.io/docs/providers/opencode-go
https://ai-sdk.dev/providers/openai-compatible-providers#refusals
https://ai-sdk.dev/docs/reference/ai-sdk-core/stream-text
 Prompts (System Prompts) — https://ai-sdk.dev/docs/foundations/prompts
- streamText reference (instructions, allowSystemInMessages) — https://ai-sdk.dev/docs/reference/ai-sdk-core/stream-text
- Generating Text — https://ai-sdk.dev/docs/ai-sdk-core/generating-text
- Prompt Engineering — https://ai-sdk.dev/docs/ai-sdk-core/prompt-engineering y https://ai-sdk.dev/docs/advanced/prompt-engineering