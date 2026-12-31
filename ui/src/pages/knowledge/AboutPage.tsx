import { ABOUT } from '../../content/about';
import { Card, PageHeader, StatusPill } from '../../components/ui';

export function AboutPage() {
  const met = ABOUT.criteria.filter((c) => c.status === 'Met offline').length;

  return (
    <>
      <PageHeader eyebrow="Knowledge Base" title="About this Project" subtitle={ABOUT.chapter} />

      <div className="grid grid-3" style={{ marginBottom: 16 }}>
        <Card className="kpi" title="PRD" delay={0}>
          <p className="kpi-label">{ABOUT.prdId}</p>
          <code className="small">{ABOUT.prdPath}</code>
        </Card>
        <Card className="kpi" title="Criteria met offline" delay={60}>
          <div className="kpi-value">{met} of {ABOUT.criteria.length}</div>
          <p className="kpi-hint">Each has a named offline test</p>
        </Card>
        <Card className="kpi" title="Scope" delay={120}>
          <p className="kpi-label">Synthetic data only</p>
          <p className="kpi-hint">Two demo tenants; no AWS calls in tests</p>
        </Card>
      </div>

      <Card title="Purpose" delay={160}>
        <p>{ABOUT.purpose}</p>
      </Card>

      <div className="grid grid-2" style={{ marginTop: 16 }}>
        <Card title="What is implemented" delay={200}>
          <ul className="check-list">
            {ABOUT.implemented.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </Card>
        <Card title="What is not exercised" delay={240} aside={<span className="small muted">quoted from README</span>}>
          <ul className="check-list is-open">
            {ABOUT.notExercised.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </Card>
      </div>

      <Card title="PRD acceptance criteria" delay={280} aside={<span className="small muted">status per criterion</span>}>
        <ul className="criteria-list">
          {ABOUT.criteria.map((c, i) => (
            <li key={c.criterion} className="criteria-item enter" style={{ animationDelay: `${300 + i * 60}ms` }}>
              <div className="row spread">
                <span>{c.criterion}</span>
                <StatusPill status={c.status === 'Met offline' ? 'PASS' : 'pending'} label={c.status} />
              </div>
              <code className="small muted">{c.evidence}</code>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
