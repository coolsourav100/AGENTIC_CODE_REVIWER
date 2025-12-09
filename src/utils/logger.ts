// ============= utils/logger.ts =============
import * as vscode from 'vscode';

export class Logger {
    private static outputChannel: vscode.OutputChannel;

    static initialize(): void {
        if (!this.outputChannel) {
            this.outputChannel = vscode.window.createOutputChannel('Agentic Code Reviewer');
        }
    }

    static info(message: string, data?: any): void {
        this.initialize();
        const timestamp = new Date().toISOString();
        const logMessage = `[INFO ${timestamp}] ${message}`;
        this.outputChannel.appendLine(logMessage);
        if (data) {
            this.outputChannel.appendLine(JSON.stringify(data, null, 2));
        }
    }

    static warn(message: string, data?: any): void {
        this.initialize();
        const timestamp = new Date().toISOString();
        const logMessage = `[WARN ${timestamp}] ${message}`;
        this.outputChannel.appendLine(logMessage);
        if (data) {
            this.outputChannel.appendLine(JSON.stringify(data, null, 2));
        }
    }

    static error(message: string, error?: any): void {
        this.initialize();
        const timestamp = new Date().toISOString();
        const logMessage = `[ERROR ${timestamp}] ${message}`;
        this.outputChannel.appendLine(logMessage);
        if (error) {
            if (error instanceof Error) {
                this.outputChannel.appendLine(`Error: ${error.message}`);
                this.outputChannel.appendLine(`Stack: ${error.stack}`);
            } else {
                this.outputChannel.appendLine(JSON.stringify(error, null, 2));
            }
        }
    }

    static debug(message: string, data?: any): void {
        this.initialize();
        const timestamp = new Date().toISOString();
        const logMessage = `[DEBUG ${timestamp}] ${message}`;
        this.outputChannel.appendLine(logMessage);
        if (data) {
            this.outputChannel.appendLine(JSON.stringify(data, null, 2));
        }
    }

    static show(): void {
        this.initialize();
        this.outputChannel.show();
    }
}

