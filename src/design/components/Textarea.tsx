import type { ComponentProps } from 'react'
import { cn, setsWidth } from '../cn'
import { fieldClass } from './field'

export function Textarea({ className, ...rest }: ComponentProps<'textarea'>) {
  return <textarea className={cn(!setsWidth(className) && 'w-full', fieldClass, className)} {...rest} />
}
