import { useState, type FormEvent, type ReactNode } from 'react';
import { api, formatApiError } from '../../api/client';
import { useTenant } from '../../api/tenant';
import type { CallOut, Classification, CompletionOut, ProfileOut, ReadyOut, TenantUsageOut } from '../../api/types';
import { BarRow, Card, CountUp, EmptyState, ErrorBanner, PageHeader, Skeleton, StatusPill } from '../../components/ui';
import { GatewayFlow } from '../../components/GatewayFlow';
import { Icon } from '../../components/icons';
import { useAsync } from '../../hooks/useAsync';

const SYNTHETIC_PROMPT = 'Summarise the approved retention policy for customer records (synthetic).';

export function OverviewPage() {
  const { tenantId } = useTenant();
  const live = useAsync(() => api<{ status: string }>('/health/live'), []);
  const ready = useAsync(() => api<ReadyOut>('/health/ready'), []);
  const usage = useAsync(() => api<TenantUsageOut>('/v1/usage', { tenant: tenantId }), [tenantId]);
  const calls = useAsync(() => api<CallOut[]>('/v1/calls', { tenant: tenantId }), [tenantId]);
  const profiles = useAsync(() => api<ProfileOut[]>('/v1/routing/profiles'), []);

  const enabledProfiles = profiles.data?.filter((p) => p.enabled).length ?? 0;
  const refusals = calls.data?.filter((c) => c.outcome !== 'ok').length ?? 0;
  const fallbacks = calls.data?.filter((c) => c.fallback_used === true).length ?? 0;

  return (
    <>
      <PageHeader
        eyebrow="Gateway"
        title="Overview"
        subtitle="One endpoint for every model call. The gateway picks a model profile from the data classification, retries transient failures, falls back to the offline model and flags it, and enforces token budgets."
        actions={
          <>
            <a className="btn btn-primary" href="/docs" target="_blank" rel="noreferrer">
              <Icon name="external" size={16} /> Swagger UI
            </a>
          </>
        }
      />

      <div className="grid grid-4" style={{ marginBottom: 16 }}>
        <StatusCard title="Liveness" label="GET /health/live">
          {live.loading && !live.data ? <Skeleton lines={1} /> : live.error ? <ErrorBanner error={live.error} /> : <StatusPill status="ok" label={live.data?.status ?? 'ok'} />}
        </StatusCard>
        <StatusCard title="Readiness" label="GET /health/ready">
          {ready.loading && !ready.data ? <Skeleton lines={1} /> : ready.error ? <ErrorBanner error={ready.error} /> : (
            <div className="stack">
              <StatusPill status={ready.data?.status ?? 'ok'} label={`provider ${ready.data?.model_provider ?? '-'}`} />
              <span className="small muted">store {ready.data?.store ?? '-'}</span>
            </div>
          )}
        </StatusCard>
        <StatusCard title="Enabled profiles" label="GET /v1/routing/profiles">
          {profiles.loading && !profiles.data ? <Skeleton lines={1} /> : profiles.error ? <ErrorBanner error={profiles.error} /> : (
            <div className="kpi-value"><CountUp value={enabledProfiles} /> <span className="small muted">of {profiles.data?.length ?? 0}</span></div>
          )}
        </StatusCard>
        <StatusCard title="Audit rows" label={`GET /v1/calls for ${tenantId}`}>
          {calls.loading && !calls.data ? <Skeleton lines={1} /> : calls.error ? <ErrorBanner error={calls.error} /> : (
            <div className="kpi-value">
              <CountUp value={calls.data?.length ?? 0} />
              <span className="small muted"> {refusals} refused · {fallbacks} fallback</span>
            </div>
          )}
        </StatusCard>
      </div>

      <Card title="How one call flows" delay={60}>
        <GatewayFlow />
      </Card>

      <div className="grid grid-2" style={{ marginTop: 16 }}>
        <Card title="Token budget" delay={120} aside={<span className="small muted">{tenantId}</span>}>
          {usage.loading && !usage.data ? <Skeleton lines={2} /> : usage.error ? <ErrorBanner error={usage.error} onRetry={usage.reload} /> : usage.data ? (
            <>
              <BarRow label="Tokens used" value={usage.data.tokens_used} max={usage.data.token_budget} display={`${usage.data.tokens_used.toLocaleString()} of ${usage.data.token_budget.toLocaleString()}`} />
              <p className="small muted">{usage.data.name} · {usage.data.tokens_remaining.toLocaleString()} tokens remaining</p>
            </>
          ) : null}
        </Card>

        <Card title="Model profiles" delay={160}>
          {profiles.loading && !profiles.data ? <Skeleton lines={3} /> : profiles.error ? <ErrorBanner error={profiles.error} onRetry={profiles.reload} /> : profiles.data && profiles.data.length === 0 ? (
            <EmptyState title="No profiles" text="The gateway has no model profiles configured." icon="agents" />
          ) : (
            <ul className="profile-grid">
              {profiles.data?.map((p) => (
                <li key={p.name} className={`profile-card ${p.enabled ? 'is-on' : 'is-off'}`}>
                  <div className="row spread">
                    <strong>{p.name}</strong>
                    <StatusPill status={p.enabled ? 'enabled' : 'disabled'} label={p.enabled ? 'enabled' : 'disabled'} />
                  </div>
                  <span className="small muted">{p.provider} · {p.model_id}</span>
                  <div className="chip-row" aria-label={`Approved for ${p.name}`}>
                    {p.approved_for.map((c) => <span key={c} className="chip">{c}</span>)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <TryItCard />
    </>
  );
}

function StatusCard({ title, label, children }: { title: string; label: string; children: ReactNode }) {
  return (
    <Card className="kpi" title={title} delay={0}>
      <p className="kpi-label">{label}</p>
      {children}
    </Card>
  );
}

function TryItCard() {
  const { tenantId } = useTenant();
  const [classification, setClassification] = useState<Classification>('internal');
  const [prompt, setPrompt] = useState(SYNTHETIC_PROMPT);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CompletionOut | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const out = await api<CompletionOut>('/v1/completions', {
        method: 'POST',
        tenant: tenantId,
        body: { prompt, classification, max_output_tokens: 128, purpose: 'overview-demo' },
      });
      setResult(out);
    } catch (err) {
      setResult(null);
      setError(formatApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Send a synthetic prompt" delay={200} aside={<span className="small muted">POST /v1/completions</span>}>
      <form className="stack" onSubmit={submit} aria-label="Send a prompt through the gateway">
        <label className="stack">
          <span className="small">Prompt (synthetic text only)</span>
          <textarea rows={2} value={prompt} maxLength={8000} onChange={(e) => setPrompt(e.target.value)} />
        </label>
        <div className="row">
          <label className="small" htmlFor="classification-select">Classification</label>
          <select id="classification-select" value={classification} onChange={(e) => setClassification(e.target.value as Classification)}>
            <option value="public">public</option>
            <option value="internal">internal</option>
            <option value="confidential">confidential</option>
          </select>
          <button type="submit" className="btn btn-primary" disabled={busy || prompt.trim() === ''}>
            <Icon name="send" size={16} /> {busy ? 'Sending...' : 'Send'}
          </button>
        </div>
      </form>
      {error && <div className="banner banner-bad" role="alert" style={{ marginTop: 12 }}>{error}</div>}
      {result && (
        <div className="result-grid enter" style={{ marginTop: 12 }} data-testid="completion-result">
          <div className="kpi"><p className="kpi-label">Answered by</p><strong>{result.model_profile}</strong><span className="small muted">{result.provider} · {result.model_id}</span></div>
          <div className="kpi"><p className="kpi-label">Fallback used</p><StatusPill status={result.fallback_used ? 'pending' : 'ok'} label={result.fallback_used ? 'yes, flagged' : 'no'} /></div>
          <div className="kpi"><p className="kpi-label">Attempts</p><strong>{result.attempts}</strong></div>
          <div className="kpi"><p className="kpi-label">Tokens</p><strong>{result.usage.total_tokens}</strong><span className="small muted">{result.usage.prompt_tokens} in · {result.usage.completion_tokens} out</span></div>
          <p className="small" style={{ gridColumn: '1 / -1' }}>{result.text}</p>
        </div>
      )}
    </Card>
  );
}

