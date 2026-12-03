import { beforeEach, describe, expect, it, vi } from 'vitest';
import { updateGroupBodySchema } from '../../src/modules/task-groups/task-groups.schemas.js';

const mock = vi.hoisted(() => ({ query: vi.fn(), inputs: [] as Array<[string, unknown]> }));
vi.mock('../../src/database/sql.js', () => ({
  getDatabasePool: vi.fn(),
  sql: { Int: 'Int', BigInt: 'BigInt', NVarChar: () => 'NVarChar', VarChar: () => 'VarChar' },
}));
vi.mock('../../src/database/transaction.js', () => ({
  withTransaction: async (callback: (tx: unknown) => Promise<unknown>) => callback({ request: () => ({
    input(name: string, _type: unknown, value: unknown) { mock.inputs.push([name, value]); return this; },
    query: (query: string) => mock.query(query),
  }) }),
}));
import { taskGroupsService } from '../../src/modules/task-groups/task-groups.service.js';

beforeEach(() => { mock.query.mockReset(); mock.inputs.length = 0; });
function ownedGroup() {
  mock.query.mockResolvedValueOnce({ recordset: [{ id: 5 }] })
    .mockResolvedValueOnce({ recordset: [{ id: 2, listId: 5, parentGroupId: null, name: 'IT', displayOrder: 1, color: '#098B70' }] })
    .mockResolvedValueOnce({ recordset: [] });
}

describe('group color update', () => {
  it('accepts normalized hex and null, rejects other formats', () => {
    expect(updateGroupBodySchema.parse({ color: '#a1b2c3' })).toEqual({ color: '#A1B2C3' });
    expect(updateGroupBodySchema.parse({ color: null })).toEqual({ color: null });
    for (const color of ['red', '#123', '#12345678', '#12345z', 'url(x)', '#123456\n']) {
      expect(updateGroupBodySchema.safeParse({ color }).success).toBe(false);
    }
  });
  it('persists only the group override, preserves it for unrelated edits and permits reset', async () => {
    for (const [input, expected] of [[{ color: '#8562BD' }, '#8562BD'], [{ name: 'Renamed' }, '#098B70'], [{ color: null }, null]] as const) {
      mock.query.mockReset(); mock.inputs.length = 0; ownedGroup();
      await taskGroupsService.update(9, 5, 2, input);
      expect(mock.inputs).toContainEqual(['color', expected]);
      expect(mock.query.mock.calls[2]?.[0]).toContain('WHERE id=@id AND list_id=@list AND owner_user_id=@owner');
      expect(mock.query).toHaveBeenCalledTimes(3);
    }
  });
  it('rejects access to a list not owned by the authenticated user before writing anything', async () => {
    mock.query.mockResolvedValueOnce({ recordset: [] });
    await expect(taskGroupsService.update(9, 5, 2, { color: '#8562BD' })).rejects.toMatchObject({ statusCode: 404 });
    expect(mock.query).toHaveBeenCalledTimes(1);
  });
});
