import * as vscode from 'vscode';
import { reviewSecurityCommand } from './commands/reviewCode';
import { StatusBarManager } from './ui/statusBar';
import { ConfigManager } from './utils/config';
import { Logger } from './utils/logger';

let statusBarManager: StatusBarManager;

export function activate(context: vscode.ExtensionContext) {
    Logger.info('Agentic Code Reviewer extension is now active');

    // Initialize status bar
    statusBarManager = new StatusBarManager();
    context.subscriptions.push(statusBarManager);

    // Initialize configuration
    ConfigManager.initialize(context);

    // Register commands
    const reviewCommand = vscode.commands.registerCommand(
        'agentic-reviewer.reviewSecurity',
        async () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) {
                vscode.window.showWarningMessage('No active editor found');
                return;
            }

            const selection = editor.selection;
            if (selection.isEmpty) {
                vscode.window.showWarningMessage('Please select code to review');
                return;
            }

            const selectedText = editor.document.getText(selection);
            await reviewSecurityCommand(editor, selectedText, selection, statusBarManager);
        }
    );

    context.subscriptions.push(reviewCommand);

    vscode.window.showInformationMessage('Agentic Code Reviewer is ready!');
}

export function deactivate() {
    Logger.info('Agentic Code Reviewer extension is deactivated');
}