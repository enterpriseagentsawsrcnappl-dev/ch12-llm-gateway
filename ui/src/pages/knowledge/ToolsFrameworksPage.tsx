import { TOOLS } from '../../content/tools';
import { Card, PageHeader } from '../../components/ui';

const GROUP_ORDER = ['Backend', 'Data', 'Frontend', 'Testing', 'Delivery'] as const;

export function ToolsFrameworksPage() {
  return (
    <>
      <PageHeader
        eyebrow="Knowledge Base"
        title="Tools & Frameworks"
        subtitle={`${TOOLS.length} tools, libraries and services this project uses, with the version and the role each plays.`}
      />
      {GROUP_ORDER.map((group, gi) => {
        const items = TOOLS.filter((t) => t.group === group);
        if (items.length === 0) return null;
        return (
          <section key={group} aria-label={`${group} tools`} style={{ marginBottom: 12 }}>
            <h2 className="letter-head" style={{ position: 'static' }}>{group} <span className="small muted">({items.length})</span></h2>
            <div className="grid grid-3">
              {items.map((t, i) => (
                <Card key={t.name} delay={Math.min(gi * 60 + i * 30, 500)} className="tool-card">
                  <div className="row spread">
                    <strong>{t.name}</strong>
                    <span className="chip">{t.version}</span>
                  </div>
                  <p className="small">{t.role}</p>
                  <p className="small muted">Source: <code>{t.source}</code></p>
                </Card>
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}
