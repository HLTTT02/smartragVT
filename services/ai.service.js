const { GoogleGenAI } = require('@google/genai');
const OpenAI = require('openai');
const config = require('../config');
const { InternalServerError } = require('../core/response/error-response');

let geminiClient = null;
let openaiClient = null;

function getGemini() {
  if (!config.ai.gemini.apiKey) {
    throw new InternalServerError('GEMINI_API_KEY is not configured');
  }
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({ apiKey: config.ai.gemini.apiKey });
  }
  return geminiClient;
}

function getOpenAI() {
  if (!config.ai.openai.apiKey) {
    throw new InternalServerError('OPENAI_API_KEY is not configured');
  }
  if (!openaiClient) {
    openaiClient = new OpenAI({ apiKey: config.ai.openai.apiKey });
  }
  return openaiClient;
}

const AIService = {
  async embedText(text) {
    const vectors = await this.embedBatch([text]);
    return vectors[0];
  },

  async embedBatch(texts) {
    if (!texts.length) return [];

    if (config.ai.provider === 'openai') {
      const openai = getOpenAI();
      const res = await openai.embeddings.create({
        model: config.ai.openai.embedModel,
        input: texts,
        dimensions: config.ai.embeddingDim,
      });
      return res.data.map((d) => d.embedding);
    }

    const ai = getGemini();
    const res = await ai.models.embedContent({
      model: config.ai.gemini.embedModel,
      contents: texts,
      config: {
        outputDimensionality: config.ai.embeddingDim,
      },
    });
    return (res.embeddings || []).map((e) => e.values);
  },

  async generateJSON(prompt) {
    const parseSafeJson = (rawText) => {
      const cleaned = String(rawText || '')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      return JSON.parse(cleaned);
    };

    try {
      if (config.ai.provider === 'openai') {
        const openai = getOpenAI();
        const res = await openai.chat.completions.create({
          model: config.ai.openai.chatModel,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: 'You are a helpful academic assistant. Always respond with valid JSON.' },
            { role: 'user', content: prompt },
          ],
        });
        return parseSafeJson(res.choices[0].message.content);
      }

      const ai = getGemini();
      const result = await ai.models.generateContent({
        model: config.ai.gemini.chatModel,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
        },
      });
      return parseSafeJson(result.text);
    } catch (err) {
      const msg = String(err?.message || '');
      if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.toLowerCase().includes('quota')) {
        const quotaErr = new InternalServerError(
          'Hệ thống AI đang tạm hết hạn mức yêu cầu (quota). Vui lòng thử lại sau ít phút.'
        );
        quotaErr.statusCode = 429;
        throw quotaErr;
      }
      throw err;
    }
  },

  async streamChat({ systemPrompt, messages, onToken }) {
    if (config.ai.provider === 'openai') {
      const openai = getOpenAI();
      const stream = await openai.chat.completions.create({
        model: config.ai.openai.chatModel,
        stream: true,
        messages: [
          { role: 'system', content: systemPrompt },
          ...messages.map((m) => ({ role: m.role, content: m.content })),
        ],
      });

      let fullText = '';
      for await (const part of stream) {
        const token = part.choices[0]?.delta?.content || '';
        if (token) {
          fullText += token;
          onToken(token);
        }
      }
      return fullText;
    }

    const ai = getGemini();
    const history = messages.slice(0, -1).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));
    const lastMessage = messages[messages.length - 1];

    const chat = ai.chats.create({
      model: config.ai.gemini.chatModel,
      history,
      config: {
        systemInstruction: systemPrompt,
      },
    });

    const stream = await chat.sendMessageStream({
      message: lastMessage.content,
    });

    let fullText = '';
    for await (const chunk of stream) {
      const token = chunk.text || '';
      if (token) {
        fullText += token;
        onToken(token);
      }
    }
    return fullText;
  },
};

module.exports = AIService;
