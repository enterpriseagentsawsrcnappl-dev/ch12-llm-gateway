import { useState } from 'react';
import { CODE_LAYOUT, REQUEST_FLOW } from '../../content/codeExplainer';
import { Card, PageHeader, TabBar } from '../../components/ui';

type Tab = 'layout' | 'flow';

export function CodeExplainerPage() {
  const [tab, setTab] = useState<Tab>('layout');

  return (
    <>
      <PageHeader eyebrow="Knowledge Base" title="Code explainer" subtitle="How the repository is laid out, file by file, and how one request moves through the code. Excerpts are copied from the real files." />
      <TabBar
        label="Code explainer sections"
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'layout', label: 'File layout' },
          { id: 'flow', label: 'Request flow' },
        ]}
      />

      {tab === 'layout' && (
        <div className="stack" style={{ marginTop: 16 }} role="tabpanel" aria-label="File layout">
          {CODE_LAYOUT.map((f, i) => (
            <Card key={f.file} delay={Math.min(i * 40, 400)} title={<code>{f.file}</code>}>
              <p className="small">{f.role}</p>
              {f.excerpts.map((line) => (
                <pre key={line} className="code-block">{line}</pre>
              ))}
            </Card>
          ))}
        </div>
      )}

      {tab === 'flow' && (
        <ol className="flow-steps" style={{ marginTop: 16 }} role="tabpanel" aria-label="Request flow">
          {REQUEST_FLOW.map((s, i) => (
            <li key={s.title} className="flow-step enter" style={{ animationDelay: `${i * 80}ms` }}>
              <span className="flow-num" aria-hidden="true">{i + 1}</span>
              <div>
                <strong>{s.title}</strong>
                <p className="small">{s.note}</p>
                <p className="small muted"><code>{s.file}</code></p>
                {s.excerpts.map((line) => (
                  <pre key={line} className="code-block">{line}</pre>
                ))}
              </div>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
