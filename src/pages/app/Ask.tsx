import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { MessageSquare, Plus, Trash2 } from 'lucide-react'
import { useWorkspace } from './WorkspaceLayout'
import { deleteChat, getChatRules, listChats } from '../../lib/api'
import type { AiChat, ChatRules } from '../../lib/types'
import { Alert, Button, PageHeader, messageOf } from '../../components/ui'
import { AskRegulars } from '../../components/AskRegulars'
import { shortDate } from '../../lib/format'
import { HelpLink } from '../../components/HelpLink'

/** Ask Regulars: questions about the business in your own words. Chats are saved, private to each person, within the limits in ai_settings. */
export default function Ask() {
  const { workspace } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const chatId = params.get('chat')
  const [chats, setChats] = useState<AiChat[] | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [rules, setRules] = useState<ChatRules | null>(null)
  useEffect(() => { getChatRules().then(setRules).catch(() => setRules(null)) }, [])

  const refresh = useCallback(() => listChats(workspace.id).then(setChats).catch((e) => setError(messageOf(e))), [workspace.id])
  useEffect(() => { refresh() }, [refresh])

  const open = (id: string | null) => { setConfirming(null); setParams(id ? { chat: id } : {}) }

  async function remove(id: string) {
    try {
      await deleteChat(id)
      setChats((c) => c?.filter((x) => x.id !== id) ?? null)
      if (id === chatId) open(null)
    } catch (e) { setError(messageOf(e)) } finally { setConfirming(null) }
  }

  const list = (
    <nav aria-label="Your chats" className="space-y-1">
      {chats?.length === 0 && <p className="px-3 py-2 text-sm text-mute">No saved chats yet. Your questions will be kept here.</p>}
      {chats?.map((c) => (
        <div key={c.id} className={`group flex items-center gap-1 rounded-xl ${c.id === chatId ? 'bg-brand-tint' : 'hover:bg-ink/5'}`}>
          {confirming === c.id ? (
            <div className="flex flex-1 items-center gap-2 px-3 py-2 text-sm">
              <span className="mr-auto font-semibold text-ink">Delete this chat?</span>
              <button type="button" onClick={() => remove(c.id)} className="font-bold text-red-700 hover:underline">Delete</button>
              <button type="button" onClick={() => setConfirming(null)} className="font-bold text-sub hover:underline">Keep</button>
            </div>
          ) : (
            <>
              <button type="button" onClick={() => open(c.id)} aria-current={c.id === chatId ? 'page' : undefined}
                className="min-w-0 flex-1 rounded-xl px-3 py-2 text-left">
                <span className={`block truncate text-sm font-semibold ${c.id === chatId ? 'text-brand' : 'text-ink'}`}>{c.title}</span>
                <span className="block font-mono text-[10px] font-semibold uppercase text-mute">{shortDate(c.updated_at)}</span>
              </button>
              <button type="button" onClick={() => setConfirming(c.id)} aria-label={`Delete chat: ${c.title}`}
                className="mr-1 rounded-lg p-2 text-mute opacity-100 hover:bg-red-50 hover:text-red-700 focus-visible:opacity-100 lg:opacity-0 lg:group-hover:opacity-100">
                <Trash2 size={15} aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      ))}
      {rules && (
        <p className="px-3 pb-1 pt-3 text-xs leading-relaxed text-mute">
          Keeps your {rules.chats} most recent chats{rules.days ? `, for ${rules.days} days after you last use each one` : ''}. Each chat holds {rules.messages / 2} questions.
        </p>
      )}
    </nav>
  )

  return (
    <div>
      <PageHeader eyebrow="// AI assistant" title="Ask" highlight="Regulars" help={<HelpLink topic="ai" label="Ask Regulars" />}
        subtitle="Ask about your customers, deals and tasks in your own words. Each question uses one AI request."
        actions={<Button type="button" onClick={() => open(null)}><Plus size={16} aria-hidden="true" />New chat</Button>} />
      {error && <div className="mb-5"><Alert>{error}</Alert></div>}
      <div className="grid gap-5 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start">
        <aside className="card p-3 max-lg:hidden">
          <h2 className="eyebrow px-3 pb-2 pt-1 text-mute">Your chats</h2>
          {list}
        </aside>
        <details className="card p-3 lg:hidden">
          <summary className="flex cursor-pointer items-center gap-2 px-2 py-1 text-sm font-bold text-ink">
            <MessageSquare size={16} aria-hidden="true" />Your chats ({chats?.length ?? 0})
          </summary>
          <div className="mt-2">{list}</div>
        </details>
        <AskRegulars workspaceId={workspace.id} chatId={chatId} onSaved={(id) => { open(id); refresh() }} onNewChat={() => open(null)} />
      </div>
    </div>
  )
}
