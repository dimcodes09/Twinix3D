'use client'
import { createContext, useContext } from 'react'
import type { Role } from '@/lib/roles'
const Ctx = createContext<{ role: Role; email: string } | null>(null)
export const Staff = Ctx.Provider
export const useStaff = () => useContext(Ctx)!
