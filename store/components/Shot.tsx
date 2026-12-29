import { colour as find } from '@/lib/colours'
import { base } from '@/lib/base'
import type { Product } from '@/lib/products'
/* A product picture in any filament: a white render tinted in the browser, with the plastic's shine laid on top.
   Products without a 3D file show their first photo, which keeps the colour it was taken in. With no picture at all, like a piece made from a customer's file, it is a spool of the filament. */
/* onGone: runs when a picture with the class "off" has faded out */
export function Shot({ p, colour, hex, className = '', eager, onGone }: { onGone?: () => void; p: Pick<Product, 'name' | 'what' | 'colour' | 'shot' | 'photos' | 'plant'>; colour?: string; hex?: string; className?: string; eager?: boolean }) {
  const c = hex ?? find(colour ?? p.colour).hex, load = { loading: eager ? 'eager' : 'lazy', decoding: 'async', width: 640, height: 640 } as const, at = base() + p.shot, src = at + '.webp'
  if (!p.shot && !p.photos[0]) return <span className={'shot reel ' + className} role="img" aria-label={`${p.name}, ${p.what}, in ${find(colour ?? p.colour).name}`} style={{ '--c': c } as React.CSSProperties}><i /></span>
  if (!p.shot) return <span className={'shot flat ' + className} role="img" aria-label={`${p.name}, ${p.what}`}><img src={base() + p.photos[0] + '.webp'} alt="" {...load} /></span>
  return (
    <span className={'shot ' + className} onTransitionEnd={onGone && (e => { if (e.target === e.currentTarget && e.propertyName === 'opacity') onGone() })} role="img" aria-label={`${p.name}, ${p.what}, in ${hex ? 'your colour' : find(colour ?? p.colour).name}`}>
      <img crossOrigin="anonymous" src={src} alt="" {...load} />
      <i style={{ backgroundColor: c, WebkitMaskImage: `url(${src})`, maskImage: `url(${src})` }} />
      <img className="shine" src={at + '-shine.webp'} alt="" {...load} />
      {p.plant && <img className="leaves" src={at + '-leaves.webp'} alt="" {...load} />}
    </span>
  )
}
