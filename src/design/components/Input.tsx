import type { ComponentProps } from 'react'
import { cn, setsWidth } from '../cn'
import { fieldClass } from './field'

export function Input({ className, ...rest }: ComponentProps<'input'>) {
  return <input className={cn(!setsWidth(className) && 'w-full', fieldClass, className)} {...rest} />
}
