import { Activity, Plus, RadioTower, Trash2, TrendingDown, TrendingUp, WifiOff } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useMarketData } from '@/hooks/useMarketData'
import { cn } from '@/lib/utils'

/**
 * Live Tracker — a broker-agnostic watchlist that streams live prices via the
 * shared WebSocket proxy (with automatic REST fallback). Whatever broker the
 * instance is configured with (indmoney, Dhan, Upstox, Fyers, Angel, ...) is the
 * data source — the page never talks to a broker directly.
 */

interface WatchItem {
  symbol: string
  exchange: string
}

const STORAGE_KEY = 'openalgo.tracker.watchlist'

// Common exchanges (mirrors the OpenAlgo symbology in CLAUDE.md).
const EXCHANGES = [
  'NSE',
  'BSE',
  'NFO',
  'BFO',
  'CDS',
  'BCD',
  'MCX',
  'NCDEX',
  'NSE_INDEX',
  'BSE_INDEX',
] as const

// Seed the list the first time so the page is not empty on first load.
const DEFAULT_WATCHLIST: WatchItem[] = [
  { symbol: 'RELIANCE', exchange: 'NSE' },
  { symbol: 'NIFTY', exchange: 'NSE_INDEX' },
]

function loadWatchlist(): WatchItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_WATCHLIST
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return DEFAULT_WATCHLIST
    // Keep only well-formed entries.
    return parsed.filter(
      (i): i is WatchItem => i && typeof i.symbol === 'string' && typeof i.exchange === 'string'
    )
  } catch {
    return DEFAULT_WATCHLIST
  }
}

function fmt(value: number | undefined, digits = 2): string {
  if (value === undefined || Number.isNaN(value)) return '—'
  return value.toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

function fmtVolume(value: number | undefined): string {
  if (value === undefined || Number.isNaN(value)) return '—'
  if (value >= 10000000) return `${(value / 10000000).toFixed(2)}Cr`
  if (value >= 100000) return `${(value / 100000).toFixed(2)}L`
  if (value >= 1000) return `${(value / 1000).toFixed(2)}K`
  return `${value}`
}

function changeColor(value: number | undefined): string {
  if (value === undefined || value === 0) return 'text-muted-foreground'
  return value > 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'
}

export default function Tracker() {
  const [watchlist, setWatchlist] = useState<WatchItem[]>(loadWatchlist)
  const [symbolInput, setSymbolInput] = useState('')
  const [exchangeInput, setExchangeInput] = useState<string>('NSE')

  // Persist watchlist changes.
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(watchlist))
  }, [watchlist])

  // Stable symbol list for the streaming hook.
  const symbols = useMemo(
    () => watchlist.map((w) => ({ symbol: w.symbol, exchange: w.exchange })),
    [watchlist]
  )

  const { data, isConnected, isPaused, isFallbackMode } = useMarketData({
    symbols,
    mode: 'Quote',
    enabled: symbols.length > 0,
  })

  const addSymbol = useCallback(() => {
    const symbol = symbolInput.trim().toUpperCase()
    if (!symbol) return
    setWatchlist((prev) => {
      if (prev.some((w) => w.symbol === symbol && w.exchange === exchangeInput)) {
        return prev // already present
      }
      return [...prev, { symbol, exchange: exchangeInput }]
    })
    setSymbolInput('')
  }, [symbolInput, exchangeInput])

  const removeSymbol = useCallback((item: WatchItem) => {
    setWatchlist((prev) =>
      prev.filter((w) => !(w.symbol === item.symbol && w.exchange === item.exchange))
    )
  }, [])

  // Connection status pill.
  const status = useMemo(() => {
    if (symbols.length === 0)
      return { label: 'Idle', variant: 'secondary' as const, Icon: Activity }
    if (isPaused) return { label: 'Paused', variant: 'secondary' as const, Icon: Activity }
    if (isFallbackMode)
      return { label: 'REST fallback', variant: 'secondary' as const, Icon: WifiOff }
    if (isConnected) return { label: 'Live', variant: 'default' as const, Icon: RadioTower }
    return { label: 'Connecting…', variant: 'secondary' as const, Icon: Activity }
  }, [symbols.length, isConnected, isPaused, isFallbackMode])

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl md:text-3xl font-bold">Live Tracker</h1>
          <Badge variant={status.variant} className="gap-1">
            <status.Icon className="h-3 w-3" />
            {status.label}
          </Badge>
        </div>
        <p className="text-muted-foreground">
          Real-time watchlist streamed from your connected broker feed.
        </p>
      </div>

      {/* Add symbol */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add to watchlist</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-3">
            <Input
              placeholder="Symbol (e.g. RELIANCE, NIFTY28MAR2420800CE)"
              value={symbolInput}
              onChange={(e) => setSymbolInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') addSymbol()
              }}
              className="sm:max-w-md"
            />
            <select
              value={exchangeInput}
              onChange={(e) => setExchangeInput(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm sm:w-40"
            >
              {EXCHANGES.map((ex) => (
                <option key={ex} value={ex}>
                  {ex}
                </option>
              ))}
            </select>
            <Button onClick={addSymbol} className="gap-1">
              <Plus className="h-4 w-4" />
              Add
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Watchlist table */}
      <Card>
        <CardContent className="pt-6">
          {watchlist.length === 0 ? (
            <div className="text-center text-muted-foreground py-10">
              Your watchlist is empty. Add a symbol above to start tracking.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Symbol</TableHead>
                  <TableHead>Exchange</TableHead>
                  <TableHead className="text-right">LTP</TableHead>
                  <TableHead className="text-right">Change</TableHead>
                  <TableHead className="text-right">Change %</TableHead>
                  <TableHead className="text-right">Open</TableHead>
                  <TableHead className="text-right">High</TableHead>
                  <TableHead className="text-right">Low</TableHead>
                  <TableHead className="text-right">Volume</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {watchlist.map((item) => {
                  const md = data.get(`${item.exchange}:${item.symbol}`)?.data
                  const change = md?.change
                  const changePercent = md?.change_percent
                  const up = (change ?? 0) > 0
                  const down = (change ?? 0) < 0
                  return (
                    <TableRow key={`${item.exchange}:${item.symbol}`}>
                      <TableCell className="font-medium">{item.symbol}</TableCell>
                      <TableCell className="text-muted-foreground">{item.exchange}</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {fmt(md?.ltp)}
                      </TableCell>
                      <TableCell className={cn('text-right tabular-nums', changeColor(change))}>
                        <span className="inline-flex items-center justify-end gap-1">
                          {up && <TrendingUp className="h-3 w-3" />}
                          {down && <TrendingDown className="h-3 w-3" />}
                          {change === undefined ? '—' : fmt(change)}
                        </span>
                      </TableCell>
                      <TableCell className={cn('text-right tabular-nums', changeColor(change))}>
                        {changePercent === undefined ? '—' : `${fmt(changePercent)}%`}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{fmt(md?.open)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmt(md?.high)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmt(md?.low)}</TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {fmtVolume(md?.volume)}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-red-600"
                          onClick={() => removeSymbol(item)}
                          aria-label={`Remove ${item.symbol}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
