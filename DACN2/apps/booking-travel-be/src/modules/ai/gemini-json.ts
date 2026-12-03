type GeminiJsonRequest = {
  model: string;
  apiKey: string;
  timeoutMs: number;
  instruction: string;
  data: unknown;
  schema: object;
  errorPrefix: string;
  maxOutputTokens?: number;
};

export async function generateGeminiJson(
  input: GeminiJsonRequest,
): Promise<unknown> {
  const response = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(input.model) +
      ':generateContent',
    {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': input.apiKey,
      },
      signal: AbortSignal.timeout(input.timeoutMs),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: input.instruction }] },
        contents: [
          { role: 'user', parts: [{ text: JSON.stringify(input.data) }] },
        ],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: input.maxOutputTokens ?? 4096,
          responseMimeType: 'application/json',
          responseJsonSchema: input.schema,
        },
      }),
    },
  );
  if (!response.ok) throw new Error(`${input.errorPrefix}_REQUEST_FAILED`);
  const payload = (await response.json()) as {
    candidates?: {
      content?: { parts?: { text?: string; thought?: boolean }[] };
    }[];
  };
  const json = payload.candidates?.[0]?.content?.parts?.find(
    (part) => !part.thought && part.text,
  )?.text;
  if (!json) throw new Error(`${input.errorPrefix}_EMPTY`);
  return JSON.parse(json) as unknown;
}
