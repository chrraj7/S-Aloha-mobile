/**
 * Going from a person or a team to the incidents assigned to them: the incident register opens with
 * its "Assigned to" filter set, through route parameters (from the search screen, or from the owner
 * of an incident).
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */
import type { Assignee } from './incidentUpdate';

export type OwnerParams = { owner: string; ownerName: string; ownerType: 'User' | 'Group' };

/** The route parameters that open the incident register filtered on this person or team. */
export const ownerParams = (who: { id: string; displayName?: string | null; type?: string | null }): OwnerParams =>
  ({ owner: who.id.trim(), ownerName: who.displayName?.trim() || who.id.trim(), ownerType: who.type === 'Group' ? 'Group' : 'User' });

/** The person or team named by route parameters, or `null` when there is none. */
export function assigneeOfParams(params: { owner?: unknown; ownerName?: unknown; ownerType?: unknown }): Assignee | null {
  const id = typeof params.owner === 'string' ? params.owner.trim() : '';
  if (!id) return null;
  const name = typeof params.ownerName === 'string' && params.ownerName.trim() ? params.ownerName.trim() : id;
  return { id, displayName: name, type: params.ownerType === 'Group' ? 'Group' : 'User' };
}
