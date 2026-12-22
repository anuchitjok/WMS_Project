"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { useField } from "@/components/ui/field"

/**
 * When this label sits inside a <Field> and no htmlFor is given, it adopts the
 * field's control id, so clicking the label focuses the control and assistive
 * tech announces the control by its visible name.
 */
function Label({ className, htmlFor, id, ...props }: React.ComponentProps<"label">) {
  const field = useField()
  return (
    <label
      data-slot="label"
      htmlFor={htmlFor ?? field?.id}
      id={id ?? field?.labelId}
      className={cn(
        "flex items-center gap-2 text-sm leading-none font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

export { Label }
