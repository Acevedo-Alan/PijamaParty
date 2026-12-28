import { Navigate, useLocation } from 'react-router';
import { PROFILE_BLOCKS, PROFILE_PATH, type ProfileBlock } from './paths.ts';

/** An old address goes on to its block of "Perfil" (T-E7-142), with its query, in the same history entry. */
function ToBlock({ block }: { block: ProfileBlock }) {
  const { search } = useLocation();
  return <Navigate to={{ pathname: PROFILE_PATH, search, hash: block }} replace />;
}

export function OldAddressesPage() {
  return <ToBlock block={PROFILE_BLOCKS.addresses} />;
}

export function OldDataPage() {
  return <ToBlock block={PROFILE_BLOCKS.data} />;
}
