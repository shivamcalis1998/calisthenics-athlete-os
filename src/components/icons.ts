// Curated icon registry — only the icons this app uses are bundled.
// Using named imports lets Rollup tree-shake lucide-react (a namespace import
// `import * as Icons` would pull in the entire icon set).
import {
  Activity, AlertTriangle, Anchor, Apple, ArrowDown, ArrowRight, ArrowUp, ArrowUpCircle,
  BarChart3, BatteryCharging, BatteryLow, BookOpen, Boxes, Building2, Calculator,
  CalendarDays, CalendarRange, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight,
  ChevronUp, ChevronsLeft, ChevronsRight, ClipboardCheck, ClipboardList, Clock, Coffee,
  Cookie, Crosshair, Crown, Database, Download, Droplet, Dumbbell, Eye, FileSpreadsheet,
  Flag, Flame, Footprints, Gauge, HeartPulse, History, Inbox, Info, Layers, LayoutDashboard,
  Lightbulb, LineChart, List, ListChecks, ListOrdered, LogOut, Map, Medal, Menu, Minus, Moon,
  MoveDown, MoveVertical, Network, Pause, Pencil, Play, Plus, PlusCircle, Radio, Repeat, RotateCcw,
  Save, Scale, SearchX, Settings, ShieldAlert, ShieldCheck, SkipForward, SlidersHorizontal, Star,
  Search, Soup, Sparkles, Sprout, StickyNote, Sunrise, Target, Timer, Trash2, TrendingDown,
  TrendingUp, Trophy, Upload, User, Users, Wallet, X, Zap,
} from 'lucide-react'

export const Icons = {
  Activity, AlertTriangle, Anchor, Apple, ArrowDown, ArrowRight, ArrowUp, ArrowUpCircle,
  BarChart3, BatteryCharging, BatteryLow, BookOpen, Boxes, Building2, Calculator,
  CalendarDays, CalendarRange, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight,
  ChevronUp, ChevronsLeft, ChevronsRight, ClipboardCheck, ClipboardList, Clock, Coffee,
  Cookie, Crosshair, Crown, Database, Download, Droplet, Dumbbell, Eye, FileSpreadsheet,
  Flag, Flame, Footprints, Gauge, HeartPulse, History, Inbox, Info, Layers, LayoutDashboard,
  Lightbulb, LineChart, List, ListChecks, ListOrdered, LogOut, Map, Medal, Menu, Minus, Moon,
  MoveDown, MoveVertical, Network, Pause, Pencil, Play, Plus, PlusCircle, Radio, Repeat, RotateCcw,
  Save, Scale, SearchX, Settings, ShieldAlert, ShieldCheck, SkipForward, SlidersHorizontal, Star,
  Search, Soup, Sparkles, Sprout, StickyNote, Sunrise, Target, Timer, Trash2, TrendingDown,
  TrendingUp, Trophy, Upload, User, Users, Wallet, X, Zap,
}

export type IconName = keyof typeof Icons
