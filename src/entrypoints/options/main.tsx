import { createRoot } from 'react-dom/client'
import { ToastProvider } from '@/app/toast'
import '@/app/styles.css'
import { Options } from './Options'
import './options.css'

createRoot(document.getElementById('root')!).render(
  <ToastProvider>
    <Options />
  </ToastProvider>,
)
