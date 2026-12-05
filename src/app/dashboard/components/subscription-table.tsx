'use client';

import { useState, useEffect } from 'react';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import Link from 'next/link';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { BrainCircuit, CheckCircle2, Edit3, Plus, Search, Trash2, User, Mail, X } from 'lucide-react';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import type { Subscription } from '@/types';
import { CATEGORIES } from '@/types';
import { differenceInCalendarDays, format } from 'date-fns';
import { RetryError } from '@/components/retry-error';
import { formatINR } from '@/lib/finance-utils';

interface SubscriptionTableProps {
    subscriptions: Subscription[] | null;
    isLoading: boolean;
    searchTerm: string;
    onSearchChange: (v: string) => void;
    filterCategory: string;
    onCategoryChange: (v: string) => void;
    onEdit: (sub: Subscription) => void;
    onDelete: (id: string) => void;
    onVerify: (id: string) => void;
    isCompact?: boolean;
    error?: Error | null;
    onRetry?: () => void;
    onAdd?: () => void;
}

export function SubscriptionTable({
    subscriptions,
    isLoading,
    searchTerm,
    onSearchChange,
    filterCategory,
    onCategoryChange,
    onEdit,
    onDelete,
    onVerify,
    isCompact = false,
    error,
    onRetry,
    onAdd,
}: SubscriptionTableProps) {
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [removingId, setRemovingId] = useState<string | null>(null);
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);

    // Animate row out, then call onDelete after the transition
    const handleRemove = (id: string) => {
        setRemovingId(id);
        setTimeout(() => {
            onDelete(id);
            setRemovingId(null);
        }, 300);
    };

    const isUnverifiedAI = (sub: Subscription) =>
        sub.source === 'ai-detected' && !sub.verified;

    if (error && !isLoading && onRetry) {
        return (
            <Card className="glass dashboard-card border-border/80">
                <CardContent className="p-4">
                    <RetryError title="Subscriptions didn’t load" onRetry={onRetry} />
                </CardContent>
            </Card>
        );
    }

    if (isLoading || !mounted) {
        return (
            <Card className="glass dashboard-card border-border/80">
                <CardContent className="p-6">
                    <div className="space-y-3">
                        {[1, 2, 3].map((i) => (
                            <div
                                key={i}
                                className="h-12 rounded-lg bg-muted/30 animate-pulse"
                            />
                        ))}
                    </div>
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className="glass dashboard-card border-border/80">
            <CardHeader className="pb-3">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <CardTitle className="text-lg font-semibold">
                            Recurring Ledger
                        </CardTitle>
                        <CardDescription>
                            {subscriptions?.length ?? 0} active subscription
                            {(subscriptions?.length ?? 0) !== 1 ? 's' : ''}
                        </CardDescription>
                    </div>
                    <div className="flex gap-2">
                        {isCompact ? (
                            <Button variant="ghost" size="sm" asChild>
                                <Link href="/dashboard/subscriptions" className="text-xs">
                                    View All
                                </Link>
                            </Button>
                        ) : (
                            <>
                                <div className="relative flex-1 sm:w-48">
                                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                    <Input
                                        placeholder="Search..."
                                        className="pl-8 bg-muted/30"
                                        value={searchTerm}
                                        onChange={(e) => onSearchChange(e.target.value)}
                                    />
                                </div>
                                <Select value={filterCategory} onValueChange={onCategoryChange}>
                                    <SelectTrigger className="w-[140px] bg-muted/30">
                                        <SelectValue placeholder="Category" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="All">All Categories</SelectItem>
                                        {CATEGORIES.map((cat) => (
                                            <SelectItem key={cat} value={cat}>
                                                {cat}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </>
                        )}
                    </div>
                </div>
            </CardHeader>
            <CardContent>
                {!subscriptions || subscriptions.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center">
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted/30 mb-4">
                            <User className="h-5 w-5 text-muted-foreground" />
                        </div>
                        <p className="text-sm text-muted-foreground">
                            {searchTerm || filterCategory !== 'All'
                                ? 'No subscriptions match these filters.'
                                : 'Your subscription list is empty.'}
                        </p>
                        {searchTerm || filterCategory !== 'All' ? (
                            <Button
                                variant="outline"
                                size="sm"
                                className="mt-4"
                                onClick={() => { onSearchChange(''); onCategoryChange('All'); }}
                            >
                                Clear filters
                            </Button>
                        ) : onAdd ? (
                            <Button className="mt-4 min-h-12" onClick={onAdd}>
                                <Plus className="mr-2 h-4 w-4" /> Add a subscription
                            </Button>
                        ) : (
                            <Button asChild className="mt-4 min-h-12">
                                <Link href="/dashboard/subscriptions">Add a subscription</Link>
                            </Button>
                        )}
                    </div>
                ) : (
                    <div className="space-y-2">
                        {subscriptions.map((sub) => (
                            <div
                                key={sub.id}
                                className="flex items-center gap-4 rounded-lg border border-border/30 bg-muted/10 p-3 transition-all duration-300 hover:bg-muted/20"
                                style={{
                                    opacity: removingId === sub.id ? 0 : 1,
                                    transform: removingId === sub.id ? 'translateX(20px)' : 'translateX(0)',
                                    pointerEvents: removingId === sub.id ? 'none' : undefined,
                                }}
                            >
                                {/* Name & Category */}
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <p className="font-medium text-sm truncate">{sub.name}</p>
                                        {/* Verification / source badge */}
                                        {isUnverifiedAI(sub) ? (
                                            <Badge
                                                className="text-[10px] px-1.5 py-0 bg-amber-500/15 text-amber-400 border border-amber-500/30 hover:bg-amber-500/20"
                                            >
                                                <BrainCircuit className="h-3 w-3 mr-1" />
                                                Flagged for Review
                                            </Badge>
                                        ) : sub.source === 'ai-detected' && sub.verified ? (
                                            <Badge
                                                className="text-[10px] px-1.5 py-0 bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                            >
                                                <CheckCircle2 className="h-3 w-3 mr-1" />
                                                Confirmed
                                            </Badge>
                                        ) : (
                                            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                                                <User className="h-3 w-3 mr-1" />
                                                Added Manually
                                            </Badge>
                                        )}
                                    </div>
                                    <p className="text-xs text-muted-foreground mt-0.5">
                                        {sub.category} · Renews{' '}
                                        {sub.renewalDate instanceof Date
                                            ? format(sub.renewalDate, 'MMM d, yyyy')
                                            : 'N/A'}
                                    </p>
                                    {sub.renewalDate instanceof Date && (() => {
                                        const daysUntilRenewal = differenceInCalendarDays(sub.renewalDate, new Date());
                                        if (daysUntilRenewal < 0 || daysUntilRenewal > 3) return null;
                                        const dueLabel = daysUntilRenewal === 0 ? 'Due today' : `Due in ${daysUntilRenewal}d`;
                                        return (
                                            <Badge variant="outline" className="mt-1 border-amber-500/40 bg-amber-500/10 text-amber-300">
                                                {dueLabel}
                                            </Badge>
                                        );
                                    })()}
                                </div>

                                {/* Amount */}
                                <div className="text-right shrink-0">
                                    <p className="font-semibold text-sm tabular-nums">
                                        {formatINR(sub.amountInBaseCurrency ?? sub.amount)}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        /{sub.billingCycle === 'monthly' ? 'mo' : 'yr'}
                                    </p>
                                </div>

                                {/* Actions */}
                                <TooltipProvider delayDuration={300}>
                                    <div className="flex items-center gap-1 shrink-0">
                                        {/* Verify button — only for unverified AI subs */}
                                        {isUnverifiedAI(sub) && (
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-8 w-8 text-muted-foreground hover:text-emerald-400"
                                                        onClick={() => onVerify(sub.id)}
                                                        aria-label="Confirm subscription"
                                                    >
                                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                                    </Button>
                                                </TooltipTrigger>
                                                <TooltipContent side="top">Confirm subscription</TooltipContent>
                                            </Tooltip>
                                        )}
                                        {/* Not a subscription — quick dismiss (no dialog) */}
                                        {isUnverifiedAI(sub) && (
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-8 w-8 text-muted-foreground hover:text-rose-400"
                                                        onClick={() => handleRemove(sub.id)}
                                                        aria-label="Not a subscription — dismiss"
                                                    >
                                                        <X className="h-3.5 w-3.5" />
                                                    </Button>
                                                </TooltipTrigger>
                                                <TooltipContent side="top">Not a subscription — dismiss</TooltipContent>
                                            </Tooltip>
                                        )}
                                        {/* View original email in Gmail */}
                                        {sub.source === 'ai-detected' && sub.sourceEmailId && (
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <a
                                                        href={`https://mail.google.com/mail/u/0/#inbox/${sub.sourceEmailId}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                    >
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-8 w-8 text-muted-foreground hover:text-blue-400"
                                                            asChild={false}
                                                        >
                                                            <Mail className="h-3.5 w-3.5" />
                                                        </Button>
                                                    </a>
                                                </TooltipTrigger>
                                                <TooltipContent side="top">View original email in Gmail</TooltipContent>
                                            </Tooltip>
                                        )}
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                            onClick={() => onEdit(sub)}
                                            aria-label={`Edit ${sub.name}`}
                                        >
                                            <Edit3 className="h-3.5 w-3.5" />
                                        </Button>
                                        <AlertDialog>
                                            <AlertDialogTrigger asChild>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                                                    onClick={() => setDeletingId(sub.id)}
                                                    aria-label={`Delete ${sub.name}`}
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </Button>
                                            </AlertDialogTrigger>
                                            <AlertDialogContent>
                                                <AlertDialogHeader>
                                                    <AlertDialogTitle>Delete Subscription</AlertDialogTitle>
                                                    <AlertDialogDescription>
                                                        Are you sure you want to delete &quot;{sub.name}&quot;?
                                                        This action cannot be undone.
                                                    </AlertDialogDescription>
                                                </AlertDialogHeader>
                                                <AlertDialogFooter>
                                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                    <AlertDialogAction
                                                        onClick={() => handleRemove(sub.id)}
                                                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                                    >
                                                        Delete
                                                    </AlertDialogAction>
                                                </AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                    </div>
                                </TooltipProvider>
                            </div>
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
