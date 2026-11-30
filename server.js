import express from 'express';
import cors from 'cors';

const app = express();
app.use(cors());
app.use(express.json({ limit: '4mb' }));

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = 'gemini-2.5-flash';

async function imageUrlToInlineData(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const mimeType = res.headers.get('content-type') || 'image/jpeg';
    if (!mimeType.startsWith('image/')) return null;
    const buffer = Buffer.from(await res.arrayBuffer());
    return {
      inlineData: {
        mimeType,
        data: buffer.toString('base64')
      }
    };
  } catch {
    return null;
  }
}

app.post('/api/solve', async (req, res) => {
  try {
    const { rawText, images = [] } = req.body;
    if (!rawText && images.length === 0) {
      return res.status(400).json({ answer: 'Пустой вопрос' });
    }

    const imageParts = (await Promise.all(images.slice(0, 4).map(imageUrlToInlineData))).filter(Boolean);

    const parts = [
      {
        text: `Определи правильный ответ на вопрос теста.\nВыдай ТОЛЬКО сам правильный ответ (или варианты, если их несколько). Без объяснений, без вступлений и без лишних слов.\n\nТекст со страницы:\n${rawText}`
      },
      ...imageParts
    ];

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text: 'Ты решаешь тесты. Отвечай максимально кратко: только точный правильный ответ без пояснений.'
              }
            ]
          },
          contents: [{ role: 'user', parts }],
          generationConfig: {
            temperature: 0,
            maxOutputTokens: 150
          }
        })
      }
    );

    const data = await response.json();
    if (!response.ok) {
      console.error('Gemini API error:', data);
      return res.status(502).json({ answer: data?.error?.message || 'Ошибка API Gemini' });
    }

    const answer =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text)
        .filter(Boolean)
        .join('')
        .trim() || 'Нет ответа';

    res.json({ answer });
  } catch (err) {
    console.error(err);
    res.status(500).json({ answer: 'Ошибка сервера' });
  }
});

app.listen(process.env.PORT || 3000, () => {
  console.log('Server running');
});
