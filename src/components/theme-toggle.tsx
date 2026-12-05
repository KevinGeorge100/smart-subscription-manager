'use client';

import * as React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { Button } from '@/components/ui/button';

export function ThemeToggle() {
    const { resolvedTheme, setTheme } = useTheme();
    const isDark = resolvedTheme === 'dark';
    const nextTheme = isDark ? 'light' : 'dark';
    const themeLabel = resolvedTheme
        ? `${isDark ? 'Dark' : 'Light'} theme active. Switch to ${nextTheme} theme.`
        : 'Toggle color theme';

    return (
        <Button
            variant="ghost"
            size="icon"
            className="h-12 w-12 rounded-xl transition-colors hover:bg-white/10"
            aria-label={themeLabel}
            aria-pressed={isDark}
            title={resolvedTheme ? `${isDark ? 'Dark' : 'Light'} theme active` : undefined}
            onClick={() => setTheme(nextTheme)}
        >
            {isDark ? <Moon className="h-[1.2rem] w-[1.2rem]" /> : <Sun className="h-[1.2rem] w-[1.2rem]" />}
            <span className="sr-only">{themeLabel}</span>
        </Button>
    );
}
