export async function generate(key: string, instruction: string, input: unknown, format: object) {
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(80000),
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: instruction }] },
      contents: [{ role: 'user', parts: [{ text: JSON.stringify(input) }] }],
      generationConfig: { responseMimeType: 'application/json', ...(model === 'gemini-3.5-flash-lite' ? { thinkingConfig: { thinkingLevel: 'MINIMAL' } } : {}), ...format },
    }),
  });
  if (!response.ok) throw new Error(`Gemini request failed with HTTP ${response.status}`);
  const candidate = (await response.json()).candidates?.[0];
  if (candidate?.finishReason !== 'STOP') throw new Error('Incomplete Gemini response');
  return JSON.parse(candidate.content.parts.filter((part: { thought?: boolean }) => !part.thought)
    .map((part: { text?: string }) => part.text).join(''));
}
