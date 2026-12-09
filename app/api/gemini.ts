/** Gemini is primary; a configured Groq key enables a best-effort backup. */
export async function generate(key: string, instruction: string, input: unknown, format: object) {
  try {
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
  } catch (error) {
    const backupKey = process.env.GROQ_API_KEY;
    if (!backupKey) throw error;
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(55000),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${backupKey}` },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: `${instruction}\nReturn a JSON object matching this shape: ${JSON.stringify(format)}.` },
          { role: 'user', content: JSON.stringify(input) },
        ],
      }),
    });
    if (!response.ok) throw new Error('Backup model request failed');
    const content = (await response.json()).choices?.[0]?.message?.content;
    if (typeof content !== 'string') throw new Error('Backup model returned no content');
    return JSON.parse(content);
  }
}
