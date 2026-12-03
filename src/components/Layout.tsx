'use client'

import { useState } from 'react'
import { NavLink, useLocation } from '@/components/router'
import { Icons } from '@/components/icons'
import { cn } from '@/lib/utils'
import { NAV_ITEMS, GROUP_LABELS, type NavItem } from './nav'
import { useStore } from '@/store/useStore'
import { useAuth } from '@/store/useAuth'
import { Badge } from './ui'
import { IconSprite } from './IconSprite'

const MOBILE_NAV_ITEMS = NAV_ITEMS.filter((item) => ['/', '/today', '/plan', '/exercises', '/progress', '/history'].includes(item.to))

function Logo({ collapsed }: { collapsed?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 52 46" className="h-10 w-11 shrink-0" aria-hidden="true">
        <path d="M26 1L50 45H36L26 27 16 45H2z" fill="#80F02A" />
        <path d="M26 14L39 41H31l-5-10-5 10h-8z" fill="#0C0D0F" />
        <path d="M26 1L2 45h10l14-26z" fill="#A1FF42" opacity=".85" />
      </svg>
      {!collapsed && (
        <div className="leading-[1.12]">
          <div className="text-[13px] font-extrabold tracking-tight text-white">CALISTHENICS</div>
          <div className="text-[13px] font-extrabold tracking-tight text-white">ATHLETE OS</div>
        </div>
      )}
    </div>
  )
}

function NavList({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const groups: NavItem['group'][] = ['main', 'train', 'track', 'plan']
  const activeSession = useStore((s) => s.activeSession)
  return (
    <nav className="flex flex-col gap-5 px-3">
      {groups.map((g) => {
        const items = NAV_ITEMS.filter((i) => i.group === g)
        return (
          <div key={g}>
            {!collapsed && <div className="label mb-2 px-2">{GROUP_LABELS[g]}</div>}
            <div className="flex flex-col gap-0.5">
              {items.map((item) => {
                const Icon = Icons[item.icon] as React.ElementType
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all focus-ring',
                        collapsed && 'justify-center px-0',
                        isActive
                          ? 'bg-ink-500 text-white'
                          : 'text-muted hover:bg-ink-600 hover:text-white',
                      )
                    }
                    title={collapsed ? item.label : undefined}
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-lime" />
                        )}
                        <Icon size={18} className={cn('shrink-0', isActive && 'text-lime')} />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                        {!collapsed && item.to === '/today' && activeSession && (
                          <span className="ml-auto h-2 w-2 animate-pulse rounded-full bg-lime" />
                        )}
                      </>
                    )}
                  </NavLink>
                )
              })}
            </div>
          </div>
        )
      })}
    </nav>
  )
}

