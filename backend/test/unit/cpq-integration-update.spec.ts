import { CPQSettingsService } from '../../src/modules/cpq/services/cpq-settings.service';

describe('CPQSettingsService.updateIntegration', () => {
  const stored = {
    id: 'i1',
    companyId: 'c1',
    configuration: {
      apiUrl: 'https://old.example.com',
      webhookUrl: 'https://hook.example.com',
      apiKey: 'secret',
      priceListId: 'DEALER-2026',
    },
  };
  const update = async (configuration: Record<string, unknown>) => {
    const repo = {
      findOne: async () => structuredClone(stored),
      save: async (x: unknown) => x,
    };
    const service = new CPQSettingsService({} as any, repo as any, {} as any);
    return (await service.updateIntegration('c1', 'i1', { configuration } as any))
      .configuration as Record<string, unknown>;
  };

  it('keeps settings the form does not show and secrets left blank', async () => {
    expect(await update({ apiUrl: 'https://new.example.com', apiKey: '' })).toEqual({
      ...stored.configuration,
      apiUrl: 'https://new.example.com',
    });
  });

  it('clears a setting the user emptied', async () => {
    expect(await update({ webhookUrl: '' })).not.toHaveProperty('webhookUrl');
  });
});
