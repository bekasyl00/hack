import type { Locale, Message, Point } from '@everyday/contracts';

export interface AssistantContext { history: Message[]; locale: Locale; location?: Point }
export interface AssistantProvider { respond(input: AssistantContext): Promise<string> }

export class LocalMockAssistant implements AssistantProvider {
  async respond({ locale, location }: AssistantContext): Promise<string> {
    if (process.env.MOCK_ASSISTANT_FAIL === 'true') throw new Error('Mock assistant unavailable');
    const point = location ? `${location.lat}, ${location.lng}` : undefined;
    const replies: Record<Locale, string> = {
      ru: point ? `Принял точку: ${point}. Я учту её в ответе.` : 'Понял вопрос. Расскажите немного больше, и я помогу с повседневной задачей.',
      kk: point ? `Нүктені қабылдадым: ${point}. Жауапта оны ескеремін.` : 'Сұрағыңызды түсіндім. Күнделікті мәселені шешуге көмектесемін.',
      en: point ? `Point received: ${point}. I’ll take it into account in my answer.` : 'I understand your question. Tell me a little more, and I’ll help with your everyday task.'
    };
    return replies[locale];
  }
}
