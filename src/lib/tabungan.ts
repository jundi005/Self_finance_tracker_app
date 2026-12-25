import { today } from './dates.ts';
import type { Goal } from '../types.ts';

export const isLocked = (g: Pick<Goal, 'locked_until' | 'lock_target' | 'target' | 'saved'>) => (!!g.locked_until && g.locked_until > today()) || (g.lock_target && !!g.target && g.saved < g.target);
