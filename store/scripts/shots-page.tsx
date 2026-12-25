'use client'
/* Makes public/shots. Copy to app/shots-render/page.tsx, run a small receiver on port 5199, open the page, then remove it. */
import { useState } from 'react'
import { Viewer } from '@/components/Viewer'
import { products } from '@/lib/products'
export default function Page() {
  const [msg, setMsg] = useState('waiting')
  return <><p id="msg">{msg}</p><div style={{ width: 700, height: 700, position: 'relative' }}><Viewer label="render" onReady={async (v: any) => {
    const { shapeOf } = await import('@/lib/three/kit.js'), send = (n: string, d: string) => fetch('http://127.0.0.1:5199/' + n, { method: 'POST', mode: 'no-cors', body: d })
    for (const p of products) {
      v.show(await shapeOf(p, false), { colour: '#ffffff', leaves: p.plant, print: false })
      const { mesh, plant, floor, key, scene } = v.parts(), pic = (n: string, c = '#ffffff') => send(n, v.picture(640, 640, c))
      key.intensity = 1.75; scene.environmentIntensity = .42; if (plant) plant.visible = false
      await pic(p.slug); floor.visible = false; key.intensity = 2.1; scene.environmentIntensity = .8; await pic(p.slug + '-shine', '#000000')
      if (plant) { plant.visible = true; mesh.material.colorWrite = false; await pic(p.slug + '-leaves') }
      floor.visible = true
      setMsg(p.slug)
    }
    setMsg('done')
  }} /></div></>
}
