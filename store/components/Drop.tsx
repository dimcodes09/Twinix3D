'use client'
import { useState } from 'react'
import { Icon } from './Icon'
export function Drop({ onFiles, title = 'Drop a 3D file or a photo', small, bad }: { onFiles: (f: File[]) => void; title?: string; small?: string; bad?: string }) {
  const [over, setOver] = useState(false)
  return (
    <label className={'dropbox' + (over ? ' over' : '')} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]) }}>
      <input type="file" multiple accept=".stl,.3mf,.obj,image/png,image/jpeg,image/webp" onChange={e => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) onFiles(f) }} />
      <Icon name="file" /><b>{title}</b><span>{small ?? 'STL, 3MF, OBJ, JPG or PNG, up to 50 MB'}</span>{bad && <span className="badly" role="alert">{bad}</span>}
    </label>
  )
}
