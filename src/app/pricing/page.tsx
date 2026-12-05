import { MarketingLayout } from '@/components/marketing/layout';
import { Button } from '@/components/ui/button';
import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';

export default function PricingPage() {
    return (
        <MarketingLayout>
            <section className="py-24 relative overflow-hidden">
                <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,hsl(217_91%_60%/0.05),transparent_70%)]" />
                <div className="container max-w-3xl">
                    <div className="text-center mb-12">
                        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Pricing</p>
                        <h1 className="mt-4 text-4xl md:text-5xl font-bold tracking-tight">
                            Straightforward for now.
                        </h1>
                        <p className="mt-5 text-lg text-muted-foreground max-w-2xl mx-auto">
                            SubZero is focused on validating the core subscription-tracking experience. Paid plans are not available, and no plan prices or usage limits have been set.
                        </p>
                    </div>

                    <div className="rounded-3xl border border-border/50 bg-card/40 p-7 sm:p-10">
                        <h2 className="text-xl font-semibold">What you can do today</h2>
                        <p className="mt-3 text-sm leading-7 text-muted-foreground">
                            Create an account, add subscriptions manually or connect Gmail with read-only access, then review the detected candidates, upcoming renewals, and estimated recurring spend.
                        </p>
                        <p className="mt-4 text-sm text-muted-foreground">
                            There are no paid tiers to choose from at this stage.
                        </p>
                        <Link href="/register" className="mt-7 inline-flex">
                            <Button className="rounded-xl">
                                Get started <ArrowUpRight className="ml-2 h-4 w-4" />
                            </Button>
                        </Link>
                    </div>
                </div>
            </section>
        </MarketingLayout>
    );
}
