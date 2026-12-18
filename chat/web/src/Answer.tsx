import { Fragment, memo, useState } from 'react'
import { appendFragments, field, parseAnswer } from './answerFormat'
import './answer.css'

const LiveText = memo(function LiveText({ text }: { text: string }) {
  const [run, setRun] = useState(() => appendFragments(text))
  if (run.text !== text) {
    setRun(appendFragments(text, run))
    return null
  }
  return run.parts.map((part, index) => (
    <span key={index} className="answer-fragment" style={{ animationDelay: part.delay + 'ms' }}>
      {part.text}
    </span>
  ))
})

export const Answer = memo(function Answer({ text, streaming }: { text: string; streaming?: boolean }) {
  function write(value: string) {
    return streaming && value ? <LiveText text={value} /> : value
  }

  function inline(value: string) {
    return value.split(/\*\*([^*\n]+)\*\*/).map((piece, i) =>
      i % 2 ? <strong key={i}>{write(piece)}</strong> : <Fragment key={i}>{write(piece)}</Fragment>)
  }

  function listText(value: string) {
    const first = value.split('\n', 1)[0]!
    const pair = field(first)
    return pair
      ? <><strong className="list-label">{write(pair[0])}</strong>{inline(pair[1] + value.slice(first.length))}</>
      : inline(value)
  }

  return parseAnswer(text).map((block, index) => {
    switch (block.kind) {
      case 'paragraph':
        return <p key={index}>{inline(block.text)}</p>
      case 'heading':
        return <h3 key={index}>{inline(block.text)}</h3>
      case 'fields':
        return <dl key={index}>{block.rows.map(([label, value], i) =>
          <div key={i}><dt>{write(label)}</dt><dd>{inline(value)}</dd></div>)}</dl>
      case 'list': {
        const List = block.ordered ? 'ol' : 'ul'
        return <List key={index}>{block.items.map((item, i) =>
          <li key={i} value={item.value}>{listText(item.text)}</li>)}</List>
      }
      case 'table':
        return (
          <div key={index} className="answer-table" role="region" aria-label="답변 표" tabIndex={streaming ? undefined : 0}>
            <table>
              <thead><tr>{block.headers.map((cell, i) => <th key={i} scope="col">{inline(cell)}</th>)}</tr></thead>
              <tbody>{block.rows.map((row, i) =>
                <tr key={i}>{row.map((cell, j) => <td key={j}>{inline(cell)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        )
    }
  })
})
