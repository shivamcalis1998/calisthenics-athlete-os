'use client'

// Thin compatibility shim mapping the react-router API used across pages onto
// Next.js navigation, so page components stay unchanged.
import NextLink from 'next/link'
import { useRouter, usePathname, useParams as useNextParams } from 'next/navigation'
import { cn } from '@/lib/utils'

export function Link({
  to,
  children,
  className,
  ...rest
}: {
  to: string
  children: React.ReactNode
  className?: string
} & Omit<React.ComponentProps<typeof NextLink>, 'href' | 'className'>) {
  return (
    <NextLink href={to} className={className} {...rest}>
      {children}
    </NextLink>
  )
}

export function useNavigate() {
  const router = useRouter()
  return (to: string, opts?: { replace?: boolean }) =>
    opts?.replace ? router.replace(to) : router.push(to)
}

export function useParams<T extends Record<string, string> = Record<string, string>>() {
  return useNextParams() as T
}

export function useLocation() {
  const pathname = usePathname() ?? '/'
  return { pathname }
}

type NavLinkRenderProps = { isActive: boolean }

export function NavLink({
  to,
  end,
  onClick,
  title,
  className,
  children,
}: {
  to: string
  end?: boolean
  onClick?: () => void
  title?: string
  className?: string | ((p: NavLinkRenderProps) => string)
  children: React.ReactNode | ((p: NavLinkRenderProps) => React.ReactNode)
}) {
  const pathname = usePathname() ?? '/'
  const isActive = end ? pathname === to : pathname === to || pathname.startsWith(to + '/')
  const cls = typeof className === 'function' ? className({ isActive }) : className
  return (
    <NextLink href={to} onClick={onClick} title={title} className={cn(cls)}>
      {typeof children === 'function' ? children({ isActive }) : children}
    </NextLink>
  )
}
