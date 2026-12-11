// Product details shown to customers, by business type (see lib/shop-text.ts).
// No server-only imports: used by pages in the browser too.

import { SHOP_TYPE } from '@/lib/shop-text'
import type { Product } from '@/types'

const num = (v: any): number | null => {
  const n = Number(v)
  return v === null || v === undefined || v === '' || !Number.isFinite(n) ? null : n
}

/** Jewellery columns from a products row (empty for other shop types) */
export function mapJewelleryFields(r: any): Pick<Product, 'metal' | 'purity' | 'grossWeightG' | 'netWeightG' | 'stoneDetails' | 'makingCharges' | 'huid'> {
  return {
    metal: r?.metal || '', purity: r?.purity || '',
    grossWeightG: num(r?.gross_weight_g), netWeightG: num(r?.net_weight_g),
    stoneDetails: r?.stone_details || '', makingCharges: r?.making_charges || '', huid: r?.huid || '',
  }
}

/** "4.250 g" → "4.25 g" */
export function grams(v: number | null | undefined): string {
  return v ? `${Number(v.toFixed(3))} g` : ''
}

/** Metal with purity: "22K Gold" */
export function metalLine(p: Pick<Product, 'metal' | 'purity'>): string {
  return [p.purity, p.metal].filter(Boolean).join(' ')
}

/** Short line above the product name (cards, search, product page) */
export function productSubtitle(p: Product): string {
  if (SHOP_TYPE === 'jewellery') {
    return [metalLine(p), p.netWeightG ? grams(p.netWeightG) : ''].filter(Boolean).join(' · ')
  }
  return [p.fabric, p.originRegion].filter(Boolean).join(' · ')
}

/** Rows for the "Product Details" box on the product page. Empty rows are left out. */
export function productDetails(p: Product): [string, string][] {
  const rows: [string, string][] = SHOP_TYPE === 'jewellery'
    ? [
        ['Metal', p.metal],
        ['Purity', p.purity],
        ['Gross Weight', grams(p.grossWeightG)],
        ['Net Weight', grams(p.netWeightG)],
        ['Stones', p.stoneDetails],
        ['Making Charges', p.makingCharges],
        ['HUID (Hallmark)', p.huid],
        ['Occasion', (p.occasion || []).join(', ')],
      ]
    : [
        ['Fabric', p.fabric],
        ['Weave Type', p.weaveType],
        ['Origin', p.originRegion],
        ['Length', p.length ? `${p.length} meters` : ''],
        ['Weight', p.weightGrams ? `${p.weightGrams}g` : ''],
        ['Blouse Piece', p.blouseIncluded ? 'Included' : 'Not Included'],
        ['Occasion', (p.occasion || []).join(', ')],
      ]
  return [...rows, ...Object.entries(p.customFields || {})].filter(([, v]) => v) as [string, string][]
}

/** Sentences about the product for Google (page description) */
export function productSeoParts(p: Product): string[] {
  if (SHOP_TYPE === 'jewellery') {
    return [
      metalLine(p) ? `${metalLine(p)}.` : '',
      p.netWeightG ? `Net weight ${grams(p.netWeightG)}.` : '',
      p.stoneDetails ? `${p.stoneDetails}.` : '',
      p.huid ? 'BIS hallmarked (HUID).' : '',
    ]
  }
  return [
    p.fabric ? `Made from ${p.fabric}.` : '',
    p.weaveType ? `${p.weaveType} weave.` : '',
    p.originRegion ? `From ${p.originRegion}.` : '',
  ]
}

/** The product's main material (fabric or metal), for Google's "material" */
export function productMaterial(p: Product): string {
  return SHOP_TYPE === 'jewellery' ? metalLine(p) : p.fabric
}
