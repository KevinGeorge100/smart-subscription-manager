import { MarketingLayout } from '@/components/marketing/layout';

export default function PrivacyPage() {
    return (
        <MarketingLayout>
            <section className="py-24">
                <div className="container max-w-3xl">
                    <h1 className="text-4xl font-bold mb-8">Privacy</h1>
                    <div className="prose prose-invert max-w-none space-y-6 text-muted-foreground">
                        <p className="text-lg">
                            This page explains what SubZero reads when you connect Gmail and what happens to the information it extracts.
                        </p>

                        <div className="space-y-4">
                            <h2 className="text-xl font-semibold text-foreground">Gmail and receipt processing</h2>
                            <p>
                                Gmail access is read-only. When you start a scan, SubZero searches for likely receipt and renewal messages and retrieves candidate message text. That text is sent to Google Gemini to extract a service name, amount, billing cycle, category, and renewal date. Personal information included in a matching message may be processed too. SubZero does not have permission to send, delete, or change your email.
                            </p>
                        </div>

                        <div className="space-y-4">
                            <h2 className="text-xl font-semibold text-foreground">Information stored</h2>
                            <p>
                                SubZero stores your account details, the connected Gmail address and connection metadata, and subscription candidates in your Firebase account records. Gmail refresh tokens are encrypted before storage. Receipt text and Gemini prompts and responses are excluded from application logs. Candidates remain unconfirmed until you review them.
                            </p>
                        </div>

                        <div className="space-y-4">
                            <h2 className="text-xl font-semibold text-foreground">Your controls</h2>
                            <p>
                                You can disconnect a Gmail account from SubZero or revoke its access in your Google Account. You can review, correct, or delete tracked subscriptions. Account deletion in Settings removes your profile, subscriptions, and connected Gmail records. It does not currently remove dashboard notifications or an uploaded avatar; contact <a className="underline underline-offset-4" href="mailto:support@subzero.in">support@subzero.in</a> to request removal of those items.
                            </p>
                        </div>

                        <p className="pt-8 text-sm">Last updated: December 5, 2026</p>
                    </div>
                </div>
            </section>
        </MarketingLayout>
    );
}
