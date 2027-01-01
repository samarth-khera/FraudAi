"""Save a server-verified investigation snapshot and case in one transaction."""
from __future__ import annotations

import hashlib
import json

from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.v2.saved_case_schemas import SaveInvestigationRequest, SaveInvestigationResponse
from app.api.auth import AuthContext, audit_identity_fields
from app.api.v2.dynamic_schemas import DynamicInvestigationResponse
from app.db.models import AccountModel, AuditEventModel, CaseInvestigationSnapshotModel, FraudCaseModel, utc_now
from app.models.domain import Account, AccountRole, CaseLinkage, Transaction, TransactionType
from app.repositories.sql_case_repository import sanitize_actor_id


def fingerprint(req: SaveInvestigationRequest) -> str:
    payload = req.model_dump(mode="json")
    payload["investigation"].pop("ai_explanation", None)
    return hashlib.sha256(json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def existing_case(db: Session, req: SaveInvestigationRequest) -> SaveInvestigationResponse | None:
    key = fingerprint(req)
    case_id = "FS-" + key[:32].upper()
    saved = db.get(CaseInvestigationSnapshotModel, case_id)
    if saved is not None:
        if saved.request_fingerprint != key:
            raise HTTPException(409, detail={"code": "case_conflict", "message": "Case identifier conflict."})
        return SaveInvestigationResponse(case_id=case_id, investigation_digest=saved.investigation_digest, created=False)
    if db.get(FraudCaseModel, case_id) is not None:
        raise HTTPException(409, detail={"code": "case_conflict", "message": "Case identifier already exists."})
    return None


def snapshot_transactions(case_id: str, report_json: str) -> list[Transaction]:
    """Read precisely the captured edges; never consult another case or dataset."""
    report = json.loads(report_json)
    origin = report["investigation"]["trace"]["downstream_seed_transaction_ids"][0]
    rows = []
    for edge in report["investigation"]["trace"]["edges"]:
        channel = edge["channel"]
        kind = TransactionType(channel) if channel in TransactionType._value2member_map_ else (
            TransactionType.ATM_CASH_OUT if channel == "ATM" else TransactionType.OTHER
        )
        rows.append(Transaction(
            transaction_id=edge["transaction_id"], timestamp=edge["timestamp"],
            sender_account_id=edge["origin_account_id"], receiver_account_id=edge["destination_account_id"],
            amount=edge["amount"], currency=edge["currency"], transaction_type=kind,
            case_linkage=CaseLinkage(case_id=case_id, linkage_type="reported_origin") if edge["transaction_id"] == origin else None,
        ))
    return rows


def snapshot_accounts(report_json: str) -> list[Account]:
    report = json.loads(report_json)
    # Names and roles in a case's structural graph stay neutral; model assessments
    # are preserved separately in the immutable report, not as account identity.
    ids = {n["account_id"] for n in report["investigation"]["trace"]["nodes"]}
    return [Account(account_id=aid, label=f"Account {aid}", role=AccountRole.UNKNOWN, is_synthetic=True)
            for aid in sorted(ids)]


def save_case(db: Session, req: SaveInvestigationRequest, report: DynamicInvestigationResponse,
              auth: AuthContext) -> SaveInvestigationResponse:
    if report.investigation_digest != req.expected_digest:
        raise HTTPException(409, detail={"code": "investigation_changed", "message": "The investigation changed. Run it again and review the new report before saving."})
    if not report.dataset.source.is_synthetic or report.dataset.source.real_bank_data:
        raise HTTPException(422, detail={"code": "synthetic_only", "message": "Only synthetic investigation records can be saved."})
    origin = next((e for e in report.investigation.trace.edges
                   if e.transaction_id == req.investigation.reported_transaction_id and
                   e.origin_account_id == req.investigation.account_id), None)
    if origin is None or report.investigation.trace.downstream_seed_transaction_ids != [origin.transaction_id]:
        raise HTTPException(409, detail={"code": "reported_transfer_missing", "message": "The reported transfer was not captured in this trace."})
    key = fingerprint(req)
    case_id = "FS-" + key[:32].upper()
    # Replays return the same saved case, including after a dropped response.
    previous = existing_case(db, req)
    if previous:
        return previous
    raw = report.model_dump_json()
    now = utc_now()
    case = FraudCaseModel(case_id=case_id, reported_origin_transaction_id=origin.transaction_id,
                          reported_amount=float(req.reported_amount), currency=origin.currency,
                          reported_at=now, investigation_status="under_investigation", description=req.description)
    try:
        db.add(case)
        db.flush()
        for account in snapshot_accounts(raw):
            if db.get(AccountModel, account.account_id) is None:
                db.add(AccountModel(account_id=account.account_id, label=account.label, role="unknown", is_synthetic=True))
        db.add(CaseInvestigationSnapshotModel(
            case_id=case_id, request_fingerprint=key, investigation_digest=report.investigation_digest,
            dataset_id=report.dataset.dataset_id, report_json=raw, created_at=now,
        ))
        audit = AuditEventModel(case_id=case_id, action="case_created", performed_by=sanitize_actor_id(req.created_by),
                                entity_type="case", entity_id=case_id, timestamp=now)
        audit.details = {"reported_origin_transaction_id": origin.transaction_id,
                         "reported_amount": float(req.reported_amount), "recorded_transfer_amount": origin.amount,
                         "currency": origin.currency, "investigation_status": "under_investigation",
                         "dataset_id": report.dataset.dataset_id, "investigation_digest": report.investigation_digest,
                         "snapshot_saved": True, **audit_identity_fields(auth)}
        db.add(audit)
        db.commit()
    except IntegrityError:
        db.rollback()
        previous = existing_case(db, req)
        if previous:
            return previous
        raise
    except Exception:
        db.rollback()
        raise
    return SaveInvestigationResponse(case_id=case_id, investigation_digest=report.investigation_digest, created=True)
