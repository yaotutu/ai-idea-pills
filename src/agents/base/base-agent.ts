import OpenAI from 'openai';
import { config } from '@/core/config.ts';

/**
 * Agent 基础接口
 */
export interface IAgent {
  name: string;
  invoke(query: string, userId: string): Promise<any>;
}

/**
 * Agent 基类
 */
export abstract class BaseAgent implements IAgent {
  abstract name: string;
  protected openai: OpenAI;

  constructor() {
    this.openai = new OpenAI({
      apiKey: config.openaiApiKey,
      baseURL: config.openaiApiBase,
    });
  }

  /**
   * 调用 Agent
   */
  abstract invoke(query: string, userId: string): Promise<any>;

  /**
   * 调用 OpenAI Chat Completion
   */
  protected async chat(params: {
    systemPrompt: string;
    userMessage: string;
    temperature?: number;
    functions?: any[];
  }): Promise<OpenAI.Chat.Completions.ChatCompletion> {
    const { systemPrompt, userMessage, temperature = 0, functions } = params;

    return await this.openai.chat.completions.create({
      model: config.agentModel,
      temperature,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage },
      ],
      functions,
    });
  }

  /**
   * 提取函数调用
   */
  protected extractFunctionCall(response: OpenAI.Chat.Completions.ChatCompletion): {
    name: string;
    arguments: any;
  } | null {
    const message = response.choices[0]?.message;

    if (message?.function_call) {
      return {
        name: message.function_call.name,
        arguments: JSON.parse(message.function_call.arguments),
      };
    }

    return null;
  }

  /**
   * 提取文本响应
   */
  protected extractTextResponse(response: OpenAI.Chat.Completions.ChatCompletion): string {
    return response.choices[0]?.message?.content || '';
  }
}
