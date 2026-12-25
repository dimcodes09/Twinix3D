import { sculpture, forms } from './kit.js'
const small = innerWidth < 800
export const items = {
  gaja: { name: 'Gaja', what: 'Elephant ring holder', price: 899, model: 'elephant', cat: 'Desk' },
  ashta: { name: 'Ashta', what: 'Octopus desk buddy', price: 649, model: 'octopus', cat: 'Toys' },
  billi: { name: 'Billi', what: 'Cat bookend', price: 549, model: 'cat', cat: 'Desk' },
  chand: { name: 'Chand', what: 'Moon lamp', price: 1299, form: 'moon', cat: 'Lamps', light: 1 },
  jaali: { name: 'Jaali', what: 'Lattice tealight orb', price: 1099, model: 'gyroid', cat: 'Lamps' },
  lehar: { name: 'Lehar', what: 'Twisted vase', price: 799, form: 'twist', cat: 'Plants' },
  gamla: { name: 'Gamla', what: 'Ripple planter', price: 499, form: 'wave', cat: 'Plants' },
  diya: { name: 'Diya', what: 'Pleated table lamp', price: 1499, form: 'pleat', cat: 'Lamps', light: 1 }
}
const memo = {}
export const geo = (it, lite = small) => memo[(it.model || it.form) + lite] ??= it.form ? Promise.resolve().then(() => forms[it.form]()) : sculpture(it.model + (lite ? '-lite' : '')).then(g => g.solid)
