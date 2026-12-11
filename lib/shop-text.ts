// Shop wording by shop type.
//
// The shop's business type is set by Bazaarly in the hosting settings
// (environment variable NEXT_PUBLIC_SHOP_TYPE, in BOTH the storefront and
// admin projects). The shop owner cannot change it. The type fills in all
// the wording below. Any line can still be changed per shop in admin →
// Config → Shop Type & Wording ("text_..." settings); lists are written
// one item per line or separated by commas.
//
// This file has no server-only imports, so pages in the browser can use it too.
// The admin panel keeps a copy of the presets in skss-admin/lib/shop-text.ts:
// change both together.

export type ShopType = 'textile' | 'jewellery'

export const SHOP_TYPES: { value: ShopType; label: string }[] = [
  { value: 'textile',   label: 'Textile (sarees, silks, clothing)' },
  { value: 'jewellery', label: 'Jewellery (gold, silver, diamond)' },
]

export interface ShopText {
  shopType: ShopType
  /** What the shop sells, as a whole: "sarees", "jewellery" */
  collection: string
  /** Same, capitalised for headings: "Sarees", "Jewellery" */
  Collection: string
  /** One item: "saree", "piece" */
  itemSingular: string
  /** Several items you can count: "sarees", "pieces" */
  itemPlural: string
  /** Default tagline, used when the shop has not set brand_tagline */
  tagline: string
  /** Short description of the shop (footer, Google, app install) */
  storeBlurb: string
  /** One line for Google: what is sold */
  seoSummary: string
  seoKeywords: string[]
  /** Added after a category name in page titles: "Kanjivaram" + " Sarees" */
  categorySuffix: string
  /** schema.org shop type for Google */
  schemaType: string
  marquee: string[]
  authenticLine: string
  authenticShort: string
  promiseHeading: string
  promiseText: string
  storyHeading: string
  /** {name} is replaced with the shop name */
  storyText1: string
  storyText2: string
  popularSearches: string[]
  searchHint: string
  cartEmptyLine: string
  communityLine: string
  loveLine: string
  lookbookIntro: string
  notFoundWord: string
  /** Hero banner heading when a slide has none: plain part, then the gold italic part */
  heroHeading: string
  heroHeadingItalic: string
  newsletterHeading: string
  faqs: { q: string; a: string }[]
}

type Preset = Omit<ShopText, 'shopType' | 'Collection'>

const GENERAL_FAQS = [
  { q: 'What is your return policy?', a: 'We offer a 7-day return window for unused items in original packaging. Please contact us to initiate a return.' },
  { q: 'How long does delivery take?', a: 'Standard delivery takes 5-7 business days. Express delivery options are available at checkout.' },
  { q: 'Do you offer Cash on Delivery?', a: 'Yes, we offer Cash on Delivery across most Indian pincodes.' },
]

export const SHOP_PRESETS: Record<ShopType, Preset> = {
  textile: {
    collection: 'sarees',
    itemSingular: 'saree',
    itemPlural: 'sarees',
    tagline: 'Pure Silk. Timeless Tradition. Royal Elegance.',
    storeBlurb: 'A legacy of finest silk and traditional sarees, crafted with generations of expertise.',
    seoSummary: 'Pure silk and traditional sarees — Kanjivaram, Banarasi, Chanderi and more.',
    seoKeywords: [
      'sarees online', 'silk sarees', 'buy sarees India',
      'kanjivaram saree', 'banarasi silk saree', 'bridal saree',
      'handloom sarees', 'traditional sarees', 'pure silk saree',
      'wedding saree', 'festive sarees', 'designer sarees',
    ],
    categorySuffix: ' Sarees',
    schemaType: 'ClothingStore',
    marquee: ['Pure Silk Sarees', 'Handloom Weaves', 'Kanjivaram', 'Banarasi'],
    authenticLine: 'Pure silk, certified authentic',
    authenticShort: 'Pure silk, certified',
    promiseHeading: 'Every saree tells a story.',
    promiseText: 'Handpicked from the finest looms across India — Kanjivaram, Banarasi, Chanderi and more.',
    storyHeading: 'A Legacy of Silk & Tradition',
    storyText1: "{name} is a celebration of India's finest weaving traditions. We bring you an exquisite collection of pure silk and traditional sarees, each handpicked to ensure unmatched quality and authenticity.",
    storyText2: 'From the golden looms of Kanjivaram to the royal grandeur of Banarasi — every saree in our collection carries the spirit of timeless elegance.',
    popularSearches: ['Kanjivaram Silk', 'Banarasi Saree', 'Wedding Silk', 'Cotton Saree', 'Georgette'],
    searchHint: 'Search sarees by name, fabric, occasion...',
    cartEmptyLine: 'Discover our handpicked collection of pure silk sarees.',
    communityLine: 'Join thousands of saree lovers',
    loveLine: 'We hope you love your saree!',
    lookbookIntro: 'Sarees styled for real occasions — weddings, festivals, celebrations, and everyday moments of grace.',
    notFoundWord: 'weave',
    heroHeading: 'Draped in',
    heroHeadingItalic: 'Royal Elegance',
    newsletterHeading: 'Stay Draped in Elegance',
    faqs: [
      { q: 'Are your sarees 100% authentic?', a: 'Yes, all our sarees are sourced directly from weavers and certified silk boards across India.' },
      ...GENERAL_FAQS,
      { q: 'How do I care for my silk saree?', a: 'Dry clean only is recommended for pure silk sarees. Store in a cool, dry place wrapped in muslin cloth.' },
    ],
  },
  jewellery: {
    collection: 'jewellery',
    itemSingular: 'piece',
    itemPlural: 'pieces',
    tagline: 'Timeless Designs. Certified Purity.',
    storeBlurb: 'Fine gold, silver and diamond jewellery, crafted with care and certified for purity.',
    seoSummary: 'Gold, silver and diamond jewellery — necklaces, earrings, bangles, rings and bridal sets.',
    seoKeywords: [
      'jewellery online', 'gold jewellery', 'buy gold jewellery online',
      'BIS hallmark jewellery', 'gold necklace', 'gold earrings',
      'gold bangles', 'diamond jewellery', 'bridal jewellery',
      'silver jewellery', 'temple jewellery', 'jewellery shop',
    ],
    categorySuffix: '',
    schemaType: 'JewelryStore',
    marquee: ['BIS Hallmarked Gold', 'Diamond Jewellery', 'Bridal Collections', 'Temple Jewellery'],
    authenticLine: 'BIS hallmarked gold',
    authenticShort: 'BIS hallmarked',
    promiseHeading: 'Every piece tells a story.',
    promiseText: 'Crafted by skilled artisans and certified for purity — necklaces, bangles, earrings and more.',
    storyHeading: 'A Legacy of Trust & Craft',
    storyText1: '{name} brings you fine gold, silver and diamond jewellery, each piece chosen for its craftsmanship and checked for purity.',
    storyText2: 'From everyday wear to bridal sets — every piece in our collection is made to be treasured for generations.',
    popularSearches: ['Gold Necklace', 'Earrings', 'Bangles', 'Bridal Set', 'Diamond Ring'],
    searchHint: 'Search jewellery by name, metal, occasion...',
    cartEmptyLine: 'Discover our handpicked collection of fine jewellery.',
    communityLine: 'Join thousands of jewellery lovers',
    loveLine: 'We hope you love your jewellery!',
    lookbookIntro: 'Jewellery styled for real occasions — weddings, festivals, celebrations, and everyday moments.',
    notFoundWord: 'sparkle',
    heroHeading: 'Adorned in',
    heroHeadingItalic: 'Timeless Gold',
    newsletterHeading: 'Be the First to Shine',
    faqs: [
      { q: 'Is your gold jewellery hallmarked?', a: 'Yes, all our gold jewellery is BIS hallmarked with a HUID number.' },
      ...GENERAL_FAQS,
      { q: 'How do I care for my jewellery?', a: 'Store each piece separately in a soft pouch, keep it away from perfume and water, and wipe it with a soft dry cloth after wearing.' },
    ],
  },
}

