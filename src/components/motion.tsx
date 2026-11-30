'use client'

// ============================================================================
// Reusable framer-motion entrance helpers.
// `Stagger` reveals each of its DIRECT children as it scrolls into view (fade +
// rise). The first few cascade one-by-one on load; sections further down the
// page animate the moment they enter the viewport — so long pages "build" as
// you scroll instead of everything appearing at once. Layout-safe: it wraps
// each child in a motion.div, so use it on stacked/section roots.
// ============================================================================
import React from 'react'
import { motion, useReducedMotion, type Variants } from 'framer-motion'

const EASE = [0.22, 1, 0.36, 1] as const

export function Stagger({
  children, className, step = 0.08, y = 24,
}: {
  children: React.ReactNode
  className?: string
  step?: number
  y?: number
}) {
  const reduce = useReducedMotion()
  const items = React.Children.toArray(children)
  return (
    <div className={className}>
      {items.map((child, i) => {
        const variants: Variants = {
          hidden: reduce ? { opacity: 0 } : { opacity: 0, y },
          show: {
            opacity: 1,
            y: 0,
            // First screenful cascades; items scrolled in later fire promptly.
            transition: { duration: 0.5, ease: EASE, delay: i < 6 ? i * step : 0 },
          },
        }
        return (
          <motion.div
            key={i}
            variants={variants}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, amount: 0.12, margin: '0px 0px -8% 0px' }}
          >
            {child}
          </motion.div>
        )
      })}
    </div>
  )
}

// Single block that reveals when scrolled into view.
export function Reveal({
  children, className, y = 18, delay = 0,
}: {
  children: React.ReactNode
  className?: string
  y?: number
  delay?: number
}) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      className={className}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15, margin: '0px 0px -8% 0px' }}
      transition={{ duration: 0.5, ease: EASE, delay }}
    >
      {children}
    </motion.div>
  )
}
