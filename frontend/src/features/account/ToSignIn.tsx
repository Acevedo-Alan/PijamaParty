import { Navigate, useLocation } from 'react-router';
import { signInBackTo } from './returnPath.ts';

/** Nobody is signed in: to sign in, and back to this page after it (T-E7-151). */
export function ToSignIn() {
  const { pathname, search, hash } = useLocation();
  return <Navigate to={signInBackTo(`${pathname}${search}${hash}`)} replace />;
}