/** Settings a shop can use to change any line. Kept in site_config. */
export const SHOP_TEXT_OVERRIDES: Record<string, keyof Preset> = {
  text_collection:       'collection',
  text_item_singular:    'itemSingular',
  text_item_plural:      'itemPlural',
  text_store_blurb:      'storeBlurb',
  text_seo_summary:      'seoSummary',
  text_seo_keywords:     'seoKeywords',
  text_category_suffix:  'categorySuffix',
  text_marquee:          'marquee',
  text_authentic_line:   'authenticLine',
  text_authentic_short:  'authenticShort',
  text_promise_heading:  'promiseHeading',
  text_promise_text:     'promiseText',
  text_story_heading:    'storyHeading',
  text_story_text1:      'storyText1',
  text_story_text2:      'storyText2',
  text_popular_searches: 'popularSearches',
  text_search_hint:      'searchHint',
  text_cart_empty_line:  'cartEmptyLine',
  text_community_line:   'communityLine',
  text_love_line:        'loveLine',
  text_lookbook_intro:   'lookbookIntro',
  text_hero_heading:     'heroHeading',
  text_hero_heading_italic: 'heroHeadingItalic',
  text_newsletter_heading: 'newsletterHeading',
}

/** All site_config keys that affect wording (to fetch them in one go). */
export const SHOP_TEXT_KEYS = ['faq_items', ...Object.keys(SHOP_TEXT_OVERRIDES)]

export function normaliseShopType(v: string | undefined | null): ShopType {
  const t = String(v || '').trim().toLowerCase()
  return t === 'jewellery' || t === 'jewelry' ? 'jewellery' : 'textile'
}

/** This shop's business type, from the hosting settings (set by Bazaarly only) */
export const SHOP_TYPE: ShopType = normaliseShopType(process.env.NEXT_PUBLIC_SHOP_TYPE)

function toList(v: string): string[] {
  return v.split(/\n|,/).map(s => s.trim()).filter(Boolean)
}

export function capitalise(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s
}

export function getShopText(cfg?: Record<string, string | undefined> | null): ShopText {
  const shopType = SHOP_TYPE
  const t: any = { ...SHOP_PRESETS[shopType] }
  for (const [key, field] of Object.entries(SHOP_TEXT_OVERRIDES)) {
    const v = cfg?.[key]
    // category suffix may be set to a single space to mean "nothing"
    if (v === undefined || v === null || (v.trim() === '' && field !== 'categorySuffix')) continue
    if (field === 'categorySuffix') { if (v !== '') t[field] = v.trim() ? ` ${v.trim()}` : ''; continue }
    t[field] = Array.isArray(t[field]) ? toList(v) : v.trim()
  }
  try {
    if (cfg?.faq_items) {
      const parsed = JSON.parse(cfg.faq_items)
      if (Array.isArray(parsed) && parsed.length > 0) t.faqs = parsed
    }
  } catch {}
  return { ...t, shopType, Collection: capitalise(t.collection) }
}

/** Fill in {name} in story lines */
export function withName(text: string, name: string): string {
  return text.replace(/\{name\}/g, name)
}
