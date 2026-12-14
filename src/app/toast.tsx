import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'

interface Toast {
  id: number
  text: string
  action?: { label: string; run: () => void }
}

const ToastContext = createContext<(toast: Omit<Toast, 'id'>) => void>(() => {})

export const useToast = () => useContext(ToastContext)

const VISIBLE_MS = 8000
let nextId = 0

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((toast) => toast.id !== id)), [])
  const show = useCallback(
    (toast: Omit<Toast, 'id'>) => {
      const id = nextId++
      setToasts((all) => [...all, { ...toast, id }])
      setTimeout(() => dismiss(id), VISIBLE_MS)
    },
    [dismiss],
  )
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="azx-toasts" role="status">
        {toasts.map(({ id, text, action }) => (
          <div key={id} className="azx-toast">
            {text}
            {action && (
              <button
                type="button"
                onClick={() => {
                  action.run()
                  dismiss(id)
                }}
              >
                {action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
