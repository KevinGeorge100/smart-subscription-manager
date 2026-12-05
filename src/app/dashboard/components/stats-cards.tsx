'use client';
import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CreditCard, IndianRupee, BrainCircuit, CalendarClock } from 'lucide-react';
import type { DashboardStats } from '@/types';
import { formatINR } from '@/lib/finance-utils';

interface StatsCardsProps {
    stats: DashboardStats | null;
    isLoading: boolean;
}

const cards = [
    {
        label: 'MONTHLY COMMITMENT',
        key: 'totalMonthlySpend' as const,
        icon: IndianRupee,
        format: formatINR,
        color: 'text-[#8E8E93]',
    },
    {
        label: 'ACTIVE LEDGER',
        key: 'activeCount' as const,
        icon: CreditCard,
        format: (v: number) => String(v),
        color: 'text-[#8E8E93]',
    },
    {
        label: 'AUTO-EXTRACTED',
        key: 'aiDetectedCount' as const,
        icon: BrainCircuit,
        format: (v: number) => String(v),
        color: 'text-[#8E8E93]',
    },
    {
        label: 'DUE IN 72H',
        key: 'upcomingRenewals' as const,
        icon: CalendarClock,
        format: (v: number) => String(v),
        color: 'text-[#8E8E93]',
    },
];

export function StatsCards({ stats, isLoading }: StatsCardsProps) {
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);

    return (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-12">
            {cards.map((card, index) => (
                <Card key={card.label} className={`glass dashboard-card border-border/80 ${index === 0 ? 'lg:col-span-4' : index === 1 ? 'lg:col-span-3' : index === 2 ? 'lg:col-span-3' : 'lg:col-span-2'}`}>
                    <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2 p-4 sm:p-6 sm:pb-3">
                        <CardTitle className="font-mono text-[10px] font-medium tracking-[0.16em] text-muted-foreground">
                            {card.label}
                        </CardTitle>
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#2E2E2E] bg-[#1C1C1C]">
                            <card.icon className={`h-4 w-4 ${card.color}`} aria-hidden="true" />
                        </div>
                    </CardHeader>
                    <CardContent className="px-4 pb-4 sm:px-6 sm:pb-6">
                        {(isLoading || !stats || !mounted) ? (
                            <div className="h-8 w-24 rounded bg-muted/30 animate-pulse" />
                        ) : (
                            <p className={`${index === 0 ? 'text-3xl max-[380px]:text-2xl sm:text-4xl tracking-tight text-foreground' : 'text-2xl'} font-bold tabular-nums`}>{card.format(stats[card.key])}</p>
                        )}
                    </CardContent>
                </Card>
            ))}
        </div>
    );
}
