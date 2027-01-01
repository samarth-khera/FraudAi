import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SaveCasePanel } from '../components/investigation/SaveCasePanel';
import { api } from '../services/api';
import { v2Api } from '../services/v2Api';
import { DynamicReport } from '../types/dynamic';
import fixture from './fixtures/dynamic.json';

vi.mock('../services/api', () => ({ api: { getHealth: vi.fn() } }));
vi.mock('../services/v2Api', () => ({ v2Api: { saveInvestigationCase: vi.fn() } }));
const report = fixture as unknown as DynamicReport;
const edge = report.investigation.trace.edges[0];
const request = { account_id: edge.origin_account_id, dataset_id: 'demo-ledger' as const, reported_transaction_id: edge.transaction_id };
const renderPanel = () => render(<MemoryRouter><SaveCasePanel request={request} report={report} /></MemoryRouter>);

describe('Save case', () => {
  beforeEach(() => { vi.resetAllMocks(); localStorage.clear(); });
  it('prevents browser writes on the public server', async () => {
    vi.mocked(api.getHealth).mockResolvedValue({ status: 'ok', service: 'test', phase: 'test', write_access: 'disabled_no_key_configured' });
    renderPanel();
    expect(await screen.findByText(/read-only browser session/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save case' })).not.toBeInTheDocument();
  });
  it('sends only the reviewed request digest and complaint, then links to the saved case', async () => {
    vi.mocked(api.getHealth).mockResolvedValue({ status: 'ok', service: 'test', phase: 'test', write_access: 'open_local_development' });
    vi.mocked(v2Api.saveInvestigationCase).mockResolvedValue({ case_id: 'FS-TEST', investigation_digest: report.investigation_digest, created: true });
    renderPanel();
    fireEvent.change(await screen.findByLabelText(/Reviewer/), { target: { value: 'Analyst 1' } });
    fireEvent.change(screen.getByLabelText(/Complaint description/), { target: { value: 'Synthetic complaint' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save case' }));
    await waitFor(() => expect(v2Api.saveInvestigationCase).toHaveBeenCalledWith({
      investigation: request, expected_digest: report.investigation_digest, reported_amount: edge.amount,
      description: 'Synthetic complaint', created_by: 'Analyst 1',
    }));
    expect(await screen.findByRole('link', { name: 'Open saved case' })).toHaveAttribute('href', '/cases/FS-TEST');
  });
});
