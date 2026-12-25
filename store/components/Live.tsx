'use client'
import { settings, type Rules } from '@/lib/settings'
/* Puts the shop rules from the database in place before anything below it is drawn. */
export function Live({ rules, children }: { rules: Rules; children: React.ReactNode }) { Object.assign(settings, rules); return children }
