'use client';

import React from 'react';
import { ExitStage, STAGE_LABEL } from '@/services/hr-exits.service';
import { TONE } from '../recruitment/ui';

const TONE_BY_STAGE: Record<ExitStage, string> = {
  submitted: 'Pending Approval',
  early_release_requested: 'Pending Approval',
  accepted: 'Open',
  clearance: 'Interview',
  settlement: 'Offer',
  ready_to_exit: 'Accepted',
  exited: 'Filled',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

export function StageBadge({ stage }: { stage: ExitStage }) {
  return <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${TONE[TONE_BY_STAGE[stage]]}`}>{STAGE_LABEL[stage]}</span>;
}

