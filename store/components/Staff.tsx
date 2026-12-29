'use client'
import { createContext, useContext } from 'react'
import type { Role } from '@/lib/roles'
/* todo: what waits for somebody, for the numbers in the menu. null = not this person's work */
export type Me = { role: Role; email: string; todo: Record<'confirm' | 'make' | 'send' | 'reviews' | 'requests' | 'returns' | 'prints' | 'low' | 'gaps' | 'products', number | null> }
const Ctx = createContext<Me | null>(null)
export const Staff = Ctx.Provider
export const useStaff = () => useContext(Ctx)!
