// Small builders for action results (shape per SDK docs, actions.md).

export const single = (
  name: string,
  value: string,
  opts: { masked?: boolean; copyable?: boolean } = {},
) => ({
  type: 'single' as const,
  name,
  description: null,
  value,
  copyable: opts.copyable ?? false,
  qr: false,
  masked: opts.masked ?? false,
  launchable: false,
})

export const group = (value: ReturnType<typeof single>[]) => ({
  type: 'group' as const,
  value,
})

export const result = (
  title: string,
  message: string | null,
  r: ReturnType<typeof single> | ReturnType<typeof group> | null,
) => ({ version: '1' as const, title, message, result: r })

/** A one-time secret: masked and copyable, never stored by the package. */
export const secretResult = (title: string, message: string, value: string) =>
  result(title, message, {
    ...single(title, value, { masked: true, copyable: true }),
  })
