import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api';
import { v2Api } from '../../services/v2Api';
import { DynamicInvestigationRequest, DynamicReport } from '../../types/dynamic';
import { readReviewer, rememberReviewer, reviewerProblem } from '../../lib/reviewer';

export function SaveCasePanel({ request, report }: { request: DynamicInvestigationRequest; report: DynamicReport }) {
  const origin = report.investigation.trace.edges.find(e => e.transaction_id === request.reported_transaction_id);
  const [allowed, setAllowed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [amount, setAmount] = useState(String(origin?.amount ?? ''));
  const [description, setDescription] = useState('');
  const [reviewer, setReviewer] = useState(readReviewer);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [caseId, setCaseId] = useState('');
  useEffect(() => {
    let active = true;
    api.getHealth().then(h => { if (active) setAllowed(h.write_access === 'open_local_development'); })
      .catch(() => {}).finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, []);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !allowed || !origin || caseId) return;
    const issue = reviewerProblem(reviewer);
    const value = Number(amount);
    if (issue || !description.trim() || !Number.isFinite(value) || value <= 0 || value > 1e9) {
      setError(issue || 'Enter a description and a valid positive reported amount.'); return;
    }
    setBusy(true); setError('');
    try {
      const result = await v2Api.saveInvestigationCase({ investigation: request, expected_digest: report.investigation_digest,
        reported_amount: value, description: description.trim(), created_by: reviewer.trim() });
      rememberReviewer(reviewer.trim()); setCaseId(result.case_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the case. Try again.');
    } finally { setBusy(false); }
  };
  if (!origin) return null;
  return <section className="panel p-4 space-y-3" data-print-hide>
    <h2 className="card-title">Save investigation as a case</h2>
    {caseId ? <Link className="btn-secondary" to={`/cases/${encodeURIComponent(caseId)}`}>Open saved case</Link> :
      checking ? <p className="text-sm text-mute">Checking write access…</p> :
      !allowed ? <p className="text-sm text-mute">Case saving is unavailable in this read-only browser session.</p> :
      <form onSubmit={save} className="space-y-3">
        <p className="text-sm text-mute">Save a verified evidence snapshot of the reported synthetic transfer. The report is not proof of fraud. Do not enter real bank or personal information.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">Reported amount ({origin.currency})<input className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm" type="number" min="0.01" max="1000000000" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} required disabled={busy} /></label>
          <label className="text-sm">Reviewer (self-reported)<input className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm" value={reviewer} maxLength={100} onChange={e => setReviewer(e.target.value)} required disabled={busy} /></label>
        </div>
        <label className="block text-sm">Complaint description<textarea className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm" value={description} maxLength={5000} onChange={e => setDescription(e.target.value)} required disabled={busy} /></label>
        {error && <p role="alert" className="text-sm text-warn">{error}</p>}
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Verifying and saving…' : 'Save case'}</button>
      </form>}
  </section>;
}
