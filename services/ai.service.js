const { GoogleGenAI } = require('@google/genai');
const OpenAI = require('openai');
const config = require('../config');
const AiUsageLogModel = require('../models/aiUsageLog.model');
const { InternalServerError } = require('../core/response/error-response');

function safeLogUsage(payload) {
  AiUsageLogModel.create(payload).catch((err) => {
    console.warn('[AIService] Failed to write ai_usage_logs:', err.message);
  });
}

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
    const started = Date.now();
    const modelName =
      config.ai.provider === 'openai' ? config.ai.openai.embedModel : config.ai.gemini.embedModel;

    try {
      if (config.ai.provider === 'openai') {
        const openai = getOpenAI();
        const res = await openai.embeddings.create({
          model: modelName,
          input: texts,
          dimensions: config.ai.embeddingDim,
        });
        safeLogUsage({
          actionType: 'EMBEDDING',
          modelName,
          inputTokens: res.usage?.prompt_tokens || 0,
          outputTokens: 0,
          latencyMs: Date.now() - started,
          status: 'SUCCESS',
        });
        return res.data.map((d) => d.embedding);
      }

      const ai = getGemini();
      const res = await ai.models.embedContent({
        model: modelName,
        contents: texts,
        config: {
          outputDimensionality: config.ai.embeddingDim,
        },
      });
      safeLogUsage({
        actionType: 'EMBEDDING',
        modelName,
        inputTokens: res.usageMetadata?.promptTokenCount || 0,
        outputTokens: 0,
        latencyMs: Date.now() - started,
        status: 'SUCCESS',
      });
      return (res.embeddings || []).map((e) => e.values);
    } catch (err) {
      safeLogUsage({
        actionType: 'EMBEDDING',
        modelName,
        latencyMs: Date.now() - started,
        status: 'ERROR',
        errorMessage: err?.message,
      });
      throw err;
    }
  },

  async generateJSON(prompt, actionType = 'SUMMARY') {
    const started = Date.now();
    const modelName =
      config.ai.provider === 'openai' ? config.ai.openai.chatModel : config.ai.gemini.chatModel;
    const validAction = ['CHAT', 'EMBEDDING', 'SUMMARY', 'GENERATE_QUIZ', 'GENERATE_FLASHCARD'].includes(actionType)
      ? actionType
      : 'SUMMARY';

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
          model: modelName,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: 'You are a helpful academic assistant. Always respond with valid JSON.' },
            { role: 'user', content: prompt },
          ],
        });
        safeLogUsage({
          actionType: validAction,
          modelName,
          inputTokens: res.usage?.prompt_tokens || 0,
          outputTokens: res.usage?.completion_tokens || 0,
          latencyMs: Date.now() - started,
          status: 'SUCCESS',
        });
        return parseSafeJson(res.choices[0].message.content);
      }

      const ai = getGemini();
      const result = await ai.models.generateContent({
        model: modelName,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
        },
      });
      safeLogUsage({
        actionType: validAction,
        modelName,
        inputTokens: result.usageMetadata?.promptTokenCount || 0,
        outputTokens: result.usageMetadata?.candidatesTokenCount || 0,
        latencyMs: Date.now() - started,
        status: 'SUCCESS',
      });
      return parseSafeJson(result.text);
    } catch (err) {
      safeLogUsage({
        actionType: validAction,
        modelName,
        latencyMs: Date.now() - started,
        status: 'ERROR',
        errorMessage: err?.message,
      });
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
