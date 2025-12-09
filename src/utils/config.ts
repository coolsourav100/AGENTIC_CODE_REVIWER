import * as vscode from 'vscode';

export class ConfigManager {
    private static context: vscode.ExtensionContext;

    static initialize(context: vscode.ExtensionContext): void {
        this.context = context;
    }
static getProvider(): 'groq' | 'openai' | 'gemini' {
    const config = vscode.workspace.getConfiguration('agenticReviewer');
    return config.get('llmProvider', 'groq');
}

    static getGeminiApiKey(): string {
    const config = vscode.workspace.getConfiguration('agenticReviewer');
    return config.get('geminiApiKey', '');
}

    static getGroqApiKey(): string {
        const config = vscode.workspace.getConfiguration('agenticReviewer');
        return config.get('groqApiKey', '');
    }

    static getOpenAIApiKey(): string {
        const config = vscode.workspace.getConfiguration('agenticReviewer');
        return config.get('openaiApiKey', '');
    }

    static getSeverityFilter(): string[] {
        const config = vscode.workspace.getConfiguration('agenticReviewer');
        return config.get('severityFilter', ['HIGH', 'MEDIUM']);
    }

    static isCachingEnabled(): boolean {
        const config = vscode.workspace.getConfiguration('agenticReviewer');
        return config.get('enableCaching', true);
    }
}

export {};
