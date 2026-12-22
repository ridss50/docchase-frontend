'use client';
import type { TemplateDetail } from '@docchase/types';
import { templateSchema } from '@docchase/validation';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader, Panel } from '@/components/common/page';
import { Load } from '@/components/common/states';
import { Field } from '@/components/forms/field';
import { ReminderOffsets } from '@/components/forms/reminder-offsets';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { PortalPreview } from '@/features/portal/portal-preview';
import { ChecklistEditor, checklistProblem, fromEditor, newItem, newSection, toEditor } from '@/features/requests/checklist-editor';
import { useAction, useApi } from '@/hooks/use-api';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';

export function TemplateEditor({ id }: { id: string }) {
  const query = useApi<TemplateDetail>(id === 'new' ? null : `/request-templates/${id}`);
  return id === 'new' ? <Editor /> : <Load query={query}>{(t) => <Editor key={t.updatedAt} template={t} />}</Load>;
}
function Editor({ template }: { template?: TemplateDetail }) {
  const { can } = useSession(); const router = useRouter(); const [preview, setPreview] = useState(false); const [error, setError] = useState<string | null>(null); const manage = can('templates.manage');
  const [t, setT] = useState({ name: template?.name ?? '', description: template?.description ?? '', instructions: template?.instructions ?? '', defaultDueDays: template?.defaultDueDays ?? 7, reminderOffsets: template?.reminderOffsets ?? [-3, -1, 0, 2, 5, 10] }); const [sections, setSections] = useState(() => (template ? toEditor(template.sections, false) : [{ ...newSection(), items: [newItem()] }]));
  const set = (p: Partial<typeof t>): void => setT((x) => ({ ...x, ...p }));
  const save = useAction(() => { const body = { ...t, sections: fromEditor(sections) }; return template ? api.put<{ id: string }>(`/request-templates/${template.id}`, body) : api.post<{ id: string }>('/request-templates', body); }, { success: 'Template saved', onSuccess: () => router.push('/templates'), onError: (e) => { setError(e.message); return true; } });
  const submit = (): void => { const parsed = templateSchema.safeParse({ ...t, sections: fromEditor(sections) }); const p = checklistProblem(sections) ?? (parsed.success ? null : (parsed.error.issues[0]?.message ?? 'Check the form')); setError(p); if (!p) save.mutate(); };
  return (
    <>
      <PageHeader crumbs={[{ label: 'Request templates', href: '/templates' }]} title={template ? template.name : 'New template'} actions={<><Button variant="outline" onClick={() => setPreview(true)}>Preview</Button>{manage && <Button disabled={save.isPending} onClick={submit}>{save.isPending ? 'Saving…' : 'Save template'}</Button>}</>} />
      {error && <p role="alert" className="mb-4 rounded-md bg-destructive/10 px-3 py-2 text-destructive">{error}</p>}
      <fieldset disabled={!manage} className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Panel title="Checklist" description={template ? 'Requests that were already sent keep their own checklist.' : undefined}><ChecklistEditor value={sections} onChange={setSections} /></Panel>
        <Panel title="Settings"><div className="space-y-4"><Field label="Template name"><Input value={t.name} onChange={(e) => set({ name: e.target.value })} /></Field><Field label="Description" optional><Textarea rows={2} value={t.description} onChange={(e) => set({ description: e.target.value })} /></Field><Field label="Instructions for the client" optional><Textarea rows={3} value={t.instructions} onChange={(e) => set({ instructions: e.target.value })} /></Field><Field label="Days until the deadline"><Input type="number" min={0} max={365} value={t.defaultDueDays} onChange={(e) => set({ defaultDueDays: Number(e.target.value) })} /></Field><div><p className="mb-1.5 font-medium">Reminders</p><ReminderOffsets value={t.reminderOffsets} onChange={(reminderOffsets) => set({ reminderOffsets })} /></div></div></Panel>
      </fieldset>
      <Dialog open={preview} onOpenChange={setPreview}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>What the client sees</DialogTitle><DialogDescription>Dates are filled in when you create a request.</DialogDescription></DialogHeader><PortalPreview title={t.name} description={t.description} instructions={t.instructions} sections={sections} /></DialogContent></Dialog>
    </>
  );
}
