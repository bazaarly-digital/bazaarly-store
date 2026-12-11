'use client'
import { createContext, useContext } from 'react'
import { getShopText, type ShopText } from '@/lib/shop-text'

// The root layout loads the shop's wording on the server and passes it here,
// so pages in the browser show the right words straight away.
const ShopTextContext = createContext<ShopText>(getShopText(null))

export function ShopTextProvider({ value, children }: { value: ShopText; children: React.ReactNode }) {
  return <ShopTextContext.Provider value={value}>{children}</ShopTextContext.Provider>
}

export function useShopText(): ShopText {
  return useContext(ShopTextContext)
}
