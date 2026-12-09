export async function generate(key: string, instruction: string, input: unknown, format: object) {
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent', {
      method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(120000),
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instruction }] },
        contents: [{ role: 'user', parts: [{ text: JSON.stringify(input) }] }],
        generationConfig: { responseMimeType: 'application/json', ...format },
      }),
    });
  if (!response.ok) throw new Error('Gemini request failed');
  const candidate = (await response.json()).candidates?.[0];
  if (candidate?.finishReason !== 'STOP') throw new Error('Incomplete Gemini response');
  return JSON.parse(candidate.content.parts.filter((part: { thought?: boolean }) => !part.thought)
    .map((part: { text?: string }) => part.text).join(''));
}
