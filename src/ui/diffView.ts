import * as vscode from 'vscode';
import { Vulnerability, getVulnerabilityDisplayName } from '../llm/schema';
import { Logger } from '../utils/logger';

export class DiffViewManager {
    private editor: vscode.TextEditor;

    constructor(editor: vscode.TextEditor) {
        this.editor = editor;
    }

    async showDiff(vulnerability: Vulnerability): Promise<void> {
        try {
            const vulnName = getVulnerabilityDisplayName(vulnerability.type);
            Logger.info(`Opening diff view for ${vulnName} at line ${vulnerability.line}`);

            // Get original line content
            const line = this.editor.document.lineAt(vulnerability.line);
            const originalLineText = line.text;
            const lineIndentation = this.getIndentation(originalLineText);

            // Apply same indentation to fixed code
            const fixedCode = this.applyIndentation(vulnerability.fixedCode, lineIndentation);

            // Create temporary documents for diff
            const originalUri = vscode.Uri.parse(
                `agentic-reviewer-original:${vulnerability.line}.${this.editor.document.languageId}`
            );
            const fixedUri = vscode.Uri.parse(
                `agentic-reviewer-fixed:${vulnerability.line}.${this.editor.document.languageId}`
            );

            // Register text document content providers
            const originalProvider = new VirtualDocumentProvider(vulnerability.originalCode);
            const fixedProvider = new VirtualDocumentProvider(fixedCode);

            const originalDisposable = vscode.workspace.registerTextDocumentContentProvider(
                'agentic-reviewer-original',
                originalProvider
            );
            const fixedDisposable = vscode.workspace.registerTextDocumentContentProvider(
                'agentic-reviewer-fixed',
                fixedProvider
            );

            // Open diff editor
            const title = `🛡️ Security Fix: ${vulnName} (Line ${vulnerability.line + 1})`;
            
            await vscode.commands.executeCommand(
                'vscode.diff',
                originalUri,
                fixedUri,
                title
            );

            // Show quick pick for user action
            const action = await vscode.window.showQuickPick(
                [
                    {
                        label: '$(check) Accept Fix',
                        description: 'Apply the AI-generated fix to your code',
                        action: 'accept'
                    },
                    {
                        label: '$(x) Reject',
                        description: 'Close diff without making changes',
                        action: 'reject'
                    },
                    {
                        label: '$(copy) Copy Fix',
                        description: 'Copy fixed code to clipboard',
                        action: 'copy'
                    },
                    {
                        label: '$(info) Show Reasoning',
                        description: 'View detailed explanation',
                        action: 'info'
                    }
                ],
                {
                    placeHolder: 'Choose an action',
                    title: `Fix for ${vulnName}`
                }
            );

            if (action) {
                await this.handleAction(action.action, vulnerability, fixedCode);
            }

            // Clean up
            originalDisposable.dispose();
            fixedDisposable.dispose();

        } catch (error) {
            Logger.error('Failed to show diff', error);
            vscode.window.showErrorMessage('Failed to open diff view');
        }
    }

    private async handleAction(
        action: string,
        vulnerability: Vulnerability,
        fixedCode: string
    ): Promise<void> {
        
        switch (action) {
            case 'accept':
                await this.applyFix(vulnerability, fixedCode);
                vscode.window.showInformationMessage('✅ Security fix applied successfully!');
                break;

            case 'reject':
                vscode.window.showInformationMessage('Fix dismissed');
                break;

            case 'copy':
                await vscode.env.clipboard.writeText(fixedCode);
                vscode.window.showInformationMessage('📋 Fixed code copied to clipboard');
                break;

            case 'info':
                const panel = vscode.window.createWebviewPanel(
                    'fixReasoning',
                    'Fix Reasoning',
                    vscode.ViewColumn.Beside,
                    {}
                );
                panel.webview.html = this.getReasoningHtml(vulnerability);
                break;
        }
    }

    private async applyFix(vulnerability: Vulnerability, fixedCode: string): Promise<void> {
        const line = this.editor.document.lineAt(vulnerability.line);
        const range = line.range;

        await this.editor.edit(editBuilder => {
            editBuilder.replace(range, fixedCode);
        });

        // Move cursor to the fixed line
        const newPosition = new vscode.Position(vulnerability.line, 0);
        this.editor.selection = new vscode.Selection(newPosition, newPosition);
        this.editor.revealRange(
            new vscode.Range(newPosition, newPosition),
            vscode.TextEditorRevealType.InCenter
        );

        Logger.info(`Applied fix at line ${vulnerability.line}`);
    }

    private getIndentation(text: string): string {
        const match = text.match(/^(\s*)/);
        return match ? match[1] : '';
    }

    private applyIndentation(code: string, indentation: string): string {
        return code.split('\n')
            .map(line => line.trim() ? indentation + line.trimStart() : line)
            .join('\n');
    }

    private getReasoningHtml(vulnerability: Vulnerability): string {
        return `
            <!DOCTYPE html>
            <html>
            <head>
                <style>
                    body {
                        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
                        padding: 20px;
                        line-height: 1.6;
                    }
                    h1 { color: #ff4444; }
                    h2 { color: #333; margin-top: 20px; }
                    .badge {
                        display: inline-block;
                        padding: 4px 8px;
                        border-radius: 4px;
                        font-size: 12px;
                        font-weight: bold;
                        background: #ff4444;
                        color: white;
                    }
                    .code {
                        background: #f5f5f5;
                        padding: 10px;
                        border-radius: 4px;
                        font-family: 'Courier New', monospace;
                        margin: 10px 0;
                    }
                </style>
            </head>
            <body>
                <h1>🛡️ ${getVulnerabilityDisplayName(vulnerability.type)}</h1>
                <p><span class="badge">${vulnerability.severity}</span></p>
                
                <h2>📋 Description</h2>
                <p>${vulnerability.description}</p>
                
                <h2>⚠️ Security Risk</h2>
                <p>${vulnerability.riskExplanation}</p>
                
                <h2>🔧 Fix Reasoning</h2>
                <p>${vulnerability.reasoning}</p>
                
                <h2>Original Code</h2>
                <div class="code">${this.escapeHtml(vulnerability.originalCode)}</div>
                
                <h2>Fixed Code</h2>
                <div class="code">${this.escapeHtml(vulnerability.fixedCode)}</div>
            </body>
            </html>
        `;
    }

    private escapeHtml(text: string): string {
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }
}

class VirtualDocumentProvider implements vscode.TextDocumentContentProvider {
    constructor(private content: string) {}

    provideTextDocumentContent(): string {
        return this.content;
    }
}