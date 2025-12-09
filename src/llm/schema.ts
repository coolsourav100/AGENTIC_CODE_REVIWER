import { z } from 'zod';

export const VulnerabilityTypeEnum = z.enum([
    'SQL_INJECTION',
    'COMMAND_INJECTION',
    'XSS',
    'UNSAFE_DESERIALIZATION',
    'MISSING_INPUT_VALIDATION',
    'HARDCODED_SECRETS',
    'WEAK_CRYPTOGRAPHY',
    'PATH_TRAVERSAL',
    'INSECURE_RANDOM',
    'PROTOTYPE_POLLUTION'
]);

export const SeverityEnum = z.enum(['HIGH', 'MEDIUM', 'LOW']);

export const vulnerabilitySchema = z.object({
    line: z.number().int().positive(),
    type: VulnerabilityTypeEnum,
    severity: SeverityEnum,
    description: z.string().min(10),
    riskExplanation: z.string().min(20),
    originalCode: z.string().min(1),
    fixedCode: z.string().min(1),
    reasoning: z.string().min(20)
});

export const vulnerabilityResponseSchema = z.object({
    vulnerabilities: z.array(vulnerabilitySchema).max(5),
    summary: z.string()
});

export type VulnerabilityType = z.infer<typeof VulnerabilityTypeEnum>;
export type Severity = z.infer<typeof SeverityEnum>;
export type Vulnerability = z.infer<typeof vulnerabilitySchema>;
export type VulnerabilityResponse = z.infer<typeof vulnerabilityResponseSchema>;

// Helper function to get severity color
export function getSeverityColor(severity: Severity): string {
    switch (severity) {
        case 'HIGH':
            return '#ff4444';
        case 'MEDIUM':
            return '#ffaa00';
        case 'LOW':
            return '#ffdd00';
    }
}

// Helper function to get vulnerability type display name
export function getVulnerabilityDisplayName(type: VulnerabilityType): string {
    return type.split('_').map(word => 
        word.charAt(0) + word.slice(1).toLowerCase()
    ).join(' ');
}