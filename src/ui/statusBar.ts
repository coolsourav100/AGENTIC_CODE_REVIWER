
import * as vscode from 'vscode';

export class StatusBarManager {
    private statusBarItem: vscode.StatusBarItem;
    private issueCount: number = 0;

    constructor() {
        this.statusBarItem = vscode.window.createStatusBarItem(
            vscode.StatusBarAlignment.Left,
            100
        );
        this.statusBarItem.command = 'agentic-reviewer.showOutput';
        this.setIdle();
        this.statusBarItem.show();
    }

    setAnalyzing(): void {
        this.statusBarItem.text = '$(sync~spin) Analyzing code...';
        this.statusBarItem.tooltip = 'Security analysis in progress';
    }

    setIssues(count: number): void {
        this.issueCount = count;
        if (count === 0) {
            this.statusBarItem.text = '$(shield) Code Review: ✅ No issues';
            this.statusBarItem.tooltip = 'No security vulnerabilities found';
        } else {
            this.statusBarItem.text = `$(alert) Code Review: ${count} issue${count > 1 ? 's' : ''}`;
            this.statusBarItem.tooltip = `${count} security vulnerability${count > 1 ? 'ies' : 'y'} found. Click for details.`;
        }
    }

    setIdle(): void {
        this.statusBarItem.text = '$(shield) Code Review';
        this.statusBarItem.tooltip = 'Select code and press Ctrl+Shift+S to review';
    }

    dispose(): void {
        this.statusBarItem.dispose();
    }
}