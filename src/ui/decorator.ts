import * as vscode from 'vscode';
import { Vulnerability, getSeverityColor, getVulnerabilityDisplayName } from '../llm/schema';
import { DiffViewManager } from './diffView';
import { Logger } from '../utils/logger';

export class DecoratorManager {
    private editor: vscode.TextEditor;
    private decorationType: vscode.TextEditorDecorationType;
    private vulnerabilities: Map<number, Vulnerability> = new Map();

    constructor(editor: vscode.TextEditor) {
        this.editor = editor;
        
        // Create decoration type for vulnerable lines
        this.decorationType = vscode.window.createTextEditorDecorationType({
            backgroundColor: 'rgba(255, 0, 0, 0.15)',
            borderColor: 'rgba(255, 0, 0, 0.8)',
            borderWidth: '0 0 0 4px',
            borderStyle: 'solid',
            isWholeLine: true,
            overviewRulerColor: 'rgba(255, 0, 0, 0.8)',
            overviewRulerLane: vscode.OverviewRulerLane.Left
        });
    }

    applyDecorations(vulnerabilities: Vulnerability[]): void {
        const decorations: vscode.DecorationOptions[] = [];

        vulnerabilities.forEach(vuln => {
            this.vulnerabilities.set(vuln.line, vuln);

            const line = this.editor.document.lineAt(vuln.line);
            const range = line.range;

            const severityBadge = this.getSeverityBadge(vuln.severity);
            const vulnName = getVulnerabilityDisplayName(vuln.type);

            const hoverMessage = new vscode.MarkdownString();
            hoverMessage.isTrusted = true;
            hoverMessage.supportHtml = true;

            hoverMessage.appendMarkdown(`## 🚨 ${severityBadge} ${vulnName}\n\n`);
            hoverMessage.appendMarkdown(`**Description:** ${vuln.description}\n\n`);
            hoverMessage.appendMarkdown(`**Risk:** ${vuln.riskExplanation}\n\n`);
            hoverMessage.appendMarkdown(`---\n\n`);
            
            // Add Fix button
            const fixCommand = this.createFixCommand(vuln);
            hoverMessage.appendMarkdown(
                `[$(wrench) Fix This Issue](${fixCommand} "Apply AI-generated fix") | ` +
                `[$(circle-slash) Dismiss](command:agentic-reviewer.dismissIssue?${vuln.line} "Dismiss this warning")\n\n`
            );

            const decoration: vscode.DecorationOptions = {
                range,
                hoverMessage
            };

            decorations.push(decoration);
        });

        this.editor.setDecorations(this.decorationType, decorations);
        Logger.info(`Applied ${decorations.length} decorations`);

        // Register fix command handler
        this.registerFixCommand();
    }

    private getSeverityBadge(severity: string): string {
        switch (severity) {
            case 'HIGH':
                return '🔴 **HIGH**';
            case 'MEDIUM':
                return '🟠 **MEDIUM**';
            case 'LOW':
                return '🟡 **LOW**';
            default:
                return severity;
        }
    }

    private createFixCommand(vuln: Vulnerability): string {
        const args = encodeURIComponent(JSON.stringify({
            line: vuln.line,
            fixedCode: vuln.fixedCode,
            originalCode: vuln.originalCode,
            reasoning: vuln.reasoning
        }));
        return `command:agentic-reviewer.applyFix?${args}`;
    }

    private registerFixCommand(): void {
        // This should be registered once in extension.ts, but we'll handle it here for completeness
        const fixCommand = vscode.commands.registerCommand(
            'agentic-reviewer.applyFix',
            async (args: string) => {
                try {
                    const { line, fixedCode, originalCode, reasoning } = JSON.parse(args);
                    const vuln = this.vulnerabilities.get(line);
                    
                    if (!vuln) {
                        vscode.window.showErrorMessage('Vulnerability not found');
                        return;
                    }

                    // Open diff view
                    const diffManager = new DiffViewManager(this.editor);
                    await diffManager.showDiff(vuln);

                } catch (error) {
                    Logger.error('Fix command failed', error);
                    vscode.window.showErrorMessage('Failed to apply fix');
                }
            }
        );
    }

    clear(): void {
        this.editor.setDecorations(this.decorationType, []);
        this.vulnerabilities.clear();
    }

    dispose(): void {
        this.decorationType.dispose();
        this.vulnerabilities.clear();
    }
}