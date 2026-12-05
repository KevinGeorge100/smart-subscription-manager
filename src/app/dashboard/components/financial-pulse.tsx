'use client';

/**
 * Subscription Spend Outlook — SubZero Dashboard Chart
 *
 * Series:
 *  – Run-rate estimate : solid blue — current tracked subscriptions shown across past/current months
 *  – Projected : dashed cyan — current month + next 11 months, using arithmetic estimates
 *  – Optimized : solid green [TOGGLE] — projected spend if all monthly subs
 *                switch to yearly billing (20% saving model)
 *
 * The Optimized line fades in/out via Framer Motion AnimatePresence.
 */

import { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import {
    Area,
    AreaChart,
    CartesianGrid,
    ComposedChart,
    Legend,
    Line,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import type { BurnDataPoint, Subscription } from '@/types';
import { addMonths, format, isSameMonth, startOfMonth } from 'date-fns';
import { formatINR } from '@/lib/finance-utils';

interface FinancialPulseProps {
    data: BurnDataPoint[];
    /** Short label of the current month, e.g. "Feb 26". Anchors the ReferenceLine. */
    currentMonth: string;
    /** Annual savings achievable by switching monthly subs to yearly (INR). */
    annualSavings?: number;
    subscriptions: Subscription[];
}

// ── Custom Tooltip ─────────────────────────────────────────────────────────────

function BurnTooltip({ active, payload, label, data, subscriptions, monthlyRunRate }: {
    active?: boolean;
    payload?: Array<{ name: string; value: number; color: string }>;
    label?: string;
    data: BurnDataPoint[];
    subscriptions: Subscription[];
    monthlyRunRate: number;
}) {
    if (!active || !payload?.length) return null;
    const pointIndex = data.findIndex((point) => point.month === label);
    const firstForecastIndex = data.findIndex((point) => point.projected !== undefined);
    const forecastOffset = pointIndex - firstForecastIndex;
    const renewalMonth = forecastOffset >= 0
        ? addMonths(startOfMonth(new Date()), forecastOffset)
        : null;
    const annualRenewals = renewalMonth
        ? subscriptions.filter((sub) => sub.billingCycle === 'yearly' && isSameMonth(sub.renewalDate, renewalMonth))
        : [];
    const annualRenewalTotal = annualRenewals.reduce(
        (total, sub) => total + (sub.amountInBaseCurrency ?? sub.amount),
        0,
    );

    return (
        <div className="min-w-48 rounded-lg border border-border/50 bg-background/95 px-3 py-2 text-xs shadow-xl backdrop-blur-sm">
            <p className="font-semibold text-foreground mb-1.5">{label}</p>
            {payload.map((entry) => (
                <p key={entry.name} style={{ color: entry.color }} className="leading-5">
                    {entry.name === 'runRateEstimate'
                        ? 'Run-rate estimate'
                        : entry.name === 'projected'
                            ? 'Projected total'
                            : 'Lower-cost scenario'}
                    : <span className="font-medium tabular-nums">{formatINR(entry.value)}</span>
                </p>
            ))}
            {payload.some((entry) => entry.name === 'projected') && (
                <div className="mt-1.5 border-t border-border/50 pt-1.5 leading-5 text-muted-foreground">
                    <p>Monthly run-rate: <span className="tabular-nums">{formatINR(monthlyRunRate)}</span></p>
                    <p>Annual renewals: <span className="tabular-nums">+{formatINR(annualRenewalTotal)}</span></p>
                    {annualRenewals.length > 0 && (
                        <p className="mt-1 max-w-56 break-words">Scheduled: {annualRenewals.map((sub) => sub.name).join(', ')}</p>
                    )}
                </div>
            )}
            {pointIndex >= 0 && pointIndex < firstForecastIndex && (
                <p className="mt-1.5 max-w-56 border-t border-border/50 pt-1.5 text-muted-foreground">
                    Historical context repeats today&apos;s run-rate; it is not transaction history.
                </p>
            )}
        </div>
    );
}

// ── Chart Component ────────────────────────────────────────────────────────────

export function FinancialPulse({ data, currentMonth, annualSavings = 0, subscriptions }: FinancialPulseProps) {
    const [showOptimized, setShowOptimized] = useState(false);
    const [mounted, setMounted] = useState(false);
    useEffect(() => {
        setMounted(true);
    }, []);

    const totalProjected = data.reduce((sum, p) => sum + (p.projected ?? 0), 0);
    const monthlyRunRate = subscriptions.reduce((sum, sub) => {
        const amount = sub.amountInBaseCurrency ?? sub.amount;
        return sum + (sub.billingCycle === 'yearly' ? amount / 12 : amount);
    }, 0);
    const forecastPoints = data.filter((point) => point.projected !== undefined);
    const peakPoint = forecastPoints.reduce<BurnDataPoint | null>(
        (peak, point) => !peak || (point.projected ?? 0) > (peak.projected ?? 0) ? point : peak,
        null,
    );
    const peakMonthIndex = peakPoint ? forecastPoints.indexOf(peakPoint) : -1;
    const peakMonth = peakMonthIndex >= 0 ? addMonths(startOfMonth(new Date()), peakMonthIndex) : null;
    const peakRenewals = peakMonth
        ? subscriptions.filter((sub) => sub.billingCycle === 'yearly' && isSameMonth(sub.renewalDate, peakMonth))
        : [];
    const peakRenewalTotal = peakRenewals.reduce(
        (total, sub) => total + (sub.amountInBaseCurrency ?? sub.amount),
        0,
    );
    const peakRenewalNames = peakRenewals.slice(0, 3).map((sub) => sub.name).join(', ');

    return (
        <Card id="spend-outlook" className="glass scroll-mt-24 border-border/80">
            <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div>
                        <CardTitle className="text-lg font-semibold flex items-center gap-2">
                            <span className="inline-block h-2 w-2 rounded-full bg-primary animate-pulse" />
                            Subscription Spend Outlook
                        </CardTitle>
                        <CardDescription className="mt-0.5 text-xs">
                            Current subscription run-rate and a 12-month estimate. Past months repeat today’s tracked list; they are not transaction history.
                        </CardDescription>
                        {peakPoint && peakMonth && (peakPoint.projected ?? 0) > 0 && (
                            <div className="mt-3 inline-flex max-w-full flex-col gap-1 rounded-xl border border-border/80 bg-card px-3 py-2 text-xs sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-2">
                                <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">Peak estimate</span>
                                <span className="font-semibold tabular-nums">{format(peakMonth, 'MMMM yyyy')} · {formatINR(peakPoint.projected ?? 0)}</span>
                                <span className="min-w-0 break-words text-muted-foreground">
                                    {peakRenewals.length > 0
                                        ? `Annual renewals add ${formatINR(peakRenewalTotal)}: ${peakRenewalNames}${peakRenewals.length > 3 ? ` +${peakRenewals.length - 3} more` : ''}`
                                        : 'No annual-renewal spike; this month follows the base run-rate.'}
                                </span>
                            </div>
                        )}
                    </div>

                    <div className="flex flex-col items-end gap-2">
                        {/* Twelve monthly periods: current month plus the next eleven months. */}
                        {totalProjected > 0 && (
                            <div className="rounded-md bg-cyan-500/10 border border-cyan-500/20 px-3 py-1 text-right">
                                <p className="text-[10px] text-muted-foreground uppercase tracking-wide">12-month projected total</p>
                                <p className="text-sm font-bold tabular-nums text-cyan-400">{formatINR(totalProjected)}</p>
                            </div>
                        )}

                        {/* Optimized path toggle */}
                        <div className="flex items-center gap-2">
                            <Switch
                                id="optimized-toggle"
                                checked={showOptimized}
                                onCheckedChange={setShowOptimized}
                                className="data-[state=checked]:bg-emerald-500"
                            />
                            <Label
                                htmlFor="optimized-toggle"
                                className="text-xs text-muted-foreground cursor-pointer select-none"
                            >
                                Show Optimized Path
                            </Label>
                        </div>

                        {/* Savings callout — only when toggle is ON and savings exist */}
                        <AnimatePresence>
                            {showOptimized && annualSavings > 0 && (
                                <motion.div
                                    key="savings-badge"
                                    initial={{ opacity: 0, y: -6 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -6 }}
                                    transition={{ duration: 0.3 }}
                                    className="rounded-md bg-emerald-500/10 border border-emerald-500/25 px-3 py-1 text-right"
                                >
                                    <p className="text-[10px] text-emerald-400/70 uppercase tracking-wide">Potential Savings</p>
                                    <p className="text-sm font-bold tabular-nums text-emerald-400">Save {formatINR(annualSavings)}/yr</p>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                </div>
            </CardHeader>

            <CardContent>
                <div className="h-[280px] w-full">
                    {!mounted ? (
                        <div className="h-full w-full bg-muted/20 animate-pulse rounded-lg flex items-center justify-center">
                            <p className="text-xs text-muted-foreground">Loading chart...</p>
                        </div>
                    ) : (
                        <ResponsiveContainer width="100%" height="100%">
                            <ComposedChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                                <defs>
                                    {/* Current subscription run-rate estimate — blue */}
                                    <linearGradient id="gradRunRate" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="hsl(var(--chart-4))" stopOpacity={0.35} />
                                        <stop offset="95%" stopColor="hsl(var(--chart-4))" stopOpacity={0} />
                                    </linearGradient>
                                    {/* Projected — amber */}
                                    <linearGradient id="gradProjected" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="hsl(var(--chart-2))" stopOpacity={0.25} />
                                        <stop offset="95%" stopColor="hsl(var(--chart-2))" stopOpacity={0} />
                                    </linearGradient>
                                </defs>

                                <CartesianGrid strokeDasharray="3 3" stroke="hsl(215 28% 16%)" vertical={false} />

                                <XAxis
                                    dataKey="month"
                                    tick={{ fill: 'hsl(215 20% 55%)', fontSize: 11 }}
                                    axisLine={false}
                                    tickLine={false}
                                />
                                <YAxis
                                    tick={{ fill: 'hsl(215 20% 55%)', fontSize: 11, className: 'tabular-nums' }}
                                    axisLine={false}
                                    tickLine={false}
                                    tickFormatter={(v: number) => formatINR(v)}
                                    width={55}
                                />

                                <Tooltip content={<BurnTooltip data={data} subscriptions={subscriptions} monthlyRunRate={monthlyRunRate} />} />

                                <Legend
                                    iconType="circle"
                                    iconSize={8}
                                    wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                                    formatter={(value: string) => {
                                        if (value === 'runRateEstimate') return 'Run-rate estimate';
                                        if (value === 'projected') return 'Estimated spend';
                                        return 'Optimized Path';
                                    }}
                                />

                                {/* Today reference line */}
                                <ReferenceLine
                                    x={currentMonth}
                                    stroke="hsl(215 20% 40%)"
                                    strokeDasharray="4 4"
                                    label={{
                                        value: 'Today',
                                        position: 'insideTopRight',
                                        fill: 'hsl(215 20% 55%)',
                                        fontSize: 10,
                                    }}
                                />

                                {/* Current subscription run-rate, backfilled as an estimate — solid blue area */}
                                <Area
                                    type="monotone"
                                    dataKey="runRateEstimate"
                                    name="runRateEstimate"
                                    stroke="hsl(var(--chart-4))"
                                    strokeWidth={2}
                                    fill="url(#gradRunRate)"
                                    connectNulls
                                    dot={false}
                                    activeDot={{ r: 4, strokeWidth: 0 }}
                                />

                                {/* Arithmetic spend estimate — dashed cyan area */}
                                <Area
                                    type="monotone"
                                    dataKey="projected"
                                    name="projected"
                                    stroke="hsl(var(--chart-2))"
                                    strokeWidth={2}
                                    strokeDasharray="5 3"
                                    fill="url(#gradProjected)"
                                    connectNulls
                                    dot={false}
                                    activeDot={{ r: 4, strokeWidth: 0 }}
                                />

                                {/* Optimized path — green dashed line (Framer Motion fade) */}
                                {showOptimized && (
                                    <Line
                                        type="monotone"
                                        dataKey="optimized"
                                        name="optimized"
                                        stroke="hsl(var(--chart-1))"
                                        strokeWidth={2}
                                        strokeDasharray="6 3"
                                        dot={false}
                                        activeDot={{ r: 4, strokeWidth: 0, fill: 'hsl(var(--chart-1))' }}
                                        connectNulls
                                        isAnimationActive={true}
                                        animationDuration={600}
                                        animationEasing="ease-out"
                                    />
                                )}
                            </ComposedChart>
                        </ResponsiveContainer>
                    )}
                </div>

                {/* Framer-animated hint below chart when toggle is on */}
                <AnimatePresence>
                    {showOptimized && (
                        <motion.p
                            key="hint"
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.35 }}
                            className="text-[11px] text-emerald-400/60 mt-2 text-center overflow-hidden"
                        >
                            💡 Optimized path assumes all monthly subscriptions switch to annual billing (20% discount)
                        </motion.p>
                    )}
                </AnimatePresence>
            </CardContent>
        </Card>
    );
}
