import { describeError } from '../lib/errors';
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CaseView } from '../components/investigation/CaseView';
import { ErrorState, LoadingState } from '../components/ui/StateViews';
import { api } from '../services/api';
import { DynamicReport } from '../types/dynamic';

export function SavedInvestigationPage() {
  const { caseId = '' } = useParams();
  const [state, setState] = useState<{ caseId: string; report?: DynamicReport; error?: string } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    api.getCaseInvestigationSnapshot(caseId, controller.signal)
      .then(report => { if (!controller.signal.aborted) setState({ caseId, report }); })
      .catch(err => { if (!controller.signal.aborted) setState({ caseId, error: describeError(err, 'The saved report could not be loaded. Try again.') }); });
    return () => controller.abort();
  }, [caseId]);
  if (!state || state.caseId !== caseId) return <LoadingState label="Loading saved investigation…" />;
  if (!state.report) return <div className="space-y-4"><ErrorState title="Saved report unavailable" message={state.error ?? 'No saved report found.'} /><Link className="btn-secondary" to={`/cases/${encodeURIComponent(caseId)}`}>Back to case</Link></div>;
  return <CaseView key={caseId} savedCaseId={caseId} report={state.report.investigation} intel={state.report} explanation={null} />;
}
