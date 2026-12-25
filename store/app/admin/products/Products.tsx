import { Admin, Item, Status } from '@/components/Admin'
import { L } from '@/components/L'
import { products } from '@/lib/products'
import { inr } from '@/lib/settings'
export function Products() {
  return (
    <Admin at="products" title="Products" action={<L className="btn press" href="/admin/products/new">Add a product</L>}>
      <table className="cards num"><thead><tr><th>Product</th><th>Category</th><th>Stock</th><th className="r">Making cost</th><th className="r">Price</th><th className="r">Left after GST</th></tr></thead><tbody>{products.map(p => { const cost = Math.round(p.grams * 1.1 + p.hours * 6); return <tr key={p.slug}><td><Item slug={p.slug} colour={p.colour} sub={p.what} /></td><td>{p.cat}</td><td>{p.stock ? <>{p.stock} ready {p.stock < 5 && <Status s="Low" />}</> : 'Printed to order'}</td><td className="r">{inr(cost)}</td><td className="r"><b>{inr(p.price)}</b>{p.was && <small>was {inr(p.was)}</small>}</td><td className="r">{inr(p.price / 1.18 - cost)}</td></tr> })}</tbody></table>
    </Admin>
  )
}
