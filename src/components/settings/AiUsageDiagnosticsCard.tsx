import React, { useState, useEffect } from 'react';
import { Button } from '../common/Button';
import { ipoService } from '../../features/ipo-tracker/services/ipoService';
import toast from 'react-hot-toast';

export const AiUsageDiagnosticsCard: React.FC = () => {
  const [usage, setUsage] = useState<Awaited<ReturnType<typeof ipoService.getAiUsage>> | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isTesting, setIsTesting] = useState(false);
  const [testResults, setTestResults] = useState<{ model: string; ok: boolean; timeMs: number; message: string }[] | null>(null);

  const loadUsage = async () => {
    setIsLoading(true);
    try {
      const res = await ipoService.getAiUsage();
      setUsage(res);
    } catch {
      // ignore if unavailable
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadUsage();
  }, []);

  const handleTestConnection = async () => {
    if (!window.confirm('This sends 1 minimal test call per configured Gemini model and uses 1 request per model from your free daily quota. Continue?')) {
      return;
    }
    setIsTesting(true);
    setTestResults(null);
    try {
      const res = await ipoService.testAiConnection();
      setTestResults(res.results);
      await loadUsage();
      toast.success('AI connection check finished');
    } catch (err: any) {
      toast.error(err.message || 'Connection test failed');
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      {isLoading ? (
        <span style={{ fontSize: '0.85rem', color: 'var(--color-on-surface-muted)' }}>Loading AI usage...</span>
      ) : !usage ? (
        <span style={{ fontSize: '0.85rem', color: 'var(--color-on-surface-muted)' }}>AI usage stats unavailable.</span>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.6rem' }}>
            <div style={{ padding: '0.65rem 0.85rem', borderRadius: '8px', background: 'var(--color-surface-container-low)' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--color-on-surface-muted)', fontWeight: 700 }}>YOUR READS TODAY</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 800 }}>
                {usage.todayUsedByUser} / {usage.dailyLimitPerUser}
              </div>
            </div>
            <div style={{ padding: '0.65rem 0.85rem', borderRadius: '8px', background: 'var(--color-surface-container-low)' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--color-on-surface-muted)', fontWeight: 700 }}>APP TOTAL TODAY</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 800 }}>{usage.totalAppToday}</div>
            </div>
            <div style={{ padding: '0.65rem 0.85rem', borderRadius: '8px', background: 'var(--color-surface-container-low)' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--color-on-surface-muted)', fontWeight: 700 }}>MODEL CHAIN</div>
              <div style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                {usage.models.chain?.length ? usage.models.chain.join(' → ') : `${usage.models.primary} → ${usage.models.fallback}`}
              </div>
            </div>
          </div>

          {usage.circuitBreaker &&
            Object.entries(usage.circuitBreaker).some(([, st]) => st.coolingDown) && (
              <div style={{ fontSize: '0.78rem', color: '#b45309', fontWeight: 600 }}>
                Cooldown active:{' '}
                {Object.entries(usage.circuitBreaker)
                  .filter(([, st]) => st.coolingDown)
                  .map(([m, st]) => `${m} (${st.cooldownRemainingSec}s left)`)
                  .join(', ')}
              </div>
            )}

          {Object.keys(usage.byModel || {}).length > 0 && (
            <div style={{ fontSize: '0.8rem', color: 'var(--color-on-surface-variant)' }}>
              Requests per model today:{' '}
              {Object.entries(usage.byModel)
                .map(([m, c]) => `${m}: ${c}`)
                .join(' • ')}
            </div>
          )}

          {usage.lastError && (
            <div style={{ padding: '0.6rem 0.8rem', borderRadius: '8px', background: 'rgba(220,38,38,0.08)', color: 'var(--color-error)', fontSize: '0.8rem' }}>
              <strong>Last error ({usage.lastError.model}):</strong> [{usage.lastError.quotaName}] {usage.lastError.message}{' '}
              {usage.lastError.retryAfter ? `(Retry: ${usage.lastError.retryAfter})` : ''}
            </div>
          )}

          {testResults && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.82rem' }}>
              {testResults.map((r) => (
                <div key={r.model} style={{ color: r.ok ? 'var(--color-secondary)' : 'var(--color-error)', fontWeight: 600 }}>
                  {r.ok ? '✓' : '✕'} {r.model} ({r.timeMs}ms): {r.message}
                </div>
              ))}
            </div>
          )}

          <div>
            <Button type="button" variant="outline" onClick={handleTestConnection} disabled={isTesting}>
              {isTesting ? 'Testing connection...' : 'Test connection'}
            </Button>
          </div>
        </>
      )}
    </div>
  );
};
