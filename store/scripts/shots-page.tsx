'use client'
/* Made public/shots for the ten samples. Products you add get theirs from the editor, with the same viewer.
   To run again: copy to app/shots-render/page.tsx, run a small receiver on port 5199, open the page, then remove it. */
import { useState } from 'react'
import { Viewer } from '@/components/Viewer'
import { starters } from '@/lib/starters'
export default function Page() {
  const [msg, setMsg] = useState('waiting')
  return <><p id="msg">{msg}</p><div style={{ width: 700, height: 700, position: 'relative' }}><Viewer label="render" onReady={async v => {
    const { shapeOf } = await import('@/lib/three/kit.js'), send = (n: string, d: string) => fetch('http://127.0.0.1:5199/' + n, { method: 'POST', mode: 'no-cors', body: d })
    for (const p of starters) {
      await v.show(await shapeOf(p, false), { colour: '#ffffff', leaves: p.plant, print: false })
      const s = v.shots(); await send(p.slug, s.shot); await send(p.slug + '-shine', s.shine); if (s.leaves) await send(p.slug + '-leaves', s.leaves)
      setMsg(p.slug)
    }
    setMsg('done')
  }} /></div></>
}
