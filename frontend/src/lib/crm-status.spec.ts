import { fromStageConfig, toStageConfig } from './crm-status';

const won = {
  name: 'Won',
  category: 'opportunity',
  type: 'won',
  color: '#10B981',
  description: 'Order received',
  order: '5',
  isActive: true,
};

describe('CRM status form', () => {
  it('reads back what it saves', () => {
    expect(toStageConfig(won)).toMatchObject({
      pipelineType: 'sales',
      isWon: true,
      isLost: false,
      orderIndex: 5,
    });
    expect(fromStageConfig(toStageConfig(won))).toEqual(won);
  });

  it('leaves the order alone when none is typed', () => {
    expect(toStageConfig({ ...won, order: '' })).not.toHaveProperty('orderIndex');
  });
});
