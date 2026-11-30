import express from 'express';
import cors from 'cors';

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

app.post('/api/solve', async (req, res) => {
  try {
    const { rawText, images = [] } = req.body;
    if (!rawText && images.length === 0) {
      return res.status(400).json({ answer: 'Пустой вопрос' });
    }

    const userContent = [
      {
        type: 'text',
        text: `Определи правильный ответ на вопрос теста.\nВыдай ТОЛЬКО сам правильный ответ (или варианты, если их несколько). Без объяснений, без лишних слов.\n\nТекст со страницы:\n${rawText}`
      },
      ...images.map((url) => ({
        type: 'image_url',
        image_url: { url }
      }))
    ];

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0,
        max_tokens: 150,
        messages: [
          {
            role: 'system',
            content: 'Ты решаешь тесты. Отвечай максимально кратко: только точный правильный ответ без пояснений.'
          },
          {
            role: 'user',
            content: userContent
          }
        ]
      })
    });

    const data = await response.json();
    const answer = data?.choices?.[0]?.message?.content?.trim() || 'Ошибка ответа модели';

    res.json({ answer });
  } catch (err) {
    console.error(err);
    res.status(500).json({ answer: 'Ошибка сервера' });
  }
});

app.listen(process.env.PORT || 3000, () => {
  console.log('Server running');
});