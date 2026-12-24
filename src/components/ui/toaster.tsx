"use client"

import { useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import { useToast } from "@/hooks/use-toast"
import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast"
import { cn } from "@/lib/utils"

export function Toaster() {
  const { toasts, dismiss } = useToast()
  const pathname = usePathname()
  const [isSupportSheetOpen, setIsSupportSheetOpen] = useState(false)

  useEffect(() => {
    const sync = () => {
      setIsSupportSheetOpen(document.body.hasAttribute("data-support-chat-open"))
    }
    sync()
    const observer = new MutationObserver(sync)
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["data-support-chat-open"],
    })
    return () => observer.disconnect()
  }, [])

  const isCompactMobileChatToast = Boolean(
    isSupportSheetOpen ||
      pathname?.startsWith("/chat") ||
      pathname?.startsWith("/admin/support")
  )

  // Ensure compact mobile chat toasts always auto-dismiss reliably
  useEffect(() => {
    if (!isCompactMobileChatToast || toasts.length === 0) return
    const timers = toasts
      .filter((t) => t.open !== false)
      .map((t) =>
        setTimeout(() => {
          dismiss(t.id)
        }, typeof t.duration === "number" ? t.duration : 2200)
      )
    return () => {
      timers.forEach(clearTimeout)
    }
  }, [isCompactMobileChatToast, toasts, dismiss])

  return (
    <ToastProvider duration={isCompactMobileChatToast ? 2200 : 4000}>
      {toasts.map(function ({ id, title, description, action, className, ...props }) {
        return (
          <Toast
            key={id}
            {...props}
            className={cn(
              isCompactMobileChatToast &&
                "max-sm:pointer-events-none max-sm:w-auto max-sm:min-w-0 max-sm:rounded-full max-sm:px-4 max-sm:py-2 max-sm:pr-4 max-sm:space-x-0 max-sm:border-0 max-sm:shadow-xl max-sm:backdrop-blur-md max-sm:duration-200 max-sm:data-[state=open]:slide-in-from-top-0 max-sm:data-[state=open]:fade-in-0 max-sm:data-[state=open]:zoom-in-90 max-sm:data-[state=closed]:slide-out-to-right-0 max-sm:data-[state=closed]:fade-out-0 max-sm:data-[state=closed]:zoom-out-95",
              isCompactMobileChatToast &&
                props.variant !== "destructive" &&
                "max-sm:bg-slate-900/90 dark:max-sm:bg-neutral-800/95 max-sm:text-white",
              className
            )}
          >
            <div className={cn("grid gap-1", isCompactMobileChatToast && "max-sm:gap-0.5 max-sm:text-center")}>
              {title && (
                <ToastTitle
                  className={cn(
                    isCompactMobileChatToast && "max-sm:text-xs max-sm:font-medium max-sm:leading-snug"
                  )}
                >
                  {title}
                </ToastTitle>
              )}
              {description && (
                <ToastDescription
                  className={cn(
                    isCompactMobileChatToast &&
                      "max-sm:text-[11px] max-sm:leading-snug max-sm:opacity-85"
                  )}
                >
                  {description}
                </ToastDescription>
              )}
            </div>
            {action}
            <ToastClose className={cn(isCompactMobileChatToast && "max-sm:hidden")} />
          </Toast>
        )
      })}
      <ToastViewport
        className={cn(
          isCompactMobileChatToast &&
            "max-sm:top-1/2 max-sm:left-1/2 max-sm:right-auto max-sm:bottom-auto max-sm:-translate-x-1/2 max-sm:-translate-y-1/2 max-sm:w-auto max-sm:max-w-[85vw] max-sm:items-center max-sm:p-0"
        )}
      />
    </ToastProvider>
  )
}
