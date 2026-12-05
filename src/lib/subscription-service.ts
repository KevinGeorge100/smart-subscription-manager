import 'server-only';

import { getFirestoreAdmin } from '@/lib/firebase-admin';
import { subscriptionFormSchema, SOURCES, type SubscriptionFormData, type SubscriptionSource } from '@/types';
import { z } from 'zod';

const validatedSubscriptionSchema = subscriptionFormSchema.extend({
  sourceEmailId: z.string().max(512).optional(),
});
const sourceSchema = z.enum(SOURCES);

/** Internal write path. Callers must supply a UID already established by trusted auth. */
export async function addSubscriptionForVerifiedUser(
  uid: string,
  data: SubscriptionFormData,
  source: SubscriptionSource = 'ai-detected',
): Promise<{ success: true; id: string } | { success: false; error: string }> {
  const subscriptionResult = validatedSubscriptionSchema.safeParse(data);
  const sourceResult = sourceSchema.safeParse(source);
  if (!subscriptionResult.success || !sourceResult.success) {
    return { success: false, error: subscriptionResult.error?.issues[0]?.message ?? 'Invalid subscription source.' };
  }

  const db = getFirestoreAdmin();
  const ref = db.collection('users').doc(uid).collection('subscriptions').doc();
  await ref.set({
    ...subscriptionResult.data,
    id: ref.id,
    userId: uid,
    source: sourceResult.data,
    verified: sourceResult.data === 'manual',
    originalCurrency: 'INR',
    amountInBaseCurrency: subscriptionResult.data.amount,
    renewalDate: subscriptionResult.data.renewalDate,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  return { success: true, id: ref.id };
}
