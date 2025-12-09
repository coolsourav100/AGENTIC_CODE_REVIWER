import axios, { AxiosError } from 'axios';
import { ConfigManager } from '../utils/config';
import { Logger } from '../utils/logger';
import { SYSTEM_PROMPT } from './prompt';
import { VulnerabilityResponse, vulnerabilityResponseSchema } from './schema';


interface LLMConfig {
    provider: 'groq' | 'openai' | 'gemini';
    apiKey: string;
    model: string;
    baseURL: string;
}


export class LLMClient {
    private static readonly GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
    private static readonly OPENAI_BASE_URL = 'https://api.openai.com/v1';
    private static readonly GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
    private static readonly TIMEOUT = 15000; // 15 seconds
    private static readonly MAX_RETRIES = 3;


    private config: LLMConfig;


    constructor() {
        this.config = this.getConfig();
    }


    private getConfig(): LLMConfig {
        const provider = ConfigManager.getProvider();
        const groqKey = ConfigManager.getGroqApiKey();
        const openaiKey = ConfigManager.getOpenAIApiKey();
        const geminiKey = ConfigManager.getGeminiApiKey();


        if (provider === 'groq' && groqKey) {
            return {
                provider: 'groq',
                apiKey: groqKey,
                model: 'mixtral-8x7b-32768',
                baseURL: LLMClient.GROQ_BASE_URL
            };
        } else if (provider === 'gemini' && geminiKey) {
            return {
                provider: 'gemini',
                apiKey: geminiKey,
                model: 'gemini-1.5-flash',
                baseURL: LLMClient.GEMINI_BASE_URL
            };
        } else if (openaiKey) {
            return {
                provider: 'openai',
                apiKey: openaiKey,
                model: 'gpt-4-turbo-preview',
                baseURL: LLMClient.OPENAI_BASE_URL
            };
        }


        throw new Error('No API key configured. Please set Groq, Gemini, or OpenAI API key in settings.');
    }


    async analyzeCode(code: string, language: string = 'javascript'): Promise<VulnerabilityResponse> {
        const startTime = Date.now();
        Logger.info(`Analyzing code with ${this.config.provider}...`);


        try {
            const response = await this.makeRequest(code, language);
            const duration = Date.now() - startTime;
            Logger.info(`Analysis completed in ${duration}ms`);
            return response;
        } catch (error) {
            Logger.error('Analysis failed', error);
            throw error;
        }
    }


    private async makeRequest(code: string, language: string, attempt: number = 1): Promise<VulnerabilityResponse> {
        try {
            let response;
            
            if (this.config.provider === 'gemini') {
                response = await this.makeGeminiRequest(code, language);
            } else {
                response = await this.makeOpenAIRequest(code, language);
            }


            Logger.debug('Raw LLM Response', response);


            // Parse and validate response
            const parsed = JSON.parse(response);
            const validated = vulnerabilityResponseSchema.parse(parsed);


            return validated;


        } catch (error) {
            if (axios.isAxiosError(error)) {
                return this.handleAxiosError(error, code, language, attempt);
            }
            throw error;
        }
    }


    private async makeOpenAIRequest(code: string, language: string): Promise<string> {
        const requestBody = {
            model: this.config.model,
            temperature: 0.3,
            response_format: { type: 'json_object' },
            messages: [
                {
                    role: 'system',
                    content: SYSTEM_PROMPT
                },
                {
                    role: 'user',
                    content: `Analyze this ${language} code for security vulnerabilities:\n\n\`\`\`${language}\n${code}\n\`\`\``
                }
            ]
        };


        Logger.debug('API Request', { provider: this.config.provider });


        const response = await axios.post(
            `${this.config.baseURL}/chat/completions`,
            requestBody,
            {
                headers: {
                    'Authorization': `Bearer ${this.config.apiKey}`,
                    'Content-Type': 'application/json'
                },
                timeout: LLMClient.TIMEOUT
            }
        );


        return response.data.choices[0].message.content;
    }


    private async makeGeminiRequest(code: string, language: string): Promise<string> {
        const requestBody = {
            contents: [
                {
                    parts: [
                        {
                            text: `${SYSTEM_PROMPT}\n\nAnalyze this ${language} code for security vulnerabilities:\n\n\`\`\`${language}\n${code}\n\`\`\`\n\nRespond with valid JSON only.`
                        }
                    ]
                }
            ],
            generationConfig: {
                temperature: 0.3,
                responseMimeType: 'application/json'
            }
        };


        Logger.debug('API Request', { provider: 'gemini' });


        const response = await axios.post(
            `${this.config.baseURL}/models/${this.config.model}:generateContent?key=${this.config.apiKey}`,
            requestBody,
            {
                headers: {
                    'Content-Type': 'application/json'
                },
                timeout: LLMClient.TIMEOUT
            }
        );


        return response.data.candidates[0].content.parts[0].text;
    }


    private async handleAxiosError(
        error: AxiosError,
        code: string,
        language: string,
        attempt: number
    ): Promise<VulnerabilityResponse> {
        const statusCode = error.response?.status;


        // Rate limiting
        if (statusCode === 429) {
            if (attempt < LLMClient.MAX_RETRIES) {
                const backoffMs = Math.pow(2, attempt) * 1000;
                Logger.warn(`Rate limited, retrying in ${backoffMs}ms...`);
                await this.sleep(backoffMs);
                return this.makeRequest(code, language, attempt + 1);
            }
            
            // Try fallback providers
            if (this.config.provider === 'groq') {
                Logger.warn('Groq rate limited, trying fallback...');
                return this.tryFallback(code, language);
            } else if (this.config.provider === 'gemini') {
                Logger.warn('Gemini rate limited, trying fallback...');
                return this.tryFallback(code, language);
            }
        }


        // Timeout
        if (error.code === 'ECONNABORTED') {
            if (attempt < LLMClient.MAX_RETRIES) {
                Logger.warn(`Request timeout, retry ${attempt}/${LLMClient.MAX_RETRIES}`);
                return this.makeRequest(code, language, attempt + 1);
            }
        }


        // Authentication errors
        if (statusCode === 401 || statusCode === 403) {
            throw new Error(`Authentication failed for ${this.config.provider}. Please check your API key.`);
        }


        throw new Error(`API request failed: ${error.message}`);
    }


    private async tryFallback(code: string, language: string): Promise<VulnerabilityResponse> {
        const geminiKey = ConfigManager.getGeminiApiKey();
        const openaiKey = ConfigManager.getOpenAIApiKey();
        
        const previousConfig = this.config;


        // Try Gemini first as it's free
        if (geminiKey && this.config.provider !== 'gemini') {
            Logger.info('Switching to Gemini fallback...');
            this.config = {
                provider: 'gemini',
                apiKey: geminiKey,
                model: 'gemini-1.5-flash',
                baseURL: LLMClient.GEMINI_BASE_URL
            };


            try {
                return await this.makeRequest(code, language);
            } catch (error) {
                Logger.warn('Gemini fallback failed, trying OpenAI...');
            }
        }


        // Try OpenAI as last resort
        if (openaiKey && this.config.provider !== 'openai') {
            Logger.info('Switching to OpenAI fallback...');
            this.config = {
                provider: 'openai',
                apiKey: openaiKey,
                model: 'gpt-4-turbo-preview',
                baseURL: LLMClient.OPENAI_BASE_URL
            };


            try {
                return await this.makeRequest(code, language);
            } catch (error) {
                this.config = previousConfig;
                throw error;
            }
        }


        this.config = previousConfig;
        throw new Error('All providers rate limited and no fallback configured');
    }


    private sleep(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

export {};
