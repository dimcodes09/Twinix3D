import type { Up } from '@/lib/send-files'
import { megs } from '@/lib/requests'
import { Icon } from './Icon'
/* the files somebody has chosen, before they are sent. onShow: a press on the name puts it on the stage */
export const Picked = ({ list, at, onShow, onDrop }: { list: Up[]; at?: Up; onShow?: (u: Up) => void; onDrop: (u: Up) => void }) => (
  <ul className="picked">{list.map((u, i) => <li key={i + u.file.name} className={u === at ? 'on' : ''}>
    {u.url ? <img src={u.url} alt="" /> : <Icon name="file" />}
    {onShow ? <button type="button" className="press" aria-pressed={u === at} onClick={() => onShow(u)}><b>{u.file.name}</b></button> : <b>{u.file.name}</b>}<small>{megs(u.file.size)}</small>
    <button type="button" className="round press" aria-label={`Remove ${u.file.name}`} onClick={() => onDrop(u)}><Icon name="close" /></button></li>)}</ul>
)
