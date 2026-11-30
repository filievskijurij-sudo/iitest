import express from 'express';
import cors from 'cors';

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite'];
```[cite: 9]

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function tryGenerate(model, body) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    const data = await response.json();
    return { ok: response.ok, status: response.status, data };
  } catch (err) {
    return { ok: false, status: 504, data: { error: { message: err.message || 'Timeout' } } };
  } finally {
    clearTimeout(timer);
  }
}

app.get('/', (_req, res) => {
  res.status(200).send('OK');
});

app.post('/api/solve', async (req, res) => {
  try {
    const { rawText } = req.body;
    if (!rawText) {
      return res.status(400).json({ answer: 'Пустой вопрос' });
    }

    const requestBody = {
      systemInstruction: {
        parts: [
          {
            text: 'Ты решаешь тесты. Отвечай максимально кратко: только точный правильный ответ без пояснений.'
          }
        ]
      },
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Определи правильный ответ на вопрос теста.\nВыдай ТОЛЬКО сам правильный ответ (или варианты, если их несколько). Без объяснений и лишних слов.\n\nТекст со страницы:\n${rawText}`
            }
          ]
        }
      ],
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 120
      }
    };

    let lastError = 'Модели перегружены, попробуй ещё раз';

    for (const model of MODELS) {
      const attempt1 = await tryGenerate(model, requestBody);
      if (attempt1.ok) {
        const answer =
          attempt1.data?.candidates?.[0]?.content?.parts
            ?.map((p) => p.text)
            .filter(Boolean)
            .join('')
            .trim() || 'Нет ответа';
        return res.json({ answer });
      }

      lastError = attempt1.data?.error?.message || lastError;
      const busy =
        attempt1.status === 429 ||
        attempt1.status === 503 ||
        attempt1.status === 504 ||
        /high demand|overloaded|unavailable|quota/i.test(lastError);

      if (busy) {
        await sleep(600);
        const attempt2 = await tryGenerate(model, requestBody);
        if (attempt2.ok) {
          const answer =
            attempt2.data?.candidates?.[0]?.content?.parts
              ?.map((p) => p.text)
              .filter(Boolean)
              .join('')
              .trim() || 'Нет ответа';
          return res.json({ answer });
        }
        lastError = attempt2.data?.error?.message || lastError;
      }
    }

    return res.status(502).json({ answer: lastError });
  } catch (err) {
    console.error(err);
    res.status(500).json({ answer: 'Ошибка сервера' });
  }
});

app.listen(process.env.PORT || 3000, () => {
  console.log('Server running');
});
