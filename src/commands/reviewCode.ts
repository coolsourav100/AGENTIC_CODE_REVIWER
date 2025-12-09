import * as vscode from 'vscode';
import { LLMClient } from '../llm/client';
import { VulnerabilityResponse, Vulnerability } from '../llm/schema';
import { DecoratorManager } from '../ui/decorator';
import { StatusBarManager } from '../ui/statusBar';
import { Logger } from '../utils/logger';
import { ConfigManager } from '../utils/config';

export async function reviewSecurityCommand(
    editor: vscode.TextEditor,
    code: string,
    selection: vscode.Selection,
    statusBar: StatusBarManager
): Promise<void> {
    
    statusBar.setAnalyzing();

    try {
        // Detect language
        const languageId = editor.document.languageId;
        Logger.info(`Reviewing ${languageId} code...`);

        // Call LLM
        const llmClient = new LLMClient();
        const response: VulnerabilityResponse = await llmClient.analyzeCode(code, languageId);

        Logger.info(`Found ${response.vulnerabilities.length} vulnerabilities`);

        // Filter by severity if configured
        const severityFilter = ConfigManager.getSeverityFilter();
        const filteredVulnerabilities = response.vulnerabilities.filter(v => 
            severityFilter.includes(v.severity)
        );

        if (filteredVulnerabilities.length === 0) {
            vscode.window.showInformationMessage('✅ No security vulnerabilities found!');
            statusBar.setIssues(0);
            return;
        }

        // Adjust line numbers to document coordinates
        const startLine = selection.start.line;
        const adjustedVulnerabilities = filteredVulnerabilities.map(v => ({
            ...v,
            line: v.line + startLine - 1 // Adjust for 1-indexed line numbers
        }));

        // Apply decorations
        const decoratorManager = new DecoratorManager(editor);
        decoratorManager.applyDecorations(adjustedVulnerabilities);

        // Update status bar
        statusBar.setIssues(adjustedVulnerabilities.length);

        // Show summary
        const highCount = adjustedVulnerabilities.filter(v => v.severity === 'HIGH').length;
        const mediumCount = adjustedVulnerabilities.filter(v => v.severity === 'MEDIUM').length;
        
        vscode.window.showWarningMessage(
            `⚠️ Found ${adjustedVulnerabilities.length} vulnerabilities (${highCount} HIGH, ${mediumCount} MEDIUM). Hover over red lines for details.`
        );

    } catch (error: any) {
        statusBar.setIdle();
        Logger.error('Review command failed', error);
        
        if (error.message.includes('API key')) {
            vscode.window.showErrorMessage(
                '🔑 No API key configured. Please set your Groq or OpenAI API key in settings.',
                'Open Settings'
            ).then(selection => {
                if (selection === 'Open Settings') {
                    vscode.commands.executeCommand('workbench.action.openSettings', 'agenticReviewer');
                }
            });
        } else {
            vscode.window.showErrorMessage(`❌ Analysis failed: ${error.message}`);
        }
    }
}