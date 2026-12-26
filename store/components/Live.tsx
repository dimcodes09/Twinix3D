'use client'
import { stockShelf, type Product } from '@/lib/products'
import { settings, type Rules } from '@/lib/settings'
/* Puts the shop rules and products from the database in place before anything below is drawn. */
export function Live({ rules, products, children }: { rules: Rules; products: Product[]; children: React.ReactNode }) { Object.assign(settings, rules); stockShelf(products); return children }
