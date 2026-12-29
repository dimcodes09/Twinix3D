import { dayWrong, filled, okGstin, okName, okPin, pinIn, states } from '@/lib/contact'
import { isPreview, settings } from '@/lib/settings'
export type To = Partial<Record<'name' | 'line' | 'city' | 'state' | 'pin', string>>
/* where an order goes: the same questions and the same answers at checkout and when a quote is accepted. home: the only state we may deliver to, or '' */
export function Address({ me, home }: { me: To; home: string }) {
  const places = home ? [home] : states
  return (
    <fieldset className="form"><legend className="big">Deliver to</legend>
      <div className="row"><label>Full name<input name="name" autoComplete="name" maxLength={80} defaultValue={me.name} /></label><label>Pincode<input name="pin" inputMode="numeric" maxLength={6} autoComplete="postal-code" defaultValue={me.pin} /></label></div>
      <label>House number and street<input name="address" autoComplete="street-address" maxLength={200} defaultValue={me.line} /></label>
      <div className="row"><label>City<input name="city" autoComplete="address-level2" maxLength={60} defaultValue={me.city} /></label><label>State<select name="state" autoComplete="address-level1" defaultValue={me.state && places.includes(me.state) ? me.state : home}><option value="" disabled>Choose</option>{places.map(x => <option key={x}>{x}</option>)}</select></label></div>
      {home && <p className="soft">For now we deliver inside {home} only.</p>}
      {settings.gstin && <label>GSTIN<input name="gstin" maxLength={15} autoCapitalize="characters" placeholder="Only for a business invoice" /></label>}
    </fieldset>
  )
}
type Rule = [(v: string) => boolean, string]
const said = (f: HTMLFormElement, k: string) => String(new FormData(f).get(k) ?? '')
export const nameRule = (f: HTMLFormElement): Rule => [okName, filled(said(f, 'name')) ? 'Write your name without @, < or long numbers.' : 'Add your full name.']
export const pinRule = (f: HTMLFormElement, home: string): Rule => [v => okPin(v) && pinIn(v, home), okPin(said(f, 'pin')) ? `This pincode is not in ${home}. For now we deliver inside ${home} only.` : 'A pincode has 6 digits, like 411001.']
export const dayRule = (f: HTMLFormElement): Rule => [v => !dayWrong(v), dayWrong(said(f, 'by'))]
export const gstinRule: Rule = [v => !v.trim() || okGstin(v), 'Check your GSTIN. It has 15 letters and numbers. Leave it empty if you do not need it.']
export const addressRules = (f: HTMLFormElement, home: string): Record<string, Rule> => ({ name: nameRule(f), pin: pinRule(f, home), address: [v => v.trim().length > 4, 'Add your house number and street.'], city: [filled, 'Add your city.'], state: [filled, 'Choose your state.'], gstin: gstinRule })
export const TryNote = ({ practice }: { practice: boolean }) => isPreview && <p className="note">This shop is still being built. {practice ? 'Payments are pretend, no money moves,' : 'Payments are in test mode, no money moves,'} and nothing is delivered.</p>
