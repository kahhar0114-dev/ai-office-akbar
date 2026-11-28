export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Тек POST сұранысы қабылданады' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Vercel баптауларында GEMINI_API_KEY орнатылмаған' });
  }

  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const { message, systemInstruction, history = [] } = req.body || {};

  if (!message) {
    return res.status(400).json({ error: 'Хабарлама мәтіні бос' });
  }

   const enhancedRules = [
    'ҚАТАҢ ТАЛАПТАР (ФИЗИКА ОФИСІ):',
    '1. ЕШҚАШАН LaTeX белгілерін ($, \\frac, \\text, \\Phi, \\Delta, \\alpha, \\cdot) ҚОЛДАНБА! Олардың орнына кәдімгі таза Unicode белгілерін жаз: Φ = B · S · cos(α), ℰ = -ΔΦ / Δt, 10⁻⁴, м², см², Ом, Вб, Тл.',
    '2. Жауап басында "Сәлем, әріптес" сияқты кіріспе сөздер жазба, бірден тақырып бойынша нақты оқу материалын бер.',
    '3. Презентация сұралса, әр слайдты дәл мына үлгімен бөл: "### 1-слайд. Тақырыбы" және астына 4-5 қысқа, нақты тармақ жаз. Ішіне HTML код қоспа (HTML кодты тек "ойын" немесе "интерактивті тест" жеке сұралғанда ғана бер).'
  ].join('\n');

  const contents = [
    ...history.map(h => ({
      role: h.role === 'user' ? 'user' : 'model',
      parts: [{ text: h.text }]
    })),
    { role: 'user', parts: [{ text: message }] }
  ];
  const host = 'generativelanguage' + '.googleapis.com';
  const apiUrl = 'https://' + host + '/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(apiKey);

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: (systemInstruction || '') + '\n' + enhancedRules }]
        },
        contents,
        generationConfig: {
          temperature: 0.65,
          maxOutputTokens: 8192
        }
      })
    });

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({
        error: (data && data.error && data.error.message) || 'Gemini API қатесі'
      });
    }

        const cand = data && data.candidates && data.candidates.at(0);
    const part = cand && cand.content && cand.content.parts && cand.content.parts.at(0);
    const reply = (part && part.text) || 'Жауап алынбады.';
    return res.status(200).json({ reply });
  } catch (err) {
    return res.status(500).json({ error: 'Сервер қатесі: ' + err.message });
  }
}
