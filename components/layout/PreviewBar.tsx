'use client'
import { useEffect, useState } from 'react'
import { PREVIEW_COOKIE } from '@/lib/site'

// Thin bar for the shop's staff while the store is still "coming soon":
// they can see and test everything, customers cannot yet.
export default function PreviewBar() {
  const [show, setShow] = useState(false)
  useEffect(() => {
    setShow(document.cookie.split('; ').some(c => c === `${PREVIEW_COOKIE}=1`))
  }, [])
  if (!show) return null
  return (
    <div role="status" className="text-center text-xs py-2 px-4"
      style={{ background: '#1F2937', color: 'white', position: 'relative', zIndex: 60 }}>
      Preview — your store is not open to customers yet. Open it from the admin panel → Setup.
    </div>
  )
}
