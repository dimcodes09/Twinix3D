export type Role = 'owner' | 'lister' | 'maker' | 'packer'
export type Area = '' | 'orders' | 'prints' | 'requests' | 'photos' | 'products' | 'stock' | 'accounts' | 'offers' | 'customers' | 'reviews' | 'settings'
export const roles: Record<Role, { name: string; can: string; areas: Area[] | 'all' }> = {
  owner: { name: 'Owner', can: 'Everything', areas: 'all' },
  lister: { name: 'Product helper', can: 'Adds products, you approve them', areas: ['products'] },
  maker: { name: 'Maker', can: 'Print queue and stock', areas: ['prints', 'stock'] },
  packer: { name: 'Packer', can: 'Orders and labels', areas: ['orders'] },
}
export const may = (r: Role, a: Area) => { const x = roles[r].areas; return x === 'all' || x.includes(a) }
export const homeOf = (r: Role) => { const x = roles[r].areas; return x === 'all' ? '/admin' : '/admin/' + x[0] }
