import { useWorkspace } from './WorkspaceLayout'
import { PageHeader } from '../../components/ui'
import { AskRegulars } from '../../components/AskRegulars'
import { CallToday } from '../../components/AiAssist'

/** Ask AI: questions about the business in your own words, on a page of its own so Home stays a quick glance. */
export default function Ask() {
  const { workspace } = useWorkspace()
  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="// Ask AI" title="Ask" highlight="Regulars"
        subtitle="Ask about your customers, deals and tasks in your own words. Each question uses one AI request." />
      <AskRegulars workspaceId={workspace.id} standalone />
      <CallToday workspaceId={workspace.id} />
    </div>
  )
}
