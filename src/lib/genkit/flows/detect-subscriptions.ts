'use server';

/**
 * AI Flow: Extract Subscriptions from Email Text (NATIVE REST API)
 *
 * Takes raw email body text, sends it directly to Gemini 1.5 Flash via REST,
 * and returns structured subscription data found in those emails.
 * Bypasses Genkit telemetry entirely for maximum Vercel edge stability.
 */

import type { SubscriptionFormData } from '@/types';
import { z } from 'zod';
import * as Sentry from '@sentry/nextjs';
import { logger, safeError } from '@/lib/logger';
import { parseDetectedSubscriptions, type ValidatedDetectedSubscription } from './detect-subscriptions.schema';

export interface DetectedSubscription extends SubscriptionFormData {
    confidence: number;
    emailSubject?: string;
    sourceEmailId?: string;
}

/**
 * Run Gemini extraction on a batch of raw email texts.
 * Filters results to those with confidence >= 0.6.
 */
export async function detectSubscriptions(
    emails: { text: string; messageId: string }[]
): Promise<{ data: DetectedSubscription[], debug: string }> {
    let debug = '';

    if (!emails.length) return { data: [], debug: 'No emails provided.' };

    const apiKey = process.env.GOOGLE_GENAI_API_KEY || process.env.GEMINI_API_KEY;
    if (!apiKey) {
        Sentry.captureException(new Error('Receipt extraction is not configured'), {
            tags: { component: 'receipt_parser', reason: 'missing_provider_configuration' },
        });
        return { data: [], debug: 'Receipt extraction is not configured.' };
    }

    try {
        const CHUNK_SIZE = 15; // Process emails in batches to avoid payload limits
        const allSubscriptions: ValidatedDetectedSubscription[] = [];

        for (let i = 0; i < emails.length; i += CHUNK_SIZE) {
            const chunk = emails.slice(i, i + CHUNK_SIZE);
            debug += `Batch ${i}-${i + CHUNK_SIZE} start. `;

            const combinedText = chunk
                .map((msg) => `--- Email ID: ${msg.messageId} ---\n${msg.text.slice(0, 3000)}`)
                .join('\n\n');

            const prompt = `You are a financial data extraction assistant. Analyze the following email texts and extract information about recurring subscription services or software.

For each subscription found, provide:
- name: The service or company name
- amount: The exact billed amount as a number
- billingCycle: Either "monthly" or "yearly"
- category: One of: "Streaming", "Software", "Cloud", "Education", "Utilities", "Others"
- renewalDate: ISO format YYYY-MM-DD
- confidence: A number 0-1
- emailSubject: Brief email description.
- sourceEmailId: The exact 'Email ID' of the source email this was found in.

Return ONLY a valid JSON object matching exactly this schema and nothing else:
{ "subscriptions": [ { "name": "string", "amount": 0, "billingCycle": "monthly", "category": "Streaming", "renewalDate": "YYYY-MM-DD", "confidence": 0, "emailSubject": "string", "sourceEmailId": "string" } ] }`;

            try {
                const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${apiKey}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contents: [{ parts: [{ text: prompt + '\n' + combinedText }] }],
                        generationConfig: {
                            responseMimeType: "application/json",
                            temperature: 0.1,
                        }
                    })
                });

                if (!response.ok) {
                    debug += `Gemini request failed (HTTP ${response.status}). `;
                    Sentry.captureException(new Error('Receipt extraction provider request failed'), {
                        tags: { component: 'receipt_parser', reason: 'provider_request_failed', status_code: String(response.status) },
                    });
                    continue;
                }

                const data: unknown = await response.json();
                const responseSchema = z.object({
                    candidates: z.array(z.object({
                        content: z.object({
                            parts: z.array(z.object({ text: z.string().optional() })).optional(),
                        }).optional(),
                    })).optional(),
                });
                const responseResult = responseSchema.safeParse(data);
                const rawContent = responseResult.success
                    ? responseResult.data.candidates?.[0]?.content?.parts?.[0]?.text
                    : undefined;

                if (typeof rawContent === 'string' && rawContent.length > 0) {
                    const cleanContent = rawContent.replace(/^```json\s*/, '').replace(/\s*```$/, '').trim();
                    const parsed = JSON.parse(cleanContent);
                    const validated = parseDetectedSubscriptions(parsed);
                    allSubscriptions.push(...validated.subscriptions);
                    debug += `Validated ${validated.subscriptions.length} candidates; rejected ${validated.rejected}. `;
                    if (validated.rejected > 0) {
                        Sentry.captureException(new Error('Receipt extraction returned invalid candidates'), {
                            tags: { component: 'receipt_parser', reason: 'invalid_candidates' },
                        });
                    }
                } else {
                    debug += 'Gemini returned no candidate content. ';
                    if (!responseResult.success) {
                        Sentry.captureException(new Error('Receipt extraction returned an invalid response envelope'), {
                            tags: { component: 'receipt_parser', reason: 'invalid_envelope' },
                        });
                    }
                }
            } catch (chunkError) {
                logger.error('ai', 'receipt_extraction_failed', undefined, {
                    operation: 'detect_subscriptions', ...safeError(chunkError),
                });
                Sentry.captureException(new Error('Receipt extraction response could not be parsed'), {
                    tags: { component: 'receipt_parser', reason: 'invalid_response' },
                });
                debug += 'Gemini response could not be parsed. ';
            }
        }

        const data: DetectedSubscription[] = allSubscriptions.map((subscription) => ({
            ...subscription,
            renewalDate: new Date(`${subscription.renewalDate}T00:00:00.000Z`),
        }));

        return { data, debug };
    } catch (error) {
        logger.error('ai', 'receipt_extraction_failed', undefined, {
            operation: 'detect_subscriptions', ...safeError(error),
        });
        Sentry.captureException(new Error('Receipt extraction failed'), {
            tags: { component: 'receipt_parser', reason: 'flow_failed' },
        });
        return { data: [], debug: 'Receipt extraction failed.' };
    }
}
