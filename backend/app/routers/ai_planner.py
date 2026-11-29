from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.ai_planner import AiPlanGenerateRequest, AiPlanGenerateResponse
from app.services import ai_planner as ai_planner_service

router = APIRouter(prefix="/api/ai-planner", tags=["ai-planner"])


@router.post("/generate", response_model=AiPlanGenerateResponse)
def generate_ai_plan(
    payload: AiPlanGenerateRequest,
    db: Session = Depends(get_db),
) -> AiPlanGenerateResponse:
    """Generate AI meal plan suggestions for preview before applying to the calendar."""
    return ai_planner_service.generate_plan_preview(db, payload)
