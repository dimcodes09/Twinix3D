import { colour as find } from '@/lib/colours'
import { base } from '@/lib/base'
import type { Product } from '@/lib/products'
/* A product picture in any filament: a white render tinted in the browser, with the plastic's shine laid on top. */
export function Shot({ p, colour, hex, className = '', eager }: { p: Product; colour?: string; hex?: string; className?: string; eager?: boolean }) {
  const c = hex ?? find(colour ?? p.colour).hex, at = `${base()}/shots/${p.slug}`, src = at + '.webp'
  return (
    <span className={'shot ' + className} role="img" aria-label={`${p.name}, ${p.what}, in ${hex ? 'your colour' : find(colour ?? p.colour).name}`}>
      <img crossOrigin="anonymous" src={src} alt="" width={640} height={640} loading={eager ? 'eager' : 'lazy'} decoding="async" />
      <i style={{ backgroundColor: c, WebkitMaskImage: `url(${src})`, maskImage: `url(${src})` }} />
      <img className="shine" src={at + '-shine.webp'} alt="" width={640} height={640} loading={eager ? 'eager' : 'lazy'} decoding="async" />
      {p.plant && <img className="leaves" src={at + '-leaves.webp'} alt="" width={640} height={640} loading={eager ? 'eager' : 'lazy'} />}
    </span>
  )
}