export default function Layout({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const profile = useStore((s) => s.profile)
  const currentWeek = useStore((s) => s.currentWeek)
  const authUser = useAuth((s) => s.user)
  const location = useLocation()
  const activeTitle =
    NAV_ITEMS.find((i) => i.to === location.pathname)?.label ??
    NAV_ITEMS.find((i) => i.to !== '/' && location.pathname.startsWith(i.to + '/'))?.label ??
    'Athlete OS'

  return (
    <div className="flex min-h-screen">
      <IconSprite />
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-ink-800/60 py-5 backdrop-blur-md transition-all lg:flex',
          collapsed ? 'w-[76px]' : 'w-[248px]',
        )}
      >
        <div className={cn('mb-6 flex items-center px-5', collapsed && 'justify-center px-0')}>
          <Logo collapsed={collapsed} />
        </div>
        <div className="scroll-area flex-1 overflow-y-auto">
          <NavList collapsed={collapsed} />
        </div>
        {!collapsed && (
          <figure className="relative mx-3 mt-4 h-[150px] shrink-0 overflow-hidden rounded-t-xl border border-b-0 border-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/athlete/sidebar-planche.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" style={{ filter: 'grayscale(1) contrast(1.05)', objectPosition: '60% 40%' }} />
            <div className="absolute inset-0 bg-gradient-to-b from-ink-800 via-ink-800/30 to-ink-800/85" />
            <figcaption className="absolute left-3 top-3 text-[13px] leading-snug text-[#E8EAEB]">&ldquo;Discipline today.<br />Freedom tomorrow.&rdquo;</figcaption>
          </figure>
        )}
        {!collapsed && (
          <div className="mx-3 shrink-0 rounded-b-xl border border-t-0 border-line bg-gradient-to-b from-ink-700 to-ink-500 px-3.5 pb-4 pt-3.5">
            <small className="block text-sm text-[#D4D7D9]">Your Journey</small>
            <b className="mt-0.5 block text-[15px] font-semibold text-lime">Week {currentWeek} of 12</b>
            <div className="mt-3 h-1.5 overflow-hidden rounded bg-[#262A2C]">
              <div className="h-full rounded bg-gradient-to-r from-lime-500 to-lime-300 transition-all duration-700" style={{ width: `${Math.round((currentWeek / 12) * 100)}%` }} />
            </div>
          </div>
        )}
        <div className="mt-4 px-3">
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-line py-2 text-xs font-semibold text-muted hover:bg-ink-600 hover:text-white focus-ring"
          >
            {collapsed ? <Icons.ChevronsRight size={16} /> : (
              <>
                <Icons.ChevronsLeft size={16} /> Collapse
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="absolute left-0 top-0 h-full w-[270px] border-r border-line bg-ink-800 py-5 animate-fade-in">
            <div className="mb-6 flex items-center justify-between px-5">
              <Logo />
              <button onClick={() => setMobileOpen(false)} className="text-muted hover:text-white">
                <Icons.X size={20} />
              </button>
            </div>
            <div className="scroll-area h-[calc(100%-64px)] overflow-y-auto">
              <NavList onNavigate={() => setMobileOpen(false)} />
            </div>
          </aside>
        </div>
      )}

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-40 flex items-center gap-3 border-b border-line bg-ink-900/80 px-4 py-3 backdrop-blur-md sm:px-6">
          <button
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-2 text-muted hover:bg-ink-600 hover:text-white focus-ring lg:hidden"
          >
            <Icons.Menu size={20} />
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <h2 className="truncate text-sm font-semibold text-white sm:text-base">{activeTitle}</h2>
            <Badge tone="lime" className="hidden sm:inline-flex">
              <Icons.CalendarRange size={11} /> Week {currentWeek} / 12
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <NavLink
              to="/settings"
              className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-line bg-ink-600 text-xs font-bold text-lime focus-ring"
              title={authUser?.name ?? profile.name}
            >
              {authUser?.picture ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={authUser.picture} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                (authUser?.name ?? profile.name).slice(0, 1).toUpperCase() || 'A'
              )}
            </NavLink>
          </div>
        </header>

        <main className="w-full flex-1 px-4 py-4 sm:px-6">{children}</main>
        <footer className="px-4 pb-3 text-center text-[10px] text-muted-soft sm:px-6">
          Exercise data by <a href="https://repdb.co/" target="_blank" rel="nofollow noreferrer" className="underline decoration-line-strong underline-offset-2 hover:text-white">RepDB (repdb.co)</a> and <a href="https://wger.de/" target="_blank" rel="nofollow noreferrer" className="underline decoration-line-strong underline-offset-2 hover:text-white">wger</a>. 3D demos by <a href="https://crossfitos.com/exercises" target="_blank" rel="nofollow noreferrer" className="underline decoration-line-strong underline-offset-2 hover:text-white">CrossFitOS (CC BY-SA 4.0)</a>.
        </footer>

        {/* Mobile bottom nav */}
        <nav className="sticky bottom-0 z-40 grid grid-cols-6 border-t border-line bg-ink-800/95 backdrop-blur-md lg:hidden">
          {MOBILE_NAV_ITEMS.map((item) => {
            const Icon = Icons[item.icon] as React.ElementType
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium transition',
                    isActive ? 'text-lime' : 'text-muted',
                  )
                }
              >
                <Icon size={19} />
                <span className="leading-none">{item.label.split(' ')[0]}</span>
              </NavLink>
            )
          })}
        </nav>
      </div>
    </div>
  )
}
