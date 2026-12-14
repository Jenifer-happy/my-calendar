import {useEffect, useRef, useState} from 'react'
import {Feather, Pencil, Trash2, X} from 'lucide-react'
import {WEEK_CN, pad, ymd} from './cal'
import {newId} from './events'
import type {DayPhoto} from './photos'
import {Postage} from './Postage'
import './thoughts.css'

type Thought = {id: string; text: string; createdAt: number}
export type ThoughtBook = Record<string, Thought[]>

export function ThoughtButton({count, onClick}: {count: number; onClick: () => void}) {
  return <button className="thought-button" onClick={onClick} title="随手记 (⌘I)" aria-haspopup="dialog">
    <Feather size={15} aria-hidden="true"/>随手记{count > 0 && <span>{count}</span>}
  </button>
}

export function ThoughtMark() {
  return <Feather className="thought-mark" size={12} aria-hidden="true"/>
}

type SheetProps = {
  photo: DayPhoto | null
  date: Date
  entries: Thought[]
  onChange: (entries: Thought[]) => Promise<void>
  onClose: () => void
}

export function ThoughtSheet({photo, date, entries, onChange, onClose}: SheetProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [editing, setEditing] = useState<Thought | null>(null)
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const changed = text.trim() !== (editing?.text ?? '')
  const canSave = !saving && changed && !!text.trim()

  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    input.current?.focus()
    return () => el.close()
  }, [])

  function allowDiscard() {
    return !saving && (!changed || window.confirm('这条随手记还没保存，放弃刚才写的内容吗？'))
  }
  function close() {
    if (allowDiscard()) onClose()
  }
  function compose(entry: Thought | null) {
    setEditing(entry)
    setText(entry?.text ?? '')
    setError('')
    input.current?.focus()
  }
  async function persist(next: Thought[], reset: boolean) {
    setSaving(true)
    setError('')
    try {
      await onChange(next)
      if (reset) {
        if (!editing) list.current?.scrollTo(0, 0)
        compose(null)
      }
    } catch {
      setError('没能保存到本机，请检查可用空间后重试。')
    } finally {
      setSaving(false)
    }
  }
  function save() {
    if (!canSave) return
    const value = text.trim()
    const next = editing
      ? entries.map(t => t.id === editing.id ? {...t, text: value} : t)
      : [{id: newId(), createdAt: Date.now(), text: value}, ...entries]
    void persist(next, true)
  }
  function remove(entry: Thought) {
    if (!saving && window.confirm('确定删除这条随手记吗？')) {
      void persist(entries.filter(t => t.id !== entry.id), false)
    }
  }

  return <dialog ref={dialog} className="thought-sheet" aria-labelledby="thought-heading"
    data-unsaved={changed || saving ? 'true' : undefined}
    onCancel={e => {e.preventDefault(); close()}}
    onClick={e => {if (e.target === e.currentTarget) close()}}
    onKeyDown={e => {
      e.stopPropagation()
      if (e.nativeEvent.isComposing) return
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {e.preventDefault(); save()}
    }}>
    <article>
      <header>
        <div>
          <h2 id="thought-heading"><Feather size={21} aria-hidden="true"/>{editing ? '编辑随手记' : '随手记'}</h2>
          <time dateTime={ymd(date)}>{date.getFullYear()}年{date.getMonth()+1}月{date.getDate()}日 · 星期{WEEK_CN[date.getDay()]}</time>
        </div>
        <Postage photo={photo}/>
        <button className="icon-btn" aria-label="关闭随手记" onClick={close}><X size={17}/></button>
      </header>
      <textarea ref={input} aria-label="想法" placeholder={entries.length ? '再记下一个想法…' : '此刻在想什么？'}
        readOnly={saving} value={text} onChange={e => setText(e.target.value)} />
      <footer>
        <span role="status">{saving ? '正在保存…' : <><kbd>⌘</kbd><kbd>回车</kbd> 保存</>}</span>
        {editing && <button className="ghost" disabled={saving} onClick={() => compose(null)}>取消编辑</button>}
        <button className="primary" onClick={save} disabled={!canSave}>{editing ? '保存修改' : '记下来'}</button>
      </footer>
      {error && <p className="thought-error" role="alert">{error}</p>}
      <div ref={list} className="thought-list" aria-live="polite">
        {entries.map(entry => {
          const t = new Date(entry.createdAt)
          return <div className="thought-entry" key={entry.id}>
            <time title={t.toLocaleString('zh-CN')}>{pad(t.getHours())}:{pad(t.getMinutes())}</time>
            <p>{entry.text}</p>
            <button className="icon-btn" title="编辑随手记" aria-label="编辑随手记" disabled={saving || !!editing}
              onClick={() => {if (allowDiscard()) compose(entry)}}><Pencil size={14}/></button>
            <button className="icon-btn" title="删除随手记" aria-label="删除随手记" disabled={saving || !!editing}
              onClick={() => remove(entry)}><Trash2 size={14}/></button>
          </div>
        })}
      </div>
    </article>
  </dialog>
}
