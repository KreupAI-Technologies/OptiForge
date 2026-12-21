import { BadRequestException } from '@nestjs/common';
import {
  assertChangeStep,
  assertProblemStep,
} from '../../../src/modules/support/services/itil-lifecycle.service';

describe('ITIL change lifecycle', () => {
  const ok = (status: string, step: string) =>
    expect(() => assertChangeStep(status, step)).not.toThrow();
  const no = (status: string, step: string) =>
    expect(() => assertChangeStep(status, step)).toThrow(BadRequestException);

  it('goes draft → submitted → scheduled → implementing → review → closed', () => {
    ok('draft', 'submit');
    ok('submitted', 'approve');
    ok('scheduled', 'start');
    ok('implementing', 'complete');
    ok('review', 'review');
  });

  it('cannot skip approval or restart finished work', () => {
    no('draft', 'approve');
    no('draft', 'start');
    no('submitted', 'start');
    no('closed', 'start');
    no('review', 'complete');
    no('closed', 'cancel');
    no('cancelled', 'cancel');
  });

  it('holds and resumes', () => {
    ok('scheduled', 'hold');
    ok('implementing', 'hold');
    ok('on_hold', 'start');
    no('on_hold', 'hold');
  });

  it('lets a rejected change be revised and resubmitted', () => {
    ok('submitted', 'reject');
    ok('rejected', 'edit');
    ok('rejected', 'submit');
    no('implementing', 'edit');
  });
});

describe('ITIL problem lifecycle', () => {
  it('starts RCA only on new problems and resolves after a root cause', () => {
    expect(() => assertProblemStep('logged', 'rca')).not.toThrow();
    expect(() => assertProblemStep('investigating', 'rca')).toThrow(BadRequestException);
    expect(() => assertProblemStep('investigating', 'rootCause')).not.toThrow();
    expect(() => assertProblemStep('known_error', 'resolve')).not.toThrow();
    expect(() => assertProblemStep('logged', 'resolve')).toThrow(BadRequestException);
    expect(() => assertProblemStep('resolved', 'close')).not.toThrow();
  });
});
