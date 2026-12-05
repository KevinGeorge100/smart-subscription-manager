import { z } from 'zod';
import { CATEGORIES } from '@/types';

const isoCalendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, 'Expected a real calendar date in YYYY-MM-DD format');

export const detectedSubscriptionCandidateSchema = z.object({
    name: z.string().trim().min(1).max(100),
    amount: z.number().finite().positive(),
    billingCycle: z.enum(['monthly', 'yearly']),
    category: z.enum(CATEGORIES),
    renewalDate: isoCalendarDate,
    confidence: z.number().finite().min(0).max(1),
    emailSubject: z.string().max(300).optional(),
    sourceEmailId: z.string().min(1).max(512).optional(),
});

const geminiEnvelopeSchema = z.object({
    subscriptions: z.array(z.unknown()).max(100),
});

export type ValidatedDetectedSubscription = z.infer<typeof detectedSubscriptionCandidateSchema>;

/** Validate model JSON without coercing malformed values into subscription records. */
export function parseDetectedSubscriptions(input: unknown): {
    subscriptions: ValidatedDetectedSubscription[];
    rejected: number;
} {
    const envelope = geminiEnvelopeSchema.safeParse(input);
    if (!envelope.success) return { subscriptions: [], rejected: 1 };

    const subscriptions: ValidatedDetectedSubscription[] = [];
    let rejected = 0;

    for (const candidate of envelope.data.subscriptions) {
        const parsed = detectedSubscriptionCandidateSchema.safeParse(candidate);
        if (!parsed.success || parsed.data.confidence < 0.6) {
            rejected++;
            continue;
        }
        subscriptions.push(parsed.data);
    }

    return { subscriptions, rejected };
}
