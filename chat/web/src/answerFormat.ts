// Parse structure, never infer new facts, eligibility or link targets from model text.
type Item = { value?: number; text: string }
type Block =
  | { kind: 'paragraph' | 'heading'; text: string }
  | { kind: 'fields'; rows: [string, string][] }
  | { kind: 'table'; headers: string[]; rows: string[][] }
  | { kind: 'list'; ordered: boolean; items: Item[] }

function item(line: string): Item | undefined {
  const bullet = /^(?:[•●▪*-]|·)\s+(.+)/.exec(line)
  if (bullet) return { text: bullet[1]! }
  // Do not turn dates, decimals, measurements or law numbers into steps.
  const step = /^([1-9]\d?)[.)]\s+(.+)/.exec(line)
  if (step && !/^\d{1,2}\.(?:\s|$)/.test(step[2]!)) {
    return { value: Number(step[1]), text: step[2]! }
  }
}

export function field(line: string): [string, string] | undefined {
  const match = /^(\*\*)?([가-힣][가-힣A-Za-z0-9 ()·/]{0,17}?)(\*\*)?\s*[:：](.+)/.exec(line)
  if (!match || /\d$/.test(match[2]!)) return
  let value = match[4]!
  if (match[1] && !match[3]) {
    if (!value.startsWith('**')) return
    value = value.slice(2)
  }
  return [match[2]!, value.trim()]
}

function cells(line: string) {
  return line.replace(/^\||\|$/g, '').split('|').map(cell => cell.trim())
}

function table(lines: string[], at: number): Extract<Block, { kind: 'table' }> | undefined {
  if (!lines[at]?.includes('|') || !lines[at + 1]?.includes('|')) return
  const headers = cells(lines[at]!)
  const rule = cells(lines[at + 1]!)
  if (headers.length < 2 || headers.length !== rule.length || !rule.every(c => /^:?-{3,}:?$/.test(c))) return
  const rows: string[][] = []
  for (let i = at + 2; lines[i]?.includes('|'); i++) {
    const row = cells(lines[i]!)
    if (row.length !== headers.length) break
    rows.push(row)
  }
  if (rows.length) return { kind: 'table', headers, rows }
}

// Shorten only a complete, affirmative restatement of one series. Matching the
// values alone could erase different conditions, reversed prices or exceptions.
function repeatedSeries(text: string, { headers, rows }: Extract<Block, { kind: 'table' }>) {
  const sentence = /^([가-힣A-Za-z0-9 ()·/]{2,44}?)[은는] (.+?)(?:입니다|이에요|예요)\.?$/.exec(text)
  if (!sentence) return
  const title = sentence[1]!
  const across = rows.length === 1
  if (!across && headers.length !== 2) return
  const series = across ? rows[0]![0]! : headers[1]!
  if (!series.split(/[ ()]+/).every(word => title.includes(word))) return
  const entries = sentence[2]!.split(/,\s+/)
  const pairs = across ? headers.slice(1).map((label, i) => [label, rows[0]![i + 1]]) : rows
  if (pairs.length < 2 || entries.length !== pairs.length) return
  const units = new Set<string>()
  for (const [i, [key, value]] of pairs.entries()) {
    const unit = value?.match(/^\d+(?:,\d{3})*(?:\.\d+)?\s*(원|부|매|개|명|분|시간|일|주|개월|년)$/)
    if (!unit || !key || ![key, key + '은', key + '는'].some(k => entries[i] === k + ' ' + value)) return
    units.add(unit[1]!)
  }
  if (units.size === 1) return title
}

export function parseAnswer(text: string): Block[] {
  const lines = text.split(/\r?\n/).map(line => line.trim())
  const blocks: Block[] = []
  for (let i = 0; i < lines.length;) {
    const line = lines[i]!
    if (!line) { i++; continue }
    const grid = table(lines, i)
    if (grid) {
      const intro = blocks.at(-1)
      if (intro?.kind === 'paragraph') {
        const title = repeatedSeries(intro.text, grid)
        if (title) blocks[blocks.length - 1] = { kind: 'heading', text: title }
      }
      blocks.push(grid)
      i += 2 + grid.rows.length
      continue
    }
    const next = lines[i + 1] ?? ''
    i++
    const previous = blocks.at(-1)
    const entry = item(line)
    if (entry) {
      const ordered = entry.value !== undefined
      if (previous?.kind === 'list' && previous.ordered === ordered) previous.items.push(entry)
      else blocks.push({ kind: 'list', ordered, items: [entry] })
      continue
    }
    const label = field(line)
    if (label) {
      if (previous?.kind === 'fields' && lines[i - 2]) previous.rows.push(label)
      else blocks.push({ kind: 'fields', rows: [label] })
      continue
    }
    // The plain-text response strips leading hashes. Keep a short list title.
    if (/^#{1,6}\s+/.test(line) || (!lines[i - 2] && item(next) && line.length <= 22 && !/[.?!。]$/.test(line))) {
      blocks.push({ kind: 'heading', text: line.replace(/^#{1,6}\s+/, '') })
    } else if (previous?.kind === 'list' && lines[i - 2]) {
      previous.items.at(-1)!.text += '\n' + line
    } else if (previous?.kind === 'paragraph' && lines[i - 2]) {
      previous.text += '\n' + line
    } else {
      blocks.push({ kind: 'paragraph', text: line })
    }
  }
  return blocks
}

// During delivery an unfinished Markdown row must not flash as a paragraph.
// Keep receiving prose visible, then parse the authoritative result unmodified.
export function previewText(text: string) {
  if (!text) return ''
  const lines = text.split(/\r?\n/).map(line => line.trim())
  const last = lines.length - 1
  const tail = lines[last]!
  if ((tail.includes('|') && !tail.endsWith('|')) ||
      /^(?:[•●▪*·-]|\d{1,2}[.)]|#{1,6})$/.test(tail)) lines[last] = ''
  const visible: string[] = []
  for (let i = 0; i < lines.length;) {
    if (!lines[i]!.includes('|')) {
      visible.push(lines[i++]!)
      continue
    }
    const grid = table(lines, i)
    if (!grid) break
    const end = i + 2 + grid.rows.length
    visible.push(...lines.slice(i, end))
    i = end
  }
  return visible.join('\n').trim().replace(/\*\*[^*\n]+\*\*|\*\*|\*$/g, marker =>
    marker.length > 2 ? marker : '')
}

type Run = { text: string; parts: { text: string; delay: number }[] }
const glyphs = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('ko', { granularity: 'grapheme' }) : undefined

// Only split the new suffix. Existing spans keep their keys and animation state.
export function appendFragments(text: string, previous?: Run): Run {
  const existing = previous && text.startsWith(previous.text) ? previous : undefined
  const suffix = text.slice(existing?.text.length ?? 0)
  const parts = existing ? existing.parts.slice() : []
  const characters = glyphs ? Array.from(glyphs.segment(suffix), s => s.segment) : [suffix]
  const width = Math.max(1, Math.ceil(characters.length / 6))
  for (let i = 0; i < characters.length; i += width) {
    parts.push({ text: characters.slice(i, i + width).join(''), delay: (i / width) * 10 })
  }
  return { text, parts }
}
