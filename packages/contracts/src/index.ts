import { z } from 'zod';

export const LocaleSchema = z.enum(['ru', 'kk', 'en']);
export const PointSchema = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).strict();
export const UserSchema = z.object({ id: z.string().uuid(), email: z.string().email() });
export const MessageSchema = z.object({
  id: z.string().uuid(), role: z.enum(['user', 'assistant']), text: z.string(), createdAt: z.string().datetime()
});
export const RegisterInputSchema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(8).max(128) }).strict();
export const LoginInputSchema = RegisterInputSchema;
export const ChatInputSchema = z.object({
  text: z.string().trim().min(1).max(4000), locale: LocaleSchema,
  conversationId: z.string().uuid().optional(), location: PointSchema.optional()
}).strict();
export const ApiErrorSchema = z.object({ error: z.object({ code: z.string() }) });
export const AuthResponseSchema = z.object({ user: UserSchema });
export const ChatResponseSchema = z.object({ conversationId: z.string().uuid(), userMessage: MessageSchema, assistantMessage: MessageSchema });
export const HistoryResponseSchema = z.object({ messages: z.array(MessageSchema) });

export type Locale = z.infer<typeof LocaleSchema>;
export type Point = z.infer<typeof PointSchema>;
export type User = z.infer<typeof UserSchema>;
export type Message = z.infer<typeof MessageSchema>;
export type RegisterInput = z.infer<typeof RegisterInputSchema>;
export type ChatInput = z.infer<typeof ChatInputSchema>;
export type ChatResponse = z.infer<typeof ChatResponseSchema>;
