const ChatSessionModel = require('../models/chatSession.model');
const ChatMessageModel = require('../models/chatMessage.model');
const ChunkModel = require('../models/chunk.model');
const SubjectService = require('./subject.service');
const AIService = require('./ai.service');
const { NotFoundError, ForbiddenError } = require('../core/response/error-response');
const ROLES = require('../core/constants/roles');

const RagService = {
  async listSessions(subjectId, user) {
    await SubjectService.getOwnedSubject(subjectId, user);
    return ChatSessionModel.listBySubject(subjectId);
  },

  async createSession(subjectId, user, title) {
    await SubjectService.getOwnedSubject(subjectId, user);
    return ChatSessionModel.create({ subjectId, title });
  },

  async getSessionMessages(sessionId, user) {
    const session = await ChatSessionModel.findById(sessionId);
    if (!session) {
      throw new NotFoundError('Chat session not found');
    }
    if (user && session.user_id && user.role !== ROLES.ADMIN && session.user_id !== user.id) {
      throw new ForbiddenError('Access denied');
    }
    const messages = await ChatMessageModel.listBySession(sessionId, 50);
    return { session, messages };
  },

  async streamAnswer({ subjectId, sessionId, question, user, onEvent }) {
    const subject = await SubjectService.getOwnedSubject(subjectId, user);

    let session;
    if (sessionId) {
      session = await ChatSessionModel.findById(sessionId);
      if (!session || Number(session.subject_id) !== Number(subjectId)) {
        throw new NotFoundError('Chat session not found');
      }
      if (user && session.user_id && user.role !== ROLES.ADMIN && session.user_id !== user.id) {
        throw new ForbiddenError('Access denied');
      }
    } else {
      session = await ChatSessionModel.create({
        subjectId,
        title: question.slice(0, 60),
      });
    }

    onEvent('session', { sessionId: session.id, title: session.title });

    await ChatMessageModel.create({
      sessionId: session.id,
      role: 'USER',
      content: question,
    });

    const queryEmbedding = await AIService.embedText(question);
    const matchedChunks = await ChunkModel.similaritySearch({
      subjectId,
      queryEmbedding,
      limit: 6,
    });

    const citations = matchedChunks.map((c, index) => ({
      index: index + 1,
      documentId: c.document_id,
      fileName: c.file_name,
      pageNumber: c.page_number,
      chapterTitle: c.chapter_title,
      similarity: Number(Number(c.similarity || 0).toFixed(3)),
      excerpt: c.content.slice(0, 180),
    }));

    onEvent('citations', { citations });

    const contextBlock = matchedChunks.length
      ? matchedChunks
          .map(
            (c, i) =>
              `[Source ${i + 1} | File: ${c.file_name} | Page ${c.page_number} | Chapter: ${c.chapter_title}]\n${c.content}`
          )
          .join('\n\n---\n\n')
      : 'No relevant document chunks were found for this subject.';

    const systemPrompt = [
      'QUY TẮC TRẢ LỜI:',
      '- Vào thẳng câu trả lời. KHÔNG chào hỏi, KHÔNG giới thiệu tên bạn hay tên website.',
      '- Viết văn bản thuần (plain text). KHÔNG dùng ký hiệu Markdown: không *, **, #, >, `, gạch đầu dòng bằng dấu *.',
      '- Nếu cần liệt kê, dùng "1.", "2." hoặc "-" ở đầu dòng, mỗi ý một dòng ngắn.',
      '- Ngắn gọn, đúng trọng tâm câu hỏi, không lặp lại câu hỏi.',
      '- Nếu ngữ cảnh không có thông tin, trả lời đúng câu: "Tài liệu không đề cập nội dung này." và không bịa.',
      '- Không chèn trích dẫn hay số trang vào thân câu trả lời.',
      '',
      'PHẦN NGUỒN:',
      'Sau câu trả lời, nếu có dùng thông tin từ tài liệu, thêm một dòng trống rồi viết đúng mẫu:',
      '',
      'Nguồn:',
      '- <Tên tài liệu>, <Chương nếu có>, Trang <số trang>',
      '',
      'Mỗi nguồn một dòng, không trùng lặp. Chỉ ghi nguồn thực sự được dùng. Nếu không có chương thì bỏ phần chương. Nếu không dùng tài liệu nào thì không viết phần "Nguồn:".',
      '',
      `MÔN HỌC: "${subject.name}"`,
      '',
      'NGỮ CẢNH TÀI LIỆU:',
      contextBlock,
    ].join('\n');

    const history = await ChatMessageModel.listBySession(session.id, 10);
    const chatMessages = history.map((m) => ({
      role: String(m.role).toLowerCase() === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    }));

    const fullAnswer = await AIService.streamChat({
      systemPrompt,
      messages: chatMessages,
      onToken: (token) => onEvent('token', { token }),
    });

    const savedAssistantMsg = await ChatMessageModel.create({
      sessionId: session.id,
      role: 'ASSISTANT',
      content: fullAnswer,
      citations,
    });

    onEvent('done', {
      messageId: savedAssistantMsg.id,
      sessionId: session.id,
      citations,
    });
  },
};

module.exports = RagService;
