export function mobileLoginUrl(returnPath: string) {
  const base = 'https://mobile.invalid'
  const target = new URL(returnPath.startsWith('/m/') ? returnPath : '/m/', base)
  const safePath = target.origin === base && target.pathname.startsWith('/m/')
    ? target.pathname + target.search : '/m/'
  return '/Account/Login?' + new URLSearchParams({ returnUrl: safePath })
}
