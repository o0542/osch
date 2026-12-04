// Generated authentication with the project-owned operation guard; preserve both when regenerating.
import { createMiddleware } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { ServiceError } from '@/lib/api-contract'

export const requireSupabaseAuth = createMiddleware({ type: 'function' }).server(
  async ({ next, serverFnMeta, data: input }) => {
    
    const SUPABASE_URL = process.env['SUPABASE_URL'];
    const SUPABASE_PUBLISHABLE_KEY = process.env['SUPABASE_PUBLISHABLE_KEY'];

    if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
      const missing = [
        ...(!SUPABASE_URL ? ['SUPABASE_URL'] : []),
        ...(!SUPABASE_PUBLISHABLE_KEY ? ['SUPABASE_PUBLISHABLE_KEY'] : []),
      ];
      throw new ServiceError('UNAVAILABLE', 'The authentication service is temporarily unavailable.');
    }
    
    const request = getRequest();

    if (!request?.headers) {
      throw new ServiceError('UNAUTHENTICATED', 'Unauthorized: Sign in to continue.');
    }


    const authHeader = request.headers.get('authorization');

    if (!authHeader) {
      throw new ServiceError('UNAUTHENTICATED', 'Unauthorized: Sign in to continue.');
    }

    if (!authHeader.startsWith('Bearer ')) {
      throw new ServiceError('UNAUTHENTICATED', 'Unauthorized: Sign in to continue.');
    }

    const token = authHeader.replace('Bearer ', '');
    if (!token) {
      throw new ServiceError('UNAUTHENTICATED', 'Unauthorized: Sign in to continue.');
    }

    if (token.split('.').length !== 3) {
      throw new ServiceError('UNAUTHENTICATED', 'Unauthorized: Sign in to continue.');
    }

    const { createDatabaseClient } = await import('@/lib/database.server');
    const supabase = createDatabaseClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, token);

    const { data, error } = await supabase.auth.getClaims(token);
    if (error || !data?.claims) {
      throw new ServiceError('UNAUTHENTICATED', 'Unauthorized: Sign in to continue.');
    }

    if (!data.claims.sub) {
      throw new ServiceError('UNAUTHENTICATED', 'Unauthorized: Sign in to continue.');
    }

    const { assertServerRoleOperation } = await import('@/lib/role-access.server');
    await assertServerRoleOperation(supabase, data.claims.sub, serverFnMeta, input);

    return next({
      context: {
        supabase,
        userId: data.claims.sub,
        claims: data.claims,
      },
    });
  },
);
