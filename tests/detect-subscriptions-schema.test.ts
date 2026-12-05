import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseDetectedSubscriptions } from '../src/lib/genkit/flows/detect-subscriptions.schema';

const validCandidate = {
    name: 'Streaming service',
    amount: 12.99,
    billingCycle: 'monthly',
    category: 'Streaming',
    renewalDate: '2026-12-15',
    confidence: 0.91,
    emailSubject: 'Your monthly renewal',
    sourceEmailId: 'message-id-123',
};

describe('parseDetectedSubscriptions', () => {
    it('accepts a valid Gemini candidate without changing its fields', () => {
        const result = parseDetectedSubscriptions({ subscriptions: [validCandidate] });
        assert.deepEqual(result, { subscriptions: [validCandidate], rejected: 0 });
    });

    it('rejects malformed fields instead of coercing values or inventing defaults', () => {
        const result = parseDetectedSubscriptions({
            subscriptions: [
                { ...validCandidate, amount: '12.99' },
                { ...validCandidate, billingCycle: 'weekly' },
                { ...validCandidate, category: 'Entertainment' },
                { ...validCandidate, renewalDate: '2026-02-30' },
                { ...validCandidate, confidence: 1.4 },
                { ...validCandidate, name: '   ' },
                null,
            ],
        });

        assert.deepEqual(result, { subscriptions: [], rejected: 7 });
    });

    it('rejects an invalid envelope and low-confidence candidates', () => {
        assert.deepEqual(parseDetectedSubscriptions({ unexpected: [] }), {
            subscriptions: [],
            rejected: 1,
        });
        assert.deepEqual(parseDetectedSubscriptions({
            subscriptions: [{ ...validCandidate, confidence: 0.59 }],
        }), { subscriptions: [], rejected: 1 });
    });
});
