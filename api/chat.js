export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Тек POST сұранысы қабылданады' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Vercel баптауларында GEMINI_API_KEY орнатылмаған' });
  }

  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const { message, systemInstruction, history = [] } = req.body || {};

  if (!message) {
    return res.status(400).json({ error: 'Хабарлама мәтіні бос' });
  }

  const enhancedRules = `
ҚОСЫМША КӘСІБИ ТАЛАПТАР (ФИЗИКА ОФИСІ):
1. Жауапты қысқартпай, толық, көлемді әрі жүйелі түрде жаз (кемінде 8–12 бөлім немесе слайд).
2. Физикалық формулаларды, тұрақты шамаларды және СИ жүйесіндегі өлшем бірліктерді нақты көрсет.
3. Егер сұраныста "ойын", "викторина", "интерактивті тест" немесе "HTML" сұралса:
   - Бір файлда жұмыс істейтін, дизайны әдемі (қою көк және ақ түсті), дыбыс эффектілері (Web Audio API beep/success дыбыстары) бар толық интерактивті HTML5 ойын/тест кодын \`\`\`html ... \`\`\` блогының ішінде жазып бер.
   - Ойын соңында оқушының ұпайы мен бағасы автоматты есептелетін болсын.
`;

  const contents = [
    ...history.map(h => ({
      role: h.role === 'user' ? 'user' : 'model',
      parts: [{ text: h.text }]
    })),
    { role: 'user', parts: [{ text: message }] }
  ];

  try {
    const response = await fetch(
      `https://googleapis.com{model}:generateContent?key=${apiKey}`,
      {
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
      }
    );

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || 'Gemini API қатесі'
      });
    }

    const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text || 'Жауап алынбады.';
    return res.status(200).json({ reply });
  } catch (err) {
    return res.status(500).json({ error: 'Сервер қатесі: ' + err.message });
  }
}
