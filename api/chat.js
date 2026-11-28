export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Тек POST сұранысы қабылданады.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Серверде GEMINI_API_KEY Environment Variable орнатылмаған. Vercel → Project Settings → Environment Variables бөліміне кілтті қосып, Redeploy жасаңыз.' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!message) return res.status(400).json({ error: 'message бос болмауы керек.' });

    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    const history = Array.isArray(body.history) ? body.history.slice(-12) : [];
    const contents = history
      .filter(item => item && typeof item.text === 'string' && ['user', 'model'].includes(item.role))
      .map(item => ({ role: item.role, parts: [{ text: item.text.slice(0, 12000) }] }));
    // Prevent duplicated current prompt if the browser includes it in history.
    if (!contents.length || contents[contents.length - 1]?.role !== 'user' || contents[contents.length - 1]?.parts?.[0]?.text !== message) {
      contents.push({ role: 'user', parts: [{ text: message.slice(0, 12000) }] });
    }

    const systemText = typeof body.systemInstruction === 'string' ? body.systemInstruction.slice(0, 7000) : 'Сен кәсіби колледж оқытушысына арналған AI ассистентсің. Қазақ тілінде нақты, құрылымды жауап бер.';
    const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemText }] },
        contents,
        generationConfig: { temperature: 0.65, maxOutputTokens: 8192 }
      })
    });

    const payload = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const providerMessage = payload?.error?.message || `Gemini API HTTP ${upstream.status}`;
      return res.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({ error: providerMessage });
    }

    const reply = (payload?.candidates?.[0]?.content?.parts || []).map(part => part.text || '').join('').trim();
    if (!reply) return res.status(502).json({ error: 'Gemini бос жауап қайтарды. Қайта сұрап көріңіз.' });
    return res.status(200).json({ reply, model });
  } catch (error) {
    console.error('AI Office chat handler error:', error?.message || error);
    return res.status(500).json({ error: 'Сервер сұранысты өңдей алмады. Кейін қайта көріңіз.' });
  }
}
