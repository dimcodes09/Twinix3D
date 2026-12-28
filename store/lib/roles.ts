export type Role = 'owner' | 'maker' | 'packer'
export type Area = '' | 'orders' | 'prints' | 'requests' | 'photos' | 'products' | 'stock' | 'accounts' | 'offers' | 'customers' | 'reviews' | 'settings'
export const roles: Record<Role, { name: string; can: string; areas: Area[] | 'all' }> = {
  owner: { name: 'Owner', can: 'Everything', areas: 'all' },
  maker: { name: 'Maker', can: 'Print queue and stock', areas: ['prints', 'stock'] },
  packer: { name: 'Packer', can: 'Orders and labels', areas: ['orders'] },
}
export const may = (r: Role, a: Area) => { const x = roles[r].areas; return x === 'all' || x.includes(a) }
export const homeOf = (r: Role) => { const x = roles[r].areas; return x === 'all' ? '/admin' : '/admin/' + x[0] }
