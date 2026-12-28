/** The paths of the account area (T-E7-60, T-E7-142), apart so the sign-out flow (T-E7-66) reads them without a cycle. */
export const ACCOUNT_PATH = '/cuenta';
export const ORDERS_PATH = '/cuenta/pedidos';
/** "Perfil" (T-E7-142): the personal data, the addresses, the sign-in methods and the privacy actions in one page. */
export const PROFILE_PATH = '/cuenta/perfil';

/** The blocks of "Perfil": the id of each one, which its links carry as the hash. */
export const PROFILE_BLOCKS = { data: 'datos', addresses: 'direcciones', access: 'acceso' } as const;
export type ProfileBlock = (typeof PROFILE_BLOCKS)[keyof typeof PROFILE_BLOCKS];

export function profilePath(block: ProfileBlock): string {
  return `${PROFILE_PATH}#${block}`;
}

/** The addresses these blocks had as pages of their own, still in old links and emails: they go on to their block. */
export const OLD_ADDRESSES_PATH = '/cuenta/direcciones';
export const OLD_DATA_PATH = '/cuenta/datos';

const AREA_PATHS: ReadonlySet<string> = new Set([
  ACCOUNT_PATH,
  ORDERS_PATH,
  PROFILE_PATH,
  OLD_ADDRESSES_PATH,
  OLD_DATA_PATH,
]);

/**
 * The pages of the account area (T-E7-60): the summary, the profile, the orders and each order's detail; not the
 * sign-in, registration or link pages under /cuenta.
 */
export function isAccountAreaPath(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, '') || '/';
  return AREA_PATHS.has(path) || path.startsWith(`${ORDERS_PATH}/`);
}
