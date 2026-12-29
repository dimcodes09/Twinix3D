import 'server-only'
import type { Metadata } from 'next'
import { catPath, type Product } from '@/lib/products'
import { materials } from '@/lib/materials'
import { colour } from '@/lib/colours'
import { isPreview, onlyIn, type Rules } from '@/lib/settings'
import type { Rating } from './reviews'
import { shopRules } from './rules'

/* What Google, chats and other sites read about a page. Nothing here says more than the page itself shows. */
export const site = (process.env.SITE_URL || 'http://localhost:5190').replace(/\/$/, '')
/* for pages about one person or one order: Google may not list them */
export const hidden: Metadata = { robots: { index: false, follow: false } }
export const picture = (p: Pick<Product, 'share' | 'photos'>, square = false) => p.share ? p.share + (square ? '-sq.jpg' : '.jpg') : p.photos[0] ? p.photos[0] + '.webp' : '/share.jpg'
export async function meta(path: string, title: string, description: string, o: { image?: string; whole?: boolean } = {}): Promise<Metadata> {
  const { name } = await shopRules(), full = o.whole ? title : `${title} | ${name}`
  return {
    title: { absolute: full }, description, alternates: { canonical: path },
    openGraph: { type: 'website', siteName: name, locale: 'en_IN', url: path, title, description, images: [{ url: o.image ?? '/share.jpg', width: 1200, height: 630, alt: title }] },
    twitter: { card: 'summary_large_image' },
  }
}
export const inState = (r: Pick<Rules, 'state' | 'gstin'>) => onlyIn(r) ? ` Delivered in ${onlyIn(r)}.` : ''

type Fact = Record<string, unknown>
const full = (p: string) => p.startsWith('http') ? p : site + p, shop = () => ({ '@id': site + '/#shop' })
/* the shop itself. Only the contact details the Help page shows as well, and no street address */
export const shopFacts = (r: Rules): Fact[] => [
  { '@type': 'OnlineStore', '@id': site + '/#shop', name: r.name, url: site + '/', logo: full('/icons/512.png'), image: full('/share.jpg'), description: 'Lamps, planters, desk pieces and customers’ own designs, 3D printed in the colour they pick.', currenciesAccepted: 'INR',
    ...(onlyIn(r) && { areaServed: { '@type': 'State', name: onlyIn(r) } }), ...(r.email && { email: r.email }), ...((r.email || r.whatsapp) && { contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', ...(r.email && { email: r.email }), ...(r.whatsapp && { telephone: '+' + r.whatsapp }) } }), hasMerchantReturnPolicy: returns },
  { '@type': 'WebSite', '@id': site + '/#site', name: r.name, url: site + '/', inLanguage: 'en-IN', publisher: shop() },
]
/* as on the Help page: 7 days, unused, the customer sends it back */
const returns = { '@type': 'MerchantReturnPolicy', applicableCountry: 'IN', returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow', merchantReturnDays: 7, returnMethod: 'https://schema.org/ReturnByMail', returnFees: 'https://schema.org/ReturnFeesCustomerResponsibility' }
export const crumbs = (l: [name: string, path: string][]): Fact => ({ '@type': 'BreadcrumbList', itemListElement: l.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: full(path) })) })
export function productFacts(p: Product, said: Rating, r: Rules): Fact[] {
  const at = `/product/${p.slug}`, ready = p.ready.some(x => x.qty > 0), days = ready ? [0, 1] : [1, p.days], rate = p.price >= r.freeShippingFrom ? 0 : r.shipping
  return [
    { '@type': 'Product', '@id': site + at + '#piece', name: `${p.name}, ${p.what.toLowerCase()}`, description: p.about || p.what, sku: p.slug, category: p.cat, brand: { '@type': 'Brand', name: r.name }, url: site + at, color: colour(p.colour).name, material: p.mats.map(m => materials.find(x => x.id === m.id)!.name).join('/'),
      image: [...p.photos.map(x => full(x + '.webp')), ...(p.share ? [full(picture(p, true)), full(picture(p))] : [])],
      offers: { '@type': 'Offer', url: site + at, price: p.price, priceCurrency: 'INR', itemCondition: 'https://schema.org/NewCondition', availability: 'https://schema.org/' + (ready ? 'InStock' : p.toOrder ? 'MadeToOrder' : 'SoldOut'), seller: shop(), hasMerchantReturnPolicy: returns,
        ...(p.was && { priceSpecification: { '@type': 'UnitPriceSpecification', priceType: 'https://schema.org/StrikethroughPrice', price: p.was, priceCurrency: 'INR' } }),
        shippingDetails: { '@type': 'OfferShippingDetails', shippingRate: { '@type': 'MonetaryAmount', value: rate, currency: 'INR' }, shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'IN', ...(onlyIn(r) && { addressRegion: onlyIn(r) }) }, deliveryTime: { '@type': 'ShippingDeliveryTime', handlingTime: { '@type': 'QuantitativeValue', minValue: days[0], maxValue: days[1], unitCode: 'DAY' } } } },
      // stars only when real buyers gave them
      ...(said.many > 0 && { aggregateRating: { '@type': 'AggregateRating', ratingValue: Number(said.average.toFixed(1)), reviewCount: said.many }, review: said.list.slice(0, 5).map(x => ({ '@type': 'Review', author: { '@type': 'Person', name: x.name }, datePublished: x.at.slice(0, 10), reviewRating: { '@type': 'Rating', ratingValue: x.stars }, ...(x.say && { reviewBody: x.say }) })) }) },
    crumbs([['Shop', '/shop'], [p.cat, catPath(p.cat)], [p.name, at]]),
  ]
}
/* the same facts as a block for machines. "<" is written differently, so text from the shop can never close the block */
export const factsHtml = (l: Fact[]) => ({ __html: JSON.stringify({ '@context': 'https://schema.org', '@graph': l }).replace(/</g, '\\u003c') })

/* the addresses Google should know, or none before launch */
export const listed = (l: Product[], cats: string[]) => isPreview ? [] : ['/', '/shop', ...cats.map(catPath), '/custom', '/bulk', '/help'].map(url => ({ url: site + url, images: undefined as string[] | undefined })).concat(l.map(p => ({ url: `${site}/product/${p.slug}`, images: p.share || p.photos[0] ? [full(picture(p, true))] : undefined })))
