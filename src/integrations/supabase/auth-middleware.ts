// Compatibility export: existing modules keep their guard while auth is app-owned.
import { createMiddleware } from '@tanstack/react-start';
import { ServiceError } from '@/lib/api-contract';
import { passwordRotationAllows } from '@/lib/auth-policy';
import { operationKey } from '@/lib/role-operations';

export const requireSupabaseAuth = createMiddleware({ type: 'function' }).server(
  async ({ next, serverFnMeta, data: input }) => {
    const { readServerAuth } = await import('@/lib/auth-session.server');
    const { supabase, userId, claims, profile } = await readServerAuth();
    if (!passwordRotationAllows(profile.force_password_change, operationKey(serverFnMeta))) {
      throw new ServiceError('FORBIDDEN', 'Change your password before accessing school records.');
    }
    const { assertServerRoleOperation } = await import('@/lib/role-access.server');
    await assertServerRoleOperation(supabase, userId, serverFnMeta, input);
    return next({ context: { supabase, userId, claims } });
  },
);
