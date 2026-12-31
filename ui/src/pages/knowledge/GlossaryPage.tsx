import { useMemo, useState } from 'react';
import { GLOSSARY } from '../../content/glossary';
import { Card, EmptyState, PageHeader } from '../../components/ui';

export function GlossaryPage() {
  const [query, setQuery] = useState('');
  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return GLOSSARY;
    return GLOSSARY.filter((g) => `${g.term} ${g.definition} ${g.location}`.toLowerCase().includes(q));
  }, [query]);

  return (
    <>
      <PageHeader
        eyebrow="Knowledge Base"
        title="Term glossary"
        subtitle={`${GLOSSARY.length} terms from this project, each with where it lives in the code.`}
      />
      <div className="search-box" style={{ maxWidth: 420, marginBottom: 16 }}>
        <label htmlFor="glossary-search" className="sr-only">Search terms</label>
        <input id="glossary-search" type="search" placeholder="Search terms, definitions or files" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {items.length === 0 && <EmptyState title="No matching terms" text="Clear the search to see every term." icon="glossary" />}
      <div className="grid grid-2">
        {items.map((g, i) => (
          <Card key={g.term} delay={Math.min(i * 30, 400)} className="glossary-card">
            <h3>{g.term}</h3>
            <p className="small">{g.definition}</p>
            <p className="small muted">Where: <code>{g.location}</code></p>
          </Card>
        ))}
      </div>
    </>
  );
}
